// The lesson selection study's registration (RS-MWYZRQLIA10N; docs/research/project-memory-outcome/selection.md).
// The committed registration holds; the check refuses each break of the frame the task names; the verdict script can
// print only the three verdicts, by the delivery note's rule; the run keeps one registered resume; Jev goes through
// createJevReranker; and the note's numbers are the record's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CAPS, METRICS, PAID, RESULTS_SCHEMA, RUNS, SELECTORS, StopError, THRESHOLDS, VERDICTS, capFor, capPicks, checkRegistration,
  decide, globsOverlap, goldOf, indexRows, jevSelector, runStudy, scopeMatches, sheetOf, sheetRows, verdict,
} from '../docs/research/project-memory-outcome/selection.mjs';
import { QUESTION_SHA256 } from '../ops/design_map_jev.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const dir = 'docs/research/project-memory-outcome';
const script = join(dir, 'selection.mjs');
const regFile = join(dir, 'selection.json');
const reg = () => JSON.parse(readFileSync(regFile, 'utf8'));
const note = readFileSync(join(dir, 'selection.md'), 'utf8');
const refused = (r, pattern) => assert.ok(checkRegistration(r).some((e) => pattern.test(e)), `expected a refusal matching ${pattern}: ${checkRegistration(r).join('; ')}`);
const scratch = () => mkdtempSync(join(tmpdir(), 'orbit-selection-test-'));

test('the committed registration holds, by library and by command', () => {
  assert.deepEqual(checkRegistration(reg()), []);
  const out = execFileSync(process.execPath, [script, '--check-registration', regFile], { encoding: 'utf8' });
  assert.match(out, /^selection: registration holds: 30 tasks, 27 lessons, 4 selectors x 3 runs, cap USD /);
});

