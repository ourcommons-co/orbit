// The permanent source of launch telemetry. Reports are rebuildable views of these raw lines.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, chmodSync, closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, renameSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { mainCheckout, readConfig, topLevel } from '../../plugin/lib/config.mjs';
import { withLock } from '../../plugin/lib/state.mjs';
import { TIER_HINTS } from '../../ops/task-spec.mjs';
import { BOUNDARIES } from './eligibility.mjs';
import { privateRouterDir, routerDir } from './gates.mjs';
import { effectiveMode, routerMode } from './modes.mjs';
import { launchReceipt } from './launch.mjs';
import { revokeParent } from './children.mjs';
import { settlePaid } from './budget.mjs';
import { orbitBuild } from '../../plugin/lib/orbit-build.mjs';

export const ROTATE_BYTES = 64 * 1024 * 1024;
export const OUTCOMES = ['fixed', 'shadowed', 'routed', 'kept-default', 'held', 'refused', 'error'];
export const RECEIPTS = ['confirmed', 'mismatch', 'unknown'];
const cost = c => c == null ? null : Number.isFinite(c) ? c : typeof c === 'object' && !Array.isArray(c) ? Object.fromEntries(Object.entries(c).filter(([, v]) => Number.isFinite(v))) : null;
/** A launch's boundary when its decision names none: there is none in fixed mode, and the site still is one. */
const SITE_BOUNDARY = { interactive: 'manual', headless: 'headless', batch: 'batch-plan', unattended: 'unattended', child: 'child' };
const count = n => Number.isSafeInteger(n) && n >= 0;
const score = n => Number.isFinite(n) && n >= 0 && n <= 100;
const configuration = c => c ? { harness: c.harness, model: c.model ?? null, effort: c.effort ?? null,
  ...(c.provider ? { provider: c.provider } : {}), ...(c.profile ? { profile: c.profile } : {}) } : null;
const labels = (value, fields) => value && typeof value === 'object'
  ? Object.fromEntries(fields.filter(k => typeof value[k] === 'string').map(k => [k, value[k]])) : null;

/** Resolve the config exactly where the launcher does, while keeping main's mode for coverage. */
export function launchContext(dir) {
  const root = topLevel(dir) ?? resolve(dir), main = mainCheckout(root) ?? root;
  const mainConfig = readConfig(main) ?? {}, local = root === main ? null : readConfig(root);
  const branch = local ? spawnSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).stdout.trim() : null;
  const resolved = effectiveMode(mainConfig, local, `worktree:${branch || 'detached'}`);
  const config = local ?? mainConfig;
  return { root, main, config: Object.hasOwn(config, 'router') || Object.hasOwn(mainConfig, 'router')
    ? { ...config, router: { ...config.router, mode: resolved.mode } } : config,
    mode: resolved.mode, main_mode: routerMode(mainConfig), mode_source: resolved.source, reasons: resolved.reasons };
}

/**
 * How a harness signs in, from what the launch can see cheaply and never the credential itself: `login` is the harness's
 * own sign-in, `api-key` a key it was given, `bedrock`, `vertex`, `foundry` or `gateway` where the request goes instead.
 * Null when a Codex home says nothing: a guess here would read as a measurement.
 */
export function authMode(harness, env = process.env) {
  if (harness === 'mirror') return 'api-key';
  if (harness === 'antigravity') {
    if (env.ORBIT_AGY_AUTH_MODE === 'subscription') return 'login';
    if (env.ORBIT_AGY_AUTH_MODE === 'api-key') return 'api-key';
    try {
      const settings = JSON.parse(readFileSync(join(env.HOME || homedir(), '.gemini', 'antigravity-cli', 'settings.json'), 'utf8'));
      if (settings.modelProvider === 'gemini') return 'api-key';
      if (!env.GEMINI_API_KEY) return 'login';
    } catch { /* fall through to default */ }
    return 'api-key';
  }
  if (harness === 'codex') {
    if (env.CODEX_API_KEY) return 'api-key';
    try {
      const auth = JSON.parse(readFileSync(join(env.CODEX_HOME || join(env.HOME || homedir(), '.codex'), 'auth.json'), 'utf8'));
      return auth.auth_mode === 'apikey' || auth.OPENAI_API_KEY ? 'api-key' : auth.tokens ? 'login' : null;
    } catch { return null; }
  }
  if (env.CLAUDE_CODE_USE_BEDROCK) return 'bedrock';
  if (env.CLAUDE_CODE_USE_VERTEX) return 'vertex';
  if (env.CLAUDE_CODE_USE_FOUNDRY) return 'foundry';
  if (env.ANTHROPIC_BASE_URL) return 'gateway';
  return env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN ? 'api-key' : 'login';
}

