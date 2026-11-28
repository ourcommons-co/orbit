import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeProject } from './helpers/project.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { mintBrief } from '../ops/backlog_mint_brief.mjs';
import { renderBrief } from '../ops/brainstorm_brief.mjs';
import { brainstormProject, launch } from '../ops/brainstorm.mjs';
import { renderEinsteinBrief } from '../ops/einstein_brief.mjs';
import { stringify } from 'yaml';
import { designMapBrief, taskDomains } from '../lib/design-map-brief.mjs';
import * as mapBrief from '../lib/design-map-brief.mjs';
import { programBrief } from '../chain/program_brief.mjs';
import { commandHash } from '../ops/design_map_embeddings.mjs';
import { mapHash, readMap } from '../ops/design_map.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const repo = join(import.meta.dirname, '..');
function fixture(t) {
  const root = makeProject({ patch: c => { c.designMap = { dir: 'map' }; } });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'map');
  cpSync(join(repo, 'templates/design-map'), dir, { recursive: true });
  writeFileSync(join(dir, 'index.json'), '[]\n');
  const home = join(root, 'home');
  mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home, ORBIT_MAIN: root };
  const cli = (script, args, input) => spawnExited(process.execPath, [join(repo, script), ...args], { cwd: root, env, input, encoding: 'utf8' });
  return { root, dir, env, cli };
}
// Use the real embed CLI and a tiny offline provider. After indexing, any provider start
// leaves evidence: brief generation must inspect metadata without starting it again.
function embeddedFixture(t) {
  const f = fixture(t);
  const command = `"${process.execPath}" stub-embed.mjs`;
  writeFileSync(join(f.root, 'stub-embed.mjs'), `
import { readFileSync, writeFileSync } from 'node:fs';
writeFileSync(${JSON.stringify(join(f.root, 'provider-started'))}, 'yes');
for (const line of readFileSync(0, 'utf8').trim().split('\\n')) {
  const request = JSON.parse(line);
  if (request.model !== 'fixture-model') process.exit(2);
  console.log(JSON.stringify({ vector: [1, 0] }));
}
`);
  const configFile = join(f.root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile));
  config.designMap.embed = { model: 'fixture-model', command };
  writeFileSync(configFile, JSON.stringify(config));
  const result = f.cli('ops/design_map.mjs', ['embed']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  rmSync(join(f.root, 'provider-started'));
  return { ...f, p: loadProject(f.root), saved: JSON.parse(readFileSync(join(f.dir, 'index-embeddings.json'))) };
}

const mint = f => ({ id: 'NF-ABCDEFGHIJKL', branch: 'chore/mint-fixture', worktree: f.root, title: 'Fixture', domains: ['concurrency'] });
const brainstorm = f => ({ agent: 'claude', topic: 'Fixture', sha: 'abc123', note: join(f.root, 'note.md'), ops: join(repo, 'ops'), main: f.root, designMap: { dir: f.dir }, domains: ['concurrency'] });

test('mint and brainstorm carry only the search pointer even with requested domains', t => {
  const f = fixture(t);
  for (const body of [mintBrief(mint(f), f.env), renderBrief(brainstorm(f))]) {
    assert.ok(body.includes(`Design map: ${f.dir};`));
    assert.match(body, /orbit design-map search/);
    assert.match(body, /MCP.*design-map.*search.*when registered/);
    assert.doesNotMatch(body, /GEN-\d+-[A-Z_]+:/);
  }
  const project = brainstormProject(loadProject(f.root));
  const launched = launch({ ...brainstorm(f), project, dir: f.root, wt: f.root, ideas: f.root, env: f.env, yolo: false });
  assert.match(launched.command, /Design map:/);
  assert.doesNotMatch(launched.command, /GEN-\d+-[A-Z_]+:/);
});

test('brief CLIs preserve positional descriptions and accept repeated domain flags', t => {
  const f = fixture(t);
  const result = f.cli('ops/backlog_mint_brief.mjs', ['NF-ABCDEFGHIJKL', 'chore/mint-fixture', f.root, 'Fixture', '--domain', 'concurrency', 'A full description.', '--domain', 'performance']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /> A full description\./);
  assert.match(result.stdout, /Design map:/); assert.doesNotMatch(result.stdout, /GEN-\d+-[A-Z_]+:/);
  const b = f.cli('ops/brainstorm_brief.mjs', ['claude', 'Fixture', 'abc123', join(f.root, 'note.md'), join(repo, 'ops'), f.root, '--domain', 'concurrency']);
  assert.equal(b.status, 0, b.stderr); assert.match(b.stdout, /Design map:/); assert.doesNotMatch(b.stdout, /GEN-\d+-[A-Z_]+:/);
  const launched = f.cli('ops/brainstorm.mjs', ['command', 'claude', '--topic', 'Fixture', '--dir', f.root, '--main', f.root, '--wt', f.root, '--sha', 'abc123', '--ideas', join(f.root, 'ideas'), '--domain', 'concurrency']);
  assert.equal(launched.status, 0, launched.stderr); assert.match(launched.stdout, /Design map:/); assert.doesNotMatch(launched.stdout, /GEN-\d+-[A-Z_]+:/);
  const pointer = f.cli('ops/backlog_mint_brief.mjs', ['NF-ABCDEFGHIJKL', 'chore/mint-fixture', f.root, 'Fixture']);
  assert.match(pointer.stdout, /Design map:/); assert.doesNotMatch(pointer.stdout, /GEN-1-NAMESPACE:/);
});

