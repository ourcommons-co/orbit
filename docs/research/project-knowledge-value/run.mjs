#!/usr/bin/env node
// The harness behind docs/research/project-knowledge-value.md (RS-MV8S9JQ05ZLW). Research artifact, not runtime:
// it reuses the design-map modules for the map, the search and the isolated provider turn, and writes only under
// the folder it is given. Steps, in the pre-registered order:
//   select   draw the sealed question set from the map's held-out entries by seed
//   training write the served copy without the held-out entries, indexes regenerated, and verify its code set
//   answer   one fresh provider session per question, closed-book or with the training map's top search hits
//   judge    one fresh judge session per answer, blind to condition, scored against the held-out entry
//   report   accuracy with Wilson intervals, the difference, cost and latency, as Markdown rows
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expandHome } from '../../../plugin/lib/config.mjs';
import { mapHash, readMap, searchEntries, writeIndexes } from '../../../ops/design_map.mjs';
import { CLAUDE_ISOLATION, execute, providerEnv } from '../../../ops/design_map_distill.mjs';
import { projectDetailTexts } from '../../../ops/design_map_project.mjs';

const sha = v => createHash('sha256').update(v).digest('hex');
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const json = (file, value) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(value, null, 2) + '\n'); };
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const KINDS = ['decision', 'incident', 'finding', 'convention', 'gotcha'];
const entryText = e => [`Title: ${e.title}`, `Kind: ${e.kind}`, `Directive: ${e.directive}`, e.rationale ? `Rationale: ${e.rationale}` : '', e.applies_when ? `Applies when: ${e.applies_when}` : '', ...projectDetailTexts(e).map(t => t[0].toUpperCase() + t.slice(1))].filter(Boolean).join('\n');

function flags(argv) {
  const f = {}; const pos = [];
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) { f[a.slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; } else pos.push(a); }
  return { f, pos };
}
function liveMap(dir) {
  const map = readMap(dir); if (map.faults.length) throw new Error(map.faults[0]);
  const meta = read(join(dir, 'map.json')), hash = mapHash(map.files);
  if (meta.hash !== hash || meta.split_hash !== hash) throw new Error('map.json hash or split_hash is stale; the split must describe these entries');
  const heldOut = new Set(meta.held_out);
  if (heldOut.size !== Math.floor(map.entries.length * meta.held_out_pct / 100)) throw new Error('held-out count does not match the split');
  for (const code of heldOut) if (!map.entries.some(e => e.code === code)) throw new Error(`held-out code missing: ${code}`);
  return { map, meta, hash, heldOut };
}

