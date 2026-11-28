import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareAudits, selectProcessed, select, stratum, window, weakest, wilson, validateAudit, summarize, renderTables, sha, SEED } from '../docs/research/design-map-faithfulness/audit.mjs';

const read = name => JSON.parse(readFileSync(`docs/research/design-map-faithfulness/${name}.json`, 'utf8'));
const sample = read('sample'), grades = read('grades');
const report = readFileSync('docs/research/design-map-faithfulness.md', 'utf8');

test('seeded allocation covers small strata and is independent of map enumeration order', () => {
  const entries = Array.from({length: 30}, (_, i) => ({code: `C${i}`, domain: i < 20 ? 'code' : 'data', citations: [{book:'one'}, ...(i % 5 === 0 ? [{book:'two'}] : [])]}));
  const chosen = select(entries, 'allocation-fixture', 16);
  assert.deepEqual(chosen, select([...entries].reverse(), 'allocation-fixture', 16));
  assert.equal(chosen.entries.length, 16);
  assert.deepEqual(chosen.strata.map(s => [s.key,s.population,s.n]), [
    ['code/merged',4,3], ['code/single-book',16,7], ['data/merged',2,2], ['data/single-book',8,4],
  ]);
  assert.notDeepEqual(chosen.entries.map(e => e.code), select(entries, 'another-seed', 16).entries.map(e => e.code));
  assert.throws(() => select(entries, 'seed', 7), /bounds/);
  assert.equal(stratum({domain:'code',citations:[{book:'one'},{book:'one'}]}), 'code/single-book');
});

test('source windows include cited endpoints and exactly twenty context lines with boundary clipping', () => {
  const lines = Array.from({length:100}, (_, i) => String(i+1));
  const w = window(lines,{lines:[30,35]});
  assert.deepEqual([w.start,w.end], [10,55]);
  assert.equal(w.text.split('\n').length,46);
  assert.equal(w.text.split('\n')[20], '30');
  assert.deepEqual(window(lines,{lines:[1,1]}), {start:1,end:21,text:lines.slice(0,21).join('\n')});
  assert.deepEqual([window(lines,{lines:[100,100]}).start,window(lines,{lines:[100,100]}).end], [80,100]);
  for (const range of [[0,1],[4,3],[1,101],[1.5,3]]) assert.throws(() => window(lines,{lines:range}), /outside/);
});

test('Wilson intervals use the score formula including all-success and zero-success samples', () => {
  const mid = wilson(50,100);
  assert.ok(Math.abs(mid.low - 0.4038315303659957) < 1e-12);
  assert.ok(Math.abs(mid.high - 0.5961684696340044) < 1e-12);
  assert.equal(wilson(0,2).low,0);
  assert.ok(Math.abs(wilson(0,2).high - 0.6576197724933469) < 1e-12);
  assert.equal(wilson(2,2).high,1);
  assert.ok(Math.abs(wilson(2,2).low - (1-wilson(0,2).high)) < 1e-12);
  for (const [k,n] of [[1,0],[-1,5],[6,5],[0.5,5]]) assert.throws(() => wilson(k,n));
});

test('frozen sample and judgments cover every entry, citation and crossed stratum', () => {
  assert.equal(sample.seed,SEED);
  assert.equal(grades.seed,sample.seed);
  assert.equal(grades.map_hash,sample.map_hash);
  assert.equal(sample.metadata_hash,sample.map_hash);
  assert.equal(sample.population,10991);
  assert.equal(sample.entries.length,200);
  assert.equal(new Set(sample.entries.map(e => e.code)).size,200);
  assert.equal(sample.strata.length,24);
  assert.equal(sample.strata.reduce((n,s) => n+s.population,0),sample.population);
  assert.equal(sample.entries.reduce((n,e) => n+e.citations.length,0),251);
  for (const s of sample.strata) {
    assert.equal(sample.entries.filter(e => e.stratum === s.key).length,s.n);
    assert.ok(s.n >= 2 && s.n <= s.population);
  }
  for (const e of sample.entries) {
    assert.equal(e.rank,sha(`${SEED}\n${e.code}`));
    assert.equal(e.stratum,stratum(e));
    for (const c of e.citations) {
      assert.match(c.source_sha256,/^[a-f0-9]{64}$/);
      assert.match(c.window_sha256,/^[a-f0-9]{64}$/);
      assert.equal(c.read_range[0],Math.max(1,c.lines[0]-20));
      assert.ok(c.read_range[1] >= c.lines[1] && c.read_range[1] <= c.lines[1]+20);
    }
  }
  validateAudit(sample,grades.entries);
});

