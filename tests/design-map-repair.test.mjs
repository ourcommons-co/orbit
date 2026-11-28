import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, symlinkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeEntry } from '../ops/design_map_merge.mjs';
import { readMap } from '../ops/design_map.mjs';
import { REPAIR_ACTOR, RUBRIC, gradeBatch, readEntryFile, repairOrder, repairStats, resolveSource, reviewResult, runRepair, sourceWindow } from '../ops/design_map_repair.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const repo = join(import.meta.dirname, '..'), cli = join(repo, 'ops/design_map.mjs');
const AT = new Date('2026-10-22T12:00:00Z');
const filler = n => Array.from({ length: n }, (_, i) => `Filler line ${i + 1} about the weather and nothing else.`);
// Three source layouts the books use: <book>/<file>, <stem>/<file> (a .txt here) and a file at the top.
const BOOK = [...filler(9),
  'A cache can reduce read latency when the same reads repeat, but it may serve stale data.',
  'Invalidate a cached entry whenever the record it copies changes, or readers see old values.',
  ...filler(9),
  'Retries help with transient faults only.'];
const OTHER = [...filler(4), 'Name each queue after the work it carries, so operators can read the topology.'];
const FLAT = [...filler(2), 'Timeouts should be set on every remote call; the right value depends on the caller.'];
const base = { kind: 'rule', source_form: 'prose', problem: '', does_not_apply_when: '', trade_off: '', anti_pattern: '', tags: ['fixture'], confidence: 'stated' };
const SEGMENTS = { 'fixture-book.md': [1, 21], 'other-notes.txt': [1, 5], 'flat.md': [1, 3] };
const cite = (book, file, lines) => ({ book, file, chapter: '1', lines, ...(SEGMENTS[file] ? { segment: SEGMENTS[file] } : {}) });
const ENTRIES = [
  { ...base, code: 'FIX-1-CACHE_READS', domain: 'performance', title: 'Cache reads to remove latency', directive: 'Always cache reads to eliminate latency.',
    rationale: 'Caching removes read latency entirely for every workload.', applies_when: 'Reads repeat.', check: 'Repeated reads hit the cache.', citations: [cite('fixture-book', 'fixture-book.md', [10, 10])] },
  { ...base, code: 'FIX-1-INVALIDATE', domain: 'data-and-storage', title: 'Invalidate cached copies on change', directive: 'Invalidate a cached entry when its record changes.',
    rationale: 'Otherwise readers see old values.', applies_when: 'A cache copies records.', check: 'A write evicts the cached copy.', citations: [cite('fixture-book', 'fixture-book.md', [11, 11])] },
  { ...base, code: 'FIX-2-RETRY_ALWAYS', domain: 'reliability-and-operations', title: 'Retry every failure', directive: 'Retry every failed call until it succeeds.',
    rationale: 'Persistence wins.', applies_when: 'Calls fail.', check: 'Failures are retried.', citations: [cite('fixture-book', 'fixture-book.md', [21, 21])] },
  { ...base, code: 'OTH-1-NAME_QUEUES', domain: 'architecture-and-boundaries', title: 'Name queues after their work', directive: 'Name each queue after the work it carries.',
    rationale: 'Operators can then read the topology.', applies_when: 'A system has queues.', check: 'Queue names describe their work.', citations: [cite('Other Notes', 'other-notes.txt', [5, 5])] },
  { ...base, code: 'FLT-1-TIMEOUTS', domain: 'reliability-and-operations', title: 'Set a timeout on every remote call', directive: 'Set a timeout on every remote call.',
    rationale: 'The right value depends on the caller.', applies_when: 'A call crosses the network.', check: 'Every client call names a timeout.', citations: [cite('Flat Book', 'flat.md', [3, 3])] },
  { ...base, code: 'MIS-1-NO_SOURCE', domain: 'security', title: 'An entry whose book is absent', directive: 'Check what cannot be read.',
    rationale: 'Nothing.', applies_when: 'Always.', check: 'Never graded.', citations: [cite('absent-book', 'absent.md', [1, 2])] },
  { ...base, code: 'FIX-1-MERGED_CACHE', domain: 'performance', title: 'Cache with invalidation', directive: 'Cache repeated reads and invalidate on change.',
    rationale: 'Latency drops and readers stay current.', applies_when: 'Reads repeat.', check: 'Writes evict.', merged_from: ['FIX-1-MERGED_CACHE', 'OTH-1-MERGED_CACHE'],
    citations: [cite('fixture-book', 'fixture-book.md', [10, 11]), cite('Other Notes', 'other-notes.txt', [5, 5])] },
];

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'orbit-design-repair-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sources = join(root, 'books'), map = join(root, 'map'), out = join(root, 'copy');
  for (const [parts, lines] of [[['fixture-book', 'fixture-book.md'], BOOK], [['other-notes', 'other-notes.txt'], OTHER], [['flat.md'], FLAT]]) {
    mkdirSync(join(sources, ...parts.slice(0, -1)), { recursive: true }); writeFileSync(join(sources, ...parts), lines.join('\n') + '\n');
  }
  for (const e of ENTRIES) writeEntry(join(map, 'entries', e.domain, e.code + '.md'), e);
  writeFileSync(join(map, 'map.json'), JSON.stringify({ hash: 'a'.repeat(64) }));
  return { root, sources, map, out };
}
const snapshot = dir => Object.fromEntries(readdirSync(dir, { recursive: true }).sort().filter(f => statSync(join(dir, f)).isFile()).map(f => [f, readFileSync(join(dir, f), 'utf8')]));
const codesIn = prompt => [...prompt.matchAll(/^=== ENTRY (\S+) ===$/gm)].map(m => m[1]);
const none = () => Object.fromEntries(['title', 'directive', 'rationale', 'problem', 'applies_when', 'does_not_apply_when', 'trade_off', 'check', 'anti_pattern', 'confidence'].map(k => [k, null]));
const keep = code => ({ code, grade: 'faithful', modes: [], reason: 'Citation 0 supports it.', action: 'keep', fields: none() });
// A stub provider: the scripted result for a code, else faithful. Every prompt is kept for inspection.
function stub(script = {}, { omit = [] } = {}) {
  const prompts = [];
  return { prompts, invoke: async ({ prompt }) => {
    prompts.push(prompt);
    return { reply: { results: codesIn(prompt).filter(c => !omit.includes(c)).map(c => script[c] ?? keep(c)) }, code: 0, text: '' };
  } };
}
const deps = (provider, more = {}) => ({ invoke: provider.invoke, usage: async () => ({ readings: { codex: { windows: [{ label: '7d', pct: 40 }] } } }),
  sleep: async () => {}, now: () => AT, report: () => {}, ...more });
