#!/usr/bin/env node
// T-MVSRHPC595QM. One blind judge turn per query over its pool, both arms' top fives deduplicated, with
// RS-MVROX0P4GQBJ's judge, rubric, prompt, schema, isolation, retry rule and hash order. Every entry a query's arms
// show is graded in that one turn, so no entry is unjudged and no two arms are graded in different turns.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { readMap, mapHash } from '../../../ops/design_map.mjs';
import { execute, providerEnv } from '../../../ops/design_map_distill.mjs';
import { JUDGE_MODEL, SEED, ISOLATION, RUBRIC, entryText, shuffled, judgePrompt, readGrades } from '../design-map-retrieval-fresh/judge.mjs';
import { SCHEMA } from '../design-map-jev-rerank-fresh/judge.mjs';
import { sha, CUTOFF } from '../design-map-retrieval-fresh/metrics.mjs';
import { DESIGN_MAP_HASH } from './candidates.mjs';
import { recompute, loadInputs, PATHS } from '../../../experiments/jev/design-map-rerank-larger.mjs';

export const COST_CAP_USD = 8;
export const COST_STOP_USD = COST_CAP_USD - 1; // less USD 1 for turns in flight
export const TURNS_IN_FLIGHT = 4;
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const digest = path => sha(readFileSync(new URL(`../../../${path}`, import.meta.url)));

/** Per query, both arms' top fives and the pool they make, deduplicated, in RS-MVROX0P4GQBJ's hash order. */
export function pools(inputs, jev) {
  return inputs.queries.map((q, i) => {
    const arms = { baseline: inputs.windows[i].baseline.slice(0, CUTOFF), jev: jev.rows[i].top10.slice(0, CUTOFF) };
    return { id: q.id, query: q.query, arms, codes: shuffled(q.id, [...new Set([...arms.baseline, ...arms.jev])]) };
  });
}
export const promptFor = (pool, byCode) => judgePrompt(pool.query, pool.codes.map(code => {
  const e = byCode.get(code); assert.ok(e, `unknown pooled entry ${code}`); return entryText(e, 'design');
}));
/** The inputs a judgment must name: the judge, its rubric and the committed set, windows and Jev results. */
export const provenance = () => ({ judge_model: JUDGE_MODEL, seed: SEED, rubric_sha256: sha(RUBRIC), set_sha256: digest(PATHS.set),
  candidates_sha256: digest(PATHS.candidates), jev_results_sha256: digest(PATHS.results) });

/** With the frozen map, rebuild every turn's prompt and check its hash: the grades answered that prompt. */
export function checkPrompts(designDir, judgments, { inputs = loadInputs(), jev = recompute() } = {}) {
  const map = readMap(designDir);
  assert.equal(mapHash(map.files), DESIGN_MAP_HASH, 'not the frozen design map');
  const byCode = new Map(map.entries.map(e => [e.code, e])), done = new Map(judgments.queries.map(r => [r.id, r]));
  for (const p of pools(inputs, jev)) assert.equal(done.get(p.id)?.prompt_sha256, sha(promptFor(p, byCode)), `prompt of ${p.id} does not match`);
  return done.size;
}

async function inPool(items, worker, size) {
  const out = new Array(items.length); let next = 0, failure = null;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length && !failure) {
      const i = next++;
      try { out[i] = await worker(items[i]); } catch (e) { failure ??= e; }
    }
  }));
  if (failure) throw failure;
  return out;
}

