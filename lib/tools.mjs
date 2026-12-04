// tools.mjs: declarative 3rd-party tool manifest, provenance detection, and safe upgrades.
// Reads tools.json (kept in sync with Brewfile and npm-globals.txt) so each Orbit instance
// upgrades every tool through the package manager that actually owns it on this machine.
import { execFile, spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { VERSION_TIMEOUT_MS, versionTimedOut, versionTimeoutDetail } from './harness-version.mjs';
import { AGY_CHECKED } from './antigravity-adapter.mjs';

export const MANIFEST_FILE = 'tools.json';
export const TIERS = Object.freeze(['harness', 'runtime', 'cli', 'gui']);
export const SOURCE_KINDS = Object.freeze(['brew-cask', 'brew-formula', 'npm-global', 'self-update', 'app']);
export const UPSTREAM_KINDS = Object.freeze(['brew-cask', 'brew-formula', 'github-release', 'npm', 'local-only']);

const step = (status, name, detail) => ({ status, step: name, detail });
const defaultRun = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });
export const BREW_UPDATE_TTL_MS = 15 * 60 * 1000;

const PARALLEL_EXEC_SCRIPT = `
import { execFile } from 'node:child_process';
let raw = '';
for await (const c of process.stdin) raw += c;
const tasks = JSON.parse(raw);
const runOne = (t) => new Promise((resolve) => {
  execFile(t.cmd, t.args, { encoding: 'utf8', timeout: t.timeout, maxBuffer: t.maxBuffer }, (err, stdout, stderr) => {
    if (!err) return resolve({ status: 0, stdout: stdout ?? '', stderr: stderr ?? '', error: null });
    if (typeof err.code === 'number') return resolve({ status: err.code, stdout: stdout ?? '', stderr: stderr ?? '', error: null });
    resolve({ status: null, stdout: stdout ?? '', stderr: stderr ?? '', error: { message: err.message, code: err.code } });
  });
});
const results = await Promise.all(tasks.map(runOne));
process.stdout.write(JSON.stringify(results));
`;

function execFileAsync(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { encoding: 'utf8', ...opts }, (err, stdout, stderr) => {
      if (!err) return resolve({ status: 0, stdout: stdout ?? '', stderr: stderr ?? '', error: null });
      if (typeof err.code === 'number') return resolve({ status: err.code, stdout: stdout ?? '', stderr: stderr ?? '', error: null });
      resolve({ status: null, stdout: stdout ?? '', stderr: stderr ?? '', error: err });
    });
  });
}

function runBatch(tasks, { env, run = defaultRun } = {}) {
  if (!tasks.length) return [];
  if (tasks.length === 1 || run !== defaultRun) {
    return tasks.map((t) => run(t.cmd, t.args, { env, timeout: t.timeout, ...(t.maxBuffer ? { maxBuffer: t.maxBuffer } : {}) }));
  }
  const maxTimeout = Math.max(...tasks.map((t) => t.timeout ?? 15_000));
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', PARALLEL_EXEC_SCRIPT], {
    input: JSON.stringify(tasks),
    env,
    encoding: 'utf8',
    timeout: maxTimeout + 5000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (!r.error && r.status === 0 && r.stdout) {
    try {
      const parsed = JSON.parse(r.stdout);
      if (Array.isArray(parsed) && parsed.length === tasks.length) return parsed;
    } catch { /* fall back to serial execution */ }
  }
  return tasks.map((t) => run(t.cmd, t.args, { env, timeout: t.timeout, ...(t.maxBuffer ? { maxBuffer: t.maxBuffer } : {}) }));
}

const brewUpdateStampPath = (env, home) => join(dirname(toolsPaths(env, home).cache), 'tools-brew-update.json');

/** Cache and state paths for tool observations and upgrade history. */
export function toolsPaths(env = process.env, home = env.HOME || homedir()) {
  return {
    cache: join(env.XDG_CACHE_HOME || join(home, '.cache'), 'orbit', 'tools-status.json'),
    state: join(home, '.local', 'state', 'orbit', 'tools', 'state.json'),
  };
}

/** Non-interactive environment so brew/npm/CLIs never block on prompts during updates. */
export function nonInteractiveEnv(env = process.env) {
  return {
    ...env,
    HOMEBREW_NO_AUTO_UPDATE: '1',
    HOMEBREW_NO_ENV_HINTS: '1',
    NONINTERACTIVE: '1',
    CI: '1',
    GH_NO_UPDATE_NOTIFIER: '1',
    GH_PROMPT_DISABLED: '1',
  };
}

/** Normalize a version string (strips leading v, cask ",build", brew "_rev", prerelease "-..."). */
export function normalizeVersion(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const first = trimmed.split(/[\s,]/)[0].replace(/^v/i, '').replace(/_\d+$/, '').split('-')[0];
  return /^\d+(?:\.\d+)*$/.test(first) ? first : null;
}

/** Compare two version strings numerically. Returns -1, 0, 1, or null if either is unparseable. */
export function compareVersions(a, b) {
  const na = normalizeVersion(a);
  const nb = normalizeVersion(b);
  if (!na || !nb) return null;
  const pa = na.split('.').map(Number);
  const pb = nb.split('.').map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da < db ? -1 : 1;
  }
  return 0;
}

/** Integer major version, or null. */
export function majorVersion(raw) {
  const norm = normalizeVersion(raw);
  return norm ? Number(norm.split('.')[0]) : null;
}

/** Return the matching blocked entry for `version`, or null. */
export function findBlocked(tool, version) {
  if (!version || !Array.isArray(tool?.blocked) || !tool.blocked.length) return null;
  const norm = normalizeVersion(version);
  for (const entry of tool.blocked) {
    if (!entry || typeof entry.version !== 'string') continue;
    if (entry.version === version || (norm && normalizeVersion(entry.version) === norm)) return entry;
  }
  return null;
}

