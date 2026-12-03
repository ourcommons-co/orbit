#!/usr/bin/env node
import { lstatSync } from 'node:fs';
import { readPlan, writePlan, readBoundedJson, validateCitations, PlanError, LIMITS } from '../lib/durable-plan-store.mjs';
import { refuseAmendment, refuseRepeatedSteps } from '../lib/durable-plan-fence.mjs';
import { plainData, routingState } from '../lib/durable-plan.mjs';
import { operatorHelp } from '../lib/operator-help.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { claudeTaskCapability, taskListId } from '../lib/durable-plan-claude.mjs';
import { discover, hookConfiguration } from '../lib/durable-plan-codex-capability.mjs';

function readInputFile(file) {
  // lstat leaves dangling symlinks for the bounded reader's trust refusal.
  try { lstatSync(file); } catch (e) {
    if (e.code === 'ENOENT') throw new PlanError('invalid', `--input: missing file ${JSON.stringify(file)}`);
    throw e;
  }
  return readBoundedJson(file);
}

// Prints the task-list pin for this worktree's active plan, only when Claude's native task tools are on for the
// model. It sets nothing itself: the operator or launcher exports it for the Claude process it starts.
function claudeEnv(flags) {
  const options = {};
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] === '--json' && !options.json) options.json = true;
    else if (flags[i] === '--model' && !options.model && flags[i + 1] && !flags[i + 1].startsWith('--')) options.model = flags[++i];
    else throw new PlanError('invalid', 'claude-env accepts only --model <id> and --json');
  }
  const { plan } = readPlan();
  const capability = claudeTaskCapability({ model: options.model ?? process.env.ANTHROPIC_MODEL });
  const pin = capability.supported ? taskListId(plan) : null;
  if (options.json) console.log(JSON.stringify({ plan_id: plan.plan_id, revision: plan.revision, capability, task_list_id: pin }));
  else if (pin) console.log(`export CLAUDE_CODE_TASK_LIST_ID=${pin}`);
  else console.error(`orbit plan: no pin: native task tools ${capability.state} (${capability.reason}). Keep the plan with orbit plan update, or opt in for one launch with CLAUDE_CODE_ENABLE_TODO_TOOLS=1.`);
}

// Dispatch applies a stage's recorded assignment (lib/durable-plan-dispatch.mjs): resolve it for one explicit binding,
// record a new choice or revision, and write the decision file a launch site reads (docs/DURABLE-PLAN.md).
async function route(flags) {
  const options = {};
  for (let i = 0; i < flags.length; i++) {
    const key = flags[i];
    if (!['--plan', '--step', '--binding', '--input', '--out', '--json'].includes(key) || Object.hasOwn(options, key)) throw new PlanError('invalid', 'route accepts --step, --binding <kind>:<id>, --input, --out, --plan and --json');
    if (key === '--json') options[key] = true;
    else if (!flags[i + 1] || flags[i + 1].startsWith('--')) throw new PlanError('invalid', 'missing option value');
    else options[key] = flags[++i];
  }
  const binding = /^([a-z]+):(.+)$/.exec(options['--binding'] ?? '');
  if (!options['--step'] || !binding || !options['--input']) throw new PlanError('invalid', 'route needs --step, --binding <kind>:<id> and --input <file.json>');
  const input = readInputFile(options['--input']);
  // JSON carries the backlog rows as an object keyed by task id; the Router reads them as a Map.
  if (input.ctx?.rows && !(input.ctx.rows instanceof Map)) input.ctx.rows = new Map(Object.entries(input.ctx.rows));
  const { stageRoute } = await import('../lib/durable-plan-dispatch.mjs');
  const r = stageRoute({ planId: options['--plan'], stepId: options['--step'], scope: { kind: binding[1], id: binding[2] },
    request: input.request, ctx: input.ctx ?? {}, refs: input.refs ?? {}, fallbacks: input.fallbacks ?? [], writer: input.writer, reason: input.reason });
  r.decision.sources = input.sources ?? {};
  if (options['--out']) writeAtomic(options['--out'], `${JSON.stringify(r.decision)}\n`);
  if (options['--json']) console.log(JSON.stringify(r));
  else {
    const c = r.decision.choice;
    console.log(`${options['--step']}: ${r.outcome} (${r.operation})${c ? ` ${c.harness}/${c.model}@${c.effort ?? 'default'}` : ''}`);
    for (const x of r.reasons) console.log(`  ${x.code}: ${x.detail}`);
  }
  if (r.reasons.some((x) => x.code === 'plan-stale')) process.exitCode = 3;
}

