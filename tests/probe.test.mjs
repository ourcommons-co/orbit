import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { exited, jsonLines, probe, publish, readParsed, readPs, waitForExit } from './helpers/probe.mjs';
import { pgrepFixture, markedProcess } from './helpers/pgrep-fixture.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';

// R5 of docs/research/test-reliability.md: a probe answers alive, dead or unknown, never one of two. Eight recorded
// failures read an indeterminate reading as a verdict (pgrep exit 3 beside non-UTF-8 argv, a half-written file).

// fakeCommand(t, name, body): an environment whose `name` is a shell script running body.
function fakeCommand(t, name, body) {
  const bin = mkdtempSync(path.join(tmpdir(), `probe-${name}-`));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return hermeticEnv({ PATH: bin });
}
const fakePgrep = (t, body) => fakeCommand(t, 'pgrep', body);
const fakePs = (t, body) => fakeCommand(t, 'ps', body);

test('R5: an unreadable process list is unknown, not dead', async t => {
  for (const [why, body, stderr] of [
    ['an internal error (exit 3)', "echo 'pgrep: Cannot get process list' >&2; exit 3", /Cannot get process list/],
    ['a no-match exit beside an error', "echo 'pgrep: Cannot get process list' >&2; exit 1", /Cannot get process list/],
    ['a no-match exit that printed a pid', "echo 123; exit 1"],
    ['a match that printed no pid', 'exit 0'],
    ['a match that printed something other than pids', "printf '12\\nill\\n'; exit 0"],
    ['a usage error (exit 2)', 'exit 2'],
    ['a pgrep ended by a signal', 'kill -KILL $$'],
  ]) {
    const env = fakePgrep(t, body);
    const reading = probe('probe-unreadable-marker', { env });
    assert.equal(reading.state, 'unknown', `${why}: ${reading.detail}`);
    assert.deepEqual(reading.pids, [], why);
    if (stderr) assert.match(reading.detail, stderr, `${why}: the reading keeps stderr`);
    await assert.rejects(waitForExit('probe-unreadable-marker', { env, tries: 3, intervalMs: 1 }),
      /unknown, not dead/, `${why}: a wait fails at once rather than read it as absence`);
  }
  const empty = mkdtempSync(path.join(tmpdir(), 'probe-no-pgrep-'));
  t.after(() => rmSync(empty, { recursive: true, force: true }));
  const missing = probe('probe-unreadable-marker', { env: hermeticEnv({ PATH: empty }) });
  assert.equal(missing.state, 'unknown', `no pgrep to run: ${missing.detail}`);
  assert.match(missing.detail, /ENOENT/);
});

test('R5: only a clean no-match exit is dead, and a live match is alive with its pids', async t => {
  const marker = `probe-live-${process.pid}`;
  assert.equal(probe(marker).state, 'dead');
  const live = await markedProcess(t, marker);
  const reading = probe(marker);
  assert.equal(reading.state, 'alive', reading.detail);
  assert.ok(reading.pids.includes(live.child.pid), reading.detail);
  await live.stop();
  await waitForExit(marker);
  assert.equal(probe(marker).state, 'dead');
});

test('R5: the probe runs pgrep under LC_ALL=C whatever the caller\'s locale', async t => {
  // pgrepFixture's pgrep fails with exit 3, as macOS pgrep does beside non-UTF-8 argv, unless LC_ALL is C.
  const f = pgrepFixture(t);
  const env = hermeticEnv({ ...f.env });
  assert.equal(env.LC_ALL, 'C.UTF-8');
  assert.equal(probe(`probe-locale-${process.pid}`, { env }).state, 'dead');
  await f.inEnv(() => assert.equal(probe(`probe-locale-${process.pid}`).state, 'dead', 'and from process.env at call time'));
  const failing = pgrepFixture(t, { error: true });
  await failing.inEnv(() => assert.equal(probe('missing').state, 'unknown'));
});

