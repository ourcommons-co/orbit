// orbit drain <EN-id> (T-MW1M7LR0RHTS, docs/DRAIN.md): the loop that dispatches an initiative's ready tasks headless.
// Each test runs ops/drain.mjs as a child process over the scratch project of tests/helpers/drain-fixture.mjs: a real
// backlog on a real repository with an origin, and stubs on PATH for the three process boundaries the loop crosses
// (`orbit dispatch` and `orbit load check`, `gh`). No session is launched. The assertions read what the loop printed
// and wrote (its exit code, report.json, attempts.jsonl, log.jsonl), and the backlog the stub agents landed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, renameSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnExited } from './helpers/child-status.mjs';
import { dirname, join } from 'node:path';
import { uptime } from 'node:os';
import { fileURLToPath } from 'node:url';
import { classify, foundWork, launchOrder, parseDrain } from '../ops/drain.mjs';
import { GEMINI_PROFILES } from '../ops/dispatch_headless.mjs';
import { POLICY_VERSION, profileById, profileConfig } from '../lib/router/profiles.mjs';
import { readAttempts } from '../lib/router/attempts.mjs';
import { readLaunches } from '../lib/router/launch-log.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { drainProject, outcomes } from './helpers/drain-fixture.mjs';
import { gitRetry } from './fixtures/drain/git-retry.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const tasksOf = (p) => p.attempts().map((a) => p.key(a.task));
const report = (r) => JSON.parse(r.stdout);

test('launch order: a task never starts before its dependency lands, and the most-unblocking task goes first, then mint order', async (t) => {
  // Mint order is x, a, b, c. a holds up b and (through b) c, so it goes before x, which was minted first.
  const p = drainProject(t, { tasks: [{ key: 'x' }, { key: 'a' }, { key: 'b', deps: ['a'] }, { key: 'c', deps: ['b'] }] });

  const check = await p.drain(['--check', '--json']);
  assert.equal(check.status, 0, check.stderr);
  const plan = report(check);
  assert.deepEqual(plan.launch.map(p.key), ['a', 'x'], 'the next tick would launch a, then x');
  assert.deepEqual(Object.fromEntries(plan.tasks.map((s) => [p.key(s.id), s.state])), { x: 'free', a: 'free', b: 'waiting', c: 'waiting' });
  assert.equal(existsSync(p.dir), false, '--check writes nothing');

  const r = await p.drain(['--workers', '1', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(tasksOf(p), ['a', 'b', 'x', 'c'], 'one worker: a, then b (it holds up c), then x and c in mint order');
  const out = report(r);
  assert.deepEqual(outcomes(p, out), { landed: ['a', 'b', 'c', 'x'], blocked: [], failed: [], pending: [] });
  assert.equal(out.complete, true);
  assert.equal(out.ended_by, 'drained');

  // The state folder: what the drain is, and one row per launch with its task, run folder and outcome.
  const meta = p.json('drain.json');
  assert.equal(meta.initiative, p.en);
  assert.match(meta.grant_sha256, /^[0-9a-f]{64}$/);
  assert.equal(meta.started_by, 'operator', 'no PM session started it');
  assert.deepEqual(meta.limits, { workers: 1, provider: 'claude', budget_usd: null, wall_clock_hours: null, hard: false });
  assert.ok(meta.ticks >= 4 && Date.parse(meta.last_tick) >= Date.parse(meta.started), 'the heartbeat moved with the loop');
  assert.ok(Date.parse(meta.started) <= Date.parse(meta.ended));
  for (const a of p.attempts()) {
    assert.equal(a.outcome, 'landed');
    assert.equal(a.attempt, 1);
    assert.ok(existsSync(join(a.run_dir, 'exit.json')), 'the row names the run folder');
  }
  assert.deepEqual(p.json('report.json').landed.map((x) => x.id).sort(), out.landed.map((x) => x.id).sort(), 'report.json holds what was printed');
  assert.match(readFileSync(join(p.dir, 'REPORT.md'), 'utf8'), /Complete: every task in scope landed\./);
});

test('a launch that ran unrouted under automatic routing is said and reported', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'build' }, { key: 'decision' }] });
  const build = { code: 'build-unqualified', detail: 'codex qualified 0.170.0, observed 0.171.0. Running fixed. Run orbit router requalify --settings <file>' };
  const decision = { code: 'no-decision', detail: 'the decision input was unavailable; the fixed configuration runs' };
  p.plan({ build: [{ routing: { reasons: [build] } }], decision: [{ routing: { reasons: [decision] } }] });
  const r = await p.drain(['--workers', '1', '--json']);
  assert.equal(r.status, 0, r.stderr);
  const launches = report(r).unrouted_launches;
  assert.equal(launches.length, 2);
  for (const [key, reason] of [['build', build], ['decision', decision]]) {
    const a = p.attempts().find(a => a.task === p.ids[key]);
    const finding = launches.find(l => l.task === a.task);
    assert.equal(finding.run, a.run);
    assert.equal(finding.outcome, 'kept-default');
    assert.deepEqual(finding.reasons, [reason]);
    const lines = r.stderr.split('\n').filter(l => l.includes('unrouted under automatic routing') && l.includes(a.run));
    assert.equal(lines.length, 1, r.stderr);
    assert.ok(lines[0].includes(a.task) && lines[0].includes(reason.detail));
    assert.equal(p.log('unrouted-launch').filter(l => l.run === a.run).length, 1);
  }
  assert.match(launches.find(l => l.task === p.ids.build).action, /operator.*orbit router requalify --settings <file>.*their terminal/);
  const md = readFileSync(join(p.dir, 'REPORT.md'), 'utf8');
  assert.match(md, /## Unrouted launches \(2\)/);
  for (const l of launches) {
    assert.ok(md.includes(l.task) && md.includes(l.run) && md.includes(l.reasons[0].detail));
  }
  assert.ok(md.includes(launches.find(l => l.action).action));
  assert.deepEqual(p.json('report.json').unrouted_launches, launches);
  // A later sitting rebuilds the report from the drain log, without repeating the launch notice.
  const resumed = await p.drain(['--json']);
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.deepEqual(report(resumed).unrouted_launches, launches);
  assert.doesNotMatch(resumed.stderr, /unrouted under automatic routing/);
});

test('routed, fixed and unreadable launches are not called unrouted', async (t) => {
  for (const [name, step] of Object.entries({
    routed: { routing: { routed: true, reasons: [{ code: 'automatic-by-exception', detail: 'operator exception' }] } },
    fixed: { routing: { mode: 'fixed' } },
    shadow: { routing: { mode: 'shadow' } },
    missing: {},
    unreadable: { unreadableLaunch: true },
  })) {
    await t.test(name, async t => {
      const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'after', deps: ['a'] }] });
      p.plan({ a: [step] });
      const r = await p.drain(['--json']);
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(outcomes(p, report(r)).landed, ['a', 'after'], 'the loop carries on');
      assert.deepEqual(report(r).unrouted_launches, []);
      assert.deepEqual(p.log('unrouted-launch'), []);
      assert.doesNotMatch(r.stderr, /unrouted under automatic routing/);
      assert.match(readFileSync(join(p.dir, 'REPORT.md'), 'utf8'), /## Unrouted launches \(0\)\n\nNone\./);
      const faults = r.stderr.split('\n').filter(l => l.includes('launch record unreadable:'));
      assert.equal(faults.length, name === 'unreadable' ? 1 : 0, r.stderr);
      if (name === 'unreadable') assert.match(faults[0], /launches\.jsonl:1: unreadable launch line/);
    });
  }
});

test('the concurrency cap: never more live runs than --workers, the default 2', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }] });
  p.plan({ a: [{ hold: 'release' }], b: [{ hold: 'release' }], c: [{ hold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts().filter((a) => a.outcome === 'live').length === 2, 'two live runs');
  await p.ticks();   // the loop looked again, with both workers busy
  assert.deepEqual(tasksOf(p), ['a', 'b'], 'the third task waits for a worker');
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(outcomes(p, report(r)).landed, ['a', 'b', 'c']);
  const rows = p.attempts();
  for (const a of rows) {
    const live = rows.filter((o) => Date.parse(o.at) <= Date.parse(a.at) && Date.parse(a.at) < Date.parse(o.ended)).length;
    assert.ok(live <= 2, `${live} runs were live when ${p.key(a.task)} was launched`);
  }
});

// Both runs are released at once, so one lands while the other is live and rebasing. That once failed it now and then
// (BF-MW3NA8H44RDG): the loop's git status in the live worktree held its index.lock and broke the agent's rebase, and
// a stub fetch lost the shared origin/<base> ref lock to another. The lock itself is tests/inbox.test.mjs's "takes no git lock".
test('launch spacing: two launches in one tick are 5 s apart', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }] });
  p.plan({ a: [{ hold: 'release' }], b: [{ hold: 'release' }] });
  const loop = p.start(['--json'], { ORBIT_DRAIN_SPACING_SECONDS: undefined });
  await p.until(() => p.attempts().filter((a) => a.outcome === 'live').length === 2, 'both launches', 20_000);
  const [first, second] = p.attempts();
  assert.ok(Date.parse(second.at) - Date.parse(first.at) >= 5000, `the launches were ${Date.parse(second.at) - Date.parse(first.at)} ms apart`);
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 0, `${r.stderr}\n` + p.attempts().map((a) => { try { return readFileSync(join(a.run_dir, 'final.md'), 'utf8'); } catch { return '-'; } }).join('\n'));
});

