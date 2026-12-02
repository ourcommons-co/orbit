import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLAUDE_ALLOW, CLAUDE_DENY, CODEX_DISABLE } from '../ops/brainstorm.mjs';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';
import { intakeBrief } from '../lib/seedling-intake.mjs';
import { review, confirm, decline, amend, reserve, claim, recover, finish, reconcile, request, nextQuestion } from './fixtures/seedling-splits/model.mjs';

const read = relative => readFileSync(new URL(relative, import.meta.url), 'utf8');
const draft = () => JSON.parse(read('./fixtures/seedling-splits/proposal.json'));
const room = () => ({ limit: 4, machine: 4, slots: { claude: 2, codex: 2 } });
function approved(input = draft()) {
  const wave = review(input);
  confirm(wave, wave.digest, 'operator-host');
  return wave;
}
function running() {
  const wave = approved();
  reserve(wave, room());
  for (const row of wave.rows) {
    const [launch] = claim(row);
    recover(row, { launch, session: 'thread-' + row.id, live: true });
  }
  return wave;
}

test('the current intake and provider walls match the baseline of the proposed contract', () => {
  const spec = read('../docs/research/seedling-splits.md');
  assert.match(spec, /\*\*Proposed\.\*\*/);
  assert.match(spec, /Morse was subsequently retired/);
  assert.match(read('../docs/MORSE.md'), /Morse \(retired\)/);
  assert.match(spec, /split proposal stage that launches no children/);
  assert.match(intakeBrief({}), /This workflow launches no children/);
  assert.match(spec, /Claude pre-approves Skill and Agent/);
  for (const tool of ['Agent', 'Skill']) assert.ok(CLAUDE_ALLOW.includes(tool));
  assert.ok(CLAUDE_DENY.includes('EnterWorktree'));
  assert.match(spec, /Codex disables sub-agents/);
  assert.ok(CODEX_DISABLE.includes('multi_agent'));
  assert.ok(CODEX_CONTRACT.includes('agents.enabled=false'));
});

test('a stale approval launches nothing', () => {
  for (const change of [
    p => { p.children[0].scope = 'New inquiry'; },
    p => { p.decisions.push('Change compatibility'); },
    p => { p.children.pop(); p.concurrency = 1; },
    p => { p.children[0].provider = 'codex'; },
    p => { p.revision++; },
    p => { p.parent = 'root-b'; },
  ]) {
    const original = draft(), first = review(original);
    change(original);
    const revised = review(original);
    confirm(revised, first.digest, 'operator-host');
    reserve(revised, room());
    assert.deepEqual(revised.rows, []);
    assert.equal(revised.state, 'pending');
    assert.deepEqual(first.snapshot, draft(), 'editing source data preserves the reviewed snapshot');
  }
});

test('self-authored approval, yolo and cancellation admit no child', () => {
  for (const channel of ['child-note', 'parent-agent', 'internal-agent', 'yolo']) {
    const wave = review(draft());
    confirm(wave, wave.digest, channel);
    reserve(wave, room());
    assert.deepEqual(wave.rows, []);
  }
  for (const outcome of ['cancelled', 'member declined']) {
    const wave = approved();
    decline(wave, outcome);
    confirm(wave, wave.digest, 'operator-host');
    reserve(wave, room());
    assert.equal(wave.state, outcome);
    assert.deepEqual(wave.rows, []);
  }
});

test('an amendment withdraws unissued starts and preserves the running child context', () => {
  const first = approved(), capacity = { ...room(), limit: 2 };
  reserve(first, capacity);
  const [claimed, unissued] = first.rows;
  const [launch] = claim(claimed);
  const draft2 = draft();
  draft2.revision++;
  draft2.decisions.push('Inspect archived notes separately');
  const amended = amend(first, draft2);
  assert.deepEqual(first.rows.flatMap(claim), []);
  assert.equal(unissued.state, 'withdrawn');
  assert.deepEqual(first.snapshot.decisions, ['Preserve old notes']);
  confirm(amended, amended.digest, 'operator-host');
  recover(claimed, null);
  reserve(amended, capacity, [first]);
  assert.equal(amended.state, 'held', 'uncertain launch still consumes a slot');
  recover(claimed, { launch, session: 'original', live: true });
  finish(claimed, 'exited');
  reserve(amended, capacity, [first]);
  assert.equal(amended.rows.flatMap(claim).length, 2);
  assert.deepEqual(reconcile(first.rows).unknown.map(r => r.state), ['missing', 'withdrawn']);
});

test('a replayed approval launches once', () => {
  const wave = approved(), capacity = room();
  reserve(wave, capacity);
  const starts = wave.rows.flatMap(claim);
  assert.equal(starts.length, 2);
  assert.equal(new Set(starts).size, 2);
  confirm(wave, wave.digest, 'operator-host');
  reserve(wave, capacity);
  assert.deepEqual(wave.rows.flatMap(claim), []);
  assert.deepEqual(wave.rows.map(row => row.binding.launch), starts);
});