/** The planner's tag from the task file's spec block: read directly, so a launch waits on no backlog CLI. Unreadable is untagged. */
export function taskTag(root, config, task) {
  const none = { capability: null, tier: null };
  if (!task || !config?.backlog?.dir) return none;
  try {
    const front = /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(root, config.backlog.dir, `${task.toLowerCase()}.md`), 'utf8')); // safety-allow: regular-expression match, no child process
    const { required, tier_hint: tier } = parseYaml(front[1])?.spec?.capabilities ?? {};
    const ids = Array.isArray(required) ? required.filter(id => typeof id === 'string' && /^[\w-]+$/.test(id)) : [];
    return { capability: ids.length ? ids : null, tier: TIER_HINTS.includes(tier) ? tier : null };
  } catch { return none; }
}

const orbitOf = (build) => { try { const b = build() ?? {}; return { version: b.version ?? null, sha: b.sha ?? null }; } catch { return { version: null, sha: null }; } };

/** Copy telemetry fields, plus dispatch-failure and mode-ceiling details; never prompts or arbitrary caller objects. */
export function launchRecord({ context, fixed, result, decision = null, site, task = null, run = null, unit = null, ownModel = false, error = null, reasons = [], auth_mode = null, capability = null, tier = null, now = Date.now(), id = randomUUID(), build = orbitBuild }) {
  const mode = context.mode;
  const outcome = error ? 'error' : ownModel ? 'kept-default' : mode === 'fixed' ? 'fixed' : mode === 'shadow' ? 'shadowed'
    : result?.refused ? (decision?.outcome === 'held' ? 'held' : 'refused') : result?.routed ? 'routed' : 'kept-default';
  const details = [...(context.reasons ?? []), ...(result?.reasons ?? [])];
  const codes = [...details.map(r => r.code), ...reasons, ...(mode === 'shadow' ? (decision?.reasons ?? []).map(r => r.code) : []),
    ...(mode === 'shadow' && decision?.outcome === 'refused' ? ['decision-refused'] : []),
    ...(ownModel ? ['operator-model'] : []), ...(error ? [error] : [])].filter(c => c !== 'no-decision' || task);
  return { v: 1, id, at: new Date(now).toISOString(), site, task: task || null, run: run || null, ...(unit == null ? {} : { unit }),
    mode, mode_source: context.mode_source, main_mode: context.main_mode,
    fixed: configuration(fixed), chosen: configuration(decision?.choice), executed: error ? null : configuration(result?.executed ?? (result?.refused ? null : fixed)),
    admission: typeof decision?.admission === 'string' ? decision.admission : decision?.admission?.label ?? null,
    qualification: labels(decision?.qualification, ['id', 'authority', 'reference']),
    policy: decision?.policy ? { ...labels(decision.policy, ['version', 'classification', 'source', 'selected_profile']), fallback: decision.policy.fallback === true,
      advice: decision.policy.advice ? { ...labels(decision.policy.advice, ['reason', 'model', 'reservation']), paid_usd: decision.policy.advice.paid_usd ?? null } : null } : null,
    characterization: decision?.characterization ? { classification: decision.characterization.classification, reason: decision.characterization.reason, facts: decision.characterization.facts } : null,
    recovery: labels(decision?.recovery, ['predecessor', 'reference', 'authority', 'artifact', 'pr']),
    outcome, reasons: [...new Set(codes)], details: details.filter(r => ['no-decision', 'mode-raise-refused'].includes(r.code)).map(({ code, detail }) => ({ code, detail })), authority: result?.routed ? decision?.qualification?.authority ?? null : null, excepted: result?.excepted ?? [], receipt: 'unknown',
    boundary: Object.hasOwn(BOUNDARIES, decision?.dispatch?.boundary ?? '') ? decision.dispatch.boundary : SITE_BOUNDARY[site] ?? null,
    // Every site launches a task's implementer today; an operator's own session without a task is no phase.
    phase: decision?.role ?? (task || site === 'batch' ? 'implement' : null), auth_mode, capability, tier,
    cache_read_input_tokens: null, cache_creation_input_tokens: null, confidence: null,
    // Which Orbit wrote the row, so a change in Orbit can be told from a model change against outcomes (EN-MXIY5Y9WRBCO).
    orbit: orbitOf(build),
    shadow: mode === 'shadow' && !ownModel ? { recommended: configuration(decision?.choice), disagrees: fixed.model == null ? null : result?.shadow?.disagrees ?? null, decision_cost: cost(decision?.cost) } : null };
}

