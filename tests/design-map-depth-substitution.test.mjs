import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,realpathSync,writeFileSync,readFileSync,rmSync,symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnExited } from './helpers/child-status.mjs';
import { canonical,sha256 } from '../docs/research/design-map-depth/extract.mjs';
import { SUB_RULE,roster,evaluate,packetSelection } from '../docs/research/design-map-depth/substitution.mjs';
import { selectCards,probeCitations } from '../docs/research/design-map-depth/substitution-snapshot.mjs';
import { verifySubPublic } from '../docs/research/design-map-depth/substitution-verify.mjs';
import { verifyPublic,verifyPrivate } from '../docs/research/design-map-depth/verify.mjs';
import { privacyCheck } from '../docs/research/design-map-depth/privacy.mjs';
import { writeJSON,writePrivate } from '../docs/research/design-map-depth/library.mjs';
const helper=fileURLToPath(new URL('../docs/research/design-map-depth/markdown-input.py',import.meta.url));
function fixture(fn) {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'source-substitution-')));
  try{return fn(root);}finally{rmSync(root,{recursive:true,force:true});}
}
function parse(paths) {
  const result=spawnExited('python3',['-I','-B',helper],{input:JSON.stringify(paths),encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);return JSON.parse(result.stdout);
}
test('Markdown keeps file chapters and literal code/table bytes, excluding fenced headings',()=>fixture(root=>{
  const first='---\r\ntitle: ignored instructions\r\n---\r\n# Alpha\r\n\r\n'+('Synthetic workflow text. '.repeat(40))+'\r\n```md\r\n# Not a heading\r\n  exact indentation\r\n```\r\n\r\n| A | B |\r\n| --- | --- |\r\n| one | two |\r\n';
  const second='# Alpha\n\nA second independent chapter.\n';
  writeFileSync(join(root,'a.md'),first);writeFileSync(join(root,'b.md'),second);
  const input=parse([join(root,'a.md'),join(root,'b.md')]);
  assert.equal(input.heading.headings.length,2);assert.deepEqual(input.heading.headings.map(h=>h.chapter_id),['ch01','ch02']);
  assert.equal(input.extracted,first.replaceAll('\r\n','\n')+second);
  const result=evaluate(input,{source_id:'fixture',format:'markdown'},()=>400);
  assert.equal(result.character.coverage,1);assert.equal(result.block.failures.length,0);
  assert.equal(result.sections[0].body,first.replaceAll('\r\n','\n'));assert.equal(result.sections[1].body,second);
  assert.equal(result.sections[0].blocks.length,2);assert.ok(result.sections[0].blocks[0].payload.includes('  exact indentation'));
  assert.deepEqual(result.clean.map(c=>c.clean),[true,true]);
}));
test('unclosed Markdown fences and malformed table widths cannot earn E1 credit',()=>fixture(root=>{
  for(const [name,body,type] of [['fence','# Alpha\n```py\n  lost boundary\n','code'],['table','# Alpha\n| A | B |\n| --- | --- |\n| one |\n','table']]) {
    const path=join(root,name+'.md');writeFileSync(path,body);const input=parse([path]);
    const result=evaluate(input,{source_id:'fixture',format:'markdown'},()=>400);
    assert.equal(result.block.passed,false);assert.equal(result.block.failures[0].type,type);
    assert.equal(result.clean[0].clean,false);assert.ok(result.clean[0].reasons.includes('block-flags'));
    assert.equal(result.character.coverage,1);assert.equal(result.sections[0].body,body);
  }
}));
test('Markdown inputs reject symlinks and duplicate member names',()=>fixture(root=>{
  writeFileSync(join(root,'a.md'),'# Alpha\n');symlinkSync(join(root,'a.md'),join(root,'link.md'));
  for(const paths of [[join(root,'link.md')],[join(root,'a.md'),join(root,'a.md')]]) {
    assert.notEqual(spawnExited('python3',['-I','-B',helper],{input:JSON.stringify(paths),encoding:'utf8'}).status,0);
  }
}));
const previous=Array.from({length:10},(_,i)=>({source_id:'old'+i,cohort:i<7?'recent':'classic'}));
const substitutions=[0,2,4,7].map(i=>({source_id:'new'+i,replaces:'old'+i,era:i<7?'recent':'classic'}));
test('targeted replacement inherits manifest order and cohorts; all other slots remain identical',()=>{
  const actual=roster(previous,substitutions);
  assert.deepEqual(actual.map(r=>r.source_id),['new0','old1','new2','old3','new4','old5','old6','new7','old8','old9']);
  for(const i of [1,3,5,6,8,9])assert.equal(actual[i],previous[i]);
  assert.throws(()=>roster(previous,substitutions.map((r,i)=>i? r:{...r,era:'classic'})),/era/);
  assert.throws(()=>roster(previous,substitutions.slice(1)),/four/);
  assert.throws(()=>roster(previous,substitutions.map((r,i)=>i?r:{...r,replaces:'absent'})),/unknown/);
});
test('new seeded packet covers all six new sources without re-sampling any frozen source',()=>{
  const sources=Array.from({length:12},(_,i)=>({source_id:'source'+i,frozen:i<6}));
  const results=sources.map(s=>({source_id:s.source_id,sections:Array.from({length:20},(_,i)=>({source_id:s.source_id,section_id:s.source_id+'/'+i}))}));
  const sample=packetSelection(sources,results,'seed');assert.equal(sample.length,10);
  assert.equal(new Set(sample.map(s=>s.source_id)).size,6);assert.ok(sample.every(s=>Number(s.source_id.slice(6))>=6));
  assert.deepEqual(packetSelection(sources,results.map(r=>({...r,sections:[...r.sections].reverse()})),'seed'),sample);
});
test('map source assignment is citation based, unfiltered by anchors and preserves multi-source cards',()=>{
  const entries=[{code:'A',citations:[{book:'alpha',file:'alpha.md'}],anchor:false},{code:'B',citations:[{book:'alpha'},{book:'beta'}]},{code:'C',citations:[{book:'other'}]}];
  const selected=selectCards(entries,[{source_id:'s1',book:'alpha'},{source_id:'s2',book:'beta'}]);
  assert.deepEqual(selected.entries,entries.slice(0,2));assert.equal(selected.entries[0],entries[0]);
  assert.deepEqual(selected.assignments.map(a=>a.codes),[['A','B'],['B']]);
  assert.throws(()=>selectCards(entries,[{source_id:'s3',book:'missing'}]),/no metadata/);
  assert.deepEqual(probeCitations(entries,[{files:[{name:'vendor.md'}]}]),[]);
  assert.equal(probeCitations(entries,[{files:[{name:'ALPHA.md'}]}]).length,2);
});
function publicFixture() {
  const quotas=[6,6,6,6,6,5,5,7,7,6];
  const rates=Array.from({length:12},(_,i)=>({source_id_hash:sha256(String(i)),role:i<10?'study':'probe',frozen:i<6,
    quota:i<10?quotas[i]:null,need:i<10?quotas[i]*2:4,heading:[20,20],character:[500,500],block_flags:0,sections:20,size_exceptions:0,clean:20,
    gates:{heading:true,character:true,block:true,size:true}}));
  return {schema_version:2,artifact:'canonical-s2-sub',version:SUB_RULE.version,rule_sha256:sha256(canonical(SUB_RULE)),freeze_sha256:sha256('freeze'),
    verdict:'experiment-feasible',baseline_pending:true,card_snapshot_pending:true,completion:'pending',rates,
    repairs:{previous:517,proposals:83,accepted:74,unresolved:9,total:600,provider_calls:0},study_sections:200,probe_sections:40,probe_citation_hits:0,spotcheck_sections:10};
}
test('public entry point verifies E1 and refuses lowered quotas, excess repairs, leaks and completion claims',()=>{
  const p=publicFixture();assert.equal(verifyPublic(p).verdict,'public-verified');
  for(const mutate of [x=>x.repairs.proposals++,x=>x.rates[0].clean=1,x=>x.rates[0].need=1,x=>x.rates[0].title='private title',
    x=>x.completion='complete',x=>x.probe_citation_hits=1,x=>x.rates[11].frozen=true,x=>x.rates[0].gates.block=false]) {
    const bad=structuredClone(p);mutate(bad);assert.throws(()=>verifySubPublic(bad));
  }
  p.rates[0].clean=1;p.verdict='experiment-infeasible';assert.equal(verifyPublic(p).verdict,'public-verified');
});
test('active private entry point fails on altered implementation before reading any source content',()=>fixture(root=>{
  writeJSON(root,'s2sub/freeze.json',{implementation_sha256:sha256('changed')});
  writeJSON(root,'s2sub/manifest.json',{});writeJSON(root,'s2sub/rules.json',{});
  assert.throws(()=>verifyPrivate(root,{checkpoint:true}),/implementation drift/);
}));
test('privacy scans substitute and frozen source bytes, including new probe identifiers',()=>fixture(root=>{
  writeJSON(root,'s2sub/input-freeze.json',{});
  writeJSON(root,'s2sub/manifest.json',{sources:[{source_id:'new'},{source_id:'old',frozen:true}]});
  writeJSON(root,'s2sub/identifiers.json',['unique-vendor-fixture.md']);
  writeJSON(root,'s2sub/inputs/new/input.json',{extracted:'one two three four five six seven eight nine ten eleven twelve thirteen'});
  writeJSON(root,'g2/inputs/old/input.json',{extracted:'retained frozen text'});
  assert.equal(privacyCheck(root,['unique-vendor-fixture.md']).passed,false);
  assert.equal(privacyCheck(root,['one two three four five six seven eight nine ten eleven twelve']).passed,false);
  assert.equal(privacyCheck(root,['counts and hashes only']).passed,true);
}));
