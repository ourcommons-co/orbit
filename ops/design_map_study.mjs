#!/usr/bin/env node
// design_map_study.mjs: a prospective design-map study's preparation, frozen assignment and per-unit exposure
// (docs/DESIGN-MAP.md "Design-map study"; protocol: docs/research/design-map-measurement.md).
//
//   orbit design-map study prepare --dir <source map> --out <study> --expect-hash <sha256> --reviewer codex|claude [--review-model M]
//   orbit design-map study assign <study> --program <id> --roster <roster.json> [--size N]
//   orbit design-map study enrol <study> --program <id>        program-scoped switch: <programs>/<id>/study.json
//   orbit design-map study teardown --program <id>             removes that switch; the study folder stays as evidence
//   orbit design-map study verify <study>                      rechecks every frozen hash, the source split included
//   orbit design-map study launch <run> <unit> --provider P --launch <id> [--dry-run]   chain/launch-agent.sh only
//   orbit chain review <run> <unit> --file <note.md> [--context <dir>]                  a study unit's one review
//
// Nothing here changes the source map, the configured map, the installed copy or the project's config. A study is a
// folder outside every repository: study.json (frozen manifest), training/ (the non-held-out entries with rebuilt
// indexes), profiles/ (default, and map whose corpus is training/), records/ (exposure log, prompts, reviews) and
// private/ (the held-out codes, and the operator's eval set and manifests). Every execution agent and critic is
// denied the source map, the configured map and private/; control is denied training/ and profiles/map too, and
// critics records/ as well.
import { isMain } from '../lib/is-main.mjs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { appendFileSync, chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expandHome, mainCheckout, optionalProject } from '../plugin/lib/config.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { DOMAINS, mapHash, readMap, renderMapProfile, writeIndexes } from './design_map.mjs';
import { consultationMarker } from '../lib/design-map-pr.mjs';
import { consultationSteps, designMapBrief } from '../lib/design-map-brief.mjs';
import { taskDomains } from '../lib/design-map-routing.mjs';
import { loadProfile } from './socrates_profile.mjs';
import { claudeDenyRules, codexDenyProfile, codexDisableServers, codexEffectiveServers, codexServers } from './brainstorm.mjs';

const SHIPPED_DEFAULT = fileURLToPath(new URL('../templates/socrates/default/', import.meta.url));
export const PROFILE = { A: 'default', B: 'map' };
const sha = value => createHash('sha256').update(value).digest('hex');
const order = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const fail = message => { throw new Error(message); };
const readJSON = file => JSON.parse(readFileSync(file, 'utf8'));
const inside = (child, parent) => child === parent || child.startsWith(parent + sep);

/** A path's real location, for one that may not exist yet: its nearest existing ancestor resolved. */
export function realish(path) {
  const parts = [];
  let dir = resolve(path);
  while (!existsSync(dir)) { parts.unshift(basename(dir)); dir = dirname(dir); }
  return join(realpathSync(dir), ...parts);
}

/** Every regular file under dir, sorted by byte order, refusing links; hashed with the map's length framing. */
function treeFiles(dir, rel = '') {
  return readdirSync(join(dir, rel)).sort(order).flatMap(name => {
    const path = rel ? `${rel}/${name}` : name, stat = lstatSync(join(dir, path));
    if (stat.isSymbolicLink()) fail(`study snapshot holds a symlink: ${path}`);
    if (stat.isDirectory()) return treeFiles(dir, path);
    if (!stat.isFile()) fail(`study snapshot holds a special file: ${path}`);
    return [{ path, bytes: readFileSync(join(dir, path)) }];
  });
}
const treeHash = dir => mapHash(treeFiles(dir));

