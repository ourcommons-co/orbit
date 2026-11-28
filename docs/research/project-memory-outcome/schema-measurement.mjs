#!/usr/bin/env node
// schema-measurement.mjs: line M's first measurement of the proposed lesson schema (RS-MWYZRQ13MSTU;
// docs/research/project-memory-delivery.md, "A schema to investigate"). The proposed values themselves stay in the
// private study folder; the committed record names each lesson by sha256 and carries, per lesson, only whether each
// field got a value, the load tier and the status, so the counts can be re-derived from it.
//
//   node schema-measurement.mjs --verify <record.json>
//       Refuses a record with a key outside the schema, a string over 200 characters or a value of the wrong type,
//       then re-derives the counts, the population sizes, the sample's agreement and the proposal minutes from the
//       record's own rows and refuses any that differ. Reads nothing but the record. This is what CI and the task's
//       check run.
//
//   node schema-measurement.mjs --verify <record.json> --memory <memory dir>
//       Also checks, on the machine that holds the memory repository, that every lesson hash is the sha256 of a topic
//       file at the record's swap or at its memory head.
//
//   node schema-measurement.mjs --build <study dir>
//       Writes the record to stdout from the private study files (the population list, the proposals, the hand check,
//       the start and end stamps and the record's metadata). Lesson names never reach the output.
//
// Exit 0 when the record holds, 1 when it is refused (each reason on stderr), 64 on bad usage.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA = 'project-memory-outcome/schema-measurement/1';
export const MAX_STRING = 200;
// The seven fields the delivery note asks to count, in its order.
export const FIELDS = Object.freeze(['when', 'applies_paths', 'applies_kinds', 'load', 'verified', 'supersedes', 'status']);
export const LOADS = Object.freeze(['always', 'scoped', 'judged']);
export const STATUSES = Object.freeze(['active', 'superseded', 'retired']);
export const SETS = Object.freeze(['indexed', 'orphan']);

const TASK_ID = /^[A-Z]{1,3}-[A-Z0-9]{12}$/;
const SHA = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

const str = (v) => typeof v === 'string' && v.length > 0;
const bool = (v) => typeof v === 'boolean';
const int = (v) => Number.isInteger(v) && v >= 0;
const num = (v) => Number.isFinite(v) && v >= 0;
const arrayOf = (test) => (v) => Array.isArray(v) && v.every(test);
const matches = (re) => (v) => typeof v === 'string' && re.test(v);
const oneOf = (list) => (v) => list.includes(v);

// The schema: for each object, its allowed keys and a check for each value. Nothing else may appear, so a lesson name,
// a hook or a proposed path is refused wherever it is put.
const FLAGS = Object.fromEntries(FIELDS.map((f) => [f, bool]));
const FIELD_COUNTS = Object.fromEntries(FIELDS.map((f) => [f, int]));
const LESSON = { sha256: matches(SHA256), set: oneOf(SETS), proposed: 'FLAGS', load: oneOf(LOADS), status: oneOf(STATUSES), hook_place_or_symptom: bool };
const SAMPLE_LESSON = { sha256: matches(SHA256), agree: 'FLAGS' };
const POPULATION = { indexed: int, orphans: int, indexed_without_body_at_swap: int };
const COUNTS = { fields: 'FIELD_COUNTS', load: 'LOAD_COUNTS', status: 'STATUS_COUNTS', hook_place_or_symptom: int, retired_or_replaced: int };
const LOAD_COUNTS = Object.fromEntries(LOADS.map((l) => [l, int]));
const STATUS_COUNTS = Object.fromEntries(STATUSES.map((s) => [s, int]));
const COST = { proposal_started: matches(STAMP), proposal_ended: matches(STAMP), proposal_minutes: num, lessons: int, proposer: str };
const SAMPLE = { rule: str, checked: matches(DATE), size: int, lessons: 'SAMPLE_LESSONS', agreement: 'FIELD_COUNTS', all_fields_agree: int };
const TOP = {
  schema: (v) => v === SCHEMA, task: matches(TASK_ID), inspected: matches(DATE), repository_head: matches(SHA),
  memory_head: matches(SHA), swap: matches(SHA), population: 'POPULATION', lessons: 'LESSONS', counts: 'COUNTS',
  cost: 'COST', sample: 'SAMPLE', amendments: arrayOf(str), limits: arrayOf(str),
};
const SHAPES = { FLAGS, FIELD_COUNTS, POPULATION, COUNTS, LOAD_COUNTS, STATUS_COUNTS, COST, SAMPLE, TOP };
const LISTS = { LESSONS: LESSON, SAMPLE_LESSONS: SAMPLE_LESSON };

