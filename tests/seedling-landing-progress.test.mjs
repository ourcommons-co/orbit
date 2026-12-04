import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { landingPaths } from '../ops/seedling_land.mjs';
import { followLanding, landingProgress, observeLanding } from '../ops/seedling_landing_progress.mjs';
import { seedlingLandingTitle } from '../ops/tab_status.mjs';
import { CLI, fixture, landingStatus, tab, TASK_ID, until } from './helpers/seedling-land.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const record = { version: 2, attempt: 'attempt-one', repo: 'fixture/project', base: 'staging', pr: 42,
  url: 'https://example.invalid/fixture/project/pull/42', head: 'a'.repeat(40), state: 'merge-queued',
  taskIds: [TASK_ID], files: [{ path: 'backlog/task.md', blob: 'b'.repeat(40) }], log: '/state/attempt.log' };
const merged = { repo: record.repo, number: record.pr, url: record.url, headRefOid: record.head, baseRefName: record.base,
  state: 'MERGED', mergedAt: '2026-11-01T00:00:00Z', mergeCommit: { oid: 'c'.repeat(40) },
  files: { 'backlog/task.md': record.files[0].blob } };
const observation = evidence => ({ attempt: record.attempt, evidence });

test('only verified merge evidence reads officially in the backlog', () => {
  const verified = landingProgress(record, observation(merged));
  assert.equal(verified.terminal, true);
  for (const text of ['officially in the backlog', record.repo + '/' + record.base, 'PR #42', TASK_ID]) assert.ok(verified.text.includes(text));
  for (const changes of [{ repo: 'other/project' }, { url: merged.url + '1' }, { number: 12 }, { baseRefName: 'main' },
    { headRefOid: 'd'.repeat(40) }, { mergedAt: null }, { mergeCommit: null }, { files: {} },
    { files: { 'backlog/task.md': 'e'.repeat(40) } }, { state: 'OPEN' }, { state: 'CLOSED' }]) {
    const obs = observation({ ...merged, ...changes });
    assert.doesNotMatch(landingProgress(record, obs).text, /officially in the backlog/);
    assert.notEqual(seedlingLandingTitle(record, obs).state, 'done');
  }
  for (const obs of [null, observation(null), { attempt: 'earlier', evidence: merged }]) {
    assert.notEqual(landingProgress(record, obs).state, 'done');
  }
  assert.notEqual(landingProgress({ ...record, version: 1, state: 'merged' }, observation(merged)).state, 'done');
  for (const [fields, label] of [
    [{ state: 'landing', step: 'consent' }, 'Awaiting consent'],
    [{ state: 'landing', step: 'checks', pid: 123 }, 'Handoff accepted · landing · checks'],
    [{ state: 'landing', step: 'push' }, 'Preparing handoff'],
    [{ state: 'proposed' }, 'Awaiting review'], [{ state: 'merge-queued' }, 'Merge queued'],
    [{ state: 'failed', step: 'push', error: 'offline' }, record.log], [{ state: 'declined' }, 'work retained'],
    [{ state: 'unchanged' }, 'nothing to land'],
  ]) {
    const view = landingProgress({ ...record, ...fields });
    assert.ok(view.text.includes(label), view.text);
    assert.ok(view.text.includes(TASK_ID));
  }
  assert.match(landingProgress({ ...record, state: 'landing', pid: 123 }, null, false).text, /interrupted.*NOT LANDED/);
  const open = { ...merged, state: 'OPEN', autoMergeRequest: null, mergeQueueEntry: null };
  for (const [r, evidence, pattern] of [
    [record, open, /Removed from the merge queue/], [record, { ...open, state: 'CLOSED' }, /closed unmerged/],
    [record, { ...open, statusCheckRollup: { state: 'FAILURE' } }, /Checks failed/],
    [{ ...record, state: 'lander-queued' }, { ...open, labels: { nodes: [], pageInfo: { hasNextPage: false } } }, /Removed from the lander queue/],
  ]) {
    const view = landingProgress(r, observation(evidence));
    assert.equal(view.terminal, true); assert.match(view.text, pattern); assert.match(view.text, /NOT LANDED/);
  }
  for (const state of ['proposed', 'lander-queued']) assert.equal(landingProgress({ ...record, state }, observation(open)).terminal, false);
});