/** Validate a parsed tools.json manifest. Returns an array of error strings. */
export function validateToolsManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return ['manifest must be a JSON object'];
  if (manifest.version !== 1) errors.push(`unsupported tools manifest version: ${manifest.version}`);
  if (!Array.isArray(manifest.tools) || !manifest.tools.length) {
    errors.push('manifest.tools must be a non-empty array');
    return errors;
  }
  const seen = new Set();
  for (const [i, t] of manifest.tools.entries()) {
    const label = t?.id || `tools[${i}]`;
    if (!t || typeof t !== 'object') { errors.push(`${label}: entry must be an object`); continue; }
    if (typeof t.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(t.id)) errors.push(`${label}: invalid id`);
    else if (seen.has(t.id)) errors.push(`${label}: duplicate id`);
    else seen.add(t.id);
    if (!TIERS.includes(t.tier)) errors.push(`${label}: tier must be one of ${TIERS.join(', ')}`);
    if (typeof t.command !== 'string' || !t.command) errors.push(`${label}: command is required`);
    if (!Array.isArray(t.sources) || !t.sources.length) errors.push(`${label}: sources must be a non-empty array`);
    else for (const s of t.sources) {
      if (!s || !SOURCE_KINDS.includes(s.kind)) errors.push(`${label}: invalid source kind ${s?.kind}`);
    }
    if (!t.upstream || !UPSTREAM_KINDS.includes(t.upstream.kind)) errors.push(`${label}: invalid upstream kind ${t.upstream?.kind}`);
    if (t.blocked !== undefined) {
      if (!Array.isArray(t.blocked)) errors.push(`${label}: blocked must be an array`);
      else for (const b of t.blocked) {
        if (!b || typeof b.version !== 'string' || typeof b.reason !== 'string') errors.push(`${label}: blocked entries need version and reason`);
      }
    }
  }
  return errors;
}

/** Read and validate `<orbit>/tools.json`. Returns null when absent; throws when malformed. */
export function readToolsManifest(orbit) {
  const file = join(orbit, MANIFEST_FILE);
  if (!existsSync(file)) return null;
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  const errors = validateToolsManifest(manifest);
  if (errors.length) throw new Error(`invalid ${MANIFEST_FILE}: ${errors.join('; ')}`);
  return manifest;
}

