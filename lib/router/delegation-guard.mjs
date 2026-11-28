#!/usr/bin/env node
// delegation-guard.mjs: the fail-closed Claude PreToolUse hook a routed launch installs (docs/ROUTER.md, "Launch
// adapters"; qualified by the v2 probes, docs/research/model-routing-probes.md). It reads the launch's assignment from
// the file $ORBIT_ROUTER_ASSIGNMENT names, or, for a task session's passthrough hooks, from the file their own
// `--assignment` argument names: `{ status, model, effort }`. A background parent's (`background: true`) answers only
// its own job's session, and its SessionStart hook offers the delegation section. Forks inherit the parent's tuple, so they are
// denied; so are remote isolation, Workflow and SendMessage. A Skill is denied unless every file that could answer its
// name is readable, starts no agent and is the file the session started with (skill-resolution.mjs): as the session
// starts, this hook records what answers each name. Any other child is rewritten to the assignment.
// A revoked or missing assignment, or unreadable input, denies: the launch's settings mark this hook onFailure: block.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { delegationBrief, nativeChild, nativeLifecycle, ownsParent, readParent } from './children.mjs';
import { ASSIGNMENT_FLAG } from './launch.mjs';
import { resolveSkill, skillSnapshot, snapshotFile } from './skill-resolution.mjs';
import { writeAtomic } from '../../plugin/lib/state.mjs';

export const DELEGATION_TOOLS = /^(Agent|Task|SendMessage|Workflow|Skill)$/;
// The Agent tool takes a family alias, not a roster id (claude-opus-5-5[1m] → opus).
const ALIASES = ['opus', 'sonnet', 'haiku', 'fable'];
export const agentAlias = (model) => ALIASES.find((a) => typeof model === 'string' && model.includes(a)) ?? null;

/**
 * The hook's answer for one PreToolUse payload: null to stay silent, else `{ decision, reason, updatedInput? }`.
 * `launch` is what a Skill call is resolved against: `{ env, launchedAt, client, snapshot }`.
 */
export function guardDecision(event, assignment, launch = {}) {
  if (event?.hook_event_name !== 'PreToolUse' || !DELEGATION_TOOLS.test(event.tool_name ?? '')) return null;
  const deny = (reason) => ({ decision: 'deny', reason: `router: ${reason}` });
  const input = event.tool_input ?? {};
  // An interactive parent's passthrough guard leaves the operator's own delegation alone: only an `orbit-child:` call
  // is the Router's. A revoked or missing assignment still refuses that call below.
  if (assignment?.passthrough === true && !String(input.description ?? '').startsWith('orbit-child:')) return null;
  if (!assignment || assignment.status !== 'active') return deny(`assignment ${assignment?.status ?? 'missing'}; delegation refused`);
  // A background parent belongs to its job's session: a fork or copy started from the same flags runs this hook too.
  if (assignment.background && launch.owned !== true) return deny('parent-owner: this session does not own the background parent');
  if (event.tool_name === 'Skill') {
    // Silent when it passes, so Claude's own permission rules still decide; an agent it asks for comes back here.
    const skill = resolveSkill({ ...launch, input, cwd: event.cwd, projectDir: launch.env?.CLAUDE_PROJECT_DIR });
    return skill.ok ? null : deny(`Skill ${skill.name}: ${skill.code}: ${skill.detail}`);
  }
  if (!['Agent', 'Task'].includes(event.tool_name)) return deny(`${event.tool_name} is not a qualified delegation route`);
  if (input.subagent_type === 'fork') return deny('a fork inherits the parent tuple, not the assignment');
  if (input.isolation === 'remote') return deny('remote isolation leaves the qualified boundary');
  let selected = assignment;
  let childPrompt = null, childType = null;
  if (assignment.children) {
    try {
      const child = nativeChild(assignment.children.parent, input);
      if (!child.choice) return deny(child.reasons.map(r => `${r.code}: ${r.detail}`).join('; '));
      selected = child.choice;
      childPrompt = child.brief;
      childType = child.subagentType;
    } catch (e) { return deny(e.message); }
  }
  const alias = agentAlias(selected.model);
  if (!alias) return deny(`the assigned model ${JSON.stringify(assignment.model)} has no Agent alias`);
  const updatedInput = { ...input, model: alias, run_in_background: false };
  if (childPrompt) updatedInput.prompt = childPrompt;
  // A read-only child's type is the read-only agent; an unknown type fails the call in Claude Code, so it stays closed.
  if (childType) updatedInput.subagent_type = childType;
  if (selected.effort) updatedInput.effort = selected.effort; else delete updatedInput.effort;
  return { decision: 'allow', reason: 'router: assignment applied', updatedInput };
}