test('resume after a kill: the same command picks the drain up; landed and live tasks are not relaunched', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c', deps: ['b'] }] });
  p.plan({ b: [{ hold: 'release' }] });
  const first = p.start(['--json']);
  await p.until(() => p.attempts().some((a) => p.key(a.task) === 'a' && a.outcome === 'landed') && p.attempts().some((a) => p.key(a.task) === 'b' && a.outcome === 'live'), 'a landed and b live');
  first.child.kill('SIGKILL');
  assert.equal((await first.done).signal, 'SIGKILL');
  assert.equal(p.json('report.json').live, true, 'a killed loop leaves its last settlement snapshot');
  const started = p.json('drain.json').started;

  const second = p.start(['--json']);
  await p.until(() => p.log('resume').length === 1, 'the resume');
  await p.ticks();   // the resumed loop looked again, with b still live
  assert.deepEqual(tasksOf(p), ['b', 'a'], 'neither the landed task nor the live one is launched again');
  p.put('release');
  const r = await second.done;
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(tasksOf(p), ['b', 'a', 'c'], 'one launch each, across both loops');
  assert.deepEqual(outcomes(p, report(r)).landed, ['a', 'b', 'c']);
  const meta = p.json('drain.json');
  assert.equal(meta.started, started, 'the drain keeps its start');
  assert.equal(meta.resumed.length, 1);
});

test('the single retry and the route: a run that ends without landing is continued once in its worktree, then the task is failed', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'twice' }, { key: 'once' }, { key: 'after', deps: ['twice'] }] });
  p.plan({ twice: [{ land: false, exit: 1 }, { land: false, exit: 1 }], once: [{ land: false, final: 'CI was red on the docs test' }, {}] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 1, 'a drain with a failed task is not complete');
  const out = report(r);
  assert.deepEqual(outcomes(p, out), { landed: ['once'], blocked: ['after'], failed: ['twice'], pending: [] });
  assert.equal(out.complete, false);

  const rows = (k) => p.attempts().filter((a) => p.key(a.task) === k);
  assert.deepEqual(rows('twice').map((a) => [a.attempt, a.outcome]), [[1, 'ended'], [2, 'ended']], 'two attempts, no third');
  assert.equal(rows('twice')[1].worktree, rows('twice')[0].worktree, 'the continuation runs in the first run\'s worktree');
  assert.deepEqual(rows('once').map((a) => [a.attempt, a.outcome]), [[1, 'ended'], [2, 'landed']]);
  // What the continuation was told: the first run's folder and final message, kept in the drain's own state folder.
  const note = readFileSync(join(p.dir, 'notes', `${p.ids.once.toLowerCase()}-2.md`), 'utf8');
  assert.match(note, /ended without landing/);
  assert.ok(note.includes(rows('once')[0].run_dir));
  assert.match(note, /> CI was red on the docs test/);

  const failed = out.failed[0];
  assert.equal(failed.route.class, 'ops');
  assert.deepEqual(failed.run_folders, rows('twice').map((a) => a.run_dir), 'the route names both run folders');
  assert.ok(failed.route.command.startsWith(`orbit backlog route ${p.ids.twice} ops --detail `));
  // The task that waits on the failed one is named blocked on it, not ended on silently.
  assert.deepEqual(out.blocked[0].reasons.map((x) => x.code), ['unmet_dependencies']);
  assert.match(out.blocked[0].reasons[0].detail, new RegExp(`${p.ids.twice} TODO: failed in this drain`));

  // The same command again: the failed task stays failed and is not launched a third time.
  const again = await p.drain(['--json']);
  assert.equal(again.status, 1);
  assert.equal(rows('twice').length, 2);
  assert.deepEqual(outcomes(p, report(again)).failed, ['twice']);
});

test('a kill between the launch and its attempt row: the resumed loop finds the run the dispatch left and does not launch again', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ killDrain: true, hold: 'release', routing: { reasons: [{ code: 'build-unqualified', detail: 'changed build' }] } }] });
  const killed = await p.drain(['--json']);
  assert.equal(killed.signal, 'SIGKILL', 'the loop died once the run existed');
  assert.deepEqual(p.attempts().map((a) => [a.outcome, a.run]), [['launching', null]], 'the row was written before the dispatch, and never settled');

  const loop = p.start(['--json']);
  await p.until(() => p.attempts()[0]?.outcome === 'live', 'the row to find its run');
  const row = p.attempts()[0];
  assert.ok(existsSync(join(row.run_dir, 'run.json')));
  assert.equal(JSON.parse(readFileSync(join(row.run_dir, 'run.json'), 'utf8')).task, p.ids.a);
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(p.attempts().map((a) => [a.attempt, a.outcome]), [[1, 'landed']], 'still one launch');
  assert.deepEqual(outcomes(p, report(r)).landed, ['a']);
  assert.equal(report(r).unrouted_launches.length, 1);
  assert.equal(report(r).unrouted_launches[0].run, row.run);
  assert.deepEqual(report(r).unrouted_launches[0].reasons, [{ code: 'build-unqualified', detail: null }]);
  assert.match(r.stderr, /operator.*orbit router requalify --settings <file>.*their terminal/);
  assert.equal(p.log('unrouted-launch').length, 1);
});

test('an existing worktree: one the drain did not launch holds its task; the drain\'s own ended run is continued there', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'own' }, { key: 'held' }] });
  // Somebody else's work on `held`: a worktree on a branch that names it, with a commit the base lacks.
  const foreign = join(p.main, '.claude', 'worktrees', `feat-${p.ids.held.toLowerCase()}-by-hand`);
  p.git('-C', p.main, 'worktree', 'add', '-q', foreign, '-b', `feat/${p.ids.held.toLowerCase()}-by-hand`, `origin/${p.config.branches.base}`);
  writeFileSync(join(foreign, 'by-hand.txt'), 'work in progress\n');
  p.git('-C', foreign, 'add', '-A'); p.git('-C', foreign, 'commit', '-q', '-m', 'work in progress');
  p.plan({ own: [{ land: false }, {}] });

  const r = await p.drain(['--json']);
  assert.equal(r.status, 1);
  const out = report(r);
  assert.deepEqual(outcomes(p, out), { landed: ['own'], blocked: ['held'], failed: [], pending: [] }, p.diagnostics());
  assert.deepEqual(tasksOf(p), ['own', 'own'], 'the held task is never launched');
  assert.deepEqual(out.blocked[0].reasons.map((x) => x.code), ['held']);
  assert.ok(out.blocked[0].reasons[0].detail.includes(foreign), 'the reason names the worktree');
  assert.match(out.blocked[0].reasons[0].detail, /1 commit\(s\) not on staging/);
  // The drain's own task was in the same state (a worktree with commits the base lacks) and was continued in it.
  const [first, second] = p.attempts();
  assert.equal(second.worktree, first.worktree);
  assert.deepEqual(p.calls().map((c) => c.continued), [false, true], 'the second dispatch found the worktree');
});

