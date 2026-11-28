#!/usr/bin/env node
// eligibility.mjs: the eligibility step of the memory outcome trial (RS-MWYXU64RVM49,
// docs/research/project-memory-outcome.md). It holds the rule registered in that task before any data was read, and
// checks a record of the search against it.
//
//   node eligibility.mjs --verify <record.json>
//       Refuses a record with a key outside the schema, a string over 200 characters, or a value of the wrong type,
//       then re-derives each family's `qualifies`, the count and the verdict by the registered rule and refuses any
//       that differ. Reads nothing but the record. This is what CI and the task's check run.
//
//   node eligibility.mjs --verify <record.json> --repo <dir> [--runs <dispatch dir>] [--memory <memory dir>]
//       Also checks the record's references on this machine: every cited commit exists in <dir>'s git history, every
//       cited run id has a run folder under <dispatch dir>, and every lesson hash equals the sha256 of that topic file
//       at the cited swap in the memory repository. Lesson text and run excerpts never leave the machine: the record
//       carries hashes and ids only.
//
// Exit 0 when the record holds, 1 when it is refused (each reason on stderr), 64 on bad usage.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
// What a swap is and where the index lives, from the delivery prototype, so the two cannot drift apart.
import { APPROVAL_PATHS, INDEX_FILE } from '../project-memory-delivery/candidate.mjs';

export const SCHEMA = 'project-memory-outcome/eligibility/1';
export const MAX_STRING = 200;
// The six conditions of the registered rule, in its order (RS-MWYXU64RVM49, "The eligibility rule").
export const CONDITIONS = Object.freeze(['recurs', 'has_lesson', 'not_carried', 'verified', 'scoreable', 'replayable']);
// Eligible exactly when two or more families meet all six; otherwise stop.
export const MIN_FAMILIES = 2;
export const MINTED_ON_ELIGIBLE = 7;

const TASK_ID = /^[A-Z]{1,3}-[A-Z0-9]{12}$/;
const SHA = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const RUN_ID = /^[a-z]{1,3}-[a-z0-9]{12}-\d{8}T\d{6}Z-[0-9a-f]{4}$/;

// The schema: for each object, its allowed keys and a check for each value. Nothing else may appear, so a key such as
// `excerpt` or `lesson_text` is refused wherever it is put.
const str = (v) => typeof v === 'string' && v.length > 0;
const bool = (v) => typeof v === 'boolean';
const int = (v) => Number.isInteger(v) && v >= 0;
const arrayOf = (test) => (v) => Array.isArray(v) && v.every(test);
const nullOr = (test) => (v) => v === null || test(v);
const matches = (re) => (v) => typeof v === 'string' && re.test(v);

