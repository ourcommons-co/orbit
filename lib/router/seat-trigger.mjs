// seat-trigger.mjs: local PR-polling trigger for the independent review seat (docs/ROUTER.md, "Independent seat").
// Discovers open pull requests from GitHub via `gh pr list` (read-only), covering PRs opened from Claude, Codex,
// Mirror and Antigravity sessions alike without harness hooks or provider credentials in CI.
// Off unless the main checkout's .orbit/config.json sets `router.seat.enabled: true`; its off state reads no GitHub
// API, creates no store directory and starts nothing.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { mainCheckout, readConfig, routerSeatConfig } from '../../plugin/lib/config.mjs';
import { acquireHeldLock } from '../../plugin/lib/state.mjs';
import { privateSeatDir, readSeatRecord, redactSeatResult, runSeat, seatDir, seatText } from './seat.mjs';

const SHA40 = /^[0-9a-f]{40}$/i;
const lastLine = (s) => String(s ?? '').trim().split('\n').filter(Boolean).pop() ?? '';

/** Resolve `router.seat` settings from the main checkout's config; fails closed (enabled: false) when absent. */
export function seatSettings(main) {
  const config = readConfig(main);
  if (!config) return routerSeatConfig(null);
  return routerSeatConfig(config.router?.seat);
}

/** List open pull requests through `gh pr list`. Deliberately omits title, body, comments, and commits. */
export function listOpenPullRequests(main, { env = process.env, execute = spawnSync } = {}) {
  const r = execute('gh', ['pr', 'list', '--state', 'open', '--limit', '100', '--json', 'number,headRefOid,baseRefName,headRefName,url,isDraft'], {
    cwd: main, env, encoding: 'utf8', timeout: 30_000, maxBuffer: 2 * 1024 * 1024,
  });
  if (r.error || r.status !== 0) {
    return { ok: false, detail: `gh pr list failed: ${r.error ? r.error.message : lastLine(r.stderr) || `exit ${r.status}`}`, prs: [] };
  }
  let rows;
  try { rows = JSON.parse(r.stdout || '[]'); } catch (e) {
    return { ok: false, detail: `gh pr list returned invalid JSON (${e.message})`, prs: [] };
  }
  if (!Array.isArray(rows)) {
    return { ok: false, detail: 'gh pr list did not return an array', prs: [] };
  }
  const prs = [];
  for (const row of rows) {
    if (!Number.isSafeInteger(row?.number) || row.number <= 0) continue;
    const headSha = typeof row.headRefOid === 'string' && SHA40.test(row.headRefOid) ? row.headRefOid.toLowerCase() : null;
    prs.push({
      number: row.number,
      headSha,
      baseRef: typeof row.baseRefName === 'string' ? row.baseRefName : null,
      headRef: typeof row.headRefName === 'string' ? row.headRefName : null,
      url: typeof row.url === 'string' ? row.url : null,
      isDraft: row.isDraft === true,
    });
  }
  return { ok: true, prs };
}

/**
 * Pure poll planner: partition open PRs into candidates to review, skipped PRs (draft or already recorded),
 * and record-read errors.
 */
export function planSeatPoll(openPrs, { hasRecord }) {
  const candidates = [], skipped = [], errors = [];
  for (const pr of openPrs) {
    if (pr.isDraft) {
      skipped.push({ pr: pr.number, head_sha: pr.headSha, reason: 'draft' });
      continue;
    }
    if (pr.headSha) {
      try {
        if (hasRecord(pr.number, pr.headSha)) {
          skipped.push({ pr: pr.number, head_sha: pr.headSha, reason: 'already-recorded' });
          continue;
        }
      } catch (e) {
        errors.push({ pr: pr.number, head_sha: pr.headSha, code: 'record-unreadable', detail: e.message });
        continue;
      }
    }
    candidates.push(pr);
  }
  return { candidates, skipped, errors };
}

