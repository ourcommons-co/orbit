// /handoff delivery across /clear, through the real save script and the real SessionStart loader as subprocesses:
// save and load key the handoff by the same canonical folder (a symlink alias names the same handoff), and the
// loader tells missing, expired, already-consumed and failed delivery apart. Consumption stays before output and
// one-shot: nothing is injected twice, and a failed consume injects nothing. Plain one-shot cases stay in
// tests/handoff.test.mjs; save-side outcomes are in tests/handoff-diagnostics.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, symlinkSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { HANDOFF, LOAD, clear, hookOutput, ignoresPermissions, save, status, world } from './helpers/handoff-world.mjs';

const delivered = (r) => {
  const out = hookOutput(r);
  assert.ok(out?.hookSpecificOutput?.additionalContext, `expected a delivered handoff: ${r.stdout} ${r.stderr}`);
  assert.equal(out.hookSpecificOutput.hookEventName, 'SessionStart');
  return out.hookSpecificOutput.additionalContext;
};

test('R1: a handoff saved through a symlink alias of the folder loads on /clear in its real path, and the reverse', (t) => {
  const w = world(t);
  const alias = join(w.base, 'alias');
  symlinkSync(w.repo, alias);
  assert.equal(save(w, w.repo, { args: ['--cwd', alias] }).status, 0);
  assert.ok(existsSync(w.file(w.repo)), 'saved under the canonical folder, not the alias');
  assert.ok(delivered(clear(w, w.repo)).endsWith(HANDOFF));

  assert.equal(save(w, w.repo).status, 0);
  assert.ok(delivered(clear(w, alias)).endsWith(HANDOFF), 'a hook payload naming the alias finds the canonical handoff');
  assert.equal(status(w, alias).outcome, 'consumed');
});

test('R2: a /clear in a different folder reports missing and leaves the saved handoff pending', (t) => {
  const w = world(t);
  assert.equal(save(w, w.repo).status, 0);
  const r = clear(w, w.tree);
  assert.equal(hookOutput(r), null, 'nothing is injected in a folder with no handoff');
  assert.equal(r.stderr, '', 'missing is the common case and stays quiet');
  assert.deepEqual(status(w, w.tree).outcome, 'missing');
  assert.equal(status(w, w.repo).outcome, 'pending');
  assert.equal(readFileSync(w.file(w.repo), 'utf8'), HANDOFF);
});

test('R3: a second /clear reports already consumed and injects nothing again', (t) => {
  const w = world(t);
  assert.equal(save(w, w.repo).status, 0);
  assert.ok(delivered(clear(w, w.repo)));
  const again = clear(w, w.repo);
  assert.equal(hookOutput(again), null);
  assert.match(again.stderr, /already consumed/);
  assert.equal(status(w, w.repo).outcome, 'consumed');
  assert.equal(readFileSync(w.file(w.repo, 'handoff.consumed.md'), 'utf8'), HANDOFF);
});

test('R4: an expired handoff is ignored, left in place, and told apart from missing and consumed', (t) => {
  const w = world(t);
  assert.equal(save(w, w.repo).status, 0);
  const old = new Date(Date.now() - 25 * 3600 * 1000);
  utimesSync(w.file(w.repo), old, old);
  const r = clear(w, w.repo);
  assert.equal(hookOutput(r), null, 'an expired handoff reaches neither the model nor the new session');
  assert.match(r.stderr, /expired: .*over 24 hours ago; not loaded, left in place/);
  assert.ok(r.stderr.includes(w.file(w.repo)), 'the diagnostic names where the handoff is');
  assert.ok(!r.stderr.includes('Ship the thing'), 'the diagnostic carries no handoff content');
  const s = status(w, w.repo);
  assert.equal(s.outcome, 'expired');
  assert.equal(s.saved_at, old.toISOString());
  assert.equal(readFileSync(w.file(w.repo), 'utf8'), HANDOFF);
  assert.ok(!existsSync(w.file(w.repo, 'handoff.consumed.md')));
});

test('R5: a consume that fails injects nothing, says so, and leaves the handoff for a later /clear', { skip: ignoresPermissions() && 'root ignores permission bits' }, (t) => {
  const w = world(t);
  assert.equal(save(w, w.repo).status, 0);
  chmodSync(w.dir(w.repo), 0o555);
  const r = clear(w, w.repo);
  const out = hookOutput(r);
  assert.equal(out.hookSpecificOutput, undefined, 'consume comes before output: an unconsumed handoff is never injected');
  assert.match(out.systemMessage, /could not load/);
  assert.match(out.systemMessage, /EACCES|EPERM/);
  assert.ok(!r.stdout.includes('Ship the thing') && !r.stderr.includes('Ship the thing'));
  assert.match(r.stderr, /failed/);
  chmodSync(w.dir(w.repo), 0o755);
  assert.equal(readFileSync(w.file(w.repo), 'utf8'), HANDOFF, 'the failed consume moved nothing');
  assert.ok(delivered(clear(w, w.repo)), 'once the folder is writable again, the handoff loads');
  assert.equal(hookOutput(clear(w, w.repo)), null, 'and still only once');
});

test('R6: --status reads without consuming and refuses bad usage', (t) => {
  const w = world(t);
  assert.equal(save(w, w.repo).status, 0);
  const s = status(w, w.repo);
  assert.equal(s.outcome, 'pending');
  assert.equal(s.file, w.file(w.repo));
  assert.match(s.saved_at, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(s.text, undefined, 'status never prints the handoff');
  assert.equal(status(w, w.repo).outcome, 'pending', 'status consumed nothing');
  assert.ok(delivered(clear(w, w.repo)));
  for (const args of [['--status', '--cwd'], ['--status', 'extra'], ['--bogus']]) {
    const bad = spawnExited(process.execPath, [LOAD, ...args], { env: w.env, encoding: 'utf8' });
    assert.equal(bad.status, 1, args.join(' '));
    assert.match(bad.stderr, /usage/);
  }
});
