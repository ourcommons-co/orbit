// launch.mjs: launch adapters for a routed decision (docs/ROUTER.md, "Launch adapters"; the design baseline, R05 and
// R16; the boundary the v2 probes qualified). An adapter turns an assignment into the harness's launch arguments,
// environment and settings, and reads back what the harness actually applied, so a receipt can say confirmed,
// mismatch or unknown. Claude: native children through the fail-closed delegation guard, depth capped. Codex:
// managed children only, its delegation namespace removed in every launch, and a writable worker under a dedicated,
// separately logged-in CODEX_HOME so trust writes never reach the operator's config. Pure: nothing launches here.
import { realpathSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reason } from './eligibility.mjs';
import { nativeEfforts } from './profiles.mjs';
import { SNAPSHOT_FLAG } from './skill-resolution.mjs';
import { REASONING_EFFORTS, MIRROR_CHECKED, probeMirrorBuild } from '../mirror-adapter.mjs';
import { AGY_CHECKED, EFFORTS as AGY_EFFORTS, parseVersion, workerEnv } from '../antigravity-adapter.mjs';

export const GUARD = fileURLToPath(new URL('./delegation-guard.mjs', import.meta.url));
/** How a passthrough guard's own hook command names its assignment file (delegation-guard.mjs reads it first). */
export const ASSIGNMENT_FLAG = '--assignment';
export const CODEX_CONTRACT = Object.freeze(['-c', 'agents.enabled=false', '-c', 'features.multi_agent=false', '-c', 'features.multi_agent_v2=false', '-c', 'agents.max_threads=1']);
// Codex's "ultra" effort delegates automatically (v2 inventory): never an assignment.
export const CODEX_REFUSED_EFFORTS = Object.freeze(['ultra']);

/**
 * The node a long-lived session's hooks should name: the first `node` on PATH that is the running one (Homebrew's
 * /opt/homebrew/bin/node, a link an upgrade moves to the new release), else the running binary's own path, which an
 * upgrade removes.
 */
export function stableNode(env = process.env, exec = process.execPath) {
  let real;
  try { real = realpathSync(exec); } catch { return exec; }
  for (const dir of (env.PATH ?? '').split(delimiter).filter(Boolean)) {
    const candidate = join(dir, 'node');
    try { if (realpathSync(candidate) === real) return candidate; } catch { /* not on this PATH entry */ }
  }
  return exec;
}

/**
 * Claude: the model, the guard as a per-launch PreToolUse hook (onFailure: block) and the depth cap; as the session
 * starts, the guard records what answers each skill name, and no skill loads without that record. `passthrough` is
 * a task session's parent adapter: the guard's hooks alone, with no model, effort or caps, so the operator's own session
 * is unchanged and only its `orbit-child:` calls are routed (delegation-guard.mjs). Its hooks name the assignment file
 * in their own arguments: a session can be hosted by a process that has the launch's flags and not its environment.
 * A `background` passthrough (`claude --bg`) adds the guard as a SessionStart hook on every source, which offers the
 * delegation section, and sets no environment: Claude Code's daemon hosts the session in a process it started
 * earlier, which has none. A routed launch's assignment stays in the environment, with the caps it depends on: a
 * session that lost them finds no assignment and refuses.
 */
export function claudeLaunch(assignment, { assignmentFile, guard = GUARD, node = process.execPath, depth = 2, concurrency = 1, childRouting = false, passthrough = false, background = false } = {}) {
  if (!assignmentFile) return { refused: [reason('assignment-file-missing', 'a routed Claude launch needs the assignment file its guard reads')] };
  const args = passthrough ? [guard, ASSIGNMENT_FLAG, assignmentFile] : [guard];
  const settings = { disableAllHooks: false, hooks: { PreToolUse: [{ matcher: 'Agent|Task|SendMessage|Workflow|Skill', hooks: [{ type: 'command', command: node, args, timeout: 5, onFailure: 'block' }] }] } };
  if (childRouting || passthrough) for (const name of ['SubagentStart', 'SubagentStop']) settings.hooks[name] = [{ matcher: '.*', hooks: [{ type: 'command', command: node, args, timeout: 5, onFailure: 'block' }] }];
  // Never onFailure: block: a session start is not the guard's to stop. Every source, as the plugin's SessionStart
  // hook offers an interactive parent's section after /clear and compaction too.
  if (passthrough && background) settings.hooks.SessionStart = [{ hooks: [{ type: 'command', command: node, args, timeout: 5 }] }];
  if (passthrough) return { refused: [], args: ['--settings', JSON.stringify(settings)], env: background ? {} : { ORBIT_ROUTER_ASSIGNMENT: assignmentFile },
    assignment: { status: 'active', passthrough: true, ...(background ? { background: true } : {}) } };
  settings.hooks.SessionStart = [{ matcher: 'startup|resume', hooks: [{ type: 'command', command: node, args: [guard, SNAPSHOT_FLAG], timeout: 5 }] }];
  return {
    refused: [],
    args: ['--model', assignment.model, ...(assignment.effort ? ['--effort', assignment.effort] : []), '--settings', JSON.stringify(settings)],
    env: { ORBIT_ROUTER_ASSIGNMENT: assignmentFile, CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: String(depth), CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS: String(concurrency) },
    assignment: { status: 'active', model: assignment.model, effort: assignment.effort ?? null },
  };
}

