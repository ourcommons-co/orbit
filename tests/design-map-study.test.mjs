// NF-MV8141ZZ99FM: a design-map study's preparation, frozen assignment and per-unit exposure (ops/design_map_study.mjs).
// Hand-built maps and scratch repositories only: a temporary HOME, fixture claude/codex binaries, no live map,
// provider or service.
import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { programFixture } from './helpers/program-fixture.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { jsonLines, readParsed } from './helpers/probe.mjs';
import { mapHash, readMap } from '../ops/design_map.mjs';
import { assignUnits, auditPrompt, claudeStudySandbox, denyRoots, enrol, executionArgs, freezeAssignment, kindKey, loadStudy, prepareStudy, readEnrolment,
  readRecords, reviewerDeny, teardown, treatmentBrief, verifySplit } from '../ops/design_map_study.mjs';
import { programBrief } from '../chain/program_brief.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { loadProfile } from '../ops/socrates_profile.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const REPO = join(import.meta.dirname, '..');
const DESIGN_MAP = join(REPO, 'ops', 'design_map.mjs'), STUDY = join(REPO, 'ops', 'design_map_study.mjs');
const sha = v => createHash('sha256').update(v).digest('hex');
const PLAN = 'plans/two-unit/PLAN.md';

function scratch(t, prefix) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const entryText = (code, domain, n) => `---
code: ${code}
title: Rule ${n} of ${domain}
kind: rule
domain: ${domain}
source_form: prose
directive: Keep rule ${n} of ${domain} explicit in every design
check: The design states how rule ${n} holds
rationale: ''
problem: ''
applies_when: ''
does_not_apply_when: ''
trade_off: ''
anti_pattern: 'Ignoring rule ${n}'
tags: [${domain}]
confidence: stated
citations:
  - { book: GEN, file: book.md, chapter: 1, lines: [1, 2] }
---
Body ${n}.
`;

/** A 20-entry source map (concurrency and security), split by the real CLI: seed 7, 10 percent held out. */
function sourceMap(t) {
  const dir = scratch(t, 'study-source-');
  for (const domain of ['concurrency', 'security']) {
    mkdirSync(join(dir, 'entries', domain), { recursive: true });
    for (let n = 1; n <= 10; n++) {
      const code = `GEN-1-${domain.slice(0, 3).toUpperCase()}${n}`;
      writeFileSync(join(dir, 'entries', domain, `${code}.md`), entryText(code, domain, n));
    }
  }
  const r = spawnExited(process.execPath, [DESIGN_MAP, 'split', '--dir', dir, '--seed', '7', '--held-out', '10'], { encoding: 'utf8', cwd: dir, env: { ...withoutOrbitEnv(), HOME: dir } });
  assert.equal(r.status, 0, r.stderr);
  const meta = JSON.parse(readFileSync(join(dir, 'map.json'), 'utf8'));
  return { dir, hash: meta.hash, held: meta.held_out };
}

function prepared(t, { reviewer = 'codex', reviewModel = null, ...options } = {}) {
  const src = sourceMap(t);
  const out = join(scratch(t, 'study-out-'), 'study');
  const study = prepareStudy({ source: src.dir, out, expectHash: src.hash, reviewer, reviewModel, ...options });
  return { src, out: study.dir, manifest: study.manifest };
}

const rows = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ plan: PLAN, unit: `u${i + 1}`, kinds: [i % 2 ? 'feature' : 'bugfix'], points: (i % 3) + 1, domains: ['concurrency'], ...extra }));
const writeable = path => { chmodSync(path, 0o644); return path; };

// ---------------------------------------------------------------------------------------------------------------
// Preparation and the split.

test('verifySplit refuses a stale, incomplete, reseeded or unpinned held-out split', t => {
  const src = sourceMap(t);
  assert.equal(verifySplit(src.dir, { expectHash: src.hash }).held.length, 2);
  assert.throws(() => verifySplit(src.dir, { expectHash: 'f'.repeat(64) }), /altered frozen input/);
  assert.throws(() => verifySplit(src.dir, {}), /expect-hash/);
  const meta = join(src.dir, 'map.json'), original = readFileSync(meta, 'utf8'), value = JSON.parse(original);
  const put = v => writeFileSync(meta, JSON.stringify(v));
  put({ ...value, held_out: value.held_out.slice(1) });
  assert.throws(() => verifySplit(src.dir, { expectHash: src.hash }), /incomplete held-out split: 1 codes, expected 2/);
  const other = readMap(src.dir).entries.map(e => e.code).find(c => !value.held_out.includes(c));
  put({ ...value, held_out: [value.held_out[0], other] });
  assert.throws(() => verifySplit(src.dir, { expectHash: src.hash }), /does not reproduce seed 7/);
  put({ ...value, held_out: [value.held_out[0], 'GEN-1-NOPE'] });
  assert.throws(() => verifySplit(src.dir, { expectHash: src.hash }), /code the map lacks/);
  put({ ...value, seed: undefined });
  assert.throws(() => verifySplit(src.dir, { expectHash: src.hash }), /incomplete held-out split: seed/);
  writeFileSync(meta, original);
  // An entry edited after the split: the recorded split no longer describes these entries.
  const file = join(src.dir, 'entries', 'concurrency', 'GEN-1-CON1.md');
  writeFileSync(file, readFileSync(file, 'utf8') + 'edited\n');
  const fresh = mapHash(readMap(src.dir).files);
  assert.throws(() => verifySplit(src.dir, { expectHash: fresh }), /stale held-out split/);
  rmSync(meta);
  assert.throws(() => verifySplit(src.dir, { expectHash: fresh }), /no readable map.json/);
});

