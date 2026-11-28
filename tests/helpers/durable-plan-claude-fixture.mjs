// The real plugin hook run as a child process, with the stdin JSON Claude Code sends, against a fixture HOME and
// Git worktrees (tests/helpers/durable-plan-fixture.mjs). Payload shapes are those Claude Code 2.1.309 sent in the
// real-client smoke (docs/DURABLE-PLAN.md#real-client-smoke): SessionStart carries no model field.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { fixture as planFixture, task, firstCreate } from './durable-plan-fixture.mjs';
import { spawnExited } from './child-status.mjs';

export const HOOK = resolve('plugin/hooks/durable-plan.mjs');
// The hook's parent is the Claude process it runs under: here, this test process, unless run through `via`.
export const claudeWriter = (session, pid = process.pid) => ({ provider: 'claude', session_id: `${session}@${pid}` });

export function claudeFixture(t) {
  const f = planFixture(t);
  const env = { ...f.env, CLAUDE_CODE_ENABLE_TODO_TOOLS: '', CLAUDE_CODE_TASK_LIST_ID: '', ORBIT_PLAN_BINDING: '' };
  for (const k of Object.keys(env)) if (env[k] === '') delete env[k];
  /** Run the hook; `via` spawns it through another node process, so its Claude pid differs. */
  function hook(payload, { extra = {}, via = false } = {}) {
    const input = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const e = { ...env, ...extra };
    if (!via) return spawnExited(process.execPath, [HOOK], { env: e, input, encoding: 'utf8', timeout: 20000 });
    const wrapper = `const r=require('node:child_process').spawnSync(process.execPath,[${JSON.stringify(HOOK)}],{input:${JSON.stringify(input)},encoding:'utf8'});process.stdout.write(r.stdout);process.stderr.write(r.stderr);process.exit(r.status??9)`;
    return spawnExited(process.execPath, ['-e', wrapper], { env: e, encoding: 'utf8', timeout: 20000 });
  }
  function hookAsync(payload, extra = {}) {
    return new Promise((done, reject) => {
      const p = spawn(process.execPath, [HOOK], { env: { ...env, ...extra }, stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '', stderr = '';
      p.stdout.on('data', c => { stdout += c; }); p.stderr.on('data', c => { stderr += c; });
      p.on('error', reject); p.on('exit', status => done({ status, stdout, stderr }));
      p.stdin.end(JSON.stringify(payload));
    });
  }
  const ok = r => { assert.equal(r.status, 0, r.stderr); return r.stdout.trim() ? JSON.parse(r.stdout) : null; };
  const json = (args, input, cwd) => { const r = f.cli(args, input, cwd); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const show = (cwd = f.worktree) => json(['show', '--json'], undefined, cwd).plan;
  const history = (cwd = f.worktree) => json(['history', '--json'], undefined, cwd).revisions;
  const recordBytes = (cwd = f.worktree) => { const r = f.cli(['show', '--json'], undefined, cwd); return r.status === 0 ? readFileSync(JSON.parse(r.stdout).record, 'utf8') : null; };
  /** Seed a plan owned by `writer`; steps default to build (current) and verify. */
  function seed({ writer = claudeWriter('S1'), cwd = f.worktree, steps, extensions } = {}) {
    return json(firstCreate, {
      writer, reason: 'Seeded fixture plan', goal: { text: 'Ship the fixture', source: { kind: 'task', ref: task.id } }, bindings: [task],
      steps: steps ?? [{ id: 'build', text: 'Build', status: 'in_progress' }, { id: 'verify', text: 'Verify', status: 'pending' }],
      ...(extensions ? { extensions } : {}),
    }, cwd).plan;
  }
  /** An explicit CLI mutation (another writer, the agent's fallback, or the router's revise/receipt). */
  function mutate(op, input, cwd = f.worktree) {
    const p = show(cwd);
    return json([op, '--plan', p.plan_id, '--expected-revision', String(p.revision), '--input', '-', '--json'], input, cwd).plan;
  }
  const base = (session, cwd = f.worktree) => ({ session_id: session, transcript_path: `/tmp/${session}.jsonl`, cwd });
  const start = (source, session, extra = {}) => ({ ...base(session, extra.cwd), hook_event_name: 'SessionStart', source, ...extra });
  const prompt = (session, extra = {}) => ({ ...base(session, extra.cwd), hook_event_name: 'UserPromptSubmit', prompt: 'continue', ...extra });
  let uses = 0;
  const post = (session, tool_name, tool_input, tool_response, extra = {}) => ({
    ...base(session, extra.cwd), hook_event_name: 'PostToolUse', tool_name, tool_input, tool_response, tool_use_id: `toolu_${++uses}`, ...extra,
  });
  const create = (session, id, subject, extra) => post(session, 'TaskCreate', { subject, description: subject }, { task: { id, subject } }, extra);
  const update = (session, taskId, fields, extra) => post(session, 'TaskUpdate', { taskId, ...fields }, {
    success: true, taskId, updatedFields: Object.keys(fields), ...(fields.status ? { statusChange: { from: 'pending', to: fields.status } } : {}),
  }, extra);
  return { ...f, env, hook, hookAsync, ok, show, history, recordBytes, seed, mutate, start, prompt, post, create, update, exists: existsSync };
}

/**
 * A deterministic stand-in for the model's next action: it takes the restored capsule's current step and writes it
 * as the action marker, as the real-client probe's agent wrote the restored marker. No capsule: no action.
 */
export function nextAction(context) {
  const m = /^Current: \[([^\]]+)\] ("(?:[^"\\]|\\.)*")$/m.exec(context ?? '');
  return m ? { step: m[1], text: JSON.parse(m[2]) } : null;
}
