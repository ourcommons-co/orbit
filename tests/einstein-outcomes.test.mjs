import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { replayCommand } from '../ops/einstein_replay.mjs';

const orbit = resolve('bin/orbit');
function fixture(t, einstein = undefined) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'einstein-outcomes-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'repo'), home = join(root, 'home'), state = join(root, 'state'), ideas = join(root, 'ideas');
  for (const dir of [main, home, join(state, 'einstein')]) mkdirSync(dir, { recursive: true });
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@localhost.invalid', GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@localhost.invalid', ORBIT_STATE_DIR: state, ORBIT_IDEAS: ideas };
  spawnExited('git', ['init', '-q', main], { env }); hermeticGit(main);
  spawnExited('git', ['-C', main, 'commit', '--allow-empty', '-qm', 'fixture'], { env });
  adoptFixture(main, { chain: false, adapter: false, extra: { backlog: { dir: 'backlog', cli: 'ops/backlog_cli.mjs', operator: 'operator' }, paths: { ideas, worktrees: join(root, 'wt') }, ...(einstein ? { einstein } : {}) } });
  mkdirSync(join(main, 'ops')); writeFileSync(join(main, 'ops', 'backlog_cli.mjs'), '// fixture CLI boundary\n');
  mkdirSync(join(main, 'backlog', 'archive'), { recursive: true });
  const proposal = id => ({ id, title: id, lens: 'verification-gaps', family: 'checks', statement: 'Observed omission', hypothesis: 'Missing input', test_result: 'raw trace', impact: 'one check', confidence: 'high', rank: 1, solutions: [], verdict: 'solution unknown: investigate' });
  const note = (run, problems) => {
    const dir = join(ideas, 'einstein', run); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'PROPOSALS.md'), `---\nrun: ${run}\nlenses: [verification-gaps]\n---\n## Scan\nRaw sources\n## Problems\n\`\`\`yaml\n${stringify(problems)}\`\`\`\n## Refutations\nRaw refutations\n## Socrates\nFindings\n`);
  };
  const save = (name, value) => writeFileSync(join(state, 'einstein', name + '.json'), JSON.stringify(value));
  const task = (id, status, actuals, archived = false, originRun = 'run-one') => writeFileSync(join(main, 'backlog', ...(archived ? ['archive'] : []), id.toLowerCase() + '.md'), `---\n${stringify({ id, status, origin: { by: 'agent', via: 'einstein', run: originRun, note: 'PROPOSALS.md' }, ...(actuals ? { actuals } : {}) })}---\nTask\n`);
  const run = (...args) => spawnExited(orbit, ['einstein', 'outcomes', ...args], { cwd: main, env, encoding: 'utf8', timeout: 10000 });
  // Asynchronous, so a server in this test process can answer (or not) while the replay runs.
  const runAsync = (...args) => new Promise(resolve => execFile(orbit, ['einstein', 'outcomes', ...args], { cwd: main, env, encoding: 'utf8', timeout: 30000 },
    (error, stdout, stderr) => resolve({ status: error ? error.code : 0, stdout, stderr })));
  const commit = () => { spawnExited('git', ['-C', main, 'add', '-A'], { env }); spawnExited('git', ['-C', main, 'commit', '-qm', 'tasks'], { env }); };
  const head = () => spawnExited('git', ['rev-parse', 'HEAD'], { cwd: main, encoding: 'utf8' }).stdout.trim();
  const file = run => join(ideas, 'einstein', run, 'OUTCOMES.md');
  const read = run => parse(readFileSync(file(run), 'utf8').match(/```yaml\n([\s\S]*)```/)[1]);
  return { root, main, state, ideas, proposal, note, save, task, run, runAsync, commit, head, file, read };
}