/** Read a JSON file if present; returns null when missing or unreadable. */
export function readToolsJsonSafe(file) {
  if (!existsSync(file)) return null;
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

/** Find an executable on PATH (plus ~/.local/bin) without spawning a shell. */
export function resolveExecutable(cmd, { env = process.env, home = env.HOME || homedir() } = {}) {
  if (!cmd) return null;
  const isRunnable = (file) => {
    try {
      if (!statSync(file).isFile()) return false;
      accessSync(file, constants.X_OK);
      return true;
    } catch { return false; }
  };
  if (cmd.includes('/')) {
    if (!isRunnable(cmd)) return null;
    let rp = cmd;
    try { rp = realpathSync(cmd); } catch { /* keep path */ }
    return { path: cmd, realpath: rp };
  }
  const dirs = String(env.PATH || '').split(delimiter).filter(Boolean);
  const localBin = join(home, '.local', 'bin');
  if (home && !dirs.includes(localBin)) dirs.push(localBin);
  for (const dir of dirs) {
    const candidate = join(dir, cmd);
    if (isRunnable(candidate)) {
      let rp = candidate;
      try { rp = realpathSync(candidate); } catch { /* keep path */ }
      return { path: candidate, realpath: rp };
    }
  }
  return null;
}

function parseBrewVersions(stdout) {
  const map = new Map();
  for (const line of String(stdout || '').split('\n')) {
    const parts = line.trim().split(/\s+/);
    if (parts.length >= 2) map.set(parts[0], parts[parts.length - 1]);
  }
  return map;
}

function parsePackageManagerResults({ brewCmd, npmCmd, formulaRes, caskRes, npmRes }) {
  const formulae = new Map();
  const casks = new Map();
  const npmGlobals = new Map();
  if (formulaRes && !formulaRes.error && formulaRes.status === 0) {
    for (const [k, v] of parseBrewVersions(formulaRes.stdout)) formulae.set(k, v);
  }
  if (caskRes && !caskRes.error && caskRes.status === 0) {
    for (const [k, v] of parseBrewVersions(caskRes.stdout)) casks.set(k, v);
  }
  if (npmRes && !npmRes.error && npmRes.stdout) {
    try {
      const parsed = JSON.parse(npmRes.stdout);
      for (const [pkg, info] of Object.entries(parsed?.dependencies || {})) {
        if (typeof info?.version === 'string') npmGlobals.set(pkg, info.version);
      }
    } catch { /* ignore malformed npm output */ }
  }
  return { brewCmd, npmCmd, formulae, casks, npmGlobals };
}

/** Collect installed Homebrew formulae/casks and npm globals in one parallelized pass. */
export function collectPackageManagers({ env = process.env, home = env.HOME || homedir(), run = defaultRun } = {}) {
  const niEnv = nonInteractiveEnv(env);
  const brewCmd = env.ORBIT_BREW || resolveExecutable('brew', { env, home })?.path || null;
  const npmCmd = env.ORBIT_NPM || resolveExecutable('npm', { env, home })?.path || null;
  const tasks = [];
  const slots = {};
  if (brewCmd) {
    slots.formula = tasks.length;
    tasks.push({ cmd: brewCmd, args: ['list', '--formula', '--versions'], timeout: 15_000 });
    slots.cask = tasks.length;
    tasks.push({ cmd: brewCmd, args: ['list', '--cask', '--versions'], timeout: 15_000 });
  }
  if (npmCmd) {
    slots.npm = tasks.length;
    tasks.push({ cmd: npmCmd, args: ['list', '-g', '--depth=0', '--json'], timeout: 15_000 });
  }
  const results = runBatch(tasks, { env: niEnv, run });
  return parsePackageManagerResults({
    brewCmd,
    npmCmd,
    formulaRes: slots.formula !== undefined ? results[slots.formula] : null,
    caskRes: slots.cask !== undefined ? results[slots.cask] : null,
    npmRes: slots.npm !== undefined ? results[slots.npm] : null,
  });
}

/** Async version of collectPackageManagers using concurrent execFile. */
export async function collectPackageManagersAsync({ env = process.env, home = env.HOME || homedir(), runAsync = execFileAsync } = {}) {
  const niEnv = nonInteractiveEnv(env);
  const brewCmd = env.ORBIT_BREW || resolveExecutable('brew', { env, home })?.path || null;
  const npmCmd = env.ORBIT_NPM || resolveExecutable('npm', { env, home })?.path || null;
  const [formulaRes, caskRes, npmRes] = await Promise.all([
    brewCmd ? runAsync(brewCmd, ['list', '--formula', '--versions'], { env: niEnv, timeout: 15_000 }) : null,
    brewCmd ? runAsync(brewCmd, ['list', '--cask', '--versions'], { env: niEnv, timeout: 15_000 }) : null,
    npmCmd ? runAsync(npmCmd, ['list', '-g', '--depth=0', '--json'], { env: niEnv, timeout: 15_000 }) : null,
  ]);
  return parsePackageManagerResults({ brewCmd, npmCmd, formulaRes, caskRes, npmRes });
}

function readPlistShortVersion(appPath) {
  const plist = join(appPath, 'Contents', 'Info.plist');
  if (!existsSync(plist)) return null;
  try {
    const xml = readFileSync(plist, 'utf8');
    const m = xml.match(/<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/);
    return m ? m[1].trim() : null;
  } catch { return null; }
}

/** Probe a tool's installed version by running its version command. */
export function probeCommandVersion(tool, execPath, { env = process.env, run = defaultRun } = {}) {
  if (!execPath || !Array.isArray(tool.versionArgs)) return { version: null, timedOut: false, raw: null };
  const timeout = tool.tier === 'harness' ? VERSION_TIMEOUT_MS : 5000;
  const r = run(execPath, tool.versionArgs, { env: nonInteractiveEnv(env), timeout, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 });
  if (versionTimedOut(r)) return { version: null, timedOut: true, raw: null };
  const text = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
  if (r.error || r.status !== 0) return { version: null, timedOut: false, raw: text || null };
  const re = new RegExp(tool.versionRegex || '(\\d+\\.\\d+(?:\\.\\d+)?)');
  const m = text.match(re);
  return { version: m ? normalizeVersion(m[1]) : null, timedOut: false, raw: text };
}

function matchBrewFormula(source, formulae) {
  const candidates = [source.name, source.shortName].filter(Boolean);
  for (const name of candidates) {
    if (formulae.has(name)) return { formula: name, version: formulae.get(name) };
  }
  const short = source.name.includes('/') ? source.name.split('/').pop() : source.name;
  if (formulae.has(short)) return { formula: short, version: formulae.get(short) };
  if (source.formulaPrefix) {
    let best = null;
    for (const [k, v] of formulae) {
      if (!k.startsWith(source.formulaPrefix)) continue;
      if (!best || (compareVersions(v, best.version) ?? 0) > 0) best = { formula: k, version: v };
    }
    if (best) return best;
  }
  return null;
}

/** Determine how one tool is installed on this machine and its current version. */
export function detectTool(tool, inventory, { env = process.env, home = env.HOME || homedir(), run = defaultRun, probeVersions = true } = {}) {
  const overrideKey = `ORBIT_${tool.id.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
  const overridePath = env[overrideKey] || null;
  const found = overridePath ? resolveExecutable(overridePath, { env, home }) : resolveExecutable(tool.command, { env, home });

  for (const source of tool.sources) {
    if (source.kind === 'brew-cask') {
      if (inventory.casks.has(source.name) || found?.realpath?.includes(`/Caskroom/${source.name}/`)) {
        const rawVer = inventory.casks.get(source.name) || null;
        let version = normalizeVersion(rawVer);
        if (!version && probeVersions && found) version = probeCommandVersion(tool, found.path, { env, run }).version;
        return {
          id: tool.id, tier: tool.tier, provenance: 'brew-cask', packageName: source.name,
          executable: found?.path || null, installed: version, rawInstalled: rawVer,
        };
      }
    } else if (source.kind === 'brew-formula') {
      const hit = matchBrewFormula(source, inventory.formulae);
      if (hit) {
        return {
          id: tool.id, tier: tool.tier, provenance: 'brew-formula', packageName: source.name,
          formulaName: hit.formula, executable: found?.path || null,
          installed: normalizeVersion(hit.version), rawInstalled: hit.version,
        };
      }
    } else if (source.kind === 'npm-global') {
      if (inventory.npmGlobals.has(source.name)) {
        const rawVer = inventory.npmGlobals.get(source.name);
        return {
          id: tool.id, tier: tool.tier, provenance: 'npm-global', packageName: source.name,
          executable: found?.path || null, installed: normalizeVersion(rawVer), rawInstalled: rawVer,
        };
      }
    } else if (source.kind === 'app') {
      const appPath = env.ORBIT_GHOSTTY_APP && tool.id === 'ghostty' ? env.ORBIT_GHOSTTY_APP : source.path;
      if (existsSync(appPath)) {
        let version = normalizeVersion(readPlistShortVersion(appPath));
        if (!version && probeVersions && found) version = probeCommandVersion(tool, found.path, { env, run }).version;
        return {
          id: tool.id, tier: tool.tier, provenance: 'app', packageName: appPath,
          executable: found?.path || null, installed: version, rawInstalled: version,
        };
      }
    } else if (source.kind === 'self-update') {
      if (found) {
        const probed = probeVersions ? probeCommandVersion(tool, found.path, { env, run }) : { version: null, timedOut: false };
        return {
          id: tool.id, tier: tool.tier, provenance: 'self-update', packageName: source.command,
          updateArgs: source.args || ['update'], executable: found.path,
          installed: probed.version, rawInstalled: probed.version, timedOut: probed.timedOut,
        };
      }
    }
  }

  if (found) {
    const probed = probeVersions ? probeCommandVersion(tool, found.path, { env, run }) : { version: null, timedOut: false };
    return {
      id: tool.id, tier: tool.tier, provenance: 'external', packageName: null,
      executable: found.path, installed: probed.version, rawInstalled: probed.version, timedOut: probed.timedOut,
    };
  }
  return {
    id: tool.id, tier: tool.tier, provenance: 'missing', packageName: null,
    executable: null, installed: null, rawInstalled: null,
  };
}

function parseOutdatedResults({ brewRes, npmRes }) {
  const brewFormulae = new Map();
  const brewCasks = new Map();
  const npmPackages = new Map();

  if (brewRes && !brewRes.error && brewRes.status === 0 && brewRes.stdout) {
    try {
      const parsed = JSON.parse(brewRes.stdout);
      for (const f of parsed?.formulae || []) {
        const current = normalizeVersion(f.current_version);
        if (f.name && current) {
          brewFormulae.set(f.name, { current, installed: Array.isArray(f.installed_versions) ? normalizeVersion(f.installed_versions[f.installed_versions.length - 1]) : null });
          const short = f.name.includes('/') ? f.name.split('/').pop() : f.name;
          if (short !== f.name) brewFormulae.set(short, { current, installed: Array.isArray(f.installed_versions) ? normalizeVersion(f.installed_versions[f.installed_versions.length - 1]) : null });
        }
      }
      for (const c of parsed?.casks || []) {
        const current = normalizeVersion(c.current_version);
        if (c.name && current) {
          brewCasks.set(c.name, { current, installed: Array.isArray(c.installed_versions) ? normalizeVersion(c.installed_versions[c.installed_versions.length - 1]) : null });
        }
      }
    } catch { /* ignore malformed brew outdated json */ }
  }
  if (npmRes && !npmRes.error && npmRes.stdout) {
    // npm outdated exits 1 when packages are outdated; stdout still holds JSON.
    try {
      const parsed = JSON.parse(npmRes.stdout);
      for (const [pkg, info] of Object.entries(parsed || {})) {
        const latest = normalizeVersion(info?.latest || info?.wanted);
        if (latest) npmPackages.set(pkg, { current: latest, installed: normalizeVersion(info?.current) });
      }
    } catch { /* ignore non-JSON output */ }
  }
  return { brewFormulae, brewCasks, npmPackages };
}

/** Query live outdated info from brew and npm in parallel without mutating anything. */
export function queryOutdated(inventory, { env = process.env, run = defaultRun } = {}) {
  const niEnv = nonInteractiveEnv(env);
  const tasks = [];
  const slots = {};
  if (inventory.brewCmd) {
    slots.brew = tasks.length;
    tasks.push({ cmd: inventory.brewCmd, args: ['outdated', '--json=v2'], timeout: 30_000, maxBuffer: 8 * 1024 * 1024 });
  }
  if (inventory.npmCmd && inventory.npmGlobals.size > 0) {
    slots.npm = tasks.length;
    tasks.push({ cmd: inventory.npmCmd, args: ['outdated', '-g', '--json'], timeout: 30_000, maxBuffer: 4 * 1024 * 1024 });
  }
  const results = runBatch(tasks, { env: niEnv, run });
  return parseOutdatedResults({
    brewRes: slots.brew !== undefined ? results[slots.brew] : null,
    npmRes: slots.npm !== undefined ? results[slots.npm] : null,
  });
}

/** Async version of queryOutdated using concurrent execFile. */
export async function queryOutdatedAsync(inventory, { env = process.env, runAsync = execFileAsync } = {}) {
  const niEnv = nonInteractiveEnv(env);
  const [brewRes, npmRes] = await Promise.all([
    inventory.brewCmd ? runAsync(inventory.brewCmd, ['outdated', '--json=v2'], { env: niEnv, timeout: 30_000, maxBuffer: 8 * 1024 * 1024 }) : null,
    inventory.npmCmd && inventory.npmGlobals.size > 0 ? runAsync(inventory.npmCmd, ['outdated', '-g', '--json'], { env: niEnv, timeout: 30_000, maxBuffer: 4 * 1024 * 1024 }) : null,
  ]);
  return parseOutdatedResults({ brewRes, npmRes });
}

/** True when Ghostty is the active terminal or running as a macOS process. */
export function isGhosttyRunning({ env = process.env, run = defaultRun } = {}) {
  if (env.ORBIT_GHOSTTY_RUNNING === '1') return true;
  if (env.ORBIT_GHOSTTY_RUNNING === '0') return false;
  if (String(env.TERM_PROGRAM || '').toLowerCase() === 'ghostty') return true;
  const r = run('pgrep', ['-ix', 'ghostty'], { env, timeout: 2000 });
  return !r.error && r.status === 0;
}

function evaluateToolRow(tool, detected, outdated) {
  let liveCandidate = null;
  if (detected.provenance === 'brew-cask') liveCandidate = outdated.brewCasks.get(detected.packageName)?.current || null;
  else if (detected.provenance === 'brew-formula') {
    liveCandidate = outdated.brewFormulae.get(detected.formulaName)?.current
      || outdated.brewFormulae.get(detected.packageName)?.current || null;
  } else if (detected.provenance === 'npm-global') {
    liveCandidate = outdated.npmPackages.get(detected.packageName)?.current || null;
  }

  const manifestLatest = normalizeVersion(tool.latest);
  let available = liveCandidate;
  if (manifestLatest && (!available || (compareVersions(manifestLatest, available) ?? 0) > 0)) {
    available = manifestLatest;
  }
  const installed = detected.installed;
  const cmp = installed && available ? compareVersions(installed, available) : null;
  const isOutdated = Boolean(liveCandidate) || (cmp !== null && cmp < 0);
  const belowMin = Boolean(tool.minVersion && installed && (compareVersions(installed, tool.minVersion) ?? 0) < 0);
  const blockedInstalled = findBlocked(tool, installed);
  const blockedAvailable = findBlocked(tool, liveCandidate || available);

  let status = 'ok';
  if (detected.provenance === 'missing') status = tool.optional ? 'not-installed' : 'missing';
  else if (blockedInstalled) status = 'blocked';
  else if (blockedAvailable && isOutdated) status = 'blocked-available';
  else if (isOutdated || belowMin) status = 'outdated';

  return {
    id: tool.id,
    tier: tool.tier,
    optional: Boolean(tool.optional),
    provenance: detected.provenance,
    packageName: detected.packageName,
    formulaName: detected.formulaName || null,
    executable: detected.executable,
    installed,
    available,
    liveAvailable: liveCandidate,
    minVersion: tool.minVersion || null,
    outdated: isOutdated,
    belowMin,
    blockedInstalled,
    blockedAvailable,
    status,
  };
}

function nonOrbitBrewFormulae(manifest, outdated) {
  const managed = new Set();
  const prefixes = [];
  for (const t of manifest.tools) {
    for (const s of t.sources) {
      if (s.kind !== 'brew-formula') continue;
      managed.add(s.name);
      if (s.shortName) managed.add(s.shortName);
      if (s.name.includes('/')) managed.add(s.name.split('/').pop());
      if (s.formulaPrefix) prefixes.push(s.formulaPrefix);
    }
  }
  const extra = new Set();
  for (const name of outdated.brewFormulae.keys()) {
    if (managed.has(name) || prefixes.some((p) => name.startsWith(p))) continue;
    extra.add(name);
  }
  return [...extra].sort();
}

/** Read-only, zero-network snapshot of local tools joined with tools.json and cached check data. */
export function statusTools({ orbit, env = process.env, home = env.HOME || homedir(), run = defaultRun, now = Date.now } = {}) {
  const manifest = readToolsManifest(orbit);
  const paths = toolsPaths(env, home);
  const cached = readToolsJsonSafe(paths.cache);
  const state = readToolsJsonSafe(paths.state);
  if (!manifest) return { manifest: false, tools: [], outdatedCount: 0, blockedCount: 0, cached, state };

  const inventory = collectPackageManagers({ env, home, run });
  const emptyOutdated = { brewFormulae: new Map(), brewCasks: new Map(), npmPackages: new Map() };
  const cachedById = new Map((cached?.tools || []).map((t) => [t.id, t]));
  const rows = manifest.tools.map((tool) => {
    const det = detectTool(tool, inventory, { env, home, run, probeVersions: true });
    const row = evaluateToolRow(tool, det, emptyOutdated);
    const cachedRow = cachedById.get(tool.id);
    if (cachedRow?.liveAvailable && (!row.available || (compareVersions(cachedRow.liveAvailable, row.available) ?? 0) > 0)) {
      row.available = cachedRow.liveAvailable;
      row.liveAvailable = cachedRow.liveAvailable;
      if (row.installed && (compareVersions(row.installed, row.available) ?? 0) < 0) {
        row.outdated = true;
        if (row.status === 'ok') row.status = row.blockedAvailable ? 'blocked-available' : 'outdated';
      }
    }
    return row;
  });

  return {
    manifest: true,
    updatedAt: manifest.updatedAt || null,
    checkedAt: cached?.checkedAt || null,
    tools: rows,
    outdatedCount: rows.filter((r) => r.outdated || r.belowMin).length,
    blockedCount: rows.filter((r) => r.blockedInstalled || r.blockedAvailable).length,
    nonOrbitOutdatedBrew: cached?.nonOrbitOutdatedBrew || [],
    lastUpgrade: state?.lastUpgrade || null,
  };
}

/** Query live brew/npm outdated state (no mutations) and refresh ~/.cache/orbit/tools-status.json. */
export function checkTools({ orbit, env = process.env, home = env.HOME || homedir(), run = defaultRun, now = Date.now, filterIds = null } = {}) {
  const manifest = readToolsManifest(orbit);
  if (!manifest) return { manifest: false, tools: [], outdatedCount: 0, blockedCount: 0, nonOrbitOutdatedBrew: [] };

  const inventory = collectPackageManagers({ env, home, run });
  const outdated = queryOutdated(inventory, { env, run });
  const selected = filterIds?.length ? manifest.tools.filter((t) => filterIds.includes(t.id)) : manifest.tools;
  const rows = selected.map((tool) => evaluateToolRow(tool, detectTool(tool, inventory, { env, home, run, probeVersions: true }), outdated));
  const extraBrew = nonOrbitBrewFormulae(manifest, outdated);
  const snapshot = {
    version: 1,
    checkedAt: new Date(now()).toISOString(),
    updatedAt: manifest.updatedAt || null,
    tools: rows,
    outdatedCount: rows.filter((r) => r.outdated || r.belowMin).length,
    blockedCount: rows.filter((r) => r.blockedInstalled || r.blockedAvailable).length,
    nonOrbitOutdatedBrew: extraBrew,
  };

  if (!filterIds?.length) {
    try {
      const paths = toolsPaths(env, home);
      mkdirSync(dirname(paths.cache), { recursive: true });
      writeAtomic(paths.cache, `${JSON.stringify(snapshot, null, 2)}\n`);
    } catch { /* non-fatal cache write */ }
  }
  return { manifest: true, ...snapshot };
}

function smokeCheckHarness(tool, execPath, { env, run }) {
  if (!execPath || !Array.isArray(tool.smokeFlags) || !tool.smokeFlags.length) return { ok: true, missing: [] };
  const r = run(execPath, ['--help'], { env: nonInteractiveEnv(env), timeout: VERSION_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 256 * 1024 });
  if (r.error || r.status !== 0) return { ok: false, missing: tool.smokeFlags, detail: r.error?.message || `exit ${r.status}` };
  const text = `${r.stdout || ''}\n${r.stderr || ''}`;
  const missing = tool.smokeFlags.filter((flag) => !text.includes(flag));
  return { ok: missing.length === 0, missing };
}

/**
 * The Antigravity adapter refuses every agy release but the one it was checked against, so an `agy update` takes every
 * Gemini profile out until the new release is requalified. orbit update and an unnamed `orbit tools upgrade` leave agy
 * on that release; `orbit tools upgrade agy` moves it on purpose. Returns the note to report, or null to go ahead.
 */
function heldRelease(id, installed, filterIds) {
  if (id !== AGY_CHECKED.command || !installed || filterIds?.includes(id)) return null;
  if (compareVersions(installed, AGY_CHECKED.version) !== 0) return null;
  return `agy ${AGY_CHECKED.version} held at the checked release: to move on purpose, run agy update and requalify the adapter (docs/PROVIDERS.md, "Holding the release"), or orbit tools upgrade agy`;
}

/**
 * Upgrade Orbit-managed 3rd-party tools through their detected package managers.
 * Never touches real network/brew when `check: true` (uses manifest + cached snapshot only).
 */
export function upgradeTools({
  orbit,
  env = process.env,
  home = env.HOME || homedir(),
  run = defaultRun,
  now = Date.now,
  check = false,
  allBrew = false,
  automatic = false,
  filterIds = null,
  skipBrewUpdate = false,
  nonFatal = false,
} = {}) {
  if (env.ORBIT_TOOLS === 'off') {
    return { steps: [step('ok', 'tools', 'skipped (ORBIT_TOOLS=off)')], nodeMajorChanged: false, upgraded: [], warnings: [], failed: [] };
  }
  const manifest = readToolsManifest(orbit);
  if (!manifest) {
    return { steps: [step('ok', 'tools', 'no tools manifest in checkout')], nodeMajorChanged: false, upgraded: [], warnings: [], failed: [] };
  }

  const wanted = filterIds?.length ? manifest.tools.filter((t) => filterIds.includes(t.id)) : manifest.tools;
  if (filterIds?.length) {
    const known = new Set(manifest.tools.map((t) => t.id));
    const unknown = filterIds.filter((id) => !known.has(id));
    if (unknown.length) {
      return { steps: [step('FAIL', 'tools', `unknown tool(s): ${unknown.join(', ')}`)], nodeMajorChanged: false, upgraded: [], warnings: [], failed: unknown };
    }
  }

  // --check is strictly offline and zero-write: compare installed inventory against tools.json + cached check.
  if (check) {
    const snap = statusTools({ orbit, env, home, run, now });
    const rows = filterIds?.length ? snap.tools.filter((r) => filterIds.includes(r.id)) : snap.tools;
    const steps = [];
    for (const r of rows) {
      if (r.status === 'not-installed') continue;
      if (r.status === 'missing') {
        if (filterIds?.length) steps.push(step('manual', `tool:${r.id}`, `${r.id} not found: run install.sh`));
        continue;
      }
      const held = heldRelease(r.id, r.installed, filterIds);
      if (r.blockedInstalled) {
        steps.push(step('warn', `tool:${r.id}`, `${r.id} ${r.installed} is blocked: ${r.blockedInstalled.reason}`));
      } else if (r.blockedAvailable && r.outdated) {
        steps.push(step('warn', `tool:${r.id}`, `${r.id} ${r.installed}: available ${r.available} is blocked (${r.blockedAvailable.reason})`));
      } else if (held) {
        steps.push(step('note', `tool:${r.id}`, held));
      } else if (r.outdated || r.belowMin) {
        if (r.id === 'ghostty' && (r.provenance === 'app' || isGhosttyRunning({ env, run }))) {
          steps.push(step('note', `tool:${r.id}`, `ghostty ${r.installed || 'unknown'} -> ${r.available} available (manual/in-app update while Ghostty is running)`));
        } else {
          steps.push(step('would', `tool:${r.id}`, `upgrade ${r.id} (${r.provenance}): ${r.installed || 'unknown'} -> ${r.available || 'latest'}`));
        }
      } else if (r.provenance === 'self-update' && r.installed && manifest.tools.find((t) => t.id === r.id)?.upstream?.kind === 'local-only') {
        steps.push(step('would', `tool:${r.id}`, `check/update ${r.id} via ${r.packageName} update (current ${r.installed})`));
      }
    }
    if (!steps.length) steps.push(step('ok', 'tools', `all ${rows.filter((r) => r.status !== 'not-installed').length} managed tools match tools.json`));
    if (snap.nonOrbitOutdatedBrew?.length) {
      steps.push(step(allBrew ? 'would' : 'note', 'tools:brew', allBrew
        ? `would upgrade ${snap.nonOrbitOutdatedBrew.length} non-Orbit Homebrew formula(e)`
        : `${snap.nonOrbitOutdatedBrew.length} non-Orbit Homebrew formula(e) outdated (${snap.nonOrbitOutdatedBrew.slice(0, 5).join(', ')}); run orbit tools upgrade --all-brew`));
    }
    return { steps, nodeMajorChanged: false, upgraded: [], warnings: [], failed: [] };
  }

  const failStatus = nonFatal ? 'warn' : 'FAIL';
  const niEnv = nonInteractiveEnv(env);
  const steps = [];
  const upgraded = [];
  const warnings = [];
  const failed = [];

  let inventory = collectPackageManagers({ env, home, run });
  const usesBrew = Boolean(inventory.brewCmd) && (allBrew || wanted.some((t) => t.sources.some((s) => s.kind === 'brew-formula' || s.kind === 'brew-cask')));
  const stampFile = brewUpdateStampPath(env, home);
  const lastBrewUpdate = readToolsJsonSafe(stampFile)?.at;
  const nowMs = now();
  const brewUpdateFresh = Number.isFinite(lastBrewUpdate) && nowMs >= lastBrewUpdate && nowMs - lastBrewUpdate < BREW_UPDATE_TTL_MS;
  if (usesBrew && !skipBrewUpdate && !brewUpdateFresh) {
    const upd = run(inventory.brewCmd, ['update'], { env: niEnv, timeout: 120_000 });
    if (upd.error || upd.status !== 0) {
      const msg = `brew update failed: ${upd.error?.message || (upd.stderr || '').trim() || `exit ${upd.status}`}`;
      warnings.push(msg);
      steps.push(step('warn', 'tools:brew', msg));
    } else {
      try {
        mkdirSync(dirname(stampFile), { recursive: true });
        writeAtomic(stampFile, `${JSON.stringify({ at: now() })}\n`);
      } catch { /* non-fatal stamp write */ }
    }
  }

  const outdated = queryOutdated(inventory, { env, run });
  const nodeTool = manifest.tools.find((t) => t.id === 'node');
  const nodeBefore = nodeTool ? detectTool(nodeTool, inventory, { env, home, run, probeVersions: true }).installed : null;
  const nodeMajorBefore = majorVersion(nodeBefore);

  for (const tool of wanted) {
    const det = detectTool(tool, inventory, { env, home, run, probeVersions: true });
    const row = evaluateToolRow(tool, det, outdated);

    if (row.status === 'not-installed') continue;
    if (row.status === 'missing') {
      if (filterIds?.length) steps.push(step('manual', `tool:${tool.id}`, `${tool.id} not found: run install.sh`));
      continue;
    }
    if (row.blockedInstalled) {
      const msg = `${tool.id} ${row.installed} is marked blocked (${row.blockedInstalled.reason})`;
      warnings.push(msg);
      steps.push(step('warn', `tool:${tool.id}`, msg));
    }
    if (row.blockedAvailable && (row.outdated || row.belowMin)) {
      const msg = `skipped ${tool.id} ${row.available}: blocked (${row.blockedAvailable.reason})`;
      warnings.push(msg);
      steps.push(step('warn', `tool:${tool.id}`, msg));
      continue;
    }

    // Ghostty GUI guard: never disrupt an active terminal session.
    if (tool.id === 'ghostty') {
      if (!row.outdated && !row.belowMin) continue;
      if (row.provenance === 'app') {
        steps.push(step('note', 'tool:ghostty', `ghostty ${row.installed || 'unknown'} -> ${row.available} available; update via Ghostty's menu`));
        continue;
      }
      if (row.provenance === 'brew-cask' && isGhosttyRunning({ env, run })) {
        steps.push(step('note', 'tool:ghostty', `ghostty ${row.installed || 'unknown'} -> ${row.available} available; Ghostty is running — quit Ghostty and run orbit tools upgrade ghostty`));
        continue;
      }
    }

    const localOnlySelfUpdate = row.provenance === 'self-update' && tool.upstream?.kind === 'local-only' && Boolean(row.installed);
    const needsUpgrade = row.outdated || row.belowMin || localOnlySelfUpdate;
    if (!needsUpgrade) continue;
    const held = heldRelease(tool.id, row.installed, filterIds);
    if (held) {
      steps.push(step('note', `tool:${tool.id}`, held));
      continue;
    }

    let cmd = null;
    let args = null;
    if (row.provenance === 'brew-cask' && inventory.brewCmd) {
      cmd = inventory.brewCmd;
      args = ['upgrade', '--cask', row.packageName];
    } else if (row.provenance === 'brew-formula' && inventory.brewCmd) {
      cmd = inventory.brewCmd;
      args = ['upgrade', row.formulaName || row.packageName];
    } else if (row.provenance === 'npm-global' && inventory.npmCmd) {
      cmd = inventory.npmCmd;
      args = ['install', '-g', `${row.packageName}@latest`, '--no-audit', '--no-fund'];
    } else if (row.provenance === 'self-update' && det.executable) {
      cmd = det.executable;
      args = det.updateArgs || ['update'];
    } else {
      if (row.outdated || row.belowMin) {
        steps.push(step('note', `tool:${tool.id}`, `${tool.id} ${row.installed || 'unknown'} -> ${row.available} available (managed externally via ${row.provenance})`));
      }
      continue;
    }

    const beforeVer = row.installed;
    const res = run(cmd, args, { env: niEnv, timeout: 300_000, maxBuffer: 4 * 1024 * 1024 });
    if (res.error || res.status !== 0) {
      const detail = `${tool.id} upgrade failed (${row.provenance}): ${res.error?.message || (res.stderr || res.stdout || '').trim().split('\n').slice(-2).join(' ') || `exit ${res.status}`}`;
      failed.push(tool.id);
      warnings.push(detail);
      steps.push(step(failStatus, `tool:${tool.id}`, detail));
      continue;
    }

    // Re-probe version (and warm newly written Mach-O binaries for harnesses).
    const execAfter = resolveExecutable(tool.command, { env, home })?.path || det.executable;
    let afterVer = null;
    if (tool.tier === 'harness' && execAfter) {
      const warmed = probeCommandVersion(tool, execAfter, { env, run });
      if (warmed.timedOut) {
        const msg = versionTimeoutDetail(tool.command);
        warnings.push(msg);
        steps.push(step('warn', `tool:${tool.id}`, msg));
      } else {
        afterVer = warmed.version;
      }
    } else if (execAfter && Array.isArray(tool.versionArgs)) {
      afterVer = probeCommandVersion(tool, execAfter, { env, run }).version;
    }
    if (!afterVer) afterVer = row.liveAvailable || row.available || beforeVer;

    const changed = row.provenance !== 'self-update'
      || (beforeVer && afterVer && compareVersions(beforeVer, afterVer) !== 0);

    if (changed) {
      upgraded.push({ id: tool.id, provenance: row.provenance, from: beforeVer, to: afterVer });
      steps.push(step('set', `tool:${tool.id}`, `upgraded ${tool.id} (${row.provenance}): ${beforeVer || 'unknown'} -> ${afterVer || 'latest'}`));
      if (tool.tier === 'harness' && execAfter) {
        const smoke = smokeCheckHarness(tool, execAfter, { env, run });
        if (!smoke.ok) {
          const msg = `${tool.id} ${afterVer || ''} smoke check warning: missing flags ${smoke.missing.join(', ')}${smoke.detail ? ` (${smoke.detail})` : ''}`;
          warnings.push(msg);
          steps.push(step('warn', `smoke:${tool.id}`, msg));
        }
      }
    }
  }

  // Non-Orbit Homebrew formulae: upgrade if --all-brew, else surface an advisory note when outdated.
  const extraBrew = nonOrbitBrewFormulae(manifest, outdated);
  if (extraBrew.length && inventory.brewCmd && !filterIds?.length) {
    if (allBrew) {
      const res = run(inventory.brewCmd, ['upgrade', '--formula', ...extraBrew], { env: niEnv, timeout: 600_000, maxBuffer: 4 * 1024 * 1024 });
      if (res.error || res.status !== 0) {
        const msg = `non-Orbit brew upgrade failed: ${res.error?.message || (res.stderr || '').trim().split('\n').slice(-1)[0] || `exit ${res.status}`}`;
        warnings.push(msg);
        steps.push(step(failStatus, 'tools:brew', msg));
      } else {
        steps.push(step('set', 'tools:brew', `upgraded ${extraBrew.length} non-Orbit Homebrew formula(e)`));
      }
    } else {
      const sample = extraBrew.slice(0, 5).join(', ') + (extraBrew.length > 5 ? ', ...' : '');
      steps.push(step('note', 'tools:brew', `${extraBrew.length} non-Orbit Homebrew formula(e) outdated (${sample}); run orbit tools upgrade --all-brew`));
    }
  }

  // Re-check node major version to signal orbit update whether npm ci must run.
  let nodeMajorChanged = false;
  if (nodeTool) {
    const nodeExec = resolveExecutable('node', { env, home })?.path;
    const nodeAfter = nodeExec ? probeCommandVersion(nodeTool, nodeExec, { env, run }).version : null;
    const nodeMajorAfter = majorVersion(nodeAfter);
    if (nodeMajorBefore !== null && nodeMajorAfter !== null && nodeMajorAfter !== nodeMajorBefore) {
      nodeMajorChanged = true;
      steps.push(step('note', 'tool:node', `Node major version changed (${nodeMajorBefore} -> ${nodeMajorAfter}); rebuilding Orbit dependencies (re-run npm ci in adopted projects with native addons if needed)`));
    }
  }

  if (!steps.length) {
    steps.push(step('ok', 'tools', `all managed tools are up to date (${automatic ? 'automatic' : 'checked'})`));
  }

  // Persist upgrade state and refresh read-only cache.
  const at = new Date(now()).toISOString();
  try {
    const paths = toolsPaths(env, home);
    const prev = readToolsJsonSafe(paths.state) || { version: 1, history: [] };
    const entry = { at, automatic, allBrew, upgraded, failed, warnings };
    const nextState = {
      version: 1,
      lastUpgrade: entry,
      history: [...(Array.isArray(prev.history) ? prev.history : []).slice(-19), entry],
    };
    mkdirSync(dirname(paths.state), { recursive: true, mode: 0o700 });
    writeAtomic(paths.state, `${JSON.stringify(nextState, null, 2)}\n`);
    if (!filterIds?.length) {
      inventory = collectPackageManagers({ env, home, run });
      const postOutdated = queryOutdated(inventory, { env, run });
      const postRows = manifest.tools.map((t) => evaluateToolRow(t, detectTool(t, inventory, { env, home, run, probeVersions: true }), postOutdated));
      mkdirSync(dirname(paths.cache), { recursive: true });
      writeAtomic(paths.cache, `${JSON.stringify({
        version: 1,
        checkedAt: at,
        updatedAt: manifest.updatedAt || null,
        tools: postRows,
        outdatedCount: postRows.filter((r) => r.outdated || r.belowMin).length,
        blockedCount: postRows.filter((r) => r.blockedInstalled || r.blockedAvailable).length,
        nonOrbitOutdatedBrew: nonOrbitBrewFormulae(manifest, postOutdated),
      }, null, 2)}\n`);
    }
  } catch { /* non-fatal state write */ }

  return { steps, nodeMajorChanged, upgraded, warnings, failed };
}

/** Phase adapter for `orbit update` (lib/adopt.mjs). Failures stay non-fatal warnings so a healthy Orbit checkout is not rolled back. */
export function toolsStep({ check = false, orbit, env = process.env, home = env.HOME || homedir(), allBrew = false, automatic = false, skip = false, run = defaultRun, now = Date.now } = {}) {
  if (skip || env.ORBIT_TOOLS === 'off') {
    return { steps: [step('ok', 'tools', skip ? 'skipped (--no-tools)' : 'skipped (ORBIT_TOOLS=off)')], nodeMajorChanged: false };
  }
  const result = upgradeTools({ orbit, env, home, run, now, check, allBrew, automatic, nonFatal: true });
  return { steps: result.steps, nodeMajorChanged: result.nodeMajorChanged };
}
