#!/usr/bin/env node
// drain_integration_review.mjs: post-drain integration red team (T-MXAAXWB8D8ES, docs/DRAIN.md "After the end").
// After a drain ends with any ended_by other than `signal`, when `router.seat.enabled` is true in the main checkout's
// .orbit/config.json and two or more members were landed by this drain, starts one detached cross-provider integration
// review over the combined change from the base at the drain's first start to the base now, restricted to the landed
// members' merge commits, on a provider other than the majority of those members' authors.
//
// Report-only (holds nothing) and visible to the PM: writes <state>/drain/<id>/integration-review.json and .md,
// records `unavailable` with its reason when it cannot run, and returns the first record when asked again for the
// same range.
//
//   node ops/drain_integration_review.mjs --drain <id> [--dir <drain-dir>] [--initiative <EN-id>] [--ended-by <reason>]
//     [--base <sha>] [--head <sha>] [--reviewer <harness>] [--no-load-slot] [--json]
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isHarness } from '../chain/harnesses.mjs';
import { isMain } from '../lib/is-main.mjs';
import {
  detectAuthorAndCost,
  integrationReviewText,
  readIntegrationRecord,
  runSeatRange,
} from '../lib/router/seat.mjs';
import { loadProject, mainCheckout, readConfig, routerSeatConfig } from '../plugin/lib/config.mjs';

export const INTEGRATION_REVIEW_FILE = 'integration-review.json';
export const INTEGRATION_REVIEW_MD_FILE = 'integration-review.md';
export const INTEGRATION_REVIEW_LOG_FILE = 'integration-review.log';

const SHA40 = /^[0-9a-f]{40}$/i;
const USAGE = 'usage: node ops/drain_integration_review.mjs --drain <id> [--dir <drain-dir>] [--initiative <EN-id>] [--ended-by <reason>] [--base <sha>] [--head <sha>] [--reviewer <harness>] [--no-load-slot] [--json]';

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const readLines = (file) => {
  try {
    return readFileSync(file, 'utf8').split('\n').flatMap((l) => {
      try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; }
    });
  } catch { return []; }
};
const stateRoot = (main, env = process.env) => (env.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(main, '.orbit'));

/** Resolve the current base commit SHA from the main checkout (preferring origin/<base>, else <base>, else HEAD). */
export function readBaseSha(main, base = 'main', env = process.env) {
  const candidates = [base ? `origin/${base}` : null, base || null, 'HEAD'].filter(Boolean);
  for (const ref of candidates) {
    const r = spawnSync('git', ['-C', main, 'rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`], {
      encoding: 'utf8', env, timeout: 10_000,
    });
    if (r.status === 0) {
      const sha = r.stdout.trim().toLowerCase();
      if (SHA40.test(sha)) return sha;
    }
  }
  return null;
}

/**
 * Distinct members landed by this drain (excluding tasks already DONE before the drain launched them).
 * Reads `attempts` (either an array or a store with `.rows()`) and falls back to `report.landed` with `attempts > 0`.
 */
export function landedMembersByDrain({ attempts = null, report = null } = {}) {
  const rows = typeof attempts?.rows === 'function' ? attempts.rows() : Array.isArray(attempts) ? attempts : [];
  const byTask = new Map();
  for (const row of rows) {
    if (row?.outcome !== 'landed' || !row.task) continue;
    byTask.set(String(row.task).toUpperCase(), {
      task: String(row.task).toUpperCase(),
      branch: row.branch ?? null,
      provider: row.provider ?? null,
      run: row.run ?? null,
      run_dir: row.run_dir ?? null,
      attempt: row.attempt ?? null,
    });
  }
  if (!byTask.size && Array.isArray(report?.landed)) {
    for (const item of report.landed) {
      if (!(item?.attempts > 0) || !item.id) continue;
      const lastEv = Array.isArray(item.evidence) ? item.evidence.at(-1) : null;
      byTask.set(String(item.id).toUpperCase(), {
        task: String(item.id).toUpperCase(),
        branch: null,
        provider: lastEv?.provider ?? null,
        run: lastEv?.run ?? null,
        run_dir: lastEv?.run_dir ?? null,
        attempt: lastEv?.attempt ?? item.attempts,
      });
    }
  }
  return [...byTask.values()];
}

/**
 * Pure trigger judgement for post-drain integration review:
 * starts only when `endedBy !== 'signal'`, the independent seat is enabled, and 2+ members were landed by this drain.
 */
export function planIntegrationReviewTrigger({ endedBy, seatEnabled, landedCount }) {
  if (endedBy === 'signal') return { start: false, reason: 'signal' };
  if (seatEnabled !== true) return { start: false, reason: 'seat-disabled' };
  if (!Number.isInteger(landedCount) || landedCount < 2) return { start: false, reason: 'fewer-than-two-landed' };
  return { start: true, reason: 'eligible' };
}