function gitTop(path) {
  let dir = realish(path);
  while (!existsSync(dir)) dir = dirname(dir);
  const r = spawnSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** The held-out split of a source map, checked against its entries: fresh, complete and seeded as recorded. */
export function verifySplit(dir, { expectHash } = {}) {
  if (!/^[a-f0-9]{64}$/.test(expectHash ?? '')) fail('--expect-hash must be the source map\'s full SHA-256');
  const map = readMap(dir);
  if (map.faults.length) fail(`source map is not valid: ${map.faults[0]}`);
  const hash = mapHash(map.files);
  if (hash !== expectHash) fail(`altered frozen input: source map hash ${hash} is not ${expectHash}`);
  let meta;
  try { meta = readJSON(join(dir, 'map.json')); } catch { fail('incomplete held-out split: no readable map.json'); }
  if (!object(meta)) fail('incomplete held-out split: map.json must be an object');
  if (meta.hash !== hash || meta.split_hash !== hash) fail('stale held-out split: map.json hash and split_hash must both equal the entries\' hash');
  const { seed, held_out_pct: pct, held_out: held } = meta;
  if (!Number.isSafeInteger(seed) || typeof pct !== 'number' || !(pct > 0 && pct < 100)) fail('incomplete held-out split: seed and held_out_pct are required');
  if (!Array.isArray(held) || !held.every(c => typeof c === 'string')) fail('incomplete held-out split: held_out must list codes');
  const codes = new Set(map.entries.map(e => e.code));
  if (new Set(held).size !== held.length) fail('incomplete held-out split: a code repeats');
  const unknown = held.find(c => !codes.has(c));
  if (unknown) fail(`stale held-out split: it names a code the map lacks: ${unknown}`);
  const size = Math.floor(map.entries.length * pct / 100);
  if (held.length !== size) fail(`incomplete held-out split: ${held.length} codes, expected ${size}`);
  const ranked = map.entries.map(e => ({ code: e.code, rank: sha(JSON.stringify([seed, e.code])) }))
    .sort((a, b) => order(a.rank, b.rank) || order(a.code, b.code)).slice(0, size).map(e => e.code).sort(order);
  const sorted = [...held].sort(order);
  if (ranked.some((c, i) => c !== sorted[i])) fail(`stale held-out split: membership does not reproduce seed ${seed}`);
  return { map, hash, seed, pct, held: sorted, digest: sha(JSON.stringify(sorted)) };
}

function readOnly(dir) {
  for (const { path } of treeFiles(dir)) chmodSync(join(dir, path), 0o444);
}

/**
 * Build a study folder: the training snapshot (exactly the non-held-out entry files at their relative paths, its
 * indexes regenerated from them), the default and training-map review profiles, the private held-out list and
 * study.json, written last and read-only.
 */
export function prepareStudy({ source, out, expectHash, reviewer, reviewModel = null, exposure = 'snippet', projectSource = null, now = new Date() }) {
  if (!['snippet', 'consultation'].includes(exposure)) fail('--exposure must be snippet or consultation');
  if (projectSource && exposure !== 'consultation') fail('--project-dir needs consultation exposure');
  if (!['codex', 'claude'].includes(reviewer)) fail('--reviewer must be codex or claude');
  if (reviewModel !== null && (typeof reviewModel !== 'string' || !reviewModel.trim())) fail('--review-model must be a nonempty string');
  const src = realpathSync(resolve(source)), target = realish(out);
  if (existsSync(target)) fail(`study folder already exists: ${target}`);
  if (inside(target, src) || inside(src, target)) fail('the study folder must be outside the source map');
  const repo = gitTop(target);
  if (repo) fail(`the study folder must be outside every repository (inside ${repo})`);
  const split = verifySplit(src, { expectHash });
  let project = null;
  if (projectSource) {
    const dir = realpathSync(resolve(projectSource)), map = readMap(dir);
    if (inside(dir, src) || inside(src, dir) || inside(target, dir) || inside(dir, target)) fail('project map must be separate from the source map and study');
    if (map.faults.length || !map.entries.length || map.entries.some(e => !['decision', 'incident', 'finding', 'convention', 'gotcha'].includes(e.kind))) fail('project snapshot needs valid project entries');
    const codes = new Set(split.map.entries.map(e => e.code));
    if (map.entries.some(e => codes.has(e.code))) fail('project entries overlap the design source map');
    project = { dir, map };
  }
  const held = new Set(split.held), training = split.map.files.filter(f => !held.has(basename(f.path, '.md')));
  mkdirSync(dirname(target), { recursive: true });
  const tmp = mkdtempSync(join(dirname(target), '.study-'));
  try {
    for (const f of training) {
      mkdirSync(dirname(join(tmp, 'training', f.path)), { recursive: true });
      writeFileSync(join(tmp, 'training', f.path), f.bytes);
    }
    if (project) for (const f of project.map.files) {
      mkdirSync(dirname(join(tmp, 'project', f.path)), { recursive: true });
      writeFileSync(join(tmp, 'project', f.path), f.bytes);
    }
    for (const d of ['private', 'records', 'profiles']) mkdirSync(join(tmp, d));
    writeFileSync(join(tmp, 'private', 'held-out.json'), `${JSON.stringify({ seed: split.seed, held_out_pct: split.pct, held_out: split.held }, null, 2)}\n`);
    renameSync(tmp, target);
  } catch (e) { rmSync(tmp, { recursive: true, force: true }); throw e; }
  try {
    const dir = join(target, 'training');
    writeIndexes(dir);
    rmSync(join(dir, '.design-map.lock'), { force: true });
    const snap = readMap(dir);
    if (snap.faults.length) fail(`training snapshot is not valid: ${snap.faults[0]}`);
    if (snap.entries.some(e => held.has(e.code)) || snap.entries.length !== split.map.entries.length - held.size) fail('training snapshot is not the full map minus held_out');
    renderMapProfile(join(target, 'profiles', 'map'), snap.entries, dir);
    cpSync(SHIPPED_DEFAULT, join(target, 'profiles', 'default'), { recursive: true });
    if (reviewModel) for (const name of ['default', 'map']) {
      const file = join(target, 'profiles', name, 'profile.json');
      writeFileSync(file, `${JSON.stringify({ ...(existsSync(file) ? readJSON(file) : {}), model: reviewModel }, null, 2)}\n`);
    }
    readOnly(dir); readOnly(join(target, 'profiles'));
    if (project) {
      writeIndexes(join(target, 'project'));
      rmSync(join(target, 'project', '.design-map.lock'), { force: true });
      readOnly(join(target, 'project'));
    }
    const hash = name => loadProfile({ main: target, config: { profilesDir: join(target, 'profiles') }, name }).hash;
    const manifest = {
      study_version: 1, created_at: now.toISOString(), exposure,
      ...(project ? { project: { dir: 'project', source: project.dir, entries: project.map.entries.length,
        hash: mapHash(project.map.files), snapshot_sha256: treeHash(join(target, 'project')) } } : {}),
      source: { dir: src, hash: split.hash, split_hash: split.hash, seed: split.seed, held_out_pct: split.pct,
        entries: split.map.entries.length, held_out: split.held.length, held_out_sha256: split.digest },
      training: { dir: 'training', entries: snap.entries.length, hash: mapHash(snap.files), snapshot_sha256: treeHash(dir) },
      profiles: { default: { hash: hash('default') }, map: { hash: hash('map'), corpus: 'training' } },
      review: { provider: reviewer, model: reviewModel },
    };
    writeAtomic(join(target, 'study.json'), `${JSON.stringify(manifest, null, 2)}\n`, { exclusive: true, mode: 0o444 });
    return { dir: target, manifest };
  } catch (e) { rmSync(target, { recursive: true, force: true }); throw e; }
}

/**
 * The frozen study, rechecked. scope 'A' or 'B' reads only what that arm's sandbox may (a unit's review runs inside
 * it); 'full' (assign, enrol, launch, eval) also checks the private held-out list against the snapshot.
 */
export function loadStudy(given, { scope = 'full' } = {}) {
  const dir = realpathSync(resolve(expandHome(given)));
  let bytes, manifest;
  try { bytes = readFileSync(join(dir, 'study.json')); manifest = JSON.parse(bytes); } catch { fail(`not a study folder (no readable study.json): ${dir}`); }
  if (manifest?.study_version !== 1) fail('study.json: unknown study_version');
  if (!['snippet', 'consultation'].includes(manifest.exposure ?? 'snippet')) fail('study.json: unknown exposure');
  if (manifest.project && (manifest.exposure !== 'consultation' || manifest.project.dir !== 'project')) fail('study.json: invalid project snapshot');
  const profilesDir = join(dir, 'profiles'), training = join(dir, 'training');
  const profile = name => {
    const p = loadProfile({ main: dir, config: { profilesDir }, name });
    if (p.hash !== manifest.profiles[name].hash) fail(`altered frozen input: profile ${name} hash ${p.hash} is not ${manifest.profiles[name].hash}`);
    return p;
  };
  const out = { dir, manifest, sha256: sha(bytes), profilesDir, training, privateDir: join(dir, 'private'), records: join(dir, 'records') };
  out.project = manifest.project ? join(dir, 'project') : null;
  if (out.project && (scope === 'B' || scope === 'full')) {
    if (treeHash(out.project) !== manifest.project.snapshot_sha256) fail('altered frozen input: project snapshot changed since preparation');
    const map = readMap(out.project);
    if (map.faults.length || mapHash(map.files) !== manifest.project.hash || map.entries.length !== manifest.project.entries) fail('altered frozen input: project entries changed since preparation');
  }
  if (scope === 'A' || scope === 'full') {
    out.default = profile('default');
    if (out.default.corpusDir) fail('the control profile must have no corpus');
  }
  if (scope === 'B' || scope === 'full') {
    out.map = profile('map');
    if (!out.map.corpusDir || realish(out.map.corpusDir) !== training) fail(`full-map corpus refused: the map profile's corpus must be the study's training snapshot, not ${out.map.corpusDir ?? 'none'}`);
    if (treeHash(training) !== manifest.training.snapshot_sha256) fail('altered frozen input: the training snapshot changed since preparation');
    const snap = readMap(training);
    if (snap.faults.length || mapHash(snap.files) !== manifest.training.hash || snap.entries.length !== manifest.training.entries) fail('altered frozen input: training entries changed since preparation');
    out.entries = snap.entries;
  }
  if (scope === 'full') {
    const held = readJSON(join(dir, 'private', 'held-out.json')).held_out;
    if (sha(JSON.stringify(held)) !== manifest.source.held_out_sha256) fail('altered frozen input: the private held-out list changed');
    const leaked = out.entries.find(e => held.includes(e.code));
    if (leaked) fail(`answer-key leak: held-out entry ${leaked.code} is in the training snapshot`);
  }
  return out;
}

/** Protocol kind key: JSON of the byte-sorted constituent kinds, duplicates kept, `unknown` for a missing kind. */
export const kindKey = kinds => JSON.stringify((kinds?.length ? kinds : [null]).map(k => (typeof k === 'string' && k.trim() ? k : 'unknown')).sort(order));
export const unitId = (plan, unit) => `${plan}#${unit}`;

/** The treatment snippet for these domains, from the training snapshot: pointer plus directives, or a refusal. */
export function treatmentBrief(study, domains, row = {}) {
  if (study.manifest.exposure === 'consultation') {
    const quote = value => `'${value.replace(/'/g, `'\\''`)}'`;
    const task = { kind: row.kinds?.includes('bugfix') ? 'bugfix' : row.kinds?.[0] };
    const designSearch = `orbit design-map search --dir ${quote(study.training)}`;
    const projectSearch = study.project ? `orbit design-map search --dir ${quote(study.project)}` : null;
    const pointer = `Design map: ${study.training}; search: ${designSearch} <terms>.`;
    const brief = [`## Design map (a ${task.kind || 'task'})`, pointer,
      ...(study.project ? [`Project map: ${study.project}.`] : []), '',
      consultationSteps({ task, domains, required: Boolean(row.required_domains?.length), projectSearch, designSearch,
        projectUnavailable: 'no project snapshot is available in this study; record `none found (project map): unavailable` and continue with the design snapshot. Do not read a live map.' }),
      'Copy this frozen study metadata into the PR body outside the Design map section (it is evidence for CI, not an arm selector):',
      consultationMarker({ arm: 'B', required_domains: row.required_domains ?? [] }), '\n'].join('\n');
    return { exposure: 'consultation', brief, pointer };
  }
  const errors = [];
  const brief = designMapBrief({ designMap: { dir: study.training } }, { domains, explicitDir: true, snippet: true, log: m => errors.push(m) });
  if (errors.length || !brief) fail(errors[0] ?? 'design-map brief: empty');
  const [pointer, ...rest] = brief.split('\n');
  const snippet = rest.join('\n');
  if (!snippet.trim()) fail(`empty snippet: no training directive for ${domains.join(', ')}`);
  return { brief, pointer, snippet, codes: snippet.trim().split('\n').map(line => line.split(':')[0]) };
}

