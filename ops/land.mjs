#!/usr/bin/env node
// land.mjs: `orbit land` (docs/LAND.md; §4 of docs/plans/target-architecture.md). The single writer that lands each
// tested batch so main's tip is the tested SHA. --shadow computes and records what it would have landed, and the only
// thing it ever writes to the remote is its own lease ref. Without --shadow it lands (ops/land_path.mjs), and refuses
// unless .orbit/config.json says landing.authority: lander.
//
//   orbit land [--shadow] [--size n] [--once] [--json]
//       tick until STOP or a signal (--once: one tick). Exit 0 on a clean end, 1 when a --once tick could not finish,
//       2 when it refuses: landing is off, another lander holds the lock or the lease, or the lease was lost.
//   orbit land stop [--now] [--json]
//       the operator's: no new work. A batch under test is ticked to its verdict first; --now leaves it as it is.
//   orbit land unhold [<batch>] [--with <pr>] [--json]
//       the operator's: release the batch held on the current base, so the next tick builds again; --with builds that
//       ready pull request alone first. Exit 2 when nothing is held, another batch is named, or the pull request is not
//       ready at its pinned head.
//
// Each tick, in order: renew the lease; read the open pull requests labelled ready-to-land; judge each (triage); order
// the ready ones by plan, then age; choose what may go now (compose); build the tip with git merge-tree on a fresh
// read of the base (buildBatch); write the record. In shadow no state carries from one tick to the next but the lease's sha.
//
// State, in <state>/land/ (<state> is $ORBIT_STATE_DIR, else <main checkout>/.orbit):
//   b-<hash>.json  one batch record, named from its base and its pull requests, so an unchanged queue rewrites nothing;
//                  a direct landing's record (mode: direct, land_path.mjs) is kept beside them in the same shape
//   lander.json    the local lock and heartbeat: pid, holder, started, ticks, last_tick, ended
//   log.jsonl      append-only events: start, lease-taken, tick (when the verdict changes), problem, lease-lost, end
//   seen.json      landing only: the head each pull request was last seen ready at, for the settle tick (land_path.mjs)
//   STOP           the operator's: start nothing new, and end once no batch is under test
//   STOP_NOW       the operator's `stop --now`: end after this tick, whatever is under test
//   pause.json     landing only: the spending pause the last tick was under, and whom it has told (land_path.mjs)
//
// Test knob, read from the environment: ORBIT_LAND_TICK_SECONDS (60).
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { hostname } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { loadProject, mainCheckout, readConfig } from '../plugin/lib/config.mjs';
import { reproducerHold } from '../plugin/lib/bugbash-reproducer.mjs';
import { findDrainMembership, inspectSeatRecord, readLandSeatHolds, SEAT_HOLD_REASON, seatEnabledFor, tierRequiresHold } from '../plugin/lib/drain-seat.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { landerState, liveLander } from '../plugin/lib/lander-state.mjs';
import { isMain } from '../lib/is-main.mjs';
import { ciState } from '../lib/status.mjs';
import { isBacklogOnly } from '../chain/base-verdict.mjs';
import { taskIdsIn } from './backlog_cli.mjs';
import { severity } from './router_severity.mjs';

export const LEASE_REF = 'refs/orbit/land-lease';
export const LEASE_TTL_MS = 10 * 60_000;
export const MAX_WAIT_MS = 20 * 60_000;
export const SIZE = Object.freeze({ min: 1, start: 3, max: 6 });
export const LABEL = 'ready-to-land';
// A pull request touching one of these goes in a batch of its own: each is a file most landings would fight over. The
// review inventory's two files are not: their edits are insertions that seldom meet, and a batch of one meets the same
// conflict (docs/LAND.md, "Which batch").
export const BARRIER_FILES = Object.freeze(['CHANGELOG.md']);
// SIGHUP is a closed terminal tab; use the same signals for setup and cleanup.
const LAND_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const TICK_SECONDS = 60;
// The pin, one line of a pull request comment, written when the label is applied: the comment's time is the age.
const PIN = /^ready-to-land:[ \t]+([0-9a-f]{40})(?:[ \t]+plan=(\d+))?[ \t]*$/m;
// The tip's merges carry one identity and the base's date, so one base and one queue always build one SHA.
const LANDER = { name: 'orbit land', email: 'land@orbit.invalid' };
const GIT_TIMEOUT_MS = 120_000;

const iso = (ms = Date.now()) => new Date(ms).toISOString();
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
export const lastLine = (s) => String(s ?? '').trim().split('\n').filter(Boolean).pop() ?? '';
// Who may vouch for a head on the landing path: a comment is open to anyone who can read the repository.
const WRITERS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

/**
 * The newest pin among a pull request's comments: { sha, plan, at }, or null. A later pin replaces an earlier one.
 * trusted: only a pin written by someone with write access counts, so an author cannot re-pin a head nobody vouched for.
 */
export function pinOf(comments = [], { trusted = false } = {}) {
  const newestFirst = [...comments].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  for (const c of newestFirst) {
    if (trusted && !WRITERS.has(c.authorAssociation)) continue;
    const m = String(c.body ?? '').match(PIN);
    if (m && !Number.isNaN(Date.parse(c.createdAt))) return { sha: m[1], plan: m[2] == null ? null : Number(m[2]), at: c.createdAt };
  }
  return null;
}

/**
 * Judge `gh pr list` rows. Pure. ready: may go in a batch; dropped: its head moved after the pin, so the pin no longer
 * names what was tested; skipped: not a candidate this tick, with why. trusted is the landing path's reading: pins
 * only from writers (pinOf), and no pull request from a fork, whose branch is not this repository's to delete.
 */