test('prepare builds a training snapshot of exactly the non-held-out entries, rebuilt indexes and pinned profiles', t => {
  const { src, out, manifest } = prepared(t, { reviewModel: 'model-x' });
  const full = readMap(src.dir), train = readMap(join(out, 'training'));
  assert.deepEqual(train.faults, []);
  assert.deepEqual(train.files.map(f => f.path), full.files.map(f => f.path).filter(p => !src.held.some(c => p.endsWith(`/${c}.md`))));
  for (const f of train.files) assert.deepEqual(f.bytes, full.files.find(g => g.path === f.path).bytes, `${f.path} copied byte for byte`);
  const index = JSON.parse(readFileSync(join(out, 'training', 'index.json'), 'utf8'));
  assert.deepEqual(index.map(e => e.code), train.entries.map(e => e.code), 'index.json regenerated from the snapshot');
  const terms = JSON.parse(readFileSync(join(out, 'training', 'index-terms.json'), 'utf8'));
  assert.equal(terms.hash, mapHash(train.files));
  const meta = JSON.parse(readFileSync(join(out, 'training', 'map.json'), 'utf8'));
  assert.deepEqual(meta, { hash: mapHash(train.files) }, 'no held-out codes in the training metadata');
  assert.equal(manifest.training.hash, mapHash(train.files));
  assert.equal(manifest.training.entries, 18);
  assert.equal(manifest.source.hash, src.hash);
  assert.equal(manifest.source.held_out_sha256, sha(JSON.stringify([...src.held].sort())));
  assert.deepEqual(JSON.parse(readFileSync(join(out, 'private', 'held-out.json'), 'utf8')).held_out, [...src.held].sort());
  const study = loadStudy(out);
  assert.equal(realpathSync(study.map.corpusDir), join(out, 'training'), 'the map profile reads the snapshot, never the source');
  assert.equal(study.default.corpusDir, null);
  assert.equal(study.map.model, 'model-x');
  assert.equal(study.default.model, 'model-x');
  assert.match(readFileSync(join(out, 'profiles', 'map', 'practices.md'), 'utf8'), /Design review questions/);
  assert.ok(!readFileSync(join(out, 'profiles', 'map', 'practices.md'), 'utf8').includes(src.held[0]), 'no held-out entry in the profile');
  assert.equal(readFileSync(join(out, 'profiles', 'default', 'practices.md'), 'utf8'), readFileSync(join(REPO, 'templates/socrates/default/practices.md'), 'utf8'));
  assert.equal(mapHash(readMap(src.dir).files), src.hash, 'the source map is unchanged');
});

test('prepare refuses a study folder inside a repository, inside the source map or already present', t => {
  const src = sourceMap(t);
  const repo = scratch(t, 'study-repo-');
  spawnSync('git', ['init', '-q', repo]); hermeticGit(repo);
  assert.throws(() => prepareStudy({ source: src.dir, out: join(repo, 'study'), expectHash: src.hash, reviewer: 'codex' }), /outside every repository/);
  assert.throws(() => prepareStudy({ source: src.dir, out: join(src.dir, 'study'), expectHash: src.hash, reviewer: 'codex' }), /outside the source map/);
  const out = scratch(t, 'study-exists-');
  assert.throws(() => prepareStudy({ source: src.dir, out, expectHash: src.hash, reviewer: 'codex' }), /already exists/);
  assert.throws(() => prepareStudy({ source: src.dir, out: join(out, 'x'), expectHash: src.hash, reviewer: 'gemini' }), /--reviewer/);
  assert.equal(existsSync(join(out, 'x')), false, 'a refusal leaves nothing behind');
});

test('loadStudy refuses altered frozen input, a full-map corpus and an answer-key leak', t => {
  const { src, out } = prepared(t);
  const manifestFile = join(out, 'study.json');
  const rewriteManifest = fn => { const m = JSON.parse(readFileSync(manifestFile, 'utf8')); fn(m); writeFileSync(writeable(manifestFile), JSON.stringify(m)); };
  // A training entry changed after preparation.
  const entry = join(out, 'training', readMap(join(out, 'training')).files[0].path);
  const bytes = readFileSync(entry);
  writeFileSync(writeable(entry), Buffer.concat([bytes, Buffer.from('changed\n')]));
  assert.throws(() => loadStudy(out), /altered frozen input: the training snapshot changed/);
  writeFileSync(entry, bytes);
  loadStudy(out);
  // A map profile pointing at the full source map, even with its hash re-recorded, is refused.
  const profileJSON = join(out, 'profiles', 'map', 'profile.json');
  writeFileSync(writeable(profileJSON), JSON.stringify({ maxExampleChars: 12000, corpusDir: src.dir }));
  assert.throws(() => loadStudy(out), /altered frozen input: profile map/);
  rewriteManifest(m => { m.profiles.map.hash = loadProfile({ main: out, config: { profilesDir: join(out, 'profiles') }, name: 'map' }).hash; });
  assert.throws(() => loadStudy(out), /full-map corpus refused/);
  writeFileSync(profileJSON, JSON.stringify({ maxExampleChars: 12000, corpusDir: join(out, 'training') }, null, 2) + '\n');
  rewriteManifest(m => { m.profiles.map.hash = loadProfile({ main: out, config: { profilesDir: join(out, 'profiles') }, name: 'map' }).hash; });
  loadStudy(out);
  // A held-out entry planted in the snapshot, with the snapshot hashes re-recorded: the private list catches it.
  const held = src.held[0], domain = readMap(src.dir).entries.find(e => e.code === held).domain;
  writeFileSync(join(out, 'training', 'entries', domain, `${held}.md`), readFileSync(join(src.dir, 'entries', domain, `${held}.md`)));
  const train = readMap(join(out, 'training'));
  rewriteManifest(m => { m.training.hash = mapHash(train.files); m.training.entries = train.entries.length; m.training.snapshot_sha256 = treeSha(join(out, 'training')); });
  assert.throws(() => loadStudy(out), /answer-key leak: held-out entry/);
  // The private held-out list itself altered.
  writeFileSync(join(out, 'private', 'held-out.json'), JSON.stringify({ held_out: [] }));
  assert.throws(() => loadStudy(out), /private held-out list changed/);
});

/** The snapshot hash prepare records: every file under dir, byte-ordered relative paths, the map's framing. */
function treeSha(dir) {
  const files = [];
  const walk = rel => {
    for (const d of readdirSync(join(dir, rel), { withFileTypes: true }).sort((a, b) => Buffer.compare(Buffer.from(a.name), Buffer.from(b.name)))) {
      const p = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) walk(p); else files.push({ path: p, bytes: readFileSync(join(dir, p)) });
    }
  };
  walk('');
  return mapHash(files);
}

// ---------------------------------------------------------------------------------------------------------------
// Assignment.

test('assignment pairs neighbours on kind key, points and unit ID, and puts the lower seeded hash in treatment', () => {
  assert.equal(kindKey(['b', 'a', 'a']), '["a","a","b"]');
  assert.equal(kindKey([]), '["unknown"]');
  assert.equal(kindKey(['x', null]), '["unknown","x"]');
  const units = rows(8);
  const assigned = assignUnits({ program: 'p1', seed: 7, units: [...units, ...rows(2).map(r => ({ ...r, unit: `late${r.unit}` }))], size: 8 });
  assert.equal(assigned.length, 8, 'only the first size units of the roster');
  assert.equal(assigned.filter(r => r.arm === 'B').length, 4);
  const sorted = units.map(u => ({ id: `${u.plan}#${u.unit}`, key: kindKey(u.kinds), points: u.points }))
    .sort((a, b) => Buffer.compare(Buffer.from(a.key), Buffer.from(b.key)) || a.points - b.points || Buffer.compare(Buffer.from(a.id), Buffer.from(b.id)));
  for (let p = 0; p < 4; p++) {
    const pair = assigned.filter(r => r.pair === p + 1);
    assert.deepEqual(pair.map(r => r.id).sort(), [sorted[2 * p].id, sorted[2 * p + 1].id].sort(), `pair ${p + 1} is a sorted neighbour pair`);
    const [b, a] = [pair.find(r => r.arm === 'B'), pair.find(r => r.arm === 'A')];
    assert.equal(b.order_sha256, sha(JSON.stringify([7, 'p1', b.id])));
    assert.ok(b.order_sha256 < a.order_sha256, 'treatment is the lower seeded hash');
  }
  assert.deepEqual(assignUnits({ program: 'p1', seed: 7, units, size: 8 }), assigned, 'deterministic, and later roster rows change nothing');
  assert.notDeepEqual(assignUnits({ program: 'p2', seed: 7, units, size: 8 }).map(r => r.order_sha256), assigned.map(r => r.order_sha256), 'the program id seeds the order');
});