test('an open pull request is waited on and never relaunched; it lands, and the task that waits on it starts', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b', deps: ['a'] }] });
  p.plan({ a: [{ land: false, pr: 'open' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts()[0]?.outcome === 'ended', 'a\'s run to end');
  await p.ticks();   // the loop looked again, with the run ended and the pull request open
  assert.deepEqual(tasksOf(p), ['a'], 'no continuation while its pull request is open');
  p.mergePr('a');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  const out = report(r);
  assert.deepEqual(tasksOf(p), ['a', 'b'], 'one launch of a');
  assert.deepEqual(outcomes(p, out).landed, ['a', 'b']);
  const a = out.landed.find((x) => x.id === p.ids.a);
  assert.equal(a.pr.state, 'MERGED');
  assert.equal(a.merged, true, 'landed is DONE on the base and merged by gh');
});

test('a pull request still open after the wait, or pull requests that cannot be read, block the task with that reason', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b', deps: ['a'] }] });
  p.plan({ a: [{ land: false, pr: 'open' }] });
  const r = await p.drain(['--json'], { ORBIT_DRAIN_PR_WAIT_MINUTES: '0.01' });
  assert.equal(r.status, 1);
  const out = report(r);
  assert.deepEqual(outcomes(p, out), { landed: [], blocked: ['a', 'b'], failed: [], pending: [] });
  assert.deepEqual(tasksOf(p), ['a'], 'never relaunched');
  const a = out.blocked.find((x) => x.id === p.ids.a);
  assert.deepEqual(a.reasons.map((x) => x.code), ['open_pull_request']);
  assert.match(a.reasons[0].detail, /pull request #\d+ is open .* after its run ended: it needs the operator/);
  assert.equal(a.pr.state, 'OPEN');

  // gh stops answering while the run is live: whether a pull request is open is unknown, so no continuation is
  // started over it.
  const q = drainProject(t, { tasks: [{ key: 'a' }] });
  q.plan({ a: [{ land: false, hold: 'release' }] });
  const loop = q.start(['--json'], { ORBIT_DRAIN_PR_WAIT_MINUTES: '0.01' });
  await q.until(() => q.attempts()[0]?.outcome === 'live', 'the launch');
  q.put('gh-fail'); q.put('release');
  const s = await loop.done;
  assert.equal(s.status, 1);
  assert.deepEqual(q.attempts().map((x) => x.attempt), [1]);
  assert.match(report(s).blocked[0].reasons[0].detail, /its pull requests could not be read \(gh: not logged in\)/);
});

// BF-MWQBKRR9BC0O: a worker under landing.authority agents pinned its pull request for a lander that was not running,
// and the drain read it as an ordinary open pull request for the whole wait.
test('a member whose pull request is pinned while no lander runs is reported pinned_no_lander', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b', deps: ['a'] }] });
  p.plan({ a: [{ land: false, pr: 'pinned' }] });
  const r = await p.drain(['--json'], { ORBIT_DRAIN_PR_WAIT_MINUTES: '0.01' });
  assert.equal(r.status, 1);
  const out = report(r);
  assert.deepEqual(outcomes(p, out), { landed: [], blocked: ['a', 'b'], failed: [], pending: [] });
  assert.deepEqual(tasksOf(p), ['a'], 'never relaunched');
  const a = out.blocked.find((x) => x.id === p.ids.a), b = out.blocked.find((x) => x.id === p.ids.b);
  assert.deepEqual(a.reasons.map((x) => x.code), ['pinned_no_lander']);
  assert.match(a.reasons[0].detail, /pull request #\d+ is labelled ready-to-land for a lander that is not running \(landing\.authority agents\): it waits for a lander or the operator/);
  assert.match(b.reasons[0].detail, new RegExp(`${p.ids.a} TODO: blocked in this drain \\(pinned_no_lander\\)`));
  const md = readFileSync(join(p.dir, 'REPORT.md'), 'utf8');
  assert.match(md, new RegExp(`- ${p.ids.a} .*: pinned_no_lander: pull request #\\d+ is labelled ready-to-land`));
  assert.deepEqual(p.log('pinned_no_lander').map((e) => [e.task, e.attempt]), [[p.ids.a, 1]]);

  // The rule over hand-built rows: from the first tick after the run ends, under agents or with no lander running;
  // a running lander under lander authority is waited on as any open pull request is.
  const rows = [row('T-AAAAAAAAAAAA')];
  const pinned = { number: 7, branch: 'feat/t-aaaaaaaaaaaa', labels: ['ready-to-land'], head: 'abc123' };
  const at = (landing, labels = pinned.labels) => judge(rows, { attempts: ended('T-AAAAAAAAAAAA'), now: Date.parse('2026-11-05T00:11:00Z'), landing,
    prs: { error: null, open: () => [{ ...pinned, labels }] } }).get('T-AAAAAAAAAAAA');
  for (const landing of [{ authority: 'agents', running: false }, { authority: null, running: false }, { authority: 'lander', running: false }]) {
    const s = at(landing);
    assert.equal(s.state, 'waiting-pr', JSON.stringify(landing));
    assert.deepEqual(s.reasons.map((x) => x.code), ['pinned_no_lander'], JSON.stringify(landing));
  }
  assert.match(at({ authority: 'lander', running: false }).reasons[0].detail, /landing\.authority lander, no lander running/);
  assert.deepEqual(at({ authority: 'lander', running: true }).reasons.map((x) => x.code), ['open_pull_request'], 'a running lander has it');
  assert.deepEqual(at({ authority: 'agents', running: false }, []).reasons.map((x) => x.code), ['open_pull_request'], 'not pinned: an ordinary open pull request');
});

test('the drain logs a pull request pinned for a lander that is not running once', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b', deps: ['a'] }] });
  p.plan({ a: [{ land: false, pr: 'pinned' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts()[0]?.outcome === 'ended', 'a\'s run to end');
  await p.until(() => p.log('pinned_no_lander').length, 'the pinned_no_lander event');
  await p.ticks();   // several more ticks with the pull request still pinned
  const events = p.log('pinned_no_lander');
  assert.equal(events.length, 1, 'once per attempt, not every tick');
  assert.equal(events[0].task, p.ids.a);
  assert.ok(Number.isInteger(events[0].pr), 'the pull request number');
  assert.match(events[0].head, /^[0-9a-f]{40}$/, 'the pinned head');
  p.mergePr('a');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(outcomes(p, report(r)).landed, ['a', 'b'], 'merged by the operator, the drain carries on');
  const lines = r.stderr.split('\n').filter((l) => /pinned_no_lander|ready-to-land/.test(l));
  assert.equal(lines.length, 1, r.stderr);
  assert.match(lines[0], new RegExp(`${p.ids.a} pull request #${events[0].pr} is labelled ready-to-land at ${events[0].head.slice(0, 12)} .*it waits for a lander or the operator`));
});

test('unknown is never free: with the pull requests unreadable nothing is launched, and the loop says what it could not read', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.put('gh-fail');
  const r = await p.drain(['--json']);
  assert.equal(r.status, 1);
  assert.deepEqual(p.attempts(), [], 'an open pull request may hold the task: it is not launched on a guess');
  const [blocked] = report(r).blocked;
  assert.deepEqual(blocked.reasons.map((x) => x.code), ['held']);
  assert.match(blocked.reasons[0].detail, /the open pull requests could not be read \(gh: not logged in\)/);
  assert.deepEqual(p.log('unsure').map((e) => e.detail), [['open pull requests: gh: not logged in']]);
});

test('a refused dispatch is not an attempt: the task is tried again, and blocked with the refusal after three in a row', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'held' }, { key: 'late' }] });
  const refusal = { refuse: 'it is already in flight: a live agent holds it' };
  p.plan({ held: [refusal, refusal, refusal], late: [refusal, {}] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 1);
  const out = report(r);
  assert.deepEqual(outcomes(p, out), { landed: ['late'], blocked: ['held'], failed: [], pending: [] });
  assert.deepEqual(out.blocked[0].reasons.map((x) => x.code), ['dispatch_refused']);
  assert.match(out.blocked[0].reasons[0].detail, /3 times in a row: .*a live agent holds it/);
  assert.equal(out.blocked[0].attempts, 0, 'a refusal started no run');
  const late = p.attempts().filter((a) => p.key(a.task) === 'late');
  assert.deepEqual(late.map((a) => [a.outcome, a.attempt]), [['refused', 1], ['landed', 1]], 'the launch after a refusal is still the first attempt');
});

test('drain refuses antigravity without a profile', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const r = await p.drain(['--provider', 'antigravity']);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /--provider antigravity requires --profile/);
  for (const id of GEMINI_PROFILES) assert.ok(r.stderr.includes(id), `refusal names ${id}`);
  assert.equal(existsSync(p.dir), false);
  assert.deepEqual(p.calls(), []);
  assert.match(parseDrain([p.en, '--provider', 'antigravity', '--profile', 'bogus']).error, /--profile must be one of/);
  for (const provider of ['claude', 'codex', 'mirror', 'auto']) {
    const parsed = parseDrain([p.en, '--provider', provider]);
    assert.equal(parsed.limits.provider, provider);
    assert.equal(Object.hasOwn(parsed.limits, 'profile'), false);
    assert.match(parseDrain([p.en, '--provider', provider, '--profile', 'neon-xhigh']).error, /only supported with --provider antigravity/);
  }
});

test('a drain with --provider antigravity --profile carries the profile to each dispatch', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  for (const id of GEMINI_PROFILES) {
    const parsed = parseDrain([p.en, '--provider', 'antigravity', '--profile', id]);
    assert.equal(parsed.limits.provider, 'antigravity');
    assert.equal(parsed.limits.profile, id);
  }
  const cfgPath = join(p.main, '.orbit', 'config.json');
  writeFileSync(cfgPath, JSON.stringify({ ...JSON.parse(readFileSync(cfgPath, 'utf8')), router: { mode: 'automatic', policy: POLICY_VERSION }, yolo: { migrations: 'none' } }, null, 2));
  p.git('-C', p.main, 'add', '.orbit/config.json');
  p.git('-C', p.main, 'commit', '-qm', 'enable router');
  p.git('-C', p.main, 'push', '-q', 'origin', 'HEAD');
  const act = fixtureActivation(p.main, p.env.HOME, { google: true });
  const yolo = switchFile(act.env);
  mkdirSync(dirname(yolo), { recursive: true });
  writeFileSync(yolo, JSON.stringify({ [p.main]: { since: '2026-11-28' } }));
  const r = await p.drain(['--provider', 'antigravity', '--profile', 'neon-xhigh', '--json'], { ...act.env, PATH: `${join(p.base, 'stub-bin')}:${act.env.PATH}` });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(p.json('drain.json').limits.provider, 'antigravity');
  assert.equal(p.json('drain.json').limits.profile, 'neon-xhigh');
  assert.equal(p.calls()[0].provider, 'antigravity');
  assert.equal(p.calls()[0].profile, 'neon-xhigh');
  assert.equal(p.attempts()[0].profile, 'neon-xhigh');
  assert.equal(p.log('launched')[0].profile, 'neon-xhigh');
});