const REFS = {
  runs: arrayOf(matches(RUN_ID)),
  prs: arrayOf((v) => Number.isInteger(v) && v > 0),
  ci_runs: arrayOf((v) => Number.isInteger(v) && v > 0),
  tasks: arrayOf(matches(TASK_ID)),
  commits: arrayOf(matches(SHA)),
};
const CONDITION = { holds: bool, evidence: arrayOf(str), refs: 'REFS' };
const LESSON = { sha256: matches(SHA256), swap: matches(SHA), indexed_at: arrayOf(matches(DATE)), learned_from: nullOr(matches(TASK_ID)) };
const REPLAY = { task: matches(TASK_ID), pr: (v) => Number.isInteger(v) && v > 0, parent: matches(SHA), checks: arrayOf(str) };
const FAMILY = {
  id: matches(/^F\d+$/), description: str, lessons: 'LESSONS', conditions: 'CONDITIONS', replay: 'REPLAY?', qualifies: bool,
};
const TOP = {
  schema: (v) => v === SCHEMA, task: matches(TASK_ID), inspected: matches(DATE), repository_head: matches(SHA),
  sources: 'SOURCES', amendments: arrayOf(str), families: 'FAMILIES', qualifying: int,
  verdict: (v) => v === 'eligible' || v === 'stop', minted: arrayOf(matches(TASK_ID)),
  move_to_instructions: arrayOf(str), moved_by: nullOr(matches(TASK_ID)), limits: arrayOf(str),
};
const SOURCES = {
  memory_swaps: arrayOf(matches(SHA)), indexed_topics: int, orphan_topics: int, inbox_rows: int,
  runs: int, runs_claude: int, runs_codex: int, runs_mirror: int, drains: int, prs_read: int,
};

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
    if (test === 'REFS') checkObject(v, REFS, p, errors);
    else if (test === 'SOURCES') checkObject(v, SOURCES, p, errors);
    else if (test === 'LESSONS') {
      if (!Array.isArray(v)) errors.push(`${p}: not an array`);
      else v.forEach((l, i) => checkObject(l, LESSON, `${p}[${i}]`, errors));
    } else if (test === 'CONDITIONS') {
      checkObject(v, Object.fromEntries(CONDITIONS.map((c) => [c, 'CONDITION'])), p, errors);
    } else if (test === 'CONDITION') {
      checkObject(v, CONDITION, p, errors);
      if (v?.holds === true && Array.isArray(v.evidence) && v.evidence.length === 0) errors.push(`${p}: holds with no evidence`);
    } else if (test === 'REPLAY?') {
      if (v !== null) checkObject(v, REPLAY, p, errors);
    } else if (test === 'FAMILIES') {
      if (!Array.isArray(v) || v.length === 0) errors.push(`${p}: no families`);
      else v.forEach((f, i) => checkObject(f, FAMILY, `${p}[${i}]`, errors));
    } else if (!test(v)) errors.push(`${p}: wrong type or form`);
  }
}

/** The registered rule, applied to the record. Returns the reasons it is refused; empty when it holds. */
export function verify(record) {
  const errors = [];
  for (const [path, s] of strings(record)) if (s.length > MAX_STRING) errors.push(`${path}: string of ${s.length} characters, over ${MAX_STRING}`);
  checkObject(record, TOP, '$', errors);
  if (errors.length) return errors;

  const ids = new Set();
  let qualifying = 0;
  for (const f of record.families) {
    if (ids.has(f.id)) errors.push(`${f.id}: duplicate family id`);
    ids.add(f.id);
    const all = CONDITIONS.every((c) => f.conditions[c].holds === true);
    if (f.qualifies !== all) errors.push(`${f.id}: qualifies is ${f.qualifies}, the rule gives ${all}`);
    if (all) qualifying += 1;
    // A family with a lesson names it; one without says so through has_lesson.
    if (f.conditions.has_lesson.holds && f.lessons.length === 0) errors.push(`${f.id}: has_lesson holds but names no lesson`);
    if (f.conditions.has_lesson.holds && f.lessons.some((l) => l.indexed_at.length === 0)) errors.push(`${f.id}: has_lesson holds but a lesson names no swap that indexed it`);
    if (f.conditions.recurs.holds) {
      // Condition 1: at least two runs of different tasks, each named by run id or pull request number.
      const r = f.conditions.recurs.refs;
      const named = new Set([...r.runs, ...r.prs.map((n) => `#${n}`)]);
      if (named.size < 2) errors.push(`${f.id}: recurs holds with fewer than two distinct runs or pull requests named`);
      if (new Set(r.tasks).size < 2) errors.push(`${f.id}: recurs holds with fewer than two distinct tasks named`);
    }
    if (f.conditions.replayable.holds && f.replay === null) errors.push(`${f.id}: replayable holds but names no replay task`);
    // Condition 6: the replayed task is not the one the lesson was learned from (gate A leaves such a lesson out).
    if (f.replay && f.lessons.length && f.lessons.every((l) => l.learned_from === f.replay.task)) {
      errors.push(`${f.id}: the replay task is the one every lesson was learned from`);
    }
  }
  if (record.qualifying !== qualifying) errors.push(`qualifying is ${record.qualifying}, the families give ${qualifying}`);
  const verdict = qualifying >= MIN_FAMILIES ? 'eligible' : 'stop';
  if (record.verdict !== verdict) errors.push(`verdict is ${record.verdict}, the rule gives ${verdict}`);
  if (verdict === 'eligible' && record.minted.length !== MINTED_ON_ELIGIBLE) errors.push(`an eligible verdict mints ${MINTED_ON_ELIGIBLE} tasks; the record lists ${record.minted.length}`);
  if (verdict === 'stop' && record.minted.length !== 0) errors.push('a stop verdict mints none of the trial tasks');
  if ((record.move_to_instructions.length === 0) !== (record.moved_by === null)) errors.push('moved_by names a task exactly when move_to_instructions is not empty');
  return errors;
}

