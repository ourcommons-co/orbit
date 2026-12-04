// The harness registry (chain/harnesses.mjs): the rows' fields, the names they point at, and that the sites
// which used to ask "is this codex?" read a capability instead (EN-MVHPYZ2OF657). The third row, Mirror, is pinned
// in tests/mirror-workers.test.mjs (EN-MVOJ0ATHSDVY); here it must leave the first two rows and their lookups as they were.
import './helpers/no-chain-env.mjs'; // before chain/run.mjs: a session's CHAIN_* must not reach it
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_HARNESS, HARNESSES, HARNESS_IDS, claudeOnlySeatProblem, harness, isHarness, metering } from '../chain/harnesses.mjs';
import { DEFAULT_CODEX_MODEL, DEFAULT_MODEL, agentAllowance } from '../chain/plan-check.mjs';
import { validateEvent } from '../chain/run.mjs';
import { resume } from '../chain/transports/run-dir.mjs';
import * as tokens from '../ops/tokens.mjs';
import * as brainstorm from '../ops/brainstorm.mjs';

const root = join(import.meta.dirname, '..');
const FIELDS = ['title', 'metering', 'resume', 'guards', 'sandbox', 'headroom', 'model_pattern', 'default_model', 'effort_values', 'time_limited', 'session_id', 'child_limits', 'batch', 'guidance', 'child_route', 'routed_child_route'];

test('the registry has the four harnesses that exist, claude first, each with every capability field', () => {
  assert.deepEqual(HARNESS_IDS, ['claude', 'codex', 'mirror', 'antigravity']);
  assert.equal(DEFAULT_HARNESS, 'claude');
  for (const id of HARNESS_IDS) assert.deepEqual(Object.keys(HARNESSES[id]).sort(), [...FIELDS, ...(id === 'mirror' ? ['default_models_by_provider'] : [])].sort(), id);
  assert.ok(Object.isFrozen(HARNESSES) && HARNESS_IDS.every(id => Object.isFrozen(HARNESSES[id])));
});

test('the claude row: dollar-metered, resumable, plugin hooks, Claude model ids, no effort key, no time cap', () => {
  const row = HARNESSES.claude;
  assert.deepEqual({ ...row, model_pattern: row.model_pattern.source }, {
    title: 'Claude', child_limits: 'claude-env', metering: 'dollars', resume: true, guards: 'plugin-hooks', sandbox: 'claudeSettings', headroom: 'claudePlan', batch: true,
    model_pattern: /^(claude-[A-Za-z0-9.\-[\]]+|(?:opus|sonnet|haiku|fable)(?:\[1m\])?)$/.source,
    default_model: 'claude-opus-5-5[1m]', effort_values: [], time_limited: false, session_id: null,
    guidance: 'session-hook', child_route: 'native: the Agent tool', routed_child_route: 'native: the Agent tool',
  });
  for (const ok of ['claude-opus-5-5[1m]', 'claude-fable-5-1', 'opus', 'fable[1m]', 'haiku']) assert.ok(row.model_pattern.test(ok), ok);
  for (const bad of ['gpt-6.1-sol', 'unrecognised', 'opus[2m]', '']) assert.ok(!row.model_pattern.test(bad), bad);
});

test('the codex row: token-metered, no resume, git hooks only, gpt model ids, the seven efforts, a time cap', () => {
  const row = HARNESSES.codex;
  assert.deepEqual({ ...row, model_pattern: row.model_pattern.source, session_id: row.session_id.source }, {
    title: 'Codex', child_limits: 'codex-disabled', metering: 'tokens', resume: false, guards: 'githooks-only', sandbox: 'codexArgs', headroom: 'codexLimits', batch: true,
    model_pattern: /^gpt-[A-Za-z0-9.-]+$/.source, default_model: 'gpt-6.1-sol',
    effort_values: ['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'], time_limited: true, session_id: /^[0-9a-f-]{36}$/i.source,
    guidance: 'agents-block', child_route: 'native: Codex sub-agents, where your tools offer them', routed_child_route: 'none: stay inline',
  });
  for (const ok of ['gpt-6.1-sol', 'gpt-fixture']) assert.ok(row.model_pattern.test(ok), ok);
  for (const bad of ['claude-opus-5-5', 'opus', 'gpt-6.1[1m]']) assert.ok(!row.model_pattern.test(bad), bad);
});

test('the names a row carries exist: the headroom reader in ops/tokens.mjs, the sandbox translation in ops/brainstorm.mjs', () => {
  for (const id of HARNESS_IDS) {
    const row = HARNESSES[id];
    if (row.headroom !== null) assert.equal(typeof tokens[row.headroom], 'function', `${id}.headroom`);
    if (row.sandbox !== null) assert.equal(typeof brainstorm[row.sandbox], 'function', `${id}.sandbox`);
  }
});

