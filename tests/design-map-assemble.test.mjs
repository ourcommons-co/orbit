import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, existsSync, cpSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { makeProject } from './helpers/project.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const repo = join(import.meta.dirname, '..'), cli = join(repo, 'ops/design_map.mjs');
const shQuote = value => "'" + value.replaceAll("'", "'\\''") + "'";
const entry = (code, domain, i) => ({code,title:`Rule ${code}`,kind:'rule',domain,source_form:'prose',
  directive: i%2 ? 'Check identity before acting.' : 'Wait for readiness before publishing.',rationale:'Silent assumptions cause errors.',problem:'',applies_when:'A boundary is crossed.',
  does_not_apply_when:'',trade_off:'',check:'A mismatch fails before an effect.',anti_pattern:'',tags:['readiness'],confidence:'stated',
  citations:[{book:'Fixture rules',file:'rules.md',chapter:'1',lines:[1,4]}]});
// Two built maps as the live intake has them: the book map's entries and trade-offs, and the RFC map's.
function fixture(t, {embedBody} = {}) {
  const root = makeProject({prefix:'orbit-design-assemble-'}), home = join(root,'home'), live = join(root,'serve','live');
  mkdirSync(home); t.after(()=>rmSync(root,{recursive:true,force:true}));
  const env = {...withoutOrbitEnv(), HOME:home};
  const stub = join(root,'embed stub.mjs'), log = join(root,'embed-input.jsonl');
  writeFileSync(stub,`import {readFileSync,appendFileSync} from 'node:fs';
const rows=readFileSync(0,'utf8').trim().split('\\n').map(JSON.parse);
appendFileSync(${JSON.stringify(log)},rows.map(r=>JSON.stringify(r)).join('\\n')+'\\n');
${embedBody??`for(const row of rows)console.log(JSON.stringify({vector:/readiness/i.test(row.text)?[3,0]:[0,2]}));`}
`);
  const command = `${shQuote(process.execPath)} ${shQuote(stub)}`;
  const config = (embed={}) => {
    const file=join(root,'.orbit/config.json'), cfg=JSON.parse(readFileSync(file));
    writeFileSync(file,JSON.stringify({...cfg,designMap:{dir:live,embed:{command,model:'fixture-model',...embed}}}));
  };
  config();
  function put(dir, e, file=join(dir,'entries',e.domain,e.code+'.md')) { mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,'---\n'+stringify(e)+'---\n\n# '+e.title+'\n'); return file; }
  const books = join(root,'books'), rfcs = join(root,'rfcs');
  const bookEntries = [entry('BOOK-1-FIRST','concurrency',0),entry('BOOK-2-SECOND','security',1),entry('BOOK-3-THIRD','concurrency',0)];
  const rfcEntries = [entry('RFC9991-2-VALIDATE','security',1),entry('RFC9991-A.1-PAD','performance',0)];
  bookEntries.forEach(e=>put(books,e)); rfcEntries.forEach(e=>put(rfcs,e));
  mkdirSync(join(books,'trade-offs')); mkdirSync(join(rfcs,'trade-offs'));
  writeFileSync(join(books,'trade-offs','security.md'),'# Security trade-offs\n\n| Topic | A | B |\n| --- | --- | --- |\n| books | x | y |\n');
  writeFileSync(join(rfcs,'trade-offs','security.md'),'# Security trade-offs\n\n| Topic | A | B |\n| --- | --- | --- |\n| rfcs | p | q |\n');
  writeFileSync(join(books,'trade-offs','concurrency.md'),'# Concurrency\n\nOnly in books.\n');
  writeFileSync(join(books,'map.json'),JSON.stringify({hash:'a'.repeat(64),entries:3,held_out:['BOOK-1-FIRST']}));
  const run = (...args)=>spawnExited(process.execPath,[cli,...args],{env,cwd:root,encoding:'utf8'});
  const snapshot = dir=>Object.fromEntries(readdirSync(dir,{recursive:true}).sort().map(f=>[f,statSync(join(dir,f)).isFile()?readFileSync(join(dir,f),'utf8'):null]));
  return {root,env,live,books,rfcs,bookEntries,rfcEntries,put,run,log,config,snapshot,temps:()=>readdirSync(root).filter(n=>n.startsWith('.design-assemble-'))};
}
const ok = r => { assert.equal(r.status,0,r.stderr||r.stdout); return r.stdout.trim(); };
const refused = (r,pattern) => { assert.equal(r.status,1,r.stdout);assert.match(r.stderr,pattern);return r; };