test('assignment refuses missing or unknown treatment domains, empty snippets, repeats and short rosters', t => {
  const { out } = prepared(t);
  const study = loadStudy(out);
  assert.throws(() => assignUnits({ program: 'p', seed: 7, units: rows(2, { domains: [] }), size: 2 }), /missing treatment domains/);
  assert.throws(() => assignUnits({ program: 'p', seed: 7, units: rows(2, { domains: undefined }), size: 2 }), /missing treatment domains/);
  assert.throws(() => assignUnits({ program: 'p', seed: 7, units: rows(2, { domains: ['astrology'] }), size: 2 }), /unknown domain astrology/);
  assert.throws(() => assignUnits({ program: 'p', seed: 7, units: rows(2, { domains: ['performance'] }), size: 2, study }), /empty snippet/);
  assert.throws(() => assignUnits({ program: 'p', seed: 7, units: rows(1), size: 2 }), /needs 2/);
  assert.throws(() => assignUnits({ program: 'p', seed: 7, units: rows(3), size: 3 }), /even/);
  assert.throws(() => assignUnits({ program: 'p', seed: 7, units: [rows(1)[0], rows(1)[0]], size: 2 }), /repeats/);
  const brief = treatmentBrief(study, ['security']);
  assert.match(brief.pointer, new RegExp(`^Design map: ${study.training}; search: orbit design-map search --dir ${study.training} <terms>\\.$`));
  assert.ok(brief.codes.length > 0 && brief.codes.every(c => c.startsWith('GEN-1-SEC')));
});

// ---------------------------------------------------------------------------------------------------------------
// Isolation words and the prompt audit.

test('deny roots: every arm loses the source map, configured map and private folder; control loses the snapshot too', t => {
  const { src, out } = prepared(t);
  const study = loadStudy(out), live = scratch(t, 'live-map-');
  const b = denyRoots(study, 'B', { liveMap: live }), a = denyRoots(study, 'A', { liveMap: live });
  for (const roots of [a, b]) for (const p of [src.dir, live, join(out, 'private')]) assert.ok(roots.includes(p), p);
  assert.ok(!b.includes(join(out, 'training')));
  assert.ok(a.includes(join(out, 'training')) && a.includes(join(out, 'profiles', 'map')));
  for (const arm of ['A', 'B']) assert.ok(reviewerDeny(study, arm).includes(join(out, 'records')), 'critics cannot read other units\' records');
  const claude = executionArgs('claude', { deny: a, cwd: out });
  assert.deepEqual(claude.args.slice(0, 2), ['--strict-mcp-config', '--settings']);
  const settings = JSON.parse(claude.args[2]);
  assert.ok(settings.permissions.deny.includes(`Read(/${src.dir}/**)`));
  // The shell wall: Claude Code's own sandbox denies every command (and its children) the same roots, with writes
  // open as Codex's profile has them, no excluded command, no unsandboxed retry and no silent fallback.
  assert.deepEqual(settings.sandbox, claudeStudySandbox(a));
  assert.deepEqual(settings.sandbox.filesystem.denyRead, a);
  assert.deepEqual(settings.sandbox.filesystem.allowWrite, ['/']);
  assert.equal(settings.sandbox.enabled, true);
  assert.equal(settings.sandbox.failIfUnavailable, true);
  assert.equal(settings.sandbox.allowUnsandboxedCommands, false);
  assert.deepEqual(settings.sandbox.excludedCommands, []);
  assert.equal(settings.sandbox.enableWeakerNetworkIsolation, true, 'gh verifies TLS through the trust service');
  assert.match(claude.read_isolation, /sandbox/);
  assert.doesNotMatch(claude.read_isolation, /not sandboxed/);
  const lists = [];
  const inventory = ({ config }) => { lists.push(config); return [{ name: 'design-map', enabled: !config.includes('mcp_servers.design-map.enabled=false') }]; };
  const codex = executionArgs('codex', { deny: a, cwd: out, env: { HOME: out, CODEX_HOME: join(out, 'none') }, inventory });
  assert.ok(codex.args.includes('mcp_servers.design-map.enabled=false'));
  assert.ok(!codex.args.includes('danger-full-access'));
  assert.ok(codex.args.some(w => w.startsWith('permissions.orbit_study.filesystem=') && w.includes(`"${src.dir}"="deny"`) && w.includes('"/"="write"')));
  assert.deepEqual(codex.mcp.disabled, ['design-map']);
  assert.throws(() => executionArgs('codex', { deny: a, cwd: out, env: { HOME: out }, inventory: () => [{ name: 'stuck', enabled: true }] }), /would still start MCP servers \(stuck\)/);
});

test('the prompt audit refuses a control prompt carrying the map and a treatment prompt without its snippet', t => {
  const { src, out } = prepared(t);
  const study = loadStudy(out), treatment = treatmentBrief(study, ['concurrency']);
  auditPrompt('handover', 'A', { study });
  assert.throws(() => auditPrompt(`handover\n${treatment.brief}`, 'A', { study }), /control prompt carries a map/);
  assert.throws(() => auditPrompt(`see ${src.dir}`, 'A', { study }), /control prompt/);
  assert.throws(() => auditPrompt('handover', 'B', { study, treatment }), /lacks its pointer and snippet/);
  assert.throws(() => auditPrompt(`x\n${treatment.brief}`, 'B', { study, treatment: { ...treatment, snippet: '' } }), /lacks its pointer and snippet/);
  assert.throws(() => auditPrompt(`${treatment.brief}\nDesign map: ${src.dir}`, 'B', { study, treatment }), /exactly one map pointer/);
  auditPrompt(`handover\n\n${treatment.brief}`, 'B', { study, treatment });
});

// ---------------------------------------------------------------------------------------------------------------
// The real launch path: chain/launch-agent.sh on a member run, with fixture provider binaries.