/**
 * Pair the first `size` eligible units (roster order) as the protocol says: sort on kind key, points, unit ID; pair
 * neighbours; within a pair the lower SHA-256 of [seed, program, unit ID] is treatment B, the other control A.
 */
export function assignUnits({ program, seed, units, size = 40, study = null, routing = {} }) {
  if (!Number.isSafeInteger(size) || size < 2 || size % 2) fail('size must be a positive even number');
  if (!Array.isArray(units)) fail('roster units must be a list');
  if (units.length < size) fail(`roster has ${units.length} eligible units; the study needs ${size}`);
  const seen = new Set();
  const rows = units.slice(0, size).map((u, i) => {
    if (!object(u) || typeof u.plan !== 'string' || !u.plan || typeof u.unit !== 'string' || !u.unit) fail(`roster unit ${i + 1}: plan and unit are required`);
    const id = unitId(u.plan, u.unit);
    if (seen.has(id)) fail(`roster repeats ${id}`);
    seen.add(id);
    if (!Number.isFinite(u.points) || u.points < 0) fail(`${id}: points must be a nonnegative number`);
    if (!Array.isArray(u.kinds)) fail(`${id}: kinds must be a list`);
    const consultation = study?.manifest.exposure === 'consultation';
    if (!Array.isArray(u.domains) || (!consultation && !u.domains.length)) fail(`missing treatment domains: ${id} predeclares none`);
    const bad = u.domains.find(d => !DOMAINS.includes(d));
    if (bad) fail(`${id}: unknown domain ${bad}`);
    if (consultation && u.types !== undefined && (!Array.isArray(u.types) || u.types.some(t => typeof t !== 'string'))) fail(`${id}: types must be a list of strings`);
    const required = consultation ? [...new Set([
      ...u.kinds.flatMap(kind => taskDomains({ kind }, routing)),
      ...(u.types ?? []).flatMap(type => taskDomains({ type }, routing)),
    ])] : [];
    const domains = [...new Set([...required, ...u.domains])];
    const consultationRow = consultation ? { required_domains: required, types: u.types ?? [] } : {};
    if (study) treatmentBrief(study, domains, { ...u, ...consultationRow });
    return { ...consultationRow, plan: u.plan, unit: u.unit, id, kinds: u.kinds, kind_key: kindKey(u.kinds), points: u.points, domains,
      order_sha256: sha(JSON.stringify([seed, program, id])) };
  });
  rows.sort((a, b) => order(a.kind_key, b.kind_key) || a.points - b.points || order(a.id, b.id));
  const assigned = [];
  for (let p = 0; p < rows.length; p += 2) {
    const pair = [rows[p], rows[p + 1]].sort((a, b) => order(a.order_sha256, b.order_sha256) || order(a.id, b.id));
    assigned.push({ ...pair[0], pair: p / 2 + 1, arm: 'B' }, { ...pair[1], pair: p / 2 + 1, arm: 'A' });
  }
  return assigned;
}

