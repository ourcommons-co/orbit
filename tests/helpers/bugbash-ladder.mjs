// A scratch project for the bugbash ladder (docs/BUGBASH.md, "Bash"): a main checkout whose backlog holds one bugbash
// initiative over one bug, a worktree holding that bug's pending reproducer as `orbit bugbash approve` commits it, a
// temporary HOME, an activation with G5 on every harness, and a Router decision offering every profile the ladder names.
// The operator's exception is recorded through lib/router/grants.mjs, as `orbit router grant bugbash` records it.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { spawnExited } from './child-status.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { pendingTest } from '../../ops/bugbash_approve.mjs';
import { freezeAcceptance } from '../../lib/router/completion.mjs';
import { recordGrant, withdrawGrant } from '../../lib/router/grants.mjs';
import { POLICY_VERSION, RECOVERY, profileById, profileConfig } from '../../lib/router/profiles.mjs';
import { STATE_RECORD_FILE } from '../../lib/state-record.mjs';
import { beginRouted, completeWorker, recoveryRoute } from '../../ops/dispatch_headless.mjs';

export const EN = 'EN-BUGBASHINIT1', BF = 'BF-BUGBASHBUG01', ORDINARY = 'BF-ORDINARYBUG1';
export const LADDER = Object.freeze(['sonnet-high', 'opus-high', 'astra-high']);
export const TEST = 'tests/bugbash/run-F1.test.mjs', REPRODUCER = 'tests/bugbash/run-F1.reproducer.mjs';
export const CRITERION = `node --test ${TEST} && ! grep -q bugbash-pending ${TEST}`;
const FUTURE = '2099-01-01T00:00:00.000Z';

const task = (fm) => `---\n${stringify(fm)}---\n\nA fixture task.\n`;
const g5 = (surface) => ({ verdict: 'excepted', seat: 'operator', reference: 'grant', surface, expires_at: FUTURE, policy: POLICY_VERSION, scope: 'verified-implementation-recovery', max_attempts: 2 });

/** The project, with no exception recorded yet. `policy` overrides the initiative's bugbash policy. */
export function ladderProject(t, { policy = {}, members = [BF] } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bugbash-ladder-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), wt = join(base, 'wt'), home = join(base, 'home');
  for (const d of [join(main, 'backlog'), join(wt, 'tests/bugbash'), home]) mkdirSync(d, { recursive: true });
  const full = { maxAttempts: 3, ladder: [...LADDER], rungReserveUsd: Object.fromEntries(LADDER.map((p) => [p, 5])), budgetUsdPerBug: 30, budgetUsdPerBash: 60, exceptionExpires: FUTURE, ...policy };
  writeFileSync(join(main, 'backlog', `${EN.toLowerCase()}.md`), task({ id: EN, title: 'Bugbash run: 1 bug', type: 'EN', kind: 'docs', status: 'TODO', owner: 'agent', depends_on: members,
    bugbash: { run: 'run', hunter: 'codex', checker: 'claude', approved: { by: 'operator', at: '2026-12-08T00:00:00.000Z', command: 'orbit bugbash approve run' }, policy: full } }));
  for (const id of [BF, ORDINARY]) {
    writeFileSync(join(main, 'backlog', `${id.toLowerCase()}.md`), task({ id, title: `bug ${id}`, type: 'BF', kind: 'bugfix', status: 'TODO', owner: 'agent', depends_on: [],
      acceptance_criteria: [{ id: 'AC1', covers: 'regression-test', text: 'the reproducer passes un-marked', check: { command: CRITERION, expected_exit: 0 } }] }));
  }
  const finding = { id: 'F1', title: 'the bug', reproducer: { path: 'reproducers/r.mjs', command: 'node reproducers/r.mjs' } };
  writeFileSync(join(wt, TEST), pendingTest({ run: 'run', finding, id: BF, paths: { test: TEST, reproducer: REPRODUCER } }));
  writeFileSync(join(wt, REPRODUCER), "process.stderr.write('still broken\\n'); process.exit(1);\n");
  const acceptance = freezeAcceptance([{ id: 'AC1', covers: 'regression-test', text: 'the reproducer passes un-marked', check: { command: CRITERION, expected_exit: 0 } }], wt);
  // A nested node --test that inherits the runner's NODE_TEST_CONTEXT reports to it instead of running. The launches are
  // the initiative's own drain's (ORBIT_DRAIN_ID, as ops/drain.mjs sets it): the only place the ladder runs.
  const env = { HOME: home, PATH: process.env.PATH, ORBIT_DRAIN_ID: EN.toLowerCase() };
  const offered = [...new Set([...LADDER, ...full.ladder, ...Object.values(RECOVERY).flat()])].filter(profileById)
    .map((id) => ({ ...profileConfig(profileById(id)), admission: 'incumbent', qualification: `activation-${id}`, authority: 'operator-exception', reference: 'fixture-only' }));
  const decision = { outcome: 'selected', choice: offered.find((c) => c.profile === 'fable-medium') ?? offered[0], eligible: offered, reasons: [] };
  const activation = { reference: 'grant', expires_at: FUTURE, recovery: { max_attempts: 2, mapping: RECOVERY, authority: 'operator-exception' },
    gates: Object.fromEntries(['claude', 'codex', 'antigravity'].map((h) => [h, { G5: g5(h) }])) };
  return {
    main, wt, home, env, decision, activation, acceptance, policy: full, artifact: (id = BF) => `${wt}:${id}`,
    gatesFor: (h) => activation.gates[h] ?? {},
    except: (over = {}, now = Date.now()) => recordGrant(main, 'bugbash', { initiative: EN, 'max-attempts': String(over.maxAttempts ?? full.maxAttempts), ladder: over.ladder ?? full.ladder,
      reference: 'seedling 2026-12-05: more attempts, a ladder, then the operator', expires: over.expires ?? new Date(now + 7 * 86_400_000).toISOString() }, { now }),
    withdraw: (id) => withdrawGrant(main, 'bugbash', id, { reference: 'operator: stop the ladder' }),
  };
}