const FAKE = `#!/usr/bin/env node
if (process.argv[2] === '--version') process.exit(1);
const fs = require('node:fs'), path = require('node:path');
const name = path.basename(process.argv[1]), argv = process.argv.slice(2);
const input = argv.includes('exec') || argv.includes('--output-format') ? (() => { try { return fs.readFileSync(0, 'utf8'); } catch { return ''; } })() : '';
const record = v => fs.appendFileSync(process.env.FIXTURE_CALLS, JSON.stringify({ name, argv, input, ...v }) + '\\n');
if (name === 'codex' && argv.includes('mcp') && argv.includes('list')) {
  console.log(JSON.stringify([{ name: 'design-map', enabled: !argv.includes('mcp_servers.design-map.enabled=false'), transport: { type: 'stdio', command: 'node', args: [] } }]));
  process.exit(0);
}
record({ unit: process.env.CHAIN_UNIT ?? null });
if (name === 'codex') {
  console.log(JSON.stringify({ type: 'thread.started', thread_id: '${'00000000-0000-4000-8000-00000000000'}' + (argv.includes('--ephemeral') ? '1' : '2') }));
  const text = argv.includes('--output-schema') ? JSON.stringify({ findings: ['a fixture finding'] }) : 'Fixture critique: check the rollback.';
  console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text } }));
} else if (argv.includes('--output-format')) {
  console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'Fixture critique from Claude.' }));
}
`;

async function studyProgram(t, { reviewer = 'codex', provider = 'claude', enrolStudy = true, exposure = 'snippet', projectSource = null } = {}) {
  const f = await programFixture(t);
  const bin = join(f.home, 'bin'), calls = join(f.home, 'calls.jsonl');
  mkdirSync(bin);
  for (const name of ['claude', 'codex']) writeFileSync(join(bin, name), FAKE, { mode: 0o755 });
  mkdirSync(join(f.home, '.codex'));
  writeFileSync(join(f.home, '.codex', 'config.toml'), '[mcp_servers.design-map]\ncommand = "node"\n');
  appendExclude(f.root);
  f.git('remote', 'add', 'origin', f.root);
  f.git('fetch', '-q', 'origin');
  const env = { ...f.env, PATH: `${bin}:${process.env.PATH}`, FIXTURE_CALLS: calls, CODEX_HOME: join(f.home, '.codex') }; // path-allow: bash, git and node run the study launcher with stubbed providers
  const m = f.member('study-run');
  if (provider === 'codex') {
    const file = join(m.dir, 'run.json'), run = JSON.parse(readFileSync(file, 'utf8'));
    run.plan_snapshot.engine = { provider: 'codex', model: 'gpt-6.1-sol' };
    run.plan_snapshot.limits.agent_minutes = 5;
    writeFileSync(file, JSON.stringify(run));
  }
  const handover2 = f.cli(['handover', 'study-run', '2'], 'run.mjs', env);
  assert.equal(handover2.status, 0, handover2.stderr);
  let study = null;
  if (enrolStudy) {
    study = prepared(t, { reviewer, exposure, projectSource });
    const roster = join(f.home, 'roster.json');
    writeFileSync(roster, JSON.stringify({ program: f.id, units: [
      { plan: PLAN, unit: 'first', kinds: ['feature'], points: 2, domains: ['concurrency'] },
      { plan: PLAN, unit: 'second', kinds: ['feature'], points: 2, domains: ['security'] }] }));
    const cli = args => spawnExited(process.execPath, [STUDY, ...args], { cwd: f.root, env, encoding: 'utf8' });
    for (const args of [['assign', study.out, '--program', f.id, '--roster', roster, '--size', '2'], ['enrol', study.out, '--program', f.id]]) {
      const r = cli(args); assert.equal(r.status, 0, r.stderr);
    }
    study.assignment = JSON.parse(readFileSync(join(study.out, 'assignment.json'), 'utf8'));
    study.cli = cli;
  }
  const launch = unit => spawnExited('bash', [join(REPO, 'chain', 'launch-agent.sh'), 'study-run', String(unit)], { cwd: f.root, env, encoding: 'utf8', timeout: 90_000 });
  // The launched agent is still appending while waitCalls polls: a half-written line reads as nothing yet, and the poll reads again.
  const callsOf = () => readParsed(calls, jsonLines) ?? [];
  const waitCalls = async n => { for (let i = 0; i < 200 && callsOf().filter(c => !c.argv.includes('mcp')).length < n; i++) await new Promise(r => setTimeout(r, 50)); return callsOf(); };
  return { f, m, env, study, launch, calls: callsOf, waitCalls };
}

function appendExclude(root) {
  const file = join(root, '.git', 'info', 'exclude');
  mkdirSync(join(root, '.git', 'info'), { recursive: true });
  writeFileSync(file, (existsSync(file) ? readFileSync(file, 'utf8') : '') + '.orbit/chain/\n.orbit/programs/\nhome/\n');
}

const armOf = (s, unitId) => s.study.assignment.assigned.find(r => r.unit === unitId).arm;
const launches = s => readRecords(s.study.out).filter(r => r.kind === 'launch');

for (const origin of ['git@example.test:team/project.git', 'ssh://git@example.test/team/project.git']) {
  test(`Claude study launch refuses SSH origin ${origin} before recording or starting an agent`, async t => {
    const s = await studyProgram(t);
    s.f.git('remote', 'set-url', 'origin', origin);
    const records = readRecords(s.study.out);
    const r = s.study.cli(['launch', 'study-run', '1', '--provider', 'claude', '--launch', 'ssh-refused']);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /git over SSH fails inside the macOS sandbox.*origin must be HTTPS/);
    assert.equal(r.stdout, '');
    // Exercise the launcher's refusal propagation without fetching from a real SSH host.
    const launched = spawnExited('bash', [join(REPO, 'chain', 'launch-agent.sh'), 'study-run', '1', '--dry-run'],
      { cwd: s.f.root, env: s.env, encoding: 'utf8', timeout: 90_000 });
    assert.equal(launched.status, 1, launched.stderr);
    assert.match(launched.stderr, /study exposure was refused; not launching/);
    assert.deepEqual(readRecords(s.study.out), records, 'no exposure record appended');
    assert.ok(!existsSync(join(s.study.out, 'records', 'prompts')), 'no archived prompt written');
    assert.ok(!readdirSync(s.m.dir).some(name => name.startsWith('study-prompt-')), 'no launch prompt written');
    assert.ok(!s.m.ctx().entries.some(row => row.event === 'agent-launched'), 'no agent launch published');
    assert.deepEqual(s.calls(), [], 'no provider started');
  });
}

