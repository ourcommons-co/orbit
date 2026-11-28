import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, realpathSync, symlinkSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { spawnExited } from './helpers/child-status.mjs';
import { canonical, sha256 } from '../docs/research/design-map-depth/extract.mjs';
import { writeJSON, writePrivate, sealFiles, json } from '../docs/research/design-map-depth/library.mjs';
import { countRequests } from '../docs/research/design-map-depth/canonical-sections.mjs';
import { evaluateR1 } from '../docs/research/design-map-depth/r1-pipeline.mjs';
import { initialize, resumeReuse, resumeNative, verify, progress, snapshot, verdict, privacy, bindMap } from '../docs/research/design-map-depth/corpus.mjs';
import { markdownInput } from '../docs/research/design-map-depth/corpus-markdown.mjs';
import { repairNative } from '../docs/research/design-map-depth/corpus-native.mjs';
const ready=()=>({block:[],models:{codex:{pct:20}}});
function fixture(t,{native=false,flagged=false}={}) {
  const dir=mkdtempSync(join(realpathSync(tmpdir()),'corpus-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const originals=join(dir,'originals'),study=join(dir,'study'),root=join(dir,'corpus');
  for(const p of [originals,study,root])mkdirSync(p,{mode:0o700});
  const raw='Useful heading\n\nA complete synthetic procedure with every original character retained.\n';
  const original=join(originals,'handbook.epub');writeFileSync(original,'synthetic archive');
  const hash=sha256('synthetic archive'),files=[{location:'source.xhtml',ids:['topic'],sha256:sha256(raw)}];
  const locator={member:'source.xhtml',heading_ordinal:0};
  const input={complete_extraction:true,extracted:raw,block_failures:flagged?[{type:'table',reason:'unresolved synthetic layout'}]:[],
    original:{format:'epub',original_sha256:hash,files,listing_sha256:sha256(canonical(files)),manifest:[],spine:[]},
    heading:{complete_extraction:true,reference_method:'epub-navigation',
      headings:[{id:'h01',chapter_id:'ch01',position:0,title:'Useful heading',locator,evidence_sha256:sha256(raw)}],
      references:[{title:'Useful heading',location:'source.xhtml',fragment:'topic',chapter_id:'ch01'}]},
    units:[{raw,body:'# '+raw,start:0,end:[...raw].length,type:'heading',level:1,title:'Useful heading',heading_id:'h01',
      chapter_id:'ch01',locator,evidence_sha256:sha256(raw),cells:null,ambiguity:null}]};
  const request=countRequests(input,'s01'),values=request.texts.map((_,i)=>i===0?350:4);
  const result=evaluateR1(input,{source_id:'s01'},request.bind(values));
  writeJSON(study,'g2/manifest.json',{sources:[{source_id:'s01',format:'epub',original_sha256:hash}]});
  writePrivate(study,'g2/inputs/s01/original.epub','synthetic archive');writeJSON(study,'g2/inputs/s01/input.json',input);
  writeJSON(study,'r1/results/s01-input.json',input);writeJSON(study,'r1/results/s01-counts.json',values);writeJSON(study,'r1/results/s01.json',result);
  writePrivate(study,'repairs/structure-repairs.jsonl','');writePrivate(study,'repairs/fidelity-patches.jsonl','');
  const section=result.sections[0];
  writePrivate(study,'r1/canonical/'+section.section_id+'.md','---\ntype: synthetic\n---\n\n'+section.payload+'\n');
  writePrivate(study,'r1/canonical/s01/index.md','- [ch01](ch01/index.md)\n');
  writePrivate(study,'r1/canonical/s01/ch01/index.md','- [s01](s01.md)\n');
  for(const [prefix,paths] of [['g2/input',['g2/inputs/s01/original.epub','g2/inputs/s01/input.json']],
    ['r1/gate',['r1/results/s01-input.json','r1/results/s01-counts.json','r1/results/s01.json','repairs/structure-repairs.jsonl']],
    ['r1/canonical',['r1/canonical/s01/ch01/s01.md','r1/canonical/s01/index.md','r1/canonical/s01/ch01/index.md']]])
    writeJSON(study,prefix+'-freeze.json',{seal:sealFiles(study,paths)});
  if(native)writeFileSync(join(originals,'new.md'),'# Another source\n\nPending native conversion.');
  const config={roots:[originals],study};
  return {dir,originals,original,root,study,config,result};
}
test('inventory chooses EPUB, retains exclusions, and keeps distinct Markdown index files',t=>{
  const f=fixture(t);writeFileSync(join(f.originals,'handbook.pdf'),'pdf version');
  writeFileSync(join(f.originals,'duplicate.epub'),'synthetic archive');
  for(const p of ['a','b']) {mkdirSync(join(f.originals,p));writeFileSync(join(f.originals,p,'index.md'),'# '+p);}
  writeFileSync(join(f.originals,'package.zip'),'not an independent source');
  const result=initialize(f.root,f.config),inventory=json(f.root,'inventory.json').sources;
  assert.equal(result.sources,3);assert.equal(inventory.filter(s=>s.duplicate_of).length,2);
  assert.equal(inventory.find(s=>s.format==='pdf').in_scope,false);
  assert.equal(inventory.filter(s=>s.format==='markdown'&&s.in_scope).length,2);
  assert.equal(statSync(join(f.root,'inventory.json')).mode&0o777,0o600);
  assert.equal(statSync(f.root).mode&0o777,0o700);
});
test('reused canonical bytes stay exact; gates, manifest, report and DONE replay',t=>{
  const f=fixture(t);f.config.identifiers=['README.md','index.md','document'];initialize(f.root,f.config);
  const r=resumeReuse(f.root,{readHeadroom:ready});assert.equal(r.processed,1);assert.equal(r.counts.pass,1);
  assert.deepEqual(readFileSync(join(f.root,'canonical/s01/ch01/s01.md')),readFileSync(join(f.study,'r1/canonical/s01/ch01/s01.md')));
  assert.deepEqual(readFileSync(join(f.root,'sources/s01/isolated/original.epub')),readFileSync(f.original));
  assert.equal(verify(f.root).complete,true);assert.equal(progress(f.root).proposals,0);
  assert.equal(resumeReuse(f.root,{readHeadroom:ready}).processed,0);
  assert.equal(privacy(f.root,'aggregate counts only').passed,true);
  assert.equal(privacy(f.root,'An ordinary document described in README.md and index.md.').passed,true);
  assert.equal(privacy(f.root,f.original).passed,false);
  writeFileSync(join(f.root,'manifest.json'),'{}');assert.throws(()=>verify(f.root),/reproduction drift/);
});
test('checkpoint verification remains distinct from completion; strict CLI fails without private diagnostics',t=>{
  const f=fixture(t,{native:true});initialize(f.root,f.config);resumeReuse(f.root,{readHeadroom:ready});
  assert.equal(verify(f.root,{checkpoint:true}).complete,false);assert.throws(()=>verify(f.root),/incomplete/);
  const cli=spawnExited(process.execPath,['docs/research/design-map-depth/corpus.mjs','verify',f.root],{encoding:'utf8'});
  assert.equal(cli.status,1);assert.ok(!cli.stderr.includes(f.root));assert.match(cli.stderr,/corpus command failed/);
});
test('headroom block consumes no source or repair; resume completes in-progress source once',t=>{
  const f=fixture(t);initialize(f.root,f.config);
  const blocked=resumeReuse(f.root,{readHeadroom:()=>({block:[{code:'limit'}],models:{codex:{pct:100}}})});
  assert.equal(blocked.stop,'HEADROOM BLOCK');assert.deepEqual(blocked.counts,{pending:1});
  // A supplier drift interrupts after the in-progress checkpoint. Restore it and resume.
  writeFileSync(f.original,'changed');assert.throws(()=>resumeReuse(f.root,{readHeadroom:ready}),/original drift/);
  assert.deepEqual(progress(f.root).counts,{in_progress:1});writeFileSync(f.original,'synthetic archive');
  assert.equal(resumeReuse(f.root,{readHeadroom:ready}).processed,1);assert.equal(verify(f.root).complete,true);
});
test('unresolved structural gates are retained as flags; character failure is a fail',t=>{
  const f=fixture(t,{flagged:true});initialize(f.root,f.config);resumeReuse(f.root,{readHeadroom:ready});
  assert.deepEqual(progress(f.root).counts,{'pass-with-flags':1});assert.equal(verify(f.root).complete,true);
  const bad=structuredClone(f.result);bad.character.coverage=0.97;bad.character.passed=false;assert.equal(verdict(bad),'fail');
});
test('changed source evidence, terminal ledger appends and symlinks are refused',t=>{
  const f=fixture(t);initialize(f.root,f.config);resumeReuse(f.root,{readHeadroom:ready});
  const path=join(f.root,'sources/s01/counts.json'),before=readFileSync(path);writeFileSync(path,'[1,1,1]');
  assert.throws(()=>verify(f.root),/evidence drift/);writeFileSync(path,before);
  const ledger=join(f.root,'ledger.jsonl'),events=readFileSync(ledger,'utf8');writeFileSync(ledger,events+events.trim().split('\n').at(-1)+'\n');
  assert.throws(()=>verify(f.root),/terminal ledger/);writeFileSync(ledger,events);
  const root2=join(f.dir,'linked');mkdirSync(root2);symlinkSync(f.original,join(f.originals,'link.epub'));
  assert.throws(()=>initialize(root2,f.config),/symlink/);
});
test('incomplete all-pending inventory can snapshot and verify without canonical directories',t=>{
  const f=fixture(t);initialize(f.root,{roots:[f.originals]});snapshot(f.root);
  assert.equal(verify(f.root,{checkpoint:true}).complete,false);
});
test('setup interrupted before ledger publication resumes only an identical inventory',t=>{
  const f=fixture(t);initialize(f.root,f.config);rmSync(join(f.root,'ledger.jsonl'));
  writeFileSync(f.original,'changed');assert.throws(()=>initialize(f.root,f.config),/checkpoint bytes changed/);
  writeFileSync(f.original,'synthetic archive');assert.deepEqual(initialize(f.root,f.config).counts,{pending:1});
  assert.throws(()=>initialize(f.root,f.config),/already initialized/);
});

test('supplementary map aliases replay without rewriting source inventory or canonical bytes',t=>{
  const f=fixture(t,{native:true});initialize(f.root,f.config);resumeReuse(f.root,{readHeadroom:ready});
  const inventory=readFileSync(join(f.root,'inventory.json')),section=readFileSync(join(f.root,'canonical/s01/ch01/s01.md'));
  const index=join(f.dir,'map.json');writeFileSync(index,JSON.stringify([
    {code:'SYN-02',citations:[{book:'short-alias'}]},
    {code:'SYN-01',citations:[{book:'short-alias'},{book:'short-alias'}]},
    {code:'OTHER-01',citations:[{book:'different-source'}]}
  ]));
  const config={map_index:index,bindings:[{source_id:'s01',book:'short-alias',reason:'Reviewed title alias; edition equivalence unclaimed.'}]};
  assert.equal(bindMap(f.root,config).bound_sources,1);
  assert.deepEqual(json(f.root,'manifest.json').sources.find(s=>s.source_id==='s01').map_codes,['SYN-01','SYN-02']);
  assert.equal(verify(f.root,{checkpoint:true}).verified,true);
  assert.deepEqual(readFileSync(join(f.root,'inventory.json')),inventory);
  assert.deepEqual(readFileSync(join(f.root,'canonical/s01/ch01/s01.md')),section);
  assert.equal(bindMap(f.root,config).bound_sources,1);
  writeFileSync(join(f.root,'map-bindings/index.json'),'[]');
  assert.throws(()=>verify(f.root,{checkpoint:true}),/sealed bytes changed/);
});
test('supplementary map bindings reject unsupported aliases before publishing a freeze',t=>{
  const f=fixture(t);initialize(f.root,f.config);
  const index=join(f.dir,'map.json');writeFileSync(index,'[{"code":"SYN-01","citations":[{"book":"alias"}]}]');
  const valid={source_id:'s01',book:'alias',reason:'Explicit title binding'};
  for(const bindings of [[{...valid,book:'absent'}],[{...valid,source_id:'missing'}],[{...valid,reason:''}],[valid,valid]])
    assert.throws(()=>bindMap(f.root,{map_index:index,bindings}));
  assert.throws(()=>readFileSync(join(f.root,'map-bindings/freeze.json')),/ENOENT/);
  assert.equal(bindMap(f.root,{map_index:index,bindings:[valid]}).bound_sources,1);
  resumeReuse(f.root,{readHeadroom:ready});assert.equal(verify(f.root).complete,true);
  assert.throws(()=>bindMap(f.root,{map_index:index,bindings:[valid]}),/completed corpus/);
});

// Replace only the offline tokenizer process boundary. All converters, gates,
// repair proposals, packaging, ledger and verifier execute their real code.
const tokenize=(_python,_model,mode,texts)=>mode==='pin'?{name:'synthetic-word-boundary-tokenizer'}:texts.map(s=>(s.match(/\S+/g)??[]).length);
const nativeOptions={runtime:{python:'unused',model:'unused'},tokenize,readHeadroom:ready,limit:10};
function nativeFixture(t,documents) {
  const f=fixture(t);rmSync(f.original);
  for(const [name,bytes] of Object.entries(documents))writeFileSync(join(f.originals,name),bytes);
  initialize(f.root,{roots:[f.originals]});return f;
}
test('native Markdown preserves normalized bytes, literal headings and cells through canonical packaging',t=>{
  const raw='# Guide\r\n\r\n- first\r\n  - nested\r\n\r\n```txt\r\n# literal, not a heading\r\n    indented\r\n```\r\n\r\n| A | B |\r\n| --- | --- |\r\n| one | two |\r\n';
  const f=nativeFixture(t,{'guide.md':raw});
  const r=resumeNative(f.root,nativeOptions);assert.deepEqual(r.counts,{pass:1});assert.equal(r.proposals,0);
  assert.equal(verify(f.root).complete,true);
  const id=json(f.root,'manifest.json').sources[0].source_id,result=json(f.root,`sources/${id}/result.json`);
  assert.equal(result.sections.map(s=>s.body).join(''),raw.replaceAll('\r\n','\n'));
  assert.equal(result.heading.denominator,1);assert.equal(result.character.coverage,1);
  assert.deepEqual(result.sections[0].blocks.find(b=>b.type==='table').cells,[['A','B'],['one','two']]);
  assert.equal(readFileSync(join(f.root,`sources/${id}/isolated/original.md`),'utf8'),raw);
  assert.equal(privacy(f.root,'# literal, not a heading indented first nested').passed,true);
  const path=join(f.root,`canonical/${result.sections[0].section_id}.md`);
  writeFileSync(path,readFileSync(path,'utf8').replace('nested','changed'));
  assert.throws(()=>verify(f.root),/sealed bytes changed/);
});
test('corpus continues after conversion failure and unsupported legacy formats, retaining reasons',t=>{
  const f=nativeFixture(t,{'broken.epub':'not a ZIP','legacy.mobi':'opaque legacy bytes','valid.md':'# Retained\n\nComplete synthetic text.\n'});
  const result=resumeNative(f.root,nativeOptions);
  assert.deepEqual(result.counts,{fail:1,'unsupported-format':1,pass:1});assert.equal(result.done,true);
  assert.equal(verify(f.root).complete,true);assert.equal(privacy(f.root,'counts only').passed,true);
  const manifest=json(f.root,'manifest.json');
  assert.equal(manifest.sources.find(s=>s.status==='fail').reason,'native-conversion-failed');
  assert.match(readFileSync(join(f.root,'report.md'),'utf8'),/no-validated-lossless-conversion-path/);
});
test('unclosed Markdown fences remain flagged; unresolved proposals count and resume does not repeat them',t=>{
  const f=nativeFixture(t,{'open.md':'# Guide\n\n```txt\n# inside code\nremaining text\n'});
  const r=resumeNative(f.root,nativeOptions);assert.deepEqual(r.counts,{'pass-with-flags':1});assert.equal(r.proposals,1);
  assert.equal(verify(f.root).complete,true);
  const id=json(f.root,'manifest.json').sources[0].source_id,proposals=json(f.root,`sources/${id}/proposals.json`);
  assert.equal(proposals[0].status,'unresolved');assert.equal(proposals[0].diff,'');
  assert.equal(resumeNative(f.root,nativeOptions).processed,0);assert.equal(progress(f.root).proposals,1);
});
test('native interruption resumes frozen counts and isolated source without duplicate proposals',t=>{
  const f=nativeFixture(t,{'guide.md':'# Guide\n\nA complete native source.\n'});
  let counts=0;
  const interrupted=(...args)=>{if(args[2]==='count'&&++counts===2)throw new Error('synthetic process interruption');return tokenize(...args);};
  assert.throws(()=>resumeNative(f.root,{...nativeOptions,tokenize:interrupted}),/synthetic process interruption/);
  assert.deepEqual(progress(f.root).counts,{in_progress:1});
  assert.equal(resumeNative(f.root,nativeOptions).processed,1);assert.equal(verify(f.root).complete,true);
});
test('native headroom stop leaves source and proposal inventory untouched',t=>{
  const f=nativeFixture(t,{'guide.md':'# Guide\n'});
  const r=resumeNative(f.root,{...nativeOptions,readHeadroom:()=>({block:[{code:'limit'}]})});
  assert.equal(r.stop,'HEADROOM BLOCK');assert.deepEqual(r.counts,{pending:1});assert.equal(r.proposals,0);
});
test('structure proposals preserve source characters and obey remaining global and source limits',()=>{
  const input=markdownInput(Buffer.from('# Guide\n\nText\n'));
  const entry={source_id:'SRC-fixture',section_id:'SRC-fixture/ch01/s01',start:0,end:input.units.length,flags:[{type:'block'}]};
  const queue=Array.from({length:160},(_,i)=>({...entry,section_id:`SRC-fixture/ch01/s${i}`}));
  assert.equal(repairNative(input,queue,{},0).proposals.length,0);
  assert.equal(repairNative(input,queue,{},1).proposals.length,1);
  assert.equal(repairNative(input,queue,{},150).proposals.length,150);
  assert.throws(()=>repairNative(input,queue,{},151),/ceiling/);
  const after=repairNative(input,[entry],{},1).input;
  assert.equal(after.units.map(u=>u.raw).join(''),input.extracted);
});
test('native EPUB uses the isolated archive and replays all source gates',t=>{
  const f=fixture(t);rmSync(f.original);
  const script=`import sys,zipfile
with zipfile.ZipFile(sys.argv[1],'w') as z:
 z.writestr('META-INF/container.xml','<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>')
 z.writestr('book.opf','<package xmlns="http://www.idpf.org/2007/opf"><manifest><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>')
 z.writestr('chapter.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><body><h1 id="first" class="chapter-title">Guide</h1><p>Complete synthetic body.</p></body></html>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="chapter.xhtml#first">Guide</a></li></ol></nav></body></html>')
`;
  const converted=spawnExited('python3',['-I','-B','-c',script,f.original],{encoding:'utf8'});assert.equal(converted.status,0,converted.stderr);
  initialize(f.root,{roots:[f.originals]});const r=resumeNative(f.root,nativeOptions);
  assert.deepEqual(r.counts,{pass:1});assert.equal(verify(f.root).complete,true);
});

test('native PDF retains XML and layout evidence and reports missing independent heading references',t=>{
  if(spawnSync('pdftohtml',['-v']).error?.code==='ENOENT')return t.skip('requires local Poppler');
  const stream='BT /F1 20 Tf 72 720 Td (Synthetic Guide) Tj /F1 10 Tf 0 -30 Td (Complete synthetic paragraph with every original character retained.) Tj ET';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
  let pdf='%PDF-1.4\n';const offsets=[0];
  objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${o}\nendobj\n`;});
  const xref=Buffer.byteLength(pdf);pdf+=`xref\n0 6\n0000000000 65535 f \n`+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+
    `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const f=nativeFixture(t,{'guide.pdf':pdf}),r=resumeNative(f.root,nativeOptions);
  assert.deepEqual(r.counts,{'pass-with-flags':1});assert.equal(verify(f.root).complete,true);
  const id=json(f.root,'manifest.json').sources[0].source_id,result=json(f.root,`sources/${id}/result.json`);
  assert.equal(result.character.coverage,1);assert.equal(result.heading.assessed,false);
  assert.match(readFileSync(join(f.root,`sources/${id}/structure.xml`),'utf8'),/<page /);
});