/** Codex: the model and effort, the removal contract, and the worker home a writable sandbox requires. */
export function codexLaunch(assignment, { writable = false, workerHome = null } = {}) {
  const refused = [];
  const native = nativeEfforts('codex', assignment.model);
  if (native && assignment.effort != null && !native.includes(assignment.effort)) refused.push(reason('effort-unsupported', 'unsupported native effort for this model'));
  const deepseek = assignment.provider === 'deepseek' || assignment.model?.startsWith('deepseek-');
  if (deepseek && !workerHome) refused.push(reason('worker-home-required', 'DeepSeek needs its dedicated provider home'));
  if (CODEX_REFUSED_EFFORTS.includes(assignment.effort)) refused.push(reason('effort-delegates', `Codex effort ${assignment.effort} delegates automatically and is never assigned`));
  if (writable && !workerHome) refused.push(reason('worker-home-required', 'a writable Codex worker needs a dedicated, logged-in CODEX_HOME; without one it would write trust into the operator\'s config'));
  if (refused.length) return { refused };
  return {
    refused,
    args: ['-m', assignment.model, ...(assignment.effort ? ['-c', `model_reasoning_effort="${assignment.effort}"`] : []),
      ...(deepseek ? ['-c', 'model_provider="deepseek"', '-c', 'model_providers.deepseek={name="deepseek",base_url="https://api.deepseek.com/",wire_api="responses",env_key="DEEPSEEK_API_KEY",requires_openai_auth=false}',
        '-c', `model_catalog_json=${JSON.stringify(`${workerHome}/models.json`)}`, '-c', 'web_search="disabled"'] : assignment.provider ? ['-c', `model_provider=${JSON.stringify(assignment.provider)}`] : []), ...CODEX_CONTRACT],
    env: workerHome ? { CODEX_HOME: workerHome } : {},
  };
}

/** Mirror has no read-only sandbox. Only an explicitly writable, pinned native route may apply these flags. */
export function mirrorLaunch(assignment, { writable = false, build = null, env = process.env } = {}) {
  const refused = [];
  if (!writable) refused.push(reason('mirror-read-only-unavailable', 'Mirror has no qualified read-only boundary'));
  // Existing activations can include a packaging label after the pinned version.
  const pinnedVersion = /^(?:mirror\s+)?(\d+\.\d+\.\d+)(?:\s|$)/.exec(build)?.[1];
  if (pinnedVersion !== MIRROR_CHECKED.version) {
    try { probeMirrorBuild(build, env); }
    catch { refused.push(reason('mirror-build-unqualified', 'Mirror requires a qualified CLI and isolation payload')); }
  }
  if (assignment.provider !== 'reflection' || assignment.model !== 'Beam-1.0-501B-A23B') refused.push(reason('mirror-provider-unqualified', 'the native tool route is Reflection Beam'));
  if (assignment.effort != null && !REASONING_EFFORTS.includes(assignment.effort)) refused.push(reason('effort-unsupported', 'Mirror does not support this effort'));
  return refused.length ? { refused } : { refused, args: ['--api', assignment.provider, '--model', assignment.model,
    ...(assignment.effort ? ['--reasoning-effort', assignment.effort] : [])], env: { MIRROR_SKIP_UPDATE: '1' } };
}
/**
 * Antigravity has no read-only sandbox and runs only the pinned Gemini profiles, on the checked release, under a
 * dedicated worker home. The arguments are the model and effort; the adapter (lib/antigravity-adapter.mjs) adds the
 * rest of the launch, so no Antigravity flag is spelled here twice.
 */
export function antigravityLaunch(assignment, { writable = false, workerHome = null, build = null } = {}) {
  const refused = [];
  if (!writable) refused.push(reason('antigravity-read-only-unavailable', 'Antigravity has no qualified read-only boundary'));
  if (parseVersion(build) !== AGY_CHECKED.version) refused.push(reason('antigravity-build-unqualified', `Antigravity requires agy ${AGY_CHECKED.version}, observed ${build ?? 'unknown'}`));
  if (!workerHome) refused.push(reason('worker-home-required', `Antigravity needs its dedicated ${assignment.provider ?? 'google'} worker home`));
  if (!['google', 'google-sub'].includes(assignment.provider)) refused.push(reason('antigravity-provider-unqualified', 'the Antigravity route is the Gemini API (google) or Google subscription (google-sub)'));
  const native = nativeEfforts('antigravity', assignment.model);
  if (assignment.effort != null && !(native ?? AGY_EFFORTS).includes(assignment.effort)) refused.push(reason('effort-unsupported', 'the Gemini slug names another effort'));
  const authMode = assignment.provider === 'google-sub' ? 'subscription' : 'api-key';
  return refused.length ? { refused } : { refused, args: ['--model', assignment.model, ...(assignment.effort ? ['--effort', assignment.effort] : [])],
    env: authMode === 'subscription' ? { ORBIT_AGY_AUTH_MODE: 'subscription' } : {}, workerHome };
}
/** The executable a harness's build is probed and launched by: its id, except Antigravity's `agy`. */
export const harnessCommand = harness => harness === 'antigravity' ? AGY_CHECKED.command : harness;