/** Every string in the record, with its path, so none can carry more than a short reference. */
function* strings(value, path = '$') {
  if (typeof value === 'string') yield [path, value];
  else if (Array.isArray(value)) for (const [i, v] of value.entries()) yield* strings(v, `${path}[${i}]`);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) yield* strings(v, `${path}.${k}`);
}

function checkObject(value, shape, path, errors) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) { errors.push(`${path}: not an object`); return; }
  for (const key of Object.keys(value)) if (!Object.hasOwn(shape, key)) errors.push(`${path}.${key}: key outside the schema`);
  for (const [key, test] of Object.entries(shape)) {
    const p = `${path}.${key}`;
    if (!Object.hasOwn(value, key)) { errors.push(`${p}: missing`); continue; }
    const v = value[key];
    if (typeof test === 'string' && SHAPES[test]) checkObject(v, SHAPES[test], p, errors);
    else if (typeof test === 'string' && LISTS[test]) {
      if (!Array.isArray(v) || v.length === 0) errors.push(`${p}: empty or not an array`);
      else v.forEach((item, i) => checkObject(item, LISTS[test], `${p}[${i}]`, errors));
    } else if (!test(v)) errors.push(`${p}: wrong type or form`);
  }
}

/** The counts the delivery note asks for, derived from the per-lesson rows. */
export function countLessons(lessons) {
  const counts = {
    fields: Object.fromEntries(FIELDS.map((f) => [f, 0])),
    load: Object.fromEntries(LOADS.map((l) => [l, 0])),
    status: Object.fromEntries(STATUSES.map((s) => [s, 0])),
    hook_place_or_symptom: 0,
    retired_or_replaced: 0,
  };
  for (const l of lessons) {
    for (const f of FIELDS) if (l.proposed[f]) counts.fields[f] += 1;
    counts.load[l.load] += 1;
    counts.status[l.status] += 1;
    if (l.hook_place_or_symptom) counts.hook_place_or_symptom += 1;
    if (l.status !== 'active') counts.retired_or_replaced += 1;
  }
  return counts;
}

/** The sample's agreement per field and the lessons where every field agreed. */
export function agreement(sampleLessons) {
  const per = Object.fromEntries(FIELDS.map((f) => [f, 0]));
  let all = 0;
  for (const l of sampleLessons) {
    let every = true;
    for (const f of FIELDS) { if (l.agree[f]) per[f] += 1; else every = false; }
    if (every) all += 1;
  }
  return { agreement: per, all_fields_agree: all };
}