test('the whole roster must fit before either parent spends a slot', () => {
  for (const capacity of [
    { ...room(), limit: 0 }, { ...room(), machine: 1 },
    { ...room(), machine: undefined }, { ...room(), slots: { claude: 2 } },
  ]) {
    const wave = approved();
    reserve(wave, capacity);
    assert.equal(wave.state, 'held');
    assert.deepEqual(wave.rows, []);
    reserve(wave, room());
    assert.equal(wave.rows.length, 2);
  }
  const capacity = { ...room(), limit: 3 };
  const first = approved();
  reserve(first, capacity);
  const second = approved({ ...draft(), parent: 'root-b' });
  reserve(second, capacity, [first]);
  assert.equal(second.state, 'held');
  assert.deepEqual(second.rows, []);
  assert.throws(() => review({ ...draft(), concurrency: 1 }), /roster/);
});

test('a child-of-child request needs a new parent proposal', () => {
  const wave = running();
  request(wave, 'picker', 'subdivision', 'Inspect note ordering');
  assert.deepEqual(wave.suggestions, [{ childId: 'picker', summary: 'Inspect note ordering', parent: 'root-a' }]);
  assert.deepEqual(wave.rows.flatMap(claim), []);
  const proposal = draft();
  proposal.proposal = 'wave-b';
  proposal.children = [{ ...proposal.children[0], id: 'ordering', scope: 'Inspect note ordering' }];
  proposal.concurrency = 1;
  const sibling = review(proposal);
  confirm(sibling, wave.receipt, 'operator-host');
  reserve(sibling, room());
  assert.deepEqual(sibling.rows, []);
  confirm(sibling, sibling.digest, 'operator-host');
  reserve(sibling, room());
  assert.equal(sibling.rows.flatMap(claim).length, 1);
  assert.equal(sibling.snapshot.parent, wave.snapshot.parent);
});

test('after a crash only a verified launch can reattach and a rename keeps its binding', () => {
  const wave = approved();
  reserve(wave, room());
  const first = wave.rows[0], [launch] = claim(first);
  const restored = JSON.parse(JSON.stringify(first));
  recover(restored, null);
  assert.equal(restored.state, 'unknown');
  assert.deepEqual(claim(restored), []);
  recover(restored, { launch: 'neighbour', session: 'thread', live: true });
  assert.equal(restored.state, 'unknown');
  restored.alias = 'Row ordering';
  recover(restored, { launch, session: 'thread', live: true });
  assert.equal(restored.state, 'running');
  assert.deepEqual(restored.binding, { launch, session: 'thread' });
  assert.equal(wave.snapshot.children[0].name, 'Picker');
  assert.deepEqual(claim(restored), []);
});

test('a missing, declined or failed result remains unknown beside its successful sibling', () => {
  for (const [outcome, result, expected] of [
    ['declined', null, 'declined'], ['provider unavailable', null, 'provider unavailable'],
    ['exited', null, 'missing'], ['exited', { launch: 'stale', evidence: 'claimed' }, 'missing'],
  ]) {
    const [first, other] = running().rows;
    finish(first, 'exited', { launch: first.binding.launch, issue: 'selection', evidence: 'two rows' });
    finish(other, outcome, result);
    const summary = reconcile([first, other]);
    assert.deepEqual(summary.unknown, [{ id: 'resume', state: expected }]);
    assert.deepEqual([...summary.findings.selection.get('two rows')], ['picker']);
  }
});

test('parent reconciliation preserves overlapping sources and conflicting evidence on replay', () => {
  for (const evidence of ['two rows', 'one row']) {
    const [first, other] = running().rows;
    finish(first, 'exited', { launch: first.binding.launch, issue: 'selection', evidence: 'two rows' });
    finish(other, 'exited', { launch: other.binding.launch, issue: 'selection', evidence });
    finish(first, 'exited', { launch: first.binding.launch, issue: 'replacement', evidence: 'late' });
    const { findings, unknown } = reconcile([first, other, first]);
    assert.deepEqual(unknown, []);
    assert.deepEqual(Object.keys(findings), ['selection']);
    const expected = evidence === 'two rows'
      ? new Map([['two rows', new Set(['picker', 'resume'])]])
      : new Map([['two rows', new Set(['picker'])], ['one row', new Set(['resume'])]]);
    assert.deepEqual(findings.selection, expected);
  }
});

test('only the parent presents the next unresolved question', () => {
  const wave = running();
  request(wave, 'picker', 'question', 'Include archived notes?');
  request(wave, 'resume', 'question', 'Include archived notes?');
  request(wave, 'resume', 'question', 'Which example was observed?');
  const restored = structuredClone(wave);
  const current = nextQuestion(restored);
  assert.deepEqual(current.children, ['picker', 'resume']);
  assert.equal(current.summary, 'Include archived notes?');
  current.answer = 'Use the approved corpus';
  assert.equal(nextQuestion(restored).summary, 'Which example was observed?');
});
