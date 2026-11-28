import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, statSync, existsSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
const root = resolve(import.meta.dirname, '..');
const python = !spawnSync('python3', ['--version']).error;
const secret = 'password="hidden phrase" token=private-value Bearer bearer-value sk-testcredential123456 https://user:secret@example.invalid';
test('R12: both session hooks redact credentials and serialize concurrent records privately', { skip: python ? false : 'python3 unavailable' }, async t => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-session-')); t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = hermeticEnv({ HOME: home, CLAUDE_PLUGIN_ROOT: join(root, 'plugin') });
  const transcript = join(home, 'transcript');
  writeFileSync(transcript, 'null\n' + JSON.stringify({ type: 'user', message: { content: secret } }) + '\n');
  const payload = JSON.stringify({ session_id: 'fixture', cwd: home, transcript_path: transcript });
  const claude = spawnExited('bash', [join(root, 'plugin/hooks/orbit-session-log.sh')], { input: payload, env, encoding: 'utf8' });
  assert.equal(claude.status, 0, claude.stderr);
  await Promise.all(Array.from({ length: 8 }, (_, i) => new Promise((done, fail) => {
    const p = spawn('bash', [join(root, 'codex/orbit-notify.sh'), JSON.stringify({ type: 'agent-turn-complete', 'thread-id': `c${i}`, cwd: home, 'input-messages': [secret] })], { env });
    p.on('error', fail); p.on('exit', code => code === 0 ? done() : fail(new Error(String(code))));
  })));
  const log = join(home, '.claude/logs/orbit-sessions.jsonl');
  const text = readFileSync(log, 'utf8');
  const records = text.trim().split('\n').map(JSON.parse);
  assert.equal(records.length, 9);
  assert.doesNotMatch(text, /hidden phrase|private-value|bearer-value|sk-testcredential|user:secret/);
  assert.equal(statSync(log).mode & 0o777, 0o600);
  assert.ok(records.every(r => r.first_prompt.includes('[redacted]')));
});
test('R12: statusline session IDs cannot traverse out of the private cache', { skip: !spawnSync('jq', ['--version']).error ? false : 'jq unavailable' }, t => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-status-')); t.after(() => rmSync(home, { recursive: true, force: true }));
  const cache = join(home, '.cache/orbit-statusline'); mkdirSync(cache, { recursive: true });
  writeFileSync(join(cache, 'default.txt'), 'safe cache');
  const r = spawnExited('bash', [join(root, 'claude/statusline-throttled.sh')], { input: '{"session_id":"../../escape"}', env: hermeticEnv({ HOME: home }), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, 'safe cache');
  assert.equal(existsSync(join(home, 'escape.txt')), false);
});

// A fixed clock and seeded completion stamp exercise minutes of spacing without sleeping for them.
function usageFixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'orbit-usage-'));
  const cache = join(home, '.cache/orbit-statusline');
  const bin = join(home, 'bin');
  mkdirSync(cache, { recursive: true }); mkdirSync(bin);
  const now = Math.floor(Date.now() / 1000);
  writeFileSync(join(home, 'clock'), String(now));
  writeFileSync(join(home, 'starts'), '');
  writeFileSync(join(bin, 'date'), '#!/bin/bash\ncat "$HOME/clock"\n', { mode: 0o700 });
  writeFileSync(join(bin, 'ccusage'), `#!/bin/bash
cat >/dev/null
echo start >> "$HOME/starts"
deadline=$((SECONDS + 30))
while [ ! -f "$HOME/release" ]; do (( SECONDS < deadline )) || exit 3; sleep 0.02; done
[ ! -f "$HOME/fail" ] || exit 2
echo refreshed
`, { mode: 0o700 });
  const env = hermeticEnv({ HOME: home, PATH: `${bin}:${hermeticEnv().PATH}` });
  const stamp = join(cache, 'refresh.duration');
  const lock = join(cache, 'refresh.lock');
  const waitFor = async predicate => {
    const deadline = Date.now() + 5000;
    while (!predicate()) {
      assert.ok(Date.now() < deadline, 'background refresh did not settle');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  };
  t.after(async () => {
    writeFileSync(join(home, 'release'), '');
    await waitFor(() => !existsSync(lock));
    rmSync(home, { recursive: true, force: true });
  });
  return {
    now, home, stamp, lock, waitFor,
    starts: () => readFileSync(join(home, 'starts'), 'utf8'),
    clock: at => writeFileSync(join(home, 'clock'), String(at)),
    record: (duration, ended = now) => {
      writeFileSync(stamp, String(duration)); utimesSync(stamp, ended, ended);
    },
    draw: sid => {
      const file = join(cache, `${sid}.txt`);
      if (!existsSync(file)) {
        writeFileSync(file, `last ${sid}\n`); utimesSync(file, now - 10000, now - 10000);
      }
      const r = spawnExited('bash', [join(root, 'claude/statusline-throttled.sh')], {
        input: JSON.stringify({ session_id: sid }), env, encoding: 'utf8',
      });
      assert.equal(r.status, 0, r.stderr);
      // mkdir uses the real clock; keep its mtime on the same clock as the wrapper.
      if (existsSync(lock)) {
        const at = Number(readFileSync(join(home, 'clock'), 'utf8'));
        utimesSync(lock, at, at);
      }
      return r.stdout;
    },
  };
}