/**
 * The environment a build probe runs `<harness> --version` in. Antigravity's runs under its worker home with the
 * update check off, as every agy launch does, so a probe never touches the operator's ~/.gemini or moves the release.
 */
export const probeEnv = (harness, env, homes = {}) => harness === 'antigravity'
  ? workerEnv(env, homes.google ?? homes['google-sub'] ?? env.HOME, { authMode: !homes.google && homes['google-sub'] ? 'subscription' : 'api-key' }) : env;

export function observedMirror(rows = []) {
  const inference = (rows ?? []).find(r => r?.inference?.model)?.inference;
  return inference ? { model: inference.model, provider: inference.api ?? null, effort: inference.reasoning_effort ?? inference.effort ?? null } : null;
}

/** Claude builds observed to emit the native OAuth shape below (docs/ROUTER.md; 2.1.310 was never observed). */
export const OAUTH_CONTEXT_BUILDS = new Set(['2.1.309', '2.1.311', '2.1.328', '2.1.330']);

/** What a Claude session applied: its first API request's model and output_config.effort, from transcript rows. */
export function observedClaude(rows = [], checkedBuild = null) {
  const request = rows.find((r) => r?.type === 'api-request' && r.params);
  // The qualified Claude builds omit provider on native requests. Its credential_org attachment is emitted
  // only by the Claude.ai OAuth path; correlate that native context with this request, not the
  // requested assignment or model name. Other builds/transports remain unknown.
  const oauthContext = (OAUTH_CONTEXT_BUILDS.has(request?.version) || typeof request?.version === 'string' && checkedBuild === request.version + ' (Claude Code)') && typeof request.sessionId === 'string' && request.sessionId.length > 0
    && Array.isArray(request.params.betas) && request.params.betas.includes('oauth-2025-04-20')
    && rows.slice(0, rows.indexOf(request)).some(r => r?.type === 'attachment'
      && r.version === request.version && r.sessionId === request.sessionId && r.agentId === request.agentId
      && r.attachment?.type === 'credential_org'
      && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(r.attachment.organizationUuid ?? ''));
  const provider = request?.provider ?? (oauthContext ? 'anthropic' : null);
  return request ? { model: request.params.model ?? null, effort: request.params.output_config?.effort ?? null,
    ...(provider ? { provider } : {}) } : null;
}

/** What a Codex session applied: its first turn context's model and effort, from rollout rows. */
export function observedCodex(rows = []) {
  const turn = rows.find((r) => r?.type === 'turn_context');
  const provider = turn?.payload?.model_provider ?? rows.find(r => r?.type === 'session_meta')?.payload?.model_provider;
  return turn ? { model: turn.payload?.model ?? null, effort: turn.payload?.effort ?? null,
    ...(provider ? { provider } : {}) } : null;
}

/** Roster ids carry a context suffix the API does not echo (claude-opus-5-5[1m] is sent as claude-opus-5-5). */
const sameModel = (requested, applied) => requested === applied || typeof requested === 'string' && requested.replace(/\[[^\]]*\]$/, '') === applied;

/**
 * The durable-plan receipt for one attempt: requested versus applied. A default effort is never recorded as the
 * requested one: with no requested effort, the applied effort is reported as observed, and only a model mismatch,
 * or a requested effort the harness did not apply, is a mismatch. No observation is unknown, never confirmed.
 */
export function launchReceipt({ attempt_id, dispatch_key, step_id, decision_revision, receipt_ref, harness, requested, observed }) {
  const actual = observed ? { provider: harness, model: observed.model, effort: observed.effort ?? null,
    ...(observed.provider ? { model_provider: observed.provider } : {}) } : null;
  let observation = 'unknown';
  if (observed?.model) {
    if (requested.model != null) {
      const different = !sameModel(requested.model, observed.model)
        || (requested.provider && observed.provider && requested.provider !== observed.provider)
        || (requested.effort && observed.effort && requested.effort !== observed.effort);
      const missing = (requested.provider && !observed.provider) || (requested.effort && !observed.effort);
      observation = different ? 'mismatch' : missing ? 'unknown' : 'confirmed';
    }
  }
  return { attempt_id, dispatch_key, step_id, decision_revision, receipt_ref, actual: observation === 'unknown' ? null : actual, observation };
}