export const minutesBetween = (started, ended) => Math.round((Date.parse(ended) - Date.parse(started)) / 6000) / 10;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The record checked against its own rows. Returns the reasons it is refused; empty when it holds. */
export function verify(record) {
  const errors = [];
  for (const [path, s] of strings(record)) if (s.length > MAX_STRING) errors.push(`${path}: string of ${s.length} characters, over ${MAX_STRING}`);
  checkObject(record, TOP, '$', errors);
  if (errors.length) return errors;

  const hashes = new Set();
  for (const l of record.lessons) {
    if (hashes.has(l.sha256)) errors.push(`${l.sha256.slice(0, 12)}: duplicate lesson`);
    hashes.add(l.sha256);
    // The tier and the status are the values; the flags say a value was proposed, so they cannot disagree.
    if (!l.proposed.load) errors.push(`${l.sha256.slice(0, 12)}: load has a value but proposed.load is false`);
    if (!l.proposed.status) errors.push(`${l.sha256.slice(0, 12)}: status has a value but proposed.status is false`);
    if (l.load === 'scoped' && !l.proposed.applies_paths && !l.proposed.applies_kinds) errors.push(`${l.sha256.slice(0, 12)}: scoped with neither applies.paths nor applies.kinds`);
  }
  const indexed = record.lessons.filter((l) => l.set === 'indexed').length;
  const orphans = record.lessons.length - indexed;
  if (record.population.indexed !== indexed) errors.push(`population.indexed is ${record.population.indexed}, the rows give ${indexed}`);
  if (record.population.orphans !== orphans) errors.push(`population.orphans is ${record.population.orphans}, the rows give ${orphans}`);
  if (record.population.indexed_without_body_at_swap > indexed) errors.push('population.indexed_without_body_at_swap exceeds the indexed rows');
  if (!same(record.counts, countLessons(record.lessons))) errors.push('counts differ from what the lesson rows give');
  if (record.cost.lessons !== record.lessons.length) errors.push(`cost.lessons is ${record.cost.lessons}, the rows give ${record.lessons.length}`);
  const minutes = minutesBetween(record.cost.proposal_started, record.cost.proposal_ended);
  if (!(minutes > 0)) errors.push('cost.proposal_ended is not after cost.proposal_started');
  else if (record.cost.proposal_minutes !== minutes) errors.push(`cost.proposal_minutes is ${record.cost.proposal_minutes}, the stamps give ${minutes}`);

  const sampled = new Set();
  for (const l of record.sample.lessons) {
    if (!hashes.has(l.sha256)) errors.push(`sample names ${l.sha256.slice(0, 12)}, which is not a lesson of the record`);
    if (sampled.has(l.sha256)) errors.push(`sample names ${l.sha256.slice(0, 12)} twice`);
    sampled.add(l.sha256);
  }
  if (record.sample.size !== record.sample.lessons.length) errors.push(`sample.size is ${record.sample.size}, it names ${record.sample.lessons.length}`);
  const agreed = agreement(record.sample.lessons);
  if (!same(record.sample.agreement, agreed.agreement)) errors.push('sample.agreement differs from what the sample rows give');
  if (record.sample.all_fields_agree !== agreed.all_fields_agree) errors.push(`sample.all_fields_agree is ${record.sample.all_fields_agree}, the rows give ${agreed.all_fields_agree}`);
  return errors;
}

const git = (dir, args) => {
  try { return execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 8 << 20 }); }
  catch { return null; }
};
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Each lesson hash is a topic file at the swap or at the memory head. Only on the machine that holds the store. */
export function verifyMemory(record, memory) {
  const errors = [];
  const known = new Set();
  for (const rev of [record.swap, record.memory_head]) {
    const names = git(memory, ['ls-tree', '--name-only', rev])?.toString().split('\n').filter((n) => n.endsWith('.md')) ?? [];
    if (!names.length) { errors.push(`${rev.slice(0, 10)} is not a commit of ${memory}`); continue; }
    for (const n of names) { const body = git(memory, ['show', `${rev}:${n}`]); if (body) known.add(sha256(body)); }
  }
  for (const l of record.lessons) if (!known.has(l.sha256)) errors.push(`no topic file at the swap or memory head has sha256 ${l.sha256.slice(0, 12)}`);
  return errors;
}

