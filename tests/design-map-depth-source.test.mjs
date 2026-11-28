import test from 'node:test';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { anchor, blocks, canonical, extractSection, headings, normalizeHeading, probeInventory, readPrivate, RULE, seeded, sha256, terms } from '../docs/research/design-map-depth/extract.mjs';
const source = readFileSync(new URL('./fixtures/design-map-depth/source.md', import.meta.url), 'utf8');
const card = { code: 'SYN-1', section: 'Retry boundaries', directive: 'Queue duplicate requests require stable identifiers and durable tokens.', rationale: '', check: '', anti_pattern: '' };
const citation = { chapter: 'Chapter 1 — Queue safety', section: 'Retry boundaries', lines: [900,901] };
test('heading normalization and minimal stemming are fixed', () => {
  assert.equal(normalizeHeading(' **1.2: Retry  Boundaries** '), 'retry boundaries');
  assert.equal(normalizeHeading('Chapter 4A — Straße'), 'strasse');
  assert.deepEqual(terms('the WITH requests request checking checked cats'), ['cat','checked','checking','request']);
  assert.equal(RULE.min_score, 0.35); assert.equal(RULE.min_terms, 4);
});
test('chapter preference resolves duplicate headings and ignores fenced heading', () => {
  const inventory = headings(source);
  assert.ok(!inventory.some(h => h.title.includes('False heading')));
  const result = anchor(source, card, citation);
  assert.equal(result.status, 'anchored'); assert.equal(result.score, 1);
  assert.deepEqual(result.window_range, [5,7]);
  assert.ok(result.text.includes('Preserve this entire fence.'));
  assert.ok(!result.text.includes('Restore the saved journal.'));
  assert.equal(canonical(result), canonical(anchor(source, card, citation)));
  assert.notDeepEqual(result.cited_lines, citation.lines);
});
test('unresolved chapters cannot license global matches; unresolved ties fail', () => {
  assert.equal(anchor(source, card, { chapter: 'Unknown' }).reason, 'missing-heading');
  assert.equal(anchor(source, { ...card, section: 'Absent' }, { chapter: 'Unknown' }).reason, 'missing-heading');
  const duplicate = '# Chapter 1: Queue safety\n\n## Retry boundaries\n\nqueue stable durable tokens\n\n## Retry boundaries\n\nqueue stable durable tokens';
  assert.equal(anchor(duplicate, { ...card, directive: 'queue stable durable tokens' }, citation).reason, 'ambiguous-heading');
});
test('threshold and minimum matching terms both apply; low overlap retains evidence', () => {
  const low = anchor(source, { ...card, directive: 'Queue duplicate tokens alphabet bread candle dolphin evening forest garden hotel island jungle kettle ladder marble novel orange pencil quiet river silver timber umbrella violet' }, citation);
  assert.equal(low.reason, 'low-overlap'); assert.ok(low.score < 0.35); assert.ok(low.window_range);
  const few = anchor(source, { ...card, directive: 'durable tokens stable' }, citation);
  assert.equal(few.score, 1); assert.equal(few.reason, 'low-overlap');
});
test('windows contain at most three consecutive blocks; equal scores choose earliest', () => {
  const text = '# Retry boundaries\n\nqueue stable\n\ndurable tokens\n\nnoise\n\nqueue stable durable tokens';
  const r = anchor(text, { ...card, directive: 'queue stable durable tokens' }, { chapter: '' });
  assert.deepEqual(r.window_range, [3,5]);
});
test('lists with blank lines, tables and fences are indivisible', () => {
  const b = blocks(source);
  assert.ok(b.some(x => x.type === 'list' && x.end - x.start === 2));
  assert.ok(b.some(x => x.type === 'table' && x.end - x.start === 2));
  assert.ok(b.some(x => x.type === 'fence' && x.end - x.start === 3));
});
test('oversize mandatory blocks fail without truncated text', () => {
  const text = '# Retry boundaries\n\n```\nqueue duplicate requests stable identifiers durable tokens\n' + 'z'.repeat(12001) + '\n```';
  const r = anchor(text, card, { chapter: '' });
  assert.equal(r.status, 'oversize'); assert.equal(r.text, null); assert.deepEqual(r.ranges, []);
});
test('cap fills nearest first, preceding first on ties, recording gaps', () => {
  const text = '# Window\n\n' + 'a'.repeat(5990) + '\n\ncenter words\n\n' + 'b'.repeat(5990) + '\n\nend';
  const r = extractSection(text, headings(text)[0], [5,5]);
  assert.ok(r.text.includes('a'.repeat(5990))); assert.ok(!r.text.includes('b'.repeat(5990)));
  assert.ok(r.ranges.length > 1); assert.ok([...r.text].length <= 12000);
});
test('probe headings include ineligible full sections without invented cards', () => {
  const rows = probeInventory('# Huge\n\n' + 'x'.repeat(12001) + '\n\n# Small\n\nhello', 's00');
  assert.equal(rows[0].eligible, false); assert.equal(rows[0].reason, 'oversize');
  assert.equal(rows[1].eligible, true); assert.ok(!('code' in rows[1]));
});
test('seeded order and canonical hashes are stable', () => {
  assert.equal(sha256(canonical({ b:2,a:1 })), sha256(canonical({ a:1,b:2 })));
  const xs = [{code:'c'},{code:'a'},{code:'b'}];
  assert.deepEqual(seeded(xs, 'fixture', 'sample'), seeded(xs.reverse(), 'fixture', 'sample'));
});
test('path traversal and symlinks fail before read', t => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'depth-')); t.after(() => rmSync(dir, { recursive:true, force:true }));
  mkdirSync(join(dir, 'data')); writeFileSync(join(dir,'data','ok'), 'safe'); symlinkSync(join(dir,'data'), join(dir,'link'));
  assert.equal(readPrivate(dir,'data/ok').toString(), 'safe');
  assert.throws(() => readPrivate(dir,'../outside')); assert.throws(() => readPrivate(dir,'link/ok'));
  assert.throws(() => readPrivate(join(dir,'link'),'ok')); assert.throws(() => readPrivate(dir,'/etc/passwd'));
});

import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { build, json, prepare, writeJSON, writePrivate } from '../docs/research/design-map-depth/library.mjs';
import { publicRecord, validateRecord, verifyPrivate, verifyPublic } from '../docs/research/design-map-depth/verify.mjs';
import { scanPayload, privacyCheck } from '../docs/research/design-map-depth/privacy.mjs';
import { outlineUpperBound, verifyStructureRepair, readInventory, PREFLIGHT_RULE, preparePreflight, evaluatePreflight, verifyPreflight, verifyPublicPreflight } from '../docs/research/design-map-depth/outline-preflight.mjs';
import { sealFiles } from '../docs/research/design-map-depth/library.mjs';
import { HEADING_RULE, normalizedTitle, aliasMethod, headingCoverage, characterCoverage, blockIntegrity } from '../docs/research/design-map-depth/heading-coverage.mjs';
import { verifyG1Public, verifyG1Checkpoint, g1Public, headingImplementation } from '../docs/research/design-map-depth/g1-checkpoint.mjs';
import { FIDELITY_RULE, applyFidelityEdits, verifyFidelityContent, verifyFidelityPatch } from '../docs/research/design-map-depth/fidelity-patches.mjs';
import { nativeHeadings, recordF1Checkpoint, verifyF1Checkpoint, verifyF1Public } from '../docs/research/design-map-depth/f1-checkpoint.mjs';

const located = (id, title, chapter_id = 'c1', position = 0) => ({ id, title, chapter_id, position,
  locator: { location: chapter_id, offset: position }, evidence_sha256: sha256(title) });
