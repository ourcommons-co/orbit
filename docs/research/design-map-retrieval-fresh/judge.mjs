#!/usr/bin/env node
// RS-MVROX0P4GQBJ. One blind judge turn per query over its pooled entries (every arm's top ten, deduplicated),
// in an order fixed by hash, so neither the arm nor the rank an entry came from reaches the judge.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { readMap } from '../../../ops/design_map.mjs';
import { projectDetailTexts } from '../../../ops/design_map_project.mjs';
import { execute, providerEnv } from '../../../ops/design_map_distill.mjs';
import { sha, poolOf } from './metrics.mjs';

export const JUDGE_MODEL = 'claude-sonnet-5-5';
export const SEED = 20261028;
export const COST_STOP_USD = 9; // the registered USD 10 cap, less USD 1 for turns in flight
// --tools StructuredOutput keeps the schema payload and allows no other tool (the empty list drops the payload).
export const ISOLATION = ['--setting-sources', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
  '--no-session-persistence', '--no-chrome', '--tools', 'StructuredOutput'];
export const RUBRIC = `An agent implementing a change in a software repository searched a knowledge map with the query below, while planning its approach. The map holds two kinds of entry: general engineering guidance (design entries) and the repository's own recorded decisions, incidents, findings and conventions (project entries). Grade every listed entry for how useful it is to that agent for that query:
- 2 useful: it addresses what the query asks; the agent would act on it or cite it in its approach.
- 1 related: it bears on the topic and might inform the approach, but does not address what the query asks.
- 0 not useful: off-topic, or only shares words with the query.
Grade each entry on its own, not against the others; several or none may be useful. The order of the entries means nothing. Return one grade for every item number.`;
const SCHEMA = { type: 'object', additionalProperties: false, required: ['grades'], properties: { grades: { type: 'array',
  items: { type: 'object', additionalProperties: false, required: ['item', 'grade'],
    properties: { item: { type: 'integer', minimum: 1 }, grade: { type: 'integer', enum: [0, 1, 2] } } } } } };
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function entryText(e, label) {
  return [`Map: ${label}`, `Title: ${e.title}`, `Kind: ${e.kind}`, `Directive: ${e.directive}`,
    e.problem ? `Problem: ${e.problem}` : '', e.applies_when ? `Applies when: ${e.applies_when}` : '',
    e.does_not_apply_when ? `Does not apply when: ${e.does_not_apply_when}` : '',
    ...projectDetailTexts(e).map(t => t[0].toUpperCase() + t.slice(1))].filter(Boolean).join('\n');
}
/** The pool in hash order: independent of arm and rank. */
export const shuffled = (id, pool) => [...pool].sort((a, b) => order(sha(JSON.stringify([SEED, id, a])), sha(JSON.stringify([SEED, id, b]))));
export function judgePrompt(query, items) {
  return `${RUBRIC}\n\nQuery: ${query}\n\n${items.map((t, i) => `[item ${i + 1}]\n${t}`).join('\n\n')}`;
}
/** Exactly one grade per item, or the turn is invalid. */
export function readGrades(output, codes) {
  const grades = output?.grades;
  assert.ok(Array.isArray(grades) && grades.length === codes.length, 'one grade per item');
  const byItem = new Map(grades.map(g => [g.item, g.grade]));
  assert.equal(byItem.size, codes.length, 'duplicate item');
  return codes.map((code, i) => {
    const grade = byItem.get(i + 1);
    assert.ok([0, 1, 2].includes(grade), `missing or invalid grade for item ${i + 1}`);
    return { code, grade };
  });
}