for (const [provider, origin] of [
  ['claude', 'https://example.test/team/project.git'],
  ['codex', 'git@example.test:team/project.git'],
]) {
  test(`${provider} study launch accepts ${origin}`, async t => {
    const s = await studyProgram(t, { provider, reviewer: provider === 'codex' ? 'claude' : 'codex' });
    s.f.git('remote', 'set-url', 'origin', origin);
    const r = s.study.cli(['launch', 'study-run', '1', '--provider', provider, '--launch', 'origin-accepted']);
    assert.equal(r.status, 0, r.stderr);
    const prompt = r.stdout.match(/^prompt=(.+)$/m)?.[1];
    assert.ok(prompt, r.stdout);
    const [record] = launches(s);
    assert.equal(record.provider, provider);
    assert.equal(record.launch, 'origin-accepted');
    assert.equal(record.prompt.sha256, sha(readFileSync(prompt)));
    assert.equal(readFileSync(join(s.study.out, record.prompt.file), 'utf8'), readFileSync(prompt, 'utf8'));
  });
}

test('Claude study launch refuses an unreadable origin before recording exposure', async t => {
  const s = await studyProgram(t);
  s.f.git('remote', 'remove', 'origin');
  const records = readRecords(s.study.out);
  const r = s.study.cli(['launch', 'study-run', '1', '--provider', 'claude', '--launch', 'missing-origin']);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /cannot read the main checkout's origin/);
  assert.deepEqual(readRecords(s.study.out), records);
  assert.ok(!existsSync(join(s.m.dir, 'study-prompt-1-missing-origin.md')));
});

test('Claude units: control gets no map and the default profile, treatment its snippet, pointer and training profile; recovery keeps the arm', async t => {
  const s = await studyProgram(t);
  for (const unit of [1, 2]) { const r = s.launch(unit); assert.equal(r.status, 0, r.stderr); }
  const agents = (await s.waitCalls(2)).filter(c => c.name === 'claude');
  assert.equal(agents.length, 2);
  const recs = launches(s);
  for (const [unit, unitId] of [[1, 'first'], [2, 'second']]) {
    const call = agents.find(c => c.unit === String(unit)), rec = recs.find(r => r.unit === unit), arm = armOf(s, unitId);
    const prompt = call.argv.at(-1);
    assert.equal(rec.arm, arm);
    assert.equal(sha(prompt), rec.prompt.sha256, 'the recorded hash is of the bytes the agent received');
    assert.equal(readFileSync(join(s.study.out, rec.prompt.file), 'utf8'), prompt, 'the archived prompt is the actual prompt');
    assert.equal(rec.handover_sha256, sha(readFileSync(join(s.m.dir, `handover-${unit}.md`))));
    assert.ok(prompt.startsWith(readFileSync(join(s.m.dir, `handover-${unit}.md`), 'utf8').trimEnd()));
    assert.ok(prompt.includes(`orbit chain review study-run ${unit} --file <note.md>`), 'both arms get the same one review');
    const at = call.argv.indexOf('--strict-mcp-config');
    assert.ok(at > 0, 'no user MCP server (the full live map) in either arm');
    const settings = JSON.parse(call.argv[call.argv.indexOf('--settings') + 1]), deny = settings.permissions.deny;
    assert.ok(deny.includes(`Read(/${s.study.src.dir}/**)`) && deny.includes(`Read(/${join(s.study.out, 'private')}/**)`));
    // Both arms: the shell sandbox denies the same roots the Read rules do, and the record names both mechanisms.
    const shell = settings.sandbox.filesystem.denyRead;
    assert.ok(shell.includes(s.study.src.dir) && shell.includes(join(s.study.out, 'private')), 'shell commands cannot read the source map or private/');
    assert.deepEqual(shell, rec.deny, 'the sandbox denies exactly the recorded roots');
    assert.deepEqual(settings.sandbox, claudeStudySandbox(rec.deny));
    assert.equal(settings.sandbox.allowUnsandboxedCommands, false);
    assert.equal(settings.sandbox.failIfUnavailable, true);
    assert.match(rec.read_isolation, /claude-sandbox/);
    assert.deepEqual(rec.mcp, { mode: 'strict-mcp-config', servers: [] });
    assert.equal(rec.attempt, 1);
    assert.equal(rec.recovery, false);
    if (arm === 'A') {
      assert.ok(!prompt.includes('Design map:') && !prompt.includes(s.study.out) && !prompt.includes('design-map'), 'control: no pointer, snippet or path');
      assert.ok(deny.includes(`Read(/${join(s.study.out, 'training')}/**)`), 'control cannot read the snapshot');
      assert.ok(shell.includes(join(s.study.out, 'training')), 'control: no shell read of the snapshot either');
      assert.deepEqual(rec.profile, { name: 'default', hash: s.study.manifest.profiles.default.hash });
      assert.equal(rec.corpus, null);
      assert.equal(rec.snippet, null);
    } else {
      const domain = unitId === 'first' ? 'concurrency' : 'security';
      assert.ok(prompt.includes(`Design map: ${join(s.study.out, 'training')}; search: orbit design-map search --dir ${join(s.study.out, 'training')} <terms>.`));
      assert.ok(rec.snippet.codes.length > 0 && rec.snippet.codes.every(c => prompt.includes(`${c}: `)));
      assert.deepEqual(rec.snippet.domains, [domain]);
      assert.ok(rec.snippet.code_points <= 1200);
      assert.ok(!deny.includes(`Read(/${join(s.study.out, 'training')}/**)`));
      assert.ok(!shell.includes(join(s.study.out, 'training')), 'treatment: the snapshot stays readable to its shell');
      assert.deepEqual(rec.profile, { name: 'map', hash: s.study.manifest.profiles.map.hash });
      assert.deepEqual(rec.corpus, { dir: join(s.study.out, 'training'), hash: s.study.manifest.training.hash, snapshot_sha256: s.study.manifest.training.snapshot_sha256 });
    }
  }
  // Recovery: the supervisor relaunches unit 1; the same frozen arm, a second attempt recorded.
  const again = s.launch(1); assert.equal(again.status, 0, again.stderr);
  await s.waitCalls(3);
  const first = launches(s).filter(r => r.unit === 1);
  assert.equal(first.length, 2);
  assert.equal(first[1].arm, first[0].arm);
  assert.equal(first[1].attempt, 2);
  assert.equal(first[1].recovery, true);
  assert.equal(first[1].prompt.sha256, first[0].prompt.sha256);
  assert.notEqual(first[1].launch, first[0].launch);
  // The program planner's boundary brief carries no map in a study program.
  const p = { ...loadProject(s.f.root), designMap: { dir: s.study.src.dir } };
  assert.ok(!programBrief(p, { branch: 'b', worktree: 'w', program: s.f.id }).includes('Design map:'));
  assert.match(programBrief(p, { branch: 'b', worktree: 'w' }), /^Design map: /m, 'only the enrolled program drops it');
});