test('a slow usage refresh is not restarted the moment it ends', async t => {
  const f = usageFixture(t);
  f.record(200);
  for (let i = 0; i < 6; i++) assert.equal(f.draw(`slow${i}`), `last slow${i}\n`);
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(f.starts(), '', 'six stale sessions must respect the completed slow run');
  f.clock(f.now + 1699);
  assert.equal(f.draw('slow0'), 'last slow0\n');
  assert.equal(f.starts(), '');
  f.clock(f.now + 1700);
  for (let i = 0; i < 6; i++) assert.equal(f.draw(`slow${i}`), `last slow${i}\n`);
  await f.waitFor(() => f.starts() !== '');
  assert.equal(f.starts(), 'start\n', 'one machine-wide lock still serializes eligible refreshes');
  f.clock(f.now + 1900);
  writeFileSync(join(f.home, 'release'), '');
  await f.waitFor(() => !existsSync(f.lock));
  assert.equal(readFileSync(f.stamp, 'utf8').trim(), '200', 'record elapsed refresh time');
  assert.ok(statSync(f.stamp).mtimeMs / 1000 >= f.now, 'stamp mtime records completion, not start');
});

test('a one-second usage refresh keeps the existing immediate refresh', async t => {
  const f = usageFixture(t); f.record(1);
  assert.equal(f.draw('fast'), 'last fast\n');
  await f.waitFor(() => f.starts() !== '');
  assert.equal(f.starts(), 'start\n');
});

test('usage refresh spacing never exceeds one hour', async t => {
  const f = usageFixture(t); f.record(10000);
  f.clock(f.now + 3599); f.draw('ceiling');
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(f.starts(), '');
  f.clock(f.now + 3600); f.draw('ceiling');
  await f.waitFor(() => f.starts() !== '');
  assert.equal(f.starts(), 'start\n');
});

test('a refresh that died without a duration only holds the existing stale lock', async t => {
  const f = usageFixture(t);
  mkdirSync(f.lock); utimesSync(f.lock, f.now, f.now);
  assert.equal(f.draw('crashed'), 'last crashed\n');
  assert.equal(f.starts(), '');
  utimesSync(f.lock, f.now - 601, f.now - 601);
  f.draw('crashed');
  await f.waitFor(() => f.starts() !== '');
  assert.equal(f.starts(), 'start\n');
});

test('a malformed duration stamp does not block usage refreshes', async t => {
  const f = usageFixture(t); f.record('not-a-duration');
  f.draw('malformed');
  await f.waitFor(() => f.starts() !== '');
  assert.equal(f.starts(), 'start\n');
});


test('a failed slow usage command keeps the last line and records spacing', async t => {
  const f = usageFixture(t);
  writeFileSync(join(f.home, 'fail'), '');
  assert.equal(f.draw('failed'), 'last failed\n');
  await f.waitFor(() => f.starts() !== '');
  f.clock(f.now + 200);
  writeFileSync(join(f.home, 'release'), '');
  await f.waitFor(() => !existsSync(f.lock));
  assert.equal(readFileSync(f.stamp, 'utf8').trim(), '200');
  assert.equal(f.draw('failed'), 'last failed\n');
  assert.equal(f.starts(), 'start\n', 'failure must not immediately launch another expensive command');
});
