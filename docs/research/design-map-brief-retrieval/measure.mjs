#!/usr/bin/env node
// RS-MVNHYCNVVTMR: what a dispatch-time search (R1, BM25; R2, hybrid with rerank) would add to a task brief, and
// whether its top 3 holds the entries the task's agent recorded. Maps, indexes and models are only read.
// RS-MVQIICEVFRR7 runs the same arms from two short queries (QUERIES.title, QUERIES.lead).
//
//   node measure.mjs [--query <shape>] <sample.json> <out.json>   one fresh process per task, serially, then the summary
//   node measure.mjs --task <task.json>                           (internal) one task's timings and rankings, as JSON on stdout
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { loadProject } from '../../../plugin/lib/config.mjs';
import { parseTask, rowOf } from '../../../ops/backlog_cli.mjs';
import { mapHash, readMap, searchMap } from '../../../ops/design_map.mjs';
import { designMapConsultation } from '../../../lib/design-map-brief.mjs';
import { taskDomains } from '../../../lib/design-map-routing.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const ms = start => Math.round((performance.now() - start) * 10) / 10;
export const TOP = 3;

/** The brief's own words for the task: title, summary and criteria, as task_brief.mjs prints them. */
export const queryOf = row => [row.title, row.summary, ...row.acceptance_criteria.map(a => a.text)].filter(Boolean).join('\n');
/** The summary's first sentence: its first paragraph, whitespace collapsed, up to the first `.`, `!` or `?` (with any
 *  closing quote, bracket or backtick) that a space or the paragraph's end follows; the whole paragraph if none does. */
export const firstSentence = text => {
  const paragraph = String(text).trim().split(/\n[ \t]*\n/)[0].replace(/\s+/g, ' ');
  return paragraph.match(/^.*?[.!?]["')\]`]*(?=\s|$)/)?.[0] ?? paragraph;
};
/** Each registered query shape: the whole task (RS-MVNHYCNVVTMR), then the title alone and the title with the
 *  summary's first sentence (RS-MVQIICEVFRR7). */
export const QUERIES = {
  full: queryOf,
  title: row => row.title,
  lead: row => [row.title, firstSentence(row.summary)].filter(Boolean).join('\n'),
};
const TASK = { full: 'RS-MVNHYCNVVTMR', title: 'RS-MVQIICEVFRR7', lead: 'RS-MVQIICEVFRR7' };

/** Hit, slot precision and recall of one top list against a task's recorded codes from that map. */
export function judge(top, record) {
  const applied = new Set(record.filter(r => r.verdict === 'applied').map(r => r.code));
  const recorded = new Set(record.map(r => r.code));
  const list = top.slice(0, TOP);
  return {
    applied: applied.size, recorded: recorded.size,
    applied_hit: list.some(c => applied.has(c)), recorded_hit: list.some(c => recorded.has(c)),
    recorded_slots: list.filter(c => recorded.has(c)).length,
    applied_found: [...applied].filter(c => list.includes(c)).length,
  };
}

function taskRun({ id, base, file, record, shape = 'full' }) {
  const project = loadProject(ROOT);
  const { fm, body } = parseTask(execFileSync('git', ['show', `${base}:${file}`], { cwd: ROOT, encoding: 'utf8' }));
  const row = rowOf(fm, body, file, null), query = QUERIES[shape](row);
  const domains = taskDomains(row, project.designMap.routing);
  let start = performance.now();
  const brief = designMapConsultation(project, { task: row, log: () => {} });
  const brief_ms = ms(start);
  // R1 would search maps the brief has already read; these reads stand in for that shared read.
  const maps = {};
  for (const [name, dir] of [['design', project.designMap.dir], ['project', project.projectMap.dir]]) {
    start = performance.now(); const map = readMap(dir); maps[name] = { dir, map, read_ms: ms(start) };
    if (map.faults.length) throw new Error(`${name} map: ${map.faults[0]}`);
  }
  const arms = {};
  for (const arm of ['bm25', 'hybrid']) {
    const flags = arm === 'hybrid' ? { '--hybrid': true, '--rerank': true } : {};
    for (const name of ['design', 'project']) {
      const { dir, map } = maps[name];
      // Design: the routed domains (none routed: all). Project: unfiltered, as the brief's project step searches.
      const domain = name === 'design' && domains.length ? domains : undefined;
      start = performance.now();
      const hits = searchMap(dir, map, query, { max: 10, domain, hybrid: arm === 'hybrid', flags });
      arms[`${arm}:${name}`] = { ms: ms(start), top: hits.map(e => e.code), domains: domain ?? [] };
    }
  }
  return { id, kind: row.kind, type: row.type, domains, query_sha256: sha(query), query_chars: query.length,
    brief_ms, brief_has_section: brief.includes('## Design map'),
    read_ms: { design: maps.design.read_ms, project: maps.project.read_ms },
    validation: { design: maps.design.map.validation, project: maps.project.map.validation },
    map_hash: { design: mapHash(maps.design.map.files), project: mapHash(maps.project.map.files) },
    entries: { design: maps.design.map.entries.length, project: maps.project.map.entries.length },
    arms, record: record.map(r => ({ ...r, map: ['design', 'project'].find(name => maps[name].map.entries.some(e => e.code === r.code)) ?? null })) };
}

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(p / 100 * sorted.length) - 1)];
};
/** Every summary figure, from the per-task rows alone: the report and the test both read this. */
export function summarize(tasks) {
  const timing = {};
  const series = { brief: tasks.map(t => t.brief_ms) };
  for (const arm of ['bm25', 'hybrid']) {
    for (const name of ['design', 'project']) series[`${arm}:${name}`] = tasks.map(t => t.arms[`${arm}:${name}`].ms);
    series[`${arm}:both`] = tasks.map(t => Math.round((t.arms[`${arm}:design`].ms + t.arms[`${arm}:project`].ms) * 10) / 10);
  }
  for (const [key, values] of Object.entries(series)) timing[key] = { p50: percentile(values, 50), p95: percentile(values, 95), max: Math.max(...values) };
  const relevance = {};
  for (const arm of ['bm25', 'hybrid']) {
    const rows = { design: [], project: [], either: [] };
    for (const t of tasks) {
      const per = {};
      for (const name of ['design', 'project']) {
        per[name] = judge(t.arms[`${arm}:${name}`].top, t.record.filter(r => r.map === name));
        rows[name].push(per[name]);
      }
      rows.either.push({ applied: per.design.applied + per.project.applied,
        applied_hit: per.design.applied_hit || per.project.applied_hit,
        recorded_slots: per.design.recorded_slots + per.project.recorded_slots });
    }
    const count = (list, f) => list.filter(f).length;
    relevance[arm] = Object.fromEntries(Object.entries(rows).map(([name, list]) => [name, {
      tasks_with_applied: count(list, r => r.applied > 0),
      applied_hit: count(list, r => r.applied > 0 && r.applied_hit),
      recorded_hit: name === 'either' ? undefined : count(list, r => r.recorded > 0 && r.recorded_hit),
      tasks_with_recorded: name === 'either' ? undefined : count(list, r => r.recorded > 0),
      recorded_slots: list.reduce((n, r) => n + r.recorded_slots, 0),
      slots: list.length * TOP * (name === 'either' ? 2 : 1),
    }]));
  }
  const located = { design: 0, project: 0, missing: 0 };
  for (const t of tasks) for (const r of t.record) located[r.map ?? 'missing']++;
  return { tasks: tasks.length, timing, relevance, located };
}

