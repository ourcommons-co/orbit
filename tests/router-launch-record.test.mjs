// The launch record's routing evidence (docs/ROUTER.md, "Launch telemetry and report"): what a launch knows when it starts,
// what its run's end adds, and that shadow on Orbit's own config changes no launch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { appendLaunch, authMode, launchEnd, launchRecord, readLaunches, taskTag } from '../lib/router/launch-log.mjs';
import { routerProject } from './helpers/router-site.mjs';
import { providerLaunch, waitExit } from './helpers/provider-launch.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const ROOT = join(import.meta.dirname, '..');
const TASK = 'T-RECORD', FIXED = { harness: 'claude', model: 'claude-opus-5-5[1m]', effort: null };
const SPEC = 'spec:\n  capabilities:\n    required: [node-tests, gh-api]\n    tier_hint: standard\n';
const usage = { input_tokens: 10, cache_read_input_tokens: 900, cache_creation_input_tokens: 70, output_tokens: 5 };
const context = { config: { router: { mode: 'shadow' } }, mode: 'shadow', main_mode: 'shadow', mode_source: 'main' };
const FINAL = { facts: [], numbers: {}, uncertainty: [], conclusion: 'done', next_action: null, changed_paths: [], ac_results: {}, pr: null, decisions: [], left_undone: [],
  confidence: { value: 82, reason: 'the private reason text' } };
const rows = root => readLaunches(root).rows;

/** A stand-in Claude that prints a stream-json turn and, when told, writes the run's state record. */
function harness(dir, { final = null, events = [{ type: 'assistant', message: { model: 'claude-opus-5-5', usage } }] } = {}) {
  const bin = join(dir, 'bin'); mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'claude'), `#!${process.execPath}
const fs = require('fs'), path = require('path');
fs.writeFileSync(${JSON.stringify(join(dir, 'argv.json'))}, JSON.stringify(process.argv.slice(2)));
${final === null ? '' : `fs.writeFileSync(path.join(process.env.ORBIT_STATE_DIR, 'dispatch', process.env.ORBIT_DISPATCH_RUN, 'final.json'), ${JSON.stringify(final)});`}
for (const e of ${JSON.stringify(events)}) console.log(JSON.stringify(e));
`, { mode: 0o755 });
  return bin;
}

/** A real headless launch of a task in a fixture project with this router block; resolves once the monitor has exited. */
async function headless(t, router, { spec = SPEC, env: extra = {}, task = true, ...stub } = {}) {
  const f = routerProject(t, router), bin = harness(f.dir, stub), state = join(f.dir, 'state');
  if (task) writeFileSync(join(f.root, 'backlog', `${TASK.toLowerCase()}.md`), `---\nid: ${TASK}\n${spec}---\n`);
  const decision = join(f.dir, 'decision.json');
  writeFileSync(decision, JSON.stringify({ outcome: 'selected', choice: { harness: 'claude', model: 'claude-fable-5-1[1m]', effort: 'high' }, reasons: [], dispatch: { task: TASK, boundary: 'headless' } }));
  const r = spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', TASK, '--provider', 'claude', '--dir', f.root, '--state', state,
    ...(router?.mode === 'shadow' ? ['--router-decision', decision] : [])],
    { cwd: f.root, env: { ...withoutOrbitEnv(), HOME: f.dir, CLAUDE_CONFIG_DIR: join(f.dir, '.claude'), PATH: `${bin}${delimiter}${process.env.PATH}`, ...extra }, input: 'the brief', encoding: 'utf8' }); // path-allow: node and the stand-in harness run the real headless launcher
  assert.equal(r.status, 0, r.stderr);
  await waitExit(Number(/pid=(\d+)/.exec(r.stdout)[1]));
  const run = /run=(\S+)/.exec(r.stdout)[1];
  return { ...f, run, runDir: join(state, 'dispatch', run), argv: () => JSON.parse(readFileSync(join(f.dir, 'argv.json'), 'utf8')) };
}

test('Orbit selects practical automatic routing; machine-local activation is still required', () => {
  // The severity lists are a review signal and the seat an independent review hold, no part of the routing selection
  // (docs/ROUTER.md, "Severity tiers"). Orbit holds its own High-tier pull requests for the seat (EN-MXD3VYB8VWEG).
  const { severity: _lists, seat, ...routing } = JSON.parse(readFileSync(join(ROOT, '.orbit/config.json'), 'utf8')).router;
  assert.deepEqual(routing, { mode: 'automatic', policy: 'orbit-best-guess-v1' });
  assert.deepEqual(seat, { enabled: true, maxBudgetUsd: 5, maxCostShare: 0.5, timeoutSeconds: 900 });
});