test('refuses to start, writing nothing: no grant, a worker count outside it, an unknown initiative, a member in neither folder', async (t) => {
  const none = drainProject(t, { tasks: [{ key: 'a' }], grant: false });
  let r = await none.drain(['--json']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /names no drain grant \(drain\.grant\.file\)/);
  assert.equal(existsSync(none.dir), false);
  assert.deepEqual(none.calls(), [], 'nothing is dispatched without the grant');

  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  r = await p.drain(['--workers', '3']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--workers 3 is outside the grant \(docs\/DRAIN-GRANT\.md: at most 2\)/);
  r = await p.start([]).done;   // the fixture's own initiative, to prove the project itself is fine
  assert.equal(r.status, 0, r.stderr);
  const unknown = await p.start([], {}, 'EN-000000000000').done;
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /no task EN-000000000000 in the backlog or its archive/);
  assert.equal(existsSync(join(p.main, '.orbit', 'drain', 'en-000000000000')), false);

  const gone = drainProject(t, { tasks: [{ key: 'a' }], missing: ['T-ZZZZZZZZZZZZ'] });
  r = await gone.drain(['--json']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /delivery map names T-ZZZZZZZZZZZZ, in neither the backlog folder nor its archive/);
  assert.equal(existsSync(gone.dir), false);
  assert.deepEqual(gone.calls(), []);
});

// EN-MX4M70W9HFDW: a PM session starts a drain only where the main checkout's config grants pm.allowDrain.
test('a PM session is refused before anything launches where pm.allowDrain is not true; --check still reads', async (t) => {
  for (const pm of [null, { allowDrain: false, allowDispatch: true, allowMerge: true }]) {
    const p = drainProject(t, { tasks: [{ key: 'a' }], pm });
    const r = await p.drain(['--json'], { ORBIT_SESSION_ROLE: 'pm' });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /a PM session may start a drain only where the main checkout's \.orbit\/config\.json sets pm\.allowDrain: true/);
    assert.equal(existsSync(p.dir), false, 'no drain state is written');
    assert.deepEqual(p.calls(), [], 'nothing is dispatched');
    const check = await p.drain(['--check', '--json'], { ORBIT_SESSION_ROLE: 'pm' });
    assert.equal(check.status, 0, check.stderr);
    assert.deepEqual(report(check).launch.map(p.key), ['a']);
  }
});

test('a PM session drains under pm.allowDrain and the project grant, and drain.json records started_by pm', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }], pm: { allowDrain: true } });
  const r = await p.drain(['--workers', '1', '--json'], { ORBIT_SESSION_ROLE: 'pm' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(outcomes(p, report(r)).landed, ['a']);
  assert.equal(p.json('drain.json').started_by, 'pm');
  const over = await p.drain(['--workers', '3'], { ORBIT_SESSION_ROLE: 'pm' });
  assert.equal(over.status, 2, 'the drain grant still bounds a PM drain');
  assert.match(over.stderr, /--workers 3 is outside the grant/);
});

test('a second loop of a drain that is still running refuses', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ hold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts()[0]?.outcome === 'live', 'the first loop to launch');
  const second = await p.drain(['--json']);
  assert.equal(second.status, 2);
  assert.match(second.stderr, /is already running \(pid \d+\)/);
  p.put('release');
  assert.equal((await loop.done).status, 0);
});

test('SIGINT during the initial base fetch unwinds both startup locks before any dispatch', async t => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  writeFileSync(join(p.base, 'stub-bin', 'git'), [
    '#!/bin/sh', 'case " $* " in *" fetch "*)',
    '  touch "$DRAIN_STUB/in-fetch"',
    '  while [ -d "$DRAIN_STUB" ] && [ ! -f "$DRAIN_STUB/resume-fetch" ]; do sleep 0.05; done',
    ';; esac',
    'PATH=${PATH#*:} exec git "$@"', '',
  ].join('\n'), { mode: 0o755 });
  const loop = p.start(['--json']);
  const locks = [join(p.env.HOME, '.local/state/orbit/update/activation.lock'), join(p.main, '.orbit/chain/launch.lock')];
  try {
    await p.until(() => existsSync(join(p.base, 'in-fetch')), 'startup fetch to hold both locks');
    assert.ok(locks.every(file => existsSync(file)));
    assert.ok(loop.child.kill('SIGINT'));
  } finally {
    p.put('resume-fetch');
  }
  const result = await loop.done;
  assert.match(result.stderr, /interrupted/);
  assert.deepEqual(locks.map(file => existsSync(file)), [false, false]);
  assert.deepEqual(p.calls(), []);
});

// ── drain shutdown on signal ──

test('a closed terminal (SIGHUP) ends the loop with its report', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ hold: 'release' }] });
  p.einsteinSchedule();   // on, so the assertions below show the signal itself starts nothing
  const loop = p.recording(['--json']);
  await p.until(() => p.attempts()[0]?.outcome === 'live', 'the launch');
  loop.child.kill('SIGHUP');
  const r = await loop.done;
  p.put('release');
  const run = p.attempts().find((a) => a.run_dir)?.run_dir;
  await p.until(() => run && existsSync(join(run, 'exit.json')), 'the released agent to end');
  assert.equal(report(r).ended_by, 'signal');
  assert.equal(r.status, 1, 'the held task is still pending');
  assert.equal(p.json('report.json').ended_by, 'signal');
  assert.match(readFileSync(join(p.dir, 'REPORT.md'), 'utf8'), /signal/);
  const meta = p.json('drain.json');
  assert.equal(meta.pid, null);
  assert.ok(meta.ended);
  assert.equal(meta.ended_by, 'signal');
  assert.equal(p.log().filter(e => e.event !== 'cleanup-failed').at(-1).event, 'end', 'detached clean-up may log after the lifecycle ends');
  assert.deepEqual(tasksOf(p), ['a'], 'no further launch');
  assert.deepEqual(p.spawned(), []);
  assert.equal(existsSync(p.endLog), false);
});

// ── after the end: the Einstein falsifier replay ──

test('a drain that ends with the Einstein schedule on starts einstein outcomes --replay', async (t) => {
  const replay = { bin: process.execPath, args: [join(ROOT, 'ops', 'einstein.mjs'), 'outcomes', '--replay'], detached: true };
  await t.test('drained, schedule on: started detached in the main checkout, logged, the end not held', async (t) => {
    const p = drainProject(t, { tasks: [{ key: 'a' }] });
    p.einsteinSchedule();
    const r = await p.recording(['--json']).done;
    assert.equal(r.status, 0, r.stderr);
    assert.equal(report(r).ended_by, 'drained');
    assert.deepEqual(p.spawned(), [{ ...replay, cwd: p.main }]);
    assert.match(readFileSync(p.endLog, 'utf8'), new RegExp(`drain ${p.en.toLowerCase()} ended \\(drained\\): starting einstein outcomes --replay\n$`));
  });
  await t.test('ended by STOP, schedule on: a convenience trigger, it still starts', async (t) => {
    const p = drainProject(t, { tasks: [{ key: 'a' }] });
    p.einsteinSchedule();
    mkdirSync(p.dir, { recursive: true }); writeFileSync(join(p.dir, 'STOP'), '');
    const r = await p.recording(['--json']).done;
    assert.equal(report(r).ended_by, 'stop');
    assert.deepEqual(p.spawned(), [{ ...replay, cwd: p.main }]);
    assert.match(readFileSync(p.endLog, 'utf8'), /ended \(stop\): starting einstein outcomes --replay/);
  });
  await t.test('schedule off, or unreadable: nothing starts and no log is written', async (t) => {
    for (const schedule of [null, '{not json', JSON.stringify({ cadence: 'hourly' })]) {
      const p = drainProject(t, { tasks: [{ key: 'a' }] });
      if (schedule) p.einsteinSchedule(schedule);
      const r = await p.recording(['--json']).done;
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(p.spawned(), [], `schedule ${schedule}`);
      assert.equal(existsSync(p.endLog), false);
    }
  });
  await t.test('a replay that cannot start is a line on stderr, never the exit code or the report', async (t) => {
    const p = drainProject(t, { tasks: [{ key: 'a' }] });
    p.einsteinSchedule();
    const r = await p.recording(['--json'], { DRAIN_SPAWN_FAILS: 'no such binary' }).done;
    assert.equal(r.status, 0, r.stderr);
    assert.equal(report(r).complete, true);
    assert.match(r.stderr, /einstein outcomes --replay not started: no such binary/);
  });
});

// ── the rules, over hand-built rows in the shape the ledger gives ──

const row = (id, extra = {}) => ({ id, status: 'TODO', owner: 'agent', depends_on: [], kind: 'docs',
  acceptance_criteria: [{ id: 'AC1', covers: 'docs-accurate', check: { command: 'true' } }, { id: 'AC2', covers: 'suite-green', check: { command: 'true' } }], ...extra });
