// Scratch projects for the Jev experiment tests: a git repository with a temporary HOME, a hand-built corpus
// manifest in the prerequisite's shape, replay files keyed like the adapter's, and a fetch stub preloaded into the
// CLI child so no test reaches a network. Never the operator's HOME or checkout.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { withoutOrbitEnv } from './ops-fixture.mjs';
import { hermeticGit } from './hermetic-git.mjs';
import { replayKey, PINNED_MODEL } from '../../experiments/jev/typesafe.mjs';
import { RUBRIC_SHA256 } from '../../experiments/jev/rubric.mjs';
import { spawnExited } from './child-status.mjs';

export const CLI = join(import.meta.dirname, '..', '..', 'experiments', 'jev', 'cli.mjs');
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');

/**
 * docs: [{ id, kind: 'task'|'document'|'synthetic', task_id?, path?, lines: [..], sections: [{ id, from, to }] }]
 * (from/to are one-based lines of the document). Writes <dir>/manifest.json and <dir>/corpus/<id>.txt.
 */
export function writeCorpus(dir, docs, { queries = null, excluded = [] } = {}) {
  mkdirSync(join(dir, 'corpus'), { recursive: true });
  const manifest = { version: 1, repository_revision: 'f'.repeat(40), interpretation: 'test fixture', excluded_task_ids: excluded, documents: [], sections: [] };
  for (const d of docs) {
    const text = d.lines.join('\n') + '\n';
    writeFileSync(join(dir, 'corpus', `${d.id}.txt`), text);
    manifest.documents.push({
      id: d.id, task_id: d.task_id ?? null, kind: d.kind,
      source: d.kind === 'synthetic' ? null : { path: d.path, revision: 'f'.repeat(40), sha256: sha256(text), start_line: 1, end_line: d.lines.length },
      snapshot: `corpus/${d.id}.txt`, sha256: sha256(text),
    });
    for (const s of d.sections) manifest.sections.push({ id: s.id, document_id: d.id, start_line: s.from, end_line: s.to, sha256: sha256(d.lines.slice(s.from - 1, s.to).join('\n') + '\n') });
  }
  manifest.limits = { candidate_limit: 20, shortlist_k: 5, max_section_bytes: 16000, max_corpus_bytes: 250000 };
  manifest.decision_rule = { min_gold_recall: 0.95, max_critical_misses: 0, max_added_material_errors: 0, min_reading_reduction: 0.25, min_complete_cost_reduction: 0.25, economics_operator: 'or', on_missing_evidence: 'inconclusive; no build', on_no_workload_value: 'no build' };
  if (queries) {
    const raw = `${JSON.stringify({ version: 1, queries }, null, 2)}\n`;
    writeFileSync(join(dir, 'retrieval.json'), raw);
    manifest.retrieval_sha256 = sha256(raw);
  }
  const raw = `${JSON.stringify(manifest, null, 2)}\n`;
  writeFileSync(join(dir, 'manifest.json'), raw);
  return { manifest, manifestSha256: sha256(raw) };
}

/** A provider-shaped response for the rubric. */
export function answer({ relevance = 0.5, overlap = 'none', overlapP = null, confidence, contrary = 0.1, instruction = 0.05, model = PINNED_MODEL, usage = { input_tokens: 100, output_tokens: 20 } } = {}) {
  const probabilities = overlapP ?? Object.fromEntries(['duplicate', 'adjacent', 'none', 'uncertain'].map((k) => [k, k === overlap ? 0.7 : 0.1]));
  return {
    model,
    answers: {
      relevance: { type: 'noul', noul: relevance },
      overlap: { type: 'choice', choice: overlap, probabilities, ...(confidence === undefined ? { confidence: 0.6 } : confidence === null ? {} : { confidence }) },
      contrary: { type: 'noul', noul: contrary },
      instruction_like: { type: 'noul', noul: instruction },
    },
    ...(usage ? { usage } : {}),
  };
}

