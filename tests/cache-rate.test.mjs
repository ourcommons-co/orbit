// The prompt-cache hit rate (lib/cache-rate.mjs, EN-MXIY5YEFPUF5): cache reads over all input tokens, pooled per harness,
// shown in the drain report and the health scorecard, which warns when Claude's rate falls below 90%.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cacheByHarness, cacheHitRate, cacheText, cacheWarning } from '../lib/cache-rate.mjs';
import { cacheOf, reportText } from '../ops/drain.mjs';
import { computeHealthScorecard } from '../ops/health_scorecard.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

test('cacheHitRate is cache reads over fresh input, cache writes and cache reads', () => {
  assert.deepEqual(cacheHitRate({ input: 10, cache_creation: 90, cache_read: 900, output: 5 }), { reads: 900, input: 1000, rate: 0.9 });
  assert.equal(cacheHitRate({ output: 4 }).rate, null);
  assert.equal(cacheHitRate(null).rate, null);
});

test('cacheByHarness pools by tokens per harness and skips attempts without usage', () => {
  const pool = cacheByHarness([
    { harness: 'claude', usage: { input: 0, cache_creation: 20, cache_read: 980 } },
    { harness: 'claude', usage: { input: 0, cache_creation: 80, cache_read: 920 } },
    { harness: 'codex', usage: { input: 50, cache_read: 950 } },
    { harness: 'codex', usage: null },
  ]);
  assert.deepEqual(pool.claude, { attempts: 2, reads: 1900, input: 2000, rate: 0.95 });
  assert.deepEqual(pool.codex, { attempts: 1, reads: 950, input: 1000, rate: 0.95 });
  assert.equal(cacheText(pool), 'claude 95.0% (2 attempts); codex 95.0% (1 attempt)');
  assert.equal(cacheText({}), null);
});

test('cacheWarning: Claude below 90% over at least three attempts, never Codex, never on too few attempts', () => {
  const low = (attempts) => ({ claude: { attempts, reads: 85, input: 100, rate: 0.85 } });
  assert.match(cacheWarning(low(3)), /Claude prompt-cache hit rate 85\.0% over 3 attempts is below 90%/);
  assert.equal(cacheWarning(low(2)), null);
  assert.equal(cacheWarning({ codex: { attempts: 9, reads: 5, input: 10, rate: 0.5 } }), null);
  assert.equal(cacheWarning({ claude: { attempts: 5, reads: 95, input: 100, rate: 0.95 } }), null);
});

function runDir(root, name, usage) {
  const dir = join(root, 'dispatch', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'evidence.json'), JSON.stringify({ usage }));
  return dir;
}

test("the drain report's cache line comes from the attempts' evidence", (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'cache-drain-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const attempts = [
    { provider: 'claude', run_dir: runDir(root, 'r1', { cache_creation: 10, cache_read: 990 }) },
    { provider: 'codex', run_dir: runDir(root, 'r2', { input: 100, cache_read: 900 }) },
    { provider: 'claude', run_dir: null },
  ];
  const cache = cacheOf(attempts);
  assert.equal(cache.claude.rate, 0.99);
  assert.equal(cache.codex.rate, 0.9);
  const r = { drain: 'en-x', initiative: { id: 'EN-X', title: 't' }, live: false, complete: true, ended_by: 'complete', counts: { members: 0, folded_in: 0 },
    spend_usd: 0, grant: 'g', grant_sha256: 's', cache, landed: [], blocked: [], failed: [], pending: [], found: [], limit_warnings: [], holds: [] };
  assert.match(reportText(r), /Prompt cache hit rate: claude 99\.0% \(1 attempt\); codex 90\.0% \(1 attempt\)\./);
  assert.doesNotMatch(reportText({ ...r, cache: {} }), /Prompt cache hit rate/);
});

test('the health scorecard carries the rate per harness and warns on a low Claude rate', (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'cache-scorecard-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const stateDir = join(dir, 'state'), drain = join(stateDir, 'drain', 'en-cache000001');
  mkdirSync(drain, { recursive: true });
  mkdirSync(join(dir, 'home'), { recursive: true });
  writeFileSync(join(drain, 'drain.json'), JSON.stringify({ last_tick: '2026-12-11T10:00:00Z' }));
  const rows = [1, 2, 3].map((i) => ({ task: `T-${i}`, provider: 'claude', ended: '2026-12-11T09:00:00Z', run_dir: runDir(stateDir, `c${i}`, { cache_creation: 300, cache_read: 700 }) }));
  rows.push({ task: 'T-OLD', provider: 'claude', ended: '2026-11-01T09:00:00Z', run_dir: runDir(stateDir, 'old', { cache_read: 1000 }) });
  writeFileSync(join(drain, 'attempts.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const card = computeHealthScorecard({ main: dir, env: { ...withoutOrbitEnv(), HOME: join(dir, 'home') }, now: Date.parse('2026-12-11T12:00:00Z'), stateDir });
  assert.deepEqual(card.drain.cache_hit_rate.claude, { attempts: 3, reads: 2100, input: 3000, rate: 0.7 }, 'the attempt outside the 7-day window is left out');
  assert.match(card.drain.cache_warning, /below 90%/);
  assert.equal(card.drain.status, 'warn');
});