/** Freeze the assignment once, before the program's first launch. */
export function freezeAssignment(given, { program, roster, size = 40, routing = {}, now = new Date() }) {
  const study = loadStudy(given);
  if (!/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(program ?? '')) fail('bad program id');
  const file = join(study.dir, 'assignment.json');
  if (existsSync(file)) fail('the assignment is already frozen');
  const bytes = readFileSync(roster), input = JSON.parse(bytes);
  if (!object(input) || (input.program !== undefined && input.program !== program)) fail('the roster must be an object for this --program');
  const excluded = input.excluded ?? [];
  if (!Array.isArray(excluded) || excluded.some(e => !object(e) || typeof e.plan !== 'string' || typeof e.unit !== 'string' || typeof e.reason !== 'string' || !e.reason.trim())) fail('excluded rows need plan, unit and a reason');
  const assigned = assignUnits({ program, seed: study.manifest.source.seed, units: input.units, size, study, routing });
  const ids = new Set(assigned.map(r => r.id));
  const clash = excluded.find(e => ids.has(unitId(e.plan, e.unit)));
  if (clash) fail(`${unitId(clash.plan, clash.unit)} is both assigned and excluded`);
  const value = { program, seed: study.manifest.source.seed, size, study_sha256: study.sha256, roster_sha256: sha(bytes), created_at: now.toISOString(),
    assigned, excluded: excluded.map(e => ({ plan: e.plan, unit: e.unit, id: unitId(e.plan, e.unit), reason: e.reason })) };
  writeAtomic(file, `${JSON.stringify(value, null, 2)}\n`, { exclusive: true, mode: 0o444 });
  return value;
}

export const enrolmentFile = (program, programsRoot) => join(programsRoot, program, 'study.json');

/** The program's study switch, or null; a malformed one refuses rather than launching unmeasured. */
export function readEnrolment(program, programsRoot) {
  const file = enrolmentFile(program, programsRoot);
  if (!existsSync(file)) return null;
  let value = null;
  try { value = readJSON(file); } catch { /* reported below */ }
  if (!object(value) || typeof value.dir !== 'string' || !/^[a-f0-9]{64}$/.test(value.study_sha256 ?? '') || !/^[a-f0-9]{64}$/.test(value.assignment_sha256 ?? '')) fail(`malformed study enrolment: ${file}`);
  return value;
}