test('lookups: isHarness is strict; harness and metering read an absent or unknown id as the default harness, as the forks did', () => {
  assert.ok(isHarness('claude') && isHarness('codex'));
  for (const id of ['foo', '', null, undefined, 'Claude']) assert.equal(isHarness(id), false, String(id));
  assert.equal(harness('codex'), HARNESSES.codex);
  assert.equal(harness(undefined), HARNESSES.claude);
  assert.equal(harness('foo'), HARNESSES.claude);
  assert.equal(metering('codex'), 'tokens');
  assert.equal(metering('claude'), 'dollars');
  assert.equal(metering(undefined), 'dollars');
});

test('plan-check reads its defaults and the dollar allowance from the registry', () => {
  assert.equal(DEFAULT_MODEL, HARNESSES.claude.default_model);
  assert.equal(DEFAULT_CODEX_MODEL, HARNESSES.codex.default_model);
  const limits = { budget_usd_per_agent: 25 };
  assert.equal(agentAllowance({ engine: { provider: 'codex' }, limits }), 0);
  assert.equal(agentAllowance({ engine: { provider: 'claude' }, limits }), 25);
  assert.equal(agentAllowance({ limits }), 25, 'a snapshot without an engine reserves dollars');
});

test('the run-log provider fields validate against the registry keys: an unknown provider is still refused', () => {
  const usage = { input: 1, cache_creation: 0, cache_read: 0, output: 1 };
  const launched = { ts: '2026-10-21T17:00:00Z', event: 'agent-launched', session_id: 's', unit: 1, pid: 1, model: 'm', budget_usd: null };
  const used = { ts: '2026-10-21T17:00:00Z', event: 'agent-usage', session_id: 's', unit: 1, usage, cost_usd: null };
  for (const id of HARNESS_IDS) {
    assert.deepEqual(validateEvent({ ...launched, provider: id }), [], id);
    assert.deepEqual(validateEvent({ ...used, provider: id }), [], id);
  }
  assert.deepEqual(validateEvent(launched), [], 'provider is optional on agent-launched');
  const ids = HARNESS_IDS.join(' or ');
  for (const bad of ['foo', 'Claude', '', null, 1]) {
    assert.deepEqual(validateEvent({ ...launched, provider: bad }), [`provider: must be a harness id (${ids})`], JSON.stringify(bad));
    assert.deepEqual(validateEvent({ ...used, provider: bad }), [`provider: must be a harness id (${ids})`], JSON.stringify(bad));
  }
  assert.ok(validateEvent({ ...used, provider: undefined }).some(e => e.startsWith('provider:')), 'provider is required on agent-usage');
});

test('the resume field agrees with the question transport: only a resumable harness reaches the transcript check', async () => {
  for (const id of HARNESS_IDS) {
    const answer = await resume({ engine: { provider: id, model: HARNESSES[id].default_model }, session: { id: 's', transcript: null }, forkId: 'f', prompt: 'p', budgetUsd: 1, timeoutMs: 1000 },
      { execute: () => { throw new Error('no fork may start'); }, stopGuard: () => {} });
    assert.equal(answer.outcome, HARNESSES[id].resume ? 'no-transcript' : 'unavailable', id);
  }
});