test('outcomes joins raw verdicts, both actuals shapes, archived and open tasks; reruns replace records', t => {
  const f = fixture(t);
  const falsifier = { command: `touch '${join(f.root, 'must-not-execute')}'`, baseline: '0\nraw: reading', window: 'HEAD abc on 2026-11-01' };
  const problems = Array.from({ length: 7 }, (_, i) => f.proposal('P' + (i + 1)));
  problems[0].falsifier = falsifier; problems[4].falsifier = 'none — requires field evidence';
  f.note('run-one', problems); f.note('no-verdicts', [f.proposal('P1')]);
  f.note('parked-only', [f.proposal('P1')]);
  const ids = ['EN-AAAAAAAAAAAA', 'EN-BBBBBBBBBBBB', 'EN-CCCCCCCCCCCC', 'EN-DDDDDDDDDDDD'];
  const batch = { run: 'batch-one', unit: 2, pr: 123, outcome: 'merged', ci_attempts: 1, cost_usd: 0 };
  const dispatch = { session: '11111111-1111-4111-8111-111111111111', harness: 'codex', cost_usd: 1.2 };
  f.task(ids[0], 'DONE', batch); f.task(ids[1], 'DONE', dispatch);
  f.task(ids[2], 'DONE', { ...batch, pr: 456 }, true); f.task(ids[3], 'TODO');
  f.save('qualified', ids.map((task, i) => ({ run: 'run-one', proposal: 'P' + (i + 1), task })));
  f.save('verdicts', [{ run: 'run-one', proposal: 'P5', verdict: 'parked', reason: 'Need another window\nraw evidence' }, { run: 'run-one', proposal: 'P6', verdict: 'rejected', reason: 'Competing cause confirmed' }, { run: 'parked-only', proposal: 'P1', verdict: 'parked', reason: 'Wait' }]);
  const beforeState = readdirSync(f.state, { recursive: true }).map(p => [p, p.endsWith('.json') ? readFileSync(join(f.state, p), 'utf8') : null]);
  const r = f.run(); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /wrote 2 OUTCOMES.md/);
  const doc = f.read('run-one'), rows = doc.proposals;
  assert.equal(doc.run, 'run-one'); assert.ok(Number.isFinite(Date.parse(doc.date)));
  assert.equal(doc.head, spawnExited('git', ['rev-parse', 'HEAD'], { cwd: f.main, encoding: 'utf8' }).stdout.trim());
  assert.equal(rows.length, 7);
  assert.deepEqual(rows[0], { proposal: 'P1', lens: 'verification-gaps', family: 'checks', verdict: 'graduated', reason: 'unknown', task: ids[0], status: 'DONE', actuals: batch, falsifier, readings: [] });
  assert.deepEqual(rows[1].actuals, { ...dispatch, pr: 'unknown', outcome: 'unknown', ci_attempts: 'unknown', run: 'unknown', unit: 'unknown' });
  assert.equal(rows[2].status, 'DONE'); assert.equal(rows[2].actuals.pr, 456);
  assert.equal(rows[3].status, 'TODO'); assert.ok(Object.values(rows[3].actuals).every(v => v === 'unknown'));
  assert.equal(rows[4].verdict, 'parked'); assert.equal(rows[4].reason, 'Need another window\nraw evidence');
  assert.equal(rows[4].falsifier, 'none — requires field evidence');
  assert.equal(rows[5].verdict, 'rejected'); assert.equal(rows[5].reason, 'Competing cause confirmed');
  assert.equal(rows[6].verdict, 'unqualified'); assert.equal(rows[6].falsifier, 'unknown');
  assert.ok(rows.every(p => p.readings.length === 0));
  assert.equal(existsSync(join(f.root, 'must-not-execute')), false);
  assert.equal(existsSync(f.file('no-verdicts')), false);
  assert.equal(f.read('parked-only').proposals[0].reason, 'Wait');
  assert.doesNotMatch(readFileSync(f.file('run-one'), 'utf8'), /not landed/);
  f.task(ids[3], 'DONE', dispatch, true); rmSync(join(f.main, 'backlog', ids[3].toLowerCase() + '.md'));
  assert.equal(f.run().status, 0);
  assert.equal(f.read('run-one').proposals.length, 7); assert.equal(f.read('run-one').proposals[3].status, 'DONE');
  assert.deepEqual(readdirSync(f.state, { recursive: true }).map(p => [p, p.endsWith('.json') ? readFileSync(join(f.state, p), 'utf8') : null]), beforeState);
});

