// Codex successful whole-array capture and boundary restoration. No goal, launch or provider-setting writes.
import fs from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { readPlan, writePlan, planIdentity, planPaths, readBoundedJson, PlanError } from './durable-plan-store.mjs';
import { plainData } from './durable-plan.mjs';
import { capsule } from './durable-plan-claude.mjs';
import { discover, fallback } from './durable-plan-codex-capability.mjs';

const sha = x => createHash('sha256').update(x).digest('hex');
const ID = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,199}$/;
const SESSION = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,150}$/;
export const CAPSULE_LIMIT = 4096;
const say = (event, text) => ({ hookSpecificOutput: { hookEventName: event, additionalContext: text } });
const same = (a, b) => a.kind === b.kind && a.id === b.id;

export function attachment(plan, sessionId, env = process.env) {
  const writer = { provider: 'codex', session_id: sessionId };
  const named = env.ORBIT_PLAN_BINDING;
  const parts = /^(task|run|initiative):(.+)$/.exec(named ?? '');
  const wanted = parts ? { kind: parts[1], id: parts[2] } : null;
  if (named && (!wanted || !plan.bindings.some(b => same(b, wanted)))) return { reason: 'wrong-task' };
  const attached = plan.attachments.find(a => a.writer.provider === 'codex' && a.writer.session_id === sessionId && (!wanted || same(a.binding, wanted)));
  if (attached) return { writer, binding: attached.binding, attach: false };
  // A new thread, including clear, needs an explicit authorized identity; cwd and /goal are insufficient.
  return wanted ? { writer, binding: wanted, attach: true } : { reason: 'unattached thread; explicit authorized task binding required' };
}

/** Stable mapping is explicit in the native string: [orbit-step:canonical-id] Presentation title. */
export function captureSteps(plan, payload) {
  if (payload.hook_event_name !== 'PostToolUse' || payload.tool_name !== 'update_plan' || payload.tool_response !== 'Plan updated') return { ignored: true };
  const rows = payload.tool_input?.plan;
  if (!Array.isArray(rows) || rows.length > 256) return { withheld: 'invalid or truncated replacement array' };
  const eventId = payload.tool_use_id;
  if (typeof eventId !== 'string' || !ID.test(eventId)) return { withheld: 'missing event identity' };
  const seen = new Set(), steps = [];
  let unmapped = 0;
  for (const [index, row] of rows.entries()) {
    if (!row || Object.keys(row).some(k => !['step', 'status'].includes(k)) || typeof row.step !== 'string' ||
      !row.step.trim() || row.step.length > 4096 || !['pending', 'in_progress', 'completed'].includes(row.status)) return { withheld: 'invalid replacement step' };
    const match = /^\[orbit-step:([^\]]+)\]\s+(.+)$/s.exec(row.step);
    if (row.step.includes('orbit-step:') && !match) return { withheld: 'ambiguous stable-step marker; reconcile with orbit plan update' };
    let id, text;
    if (match) {
      id = match[1]; text = match[2];
      if (!ID.test(id) || text.includes('orbit-step:') || !plan.steps.some(s => s.id === id && s.status !== 'deleted')) return { withheld: 'unknown, deleted or ambiguous stable-step marker' };
    } else {
      // Identity of a NEW step only, never a position-to-old-step or title match.
      id = `codex-${sha(payload.session_id + '\0' + eventId + '\0' + index).slice(0, 24)}`;
      text = row.step; unmapped++;
      if (plan.steps.some(s => s.id === id)) return { withheld: 'event identity collision' };
    }
    if (seen.has(id)) return { withheld: 'duplicate stable-step marker' };
    seen.add(id); steps.push({ id, text, status: row.status });
  }
  if (steps.filter(s => s.status === 'in_progress').length > 1) return { withheld: 'two current steps' };
  return { steps, warning: unmapped && plan.extensions.routing ? 'Unmapped native steps have no routing reference. Old assignments remain in history, withheld for deleted steps.' : null };
}

// Cache is disposable and never decides attachment or execution eligibility.
function cache(ctx, value = undefined) {
  const { directory } = planPaths(ctx.identity, { home: ctx.home });
  const dir = join(directory, 'codex-delivered'), file = join(dir, sha(ctx.sessionId) + '.json');
  if (value === undefined) {
    try { return readBoundedJson(file, 4096, { privateMode: true }); } catch { return null; }
  }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const s = fs.lstatSync(dir);
  if (s.isSymbolicLink() || !s.isDirectory() || s.uid !== process.getuid() || (s.mode & 0o077)) throw new PlanError('invalid', 'untrusted delivery cache');
  const temp = join(dir, '.write-' + randomUUID());
  fs.writeFileSync(temp, JSON.stringify(value), { mode: 0o600, flag: 'wx' }); fs.renameSync(temp, file);
}