/** The record from the private study files. The names in them stay there. */
export function build(studyDir) {
  const read = (f) => readFileSync(join(studyDir, f), 'utf8');
  const meta = JSON.parse(read('schema-record-meta.json'));
  const proposals = JSON.parse(read('schema-proposals.json'));
  const handcheck = JSON.parse(read('schema-handcheck.json'));
  const population = read('schema-population.txt').trim().split('\n').map((line) => {
    const [set, file, rev, hash] = line.split(/\s+/);
    return { set, file, rev, hash };
  });
  const byFile = new Map(population.map((p) => [p.file, p]));
  const hashOf = (file) => {
    const p = byFile.get(file);
    if (!p) throw new Error(`${file} is not in the population`);
    return p.hash;
  };
  const lessons = proposals.lessons.map((l) => ({
    sha256: hashOf(l.file),
    set: byFile.get(l.file).set,
    proposed: {
      when: str(l.when), applies_paths: Array.isArray(l.applies_paths) && l.applies_paths.length > 0,
      applies_kinds: Array.isArray(l.applies_kinds) && l.applies_kinds.length > 0, load: LOADS.includes(l.load),
      verified: DATE.test(l.verified ?? ''), supersedes: Array.isArray(l.supersedes) && l.supersedes.length > 0,
      status: STATUSES.includes(l.status),
    },
    load: l.load, status: l.status, hook_place_or_symptom: l.hook_place_or_symptom === true,
  }));
  const proposed = new Set(lessons.map((l) => l.sha256));
  for (const p of population) if (!proposed.has(p.hash)) throw new Error(`${p.file} has no proposal`);
  const started = read('schema-proposal-start.txt').trim();
  const ended = read('schema-proposal-end.txt').trim();
  const sample = handcheck.lessons.map((l) => ({ sha256: hashOf(l.file), agree: Object.fromEntries(FIELDS.map((f) => [f, l.agree[f] === true])) }));
  const indexed = population.filter((p) => p.set === 'indexed');
  return {
    schema: SCHEMA, task: meta.task, inspected: meta.inspected, repository_head: meta.repository_head,
    memory_head: meta.memory_head, swap: meta.swap,
    population: {
      indexed: indexed.length, orphans: population.length - indexed.length,
      indexed_without_body_at_swap: indexed.filter((p) => p.rev !== meta.swap).length,
    },
    lessons, counts: countLessons(lessons),
    cost: { proposal_started: started, proposal_ended: ended, proposal_minutes: minutesBetween(started, ended), lessons: lessons.length, proposer: meta.proposer },
    sample: { rule: handcheck.rule, checked: handcheck.checked, size: sample.length, lessons: sample, ...agreement(sample) },
    amendments: meta.amendments, limits: meta.limits,
  };
}

function main(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (['--verify', '--memory', '--build'].includes(flag) && argv[i + 1]) opts[flag.slice(2)] = argv[++i];
    else { process.stderr.write('usage: schema-measurement.mjs --verify <record.json> [--memory <dir>] | --build <study dir>\n'); return 64; }
  }
  if (opts.build) {
    try { process.stdout.write(`${JSON.stringify(build(opts.build), null, 2)}\n`); return 0; }
    catch (err) { process.stderr.write(`schema-measurement: cannot build from ${opts.build}: ${err.message}\n`); return 1; }
  }
  if (!opts.verify) { process.stderr.write('usage: schema-measurement.mjs --verify <record.json>\n'); return 64; }
  let record;
  try { record = JSON.parse(readFileSync(opts.verify, 'utf8')); }
  catch (err) { process.stderr.write(`schema-measurement: cannot read ${opts.verify}: ${err.message}\n`); return 1; }
  const errors = verify(record);
  if (!errors.length && opts.memory) errors.push(...verifyMemory(record, opts.memory));
  for (const e of errors) process.stderr.write(`schema-measurement: ${e}\n`);
  if (errors.length) return 1;
  const c = record.counts;
  process.stdout.write(`schema-measurement: ${record.lessons.length} lessons (${record.population.indexed} indexed, ${record.population.orphans} orphans); `
    + `applies.paths ${c.fields.applies_paths}, verified ${c.fields.verified}, retired or replaced ${c.retired_or_replaced}; `
    + `${record.cost.proposal_minutes} min; sample ${record.sample.size}, all fields agree on ${record.sample.all_fields_agree}\n`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