/** entries: [{ query, text (exact section text), response, latency_ms? }] -> a replay file. */
export function writeReplay(file, entries, provenance = 'recorded') {
  const records = entries.map((e) => {
    const r = { model: PINNED_MODEL, rubric_sha256: RUBRIC_SHA256, query_sha256: sha256(e.query), candidate_sha256: sha256(e.text) };
    return { key: replayKey({ model: r.model, querySha256: r.query_sha256, candidateSha256: r.candidate_sha256 }), ...r, response: e.response, latency_ms: e.latency_ms ?? null };
  });
  writeFileSync(file, `${JSON.stringify({ version: 1, provenance, note: 'test fixture', records }, null, 2)}\n`);
}

/**
 * A preload for the CLI child that replaces fetch. JEV_FETCH_MODE: forbid (default: any call fails and is logged),
 * score (relevance from JEV_FETCH_HOT markers in the candidate text), 429, 401-echo (the body echoes the key).
 * Every call is appended to JEV_FETCH_LOG, without the key.
 */
const PRELOAD = `import { appendFileSync } from 'node:fs';
const mode = process.env.JEV_FETCH_MODE ?? 'forbid';
const hot = (process.env.JEV_FETCH_HOT ?? '').split(',').filter(Boolean);
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  const key = process.env.TYPESAFE_API_KEY;
  appendFileSync(process.env.JEV_FETCH_LOG, JSON.stringify({ url, candidate: body.state.candidate.id, model: body.model, questions: Object.keys(body.questions), bearer: init.headers.authorization === 'Bearer ' + key }) + '\\n');
  const respond = (status, data, headers = {}) => ({ status, headers: { get: (h) => headers[h.toLowerCase()] ?? null }, text: async () => typeof data === 'string' ? data : JSON.stringify(data) });
  if (mode === 'forbid') throw new Error('network forbidden in tests');
  if (mode === '429') return respond(429, { error: 'rate limited' }, { 'retry-after': '0' });
  if (mode === '401-echo') return respond(401, 'invalid key ' + key);
  const p = hot.some((m) => body.state.candidate.text.includes(m)) ? 0.93 : 0.12;
  return respond(200, { model: 'jev-1.13.0', answers: {
    relevance: { type: 'noul', noul: p },
    overlap: { type: 'choice', choice: p > 0.5 ? 'adjacent' : 'none', probabilities: p > 0.5 ? { duplicate: 0.1, adjacent: 0.7, none: 0.1, uncertain: 0.1 } : { duplicate: 0.05, adjacent: 0.1, none: 0.8, uncertain: 0.05 }, confidence: 0.6 },
    contrary: { type: 'noul', noul: 0.1 }, instruction_like: { type: 'noul', noul: 0.05 } }, usage: { input_tokens: 120, output_tokens: 20 } });
};
`;

/** A scratch git project with a temporary HOME and the fetch preload (or another). Returns { dir, project, run, fetchLog, tree }. */
export function scratchProject(t, { preload: stub = PRELOAD } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-jev-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home'); mkdirSync(home);
  const project = join(dir, 'project'); mkdirSync(project);
  const preload = join(dir, 'fetch-stub.mjs'); writeFileSync(preload, stub);
  const log = join(dir, 'fetch.log');
  const base = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', JEV_FETCH_LOG: log };
  delete base.TYPESAFE_API_KEY;
  spawnSync('git', ['init', '-q', project], { env: base }); hermeticGit(project);
  const run = (args, env = {}) => spawnExited(process.execPath, ['--import', preload, CLI, ...args], { cwd: project, env: { ...base, ...env }, encoding: 'utf8' });
  const fetchLog = () => { try { return readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
  const clearLog = () => rmSync(log, { force: true });
  /** sha256 of every file under the project (excluding .git), to prove nothing was edited. */
  const tree = (root = project) => {
    const out = {};
    const walk = (d) => { for (const f of readdirSync(d)) { if (f === '.git') continue; const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else out[relative(root, p)] = sha256(readFileSync(p)); } };
    walk(root); return out;
  };
  return { dir, home, project, run, fetchLog, clearLog, tree };
}