/** Run one bounded pool of async tasks with at most `concurrency` in flight at once. */
async function runBounded(items, concurrency, fn) {
  const limit = Math.max(1, concurrency);
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Execute one poll tick for the project holding `cwd`.
 * Off unless `router.seat.enabled` is true in the main checkout's .orbit/config.json.
 */
export async function pollSeat(cwd = process.cwd(), {
  env = process.env,
  now = Date.now(),
  executeGh = spawnSync,
  runSeatFn = runSeat,
  useLoadSlot = null,
  platform = process.platform,
} = {}) {
  const main = mainCheckout(cwd);
  if (!main) throw new Error(`${cwd} is not in a Git repository`);
  if (!readConfig(main)) throw new Error(`${main} has not adopted Orbit (no .orbit/config.json)`);
  const cfg = seatSettings(main);
  if (!cfg.enabled) {
    return { enabled: false, started: [], skipped: [], errors: [] };
  }

  const listed = listOpenPullRequests(main, { env, execute: executeGh });
  if (!listed.ok) {
    return { enabled: true, started: [], skipped: [], errors: [{ code: 'gh-failed', detail: listed.detail }] };
  }

  const plan = planSeatPoll(listed.prs, {
    hasRecord: (pr, headSha) => readSeatRecord(main, pr, headSha) !== null,
  });

  const started = [];
  const errors = [...plan.errors];
  const effectiveLoadSlot = useLoadSlot !== null ? Boolean(useLoadSlot) : cfg.useLoadSlot;

  await runBounded(plan.candidates, cfg.maxConcurrent, async (pr) => {
    try {
      const res = await runSeatFn(pr.number, {
        cwd: main,
        env,
        now,
        useLoadSlot: effectiveLoadSlot,
        platform,
        executeGh,
      });
      started.push(redactSeatResult(res.record, { file: res.file, cached: res.cached }));
    } catch (e) {
      errors.push({ pr: pr.number, head_sha: pr.headSha, code: 'seat-run-error', detail: e.message });
    }
  });

  return { enabled: true, started, skipped: plan.skipped, errors };
}

/**
 * Watch open PRs for the project holding `cwd`, polling every `intervalSeconds` until `once`, `STOP`, or signal.
 * Off unless `router.seat.enabled` is true in the main checkout's .orbit/config.json.
 */
export async function watchSeat(cwd = process.cwd(), {
  env = process.env,
  intervalSeconds = null,
  once = false,
  signal = null,
  onTick = null,
  executeGh = spawnSync,
  runSeatFn = runSeat,
  useLoadSlot = null,
  platform = process.platform,
} = {}) {
  const main = mainCheckout(cwd);
  if (!main) throw new Error(`${cwd} is not in a Git repository`);
  if (!readConfig(main)) throw new Error(`${main} has not adopted Orbit (no .orbit/config.json)`);
  const cfg = seatSettings(main);
  if (!cfg.enabled) {
    return { enabled: false, ticks: 0, last: null };
  }

  const envSeconds = env.ORBIT_SEAT_POLL_SECONDS !== undefined ? Number(env.ORBIT_SEAT_POLL_SECONDS) : null;
  const seconds = Number.isFinite(intervalSeconds) && intervalSeconds > 0
    ? intervalSeconds
    : Number.isFinite(envSeconds) && envSeconds > 0 ? envSeconds : cfg.pollSeconds;
  const stopFile = join(seatDir(main), 'STOP');
  const lockDir = join(privateSeatDir(main), '.watcher.lock');
  const release = acquireHeldLock(lockDir, { waitMs: 0, maxHoldMs: Math.max(120_000, seconds * 2000) });

  let ticks = 0, last = null;
  try {
    for (;;) {
      if (signal?.aborted || existsSync(stopFile)) break;
      last = await pollSeat(main, { env, now: Date.now(), executeGh, runSeatFn, useLoadSlot, platform });
      ticks++;
      if (onTick) onTick(last, ticks);
      if (once || signal?.aborted || existsSync(stopFile)) break;
      try { await sleep(Math.round(seconds * 1000), undefined, { signal: signal ?? undefined }); }
      catch (e) { if (e.name === 'AbortError') break; throw e; }
    }
  } finally {
    release();
  }
  return { enabled: true, ticks, last };
}

/** Redacted plain-text summary for `orbit router seat poll` and `watch`. */
export function pollText(result) {
  if (!result.enabled) {
    return 'seat poll: disabled (set router.seat.enabled to true in .orbit/config.json to enable)\n';
  }
  const lines = [`seat poll: started ${result.started.length}, skipped ${result.skipped.length}, errors ${result.errors.length}`];
  for (const s of result.started) lines.push(`  ${seatText(s).trimEnd()}`);
  for (const e of result.errors) lines.push(`  error${e.pr ? ` pr #${e.pr}` : ''}: ${e.code}: ${e.detail}`);
  return `${lines.join('\n')}\n`;
}
