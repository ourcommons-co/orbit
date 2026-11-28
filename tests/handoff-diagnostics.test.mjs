// What /handoff's save reports: the disk outcome and the clipboard outcome on their own lines, and a next step that
// fits the caller. A denied write fails before any copy; a denied, missing, failing or timed-out clipboard leaves the
// saved file intact; Codex, and a caller with no known loader, get a manual recovery instead of a /clear promise.
// Clipboard tools are stand-ins on a PATH the test controls, traced by their real subprocess results; no real
// clipboard runs, and no output line carries the handoff's content.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HANDOFF, fakeClipboard, ignoresPermissions, save, world } from './helpers/handoff-world.mjs';

const CLAUDE = { CLAUDECODE: '1' };
const CODEX = { CODEX_THREAD_ID: '019a0000-0000-7000-8000-000000000001' };
const line = (r, label) => r.stdout.split('\n').find(l => l.startsWith(`handoff-save: ${label}: `)) ?? '';
const noContent = (r) => {
  for (const text of [r.stdout, r.stderr]) {
    assert.ok(!text.includes('Ship the thing') && !text.includes('npm test'), `output carries handoff content: ${text}`);
  }
};

test('a saved and copied handoff reports disk and clipboard separately, and Claude Code is told to /clear', (t) => {
  const w = world(t);
  const copied = join(w.base, 'copied.txt');
  fakeClipboard(w, 'pbcopy', `/bin/cat > '${copied}'`);
  const r = save(w, w.repo, { env: CLAUDE });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(line(r, 'disk'), `handoff-save: disk: saved ${w.file(w.repo)}`);
  assert.equal(line(r, 'clipboard'), 'handoff-save: clipboard: copied to the clipboard with pbcopy');
  assert.match(line(r, 'next'), /type \/clear/i);
  assert.match(line(r, 'next'), /--status/, 'the next step says how to check delivery if it does not arrive');
  assert.equal(readFileSync(copied, 'utf8'), HANDOFF);
  noContent(r);
});

test('a denied write fails before any clipboard copy and promises no /clear', { skip: ignoresPermissions() && 'root ignores permission bits' }, (t) => {
  const w = world(t);
  fakeClipboard(w, 'pbcopy', `/bin/cat > '${join(w.base, 'copied.txt')}'`);
  chmodSync(w.claude, 0o555);
  const r = save(w, w.repo, { env: CLAUDE });
  assert.equal(r.status, 3, r.stderr);
  assert.deepEqual(r.clipboard, [], 'no clipboard tool ran');
  assert.ok(!existsSync(join(w.base, 'copied.txt')));
  assert.match(r.stderr, /handoff-save: disk: write failed: .*(EACCES|EPERM)/);
  assert.match(r.stderr, /handoff-save: clipboard: not attempted/);
  assert.match(r.stderr, /handoff-save: next: nothing was saved/);
  assert.doesNotMatch(r.stdout + r.stderr, /type \/clear/i);
  noContent(r);
});

test('a clipboard tool that may not execute is reported, and the saved file is intact', (t) => {
  const w = world(t);
  fakeClipboard(w, 'pbcopy', '/bin/cat >/dev/null', 0o644);
  const r = save(w, w.repo, { env: CLAUDE });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(w.file(w.repo), 'utf8'), HANDOFF);
  assert.deepEqual(r.clipboard.map(p => [p.command, p.error]), [['pbcopy', 'EACCES'], ['wl-copy', 'ENOENT'], ['xclip', 'ENOENT']]);
  assert.equal(line(r, 'clipboard'), 'handoff-save: clipboard: not copied (pbcopy could not run: EACCES; wl-copy not found; xclip not found); the saved file is unaffected');
  assert.match(line(r, 'disk'), /saved/);
  noContent(r);
});

test('a missing, failing or timed-out clipboard is named by its real result and never fails the save', (t) => {
  const none = world(t);
  const missing = save(none, none.repo, { env: CLAUDE });
  assert.equal(missing.status, 0, missing.stderr);
  assert.equal(line(missing, 'clipboard'), 'handoff-save: clipboard: not copied (no clipboard tool on PATH: pbcopy, wl-copy, xclip); the saved file is unaffected');

  const failing = world(t);
  fakeClipboard(failing, 'pbcopy', '/bin/cat >/dev/null; exit 7');
  const failed = save(failing, failing.repo, { env: CLAUDE });
  assert.equal(failed.status, 0, failed.stderr);
  assert.deepEqual(failed.clipboard.map(p => [p.command, p.status]), [['pbcopy', 7], ['wl-copy', null], ['xclip', null]]);
  assert.match(line(failed, 'clipboard'), /^handoff-save: clipboard: not copied \(pbcopy exited 7; wl-copy not found; xclip not found\)/);
  assert.equal(readFileSync(failing.file(failing.repo), 'utf8'), HANDOFF);

  const slow = world(t);
  fakeClipboard(slow, 'pbcopy', 'exec /bin/sleep 60');
  const timed = save(slow, slow.repo, { env: CLAUDE });
  assert.equal(timed.status, 0, timed.stderr);
  assert.deepEqual(timed.clipboard.map(p => [p.command, p.timeout, p.error]), [['pbcopy', 3000, 'ETIMEDOUT'], ['wl-copy', 3000, 'ENOENT'], ['xclip', 3000, 'ENOENT']]);
  assert.match(line(timed, 'clipboard'), /pbcopy timed out after 3000 ms/);
  assert.equal(readFileSync(slow.file(slow.repo), 'utf8'), HANDOFF);
  for (const r of [missing, failed, timed]) { noContent(r); assert.match(line(r, 'next'), /type \/clear/i); }
});

test('Codex has no Orbit loader: the save gives a manual recovery, not a /clear promise', (t) => {
  const w = world(t);
  const r = save(w, w.repo, { env: CODEX });
  assert.equal(r.status, 0, r.stderr);
  const next = line(r, 'next');
  assert.match(next, /Codex does not run Orbit's handoff loader/);
  assert.ok(next.includes(w.file(w.repo)), 'the recovery names the saved file to read');
  assert.doesNotMatch(next, /new session starts from this handoff/);
  assert.doesNotMatch(next, /^handoff-save: next: type \/clear/i);
  assert.ok(existsSync(w.file(w.repo)), 'the handoff stays saved and pending');
  noContent(r);
});

test('a caller with no known loader, or an ambiguous one, gets the manual recovery naming both routes', (t) => {
  const w = world(t);
  for (const env of [{}, { ...CLAUDE, ...CODEX }]) {
    const r = save(w, w.repo, { env });
    assert.equal(r.status, 0, r.stderr);
    const next = line(r, 'next');
    assert.match(next, /no Orbit handoff loader is known to run for this caller/);
    assert.match(next, /Claude Code/);
    assert.ok(next.includes(w.file(w.repo)));
    noContent(r);
  }
});
