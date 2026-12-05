// Read-only qualification of the installed client. Never writes trust/config or copies credentials.
import { spawn, spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { VERSION_TIMEOUT_MS, versionTimedOut, versionTimeoutDetail } from './harness-version.mjs';

const quote = s => "'" + s.replaceAll("'", "'\\''") + "'";
export const hookCommand = () => `node ${quote(fileURLToPath(new URL('../codex/hooks/durable-plan.mjs', import.meta.url)))}`;
/** Client versions qualified by docs/research/durable-plan-codex-client.mjs (docs/DURABLE-PLAN.md, "Codex qualification evidence"). */
export const QUALIFIED_VERSIONS = new Set(['codex-cli 0.166.0', 'codex-cli 0.167.0']);
export const fallback = 'Use orbit plan show --json, then orbit plan update (or explicit orbit plan attach for authorized work). /goal remains user-controlled.';
const CLIENT_CONTROLS_TIMEOUT_MS = 2500;
// Discovery is sequential: version, then app-server controls. Keep the former 5 s envelope as
// overhead for hook startup, local plan reads/writes and emitting a result (including fallback).
const HOOK_TIMEOUT_SECONDS = Math.ceil((VERSION_TIMEOUT_MS + CLIENT_CONTROLS_TIMEOUT_MS + 5000) / 1000);
export function hookConfiguration() {
  const entry = matcher => [{ ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command: hookCommand(), timeout: HOOK_TIMEOUT_SECONDS }] }];
  return { hooks: { SessionStart: entry(), UserPromptSubmit: entry(), PostToolUse: entry('update_plan') } };
}

/** Versioned app-server response shapes, not repository TOML guesses. */
export function qualify({ version, config, hooks, cwd, command = hookCommand() }) {
  const no = reason => ({ supported: false, state: 'fallback', version, reason, fallback });
  if (!QUALIFIED_VERSIONS.has(version)) return no('installed version not qualified');
  if (!Array.isArray(config?.layers) || !config.origins || config.config?.features?.hooks !== true) return no('effective hook configuration unknown or disabled');
  // 0.166.0 config/read's typed config omits update_plan (0.167.0 qualified on the same path): use its origin and raw matching layer.
  const origin = config.origins['tools.update_plan.enabled'];
  if (!origin || typeof origin.version !== 'string' || !origin.name || typeof origin.name !== 'object') return no('tool configuration origin unknown');
  const layer = config.layers.find(l => l?.version === origin.version && JSON.stringify(l.name) === JSON.stringify(origin.name));
  if (!layer || layer.disabledReason || layer.config?.tools?.update_plan?.enabled !== true) return no('tools.update_plan.enabled is disabled or unknown');
  const rows = Array.isArray(hooks?.data) ? hooks.data.filter(r => {
    try { return realpathSync(r.cwd) === realpathSync(cwd); } catch { return false; }
  }) : [];
  if (rows?.length !== 1 || rows[0].errors?.length || rows[0].warnings?.length) return no('project hooks unavailable or unknown');
  for (const event of ['sessionStart', 'userPromptSubmit', 'postToolUse']) {
    if (!Array.isArray(rows[0].hooks) || !rows[0].hooks.some(h => h?.source === 'project' && h.eventName === event && h.command === command &&
      h.handlerType === 'command' && h.enabled === true && h.trustStatus === 'trusted' &&
      typeof h.currentHash === 'string' && h.currentHash.startsWith('sha256:') && (!h.matcher || h.matcher === 'update_plan' || h.matcher === '.*'))) {
      return no('project adapter hooks missing, disabled or untrusted; review them in Codex');
    }
  }
  return { supported: true, state: 'enabled', version, reason: 'qualified project hooks and tools.update_plan.enabled', fallback };
}

/** Bounded, local app-server queries only. No model request, thread, trust grant or config mutation. */
export async function discover({ cwd = process.cwd(), env = process.env, executable = 'codex', run = spawnSync } = {}) {
  let observed;
  try { observed = run(executable, ['--version'], { cwd, env, encoding: 'utf8', timeout: VERSION_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 4096, stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (error) { observed = { error }; }
  if (versionTimedOut(observed)) return { supported: false, state: 'fallback', reason: versionTimeoutDetail(executable), fallback };
  if (observed.error || observed.status !== 0) return { supported: false, state: 'fallback', reason: 'Codex unavailable', fallback };
  const version = observed.stdout.trim();
  if (!QUALIFIED_VERSIONS.has(version)) return qualify({ version });
  try { return qualify({ version, cwd, ...await readClientControls({ cwd, env, executable }) }); }
  catch { return { supported: false, state: 'fallback', version, reason: 'client configuration discovery failed', fallback }; }
}

/** Read effective configuration and hook trust from the same local client and working directory. */
export async function readClientControls({ cwd, env, executable = 'codex', timeoutMs = CLIENT_CONTROLS_TIMEOUT_MS }) {
  const child = spawn(executable, ['app-server'], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
  let buffer = '', bytes = 0, next = 0;
  const waiting = new Map();
  const fail = (error = new Error('discovery failed')) => { for (const w of waiting.values()) w.reject(error); waiting.clear(); };
  // A client that outlasts the bound read nothing: that is a timeout, which a caller may retry, not a failed check.
  const timer = setTimeout(() => { fail(Object.assign(new Error('client discovery timed out'), { code: 'ETIMEDOUT' })); child.kill('SIGKILL'); }, timeoutMs);
  child.on('error', () => fail()); child.on('exit', () => fail()); child.stdin.on('error', () => fail());
  child.stderr.on('data', () => {}); // may contain user config paths; never echo it
  child.stdout.on('data', d => {
    bytes += d.length;
    if (bytes > 1024 * 1024) { fail(); child.kill(); return; }
    buffer += d;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
      try {
        const m = JSON.parse(line), w = waiting.get(m.id);
        if (w) { waiting.delete(m.id); m.error ? w.reject(new Error('RPC refused')) : w.resolve(m.result); }
      } catch { fail(); }
    }
  });
  const call = (method, params) => new Promise((resolve, reject) => {
    const id = ++next; waiting.set(id, { resolve, reject });
    child.stdin.write(JSON.stringify({ id, method, params }) + '\n');
  });
  try {
    await call('initialize', { clientInfo: { name: 'orbit-plan', version: '1' } });
    child.stdin.write('{"method":"initialized"}\n');
    const config = await call('config/read', { cwd, includeLayers: true });
    const hooks = await call('hooks/list', { cwds: [cwd] });
    return { config, hooks };
  }
  finally { clearTimeout(timer); child.kill(); }
}