const judge = (rows, opts = {}) => {
  const statusOf = (id) => rows.find((r) => r.id === id)?.status ?? null;
  return classify({ scope: { members: opts.members ?? rows.map((r) => r.id), folded: [] }, rows, statusOf, ...opts });
};
const ended = (task, n = 1) => Array.from({ length: n }, (_, i) => ({ task, attempt: i + 1, outcome: 'ended', at: '2026-11-05T00:00:00Z', ended: '2026-11-05T00:10:00Z' }));

test('classify: a merged pull request whose task is still open is blocked for the operator, never continued', () => {
  const rows = [row('T-AAAAAAAAAAAA')];
  const states = judge(rows, { attempts: ended('T-AAAAAAAAAAAA'), merged: () => ({ number: 7, state: 'MERGED' }) });
  assert.equal(states.get('T-AAAAAAAAAAAA').state, 'blocked');
  assert.deepEqual(states.get('T-AAAAAAAAAAAA').reasons.map((r) => r.code), ['merged_not_closed']);
});

test('classify: an open pull request the open list missed still holds its task, and a row left at launching counts as a run', () => {
  const rows = [row('T-AAAAAAAAAAAA'), row('T-BBBBBBBBBBBB')];
  const now = Date.parse('2026-11-05T00:20:00Z');
  const states = judge(rows, { now, attempts: [...ended('T-AAAAAAAAAAAA'), { task: 'T-BBBBBBBBBBBB', attempt: 1, outcome: 'launching', at: '2026-11-05T00:19:00Z' }],
    merged: (id) => (id === 'T-AAAAAAAAAAAA' ? { number: 9, state: 'OPEN' } : null) });
  assert.equal(states.get('T-AAAAAAAAAAAA').state, 'waiting-pr', 'its own branch\'s pull request is open: never a continuation');
  assert.equal(states.get('T-BBBBBBBBBBBB').state, 'running', 'the dispatch of a killed loop may still start its run');
});

test('classify: a continuation is refused when the base now holds the task back; in_progress and held are what an attempt leaves', () => {
  const attempts = ended('T-AAAAAAAAAAAA');
  assert.equal(judge([row('T-AAAAAAAAAAAA', { status: 'IN_PROGRESS' })], { attempts }).get('T-AAAAAAAAAAAA').state, 'retry', 'IN_PROGRESS does not stop the continuation');
  const routed = judge([row('T-AAAAAAAAAAAA', { owner: 'operator' })], { attempts }).get('T-AAAAAAAAAAAA');
  assert.equal(routed.state, 'blocked');
  assert.deepEqual(routed.reasons.map((r) => r.code), ['owned_by_operator'], 'its agent routed it: the operator has it');
  assert.equal(judge([row('T-AAAAAAAAAAAA', { status: 'IN_PROGRESS' })]).get('T-AAAAAAAAAAAA').state, 'blocked', 'never launched by this drain: the hand-out rule refuses it');
});

test('classify: tasks that wait only on each other are blocked, not waited on for ever', () => {
  const rows = [row('T-AAAAAAAAAAAA', { depends_on: ['T-BBBBBBBBBBBB'] }), row('T-BBBBBBBBBBBB', { depends_on: ['T-AAAAAAAAAAAA'] })];
  const states = judge(rows);
  assert.deepEqual([...states.values()].map((s) => s.state), ['blocked', 'blocked']);
  assert.match(states.get('T-AAAAAAAAAAAA').reasons[0].detail, /T-BBBBBBBBBBBB TODO: blocked in this drain/);
});

test('launchOrder counts every open task that waits on one, in scope or not, and falls back to mint order', () => {
  // Ids sort by mint time after the dash: 000A before 000B before 000C, whatever the type code.
  const rows = [row('T-000A00000000'), row('BF-000B00000000'), row('T-000C00000000', { depends_on: ['BF-000B00000000'] })];
  const states = judge(rows, { members: ['T-000A00000000', 'BF-000B00000000'] });
  assert.deepEqual(launchOrder(states, rows), ['BF-000B00000000', 'T-000A00000000'], 'the later mint holds up a task outside the scope');
  assert.deepEqual(launchOrder(judge(rows.slice(0, 2)), rows.slice(0, 2)), ['T-000A00000000', 'BF-000B00000000']);
});

test('foundWork reads the lines under a Found work heading and nothing after the next heading', () => {
  assert.deepEqual(foundWork('## Summary\nx\n\n## Found work\n- T-AAAAAAAAAAAA: a follow-up\n- a note\n\n## Lesson\nLesson: none\n'), ['T-AAAAAAAAAAAA: a follow-up', 'a note']);
  assert.deepEqual(foundWork('## Found work\nNone.\n'), []);
  assert.deepEqual(foundWork('no such section'), []);
});

test("Orbit's own drain grant: the config names it, and its worker ceiling is the one the file states", () => {
  const config = JSON.parse(readFileSync(join(ROOT, '.orbit', 'config.json'), 'utf8'));
  assert.equal(config.drain.grant.file, 'batches/DRAIN-GRANT.md');
  const text = readFileSync(join(ROOT, config.drain.grant.file), 'utf8');
  assert.equal(config.drain.grant.terms.atMost.workers, 6);
  assert.match(text, /at most 6 workers/);
  assert.match(text, /2026-11-04-1/, 'the grant cites the plan the operator approved');
  assert.ok(existsSync(join(ROOT, config.drain.note)), 'the note every drain dispatch carries');
});

test('classify (Option 3C): open PR with failing CI on attempt 1 transitions waiting-pr to retry; attempt 2 waits', () => {
  const id = 'T-AAAAAAAAAAAA';
  const now = Date.parse('2026-10-01T00:05:00Z');
  const failingPr = { number: 42, branch: 'feat/t-aaaaaaaaaaaa', head: 'abc1234', labels: [], ci: 'failure', ids: [id] };
  const s1 = judge([row(id)], { attempts: ended(id), now, prs: { error: null, open: () => [failingPr] } }).get(id);
  assert.equal(s1.state, 'retry');
  assert.equal(s1.reasons[0].code, 'ci_failed');

  // Pending or passing PR still waits without relaunching
  const pendingPr = { ...failingPr, ci: 'pending' };
  const sPending = judge([row(id)], { attempts: ended(id), now, prs: { error: null, open: () => [pendingPr] } }).get(id);
  assert.equal(sPending.state, 'waiting-pr');

  // Second attempt with failing CI does NOT launch a third attempt
  const twoAttempts = [...ended(id), { ...ended(id)[0], n: 2, attempt: 2 }];
  const s2 = judge([row(id)], { attempts: twoAttempts, now, prs: { error: null, open: () => [failingPr] } }).get(id);
  assert.equal(s2.state, 'waiting-pr');
});

test('a killed drain leaves a current report', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ land: false }, {}] });
  const killed = await p.killedAt('reported', ['--json']).done;
  assert.equal(killed.signal, 'SIGKILL', killed.stderr);
  const snapshot = p.json('report.json');
  assert.equal(snapshot.live, true);
  assert.equal(snapshot.complete, false);
  assert.equal(snapshot.failed[0].id, p.ids.a);
  assert.equal(snapshot.failed[0].evidence[0].outcome, 'ended');
  assert.equal(snapshot.failed[0].run_folders[0], p.attempts()[0].run_dir);
  assert.match(readFileSync(join(p.dir, 'REPORT.md'), 'utf8'), /Live snapshot.*loop is running/);
  assert.ok(readFileSync(join(p.dir, 'REPORT.md'), 'utf8').includes(p.ids.a));
  const resumed = await p.drain(['--json']);
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.equal(report(resumed).live, false);
  assert.equal(report(resumed).complete, true);
});

test('a kill between the report and attempt writes replays settlement without another launch', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const killed = await p.killedAt('report-written', ['--json']).done;
  assert.equal(killed.signal, 'SIGKILL', killed.stderr);
  assert.equal(p.attempts()[0].outcome, 'live');
  const snapshot = p.json('report.json');
  assert.equal(snapshot.live, true);
  assert.equal(snapshot.complete, false, 'even an all-landed snapshot is not complete while its loop runs');
  assert.equal(snapshot.landed[0].evidence[0].outcome, 'landed');
  const resumed = await p.drain(['--json']);
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.deepEqual(p.attempts().map(({ task, attempt, outcome }) => ({ task, attempt, outcome })),
    [{ task: p.ids.a, attempt: 1, outcome: 'landed' }]);
  assert.equal(report(resumed).landed[0].evidence[0].outcome, 'landed');
  assert.equal(report(resumed).live, false);
});