function appendRecord(study, record) {
  mkdirSync(study.records, { recursive: true });
  appendFileSync(join(study.records, 'exposures.jsonl'), `${JSON.stringify({ ts: new Date().toISOString(), ...record })}\n`);
}
export function readRecords(dir) {
  const file = join(dir, 'records', 'exposures.jsonl');
  return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
}

export function enrol(given, { program, programsRoot }) {
  const study = loadStudy(given);
  const assignment = join(study.dir, 'assignment.json');
  if (!existsSync(assignment)) fail('freeze the assignment (study assign) before enrolling');
  const bytes = readFileSync(assignment), value = JSON.parse(bytes);
  if (value.program !== program) fail(`the assignment is for program ${value.program}, not ${program}`);
  if (value.study_sha256 !== study.sha256) fail('altered frozen input: study.json changed after assignment');
  if (!existsSync(join(programsRoot, program, 'program.json'))) fail(`no program ${program} under ${programsRoot}`);
  const file = enrolmentFile(program, programsRoot);
  if (existsSync(file)) fail(`program ${program} is already enrolled`);
  const pointer = { dir: study.dir, study_sha256: study.sha256, assignment_sha256: sha(bytes), enrolled_at: new Date().toISOString() };
  writeAtomic(file, `${JSON.stringify(pointer, null, 2)}\n`, { exclusive: true });
  appendRecord(study, { kind: 'enrol', program, study_sha256: study.sha256, assignment_sha256: pointer.assignment_sha256 });
  return pointer;
}

export function teardown({ program, programsRoot }) {
  const pointer = readEnrolment(program, programsRoot);
  if (!pointer) fail(`program ${program} has no study enrolment`);
  appendRecord({ records: join(pointer.dir, 'records') }, { kind: 'teardown', program });
  rmSync(enrolmentFile(program, programsRoot));
  return pointer;
}

/** The enrolled study and this unit's frozen row, every hash rechecked; arm 'excluded' for a recorded exclusion. */
export function studyUnit({ program, plan, unit, programsRoot, scope = 'full' }) {
  const pointer = readEnrolment(program, programsRoot);
  if (!pointer) fail(`program ${program} is not enrolled in a study`);
  const assignmentBytes = readFileSync(join(pointer.dir, 'assignment.json'));
  if (sha(assignmentBytes) !== pointer.assignment_sha256) fail('altered frozen input: assignment.json changed after enrolment');
  const assignment = JSON.parse(assignmentBytes);
  const id = unitId(plan, unit);
  const row = assignment.assigned.find(r => r.id === id) ?? (assignment.excluded.some(r => r.id === id) ? { id, plan, unit, arm: 'excluded' } : null);
  if (!row) fail(`${id} is in neither the frozen assignment nor its exclusions; not launching an unrecorded unit`);
  const study = loadStudy(pointer.dir, { scope: scope === 'arm' ? (row.arm === 'B' ? 'B' : 'A') : scope });
  if (study.sha256 !== pointer.study_sha256) fail('altered frozen input: study.json changed after enrolment');
  return { study, row, assignment, pointer };
}

/** Folders an arm's execution agent may not read; a critic is denied records/ as well. */
export function denyRoots(study, arm, { liveMap = null, liveProjectMap = null } = {}) {
  const roots = [study.manifest.source.dir, liveMap, liveProjectMap, study.manifest.project?.source, study.privateDir, ...(arm === 'B' ? [] : [study.training, study.project, join(study.profilesDir, 'map')])];
  return [...new Set(roots.filter(Boolean).map(realish))];
}
export const reviewerDeny = (study, arm, opts) => [...new Set([...denyRoots(study, arm, opts), realish(study.records)])];

/** The prompt block a study unit gets after its handover: B's pointer and snippet, then the same review step. */
export function studyBlock({ arm, runId, unit, treatment = null }) {
  if (arm === 'excluded') return '';
  return [
    '## Study review',
    '',
    'This unit is part of a recorded study; its arm is frozen and unchanged on recovery.',
    ...(arm === 'B' ? ['', treatment.brief.trimEnd()] : []),
    '',
    `Before you implement, write the unit's design note (approach, alternatives, risks, checks) as a Markdown file in your worktree and run \`orbit chain review ${runId} ${unit} --file <note.md>\` once. It prints one critique; record each finding's disposition and reason in the pull request. Request no other review of the note.`,
  ].join('\n');
}

/** Audit the actual prompt bytes: control carries no map, treatment carries exactly its pointer and snippet. */
export function auditPrompt(prompt, arm, { study, liveMap = null, liveProjectMap = null, treatment = null }) {
  const others = [study.manifest.source.dir, study.manifest.project?.source, liveMap, liveProjectMap].filter(Boolean);
  if (arm === 'B') {
    if (treatment?.exposure === 'consultation') {
      if (!prompt.includes(treatment.brief.trimEnd())) fail('treatment prompt lacks its consultation procedure and record');
    } else if (!treatment?.snippet.trim() || !prompt.includes(treatment.brief.trimEnd())) fail('treatment prompt lacks its pointer and snippet');
    if (prompt.split('Design map: ').length !== 2) fail('treatment prompt must carry exactly one map pointer');
    if (others.some(p => prompt.includes(p))) fail('treatment prompt names a map other than the training snapshot');
    if (treatment.exposure !== 'consultation' && Array.from(treatment.brief).length > 1200) fail('treatment block exceeds the 1,200-code-point budget');
  } else if (prompt.includes('Design map: ') || [...others, study.training, study.project].filter(Boolean).some(p => prompt.includes(p)) || prompt.includes('design-map search') || prompt.includes('## Design map')) {
    fail(`${arm === 'A' ? 'control' : 'excluded'} prompt carries a map pointer, snippet or path`);
  }
}