const options = f => ({ dir: f.map, sources: f.sources, out: f.out, batch: 30, parallel: 1 });
const entryAt = (dir, code) => readEntryFile(join(dir, 'entries', ENTRIES.find(e => e.code === code).domain, code + '.md'));
const logRows = f => readFileSync(join(f.out, 'repair', 'log.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));

const REVISE = { code: 'FIX-1-CACHE_READS', grade: 'partial', modes: ['strengthened-claim', 'invented-rationale'], action: 'revise', reason: 'Citation 0 says a cache can reduce latency.',
  fields: { ...none(), directive: 'Consider caching repeated reads to reduce latency.', rationale: 'A cache can cut read latency when reads repeat.' } };
const DROP = { code: 'FIX-2-RETRY_ALWAYS', grade: 'contradicted', modes: ['dropped-qualification'], action: 'drop', reason: 'Citation 0 limits retries to transient faults.', fields: none() };

test('grades each entry against its cited window, edits field by field in a copy and never writes the source map', async t => {
  const f = fixture(t), before = snapshot(f.map), provider = stub({ [REVISE.code]: REVISE, [DROP.code]: DROP });
  const result = await runRepair(options(f), deps(provider));
  assert.deepEqual(snapshot(f.map), before);
  assert.equal(result.created, true);
  assert.equal(existsSync(join(f.out, 'map.json')), false, 'the copy computes its own hash');
  assert.deepEqual([result.graded, result.keep, result.revise, result.drop, result.no_source, result.verified], [6, 4, 1, 1, 1, 5]);
  assert.equal(result.stop, null);
  assert.deepEqual(result.lint, { faults: [], quotations: [], source_faults: 0 });
  // One prompt: the rubric, then each entry with its window, the cited line marked and twenty lines of context.
  assert.equal(provider.prompts.length, 1);
  const [prompt] = provider.prompts;
  assert.ok(prompt.startsWith(RUBRIC));
  assert.match(prompt, /^>> A cache can reduce read latency/m);
  assert.match(prompt, /^ {3}Filler line 1 about/m);
  assert.match(prompt, /^>> Name each queue after the work/m, 'the <stem>/<file>.txt layout resolves');
  assert.match(prompt, /^>> Timeouts should be set on every remote call/m, 'a file at the top of the sources folder resolves');
  assert.equal(codesIn(prompt)[0], 'FIX-1-MERGED_CACHE', 'merged entries first');
  // The revision changes the two fields it names, nothing else, through the map's serializer, and verifies the entry.
  const original = entryAt(f.map, REVISE.code), revised = entryAt(f.out, REVISE.code);
  assert.deepEqual(revised, { ...original, directive: REVISE.fields.directive, rationale: REVISE.fields.rationale, verified: [{ by: REPAIR_ACTOR, at: AT.toISOString() }] });
  assert.match(readFileSync(join(f.out, 'entries/performance/FIX-1-CACHE_READS.md'), 'utf8'), /\*\*directive\.\*\* Consider caching repeated reads/);
  assert.deepEqual(entryAt(f.out, 'FIX-1-INVALIDATE').verified, [{ by: REPAIR_ACTOR, at: AT.toISOString() }]);
  // A drop leaves the entry in the copy, unverified, for assemble's --drop-log to leave out.
  assert.deepEqual(entryAt(f.out, DROP.code), entryAt(f.map, DROP.code));
  assert.deepEqual(readMap(f.out).faults, []);
  const rows = logRows(f);
  assert.equal(rows.length, 6);
  assert.deepEqual(rows.find(r => r.code === REVISE.code), { at: rows.find(r => r.code === REVISE.code).at, batch: 0, code: REVISE.code, grade: 'partial', modes: REVISE.modes,
    action: 'revise', reason: REVISE.reason, changed: ['directive', 'rationale'], before: { directive: original.directive, rationale: original.rationale },
    after: { directive: REVISE.fields.directive, rationale: REVISE.fields.rationale }, verified: { by: REPAIR_ACTOR, at: AT.toISOString() } });
  assert.equal(rows.find(r => r.code === DROP.code).action, 'drop');
  const record = JSON.parse(readFileSync(join(f.out, 'repair', 'batch-0000.json'), 'utf8'));
  assert.deepEqual([record.batch, record.provider, record.usage_pct, record.results.length], [0, 'codex', 40, 6]);
  assert.deepEqual(repairStats(f.out), { batches: 1, processed: 6, keep: 4, revise: 1, drop: 1, refused: 0, verified: 5,
    grades: { faithful: 4, partial: 1, contradicted: 1 }, modes: { 'strengthened-claim': 1, 'invented-rationale': 1, 'dropped-qualification': 1 },
    fields: { directive: 1, rationale: 1 }, usage_pct: { first: 40, last: 40, min: 40, max: 40 }, no_source: 1 });
});

test('the rubric refuses an emptied field and an added claim, and applies the rest of the revision', async t => {
  const f = fixture(t), e = ENTRIES.find(x => x.code === 'FLT-1-TIMEOUTS');
  const result = { code: e.code, grade: 'partial', modes: ['dropped-qualification'], action: 'revise', reason: 'Citation 0 qualifies the value.', fields: { ...none(),
    rationale: '   ',
    directive: 'Set a timeout of 99 seconds on every remote call.',
    check: 'Every client call names a timeout, a retry budget, a circuit breaker, a fallback and an owner.',
    does_not_apply_when: 'The caller has no deadline of its own.',
    title: 'Set a timeout on every remote call, sized per caller' } };
  const provider = stub({ [e.code]: result });
  const run = await runRepair(options(f), deps(provider));
  const after = entryAt(f.out, e.code);
  assert.equal(after.rationale, e.rationale, 'an emptied field is refused');
  assert.equal(after.directive, e.directive, 'an added number is refused');
  assert.equal(after.check, e.check, 'a field grown past a fifth is refused');
  assert.equal(after.does_not_apply_when, 'The caller has no deadline of its own.', 'a stated exception may fill an empty applicability field');
  assert.equal(after.title, result.fields.title);
  assert.equal(after.verified, undefined, 'a revision with a refused change is not verified');
  const row = logRows(f).find(r => r.code === e.code);
  assert.deepEqual(row.changed, ['does_not_apply_when', 'title']);
  assert.deepEqual(row.refused.map(r => [r.field, r.why.split(':')[0]]), [
    ['directive', 'adds a number the source does not contain'], ['rationale', 'would empty the field'], ['check', 'grows more than a fifth']]);
  assert.equal(run.refused, 3);
});

test('reviewResult keeps what the grade does not allow and refuses quotations, overlong directives and new fields', () => {
  const e = ENTRIES[0], windows = [sourceWindow(BOOK, [10, 10])];
  const r = (action, grade, fields = {}) => reviewResult(e, { code: e.code, grade, modes: [], reason: '', action, fields: { ...none(), ...fields } }, windows);
  assert.deepEqual(r('drop', 'partial'), { action: 'keep', proposed: 'drop', changes: {}, refused: [{ field: '*', why: 'drop needs an unsupported or contradicted claim, not partial' }] });
  assert.equal(r('drop', 'unsupported').action, 'drop');
  assert.equal(r('revise', 'faithful', { directive: 'Cache reads.' }).action, 'keep');
  assert.deepEqual(r('keep', 'faithful', { title: 'New' }).refused, [{ field: 'title', value: 'New', why: 'keep returns no fields' }]);
  const quoted = r('revise', 'partial', { rationale: 'A cache can reduce read latency when the same reads repeat, but it may serve stale data.' });
  assert.match(quoted.refused[0].why, /^copies twelve consecutive source words: a cache can reduce read latency/);
  assert.match(r('revise', 'partial', { directive: Array(41).fill('word').join(' ') }).refused[0].why, /forty words/);
  assert.match(r('revise', 'partial', { problem: 'Latency hurts.' }).refused[0].why, /did not have/);
  assert.deepEqual(r('revise', 'partial', { confidence: 'inferred', directive: e.directive }).changes, { confidence: 'inferred' });
  assert.deepEqual(r('revise', 'faithful', { directive: 'Cache reads.' }).refused.map(x => x.field), ['*', 'directive'], 'the refused revision is recorded');
  // A citation longer than the window is shown cut, says so, and cannot be dropped for what was not shown.
  const long = Array.from({ length: 900 }, (_, i) => `line ${i + 1}`), cut = sourceWindow(long, [100, 800]);
  assert.equal(cut.truncated, true);
  assert.match(cut.text, /window truncated: cited lines 500 to 800 are not shown/);
  assert.equal(sourceWindow(long, [100, 499]).truncated, false);
  assert.deepEqual(reviewResult(e, { code: e.code, grade: 'unsupported', modes: [], reason: '', action: 'drop', fields: none() }, [cut]).action, 'keep');
});

test('an entry whose citation names a file that does not resolve is never sent, revised or dropped, and is listed', async t => {
  const f = fixture(t), drop = { ...DROP, code: 'MIS-1-NO_SOURCE' }, provider = stub({ 'MIS-1-NO_SOURCE': drop });
  await runRepair(options(f), deps(provider));
  assert.ok(provider.prompts.every(p => !p.includes('MIS-1-NO_SOURCE')));
  assert.equal(readFileSync(join(f.out, 'entries/security/MIS-1-NO_SOURCE.md'), 'utf8'), readFileSync(join(f.map, 'entries/security/MIS-1-NO_SOURCE.md'), 'utf8'));
  assert.ok(logRows(f).every(r => r.code !== 'MIS-1-NO_SOURCE'));
  assert.deepEqual(JSON.parse(readFileSync(join(f.out, 'repair', 'no-source.json'), 'utf8')), [{ code: 'MIS-1-NO_SOURCE', missing: ['absent.md'] }]);
  assert.equal(resolveSource(f.sources, cite('fixture-book', 'fixture-book.md', [1, 1])), join(f.sources, 'fixture-book', 'fixture-book.md'));
  assert.equal(resolveSource(f.sources, cite('Other Notes', 'other-notes.txt', [1, 1])), join(f.sources, 'other-notes', 'other-notes.txt'));
  assert.equal(resolveSource(f.sources, cite('Flat Book', 'flat.md', [1, 1])), join(f.sources, 'flat.md'));
  assert.equal(resolveSource(f.sources, cite('x', '../map/map.json', [1, 1])), null, 'a path out of the sources folder never resolves');
  assert.equal(resolveSource(f.sources, cite('fixture-book', 'fixture-book', [1, 1])), null, 'a folder is not a source');
  // A cited range past the end of its file cannot be graded either.
  const f2 = fixture(t), bad = { ...ENTRIES[1], citations: [cite('fixture-book', 'fixture-book.md', [30, 31])] };
  writeEntry(join(f2.map, 'entries', bad.domain, bad.code + '.md'), bad);
  const p2 = stub();
  await runRepair(options(f2), deps(p2));
  assert.ok(p2.prompts.every(p => !p.includes(bad.code)));
  assert.match(JSON.parse(readFileSync(join(f2.out, 'repair', 'no-source.json'), 'utf8')).find(s => s.code === bad.code).missing[0], /outside the source/);
});

test('resume skips codes with a result in any batch record, the first run script\'s included, and retries codes missing from a reply', async t => {
  const f = fixture(t);
  // A copy the first run's script left: its batch-0007 record graded the queue entry.
  cpSync(join(f.map, 'entries'), join(f.out, 'entries'), { recursive: true });
  mkdirSync(join(f.out, 'repair'));
  writeFileSync(join(f.out, 'repair', 'batch-0007.json'), JSON.stringify({ batch: 7, codes: ['OTH-1-NAME_QUEUES'], seconds: 1, usage_pct: 46,
    results: [{ batch: 7, code: 'OTH-1-NAME_QUEUES', grade: 'faithful', modes: [], action: 'keep', reason: 'ok' }] }));
  const first = stub({}, { omit: ['FIX-1-INVALIDATE'] });
  const one = await runRepair({ ...options(f), batch: 2 }, deps(first));
  assert.equal(one.created, false);
  assert.equal(one.already_processed, 1);
  assert.ok(first.prompts.every(p => !p.includes('OTH-1-NAME_QUEUES')));
  assert.deepEqual(first.prompts.flatMap(codesIn).sort(), ['FIX-1-CACHE_READS', 'FIX-1-INVALIDATE', 'FIX-1-MERGED_CACHE', 'FIX-2-RETRY_ALWAYS', 'FLT-1-TIMEOUTS']);
  assert.deepEqual(readdirSync(join(f.out, 'repair')).filter(n => n.startsWith('batch-')).sort(), ['batch-0007.json', 'batch-0008.json', 'batch-0009.json', 'batch-0010.json']);
  assert.equal(one.missing_from_reply, 1);
  const second = stub(), two = await runRepair(options(f), deps(second));
  assert.deepEqual(second.prompts.map(codesIn), [['FIX-1-INVALIDATE']]);
  assert.equal(two.already_processed, 5);
  const third = stub(), three = await runRepair(options(f), deps(third));
  assert.equal(third.prompts.length, 0);
  assert.equal(three.to_grade, 0);
});

test('a reply that grades the claim faithful but revises it is kept unverified', async t => {
  const f = fixture(t), code = 'FIX-1-INVALIDATE';
  await runRepair(options(f), deps(stub({ [code]: { ...keep(code), action: 'revise', fields: { ...none(), title: 'Something else' } } })));
  assert.equal(entryAt(f.out, code).verified, undefined);
  assert.deepEqual(logRows(f).find(r => r.code === code).refused.map(x => x.field), ['*', 'title']);
});

test('a result row in the log marks its code graded, as after a run killed before its batch record', async t => {
  const f = fixture(t);
  cpSync(join(f.map, 'entries'), join(f.out, 'entries'), { recursive: true });
  mkdirSync(join(f.out, 'repair'));
  writeFileSync(join(f.out, 'repair', 'log.jsonl'), JSON.stringify({ batch: 3, code: DROP.code, grade: 'contradicted', modes: [], action: 'drop', reason: 'x' }) + '\n'
    + JSON.stringify({ batch: 4, error: 'no structured reply', codes: ['FIX-1-INVALIDATE'] }) + '\n');
  const provider = stub(), result = await runRepair(options(f), deps(provider));
  assert.ok(provider.prompts.every(p => !p.includes(DROP.code)));
  assert.match(provider.prompts[0], /FIX-1-INVALIDATE/, 'a failed batch is retried');
  assert.equal(result.already_processed, 1);
  assert.ok(existsSync(join(f.out, 'repair', 'batch-0005.json')));
});

test('the copy must be another folder under every spelling, and one run holds it at a time', async t => {
  const f = fixture(t), alias = join(f.root, 'alias');
  symlinkSync(f.root, alias);
  await assert.rejects(runRepair({ ...options(f), out: join(alias, 'map') }, deps(stub())), /separate copy/);
  await assert.rejects(runRepair({ ...options(f), out: join(alias, 'map', 'inner') }, deps(stub())), /separate copy/);
  assert.deepEqual(readdirSync(f.map).sort(), ['entries', 'map.json']);
  mkdirSync(join(f.out, 'repair', '.repair.lock'), { recursive: true });
  cpSync(join(f.map, 'entries'), join(f.out, 'entries'), { recursive: true });
  writeFileSync(join(f.out, 'repair', '.repair.lock', 'pid'), String(process.pid));
  const held = stub();
  await assert.rejects(runRepair(options(f), deps(held)), /another repair run holds .*pid \d+/);
  assert.equal(held.prompts.length, 0);
  // A lock whose process is gone is reclaimed, and released when the run ends.
  const dead = spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(f.out, 'repair', '.repair.lock', 'pid'), dead);
  const result = await runRepair(options(f), deps(stub()));
  assert.equal(result.graded, 6);
  assert.equal(existsSync(join(f.out, 'repair', '.repair.lock')), false);
});

test('the usage gate stops starting batches at --usage-stop, and an unreadable reading stops the run', async t => {
  const reading = pct => ({ readings: { codex: { windows: [{ label: '5h', pct: 10 }, { label: '7d', pct }] } } });
  const f = fixture(t), blocked = stub();
  const stopped = await runRepair({ ...options(f), usageStop: 90 }, deps(blocked, { usage: async () => reading(90) }));
  assert.equal(blocked.prompts.length, 0);
  assert.match(stopped.stop, /usage gate: codex weekly window at 90%/);
  assert.equal(stopped.remaining, 6);
  const g = fixture(t), part = stub(), readings = [reading(50), reading(95)];
  const partial = await runRepair({ ...options(g), batch: 2, usageStop: 90 }, deps(part, { usage: async () => readings.shift() ?? reading(95) }));
  assert.equal(part.prompts.length, 1, 'one batch, then the gate');
  assert.deepEqual([partial.batches, partial.graded, partial.usage_start.weekly, partial.usage_end.weekly], [1, 2, 50, 95]);
  const h = fixture(t), unread = stub();
  const unknown = await runRepair(options(h), deps(unread, { usage: async () => ({ readings: { codex: { windows: [] } } }) }));
  assert.equal(unread.prompts.length, 0);
  assert.match(unknown.stop, /headroom unreadable/);
});

test('a rate limit backs off one, two and four minutes before the reply; any other failure is retried once', async () => {
  const waits = [], replies = [{ reply: null, text: 'stream error: 429 Too Many Requests' }, { reply: null, text: 'rate_limit_exceeded' }, { reply: null, text: 'stream disconnected before completion: 429' },
    { reply: { results: [keep('FIX-1-INVALIDATE')] }, text: '' }];
  const got = await gradeBatch({}, 'prompt', { invoke: async () => replies.shift(), sleep: async ms => waits.push(ms) });
  assert.deepEqual(waits, [60000, 120000, 240000]);
  assert.deepEqual([got.attempts, got.rate_limited, got.results.length], [4, 3, 1]);
  let calls = 0;
  const failed = await gradeBatch({}, 'prompt', { invoke: async () => { calls++; return { reply: { results: [{ code: 'X', grade: 'great' }] }, code: 1, text: 'bad' }; }, sleep: async () => assert.fail('no back-off') });
  assert.equal(calls, 2);
  assert.match(failed.error, /grade: unknown value/);
  const spent = await gradeBatch({}, 'prompt', { invoke: async () => ({ reply: null, code: 1, text: "You've hit your usage limit. Try again in 3 days." }), sleep: async () => assert.fail('no back-off') });
  assert.deepEqual([spent.exhausted, spent.results], [true, null]);
});

test('an exhausted provider window stops the run like the usage gate; the batch is retried by the next run', async t => {
  const f = fixture(t);
  let calls = 0;
  const result = await runRepair({ ...options(f), batch: 2, parallel: 1 }, deps({ invoke: async () => { calls++; return { reply: null, code: 1, text: 'ERROR: usage limit reached' }; } }));
  assert.equal(calls, 1);
  assert.match(result.stop, /provider usage limit/);
  assert.deepEqual([result.failed, result.graded], [1, 0]);
  assert.equal(readdirSync(join(f.out, 'repair')).filter(n => n.startsWith('batch-')).length, 0);
});

test('repairOrder puts merged entries first and is independent of the input order', () => {
  const ordered = repairOrder(ENTRIES).map(e => e.code);
  assert.equal(ordered[0], 'FIX-1-MERGED_CACHE');
  assert.deepEqual(repairOrder([...ENTRIES].reverse()).map(e => e.code), ordered);
});

test('the command runs Codex read-only in an empty folder without Orbit variables, prints its counts and reports totals', t => {
  const f = fixture(t), home = join(f.root, 'home'), calls = join(f.root, 'codex-calls.jsonl');
  mkdirSync(home);
  const codex = join(f.root, 'codex'), orbit = join(f.root, 'orbit');
  writeFileSync(codex, `#!${process.execPath}
const fs=require('node:fs');const args=process.argv.slice(2),prompt=fs.readFileSync(0,'utf8');
fs.appendFileSync(${JSON.stringify(calls)},JSON.stringify({args,cwd:process.cwd(),env:Object.keys(process.env)})+'\\n');
const codes=[...prompt.matchAll(/^=== ENTRY (\\S+) ===$/gm)].map(m=>m[1]);
const none=Object.fromEntries(['title','directive','rationale','problem','applies_when','does_not_apply_when','trade_off','check','anti_pattern','confidence'].map(k=>[k,null]));
fs.writeFileSync(args[args.indexOf('-o')+1],JSON.stringify({results:codes.map(code=>({code,grade:'faithful',modes:[],reason:'ok',action:'keep',fields:none}))}));
`);
  writeFileSync(orbit, `#!${process.execPath}
console.log(JSON.stringify({readings:{codex:{windows:[{label:'7d',pct:12}]}}}));
`);
  chmodSync(codex, 0o755); chmodSync(orbit, 0o755);
  const env = { ...withoutOrbitEnv(), HOME: home, ORBIT_LEAK: '1', CHAIN_LEAK: '1' };
  const run = (...args) => spawnExited(process.execPath, [cli, ...args], { env, cwd: f.root, encoding: 'utf8' });
  const r = run('repair', '--dir', f.map, '--sources', f.sources, '--out', f.out, '--codex', codex, '--orbit', orbit, '--batch', '4', '--parallel', '2');
  assert.equal(r.status, 0, r.stderr);
  const summary = JSON.parse(r.stdout.trim().split('\n').at(-1));
  assert.deepEqual([summary.graded, summary.keep, summary.batches, summary.no_source, summary.stop], [6, 6, 2, 1, null]);
  const launches = readFileSync(calls, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.equal(launches.length, 2);
  for (const { args, cwd, env: seen } of launches) {
    assert.deepEqual(args.slice(0, 3), ['exec', '--json', '--skip-git-repo-check']);
    assert.ok(!args.includes('--ephemeral'), 'the session file the usage gate reads is kept');
    assert.equal(args[args.indexOf('-s') + 1], 'read-only');
    assert.ok(args.includes('sandbox_mode="read-only"') && args.includes('--output-schema') && args.at(-1) === '-');
    const bare = p => p.replace(/^\/private\//, '/');
    assert.equal(bare(args[args.indexOf('-C') + 1]), bare(cwd));
    assert.ok(!bare(cwd).startsWith(bare(realpathSync(f.root))), 'the turn runs in an empty temporary folder');
    assert.deepEqual(seen.filter(k => /^(ORBIT_|CHAIN_)/.test(k)), []);
  }
  assert.equal(entryAt(f.out, 'OTH-1-NAME_QUEUES').verified[0].by, REPAIR_ACTOR);
  assert.equal(run('lint', '--dir', f.out).status, 0);
  const stats = JSON.parse(run('repair', '--stats', '--out', f.out).stdout);
  assert.deepEqual([stats.processed, stats.keep, stats.batches, stats.no_source, stats.usage_pct.first], [6, 6, 2, 1, 12]);
  const again = run('repair', '--dir', f.map, '--sources', f.sources, '--out', f.out, '--codex', codex, '--orbit', orbit);
  assert.equal(JSON.parse(again.stdout.trim().split('\n').at(-1)).to_grade, 0);
  const same = run('repair', '--dir', f.map, '--sources', f.sources, '--out', f.map, '--codex', codex, '--orbit', orbit);
  assert.equal(same.status, 1);
  assert.match(same.stderr, /--out must be a separate copy/);
  assert.match(run('repair', '--dir', f.map).stderr, /repair needs --dir <map> --sources <books> --out <copy>/);
  assert.match(run('repair', '--dir', f.map, '--sources', f.sources, '--out', join(f.root, 'x'), '--provider', 'gemini').stderr, /codex or claude/);
});