test('outcomes reports corrupt host state and malformed proposals without replacing an existing join', t => {
  const f = fixture(t); f.note('run-one', [f.proposal('P1')]);
  f.save('verdicts', [{ run: 'run-one', proposal: 'P1', verdict: 'parked', reason: 'Wait' }]);
  assert.equal(f.run().status, 0); const before = readFileSync(f.file('run-one'), 'utf8');
  f.save('verdicts', [{ run: 'run-one', proposal: 'P1', verdict: 'parked' }]);
  const bad = f.run(); assert.equal(bad.status, 1); assert.match(bad.stderr, /invalid Einstein verdict state/);
  assert.equal(readFileSync(f.file('run-one'), 'utf8'), before);
  f.save('verdicts', [{ run: 'run-one', proposal: 'P1', verdict: 'parked', reason: 'Wait' }]);
  f.note('run-one', [{ ...f.proposal('P1'), falsifier: 42 }]);
  const malformed = f.run(); assert.equal(malformed.status, 1); assert.match(malformed.stderr, /invalid proposal run run-one: invalid falsifier/);
  assert.equal(readFileSync(f.file('run-one'), 'utf8'), before);
  assert.equal(f.run('--nope').status, 64);
});

test('outcomes keeps missing tasks unknown and refuses a mismatched Einstein back-link', t => {
  const f = fixture(t); f.note('run-one', [f.proposal('P1')]);
  const task = 'EN-AAAAAAAAAAAA'; f.save('qualified', [{ run: 'run-one', proposal: 'P1', task }]);
  assert.equal(f.run().status, 0); assert.equal(f.read('run-one').proposals[0].status, 'unknown');
  f.task(task, 'DONE', { pr: 42 }, false, 'another-run');
  const r = f.run(); assert.equal(r.status, 1); assert.match(r.stderr, /mismatched Einstein origin/);
  assert.equal(f.read('run-one').proposals[0].actuals.pr, 'unknown');
});

const darwinOnly = { skip: process.platform !== 'darwin' && 'replay containment is sandbox-exec, macOS only' };
const falsifier = (command, baseline = 'raw baseline') => ({ command, baseline, window: 'HEAD at proposal time' });