test('task dispatch carries only the pointer regardless of canonical tags or type defaults', t => {
  const f = fixture(t);
  for (const [type, tags] of [
    ['BF', ['concurrency']], ['AR', []], ['DB', []], ['CH', []], ['NF', ['not-a-domain']],
  ]) {
    const task = { id: 'NF-ABCDEFGHIJKL', title: 'Fixture', type, tags };
    const r = f.cli('ops/task_brief.mjs', [task.id, 'codex', f.root], JSON.stringify({ data: [task] }));
    assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /Design map:/);
    assert.doesNotMatch(r.stdout, /GEN-\d+-[A-Z_]+:/);
  }
});

test('domain inference merges required routes and explicit canonical tags without legacy type guesses', () => {
  for (const [task, expected] of [
    [{ kind: 'feature', tags: ['CONCURRENCY', 'concurrency'] }, ['architecture-and-boundaries', 'interfaces-and-apis', 'testing-and-verification', 'concurrency']],
    [{ type: 'AR' }, []],
    [{ type: 'DB' }, ['data-and-storage', 'performance', 'distributed-coordination']],
    [{ type: 'CH' }, []],
    [{ type: 'NF', tags: ['not-a-domain'] }, []],
  ]) assert.deepEqual(taskDomains(task), expected);
});

const topicDomains = ['concurrency','distributed-coordination','data-and-storage','reliability-and-operations','testing-and-verification','architecture-and-boundaries','code-design-and-refactoring','process-and-delivery','ai-engineering-and-agents','interfaces-and-apis','security','performance'];
for (const [key, required, onTag] of [
  ['kind:bugfix', ['testing-and-verification','code-design-and-refactoring','reliability-and-operations'], ['concurrency','data-and-storage','security']],
  ['kind:refactor', ['code-design-and-refactoring','architecture-and-boundaries','testing-and-verification'], ['performance']],
  ['kind:feature', ['architecture-and-boundaries','interfaces-and-apis','testing-and-verification'], ['process-and-delivery','security']],
  ['kind:hook', ['reliability-and-operations','security','ai-engineering-and-agents'], []],
  ['kind:ops-view', ['interfaces-and-apis'], ['performance']],
  ['kind:docs', [], ['process-and-delivery']],
  ['type:DB', ['data-and-storage','performance','distributed-coordination'], ['concurrency']],
  ['type:RS', [], topicDomains],
  ['flow:brainstorm', ['architecture-and-boundaries','interfaces-and-apis','process-and-delivery'], topicDomains],
  ['flow:mint', ['process-and-delivery','architecture-and-boundaries'], topicDomains],
  ['flow:program', ['process-and-delivery','architecture-and-boundaries'], topicDomains],
  ['flow:einstein', [], topicDomains],
]) test(`routing default for ${key} follows the consultation table`, async () => {
  const { routeDomains } = await import('../lib/design-map-routing.mjs');
  const [field,value] = key.split(':');
  assert.deepEqual(routeDomains({[field]:value}), {required,onTag});
});

test('routing merges every matching key in kind, type, flow order and deduplicates', async () => {
  const { routeDomains } = await import('../lib/design-map-routing.mjs');
  assert.deepEqual(routeDomains({kind:'feature',type:'DB',flow:'mint'}).required,
    ['architecture-and-boundaries','interfaces-and-apis','testing-and-verification','data-and-storage','performance','distributed-coordination','process-and-delivery']);
  assert.deepEqual(routeDomains({kind:'unknown',type:'EN'}), {required:[],onTag:[]});
});

test('routing overrides replace one whole key, can clear it, and never mutate defaults', async () => {
  const { routeDomains } = await import('../lib/design-map-routing.mjs');
  const task = {kind:'feature',type:'DB'};
  assert.deepEqual(routeDomains(task, {'kind:feature':{required:['security']}}), {
    required:['security','data-and-storage','performance','distributed-coordination'], onTag:['concurrency'],
  });
  assert.deepEqual(routeDomains({kind:'feature'}, {'kind:feature':{required:[],onTag:[]}}), {required:[],onTag:[]});
  const result=routeDomains({kind:'feature'}); result.required.push('security');
  assert.deepEqual(routeDomains({kind:'feature'}).required, ['architecture-and-boundaries','interfaces-and-apis','testing-and-verification']);
});

test('task CLI pointer names routed kind and type domains and respects a project override', t => {
  const f=fixture(t),task={id:'EN-ABCDEFGHIJKL',title:'Fixture',kind:'feature',type:'DB'};
  const run=()=>f.cli('ops/task_brief.mjs',[task.id,'codex',f.root],JSON.stringify({data:[task]}));
  let r=run(); assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/domains: architecture-and-boundaries, interfaces-and-apis, testing-and-verification, data-and-storage, performance, distributed-coordination/);
  const path=join(f.root,'.orbit/config.json'),config=JSON.parse(readFileSync(path));
  config.designMap.routing={'kind:feature':{required:['security'],onTag:[]}};
  writeFileSync(path,JSON.stringify(config));
  r=run(); assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/domains: security, data-and-storage, performance, distributed-coordination/);
});