/** Serialize rotation and append. Read one byte to separate a torn tail without rereading the log. */
export function appendLaunch(main, row, { rotateBytes = ROTATE_BYTES } = {}) {
  const dir = privateRouterDir(main), file = join(dir, 'launches.jsonl');
  withLock(join(dir, 'launches.lock'), () => {
    if (existsSync(file) && statSync(file).size > rotateBytes) {
      const stem = join(dir, `launches.${row.at.slice(0, 10)}`);
      let target = `${stem}.jsonl`, n = 2;
      while (existsSync(target)) target = `${stem}-${n++}.jsonl`;
      renameSync(file, target);
    }
    let torn = false;
    if (existsSync(file)) {
      const size = statSync(file).size;
      if (size) {
        const fd = openSync(file, 'r'), byte = Buffer.alloc(1);
        try { readSync(fd, byte, 0, 1, size - 1); torn = byte[0] !== 10; } finally { closeSync(fd); }
      }
    }
    appendFileSync(file, `${torn ? '\n' : ''}${JSON.stringify(row)}\n`, { mode: 0o600 });
    chmodSync(file, 0o600);
  });
}

/** Logging is opt-in and cannot prevent a launch. */
export function logLaunch(input, warn = s => process.stderr.write(`${s}\n`)) {
  if (!Object.hasOwn(input.context.config, 'router')) return;
  try {
    const auth_mode = authMode(input.result?.executed?.harness ?? input.fixed.harness, { ...(input.env ?? process.env), ...input.result?.env });
    appendLaunch(input.context.main, launchRecord({ ...input, auth_mode, ...taskTag(input.context.root, input.context.config, input.task) }));
  } catch (e) { warn(`router: launch-log-unwritable: ${e.message}`); }
}

/**
 * What only the run's end knows, as its own line naming the launch: the log is never rewritten, and `readLaunches` folds
 * the line into its launch. A counter the harness did not report stays null, and so does a missing or invalid final.json.
 */
export function launchEnd({ id, usage = null, confidence = null, now = Date.now(), observed = null, requested = null, outcome = null, paid_usd = null, subscription_estimate_usd = null }) {
  const known = n => count(n) ? n : null;
  return { v: 1, kind: 'end', launch: id, at: new Date(now).toISOString(), cache_read_input_tokens: known(usage?.cache_read),
    cache_creation_input_tokens: known(usage?.cache_creation), confidence: score(confidence) ? confidence : null,
    tokens: usage, subscription_estimate_usd: Number.isFinite(subscription_estimate_usd) && subscription_estimate_usd >= 0 ? subscription_estimate_usd : null, paid_usd: Number.isFinite(paid_usd) && paid_usd >= 0 ? paid_usd : null, attempt_outcome: outcome,
    observed, receipt: requested ? launchReceipt({ harness: requested.harness, requested, observed }).observation : 'unknown' };
}

/** Like the launch line: nothing at a run's end stops on this. */
export function logLaunchEnd({ main, ...end }, warn = s => process.stderr.write(`${s}\n`)) {
  try { appendLaunch(main, launchEnd(end)); }
  catch (e) { warn(`router: launch-log-unwritable: ${e.message}`); }
}

/** A BATCH agent's final usage, joined through the file its launch left under the session's name. Codex has no cache-creation counter. */
export function logRunLaunchEnd(dir, session, end, warn) {
  if (!/^[\w-]+$/.test(session ?? '')) return;
  finishBatchLaunch(join(dir, `launch-${session}.json`), end, warn);
}

/** A routed native process can exit before it publishes its session id. Its pending launch file still identifies the attempt. */
export function logUnpublishedLaunchEnd(file, provider, warn) {
  if (file) finishBatchLaunch(file, { provider, usage: null, observed: null, outcome: 'failed' }, warn, true);
}

