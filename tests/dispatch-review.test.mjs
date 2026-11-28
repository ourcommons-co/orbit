// EN-MVZW9H8PAOFH: the operator review seat. The real command runs against a stub `gh` and a scratch state folder;
// its lines then feed `applyReviews`, the ledger join, beside rows in ledgerRows' shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyReviews } from '../ops/backlog_ledger.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const HEAD = 'a'.repeat(40), OLD = 'b'.repeat(40), AUTHOR = '01a19e00-0000-7000-8000-00000000aaaa';

function scratch(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-review-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const bin = join(base, 'bin'), state = join(base, 'state'), pr = join(base, 'pr.json');
  mkdirSync(bin); mkdirSync(state);
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}\nprocess.stdout.write(require('fs').readFileSync(${JSON.stringify(pr)}, 'utf8'));\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  const env = { PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, HOME: base, ORBIT_STATE_DIR: state };
  const review = (args, { view, extra = {} } = {}) => {
    writeFileSync(pr, JSON.stringify(view));
    return spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_review.mjs'), ...args, '--json'], { env: { ...env, ...extra }, encoding: 'utf8', timeout: 15_000 });
  };
  const lines = () => { try { return readFileSync(join(state, 'dispatch', 'reviews.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); } catch { return []; } };
  return { review, lines };
}
const merged = (head = HEAD) => ({ number: 41, state: 'MERGED', headRefOid: head });
const open = (head = OLD) => ({ number: 41, state: 'OPEN', headRefOid: head });
const row = (over = {}) => ({ id: 'T-DISPATCHED01', run: null, pr: 41, refusals: null, ...over });
const joined = (lines, over) => applyReviews([row(over)], { reviewsFor: () => lines, sessionOf: () => AUTHOR })[0];

test('an accepted review of the merged head is reported separately from refusal evidence', (t) => {
  const s = scratch(t);
  const r = s.review(['41', 'accept'], { view: merged() });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual({ ...JSON.parse(r.stdout), ts: null }, { pr: 41, head: HEAD, merged: true, seat: 'operator', session: null, decision: 'accepted', reason: null, ts: null });
  assert.deepEqual(joined(s.lines()).operator_review, { accepted: 1, refused: 0 });
  assert.equal(joined(s.lines()).refusals, null);
});

test('refused then accepted reports both reviews; acceptance before merge is refused by the seat', (t) => {
  const s = scratch(t);
  assert.equal(s.review(['41', 'refuse', '--reason', 'missed AC2'], { view: open() }).status, 0);
  const early = s.review(['41', 'accept'], { view: open() });
  assert.equal(early.status, 1);
  assert.match(early.stderr, /accept it after it merges/);
  assert.equal(joined(s.lines()).refusals, null, 'a refusal alone, with no acceptance of the merged head, is not an observation');
  assert.equal(s.review(['41', 'accept'], { view: merged() }).status, 0);
  assert.deepEqual(joined(s.lines()).operator_review, { accepted: 1, refused: 1 });
  assert.equal(joined(s.lines()).refusals, null);
});

test('no review, or a review of a different pull request, leaves refusals unknown', (t) => {
  const s = scratch(t);
  assert.deepEqual([joined([]).refusals, joined([]).refusal_source], [null, null]);
  assert.equal(s.review(['41', 'accept'], { view: merged() }).status, 0);
  assert.equal(joined(s.lines(), { pr: 42 }).refusals, null);
  // An accepted line not marked merged (written for an earlier head) is not the merged head's acceptance.
  assert.equal(joined([{ pr: 41, head: OLD, merged: false, seat: 'operator', session: null, decision: 'accepted' }]).refusals, null);
});

test('the authoring session cannot be its own review seat', (t) => {
  const s = scratch(t);
  for (const extra of [{ CLAUDECODE: '1' }, { CODEX_THREAD_ID: AUTHOR }, { ORBIT_DISPATCH_RUN: 'run-1' }]) {
    const r = s.review(['41', 'accept'], { view: merged(), extra });
    assert.equal(r.status, 1, JSON.stringify(extra));
    assert.match(r.stderr, /the review seat is the operator's/);
  }
  assert.deepEqual(s.lines(), []);
  // A line claiming the authoring session's identity is ignored by the join.
  assert.equal(joined([{ pr: 41, head: HEAD, merged: true, seat: 'operator', session: AUTHOR, decision: 'accepted' }]).refusals, null);
});

test('program rows keep their own count and are labelled program; BATCH rows ignore review lines', () => {
  const program = applyReviews([row({ run: '2026-10-20-1-fixture-0-1', refusals: 0 })], { reviewsFor: () => [], sessionOf: () => null })[0];
  assert.deepEqual([program.refusals, program.refusal_source], [0, 'program']);
  const batch = applyReviews([row({ run: '2026-10-20-1-fixture-0-1' })], { reviewsFor: () => [{ pr: 41, merged: true, seat: 'operator', session: null, decision: 'accepted' }], sessionOf: () => AUTHOR })[0];
  assert.equal(batch.refusals, null);
});