test('flow brief pointers use routing defaults and configured overrides', t => {
  const f=fixture(t),path=join(f.root,'.orbit/config.json'),config=JSON.parse(readFileSync(path));
  let bodies=briefs({...f,p:loadProject(f.root)});
  assert.match(bodies.mint,/domains: process-and-delivery, architecture-and-boundaries/);
  assert.match(bodies.brainstorm,/domains: architecture-and-boundaries, interfaces-and-apis, process-and-delivery/);
  assert.match(bodies.program,/domains: process-and-delivery, architecture-and-boundaries/);
  assert.doesNotMatch(bodies.einstein,/domains:/);
  config.designMap.routing=Object.fromEntries(['brainstorm','mint','program','einstein'].map(flow=>[`flow:${flow}`,{required:['security'],onTag:[]}]));
  writeFileSync(path,JSON.stringify(config));
  bodies=briefs({...f,p:loadProject(f.root)});
  for(const flow of ['brainstorm','mint','program','einstein'])assert.match(bodies[flow],/domains: security/,flow);
});

test('map failures suppress all map content across brief renderers, including pointer-only', t => {
  const f = fixture(t);
  const entry = join(f.dir, 'entries/concurrency/GEN-1-NAMESPACE.md');
  for (const corrupt of [() => rmSync(join(f.dir, 'index.json')), () => { writeFileSync(join(f.dir, 'index.json'), '[]'); writeFileSync(entry, 'invalid'); }, () => rmSync(f.dir, { recursive: true })]) {
    corrupt();
    assert.doesNotMatch(mintBrief(mint(f), f.env), /Design map:|GEN-1-NAMESPACE:/);
    assert.doesNotMatch(renderBrief({ ...brainstorm(f), domains: [] }), /Design map:/);
    const task = { id: 'NF-ABCDEFGHIJKL', title: 'Fixture', tags: ['concurrency'] };
    const r = f.cli('ops/task_brief.mjs', [task.id, 'claude', f.root], JSON.stringify({ data: [task] }));
    assert.equal(r.status, 0, r.stderr); assert.doesNotMatch(r.stdout, /Design map:|GEN-1-NAMESPACE:/);
    assert.equal(r.stderr.trim().split('\n').length, 1);
  }
});

test('explicit snippet opt-in keeps whole ranked directives under one shared Unicode budget and rereads current entries', async t => {
  const f = embeddedFixture(t), p = f.p;
  const source = readFileSync(join(f.dir, 'entries/concurrency/GEN-1-NAMESPACE.md'), 'utf8');
  // Four stated entries sort by code. Each long directive counts 270 emoji as 270 code points, not 540 UTF-16 units.
  const { parse, stringify } = await import('yaml');
  const entry = parse(source.match(/^---\n([\s\S]*?)\n---/)[1]);
  rmSync(join(f.dir, 'entries'), { recursive: true });
  mkdirSync(join(f.dir, 'entries/concurrency'), { recursive: true });
  for (let i = 1; i <= 4; i++) {
    const value = { ...entry, code: `TEST-${i}-RULE`, directive: '😀'.repeat(270) };
    writeFileSync(join(f.dir, `entries/concurrency/TEST-${i}-RULE.md`), `---\n${stringify(value)}---\n`);
  }
  mkdirSync(join(f.dir, 'entries/performance'));
  writeFileSync(join(f.dir, 'entries/performance/PERF-1-RULE.md'), `---\n${stringify({ ...entry, domain: 'performance', code: 'PERF-1-RULE', directive: '😀'.repeat(270) })}---\n`);
  const embedded = f.cli('ops/design_map.mjs', ['embed']);
  assert.equal(embedded.status, 0, embedded.stderr);
  const current = readFileSync(join(f.dir, 'index-embeddings.json'), 'utf8');
  rmSync(join(f.root, 'provider-started'));
  for (const state of ['current', 'missing', 'stale']) {
    const file = join(f.dir, 'index-embeddings.json');
    if (state === 'current') writeFileSync(file, current);
    else if (state === 'missing') rmSync(file);
    else writeFileSync(file, JSON.stringify({ ...JSON.parse(current), hash: 'old' }));
    const task = { id: 'NF-ABCDEFGHIJKL', title: 'Performance first', summary: 'Prioritize performance over concurrency.',
      tags: ['concurrency', 'performance', 'concurrency'] };
    const cli = f.cli('ops/task_brief.mjs', [task.id, 'codex', f.root], JSON.stringify({ data: [task] }));
    assert.equal(cli.status, 0, cli.stderr);
    assert.equal(cli.stderr, '');
    const start = cli.stdout.indexOf('Design map:');
    const taskMap = cli.stdout.slice(start, cli.stdout.indexOf('\n\n## Where', start)) + '\n';
    assert.equal(taskMap.trimEnd().split('\n').length, 1, state);
    assert.doesNotMatch(taskMap, /(?:TEST|PERF)-\d+-RULE:/, state);
    assert.match(taskMap, state === 'current' ? /search --hybrid --rerank <terms>/ : /search <terms>/);
    const ordinary = designMapBrief(p, { domains: task.tags });
    assert.equal(ordinary.trimEnd().split('\n').length, 1, state);
    const result = designMapBrief(p, { domains: task.tags, snippet: true });
    assert.ok(Array.from(result).length <= 1200, state);
    assert.match(result, state === 'current' ? /search --hybrid --rerank <terms>/ : /search <terms>/);
    const lines = result.trimEnd().split('\n').slice(1);
    assert.deepEqual(lines.map(line => line.split(':')[0]), ['TEST-1-RULE', 'TEST-3-RULE', 'TEST-2-RULE'], state);
    for (const line of lines) assert.equal(Array.from(line.split(': ')[1]).length, 270);
  }
  assert.equal(existsSync(join(f.root, 'provider-started')), false);
  writeFileSync(join(f.dir, 'entries/concurrency/TEST-1-RULE.md'), `---\n${stringify({ ...entry, code: 'TEST-1-RULE', directive: 'Fresh directive.' })}---\n`);
  assert.match(designMapBrief(p, { domains: ['concurrency'], snippet: true }), /TEST-1-RULE: Fresh directive\./);
  const logs = [];
  assert.equal(designMapBrief(p, { domains: ['concurrency', 'unknown'], snippet: true, log: line => logs.push(line) }), '');
  assert.equal(logs.length, 1); assert.doesNotMatch(logs[0], /\n/);
  writeFileSync(join(f.dir, 'entries/concurrency/TEST-1-RULE.md'), 'broken');
  assert.equal(designMapBrief(p, { log: line => logs.push(line) }), '');
  assert.equal(logs.length, 2);
});

