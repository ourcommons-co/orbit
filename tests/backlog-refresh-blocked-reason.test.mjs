// REFRESH's BLOCKED pile (ops/backlog_refresh.mjs, piles): a row is offered for unblocking only when every
// dependency is DONE *and* its blocked_reason does not wait on something else. An empty reason, or one naming at
// least one dependency id, stays unblockable; any other non-empty reason is unjudged and never picked
// (T-MW1RBM0N7OXX). Rows are hand-built in the shape list --json gives, as tests/backlog-refresh.test.mjs does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockers } from '../ops/backlog_cli.mjs';
import { piles, REASON, summaryText } from '../ops/backlog_refresh.mjs';

/** One open row, as list --json gives it. */
const row = (id, f = {}) => ({ id, title: `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, summary: 'Why it matters.', acceptance_criteria: [], ...f });
/** A ledger as backlog_view.mjs loadLedger reads it, from open rows and the ids of closed ones. */
function ledgerOf(rows, closed = {}) {
  const status = new Map([...Object.entries(closed), ...rows.map((r) => [r.id, r.status])]);
  return { rows, actionable: [], blockers: blockers({ rows, statusOf: (id) => status.get(id) ?? null }), unblockers: [] };
}

test('R1: a DONE dependency but a reason waiting on a future CI run is unjudged, never unblockable', () => {
  // The live shape of T-MVG44YQFNNVZ at 43cd7f01 (2026-11-27): its one dependency is DONE, its reason waits for a
  // CI run to show a trace.
  const p = piles(ledgerOf([
    row('T-MVG44YQFNNVZ', {
      status: 'BLOCKED', depends_on: ['T-LANDED000001'],
      blocked_reason: 'waits for the CI run on the follow-up pull request to show the trace',
    }),
  ], { 'T-LANDED000001': 'DONE' }));
  assert.deepEqual(p.unblockable, [], 'an offer to unblock on dependencies alone is the bug');
  assert.deepEqual(p.unjudged.map((r) => [r.id, r.reasons]), [['T-MVG44YQFNNVZ', [REASON.waitsElsewhere]]]);
  const text = summaryText(p);
  assert.match(text, /unblockable · 0/);
  assert.match(text, /unjudged · 1[\s\S]*T-MVG44YQFNNVZ[\s\S]*names none of its dependencies/);
});

test('R2: a reason naming some other task, not the row\'s dependency, is unjudged too', () => {
  const p = piles(ledgerOf([
    row('T-OTHERWAIT001', {
      status: 'BLOCKED', depends_on: ['T-LANDED000001'],
      blocked_reason: 'waits on T-SOMEONEELSE to decide the shape',
    }),
  ], { 'T-LANDED000001': 'DONE', 'T-SOMEONEELSE': 'DONE' }));
  assert.deepEqual(p.unblockable, []);
  assert.deepEqual(p.unjudged.map((r) => [r.id, r.reasons]), [['T-OTHERWAIT001', [REASON.waitsElsewhere]]]);
});

test('R3: a null or empty reason, or one naming a dependency id, stays unblockable', () => {
  const p = piles(ledgerOf([
    row('T-NULLREASON1', { status: 'BLOCKED', depends_on: ['T-LANDED000001'], blocked_reason: null }),
    row('T-EMPTYREASON', { status: 'BLOCKED', depends_on: ['T-LANDED000001'], blocked_reason: '' }),
    row('T-NAMESDEP001', { status: 'BLOCKED', depends_on: ['T-LANDED000001'], blocked_reason: 'waits on T-LANDED000001' }),
    row('T-NAMESONE002', { status: 'BLOCKED', depends_on: ['T-LANDED000001', 'T-LANDED000002'], blocked_reason: 'after T-LANDED000002 lands' }),
  ], { 'T-LANDED000001': 'DONE', 'T-LANDED000002': 'DONE' }));
  assert.deepEqual(p.unblockable.map((r) => r.id), ['T-NULLREASON1', 'T-EMPTYREASON', 'T-NAMESDEP001', 'T-NAMESONE002']);
  assert.deepEqual(p.unjudged, []);
});

test('R4: a dependency not yet DONE is in no pile, whatever the reason says', () => {
  const p = piles(ledgerOf([
    row('T-OPENDEP0001', { status: 'BLOCKED', depends_on: ['T-OPENDEED001'], blocked_reason: 'waits on T-OPENDEED001' }),
    row('T-OPENDEED001', { status: 'IN_PROGRESS' }),
    row('T-WONTFIXDEP1', { status: 'BLOCKED', depends_on: ['T-WONTFIXD001'], blocked_reason: 'waits on T-WONTFIXD001' }),
  ], { 'T-WONTFIXD001': 'WONTFIX' }));
  assert.deepEqual(p.unblockable, []);
  assert.deepEqual(p.unjudged, []);
  assert.deepEqual(p.closable, []);
});
