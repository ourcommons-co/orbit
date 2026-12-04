// codex-hooks.mjs: manages Orbit's user-level Codex hooks in ~/.codex/hooks.json and persists trust hashes for
// Orbit's own hooks in ~/.codex/config.toml via `codex app-server` when a real Codex CLI is present.
// Preserves all non-Orbit hooks in ~/.codex/hooks.json and never touches project hooks (.codex/hooks.json).
// install.sh (step codex-hooks) and `orbit update` (lib/adopt.mjs) both apply it.
import { accessSync, constants, existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { projects, readConfig } from '../plugin/lib/config.mjs';

export const STEP = 'codex-hooks';
const LABEL = '~/.codex/hooks.json';
// The Router's Codex worker homes that get Orbit's hooks. A retired provider's home (DeepSeek) is left as it is.
const WORKER_PROVIDERS = ['openai'];
const HOOK_FILES = ['session-start.mjs', 'session-end.mjs', 'pre-compact.mjs', 'pre-tool.mjs', 'inbox.mjs', 'stop-guard.mjs'];
const ORBIT_CMD_RE = /(?:^|[\s"'/\\])codex[\/\\]hooks[\/\\](session-start|session-end|pre-compact|pre-tool|inbox|stop-guard)\.mjs(?:["']|\s|$)/;

/** The hook groups Orbit installs into `~/.codex/hooks.json`, pointing at `orbit/codex/hooks/*.mjs`. */
export function orbitHooks(orbit) {
  const dir = resolve(orbit, 'codex', 'hooks');
  const cmd = (file) => `node ${JSON.stringify(join(dir, file))}`;
  return {
    SessionStart: [{ matcher: '', hooks: [{ type: 'command', command: cmd('session-start.mjs'), timeout: 10 }] }],
    SessionEnd: [{ matcher: '', hooks: [{ type: 'command', command: cmd('session-end.mjs'), timeout: 3 }] }],
    PreCompact: [{ matcher: '', hooks: [{ type: 'command', command: cmd('pre-compact.mjs'), timeout: 10 }] }],
    PreToolUse: [{ matcher: 'Bash|apply_patch|Edit|Write', hooks: [{ type: 'command', command: cmd('pre-tool.mjs'), timeout: 20 }] }],
    PostToolUse: [{ matcher: '', hooks: [{ type: 'command', command: cmd('inbox.mjs'), timeout: 5 }] }],
    Stop: [{ matcher: '', hooks: [{ type: 'command', command: cmd('stop-guard.mjs'), timeout: 5 }] }],
  };
}

/** True when a hook command string belongs to Orbit's managed `codex/hooks/*.mjs` set. */
export function isOrbitHookCommand(command) {
  return typeof command === 'string' && ORBIT_CMD_RE.test(command);
}

function stripOrbitFromGroup(group) {
  if (!group || typeof group !== 'object' || !Array.isArray(group.hooks)) return group;
  const kept = group.hooks.filter((h) => !(h && typeof h === 'object' && isOrbitHookCommand(h.command)));
  return kept.length ? { ...group, hooks: kept } : null;
}

/**
 * Pure JSON merge for `~/.codex/hooks.json`.
 * Keeps every non-Orbit event, hook group, and top-level key intact while ensuring Orbit's current hooks exist once.
 * Returns `{ ok: true, changed, text }` or `{ ok: false, reason }`.
 */
export function withOrbitHooks(raw, orbit) {
  let current = {};
  if (raw !== null && raw !== '') {
    try { current = JSON.parse(raw); } catch { return { ok: false, reason: 'invalid JSON' }; }
    if (!current || typeof current !== 'object' || Array.isArray(current)) {
      return { ok: false, reason: 'top-level value must be a JSON object' };
    }
  }
  if (current.hooks !== undefined && (!current.hooks || typeof current.hooks !== 'object' || Array.isArray(current.hooks))) {
    return { ok: false, reason: '`hooks` must be an object' };
  }
  const existingHooks = current.hooks ?? {};
  const desired = orbitHooks(orbit);
  const nextHooks = {};

  for (const [event, groups] of Object.entries(existingHooks)) {
    if (!Object.hasOwn(desired, event)) nextHooks[event] = groups;
  }

  for (const [event, orbitGroups] of Object.entries(desired)) {
    const prev = existingHooks[event];
    if (prev !== undefined && !Array.isArray(prev)) {
      return { ok: false, reason: `hooks.${event} must be an array` };
    }
    const nonOrbit = (prev ?? []).map(stripOrbitFromGroup).filter(Boolean);
    nextHooks[event] = [...orbitGroups, ...nonOrbit];
  }

  const nextObj = { ...current, hooks: nextHooks };
  const text = `${JSON.stringify(nextObj, null, 2)}\n`;
  let changed = true;
  if (raw !== null && raw !== '') {
    try {
      const sameExisting = Object.keys(existingHooks).length === Object.keys(nextHooks).length
        && JSON.stringify(current) === JSON.stringify(nextObj);
      if (sameExisting) changed = false;
    } catch { changed = true; }
  }
  return { ok: true, changed, text };
}

function findCodex(env = process.env) {
  const runnable = (file) => {
    try { return statSync(file).isFile() && (accessSync(file, constants.X_OK), true); } catch { return false; }
  };
  for (const dir of String(env?.PATH ?? '').split(delimiter).filter(Boolean)) {
    const file = join(dir, 'codex');
    if (runnable(file)) return file;
  }
  return null;
}

/**
 * Trust Orbit's own user-level hooks in `<codexHome>/hooks.json` through `codex app-server` (`hooks/list` +
 * `config/value/write`). Never trusts project hooks or non-Orbit user hooks.
 */
export async function trustOrbitHooksAsync({ home = homedir(), codexHome = join(home, '.codex'), env = process.env, timeoutMs = 5000 } = {}) {
  const codex = findCodex(env);
  if (!codex) return { status: 'skipped', trusted: 0 };
  const child = spawn(codex, ['app-server'], {
    cwd: home,
    env: { ...env, HOME: home, CODEX_HOME: codexHome },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  let buf = '', next = 1, closed = false;
  const waiting = new Map();
  const rejectAll = (err) => {
    for (const [, fn] of waiting) fn({ error: err });
    waiting.clear();
  };
  child.on('exit', () => { closed = true; rejectAll('exited'); });
  child.on('error', (e) => { closed = true; rejectAll(e.message); });
  child.stdout.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      try {
        const msg = JSON.parse(line);
        if (msg.id && waiting.has(msg.id)) {
          const fn = waiting.get(msg.id);
          waiting.delete(msg.id);
          fn(msg);
        }
      } catch { /* ignore non-JSON log lines */ }
    }
  });
  const call = (method, params) => new Promise((ok, no) => {
    if (closed) return no(new Error('exited'));
    const id = next++;
    const timer = setTimeout(() => { waiting.delete(id); no(new Error(`${method} timeout`)); }, timeoutMs);
    waiting.set(id, (msg) => {
      clearTimeout(timer);
      if (msg.error) no(new Error(typeof msg.error === 'string' ? msg.error : JSON.stringify(msg.error)));
      else ok(msg.result);
    });
    try { child.stdin.write(`${JSON.stringify({ id, method, params })}\n`); }
    catch (e) { clearTimeout(timer); waiting.delete(id); no(e); }
  });
  try {
    await call('initialize', { clientInfo: { name: 'orbit-install', version: '1' }, capabilities: {} });
    child.stdin.write(`${JSON.stringify({ method: 'initialized', params: {} })}\n`);
    const listed = await call('hooks/list', { cwds: [home] });
    const hooks = (listed?.data ?? []).flatMap((r) => r.hooks ?? [])
      .filter((h) => h.source === 'user' && isOrbitHookCommand(h.command));
    let trusted = 0;
    for (const h of hooks) {
      if (h.trustStatus === 'trusted') continue;
      if (!h.key || !h.currentHash) continue;
      await call('config/value/write', {
        keyPath: `hooks.state.${JSON.stringify(h.key)}.trusted_hash`,
        value: h.currentHash,
        mergeStrategy: 'replace',
      });
      trusted++;
    }
    return { status: 'ok', trusted, total: hooks.length };
  } catch (e) {
    return { status: 'skipped', trusted: 0, reason: e.message };
  } finally {
    try { child.kill('SIGTERM'); } catch { /* already gone */ }
  }
}

function trustOrbitHooksSync({ home, codexHome, env }) {
  if (!findCodex(env)) return { status: 'skipped', trusted: 0 };
  const self = fileURLToPath(import.meta.url);
  const args = [self, '--trust', home, ...(codexHome ? ['--codex-home', codexHome] : [])];
  const r = spawnSync(process.execPath, args, {
    env, encoding: 'utf8', timeout: 8000, killSignal: 'SIGKILL',
  });
  if (r.status !== 0) return { status: 'skipped', trusted: 0 };
  try { return JSON.parse(r.stdout.trim() || '{}'); } catch { return { status: 'skipped', trusted: 0 }; }
}

/** The step for install.sh's and `orbit update`'s reports: `{ status, step, detail }`. Writes nothing with check. */
export function codexHooksStep({ check = false, home = homedir(), codexHome = join(home, '.codex'), label = null, orbit, env = process.env, trust = true }) {
  const targetLabel = label ?? (resolve(codexHome) === resolve(join(home, '.codex')) ? LABEL : join(codexHome, 'hooks.json'));
  const hooksDir = resolve(orbit, 'codex', 'hooks');
  const missing = HOOK_FILES.find((f) => !existsSync(join(hooksDir, f)));
  if (missing) {
    if (check) return { status: 'would', step: STEP, detail: `install Orbit's Codex hooks in ${targetLabel} once the checkout includes them` };
    return { status: 'FAIL', step: STEP, detail: `missing ${join(hooksDir, missing)}` };
  }
  const file = join(codexHome, 'hooks.json');
  let raw = null;
  try { raw = readFileSync(file, 'utf8'); } catch (e) {
    if (e.code !== 'ENOENT') return { status: 'FAIL', step: STEP, detail: `could not read ${targetLabel}: ${e.code}` };
  }
  const res = withOrbitHooks(raw, orbit);
  if (!res.ok) {
    return { status: 'manual', step: STEP, detail: `${targetLabel} cannot be updated (${res.reason}): fix it yourself, then re-run` };
  }
  const verb = raw === null ? 'create' : 'update';
  if (check) {
    if (!res.changed) return { status: 'ok', step: STEP, detail: `Orbit's Codex hooks in ${targetLabel} are current` };
    return { status: 'would', step: STEP, detail: `${verb} Orbit's Codex hooks in ${targetLabel}` };
  }
  if (res.changed) {
    try {
      mkdirSync(codexHome, { recursive: true });
      writeAtomic(file, res.text, { mode: 0o644 });
    } catch (e) {
      return { status: 'FAIL', step: STEP, detail: `could not write ${targetLabel}: ${e.code || e.message}` };
    }
  }
  const trustRes = trust ? trustOrbitHooksSync({ home, codexHome, env }) : { status: 'skipped', trusted: 0 };
  if (!res.changed && !trustRes.trusted) {
    return { status: 'ok', step: STEP, detail: `Orbit's Codex hooks in ${targetLabel} are current` };
  }
  const configLabel = resolve(codexHome) === resolve(join(home, '.codex')) ? '~/.codex/config.toml' : join(codexHome, 'config.toml');
  const trustNote = trustRes.trusted ? ` (trusted ${trustRes.trusted} hook${trustRes.trusted === 1 ? '' : 's'} in ${configLabel})` : '';
  const past = raw === null ? 'created' : res.changed ? 'updated' : 'trusted';
  return { status: 'set', step: STEP, detail: `${past} Orbit's Codex hooks in ${targetLabel}${trustNote}` };
}

/** Refresh Orbit's Codex hooks in existing default and project-configured routed Codex worker homes. */
export function codexWorkerHooksSteps({ check = false, home = homedir(), orbit, env = process.env, trust = true } = {}) {
  const canonical = (p) => { try { return realpathSync(p); } catch { return resolve(p); } };
  const expand = (p) => (p.startsWith('~/') ? join(home, p.slice(2)) : resolve(p));
  const operatorHomes = new Set([join(home, '.codex'), ...(env?.CODEX_HOME ? [env.CODEX_HOME] : [])].map(canonical));
  const targets = [];
  const seen = new Set();
  const add = (dir, label) => {
    if (!dir || !existsSync(dir)) return;
    const key = canonical(dir);
    if (seen.has(key) || operatorHomes.has(key)) return;
    seen.add(key);
    targets.push({ dir, label });
  };
  for (const provider of WORKER_PROVIDERS) {
    add(join(home, '.orbit', 'router', 'workers', provider), `~/.orbit/router/workers/${provider}/hooks.json`);
  }
  try {
    for (const proj of projects(env, home)) {
      try {
        const custom = readConfig(proj)?.router?.workerHome;
        if (typeof custom === 'string' && custom.trim()) {
          const dir = expand(custom.trim());
          add(dir, join(dir, 'hooks.json'));
        }
      } catch { /* ignore unreadable project config */ }
    }
  } catch { /* ignore unreadable registry */ }
  return targets.map(({ dir, label }) => codexHooksStep({ check, home, codexHome: dir, orbit, env, trust, label }));
}

// CLI:
//   node lib/codex-hooks.mjs [--check] <orbit>                     -> "<status>\t<detail>" (for install.sh)
//   node lib/codex-hooks.mjs --trust <home> [--codex-home <dir>]   -> JSON trust summary (for sync caller)
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  if (args[0] === '--trust') {
    const home = args[1] || homedir();
    const idx = args.indexOf('--codex-home');
    const codexHome = idx >= 0 && args[idx + 1] ? args[idx + 1] : join(home, '.codex');
    const out = await trustOrbitHooksAsync({ home, codexHome });
    process.stdout.write(`${JSON.stringify(out)}\n`);
    process.exit(0);
  }
  const orbit = args.filter((a) => a !== '--check')[0] || dirname(dirname(fileURLToPath(import.meta.url)));
  const s = codexHooksStep({ check: args.includes('--check'), orbit });
  process.stdout.write(`${s.status}\t${s.detail}\n`);
}