test("Orbit's own config names its map folder, so Orbit's briefs and search reach the built map", () => {
  // The default, .orbit/design-map in the main checkout, is ignored by git and empty on every clone, so
  // without this line every brief rendered for Orbit's own tasks silently carried no map at all.
  const config = JSON.parse(readFileSync(join(repo, '.orbit/config.json'), 'utf8'));
  assert.equal(typeof config.designMap?.dir, 'string', '.orbit/config.json names designMap.dir');
  assert.ok(config.designMap.dir.startsWith('~/'), 'the map lives outside the repository, under the home folder');
});


test('the hybrid pointer accepts the query and passage prefixes the configured model requires, and refuses mismatched ones', t => {
  // An e5 index saves `query: ` and `passage: `; a check that refused every non-empty prefix kept briefs on BM25.
  const f = embeddedFixture(t), file = join(f.dir, 'index-embeddings.json');
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  const project = embed => ({ designMap: { dir: f.dir, embed: { ...f.p.designMap.embed, ...embed } } });
  const write = fields => writeFileSync(file, JSON.stringify({ ...saved, ...fields }));
  const pointer = embed => designMapBrief(project(embed), { log: () => {} });
  write({ model: 'intfloat/e5-base-v2', query_prefix: 'query: ', passage_prefix: 'passage: ' });
  assert.match(pointer({ model: 'intfloat/e5-base-v2' }), /search --hybrid --rerank <terms>/, 'e5 with its default prefixes');
  write({ model: 'intfloat/e5-base-v2', query_prefix: '', passage_prefix: '' });
  assert.match(pointer({ model: 'intfloat/e5-base-v2' }), /search <terms>/, 'e5 indexed without its prefixes is stale');
  write({ query_prefix: 'q> ', passage_prefix: 'p> ' });
  assert.match(pointer({ queryPrefix: 'q> ', passagePrefix: 'p> ' }), /search --hybrid --rerank <terms>/, 'explicit configured prefixes');
  assert.match(pointer({}), /search <terms>/, 'saved prefixes the configuration does not name are stale');
});

test('all four brief types advertise hybrid with current embeddings without starting the provider', t => {
  const f = embeddedFixture(t);
  const task = { id: 'NF-ABCDEFGHIJKL', title: 'Select relevant directives', summary: 'Rank task context.', tags: ['concurrency'] };
  const result = f.cli('ops/task_brief.mjs', [task.id, 'codex', f.root], JSON.stringify({ data: [task] }));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const logs = [];
  for (const body of [
    designMapBrief(f.p, { log: line => logs.push(line) }),
    mintBrief(mint(f), f.env),
    renderBrief({ ...brainstorm(f), designMap: f.p.designMap }),
    programBrief(f.p, { branch: 'chore/program-fixture', worktree: f.root }),
    result.stdout,
  ]) {
    assert.match(body, /search: orbit design-map search --hybrid --rerank <terms>\./);
    assert.match(body, /MCP.*design-map.*search.*when registered/);
    assert.doesNotMatch(body, /GEN-\d+-[A-Z_]+:/);
  }
  assert.deepEqual(logs, []);
  assert.equal(existsSync(join(f.root, 'provider-started')), false);
});