const CODEX_STUDY = 'orbit_study';

/**
 * A Claude unit's shell wall: Claude Code's own sandbox (Seatbelt on macOS, Bubblewrap on Linux) denies every
 * command and child process the arm's roots, as the Codex profile does. Writes stay open everywhere (Codex's
 * "/"="write"; the sandbox still protects settings files and .git/hooks), no command is excluded, a blocked command
 * is never retried unsandboxed, and a host without a sandbox refuses to start rather than running open: a control
 * unit that silently ran unsandboxed would void its arm. The Read rules beside it stay, since the sandbox wraps
 * shell commands only. Probed with a real turn (docs/DESIGN-MAP.md, "Design-map study", the probe).
 */
export const claudeStudySandbox = deny => ({
  enabled: true,
  failIfUnavailable: true,
  autoAllowBashIfSandboxed: true,
  allowUnsandboxedCommands: false,
  excludedCommands: [],
  // gh (Go) verifies TLS through macOS's trust service, which Seatbelt otherwise hides: without this the probe's
  // `gh api user` failed with "x509: OSStatus -26276". Excluding `gh *` instead would run it unsandboxed, and
  // `gh pr create --body-file <denied file>` is a read of the map.
  enableWeakerNetworkIsolation: true,
  filesystem: { allowWrite: ['/'], denyRead: [...deny] },
});
export const CLAUDE_READ_ISOLATION = 'claude-permission-deny (Read, Grep and Glob) and claude-sandbox-denyRead (shell commands and their children; no unsandboxed retry)';

/** Execution-agent words: Claude gets no MCP server, Read/Grep/Glob denies and the shell sandbox; Codex a profile denying the roots. */
export function executionArgs(provider, { deny, cwd, env = process.env, inventory = codexEffectiveServers }) {
  if (provider === 'claude') {
    const settings = { permissions: { deny: claudeDenyRules(deny) }, sandbox: claudeStudySandbox(deny) };
    return { args: ['--strict-mcp-config', '--settings', JSON.stringify(settings)],
      mcp: { mode: 'strict-mcp-config', servers: [] }, read_isolation: CLAUDE_READ_ISOLATION };
  }
  // Writes everywhere, as danger-full-access did, with the roots unreadable: Codex's seatbelt enforces both.
  const base = [...codexDenyProfile(CODEX_STUDY, deny, { write: true }), '-c', `permissions.${CODEX_STUDY}.network.enabled=true`, '-c', 'approval_policy="never"'];
  const names = inventory({ config: base, dir: cwd, env }).filter(s => s.enabled !== false).map(s => s.name);
  const args = [...base, ...codexDisableServers({ names, keep: [], configured: codexServers({ dir: cwd, env }) })];
  const left = inventory({ config: args, dir: cwd, env }).filter(s => s.enabled !== false).map(s => s.name);
  if (left.length) fail(`Codex would still start MCP servers (${left.join(', ')}); refusing the study launch`);
  return { args, mcp: { mode: 'codex-disabled', disabled: names, servers: [] }, read_isolation: 'codex-permission-profile (seatbelt read deny)' };
}

const configuredMap = (root, key = 'designMap') => {
  const dir = optionalProject(root)?.[key]?.dir;
  return dir ? realish(expandHome(dir)) : null;
};

/**
 * One launch's exposure: recheck every frozen hash, compose and audit the prompt from the handover, compute the
 * agent's isolation words and record it all before the agent starts. Returns the prompt file and the extra words.
 */