test('a drain resumes after a reboot even if the old lease pid was reused', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const lease = join(p.main, '.orbit', 'drain-leases', p.en.toLowerCase());
  mkdirSync(lease, { recursive: true });
  writeFileSync(join(lease, 'holder.json'), JSON.stringify({ pid: process.pid, token: 'before-reboot', at: Date.now() - uptime() * 1000 - 60_000 }));
  const result = await p.drain(['--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(report(result).complete, true);
  assert.equal(report(result).landed[0].id, p.ids.a);
  assert.equal(existsSync(lease), false);
});


test('a drain starts the unattended clean-up at its start and end', async t => {
  for (const ending of ['drained', 'STOP', 'SIGINT', 'SIGTERM', 'failure', 'no-zsh', 'trigger-failure', 'disabled']) await t.test(ending, async t => {
    const p = drainProject(t, { autoClean: true, tasks: [{ key: 'a' }, ...(['STOP', 'SIGINT', 'SIGTERM'].includes(ending) ? [{ key: 'b', deps: ['a'] }] : [])] });
    const bin = join(p.base, 'stub-bin'), orbit = join(bin, 'orbit');
    renameSync(orbit, `${orbit}-dispatch`);
    const calls = join(p.base, 'cleanup-calls.jsonl'), release = join(p.base, 'cleanup-release');
    writeFileSync(orbit, `#!${process.execPath}\n` + `
      const fs = require('fs'), cp = require('child_process');
      if (process.argv[2] !== 'wt') {
        const r = cp.spawnSync(${JSON.stringify(`${orbit}-dispatch`)}, process.argv.slice(2), {stdio:'inherit'});
        process.exit(r.status ?? 2);
      }
      fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify({args:process.argv.slice(2),
        report: fs.existsSync(${JSON.stringify(join(p.dir, 'REPORT.md'))}) && fs.existsSync(${JSON.stringify(join(p.dir, 'report.json'))})}) + '\\n');
      if (${JSON.stringify(ending)} === 'failure') process.exit(7);
      const timer = setInterval(() => { if (fs.existsSync(${JSON.stringify(release)}) || !fs.existsSync(${JSON.stringify(p.base)})) { clearInterval(timer); process.exit(0); } }, 20);
    `);
    chmodSync(orbit, 0o755);
    const rows = () => { try { return readFileSync(calls, 'utf8').trim().split('\n').map(JSON.parse); } catch { return []; } };
    t.after(() => { if (existsSync(p.base)) writeFileSync(release, 'release'); });
    if (ending === 'no-zsh') {
      // The actual zsh spawn fails at its process boundary; no host binaries are altered.
      writeFileSync(join(bin, 'zsh'), '#!/bin/sh\necho zsh unavailable >&2\nexit 127\n'); chmodSync(join(bin, 'zsh'), 0o755);
    }
    if (ending === 'trigger-failure') {
      const cache = join(p.env.HOME, '.cache', 'orbit'); mkdirSync(cache, { recursive: true });
      writeFileSync(join(cache, 'wt-clean'), 'not a directory');
    }
    if (ending === 'disabled') {
      const file = join(p.main, '.orbit', 'config.json');
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), worktrees: { autoClean: false } }));
      p.git('-C', p.main, 'add', '.orbit/config.json'); p.git('-C', p.main, 'commit', '-qm', 'disable unattended clean-up');
      p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
    }

    if (['STOP', 'SIGINT', 'SIGTERM'].includes(ending)) p.plan({ a: [{ hold: 'agent-release' }] });
    const loop = p.start(['--json']);
    if (['STOP', 'SIGINT', 'SIGTERM'].includes(ending)) {
      await p.until(() => p.attempts().some(a => a.outcome === 'live'), 'live lane before signal');
      await p.until(() => rows().length === 1, 'start cleaner before stopping');
      if (ending === 'STOP') writeFileSync(join(p.dir, 'STOP'), 'stop');
      else loop.child.kill(ending);
      if (ending === 'STOP') p.put('agent-release');
    }
    const r = await loop.done;
    if (['SIGINT', 'SIGTERM'].includes(ending)) {
      p.put('agent-release');
      await p.until(() => existsSync(join(p.attempts()[0].run_dir, 'exit.json')), 'signalled lane to finish before fixture teardown');
    }
    assert.equal(r.status, ['STOP', 'SIGINT', 'SIGTERM'].includes(ending) ? 1 : 0, r.stderr);
    const out = report(r);
    assert.equal(out.ended_by, ['SIGINT', 'SIGTERM'].includes(ending) ? 'signal' : ending === 'STOP' ? 'stop' : 'drained');
    assert.deepEqual(p.json('report.json'), out, 'clean-up never rewrites the report');
    if (['failure', 'no-zsh', 'trigger-failure'].includes(ending)) {
      await p.until(() => p.log('cleanup-failed').length === 2, 'both detached failures logged');
      assert.deepEqual(p.log('cleanup-failed').map(e => e.phase).sort(), ['end', 'start']);
      assert.ok(p.log('cleanup-failed').every(e => (ending === 'trigger-failure' ? /ENOTDIR|EEXIST/ : /7|127/).test(e.detail)));
    } else if (ending === 'disabled') {
      assert.equal(existsSync(calls), false);
      assert.equal(existsSync(join(p.env.HOME, '.cache', 'orbit', 'wt-clean')), false);
    } else {
      await p.until(() => rows().length === 2, 'both cleaners started without their release file');
      assert.deepEqual(rows().map(row => row.args), [['wt', 'clean', '--unattended'], ['wt', 'clean', '--unattended']]);
      assert.deepEqual(rows().map(row => row.report), [false, true], 'start precedes and end follows final report');
      assert.equal(existsSync(release), false, 'drain exited while both cleaners remain blocked');
    }
    writeFileSync(release, 'release');
  });
});

test('BF-MX9SL90HRYQ0: continuation retries worker index/ref locks through landing', async t => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ land: false, reportHold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts().some(a => a.run_dir && existsSync(join(a.run_dir, 'awaiting-report'))), 'first worker committed');
  p.failWorkerGit({
    add: "fatal: Unable to create 'index.lock': File exists",
    commit: "fatal: cannot lock ref 'HEAD': File exists",
    fetch: "error: cannot lock ref 'refs/remotes/origin/staging': File exists",
    rebase: "fatal: Unable to create 'index.lock': File exists",
    push: 'remote: error: cannot lock ref refs/heads/staging: File exists',
  });
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr + p.diagnostics());
  assert.deepEqual(p.attempts().map(a => a.outcome), ['ended', 'landed']);
  for (const op of ['add', 'commit', 'fetch', 'rebase', 'push']) assert.ok(existsSync(join(p.base, `failed-${op}`)), op);
});

test('BF-MX9SL90HRYQ0: fixture launch retries a worktree ref lock', async t => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.failWorkerGit({ worktree: "fatal: cannot lock ref 'refs/heads/feat-task': File exists" });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr + p.diagnostics());
  assert.equal(p.calls().length, 1, 'the launch retries before refusing or consuming a step');
  assert.ok(existsSync(join(p.base, 'failed-worktree')));
});

test('BF-MX9SL90HRYQ0: fixture Git reports permanent errors without retrying', async t => {
  const p = drainProject(t);
  p.failWorkerGit({ add: 'fatal: Permission denied' });
  const r = await gitRetry(['add', '-A'], { cwd: p.main, env: p.env });
  assert.equal(r.status, 1, 'retrying would execute real git add and incorrectly succeed');
  assert.match(r.stderr, /Permission denied/);
});

const NO_ZSH = spawnExited('sh', ['-c', 'command -v zsh']).status !== 0 ? 'zsh is not installed here' : false;

