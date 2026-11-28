// One fresh tool-free session per question, using the RFC study's tested isolation boundary.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { pilotArgs, parseAnswer } from '../design-map-rfc-value/pilot.mjs';
import { sha } from '../design-map-rfc-value/evaluate.mjs';
import { assets } from './inventory.mjs';
import { readMap, mapHash } from '../../../ops/design_map.mjs';

export const promptFor = q => `Answer this applied design question from existing knowledge only. Do not use tools, files, browsing, or search. Give a concise answer that explains the decision and material conditions. If uncertain, say so.\n\n${q.question}`;

export function run(live, scratch, output) {
  assert.ok(!existsSync(output) && !existsSync(scratch), 'fresh output and scratch required');
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const manifest = new URL('pilot.json', import.meta.url), bytes = readFileSync(manifest), set = JSON.parse(bytes);
  assert.equal(set.model, 'gpt-6.1-sol', 'RFC isolation arguments pin the pilot model');
  assert.equal(set.reasoning_effort, 'low', 'RFC isolation arguments pin reasoning effort');
  const git = args => {
    const call = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    assert.equal(call.status, 0, call.stderr); return call.stdout.trim();
  };
  const registered_commit = git(['log', '-1', '--format=%H', '--', fileURLToPath(manifest)]);
  assert.equal(git(['show', `${registered_commit}:docs/research/design-map-ui-spec-coverage/pilot.json`]), bytes.toString().trim(), 'manifest must be committed before answers');
  const snapshot = () => ({ entries: mapHash(readMap(live).files), assets: assets(live) });
  const inputs_before = snapshot();
  mkdirSync(scratch, { recursive: true });
  const cwd = join(scratch, 'empty'); mkdirSync(cwd);
  const schema = join(scratch, 'schema.json');
  writeFileSync(schema, JSON.stringify({ type: 'object', additionalProperties: false, required: ['answer'], properties: { answer: { type: 'string' } } }));
  const args = pilotArgs(cwd, schema, [root, live]);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CHAIN_|ORBIT_|CODEX_THREAD_ID$)/.test(k)));
  const version = spawnSync('codex', ['--version'], { encoding: 'utf8', env });
  assert.equal(version.status, 0, version.stderr);
  const result = { registered_commit, registered_at: git(['show', '-s', '--format=%cI', registered_commit]),
    questions_sha256: sha(bytes), model: set.model, reasoning_effort: set.reasoning_effort,
    cli_version: version.stdout.trim(), args, started_at: new Date().toISOString(), inputs_before, responses: [], cost_usd: null };
  const sanitize = value => JSON.stringify(value, null, 2).replaceAll(root, '$WORKTREE/').replaceAll(live, '$LIVE_MAP').replaceAll(scratch, '$SCRATCH').replaceAll(homedir(), '$USER_HOME') + '\n';
  for (const q of set.questions) {
    const prompt = promptFor(q), started_at = new Date().toISOString();
    const call = spawnSync('codex', args, { cwd, env, input: prompt, encoding: 'utf8', timeout: 180_000, maxBuffer: 4 * 1024 * 1024 });
    writeFileSync(join(scratch, `${q.id}.jsonl`), call.stdout ?? '');
    writeFileSync(join(scratch, `${q.id}.stderr`), call.stderr ?? '');
    assert.equal(call.status, 0, `pilot ${q.id} failed: ${call.error?.message ?? call.stderr}`);
    result.responses.push({ id: q.id, prompt, prompt_sha256: sha(prompt), started_at,
      ended_at: new Date().toISOString(), ...parseAnswer(call.stdout), stderr: call.stderr, attempts: 1 });
    writeFileSync(join(scratch, 'partial.json'), sanitize(result));
    console.error(`${q.id}: recorded`);
  }
  result.inputs_after = snapshot();
  assert.deepEqual(result.inputs_after, inputs_before, 'live inputs changed');
  result.ended_at = new Date().toISOString();
  writeFileSync(output, sanitize(result));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [live, scratch, output] = process.argv.slice(2);
  assert.ok(output, 'usage: run-pilot.mjs LIVE_MAP FRESH_SCRATCH NEW_OUTPUT');
  run(resolve(live), resolve(scratch), resolve(output));
}
