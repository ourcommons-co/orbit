// A scratch project for the bugbash ladder (docs/BUGBASH.md, "Bash"): a main checkout whose backlog holds one bugbash
// initiative over one bug, a worktree holding that bug's pending reproducer as `orbit bugbash approve` commits it, a
// temporary HOME, an activation with G5 on every harness, and a Router decision offering every profile the ladder names.
// The operator's exception is recorded through lib/router/grants.mjs, as `orbit router grant bugbash` records it.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { pendingTest } from '../../ops/bugbash_approve.mjs';
import { freezeAcceptance } from '../../lib/router/completion.mjs';
import { recordGrant, withdrawGrant } from '../../lib/router/grants.mjs';
import { POLICY_VERSION, RECOVERY, profileById, profileConfig } from '../../lib/router/profiles.mjs';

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
  // A nested node --test that inherits the runner's NODE_TEST_CONTEXT reports to it instead of running.
  const env = { HOME: home, PATH: process.env.PATH };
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
  return spawnSync(cmd, args, opts);
}
/** As ciFailed, with CI still running on the pull request. */
export function ciPending(cmd, args, opts) {
  if (cmd === 'gh') return { status: 0, stdout: JSON.stringify({ state: 'OPEN', url: 'https://example.invalid/pull/1', statusCheckRollup: [{ name: 'ci-ok', status: 'IN_PROGRESS' }] }), stderr: '' };
  return spawnSync(cmd, args, opts);
}
