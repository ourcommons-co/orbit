// REFRESH's proposal step (ops/refresh_propose.mjs): propose() over hand-built ledgers in the shapes the backlog
// CLI's list and blockers --json answer, with the model boundary stubbed (an async function answering the request)
// and drafted checks run for real in a scratch tree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blockers } from '../ops/backlog_cli.mjs';
import { piles } from '../ops/backlog_refresh.mjs';
import { pathIn, pickerItems, propose, readOnlyRunner } from '../ops/refresh_propose.mjs';

const ac = (id, f = {}) => ({ id, text: `criterion ${id}`, done: true, check: { command: 'true', expected_exit: 0 }, ...f });
/** One open row, as list --json gives it. */
const row = (id, f = {}) => ({ id, title: `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, summary: 'Why it matters.', acceptance_criteria: [], kind: null, spec: null, file: `backlog/${id.toLowerCase()}.md`, ...f });
/** A ledger as REFRESH scans it: open rows, and the blockers edges over them and the closed ids. */
function ledgerOf(rows, closed = {}) {
  const status = new Map([...Object.entries(closed), ...rows.map((r) => [r.id, r.status])]);
  return { rows, blockers: blockers({ rows, statusOf: (id) => status.get(id) ?? null }) };
}
/** The model boundary, answering with the given drafts whatever it is asked. */
const answering = (proposals) => async () => ({ proposals });
const byRow = (list, id) => list.filter((x) => x.row === id);

test('no proposal for a row that is closing: the closable pile and rows picked to close are neither asked about nor offered, and each drop says why', async () => {
  const ledger = ledgerOf([
    row('T-CLOSEME00001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1')], summary: 'It needs T-WAITEDON0001 to land first.' }),
    row('T-PICKED000001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1')], summary: '' }),
    row('T-WAITEDON0001'),
    row('T-NOSUMMARY001', { summary: '', title: 'Cache the parsed config' }),
  ]);
  const p = piles(ledger);
  assert.deepEqual(p.closable.map((r) => r.id), ['T-CLOSEME00001'], 'the fixture has one closable row with an edge gap');
  let asked = null;
  const r = await propose({
    ledger, piles: p, closing: ['T-PICKED000001'],
    // A model that ignores what it was asked and drafts for the closing rows anyway.
    draft: async (req) => {
      asked = req.rows.map((x) => x.id);
      return { proposals: [
        { row: 'T-CLOSEME00001', kind: 'edge', depends_on: 'T-WAITEDON0001' },
        { row: 'T-CLOSEME00001', kind: 'summary', text: 'Closes the loop on the waited-on work.', quote: 'It needs T-WAITEDON0001 to land first.' },
        { row: 'T-PICKED000001', kind: 'summary', text: 'A summary for a row being closed.', quote: 'Task T-PICKED000001' },
        { row: 'T-NOSUMMARY001', kind: 'summary', text: 'Parse the config once and keep it, so each read stops re-parsing.', quote: 'Cache the parsed config' },
      ] };
    },
  });
  assert.equal(r.ran, true);
  assert.deepEqual(asked, ['T-NOSUMMARY001'], 'the closing rows are not sent to the model');
  assert.deepEqual(byRow(r.proposals, 'T-CLOSEME00001'), []);
  assert.deepEqual(byRow(r.proposals, 'T-PICKED000001'), []);
  assert.deepEqual(r.proposals.map((x) => x.key), ['T-NOSUMMARY001#summary'], 'the open row is still offered');
  const drops = r.dropped.filter((d) => ['T-CLOSEME00001', 'T-PICKED000001'].includes(d.row));
  assert.deepEqual(drops.map((d) => d.key).sort(), ['T-CLOSEME00001#edge:T-WAITEDON0001', 'T-CLOSEME00001#summary', 'T-PICKED000001#summary']);
  for (const d of drops) assert.match(d.why, new RegExp(`${d.row} is closing in this run .*gains no summary, criterion or dependency`));
});

test('no proposal for a row that is closing: a finished row gains no criterion', async () => {
  const ledger = ledgerOf([row('T-FINISHED0001', { status: 'IN_REVIEW', kind: 'feature', acceptance_criteria: [] })]);
  const r = await propose({ ledger, piles: piles(ledger), draft: answering([
    { row: 'T-FINISHED0001', kind: 'criteria', quote: 'Why it matters.', criteria: [{ covers: 'behaviour-test', text: 'it works', check: 'node --test tests/x.test.mjs' }] },
  ]) });
  // Nothing is wanted of the row, so nothing is asked: the step does not call the model at all.
  assert.equal(r.ran, false);
  assert.deepEqual(r.proposals, []);
  const unjudged = ledgerOf([row('T-FINISHED0002', { status: 'IN_REVIEW', kind: 'feature', summary: '', acceptance_criteria: [] })]);
  const s = await propose({ ledger: unjudged, piles: piles(unjudged), draft: answering([
    { row: 'T-FINISHED0002', kind: 'criteria', quote: 'Task T-FINISHED0002', criteria: [{ covers: 'behaviour-test', text: 'it works', check: 'node --test tests/x.test.mjs' }] },
  ]) });
  assert.deepEqual(s.proposals, []);
  assert.match(s.dropped.find((d) => d.kind === 'criteria').why, /T-FINISHED0002 is finished \(IN_REVIEW, every criterion done\): a finished row gains no criterion/);
});

test('no edge from a child to the parent that closes after it, nor one that closes a cycle; an edge between unrelated rows is offered', async () => {
  const ledger = ledgerOf([
    // The initiative lists one child in depends_on and links the other: it closes after both.
    row('EN-PARENT000001', { title: 'Ship the new picker', depends_on: ['T-CHILDDEP0001'], summary: 'Members: [T-CHILDLINK001](t-childlink001.md) and T-CHILDDEP0001.' }),
    row('T-CHILDLINK001', { summary: 'This needs EN-PARENT000001 to settle the layout first.' }),
    row('T-CHILDDEP0001', { summary: 'Waits on EN-PARENT000001 for the wording.' }),
    row('T-UPSTREAM0001', { depends_on: ['T-DOWNSTREAM01'], summary: 'Builds on the downstream parser.' }),
    row('T-DOWNSTREAM01', { summary: 'It needs T-UPSTREAM0001 before it can start.' }),
    row('T-SIBLING00001', { summary: 'This needs T-CHILDLINK001 to land first.' }),
  ]);
  const r = await propose({ ledger, piles: piles(ledger), draft: answering([
    { row: 'T-CHILDLINK001', kind: 'edge', depends_on: 'EN-PARENT000001' },
    { row: 'T-CHILDDEP0001', kind: 'edge', depends_on: 'EN-PARENT000001' },
    { row: 'T-DOWNSTREAM01', kind: 'edge', depends_on: 'T-UPSTREAM0001' },
    { row: 'T-SIBLING00001', kind: 'edge', depends_on: 'T-CHILDLINK001' },
  ]) });
  assert.deepEqual(r.proposals.map((x) => x.key), ['T-SIBLING00001#edge:T-CHILDLINK001']);
  const why = Object.fromEntries(r.dropped.map((d) => [d.key, d.why]));
  assert.match(why['T-CHILDLINK001#edge:EN-PARENT000001'], /T-CHILDLINK001 is a member of EN-PARENT000001 \(EN-PARENT000001 links it in its body\), so EN-PARENT000001 closes after T-CHILDLINK001/);
  assert.match(why['T-CHILDDEP0001#edge:EN-PARENT000001'], /EN-PARENT000001 already waits on T-CHILDDEP0001 \(EN-PARENT000001 → T-CHILDDEP0001\): the edge would close a cycle/);
  assert.match(why['T-DOWNSTREAM01#edge:T-UPSTREAM0001'], /T-UPSTREAM0001 already waits on T-DOWNSTREAM01 \(T-UPSTREAM0001 → T-DOWNSTREAM01\): the edge would close a cycle/);
});

test('confidence separates good proposals from bad: checked evidence ranks every sound proposal above every known-wrong one, whatever the model says of itself', async (t) => {
  const tree = mkdtempSync(join(tmpdir(), 'orbit-propose-tree-'));
  t.after(() => rmSync(tree, { recursive: true, force: true }));
  mkdirSync(join(tree, 'docs'));
  writeFileSync(join(tree, 'docs', 'OLD.md'), 'the old words are here\n');
  const writes = { effects: { writes: ['ops/new_thing.mjs', 'tests/new-thing.test.mjs', 'docs/NEW.md'] } };
  const ledger = ledgerOf([
    row('T-TARGET000001', { title: 'Parse the config once' }),
    row('T-PARKED000001', { status: 'DEFERRED', title: 'A parked rewrite' }),
    // sound
    row('T-SOUNDEDGE001', { summary: 'This change needs T-TARGET000001 to land first.' }),
    row('T-SOUNDCRIT001', { kind: 'feature', spec: writes, summary: 'Add the new thing to ops.' }),
    row('T-SOUNDSUM0001', { title: 'Cache the key in ops/cache.mjs', summary: '' }),
    // known wrong
    row('T-WRONGEDGE001', { summary: 'Related, not prerequisites: T-TARGET000001.' }),
    row('T-WRONGEDGE002', { summary: 'It needs T-PARKED000001 first.' }),
    row('T-WRONGEDGE003', { summary: 'Open work today: T-TARGET000001 (TODO), and more.' }),
    row('T-WRONGCRIT001', { kind: 'feature', spec: writes, summary: 'Add the new thing to ops.' }),
    row('T-WRONGSUM0001', { title: 'Cache the key in ops/cache.mjs', summary: '' }),
    // nothing checkable
    row('T-PROSESUM0001', { title: 'Make the menu calmer', summary: '' }),
  ]);
  const r = await propose({
    ledger, piles: piles(ledger), exists: pathIn(tree), runCheck: readOnlyRunner(tree),
    // The model's own probabilities say the opposite of the truth; the step never reads them.
    draft: answering([
      { row: 'T-SOUNDEDGE001', kind: 'edge', depends_on: 'T-TARGET000001', confidence: 0.2 },
      { row: 'T-SOUNDCRIT001', kind: 'criteria', quote: 'Add the new thing to ops.', confidence: 0.3, criteria: [
        { covers: 'behaviour-test', text: 'A test drives the new thing.', check: 'node --test tests/new-thing.test.mjs' },
        { covers: 'docs-updated', text: 'The docs name it.', check: "grep -q 'new thing' docs/NEW.md" },
        { covers: 'suite-green', text: 'The suite passes.', check: 'npm test' },
      ] },
      { row: 'T-SOUNDSUM0001', kind: 'summary', text: 'Every lookup rebuilds the key in ops/cache.mjs; keep it once per run.', quote: 'Cache the key in ops/cache.mjs', confidence: 0.1 },
      { row: 'T-WRONGEDGE001', kind: 'edge', depends_on: 'T-TARGET000001', confidence: 0.99 },
      { row: 'T-WRONGEDGE002', kind: 'edge', depends_on: 'T-PARKED000001', confidence: 0.99 },
      { row: 'T-WRONGEDGE003', kind: 'edge', depends_on: 'T-TARGET000001', confidence: 0.98 },
      { row: 'T-WRONGCRIT001', kind: 'criteria', quote: 'Add the new thing to ops.', confidence: 0.99, criteria: [
        { covers: 'behaviour-test', text: 'The old words are there.', check: "grep -q 'old words' docs/OLD.md" },
        { covers: 'docs-updated', text: 'A doc exists.', check: 'test -f docs/ELSEWHERE.md' },
        { covers: 'suite-green', text: 'The suite passes.', check: 'npm test' },
      ] },
      { row: 'T-WRONGSUM0001', kind: 'summary', text: 'Finish what T-INVENTED0001 started in ops/cache.mjs.', quote: 'Cache the key in ops/cache.mjs', confidence: 0.97 },
      { row: 'T-PROSESUM0001', kind: 'summary', text: 'Fewer redraws and quieter colours when the menu opens.', quote: 'Make the menu calmer' },
    ]),
  });
  assert.equal(r.ran, true, r.error);
  const keys = r.proposals.map((x) => x.key);
  const sound = ['T-SOUNDEDGE001#edge:T-TARGET000001', 'T-SOUNDCRIT001#criteria', 'T-SOUNDSUM0001#summary'];
  const wrong = ['T-WRONGEDGE001#edge:T-TARGET000001', 'T-WRONGEDGE002#edge:T-PARKED000001', 'T-WRONGEDGE003#edge:T-TARGET000001', 'T-WRONGCRIT001#criteria', 'T-WRONGSUM0001#summary'];
  for (const k of [...sound, ...wrong]) assert.ok(keys.includes(k), `${k} is offered, so the ranking is what separates it`);
  const worstSound = Math.max(...sound.map((k) => keys.indexOf(k))), bestWrong = Math.min(...wrong.map((k) => keys.indexOf(k)));
  assert.ok(worstSound < bestWrong, `every sound proposal ranks above every wrong one: ${keys.join(', ')}`);
  const of = (k) => r.proposals.find((x) => x.key === k).confidence;
  for (const k of sound) assert.equal(of(k).level, 'checked', `${k}: ${of(k).label}`);
  for (const k of wrong) assert.equal(of(k).level, 'failed', `${k}: ${of(k).label}`);
  // What failed is named in plain words.
  assert.match(of('T-WRONGCRIT001#criteria').checks.map((c) => c.detail).join('\n'), /already passes today[\s\S]*docs\/ELSEWHERE\.md, which neither exists nor is a file/);
  assert.match(of('T-WRONGEDGE002#edge:T-PARKED000001').checks[0].detail, /T-PARKED000001 is DEFERRED/);
  // Nothing could be checked: it says so, and sits between the two.
  assert.equal(of('T-PROSESUM0001#summary').label, 'unverified');
  assert.ok(keys.indexOf('T-PROSESUM0001#summary') > worstSound && keys.indexOf('T-PROSESUM0001#summary') < bestWrong);
  // No figure from the model survives anywhere in a proposal.
  assert.doesNotMatch(JSON.stringify(r.proposals), /0\.9\d|%/);
});

test('a failed model call: the step reports it and REFRESH carries on with the plain piles', async () => {
  const ledger = ledgerOf([
    row('T-CLOSEME00001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1')] }),
    row('T-UNBLOCKME001', { status: 'BLOCKED', depends_on: ['T-LANDED000001'] }),
    row('T-NOSUMMARY001', { summary: '' }),
  ], { 'T-LANDED000001': 'DONE' });
  const p = piles(ledger);
  const failed = await propose({ ledger, piles: p, draft: async () => { throw new Error('429 rate limited\nretry later'); } });
  assert.equal(failed.ran, false);
  assert.equal(failed.error, 'model call failed: 429 rate limited retry later');
  assert.deepEqual(failed.proposals, []);
  const malformed = await propose({ ledger, piles: p, draft: async () => ({ text: 'not the schema' }) });
  assert.equal(malformed.ran, false);
  assert.equal(malformed.error, 'the model gave no proposals list');
  // The picker still offers the mechanical rows, and nothing else.
  const items = pickerItems(ledger, p, failed);
  assert.deepEqual(items.map((i) => [i.key, i.group, i.action]), [['T-CLOSEME00001', 'mechanical', 'close'], ['T-UNBLOCKME001', 'mechanical', 'unblock']]);
});