/**
 * At a drain's end, start one detached integration review when the trigger rules hold.
 * Returns whether it started. The spawn is injectable (tests/fixtures/drain/drain-recording-spawn.mjs).
 */
export function integrationReviewAfterDrain(main, {
  drain,
  initiative = null,
  reason,
  dir,
  base = 'main',
  meta = null,
  attempts = null,
  report = null,
  env = process.env,
} = {}, { spawn: start = spawn } = {}) {
  let seatEnabled = false;
  try { seatEnabled = routerSeatConfig(readConfig(main)?.router?.seat).enabled === true; } catch { seatEnabled = false; }
  const landed = landedMembersByDrain({ attempts, report });
  const plan = planIntegrationReviewTrigger({ endedBy: reason, seatEnabled, landedCount: landed.length });
  if (!plan.start) return false;

  const baseSha = meta?.base_sha ?? null;
  const headSha = meta?.ended_base_sha ?? readBaseSha(main, base, env);
  mkdirSync(dir, { recursive: true });
  const log = openSync(join(dir, INTEGRATION_REVIEW_LOG_FILE), 'a');
  try {
    appendFileSync(log, `${new Date().toISOString()} drain ${drain} ended (${reason}): starting integration review (${landed.length} landed member(s))\n`);
    const stripped = new Set(['ORBIT_SESSION_ROLE', 'ORBIT_ADMISSION_BY']);
    const childEnv = Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('CHAIN_') && !stripped.has(k)));
    const args = [
      fileURLToPath(new URL('./drain_integration_review.mjs', import.meta.url)),
      '--drain', drain,
      '--dir', dir,
      ...(initiative ? ['--initiative', initiative] : []),
      ...(reason ? ['--ended-by', reason] : []),
      ...(baseSha ? ['--base', baseSha] : []),
      ...(headSha ? ['--head', headSha] : []),
    ];
    const child = start(process.execPath, args, { cwd: main, env: childEnv, detached: true, stdio: ['ignore', log, log] });
    child.on?.('error', () => {});
    child.unref?.();
  } finally { closeSync(log); }
  return true;
}

/** Read-only GitHub metadata lookup for one landed member branch (tolerating gh failures gracefully). */
function readBranchPrMeta(main, branch, { env = process.env, executeGh = spawnSync } = {}) {
  if (!branch) return null;
  const r = executeGh('gh', [
    'pr', 'list', '--head', branch, '--state', 'all', '--limit', '5',
    '--json', 'number,url,state,mergedAt,mergeCommit,headRefOid',
  ], { cwd: main, env, encoding: 'utf8', timeout: 30_000, maxBuffer: 512 * 1024 });
  if (r.error || r.status !== 0) return null;
  let rows;
  try { rows = JSON.parse(r.stdout || '[]'); } catch { return null; }
  if (!Array.isArray(rows) || !rows.length) return null;
  const p = rows.find((x) => x?.state === 'MERGED') ?? rows[0];
  if (!p) return null;
  const mergeCommit = typeof p.mergeCommit?.oid === 'string' && SHA40.test(p.mergeCommit.oid)
    ? p.mergeCommit.oid.toLowerCase()
    : null;
  const headSha = typeof p.headRefOid === 'string' && SHA40.test(p.headRefOid)
    ? p.headRefOid.toLowerCase()
    : null;
  return {
    pr: Number.isSafeInteger(p.number) && p.number > 0 ? p.number : null,
    url: typeof p.url === 'string' ? p.url : null,
    merge_commit: mergeCommit,
    head_sha: headSha,
  };
}

/**
 * Gather landed members for one drain from attempts.jsonl, report.json, run evidence, local router records and
 * read-only `gh pr list` metadata.
 */