test('a study launch refuses altered frozen input and an unrecorded unit, and starts nothing', async t => {
  const s = await studyProgram(t);
  const entry = join(s.study.out, 'training', readMap(join(s.study.out, 'training')).files[0].path);
  writeFileSync(writeable(entry), 'tampered');
  const r = s.launch(1);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /altered frozen input: the training snapshot changed/);
  assert.match(r.stderr, /study exposure was refused; not launching/);
  assert.equal(s.calls().filter(c => !c.argv.includes('mcp')).length, 0, 'no agent started');
  const assignment = join(s.study.out, 'assignment.json');
  writeFileSync(writeable(assignment), readFileSync(assignment, 'utf8').replace('"second"', '"other"'));
  const r2 = s.launch(2);
  assert.match(r2.stderr, /assignment.json changed after enrolment/);
  // A malformed switch refuses at preflight.
  writeFileSync(join(s.f.dir, 'study.json'), '{');
  const r3 = s.launch(1);
  assert.match(r3.stderr, /malformed study enrolment/);
  assert.equal(s.calls().filter(c => !c.argv.includes('mcp')).length, 0);
});

test('Codex units run under a permission profile with every MCP server off; a Codex review from a Codex unit is refused', async t => {
  const s = await studyProgram(t, { provider: 'codex', reviewer: 'claude' });
  for (const unit of [1, 2]) { const r = s.launch(unit); assert.equal(r.status, 0, r.stderr); }
  const agents = (await s.waitCalls(2)).filter(c => c.name === 'codex' && c.argv[0] === 'exec');
  assert.equal(agents.length, 2);
  for (const call of agents) {
    const rec = launches(s).find(r => r.unit === Number(call.unit));
    assert.ok(!call.argv.includes('danger-full-access'));
    assert.ok(call.argv.includes('default_permissions="orbit_study"'));
    assert.ok(call.argv.includes('mcp_servers.design-map.enabled=false'));
    const fs = call.argv.find(w => w.startsWith('permissions.orbit_study.filesystem='));
    assert.ok(fs.includes(`"${s.study.src.dir}"="deny"`) && fs.includes(`"${join(s.study.out, 'private')}"="deny"`));
    assert.equal(fs.includes(`"${join(s.study.out, 'training')}"="deny"`), rec.arm === 'A');
    assert.deepEqual(rec.mcp, { mode: 'codex-disabled', disabled: ['design-map'], servers: [] });
    assert.equal(sha(call.argv.at(-1)), rec.prompt.sha256);
    assert.equal(rec.provider, 'codex');
    assert.equal(rec.model, 'gpt-6.1-sol');
  }
  const nested = await studyProgram(t, { provider: 'codex', reviewer: 'codex' });
  const r = nested.launch(1);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /cannot run a Codex review: its seatbelt sandbox cannot nest/);
});

test('non-study programs keep today\'s launch: the handover as prompt, no MCP or settings words, no study line', async t => {
  const s = await studyProgram(t, { enrolStudy: false });
  const pre = s.f.cli(['preflight', 'study-run', '1'], 'run.mjs', s.env);
  assert.equal(pre.status, 0, pre.stderr);
  assert.ok(!/^study=/m.test(pre.stdout));
  const r = s.launch(1); assert.equal(r.status, 0, r.stderr);
  const [call] = (await s.waitCalls(1)).filter(c => c.name === 'claude');
  assert.equal(call.argv.at(-1), readFileSync(join(s.m.dir, 'handover-1.md'), 'utf8').replace(/\n+$/, ''));
  assert.ok(!call.argv.includes('--strict-mcp-config') && !call.argv.includes('--settings'));
  assert.deepEqual(call.argv.slice(0, 2), ['-p', '--session-id']);
  // Without an enrolment the planner's boundary brief keeps the configured map's pointer.
  const p = { ...loadProject(s.f.root), designMap: { dir: sourceMap(t).dir } };
  assert.match(programBrief(p, { branch: 'b', worktree: 'w', program: s.f.id }), /^Design map: /m);
});

test('dry launches record exposure too, and teardown removes only the program switch', async t => {
  const s = await studyProgram(t);
  const r = spawnExited('bash', [join(REPO, 'chain', 'launch-agent.sh'), 'study-run', '1', '--dry-run'], { cwd: s.f.root, env: s.env, encoding: 'utf8', timeout: 90_000 });
  assert.equal(r.status, 0, r.stderr);
  const rec = launches(s).at(-1);
  assert.equal(rec.dry_run, true);
  assert.equal(rec.arm, armOf(s, 'first'));
  const programs = join(s.f.root, '.orbit', 'programs');
  assert.ok(readEnrolment(s.f.id, programs));
  teardown({ program: s.f.id, programsRoot: programs });
  assert.equal(readEnrolment(s.f.id, programs), null);
  assert.ok(existsSync(join(s.study.out, 'training')) && existsSync(join(s.study.out, 'study.json')), 'the study folder stays as evidence');
  assert.equal(readRecords(s.study.out).at(-1).kind, 'teardown');
  assert.throws(() => enrol(s.study.out, { program: 'other', programsRoot: programs }), /assignment is for program fixture-program/);
  assert.throws(() => freezeAssignment(s.study.out, { program: s.f.id, roster: join(s.f.home, 'roster.json'), size: 2 }), /already frozen/);
});

// ---------------------------------------------------------------------------------------------------------------
// The unit's one review and the eval: both critics are kept out of held-out entries and sidecars.