/** The command line of the client running this hook, or null when ps cannot say. */
function clientCommand() {
  const r = spawnSync('ps', ['-ww', '-o', 'args=', '-p', String(process.ppid)], { encoding: 'utf8', timeout: 2000 });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

/**
 * The snapshot this client's start recorded, or null: one another client took (an earlier run of a resumed session)
 * says nothing about what this one loaded. resolveSkill decides whether one was due.
 */
function readSnapshot(assignmentFile) {
  try {
    const snapshot = JSON.parse(readFileSync(snapshotFile(assignmentFile), 'utf8'));
    return snapshot?.client === process.ppid ? snapshot : null;
  } catch { return null; }
}

/**
 * The assignment file this hook answers for: the one its own command names (a passthrough launch, launch.mjs), else
 * the one the launch's environment names. A session's process need not have the launch's environment.
 */
export function assignmentPath(argv = [], env = {}) {
  const at = argv.indexOf(ASSIGNMENT_FLAG);
  return (at >= 0 && argv[at + 1]) || env.ORBIT_ROUTER_ASSIGNMENT;
}

/** Whether `session` owns the background parent an assignment names; true for any other assignment. */
function owner(assignment, session) {
  if (!assignment?.background) return { owned: true, parent: null };
  try { const parent = readParent(assignment.children.parent); return { owned: ownsParent(parent, session), parent }; }
  catch { return { owned: false, parent: null }; }
}

function main(env = process.env, argv = process.argv.slice(2)) {
  const assigned = assignmentPath(argv, env);
  let raw = '';
  process.stdin.on('data', (d) => { raw += d; }).on('end', () => {
    let event;
    try { event = JSON.parse(raw); } catch { process.stderr.write('router: unreadable hook input'); process.exitCode = 2; return; }
    let assignment = null;
    try { assignment = JSON.parse(readFileSync(assigned, 'utf8')); } catch { /* missing: denied below */ }
    // A passthrough hook names its assignment in its own arguments, and routes nothing but orbit-child: calls. One whose
    // file is gone (a removed checkout, a cleaned folder) grants no child and leaves the operator's own subagents alone.
    if (!assignment && argv.includes(ASSIGNMENT_FLAG)) assignment = { status: 'missing', passthrough: true };
    const { owned, parent } = owner(assignment, event.session_id);
    if (assignment?.children && ['SubagentStart', 'SubagentStop'].includes(event.hook_event_name)) {
      if (!owned) return; // another session's subagent is not this parent's child
      try { nativeLifecycle(assignment.children.parent, event, { env }); }
      catch (e) { process.stderr.write(`router: child receipt held: ${e.message}`); process.exitCode = 1; }
      return;
    }
    // A background parent's session learns it may delegate from this hook, the one that knows its assignment: on every
    // source, as the plugin's SessionStart hook tells an interactive parent's (plugin/hooks/operations-list.mjs).
    if (event.hook_event_name === 'SessionStart' && assignment?.background) {
      if (owned && parent?.status === 'active' && assignment.status === 'active') {
        process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart',
          additionalContext: delegationBrief({ harness: 'claude', limit: parent.grant.limit, native: true, passthrough: true, background: true }) } }));
      }
      return;
    }
    // A fresh client reads the skill folders as it starts; compacting or clearing a session reads nothing new, and a
    // client that already has its record keeps it, so nothing later in the run can take a new one.
    if (event.hook_event_name === 'SessionStart') {
      if (assignment?.status !== 'active' || assignment.passthrough || !['startup', 'resume'].includes(event.source)) return;
      if (readSnapshot(assigned)) return;
      const file = snapshotFile(assigned);
      try { writeAtomic(file, `${JSON.stringify({ client: process.ppid, ...skillSnapshot({ cwd: event.cwd, projectDir: env.CLAUDE_PROJECT_DIR, env }) })}\n`); }
      catch (e) {
        rmSync(file, { force: true });
        process.stderr.write(`router: no skill snapshot, so no skill will load: ${e.message}`); process.exitCode = 1;
      }
      return;
    }
    const launch = { owned, ...(event.tool_name === 'Skill' && assignment && assignment.status !== 'missing'
      ? { env, launchedAt: statSync(assigned).mtimeMs, client: clientCommand(), snapshot: readSnapshot(assigned) } : {}) };
    const answer = guardDecision(event, assignment, launch);
    if (!answer) return;
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: answer.decision,
      permissionDecisionReason: answer.reason, ...(answer.updatedInput ? { updatedInput: answer.updatedInput } : {}) } }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