export async function judge(designDir, scratch) {
  mkdirSync(scratch, { recursive: true });
  const inputs = loadInputs(), jev = recompute();
  assert.ok(jev.complete, `the Jev run is incomplete (${jev.stop}): nothing is judged`);
  const map = readMap(designDir);
  assert.equal(mapHash(map.files), DESIGN_MAP_HASH, 'not the frozen design map');
  const byCode = new Map(map.entries.map(e => [e.code, e]));
  const identity = { ...provenance(), script_sha256: sha(readFileSync(fileURLToPath(import.meta.url))) };
  const identityFile = join(scratch, 'identity.json');
  if (existsSync(identityFile)) assert.deepEqual(read(identityFile), identity, 'resume identity changed'); else write(identityFile, identity);
  let spent = readdirSync(scratch).filter(n => n.startsWith('raw-')).reduce((s, n) => s + read(join(scratch, n)).total_cost_usd, 0);
  const headroom = phase => {
    const r = JSON.parse(execFileSync(resolve('bin/orbit'), ['chain', 'headroom', '--json', '--provider', 'claude'], { encoding: 'utf8' }));
    write(join(scratch, `headroom-${phase}.json`), { at: r.readings.at, block: r.block, warn: r.warn });
    if (r.block.length) throw new Error('provider headroom refused: ' + JSON.stringify(r.block));
  };
  const turn = async p => {
    const file = join(scratch, `judgment-${p.id}.json`), prompt = promptFor(p, byCode), prompt_sha256 = sha(prompt);
    if (existsSync(file)) { const done = read(file); assert.equal(done.prompt_sha256, prompt_sha256, 'checkpoint prompt changed'); return done; }
    // One retry of invalid structured output with the identical prompt; a second failure stops the run.
    for (let attempt = 1; ; attempt++) {
      if (spent >= COST_STOP_USD) throw new Error(`cost stop: USD ${COST_STOP_USD} reached below the registered USD ${COST_CAP_USD} cap`);
      const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'jev-larger-judge-'))), started = Date.now();
      try {
        const result = await execute('/opt/homebrew/bin/claude', ['-p', '--output-format', 'json', '--model', JUDGE_MODEL,
          '--json-schema', JSON.stringify(SCHEMA), ...ISOLATION], { input: prompt, env: providerEnv(), cwd, timeout: 300_000 });
        let body; try { body = JSON.parse(result.stdout); } catch { throw new Error(`provider returned non-JSON output for ${p.id}`); }
        write(join(scratch, `raw-${p.id}-${attempt}.json`), body);
        const cost = body.total_cost_usd;
        if (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0) throw new Error('missing provider cost');
        spent += cost;
        if (result.code !== 0 || body.is_error) throw new Error(`provider failed for ${p.id}: ${body.result ?? result.stderr}`);
        assert.deepEqual(Object.keys(body.modelUsage ?? {}), [JUDGE_MODEL], 'actual provider model must match pin');
        let grades;
        try { grades = readGrades(body.structured_output, p.codes); }
        catch (error) { if (attempt === 1) { console.error(`${p.id}: invalid output (${error.message}); one retry`); continue; } throw error; }
        const row = { id: p.id, query_sha256: sha(p.query), prompt_sha256, attempts: attempt, grades, cost_usd: cost, seconds: (Date.now() - started) / 1000 };
        write(file, row); console.error(`judged ${p.id} (${p.codes.length} entries): USD ${spent.toFixed(3)}`); return row;
      } finally { rmSync(cwd, { recursive: true, force: true }); }
    }
  };
  headroom('start');
  const queries = await inPool(pools(inputs, jev), turn, TURNS_IN_FLIGHT);
  headroom('end');
  const judgments = { version: 1, task: 'T-MVSRHPC595QM', ...identity, judged_at: new Date().toISOString(),
    cost_usd: queries.reduce((s, q) => s + q.cost_usd, 0), all_attempts_cost_usd: spent, queries };
  write(join(scratch, 'judgments.json'), judgments);
  return judgments;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 2) throw new Error('usage: judge.mjs FROZEN_DESIGN_MAP SCRATCH');
  judge(...args.map(p => resolve(p))).then(j => console.error(`done: ${j.queries.length} turns, USD ${j.all_attempts_cost_usd.toFixed(3)}`))
    .catch(e => { console.error(e); process.exitCode = 1; });
}
