// Freeze first, then extract. Evidence is private; stdout contains only counts/verdicts.
import { mkdirSync, writeFileSync, readFileSync, existsSync, lstatSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapHash, validationRecord } from '../../../ops/design_map.mjs';
import { anchor, canonical, headings, probeInventory, rank, readPrivate, RULE, safePath, seeded, sha256 } from './extract.mjs';
export const json = (root, path) => JSON.parse(readPrivate(root, path));
export function writePrivate(root, path, bytes) {
  const file = safePath(root, path);
  mkdirSync(dirname(file), { recursive:true, mode:0o700 });
  if (existsSync(file)) throw new Error('immutable output already exists');
  writeFileSync(file, bytes, { mode:0o600, flag:'wx' });
}
export const writeJSON = (root,path,value) => writePrivate(root,path,canonical(value) + '\n');
export const rows = (root,path) => readPrivate(root,path).toString().trim().split('\n').filter(Boolean).map(x => JSON.parse(x));
export const extractorSeal = () => sha256(canonical([
  ['convert.py', sha256(readFileSync(new URL('./convert.py', import.meta.url)))],
  ['extract.mjs', sha256(readFileSync(new URL('./extract.mjs', import.meta.url)))],
  ['segment.mjs', sha256(readFileSync(new URL('../../../ops/design_map_segment.mjs', import.meta.url)))],
  ['rule', sha256(canonical(RULE))]
]));
export function sealFiles(root, paths) {
  const tuples = [...new Set(paths)].sort().map(p => { const bytes = readPrivate(root,p); return [p,bytes.length,sha256(bytes)]; });
  return { files:tuples, sha256:sha256(canonical(tuples)) };
}
export function verifySeal(root, seal) {
  if (canonical(sealFiles(root, seal.files.map(x => x[0]))) !== canonical(seal)) throw new Error('sealed bytes changed');
}
function snapshot(root, folder, entries, inputRoot, inputFolder, embeddings, vectorBytes) {
  const files = entries.map(e => ({ path:e.path, bytes:readPrivate(inputRoot, inputFolder + e.path) })).sort((a,b) => a.path < b.path ? -1 : 1);
  for (const f of files) writePrivate(root, `${folder}/${f.path}`, f.bytes);
  writeJSON(root,`${folder}/index.json`,entries);
  const hash = mapHash(files), width = embeddings.dimension * 4, positions = new Map(embeddings.codes.map((c,i) => [c,i]));
  const vectors = Buffer.concat(entries.map(e => {
    const i = positions.get(e.code); if (i === undefined) throw new Error('missing frozen vector');
    return vectorBytes.subarray(i * width,(i + 1) * width);
  }));
  writePrivate(root,`${folder}/index-vectors.f32`,vectors);
  writeJSON(root,`${folder}/index-embeddings.json`,{ ...embeddings, hash, codes:entries.map(e => e.code), byte_length:vectors.length, checksum:sha256(vectors) });
  writeJSON(root,`${folder}/index-validation.json`,validationRecord(hash,entries));
  return [`${folder}/index.json`,`${folder}/index-vectors.f32`,`${folder}/index-embeddings.json`,`${folder}/index-validation.json`,...files.map(f => `${folder}/${f.path}`)];
}
export function prepare(root, map, {previous=null}={}) {
  const manifest = json(root,'manifest.json'), entries = json(map,'index.json');
  if (existsSync(safePath(root,'source-freeze.json'))) throw new Error('frame already frozen');
  const selected = manifest.sources.filter(s => s.in_map), seed = manifest.study_id;
  const population = previous ? json(previous,'population.json') : selected.map(s => ({source_id:s.source_id, codes:entries.filter(e => e.code.startsWith(s.prefix + '-')).map(e => e.code).sort()}));
  const frame = previous ? json(previous,'candidate-frame.json') : population.map(p => ({source_id:p.source_id, population:p.codes.length,
    codes:seeded(p.codes.map(code => ({code})),seed,'sample').slice(0,RULE.candidates_per_book).map(x => x.code)}));
  if (previous) {
    verifySeal(previous,json(previous,'source-freeze.json').seal);
    verifySeal(previous,json(previous,'library-freeze.json').seal);
    if (canonical(frame.map(f=>f.source_id)) !== canonical(selected.map(s=>s.source_id))) throw new Error('changed source frame');
  }
  if (frame.some(f => !f.codes.length)) throw new Error('empty candidate population');
  const codes = new Set(frame.flatMap(x => x.codes)), candidates = entries.filter(e => codes.has(e.code));
  if (candidates.length !== codes.size) throw new Error('missing frozen candidates');
  const embeddings = json(map,'index-embeddings.json'), vectors = readPrivate(map,'index-vectors.f32');
  if (embeddings.version !== 2 || sha256(vectors) !== embeddings.checksum || vectors.length !== embeddings.byte_length) throw new Error('invalid input embeddings');
  writeJSON(root,'rule.json',{rule:RULE,extractor_sha256:extractorSeal()});
  const files = ['manifest.json','rule.json','population.json','candidate-frame.json'];
  if (previous) {
    writeJSON(root,'attempt-origin.json',{amendment:'A1', previous_source_freeze_sha256:sha256(readPrivate(previous,'source-freeze.json')),
      previous_library_freeze_sha256:sha256(readPrivate(previous,'library-freeze.json')),
      previous_frame_sha256:sha256(readPrivate(previous,'candidate-frame.json'))});
    files.push('attempt-origin.json');
  }
  writeJSON(root,'population.json',population); writeJSON(root,'candidate-frame.json',frame);
  if (previous && !readPrivate(root,'candidate-frame.json').equals(readPrivate(previous,'candidate-frame.json'))) throw new Error('frame bytes changed');
  for (const s of manifest.sources) {
    const original = readPrivate(root,s.original_path), converted = readPrivate(root,s.converted_path);
    if (sha256(original) !== s.original_sha256 || sha256(converted) !== s.converted_sha256) throw new Error('source drift');
    const path = `converted/${s.source_id}/headings.json`;
    writeJSON(root,path,headings(converted.toString())); files.push(s.original_path,s.converted_path,path);
    if (s.converter.version === RULE.conversion) {
      const prefix=s.converted_path.replace(/source\.md$/, '');
      files.push(prefix+'conversion.json');
      if (s.converter.name.startsWith('pdf-')) files.push(prefix+'layout.txt',prefix+'structure.xml');
    }
    if (s.date_evidence) files.push(s.date_evidence.path);
  }
  files.push(...snapshot(root,'input-map',candidates,map,'',embeddings,vectors));
  writeJSON(root,'source-freeze.json',{schema_version:1, extractor_sha256:extractorSeal(), rule_sha256:sha256(canonical(RULE)),
    live_index_sha256:sha256(readPrivate(map,'index.json')), live_vectors_sha256:sha256(vectors),
    seed, stage:'S1', purpose:'sample', seal:sealFiles(root,files)});
  return { books:frame.length,candidates:candidates.length, verdict:'frame-frozen' };
}
export function calculate(root) {
  const freeze = json(root,'source-freeze.json'); verifySeal(root,freeze.seal);
  if (freeze.extractor_sha256 !== extractorSeal() || freeze.rule_sha256 !== sha256(canonical(RULE))) throw new Error('extractor drift');
  const manifest = json(root,'manifest.json'), frame = json(root,'candidate-frame.json'), entries = json(root,'input-map/index.json');
  const sources = new Map(manifest.sources.map(s => [s.book,s])), texts = new Map(), inventory = new Map();
  for (const s of manifest.sources) { texts.set(s.source_id,readPrivate(root,s.converted_path).toString()); inventory.set(s.source_id,json(root,`converted/${s.source_id}/headings.json`)); }
  const anchors = [], eligible = [], sections = new Map(), outcomes = new Map();
  for (const card of entries) {
    const result = [];
    for (const [citation_index,citation] of (card.citations ?? []).entries()) {
      const s = sources.get(citation.book);
      const a = s ? anchor(texts.get(s.source_id),card,citation,inventory.get(s.source_id)) :
        { extractor_version:RULE.version, match_method:'heading-lexical', status:'unanchored', reason:'source-outside-library', heading_path:[], cited_lines:null, score:0, matched_terms:[], window_range:null, ranges:[], section_sha256:null, text:null };
      const {text,...record} = a;
      const row = {code:card.code,card_sha256:sha256(canonical(card)),source_id:s?.source_id ?? null,citation_index,original_citation:citation,...record};
      anchors.push(row); result.push(row);
      if (text !== null) sections.set(a.section_sha256,text);
    }
    const failures = [...new Set(result.filter(a => a.status !== 'anchored').map(a => a.reason))];
    if (!result.length) failures.push('missing-citations');
    outcomes.set(card.code,failures);
    if (!failures.length) eligible.push(card);
  }
  const rates = frame.map(f => {
    const reason_counts = {}; let anchored = 0;
    for (const code of f.codes) {
      const failed = outcomes.get(code); if (!failed) throw new Error('missing candidate row');
      if (!failed.length) anchored++; else for (const reason of failed) reason_counts[reason] = (reason_counts[reason] ?? 0) + 1;
    }
    const resolved = new Set(anchors.filter(a => f.codes.includes(a.code) && a.match_method === 'ambiguous-resolved-by-window').map(a => a.code)).size;
    return {resolved_by_window:resolved,source_id_hash:sha256(f.source_id),candidates:f.codes.length,anchored,rate:anchored/f.codes.length,reason_counts,passed:anchored/f.codes.length >= 0.8};
  });
  const probes = manifest.sources.filter(s => !s.in_map).flatMap(s => probeInventory(texts.get(s.source_id),s.source_id));
  const sample = seeded(eligible,manifest.study_id,'review').slice(0,10).map(c => ({code:c.code,card_sha256:sha256(canonical(c)),
    anchors:anchors.filter(a => a.code === c.code).map(a => ({source_id:a.source_id,heading_path:a.heading_path,window_range:a.window_range,score:a.score,matched_terms:a.matched_terms,section_sha256:a.section_sha256})),
    supervisor_note:'Check the heading against the converted source and read the located window. Confirm it supports the paraphrased directive, rationale, check and anti-pattern; a lexical score is not semantic validation.',review_status:'pending'}));
  return {anchors,eligible,sections,rates,probes,sample};
}
export function build(root) {
  const result = calculate(root), files = ['anchors.jsonl','probe-headings.jsonl','review/anchor-sample.json','feasibility.json'];
  writePrivate(root,'anchors.jsonl',result.anchors.map(canonical).join('\n') + '\n');
  writePrivate(root,'probe-headings.jsonl',result.probes.map(canonical).join('\n') + '\n');
  writeJSON(root,'review/anchor-sample.json',result.sample); writeJSON(root,'feasibility.json',result.rates);
  for (const [hash,text] of result.sections) {const path = `sections/${hash}.txt`;writePrivate(root,path,text);files.push(path);}
  if (result.eligible.length) files.push(...snapshot(root,'map',result.eligible,root,'input-map/',json(root,'input-map/index-embeddings.json'),readPrivate(root,'input-map/index-vectors.f32')));
  writeJSON(root,'library-freeze.json',{schema_version:1, source_freeze_sha256:sha256(readPrivate(root,'source-freeze.json')),seal:sealFiles(root,files),
    verdict:result.rates.every(r => r.passed) ? 'feasible' : 'infeasible'});
  return {candidates:result.rates.reduce((n,r) => n + r.candidates,0),anchored:result.eligible.length,rates:result.rates,verdict:result.rates.every(r => r.passed) ? 'feasible' : 'infeasible'};
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.umask(0o077); const args=process.argv.slice(2), mode=args.shift();
    const root=args[args.indexOf('--private') + 1], map=args[args.indexOf('--map') + 1];
    const previous=args.includes('--previous') ? args[args.indexOf('--previous')+1] : null;
    if (!root || !args.includes('--private') || !['prepare','build'].includes(mode) || mode === 'prepare' && !args.includes('--map')) throw new Error('usage: library.mjs prepare|build --private DIR [--map DIR]');
    console.log(JSON.stringify(mode === 'prepare' ? prepare(root,map,{previous}) : build(root)));
  } catch { console.error('source library failed; private inputs or immutable outputs require review');process.exitCode=1; }
}