test('missing, stale, incompatible or unsafe embedding metadata quietly retains the plain pointer', t => {
  const f = embeddedFixture(t), file = join(f.dir, 'index-embeddings.json');
  const vectorsFile = join(f.dir, 'index-vectors.f32'), vectors = readFileSync(vectorsFile);
  const variants = [
    ['missing', () => rmSync(file)],
    ['malformed', () => writeFileSync(file, '{')],
    ['stale hash', () => writeFileSync(file, JSON.stringify({ ...f.saved, hash: 'old' }))],
    ['model', () => writeFileSync(file, JSON.stringify({ ...f.saved, model: 'another-model' }))],
    ['command', () => writeFileSync(file, JSON.stringify({ ...f.saved, command_hash: 'old' }))],
    ['version', () => writeFileSync(file, JSON.stringify({ ...f.saved, version: 99 }))],
    ['codes', () => writeFileSync(file, JSON.stringify({ ...f.saved, codes: [] }))],
    ['dimension', () => writeFileSync(file, JSON.stringify({ ...f.saved, dimension: 0 }))],
    ['binary length', () => writeFileSync(file, JSON.stringify({ ...f.saved, byte_length: 1 }))],
    ['missing binary', () => rmSync(vectorsFile)],
    ['truncated binary', () => writeFileSync(vectorsFile, vectors.subarray(4))],
    ['linked binary', () => { rmSync(vectorsFile); symlinkSync(join(f.dir, 'map.json'), vectorsFile); }],
    ['null query prefix', () => writeFileSync(file, JSON.stringify({ ...f.saved, query_prefix: null }))],
    ['null passage prefix', () => writeFileSync(file, JSON.stringify({ ...f.saved, passage_prefix: null }))],
    ['prefix', () => writeFileSync(file, JSON.stringify({ ...f.saved, query_prefix: 'query: ' }))],
    ['symlink', () => { rmSync(file); symlinkSync(join(f.dir, 'map.json'), file); }],
    ['changed entry', () => {
      const entry = join(f.dir, 'entries/concurrency/GEN-1-NAMESPACE.md');
      writeFileSync(entry, readFileSync(entry, 'utf8') + '\nChanged after embedding.\n');
    }],
  ];
  for (const [name, change] of variants) {
    rmSync(file, { force: true });
    writeFileSync(file, JSON.stringify(f.saved));
    rmSync(vectorsFile, { force: true });
    writeFileSync(vectorsFile, vectors);
    change();
    const logs = [];
    const body = designMapBrief(f.p, { domains: ['concurrency'], log: line => logs.push(line) });
    assert.match(body, /search: orbit design-map search <terms>\./, name);
    assert.equal(body.trimEnd().split('\n').length, 1, name);
    assert.doesNotMatch(body, /GEN-\d+-[A-Z_]+:/, name);
    assert.deepEqual(logs, [], name);
    const result = f.cli('ops/backlog_mint_brief.mjs', ['NF-ABCDEFGHIJKL', 'chore/mint-fixture', f.root, 'Fixture']);
    assert.equal(result.status, 0, name);
    assert.equal(result.stderr, '', name);
    assert.match(result.stdout, /search: orbit design-map search <terms>\./, name);
  }
  assert.equal(existsSync(join(f.root, 'provider-started')), false);
});

test('brief freshness supports legacy JSON vectors and default embedding settings', t => {
  const f = fixture(t), p = loadProject(f.root), map = readMap(f.dir);
  // A hand-built legacy manifest (version 1, no prefix fields) uses the default command. Legacy indexes predate
  // prefixes, so it names a model that needs none; an e5 index without `query: ` is stale, as search treats it.
  const { command } = p.designMap.embed, model = 'sentence-transformers/all-MiniLM-L6-v2';
  const saved = { version: 1, hash: mapHash(map.files), model, dimension: 2,
    codes: map.entries.map(e => e.code), vectors: map.entries.map(() => [1, 0]) };
  // Only the trusted config supplies a command; the manifest carries its hash.
  writeFileSync(join(f.dir, 'index-embeddings.json'), JSON.stringify({ ...saved, command_hash: commandHash(command) }));
  const logs = [];
  assert.match(designMapBrief({ designMap: { dir: f.dir, embed: { model } } }, { log: line => logs.push(line) }), /search --hybrid --rerank <terms>/);
  assert.match(designMapBrief({ designMap: { dir: f.dir, embed: { model: 'intfloat/e5-base-v2' } } }, { log: () => {} }), /search <terms>/);
  assert.deepEqual(logs, []);
});

test('BF-MV88PI0MC4L8: current e5 and explicitly configured prefixes advertise hybrid rerank without inference',t=>{
  const f=embeddedFixture(t),file=join(f.dir,'index-embeddings.json');
  for(const [model,queryPrefix,passagePrefix,explicit] of [
    ['intfloat/e5-base-v2','query: ','passage: ',false],
    ['intfloat/e5-base-v2','','',true],
    ['custom','ask: ','entry: ',true],
  ]) {
    const p={...f.p,designMap:{...f.p.designMap,embed:{...f.p.designMap.embed,model,
      ...(explicit?{queryPrefix,passagePrefix}:{})}}};
    writeFileSync(file,JSON.stringify({...f.saved,model,query_prefix:queryPrefix,passage_prefix:passagePrefix}));
    assert.match(designMapBrief(p),/search --hybrid\b/);
    assert.match(designMapBrief(p),/search --hybrid --rerank <terms>/);
    writeFileSync(file,JSON.stringify({...f.saved,model,query_prefix:queryPrefix+'mismatch',passage_prefix:passagePrefix}));
    assert.match(designMapBrief(p),/search <terms>/);
  }
  assert.equal(existsSync(join(f.root,'provider-started')),false);
});