test('assemble copies both inputs, skips the repair log drops, merges trade-offs under one heading per input, records provenance, then splits, embeds and lints',t=>{
  const f=fixture(t),out=join(f.root,'serve','next'),before=[f.snapshot(f.books),f.snapshot(f.rfcs)];
  writeFileSync(join(f.root,'repair.jsonl'),JSON.stringify({code:'BOOK-3-THIRD',action:'drop',reason:'unsupported'})+'\n\n'+JSON.stringify({code:'BOOK-2-SECOND',action:'rewrite'})+'\n');
  writeFileSync(join(f.root,'repair-2.jsonl'),JSON.stringify({code:'RFC9991-2-VALIDATE',action:'drop'})+'\n');
  const result=JSON.parse(ok(f.run('assemble','--out',out,f.books,f.rfcs,'--drop-log',join(f.root,'repair.jsonl'),'--drop-log',join(f.root,'repair-2.jsonl'),'--seed','7','--held-out','50')));
  assert.deepEqual(readdirSync(join(out,'entries'),{recursive:true}).filter(p=>p.endsWith('.md')).sort(),
    ['concurrency/BOOK-1-FIRST.md','performance/RFC9991-A.1-PAD.md','security/BOOK-2-SECOND.md']);
  assert.equal(readFileSync(join(out,'entries/performance/RFC9991-A.1-PAD.md'),'utf8'),readFileSync(join(f.rfcs,'entries/performance/RFC9991-A.1-PAD.md'),'utf8'));
  assert.equal(readFileSync(join(out,'trade-offs/security.md'),'utf8'),
    '# Security trade-offs\n\n## books\n\n| Topic | A | B |\n| --- | --- | --- |\n| books | x | y |\n\n## rfcs\n\n| Topic | A | B |\n| --- | --- | --- |\n| rfcs | p | q |\n');
  assert.equal(readFileSync(join(out,'trade-offs/concurrency.md'),'utf8'),'# Concurrency\n\n## books\n\nOnly in books.\n');
  const meta=JSON.parse(readFileSync(join(out,'map.json')));
  // The book map's own map.json hash (the one evaluations pin); the RFC map was never hashed, so its entry hash.
  assert.deepEqual(meta.assembled_from,[{name:'books',hash:'a'.repeat(64),entries:2,dropped:1},{name:'rfcs',hash:meta.assembled_from[1].hash,entries:1,dropped:1}]);
  assert.match(meta.assembled_from[1].hash,/^[a-f0-9]{64}$/);
  assert.equal(meta.entries,3);assert.deepEqual(meta.per_domain,{concurrency:1,performance:1,security:1});
  assert.equal(meta.dropped_by_repair,2);assert.deepEqual(JSON.parse(readFileSync(join(out,'dropped-by-repair.json'))),['BOOK-3-THIRD','RFC9991-2-VALIDATE']);
  assert.equal(meta.seed,7);assert.equal(meta.held_out_pct,50);assert.equal(meta.held_out.length,1);assert.equal(meta.split_hash,meta.hash);
  assert.ok(!meta.held_out.includes('BOOK-3-THIRD'));assert.match(meta.written,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  const embeddings=JSON.parse(readFileSync(join(out,'index-embeddings.json')));
  assert.equal(embeddings.hash,meta.hash);assert.equal(embeddings.model,'fixture-model');assert.deepEqual(embeddings.codes,['BOOK-1-FIRST','BOOK-2-SECOND','RFC9991-A.1-PAD']);
  assert.equal(readFileSync(f.log,'utf8').trim().split('\n').length,3);
  const {hash,seed,held_out_pct,split_hash,held_out,...written}=meta;
  assert.deepEqual(result,{out,...written,held_out:1,embedded:'fixture-model'});
  ok(f.run('lint','--dir',out));assert.deepEqual(f.temps(),[]);
  // Inputs are read, never written: no indexes or metadata appeared in them.
  assert.deepEqual([f.snapshot(f.books),f.snapshot(f.rfcs)],before);
});

test('assemble uses the configured split defaults (seed 20261014, 10 percent held out) and refuses an existing output',t=>{
  const f=fixture(t),out=join(f.root,'next');
  JSON.parse(ok(f.run('assemble','--out',out,f.books,f.rfcs)));
  const meta=JSON.parse(readFileSync(join(out,'map.json')));
  assert.equal(meta.seed,20261014);assert.equal(meta.held_out_pct,10);assert.equal(meta.entries,5);
  refused(f.run('assemble','--out',out,f.books,f.rfcs),/output exists/);
  refused(f.run('assemble','--out',join(f.books,'nested'),f.books,f.rfcs),/overlaps an input/);
  refused(f.run('assemble','--out',join(f.root,'other'),f.books,f.books),/named twice/);
  for(const dir of [f.books,f.rfcs])assert.ok(!existsSync(join(dir,'index.json')));
});

test('assemble refuses a code present in two inputs and leaves nothing behind',t=>{
  const f=fixture(t),out=join(f.root,'next');
  f.put(f.rfcs,{...f.bookEntries[1]});
  const r=refused(f.run('assemble','--out',out,f.books,f.rfcs),/BOOK-2-SECOND is in both books and rfcs/);
  assert.ok(!existsSync(out));assert.deepEqual(f.temps(),[]);assert.ok(!existsSync(f.log));
  assert.ok(!r.stdout.trim());
});

test('a failing lint, or a failing embed, leaves no output folder and no temporary sibling',t=>{
  const f=fixture(t),out=join(f.root,'next');
  f.put(f.rfcs,{...f.rfcEntries[0],code:'RFC9991-2-WRONG_FILE'},join(f.rfcs,'entries/security/RFC9991-2-OTHER.md'));
  refused(f.run('assemble','--out',out,f.books,f.rfcs),/rfcs: entries\/security\/RFC9991-2-OTHER.md: code must match/);
  assert.ok(!existsSync(out));assert.deepEqual(f.temps(),[]);
  rmSync(join(f.rfcs,'entries/security/RFC9991-2-OTHER.md'));
  const g=fixture(t,{embedBody:'process.exit(3);'}),gout=join(g.root,'next');
  refused(g.run('assemble','--out',gout,g.books,g.rfcs),/embedding command failed/);
  assert.ok(!existsSync(gout));assert.deepEqual(g.temps(),[]);
  const result=JSON.parse(ok(g.run('assemble','--out',gout,g.books,g.rfcs,'--no-embed')));
  assert.equal(result.embedded,null);assert.ok(!existsSync(join(gout,'index-embeddings.json')));assert.ok(existsSync(join(gout,'index.json')));
});

test('swap refuses a new map whose embeddings are missing, stale or from another model, and moves nothing',t=>{
  const f=fixture(t),next=join(f.root,'serve','next');
  ok(f.run('assemble','--out',next,f.books,f.rfcs,'--no-embed'));
  refused(f.run('swap',next,f.live),/embeddings are missing, stale/);
  ok(f.run('embed','--dir',next));
  f.put(next,{...f.bookEntries[0],rationale:'Changed after embedding.'});
  refused(f.run('swap',next,f.live),/embeddings are missing, stale/);
  ok(f.run('embed','--dir',next));f.config({model:'other-model'});
  refused(f.run('swap',next,f.live),/embeddings are missing, stale/);
  assert.ok(!existsSync(f.live));assert.ok(existsSync(join(next,'map.json')));
  f.config();refused(f.run('swap',next,next),/same folder/);
  refused(f.run('swap',next,f.live,'--force'),/unknown or duplicate option/);
});

test('swap renames the new map into the live path, keeps the previous map beside it, and takes an empty live path as a first install',t=>{
  const f=fixture(t),first=join(f.root,'serve','first'),second=join(f.root,'serve','second');
  ok(f.run('assemble','--out',first,f.books));
  assert.match(ok(f.run('swap',first,f.live)),/Swapped .*live \(no previous map\)/);
  assert.ok(!existsSync(first));assert.equal(JSON.parse(readFileSync(join(f.live,'map.json'))).entries,3);
  ok(f.run('assemble','--out',second,f.books,f.rfcs));
  const out=ok(f.run('swap',second,f.live)),previous=out.match(/previous map kept at (.*)\)$/)[1];
  assert.match(previous,new RegExp(`^${f.live.replaceAll('.','\\.')}-prev-\\d{8}T\\d{6}$`));
  assert.equal(JSON.parse(readFileSync(join(previous,'map.json'))).entries,3);
  assert.equal(JSON.parse(readFileSync(join(f.live,'map.json'))).entries,5);assert.ok(!existsSync(second));
  ok(f.run('lint'));ok(f.run('search','--hybrid','readiness'));
  // The configured path never changed, and a map served from it is the one the config's embed settings match.
  assert.deepEqual(readdirSync(join(f.root,'serve')).sort(),['live',`live-prev-${previous.split('-prev-')[1]}`]);
  cpSync(previous,second,{recursive:true});writeFileSync(join(f.root,'serve','file'),'not a map\n');
  refused(f.run('swap',second,join(f.root,'serve','file')),/live map must be a folder/);assert.ok(existsSync(join(second,'map.json')));
});