test('the unit review uses the arm\'s profile, denies the critic the answer key, records once and reuses on recovery', async t => {
  for (const reviewer of ['codex', 'claude']) {
    const s = await studyProgram(t, { reviewer });
    const note = join(s.f.root, 'note.md');
    writeFileSync(note, '# Note\n\nWe add a cache.\n');
    for (const [unit, unitId] of [[1, 'first'], [2, 'second']]) {
      const r = s.study.cli(['review', 'study-run', String(unit), '--file', note, '--context', s.f.root]);
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /Fixture critique/);
      const call = s.calls().filter(c => c.name === reviewer && (c.argv.includes('exec') || c.argv.includes('--output-format'))).at(-1);
      const arm = armOf(s, unitId), training = join(s.study.out, 'training');
      const denied = [s.study.src.dir, join(s.study.out, 'private'), join(s.study.out, 'records')];
      if (reviewer === 'codex') {
        assert.ok(!call.argv.includes('read-only') || !call.argv.includes('-s'), 'the permission profile, not -s, so the denies hold');
        const fs = call.argv.find(w => w.startsWith('permissions.orbit_review.filesystem='));
        for (const p of denied) assert.ok(fs.includes(`"${p}"="deny"`), p);
        assert.equal(fs.includes(`"${training}"="deny"`), arm === 'A');
        assert.ok(call.argv.includes('mcp_servers.design-map.enabled=false'));
        assert.equal(call.argv.includes(training), arm === 'B', 'only treatment adds the snapshot as its corpus');
        assert.equal(call.input.includes('Design review questions'), arm === 'B', 'treatment: the rendered training profile');
      } else {
        const deny = JSON.parse(call.argv[call.argv.indexOf('--settings') + 1]).permissions.deny;
        for (const p of denied) assert.ok(deny.includes(`Read(/${p}/**)`), p);
        assert.ok(call.argv.includes('--strict-mcp-config'));
        const practices = call.argv[call.argv.indexOf('--append-system-prompt-file') + 1];
        assert.equal(practices, join(s.study.out, 'profiles', arm === 'B' ? 'map' : 'default', 'practices.md'));
      }
      assert.equal(call.input.includes(`Reference documents are available read-only under ${training}`), arm === 'B');
      assert.ok(!call.input.includes(s.study.src.dir), 'the prompt never names the source map');
      const rec = readRecords(s.study.out).filter(x => x.kind === 'review').at(-1);
      assert.equal(rec.arm, arm);
      assert.equal(rec.profile.name, arm === 'B' ? 'map' : 'default');
      assert.equal(rec.profile.hash, s.study.manifest.profiles[rec.profile.name].hash);
      assert.deepEqual(rec.mcp.servers, []);
    }
    const before = s.calls().length;
    const again = s.study.cli(['review', 'study-run', '1', '--file', note, '--context', s.f.root]);
    assert.equal(again.status, 0, again.stderr);
    assert.match(again.stderr, /already reviewed/);
    assert.equal(s.calls().length, before, 'no second review turn');
  }
});

test('socrates eval --study: both critics are denied the eval set, held-out entries and private manifests', async t => {
  const s = await studyProgram(t);
  const set = join(s.study.out, 'private', 'set');
  mkdirSync(set);
  writeFileSync(join(set, 'n01.md'), '# Note\n\nA plan.\n');
  writeFileSync(join(set, 'n01.md.flaws.json'), JSON.stringify([{ id: 'f1', kind: 'unsupported claim', match: { words: ['fixture'] } }]));
  const evalRun = (args, setDir = set) => spawnExited(process.execPath, [join(REPO, 'ops', 'socrates.mjs'), 'eval', '--set', setDir, '--profile', 'default', '--profile', 'map', '--study', s.study.out, '--context', s.f.root, '--json', ...args], { cwd: s.f.root, env: s.env, encoding: 'utf8' });
  const r = evalRun([]);
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.study.study_sha256, loadStudy(s.study.out).sha256);
  const calls = s.calls().filter(c => c.name === 'codex' && c.argv.includes('--output-schema'));
  assert.equal(calls.length, 2);
  for (const [i, name] of ['default', 'map'].entries()) {
    const fs = calls[i].argv.find(w => w.startsWith('permissions.orbit_review.filesystem='));
    for (const p of [set, join(s.study.out, 'private'), s.study.src.dir]) assert.ok(fs.includes(`"${p.startsWith(set) ? join(s.study.out, 'private') : p}"="deny"`), `${name}: ${p}`);
    assert.equal(fs.includes(`"${join(s.study.out, 'training')}"="deny"`), name === 'default');
    assert.equal(report.profiles[i].hash, s.study.manifest.profiles[name].hash);
    assert.ok(report.profiles[i].deny_read.includes(join(s.study.out, 'private')));
  }
  // A freeze can be above private/set, but its source manifest must not escape the study's read denial.
  writeFileSync(join(set, 'eval-manifest.json'), '{}');
  writeFileSync(join(s.study.out, 'source-manifest.json'), JSON.stringify({notes: {'n01.md': {sound:false,check:'Private answer.'}}}));
  const files = ['private/set/eval-manifest.json','private/set/n01.md','private/set/n01.md.flaws.json','source-manifest.json'];
  const aggregate = createHash('sha256');
  for (const name of files) {
    const path = Buffer.from(name), content = readFileSync(join(s.study.out,name));
    aggregate.update(`${path.length}:`).update(path).update(`${content.length}:`).update(content);
  }
  const freeze = join(s.study.out,'freeze.json');
  writeFileSync(freeze,JSON.stringify({version:1,algorithm:'sha256-length-framed-v1',files,sha256:aggregate.digest('hex')}));
  const beforeLeak = s.calls().length;
  const leaking = evalRun(['--freeze',freeze]);
  assert.equal(leaking.status,64,leaking.stderr);
  assert.match(leaking.stderr,/source.manifest.*private/);
  assert.equal(s.calls().length,beforeLeak,'no critic sees a manifest outside the study private folder');
  const outside = scratch(t, 'outside-set-');
  writeFileSync(join(outside, 'n01.md'), '# Note\n');
  writeFileSync(join(outside, 'n01.md.flaws.json'), '[]');
  const refused = evalRun([], outside);
  assert.equal(refused.status, 64);
  assert.match(refused.stderr, /eval set must live under the study's private folder/);
  const other = spawnSync(process.execPath, [join(REPO, 'ops', 'socrates.mjs'), 'eval', '--set', set, '--profile', 'default', '--profile', 'live', '--study', s.study.out, '--context', s.f.root], { cwd: s.f.root, env: s.env, encoding: 'utf8' });
  assert.match(other.stderr, /study's own profiles/);
});

function projectSource(t) {
  const dir = scratch(t, 'study-project-');
  mkdirSync(join(dir, 'entries/concurrency'), { recursive: true });
  const text = entryText('PROJ-1-CHOICE', 'concurrency', 1)
    .replace('kind: rule', 'kind: decision')
    .replace('citations:', "details: {choice: Fence publication, why: Leases expire, alternatives: Polling leaves overlaps}\ncitations:")
    .replace('{ book: GEN, file: book.md, chapter: 1, lines: [1, 2] }',
      `{ book: project, file: task/lease.md, chapter: Lease, lines: [1, 2], class: project, source_kind: task, source_id: 'task:BF-123', repository: project, path: backlog/archive/bf-123.md, commit: '${'a'.repeat(40)}' }`);
  writeFileSync(join(dir, 'entries/concurrency/PROJ-1-CHOICE.md'), text);
  return dir;
}

test('consultation preparation freezes the exposure and a project snapshot and refuses altered snapshot bytes', t => {
  const source = projectSource(t), { out } = prepared(t, { exposure: 'consultation', projectSource: source });
  const study = loadStudy(out);
  assert.equal(study.manifest.exposure, 'consultation');
  const treatment = treatmentBrief(study, ['concurrency'], { kinds: ['bugfix'], required_domains: ['concurrency'] });
  assert.ok(treatment.brief.indexOf(study.project) < treatment.brief.indexOf('--domain <domain>'));
  assert.match(treatment.brief, /decisions and incidents/);
  assert.doesNotMatch(treatment.brief, /PROJ-1-CHOICE:|GEN-1-CON\d+:/);
  const denies = denyRoots(study, 'A');
  assert.ok(denies.includes(source));
  assert.ok(denies.includes(study.project));
  assert.ok(!denyRoots(study, 'B').includes(study.project));
  const file = join(study.project, 'entries/concurrency/PROJ-1-CHOICE.md');
  writeFileSync(writeable(file), readFileSync(file, 'utf8') + 'changed\n');
  assert.throws(() => loadStudy(out), /altered frozen input.*project/);
});
test('consultation preparation refuses an unknown exposure and a non-project corpus', t => {
  assert.throws(() => prepared(t, { exposure: 'mistyped' }), /exposure/);
  assert.throws(() => prepared(t, { exposure: 'consultation', projectSource: sourceMap(t).dir }), /project.*entries/);
});
test('consultation assignment allows optional docs without snippet domains and freezes required routes for bugfixes', t => {
  const { out } = prepared(t, { exposure: 'consultation' }), study = loadStudy(out);
  const result = assignUnits({ program: 'fixture', seed: 7, size: 2, study, units: [
    ...rows(1, { kinds: ['docs'], domains: [] }),
    ...rows(1, { unit: 'bugfix', kinds: ['bugfix'], domains: [] }),
  ] });
  const docs = result.find(r => r.kinds[0] === 'docs'), bug = result.find(r => r.kinds[0] === 'bugfix');
  assert.match(treatmentBrief(study, docs.domains, docs).brief, /consultation is optional/);
  assert.match(treatmentBrief(study, bug.domains, bug).brief, /testing-and-verification, code-design-and-refactoring, reliability-and-operations/);
});
test('consultation study launch uses frozen enrolment for both arms, records retrieval exposure and preserves control isolation', async t => {
  const source = projectSource(t);
  const s = await studyProgram(t, { exposure: 'consultation', projectSource: source });
  for (const unit of [1, 2]) {
    const r = s.study.cli(['launch', 'study-run', String(unit), '--provider', 'claude', '--launch', `consult-${unit}`, '--dry-run']);
    assert.equal(r.status, 0, r.stderr);
    const prompt = readFileSync(r.stdout.match(/^prompt=(.*)$/m)[1], 'utf8');
    const rec = launches(s).find(r => r.unit === unit);
    assert.equal(rec.arm, armOf(s, unit === 1 ? 'first' : 'second'));
    assert.equal(rec.snippet, null);
    assert.ok(rec.deny.includes(source));
    if (rec.arm === 'B') {
      assert.match(prompt, /before writing the approach/);
      assert.match(prompt, /PR body/);
      assert.match(prompt, /four in all/);
      assert.doesNotMatch(prompt, /GEN-1-\w+:|PROJ-1-CHOICE:/);
      assert.equal(rec.consultation.sha256, sha(treatmentBrief(loadStudy(s.study.out), s.study.assignment.assigned.find(r => r.arm === 'B').domains, s.study.assignment.assigned.find(r => r.arm === 'B')).brief));
      assert.ok(!rec.deny.includes(join(s.study.out, 'project')));
    } else {
      assert.doesNotMatch(prompt, /Design map|design-map search|decisions and incidents/);
      assert.equal(rec.consultation, null);
      assert.ok(rec.deny.includes(join(s.study.out, 'project')));
    }
  }
});

test('study eval denies the configured live project map to both critics', async t => {
  const { evalStudy } = await import('../ops/design_map_study.mjs');
  const s = await studyProgram(t, { exposure: 'consultation' });
  const live = projectSource(t), configFile = join(s.f.root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile));
  config.projectMap = { dir: live };
  writeFileSync(configFile, JSON.stringify(config));
  const options = evalStudy(s.study.out, { set: join(s.study.out, 'private'), names: ['default', 'map'], context: s.f.root });
  for (const name of ['default', 'map']) assert.ok(options.denyFor(name).includes(live), name);
});