/** A subprocess boundary for verifyCompletion: node runs for real; gh reports an open pull request whose CI failed. */
export function ciFailed(cmd, args, opts) {
  if (cmd === 'gh') return { status: 0, stdout: JSON.stringify({ state: 'OPEN', url: 'https://example.invalid/pull/1', statusCheckRollup: [{ name: 'ci-ok', status: 'COMPLETED', conclusion: 'FAILURE' }] }), stderr: '' };
  return spawnExited(cmd, args, opts);
}
/** As ciFailed, with CI still running on the pull request. */
export function ciPending(cmd, args, opts) {
  if (cmd === 'gh') return { status: 0, stdout: JSON.stringify({ state: 'OPEN', url: 'https://example.invalid/pull/1', statusCheckRollup: [{ name: 'ci-ok', status: 'IN_PROGRESS' }] }), stderr: '' };
  return spawnExited(cmd, args, opts);
}

/** One launch through the dispatch's routing and its attempt record, as launchActivated makes it: { decision, attempt }. */
export function launched(f, id, { task = BF, now = Date.now(), env = f.env } = {}) {
  const { decision } = recoveryRoute({ main: f.main, task, artifact: f.artifact(task), dir: f.wt, decision: f.decision, activation: f.activation, env, now, gatesFor: f.gatesFor });
  if (decision.outcome !== 'selected') return { decision, attempt: null };
  const attempt = beginRouted({ main: f.main, task, artifact: f.artifact(task), id, choice: decision.choice, acceptance: f.acceptance, branch: 'fix', grant: 'grant',
    recovery: decision.recovery, rung: decision.bugbash?.rung ?? null, env, now });
  return { decision, attempt };
}

/** A worker's state record (orbit dispatch record), every key filled; `next_action` as given. */
export const stateRecord = (next_action) => ({ facts: ['ran'], numbers: {}, uncertainty: [], conclusion: 'stopped', next_action, changed_paths: [], ac_results: {},
  pr: null, decisions: [], left_undone: [], confidence: { value: 40, reason: 'fixture' } });

/** One worker's end, as the monitor publishes it: exit.json first, then completeWorker records it and hands off or not. */
export function ended(f, runId, { code = 0, cost = 1, execute = ciFailed, challenge = null, now = Date.now(), task = BF, env = f.env } = {}) {
  const runDir = join(f.home, 'runs', runId), launches = [];
  mkdirSync(runDir, { recursive: true });
  if (challenge) writeFileSync(join(runDir, STATE_RECORD_FILE), JSON.stringify(stateRecord(challenge)));
  const run = { id: runId, task, provider: 'claude', worktree: f.wt, requested: { harness: 'codex', pinned: false }, requested_flags: ['--dangerously-bypass-approvals-and-sandbox'],
    recovery: { main: f.main, artifact: f.artifact(task), id: runId, acceptance: f.acceptance } };
  completeWorker(runDir, run, 'Fix the bug.', { code, signal: null, usage: { input: 1 }, cost_usd: cost, env, execute, relaunch: (args) => launches.push(args), now });
  const stderr = existsSync(join(runDir, 'stderr.log')) ? readFileSync(join(runDir, 'stderr.log'), 'utf8') : '';
  return { launches, stderr };
}