test('a headless launch records its boundary, phase, auth mode and tag, and its end the cache counters and the worker\'s confidence', async t => {
  const f = await headless(t, { mode: 'shadow' }, { final: JSON.stringify(FINAL) });
  const [line] = rows(f.root);
  assert.deepEqual(
    [line.run, line.boundary, line.phase, line.auth_mode, line.capability, line.tier, line.cache_read_input_tokens, line.cache_creation_input_tokens, line.confidence],
    [f.run, 'headless', 'implement', 'login', ['node-tests', 'gh-api'], 'standard', 900, 70, 82]);
  assert.deepEqual(readLaunches(f.root).unreadable, []);
  assert.doesNotMatch(readFileSync(join(f.root, '.orbit/router/launches.jsonl'), 'utf8'), /private reason text/, 'the reason stays in final.json');
});

test('shadow leaves the launch as fixed runs it', async t => {
  const [fixed, shadow] = [await headless(t, { mode: 'fixed' }), await headless(t, { mode: 'shadow' })];
  const words = f => f.argv().map(a => a.replace(/^[0-9a-f-]{36}$/, '<session>'));
  assert.deepEqual(words(shadow), words(fixed));
  assert.doesNotMatch(words(shadow).join(' '), /fable/);
  assert.equal(rows(shadow.root)[0].outcome, 'shadowed');
});

test('a task with no spec is untagged and a run that reported nothing stays null, never zero', async t => {
  const f = await headless(t, { mode: 'fixed' }, { spec: '', events: [] });
  const [line] = rows(f.root);
  assert.deepEqual([line.capability, line.tier, line.cache_read_input_tokens, line.cache_creation_input_tokens, line.confidence], [null, null, null, null, null]);
});

test('an invalid final.json leaves confidence null and keeps the usage', async t => {
  const f = await headless(t, { mode: 'fixed' }, { final: JSON.stringify({ ...FINAL, confidence: { value: 900, reason: 'out of range' } }) });
  const [line] = rows(f.root);
  assert.deepEqual([line.confidence, line.cache_read_input_tokens], [null, 900]);
});

test('a project without a router key writes neither line', async t => {
  const f = await headless(t, null, { final: JSON.stringify(FINAL) });
  assert.equal(existsSync(join(f.root, '.orbit/router/launches.jsonl')), false);
  assert.equal(JSON.parse(readFileSync(join(f.runDir, 'run.json'), 'utf8')).launch, undefined);
});

test('a BATCH unit joins its agent\'s final usage; Codex reports no cache-creation counter, so it stays null', async t => {
  const f = providerLaunch(t, 'codex', 'complete', { config: { router: { mode: 'shadow' } } });
  await waitExit(f.pid);
  const [line] = rows(f.root);
  assert.deepEqual([line.site, line.boundary, line.phase, line.auth_mode, line.cache_read_input_tokens, line.cache_creation_input_tokens, line.confidence],
    ['batch', 'batch-plan', 'implement', null, 80, null, null]);
});

test('an end line folds into its launch across rotation, whichever was written first', t => {
  const f = routerProject(t, { mode: 'shadow' }), row = launchRecord({ context, fixed: FIXED, site: 'headless', task: TASK, id: 'launch-1' });
  appendLaunch(f.root, row);
  const log = join(f.root, '.orbit/router/launches.jsonl');
  renameSync(log, join(f.root, '.orbit/router/launches.2026-11-01.jsonl'));
  appendLaunch(f.root, launchEnd({ id: 'launch-1', usage: { cache_read: 5, cache_creation: 6 }, confidence: 40 }));
  appendLaunch(f.root, launchEnd({ id: 'launch-2', usage: { cache_read: 7 } }));
  appendLaunch(f.root, launchRecord({ context, fixed: FIXED, site: 'headless', task: TASK, id: 'launch-2' }));
  assert.deepEqual(rows(f.root).map(r => [r.id, r.cache_read_input_tokens, r.cache_creation_input_tokens, r.confidence]), [['launch-1', 5, 6, 40], ['launch-2', 7, null, null]]);
  assert.deepEqual(readLaunches(f.root).unreadable, []);
});

