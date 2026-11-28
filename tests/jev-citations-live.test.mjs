// The committed live citation run is evidence, never an instruction to spend again. Verify it offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildRegister, comparable, evaluateFixtures, requestBytes } from '../experiments/jev/citations.mjs';
import { loadCorpus, sha256 } from '../experiments/jev/corpus.mjs';
import { CITATION_RUBRIC } from '../experiments/jev/citation-rubric.mjs';
import { createJevClient, loadReplay, priceFor } from '../experiments/jev/typesafe.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = join(import.meta.dirname, '..');
const FILE = join(ROOT, 'experiments/jev/results/citations-live.json');
const json = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const bundle = () => JSON.parse(readFileSync(FILE, 'utf8'));

test('the live citation bundle replays with no credential and a transport that aborts on any call', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-citation-replay-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const preload = join(home, 'offline.mjs');
  writeFileSync(preload, 'globalThis.fetch = () => process.exit(90);\n');
  const env = hermeticEnv({ HOME: home });
  delete env.TYPESAFE_API_KEY;
  delete env.NODE_OPTIONS;
  const r = spawnExited(process.execPath, ['--import', preload, 'experiments/jev/cli.mjs', 'citations', '--replay', FILE, '--json'], { cwd: ROOT, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).replay, { reproduced: true, cases: 80, records: 74 });
});

test('live decisions and reported metrics recompute from frozen fixtures and recorded answers', async () => {
  const b = bundle();
  const fixtures = json('tests/fixtures/jev/citations.json');
  const contract = json('experiments/jev/citations-evaluation.json');
  const register = buildRegister(loadCorpus(join(ROOT, 'tests/fixtures/jev')), fixtures.unavailable_sources);
  const client = createJevClient({ mode: 'replay', replay: loadReplay(FILE), rubric: CITATION_RUBRIC,
    transport: () => assert.fail('replay cannot call a provider') });
  const again = await evaluateFixtures({ fixtures, register, client, policy: contract.thresholds, price: priceFor(json('experiments/jev/prices.json')) });
  assert.deepEqual(comparable(again.cases), comparable(b.cases));
  assert.deepEqual(again.thresholds, b.thresholds);
  for (const split of ['development', 'held-out']) {
    // An invalid live body has no record; replay preserves uncertainty but reports replay-miss.
    const expected = structuredClone(b.metrics[split]);
    if (split === 'development') {
      assert.deepEqual(expected.jev.uncertain_reasons, { 'invalid-probability': 1 });
      expected.jev.uncertain_reasons = { 'replay-miss': 1 };
    }
    assert.deepEqual(again.metrics[split], expected);
  }
  assert.equal(b.run.contract_sha256, sha256(readFileSync(join(ROOT, 'experiments/jev/citations-evaluation.json'))));
  assert.equal(b.run.fixtures_sha256, sha256(readFileSync(join(ROOT, 'tests/fixtures/jev/citations.json'))));
  assert.equal(b.run.rubric_sha256, CITATION_RUBRIC.sha256);
});

test('the live ledger counts every attempt, reserves invalid usage, records the development freeze, and is sanitized', () => {
  const b = bundle(), u = b.run.usage;
  assert.equal(b.run.jev, 'live');
  assert.equal(b.provenance, 'recorded');
  assert.deepEqual(u.statuses, { 200: 75 });
  assert.equal(u.requests_attempted, 75);
  assert.equal(u.retries, 0);
  assert.equal(b.records.length, u.requests_succeeded);
  assert.equal(b.records.length, b.cases.filter((c) => c.jev.status === 'ok').length);
  assert.equal(u.usage_unmeasured_requests, 1);
  assert.equal(u.requests_attempted, b.records.length + u.usage_unmeasured_requests);
  assert.equal(u.input_tokens_measured, b.records.reduce((n, r) => n + r.response.usage.input_tokens, 0));
  assert.equal(u.output_tokens_measured, b.records.reduce((n, r) => n + r.response.usage.output_tokens, 0));
  const f = json('tests/fixtures/jev/citations.json');
  const register = buildRegister(loadCorpus(join(ROOT, 'tests/fixtures/jev')), f.unavailable_sources);
  const invalid = b.cases.filter((c) => c.jev.status === 'unavailable');
  const reserved = invalid.reduce((n, c) => n + requestBytes(register, f.claims.find((claim) => claim.id === c.id)), 0);
  assert.equal(reserved, 4103);
  assert.equal(u.budget.tokens, u.input_tokens_measured + reserved);
  assert.ok(Math.abs(u.budget.usd - u.budget.tokens * b.run.price.input_usd_per_mtok / 1e6) < 1e-12);
  assert.deepEqual(u.budget.ceilings, { requests: 160, input_tokens: 500000, usd: 0.1 });
  assert.ok(u.budget.requests <= u.budget.ceilings.requests && u.budget.requests <= b.run.budget.requests);
  assert.ok(u.budget.usd <= u.budget.ceilings.usd && u.budget.usd <= b.run.budget.usd);
  assert.equal(b.run.freeze.before_held_out, true);
  assert.equal(b.run.freeze.requests_attempted, 27);
  assert.equal(b.run.freeze.records, 26);
  assert.deepEqual(b.run.freeze.thresholds, b.thresholds);
  const developmentHashes = new Set(b.cases.filter((c) => c.expected.split === 'development').map((c) => c.claim_sha256));
  assert.ok(b.records.slice(0, 26).every((r) => developmentHashes.has(r.query_sha256)));
  assert.ok(b.records.slice(26).every((r) => !developmentHashes.has(r.query_sha256)));
  assert.doesNotMatch(readFileSync(FILE, 'utf8'), /TYPESAFE_API_KEY|Bearer |authorization|\/(?:Users|home)\//i);
  for (const c of b.cases) assert.ok(!('claim' in c) && !('text' in c.source));
  for (const r of b.records) assert.deepEqual(Object.keys(r.response).sort(), ['answers', 'model', 'usage']);
});