export async function handleHook(payload, { env = process.env, home = homedir(), capability } = {}) {
  if (!payload || !['SessionStart', 'UserPromptSubmit', 'PostToolUse'].includes(payload.hook_event_name) ||
    !SESSION.test(payload.session_id ?? '') || typeof payload.cwd !== 'string' || !payload.cwd.startsWith('/')) return null;
  const event = payload.hook_event_name;
  if (event === 'SessionStart' && !['startup', 'resume', 'clear', 'compact'].includes(payload.source)) return null;
  if (event === 'PostToolUse' && (payload.tool_name !== 'update_plan' || payload.tool_response !== 'Plan updated')) return null;
  try {
    plainData(payload);
    if (!fs.existsSync(join(home, '.local/state/orbit/plans'))) return null;
    const { identity, branch } = planIdentity(payload.cwd);
    const ctx = { cwd: payload.cwd, identity, sessionId: payload.session_id, home };
    let plan;
    try { ({ plan } = readPlan(ctx)); }
    catch (e) {
      if (e instanceof PlanError && e.code === 'missing') {
        const old = cache(ctx);
        if (old?.plan_id) { cache(ctx, {}); return say(event, 'Orbit plan retired or replaced; disregard previously restored steps. /goal unchanged.'); }
        return null;
      }
      throw e;
    }
    if (plan.branch !== branch) return say(event, 'Orbit plan withheld: stale branch. Read orbit plan show --json.');
    const at = attachment(plan, payload.session_id, env);
    if (at.reason) return say(event, `Orbit plan withheld: ${at.reason}. ${fallback}`);
    // Discover actual installed client, never trust a version/tool flag in the inbound event.
    const cap = capability ?? await discover({ cwd: identity.worktree, env });
    if (!cap.supported) return say(event, `Orbit plan native adapter unavailable: ${cap.reason}. ${fallback}`);
    // A failed/invalid tool event cannot attach a new thread or add any revision.
    const eventId = `codex:${sha(payload.session_id + '\0' + payload.tool_use_id)}`;
    if (event === 'PostToolUse' && at.attach) return say(event, 'Orbit plan not updated: explicitly attach this authorized thread before capture.');
    if (event === 'PostToolUse') {
      const { revisions } = readPlan({ ...ctx, history: true });
      if (revisions.some(r => r.event.id === eventId)) return null;
      const base = cache(ctx);
      if (base?.plan_id !== plan.plan_id || base.revision !== plan.revision) {
        return say(event, 'Orbit plan not updated: stale or unknown delivered plan revision. Restore the latest revision at a prompt or session boundary, then reconcile the native array.');
      }
    }
    const result = event === 'PostToolUse' ? captureSteps(plan, payload) : null;
    if (result?.withheld) return say(event, `Orbit plan not updated: ${result.withheld}. ${fallback}`);
    if (at.attach) {
      plan = writePlan('attach', { writer: at.writer, binding: at.binding, reason: 'Codex launched for explicit task identity' },
        { ...ctx, planId: plan.plan_id, expectedRevision: plan.revision }).plan;
    }
    if (event === 'PostToolUse') {
      const { revisions } = readPlan({ ...ctx, history: true });
      if (revisions.some(r => r.event.id === eventId)) return null;
      if (!result?.steps) return null;
      const last = revisions.at(-1);
      if (last.revision !== plan.revision) throw new PlanError('stale', 'plan changed during capture; reread and reconcile');
      const written = writePlan('update', { writer: at.writer, reason: 'Codex update_plan succeeded', event_id: eventId, steps: result.steps },
        { ...ctx, planId: plan.plan_id, expectedRevision: plan.revision }).plan;
      const old = cache(ctx);
      if (old?.plan_id === plan.plan_id && old.revision === plan.revision) cache(ctx, { plan_id: written.plan_id, revision: written.revision });
      return result.warning ? say(event, result.warning) : null;
    }
    const old = cache(ctx);
    if (event === 'UserPromptSubmit' && old?.plan_id === plan.plan_id && old.revision === plan.revision) return null;
    const guidance = 'Native update_plan: prefix each existing step with [orbit-step:<id>] to retain stable mapping; unmarked steps are NEW. Real requirement changes use orbit plan update with semantic_change. /goal objective, status, budget and continuation are user-controlled and unchanged. This checklist is not dispatch permission; retain old receipts and revalidate scope, qualification, capabilities, authority and availability before execution. Full routing history: orbit plan show --json.';
    const text = capsule(plan, { binding: at.binding, why: `Codex ${payload.source ?? 'changed revision'}`, nativeGuidance: guidance, limit: CAPSULE_LIMIT });
    cache(ctx, { plan_id: plan.plan_id, revision: plan.revision });
    return say(event, text);
  } catch (e) {
    return say(event, `Orbit plan withheld: ${e instanceof PlanError ? e.code : 'local I/O failed'}. Reread orbit plan show --json; do not blindly retry. /goal unchanged.`);
  }
}
