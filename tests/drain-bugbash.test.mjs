// T-MXAB59JRSQSG: a bugbash initiative drained under its own policy (docs/BUGBASH.md, "Bash"). The ladder is the
// operator's scoped exception: these prove where the climb stops, what may land and what is recorded per rung, not that
// a higher rung rescues. The Router's attempts, the drain's judgement and both landing guards run for real over scratch
// projects; gh is the only stub (a process boundary), and node runs the reproducers for real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnExited } from './helpers/child-status.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BF, CRITERION, EN, REPRODUCER, TEST, ciFailed, ended, ladderProject, launched } from './helpers/bugbash-ladder.mjs';
import { yoloWorld } from './helpers/yolo.mjs';
import { pendingTest } from '../ops/bugbash_approve.mjs';
import { bugbashNote, bugbashState, classify, noteFor, reportText } from '../ops/drain.mjs';
import { gitIn, reproducerHoldFor } from '../ops/land.mjs';
import { attemptCost, beginAttempt, completeAttempt, readAttempts, rungBudget, rungMetrics } from '../lib/router/attempts.mjs';
import { recordGrant } from '../lib/router/grants.mjs';
import { profileById, profileConfig } from '../lib/router/profiles.mjs';
import { parse, stringify } from 'yaml';
import { drainProject } from './helpers/drain-fixture.mjs';
import { freezeAcceptance, verifyCompletion } from '../lib/router/completion.mjs';
import { context, judge } from '../plugin/lib/rule-guard.mjs';
import { SESSION_PREFIX } from '../plugin/lib/worktree-owner.mjs';

const DRAIN = EN.toLowerCase();
const row = (id, extra = {}) => ({ id, status: 'TODO', owner: 'agent', depends_on: [], kind: 'bugfix', title: `bug ${id}`,
  acceptance_criteria: [{ id: 'AC1', covers: 'regression-test', check: { command: CRITERION, expected_exit: 0 } }, { id: 'AC2', covers: 'suite-green', check: { command: 'npm test', expected_exit: 0 } }], ...extra });
const endedRow = (task, n, worktree = null) => ({ task, attempt: n, outcome: 'ended', at: '2026-12-08T00:00:00Z', ended: '2026-12-08T00:10:00Z', ...(worktree ? { worktree } : {}) });
/** The drain's judgement of one member, as a tick makes it: its rows, its attempts and its bugbash standing. */
function judged(f, attempts, { member = BF, drain = DRAIN } = {}) {
  const rows = [row(member)];
  return classify({ scope: { members: [member], folded: [] }, rows, statusOf: (id) => rows.find((r) => r.id === id)?.status ?? null, attempts,
    bugbash: (id) => bugbashState({ main: f.main, task: id, drain, worktree: f.wt, env: f.env }) }).get(member);
}

// ── AC4: the challenge stop and reproducer integrity ──

