#!/usr/bin/env node
// T-MVRUOQDU6TZU. Judges the entries a Jev arm puts in its top five that RS-MVROX0P4GQBJ's pool never graded, with
// that study's judge, rubric, prompt and hash order. Each turn holds the query's whole original pool plus its new
// entries, so the judge cannot tell which are new. New entries take this turn's grade; pooled entries keep their
// committed grade, and this turn's re-grade of them is kept only to report agreement.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { readMap, mapHash } from '../../../ops/design_map.mjs';
import { execute, providerEnv } from '../../../ops/design_map_distill.mjs';
import { JUDGE_MODEL, SEED, ISOLATION, RUBRIC, entryText, shuffled, judgePrompt, readGrades } from '../design-map-retrieval-fresh/judge.mjs';
import { sha, poolOf, CUTOFF } from '../design-map-retrieval-fresh/metrics.mjs';
import { DESIGN_MAP_HASH, WINDOWS, designQueries } from './candidates.mjs';
import { recompute } from '../../../experiments/jev/design-map-rerank-fresh.mjs';

export const COST_STOP_USD = 4; // the registered USD 5 cap, less USD 1 for turns in flight
// RS-MVROX0P4GQBJ's schema, unchanged.
export const SCHEMA = { type: 'object', additionalProperties: false, required: ['grades'], properties: { grades: { type: 'array',
  items: { type: 'object', additionalProperties: false, required: ['item', 'grade'],
    properties: { item: { type: 'integer', minimum: 1 }, grade: { type: 'integer', enum: [0, 1, 2] } } } } } };
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n');

/**
 * Per design-scoped query, the entries in any Jev arm's top five that the committed pool never judged, and the turn
 * that judges them: the original pool and the new entries together, in RS-MVROX0P4GQBJ's hash order.
 */
export function supplementaryTurns(set, rankings, judgments, jev) {
  const ranked = new Map(rankings.queries.map(q => [q.id, q])), judged = new Map(judgments.queries.map(q => [q.id, q]));
  return designQueries(set).map((q, i) => {
    const pool = poolOf(ranked.get(q.id)), labels = new Set(judged.get(q.id).grades.map(g => g.code));
    assert.ok(pool.length === labels.size && pool.every(c => labels.has(c)), `committed judgments do not cover the pool of ${q.id}`);
    const top = [...new Set(WINDOWS.flatMap(w => jev.arms[w].rows[i].top10.slice(0, CUTOFF)))];
    const unjudged = top.filter(code => !labels.has(code)).sort();
    return { id: q.id, query: q.query, pool, unjudged, codes: unjudged.length ? shuffled(q.id, [...pool, ...unjudged]) : [] };
  });
}

/** With the frozen map, rebuild each committed turn's prompt and check its hash: the grades answered that prompt. */
export function checkPrompts(designDir, { set, rankings, judgments, supplementary, jev = recompute() }) {
  const map = readMap(designDir);
  assert.equal(mapHash(map.files), DESIGN_MAP_HASH, 'not the frozen design map');
  const byCode = new Map(map.entries.map(e => [e.code, e])), done = new Map(supplementary.queries.map(r => [r.id, r]));
  let checked = 0;
  for (const t of supplementaryTurns(set, rankings, judgments, jev).filter(t => t.unjudged.length)) {
    const row = done.get(t.id);
    assert.ok(row, `no supplementary turn for ${t.id}`);
    assert.equal(row.prompt_sha256, sha(judgePrompt(t.query, t.codes.map(code => entryText(byCode.get(code), 'design')))), `prompt of ${t.id} does not match`);
    checked++;
  }
  return checked;
}