// PlanFence's check before a protected action (docs/DURABLE-PLAN.md#planfence): 0 current or no citations, 3 the first
// mismatch, 5 blocked from the second on.
const VALIDATE_EXIT = { current: 0, 'no-citations': 0, 'replan-required': 3, blocked: 5 };
function validate(flags) {
  const options = {};
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] === '--json' && !options.json) options.json = true;
    else if (flags[i] === '--check' && !options.check) options.check = true;
    else if (flags[i] === '--plan' && !options.plan && flags[i + 1] && !flags[i + 1].startsWith('--')) options.plan = flags[++i];
    else throw new PlanError('invalid', 'validate accepts only --plan <id>, --check and --json');
  }
  const r = validateCitations({ planId: options.plan, check: options.check });
  if (options.json) console.log(JSON.stringify(r));
  else {
    console.log(`plan ${r.plan_id} revision ${r.revision}: ${r.state}`);
    const shown = x => (x !== null && typeof x === 'object' ? JSON.stringify(x) : x);
    for (const c of r.changed) console.log(`  ${c.input}: ${shown(c.cited)} -> ${shown(c.current)}`);
    if (r.changed.length) console.log('Reread the changed inputs, then record the new plan: orbit plan update with "replan": true.');
  }
  process.exitCode = VALIDATE_EXIT[r.state];
}

async function main(args) {
  if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(operatorHelp('plan')); return; }
  const [command, ...flags] = args;
  if (command === 'codex-capability') {
    if (flags.some(f => f !== '--json') || flags.length > 1) throw new PlanError('invalid', 'codex-capability accepts only --json');
    const capability = await discover();
    console.log(JSON.stringify({ capability, proposed_project_hooks: hookConfiguration() }, null, flags.length ? undefined : 2));
    return;
  }
  if (command === 'claude-env') return claudeEnv(flags);
  if (command === 'route') return route(flags);
  if (command === 'validate') return validate(flags);
  // The in-tab view: one frame (the status line's compact segment, the plain fallback) or the companion tab.
  if (command === 'view') return (await import('./durable_plan_view.mjs')).main(flags);
  if (!['create', 'show', 'history', 'update', 'attach', 'retire', 'replace', 'revise', 'receipt'].includes(command)) throw new PlanError('invalid', 'unknown plan command');
  const options = {};
  for (let i = 0; i < flags.length; i++) {
    const key = flags[i];
    if (!['--plan', '--expected-revision', '--input', '--json'].includes(key) || Object.hasOwn(options, key)) throw new PlanError('invalid', 'unknown or repeated option');
    if (key === '--json') options[key] = true;
    else {
      const value = flags[++i];
      if (!value || value.startsWith('--')) throw new PlanError('invalid', 'missing option value');
      options[key] = value;
    }
  }
  const reading = ['show', 'history'].includes(command);
  if (reading && (options['--input'] || options['--expected-revision'])) throw new PlanError('invalid', 'read commands accept only --plan and --json');
  let result;
  if (reading) result = readPlan({ planId: options['--plan'], history: command === 'history' });
  else {
    if (!/^(0|[1-9]\d*)$/.test(options['--expected-revision'] ?? '')) throw new PlanError('invalid', '--expected-revision is required (0 for first create)');
    const file = options['--input'];
    if (!file) throw new PlanError('invalid', '--input <file.json|-> is required');
    let input;
    if (file === '-') {
      const chunks = []; let bytes = 0;
      for await (const chunk of process.stdin) {
        bytes += chunk.length;
        if (bytes > LIMITS.input) throw new PlanError('invalid', 'input exceeds byte limit');
        chunks.push(chunk);
      }
      try { input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
      catch { throw new PlanError('invalid', 'corrupt JSON input'); }
      plainData(input);
    } else input = readInputFile(file);
    // The amendment refusals are this command's, not the store's: a native capture records what its client did.
    if (command === 'update') refuseRepeatedSteps(input);
    const fence = ['create', 'update', 'replace'].includes(command) && (command !== 'update' || input.goal !== undefined || input.steps !== undefined) ? refuseAmendment : undefined;
    result = writePlan(command, input, { planId: options['--plan'], expectedRevision: Number(options['--expected-revision']), fence });
  }
  if (options['--json']) console.log(JSON.stringify(result));
  else if (result.revisions) console.log(JSON.stringify(result, null, 2));
  else {
    const p = result.plan;
    console.log(`plan ${p.plan_id} revision ${p.revision} ${p.lifecycle}${result.replayed ? ' (event already recorded)' : ''}`);
    console.log(`worktree: ${p.identity.worktree}\ngoal: ${p.goal.text}`);
    for (const s of p.steps) console.log(`${s.status} ${s.id}: ${s.text} [routing: ${routingState(p, s.id)}]`);
    console.log(`record: ${result.record}`);
  }
}

main(process.argv.slice(2)).catch(error => {
  // Do not echo untrusted JSON or filesystem error messages into a terminal.
  const known = error instanceof PlanError;
  console.error(`orbit plan: ${known ? error.code : 'io'}: ${known ? error.message : 'local I/O failed; inspect paths and permissions, then reread before retrying'}`);
  process.exitCode = known && ['stale', 'conflict', 'uncertain', 'fence'].includes(error.code) ? 3 : known && error.code === 'missing' ? 4 : 2;
});