export async function launchExposure({ runId, unit, provider, launch, dryRun = false, env = process.env }) {
  const { loadRun, repoRoot } = await import('../chain/run.mjs');
  const { unitEntryFor } = await import('../chain/plan-check.mjs');
  const { programsDir } = await import('../chain/program-paths.mjs');
  const ctx = loadRun(runId), root = repoRoot();
  if (!ctx.run.program) fail('a study launch needs a program member run');
  const entry = unitEntryFor(ctx.plan, unit);
  if (!entry || unit > ctx.plan.units.length) fail(`unit ${unit} has no stable plan unit (repeat units cannot be assigned)`);
  const { study, row, pointer } = studyUnit({ program: ctx.run.program, plan: ctx.run.plan, unit: entry.id, programsRoot: programsDir(root) });
  if (row.arm !== 'excluded' && provider === 'codex' && study.manifest.review.provider === 'codex') {
    fail('a Codex unit cannot run a Codex review: its seatbelt sandbox cannot nest; prepare the study with --reviewer claude');
  }
  if (provider === 'claude') {
    const origin = spawnSync('git', ['-C', mainCheckout(root) ?? root, 'remote', 'get-url', 'origin'], { encoding: 'utf8', env });
    if (origin.status !== 0) fail("cannot read the main checkout's origin; refusing the Claude study launch");
    const url = origin.stdout.trim();
    if (url.startsWith('ssh://') || (!url.includes('://') && /^[^/:\s]+:/.test(url))) {
      fail('git over SSH fails inside the macOS sandbox; the main checkout\'s origin must be HTTPS for a Claude study launch');
    }
  }
  const liveMap = configuredMap(root), liveProjectMap = configuredMap(root, 'projectMap');
  const handover = readFileSync(join(ctx.dir, `handover-${unit}.md`), 'utf8');
  const treatment = row.arm === 'B' ? treatmentBrief(study, row.domains, row) : null;
  const block = studyBlock({ arm: row.arm, runId, unit, treatment });
  // No trailing newline: the launcher's $(cat ...) would strip it, and the recorded bytes must be the bytes sent.
  const prompt = (block ? `${handover.trimEnd()}\n\n${block}` : handover).replace(/\n+$/, '');
  auditPrompt(prompt, row.arm, { study, liveMap, liveProjectMap, treatment });
  const deny = denyRoots(study, row.arm, { liveMap, liveProjectMap });
  const exec = executionArgs(provider, { deny, cwd: root, env });
  const earlier = readRecords(study.dir).filter(r => r.kind === 'launch' && r.program === ctx.run.program && r.unit_id === row.id);
  const file = join(ctx.dir, `study-prompt-${unit}-${launch}.md`), copy = join(study.records, 'prompts', `${runId}-${unit}-${launch}.md`);
  writeAtomic(file, prompt);
  mkdirSync(dirname(copy), { recursive: true });
  writeAtomic(copy, prompt);
  appendRecord(study, {
    kind: 'launch', program: ctx.run.program, run: runId, unit, plan: ctx.run.plan, unit_id: row.id, arm: row.arm, pair: row.pair ?? null,
    attempt: earlier.length + 1, recovery: earlier.length > 0, launch, provider, model: ctx.plan.engine.model, dry_run: dryRun,
    study_sha256: study.sha256, assignment_sha256: pointer.assignment_sha256, handover_sha256: sha(handover),
    prompt: { sha256: sha(prompt), bytes: Buffer.byteLength(prompt), file: relative(study.dir, copy) }, pointer: row.arm === 'B',
    consultation: treatment?.exposure === 'consultation' ? { domains: row.domains, required_domains: row.required_domains, sha256: sha(treatment.brief), project: study.manifest.project ?? null } : null,
    snippet: treatment && treatment.exposure !== 'consultation' ? { domains: row.domains, codes: treatment.codes, sha256: sha(treatment.snippet), code_points: Array.from(treatment.brief).length } : null,
    profile: row.arm === 'excluded' ? null : { name: PROFILE[row.arm], hash: study.manifest.profiles[PROFILE[row.arm]].hash },
    corpus: row.arm === 'B' ? { dir: study.training, hash: study.manifest.training.hash, snapshot_sha256: study.manifest.training.snapshot_sha256 } : null,
    review: row.arm === 'excluded' ? null : study.manifest.review, mcp: exec.mcp, read_isolation: exec.read_isolation, deny,
  });
  return { prompt: file, args: exec.args, arm: row.arm };
}

const reviewKey = (program, id) => sha(JSON.stringify([program, id])).slice(0, 20);

/** The unit's one review, with its arm's profile and the critic kept out of the answer key; recorded once. */
export async function reviewUnit({ runId, unit, file, context = process.cwd() }) {
  const { loadRun, repoRoot } = await import('../chain/run.mjs');
  const { unitEntryFor } = await import('../chain/plan-check.mjs');
  const { programsDir } = await import('../chain/program-paths.mjs');
  const { reviewPrompt, reviewTurn } = await import('./socrates.mjs');
  const { DEFAULT_MODEL } = await import('./brainstorm.mjs');
  const ctx = loadRun(runId), root = repoRoot();
  if (!ctx.run.program) fail('not a study run');
  const entry = unitEntryFor(ctx.plan, unit);
  if (!entry) fail(`the plan has no unit ${unit}`);
  const { study, row } = studyUnit({ program: ctx.run.program, plan: ctx.run.plan, unit: entry.id, programsRoot: programsDir(root), scope: 'arm' });
  if (row.arm === 'excluded') fail(`${row.id} is excluded from the study; it has no study review`);
  const out = join(study.records, 'reviews', `${reviewKey(ctx.run.program, row.id)}.md`);
  if (existsSync(out)) return { critique: readFileSync(out, 'utf8'), reused: true };
  const note = realpathSync(file);
  if (!note.endsWith('.md') || !statSync(note).isFile()) fail('the note must be a Markdown file');
  const profile = study[PROFILE[row.arm]], reviewer = study.manifest.review.provider;
  const deny = reviewerDeny(study, row.arm, { liveMap: configuredMap(root), liveProjectMap: configuredMap(root, 'projectMap') });
  const project = optionalProject(context) ?? {};
  const text = readFileSync(note, 'utf8');
  const prompt = reviewPrompt({ note: text, file: note, context, name: project.name ?? 'this project', description: project.description ?? '',
    backlogDir: project.backlog?.dir ?? '', idea: false, profile, reviewer });
  const result = await reviewTurn(reviewer, { context, project: { model: study.manifest.review.model ?? DEFAULT_MODEL }, profile, keep: [], servers: {}, prompt, file: note, denyRead: deny });
  mkdirSync(dirname(out), { recursive: true });
  writeAtomic(out, `${result.critique}\n`, { exclusive: true });
  appendRecord(study, { kind: 'review', program: ctx.run.program, run: runId, unit, plan: ctx.run.plan, unit_id: row.id, arm: row.arm,
    reviewer, model: profile.model ?? study.manifest.review.model, profile: { name: profile.name, hash: profile.hash },
    corpus: row.arm === 'B' ? { dir: study.training, hash: study.manifest.training.hash } : null,
    note_sha256: sha(text), prompt_sha256: sha(prompt), critique_sha256: sha(result.critique), critique: relative(study.dir, out),
    mcp: { reviewer, servers: result.mcp }, deny });
  return { critique: `${result.critique}\n`, reused: false };
}