test('a line from before these fields reads as unknown; a bad or orphaned end line is named and costs only itself', t => {
  const f = routerProject(t, { mode: 'shadow' }), { boundary, phase, auth_mode, capability, tier, cache_read_input_tokens, cache_creation_input_tokens, confidence, ...old } = launchRecord({ context, fixed: FIXED, site: 'interactive', id: 'old' });
  void [boundary, phase, auth_mode, capability, tier, cache_read_input_tokens, cache_creation_input_tokens, confidence];
  appendLaunch(f.root, old);
  const log = join(f.root, '.orbit/router/launches.jsonl');
  appendFileSync(log, `${JSON.stringify({ ...launchEnd({ id: 'old' }), confidence: 400 })}\n`);
  appendFileSync(log, `${JSON.stringify(launchEnd({ id: 'nobody', confidence: 10 }))}\n`);
  const { rows: read, unreadable } = readLaunches(f.root);
  assert.deepEqual([read[0].boundary, read[0].phase, read[0].auth_mode, read[0].capability, read[0].cache_read_input_tokens, read[0].confidence], [null, null, null, null, null, null]);
  assert.deepEqual(unreadable.map(u => [u.line, u.why]), [[2, 'unreadable launch line'], [3, 'launch end with no launch']]);
});

test('the boundary comes from the decision when it names one, from the site otherwise, and an operator session without a task has no phase', () => {
  const record = over => launchRecord({ context, fixed: FIXED, site: 'interactive', ...over });
  assert.deepEqual([record({}).boundary, record({}).phase], ['manual', null]);
  assert.deepEqual([record({ task: TASK }).phase, record({ site: 'batch' }).boundary, record({ site: 'batch' }).phase], ['implement', 'batch-plan', 'implement']);
  assert.equal(record({ decision: { dispatch: { boundary: 'child' } } }).boundary, 'child');
  assert.equal(record({ decision: { dispatch: { boundary: 'anything' } } }).boundary, 'manual');
});

test('auth mode names the route without the credential, and an unknown Codex home is null', t => {
  assert.equal(authMode('claude', {}), 'login');
  assert.equal(authMode('claude', { ANTHROPIC_API_KEY: 'k' }), 'api-key');
  assert.equal(authMode('claude', { ANTHROPIC_API_KEY: 'k', CLAUDE_CODE_USE_BEDROCK: '1' }), 'bedrock');
  assert.equal(authMode('claude', { ANTHROPIC_BASE_URL: 'https://gateway.invalid' }), 'gateway');
  assert.equal(authMode('mirror', {}), 'api-key');
  const f = routerProject(t, { mode: 'shadow' }), home = join(f.dir, 'codex'); mkdirSync(home);
  assert.equal(authMode('codex', { CODEX_HOME: home }), null);
  writeFileSync(join(home, 'auth.json'), '{');
  assert.equal(authMode('codex', { CODEX_HOME: home }), null);
  writeFileSync(join(home, 'auth.json'), JSON.stringify({ auth_mode: 'chatgpt', tokens: { access_token: 'secret' } }));
  assert.equal(authMode('codex', { CODEX_HOME: home }), 'login');
  writeFileSync(join(home, 'auth.json'), JSON.stringify({ auth_mode: 'apikey', OPENAI_API_KEY: 'secret' }));
  assert.equal(authMode('codex', { CODEX_HOME: home }), 'api-key');
});

test('a task file that is missing or unparseable is untagged, and a tag off the catalogue\'s shape is dropped', t => {
  const f = routerProject(t, { mode: 'shadow' }), config = { backlog: { dir: 'backlog' } }, none = { capability: null, tier: null };
  assert.deepEqual(taskTag(f.root, config, 'T-MISSING'), none);
  assert.deepEqual(taskTag(f.root, {}, TASK), none);
  writeFileSync(join(f.root, 'backlog/t-bad.md'), '---\nspec: [unclosed\n---\n');
  assert.deepEqual(taskTag(f.root, config, 'T-BAD'), none);
  writeFileSync(join(f.root, 'backlog/t-odd.md'), '---\nspec:\n  capabilities:\n    required: [node-tests, "free text here", 3]\n    tier_hint: huge\n---\n');
  assert.deepEqual(taskTag(f.root, config, 'T-ODD'), { capability: ['node-tests'], tier: null });
});