test('a challenged reproducer stops the climb', (t) => {
  const f = ladderProject(t);
  f.except();
  launched(f, 'r1');
  // The rung finds the reproducer wrong and says so with evidence, as its brief tells it to.
  ended(f, 'r1', { challenge: 'reproducer-challenged: the expectation source docs/CONFIG.md#validation was retired on 2026-12-01; the reproducer asserts the old message' });
  const [rung] = readAttempts(f.main, f.artifact()).attempts;
  assert.deepEqual([rung.failure.class, rung.failure.verified], ['reproducer-challenged', true]);
  assert.match(rung.failure.evidence, /expectation source docs\/CONFIG\.md#validation was retired/);
  // The Router will not climb from it, though two rungs are left.
  const next = launched(f, 'r2');
  assert.equal(next.decision.outcome, 'held');
  assert.deepEqual(next.decision.reasons.map((r) => r.stop), ['reproducer-challenged']);
  // The drain routes it to the operator instead of continuing it.
  const s = judged(f, [endedRow(BF, 1, f.wt)]);
  assert.equal(s.state, 'blocked');
  assert.deepEqual(s.reasons.map((r) => [r.code, r.route]), [['reproducer_challenged', 'operator']]);
  assert.match(s.reasons[0].detail, /rung 1 \(sonnet-high\) challenged the reproducer: the expectation source/);
});

/**
 * A project whose base holds a bugbash member's pending reproducer, and a worktree locked to session S1 where the fix
 * is made; `head(change)` commits a change there and returns its sha. `merge()` asks the rule guard about
 * `gh pr merge 7` from that worktree, with gh's pull request view stubbed to the worktree's head.
 */
function landingProject(t, { testScript = 'node --test' } = {}) {
  const w = yoloWorld(t);
  w.on();
  // Its own identity: a CI runner has no global git user, and the fixture must not depend on one.
  const ident = ['-c', 'user.name=Bugbash Fixture', '-c', 'user.email=bugbash@example.invalid', '-c', 'commit.gpgsign=false'];
  const git = (cwd, ...a) => { const r = spawnExited('git', [...ident, '-C', cwd, ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const base = JSON.parse(readFileSync(join(w.main, '.orbit', 'config.json'), 'utf8')).branches.base;
  const finding = { id: 'F1', title: 'the bug', reproducer: { path: 'reproducers/r.mjs', command: 'node reproducers/r.mjs' } };
  mkdirSync(join(w.main, 'tests/bugbash'), { recursive: true });
  mkdirSync(join(w.main, 'backlog'), { recursive: true });
  writeFileSync(join(w.main, TEST), pendingTest({ run: 'run', finding, id: BF, paths: { test: TEST, reproducer: REPRODUCER } }));
  writeFileSync(join(w.main, REPRODUCER), "import { readFileSync } from 'node:fs';\nif (!readFileSync('src.txt', 'utf8').includes('fixed')) { console.error('still broken'); process.exit(1); }\n");
  writeFileSync(join(w.main, 'src.txt'), 'broken\n');
  writeFileSync(join(w.main, 'package.json'), JSON.stringify({ name: 'fixture', scripts: { test: testScript } }));
  const task = (status) => `---\nid: ${BF}\nstatus: ${status}\nkind: bugfix\nacceptance_criteria:\n  - id: AC1\n    covers: regression-test\n    check:\n      command: ${CRITERION}\n      expected_exit: 0\n---\n\nThe bug.\n`;
  writeFileSync(join(w.main, 'backlog', `${BF.toLowerCase()}.md`), task('TODO'));
  git(w.main, 'add', '-A'); git(w.main, 'commit', '-qm', 'bugbash approval: pending reproducer');
  const own = join(w.main, '.claude', 'worktrees', 'own');
  git(w.main, 'worktree', 'add', '-q', '-b', 'feat/own', own);
  git(w.main, 'worktree', 'lock', '--reason', `${SESSION_PREFIX}S1`, own);
  const baseSha = git(w.main, 'rev-parse', base);
  const unmark = () => writeFileSync(join(own, TEST), readFileSync(join(own, TEST), 'utf8').replace(/, \{ todo: 'bugbash-pending: [^']*' \}/, ''));
  const head = (change) => {
    change({ own, write: (path, text) => writeFileSync(join(own, path), text), unmark, close: () => writeFileSync(join(own, 'backlog', `${BF.toLowerCase()}.md`), task('DONE')) });
    git(own, 'add', '-A'); git(own, 'commit', '-qm', 'fix attempt');
    return git(own, 'rev-parse', 'HEAD');
  };
  const prInfo = () => ({ ok: true, number: 7, headRefOid: git(own, 'rev-parse', 'HEAD'), baseRefName: base, baseRefOid: baseSha, headRefName: 'feat/own' });
  const env = { ...w.env, PATH: process.env.PATH };
  const merge = (command = 'gh pr merge 7 --merge --delete-branch') => judge({ tool_name: 'Bash', tool_input: { command }, cwd: own, session_id: 'S1' },
    context({ cwd: own, session: 'S1', env, home: w.home, checks: () => ({ ok: true, rows: [] }), required: () => true, mergeState: () => 'CLEAN', prInfo }));
  const lander = (sha) => reproducerHoldFor({ main: w.main, git: gitIn(w.main) }, { number: 7, head_sha: sha }, baseSha);
  return { ...w, own, base, baseSha, head, merge, lander, git };
}

test('an edited reproducer refuses landing', (t) => {
  const p = landingProject(t);
  // "Fixed" by rewriting the reproducer to pass, and the marker taken out: the approved verifier is gone.
  const sha = p.head(({ write, unmark, close }) => { unmark(); write(REPRODUCER, 'process.exit(0);\n'); close(); });
  assert.match(p.merge(), /PR #7: reproducer-altered: the bugbash reproducer tests\/bugbash\/run-F1\.test\.mjs or the reproducer it runs differs from the base beyond its pending marker/);
  assert.match(p.merge('gh pr merge 7 --auto --merge'), /reproducer-altered/, 'queued auto-merge is refused too');
  assert.equal(p.lander(sha).code, 'reproducer-altered', 'the lander holds the same head');
  // An edited assertion, with the reproducer untouched, is the same breach.
  const q = landingProject(t);
  const edited = q.head(({ own, unmark, close }) => { unmark(); writeFileSync(join(own, TEST), readFileSync(join(own, TEST), 'utf8').replace('assert.equal(run.status, 0', 'assert.ok(true || run.status')); close(); });
  assert.match(q.merge(), /reproducer-altered/);
  assert.equal(q.lander(edited).code, 'reproducer-altered');
  // The Router's independent check reads it as an integrity breach, never an implementation failure to climb from.
  const f = ladderProject(t);
  writeFileSync(join(f.wt, REPRODUCER), 'process.exit(0);\n');
  const verified = verifyCompletion({ dir: f.wt, acceptance: f.acceptance, env: f.env, execute: ciFailed });
  assert.deepEqual([verified.failure.class, verified.failure.verified], ['reproducer-altered', true]);
  f.except();
  launched(f, 'r1');
  ended(f, 'r1');
  assert.deepEqual(launched(f, 'r2').decision.reasons.map((r) => r.stop), ['reproducer-altered']);
  assert.deepEqual(judged(f, [endedRow(BF, 1, f.wt)]).reasons.map((r) => r.code), ['reproducer_altered']);
});

test('landing requires the reproducer active and passing', (t) => {
  // Closed with the reproducer still pending: the fix never took the marker out.
  const p = landingProject(t);
  const pending = p.head(({ close }) => close());
  assert.match(p.merge(), /reproducer-pending: the bugbash reproducer tests\/bugbash\/run-F1\.test\.mjs is still marked bugbash-pending/);
  assert.equal(p.lander(pending).code, 'reproducer-pending');
  // Un-marked, but the bug is still there: the test runs on the head and fails.
  p.head(({ unmark }) => unmark());
  assert.match(p.merge(), /reproducer-not-passing: the bugbash reproducer tests\/bugbash\/run-F1\.test\.mjs did not run and pass on the head/);
  // Fixed in the code: active, discovered, unchanged and passing on the head, so both guards let it land.
  const fixed = p.head(({ write }) => write('src.txt', 'fixed\n'));
  assert.equal(p.merge(), null);
  assert.equal(p.lander(fixed), null);
  // A test command that never reaches the test cannot be the evidence: CI would not run it.
  const q = landingProject(t, { testScript: 'node --test tests/*.test.mjs' });
  const unreached = q.head(({ unmark, write, close }) => { unmark(); write('src.txt', 'fixed\n'); close(); });
  assert.match(q.merge(), /reproducer-undiscovered: .* is not reached by the project's test command \(node --test tests\/\*\.test\.mjs\)/);
  assert.equal(q.lander(unreached).code, 'reproducer-undiscovered');
  // Completion agrees: a marker left in place is a verified failure; un-marked and passing is no failure, and it ran.
  const f = ladderProject(t);
  assert.equal(verifyCompletion({ dir: f.wt, acceptance: f.acceptance, env: f.env, execute: ciFailed }).failure.source, 'pending-reproducer-still-marked');
  writeFileSync(join(f.wt, TEST), readFileSync(join(f.wt, TEST), 'utf8').replace(/, \{ todo: 'bugbash-pending: [^']*' \}/, ''));
  assert.equal(verifyCompletion({ dir: f.wt, acceptance: f.acceptance, env: f.env, execute: ciFailed }).failure.source, 'pending-reproducer-not-passing');
  writeFileSync(join(f.wt, REPRODUCER), "process.stderr.write('still broken\\n'); process.exit(1);\n".replace('process.exit(1)', 'process.exit(0)'));
  const altered = verifyCompletion({ dir: f.wt, acceptance: f.acceptance, env: f.env, execute: ciFailed });
  assert.equal(altered.failure.class, 'reproducer-altered', 'passing by editing the reproducer is caught, not passed');
  const g = ladderProject(t);
  writeFileSync(join(g.wt, 'src.txt'), 'fixed\n');
  writeFileSync(join(g.wt, REPRODUCER), "process.stderr.write('still broken\\n'); process.exit(1);\n");
  const acceptance = freezeAcceptance(g.acceptance.map(({ check_digest, ...ac }) => ac), g.wt);
  assert.equal(acceptance[0].check_digest, g.acceptance[0].check_digest, 'the frozen digest is the approved reproducer\'s');
});

// ── AC5: the budget ──

test('an exhausted budget routes instead of climbing', (t) => {
  // $5 a rung, $8 a bug: rung 1 cost $4, so rung 2's reserve does not fit.
  const f = ladderProject(t, { policy: { budgetUsdPerBug: 8 } });
  f.except();
  launched(f, 'r1');
  ended(f, 'r1', { cost: 4 });
  const next = launched(f, 'r2');
  assert.equal(next.decision.outcome, 'held');
  assert.deepEqual(next.decision.reasons.map((r) => r.stop), ['budget-exhausted']);
  assert.match(next.decision.reasons[0].detail, /this bug has spent \$4\.00 of its \$8: rung opus-high's \$5 reserve does not fit/);
  const s = judged(f, [endedRow(BF, 1, f.wt)]);
  assert.deepEqual([s.state, s.reasons[0].code, s.reasons[0].route], ['blocked', 'budget_exhausted', 'operator'], 'routed, never retried');
  // The bash's budget counts a rung still running at its reserve, so two bugs cannot both spend its last dollars.
  const policy = f.policy;
  const tight = { ...policy, budgetUsdPerBash: 12 };
  assert.equal(rungBudget({ policy: tight, attempts: [], bash: [{ state: 'stopped', profile: 'sonnet-high', usage: { cost_usd: 3 } }], next: 'opus-high' }).ok, true);
  const raced = rungBudget({ policy: tight, attempts: [], bash: [{ state: 'stopped', profile: 'sonnet-high', usage: { cost_usd: 3 } }, { state: 'running', profile: 'opus-high' }], next: 'opus-high' });
  assert.deepEqual([raced.ok, raced.code, raced.bash_spent], [false, 'budget-exhausted', 8]);
  // A paid rung must also fit the machine's paid allowance (lib/router/budget.mjs), whatever the policy allows.
  const paid = rungBudget({ policy: { ...policy, rungReserveUsd: { ...policy.rungReserveUsd, 'neon-xhigh': 5 } }, next: 'neon-xhigh', machine: { remaining_usd: 2 } });
  assert.match(paid.detail, /paid and its \$5 reserve exceeds the machine's \$2 paid allowance left/);
});

test('unknown rung cost holds escalation instead of counting as zero', (t) => {
  const f = ladderProject(t);
  f.except();
  launched(f, 'r1');
  // A rung that reported no cost (Codex prints none, and Orbit has no rate for its tokens).
  ended(f, 'r1', { cost: null });
  assert.equal(attemptCost(readAttempts(f.main, f.artifact()).attempts[0]), null, 'unknown stays unknown');
  const next = launched(f, 'r2');
  assert.deepEqual(next.decision.reasons.map((r) => r.stop), ['cost-unknown-budget-hold']);
  assert.match(next.decision.reasons[0].detail, /rung 1 \(sonnet-high\) reported no cost .* rather than counting that spend as \$0/);
  assert.deepEqual(judged(f, [endedRow(BF, 1, f.wt)]).reasons.map((r) => [r.code, r.route]), [['cost_unknown_budget_hold', 'operator']]);
  // In the bash's total another bug's unknown rung counts at its reserve, never $0.
  const counted = rungBudget({ policy: f.policy, bash: [{ state: 'stopped', profile: 'astra-high', usage: { cost_usd: null } }], next: 'opus-high' });
  assert.equal(counted.bash_spent, 5);
});

// ── AC6: the drain's view, note and report ──

test('an ordinary drain keeps one continuation', (t) => {
  const f = ladderProject(t);
  f.except();
  // No bugbash standing (an ordinary initiative): continue once, then fail, with no bugbash reasons.
  const ordinary = (n) => classify({ scope: { members: ['T-ORDINARYTASK'], folded: [] }, rows: [row('T-ORDINARYTASK', { kind: 'docs', acceptance_criteria: [{ id: 'AC1', covers: 'docs-accurate', check: { command: 'true' } }, { id: 'AC2', covers: 'suite-green', check: { command: 'true' } }] })], statusOf: () => 'TODO',
    attempts: Array.from({ length: n }, (_, i) => endedRow('T-ORDINARYTASK', i + 1)) }).get('T-ORDINARYTASK');
  assert.equal(ordinary(1).state, 'retry');
  assert.deepEqual([ordinary(2).state, ordinary(2).reasons], ['failed', []]);
  const note = noteFor({ drain: { id: 'en-x', initiative: 'EN-X' }, task: 'T-ORDINARYTASK', attempt: 2, grantFile: 'g.md', previous: { run_dir: 'r', exit_code: 1 } });
  assert.match(note, /This is the last attempt before the task is handed to the operator\./);
  assert.doesNotMatch(note, /bugbash/);
  // The bash's own member in another drain is an ordinary drain's task too: two attempts.
  launched(f, 'r1', { env: { ...f.env, ORBIT_DRAIN_ID: 'en-another' } });
  ended(f, 'r1', { env: { ...f.env, ORBIT_DRAIN_ID: 'en-another' } });
  assert.equal(judged(f, [endedRow(BF, 1, f.wt), endedRow(BF, 2, f.wt)], { drain: 'en-another' }).state, 'failed');
  assert.deepEqual(judged(f, [endedRow(BF, 1, f.wt), endedRow(BF, 2, f.wt)], { drain: 'en-another' }).reasons, []);
});

test('a bugbash drain continues to its cap, routes the spent ladder with a failure packet, and reports each rung', (t) => {
  const f = ladderProject(t);
  f.except();
  for (const n of [1, 2]) { launched(f, `r${n}`); ended(f, `r${n}`); }
  const two = judged(f, [endedRow(BF, 1, f.wt), endedRow(BF, 2, f.wt)]);
  assert.equal(two.state, 'retry', 'two failed rungs, a third left');
  const standing = bugbashState({ main: f.main, task: BF, drain: DRAIN, worktree: f.wt, env: f.env });
  assert.deepEqual([standing.rung, standing.next, standing.attempts_left, standing.budget.bug_left_usd, standing.budget.bash_left_usd], [2, 'astra-high', 1, 28, 60]);
  // The dispatch note carries the policy, the pack, the skill, the pending-reproducer rule and the earlier rungs.
  const lines = bugbashNote({ ...standing, test: TEST }).join('\n');
  assert.match(lines, new RegExp(`member of bugbash initiative ${EN}, drained under its bugbash policy: up to 3 attempts on the ladder sonnet-high > opus-high > astra-high`));
  assert.match(lines, /scoped bugbash exception bugbash-1 \(excepted, not passed/);
  assert.match(lines, /packs\/implement-bugfix\.md.*plugin\/skills\/systematic-debugging\/SKILL\.md/);
  assert.match(lines, /The pending reproducer `tests\/bugbash\/run-F1\.test\.mjs` is the verifier.*reproducer-challenged:/);
  assert.match(lines, /- rung 1 \(sonnet-high\): local-code-error, verified, https:\/\/example\.invalid\/pull\/1, cost USD 1\n- rung 2 \(opus-high\)/);
  launched(f, 'r3'); ended(f, 'r3');
  const spent = judged(f, [1, 2, 3].map((n) => endedRow(BF, n, f.wt)));
  assert.deepEqual([spent.state, spent.reasons[0].code, spent.reasons[0].route], ['failed', 'bugbash_exhausted', 'operator']);
  assert.match(spent.reasons[0].detail, /3 of 3 attempts ended without landing \(sonnet-high > opus-high > astra-high\)/);
  assert.deepEqual(spent.bugbash.rungs.map((r) => [r.rung, r.profile, r.failure.class]), [[1, 'sonnet-high', 'local-code-error'], [2, 'opus-high', 'local-code-error'], [3, 'astra-high', 'local-code-error']]);
  // Per-rung rescue metrics: one bug that climbed to rung 2 and landed there, one that spent the ladder.
  const g = ladderProject(t);
  g.except();
  launched(g, 'r1'); ended(g, 'r1');
  launched(g, 'r2');
  const states = [readAttempts(f.main, f.artifact()), { ...readAttempts(g.main, g.artifact()), artifact: `${g.wt}:BF-RESCUEDBUG01` }];
  const rungs = rungMetrics(states, { landed: (id) => id === 'BF-RESCUEDBUG01' });
  assert.deepEqual(rungs.map(({ rung, attempts, eligible_failures, escalations, rescues, landed }) => ({ rung, attempts, eligible_failures, escalations, rescues, landed })), [
    { rung: 1, attempts: 2, eligible_failures: 2, escalations: 2, rescues: 1, landed: 0 },
    { rung: 2, attempts: 2, eligible_failures: 1, escalations: 1, rescues: 0, landed: 1 },
    { rung: 3, attempts: 1, eligible_failures: 1, escalations: 0, rescues: 0, landed: 0 },
  ]);
  const text = reportText({ drain: DRAIN, initiative: { id: EN, title: 'bash' }, live: false, complete: false, ended_by: 'done', ended: 'now', started: 'then',
    counts: { members: 2, folded_in: 0 }, spend_usd: 0, grant: 'g', grant_sha256: 's', landed: [], blocked: [], failed: [], pending: [], found: [], limit_warnings: [], holds: [], bugbash: { members: 2, rungs } });
  assert.match(text, /## Bugbash rungs \(3\)\n\n- rung 1 \(sonnet-high\): 2 attempt\(s\), 0 landed, 2 eligible failure\(s\), 2 escalation\(s\) attempted, 1 verified rescue\(s\) by the next rung/);
});

test('orbit drain --check shows each bugbash member\'s rung, attempts left and budget left', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'bug' }] });
  const id = p.ids.bug, file = (x) => join(p.main, 'backlog', `${x.toLowerCase()}.md`);
  // The approval's shape: the initiative carries the bugbash block, the member's regression criterion is its reproducer.
  const edit = (x, change) => {
    const text = readFileSync(file(x), 'utf8'), [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
    writeFileSync(file(x), `---\n${stringify(change(parse(front)))}---\n${body}`);
  };
  const ladder = ['sonnet-high', 'opus-high', 'astra-high'];
  const policy = { maxAttempts: 3, ladder, rungReserveUsd: Object.fromEntries(ladder.map((x) => [x, 5])), budgetUsdPerBug: 30, budgetUsdPerBash: 60 };
  edit(p.en, (fm) => ({ ...fm, bugbash: { run: 'run', hunter: 'codex', checker: 'claude', approved: { by: 'operator', at: '2026-12-08T00:00:00.000Z', command: 'orbit bugbash approve run' }, policy } }));
  edit(id, (fm) => ({ ...fm, kind: 'bugfix', acceptance_criteria: [{ id: 'AC1', covers: 'regression-test', text: 'the reproducer passes', check: { command: CRITERION, expected_exit: 0 } }, ...fm.acceptance_criteria.filter((a) => a.covers === 'suite-green')] }));
  p.git('-C', p.main, 'commit', '-qam', 'bugbash approval'); p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  recordGrant(p.main, 'bugbash', { initiative: p.en, 'max-attempts': '3', ladder, reference: 'seedling 2026-12-05', expires: new Date(Date.now() + 86_400_000).toISOString() });
  // One rung has run and failed in the member's worktree, at a cost of $4.
  const wt = join(p.base, 'wt-bug');
  mkdirSync(wt, { recursive: true });
  const artifact = `${wt}:${id}`, choice = profileConfig(profileById('sonnet-high'));
  beginAttempt({ main: p.main, artifact, id: 'r1', choice, acceptance: [], branch: 'fix', grant: 'grant', rung: 1,
    bugbash: { in_force: true, cap: 3, ladder, exception: 'bugbash-1', initiative: p.en } });
  completeAttempt({ main: p.main, artifact, id: 'r1', failure: { verified: true, class: 'local-code-error' }, pending_ci: false, usage: { cost_usd: 4 } });
  mkdirSync(p.dir, { recursive: true });
  writeFileSync(join(p.dir, 'attempts.jsonl'), `${JSON.stringify({ n: 1, task: id, attempt: 1, at: '2026-12-08T00:00:00Z', ended: '2026-12-08T00:10:00Z', worktree: wt, outcome: 'ended' })}\n`);
  const json = await p.drain(['--check', '--json']);
  assert.equal(json.status, 0, json.stderr);
  const [member] = JSON.parse(json.stdout).bugbash;
  assert.deepEqual({ id: member.id, rung: member.rung, next: member.next, cap: member.cap, attempts_left: member.attempts_left, bug_left_usd: member.bug_left_usd, bash_left_usd: member.bash_left_usd, exception: member.exception },
    { id, rung: 1, next: 'opus-high', cap: 3, attempts_left: 2, bug_left_usd: 26, bash_left_usd: 60, exception: 'bugbash-1' });
  const text = await p.drain(['--check']);
  assert.match(text.stdout, new RegExp(`bugbash:\\n  ${id}  rung 1 \\(next opus-high\\), 2 of 3 attempts left, bug budget USD 26 left, bash budget USD 60 left; exception bugbash-1, excepted`));
});
