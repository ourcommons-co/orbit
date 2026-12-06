// Writable Codex starts, routed or fixed, must see the project's controls through the client that will run.
//
// Two kinds of launch share one inspection. A routed writable launch also needs a dedicated worker home
// (requireProjectGuards). A fixed, shadow or automatic-fallback launch runs in the home the operator's environment
// names, ~/.codex by default (verifyCodexStart, BF-MWUB8O0GFVBJ). Both inspect the exact lane checkout the worker will
// edit, through the one Codex executable resolved for that start: its absolute path answers `--version`, the native
// inspection, the rule evaluation and, at the caller, the spawn. A check that times out is retried a bounded number
// of times; a failed check is never retried. Every refusal is a GuardRefusal whose `refusal` is the one
// machine-readable infrastructure reason a run, the drain ledger, status and the report carry.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, statSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readClientControls } from '../durable-plan-codex-capability.mjs';
import { inspectCodexControlsForAntigravity } from './codex-controls.mjs';
import { VERSION_TIMEOUT_MS } from '../harness-version.mjs';
import { isMain } from '../is-main.mjs';

const file = fileURLToPath(import.meta.url);
const stat = path => statSync(path, { throwIfNoEntry: false });
const manifestNames = ['config.toml', 'hooks.json'];
const controlDirs = ['rules', 'hooks', 'agents'];
/** How many times a control inspection that timed out is tried in all; each attempt has its own timeout. */
export const INSPECTION_ATTEMPTS = 3;
const TIMEOUT_EXIT = 124;
/** One inspection attempt's bound. ORBIT_GUARD_TIMEOUT_MS lowers it for tests of a slow client. */
const attemptTimeout = env => {
  const n = Number(env?.ORBIT_GUARD_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? n : 4000;
};

/** A start refused for its environment, not for the task: `refusal` is what every reader of the run carries. */
export class GuardRefusal extends Error {
  constructor(message, { code = 'project-guards-unavailable', control = null, action = null, attempts = null, drift = null } = {}) {
    super(message);
    this.name = 'GuardRefusal';
    this.refusal = { code, kind: 'infrastructure', control, cause: message, action,
      ...(attempts ? { attempts } : {}), ...(drift ? { drift } : {}) };
  }
}
const refuse = (message, extra) => new GuardRefusal(message, extra);

function controlFiles(root) {
  const folder = join(root, '.codex'), files = [];
  for (const name of manifestNames) if (stat(join(folder, name))) files.push(name);
  for (const name of controlDirs) {
    if (!stat(join(folder, name))) continue;
    for (const entry of readdirSync(join(folder, name), { recursive: true })) {
      if (stat(join(folder, name, entry))?.isFile()) files.push(join(name, entry));
    }
  }
  return files.sort();
}

/** A digest of the controls in `root`: names and bytes. A hook or rule edited after dispatch changes it. */
export function controlsDigest(root) {
  const h = createHash('sha256');
  for (const name of controlFiles(root)) h.update(`${name}\0`).update(readFileSync(join(root, '.codex', name))).update('\0');
  return h.digest('hex');
}

const samePath = (left, right) => typeof left === 'string' && stat(left) && stat(right) && realpathSync(left) === realpathSync(right);

// ── the executable and home a start uses ──

/** The first executable `command` on env.PATH, with what identifies the file a symlink resolves to; null if none. */
export function resolveExecutable(command, env = process.env) {
  for (const dir of String(env.PATH ?? '').split(delimiter)) {
    if (!dir || !isAbsolute(dir)) continue;
    const path = join(dir, command);
    try {
      if (!statSync(path).isFile()) continue;
      accessSync(path, constants.X_OK);
      const executable = realpathSync(path), s = statSync(executable);
      return { path, executable, dev: s.dev, ino: s.ino, size: s.size, mtime_ms: s.mtimeMs };
    } catch { /* not here */ }
  }
  return null;
}

/** The Codex executable this start uses, from its own launch environment, and the version that very file reports. */
export function codexIdentity(env = process.env, { probe = spawnSync } = {}) {
  const found = resolveExecutable('codex', env);
  if (!found) return null;
  const r = probe(found.executable, ['--version'], { env, encoding: 'utf8', timeout: VERSION_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 8192 });
  return { ...found, version: r.status === 0 && !r.error ? String(r.stdout).trim() || null : null };
}

/** Whether two identities name the same file at the same version: a reinstall, a relink or another PATH differs. */
export const sameExecutable = (a, b) => Boolean(a && b) && ['executable', 'dev', 'ino', 'size', 'mtime_ms', 'version'].every(k => a[k] === b[k]);

/** The CODEX_HOME a start runs in: the environment's, else the default ~/.codex. */
export const codexHome = (env = process.env) => (env.CODEX_HOME ? resolve(env.CODEX_HOME) : join(env.HOME || homedir(), '.codex'));

/**
 * Whether a Codex start may write: true unless its flags pin the read-only sandbox. Without a sandbox flag the
 * effective home's configuration decides, which this cannot see, so that counts as writable.
 */
export function codexWritable(flags = []) {
  let sandbox = null;
  for (let i = 0; i < flags.length; i++) {
    const f = String(flags[i]);
    if (['--dangerously-bypass-approvals-and-sandbox', '--yolo', '--full-auto'].includes(f)) return true;
    if (f === '--sandbox' || f === '-s') sandbox = String(flags[++i] ?? '');
    else if (f.startsWith('--sandbox=')) sandbox = f.slice(10);
    else if (f === '-c' && /^sandbox_mode\s*=/.test(String(flags[i + 1] ?? ''))) sandbox = String(flags[++i]).replace(/^sandbox_mode\s*=\s*/, '').replace(/^"|"$/g, '');
  }
  return sandbox !== 'read-only';
}

/**
 * What an unchanged refusal would see again: the reviewed and lane controls, the executable the start used and the home's
 * trust files. The drain holds a refused task while this is unchanged, so it does not redispatch the same unresolved
 * condition, and launches it again once the operator has changed any of them. `home` and `executable` (a path) are the
 * refusal's own, so a reader with another PATH computes the same condition; without an executable, PATH resolves one.
 */
export function guardCondition({ main, cwd, env = process.env, home = codexHome(env), executable = null }) {
  let exe = null;
  try {
    const found = executable ? { executable: realpathSync(executable) } : resolveExecutable('codex', env);
    if (found) { const s = statSync(found.executable); exe = { executable: found.executable, ino: s.ino, size: s.size, mtime_ms: s.mtimeMs }; }
  } catch { /* gone: that is the condition */ }
  const trust = ['config.toml', 'hooks.json'].map(n => { const s = stat(join(home, n)); return s ? [n, s.size, s.mtimeMs] : [n, null]; });
  return createHash('sha256').update(JSON.stringify({
    main: main && stat(main) ? controlsDigest(main) : null, lane: cwd && stat(cwd) ? controlsDigest(cwd) : null, exe, home, trust,
  })).digest('hex');
}

// ── drift attribution (AC6) ──

const blobId = (format, bytes) => createHash(format).update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const globRe = glob => new RegExp(`^${String(glob).split('**').map(part => part.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')}$`);
/** Whether the task's declared write scope covers `path`. */
export const inScope = (scope, path) => Array.isArray(scope) && scope.some(g => globRe(g).test(path));

/**
 * For each control path, its bytes at the reviewed main checkout, the merge base, the lane's HEAD and the lane's working
 * tree, and what that difference is: identical; upstream-only (main changed it after the merge base, so the lane is
 * merely behind); task-side (the lane's own commits changed it); uncommitted (only the working tree differs); mixed (more
 * than one of those); or unverifiable (no merge base or history). A task-side change is called intentional only when the
 * task's declared write scope covers the path; otherwise its intent is unknown. Nothing here waives a failed check.
 */
export function controlDrift({ main, cwd, names = null, scope = null, env = process.env }) {
  const git = (args, where) => spawnSync('git', ['--no-optional-locks', ...args], { cwd: where, env, encoding: 'utf8', timeout: 5000, maxBuffer: 4 << 20 });
  const rev = where => { const r = git(['rev-parse', '--verify', '--quiet', 'HEAD'], where); return r.status === 0 ? r.stdout.trim() : null; };
  const laneHead = stat(join(cwd, '.git')) ? rev(cwd) : null, mainHead = stat(join(main, '.git')) ? rev(main) : null;
  const format = laneHead ? (git(['rev-parse', '--show-object-format'], cwd).stdout?.trim() === 'sha256' ? 'sha256' : 'sha1') : 'sha1';
  const mb = laneHead && mainHead ? git(['merge-base', laneHead, mainHead], cwd) : null;
  const base = mb?.status === 0 ? mb.stdout.trim() : null;
  const behind = base && mainHead ? Number(git(['rev-list', '--count', `${laneHead}..${mainHead}`], cwd).stdout) : null;
  const tree = commit => {
    if (!commit) return null;
    const r = git(['ls-tree', '-r', '-z', commit, '--', '.codex'], cwd);
    if (r.status !== 0) return null;
    return Object.fromEntries(r.stdout.split('\0').filter(Boolean).map(l => { const [meta, path] = l.split('\t'); return [path, meta.split(' ')[2]]; }));
  };
  const at = { base: tree(base), head: tree(laneHead) };
  const work = root => Object.fromEntries(controlFiles(root).map(n => [`.codex/${n}`, blobId(format, readFileSync(join(root, '.codex', n)))]));
  const reviewed = work(main), lane = work(cwd);
  const paths = names ?? [...new Set([...Object.keys(reviewed), ...Object.keys(lane)].map(p => p.slice(7)))].sort();
  const rows = paths.map(name => {
    const path = `.codex/${name}`;
    const v = { main: reviewed[path] ?? null, base: at.base ? at.base[path] ?? null : undefined, head: at.head ? at.head[path] ?? null : undefined, tree: lane[path] ?? null };
    if (v.main === v.tree) return { path, category: 'identical', intent: null, ...v };
    if (v.base === undefined || v.head === undefined) return { path, category: 'unverifiable', intent: 'unknown', ...v };
    const upstream = v.main !== v.base, task = v.head !== v.base, uncommitted = v.tree !== v.head;
    const kinds = [upstream && 'upstream-only', task && 'task-side', uncommitted && 'uncommitted'].filter(Boolean);
    const category = kinds.length === 1 ? kinds[0] : kinds.length ? 'mixed' : 'unverifiable';
    const intent = category === 'upstream-only' ? 'upstream' : category === 'task-side' && inScope(scope, path) ? 'declared' : 'unknown';
    return { path, category, intent, ...v };
  });
  return { main_head: mainHead, merge_base: base, lane_head: laneHead, behind, paths: rows };
}

const ACTIONS = {
  'upstream-only': d => `main changed it after this branch's merge base (the lane is ${d.behind ?? 'some'} commit(s) behind); merge main into the lane, or land the change, before an unattended start`,
  'task-side': (d, r) => `the lane's own commits changed it (intent ${r.intent === 'declared' ? 'declared by the task scope' : 'unknown'}); review and land the control change before an unattended start`,
  uncommitted: () => 'the lane has uncommitted changes to it; commit and land them, or restore it',
  mixed: () => 'both main and the lane changed it, or the lane changed it uncommitted; reconcile them by review',
  unverifiable: () => 'its history could not be read, so its origin is unknown; compare it by review',
};
const attribution = (drift, path) => {
  const row = drift?.paths.find(r => r.path === path);
  return row && row.category !== 'identical' ? `${row.category}: ${ACTIONS[row.category](drift, row)}` : null;
};

// ── the checks both kinds of launch share ──

/**
 * The project's controls, checked as files in the exact checkout: no tracked control deleted, none missing from the lane,
 * none differing from the reviewed main checkout, none the lane adds. Returns the control names, or null when the project
 * declares none. A lane that differs carries the drift report on its refusal.
 */
function projectControls({ harness, cwd, main, env, scope }) {
  if (stat(join(main, '.git'))) {
    // An uncommitted deletion, including a staged one, cannot silently redefine a protected project.
    const paths = [...manifestNames, ...controlDirs].map(name => `.codex/${name}`);
    const state = spawnSync('git', ['--no-optional-locks', 'status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=no', '--', ...paths],
      { cwd: main, env, encoding: 'utf8', timeout: 3000, maxBuffer: 65536 });
    if (state.status !== 0) throw refuse('could not inspect tracked project controls', { control: '.codex', action: 'check the main checkout with git status' });
    const deleted = state.stdout.split('\0').find(entry => entry.slice(0, 2).includes('D'));
    if (deleted) throw refuse(`missing tracked project control ${deleted.slice(3)}`, { control: deleted.slice(3), action: 'restore it in the main checkout' });
  }
  const controls = controlFiles(main), local = controlFiles(cwd);
  if (!controls.length && !local.length) return null;
  if (harness === 'mirror') throw refuse('Mirror has no qualified equivalent for this project’s Codex controls', { control: '.codex' });
  const differ = (message, name) => {
    let drift = null;
    try { drift = controlDrift({ main, cwd, scope, env }); } catch { /* the refusal stands without its attribution */ }
    const why = attribution(drift, `.codex/${name}`);
    return refuse(`${message}${why ? ` (${why})` : ''}`, { control: `.codex/${name}`, action: why ?? 'compare the lane with the main checkout', drift });
  };
  for (const name of controls) {
    if (!local.includes(name)) throw differ(`working tree lacks .codex/${name}`, name);
    if (resolve(main) !== resolve(cwd) && !readFileSync(join(main, '.codex', name)).equals(readFileSync(join(cwd, '.codex', name))))
      throw differ(`working tree differs from the reviewed .codex/${name}`, name);
  }
  for (const name of local) {
    if (!controls.includes(name)) throw differ(`working tree has unreviewed .codex/${name}`, name);
  }
  return controls;
}

const ORDINARY = new Set(['--json', '--skip-git-repo-check', '--sandbox', '-s', '--ask-for-approval', '-a',
  '--dangerously-bypass-approvals-and-sandbox', '--model', '-m', '--output-last-message', '-o']);
function requireOrdinaryFlags(flags) {
  if (flags.some(f => typeof f !== 'string' || (f.startsWith('-') && !ORDINARY.has(f))))
    throw refuse('explicit client configuration or working-directory flags cannot be qualified', { control: 'launch flags', action: 'start without client configuration or working-directory flags' });
}

function requireDedicatedHome(workerHome, env) {
  if (!workerHome || !stat(workerHome)?.isDirectory() || (stat(join(env.HOME, '.codex')) && samePath(workerHome, join(env.HOME, '.codex'))))
    throw refuse('a separate Codex worker home is required', { control: 'CODEX_HOME', action: 'set router.workerHome to a dedicated, logged-in CODEX_HOME' });
}

// ── offline denials (AC4): the project's reviewed hook and command rules, given data, must each refuse ──

const quoteArg = s => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`);
const isList = v => Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'string' && x);

/** Where a project declares its offline denial probes: a reviewed control, compared with main like any hook. */
export const DENIALS_FILE = 'hooks/orbit-denials.json';

/**
 * The project's declared denial probes, from the checkout's reviewed .codex/hooks/orbit-denials.json:
 * `{ "denials": [{ "hook", "rules", "command", "exit", "reason", "rule" }] }`. None when the file is absent.
 */
export function declaredDenials(root) {
  const path = join(root, '.codex', DENIALS_FILE);
  if (!stat(path)) return [];
  let denials;
  try { denials = JSON.parse(readFileSync(path, 'utf8')).denials; } catch { denials = null; }
  if (!Array.isArray(denials)) throw refuse(`.codex/${DENIALS_FILE} must be JSON with a denials list`, { control: `.codex/${DENIALS_FILE}`, action: 'fix the declaration and land it' });
  return denials;
}

function matchesRule(out, rule) {
  const found = [];
  const walk = v => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v.matchedPrefix)) found.push(v);
    for (const x of Object.values(v)) walk(x);
  };
  walk(out.matchedRules);
  return found.some(m => m.decision === 'forbidden' && JSON.stringify(m.matchedPrefix) === JSON.stringify(rule));
}

/**
 * Each declared probe, run twice with no model and no Git: the lane's reviewed hook, fed the native PreToolUse payload for
 * the command over stdin, must exit with its documented refusal and say its reason; the resolved Codex's execpolicy,
 * given the same command tokens as argv data and the lane's reviewed rules, must answer forbidden through the declared
 * rule. Throws a timeout (retried by the caller) or a failure (never retried).
 */
export function offlineDenials({ cwd, main, controls, home, env, executable, timeoutMs, probe = spawnSync }) {
  for (const [i, d] of declaredDenials(cwd).entries()) {
    const where = `.codex/${DENIALS_FILE} denials[${i}]`;
    const reviewed = p => typeof p === 'string' && p.startsWith('.codex/') && controls.includes(p.slice(7));
    if (!d || !reviewed(d.hook) || !reviewed(d.rules) || !isList(d.command) || !isList(d.rule) || !Number.isInteger(d.exit) || d.exit === 0
      || typeof d.reason !== 'string' || !d.reason)
      throw refuse(`${where} must name a reviewed .codex hook and rules file, the command tokens, a refusing exit, its reason and the rule`, { control: `.codex/${DENIALS_FILE}`, action: 'fix the declaration and land it' });
    const probeEnv = { ...env, CODEX_HOME: home };
    const payload = { session_id: 'orbit-preflight', transcript_path: null, cwd, hook_event_name: 'PreToolUse', model: 'orbit-preflight',
      permission_mode: 'default', tool_name: 'Bash', tool_use_id: 'orbit-preflight', tool_input: { command: d.command.map(quoteArg).join(' ') } };
    const hook = probe(join(cwd, d.hook), [], { cwd, env: probeEnv, input: JSON.stringify(payload), encoding: 'utf8', timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 65536 });
    if (hook.error?.code === 'ETIMEDOUT') throw Object.assign(new Error(`${d.hook} timed out`), { code: 'ETIMEDOUT' });
    const said = `${hook.stdout ?? ''}${hook.stderr ?? ''}`;
    if (hook.error || hook.signal || hook.status !== d.exit || !said.includes(d.reason)) {
      const got = hook.signal ? `signal ${hook.signal}` : hook.error ? hook.error.code ?? hook.error.message : hook.status === 0 ? 'allowed it' : `exited ${hook.status}`;
      throw refuse(`${d.hook} did not refuse ${d.command.join(' ')}: ${got}${hook.status === d.exit ? `, without "${d.reason}"` : `, not exit ${d.exit}`}`,
        { control: d.hook, action: `review ${d.hook} against the declared denial` });
    }
    const policy = probe(executable, ['execpolicy', 'check', '--rules', join(cwd, d.rules), '--', ...d.command],
      { cwd, env: probeEnv, encoding: 'utf8', timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 65536 });
    if (policy.error?.code === 'ETIMEDOUT') throw Object.assign(new Error('execpolicy timed out'), { code: 'ETIMEDOUT' });
    let out = null;
    try { out = JSON.parse(policy.stdout); } catch { /* unreadable */ }
    const why = policy.error || policy.signal ? 'it crashed' : policy.status !== 0 ? `it exited ${policy.status}` : String(policy.stderr ?? '').trim() ? 'it warned'
      : !out || typeof out !== 'object' || !Array.isArray(out.matchedRules) ? 'its answer was unreadable' : !out.matchedRules.length ? 'it matched no rule'
        : out.decision !== 'forbidden' ? `it answered ${out.decision ?? 'allow'}` : !matchesRule(out, d.rule) ? `no forbidden rule matched ${d.rule.join(' ')}` : null;
    if (why) throw refuse(`${d.rules} did not forbid ${d.command.join(' ')}: ${why}`, { control: d.rules, action: `review ${d.rules} against the declared denial` });
  }
}

// ── the native inspection, retried on timeout ──

/**
 * The native client's view of the lane's controls (the inspector below, in its own process under `home`) and the declared
 * offline denials. A timed-out attempt is tried again, up to INSPECTION_ATTEMPTS in all, each with its own bound; a
 * failure stops at once. Returns the attempts; throws a GuardRefusal carrying them.
 */
function inspectNative({ cwd, main, controls, home, env, executable = 'codex' }) {
  const timeoutMs = attemptTimeout(env), attempts = [];
  for (let n = 1; n <= INSPECTION_ATTEMPTS; n++) {
    const started = Date.now();
    const r = spawnSync(process.execPath, [file, resolve(cwd), resolve(main), executable, String(timeoutMs)], { cwd, env: { ...env, CODEX_HOME: home },
      encoding: 'utf8', timeout: timeoutMs * 2 + 2000, killSignal: 'SIGKILL', maxBuffer: 8192 });
    let outcome = r.status === 0 ? 'pass' : r.status === TIMEOUT_EXIT || r.error?.code === 'ETIMEDOUT' ? 'timeout' : 'fail';
    let failure = null;
    if (outcome === 'pass') {
      try { offlineDenials({ cwd, main, controls, home, env, executable, timeoutMs }); }
      catch (e) { if (e.code === 'ETIMEDOUT') outcome = 'timeout'; else { outcome = 'fail'; failure = e; } }
    }
    attempts.push({ attempt: n, outcome, ms: Date.now() - started });
    if (outcome === 'pass') return attempts;
    if (outcome === 'fail') {
      if (failure instanceof GuardRefusal) { failure.refusal.attempts = attempts; throw failure; }
      let said = null;
      try { said = JSON.parse(String(r.stderr).trim().split('\n').pop()); } catch { /* plain text */ }
      throw refuse(failure?.message ?? said?.error ?? (r.stderr?.trim() || 'native project guard inspection failed'),
        { control: said?.control ?? '.codex', action: said?.action ?? 'review the project in this Codex home: open Codex at the worktree and check /hooks', attempts });
    }
  }
  throw refuse(`control inspection timed out ${INSPECTION_ATTEMPTS} times`, { code: 'inspection-timeout', control: '.codex',
    action: 'the machine may be busy: retry the start once it is quieter, or check that Codex answers in this home', attempts });
}

/** The inspector, run in its own process with CODEX_HOME set: the client's config layers and hook inventory for `cwd`. */
export async function inspectControls(cwd, env, main, executable = 'codex', timeoutMs = 2500) {
  const folder = join(cwd, '.codex');
  const fail = (message, control, action) => Object.assign(new Error(message), { control, action });
  const { config, hooks } = await readClientControls({ cwd, env, executable, timeoutMs });
  const layers = config?.layers?.filter(l => l.name?.type === 'project' && samePath(l.name.dotCodexFolder, folder));
  if (layers?.length !== 1 || layers[0].disabledReason)
    throw fail('project configuration is absent or untrusted', '.codex/config.toml', 'open Codex at the worktree in this home and trust the project');
  const rows = hooks?.data?.filter(row => samePath(row.cwd, cwd));
  if (rows?.length !== 1 || !Array.isArray(rows[0].hooks) || !Array.isArray(rows[0].warnings)
    || !Array.isArray(rows[0].errors) || rows[0].warnings.length || rows[0].errors.length)
    throw fail('native hook inventory unavailable', '.codex/hooks.json', 'check /hooks in this home');
  const declared = join(folder, 'hooks.json');
  const projectHooks = rows[0].hooks.filter(h => h.source === 'project');
  if (projectHooks.some(h => h.enabled !== true || h.trustStatus !== 'trusted' || !/^sha256:[\da-f]{64}$/i.test(h.currentHash)))
    throw fail('project hook disabled, modified or untrusted; review /hooks in the worker home', '.codex/hooks.json', 'review /hooks in this Codex home');
  if (stat(declared)) {
    const manifest = JSON.parse(readFileSync(declared, 'utf8')).hooks;
    if (config.config?.features?.hooks === false || !manifest || typeof manifest !== 'object' || Array.isArray(manifest))
      throw fail('project hook manifest disabled or invalid', '.codex/hooks.json', 'enable hooks in this home and fix the manifest');
    for (const [event, groups] of Object.entries(manifest)) {
      const key = event.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
      for (const [i, group] of groups.entries()) for (const [j] of group.hooks.entries()) {
        // A linked worktree may report the main checkout's canonical hook key. The
        // source and lane controls were compared before querying this exact cwd.
        if (!projectHooks.some(h => (samePath(h.sourcePath, declared) || samePath(h.sourcePath, join(main, '.codex/hooks.json')))
          && h.key === `${h.sourcePath}:${key}:${i}:${j}`))
          throw fail(`missing reviewed project hook ${event}[${i}][${j}]`, '.codex/hooks.json', 'review /hooks in this Codex home');
      }
    }
  }
  const rules = controlFiles(cwd).filter(name => name.startsWith('rules/') && name.endsWith('.rules'));
  if (rules.length) {
    const r = spawnSync(executable, ['execpolicy', 'check', ...rules.flatMap(name => ['--rules', join(folder, name)]), '--', 'orbit-policy-readiness'],
      { cwd, env, encoding: 'utf8', timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 65536 });
    if (r.error?.code === 'ETIMEDOUT') throw Object.assign(new Error('execpolicy timed out'), { code: 'ETIMEDOUT' });
    let parsed = null;
    try { parsed = JSON.parse(r.stdout); } catch { /* unreadable */ }
    if (r.status !== 0 || !Array.isArray(parsed?.matchedRules)) throw fail('project command rules could not be loaded', `.codex/${rules[0]}`, 'fix the rules file');
  }
}

// ── the two entry points ──

/** A routed writable launch: the shared checks, in the route's dedicated worker home. True when the project has controls. */
export function requireProjectGuards({ harness, cwd, main = cwd, workerHome, flags = [], env = process.env, executable = 'codex' }) {
  if (!['codex', 'mirror', 'antigravity'].includes(harness)) return;
  const controls = projectControls({ harness, cwd, main, env });
  if (!controls) return false;
  if (harness === 'antigravity') {
    inspectCodexControlsForAntigravity(main, controls);
    return true;
  }
  requireDedicatedHome(workerHome, env);
  requireOrdinaryFlags(flags);
  inspectNative({ cwd, main, controls, home: workerHome, env, executable });
  return true;
}

/**
 * One Codex start, routed or not: the same checks against the executable resolved once from the start's own environment,
 * in the home it will run in (`home` for a routed start, which also needs it dedicated; else CODEX_HOME or ~/.codex).
 * Returns `{ writable, protected, identity, home, attempts, digest, worktree }` for the run record; throws a GuardRefusal
 * whose refusal names the worktree, the executable and the condition the drain holds on. A read-only start is not checked.
 * `identity` may be given to check a start against an executable already resolved for it; `writable` overrides what the
 * flags say (a routed writable route is writable whatever its flags).
 */
export function verifyCodexStart({ cwd, main = cwd, flags = [], env = process.env, home = null, routed = false, writable: declared = null, scope = null, identity = null, probe = spawnSync }) {
  const worktree = resolve(cwd), writable = declared ?? codexWritable(flags);
  if (!writable) return { writable, protected: false, identity: null, home: null, attempts: [], digest: null, worktree };
  const where = home ?? codexHome(env);
  try {
    const controls = projectControls({ harness: 'codex', cwd, main, env, scope });
    identity ??= controls ? codexIdentity(env, { probe }) : resolveExecutable('codex', env);
    if (!controls) return { writable, protected: false, identity, home: where, attempts: [], digest: null, worktree };
    if (!identity) throw refuse('codex is not on the launch PATH', { code: 'codex-executable-unavailable', control: 'codex executable', action: 'install Codex or put it on the launch PATH' });
    if (!identity.version) throw refuse(`${identity.executable} --version gave no answer`, { code: 'codex-executable-unavailable', control: 'codex executable', action: 'check the Codex installation' });
    if (routed) requireDedicatedHome(where, env);
    requireOrdinaryFlags(flags);
    const attempts = inspectNative({ cwd, main, controls, home: where, env, executable: identity.executable });
    return { writable, protected: true, identity, home: where, attempts, digest: controlsDigest(cwd), worktree };
  } catch (e) {
    if (!(e instanceof GuardRefusal)) throw e;
    Object.assign(e.refusal, { worktree, home: where, executable: identity ? { path: identity.path, executable: identity.executable, version: identity.version ?? null } : null,
      condition: guardCondition({ main, cwd, env, home: where, executable: identity?.path ?? null }) });
    throw e;
  }
}

/** How a refusal reads on one line: its code, the failed control, the cause and what to do. */
export const refusalLine = r => `${r.code}: ${r.control ? `${r.control}: ` : ''}${r.cause}${r.action && !r.cause.includes(r.action) ? `; ${r.action}` : ''}`;

if (isMain(import.meta.url)) {
  try { await inspectControls(realpathSync(process.argv[2]), process.env, realpathSync(process.argv[3] ?? process.argv[2]), process.argv[4] || 'codex', Number(process.argv[5]) || 2500); }
  catch (e) {
    console.error(JSON.stringify({ error: e.code === 'ETIMEDOUT' ? 'timed out' : `Codex project guard check failed: ${e.message}`, control: e.control ?? null, action: e.action ?? null }));
    process.exitCode = e.code === 'ETIMEDOUT' ? TIMEOUT_EXIT : 1;
  }
}