test('aggregation rejects missing, extra, duplicate, invalid or silently altered judgments', () => {
  assert.equal(weakest(['faithful','unsupported','partial']), 'unsupported');
  assert.equal(weakest(['contradicted','unsupported']), 'contradicted');
  assert.throws(() => weakest([]));
  assert.throws(() => weakest(['excellent']));
  const mutate = fn => { const rows=structuredClone(grades.entries); fn(rows); assert.throws(() => summarize(sample,rows)); };
  mutate(rows => rows.pop());
  mutate(rows => rows.push(rows[0]));
  mutate(rows => rows[1] = rows[0]);
  mutate(rows => rows[0].code = 'UNKNOWN');
  mutate(rows => rows[0].citations.pop());
  mutate(rows => rows[0].citations[0].directive = 'excellent');
  mutate(rows => rows[0].citations[0].reason = '');
  mutate(rows => rows[0].citations[0].location = 'maybe');
  mutate(rows => rows[0].citations[0].citation.lines[0]++);
  mutate(rows => rows[0].overall = rows[0].overall === 'faithful' ? 'partial' : 'faithful');
});

test('report tables and every severe finding stay tied to the committed grades', () => {
  const stats = summarize(sample,grades.entries);
  assert.deepEqual(Object.values(stats[0].overall).map(x => x.k),[123,67,7,3]);
  assert.equal(stats[0].severe.k,10);
  assert.equal(stats[0].severe.rate > 0.05,false);
  const generated=report.split('<!-- BEGIN GENERATED GRADE TABLES -->\n')[1].split('\n<!-- END GENERATED GRADE TABLES -->')[0];
  assert.equal(generated,renderTables(sample,grades.entries));
  const findings=report.split('### Every unsupported or contradicted entry')[1].split('### Error modes')[0];
  const expected=grades.entries.filter(e=>['unsupported','contradicted'].includes(e.overall));
  assert.deepEqual([...findings.matchAll(/\| `([^`]+)` \|/g)].map(m=>m[1]),expected.map(e=>e.code));
  for(const e of expected) for(const c of e.citations) if(['unsupported','contradicted'].some(g=>[c.directive,c.rationale].includes(g))) assert.ok(findings.includes(c.reason),e.code);
  assert.ok(report.indexOf('Repair rule') < report.indexOf('## Results'));
  assert.ok(report.includes('does **not** exceed five percent'));
});


test('processed sampling freezes eligibility and refuses unknown or duplicate codes', () => {
  const entries = Array.from({length:12}, (_,i) => ({code:`P${i}`,domain:'code',citations:[{book:'one'}]}));
  const codes = entries.slice(0,8).map(e=>e.code);
  const chosen = selectProcessed(entries,codes,'paired-seed',5);
  assert.equal(chosen.population,8);
  assert.equal(chosen.entries.length,5);
  assert.ok(chosen.entries.every(e=>codes.includes(e.code)));
  assert.deepEqual(chosen,selectProcessed([...entries].reverse(),[...codes].reverse(),'paired-seed',5));
  assert.throws(()=>selectProcessed(entries,[...codes,codes[0]],'seed',5),/duplicate/);
  assert.throws(()=>selectProcessed(entries,[...codes,'unknown'],'seed',5),/unknown/);
  assert.throws(()=>selectProcessed(entries,{},'seed',5),/array/);
});


test('paired comparison enforces identical windows and detects component as well as overall regressions', () => {
  const s = {entries:sample.entries.slice(0,2),strata:[]};
  const make = (d,r) => s.entries.map(e => ({code:e.code,stratum:e.stratum,
    citations:e.citations.map((c,i)=>({citation_index:i,citation:c,directive:d,rationale:r,location:'locates',mode:'fixture',reason:'Explicit fixture judgment.'})),
    directive:d,rationale:r,overall:weakest([d,r]),citation:'locates'}));
  const before = make('partial','faithful'), after = make('faithful','faithful');
  let c = compareAudits(s,before,s,after);
  assert.equal(c.keep,true);
  assert.equal(c.improved,2);
  assert.equal(c.transitions.partial.faithful,2);
  assert.equal(c.worsened.length,0);
  assert.equal(compareAudits(s,before,s,before).keep,false);
  c = compareAudits(s,after,s,make('faithful','unsupported'));
  assert.equal(c.keep,false);
  assert.equal(c.worsened.length,2);
  assert.deepEqual(c.worsened[0].fields,['rationale','overall']);
  c = compareAudits(s,make('partial','faithful'),s,make('partial','partial'));
  assert.equal(c.worsened.length,2);
  assert.equal(c.worsenedOverall,0);
  assert.deepEqual(c.worsened[0].fields,['rationale']);
  const perWindowBefore=make('partial','faithful'), perWindowAfter=structuredClone(perWindowBefore);
  assert.ok(perWindowBefore[0].citations.length>1);
  perWindowBefore[0].citations[0].directive='faithful';
  c=compareAudits(s,perWindowBefore,s,perWindowAfter);
  assert.equal(c.worsened.length,1);
  assert.deepEqual(c.worsened[0].fields,[]);
  assert.deepEqual(c.worsened[0].citations,[{index:0,fields:['directive']}]);
  const wrong = structuredClone(s); wrong.entries[0].citations[0].lines[0]++;
  assert.throws(()=>compareAudits(s,before,wrong,after),/paired/);
  const missing = structuredClone(s); missing.entries.pop();
  assert.throws(()=>compareAudits(s,before,missing,after),/paired/);
  assert.throws(()=>compareAudits(s,before,{...s,seed:'another-seed'},after),/paired/);
});


test('paired snapshots reproduce selection from the frozen processed population and preserve source windows', () => {
  const a=read('paired-original-sample'), b=read('paired-repaired-sample'), protocol=read('paired-protocol');
  assert.notEqual(a.seed,SEED);
  assert.equal(a.seed,'RS-MV85NF5KKJWY-paired-20261015');
  assert.equal(a.entries.length,150);
  assert.equal(a.strata.length,24);
  assert.deepEqual(a.eligible,b.eligible);
  assert.deepEqual(a.strata,b.strata);
  assert.equal(a.population,protocol.processed_count);
  assert.equal(a.population,a.eligible.length);
  assert.equal(new Set(a.eligible.map(e=>e.code)).size,a.population);
  const selected=select(a.eligible,a.seed,150);
  assert.deepEqual(a.entries.map(e=>[e.code,e.rank,e.stratum]),selected.entries.map(e=>[e.code,e.rank,e.stratum]));
  assert.deepEqual(a.strata,selected.strata);
  assert.equal(protocol.eligible_codes_sha256,sha(JSON.stringify(a.eligible.map(e=>e.code))));
  assert.deepEqual(a.entries.map(e=>[e.code,e.stratum,e.citations]),b.entries.map(e=>[e.code,e.stratum,e.citations]));
  assert.equal(a.map_hash,sample.map_hash);
  assert.notEqual(a.map_hash,b.map_hash);
  for(const version of ['original','repaired']) {
    const file=protocol.snapshots[version];
    assert.equal(file.sha256,sha(readFileSync(`docs/research/design-map-faithfulness/${file.file}`)));
  }
  assert.equal(a.entries.reduce((n,e)=>n+e.citations.length,0),226);
  assert.equal(a.entries.filter(e=>e.stratum.endsWith('/merged')).length,37);
  assert.ok(report.includes('37 merged and 113 single-book entries, 226 windows per version'));
  assert.ok(report.indexOf('Comparison rule: keep the repair')>report.indexOf('## Results'));
  assert.equal(sha(report.split('\n## Paired audit of the repaired map')[0]),protocol.baseline_report_sha256);
});


test('paired grades cover both maps, balance masked graders, and reproduce reported decisions and regressions', () => {
  const a=read('paired-original-sample'),b=read('paired-repaired-sample');
  const ga=read('paired-original-grades'),gb=read('paired-repaired-grades');
  const protocol=read('paired-protocol');
  for(const [snapshot,judgments] of [[a,ga],[b,gb]]) {
    assert.equal(judgments.seed,snapshot.seed);
    assert.equal(judgments.map_hash,snapshot.map_hash);
    validateAudit(snapshot,judgments.entries);
    for(const auditor of ['grader-1','grader-2','grader-3'])assert.equal(judgments.entries.filter(e=>e.auditor===auditor).length,50);
  }
  for(let i=0;i<150;i++)assert.notEqual(ga.entries[i].auditor,gb.entries[i].auditor);
  for(let i=0;i<3;i++) {
    const entries=[...a.entries.slice(i*50,(i+1)*50),...b.entries.slice(((i+1)%3)*50,((i+1)%3+1)*50)];
    entries.sort((x,y)=>sha('masked-order\n'+x.code).localeCompare(sha('masked-order\n'+y.code)));
    assert.equal(sha(JSON.stringify({seed:a.seed,entries},null,2)+'\n'),protocol.packets[i].sha256);
    assert.equal(new Set(entries.map(e=>e.code)).size,100);
  }
  const result=compareAudits(a,ga.entries,b,gb.entries);
  assert.deepEqual(read('paired-results'),result);
  const cli=execFileSync(process.execPath,['docs/research/design-map-faithfulness/audit.mjs','compare',
    '--sample','docs/research/design-map-faithfulness/paired-original-sample.json',
    '--grades','docs/research/design-map-faithfulness/paired-original-grades.json',
    '--repaired-sample','docs/research/design-map-faithfulness/paired-repaired-sample.json',
    '--repaired-grades','docs/research/design-map-faithfulness/paired-repaired-grades.json'],{encoding:'utf8'});
  assert.deepEqual(JSON.parse(cli),result);
  assert.ok(report.includes(`Decision under the prespecified rule: ${result.keep?'keep':'do not keep'} the repair.`));
  assert.ok(report.indexOf('Comparison rule: keep the repair')<report.indexOf('### Paired results'));
  const between=marker=>report.split(`<!-- BEGIN ${marker} -->\n`)[1].split(`\n<!-- END ${marker} -->`)[0];
  for(const [version,snapshot,judgments] of [['ORIGINAL',a,ga],['REPAIRED',b,gb]]) {
    assert.equal(between(`PAIRED ${version} TABLE`),renderTables(snapshot,judgments.entries).split('### Weakest overall grades\n\n')[1].split('\n\n### Citation grades')[0]);
  }
  const declines=between('PAIRED REGRESSIONS');
  assert.deepEqual([...declines.matchAll(/\| `([^`]+)` \|/g)].map(m=>m[1]),result.worsened.map(e=>e.code));
  for(const w of result.worsened) {
    assert.ok(declines.includes(`| ${w.before} → ${w.after} | ${w.fields.join(', ')||'none'} | ${w.citations.map(c=>`${c.index}: ${c.fields.join(', ')}`).join('; ')} | ${w.text_changed?'yes':'no'} |`));
  }
  const cell=x=>`${x.k}/${x.n}: ${(100*x.rate).toFixed(1)}% [${(100*x.low).toFixed(1)}, ${(100*x.high).toFixed(1)}]`;
  const summary=between('PAIRED SUMMARY');
  for(const stat of [summarize(sample,grades.entries)[0],result.original[0],result.repaired[0]]) {
    for(const g of ['faithful','partial','unsupported','contradicted'])assert.ok(summary.includes(cell(stat.overall[g])));
    assert.ok(summary.includes(cell(stat.severe)));
  }
  const changed=a.entries.map((e,i)=>['directive','rationale'].some(f=>e[f]!==b.entries[i][f]));
  assert.equal(changed.filter(Boolean).length,103);
  assert.equal(result.worsened.filter(e=>e.text_changed).length,5);
  assert.equal(result.worsened.filter(e=>!e.text_changed).length,4);
  assert.equal(gb.entries.filter(e=>['unsupported','contradicted'].includes(e.overall)).length,4);
  assert.ok(report.includes('103 have changed directive or rationale text and 47 are unchanged'));
  const improvedChanged=ga.entries.filter((e,i)=>changed[i]&&['faithful','partial','unsupported','contradicted'].indexOf(gb.entries[i].overall)<['faithful','partial','unsupported','contradicted'].indexOf(e.overall)).length;
  assert.equal(improvedChanged,34);
  assert.equal(result.worsened.filter(e=>e.text_changed&&e.fields.includes('overall')).length,0);
  const matrix=between('PAIRED TRANSITIONS');
  for(const [from,row] of Object.entries(result.transitions))assert.ok(matrix.includes(`| ${from} | ${Object.values(row).join(' | ')} |`));
});