/** `socrates eval --study`: the study's pinned profiles, both critics denied the answer key and the eval set. */
export function evalStudy(given, { set, names, context = process.cwd() }) {
  const study = loadStudy(given);
  if (!inside(realpathSync(set), study.privateDir)) fail(`the eval set must live under the study's private folder (${study.privateDir}), which both critics are denied`);
  const bad = names.find(n => !Object.hasOwn(study.manifest.profiles, n));
  if (bad) fail(`a study eval compares the study's own profiles (default, map), not ${bad}`);
  const liveMap = configuredMap(context), liveProjectMap = configuredMap(context, 'projectMap');
  return {
    profilesDir: study.profilesDir, reviewer: study.manifest.review.provider,
    record: { dir: study.dir, study_sha256: study.sha256, training_hash: study.manifest.training.hash },
    check: profile => {
      if (profile.hash !== study.manifest.profiles[profile.name].hash) fail(`altered frozen input: profile ${profile.name}`);
      if (profile.name === 'map' && realish(profile.corpusDir ?? '/') !== study.training) fail('full-map corpus refused: the map profile\'s corpus must be the training snapshot');
    },
    denyFor: name => reviewerDeny(study, name === 'map' ? 'B' : 'A', { liveMap, liveProjectMap }),
  };
}

export async function studyMain(argv) {
  const [cmd, ...rest] = argv;
  const flags = {}, pos = [];
  for (let i = 0; i < rest.length; i++) {
    if (!rest[i].startsWith('--')) { pos.push(rest[i]); continue; }
    if (rest[i] === '--dry-run') { flags[rest[i]] = true; continue; }
    if (rest[i + 1] === undefined || rest[i + 1].startsWith('--')) { console.error(`design-map study: ${rest[i]} needs a value`); return 64; }
    flags[rest[i]] = rest[++i];
  }
  const programsRoot = async () => (await import('../chain/program-paths.mjs')).programsDir(process.env.CHAIN_REPO_ROOT ?? process.cwd());
  try {
    if (cmd === 'prepare') {
      const r = prepareStudy({ source: expandHome(flags['--dir'] ?? fail('prepare needs --dir')), out: expandHome(flags['--out'] ?? fail('prepare needs --out')),
        expectHash: flags['--expect-hash'], reviewer: flags['--reviewer'], reviewModel: flags['--review-model'] ?? null, exposure: flags['--exposure'] ?? 'snippet',
        projectSource: flags['--project-dir'] ? expandHome(flags['--project-dir']) : null });
      console.log(JSON.stringify({ dir: r.dir, ...r.manifest }, null, 2));
    } else if (cmd === 'assign') {
      const size = flags['--size'] === undefined ? 40 : Number(flags['--size']);
      const r = freezeAssignment(pos[0] ?? fail('assign needs a study folder'), { program: flags['--program'], roster: flags['--roster'] ?? fail('assign needs --roster'), size, routing: optionalProject(process.env.CHAIN_REPO_ROOT ?? process.cwd())?.designMap?.routing ?? {} });
      console.log(JSON.stringify(r.assigned.map(({ id, pair, arm }) => ({ id, pair, arm })), null, 2));
    } else if (cmd === 'enrol') {
      console.log(JSON.stringify(enrol(pos[0] ?? fail('enrol needs a study folder'), { program: flags['--program'], programsRoot: await programsRoot() }), null, 2));
    } else if (cmd === 'teardown') {
      teardown({ program: flags['--program'] ?? fail('teardown needs --program'), programsRoot: await programsRoot() });
      console.log(`program ${flags['--program']}: study enrolment removed; the study folder is unchanged`);
    } else if (cmd === 'verify') {
      const s = loadStudy(pos[0] ?? fail('verify needs a study folder'));
      verifySplit(s.manifest.source.dir, { expectHash: s.manifest.source.hash });
      console.log(JSON.stringify({ dir: s.dir, study_sha256: s.sha256, ...s.manifest }, null, 2));
    } else if (cmd === 'launch') {
      const unit = Number(pos[1]);
      if (!pos[0] || !Number.isSafeInteger(unit) || !['claude', 'codex'].includes(flags['--provider']) || !flags['--launch']) fail('usage: launch <run> <unit> --provider claude|codex --launch <id> [--dry-run]');
      const r = await launchExposure({ runId: pos[0], unit, provider: flags['--provider'], launch: flags['--launch'], dryRun: Boolean(flags['--dry-run']) });
      if (r.args.some(a => a.includes('\n'))) fail('a launch word holds a newline');
      process.stdout.write([`prompt=${r.prompt}`, `arm=${r.arm}`, ...r.args.map(a => `arg=${a}`)].join('\n') + '\n');
    } else if (cmd === 'review') {
      const unit = Number(pos[1]);
      if (!pos[0] || !Number.isSafeInteger(unit) || !flags['--file']) fail('usage: orbit chain review <run> <unit> --file <note.md> [--context <dir>]');
      const r = await reviewUnit({ runId: pos[0], unit, file: flags['--file'], context: flags['--context'] ?? process.cwd() });
      if (r.reused) console.error('review: this unit was already reviewed; printing its recorded critique');
      process.stdout.write(r.critique);
    } else {
      console.error('usage: design-map study prepare|assign|enrol|teardown|verify|launch|review ...');
      return 64;
    }
    return 0;
  } catch (e) {
    console.error(`design-map study: ${String(e.message).replace(/[\r\n\t]+/g, ' ')}`);
    return 1;
  }
}

if (isMain(import.meta.url)) studyMain(process.argv.slice(2)).then(code => { process.exitCode = code; });