// 8 per kind, by the seeded rank of each held-out code; the first 10 in seeded order are the pilot.
function select({ dir, seed, out }) {
  const { map, meta, hash, heldOut } = liveMap(dir);
  const ranked = map.entries.filter(e => heldOut.has(e.code) && Array.isArray(e.eval_queries) && e.eval_queries[0])
    .map(e => ({ e, rank: sha(JSON.stringify([seed, e.code])) })).sort((a, b) => order(a.rank, b.rank) || order(a.e.code, b.e.code));
  const chosen = [];
  for (const kind of KINDS) chosen.push(...ranked.filter(r => r.e.kind === kind).slice(0, 8));
  chosen.sort((a, b) => order(a.rank, b.rank));
  const questions = chosen.map(({ e }, i) => ({ id: `Q${String(i + 1).padStart(2, '0')}`, question: e.eval_queries[0], kind: e.kind, code: e.code,
    answer_key: entryText(e), source: { source_id: e.citations[0].source_id, path: e.citations[0].path, commit: e.citations[0].commit, lines: e.citations[0].lines } }));
  const set = { seed, map_hash: hash, held_out: heldOut.size, held_out_digest: sha(JSON.stringify([...heldOut].sort(order))), per_kind: 8, pilot: questions.slice(0, 10).map(q => q.id), questions };
  json(out, set);
  console.log(JSON.stringify({ questions: questions.length, map_hash: hash, set_sha256: sha(JSON.stringify(set)), pilot: set.pilot }));
}
// The served copy for the search condition: every entry file but the held-out ones, indexes regenerated from them.
function training({ dir, out }) {
  const { map, hash, heldOut } = liveMap(dir);
  if (existsSync(out)) throw new Error(`training folder exists: ${out}`);
  const entries = new Map(map.entries.map(e => [e.path, e]));
  for (const { path } of map.files) { if (heldOut.has(entries.get(path).code)) continue; mkdirSync(join(out, dirname(path)), { recursive: true }); copyFileSync(join(dir, path), join(out, path)); }
  json(join(out, 'map.json'), { written: new Date().toISOString(), source_hash: hash, held_out_removed: heldOut.size });
  const trainingHash = writeIndexes(out), built = readMap(out), codes = new Set(built.entries.map(e => e.code));
  if (built.faults.length) throw new Error(built.faults[0]);
  for (const e of map.entries) if (heldOut.has(e.code) ? codes.has(e.code) : !codes.has(e.code)) throw new Error(`training code set is wrong at ${e.code}`);
  console.log(JSON.stringify({ training: out, entries: built.entries.length, training_hash: trainingHash, source_hash: hash }));
}
const ABOUT = 'The questions are about one software repository: Orbit, an agent toolkit (a shell layer, an Ops menu, a batch chain engine and a Claude plugin) that other projects adopt. Answer in at most 80 words, concretely. If you do not know, say so plainly in one sentence rather than guessing.';
async function turn({ claude, model, prompt, schema }) {
  const started = Date.now();
  const args = ['-p', '--output-format', 'json', '--model', model, ...(schema ? ['--json-schema', JSON.stringify(schema)] : []), ...CLAUDE_ISOLATION];
  const r = await execute(claude, args, { input: prompt, env: providerEnv(), cwd: process.env.TMPDIR ?? '/tmp' });
  let body = {}; try { body = JSON.parse(r.stdout); } catch { /* reported below */ }
  if (r.code !== 0 || (schema ? !body.structured_output : typeof body.result !== 'string')) throw new Error(`provider turn failed: ${r.stderr || r.stdout.slice(0, 200)}`);
  return { text: schema ? body.structured_output : body.result, cost_usd: body.total_cost_usd ?? null, seconds: (Date.now() - started) / 1000, models: Object.keys(body.modelUsage ?? {}) };
}
async function pool(items, parallel, fn) { let i = 0; const out = []; await Promise.all(Array.from({ length: parallel }, async () => { while (i < items.length) { const n = i++; out[n] = await fn(items[n], n); } })); return out; }
// Each question is one fresh session. `search` adds the training map's top five lexical hits; closed-book adds nothing.
async function answer({ questions, condition, training: trainingDir, model, claude, out, only, parallel }) {
  const set = read(questions), ids = only ? new Set(only.split(',')) : null, chosen = set.questions.filter(q => !ids || ids.has(q.id));
  const map = condition === 'search' ? readMap(trainingDir) : null;
  if (map?.faults.length) throw new Error(map.faults[0]);
  const rows = await pool(chosen, Number(parallel ?? 4), async q => {
    const hits = map ? searchEntries(map.entries, q.question, { max: 5 }) : [];
    if (map && hits.some(h => h.code === q.code)) throw new Error(`answer-key leak: ${q.code} is in the training map`);
    const context = map ? `\n\nRetrieved from the project's history map (five entries, best match first):\n\n${hits.map((h, i) => `[${i + 1}] ${entryText(h)}`).join('\n\n')}\n\nAnswer from the retrieved entries where they answer the question; if they do not, say so.` : '';
    const t = await turn({ claude, model, prompt: `${ABOUT}${context}\n\nQuestion: ${q.question}` });
    process.stderr.write(`${q.id} ${condition} ${t.seconds.toFixed(1)}s USD ${t.cost_usd}\n`);
    return { id: q.id, condition, answer: t.text, cost_usd: t.cost_usd, seconds: t.seconds, models: t.models, retrieved: hits.map(h => h.code) };
  });
  json(out, { condition, model, training: map ? trainingDir : null, answers: rows });
  console.log(JSON.stringify({ condition, answers: rows.length, cost_usd: rows.reduce((n, r) => n + (r.cost_usd ?? 0), 0), seconds: rows.reduce((n, r) => n + r.seconds, 0) }));
}
const VERDICTS = ['correct', 'partly', 'wrong', 'unsupported'];
const RUBRIC = `You are grading an answer to a question about a software repository against the one source entry that holds the answer. You see only the question, the source entry and the answer; grade only against the source. Verdicts:
- correct: the answer states the source's key fact or rule (the thing the question asks for) and contradicts nothing in it; extra detail is fine.
- partly: the answer states some of it, or is vague but compatible with it, and contradicts nothing.
- wrong: the answer contradicts the source on the point asked.
- unsupported: the answer states nothing the source states: it declines, speaks only in generalities, or asserts specifics the source does not contain without contradicting it.
Reply with the verdict and one sentence of reason.`;
const JUDGE_SCHEMA = { type: 'object', additionalProperties: false, required: ['verdict', 'reason'], properties: { verdict: { type: 'string', enum: VERDICTS }, reason: { type: 'string' } } };
// Answers from every condition file are shuffled by seed and graded one per fresh session, without their condition.
async function judge({ questions, answers, model, claude, out, seed, parallel }) {
  const set = read(questions), byId = new Map(set.questions.map(q => [q.id, q]));
  const rows = answers.split(',').flatMap(file => read(file).answers.map(a => ({ ...a, file })));
  rows.sort((a, b) => order(sha(JSON.stringify([seed, a.id, a.condition])), sha(JSON.stringify([seed, b.id, b.condition]))));
  const graded = await pool(rows, Number(parallel ?? 4), async a => {
    const q = byId.get(a.id);
    const t = await turn({ claude, model, schema: JUDGE_SCHEMA, prompt: `${RUBRIC}\n\nQuestion: ${q.question}\n\nSource entry:\n${q.answer_key}\n\nAnswer:\n${a.answer}` });
    process.stderr.write(`${a.id} ${t.text.verdict} ${t.seconds.toFixed(1)}s USD ${t.cost_usd}\n`);
    return { id: a.id, condition: a.condition, verdict: t.text.verdict, reason: t.text.reason, cost_usd: t.cost_usd, seconds: t.seconds, models: t.models };
  });
  json(out, { model, judgments: graded });
  console.log(JSON.stringify({ judgments: graded.length, cost_usd: graded.reduce((n, r) => n + (r.cost_usd ?? 0), 0) }));
}
function wilson(k, n, z = 1.96) {
  if (!n) return [0, 0]; const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), s = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - s) / d, (c + s) / d];
}
const pct = x => `${(100 * x).toFixed(0)}%`;
// Per-condition counts, Wilson 95 percent intervals, the difference in correct answers with a normal interval, cost and latency.
function report({ judgments, answers }) {
  const j = read(judgments).judgments, files = answers.split(',').map(read);
  const conditions = [...new Set(j.map(r => r.condition))].sort(order), summary = {};
  for (const c of conditions) {
    const rows = j.filter(r => r.condition === c), n = rows.length, counts = Object.fromEntries(VERDICTS.map(v => [v, rows.filter(r => r.verdict === v).length]));
    const a = files.find(f => f.condition === c)?.answers ?? [];
    summary[c] = { n, ...counts, correct_ci: wilson(counts.correct, n), cost_usd: a.reduce((s, r) => s + (r.cost_usd ?? 0), 0), seconds: a.reduce((s, r) => s + r.seconds, 0) / Math.max(1, a.length) };
  }
  const lines = ['| Condition | n | correct | partly | wrong | unsupported | correct, 95% CI | answer cost (USD) | mean latency (s) |', '|---|---|---|---|---|---|---|---|---|'];
  for (const c of conditions) { const s = summary[c]; lines.push(`| ${c} | ${s.n} | ${s.correct} (${pct(s.correct / s.n)}) | ${s.partly} | ${s.wrong} | ${s.unsupported} | ${pct(s.correct_ci[0])} to ${pct(s.correct_ci[1])} | ${s.cost_usd.toFixed(2)} | ${s.seconds.toFixed(1)} |`); }
  if (summary.closed && summary.search) {
    const a = summary.closed, b = summary.search, pa = a.correct / a.n, pb = b.correct / b.n, se = Math.sqrt(pa * (1 - pa) / a.n + pb * (1 - pb) / b.n), d = pb - pa;
    lines.push('', `Difference in correct answers (search minus closed-book): ${(100 * d).toFixed(0)} points, 95% CI ${(100 * (d - 1.96 * se)).toFixed(0)} to ${(100 * (d + 1.96 * se)).toFixed(0)} points. Wrong: ${pct(a.wrong / a.n)} closed-book, ${pct(b.wrong / b.n)} with search.`);
  }
  console.log(lines.join('\n'));
  console.log(JSON.stringify(summary));
}
async function main(argv) {
  const [cmd] = argv, { f } = flags(argv.slice(1));
  for (const k of ['dir', 'out', 'training', 'questions', 'answers', 'judgments']) if (typeof f[k] === 'string') f[k] = resolve(expandHome(f[k]));
  const claude = f.claude ?? 'claude', seed = Number(f.seed ?? 20261024);
  if (cmd === 'select') return select({ dir: f.dir, seed, out: f.out });
  if (cmd === 'training') return training({ dir: f.dir, out: f.out });
  if (cmd === 'answer') return answer({ questions: f.questions, condition: f.condition, training: f.training, model: f.model ?? 'haiku', claude, out: f.out, only: f.only, parallel: f.parallel });
  if (cmd === 'judge') return judge({ questions: f.questions, answers: f.answers, model: f.model ?? 'sonnet', claude, out: f.out, seed, parallel: f.parallel });
  if (cmd === 'report') return report({ judgments: f.judgments, answers: f.answers });
  throw new Error('usage: run.mjs select|training|answer|judge|report ...');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