// NF-MV8S9JGBZ5OK: one pointer line naming both maps; investigation and planning briefs name the project map first.
const projectEntry={code:'PH1-S1-LEASE_FENCE',title:'Fence lease publication',kind:'decision',domain:'concurrency',source_form:'prose',
  directive:'Fence every lease publication with a token.',rationale:'Expired leases let two writers publish.',problem:'',applies_when:'',does_not_apply_when:'',trade_off:'',
  check:'An expired token is rejected.',anti_pattern:'',tags:['lease','fencing'],confidence:'stated',
  details:{choice:'Fence each publication.',why:'A lease can expire.',alternatives:'Polling alone was rejected because owners overlap.'},
  citations:[{book:'project',file:'task/lease.md',chapter:'Lease',lines:[1,2],class:'project',source_kind:'task',source_id:'task:BF-123',repository:'project',path:'backlog/archive/bf-123.md',commit:'a'.repeat(40)}]};
function withProjectMap(f) {
  const pdir=join(f.root,'project-map'),file=join(pdir,'entries/concurrency',projectEntry.code+'.md');
  mkdirSync(join(file,'..'),{recursive:true});
  writeFileSync(file,'---\n'+stringify(projectEntry)+'---\n\n# '+projectEntry.title+'\n');
  writeFileSync(join(pdir,'index.json'),'[]\n');
  const configFile=join(f.root,'.orbit/config.json'),config=JSON.parse(readFileSync(configFile));
  config.projectMap={dir:'project-map'};writeFileSync(configFile,JSON.stringify(config));
  return {...f,pdir,pfile:file,p:loadProject(f.root)};
}
const quote=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function briefs(f) {
  const task={id:'NF-ABCDEFGHIJKL',title:'Fixture',type:'NF',tags:[]};
  const dispatch=f.cli('ops/task_brief.mjs',[task.id,'claude',f.root],JSON.stringify({data:[task]}));
  assert.equal(dispatch.status,0,dispatch.stderr);
  const project=brainstormProject(f.p);
  return {
    mint:mintBrief(mint(f),f.env),brainstorm:renderBrief({...brainstorm(f),...project}),task:dispatch.stdout,
    program:programBrief(f.p,{branch:'chore/program-fixture',worktree:f.root}),
    einstein:renderEinsteinBrief({provider:'claude',main:f.root,run:'r',runDir:join(f.root,'ideas/einstein/r'),pool:join(f.root,'ideas/einstein'),ops:join(repo,'ops'),project}),
  };
}

test('with a project map configured, every brief carries one pointer naming both maps and the --map all search, with no entry text',t=>{
  const f=withProjectMap(fixture(t)),bodies=briefs(f);
  for(const [name,body] of Object.entries(bodies)) {
    assert.equal((body.match(/orbit design-map search/g)??[]).length,1,`${name}: one pointer`);
    assert.match(body,/search: orbit design-map search --map all <terms>\. MCP: design-map search \(source project\|design\|all, when registered\)\./,name);
    assert.doesNotMatch(body,/GEN-\d+-[A-Z_]+:|PH\d+-S\d+-[A-Z_]+:|Fence every lease/,`${name}: no injected entries`);
  }
  // Investigating and planning are where history matters most: Einstein and the program planner name the project map first.
  for(const name of ['program','einstein'])assert.match(bodies[name],new RegExp(`^Project map: ${quote(f.pdir)}; design map: ${quote(f.dir)}; search:`,'m'),name);
  for(const name of ['mint','brainstorm','task'])assert.match(bodies[name],new RegExp(`^Design map: ${quote(f.dir)}; project map: ${quote(f.pdir)}; search:`,'m'),name);
});

test('without a project map the pointer is unchanged and silent; a configured but unreadable one logs once and falls back to the design map',t=>{
  const f=fixture(t),p=loadProject(f.root),logs=[];
  const before=designMapBrief(p,{log:line=>logs.push(line)});
  assert.equal(before,`Design map: ${f.dir}; search: orbit design-map search <terms>. MCP: design-map search (when registered).\n`);
  assert.equal(designMapBrief(p,{log:line=>logs.push(line),first:'project'}),before,'the order option changes nothing with one map');
  assert.deepEqual(logs,[]);
  const einstein=renderEinsteinBrief({provider:'claude',main:f.root,run:'r',runDir:join(f.root,'ideas/einstein/r'),pool:join(f.root,'ideas/einstein'),ops:join(repo,'ops'),project:brainstormProject(p)});
  assert.match(einstein,/^Design map: .*; search: orbit design-map search <terms>\./m);
  const g=withProjectMap(f);
  for(const corrupt of [()=>writeFileSync(g.pfile,'broken'),()=>rmSync(join(g.pdir,'index.json')),()=>rmSync(g.pdir,{recursive:true})]) {
    corrupt();const fallback=[];
    assert.equal(designMapBrief(g.p,{log:line=>fallback.push(line)}),before);
    assert.equal(fallback.length,1);assert.match(fallback[0],/project map/);
  }
  const r=f.cli('ops/task_brief.mjs',['NF-ABCDEFGHIJKL','claude',f.root],JSON.stringify({data:[{id:'NF-ABCDEFGHIJKL',title:'Fixture'}]}));
  assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/Design map:/);assert.equal(r.stderr.trim().split('\n').length,1);
});