test('replay appends a dated reading per falsifier and keeps earlier readings', darwinOnly, async t => {
  const f = fixture(t);
  const runDir = join(f.ideas, 'einstein', 'run-one'), count = join(runDir, 'count');
  const problems = ['P1', 'P2', 'P3', 'P4'].map(id => f.proposal(id));
  problems[0].falsifier = falsifier('git rev-parse HEAD', 'abc at proposal time');
  problems[1].falsifier = falsifier(`printf x >> '${count}'; echo nope >&2; exit 3`);
  problems[2].falsifier = 'none — requires field evidence';
  f.note('run-one', problems);
  const task = 'EN-AAAAAAAAAAAA';
  f.task(task, 'DONE', { pr: 7 }); f.commit();
  f.save('qualified', [{ run: 'run-one', proposal: 'P1', task }]);
  f.save('verdicts', [{ run: 'run-one', proposal: 'P2', verdict: 'parked', reason: 'Wait' }, { run: 'run-one', proposal: 'P3', verdict: 'rejected', reason: 'No' }]);

  const first = await f.runAsync('--replay');
  assert.equal(first.status, 0, first.stderr); assert.match(first.stdout, /replayed 2 falsifiers/);
  let rows = f.read('run-one').proposals;
  const [pass] = rows[0].readings;
  assert.deepEqual(Object.keys(pass), ['date', 'head', 'days_since_close', 'command', 'baseline', 'exit', 'reading']);
  assert.ok(Number.isFinite(Date.parse(pass.date)));
  assert.equal(pass.head, f.head()); assert.equal(pass.days_since_close, 0, 'the task closed in a commit made today');
  assert.equal(pass.command, 'git rev-parse HEAD'); assert.equal(pass.baseline, 'abc at proposal time');
  assert.equal(pass.exit, 0); assert.equal(pass.reading, `${f.head()}\n`);
  const [fail] = rows[1].readings;
  assert.equal(fail.exit, 3); assert.equal(fail.reading, 'nope\n'); assert.equal(fail.days_since_close, 'unknown', 'no task');
  assert.equal(readFileSync(count, 'utf8'), 'x', 'a failing command runs once, never retried');
  assert.deepEqual(rows[2].readings, [], 'a none falsifier gets no reading');
  assert.deepEqual(rows[3].readings, [], 'no falsifier, no reading');
  assert.deepEqual(readdirSync(runDir).filter(n => n.startsWith('.replay-')), [], 'the scratch folder is removed');

  const plain = f.run(); assert.equal(plain.status, 0, plain.stderr);
  assert.deepEqual(f.read('run-one').proposals[0].readings, [pass], 'a join without --replay keeps the history and adds nothing');

  const second = await f.runAsync('--replay'); assert.equal(second.status, 0, second.stderr);
  rows = f.read('run-one').proposals;
  assert.equal(rows[0].readings.length, 2); assert.deepEqual(rows[0].readings[0], pass, 'the earlier reading is kept as it was');
  assert.equal(rows[1].readings.length, 2); assert.equal(readFileSync(count, 'utf8'), 'xx');
});

test('BF-einstein-landings: outcomes --replay computes days_since_close on every platform', async t => {
  const f = fixture(t);
  const problems = ['P1', 'P2'].map(id => ({ ...f.proposal(id), falsifier: falsifier('git rev-parse HEAD', 'abc at proposal time') }));
  f.note('run-one', problems);
  const closed = 'EN-AAAAAAAAAAAA', uncommitted = 'EN-BBBBBBBBBBBB';
  f.task(closed, 'DONE', { pr: 7 }); f.commit();
  f.task(uncommitted, 'DONE', { pr: 8 });
  f.save('qualified', [{ run: 'run-one', proposal: 'P1', task: closed }, { run: 'run-one', proposal: 'P2', task: uncommitted }]);

  const r = await f.runAsync('--replay');
  assert.equal(r.status, 0, r.stderr);
  const [committed, pending] = f.read('run-one').proposals.map(p => p.readings[0]);
  assert.equal(committed.days_since_close, 0, 'a committed closed task computes days_since_close on every platform');
  assert.equal(pending.days_since_close, 'unknown', 'an uncommitted close has no landing commit');
  if (process.platform === 'darwin') {
    assert.equal(committed.exit, 0);
    assert.equal(committed.reading, `${f.head()}\n`);
  } else {
    assert.equal(committed.exit, null);
    assert.equal(committed.reading, `not run — containment unavailable on ${process.platform}`);
  }
});