test('BF-249: wt_autoclean phase end drains remaining eligible batches up to bounded pass cap', { skip: NO_ZSH }, t => {
  const p = drainProject(t, { autoClean: true });
  const bin = join(p.base, 'stub-bin'), orbit = join(bin, 'orbit');
  const readJsonl = (file) => {
    try { return readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); }
    catch { return []; }
  };
  writeFileSync(orbit, `#!${process.execPath}\n` + `
    const fs = require('fs');
    const callsFile = process.env.BF249_CALLS, planFile = process.env.BF249_PLAN;
    let calls = 0;
    try { calls = fs.readFileSync(callsFile, 'utf8').trim().split('\\n').filter(Boolean).length; } catch {}
    fs.appendFileSync(callsFile, JSON.stringify({ pass: calls + 1, args: process.argv.slice(2) }) + '\\n');
    const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
    const step = plan[Math.min(calls, plan.length - 1)];
    if (step.stdout) process.stdout.write(step.stdout + '\\n');
    if (step.stderr) process.stderr.write(step.stderr + '\\n');
    process.exit(step.exit ?? 0);
  `);
  chmodSync(orbit, 0o755);
  let caseNo = 0;
  const runCase = (phase, plan) => {
    caseNo += 1;
    const planFile = join(p.base, `clean-plan-${caseNo}.json`);
    const callsFile = join(p.base, `clean-calls-${caseNo}.jsonl`);
    const logFile = join(p.base, `drain-${caseNo}.jsonl`);
    writeFileSync(planFile, JSON.stringify(plan));
    const r = spawnExited(process.execPath, [join(ROOT, 'ops/wt_autoclean.mjs'), '--run', p.main, logFile, phase], {
      cwd: p.main, env: { ...p.env, BF249_CALLS: callsFile, BF249_PLAN: planFile }, encoding: 'utf8', timeout: 30_000,
    });
    return { r, calls: readJsonl(callsFile), logged: readJsonl(logFile) };
  };
  // phase === 'end' drains 3 batches (5 + 5 + 2) until eligible remaining reaches 0.
  const multi = runCase('end', [
    { stdout: 'CLEAN UP (unattended): removed 5, kept 0, eligible remaining 7; complete' },
    { stdout: 'CLEAN UP (unattended): removed 5, kept 0, eligible remaining 2; complete' },
    { stdout: 'CLEAN UP (unattended): removed 2, kept 0, eligible remaining 0; complete' },
  ]);
  assert.equal(multi.r.status, 0, multi.r.stderr);
  assert.equal(multi.calls.length, 3, 'phase end repeats until eligible remaining is 0');
  assert.match(multi.r.stdout, /eligible remaining 7[\s\S]*eligible remaining 2[\s\S]*eligible remaining 0/);
  assert.deepEqual(multi.logged, []);
  // phase === 'start' (and 'launch') preserves single-invocation 5-worktree cap.
  for (const phase of ['start', 'launch']) {
    const single = runCase(phase, [
      { stdout: 'CLEAN UP (unattended): removed 5, kept 0, eligible remaining 7; complete' },
    ]);
    assert.equal(single.r.status, 0, single.r.stderr);
    assert.equal(single.calls.length, 1, `${phase} runs once even with remaining eligible worktrees`);
  }
  // Zero progress (removed 0) stops immediately without looping.
  const zero = runCase('end', [
    { stdout: 'CLEAN UP (unattended): removed 0, kept 2, eligible remaining 5; another clean-up holds the lock; skipped' },
  ]);
  assert.equal(zero.r.status, 0, zero.r.stderr);
  assert.equal(zero.calls.length, 1, 'removed 0 stops immediately');
  // Endless remaining eligible worktrees stop at the bounded pass cap (20).
  const capped = runCase('end', [
    { stdout: 'CLEAN UP (unattended): removed 5, kept 0, eligible remaining 99; complete' },
  ]);
  assert.equal(capped.r.status, 0, capped.r.stderr);
  assert.equal(capped.calls.length, 20, 'phase end stops at the 20-pass cap');
  // Failure on a later pass reports cleanup-failed and stops.
  const failed = runCase('end', [
    { stdout: 'CLEAN UP (unattended): removed 5, kept 0, eligible remaining 5; complete' },
    { stdout: 'CLEAN UP (unattended): removed 0, kept 0, eligible remaining 0; refused: base fetch failed', exit: 1 },
  ]);
  assert.equal(failed.calls.length, 2);
  assert.equal(failed.logged.length, 1);
  assert.equal(failed.logged[0].event, 'cleanup-failed');
  assert.equal(failed.logged[0].phase, 'end');
  assert.match(failed.logged[0].detail, /exited 1/);
});

// ---- BF-MXBURT7H6CX5: end-to-end Option 3C pending_ci reconciliation in ops/drain.mjs --------------------------------

function option3cDrainSetup(t, { mode }) {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const cfgPath = join(p.main, '.orbit', 'config.json');
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  writeFileSync(cfgPath, `${JSON.stringify({ ...cfg, router: { mode: 'automatic', policy: POLICY_VERSION }, yolo: { migrations: 'none' } }, null, 2)}\n`);
  p.git('-C', p.main, 'add', '.orbit/config.json');
  p.git('-C', p.main, 'commit', '-qm', 'enable automatic router and yolo');
  p.git('-C', p.main, 'push', '-q', 'origin', 'HEAD');
  const act = fixtureActivation(p.main, p.env.HOME, { stubs: false, google: true });
  const yolo = switchFile(act.env);
  mkdirSync(dirname(yolo), { recursive: true });
  writeFileSync(yolo, JSON.stringify({ [p.main]: { since: '2026-12-06T00:00:00.000Z' } }));

  const bin = join(p.base, 'option3c-bin');
  mkdirSync(bin, { recursive: true });
  const prFile = join(p.base, 'prs', '287.json');
  const countFile = join(p.base, 'worker-count.json');
  const streamSuccess = readFileSync(join(ROOT, 'tests', 'fixtures', 'antigravity', 'success.ndjson'), 'utf8');
  const taskId = p.ids.a;
  const branch = `feat/${taskId.toLowerCase()}`;
  const wt = join(p.main, '.claude', 'worktrees', `feat-${taskId.toLowerCase()}`);
  const prUrl = 'https://github.com/example/fixture/pull/287';

  // Helper code embedded in agy & claude stubs to perform attempt 1 (open PR with IN_PROGRESS CI) or attempt 2 (land).
  const workerBody = `
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const countFile = ${JSON.stringify(countFile)}, prFile = ${JSON.stringify(prFile)};
let n = 0;
try { n = JSON.parse(fs.readFileSync(countFile, 'utf8')); } catch {}
n += 1;
fs.writeFileSync(countFile, JSON.stringify(n));
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
if (n === 1) {
  fs.writeFileSync('attempt-1.txt', 'first attempt\\n');
  git('add', 'attempt-1.txt');
  git('commit', '-qm', 'attempt 1 change');
  git('push', '-q', '-u', 'origin', 'HEAD');
  const head = git('rev-parse', 'HEAD');
  fs.mkdirSync(path.dirname(prFile), { recursive: true });
  fs.writeFileSync(prFile, JSON.stringify({
    number: 287, url: ${JSON.stringify(prUrl)}, state: 'OPEN', headRefName: ${JSON.stringify(branch)}, headRefOid: head, labels: [],
    statusCheckRollup: [{ name: 'ci-ok', workflowName: 'test', status: 'IN_PROGRESS', conclusion: null,
      detailsUrl: 'https://github.com/example/fixture/actions/runs/501/job/1', startedAt: '2026-12-06T00:00:00Z' }],
  }));
} else {
  const r = execFileSync(${JSON.stringify(process.execPath)}, [${JSON.stringify(join(ROOT, 'ops', 'backlog_cli.mjs'))}, 'done', ${JSON.stringify(taskId)}], { encoding: 'utf8' });
  fs.writeFileSync('attempt-2.txt', 'fixed\\n');
  git('add', '-A');
  git('commit', '-qm', 'attempt 2 fix');
  git('push', '-q', 'origin', 'HEAD:' + ${JSON.stringify(p.config.branches.base)});
  const pr = JSON.parse(fs.readFileSync(prFile, 'utf8'));
  fs.writeFileSync(prFile, JSON.stringify({ ...pr, state: 'MERGED', mergedAt: new Date().toISOString() }));
}
`;

  writeFileSync(join(bin, 'agy'), `#!${process.execPath}
const argv = process.argv.slice(2);
if (argv[0] === '--version') { console.log(${JSON.stringify(act.builds.antigravity)}); process.exit(0); }
${workerBody}
process.stdout.write(${JSON.stringify(streamSuccess)}.replace(/"model":"gemini-4-[a-z]+-[a-z]+"/, '"model":"' + argv[argv.indexOf('--model') + 1] + '"'));
process.exit(0);
`, { mode: 0o755 });

  writeFileSync(join(bin, 'claude'), `#!${process.execPath}
const argv = process.argv.slice(2);
if (argv[0] === '--version') { console.log('fixture'); process.exit(0); }
${workerBody}
console.log(JSON.stringify({ type: 'system', subtype: 'init', session_id: 's-recovery' }));
console.log(JSON.stringify({ type: 'result', subtype: 'success', result: 'Fixed CI failure and landed.' }));
process.exit(0);
`, { mode: 0o755 });

  writeFileSync(join(bin, 'codex'), `#!${process.execPath}
if (process.argv[2] === '--version') { console.log('fixture'); process.exit(0); }
process.exit(0);
`, { mode: 0o755 });

  // gh stub serving both `gh pr list` (for ops/drain.mjs) and `gh pr view` (for inspectPullRequestCi / verifyCompletion).
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2);
const opt = name => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; };
const dir = ${JSON.stringify(join(p.base, 'prs'))};
const readAll = () => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) : [];
if (argv[0] === 'pr' && argv[1] === 'list') {
  const state = (opt('--state') || 'open').toUpperCase(), head = opt('--head');
  console.log(JSON.stringify(readAll().filter(x => (state === 'ALL' || x.state === state) && (!head || x.headRefName === head))));
  process.exit(0);
}
if (argv[0] === 'pr' && argv[1] === 'view') {
  const pr = readAll()[0];
  if (!pr) { console.error('no pull requests found'); process.exit(1); }
  console.log(JSON.stringify(pr));
  process.exit(0);
}
console.error('gh stub unsupported: ' + argv.join(' '));
process.exit(1);
`, { mode: 0o755 });

  const offered = ['opus-high', 'astra-high'].map(id => ({
    ...profileConfig(profileById(id)),
    admission: 'incumbent', qualification: `activation-${id}`, authority: 'operator-exception', reference: 'fixture-only',
  }));
  const firstDecision = join(p.base, 'first-decision.json');
  writeFileSync(firstDecision, JSON.stringify({ outcome: 'selected', choice: profileConfig(profileById('neon-xhigh')), eligible: offered, reasons: [] }));

  // orbit shim bridging ops/drain.mjs to REAL ops/dispatch_headless.mjs launch.
  writeFileSync(join(bin, 'orbit'), `#!${process.execPath}