test('the two-map pointer advertises hybrid rerank only when both maps have current embeddings, without starting the provider',t=>{
  const f=withProjectMap(embeddedFixture(t)),logs=[];
  assert.match(designMapBrief(f.p,{log:line=>logs.push(line)}),/search --map all <terms>\./,'the project map has no embeddings yet');
  const result=f.cli('ops/design_map.mjs',['embed','--dir',f.pdir]);
  assert.equal(result.status,0,result.stderr);rmSync(join(f.root,'provider-started'));
  assert.match(designMapBrief(f.p,{log:line=>logs.push(line)}),/search --map all --hybrid --rerank <terms>\./);
  assert.deepEqual(logs,[]);
  assert.equal(existsSync(join(f.root,'provider-started')),false);
});

const consultation = (task = { kind: 'bugfix' }, extra = {}) => mapBrief.consultationSteps({ task,
  domains: taskDomains(task), required: task.kind !== 'docs', projectSearch: 'orbit design-map search --map project',
  designSearch: 'orbit design-map search', ...extra });

test('consultation searches after the bugfix hypothesis and before any other required approach', () => {
  assert.match(consultation(), /after reproducing.*root-cause hypothesis.*before the fix/);
  assert.match(consultation({ kind: 'feature' }), /before writing the approach/);
});
test('consultation queries project decisions and incidents before one directive-shaped query per routed design domain', () => {
  const body = consultation();
  assert.ok(body.indexOf('--map project') < body.indexOf('--domain <domain>'));
  assert.match(body, /one or two queries.*decisions and incidents.*files or area/);
  assert.match(body, /one query per.*domain.*Prefer X over Y when Z/);
  assert.match(body, /testing-and-verification, code-design-and-refactoring, reliability-and-operations/);
});
test('consultation bounds gets by applicability and stops without rephrasing', () => {
  const body = consultation();
  assert.match(body, /at most two.*per domain.*four in all/);
  assert.match(body, /applies_when/);
  assert.match(body, /none found.*queries.*move on/);
  assert.match(body, /do not search again with rephrased queries/);
});
test('consultation requests the PR-body Design map record with domains, queries and code verdicts', () => {
  const body = consultation();
  for (const text of ['## Design map', 'Domains:', 'Queries:', '<CODE>: applied:', '<CODE>: not applicable:', 'none found (project map)']) assert.ok(body.includes(text), text);
});
test('the brief says to check the record before publishing the body', () => {
  for (const body of [consultation(), consultation({ kind: 'docs' }), consultation({ kind: 'feature' })]) {
    assert.match(body, /write the (?:whole )?(?:PR|pull request) body to a file/i);
    assert.ok(body.includes('orbit design-map check-pr --body-file <file> --format-only'), 'names the local check');
    assert.match(body, /publish with `--body-file <file>` only once it passes/);
    assert.match(body, /`gh pr create`.*every later body edit|every later body edit.*`gh pr edit`/s, 'on create and on every edit');
    assert.match(body, /nothing but the `Domains`, `Queries` and verdict lines/);
    assert.match(body, /remark.*under another heading/);
    assert.ok(body.includes('- none found (<domain>): "<query>"'), 'a domain with nothing fitting');
    assert.ok(body.includes('none found (project map)'));
  }
  assert.doesNotMatch(consultation(), /^Queries: <project queries first/m, 'the Queries line does not read as the heading of a list');
});
test('docs consultation is optional for design rationale and defaults to not applicable', () => {
  const body = consultation({ kind: 'docs' });
  assert.match(body, /optional.*design rationale/);
  assert.match(body, /not applicable.*default/);
});
test('task CLI places routed consultation after Tests that prove it and before Where to work', t => {
  const f = withProjectMap(fixture(t));
  for (const kind of ['bugfix', 'docs']) {
    const task = { id: 'EN-ABCDEFGHIJKL', title: 'Fixture', kind };
    const r = f.cli('ops/task_brief.mjs', [task.id, 'codex', f.root], JSON.stringify({ data: [task] }));
    assert.equal(r.status, 0, r.stderr);
    const start = r.stdout.indexOf(`## Design map (a ${kind})`);
    assert.ok(start > r.stdout.indexOf('## Tests that prove it'));
    assert.ok(start < r.stdout.indexOf('## Where to work'));
    assert.match(r.stdout, kind === 'bugfix' ? /after reproducing/ : /consultation is optional/);
    assert.doesNotMatch(r.stdout, /GEN-\d+-[A-Z_]+:|Fence every lease publication/);
  }
});
test('consultation wrapper reports a missing map once instead of instructing an impossible search', t => {
  const f = fixture(t), logs = [];
  rmSync(join(f.dir, 'index.json'));
  assert.equal(mapBrief.designMapConsultation(loadProject(f.root), { task: { kind: 'bugfix' }, log: line => logs.push(line) }), '');
  assert.equal(logs.length, 1);
  assert.match(logs[0], /design-map brief:/);
});