const git = (dir, args) => {
  try { return execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 8 << 20 }); }
  catch { return null; }
};

/** The local reference checks: commits, run folders and lesson hashes. Only on the machine that holds them. */
export function verifyRefs(record, { repo, runs, memory }) {
  const errors = [];
  const commits = new Set([record.repository_head]);
  const runIds = new Set();
  for (const f of record.families) {
    for (const c of CONDITIONS) {
      f.conditions[c].refs.commits.forEach((s) => commits.add(s));
      f.conditions[c].refs.runs.forEach((r) => runIds.add(r));
    }
    if (f.replay) commits.add(f.replay.parent);
  }
  if (repo) for (const s of commits) if (git(repo, ['cat-file', '-e', `${s}^{commit}`]) === null) errors.push(`commit ${s} is not in ${repo}`);
  if (runs) for (const r of runIds) if (!existsSync(join(runs, r, 'run.json'))) errors.push(`run ${r} has no run folder under ${runs}`);
  if (memory) {
    // The record names a lesson by hash only. Find the topic file at its swap with that hash, then check that the commit
    // is a swap (it adds an archived index) and that its index links that file.
    for (const f of record.families) for (const l of f.lessons) {
      const names = git(memory, ['ls-tree', '--name-only', l.swap])?.toString().split('\n').filter((n) => n.endsWith('.md')) ?? [];
      const name = names.find((n) => {
        const body = git(memory, ['show', `${l.swap}:${n}`]);
        return body && createHash('sha256').update(body).digest('hex') === l.sha256;
      });
      if (!name) { errors.push(`${f.id}: no topic file at swap ${l.swap.slice(0, 10)} has sha256 ${l.sha256.slice(0, 12)}`); continue; }
      const added = git(memory, ['show', '--diff-filter=A', '--name-only', '--format=', l.swap, '--', ...APPROVAL_PATHS])?.toString().trim();
      if (!added) errors.push(`${f.id}: ${l.swap.slice(0, 10)} is not a swap (it adds no archived index)`);
      const index = git(memory, ['show', `${l.swap}:${INDEX_FILE}`])?.toString() ?? '';
      if (!index.includes(`(${name})`)) errors.push(`${f.id}: the index at swap ${l.swap.slice(0, 10)} does not link the lesson with sha256 ${l.sha256.slice(0, 12)}`);
    }
  }
  return errors;
}

function main(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (['--verify', '--repo', '--runs', '--memory'].includes(flag) && argv[i + 1]) opts[flag.slice(2)] = argv[++i];
    else { process.stderr.write(`usage: eligibility.mjs --verify <record.json> [--repo <dir>] [--runs <dispatch dir>] [--memory <dir>]\n`); return 64; }
  }
  if (!opts.verify) { process.stderr.write('usage: eligibility.mjs --verify <record.json>\n'); return 64; }
  let record;
  try { record = JSON.parse(readFileSync(opts.verify, 'utf8')); }
  catch (err) { process.stderr.write(`eligibility: cannot read ${opts.verify}: ${err.message}\n`); return 1; }
  const errors = verify(record);
  if (!errors.length && (opts.repo || opts.runs || opts.memory)) errors.push(...verifyRefs(record, opts));
  for (const e of errors) process.stderr.write(`eligibility: ${e}\n`);
  if (errors.length) return 1;
  process.stdout.write(`eligibility: ${record.families.length} families, ${record.qualifying} qualify: ${record.verdict}\n`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