export function triage(rows, { trusted = false } = {}) {
  if (!Array.isArray(rows)) throw new Error('gh printed something other than a list of pull requests');
  const out = { ready: [], dropped: [], skipped: [] };
  for (const r of rows) {
    if (!Number.isInteger(r?.number) || typeof r.headRefOid !== 'string') throw new Error('gh printed an invalid pull request row');
    const pin = pinOf(r.comments, { trusted });
    if (r.isDraft) out.skipped.push({ number: r.number, reason: 'draft' });
    else if (trusted && r.isCrossRepository) out.skipped.push({ number: r.number, reason: 'fork' });
    else if (!pin) out.skipped.push({ number: r.number, reason: 'unpinned' });
    else if (pin.sha !== r.headRefOid) out.dropped.push({ number: r.number, reason: 'head-moved', pinned_sha: pin.sha, head_sha: r.headRefOid });
    else {
      const ci = ciState(r.statusCheckRollup);
      if (ci === 'success') out.ready.push({ number: r.number, head_sha: r.headRefOid, pinned_at: pin.at, plan: pin.plan, ...(r.headRefName ? { branch: r.headRefName } : {}) });
      else out.skipped.push({ number: r.number, reason: `ci-ok ${ci}` });
    }
  }
  return out;
}

/** Plan order, then age (a pull request with no plan position after those with one), then number. A new array. */
export const landOrder = (ready) => [...ready].sort((a, b) => (a.plan ?? Infinity) - (b.plan ?? Infinity)
  || Date.parse(a.pinned_at) - Date.parse(b.pinned_at) || a.number - b.number);

/**
 * What may go now, from ordered ready pull requests with `barrier` and `backlogOnly` set. Pure. { queue, reason } hands
 * buildBatch the ones to try in order; { queue: [], wait_ms } means wait for a full batch. A barrier at the head goes at
 * once and alone, since waiting can add nothing to it; one further back keeps its place for a later batch. Backlog-only
 * pull requests never wait: when every one that is not a barrier is backlog-only they go at once (`backlog-only`), and
 * when the rest would wait they go alone, since CI runs lint and scan on such a batch and no matrix (docs/LAND.md). A
 * batch that goes anyway, full or at the maximum wait, takes them with the rest. A batch that is not full goes when the
 * oldest ready pull request has waited maxWaitMs.
 *
 * direct (landing.direct: when-idle, asked only of an idle lander): nothing waits. One ready pull request that is not
 * backlog-only goes alone as `direct`, to land on the check it has passed; two or more go at once (`queue`), the barrier
 * and backlog-only rules unchanged.
 */
export function compose(ordered, { size = SIZE.start, now = Date.now(), maxWaitMs = MAX_WAIT_MS, direct = false } = {}) {
  if (!ordered.length) return { queue: [], reason: 'nothing-ready' };
  if (direct && ordered.length === 1 && !ordered[0].backlogOnly) return { queue: ordered, reason: 'direct' };
  if (ordered[0].barrier) return { queue: [ordered[0]], reason: 'barrier' };
  const plain = ordered.filter((c) => !c.barrier);
  if (plain.every((c) => c.backlogOnly)) return { queue: plain, reason: 'backlog-only' };
  if (plain.length >= size) return { queue: plain, reason: 'full' };
  if (direct) return { queue: plain, reason: 'queue' };
  const oldest = Math.min(...ordered.map((c) => Date.parse(c.pinned_at)));
  const waited = now - oldest;
  if (waited >= maxWaitMs) return { queue: plain, reason: 'max-wait' };
  const quick = plain.filter((c) => c.backlogOnly);
  return quick.length ? { queue: quick, reason: 'backlog-only' } : { queue: [], reason: 'waiting', wait_ms: maxWaitMs - waited };
}

/** Above this share of the Actions budget the governor pauses new batch runs and direct landings. */
export const SPEND_HOLD_PCT = 95;

/**
 * The spending pause's verdict on one billing reading, with the two numbers behind the percentage, so a log can tell a
 * raised budget from a fall in spend. Spending is unknown without a current allocation; unknown is never recorded as
 * zero, and never pauses. The size is the configured one, whatever the reading.
 */
export function spendingGovernor(reading, size = SIZE.start) {
  const net = reading?.net, budget = reading?.budget;
  const known = Number.isFinite(net) && net >= 0 && Number.isFinite(budget) && budget > 0;
  const pct = known ? net / budget * 100 : null;
  const blocked = reading?.blocked === true;
  const held = blocked || (known && pct > SPEND_HOLD_PCT);
  return { state: held ? 'held' : known ? 'known' : 'unknown', net: known ? net : null, budget: known ? budget : null, pct, blocked,
    size, held,
    reason: held ? 'actions-allocation' : known ? null : (reading?.reason ?? 'Actions allocation unavailable') };
}

/** What a spending pause read, in words: the lander's line, its comment and `orbit land status` say the same. */
export const spendingLine = ({ net, budget, pct, blocked }) => (pct == null ? 'GitHub reports Actions usage blocked'
  : `Actions spending is at ${pct.toFixed(1)}% of the budget (${net} of ${budget})${blocked ? ', and GitHub reports usage blocked' : ''}`);