export function collectDrainMembers({ main, dir, env = process.env, executeGh = spawnSync } = {}) {
  const attempts = readLines(join(dir, 'attempts.jsonl'));
  const report = readJson(join(dir, 'report.json'));
  const landed = landedMembersByDrain({ attempts, report });
  const reportById = new Map((report?.landed ?? []).map((t) => [String(t.id).toUpperCase(), t]));
  const members = [];

  for (const item of landed) {
    const taskAttempts = attempts.filter((a) => String(a.task ?? '').toUpperCase() === item.task && ['live', 'ended', 'landed'].includes(a.outcome));
    let costSum = 0;
    let hasCost = false;
    for (const a of taskAttempts) {
      const c = a.run_dir ? readJson(join(a.run_dir, 'evidence.json'))?.cost_usd : null;
      if (typeof c === 'number' && Number.isFinite(c) && c > 0) { costSum += c; hasCost = true; }
    }
    const detected = detectAuthorAndCost(main, { tasks: [item.task], branch: item.branch, env });
    const author = isHarness(item.provider) ? item.provider : (isHarness(detected.harness) ? detected.harness : null);
    const costUsd = hasCost ? Number(costSum.toFixed(6)) : detected.unit_cost_usd;

    const reportEntry = reportById.get(item.task);
    const ghMeta = readBranchPrMeta(main, item.branch, { env, executeGh });
    const pr = ghMeta?.pr ?? (Number.isSafeInteger(reportEntry?.pr?.number) ? reportEntry.pr.number : null);
    const url = ghMeta?.url ?? (typeof reportEntry?.pr?.url === 'string' ? reportEntry.pr.url : null);
    members.push({
      task: item.task,
      pr,
      url,
      branch: item.branch ?? null,
      author,
      merge_commit: ghMeta?.merge_commit ?? null,
      head_sha: ghMeta?.head_sha ?? null,
      cost_usd: costUsd,
    });
  }
  return members;
}

/**
 * Read-only inspection of `<dir>/integration-review.json` for `orbit pm status`.
 * Distinguishes absent (`ENOENT`), valid record, and unreadable/corrupt file so `pm status` never crashes or silently
 * treats a corrupt record as clean.
 */
export function inspectIntegrationReview(dir) {
  const file = join(dir, INTEGRATION_REVIEW_FILE);
  const markdownFile = join(dir, INTEGRATION_REVIEW_MD_FILE);
  try {
    const record = readIntegrationRecord(file);
    if (!record) return { status: 'absent', file, markdownFile, record: null, error: null };
    return { status: 'valid', file, markdownFile, record, error: null };
  } catch (e) {
    return { status: 'unreadable', file, markdownFile, record: null, error: e.message };
  }
}

export async function main(argv, {
  cwd = process.cwd(),
  env = process.env,
  now = Date.now(),
  out = (s) => process.stdout.write(s),
  err = (s) => process.stderr.write(s),
  executeGh = spawnSync,
  runTurn = null,
} = {}) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      allowPositionals: false,
      options: {
        drain: { type: 'string' },
        dir: { type: 'string' },
        initiative: { type: 'string' },
        'ended-by': { type: 'string' },
        base: { type: 'string' },
        head: { type: 'string' },
        reviewer: { type: 'string' },
        'no-load-slot': { type: 'boolean' },
        json: { type: 'boolean' },
      },
    }));
  } catch (e) {
    err(`integration-review: ${e.message}\n${USAGE}\n`);
    return 2;
  }
  if (!values.drain && !values.dir) {
    err(`${USAGE}\n`);
    return 2;
  }
  const mainDir = mainCheckout(cwd);
  if (!mainDir) {
    err(`integration-review: ${cwd} is not in a Git repository\n`);
    return 2;
  }
  if (!readConfig(mainDir)) {
    err(`integration-review: ${mainDir} has not adopted Orbit (no .orbit/config.json)\n`);
    return 2;
  }
  const project = loadProject(mainDir, { fromMain: true });
  const drainId = String(values.drain || basename(resolve(cwd, values.dir))).toLowerCase();
  const dir = values.dir ? resolve(cwd, values.dir) : join(stateRoot(mainDir, env), 'drain', drainId);
  const meta = readJson(join(dir, 'drain.json'));
  const initiative = values.initiative || meta?.initiative || drainId.toUpperCase();
  const endedBy = values['ended-by'] || meta?.ended_by || null;
  const baseSha = values.base ?? meta?.base_sha ?? null;
  const headSha = values.head ?? meta?.ended_base_sha ?? readBaseSha(mainDir, project.base, env);

  try {
    const members = collectDrainMembers({ main: mainDir, dir, env, executeGh });
    const result = await runSeatRange({
      cwd: mainDir,
      env,
      now,
      baseSha,
      headSha,
      members,
      drainId,
      initiative,
      endedBy,
      outFile: join(dir, INTEGRATION_REVIEW_FILE),
      markdownFile: join(dir, INTEGRATION_REVIEW_MD_FILE),
      requestedReviewer: values.reviewer ?? null,
      useLoadSlot: values['no-load-slot'] ? false : null,
      runTurn,
    });
    if (values.json) {
      out(`${JSON.stringify({ ...result.record, file: result.file, markdown_file: result.markdownFile, cached: result.cached }, null, 2)}\n`);
    } else {
      out(integrationReviewText(result.record, { file: result.file, cached: result.cached }));
    }
    return 0;
  } catch (e) {
    err(`integration-review: ${e.message}\n`);
    return 2;
  }
}

if (isMain(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