const coverageInput = (references, headings) => ({ complete_extraction: true, reference_method: 'epub-navigation', references, headings });
test('G1 freezes exclusions exactly, preserves all rows, and requires evidence for part dividers', () => {
  const refs = HEADING_RULE.exclusions.map(title => ({ title }));
  refs.push({ title: 'Part IV: Operations', own_body_characters: 0, body_evidence_sha256: sha256('') },
    { title: 'Part V: Design', own_body_characters: 2, body_evidence_sha256: sha256('xx') },
    { title: 'Part VI: Data', own_body_characters: 0 }, { title: 'Notes on retries', chapter_id: 'c1' });
  const r = headingCoverage(coverageInput(refs, [located('h1', 'Notes on retries')]));
  assert.equal(r.exclusions.length, HEADING_RULE.exclusions.length + 1);
  assert.equal(r.denominator, 3); assert.equal(r.matched, 1); assert.equal(r.passed, false);
  assert.ok(r.exclusions.every(x => x.title && x.reason && x.reference_sha256));
  assert.equal(HEADING_RULE.minimum, .95); assert.equal(HEADING_RULE.unchanged.character_minimum, .98);
  assert.equal(normalizedTitle('&#160;Acknowledgments'), 'acknowledgments');
  assert.equal(headingCoverage(coverageInput([{ title: 'About the author' }], [])).exclusions.length, 1);
});
test('G1 aliases strip numbering, record methods, and never cross chapter subtrees', () => {
  assert.equal(aliasMethod('Chapter IV. Queue safety', 'Queue safety').method, 'equal');
  assert.equal(aliasMethod('3.1 Retry policy', 'Retry policy and budgets').method, 'contains');
  assert.equal(aliasMethod('Queue safety with durable tokens', 'durable tokens with queue safety').method, 'token-jaccard');
  assert.equal(aliasMethod('a b c d', 'a b c d e').method, 'contains');
  assert.equal(aliasMethod('a b c d e', 'e d c b z'), null); // 4/6, below .80.
  assert.equal(aliasMethod('Chapter 1', 'Arbitrary body'), null);
  assert.equal(aliasMethod('cat', 'catalog'), null);
  const r = headingCoverage(coverageInput([{ title: 'Retry policy', chapter_id: 'c1' }], [located('h1', 'Retry policy', 'c2')]));
  assert.equal(r.matched, 0);
});
test('G1 one-to-one assignment cannot reuse a heading, including duplicate location aliases', () => {
  const refs = ['Queue safety', 'Safety'].map(title => ({ title, chapter_id: 'c1' }));
  const h = located('h1', 'Queue safety');
  assert.equal(headingCoverage(coverageInput(refs, [h])).matched, 1);
  assert.throws(() => headingCoverage(coverageInput(refs, [h, { ...h, id: 'h2' }])), /duplicate heading location/);
  const r = headingCoverage(coverageInput(refs, [h, located('h2', 'Queue safety budgets', 'c1', 1)]));
  assert.equal(r.matched, 2); assert.equal(new Set(r.mappings.map(x => x.heading_id)).size, 2);
});
test('G1 maximum matching preserves a constrained entry when another has a broad alias', () => {
  const refs = ['Safety', 'Queue safety'].map(title => ({ title, chapter_id: 'c1' }));
  const r = headingCoverage(coverageInput(refs, [located('h1', 'Queue safety'), located('h2', 'Safety budgets', 'c1', 1)]));
  assert.equal(r.matched, 2);
  assert.equal(r.mappings[1].heading_id, 'h1');
});
test('G1 fallback prefers printed contents, and empty references never count as 100%', () => {
  const base = { ...coverageInput([], [located('h1', 'Queue safety')]), reference_method: 'none', printed_contents_present: true,
    printed_references: [{ title: 'Queue safety', chapter_id: 'c1' }] };
  assert.equal(headingCoverage(base).method, 'printed-contents');
  assert.equal(headingCoverage(base).passed, true);
  assert.throws(() => headingCoverage({ ...base, printed_references: [] }), /printed contents require/);
  const empty = headingCoverage(coverageInput([], []));
  assert.equal(empty.coverage, null); assert.equal(empty.passed, false);
});
test('G1 chapter fallback assesses every independently inventoried chapter and monotonic order', () => {
  const chapters = [{ id: 'c1', start: 0, end: 9, evidence_sha256: sha256('one') },
    { id: 'c2', start: 10, end: 19, evidence_sha256: sha256('two') }];
  const base = { ...coverageInput([], [located('h1', 'One'), located('h2', 'Two', 'c2', 10)]),
    reference_method: 'none', printed_contents_present: false, chapters };
  const good = headingCoverage(base);
  assert.equal(good.assessed, true); assert.equal(good.method, 'chapter-structure'); assert.equal(good.passed, true);
  assert.equal(headingCoverage({ ...base, headings: base.headings.slice(0, 1) }).passed, false);
  assert.equal(headingCoverage({ ...base, headings: [...base.headings].reverse() }).passed, false);
  assert.throws(() => headingCoverage({ ...base, chapters: [] }), /chapter structure/);
});
test('G1 preserves 95% boundary and does not count excluded titles as successful matches', () => {
  const refs = Array.from({ length: 20 }, (_, i) => ({ title: `Topic ${i}`, chapter_id: `c${i}` }));
  const hs = refs.slice(0, 19).map((r, i) => located(`h${i}`, r.title, r.chapter_id, i));
  const r = headingCoverage(coverageInput([...refs, { title: 'Preface' }], hs));
  assert.equal(r.denominator, 20); assert.equal(r.coverage, .95); assert.equal(r.passed, true);
  assert.equal(headingCoverage(coverageInput(refs, hs.slice(0, 18))).passed, false);
});
test('character coverage counts positions once and refuses mutations, missing pages and reordered spans', () => {
  const text = 'ab 😀 cd';
  const full = { start: 0, end: [...text].length, text };
  assert.equal(characterCoverage(text, [full, full]).represented, 5);
  assert.equal(characterCoverage(text, [full]).passed, true);
  assert.equal(characterCoverage(text, [{ ...full, text: text + '!' }]).passed, false);
  assert.equal(characterCoverage(text, [full], false).passed, false);
  assert.throws(() => characterCoverage(text, [{ start: 4, end: 7, text: ' cd' }, full]), /reordered/);
});
test('block gate rejects missing code boundaries, lost whitespace, cell reordering and ambiguity', () => {
  const code = { id: 'b1', type: 'code', complete: true, payload: 'if (ready) {\n  run();\n}' };
  assert.equal(blockIntegrity([code], [code]).passed, true);
  assert.equal(blockIntegrity([code], [{ ...code, payload: code.payload.slice(0, -1) }]).passed, false);
  assert.equal(blockIntegrity([code], [{ ...code, payload: code.payload.replace('  ', ' ') }]).passed, false);
  assert.equal(blockIntegrity([{ ...code, ambiguity: 'original-render-and-extraction-disagree' }], [code]).passed, false);
  const table = { id: 'b2', type: 'table', complete: true, payload: 'A B', cells: [['A', 'B']] };
  assert.equal(blockIntegrity([table], [{ ...table, cells: [['B', 'A']] }]).passed, false);
});
test('G1 stop exports cannot claim completed gates, hide a source or leak private diagnostics', () => {
  const record = { schema_version: 2, artifact: 'canonical-g1-stop', version: HEADING_RULE.version,
    rule_sha256: sha256(canonical(HEADING_RULE)), freeze_sha256: sha256('freeze'), predecessor_sha256: sha256('prior'),
    verdict: 'stopped-faithfulness-preflight', heading_evaluation: 'not-run', failure_count: 1,
    section_index: 'not-built', probe_index: 'not-built', rates: Array.from({ length: 14 }, (_, i) => ({
      source_id_hash: sha256(String(i)), role: i < 10 ? 'study' : i < 13 ? 'probe' : 'reserve',
      heading: 'not-run', character: 'not-run', block: i === 7 ? 'failed-diagnostic' : 'not-run', size: 'not-run', packet: 'not-built' })) };
  assert.equal(verifyPublic(record).private_evidence, 'not checked');
  assert.throws(() => verifyG1Public({ ...record, title: 'private title' }), /invalid/);
  assert.throws(() => verifyG1Public({ ...record, heading_evaluation: 'passed' }), /invalid/);
  assert.throws(() => verifyG1Public({ ...record, rates: record.rates.slice(1) }), /arithmetic/);
  assert.throws(() => verifyG1Public({ ...record, rates: record.rates.map(r => ({ ...r, block: 'not-run' })) }), /arithmetic/);
  assert.throws(() => verifyG1Public({ ...record, rates: record.rates.map(r => ({ ...r, path: 'private' })) }), /invalid/);
});
function g1Fixture(t, withEpub = false) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'g1-checkpoint-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const payload = 'run() {\n  action();', original = payload + '\n}';
  for (const [folder, count] of [['previous', 13], ['reserve', 1]]) {
    const dir = join(root, folder); mkdirSync(dir, { mode: 0o700 }); const sources = [], files = ['manifest.json'];
    for (let i = 0; i < count; i++) {
      const id = 's' + String(folder === 'reserve' ? 14 : i + 1).padStart(2, '0');
      const s = { source_id: id, in_map: i < 10, original_path: `originals/${id}/original.pdf`,
        original_sha256: sha256('synthetic-original-' + id), converted_path: `converted/${id}/source.md`,
        supplied_original_path: '/private/synthetic-input/fixture.pdf', book: 'synthetic fixture',
        era: 'recent', publication_date: '2026', domains: ['testing'] };
      writePrivate(dir, s.original_path, 'synthetic-original-' + id);
      writePrivate(dir, s.converted_path, payload);
      writePrivate(dir, `converted/${id}/layout.txt`, payload + '\f');
      writePrivate(dir, `converted/${id}/structure.xml`, `<pdf2xml><page number="1"><text>${payload}</text></page><outline><item page="1">Absent heading</item></outline></pdf2xml>`);
      if (withEpub && id === 's09') {
        s.original_path = `originals/${id}/original.epub`;
        syntheticNativeEpub(join(dir, s.original_path));
        s.original_sha256 = sha256(readPrivate(dir, s.original_path));
      }
      files.push(s.original_path, s.converted_path, `converted/${id}/layout.txt`, `converted/${id}/structure.xml`); sources.push(s);
    }
    writeJSON(dir, 'manifest.json', { sources, baseline_sha: null, study_id: 'synthetic' });
    writeJSON(dir, 'source-freeze.json', { seal: sealFiles(dir, files) });
  }
  const target = join(root, 'active'); preparePreflight(target, join(root, 'previous'), join(root, 'reserve')); evaluatePreflight(target);
  const predecessor = sha256(readPrivate(target, 'preflight-result-freeze.json'));
  writeJSON(target, 'g1/rule.json', HEADING_RULE);
  writePrivate(target, 'g1/raster.png', 'synthetic raster fixture');
  const block = { id: 'diagnostic-block', type: 'code', complete: true, payload: original };
  const failure = { source_id: 's01', original_sha256: json(target, 'input-manifest.json').sources[0].original_sha256,
    location: '1', extracted_page_sha256: sha256(payload), start: 0, end: [...payload].length,
    original_payload: original, extracted_payload: payload, result: blockIntegrity([block], [{ ...block, payload }]),
    review: { actor: 'process:codex', status: 'diagnostic-not-supervisor-signoff', raster_path: 'g1/raster.png', raster_sha256: sha256('synthetic raster fixture') } };
  writeJSON(target, 'g1/block-failure.json', failure);
  writeJSON(target, 'g1/freeze.json', { predecessor_sha256: predecessor, rule_sha256: sha256(canonical(HEADING_RULE)),
    implementation_sha256: headingImplementation(), seal: sealFiles(target, ['g1/rule.json', 'g1/raster.png', 'g1/block-failure.json']) });
  const record = g1Public(target);
  return { target, predecessor, failure, record };
}
test('G1 stopped checkpoint replays originals and block evidence, rejects tampering, and cannot pass feasibility', t => {
  const { target, predecessor, failure, record } = g1Fixture(t);
  assert.equal(verifyG1Checkpoint(target, { checkpoint: true, record }).verdict, 'checkpoint-verified-not-complete');
  assert.equal(sha256(readPrivate(target, 'preflight-result-freeze.json')), predecessor);
  assert.throws(() => verifyG1Checkpoint(target), /failed block fidelity/);
  assert.throws(() => verifyG1Checkpoint(target, { checkpoint: true, feasibility: true }), /failed block fidelity/);
  assert.throws(() => verifyG1Checkpoint(target, { checkpoint: true, record: { ...record, freeze_sha256: sha256('changed') } }), /public\/private mismatch/);
  writeFileSync(join(target, 'g1/block-failure.json'), canonical({ ...failure, extracted_payload: failure.original_payload }));
  assert.throws(() => verifyG1Checkpoint(target, { checkpoint: true }), /sealed bytes changed/);
});