test('a replayed command cannot write outside its run folder or reach the network', darwinOnly, async t => {
  const f = fixture(t, { replay: { timeoutSeconds: 1, outputBytes: 1000 } });
  const connections = [];
  const server = createServer(socket => { connections.push(socket.remoteAddress); socket.end('HTTP/1.0 200 OK\r\n\r\nreached\n'); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const escaped = join(f.root, 'escaped'), home = join(f.root, 'home');
  writeFileSync(join(home, '.netrc'), 'machine example.invalid password secret\n');
  const problems = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'].map(id => f.proposal(id));
  problems[0].falsifier = falsifier(`touch '${escaped}'`);
  problems[1].falsifier = falsifier(`curl -sS -m 5 http://127.0.0.1:${server.address().port}/`);
  problems[2].falsifier = falsifier('sleep 30');
  problems[3].falsifier = falsifier('yes | head -c 5000');
  problems[4].falsifier = falsifier(`cat '${join(home, '.netrc')}'`);
  problems[5].falsifier = falsifier(`git log -1 --format=%s`);
  f.note('run-one', problems);
  f.save('verdicts', problems.map(p => ({ run: 'run-one', proposal: p.id, verdict: 'parked', reason: 'Wait' })));

  const r = await f.runAsync('--replay');
  assert.equal(r.status, 0, r.stderr);
  const [write, network, slow, loud, secret, read] = f.read('run-one').proposals.map(p => p.readings[0]);
  assert.ok(write.exit !== 0 && write.exit !== null, 'an escaping write is recorded as a failed command');
  assert.match(write.reading, /Operation not permitted/);
  assert.equal(existsSync(escaped), false, 'and leaves no file behind');
  assert.ok(network.exit !== 0 && network.exit !== null, 'a network attempt is recorded as a failed command');
  assert.doesNotMatch(network.reading, /reached/); assert.deepEqual(connections, [], 'the server saw no connection');
  assert.deepEqual([slow.exit, slow.reading], [null, 'not run — timeout']);
  assert.deepEqual([loud.exit, loud.reading], [null, 'not run — output over 1000 bytes']);
  assert.ok(secret.exit !== 0 && !secret.reading.includes('secret'), 'host credentials are not readable');
  assert.deepEqual([read.exit, read.reading], [0, 'fixture\n'], 'a read-only probe of the repository still works');
});

test('a second replay while the Einstein live lock is held is refused and writes nothing', t => {
  const f = fixture(t);
  const problems = [{ ...f.proposal('P1'), falsifier: falsifier(`touch '${join(f.root, 'ran')}'`) }];
  f.note('run-one', problems);
  f.save('verdicts', [{ run: 'run-one', proposal: 'P1', verdict: 'parked', reason: 'Wait' }]);
  mkdirSync(join(f.state, 'einstein', 'live.lock'));
  const r = f.run('--replay');
  assert.equal(r.status, 1); assert.match(r.stderr, /another Einstein run or replay is live; replay refused/);
  assert.equal(existsSync(f.file('run-one')), false); assert.equal(existsSync(join(f.root, 'ran')), false);
  assert.ok(existsSync(join(f.state, 'einstein', 'live.lock')), "the holder's lock is left alone");
});

test('without containment a replay records not run, writes the file and exits 0', async t => {
  const f = fixture(t);
  const marker = join(f.root, 'ran');
  // The module's own entry point, on a platform with no containment: the command is never started.
  assert.deepEqual(await replayCommand(`touch '${marker}'`, { cwd: f.main, runDir: f.root, platform: 'linux' }),
    { exit: null, reading: 'not run — containment unavailable on linux' });
  assert.equal(existsSync(marker), false);
  if (process.platform === 'darwin') return;
  f.note('run-one', [{ ...f.proposal('P1'), falsifier: falsifier(`touch '${marker}'`) }]);
  f.save('verdicts', [{ run: 'run-one', proposal: 'P1', verdict: 'parked', reason: 'Wait' }]);
  const r = f.run('--replay'); assert.equal(r.status, 0, r.stderr);
  assert.equal(f.read('run-one').proposals[0].readings[0].reading, `not run — containment unavailable on ${process.platform}`);
  assert.equal(existsSync(marker), false);
});

test('a malformed earlier OUTCOMES.md refuses instead of dropping its readings', t => {
  const f = fixture(t);
  f.note('run-one', [f.proposal('P1')]);
  f.save('verdicts', [{ run: 'run-one', proposal: 'P1', verdict: 'parked', reason: 'Wait' }]);
  writeFileSync(f.file('run-one'), '# Einstein outcomes\n\nhand edited\n');
  const r = f.run(); assert.equal(r.status, 1); assert.match(r.stderr, /cannot read the earlier readings/);
  assert.equal(readFileSync(f.file('run-one'), 'utf8'), '# Einstein outcomes\n\nhand edited\n');
});