test('one observation per pull request per minute, shared between views, with no model call', async t => {
  const root = mkdtempSync(join(tmpdir(), 'seedling-progress-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, 'latest.json'), cache = join(root, 'observations');
  writeFileSync(file, JSON.stringify(record));
  const calls = [], output = [];
  let time = 0;
  const fetch = () => {
    calls.push(time);
    if (calls.length === 1) throw new Error('provider unavailable');
    if (calls.length === 2) return { ...merged, state: 'OPEN', mergeQueueEntry: { id: 'entry' } };
    return merged;
  };
  const observe = r => observeLanding(r, { cache, now: time, fetch });
  await followLanding(file, { write: text => output.push(text), observe, sleep: async ms => {
    assert.ok(ms >= 1000);
    time += ms;
    assert.ok(time <= 120_000, 'the terminal result stops the follower');
    // Another process reading the same persisted cache, including a different attempt on this PR.
    const title = seedlingLandingTitle(record, observe(record));
    assert.ok(title.state === 'done' || title.note.includes('PR #42'));
    assert.notEqual(landingProgress({ ...record, attempt: 'later' }, observe({ ...record, attempt: 'later' })).state, 'done');
  } });
  assert.deepEqual(calls, [0, 60_000, 120_000]);
  assert.match(output.join(''), /unknown, retrying[\s\S]+Merge queued[\s\S]+officially in the backlog/);
  time += 60_000;
  assert.equal(landingProgress(record, observe(record)).state, 'done');
  assert.equal(calls.length, 3);
  assert.equal(readdirSync(cache).some(name => name.endsWith('.lock')), false);
});

test('closing the view after hand-off ends nothing, and reopening repeats no commit, pull request or merge', async t => {
  const fx = fixture(t);
  fx.mint();
  fx.set({ pause: 'pr create' });
  const terminal = tab(t, fx);
  await until(() => existsSync(fx.env.LAND_READY) && terminal.output().includes('Handoff accepted'), 'detached handoff');
  assert.match(terminal.output(), /agent-exited[\s\S]+Reopen progress:/);
  const before = fx.snapshot().head;
  terminal.hup();
  await until(terminal.closed, 'tab process group closed');
  writeFileSync(fx.env.LAND_RELEASE, 'release');
  await until(() => landingStatus(fx)?.state === 'merge-queued', 'detached worker queued the PR');
  const published = landingStatus(fx), status = landingPaths(fx.main, fx.worktree, join(fx.main, '.orbit')).status;
  fx.git('--git-dir', fx.origin, 'update-ref', 'refs/heads/staging', before);
  fx.set({ pr: fx.remote().pr, observedState: 'MERGED' });
  const snapshot = fx.snapshot(), calls = fx.calls().length;
  for (const args of [['--main', fx.main, '--progress', fx.worktree], ['--progress', status]]) {
    const r = spawnExited(process.execPath, [CLI, ...args], { env: fx.env, encoding: 'utf8', timeout: 10000 });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /officially in the backlog.*PR #42.*NF-123456789ABC/);
  }
  assert.equal(before, snapshot.head);
  assert.deepEqual(fx.snapshot(), snapshot);
  assert.deepEqual(JSON.parse(readFileSync(status, 'utf8')), published);
  assert.deepEqual(fx.calls().slice(calls).map(call => call.argv.slice(0, 2)), [['api', 'graphql']]);
  assert.equal(fx.calls().filter(c => c.argv[1] === 'merge').length, 1);
  assert.equal(fx.calls().filter(c => c.argv[1] === 'create').length, 1);
});

test('changing task contents at the consent prompt retains the newer revision for review', async t => {
  const fx = fixture(t, { yolo: false });
  const file = fx.mint(), terminal = tab(t, fx);
  await until(() => terminal.output().includes('[y/N]'), 'consent prompt');
  const edited = readFileSync(file, 'utf8') + '\nLater task content.\n';
  writeFileSync(file, edited);
  terminal.child.stdin.write('yes\n');
  await until(terminal.closed, 'host reports changed work');
  assert.match(landingStatus(fx).error, /contents changed/);
  assert.deepEqual(fx.calls(), []);
  assert.equal(readFileSync(file, 'utf8'), edited);
});

test('the default generated tab stays after queuing and exits with the verified result', async t => {
  const fx = fixture(t);
  fx.mint();
  fx.set({ pause: 'api graphql', observedState: 'MERGED' });
  const terminal = tab(t, fx);
  await until(() => existsSync(fx.env.LAND_READY), 'host receives merge-queued and begins verification');
  assert.equal(landingStatus(fx).state, 'merge-queued');
  assert.equal(terminal.closed(), false);
  assert.match(terminal.output(), /agent-exited[\s\S]+Handoff accepted[\s\S]+merge queued/);
  assert.doesNotMatch(terminal.output(), /officially in the backlog/);
  fx.git('--git-dir', fx.origin, 'update-ref', 'refs/heads/staging', fx.snapshot().head);
  writeFileSync(fx.env.LAND_RELEASE, 'release');
  await until(terminal.closed, 'verification releases the terminal');
  assert.match(terminal.output(), /Verified merged into fixture\/project\/staging.*officially in the backlog/);
  assert.equal(terminal.child.exitCode, 0);
});