test('v5 outline preflight is a generous necessary condition, never a layer-1 pass', () => {
  const inventory={complete_extraction:true,kind:'pdf-outline',location_count:1,
    references:[{title:'1.2 Queue safety',location:'1'},{title:'Retry policy',location:'1'}],
    locations:{'1':['1.2 Queue\n safety is discussed in prose.', 'Retry\npolicy']}};
  const r=outlineUpperBound(inventory);
  assert.equal(r.possible,2); assert.equal(r.verdict,'not-disproven');
  assert.equal(r.upper_bound,1);assert.equal(PREFLIGHT_RULE.minimum,0.95);
  const numbered={...inventory,references:[{title:'Chapter 1',location:'1'},{title:'99',location:'1'}]};
  assert.equal(outlineUpperBound(numbered).denominator,2);
  assert.equal(outlineUpperBound(numbered).possible,0);
  inventory.references=[];
  assert.equal(outlineUpperBound(inventory).verdict,'unassessed');
  assert.equal(outlineUpperBound(inventory).upper_bound,null);
});
test('v5 freezes punctuation and content: structure-only edits cannot cure absent labels', () => {
  const references=Array.from({length:47},(_,i)=>({title:i<44?`Heading ${i}`:`Absent ${i}`,location:'1'}));
  const locations={'1':[Array.from({length:44},(_,i)=>`Heading ${i}`).join('\n')]};
  const r=outlineUpperBound({complete_extraction:true,references,locations,location_count:1});
  assert.equal(r.possible,44);assert.equal(r.verdict,'cannot-pass-heading-gate');
  for(const [label,text] of [["Don't retry",'Don’t retry'],['Reflections','Re ections'],['Methods','Method']]) {
    assert.equal(outlineUpperBound({complete_extraction:true,references:[{title:label,location:'1'}],
      locations:{'1':[text]},location_count:1}).possible,0);
  }
});
test('v5 outline preflight rejects missing pages and invalid targets', () => {
  const input={complete_extraction:true,references:[{title:'Heading',location:'2'}],locations:{'1':['Heading']},location_count:1};
  assert.throws(()=>outlineUpperBound(input),/reference/);
  assert.throws(()=>outlineUpperBound({...input,complete_extraction:false}),/incomplete/);
  assert.throws(()=>outlineUpperBound({...input,location_count:2}),/incomplete/);
});
test('v5 limited repair verifier permits markup but refuses prose, punctuation and literal changes', () => {
  assert.equal(verifyStructureRepair('Queue safety\n\nRetry safely.','## Queue safety\n\n- Retry safely.').verdict,'content-preserved');
  assert.throws(()=>verifyStructureRepair('Retry safely.','Retry carefully.'),/content/);
  assert.throws(()=>verifyStructureRepair('Retry safely.','Retry safely!'),/content/);
  assert.throws(()=>verifyStructureRepair('```\n  retry()\n```','```\n retry()\n```'),/code whitespace/);
  assert.throws(()=>verifyStructureRepair('    retry()','     retry()'),/code whitespace/);
  assert.throws(()=>verifyStructureRepair('| a | b |','| a |'),/content/);
  assert.throws(()=>verifyStructureRepair('| a | b |','|  a | b |'),/cell-map/);
  assert.throws(()=>verifyStructureRepair('```\nretry()','```\nretry()'),/unclosed/);
  assert.throws(()=>verifyStructureRepair('# Retry\nThen stop.','# Stop\nThen retry.'),/content/);
});
test('v5 PDF inventory retains unmatched outline labels without inserting source wording', t => {
  const root=mkdtempSync(join(realpathSync(tmpdir()),'outline-inventory-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  writePrivate(root,'layout.txt','Method calls\nKeep text.\f');
  writePrivate(root,'structure.xml','<pdf2xml><page number="1"><text>Method calls</text><text>Keep text.</text></page><outline><item page="1">Methods calls</item></outline></pdf2xml>');
  const source={format:'pdf',layout_path:'layout.txt',xml_path:'structure.xml'};
  const inventory=readInventory(root,source);
  assert.equal(inventory.references[0].title,'Methods calls');
  assert.equal(inventory.locations['1'][0],'Method calls\nKeep text.');
  assert.equal(outlineUpperBound(inventory).possible,0);
  writeFileSync(join(root,'structure.xml'),'<pdf2xml><page number="2"/></pdf2xml>');
  assert.throws(()=>readInventory(root,source));
  assert.throws(()=>readInventory(root,{...source,layout_path:'../escape'}));
});
test('v5 preflight freezes, applies one reserve, replays, rejects tampering and cannot certify completion', t => {
  const root=mkdtempSync(join(realpathSync(tmpdir()),'outline-freeze-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const [name,id] of [['previous','s01'],['reserve','s02']]) {
    const dir=join(root,name);mkdirSync(dir,{mode:0o700});
    writePrivate(dir,'original.pdf','synthetic-original');
    writePrivate(dir,'converted/source.md','Method calls');
    writePrivate(dir,'converted/layout.txt','Method calls\f');
    writePrivate(dir,'converted/structure.xml','<pdf2xml><page number="1"><text>Method calls</text></page><outline><item page="1">Methods calls</item></outline></pdf2xml>');
    const s={source_id:id,in_map:true,original_path:'original.pdf',original_sha256:sha256('synthetic-original'),converted_path:'converted/source.md',
      supplied_original_path:'/private/synthetic-input/fixture.pdf',book:'synthetic fixture',era:'recent',publication_date:'2026',domains:['testing']};
    writeJSON(dir,'manifest.json',{sources:[s],baseline_sha:null,study_id:'synthetic'});
    writeJSON(dir,'source-freeze.json',{seal:sealFiles(dir,['manifest.json','original.pdf','converted/source.md','converted/layout.txt','converted/structure.xml'])});
  }
  const target=join(root,'active');
  assert.equal(preparePreflight(target,join(root,'previous'),join(root,'reserve')).verdict,'inputs-frozen-not-evaluated');
  assert.throws(()=>preparePreflight(target,join(root,'previous'),join(root,'reserve')),/fresh/);
  const record=evaluatePreflight(target);
  validateRecord(record,'preflight_public');
  assert.equal(record.substitution_attempts,1);assert.equal(record.remaining_disproven_study_sources,1);
  assert.equal(verifyPublicPreflight(record).private_evidence,'not checked');
  assert.equal(verifyPreflight(target,{checkpoint:true,record}).verdict,'checkpoint-verified-not-complete');
  assert.equal(verifyPrivate(target,{checkpoint:true,record}).verdict,'checkpoint-verified-not-complete');
  assert.throws(()=>verifyPreflight(target),/incomplete/);
  assert.throws(()=>verifyPreflight(target,{checkpoint:true,feasibility:true}),/incomplete/);
  assert.throws(()=>verifyPublicPreflight({...record,title:'private'}),/public preflight/);
  assert.throws(()=>verifyPublicPreflight({...record,substitution_attempts:2}),/public preflight/);
  assert.throws(()=>verifyPublicPreflight({...record,remaining_disproven_study_sources:0}),/arithmetic/);
  assert.equal(privacyCheck(target,['synthetic fixture']).passed,false);
  writeFileSync(join(target,'converted/s01/layout.txt'),'changed');
  assert.throws(()=>verifyPreflight(target,{checkpoint:true}),/sealed bytes changed|inventory drift/);
});
test('v5 EPUB inventory reads navigation and rejects archive traversal and symlinks', t => {
  const root=mkdtempSync(join(realpathSync(tmpdir()),'outline-epub-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const original=join(root,'original.epub');
  const script=`import sys,zipfile
with zipfile.ZipFile(sys.argv[1],'w') as z:
 z.writestr('META-INF/container.xml','<container xmlns="urn:fixture"><rootfile full-path="book.opf"/></container>')
 z.writestr('book.opf','<package xmlns="urn:fixture"><manifest><item id="c" href="chapter.xhtml"/><item id="nav" href="nav.xhtml" properties="nav"/></manifest><spine><itemref idref="c"/></spine></package>')
 z.writestr('chapter.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><body><h1 id="h">Queue safety</h1><p>Keep all payload.</p></body></html>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><a href="chapter.xhtml#h">Queue safety</a></nav></body></html>')
 if len(sys.argv)>2: z.writestr('../outside','escape')`;
  assert.equal(spawnExited('python3',['-I','-c',script,original]).status,0);
  const source={format:'epub',original_path:'original.epub'};
  const inventory=readInventory(root,source);
  assert.equal(inventory.kind,'epub-navigation');assert.equal(inventory.references[0].fragment,'h');
  assert.equal(outlineUpperBound(inventory).verdict,'not-disproven');
  assert.ok(inventory.locations['chapter.xhtml'][0].includes('Keep all payload.'));
  assert.equal(spawnExited('python3',['-I','-c',script.replace('chapter.xhtml#h','absent.xhtml#h'),original]).status,0);
  const missing=readInventory(root,source);
  assert.deepEqual(missing.unresolved_targets,['absent.xhtml']);
  assert.equal(outlineUpperBound(missing).denominator,1);
  assert.equal(outlineUpperBound(missing).rows[0].reason,'navigation-target-unresolved');
  symlinkSync(original,join(root,'linked.epub'));
  assert.throws(()=>readInventory(root,{...source,original_path:'linked.epub'}));
  assert.equal(spawnExited('python3',['-I','-c',script,original,'escape']).status,0);
  assert.throws(()=>readInventory(root,source));
});
function studyFixture(t) {
  const root=mkdtempSync(join(realpathSync(tmpdir()),'depth-study-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const study=join(root,'study'), map=join(root,'live');mkdirSync(study,{mode:0o700});mkdirSync(map,{mode:0o700});
  const converted='# Chapter 1: Queue safety\n\n## Retry boundaries\n\nQueue duplicate requests require stable identifiers and durable tokens.\n';
  writePrivate(study,'originals/s00/original.txt',converted);writePrivate(study,'converted/s00/source.txt',converted);
  const manifest={schema_version:1,study_id:'synthetic-seed',baseline_sha:null,status:'checkpoint',swaps:[],sources:[{
    source_id:'s00',original_path:'originals/s00/original.txt',supplied_original_path:'/private/fixture-input/copper-orchard-notes.epub',original_sha256:sha256(converted),
    converted_path:'converted/s00/source.txt',converted_sha256:sha256(converted),prefix:'SYN',book:'synthetic-book',in_map:true,
    converter:{name:'fixture',version:'1',arguments:[]},edition:null,publication_date:null,date_evidence:null,earliest_procedure_date:null,era:null,domains:[],conversion_review:'pending',generated:{by:'fixture',at:'2026-01-01'},verified:[]}]};
  writeJSON(study,'manifest.json',manifest);
  const cited={...citation,book:'synthetic-book',file:'original.txt'};
  const entries=[{...card,title:'Example concept',path:'entries/sample.md',citations:[cited]},
    {...card,code:'SYN-2',title:'Another example',section:'Absent',directive:'copper forest ocean mountain',path:'entries/missing.md',citations:[cited]}];
  writeJSON(map,'index.json',entries);for(const e of entries)writePrivate(map,e.path,'# '+e.title+'\n');
  const vector=Buffer.alloc(8);vector.writeFloatLE(1,0);vector.writeFloatLE(2,4);
  writePrivate(map,'index-vectors.f32',vector);writeJSON(map,'index-embeddings.json',{version:2,hash:'0'.repeat(64),model:'synthetic',command_hash:'0'.repeat(64),dimension:1,codes:entries.map(e=>e.code),query_prefix:'query: ',passage_prefix:'passage: ',byte_length:8,checksum:sha256(vector)});
  return {study,map};
}
test('freeze, extract, snapshot and verifier replay; incomplete runs never pass strict verification', t=>{
  const {study,map}=studyFixture(t);
  assert.equal(prepare(study,map).candidates,2);assert.throws(()=>prepare(study,map),/frozen/);
  const result=build(study);assert.equal(result.anchored,1);assert.equal(result.rates[0].candidates,2);assert.equal(result.rates[0].rate,0.5);
  assert.equal(verifyPrivate(study,{checkpoint:true}).verdict,'checkpoint-verified-not-complete');
  assert.throws(()=>verifyPrivate(study),/80%/);assert.throws(()=>verifyPrivate(study,{checkpoint:true,feasibility:true}),/80%/);
  const pub=publicRecord(study);assert.equal(verifyPublic(pub).private_evidence,'not checked');
  assert.throws(()=>verifyPublic({...pub,title:'private title'}),/unknown field/);
  assert.throws(()=>verifyPublic({...pub,rates:[{...pub.rates[0],anchored:2}]}),/arithmetic/);
  assert.throws(()=>verifyPublic({...pub,verdict:'invented'}),/enum/);
  const anchored=json(study,'map/index.json');assert.equal(anchored.length,1);assert.equal(anchored[0].code,'SYN-1');
  assert.throws(()=>build(study),/exists/);
  writeFileSync(join(study,'converted/s00/source.txt'),'changed');assert.throws(()=>verifyPrivate(study,{checkpoint:true}),/changed/);
});
test('all citations must resolve; a secondary missing source remains in the denominator', t=>{
  const {study,map}=studyFixture(t), entries=json(map,'index.json');
  entries[0].citations.push({...entries[0].citations[0],book:'outside'});
  writeFileSync(join(map,'index.json'),canonical(entries));prepare(study,map);const r=build(study);
  assert.equal(r.anchored,0);assert.equal(r.rates[0].reason_counts['source-outside-library'],1);
});
test('12-word source matches and private identifiers fail without echoing text', ()=>{
  const text='albatross birch cedar dogwood elm fir gingko hazel iris juniper kelp larch';
  assert.equal(scanPayload(text,[text]).passed,false);
  assert.equal(scanPayload(text.split(' ').slice(0,11).join(' '),[text]).passed,true);
  assert.equal(scanPayload('hidden card token',[],['hidden-card-token']).identifier_hits,1);
  assert.equal(scanPayload('aggregate counts', [text]).passed,true);
});
test('schema rejects missing required rows and unknown status', ()=>{
  assert.throws(()=>validateRecord({},'anchor'),/required/);
  assert.throws(()=>validateRecord({...anchor(source,card,citation),status:'guessed'},'anchor'));
});
test('CLI rejects unsupported stages and absent inputs with no private path output', t=>{
  const {study}=studyFixture(t);
  for(const unit of ['S6','S5','S4','S3','S2']) {
    const r=spawnExited(process.execPath,['docs/research/design-map-depth/verify.mjs','--private',study,'--unit',unit],{encoding:'utf8',env:withoutOrbitEnv()});
    assert.equal(r.status,1);assert.match(r.stderr,unit==='S6'?/only S1\/S2\/S3\/S4 and S5 authoring checkpoints implemented/:/missing, invalid or changed private evidence/);assert.ok(!r.stderr.includes(study));
  }
});
test('the score boundary is inclusive without relaxing the four-term minimum', ()=>{
  const twenty='amber birch cedar delta ember flame green hazel ivory joker kayak lemon maple noble ocean pearl quiet river stone tiger';
  const c={...card,directive:twenty};
  const seven='# Retry boundaries\n\namber birch cedar delta ember flame green';
  assert.equal(anchor(seven,c,{chapter:''}).score,0.35);
  assert.equal(anchor(seven,c,{chapter:''}).status,'anchored');
  assert.equal(anchor(seven.replace(' green',''),c,{chapter:''}).reason,'low-overlap');
});
test('legacy null candidate_frame is retained without allowing an unsealed inline frame', t=>{
  const {study}=studyFixture(t), m=json(study,'manifest.json');
  validateRecord({...m,candidate_frame:null},'manifest');
  assert.throws(()=>validateRecord({...m,candidate_frame:[]},'manifest'),/null/);
});

test('privacy identifiers include a private filename even without its parent path', t=>{
  const {study,map}=studyFixture(t);prepare(study,map);
  assert.equal(privacyCheck(study,['copper-orchard-notes.epub']).passed,false);
  assert.equal(privacyCheck(study,['copper orchard notes']).passed,false);
});

const conversionModule = new URL('../docs/research/design-map-depth/convert.py', import.meta.url).pathname;
function convertFixture(mode, payload) {
  const script = `import json,runpy,sys
m=runpy.run_path(sys.argv[1]);p=json.load(sys.stdin)
r=m['xhtml_markdown'](p) if sys.argv[2]=='epub' else m['pdf_markdown'](p['text'],p['xml'])
print(json.dumps(r))`;
  const result=spawnExited('python3',['-I','-c',script,conversionModule,mode],{input:JSON.stringify(payload),encoding:'utf8',env:withoutOrbitEnv()});
  assert.equal(result.status,0,result.stderr);return JSON.parse(result.stdout);
}
test('EPUB XHTML preserves six heading levels, lists, tables and fenced code bytes', () => {
  const html=readFileSync(new URL('./fixtures/design-map-depth/chapter.xhtml',import.meta.url),'utf8');
  const text=convertFixture('epub',html);
  assert.deepEqual(headings(text).map(h=>h.level),[1,2,3,4,5,6]);
  assert.ok(text.includes('- stable tokens'));assert.ok(text.includes('1. persist first'));
  assert.ok(text.includes('| State | Action |'));assert.ok(text.includes('| --- | --- |'));
  assert.ok(text.includes('    send()\n\n    wait()'));assert.ok(text.includes('`token`'));
  assert.ok(!text.includes('discard this'));assert.equal(convertFixture('epub',html),text);
  assert.deepEqual(blocks(text).filter(b=>['list','table','fence'].includes(b.type)).map(b=>b.type),['list','table','fence']);
});
test('PDF outline takes precedence and inserts hierarchy at matched page titles or page start', () => {
  const xml=readFileSync(new URL('./fixtures/design-map-depth/outline.xml',import.meta.url),'utf8');
  const [text,report]=convertFixture('pdf',{text:'Front matter\fQueue safety\nbody\nRetry boundaries\nqueue stable durable tokens\fUnmatched title page\nbody',xml});
  assert.equal(report.method,'pdf-outline');
  assert.deepEqual(report.headings.map(h=>h.match_method),['target-page-title','target-page-title','page-start']);
  assert.deepEqual(headings(text).map(h=>[h.level,h.title]),[[1,'Queue safety'],[2,'Retry boundaries'],[1,'Recovery']]);
  assert.ok(text.indexOf('Front matter') < text.indexOf('# Queue safety'));
  assert.ok(text.indexOf('# Recovery') < text.indexOf('Unmatched title page'));
});
test('PDF font fallback freezes modal body size, inclusive 1.2 ratio and bold hierarchy', () => {
  const xml=readFileSync(new URL('./fixtures/design-map-depth/fonts.xml',import.meta.url),'utf8');
  const [text,report]=convertFixture('pdf',{text:'Queue safety\nRetry boundaries\nToo small\nSentence.\nregular body words repeated many times',xml});
  assert.equal(report.method,'pdf-font-fallback');
  assert.deepEqual(headings(text).map(h=>[h.level,h.title]),[[1,'Queue safety'],[2,'Retry boundaries']]);
  assert.ok(report.headings.every(h=>h.body_size===10));
});
test('chapter-scoped matching wins even when another chapter has a higher score', () => {
  const text='# Chapter 1: Queue safety\n\n## Retry boundaries\n\nqueue stable durable tokens\n\n# Chapter 2: Elsewhere\n\n## Retry boundaries\n\nqueue stable durable tokens network worker';
  const r=anchor(text,{...card,directive:'queue stable durable tokens network worker'},citation);
  assert.equal(r.status,'anchored');assert.equal(r.score,4/6);assert.equal(r.heading_path[0],'Chapter 1: Queue safety');
});
test('ambiguous headings resolve by highest window score, retaining thresholds', () => {
  const text='# Chapter 1: Queue safety\n\n## Retry boundaries\n\ncopper forest\n\n## Retry boundaries\n\nqueue stable durable tokens';
  const r=anchor(text,{...card,directive:'queue stable durable tokens'},citation);
  assert.equal(r.status,'anchored');assert.equal(r.match_method,'ambiguous-resolved-by-window');assert.deepEqual(r.window_range,[9,9]);
  const low=anchor(text,{...card,directive:'queue copper'},citation);
  assert.equal(low.reason,'ambiguous-heading');
});
test('chapter-only search uses the best chapter window and its lowest enclosing heading', () => {
  const text='# Chapter 1: Queue safety\n\n## Unrelated\n\nnoise\n\n## Durable effects\n\nqueue stable durable tokens\n\n# Chapter 2: Elsewhere\n\nqueue stable durable tokens';
  for(const section of ['Queue safety','Absent legacy subsection']) {
    const r=anchor(text,{...card,section,directive:'queue stable durable tokens'},citation);
    assert.equal(r.status,'anchored');assert.equal(r.match_method,'chapter-window');
    // Earliest equal-scoring windows still win: the window may span siblings.
    assert.deepEqual(r.window_range,[5,9]);assert.equal(r.heading_path.at(-1),'Chapter 1: Queue safety');
  }
  const r=anchor(text,{...card,section:'Queue safety',directive:'queue stable durable tokens'},citation,
    headings(text));
  assert.ok(!r.text.includes('Chapter 2'));
  const leaf=anchor(text.replace('noise\n\n',''),{...card,section:'Queue safety',directive:'queue stable durable tokens'},citation);
  assert.equal(leaf.heading_path.at(-1),'Durable effects');
});
test('A1 preserves the previous frozen frame bytes and refuses changed cohorts', t=>{
  const {study,map}=studyFixture(t);prepare(study,map);build(study);
  const next=join(study,'attempt-2');mkdirSync(next,{mode:0o700});
  const manifest=json(study,'manifest.json');
  writeJSON(next,'manifest.json',manifest);
  for(const s of manifest.sources) for(const p of [s.original_path,s.converted_path]) writePrivate(next,p,readPrivate(study,p));
  prepare(next,join(study,'input-map'),{previous:study});
  assert.ok(readPrivate(study,'candidate-frame.json').equals(readPrivate(next,'candidate-frame.json')));
  assert.deepEqual(json(study,'population.json'),json(next,'population.json'));
  assert.equal(json(next,'attempt-origin.json').previous_frame_sha256,sha256(readPrivate(study,'candidate-frame.json')));
  assert.equal(build(next).anchored,1);assert.equal(verifyPrivate(next,{checkpoint:true}).anchored,1);
  const refused=join(study,'changed-cohort');mkdirSync(refused,{mode:0o700});
  writeJSON(refused,'manifest.json',{...manifest,sources:manifest.sources.map(s=>({...s,source_id:'other'}))});
  assert.throws(()=>prepare(refused,join(study,'input-map'),{previous:study}),/changed source frame/);
});
test('converter CLI copies EPUB before conversion and refuses existing output or archive escape', t=>{
  const dir=mkdtempSync(join(realpathSync(tmpdir()),'depth-convert-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const original=join(dir,'input.epub'),dest=join(dir,'converted');
  const script=`import sys,zipfile
with zipfile.ZipFile(sys.argv[1],'w') as z:
 z.writestr('META-INF/container.xml','<container><rootfile full-path="book.opf"/></container>')
 z.writestr('book.opf','<package xmlns="urn:fixture"><manifest><item id="c" href="chapter.xhtml"/></manifest><spine><itemref idref="c"/></spine></package>')
 z.writestr('chapter.xhtml','<h1>Queue safety</h1><p>durable tokens</p>')`;
  assert.equal(spawnExited('python3',['-I','-c',script,original],{env:withoutOrbitEnv()}).status,0);
  const args=['-I',conversionModule,original,dest];
  assert.equal(spawnExited('python3',args,{env:withoutOrbitEnv()}).status,0);
  assert.ok(readFileSync(original).equals(readFileSync(join(dest,'original.epub'))));
  assert.ok(readFileSync(join(dest,'source.md'),'utf8').includes('# Queue safety'));
  assert.equal(spawnExited('python3',args,{env:withoutOrbitEnv()}).status,1);
  const unsafe=`import runpy,sys
m=runpy.run_path(sys.argv[1]);m['epub_markdown'](sys.argv[2])`;
  const corrupt=script.replace('chapter.xhtml','../escape.xhtml');
  assert.equal(spawnExited('python3',['-I','-c',corrupt,original],{env:withoutOrbitEnv()}).status,0);
  assert.notEqual(spawnExited('python3',['-I','-c',unsafe,conversionModule,original],{env:withoutOrbitEnv()}).status,0);
});

function syntheticNativeEpub(path, outsideSpine = false) {
  const script = `import os,sys,zipfile
os.umask(0o077)
with zipfile.ZipFile(sys.argv[1],'w') as z:
 z.writestr('META-INF/container.xml','<container xmlns="urn:fixture"><rootfile full-path="book.opf"/></container>')
 z.writestr('book.opf','<package xmlns="urn:fixture"><manifest><item id="c" href="chapter.xhtml"/><item id="nav" href="nav.xhtml" properties="nav"/></manifest><spine><itemref idref="c"/></spine></package>')
 z.writestr('chapter.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><body><h1 class="chapter-title"><span>Chapter 1</span><br/><span>Queue safety</span></h1><h2>Dur<em>able</em> tokens</h2><p>Keep the payload.</p><img src="diagram.png" alt="Synthetic queue diagram"/></body></html>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><a href="chapter.xhtml">1. Queue safety</a><a href="chapter.xhtml">Durable tokens</a><a href="absent.xhtml">Missing original heading</a><a href="title.xhtml">Title Page</a></nav></body></html>')
 if sys.argv[2]=='yes': z.writestr('absent.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Missing original heading</h1></body></html>')`;
  const result = spawnExited('python3', ['-I', '-c', script, path, outsideSpine ? 'yes' : 'no'], { env: withoutOrbitEnv(), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
}
function fidelityFixture(before = 'run() {\n  action();', after = before + '\n}') {
  return { source: 's01', section: 'page:1', block: 'b01', type: 'code',
    before_sha256: sha256(before), after_sha256: sha256(after),
    characters: [{ offset: [...before].length, remove: '', insert: '\n}' }] };
}
test('F1 evidenced restore passes and the restored block is complete', () => {
  const before = 'run() {\n  action();', after = before + '\n}', patch = fidelityFixture();
  const evidence = { method: 'second-extractor', locator: 'page:1/block:1', text: after };
  assert.equal(applyFidelityEdits(before, patch.characters), after);
  assert.equal(verifyFidelityContent(before, after, patch, evidence).inserted_non_whitespace, 1);
  const block = { id: 'b01', type: 'code', complete: true, payload: evidence.text };
  assert.equal(blockIntegrity([block], [{ ...block, payload: before }]).passed, false);
  assert.equal(blockIntegrity([block], [{ ...block, payload: after }]).passed, true);
});
test('F1 unevidenced restores, rewording, prose changes and unrecorded edits are refused', () => {
  const before = 'run() {\n  action();', after = before + '\n}', patch = fidelityFixture();
  assert.throws(() => verifyFidelityContent(before, after, patch, null), /lacks original evidence/);
  assert.throws(() => verifyFidelityContent(before, after, patch, { method: 'epub-xhtml', locator: 'code:1', text: before }), /lacks original evidence/);
  assert.throws(() => applyFidelityEdits('run()', [{ offset: 0, remove: 'run', insert: 'stop' }]), /rewording/);
  assert.throws(() => applyFidelityEdits(before, [{ offset: 0, remove: ' ', insert: 'new' }]), /rewording/);
  assert.throws(() => verifyFidelityContent(before, after, { ...patch, type: 'prose' }, {}), /identity/);
  assert.throws(() => verifyFidelityContent(before, after + ';', { ...patch, after_sha256: sha256(after + ';') }, {}), /unrecorded/);
  assert.throws(() => verifyFidelityContent(before, after, patch, { method: 'rendered-page', locator: 'page:1', text: after }), /described review/);
});
test('F1 whitespace fixes require exact evidence and offsets count Unicode code points', () => {
  const before = '💡\tcall()', after = '💡  call()';
  const patch = { ...fidelityFixture(before, after), characters: [{ offset: 1, remove: '\t', insert: '  ' }] };
  assert.equal(verifyFidelityContent(before, after, patch, { method: 'epub-xhtml', locator: 'code:1', text: after }).verdict, 'evidenced-fidelity-patch');
  assert.throws(() => verifyFidelityContent(before, after, patch, { method: 'epub-xhtml', locator: 'code:1', text: '💡 call()' }), /exact evidence/);
  const insert = { ...fidelityFixture('run()', 'run(  )'), characters: [{ offset: 4, remove: '', insert: '  ' }] };
  assert.throws(() => verifyFidelityContent('run()', 'run(  )', insert, { method: 'epub-xhtml', locator: 'code:1', text: 'run()' }), /exact evidence/);
  assert.throws(() => applyFidelityEdits(before, [{ offset: 2, remove: '\t', insert: '  ' }]), /location mismatch/);
});
test('native G1 reads real headings, BR and inline emphasis; missing navigation stays unmatched', t => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'native-headings-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  syntheticNativeEpub(join(root, 'original.epub'));
  const input = nativeHeadings(root, { format: 'epub', original_path: 'original.epub' });
  assert.deepEqual(input.headings.map(h => h.title), ['Chapter 1 Queue safety', 'Durable tokens']);
  assert.equal(input.headings[0].chapter_id, 'ch01');
  const result = headingCoverage(input);
  assert.equal(result.denominator, 3); assert.equal(result.matched, 2); assert.equal(result.passed, false);
  assert.equal(result.exclusions.length, 1); assert.equal(result.unmatched[0].chapter_id, null);
  assert.ok(input.missing_archive_targets.includes('absent.xhtml'));
  syntheticNativeEpub(join(root, 'outside-spine.epub'), true);
  const outside = nativeHeadings(root, { format: 'epub', original_path: 'outside-spine.epub' });
  assert.ok(outside.unresolved_targets.includes('absent.xhtml'));
  assert.ok(!outside.missing_archive_targets.includes('absent.xhtml'), 'a non-spine member is not a missing original');
  symlinkSync(join(root, 'original.epub'), join(root, 'link.epub'));
  assert.throws(() => nativeHeadings(root, { format: 'epub', original_path: 'link.epub' }));
});
test('F1 checkpoint preserves predecessors, replays patch/evidence, and refuses completion and tampering', t => {
  const { target } = g1Fixture(t, true);
  const predecessor = readPrivate(target, 'g1/freeze.json');
  const before = 'run() {\n  action();', after = before + '\n}';
  const source = json(target, 'input-manifest.json').sources[0];
  writePrivate(target, 'repairs/before.txt', before); writePrivate(target, 'repairs/after.txt', after);
  const evidence = { method: 'rendered-page', locator: 'page:1/block:1', text: after, original_sha256: source.original_sha256,
    path: 'g1/raster.png', sha256: sha256(readPrivate(target, 'g1/raster.png')),
    review: { actor: 'process:fixture', description: 'Synthetic image evidence only.', status: 'agent-evidence-not-supervisor-signoff' } };
  writeJSON(target, 'repairs/evidence.json', evidence);
  const patch = { ...fidelityFixture(), original_sha256: source.original_sha256,
    extraction_path: source.layout_path, start: 0, end: [...before].length,
    before_path: 'repairs/before.txt', after_path: 'repairs/after.txt',
    evidence_path: 'repairs/evidence.json', evidence_sha256: sha256(canonical(evidence)) };
  assert.equal(verifyFidelityPatch(target, patch, source).verdict, 'evidenced-fidelity-patch');
  assert.throws(() => verifyFidelityPatch(target, { ...patch, start: 1 }, source), /extraction span/);
  assert.throws(() => verifyFidelityPatch(target, { ...patch, evidence_sha256: sha256('changed') }, source), /evidence drift/);
  writePrivate(target, 'repairs/fidelity-patches.jsonl', canonical(patch) + '\n');
  const record = recordF1Checkpoint(target, 's09');
  assert.equal(verifyF1Public(record).private_evidence, 'not checked');
  assert.equal(verifyPublic(record).completion, 'not established');
  const result = verifyF1Checkpoint(target, { checkpoint: true, record });
  assert.equal(result.fidelity_patches, 1); assert.equal(result.heading_matched, 2);
  assert.equal(verifyPrivate(target, { checkpoint: true, record }).feasible, false);
  assert.ok(predecessor.equals(readPrivate(target, 'g1/freeze.json')));
  assert.throws(() => verifyF1Checkpoint(target), /heading gate failed/);
  assert.throws(() => verifyF1Checkpoint(target, { checkpoint: true, feasibility: true }), /heading gate failed/);
  assert.throws(() => verifyF1Public({ ...record, title: 'private' }), /invalid/);
  assert.throws(() => verifyF1Public({ ...record, rates: record.rates.slice(1) }), /roster/);
  assert.throws(() => verifyF1Public({ ...record, rates: record.rates.map(r => r.heading ? { ...r, heading: { ...r.heading, passed: true } } : r) }), /arithmetic/);
  writeFileSync(join(target, 'repairs/after.txt'), after + 'unrecorded change');
  assert.throws(() => verifyF1Checkpoint(target, { checkpoint: true }), /sealed bytes changed/);
});

import { headingCoverageG2 } from '../docs/research/design-map-depth/heading-g2.mjs';
import { segment, countRequests } from '../docs/research/design-map-depth/canonical-sections.mjs';
const g2Fixture = () => {
  const files=[{location:'chapter.xhtml',ids:['present'],sha256:sha256('original')}];
  return {original:{format:'epub',original_sha256:sha256('archive'),files,listing_sha256:sha256(canonical(files)),manifest:[],spine:[]},
    input:{complete_extraction:true,reference_method:'epub-navigation',references:[
      {title:'Missing file',location:'absent.xhtml',fragment:null,chapter_id:'ch01'},
      {title:'Missing fragment',location:'chapter.xhtml',fragment:'absent',chapter_id:'ch01'},
      {title:'Unmatched body heading',location:'chapter.xhtml',fragment:'present',chapter_id:'ch01'},
      {title:'Transactions',location:'chapter.xhtml',fragment:'present',chapter_id:'ch01'}],
    headings:[{id:'h1',title:'Transactions',chapter_id:'ch01',position:0,locator:{member:'chapter.xhtml',fragment:'present'},evidence_sha256:sha256('original')}]}};
};
test('G2 excludes absent original files and IDs with listing evidence; present unmatched still counts',()=>{
  const {input,original}=g2Fixture(),r=headingCoverageG2(input,original);
  assert.equal(r.denominator,2);assert.equal(r.matched,1);assert.equal(r.passed,false);
  assert.equal(r.dangling.length,2);assert.deepEqual(r.dangling.map(d=>d.ordinal),[0,1]);
  assert.equal(r.dangling[0].listing_sha256,original.listing_sha256);
  assert.equal(r.dangling[1].member_sha256,original.files[0].sha256);
  assert.equal(r.unmatched[0].ordinal,2);assert.equal(r.mappings[0].ordinal,3);
  assert.match(r.source_completeness,/sample present content only/);
});
test('G2 refuses missing evidence and keeps present nonspine targets in denominator',()=>{
  const {input,original}=g2Fixture();
  assert.throws(()=>headingCoverageG2(input,{...original,listing_sha256:sha256('fake')}),/listing/);
  assert.throws(()=>headingCoverageG2(input,{...original,spine:undefined}),/package/);
  input.references=input.references.slice(2);
  const r=headingCoverageG2(input,original);assert.equal(r.dangling.length,0);assert.equal(r.denominator,2);
});
test('G2 supports original PDF page ranges and Markdown fragment evidence',()=>{
  for(const format of ['pdf','markdown']) {
    const {input,original}=g2Fixture();original.format=format;
    const r=headingCoverageG2(input,original);assert.equal(r.dangling.length,2);assert.equal(r.denominator,2);
  }
});
test('canonical segmentation keeps atomic code complete and records real size exceptions',()=>{
  let offset=0;
  const units=[['heading','# Operations',1],['code','```\n'+ 'word '.repeat(3200)+'\n```',null],['heading','## Finish',2],['paragraph','done',null]].map(([type,body,level],i)=>{
    const raw=body;const start=offset;offset+=raw.length;
    return {type,body,raw,start,end:offset,level,title:type==='heading'?body.replace(/^#+ /,''):null,
      heading_id:'h'+i,chapter_id:'ch01',locator:{line:i},cells:null,ambiguity:null};
  });
  const input={units},request=countRequests(input,'syn');
  const values=request.texts.map(t=>t.split(/\s+/).filter(Boolean).length);
  const out=segment(input,request.bind(values),'syn');
  assert.equal(out.flatMap(s=>s.source_spans).map(s=>s.text).join(''),units.map(u=>u.raw).join(''));
  assert.equal(out.flatMap(s=>s.blocks).length,1);
  assert.ok(out.some(s=>s.token_count>3000&&s.size_exception));
  assert.equal(new Set(out.map(s=>s.section_id)).size,out.length);
  assert.deepEqual(out,segment(input,request.bind(values),'syn'));
});

test('G2 archive reader supplies original file/fragment evidence without trusting the converted inventory',t=>{
  const root=mkdtempSync(join(realpathSync(tmpdir()),'g2-native-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  syntheticNativeEpub(join(root,'original.epub'));
  const script=fileURLToPath(new URL('../docs/research/design-map-depth/canonical-input.py',import.meta.url));
  const r=spawnExited('python3',['-I','-B',script,join(root,'original.epub')],{encoding:'utf8',env:withoutOrbitEnv()});
  assert.equal(r.status,0,r.stderr);const value=JSON.parse(r.stdout);
  assert.equal(value.original.original_sha256,sha256(readFileSync(join(root,'original.epub'))));
  const report=headingCoverageG2(value.heading,value.original);
  assert.equal(report.denominator,2);assert.equal(report.matched,2);assert.equal(report.dangling.length,2);
  assert.equal(value.extracted,value.units.map(u=>u.raw).join(''));
  assert.ok(value.units.some(u=>u.type==='figure'&&u.body.includes('Synthetic queue diagram')));
  syntheticNativeEpub(join(root,'present.epub'),true);
  const present=JSON.parse(spawnExited('python3',['-I','-B',script,join(root,'present.epub')],{encoding:'utf8',env:withoutOrbitEnv()}).stdout);
  assert.equal(headingCoverageG2(present.heading,present.original).denominator,3);
  assert.equal(headingCoverageG2(present.heading,present.original).passed,false);
});

import { verifyG2Public } from '../docs/research/design-map-depth/g2-verify.mjs';
import { G2_RULE } from '../docs/research/design-map-depth/heading-g2.mjs';
test('G2 public export requires every source and gate and never declares partial evidence complete',()=>{
  const rates=Array.from({length:15},(_,i)=>({source_id_hash:sha256(String(i)),role:i<10?'study':i<13?'probe':i===13?'reserve':'probe-fallback',
    active_study:i<10,heading:{references:2,denominator:1,matched:1,excluded:0,dangling:1,coverage:1,passed:true},
    character:{denominator:100,represented:100,coverage:1,passed:true},block:{assessed:1,failures:i===0?1:0,passed:i!==0},
    size:{assessed:1,exceptions:1,failures:0,passed:true},patches:0,sections:1,packet:i!==0&&i!==13,passed:i!==0}));
  const record={schema_version:2,artifact:'canonical-g2-evaluation',version:G2_RULE.version,freeze_sha256:sha256('freeze'),rule_sha256:sha256(canonical(G2_RULE)),
    verdict:'infeasible',completion:'pending',study_sections:9,probe_sections:4,rates};
  assert.equal(verifyG2Public(record).completion,'not established');
  assert.throws(()=>verifyG2Public({...record,title:'private'}));
  assert.throws(()=>verifyG2Public({...record,rates:rates.slice(1)}));
  assert.throws(()=>verifyG2Public({...record,verdict:'gates-passed'}));
  const bad=structuredClone(record);bad.rates[0].heading.denominator=0;assert.throws(()=>verifyG2Public(bad));
});

import { evaluateHeading } from '../docs/research/design-map-depth/g2-pipeline.mjs';
test('typography without independent chapter evidence never invents a one-chapter denominator',()=>{
  const {input,original}=g2Fixture();input.references=[];input.reference_method='none';input.fallback_unresolved=true;
  const result=evaluateHeading({heading:input,original});
  assert.equal(result.assessed,false);assert.equal(result.passed,false);assert.equal(result.denominator,0);
  assert.equal(result.matched,0);assert.equal(result.coverage,null);assert.equal(result.located_headings,1);
});

// R1 repairs must be verifiable at the unit boundary, including code whitespace.
const repairs = await import('../docs/research/design-map-depth/structure-repairs.mjs');
const experiment = await import('../docs/research/design-map-depth/experiment-gate.mjs');
function repairUnit(raw,extra={}) {return {raw,body:raw,type:'paragraph',start:0,end:[...raw].length,chapter_id:'ch01',locator:{page:1,line:1},...extra};}
test('R1 accepts only recorded heading/fence structure and exact code bytes',()=>{
  const a=repairUnit('Alpha\n');
  const b={...a,type:'heading',level:2,body:'## Alpha\n'};
  assert.equal(repairs.verifyRepairUnits([a],[b]).verdict,'content-preserved');
  for(const raw of ['Alphb\n','Alpha!\n','Alpha\nextra'])assert.throws(()=>repairs.verifyRepairUnits([a],[{...b,raw}]));
  const code=repairUnit('  one();\n    two();\n');
  const fenced={...code,type:'code',r1_fence:'```',body:'```\n'+code.raw+'```'};
  assert.equal(repairs.verifyRepairUnits([code],[fenced]).verdict,'content-preserved');
  assert.throws(()=>repairs.verifyRepairUnits([code],[{...fenced,body:fenced.body.replace('    two',' two')}]));
  assert.throws(()=>repairs.verifyRepairUnits([code],[{...fenced,body:fenced.body.replace('one();','one()')} ]));
  const table=repairUnit('<table><tr><td>A</td></tr></table>',{type:'table'});
  assert.throws(()=>repairs.verifyRepairUnits([table],[{...table,body:table.body.replace('A','B')}]));
  assert.throws(()=>repairs.verifyRepairUnits([a],[{...b,start:1}]));
});
test('R1 proposals require full reference lines and independently evidenced code boundaries',()=>{
  const raw='Intro\n\nUseful heading\n\nWords.\n\n  one();\n  two();\n\nEnd.\n';
  const input={original:{format:'pdf'},units:[repairUnit(raw)],heading:{references:[{title:'Useful heading',location:'1',chapter_id:'ch01'}]}};
  const entry={start:0,end:1,flags:[{type:'heading',evidence:{ordinal:0}}]};
  const p=repairs.proposeRepair(input,entry,{1:{full_code_lines:['one();','two();']}});
  assert.equal(p.actions.length,2);assert.match(p.diff,/\+## Useful heading/);
  assert.equal(p.after.map(u=>u.raw).join(''),raw);
  const ambiguous=structuredClone(input);ambiguous.units=[repairUnit(raw+'Useful heading\n')];
  assert.equal(repairs.proposeRepair(ambiguous,entry).actions.length,0);
  assert.equal(repairs.proposeRepair(input,entry,{1:{full_code_lines:['one();']}}).actions.length,1);
});
test('R1 refuses proposal 601, unflagged sections, reordered calls, and quality retries',()=>{
  const q=[{section_id:'a'},{section_id:'b'}];
  repairs.checkAttempt(q,[],q[0]);
  assert.throws(()=>repairs.checkAttempt(q,[],q[1]),/source order/);
  assert.throws(()=>repairs.checkAttempt(q,[],{section_id:'z'}),/frozen/);
  assert.throws(()=>repairs.checkAttempt(q,Array(600).fill({section_id:'z'}),q[0]),/ceiling/);
  repairs.checkAttempt(q,[{section_id:'a',status:'invalid'}],q[0],2);
  assert.throws(()=>repairs.checkAttempt(q,[{section_id:'a',status:'unresolved'}],q[0],2),/retry/);
  assert.throws(()=>repairs.checkAttempt(q,[{section_id:'a',status:'invalid'},{section_id:'a',status:'invalid'}],q[0],3),/retry/);
});
test('E1 counts each book independently, rejects duplicates, and requires two four-section probes',()=>{
  const roster=Array.from({length:10},(_,i)=>({source_id:'book-'+i,cohort:i<7?'recent':'classic'}));
  const quotas=[6,6,6,6,6,5,5,7,7,6];
  const clean=roster.flatMap((r,i)=>Array.from({length:2*quotas[i]},(_,j)=>({source_id:r.source_id,section_id:r.source_id+'/'+j,role:'study',clean:true,reasons:[],block_flags:0,heading_matched:true,token_count:300})));
  for(let i=0;i<2;i++)for(let j=0;j<4;j++)clean.push({...clean[0],source_id:'probe-'+i,section_id:'probe-'+i+'/'+j,role:'probe'});
  assert.equal(experiment.evaluateE1(roster,clean).passed,true);
  assert.equal(experiment.evaluateE1(roster,clean.slice(1)).passed,false);
  assert.equal(experiment.evaluateE1(roster,clean.slice(0,-1)).passed,false);
  assert.throws(()=>experiment.evaluateE1(roster,[...clean,clean[0]]),/duplicate/);
  assert.throws(()=>experiment.evaluateE1(roster,[{...clean[0],token_count:3001},...clean.slice(1)]),/invalid clean/);
});
test('E1 never treats unknown headings, size exceptions or page block flags as clean',()=>{
  const input={units:[repairUnit('Alpha')],heading:{references:[]},original:{format:'pdf'}};
  const s={start:0,end:1,section_id:'book/ch01/s01',chapter:'ch01',heading_path:['Alpha'],payload:'Alpha',token_count:300,eligible:true,blocks:[]};
  const result={source_id:'book',sections:[s],character:{passed:true,coverage:1},heading:{mappings:[{chapter_id:'ch01',heading_title:'Alpha'}],unmatched:[]},block:{failures:[]}};
  assert.equal(experiment.cleanSections(input,result)[0].clean,true);
  result.block.failures=[{locator:{page:1},reason:'unresolved'}];
  assert.equal(experiment.cleanSections(input,result)[0].clean,false);
  result.block.failures=[];result.heading.mappings=[];
  assert.equal(experiment.cleanSections(input,result)[0].clean,false);
  result.heading.mappings=[{chapter_id:'ch01',heading_title:'Alpha'}];s.token_count=3001;s.size_exception={type:'no-subheading'};
  assert.equal(experiment.cleanSections(input,result)[0].clean,false);
});
test('R1 clears only fully evidenced block flags; inline monospace and unrelated columns remain',()=>{
  const raw='one();\ntwo();\n',unit=repairUnit(raw,{type:'code',r1_fence:'```',body:'```\n'+raw+'```',locator:{page:1,line:3}});
  const input={units:[unit],block_failures:[{type:'code',locator:{page:1}},{type:'table',locator:{page:1,lines:[3,4]}},{type:'table',locator:{page:1,lines:[9]}}]};
  const page={mono_texts:['one();','two();'],mixed_monospace:false,full_code_lines:['one();','two();']};
  assert.equal(repairs.remainingBlockFlags(input,{1:page}).length,1);
  assert.equal(repairs.remainingBlockFlags(input,{1:{...page,mixed_monospace:true}}).length,2);
  assert.equal(repairs.remainingBlockFlags(input,{1:{...page,full_code_lines:['different();']}}).length,2);
});
const r1Verify=await import('../docs/research/design-map-depth/r1-verify.mjs');
test('R1 public verifier rejects fabricated clean quotas, denominator changes and private fields',()=>{
  const quotas=[6,6,6,6,6,5,5,7,7,6];
  const rates=Array.from({length:15},(_,i)=>({source_id_hash:sha256('source-'+i),role:i<10?'study':i===13?'reserve':i===14?'probe-fallback':'probe',
    active_study:i<10,quota:i<10?quotas[i]:null,need:i<10?2*quotas[i]:null,before:{heading:[10,10],block_flags:0},
    after:{heading:[10,10],block_flags:0,character:[100,100],size_exceptions:0,sections:20,clean:20}}));
  // Three declared probes plus the fallback, and exactly one inactive reserve.
  rates[12].role='probe';
  const p={schema_version:2,artifact:'canonical-r1-e1',version:'R1/E1',freeze_sha256:sha256('freeze'),
    rule_sha256:sha256(canonical({repair:repairs.R1_RULE,experiment:experiment.E1_RULE})),verdict:'experiment-feasible',completion:'pending',
    repairs:{proposals:0,accepted:0,unresolved:0,retries:0,unattempted:0,provider_calls:0,reported_usd:null},study_sections:200,probe_sections:80,rates};
  assert.equal(r1Verify.verifyR1Public(p).private_evidence,'not checked');
  for(const mutate of [x=>x.rates[0].after.clean=0,x=>x.rates[0].after.heading[1]=11,x=>x.rates[0].title='private',x=>x.repairs.proposals=601]){
    const bad=structuredClone(p);mutate(bad);assert.throws(()=>r1Verify.verifyR1Public(bad));
  }
});
test('R1 puts markup on the actual heading line without changing its source span',()=>{
  const u=repairUnit('\n   A heading\n',{type:'heading',level:2,body:'## \n   A heading\n'});
  const p=repairs.proposeRepair({units:[u],heading:{references:[]}}, {start:0,end:1,flags:[]});
  assert.equal(p.after[0].body,'## A heading\n');assert.equal(p.after[0].raw,u.raw);
  assert.equal(p.actions[0].kind,'heading-layout');assert.equal(p.verification.verdict,'content-preserved');
  assert.throws(()=>repairs.verifyRepairUnits([u],[{...p.after[0],body:'## A heading!\n'}]));
});
const r1Pipeline=await import('../docs/research/design-map-depth/r1-pipeline.mjs');
test('R1 source entry point replays frozen proposals and E1 excludes unresolved sections',()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'r1-source-')));
  try {
    const raw='Useful heading\n\nComplete procedure text.\n';
    const files=[{location:'source.xhtml',ids:['topic'],sha256:sha256(raw)}];
    const input={complete_extraction:true,extracted:raw,block_failures:[],
      original:{format:'epub',original_sha256:sha256('original'),files,listing_sha256:sha256(canonical(files)),manifest:[],spine:[]},
      heading:{complete_extraction:true,reference_method:'epub-navigation',headings:[],references:[{title:'Useful heading',location:'source.xhtml',fragment:'topic',chapter_id:'ch01'}]},
      units:[repairUnit(raw,{locator:{member:'source.xhtml',block:0},evidence_sha256:sha256(raw)})]};
    const source={source_id:'synthetic'};
    const before=r1Pipeline.evaluateR1(input,source,()=>350);
    assert.equal(before.heading.matched,0);assert.equal(before.clean[0].clean,false);
    const queue=repairs.repairQueue([{input,result:before}]);assert.equal(queue.length,1);
    writeJSON(root,'g2/inputs/synthetic/input.json',input);writeJSON(root,'r1/layout/synthetic.json',{});
    writePrivate(root,'repairs/fidelity-patches.jsonl','');
    const ledger=[],first=r1Pipeline.repairSource(root,source,ledger,queue);
    const after=r1Pipeline.evaluateR1(first.input,source,()=>350);
    assert.equal(after.heading.matched,1);assert.equal(after.character.coverage,1);assert.equal(after.clean[0].clean,true);
    assert.equal(ledger[0].status,'accepted');assert.ok(ledger[0].diff);
    const replay=[],second=r1Pipeline.repairSource(root,source,replay,queue);
    assert.deepEqual(second,first);assert.deepEqual(replay,ledger);
    const tampered=structuredClone(first.input);tampered.block_failures=[{type:'code',locator:{page:1},reason:'unresolved'}];
    // A flagged section is never licensed merely by its source-wide character rate.
    tampered.units[0].locator={page:1,line:1};
    assert.equal(r1Pipeline.evaluateR1(tampered,source,()=>350).clean[0].clean,false);
  } finally {rmSync(root,{recursive:true,force:true});}
});
test('R1 unified diffs apply byte-exactly with and without terminal newlines',()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'r1-diff-')));
  try {
    for(const [i,[before,after]] of [['Alpha\n','## Alpha\n'],['Alpha','## Alpha'],['Alpha\n\n','## Alpha\n'],['','Heading\n']].entries()) {
      const file=join(root,'before-'+i),diff=join(root,'patch-'+i);
      writeFileSync(file,before);writeFileSync(diff,repairs.unifiedDiff(before,after));
      const result=spawnExited('patch',['--batch','--silent',file,diff],{encoding:'utf8'});
      assert.equal(result.status,0,result.stderr);assert.equal(readFileSync(file,'utf8'),after);
    }
  } finally {rmSync(root,{recursive:true,force:true});}
});