// A served map that is a clone (DESIGN-MAP.md, Sharing an outside map between machines) holds these beside its entries.
const repoFiles = ['.git', '.gitattributes', '.gitignore'];
function cloneLive(f, first) {
  ok(f.run('assemble','--out',first,f.books));ok(f.run('swap',first,f.live));
  mkdirSync(join(f.live,'.git','refs'),{recursive:true});writeFileSync(join(f.live,'.git','HEAD'),'ref: refs/heads/main\n');
  writeFileSync(join(f.live,'.gitignore'),'index*.json\n');writeFileSync(join(f.live,'.gitattributes'),'*.md text\n');
}
const repoFilesIn = dir => repoFiles.filter(n=>existsSync(join(dir,n)));

test('swap carries the live clone\'s .git, .gitignore and .gitattributes into the new map, and back again on a rollback swap',t=>{
  const f=fixture(t),second=join(f.root,'serve','second');
  cloneLive(f,join(f.root,'serve','first'));
  ok(f.run('assemble','--out',second,f.books,f.rfcs));
  const previous=ok(f.run('swap',second,f.live)).match(/previous map kept at (.*)\)$/)[1];
  assert.deepEqual(repoFilesIn(f.live),repoFiles);assert.deepEqual(repoFilesIn(previous),[]);
  assert.equal(readFileSync(join(f.live,'.git','HEAD'),'utf8'),'ref: refs/heads/main\n');
  assert.equal(readFileSync(join(f.live,'.gitignore'),'utf8'),'index*.json\n');
  assert.equal(JSON.parse(readFileSync(join(f.live,'map.json'))).entries,5);
  ok(f.run('lint'));
  // Rolling back is the same swap: the repository files follow the live name again.
  const back=join(f.root,'serve','back');cpSync(previous,back,{recursive:true});rmSync(previous,{recursive:true});
  const again=ok(f.run('swap',back,f.live)).match(/previous map kept at (.*)\)$/)[1];
  assert.deepEqual(repoFilesIn(f.live),repoFiles);assert.deepEqual(repoFilesIn(again),[]);
  assert.equal(JSON.parse(readFileSync(join(f.live,'map.json'))).entries,3);
  assert.equal(readFileSync(join(f.live,'.gitattributes'),'utf8'),'*.md text\n');
});

test('swap refuses a new map that already has its own .git, and moves nothing',t=>{
  const f=fixture(t),second=join(f.root,'serve','second');
  cloneLive(f,join(f.root,'serve','first'));
  ok(f.run('assemble','--out',second,f.books,f.rfcs));mkdirSync(join(second,'.git'));
  const before=[f.snapshot(f.live),f.snapshot(second)];
  refused(f.run('swap',second,f.live),/already has its own \.git/);
  assert.deepEqual([f.snapshot(f.live),f.snapshot(second)],before);
  assert.deepEqual(readdirSync(join(f.root,'serve')).sort(),['live','second']);
});