test('study prepare CLI selects consultation once before enrolment', t => {
  const src = sourceMap(t), project = projectSource(t), home = scratch(t, 'study-cli-');
  const result = spawnExited(process.execPath, [STUDY, 'prepare', '--dir', src.dir, '--out', join(home, 'study'),
    '--expect-hash', src.hash, '--reviewer', 'claude', '--exposure', 'consultation', '--project-dir', project],
  { cwd: home, env: { ...withoutOrbitEnv(), HOME: home }, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(result.stdout);
  assert.equal(manifest.exposure, 'consultation');
  assert.equal(manifest.project.source, project);
});

test('consultation assignment freezes configured routes and type domains before recovery', t => {
  const study = loadStudy(prepared(t, { exposure: 'consultation' }).out);
  const assigned = assignUnits({ program: 'fixture', seed: 7, size: 2, study,
    routing: { 'kind:bugfix': { required: ['security'] } },
    units: rows(2, { kinds: ['bugfix'], types: ['DB'], domains: [] }) });
  for (const row of assigned) {
    const body = treatmentBrief(study, row.domains, row).brief;
    assert.match(body, /Routed domains: security, data-and-storage, performance, distributed-coordination/);
    assert.doesNotMatch(body, /testing-and-verification/);
    assert.match(body, /Consultation is required/);
  }
});

test('BATCH task consultation reads the existing study enrolment for both arms and refuses malformed enrolment', async t => {
  const s = await studyProgram(t, { exposure: 'consultation', projectSource: projectSource(t) });
  const task = { id: 'BF-ABCDEFGHIJKL', title: 'Fixture', kind: 'bugfix' };
  const brief = unit => spawnExited(process.execPath, [join(REPO, 'ops/task_brief.mjs'), task.id, '--design-map', s.f.root], {
    cwd: s.f.root, env: { ...s.env, CHAIN_RUN_ID: 'study-run', CHAIN_UNIT: String(unit) },
    input: JSON.stringify({ data: [task] }), encoding: 'utf8',
  });
  for (const [unit, id] of [[1, 'first'], [2, 'second']]) {
    const result = brief(unit);
    assert.equal(result.status, 0, result.stderr);
    const row = s.study.assignment.assigned.find(r => r.unit === id);
    if (row.arm === 'B') assert.equal(result.stdout.trimEnd(), treatmentBrief(loadStudy(s.study.out), row.domains, row).brief.trimEnd());
    else assert.equal(result.stdout, '', 'control receives no ordinary consultation fallback');
  }
  const enrolment = join(s.f.dir, 'study.json');
  // The fixture exposes the program directory; use its actual enrolment path, not host state.
  writeFileSync(enrolment, '{broken');
  const result = brief(1);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /malformed study enrolment/);
  assert.equal(result.stdout, '');
});