function finishBatchLaunch(file, { provider, usage, observed = null, paid_usd = null, cost_usd = null, outcome = null }, warn, unpublished = false) {
  let launch;
  try { launch = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') warn?.(`router: launch-log-unwritable: ${e.message}`); return; }
  if (unpublished && !launch.routed) return;
  if (launch.parent) revokeParent(launch.parent);
  if (launch.reservation) paid_usd ??= cost_usd;
  if (launch.reservation) { try { settlePaid(launch.reservation, paid_usd, { tokens: usage }); } catch (e) { warn?.(`router: usage unreconciled: ${e.message}`); } }
  logLaunchEnd({ main: launch.main, id: launch.id, requested: launch.requested, observed, paid_usd, subscription_estimate_usd: !launch.reservation && authMode(provider) === 'login' ? cost_usd : null, outcome, usage: provider === 'codex' ? { ...usage, cache_creation: null } : usage }, warn);
}

export function launchFiles(main) {
  const dir = routerDir(main);
  let names;
  try { names = readdirSync(dir); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  return names.filter(n => /^launches(?:\.\d{4}-\d{2}-\d{2}(?:-\d+)?)?\.jsonl$/.test(n))
    .sort((a, b) => {
      if (a === b) return 0;
      if (a === 'launches.jsonl') return 1;
      if (b === 'launches.jsonl') return -1;
      const part = n => /^launches\.(\d{4}-\d{2}-\d{2})(?:-(\d+))?\.jsonl$/.exec(n); // safety-allow: regular-expression match, no child process
      const x = part(a), y = part(b);
      return x[1].localeCompare(y[1]) || Number(x[2] ?? 1) - Number(y[2] ?? 1);
    })
    .map(n => join(dir, n));
}

export const logSignature = main => launchFiles(main).map(file => { const s = statSync(file); return [file, s.size, s.mtimeMs]; });

const nullableText = v => v === null || typeof v === 'string';
const validConfig = c => c === null || (c && typeof c.harness === 'string' && nullableText(c.model) && nullableText(c.effort));
function valid(row) {
  return row?.v === 1 && typeof row.id === 'string' && Number.isFinite(Date.parse(row.at))
    && ['interactive', 'batch', 'headless', 'unattended', 'child'].includes(row.site) && OUTCOMES.includes(row.outcome)
    && ['fixed', 'shadow', 'automatic'].includes(row.mode) && ['fixed', 'shadow', 'automatic'].includes(row.main_mode)
    && typeof row.mode_source === 'string' && nullableText(row.task) && nullableText(row.run)
    && row.fixed !== null && validConfig(row.fixed) && validConfig(row.chosen) && validConfig(row.executed)
    && Array.isArray(row.reasons) && row.reasons.every(c => typeof c === 'string')
    && Array.isArray(row.excepted) && row.excepted.every(c => ['G2', 'G3', 'G4', 'G5'].includes(c))
    && (row.authority === null || ['evidence', 'operator-exception'].includes(row.authority)) && RECEIPTS.includes(row.receipt)
    && (row.shadow === null || (row.shadow && validConfig(row.shadow.recommended) && (row.shadow.disagrees === null || typeof row.shadow.disagrees === 'boolean')));
}
const nullable = (v, test) => v == null || test(v);
const validEnd = row => row.v === 1 && typeof row.launch === 'string' && Number.isFinite(Date.parse(row.at))
  && nullable(row.cache_read_input_tokens, count) && nullable(row.cache_creation_input_tokens, count) && nullable(row.confidence, score);
/** What a launch line from before these fields, or a run with no end line yet, reads as: unknown, never zero. */
const UNRECORDED = { boundary: null, phase: null, auth_mode: null, capability: null, tier: null, cache_read_input_tokens: null, cache_creation_input_tokens: null, confidence: null };

/** A bad line invalidates only itself. File/line diagnostics never echo its content. An end line folds into its launch, wherever rotation left each. */
export function readLaunches(main) {
  const files = launchFiles(main), rows = [], unreadable = [], ends = new Map();
  for (const file of files) {
    let contents;
    try { contents = readFileSync(file, 'utf8'); } catch (e) { unreadable.push({ file, line: null, why: e.message }); continue; }
    contents.split('\n').forEach((line, i) => {
      if (!line.trim()) return;
      try {
        const row = JSON.parse(line);
        if (row?.kind === 'end') {
          if (!validEnd(row)) throw new Error('invalid launch end');
          ends.set(row.launch, { row, file, line: i + 1 });
        } else {
          if (!valid(row)) throw new Error('invalid launch record');
          rows.push({ ...UNRECORDED, ...row });
        }
      } catch { unreadable.push({ file, line: i + 1, why: 'unreadable launch line' }); }
    });
  }
  for (const row of rows) {
    const end = ends.get(row.id);
    if (!end) continue;
    ends.delete(row.id);
    for (const key of ['cache_read_input_tokens', 'cache_creation_input_tokens', 'confidence', 'tokens', 'paid_usd', 'subscription_estimate_usd', 'attempt_outcome', 'observed']) row[key] = end.row[key] ?? null;
    row.receipt = RECEIPTS.includes(end.row.receipt) ? end.row.receipt : 'unknown';
    row.elapsed_ms = Date.parse(end.row.at) - Date.parse(row.at);
  }
  for (const { file, line } of ends.values()) unreadable.push({ file, line, why: 'launch end with no launch' });
  return { rows, files, unreadable };
}