const indexFiles = dir => ['index.json', 'index-terms.json', 'index-validation.json', 'index-embeddings.json', 'map.json']
  .map(name => [name, sha(readFileSync(join(dir, name)))]);

if (process.argv[2] === '--task') {
  process.stdout.write(JSON.stringify(taskRun(JSON.parse(readFileSync(process.argv[3], 'utf8')))));
} else if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), shape = args[0] === '--query' ? args.splice(0, 2)[1] : 'full';
  if (!QUERIES[shape]) throw new Error(`unknown query shape ${shape}: ${Object.keys(QUERIES).join(', ')}`);
  const [samplePath, out] = args;
  const sample = JSON.parse(readFileSync(samplePath, 'utf8')), project = loadProject(ROOT);
  const dirs = { design: project.designMap.dir, project: project.projectMap.dir };
  const before = Object.fromEntries(Object.entries(dirs).map(([k, d]) => [k, indexFiles(d)]));
  const started = new Date().toISOString(), tasks = [];
  for (const task of sample.tasks) {
    const file = `${out}.${task.id}.json`;
    writeFileSync(file, JSON.stringify({ ...task, shape }));
    // A fresh process per task: no module, map or OS-level warm state but the file cache carries over.
    tasks.push(JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--task', file],
      { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] })));
    console.error(`${task.id}: brief ${tasks.at(-1).brief_ms} ms`);
  }
  const after = Object.fromEntries(Object.entries(dirs).map(([k, d]) => [k, indexFiles(d)]));
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('a map index changed during the run');
  const hashes = new Set(tasks.map(t => JSON.stringify(t.map_hash)));
  if (hashes.size !== 1) throw new Error('a map changed between tasks');
  writeFileSync(out, JSON.stringify({ task: TASK[shape], ...(shape === 'full' ? {} : { query: shape }), started, finished: new Date().toISOString(),
    environment: { cpu: cpus()[0]?.model, os: `${platform()} ${release()}`, node: process.version },
    commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(),
    map_hash: tasks[0].map_hash, entries: tasks[0].entries, index_sha256: before,
    summary: summarize(tasks), tasks }, null, 2) + '\n');
}