async function pool(items, worker, size = 4) {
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

export async function judge(rankingsFile, setFile, designDir, projectDir, scratch) {
  mkdirSync(scratch, { recursive: true });
  const rankings = read(rankingsFile), set = read(setFile);
  assert.equal(rankings.set_sha256, sha(readFileSync(setFile)), 'rankings belong to another set');
  const maps = { design: readMap(designDir), project: readMap(projectDir) };
  for (const [label, map] of Object.entries(maps)) assert.equal(rankings.maps[label].hash, (await import('../../../ops/design_map.mjs')).mapHash(map.files), `${label} map changed`);
  const byCode = new Map(Object.entries(maps).flatMap(([label, map]) => map.entries.map(e => [e.code, { e, label }])));
  const identity = { judge_model: JUDGE_MODEL, seed: SEED, rubric_sha256: sha(RUBRIC), rankings_sha256: sha(readFileSync(rankingsFile)),
    script_sha256: sha(readFileSync(fileURLToPath(import.meta.url))) };
  const identityFile = join(scratch, 'identity.json');
  if (existsSync(identityFile)) assert.deepEqual(read(identityFile), identity, 'resume identity changed'); else write(identityFile, identity);
  let spent = readdirSync(scratch).filter(n => n.startsWith('raw-')).reduce((s, n) => s + read(join(scratch, n)).total_cost_usd, 0);
  const headroom = phase => {
    const r = JSON.parse(execFileSync(resolve('bin/orbit'), ['chain', 'headroom', '--json', '--provider', 'claude'], { encoding: 'utf8' }));
    write(join(scratch, `headroom-${phase}.json`), { at: r.readings.at, block: r.block, warn: r.warn });
    if (r.block.length) throw new Error('provider headroom refused: ' + JSON.stringify(r.block));
  };
  const queryText = new Map(set.queries.map(q => [q.id, q.query]));
  const turn = async ranking => {
    const file = join(scratch, `judgment-${ranking.id}.json`);
    const codes = shuffled(ranking.id, poolOf(ranking));
    const prompt = judgePrompt(queryText.get(ranking.id), codes.map(code => {
      const found = byCode.get(code); assert.ok(found, `unknown pooled entry ${code}`); return entryText(found.e, found.label);
    }));
    const prompt_sha256 = sha(prompt);
    if (existsSync(file)) { const done = read(file); assert.equal(done.prompt_sha256, prompt_sha256, 'checkpoint prompt changed'); return done; }
    // One retry of invalid structured output with the identical prompt; a second failure stops the run.
    for (let attempt = 1; ; attempt++) {
      if (spent >= COST_STOP_USD) throw new Error('cost stop: USD 9 reached below the registered USD 10 cap');
      const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'fresh-judge-'))), started = Date.now();
      try {
        const result = await execute('/opt/homebrew/bin/claude', ['-p', '--output-format', 'json', '--model', JUDGE_MODEL,
          '--json-schema', JSON.stringify(SCHEMA), ...ISOLATION], { input: prompt, env: providerEnv(), cwd, timeout: 300_000 });
        let body; try { body = JSON.parse(result.stdout); } catch { throw new Error(`provider returned non-JSON output for ${ranking.id}`); }
        write(join(scratch, `raw-${ranking.id}-${attempt}.json`), body);
        const cost = body.total_cost_usd;
        if (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0) throw new Error('missing provider cost');
        spent += cost;
        if (result.code !== 0 || body.is_error) throw new Error(`provider failed for ${ranking.id}: ${body.result ?? result.stderr}`);
        assert.deepEqual(Object.keys(body.modelUsage ?? {}), [JUDGE_MODEL], 'actual provider model must match pin');
        let grades;
        try { grades = readGrades(body.structured_output, codes); }
        catch (error) { if (attempt === 1) { console.error(`${ranking.id}: invalid output (${error.message}); one retry`); continue; } throw error; }
        const row = { id: ranking.id, query_sha256: sha(queryText.get(ranking.id)), prompt_sha256, attempts: attempt, grades,
          cost_usd: cost, seconds: (Date.now() - started) / 1000 };
        write(file, row); console.error(`judged ${ranking.id} (${codes.length} entries): USD ${spent.toFixed(3)}`); return row;
      } finally { rmSync(cwd, { recursive: true, force: true }); }
    }
  };
  headroom('start');
  const queries = await pool(rankings.queries, turn);
  const judgments = { version: 1, task: 'RS-MVROX0P4GQBJ', ...identity, judged_at: new Date().toISOString(),
    cost_usd: queries.reduce((s, q) => s + q.cost_usd, 0), all_attempts_cost_usd: spent, queries };
  write(join(scratch, 'judgments.json'), judgments); return judgments;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 5) throw new Error('usage: judge.mjs RANKINGS_JSON QUERIES_JSON FROZEN_DESIGN_MAP FROZEN_PROJECT_MAP SCRATCH');
  judge(...args.map(p => resolve(p))).then(j => console.error(`done: USD ${j.all_attempts_cost_usd.toFixed(3)}`)).catch(e => { console.error(e); process.exitCode = 1; });
}