test('the check refuses more than 30 sample tasks and a task without its index revision', () => {
  const r = reg();
  r.sample.tasks.push({ ...r.sample.tasks[0], id: 'BF-AAAAAAAAAAAA' });
  r.sample.population += 1;
  refused(r, /31 tasks, over 30/);
  const r2 = reg();
  delete r2.sample.tasks[3].index_revision;
  refused(r2, /tasks\[3\]\.index_revision: missing/);
  const r3 = reg();
  r3.sample.tasks[3].index_revision = 'f'.repeat(40);
  refused(r3, /index revision f{10} is not the candidates'/);
});

test('the check refuses selectors other than the four, and a Jev not built by createJevReranker', () => {
  const r = reg();
  r.selectors = r.selectors.filter((s) => s.id !== 'scope-only');
  refused(r, /not exactly \["none","scope-only","jev","strong-model"\]/);
  const r2 = reg();
  r2.selectors[3].id = 'bm25';
  refused(r2, /selectors\[3\]\.id: wrong type or form/);
  const r3 = reg();
  r3.selectors.find((s) => s.id === 'jev').via = 'a-hand-rolled-client';
  refused(r3, /jev is not createJevReranker in ops\/design_map_jev\.mjs/);
  const r4 = reg();
  r4.selectors.find((s) => s.id === 'jev').question_sha256 = '0'.repeat(64);
  refused(r4, /question_sha256 is not the module's registered question/);
  assert.equal(reg().selectors.find((s) => s.id === 'jev').question_sha256, QUESTION_SHA256);
});

test('the check refuses metrics other than the seven, no request ceiling and no single resume', () => {
  const r = reg();
  r.metrics = [...METRICS.filter((m) => m !== 'agreement'), 'ndcg'];
  refused(r, /metrics: .* not exactly/);
  const r2 = reg();
  delete r2.request_ceiling;
  refused(r2, /request_ceiling: missing/);
  const r3 = reg();
  r3.request_ceiling.jev = 10 ** 6;
  refused(r3, /request_ceiling: jev is 1000000, the sample gives/);
  for (const n of [0, 2]) {
    const r4 = reg();
    r4.throttle.resumes = n;
    refused(r4, new RegExp(`throttle: ${n} registered resumes, not exactly one`));
  }
  const r5 = reg();
  delete r5.throttle;
  refused(r5, /throttle: missing/);
});

test('the check refuses a threshold derived from the scoring sample', () => {
  const r = reg();
  r.thresholds.find((t) => t.name === 'jev_noul_min').source = 'scoring-sample';
  refused(r, /jev_noul_min has source scoring-sample; .* never the scoring sample/);
  const r2 = reg();
  r2.thresholds.find((t) => t.name === 'jev_noul_min').derived_from = [r2.sample.tasks[0].id];
  refused(r2, /jev_noul_min is derived from sampled tasks/);
  const r3 = reg();
  r3.thresholds.find((t) => t.name === 'recall_at_5_min').value = 0.6;
  refused(r3, /recall_at_5_min is 0\.6 \(delivery-note\), registered 0\.8/);
});

test('one smoke call per paid selector, outside the sample, with its cost, and the cap they give', () => {
  const r = reg();
  assert.deepEqual(r.smoke.map((s) => s.selector), PAID);
  const sampled = new Set(r.sample.tasks.map((t) => t.id));
  for (const s of r.smoke) {
    assert.equal(s.outside_sample, true);
    assert.equal(sampled.has(s.item), false);
    assert.ok(s.cost_usd >= 0 && s.outcome === 'ok');
  }
  assert.equal(r.proposed_cap_usd, capFor(r));
  assert.ok(r.proposed_cap_usd > 0);
  assert.equal(r.marking_sheet_rows, r.sample.tasks.length);
  assert.ok(r.marking_sheet_rows > 0 && r.marking_sheet_rows <= 30);
  const r2 = reg();
  r2.smoke[0].item = r2.sample.tasks[0].id;
  refused(r2, /smoke: jev on .*, an item in the sample/);
  const r3 = reg();
  r3.smoke = r3.smoke.filter((s) => s.selector !== 'strong-model');
  refused(r3, /smoke: 0 calls of strong-model, not one/);
  const r4 = reg();
  r4.proposed_cap_usd += 1;
  refused(r4, /proposed_cap_usd is .*, the smoke calls give/);
});

test('the registration carries no lesson text: keys outside the schema are refused', () => {
  const r = reg();
  r.candidates.names = ['a-lesson'];
  refused(r, /candidates\.names: key outside the schema/);
  const r2 = reg();
  r2.limits.push('x'.repeat(301));
  refused(r2, /string of 301 characters/);
});

// A synthetic results file over the committed sample: each selector's picks per task, the same in every run.
const lessons = () => reg().candidates.sha256;
function results(picksFor, gold) {
  const r = reg();
  const ids = r.sample.tasks.map((t) => t.id);
  const runs = [];
  for (const s of SELECTORS) for (let n = 1; n <= RUNS; n += 1) {
    runs.push({ selector: s, run: n, items: ids.map((id, i) => ({ id, picked: picksFor(s, i, n), bytes: 100 * picksFor(s, i, n).length, latency_ms: 5, cost_usd: PAID.includes(s) ? 0.01 : 0, requests: PAID.includes(s) ? 1 : 0 })) });
  }
  return { schema: RESULTS_SCHEMA, registration_sha256: null, gold: Object.fromEntries(ids.map((id, i) => [id, gold(i)])), runs, resumes: 0, stops: [], discarded_requests: { jev: 0, 'strong-model': 0 }, inconclusive: false };
}
const L = lessons();
const gold = () => [L[0], L[1]];

test('the verdict applies the delivery note\'s rule and gives each of the three verdicts', () => {
  // A judge with every gold lesson, scope-only with half: the judge qualifies.
  const a = verdict(results((s) => (s === 'jev' ? [L[0], L[1], L[5]] : s === 'scope-only' ? [L[0]] : []), gold), reg());
  assert.deepEqual(a.errors, []);
  assert.equal(a.verdict, "qualifies for gate A's online arm");
  assert.equal(a.metrics.jev.recall_at_5, 1);
  assert.equal(a.metrics.jev.precision, 2 / 3);
  assert.equal(a.metrics['scope-only'].recall_at_5, 0.5);
  assert.equal(a.metrics.jev.agreement, 1);
  // Scope-only reaches the judge's recall: scope-only.
  const b = verdict(results((s) => (s === 'none' ? [] : [L[0], L[1]]), gold), reg());
  assert.equal(b.verdict, 'scope-only');
  // A judge at 0.5 and scope-only at nothing: neither.
  const c = verdict(results((s) => (s === 'jev' ? [L[0]] : []), gold), reg());
  assert.equal(c.verdict, 'neither');
  // The margin: a judge at 0.8 is not enough when scope-only is within 15 points.
  const m = { none: { recall_at_5: 0 }, 'scope-only': { recall_at_5: 0.7 }, jev: { recall_at_5: 0.8 }, 'strong-model': { recall_at_5: 0.5 } };
  assert.equal(decide(m), 'scope-only');
  m['scope-only'].recall_at_5 = 0.65;
  assert.equal(decide(m), VERDICTS[0]);
  assert.equal(THRESHOLDS.recall_at_5_min.value, 0.8);
  assert.equal(THRESHOLDS.judge_margin_over_scope.value, 0.15);
});

test('agreement across three runs is the mean pairwise overlap of the picks', () => {
  const v = verdict(results((s, i, n) => (s === 'strong-model' ? (n === 1 ? [L[0], L[1]] : [L[0]]) : []), gold), reg());
  // Runs: {0,1}, {0}, {0}: pairs 1/2, 1/2, 1 -> 2/3.
  assert.ok(Math.abs(v.metrics['strong-model'].agreement - 2 / 3) < 1e-9);
});

test('the verdict script prints only one of the three verdicts, and nothing for a file it refuses', () => {
  const d = scratch();
  const file = join(d, 'results.json');
  writeFileSync(file, JSON.stringify(results((s) => (s === 'strong-model' ? [L[0], L[1]] : []), gold)));
  const ok = spawnExited(process.execPath, [script, '--verdict', file, '--registration', regFile], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout, "qualifies for gate A's online arm\n");
  assert.ok(VERDICTS.includes(ok.stdout.trim()));
  const broken = [
    (r) => { r.inconclusive = true; },
    (r) => { r.runs = r.runs.filter((x) => !(x.selector === 'jev' && x.run === 3)); },
    (r) => { r.resumes = 2; },
    (r) => { delete r.gold[Object.keys(r.gold)[0]]; },
    (r) => { r.runs[0].items[0].picked = L.slice(0, 6); },
    (r) => { for (const k of Object.keys(r.gold)) r.gold[k] = []; },
  ];
  for (const breakIt of broken) {
    const r = results((s) => (s === 'strong-model' ? [L[0], L[1]] : []), gold);
    breakIt(r);
    writeFileSync(file, JSON.stringify(r));
    const out = spawnExited(process.execPath, [script, '--verdict', file, '--registration', regFile], { encoding: 'utf8' });
    assert.equal(out.status, 1);
    assert.equal(out.stdout, '', 'a refused results file prints no verdict');
  }
});

test('the run keeps one registered resume after a stop, and a second stop is inconclusive', async () => {
  const r = reg();
  const ls = L.map((sha) => ({ sha256: sha, bytes: 100, applies_paths: null, applies_kinds: null }));
  const tasks = new Map(r.sample.tasks.map((t) => [t.id, { id: t.id, kind: t.kind, writes: [] }]));
  const ok = { select: async () => ({ ranked: [L[0]], latency_ms: 1, cost_usd: 0.001, requests: 1 }) };
  const stopsAt = (n) => { let calls = 0; return { select: async () => { calls += 1; if (n.includes(calls)) throw new StopError('rate-limited', 3); return ok.select(); } }; };
  const pauses = [];
  const once = await runStudy({ reg: r, lessons: ls, tasks, selectors: { jev: stopsAt([5]), 'strong-model': ok }, pause: async (ms) => { pauses.push(ms); } });
  assert.equal(once.inconclusive, false);
  assert.equal(once.resumes, 1);
  assert.deepEqual(pauses, [10 * 60 * 1000]);
  assert.equal(once.discarded_requests.jev, 3, 'the stopped call\'s requests still count');
  assert.equal(once.runs.length, SELECTORS.length * RUNS);
  for (const run of once.runs) assert.equal(run.items.length, r.sample.tasks.length);
  const twice = await runStudy({ reg: r, lessons: ls, tasks, selectors: { jev: stopsAt([5, 40]), 'strong-model': ok }, pause: async () => {} });
  assert.equal(twice.inconclusive, true);
  assert.equal(twice.resumes, 1);
  assert.equal(twice.stops.length, 2);
});

test('picks stop at 5 lessons and 6 KB, skipping a lesson that would pass the byte cap', () => {
  const sizes = { a: 3000, b: 4000, c: 3000, d: 10, e: 10, f: 10, g: 10 };
  assert.deepEqual(capPicks(['a', 'b', 'c', 'd', 'e', 'f', 'g'], (id) => sizes[id]), { picked: ['a', 'c', 'd', 'e', 'f'], bytes: 6030 });
  assert.equal(CAPS.lessons, 5);
  assert.equal(CAPS.bytes, 6144);
});

test('scope-only matches a lesson\'s paths against the write set and its kinds against the task kind', () => {
  assert.equal(globsOverlap('tests/**', 'tests/x.test.mjs'), true);
  assert.equal(globsOverlap('ops/design_map_*.mjs', 'ops/design_map_jev.mjs'), true);
  assert.equal(globsOverlap('docs/research/**', 'docs/research/project-memory-outcome/**'), true);
  assert.equal(globsOverlap('lib/mirror-adapter.mjs', 'lib/**'), true);
  assert.equal(globsOverlap('lib/morse/**', 'ops/x.mjs'), false);
  const task = { kind: 'bugfix', writes: ['tests/a.test.mjs'] };
  assert.equal(scopeMatches({ applies_paths: ['tests/**'], applies_kinds: null }, task), true);
  assert.equal(scopeMatches({ applies_paths: ['tests/**'], applies_kinds: ['docs'] }, task), false, 'both must hold where set');
  assert.equal(scopeMatches({ applies_paths: null, applies_kinds: null }, task), false, 'a lesson with no scope is never scoped');
});

test('Jev goes through createJevReranker: one request a lesson, ranked by Noul, kept at the registered threshold', async () => {
  const sent = [];
  const transport = async (url, opts) => {
    const body = JSON.parse(opts.body);
    sent.push(body);
    const noul = body.state.candidate.startsWith('Needed') ? 0.9 : body.state.candidate.startsWith('Close') ? 0.49 : 0.1;
    return { status: 200, text: async () => JSON.stringify({ model: 'jev-1.14.0', answers: { relevant: { type: 'noul', noul } }, usage: { input_tokens: 100 } }), headers: { get: () => null } };
  };
  const jev = jevSelector({ project: {}, env: { HOME: scratch(), TYPESAFE_API_KEY: 'test-key' }, transport });
  const ls = [['Other', 'a'], ['Needed', 'b'], ['Close', 'c']].map(([name, h]) => ({ sha256: h.repeat(64), name, hook: `hook ${h}`, applies_paths: null, applies_kinds: null }));
  const out = await jev.select({ id: 'BF-AAAAAAAAAAAA', kind: 'bugfix', title: 'T', summary: 'S', writes: [] }, ls);
  assert.deepEqual(out.ranked, ['b'.repeat(64)]);
  assert.equal(out.requests, 3);
  assert.equal(out.input_tokens, 300);
  assert.deepEqual(Object.keys(sent[0].state), ['query', 'candidate']);
  assert.match(sent[0].state.candidate, /^Other\nhook a\n\nApplies to any task\.\n$/, 'Jev reads the name, hook and scope only');
});

test('the marking sheet has one row a task, and its marks read back as lesson hashes', () => {
  const ls = ['a', 'b', 'c'].map((h, i) => ({ sha256: h.repeat(64), name: `Lesson ${i}`, hook: `hook ${i}`, applies_paths: null, applies_kinds: null }));
  const tasks = [{ id: 'BF-AAAAAAAAAAAA', kind: 'bugfix', title: 'One' }, { id: 'T-BBBBBBBBBBBB', kind: 'docs', title: 'Two | with a pipe' }];
  const sheet = sheetOf({ tasks, lessons: ls, revision: 'f'.repeat(40) });
  assert.equal(sheetRows(sheet), 2);
  assert.deepEqual(goldOf(sheet, ls).errors, ['BF-AAAAAAAAAAAA: not marked', 'T-BBBBBBBBBBBB: not marked']);
  const marked = sheet.replace('| One |  |', '| One | L01, L03 |').replace('with a pipe |  |', 'with a pipe | none |');
  assert.deepEqual(goldOf(marked, ls), { gold: { 'BF-AAAAAAAAAAAA': ['a'.repeat(64), 'c'.repeat(64)], 'T-BBBBBBBBBBBB': [] }, rows: 2, errors: [] });
  assert.deepEqual(goldOf(sheet.replace('| One |  |', '| One | L09 |'), ls).errors[0], 'BF-AAAAAAAAAAAA: L09 is not a lesson code');
  assert.deepEqual(indexRows('- [A](a.md) - when x <!-- priority: high -->\n- [B](b.md) - when y'), [
    { name: 'A', file: 'a.md', hook: 'when x', priority: 'high' }, { name: 'B', file: 'b.md', hook: 'when y', priority: null },
  ]);
});

test('the note states the record\'s numbers and the verdicts the script can print', () => {
  const r = reg();
  for (const v of VERDICTS) assert.ok(note.includes(v), v);
  assert.ok(note.includes(`USD ${r.proposed_cap_usd.toFixed(2)}`), 'the proposed cap');
  for (const s of r.smoke) assert.ok(note.includes(String(s.cost_usd)), `${s.selector} smoke cost`);
  assert.ok(note.includes(`${r.request_ceiling.jev}`) && note.includes(`${r.request_ceiling['strong-model']}`), 'the request ceilings');
  assert.ok(note.includes(`${r.sample.population} tasks`), 'the population');
  assert.ok(note.includes(r.candidates.index_revision.slice(0, 8)), 'the index revision');
  assert.ok(note.includes(r.smoke[0].item), 'the smoke item');
  assert.match(note, /\.orbit\/studies\/project-memory-outcome\/selection-sheet\.md/, 'where the sheet lives');
  assert.ok(note.includes('createJevReranker'));
});