test('R5: waitForExit waits for a real survivor to exit, and names one that outlives its tries', async t => {
  const root = mkdtempSync(path.join(tmpdir(), 'probe-wait-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const finished = path.join(root, 'finished'), exiting = `probe-exiting-${process.pid}`;
  await markedProcess(t, exiting, { finishFile: finished });
  await waitForExit(exiting, { tries: 200 });
  assert.equal(existsSync(finished), true, 'absence follows the survivor exiting');
  const staying = `probe-staying-${process.pid}`;
  const live = await markedProcess(t, staying);
  await assert.rejects(waitForExit(staying, { tries: 2, intervalMs: 1, what: 'fixture child' }),
    e => e.message.includes(`fixture child matching ${staying} survived 2 probes`) && e.message.includes(String(live.child.pid)));
});

test('R5: readPs answers alive with the rows of a running process and dead for a reaped one', () => {
  const self = readPs(process.pid, { fields: ['pid', 'pgid', 'stat', 'command'] });
  assert.equal(self.state, 'alive', self.detail);
  assert.equal(self.rows.length, 1, self.detail);
  assert.equal(self.rows[0].pid, String(process.pid));
  assert.match(self.rows[0].pgid, /^\d+$/);
  assert.match(self.rows[0].stat, /^[A-Z]/);
  assert.ok(self.rows[0].command.includes(process.execPath), `the last field takes the rest of the row: ${self.detail}`);
  assert.equal(exited(process.pid), false);
  const every = readPs(null, { fields: ['pid', 'command'] });
  assert.equal(every.state, 'alive', every.detail);
  assert.ok(every.rows.some((row) => row.pid === String(process.pid)), 'the listing of every process has this one');
  const gone = spawnSync('sh', ['-c', 'exit 0']); // reaped once spawnSync returns
  assert.ok(gone.pid > 0);
  const dead = readPs(gone.pid);
  assert.equal(dead.state, 'dead', dead.detail);
  assert.deepEqual(dead.rows, []);
  assert.equal(exited(gone.pid), true);
});

test('R5: an unreadable ps reading is unknown, not dead or alive', t => {
  for (const [why, body, stderr] of [
    ['a failed reading (exit 1 beside an error)', "echo 'ps: sysctl: Operation not permitted' >&2; exit 1", /Operation not permitted/],
    ['a usage error (exit 64)', "echo 'ps: illegal option' >&2; exit 64", /illegal option/],
    ['a no-row exit that printed a row', 'echo 123; exit 1'],
    ['a success that printed nothing', 'exit 0'],
    ['a success that printed only blank lines', "printf '\\n \\n'; exit 0"],
    ['a ps ended by a signal', 'kill -KILL $$'],
  ]) {
    const env = fakePs(t, body);
    const reading = readPs(4242, { env });
    assert.equal(reading.state, 'unknown', `${why}: ${reading.detail}`);
    assert.deepEqual(reading.rows, [], why);
    if (stderr) assert.match(reading.detail, stderr, `${why}: the reading keeps stderr`);
    assert.throws(() => exited(4242, { env }), /unknown, not dead or alive/, `${why}: exited never reads it as either`);
  }
  const words = readPs(4242, { env: fakePs(t, "echo 'ps: not a row'; exit 0") });
  assert.equal(words.state, 'unknown', `a pid that is not a count: ${words.detail}`);
  const short = readPs(4242, { env: fakePs(t, 'echo 123; exit 0'), fields: ['pid', 'stat'] });
  assert.equal(short.state, 'unknown', `a row short of its fields: ${short.detail}`);
  const whole = readPs(null, { env: fakePs(t, "echo 'ps: sysctl: Operation not permitted' >&2; exit 1") });
  assert.equal(whole.state, 'unknown', `a listing of every process that failed: ${whole.detail}`);
  const empty = mkdtempSync(path.join(tmpdir(), 'probe-no-ps-'));
  t.after(() => rmSync(empty, { recursive: true, force: true }));
  const missing = readPs(4242, { env: hermeticEnv({ PATH: empty }) });
  assert.equal(missing.state, 'unknown', `no ps to run: ${missing.detail}`);
  assert.match(missing.detail, /ENOENT/);
  assert.throws(() => exited(4242, { env: hermeticEnv({ PATH: empty }) }), /ENOENT/);
});

test('R5: a zombie is alive to readPs, with its stat, and ended to exited', t => {
  const zombie = fakePs(t, "echo 'Z+'");
  assert.deepEqual(readPs(4242, { env: zombie, fields: ['stat'] }).rows, [{ stat: 'Z+' }]);
  assert.equal(exited(4242, { env: zombie }), true);
  assert.equal(exited(4242, { env: fakePs(t, "echo 'S+'") }), false);
});

test('R5: readPs runs ps under LC_ALL=C whatever the caller\'s locale, and asks for the fields and pids it was given', t => {
  const env = fakePs(t, '[ "$LC_ALL" = C ] || { echo "LC_ALL=$LC_ALL" >&2; exit 1; }; echo "$*"');
  const utf8 = { ...env, LC_ALL: 'en_US.UTF-8' };
  const one = readPs(4242, { env: utf8, fields: ['stat'] });
  assert.equal(one.state, 'alive', one.detail);
  assert.deepEqual(one.rows, [{ stat: '-ww -o stat= -p 4242' }]);
  const two = readPs([1, '2'], { env: utf8, fields: ['pid', 'args'] });
  assert.equal(two.state, 'unknown', `a row whose pid is not a count: ${two.detail}`);
  assert.match(two.detail, /-ww -o pid=,args= -p 1,2/);
  assert.match(readPs(null, { env: utf8, fields: ['args'] }).rows[0].args, /-ww -o args= -A$/);
});

test('R5: publish replaces a file whole, so a reader sees the old content or the new, never part', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'probe-publish-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'reply.sh');
  writeFileSync(file, 'old\n');
  publish(file, 'new reply\n', { write: (next, content) => {
    assert.notEqual(next, file);
    assert.equal(path.dirname(next), dir, 'the next copy is a sibling, so the rename is atomic');
    writeFileSync(next, content.slice(0, 4));
    assert.equal(readFileSync(file, 'utf8'), 'old\n', 'mid-write, the reader still sees the whole old file');
    writeFileSync(next, content);
  } });
  assert.equal(readFileSync(file, 'utf8'), 'new reply\n');
  assert.deepEqual(readdirSync(dir), ['reply.sh'], 'no sibling is left behind');
  publish(file, 'plain\n');
  assert.equal(readFileSync(file, 'utf8'), 'plain\n');
});

test('R5: a failed publish leaves the old file whole and no sibling behind', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'probe-publish-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'reply.sh');
  writeFileSync(file, 'old\n');
  assert.throws(() => publish(file, 'new\n', { write: next => { writeFileSync(next, 'ne'); throw new Error('disk full'); } }), /disk full/);
  assert.equal(readFileSync(file, 'utf8'), 'old\n');
  assert.deepEqual(readdirSync(dir), ['reply.sh']);
});

test('R5: readParsed answers null for an absent or half-written file and the value once it is whole', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'probe-parsed-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'identity.json');
  assert.equal(readParsed(file), null, 'absent: the writer has not started');
  writeFileSync(file, '{"pid": 12');
  assert.equal(readParsed(file), null, 'half-written: the writer is mid-write');
  writeFileSync(file, '{"pid": 123}');
  assert.deepEqual(readParsed(file), { pid: 123 });
  writeFileSync(file, '{"a":1}\n{"b":2}\n{"c"');
  assert.equal(readParsed(file, jsonLines), null, 'a partial last line fails the whole parse, so no prefix is a verdict');
  writeFileSync(file, '{"a":1}\n{"b":2}\n');
  assert.deepEqual(readParsed(file, jsonLines), [{ a: 1 }, { b: 2 }]);
  assert.throws(() => readParsed(dir), { code: 'EISDIR' }, 'a read error other than ENOENT is thrown, not read as absence');
  assert.throws(() => readParsed(file, () => { throw new TypeError('a bug in parse'); }), TypeError, 'only a SyntaxError means mid-write');
});