/** A lease as this lander may treat it: 'free', 'expired' (take it), or 'held' (refuse). Unreadable counts as held: only the operator clears it. */
export function leaseVerdict(lease, now = Date.now()) {
  if (!lease.sha) return 'free';
  const expires = Date.parse(lease.body?.expires);
  if (Number.isNaN(expires)) return 'held';
  return now >= expires ? 'expired' : 'held';
}

/** Git in the main checkout, for this process's whole run. Nothing here touches its working tree, refs or FETCH_HEAD. */
export function gitIn(cwd, env = process.env) {
  return (args, { input, date } = {}) => {
    const ident = date ? { GIT_AUTHOR_NAME: LANDER.name, GIT_AUTHOR_EMAIL: LANDER.email, GIT_COMMITTER_NAME: LANDER.name, GIT_COMMITTER_EMAIL: LANDER.email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {};
    const r = spawnSync('git', args, { cwd, env: { ...env, ...ident }, encoding: 'utf8', timeout: GIT_TIMEOUT_MS, input, stdio: [input == null ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    return { code: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr || r.error?.message || '' };
  };
}

export function must(r, what) {
  if (r.code !== 0) throw new Error(`${what}: ${lastLine(r.stderr) || `git exited ${r.code}`}`);
  return r.stdout.trim();
}

/** The lease as origin holds it: { sha, body }, sha null when there is none, body null when its message is not JSON. */
export function readLease(git) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const sha = must(git(['ls-remote', 'origin', LEASE_REF]), 'read the lease').split(/\s/)[0] || null;
    if (!sha) return { sha: null, body: null };
    must(git(['fetch', '-q', '--no-write-fetch-head', '--no-tags', 'origin', LEASE_REF]), 'fetch the lease');
    const message = git(['log', '-1', '--format=%B', sha]);
    // A parentless renewal between listing and fetching can leave the listed object absent.
    // Reread within a bound, without sharing FETCH_HEAD; a failed read is not a malformed lease.
    if (message.code !== 0 && attempt < 2) continue;
    const body = must(message, 'read the lease');
    try { return { sha, body: JSON.parse(body) }; }
    catch { return { sha, body: null }; }
  }
}

/**
 * Compare-and-set the lease: the ref moves to a new commit only if origin still holds `expected` (null: holds none).
 * Each commit has no parent, so renewing every tick grows no history. { ok, sha }.
 */
export function writeLease(git, expected, { holder, ttlMs = LEASE_TTL_MS, now = Date.now() }) {
  const tree = must(git(['hash-object', '-t', 'tree', '-w', '--stdin'], { input: '' }), 'write the lease tree');
  const body = JSON.stringify({ holder, at: iso(now), expires: iso(now + ttlMs) });
  const sha = must(git(['commit-tree', tree, '-m', body], { date: iso(now) }), 'write the lease commit');
  const r = git(['push', '-q', `--force-with-lease=${LEASE_REF}:${expected ?? ''}`, 'origin', `${sha}:${LEASE_REF}`]);
  return { ok: r.code === 0, sha, detail: lastLine(r.stderr) };
}

/**
 * One tick's renewal: {} when it holds the lease, { lost: <what origin holds> } when another lander has it, so this
 * one must stop, or { problem } when the push failed with the ref unmoved or origin did not answer, for the next tick
 * to try again. A push that took effect though its answer was lost is found by the holder's name.
 */
export function renewLease(git, lease, now = Date.now()) {
  try {
    const renewed = writeLease(git, lease.sha, { holder: lease.holder, now });
    if (renewed.ok) { lease.sha = renewed.sha; return {}; }
    const found = readLease(git);
    if (found.sha === lease.sha) return { problem: `renew the lease: ${renewed.detail || 'the push was refused'}` };
    if (found.body?.holder === lease.holder) { lease.sha = found.sha; return {}; }
    return { lost: found };
  } catch (e) { return { problem: `renew the lease: ${e.message}` }; }
}

/** Delete the lease if it is still `expected`, so the next lander need not wait out the TTL. A failure leaves it to expire. */
export const releaseLease = (git, expected) => git(['push', '-q', `--force-with-lease=${LEASE_REF}:${expected}`, 'origin', `:${LEASE_REF}`]).code === 0;

/**
 * Merge the queue onto the base in order, up to size pull requests, with git merge-tree: one merge commit per pull
 * request, nothing on any ref. A conflict hands that pull request back with the exact tip it would not merge on, and
 * the rest go on. Any other failure of merge-tree throws: it says nothing about the pull request.
 */
export function buildBatch(git, { base_sha, date, queue, size }) {
  let tip = base_sha;
  const prs = [], handed_back = [], left = [];
  for (const c of queue) {
    if (prs.length >= size) { left.push(c.number); continue; }
    const r = git(['merge-tree', '--write-tree', '--name-only', '--no-messages', tip, c.head_sha]);
    if (r.code === 1) {
      handed_back.push({ number: c.number, head_sha: c.head_sha, tip_sha: tip, files: r.stdout.trim().split('\n').slice(1).filter(Boolean) });
      continue;
    }
    const tree = must(r, `merge #${c.number}`).split('\n')[0];
    tip = must(git(['commit-tree', tree, '-p', tip, '-p', c.head_sha, '-m', `Merge pull request #${c.number}`], { date }), `commit the merge of #${c.number}`);
    prs.push({ number: c.number, head_sha: c.head_sha, pinned_at: c.pinned_at, plan: c.plan, barrier: Boolean(c.barrier), ...(c.branch ? { branch: c.branch } : {}) });
  }
  return { tip_sha: tip, prs, handed_back, left };
}

/** One batch's id: the same base and the same pull requests are the same batch, however many ticks see them. */
export const batchId = ({ base_sha, prs, handed_back }) => `b-${createHash('sha256').update(JSON.stringify([base_sha, prs.map((p) => [p.number, p.head_sha]), handed_back.map((p) => [p.number, p.head_sha])])).digest('hex').slice(0, 12)}`;

export function readPulls(ctx) {
  const r = spawnSync('gh', ['pr', 'list', '--state', 'open', '--base', ctx.base, '--label', LABEL, '--limit', '100', '--json', 'number,headRefOid,headRefName,isCrossRepository,isDraft,statusCheckRollup,comments'],
    { cwd: ctx.main, env: ctx.env, encoding: 'utf8', timeout: GIT_TIMEOUT_MS });
  if (r.status !== 0) throw new Error(`gh pr list: ${lastLine(r.stderr) || r.error?.message || `exited ${r.status}`}`);
  try { return JSON.parse(r.stdout); } catch (e) { throw new Error(`gh printed no JSON (${e.message})`); }
}

/**
 * The batch that may go now, from triaged pull requests, on a fresh read of the base: { dropped, skipped, reason, ready,
 * wait_ms? } and, when one goes, base_sha, built, id and left. `exclude(c, base_sha)` names why a ready pull request
 * sits this one out, or nothing. ctx.direct asks compose for the idle lander's choice. Throws when it could not finish.
 */
export function nextBatch(ctx, { ready, dropped, skipped }, now = Date.now(), exclude = () => null) {
  const { git, base, size } = ctx;
  if (!ready.length) return { ready: [], dropped, skipped, reason: 'nothing-ready' };
  const base_sha = must(git(['ls-remote', 'origin', `refs/heads/${base}`]), 'read the base').split(/\s/)[0];
  if (!base_sha) throw new Error(`origin has no branch ${base}`);
  // By ref and with no FETCH_HEAD: other tools fetch into this checkout at the same time.
  must(git(['fetch', '-q', '--no-write-fetch-head', '--no-tags', 'origin', `refs/heads/${base}`, ...ready.map((c) => `refs/pull/${c.number}/head`)]), 'fetch the pull requests');
  const present = [];
  for (const c of ready) {
    // Listed, then force-pushed before the fetch: the pinned commit is gone, so it was not what the head is now.
    if (git(['cat-file', '-e', `${c.head_sha}^{commit}`]).code !== 0) { dropped.push({ number: c.number, reason: 'head-moved', pinned_sha: c.head_sha, head_sha: null }); continue; }
    const reproducer = reproducerHoldFor(ctx, c, base_sha);
    if (reproducer) { skipped.push({ number: c.number, reason: 'bugbash-reproducer', code: reproducer.code, detail: reproducer.detail }); continue; }
    const out = exclude(c, base_sha);
    if (out) skipped.push({ number: c.number, reason: out });
    else present.push(c);
  }
  const barriers = new Set(BARRIER_FILES);
  // --no-renames: a rename lists its old path too, so a move into backlog/ is neither backlog-only nor missed as a barrier.
  const ordered = landOrder(present).map((c) => {
    const files = must(git(['diff', '--name-only', '--no-renames', `${base_sha}...${c.head_sha}`]), `diff #${c.number}`).split('\n').filter(Boolean);
    return { ...c, barrier: files.some((f) => barriers.has(f)), backlogOnly: isBacklogOnly(ctx.main, files, { rev: c.head_sha }) };
  });
  const { queue, reason, wait_ms } = compose(ordered, { size, now, direct: Boolean(ctx.direct) });
  const seen = { ready: ordered.map((c) => c.number), dropped, skipped, reason };
  if (!queue.length) return { ...seen, ...(wait_ms == null ? {} : { wait_ms }) };

  const date = must(git(['log', '-1', '--format=%cI', base_sha]), 'read the base date');
  const built = buildBatch(git, { base_sha, date, queue, size });
  const queued = new Set(queue.map((c) => c.number));
  return { ...seen, base_sha, built, id: batchId({ base_sha, ...built }), left: [...built.left, ...ordered.filter((c) => !queued.has(c.number)).map((c) => c.number)] };
}

/**
 * Bugbash reproducer hold for one ready pull request (docs/BUGBASH.md, "Bash"; plugin/lib/bugbash-reproducer.mjs): its
 * head may not land while it closes a bugbash member, or touches a pending reproducer, with that reproducer still marked
 * pending, edited beyond its marker, or out of reach of the project's test command. A ready head has passed ci-ok
 * (triage), which runs that command: a test it reaches, un-marked, ran and passed there. Null when nothing holds it.
 */
export function reproducerHoldFor(ctx, pr, baseSha) {
  let config = null;
  try { config = readConfig(ctx.main); } catch { /* the default folders */ }
  return reproducerHold({ git: ctx.git, baseRef: baseSha, head: pr.head_sha, backlogDir: config?.backlog?.dir ?? 'backlog',
    pendingDir: config?.bugbash?.pendingTest?.dir ?? 'tests/bugbash', passing: () => true });
}

/**
 * Independent seat hold for a drain member PR under `orbit land` (T-MXAAXVHL1WFT, AC7).
 * Returns null when the project has `router.seat.enabled` off, the PR is not a durable drain member,
 * the pinned head is Routine/Medium, or a valid `accept` seat record exists for exact `(pr, head_sha)`.
 * Fails closed on unreadable drain state, failed/unknown severity, or unreadable seat store.
 */
export function seatHoldFor(ctx, pr, baseSha) {
  if (!seatEnabledFor(ctx.main)) return null;
  const membership = findDrainMembership(ctx.main, { pr: pr.number, branch: pr.branch ?? null }, { env: ctx.env });
  if (!membership.member && membership.unreadable.length === 0) return null;
  const tasks = [...new Set([
    ...membership.matches.map((m) => m.task).filter(Boolean),
    ...(pr.branch ? taskIdsIn(pr.branch) : []),
  ])];
  let sev;
  try {
    sev = severity(baseSha, pr.head_sha, { cwd: ctx.main, env: ctx.env, tasks });
  } catch (e) {
    sev = { tier: 'unknown', unknown: [{ code: 'severity-failed', detail: e.message }] };
  }
  if (!tierRequiresHold(sev.tier)) return null;
  const seat = inspectSeatRecord(ctx.main, pr.number, pr.head_sha);
  if (seat.state === 'present' && seat.record.verdict === 'accept') return null;
  const detail = seat.state === 'present'
    ? `independent seat verdict is ${seat.record.verdict}${seat.record.unavailable_reason?.code ? ` (${seat.record.unavailable_reason.code})` : ''}`
    : seat.state === 'unreadable'
      ? seat.error
      : sev.tier === 'high'
        ? 'no independent seat accept record for pinned head'
        : `severity tier is ${sev.tier} (fail closed) with no independent seat accept record`;
  return {
    number: pr.number,
    head_sha: pr.head_sha,
    reason: SEAT_HOLD_REASON,
    tier: sev.tier,
    seat_verdict: seat.state === 'present' ? seat.record.verdict : seat.state,
    drain: membership.matches[0]?.drain ?? null,
    task: membership.matches[0]?.task ?? null,
    detail,
  };
}

/** One tick's work, past the lease: { batch?, ready, dropped, skipped, reason, wait_ms? }. Throws when it could not finish. */
export function shadowTick(ctx, now = Date.now()) {
  const { base, size, dir } = ctx;
  const { built, id, base_sha, left, ...seen } = nextBatch(ctx, triage(readPulls(ctx)), now, (c, baseSha) => seatHoldFor(ctx, c, baseSha)?.reason ?? null);
  if (!built) return seen;
  const record = { id, mode: 'shadow', state: 'shadow', created: iso(now), base, base_sha, tip_sha: built.tip_sha, run_id: null, size, reason: seen.reason,
    prs: built.prs, handed_back: built.handed_back, dropped: seen.dropped, skipped: seen.skipped, left };
  const file = join(dir, `${id}.json`);
  if (!existsSync(file)) writeAtomic(file, `${JSON.stringify(record, null, 2)}\n`);
  return { ...seen, batch: id, tip_sha: built.tip_sha, base_sha, prs: built.prs.map((p) => p.number), handed_back: built.handed_back };
}

const USAGE = 'usage: orbit land [start|status|stop] [--shadow] [--size n] [--once] [--json]\n       orbit land stop [--now] [--json]\n       orbit land unhold [<batch>] [--with <pr>] [--json]';

/**
 * The batch held on this base: the newest held record whose base_sha it is. A base that could not be read (null) leaves
 * the newest held record, unless strict.
 */
export function heldOn(records, base, { strict = false } = {}) {
  const held = records.filter((r) => r.state === 'held' && (r.mode ?? 'land') === 'land').sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  if (base) return held.find((r) => r.base_sha === base) ?? null;
  return strict ? null : held[0] ?? null;
}

/** Parse the command line: { shadow, size, once, json }, for stop also now, for unhold { action, batch, with, json }, or { error }. */
export function parseLand(argv) {
  const action = ['start', 'status', 'stop', 'unhold'].includes(argv[0]) ? argv[0] : null;
  if (action) argv = argv.slice(1);
  let o;
  if (action === 'unhold') {
    let positionals;
    try {
      ({ values: o, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { with: { type: 'string' }, json: { type: 'boolean' } } }));
    } catch (e) { return { error: `${e.message}\n${USAGE}` }; }
    if (positionals.length > 1) return { error: `unhold names at most one batch\n${USAGE}` };
    if (positionals[0] != null && !/^b-[0-9a-f]{12}$/.test(positionals[0])) return { error: `a batch id is b- and 12 hex digits, not ${positionals[0]}` };
    if (o.with != null && !/^#?[1-9]\d*$/.test(o.with)) return { error: `--with names a pull request number, not ${o.with}` };
    return { action, batch: positionals[0] ?? null, with: o.with == null ? null : Number(o.with.replace('#', '')), json: Boolean(o.json) };
  }
  try {
    ({ values: o } = parseArgs({ args: argv, options: { shadow: { type: 'boolean' }, size: { type: 'string' }, once: { type: 'boolean' }, json: { type: 'boolean' }, now: { type: 'boolean' }, daemon: { type: 'boolean' } } }));
  } catch (e) { return { error: `${e.message}\n${USAGE}` }; }
  if (['status', 'stop'].includes(action) && (o.shadow || o.size != null || o.once || o.daemon)) return { error: `${action} accepts only ${action === 'stop' ? '--now and --json' : '--json'}` };
  if (o.now && action !== 'stop') return { error: `--now belongs to stop\n${USAGE}` };
  if (action === 'stop') return { action, now: Boolean(o.now), json: Boolean(o.json) };
  const size = o.size == null ? SIZE.start : Number(o.size);
  if (!Number.isInteger(size) || size < SIZE.min || size > SIZE.max) return { error: `--size is a whole number from ${SIZE.min} to ${SIZE.max}, not ${o.size}` };
  return { shadow: Boolean(o.shadow), size, once: Boolean(o.once), json: Boolean(o.json), ...(o.daemon ? { daemon: true } : {}), ...(action ? { action } : {}) };
}

const summary = (t) => {
  if (t.line) return `land: ${t.line}`;
  const prs = (list) => list.map((n) => `#${n}`).join(' ');
  const extras = [t.handed_back?.length && `handed back ${prs(t.handed_back.map((h) => h.number))}`, t.dropped.length && `dropped ${prs(t.dropped.map((d) => d.number))}`].filter(Boolean).join('; ');
  const what = t.batch ? `batch ${t.batch} would land ${t.prs.length ? prs(t.prs) : 'nothing'} at ${t.tip_sha} (${t.reason})`
    : t.reason === 'waiting' ? `${t.ready.length} ready, waiting up to ${Math.ceil(t.wait_ms / 1000)} s for a full batch` : 'nothing ready';
  return `land: ${what}${extras ? `; ${extras}` : ''}`;
};

export async function main(argv, env = process.env) {
  if (argv[0] === 'costs') { await (await import('./land_cost.mjs')).main(argv.slice(1), { env }); return 0; }
  const refuse = (msg) => { process.stderr.write(`orbit land: ${msg}\n`); return 2; };
  const args = parseLand(argv);
  if (args.error) return refuse(args.error);
  const root = mainCheckout(process.cwd());
  if (!root) return refuse('run it inside a project adopted with .orbit/config.json');
  let project;
  try { project = loadProject(root); } catch (e) { return refuse(e.message); }
  const dir = join(env.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(root, '.orbit'), 'land');
  const batches = () => (existsSync(dir) ? readdirSync(dir).filter(f => /^b-.*\.json$/.test(f)).map(f => readJson(join(dir, f))).filter(Boolean) : []);
  const readBase = () => must(gitIn(root, env)(['ls-remote', 'origin', `refs/heads/${project.base}`]), 'read the base').split(/\s/)[0] || null;
  const stopFile = join(dir, 'STOP'), stopNowFile = join(dir, 'STOP_NOW');
  /** The batch under test, which only a landing run has. */
  const underTest = () => batches().find((r) => r.state === 'testing' && r.mode === 'land') ?? null;
  if (args.action === 'status') {
    const local = readJson(join(dir, 'lander.json'));
    let remote, base = null;
    try { remote = { sha: must(gitIn(root, env)(['ls-remote', 'origin', LEASE_REF]), 'read the lease').split(/\s/)[0] || null }; base = readBase(); }
    catch (e) { remote ??= { sha: null, unknown: e.message }; }
    const records = batches();
    const held = heldOn(records, base);
    // The pause the last tick was under: a lander that has stopped since leaves its last reading here.
    const pause = readJson(join(dir, 'pause.json'));
    const seatHolds = Object.values(readLandSeatHolds(root, { env }).holds);
    const status = { authority: project.landing?.authority ?? 'manual', running: landerState(dir).state === 'running',
      stop_requested: existsSync(stopFile) || existsSync(stopNowFile), stop_now: existsSync(stopNowFile), local, remote_lease: remote,
      spending_pause: pause ? { since: pause.since, reason: pause.reason, net: pause.net, budget: pause.budget, pct: pause.pct, waiting: pause.ready?.length ?? 0 } : null,
      held: held ? { batch: held.id, reason: held.hold_reason, waiting: held.waiting ?? held.prs?.length ?? 0, run_url: held.red?.run_url ?? null, held_at: held.held_at ?? null } : null,
      ...(seatHolds.length ? { seat_holds: seatHolds } : {}),
      batches: records.map(({ id, mode, state, tip_sha, run_id, hold_reason }) => ({ id, mode, state, tip_sha, run_id, hold_reason })) };
    const pulls = (n) => `${n} ready pull ${n === 1 ? 'request' : 'requests'}`;
    const heldText = held ? `; held: batch ${held.id} (${held.hold_reason}), ${pulls(status.held.waiting)} waiting behind it: orbit land unhold releases it` : '';
    const pauseText = pause ? `; paused: ${spendingLine(pause)}, over the ${SPEND_HOLD_PCT}% limit: no new batch run or direct landing, ${pulls(status.spending_pause.waiting)} held since ${pause.since}` : '';
    process.stdout.write(args.json ? `${JSON.stringify(status)}\n` : `land: ${status.running ? 'running' : 'stopped'}; authority ${status.authority}; remote lease ${remote.unknown ? 'unknown' : remote.sha ?? 'none'}; ${status.batches.length} batch records${heldText}${pauseText}\n`);
    return 0;
  }
  if (args.action === 'unhold') {
    let base;
    try { base = readBase(); } catch (e) { return refuse(e.message); }
    const held = heldOn(batches(), base, { strict: true });
    if (!held) return refuse(`no batch is held on ${project.base}: there is nothing to release`);
    if (args.batch && args.batch !== held.id) return refuse(`${args.batch} is not the held batch: ${held.id} is (${held.hold_reason})`);
    let first = null;
    if (args.with != null) {
      let judged;
      try { judged = triage(readPulls({ main: root, base: project.base, env }), { trusted: true }); } catch (e) { return refuse(e.message); }
      const ready = judged.ready.find((c) => c.number === args.with);
      const why = [...judged.dropped, ...judged.skipped].find((c) => c.number === args.with)?.reason ?? `not open on ${project.base} with ${LABEL}`;
      if (!ready) return refuse(`#${args.with} is not ready at its pinned head (${why}): it goes first only once its pin and ci-ok say it is`);
      first = { number: ready.number, head_sha: ready.head_sha };
    }
    const at = iso();
    // The run that held it judged this tip: one after the release judges it again (run_floor), from no retry.
    const released = { ...held, state: 'rebuild', rebuild_reason: 'unhold', run_floor: Math.max(held.run_id ?? 0, held.run_floor ?? 0), run_id: null, reruns: 0, rerun_from: null,
      unhold: { at, held_reason: held.hold_reason, held_at: held.held_at ?? null, with: first, used: false } };
    delete released.hold_reason;
    writeAtomic(join(dir, `${held.id}.json`), `${JSON.stringify(released, null, 2)}\n`);
    appendFileSync(join(dir, 'log.jsonl'), `${JSON.stringify({ at, event: 'unhold', batch: held.id, reason: released.unhold.held_reason, ...(first ? { with: first } : {}) })}\n`);
    const out = { released: held.id, reason: released.unhold.held_reason, with: first };
    process.stdout.write(args.json ? `${JSON.stringify(out)}\n` : `land: released batch ${held.id} (${out.reason}); the next tick builds ${first ? `#${first.number} alone first, then the queue` : 'again'}\n`);
    return 0;
  }
  if (args.action === 'stop') {
    // A request, not a signal: the current tick finishes and retains every batch record. STOP means no new work, so a
    // batch under test is ticked to its verdict before the loop ends; --now leaves it as it is, for the next start.
    mkdirSync(dir, { recursive: true });
    writeAtomic(stopFile, `${iso()}\n`);
    if (args.now) writeAtomic(stopNowFile, `${iso()}\n`);
    const now = existsSync(stopNowFile);
    const testing = underTest();
    const batch = testing ? { batch: testing.id, run_id: testing.run_id ?? null } : null;
    const running = landerState(dir).state === 'running';
    const out = { stop_requested: true, now, running, draining: now || !running ? null : batch, abandoned: now ? batch : null };
    const named = testing ? `batch ${testing.id}, under test in ${testing.run_id ? `run ${testing.run_id}` : 'a run that has not started'}` : '';
    const text = !testing ? 'land: stop requested; the current tick will finish'
      : now ? `land: stop requested now; the current tick will finish. It abandons ${named}: orbit land start judges that run, or rebuilds the batch`
        : running ? `land: stop requested; nothing new starts, and the lander ends once ${named}, has its verdict. orbit land stop --now ends it after the current tick instead`
          : `land: stop requested; no lander is running here, so nothing ticks ${named}: orbit land start judges that run, or rebuilds the batch`;
    process.stdout.write(args.json ? `${JSON.stringify(out)}\n` : `${text}\n`);
    return 0;
  }
  if (!args.shadow && project.landing?.authority !== 'lander') {
    if (args.daemon || env.ORBIT_LAND_DAEMON === '1') {
      mkdirSync(dir, { recursive: true });
      const disabled = { pid: null, mode: 'disabled', reason: 'landing.authority is not lander', ended: iso(), ended_by: 'disabled' };
      writeAtomic(join(dir, 'lander.json'), `${JSON.stringify(disabled, null, 2)}\n`);
      if (args.json) process.stdout.write(`${JSON.stringify(disabled)}\n`);
      return 0;
    }
    return refuse(`landing is off: this project's landing.authority is not lander (docs/LAND.md). Name --shadow to record what would land\n${USAGE}`);
  }
  const mode = args.shadow ? 'shadow' : 'land';
  // Only a landing run loads the landing path: a shadow run has no code that could push a tip.
  const tick = args.shadow ? shadowTick : (await import('./land_path.mjs')).landTick;
  mkdirSync(dir, { recursive: true });
  const holder = `${hostname()}:${process.pid}:${randomBytes(4).toString('hex')}`;
  const metaFile = join(dir, 'lander.json');
  const log = (event, fields = {}) => appendFileSync(join(dir, 'log.jsonl'), `${JSON.stringify({ at: iso(), event, ...fields })}\n`);

  // The local lock: one lander per state folder, held in lander.json; the small lock makes its read and write one step.
  const meta = { pid: process.pid, holder, mode, started: iso(), ticks: 0, last_tick: null, ended: null };
  const other = withLock(join(dir, 'lander.lock'), () => {
    const live = liveLander(readJson(metaFile));
    if (!live) {
      if (args.action === 'start') for (const file of [stopFile, stopNowFile]) rmSync(file, { force: true });
      writeAtomic(metaFile, `${JSON.stringify(meta, null, 2)}\n`);
    }
    return live;
  });
  if (other) return refuse(`already running here (pid ${other})`);
  const end = (by, extra = {}) => { writeAtomic(metaFile, `${JSON.stringify({ ...meta, pid: null, ended: iso(), ended_by: by }, null, 2)}\n`); log('end', { ended_by: by, ...extra }); };

  // The lease: one lander per repository, across machines.
  const git = gitIn(root, env);
  const lease = { sha: null, holder };
  try {
    const found = readLease(git);
    if (leaseVerdict(found) === 'held') {
      end('lease-held');
      return refuse(found.body ? `${found.body.holder} holds ${LEASE_REF} until ${found.body.expires}` : `${LEASE_REF} (${found.sha}) is unreadable, so it counts as held: delete the ref once no lander is running`);
    }
    const taken = writeLease(git, found.sha, { holder });
    if (!taken.ok) { end('lease-held'); return refuse(`another lander took ${LEASE_REF} first (${taken.detail || 'the push was refused'})`); }
    lease.sha = taken.sha;
    log('lease-taken', { holder, sha: lease.sha, ...(found.sha ? { expired: found.body } : {}) });
  } catch (e) { end('lease-unread'); return refuse(e.message); }
  log('start', { holder, size: args.size, mode });

  let renewedAt = 0;
  const ctx = { main: root, base: project.base, env, git, dir, size: args.size, project, log,
    // The oracle's reruns outlast a tick: each renews, so a long red batch keeps the lease.
    renew() {
      const { lost, problem } = renewLease(git, lease);
      if (problem) throw Object.assign(new Error(problem), { leaseUnverified: true });
      if (lost) throw Object.assign(new Error('lost the lease'), { lost });
      renewedAt = Date.now();
    } };
  const machineReaders = args.shadow ? null : (await import('../chain/headroom.mjs')).machineReaders;
  const tickSeconds = Number(env.ORBIT_LAND_TICK_SECONDS) > 0 ? Number(env.ORBIT_LAND_TICK_SECONDS) : TICK_SECONDS;
  let interrupted = false, lastSaid = '', lastLineSaid = '', lastProblem = '', code = 0, endedBy = 'once', abandoned = null;
  /**
   * STOP as the loop reads it: null (none), { drain: <batch> } while a landing run still has a batch under test, which
   * the next tick only advances, or { end: true }, with the batch a STOP_NOW leaves behind.
   */
  const stopRequest = () => {
    const now = existsSync(stopNowFile);
    if (!now && !existsSync(stopFile)) return null;
    const testing = args.shadow ? null : underTest();
    return testing && !now ? { drain: testing.id } : { end: true, abandoned: testing?.id ?? null };
  };
  const endOnStop = () => {
    const stop = stopRequest();
    if (!stop?.end) return false;
    endedBy = 'stop'; abandoned = stop.abandoned;
    return true;
  };
  const wake = new AbortController();
  const onSignal = () => { interrupted = true; wake.abort(); };
  for (const signal of LAND_SIGNALS) process.on(signal, onSignal);
  try {
    for (let n = 0; ; n++) {
      if (endOnStop()) break;
      const leaseLost = (lost) => { log('lease-lost', { holder, sha: lost.sha }); lease.sha = null; endedBy = 'lease-lost'; code = refuse(`lost ${LEASE_REF} to ${lost.body?.holder ?? lost.sha ?? 'nobody: it was deleted'}`); };
      if (n) {
        const { lost, problem } = renewLease(git, lease);
        if (problem) {
          log('problem', { detail: problem });
          process.stderr.write(`orbit land: ${problem}\n`);
          endedBy = 'lease-unverified'; code = 1; break;
        }
        if (lost) { leaseLost(lost); break; }
        renewedAt = Date.now();
      }
      meta.ticks += 1; meta.last_tick = iso();
      writeAtomic(metaFile, `${JSON.stringify(meta, null, 2)}\n`);
      let result = null, problem = '';
      try {
        // Under a STOP this tick only advances the batch under test (land_path.mjs reads ctx.drain) and starts nothing.
        const stop = stopRequest();
        ctx.drain = Boolean(stop);
        if (stop?.drain && stop.drain !== ctx.draining) log('draining', { batch: stop.drain });
        ctx.draining = stop?.drain ?? null;
        // A batch a stopped lander left under test: this lander's first tick finds it (land_path.mjs, advance).
        ctx.resumed = n === 0 && (args.action === 'start' || !args.once);
        if (machineReaders) {
          let reading;
          try { reading = await machineReaders({ main: root, env }).actions(); } catch (e) { reading = { reason: e.message }; }
          ctx.governor = spendingGovernor(reading, args.size);
          if (Date.now() - renewedAt > 30_000) ctx.renew(); // Billing may outlast the lease: verify authority again before any tick writes.
        }
        result = tick(ctx);
        if (ctx.governor) result.governor = ctx.governor;
      } catch (e) {
        if (e.lost) { leaseLost(e.lost); break; }
        if (e.leaseUnverified) {
          log('problem', { detail: e.message });
          process.stderr.write(`orbit land: ${e.message}\n`);
          endedBy = 'lease-unverified'; code = 1; break;
        }
        problem = e.message;
      }
      if (problem) {
        if (problem !== lastProblem) { log('problem', { detail: problem }); process.stderr.write(`orbit land: ${problem}\n`); }
        lastProblem = problem;
        if (args.once) code = 1;
      } else {
        lastProblem = '';
        const said = JSON.stringify(result);
        if (said !== lastSaid) {
          log('tick', result);
          // A changed billing reading is a new log entry and a new JSON line, but not the same sentence printed again.
          const line = summary(result);
          if (args.json) process.stdout.write(`${said}\n`);
          else if (line !== lastLineSaid) process.stdout.write(`${line}\n`);
          lastLineSaid = line;
        }
        lastSaid = said;
      }
      if (args.once) break;
      if (interrupted) { endedBy = 'signal'; break; }
      if (endOnStop()) break;
      await sleep(tickSeconds * 1000, null, { signal: wake.signal }).catch(() => {});
      if (interrupted) { endedBy = 'signal'; break; }
    }
  } finally {
    for (const signal of LAND_SIGNALS) process.off(signal, onSignal);
    if (lease.sha) releaseLease(git, lease.sha);
    end(endedBy, abandoned ? { abandoned } : {});
  }
  return code;
}

if (isMain(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(`orbit land: ${e.message}\n`); process.exitCode = 1; });
}