test('the codex literal is gone from the metering, plan-limit and headroom sites (the task\'s negative grep)', () => {
  for (const file of ['ops/plan-limits.mjs', 'chain/headroom.mjs']) {
    const source = readFileSync(join(root, file), 'utf8');
    assert.doesNotMatch(source, /[!=]== ?'codex'/, file);
    assert.doesNotMatch(source, /[!=]== ?"codex"/, file);
    assert.match(source, /from ['"]\.\.?\/(?:chain\/)?harnesses\.mjs['"]/, `${file} imports the registry`);
  }
});

// The model rows (EN-MVHRENGU7JFE): the allow-list beyond each harness's model_pattern, each naming its harness and
// the provider id its launch selects, or null where the harness selects none.
import { readdirSync, existsSync } from 'node:fs';
import { MODELS, acceptsModel, modelRow, modelProviders, engineMetering } from '../chain/harnesses.mjs';
import { splitPlan } from '../chain/plan-check.mjs';
import { parse as parseYaml } from 'yaml';

test('the model rows: one frozen row per shipped model id, naming a registry harness and a provider id or null', () => {
  assert.ok(Object.isFrozen(MODELS) && MODELS.every(Object.isFrozen));
  assert.ok(MODELS.length >= 1);
  for (const row of MODELS) {
    assert.deepEqual(Object.keys(row).sort(), ['harness', 'id', 'provider'], row.id);
    assert.ok(typeof row.id === 'string' && row.id, 'a model id');
    assert.ok(isHarness(row.harness), `${row.id}: harness ${row.harness}`);
    assert.ok(row.provider === null || (typeof row.provider === 'string' && /^[A-Za-z0-9_-]+$/.test(row.provider)), `${row.id}: provider ${row.provider}`);
  }
  // A row is (harness, id): one slug may be served by two harnesses (Beam through Codex and through Mirror), never twice by one.
  assert.equal(new Set(MODELS.map(r => `${r.harness} ${r.id}`)).size, MODELS.length, 'model rows are unique per harness');
  for (const row of MODELS) assert.ok(acceptsModel(row.harness, row.id), `${row.id} is accepted by ${row.harness}`);
});

test('the default models and every engine model of a plan on this repository are on the rows', () => {
  const ids = new Set(MODELS.map(r => r.id));
  assert.ok(ids.has(DEFAULT_MODEL), DEFAULT_MODEL);
  assert.ok(ids.has(DEFAULT_CODEX_MODEL), DEFAULT_CODEX_MODEL);
  const batches = join(root, 'batches');
  if (!existsSync(batches)) return;
  for (const dir of readdirSync(batches)) {
    const file = join(batches, dir, 'PLAN.md');
    if (!existsSync(file)) continue;
    const engine = parseYaml(splitPlan(readFileSync(file, 'utf8'))?.frontMatter ?? '')?.engine;
    if (typeof engine?.model !== 'string') continue;
    assert.ok(ids.has(engine.model), `${file}: ${engine.model}`);
    assert.equal(modelRow(engine.model).harness, engine.provider ?? DEFAULT_HARNESS, `${file}: harness`);
  }
});

test('a Claude row selects no provider; the Codex default model names Codex\'s own provider id', () => {
  assert.deepEqual(modelRow(DEFAULT_MODEL), { id: DEFAULT_MODEL, harness: 'claude', provider: null });
  assert.deepEqual(modelRow(DEFAULT_CODEX_MODEL), { id: DEFAULT_CODEX_MODEL, harness: 'codex', provider: 'openai' });
  assert.equal(modelRow('no-such-model'), null);
  assert.deepEqual(modelProviders('claude'), []);
  assert.deepEqual(modelProviders('codex'), ['openai', 'openrouter']);
  // The open-weight trial's candidate (CH-MVHREO6SD9QN): OpenRouter's slug, with one "/", on a Codex row. A lookup
  // without a harness still finds that row first, with the Mirror row of the same slug beside it (EN-MVOJ0ATHSDVY).
  assert.deepEqual(modelRow('reflection/beam-1.0-501b-a23b'), { id: 'reflection/beam-1.0-501b-a23b', harness: 'codex', provider: 'openrouter' });
  assert.deepEqual(modelRow('reflection/beam-1.0-501b-a23b', MODELS, 'codex'), { id: 'reflection/beam-1.0-501b-a23b', harness: 'codex', provider: 'openrouter' });
  assert.ok(acceptsModel('codex', 'reflection/beam-1.0-501b-a23b') && !acceptsModel('claude', 'reflection/beam-1.0-501b-a23b'));
});

test('Reflection Beam resolves only on Mirror while both OpenRouter Beam rows keep their identities', () => {
  const model = 'Beam-1.0-501B-A23B', slug = 'reflection/beam-1.0-501b-a23b';
  assert.deepEqual(modelRow(model, MODELS, 'mirror'), { id: model, harness: 'mirror', provider: 'reflection' });
  assert.equal(modelRow(model, MODELS, 'codex'), null);
  assert.ok(acceptsModel('mirror', model));
  assert.ok(!acceptsModel('codex', model) && !acceptsModel('claude', model));
  for (const harness of ['codex', 'mirror']) assert.deepEqual(modelRow(slug, MODELS, harness), { id: slug, harness, provider: 'openrouter' });
  assert.equal(modelRow(slug).harness, 'codex');
});

test('acceptsModel: the harness pattern or a row of that harness; a Claude id never passes under codex', () => {
  assert.ok(acceptsModel('codex', 'gpt-fixture'), 'the pattern still accepts a shipped-prefix id');
  assert.ok(acceptsModel('codex', DEFAULT_CODEX_MODEL));
  assert.ok(!acceptsModel('codex', 'claude-opus-5-5'));
  assert.ok(!acceptsModel('codex', DEFAULT_MODEL), 'a Claude row is not a Codex row');
  assert.ok(!acceptsModel('claude', DEFAULT_CODEX_MODEL));
  assert.ok(acceptsModel('claude', 'claude-fable-5-1'), 'the Claude pattern is unchanged');
  const rows = [{ id: 'beam-fixture', harness: 'codex', provider: 'openweight' }];
  assert.ok(acceptsModel('codex', 'beam-fixture', rows), 'a row widens the pattern');
  assert.ok(!acceptsModel('claude', 'beam-fixture', rows), 'only for its own harness');
  assert.ok(!acceptsModel('codex', 'claude-opus-5-5', rows));
});

test('engineMetering: a named model_provider is metered at the provider, in dollars Orbit cannot see', () => {
  assert.equal(engineMetering({ provider: 'codex' }), 'tokens');
  assert.equal(engineMetering({ provider: 'claude' }), 'dollars');
  assert.equal(engineMetering(undefined), 'dollars');
  assert.equal(engineMetering({ provider: 'codex', model_provider: 'openweight' }), 'metered-dollars');
  assert.equal(engineMetering({ provider: 'codex', model_provider: null }), 'tokens');
});

test('antigravity harness row describes agy', () => {
  const row = HARNESSES.antigravity;
  assert.equal(row.title, 'Antigravity');
  assert.equal(row.metering, 'metered-dollars');
  assert.equal(row.guards, 'githooks-only');
  assert.equal(row.sandbox, null);
  assert.equal(row.headroom, null);
  assert.equal(row.resume, false);
  assert.equal(row.child_limits, null);
  assert.equal(row.batch, true);
  assert.deepEqual([...row.effort_values], ['low', 'medium', 'high', 'xhigh', 'max'], 'the native agy --effort values');
  for (const id of ['claude', 'codex', 'mirror']) assert.equal(HARNESSES[id].batch, true, `${id} has a BATCH unit`);
  // Every model enters by a pinned row: the pattern matches nothing, so a slug Google is retiring cannot slip in.
  const slugs = ['gemini-4-hydrogen-low', 'gemini-4-hydrogen-xhigh', 'gemini-4-carbon-medium', 'gemini-4-carbon-high', 'gemini-4-neon-high', 'gemini-4-neon-xhigh'];
  assert.deepEqual(MODELS.filter(m => m.harness === 'antigravity').map(m => [m.id, m.provider]), slugs.map(id => [id, 'google']));
  for (const id of slugs) {
    assert.ok(acceptsModel('antigravity', id), id);
    assert.deepEqual(modelRow(id), { id, harness: 'antigravity', provider: 'google' });
    assert.match(claudeOnlySeatProblem(id), /Antigravity model/, 'a Claude-only seat refuses the slug before launch');
    for (const other of ['claude', 'codex', 'mirror']) assert.equal(acceptsModel(other, id), false, `${other} never takes ${id}`);
  }
  for (const id of ['gemini-4-argon-high', 'gemini-3.8-flash-medium', 'gemini-4-neon', 'gpt-6.1-sol']) assert.equal(acceptsModel('antigravity', id), false, id);
  assert.equal(row.default_model, 'gemini-4-carbon-medium');
  assert.ok(acceptsModel('antigravity', row.default_model));
  // Run-log provider fields accept the id once the row exists.
  assert.equal(isHarness('antigravity'), true);
  assert.equal(metering('antigravity'), 'metered-dollars');
});

// EN-MX4KRPJM16HU: Claude Sonnet 5.5, Codex's gpt-6.2-astra and Gemini 4 Carbon at high effort each have a row on their
// own harness, and every other harness refuses them. A neighbouring id with no row stays out.
test('the sonnet 5.5, gpt-6.2-astra and carbon-high rows are accepted by their own harness only', () => {
  const rows = { 'claude-sonnet-5-5[1m]': ['claude', null], 'gpt-6.2-astra': ['codex', 'openai'], 'gemini-4-carbon-high': ['antigravity', 'google'] };
  for (const [id, [harnessId, provider]] of Object.entries(rows)) {
    assert.deepEqual(modelRow(id), { id, harness: harnessId, provider }, id);
    assert.equal(acceptsModel(harnessId, id), true, `${harnessId} takes ${id}`);
    for (const other of HARNESS_IDS.filter(h => h !== harnessId)) assert.equal(acceptsModel(other, id), false, `${other} never takes ${id}`);
  }
  assert.equal(claudeOnlySeatProblem('claude-sonnet-5-5[1m]'), null, 'a Claude-only seat takes Sonnet');
  assert.match(claudeOnlySeatProblem('gpt-6.2-astra'), /Codex model/);
  assert.match(claudeOnlySeatProblem('gemini-4-carbon-high'), /Antigravity model/);
  for (const id of ['gemini-4-carbon-low', 'gemini-4-carbon-xhigh']) assert.equal(acceptsModel('antigravity', id), false, `${id} has no row`);
});