export async function judge(setFile, rankingsFile, judgmentsFile, designDir, scratch) {
  mkdirSync(scratch, { recursive: true });
  const set = read(setFile), rankings = read(rankingsFile), judgments = read(judgmentsFile), jev = recompute();
  assert.ok(jev.complete, 'the Jev run is incomplete: nothing is judged');
  assert.equal(rankings.set_sha256, sha(readFileSync(setFile)), 'rankings belong to another set');
  assert.equal(judgments.rankings_sha256, sha(readFileSync(rankingsFile)), 'judgments belong to other rankings');
  const map = readMap(designDir);
  assert.equal(mapHash(map.files), DESIGN_MAP_HASH, 'not the frozen design map');
  const byCode = new Map(map.entries.map(e => [e.code, e]));
  const turns = supplementaryTurns(set, rankings, judgments, jev).filter(t => t.unjudged.length);
  const identity = { judge_model: JUDGE_MODEL, seed: SEED, rubric_sha256: sha(RUBRIC), set_sha256: sha(readFileSync(setFile)),
    rankings_sha256: sha(readFileSync(rankingsFile)), judgments_sha256: sha(readFileSync(judgmentsFile)),
    jev_results_sha256: sha(readFileSync(new URL('../../../experiments/jev/results/design-map-rerank-fresh.json', import.meta.url))),
    script_sha256: sha(readFileSync(fileURLToPath(import.meta.url))) };
  const identityFile = join(scratch, 'identity.json');
  if (existsSync(identityFile)) assert.deepEqual(read(identityFile), identity, 'resume identity changed'); else write(identityFile, identity);
  const headroom = phase => {
    const r = JSON.parse(execFileSync(resolve('bin/orbit'), ['chain', 'headroom', '--json', '--provider', 'claude'], { encoding: 'utf8' }));
    write(join(scratch, `headroom-${phase}.json`), { at: r.readings.at, block: r.block, warn: r.warn });
    if (r.block.length) throw new Error('provider headroom refused: ' + JSON.stringify(r.block));
  };
  let spent = 0;
  const rows = [];
  headroom('start');
  // One turn at a time: the cost stop is then exact to one turn.
  for (const t of turns) {
    const file = join(scratch, `judgment-${t.id}.json`);
    const prompt = judgePrompt(t.query, t.codes.map(code => { const e = byCode.get(code); assert.ok(e, `unknown entry ${code}`); return entryText(e, 'design'); }));
    const prompt_sha256 = sha(prompt);
    if (existsSync(file)) { const done = read(file); assert.equal(done.prompt_sha256, prompt_sha256, 'checkpoint prompt changed'); spent += done.cost_usd; rows.push(done); continue; }
    for (let attempt = 1; ; attempt++) {
      if (spent >= COST_STOP_USD) throw new Error('cost stop: USD 4 reached below the registered USD 5 cap');
      const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'jev-fresh-judge-'))), started = Date.now();
      try {
        const result = await execute('/opt/homebrew/bin/claude', ['-p', '--output-format', 'json', '--model', JUDGE_MODEL,
          '--json-schema', JSON.stringify(SCHEMA), ...ISOLATION], { input: prompt, env: providerEnv(), cwd, timeout: 300_000 });
        let body; try { body = JSON.parse(result.stdout); } catch { throw new Error(`provider returned non-JSON output for ${t.id}`); }
        write(join(scratch, `raw-${t.id}-${attempt}.json`), body);
        const cost = body.total_cost_usd;
        if (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0) throw new Error('missing provider cost');
        spent += cost;
        if (result.code !== 0 || body.is_error) throw new Error(`provider failed for ${t.id}: ${body.result ?? result.stderr}`);
        assert.deepEqual(Object.keys(body.modelUsage ?? {}), [JUDGE_MODEL], 'actual provider model must match pin');
        let grades;
        try { grades = readGrades(body.structured_output, t.codes); }
        catch (error) { if (attempt === 1) { console.error(`${t.id}: invalid output (${error.message}); one retry`); continue; } throw error; }
        const row = { id: t.id, query_sha256: sha(t.query), prompt_sha256, attempts: attempt, unjudged: t.unjudged, grades,
          cost_usd: cost, seconds: (Date.now() - started) / 1000 };
        write(file, row); rows.push(row);
        console.error(`judged ${t.id} (${t.codes.length} entries, ${t.unjudged.length} new): USD ${spent.toFixed(3)}`);
        break;
      } finally { rmSync(cwd, { recursive: true, force: true }); }
    }
  }
  headroom('end');
  const out = { version: 1, task: 'T-MVRUOQDU6TZU', ...identity, judged_at: new Date().toISOString(),
    cost_usd: rows.reduce((s, r) => s + r.cost_usd, 0), all_attempts_cost_usd: spent, queries: rows };
  write(join(scratch, 'judgments-jev.json'), out);
  return out;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 5) throw new Error('usage: judge.mjs QUERIES_JSON RANKINGS_JSON JUDGMENTS_JSON FROZEN_DESIGN_MAP SCRATCH');
  judge(...args.map(p => resolve(p))).then(j => console.error(`done: ${j.queries.length} turns, USD ${j.all_attempts_cost_usd.toFixed(3)}`))
    .catch(e => { console.error(e); process.exitCode = 1; });
}
