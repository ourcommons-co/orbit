// Real CLI on a scratch git project; no operator HOME, chain state or inherited Orbit environment.
import { mkdirSync, writeFileSync, readFileSync, appendFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { makeProject } from './project.mjs';
import { withoutOrbitEnv } from './ops-fixture.mjs';
import { spawnExited } from './child-status.mjs';

export const RUN_CLI = path.resolve(import.meta.dirname, '../../chain/run.mjs');
export const PROGRAM_CLI = path.resolve(import.meta.dirname, '../../chain/program.mjs');
export function messageFixture(t) {
  const root = makeProject(), home = path.join(root, 'home'), runs = path.join(root, '.orbit/chain');
  const programs = path.join(root, '.orbit/programs'), programDir = path.join(programs, 'messages');
  mkdirSync(home); mkdirSync(programDir, { recursive: true });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const state = { program: 'messages', session_id: 'program-current', snapshot: {
    limits: { ask_usd_per_question: 0.5 }, stages: [{ id: 'one', lanes: [{ plan: 'plans/two-unit/PLAN.md' }] }],
  } };
  const saveProgram = () => writeFileSync(path.join(programDir, 'program.json'), JSON.stringify(state));
  saveProgram();
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_') && !k.startsWith('CLAUDE_'))),
    HOME: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude'), CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: runs,
    CHAIN_PROGRAMS_DIR: programs, CHAIN_PROGRAM_SESSION_ID: state.session_id, CHAIN_SESSION_ID: 'supervisor', CHAIN_WAIT_POLL_MS: '20',
  };
  const cmd = (args, extra = {}, cli = RUN_CLI) => spawnExited(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8', env: { ...env, ...extra } });
  const init = cmd(['init', 'plans/two-unit/PLAN.md', 'run', '--program', 'messages']);
  assert.equal(init.status, 0, init.stderr);
  const dir = path.join(runs, 'run');
  writeFileSync(path.join(dir, 'authorisation.md'), 'Fixture grant');
  const log = (event, fields, session) => cmd(['log', 'run', event, '--json', JSON.stringify(fields), ...(session === undefined ? [] : ['--session', session])]);
  assert.equal(log('supervisor-start', { run_id: 'run', first_unit: 1 }).status, 0);
  const append = (event, fields = {}) => appendFileSync(path.join(dir, 'log.jsonl'), `${JSON.stringify({ ts: new Date().toISOString(), event, session_id: 'agent', ...fields })}\n`);
  const question = (fields = {}) => ({ id: randomUUID(), to: 'supervisor', unit: null, text: 'What evidence is available?', timeout_minutes: 5, context_id: 'messages', ...fields });
  const answer = (q, fields = {}) => ({ question_id: q.id, via: 'run-dir', outcome: 'answered', text: 'The evidence says yes.', unit: q.unit, ...fields });
  const ctx = () => {
    const run = JSON.parse(readFileSync(path.join(dir, 'run.json'), 'utf8'));
    const entries = readFileSync(path.join(dir, 'log.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    return { runId: 'run', dir, run, plan: run.plan_snapshot, entries, stopFile: false };
  };
  // In-process injected transports still use the real registration and writer with isolated paths.
  const inEnv = async fn => {
    const previous = { ...process.env }; // env-allow: a snapshot of this process's own environment, restored after the test; no child
    for (const k of Object.keys(process.env)) if (!(k in env)) delete process.env[k];
    Object.assign(process.env, env);
    try { return await fn(); } finally {
      for (const k of Object.keys(process.env)) if (!(k in previous)) delete process.env[k];
      Object.assign(process.env, previous);
    }
  };
  return { root, home, runs, dir, env, cmd, log, append, question, answer, ctx, state, saveProgram, inEnv };
}