test('consultation skips unavailable project maps without asking for impossible searches', t => {
  const f = fixture(t);
  for (const projectMap of [undefined, { dir: join(f.root, 'missing-project') }]) {
    const logs = [], p = { ...loadProject(f.root), projectMap };
    const body = mapBrief.designMapConsultation(p, { task: { kind: 'bugfix' }, log: line => logs.push(line) });
    assert.match(body, /project map is unavailable/);
    assert.doesNotMatch(body, /search --map project/);
    assert.match(body, /search --domain <domain>/);
    assert.equal(logs.length, projectMap ? 1 : 0);
  }
});

test('task CLI can render only the routed procedure for an ordinary BATCH task', t => {
  const f = withProjectMap(fixture(t)), task = { id: 'EN-ABCDEFGHIJKL', title: 'Fixture', kind: 'feature' };
  const result = f.cli('ops/task_brief.mjs', [task.id, '--design-map', f.root], JSON.stringify({ data: [task] }));
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.startsWith('## Design map (a feature)'));
  assert.match(result.stdout, /--map project/);
  assert.match(result.stdout, /four in all/);
  assert.doesNotMatch(result.stdout, /## Objective|## Where to work|## How to finish/);
});

test('re-test precondition: a kindless task with no required route succeeds with only a pointer', t => {
  const f = withProjectMap(fixture(t)), task = { id: 'EN-ABCDEFGHIJKL', title: 'Fixture' };
  const result = f.cli('ops/task_brief.mjs', [task.id, '--design-map', f.root], JSON.stringify({ data: [task] }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Design map:/);
  assert.match(result.stdout, /project map:/);
  assert.doesNotMatch(result.stdout, /## Design map|Consult the design map|Project map first|four in all/);
});

test('ordinary task dispatch ignores caller CHAIN context before the headless launcher clears it', t => {
  const f = withProjectMap(fixture(t)), task = { id: 'EN-ABCDEFGHIJKL', title: 'Fixture', kind: 'feature' };
  for (const context of [{ CHAIN_RUN_ID: 'a-calling-run' }, { CHAIN_RUN_ID: 'a-calling-run', CHAIN_UNIT: '1' }]) {
    const result = spawnExited(process.execPath, [join(repo, 'ops/task_brief.mjs'), task.id, 'codex', f.root], {
      cwd: f.root, env: { ...f.env, ...context }, input: JSON.stringify({ data: [task] }), encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /## Objective/);
    assert.match(result.stdout, /--map project/);
    assert.match(result.stdout, /## Design map \(a feature\)/);
  }
});

// Counted through tests/helpers/count-readmap-hook.mjs, as tests/helpers/dispatch-brief-benchmark.mjs counts.
test('one project read per brief: the consultation reads each configured map once and an unmapped project none', t => {
  const hook = pathToFileURL(join(repo, 'tests/helpers/count-readmap-hook.mjs')).href, task = { id: 'EN-ABCDEFGHIJKL', title: 'Fixture', kind: 'feature' };
  function counted(root, env, args) {
    const passes = join(root, 'readmap-passes.jsonl');
    writeFileSync(passes, '');
    const result = spawnExited(process.execPath, ['--import', hook, join(repo, 'ops/task_brief.mjs'), task.id, ...args], {
      cwd: root, env: { ...env, DISPATCH_BENCH_PASSES: passes }, input: JSON.stringify({ data: [task] }), encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    return { ...result, dirs: readFileSync(passes, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line).dir) };
  }
  const f = withProjectMap(fixture(t));
  for (const args of [['--design-map', f.root], ['claude', f.root]]) {
    const result = counted(f.root, f.env, args);
    assert.match(result.stdout, /--map project/);
    assert.deepEqual(result.dirs, [f.dir, f.pdir], 'one read of the design map and one of the project map');
  }
  const plain = makeProject();
  t.after(() => rmSync(plain, { recursive: true, force: true }));
  const result = counted(plain, { ...f.env, ORBIT_MAIN: plain }, ['--design-map', plain]);
  assert.equal(result.stdout, '');
  assert.deepEqual(result.dirs, [], 'an unmapped project reads no map');
});

// T-MW2ALAIIIM2N: agents copied the example's fence into the pull request body, where the lint reads a code block as
// nothing; the brief now says so beside the example, before the fence opens.
test('the brief says the record goes in unfenced', () => {
  for (const task of [{ kind: 'bugfix' }, { kind: 'feature' }, { kind: 'docs' }]) {
    const body = consultation(task);
    const fence = body.indexOf('```text\n## Design map');
    assert.ok(fence > 0, 'the example is still shown fenced');
    const before = body.slice(0, fence);
    assert.match(before, /unfenced/, 'the instruction precedes the example');
    assert.match(before, /fence/);
    assert.match(before, /code block/);
  }
});