const fs = require('fs'), { spawnSync } = require('child_process');
const argv = process.argv.slice(2);
const opt = name => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; };
if (argv[0] === 'load' && argv[1] === 'check') { console.log(JSON.stringify({ verdict: 'fit', refusals: [], unreadable: [] })); process.exit(0); }
if (argv[0] === 'plan' && argv[1] === 'route') {
  const out = opt('--out');
  fs.writeFileSync(out, JSON.stringify({ outcome: 'selected', choice: ${JSON.stringify(offered[0])}, eligible: ${JSON.stringify(offered)}, reasons: [] }));
  process.exit(0);
}
if (argv[0] === 'plan') {
  const r = spawnSync(${JSON.stringify(process.execPath)}, [${JSON.stringify(join(ROOT, 'ops', 'plan.mjs'))}, ...argv.slice(1)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
if (argv[0] === 'router' && argv[1] === 'request') {
  fs.writeFileSync(opt('--out'), JSON.stringify({ request: { task: { id: argv[2] } }, writer: JSON.parse(fs.readFileSync(opt('--dispatch'), 'utf8')).writer }));
  process.exit(0);
}
if (argv[0] === 'dispatch' && argv.includes('--headless')) {
  const task = argv[1], provider = opt('--provider'), profile = opt('--profile'), note = opt('--note');
  const wt = ${JSON.stringify(wt)}, branch = ${JSON.stringify(branch)};
  if (!fs.existsSync(wt)) {
    const g = spawnSync('git', ['-C', ${JSON.stringify(p.main)}, 'worktree', 'add', '-q', wt, '-b', branch, 'origin/' + ${JSON.stringify(p.config.branches.base)}], { encoding: 'utf8' });
    if (g.status !== 0) { console.error(g.stderr); process.exit(1); }
  }
  const launchArgs = [${JSON.stringify(join(ROOT, 'ops', 'dispatch_headless.mjs'))}, 'launch', '--task', task, '--dir', wt, '--state', ${JSON.stringify(join(p.main, '.orbit'))}];
  const env = { ...process.env }; // env-allow: orbit test shim forwards the hermetic environment runDrain gave it
  if (provider === 'auto') {
    launchArgs.push('--provider', 'codex', '--router-harness', '--', '--dangerously-bypass-approvals-and-sandbox');
    if (!fs.existsSync(${JSON.stringify(countFile)})) env.ORBIT_ROUTER_DECISION = ${JSON.stringify(firstDecision)};
    else delete env.ORBIT_ROUTER_DECISION;
  } else {
    launchArgs.push('--provider', provider, ...(profile ? ['--profile', profile] : []), '--', '--dangerously-skip-permissions');
  }
  const brief = 'Work on ' + task + (note && fs.existsSync(note) ? '\\n\\n' + fs.readFileSync(note, 'utf8') : '') + '\\n';
  const r = spawnSync(${JSON.stringify(process.execPath)}, launchArgs, { cwd: ${JSON.stringify(p.main)}, env, input: brief, encoding: 'utf8' });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  process.exit(r.status ?? 1);
}
console.error('orbit shim unsupported: ' + argv.join(' '));
process.exit(2);
`, { mode: 0o755 });

  const env = {
    ...act.env,
    PATH: `${bin}:${act.env.PATH}`,
    GEMINI_API_KEY: 'fixture-gemini-key',
    ORBIT_ANTIGRAVITY_GITHUB_TOKEN: 'github_pat_fixture',
  };
  return { p, env, wt, prFile, prUrl, branch, taskId, artifact: `${wt}:${taskId}`, mode };
}

test('BF-MXBURT7H6CX5: drain Option 3C reconciles pending_ci for pinned-profile retries, unpinned escalation, and infrastructure holds', async t => {
  await t.test('pinned --profile drain runs attempt 2 on the pinned profile and lands after red remote CI', async t => {
    const s = option3cDrainSetup(t, { mode: 'pinned' });
    const loop = s.p.start(['--provider', 'antigravity', '--profile', 'neon-xhigh', '--json'], s.env);
    await s.p.until(() => {
      const a = readAttempts(s.p.main, s.artifact).attempts[0];
      return a?.state === 'stopped' && a.pending_ci === true;
    }, 'attempt 1 stopped with pending_ci: true');

    // Flip remote PR checks to red on the matching head SHA so Option 3C triggers attempt 2.
    const pr = JSON.parse(readFileSync(s.prFile, 'utf8'));
    writeAtomic(s.prFile, JSON.stringify({
      ...pr,
      statusCheckRollup: [
        { name: 'prescreen', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/501/job/2', startedAt: '2026-12-06T00:01:00Z' },
        { name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/501/job/3', startedAt: '2026-12-06T00:02:00Z' },
      ],
    }));

    const r = await loop.done;
    assert.equal(r.status, 0, `${r.stderr}\n${s.p.diagnostics()}`);
    assert.deepEqual(outcomes(s.p, report(r)).landed, ['a']);
    const attempts = s.p.attempts().filter(a => a.outcome !== 'refused');
    assert.equal(attempts.length, 2, 'attempt 1 and Option 3C attempt 2');
    assert.equal(attempts[1].profile, 'neon-xhigh');
    assert.equal(attempts[1].provider, 'antigravity');
    const brief2 = readFileSync(join(attempts[1].run_dir, 'brief.md'), 'utf8');
    assert.match(brief2, /Bounded recovery: the predecessor has stopped\./);
    assert.match(brief2, /"source":"remote-ci"/);
    const launches = readLaunches(s.p.main).rows.filter(row => row.site === 'headless' && row.task === s.taskId);
    assert.equal(launches.at(-1).recovery?.authority, 'drain-pinned-profile');
  });

  await t.test('pinned --profile drain holds without burning attempt 2 when remote CI failed on TIMED_OUT infrastructure', async t => {
    const s = option3cDrainSetup(t, { mode: 'pinned-infra' });
    const loop = s.p.start(['--provider', 'antigravity', '--profile', 'neon-xhigh', '--json'], s.env);
    await s.p.until(() => {
      const a = readAttempts(s.p.main, s.artifact).attempts[0];
      return a?.state === 'stopped' && a.pending_ci === true;
    }, 'attempt 1 stopped with pending_ci: true');

    const pr = JSON.parse(readFileSync(s.prFile, 'utf8'));
    writeAtomic(s.prFile, JSON.stringify({
      ...pr,
      statusCheckRollup: [
        { name: 'test (ubuntu-latest, 5)', workflowName: 'test', status: 'COMPLETED', conclusion: 'TIMED_OUT', detailsUrl: 'https://github.com/example/fixture/actions/runs/501/job/2', startedAt: '2026-12-06T00:01:00Z' },
        { name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/501/job/3', startedAt: '2026-12-06T00:02:00Z' },
      ],
    }));

    const r = await loop.done;
    assert.equal(r.status, 1, r.stderr);
    const refused = s.p.log('refused');
    assert.ok(refused.length >= 1, 'infrastructure hold refused attempt 2');
    assert.match(refused[0].detail, /route refused: recovery-held: no verified implementation failure/);
    assert.equal(readAttempts(s.p.main, s.artifact).attempts.length, 1, 'attempt 2 was never burned');
  });

  await t.test('unpinned --provider auto drain reconciles pending_ci and escalates attempt 2 via RECOVERY[from] with CI diagnostics', async t => {
    const s = option3cDrainSetup(t, { mode: 'auto' });
    const loop = s.p.start(['--provider', 'auto', '--json'], s.env);
    await s.p.until(() => {
      const a = readAttempts(s.p.main, s.artifact).attempts[0];
      return a?.state === 'stopped' && a.pending_ci === true;
    }, 'attempt 1 stopped with pending_ci: true');

    const pr = JSON.parse(readFileSync(s.prFile, 'utf8'));
    writeAtomic(s.prFile, JSON.stringify({
      ...pr,
      statusCheckRollup: [
        { name: 'test (ubuntu-latest, 5)', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/501/job/2', startedAt: '2026-12-06T00:01:00Z' },
        { name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/501/job/3', startedAt: '2026-12-06T00:02:00Z' },
      ],
    }));

    const r = await loop.done;
    assert.equal(r.status, 0, `${r.stderr}\n${s.p.diagnostics()}`);
    assert.deepEqual(outcomes(s.p, report(r)).landed, ['a']);
    const attempts = s.p.attempts().filter(a => a.outcome !== 'refused');
    assert.equal(attempts.length, 2);
    assert.equal(attempts[0].provider, 'antigravity');
    assert.equal(attempts[1].provider, 'claude', 'escalated across vendors from neon-xhigh to opus-high on Claude');
    const brief2 = readFileSync(join(attempts[1].run_dir, 'brief.md'), 'utf8');
    assert.match(brief2, /Bounded recovery: the predecessor has stopped\./);
    assert.match(brief2, /"source":"remote-ci"/);
    assert.match(brief2, /test \(ubuntu-latest, 5\)/);
  });
});
