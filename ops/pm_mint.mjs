#!/usr/bin/env node
// pm_mint.mjs: detached, bounded background task minting for Orbit PM sessions.
//
// Supports:
//   - Single task: `orbit pm mint --title "<t>" [--type CODE] [--kind K] [--brief <file>|-] [--note <idea.md>] [--provider claude|codex|antigravity] [--profile <id>] [--dry-run] [--json]`
//   - Initiative batch (one PR): `orbit pm mint --plan <plan.json> [--provider ...] [--dry-run] [--json]`
//   - List/prune jobs: `orbit pm mints [--prune] [--json]`
//
// Returns a job receipt immediately (<100ms) so the PM conversation continues uninterrupted.
// The detached monitor bounds wall clock (10m) and Claude spend ($2), lands single tasks via
// ops/mint_land.mjs (1-file confinement + disposable worktree removal) and batches via one
// backlog-only PR, and writes a turn-boundary notice to <state>/pm/mints/notices.jsonl.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isMain } from '../lib/is-main.mjs';
import { loadProject, mainCheckout, topLevel } from '../plugin/lib/config.mjs';
import { where } from '../plugin/lib/installed.mjs';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { findPullRequest, github, landPullRequest, publishPullRequest, repository } from '../lib/backlog-land.mjs';
import { slugOf, cutMintWorktree } from './backlog_mint.mjs';
import { TYPES } from './backlog_cli.mjs';
import { mintFrom } from './mint_land.mjs';
import { readMintJobs } from '../lib/pm-snapshot.mjs';

const OPS = dirname(fileURLToPath(import.meta.url));
export const MAX_CONCURRENT_MINTS = 3;
export const DEFAULT_TIMEOUT_MS = 10 * 60_000;
export const DEFAULT_BUDGET_USD = 2;
export const RECEIPT_TTL_DAYS = 14;
const DAY_MS = 86_400_000;

export function mintsRoot(main, env = process.env) {
  const stateDir = env?.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(main, '.orbit');
  return join(stateDir, 'pm', 'mints');
}

function newJobId() {
  return `pm-mint-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
}

/** Validate a batch --plan JSON object: unique keys, non-empty titles, acyclic depends_on. */
export function validateMintPlan(plan) {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) throw new Error('mint plan must be a JSON object');
  if (!Array.isArray(plan.tasks) || plan.tasks.length === 0) throw new Error('mint plan must contain a non-empty tasks array');
  if (plan.tasks.length > 20) throw new Error('mint plan supports at most 20 tasks per batch');
  const keys = new Set();
  for (const t of plan.tasks) {
    if (!t || typeof t !== 'object') throw new Error('each task in mint plan must be an object');
    if (typeof t.key !== 'string' || !/^[a-z0-9_-]{1,32}$/i.test(t.key)) throw new Error(`invalid task key: ${t.key}`);
    if (keys.has(t.key)) throw new Error(`duplicate task key in mint plan: ${t.key}`);
    keys.add(t.key);
    if (typeof t.title !== 'string' || !t.title.trim()) throw new Error(`task ${t.key} needs a title`);
    if (t.type != null && !Object.hasOwn(TYPES, t.type)) throw new Error(`task ${t.key} has invalid type: ${t.type}`);
  }
  // Cycle detection over local keys
  const visiting = new Set(), visited = new Set();
  const byKey = new Map(plan.tasks.map((t) => [t.key, t]));
  const dfs = (k) => {
    if (visiting.has(k)) throw new Error(`cycle detected in mint plan depends_on at key "${k}"`);
    if (visited.has(k)) return;
    visiting.add(k);
    for (const dep of Array.isArray(byKey.get(k).depends_on) ? byKey.get(k).depends_on : []) {
      if (byKey.has(dep)) dfs(dep);
    }
    visiting.delete(k);
    visited.add(k);
  };
  for (const k of keys) dfs(k);
  return {
    initiative: plan.initiative && typeof plan.initiative === 'object' && plan.initiative.title
      ? { title: String(plan.initiative.title).trim(), summary: String(plan.initiative.summary ?? '').trim(), points: Number(plan.initiative.points) || 2 }
      : null,
    tasks: plan.tasks.map((t) => ({
      key: t.key,
      title: String(t.title).trim(),
      type: t.type || 'NF',
      kind: t.kind || 'feature',
      points: Number(t.points) || 2,
      summary: String(t.summary ?? '').trim(),
      depends_on: Array.isArray(t.depends_on) ? t.depends_on.map(String) : [],
    })),
  };
}

/** Build the single-task headless worker prompt instructing it to write one validated draft.md. */
export function buildSingleMintPrompt({ title, type, kind, brief, note, draftFile, main }) {
  return [
    `You are a scoped Orbit background minting worker for ${main}.`,
    `Your ONLY job is to research the codebase and backlog (read-only), then write ONE finished Orbit backlog task draft to: ${draftFile}`,
    `Do NOT edit any repository files, do NOT run git commit/push/worktree commands, and do NOT open a pull request. The host lands ${draftFile} via \`orbit mint --from\`.`,
    '',
    `Task request:`,
    `- Title: ${title}`,
    ...(type ? [`- Type: ${type}`] : []),
    ...(kind ? [`- Kind: ${kind}`] : []),
    ...(note ? [`- Source idea note (read and carry relevant Operator/Agent decision lines verbatim): ${note}`] : []),
    ...(brief ? ['', 'Context / decisions from PM session:', brief] : []),
    '',
    'Requirements (follow skill `orbit-mint`):',
    '1. Use `id: MINT-ID`, `status: TODO`, `owner: agent`, `stream: implement`, appropriate `type`, `kind`, `points` (1|2|3|5|8), and verified `depends_on`.',
    '2. Read `$ORBIT_HOME/templates/kinds/<kind>.md` and include every required `covers:` tag with real check commands (`check: { command, expected_exit: 0 }`) that fail before the change and pass after.',
    '3. Include a typed `spec:` block (`inputs`, `outputs`, `effects.writes`, `effects.changes`, `capabilities`, `consequence`, `complexity`) grounded in the files you actually read.',
    '4. Write ONLY the final Markdown task file (YAML frontmatter + summary body) to the exact draft path above.',
  ].join('\n');
}

/** Build the provider CLI command + argv for a scoped headless mint turn. */
export function workerInvocation({ provider = 'claude', prompt, main, budgetUsd = DEFAULT_BUDGET_USD, profile = null }) {
  if (provider === 'claude') {
    return {
      command: 'claude',
      args: [
        '-p', prompt,
        '--output-format', 'json',
        '--permission-mode', 'acceptEdits',
        '--max-budget-usd', String(budgetUsd),
        '--no-session-persistence',
        '--no-chrome',
      ],
      cwd: main,
    };
  }
  if (provider === 'codex') {
    return {
      command: 'codex',
      args: ['exec', '--json', '--ephemeral', '-C', main, prompt],
      cwd: main,
    };
  }
  if (provider === 'antigravity') {
    const args = ['-p', prompt, '--output-format', 'stream-json', '--dangerously-skip-permissions'];
    if (profile) args.push('--model', profile);
    return { command: 'agy', args, cwd: main };
  }
  throw new Error(`pm mint: unsupported provider "${provider}" (expected claude, codex or antigravity)`);
}

/** Append one completion/failure notice to <state>/pm/mints/notices.jsonl for turn-boundary delivery. */
export function appendPmNotice(main, notice, { env = process.env } = {}) {
  const root = mintsRoot(main, env);
  mkdirSync(root, { recursive: true });
  const file = join(root, 'notices.jsonl');
  const row = {
    id: notice.id || newJobId(),
    ts: notice.ts || new Date().toISOString(),
    jobId: notice.jobId,
    status: notice.status,
    title: notice.title,
    taskId: notice.taskId ?? null,
    taskIds: notice.taskIds ?? null,
    pr: notice.pr ?? null,
    url: notice.url ?? null,
    error: notice.error ?? null,
  };
  appendFileSync(file, `${JSON.stringify(row)}\n`, { mode: 0o600 });
  return row;
}

/** Read and mark unread PM mint notices for a session (used by Claude/Codex/Antigravity turn-boundary hooks). */
export function consumePmNotices(main, { session = 'default', env = process.env } = {}) {
  if (!main) return [];
  const root = mintsRoot(main, env);
  const file = join(root, 'notices.jsonl');
  if (!existsSync(file)) return [];
  let rows = [];
  try {
    rows = readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((l) => {
      try { return [JSON.parse(l)]; } catch { return []; }
    });
  } catch { return []; }
  if (!rows.length) return [];
  const readFile = join(root, 'notices-read.json');
  let readMap = {};
  try { readMap = JSON.parse(readFileSync(readFile, 'utf8')); } catch { readMap = {}; }
  const seen = new Set(Array.isArray(readMap[session]) ? readMap[session] : []);
  const unread = rows.filter((r) => r?.id && !seen.has(r.id));
  if (!unread.length) return [];
  for (const r of unread) seen.add(r.id);
  readMap[session] = [...seen].slice(-200);
  try { writeAtomic(readFile, `${JSON.stringify(readMap, null, 2)}\n`, { mode: 0o600 }); } catch { /* best effort */ }
  return unread;
}

export function formatPmNotices(notices) {
  if (!notices?.length) return '';
  return notices.map((n) => {
    const ids = n.taskIds?.length ? n.taskIds.join(', ') : (n.taskId || 'no id');
    if (n.status === 'failed' || n.status === 'crashed') {
      return `[orbit-pm] Background mint ${n.jobId} ("${n.title}") ${n.status}: ${n.error || 'see worker.log'}`;
    }
    const prText = n.pr ? ` → PR #${n.pr}${n.url ? ` (${n.url})` : ''}` : '';
    return `[orbit-pm] Background mint ${n.jobId} finished (${n.status}): ${ids} — "${n.title}"${prText}`;
  }).join('\n');
}

/** Prune completed mint receipts older than maxAgeDays; keeps running and failed/crashed receipts intact. */
export function pruneMintReceipts(main, { env = process.env, now = Date.now(), maxAgeDays = RECEIPT_TTL_DAYS } = {}) {
  const root = mintsRoot(main, env);
  if (!existsSync(root)) return { pruned: 0 };
  let pruned = 0;
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = join(root, entry.name);
    const file = join(dir, 'job.json');
    if (!existsSync(file)) continue;
    try {
      const job = JSON.parse(readFileSync(file, 'utf8'));
      if (!['landed', 'pr-open', 'dry-run'].includes(job.status)) continue;
      const endedMs = Date.parse(job.endedAt ?? job.startedAt ?? '');
      if (Number.isFinite(endedMs) && now - endedMs > maxAgeDays * DAY_MS) {
        rmSync(dir, { recursive: true, force: true });
        pruned++;
      }
    } catch { /* skip corrupt */ }
  }
  return { pruned };
}

/** Run a child command with hard wall-clock timeout and process-group teardown (SIGTERM -> 2s -> SIGKILL). */
export async function runBounded(command, args, { cwd, env = process.env, timeoutMs = DEFAULT_TIMEOUT_MS, logFile = null } = {}) {
  return new Promise((resolveRun) => {
    const fd = logFile ? openSync(logFile, 'a') : null;
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env,
        detached: true,
        stdio: ['ignore', fd ?? 'pipe', fd ?? 'pipe'],
      });
    } catch (error) {
      if (fd !== null) closeSync(fd);
      return resolveRun({ code: 1, signal: null, timedOut: false, error });
    }
    if (fd !== null) closeSync(fd);

    let timedOut = false;
    let killTimer = null;
    const timer = setTimeout(() => {
      timedOut = true;
      try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ }
      killTimer = setTimeout(() => {
        try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ }
      }, 2000);
      killTimer.unref();
    }, timeoutMs);
    timer.unref();

    child.once('error', (error) => {
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      resolveRun({ code: 1, signal: null, timedOut, error });
    });
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      resolveRun({ code: code ?? 1, signal, timedOut, error: null });
    });
  });
}

/** Execute a cohesive batch mint (--plan) inside one disposable worktree and open ONE backlog PR. */
function executeBatchPlan(job, { main, project, dryRun }) {
  const plan = validateMintPlan(job.plan);
  const { branch, worktree } = cutMintWorktree({ main, root: project.worktrees, slug: `pm-batch-${job.slug}`, base: project.base });
  const cliEnv = {
    ...process.env,
    ORBIT_MAIN: main,
    ORBIT_BACKLOG_DIR: project.backlog.dir,
    ORBIT_BACKLOG_CLI: project.backlog.cli,
    ORBIT_BACKLOG_OPERATOR: project.backlog.operator || 'operator',
  };
  const runInWt = (cmd, args) => {
    const r = spawnSync(cmd, args, { cwd: worktree, env: cliEnv, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 2).join(' ')} failed: ${(r.stderr || r.stdout || r.error?.message || `exit ${r.status}`).trim()}`);
    return r.stdout;
  };

  try {
    const keyToId = new Map();
    const createdFiles = [];
    const createdIds = [];

    // 1. Allocate each child task ID via backlog_cli.mjs new
    for (const t of plan.tasks) {
      const args = [join(OPS, 'backlog_cli.mjs'), 'new', t.title, '--type', t.type, '--points', String(t.points), '--json'];
      if (t.summary) args.push('--summary', t.summary);
      const raw = JSON.parse(runInWt(process.execPath, args));
      const out = raw.data ?? raw;
      const createdFile = resolve(worktree, out.file || out.path || join(project.backlog.dir, `${out.id.toLowerCase()}.md`));
      keyToId.set(t.key, out.id);
      createdIds.push(out.id);
      createdFiles.push(relative(realpathSync(worktree), realpathSync(createdFile)));
      if (t.kind) runInWt(process.execPath, [join(OPS, 'backlog_cli.mjs'), 'kind', out.id, t.kind]);
    }

    // 2. Wire resolved depends_on edges on child tasks
    for (const t of plan.tasks) {
      const resolvedDeps = t.depends_on.map((d) => keyToId.get(d) ?? d);
      if (!resolvedDeps.length) continue;
      const id = keyToId.get(t.key);
      const file = join(worktree, project.backlog.dir, `${id.toLowerCase()}.md`);
      const text = readFileSync(file, 'utf8');
      const updated = text.replace(/^depends_on:\s*\[.*\]$/m, `depends_on: [${resolvedDeps.join(', ')}]`);
      writeFileSync(file, updated, 'utf8');
    }

    // 3. Optionally create the EN- initiative umbrella linking all child tasks
    let initiativeId = null;
    if (plan.initiative) {
      const links = createdIds.map((id) => `- [${id}](${id.toLowerCase()}.md)`).join('\n');
      const summary = `${plan.initiative.summary ? `${plan.initiative.summary}\n\n` : ''}## Members\n\n${links}`;
      const args = [
        join(OPS, 'backlog_cli.mjs'), 'new', plan.initiative.title,
        '--type', 'EN', '--points', String(plan.initiative.points),
        '--depends-on', createdIds.join(','),
        '--summary', summary, '--json',
      ];
      const raw = JSON.parse(runInWt(process.execPath, args));
      const out = raw.data ?? raw;
      const initFile = resolve(worktree, out.file || out.path || join(project.backlog.dir, `${out.id.toLowerCase()}.md`));
      initiativeId = out.id;
      createdIds.unshift(out.id);
      createdFiles.unshift(relative(realpathSync(worktree), realpathSync(initFile)));
    }

    // 4. Validate the whole batch with backlog lint
    runInWt(process.execPath, [join(OPS, 'backlog_cli.mjs'), 'lint']);

    if (dryRun) {
      return { status: 'dry-run', taskId: initiativeId ?? createdIds[0], taskIds: createdIds, pr: null, url: null };
    }

    // 5. Commit explicit task files, push, and open ONE PR
    runInWt('git', ['add', '--', ...createdFiles]);
    const prTitle = plan.initiative ? `Mint initiative ${initiativeId}: ${plan.initiative.title}` : `Mint PM batch (${createdIds.length} tasks)`;
    const prBody = `Minted via \`orbit pm mint --plan\`.\n\n${createdIds.map((id) => `- ${id}`).join('\n')}\n`;
    runInWt('git', ['commit', '-m', `${prTitle}\n\n${prBody}`]);
    runInWt('git', ['push', '--set-upstream', 'origin', branch]);

    const repo = repository(main);
    const api = github(main, repo.nameWithOwner);
    const existing = findPullRequest(api, branch, project.base);
    const published = publishPullRequest({ api, pr: existing, base: project.base, branch, title: prTitle, body: prBody });
    const yolo = autonomy(main).yolo;
    const head = runInWt('git', ['rev-parse', 'HEAD']).trim();
    const lines = [];
    const report = { line: (s) => lines.push(s), update: () => {} };
    landPullRequest({ api, repo, pr: published, base: project.base, branch, head, yolo, authority: project.landing?.authority, report });
    return {
      status: yolo && project.landing?.authority !== 'lander' ? 'landed' : 'pr-open',
      taskId: initiativeId ?? createdIds[0],
      taskIds: createdIds,
      pr: published.number ?? null,
      url: published.url ?? null,
    };
  } finally {
    spawnSync('git', ['-C', main, 'worktree', 'remove', '--force', worktree], { encoding: 'utf8' });
    if (dryRun) spawnSync('git', ['-C', main, 'branch', '-D', branch], { encoding: 'utf8' });
  }
}

/** Monitor entrypoint executed inside the detached child process. */
export async function runMonitor(jobFile, { runWorker = null } = {}) {
  const job = JSON.parse(readFileSync(jobFile, 'utf8'));
  const save = (patch) => {
    Object.assign(job, patch, { updatedAt: new Date().toISOString() });
    writeAtomic(jobFile, `${JSON.stringify(job, null, 2)}\n`, { mode: 0o600 });
  };
  save({ pid: process.pid, status: 'running' });

  try {
    const project = loadProject(job.main);
    if (job.mode === 'batch') {
      const outcome = executeBatchPlan(job, { main: job.main, project, dryRun: Boolean(job.dryRun) });
      save({ ...outcome, endedAt: new Date().toISOString() });
      appendPmNotice(job.main, { jobId: job.id, status: outcome.status, title: job.title, taskId: outcome.taskId, taskIds: outcome.taskIds, pr: outcome.pr, url: outcome.url });
      return job;
    }

    // Single-task mode: run bounded headless worker to produce draft.md, then land via ops/mint_land.mjs
    const prompt = buildSingleMintPrompt({
      title: job.title, type: job.type, kind: job.kind,
      brief: job.brief, note: job.note, draftFile: job.draftFile, main: job.main,
    });
    if (runWorker) {
      await runWorker({ job, prompt });
    } else if (process.env.ORBIT_PM_MINT_STUB_DRAFT && existsSync(process.env.ORBIT_PM_MINT_STUB_DRAFT)) {
      writeFileSync(job.draftFile, readFileSync(process.env.ORBIT_PM_MINT_STUB_DRAFT, 'utf8'), 'utf8');
    } else {
      const inv = workerInvocation({
        provider: job.provider, prompt, main: job.main,
        budgetUsd: job.budgetUsd ?? DEFAULT_BUDGET_USD, profile: job.profile ?? null,
      });
      const res = await runBounded(inv.command, inv.args, {
        cwd: inv.cwd, timeoutMs: job.timeoutMs ?? DEFAULT_TIMEOUT_MS, logFile: job.logFile,
      });
      if (res.timedOut) throw new Error(`mint worker timed out after ${Math.round((job.timeoutMs ?? DEFAULT_TIMEOUT_MS) / 1000)}s`);
      if (res.error) throw res.error;
      if (res.code !== 0) throw new Error(`mint worker exited with code ${res.code}${res.signal ? ` (${res.signal})` : ''}`);
    }

    if (!existsSync(job.draftFile)) throw new Error('mint worker exited without writing draft.md');
    const landed = mintFrom({ from: job.draftFile, check: Boolean(job.dryRun), json: true, cwd: job.main });
    const status = job.dryRun ? 'dry-run' : (landed?.state === 'merged' ? 'landed' : 'pr-open');
    save({
      status,
      taskId: landed?.id ?? null,
      pr: landed?.pr?.number ?? null,
      url: landed?.pr?.url ?? null,
      endedAt: new Date().toISOString(),
    });
    appendPmNotice(job.main, {
      jobId: job.id, status, title: job.title,
      taskId: landed?.id ?? null, pr: landed?.pr?.number ?? null, url: landed?.pr?.url ?? null,
    });
    return job;
  } catch (error) {
    const message = error?.message || String(error);
    save({ status: 'failed', error: message, endedAt: new Date().toISOString() });
    appendPmNotice(job.main, { jobId: job.id, status: 'failed', title: job.title, error: message });
    process.exitCode = 1;
    return job;
  }
}

/** Validate and spawn a detached background mint job; returns the initial receipt immediately. */
export function startMintJob({
  cwd = process.cwd(), title = '', type = null, kind = null, brief = '', note = null,
  plan = null, provider = 'claude', profile = null, dryRun = false,
  timeoutMs = DEFAULT_TIMEOUT_MS, budgetUsd = DEFAULT_BUDGET_USD,
  env = process.env, spawnMonitor = true,
} = {}) {
  const root = topLevel(cwd);
  if (!root) throw new Error('orbit pm mint: run inside a git repository');
  const main = mainCheckout(root);
  if (!main) throw new Error('orbit pm mint: cannot resolve main checkout');
  if (where(main).state === 'installed' || where(cwd).state === 'installed') {
    throw new Error('orbit pm mint refuses the installed copy of Orbit');
  }
  const project = loadProject(main);
  if (!builtinBacklog(main, project.backlog)) {
    throw new Error('orbit pm mint requires Orbit\'s built-in backlog');
  }

  let validatedPlan = null;
  let effectiveTitle = String(title ?? '').trim();
  if (plan) {
    validatedPlan = validateMintPlan(plan);
    effectiveTitle ||= validatedPlan.initiative?.title || `batch-${validatedPlan.tasks.length}-tasks`;
  }
  if (!effectiveTitle) throw new Error('orbit pm mint: --title or --plan is required');
  if (type && !Object.hasOwn(TYPES, type)) throw new Error(`orbit pm mint: invalid --type ${type}`);

  // Concurrency & duplicate-slug guards
  const existing = readMintJobs(main, { env });
  if (existing.running.length >= MAX_CONCURRENT_MINTS) {
    throw new Error(`orbit pm mint: ${existing.running.length} mint job(s) already running (cap ${MAX_CONCURRENT_MINTS}); wait for one to finish`);
  }
  const slug = slugOf(effectiveTitle);
  const dup = existing.running.find((j) => j.slug === slug);
  if (dup) {
    throw new Error(`orbit pm mint: a mint job for "${effectiveTitle}" is already running (${dup.id})`);
  }

  // Opportunistic receipt pruning
  pruneMintReceipts(main, { env });

  const id = newJobId();
  const dir = join(mintsRoot(main, env), id);
  mkdirSync(dir, { recursive: true });
  const jobFile = join(dir, 'job.json');
  const draftFile = join(dir, 'draft.md');
  const logFile = join(dir, 'worker.log');
  writeFileSync(logFile, '', { mode: 0o600 });

  const job = {
    version: 1,
    id,
    mode: validatedPlan ? 'batch' : 'single',
    title: effectiveTitle,
    slug,
    type: type || null,
    kind: kind || null,
    brief: String(brief ?? ''),
    note: note || null,
    plan: validatedPlan,
    provider,
    profile: profile || null,
    dryRun: Boolean(dryRun),
    timeoutMs,
    budgetUsd,
    main,
    dir,
    draftFile,
    logFile,
    status: 'running',
    pid: null,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    endedAt: null,
    taskId: null,
    taskIds: null,
    pr: null,
    url: null,
    error: null,
  };
  writeAtomic(jobFile, `${JSON.stringify(job, null, 2)}\n`, { mode: 0o600 });

  if (spawnMonitor) {
    const fd = openSync(logFile, 'a');
    let child;
    try {
      child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--monitor', jobFile], {
        cwd: main, env, detached: true, stdio: ['ignore', fd, fd],
      });
    } finally { closeSync(fd); }
    job.pid = child.pid;
    writeAtomic(jobFile, `${JSON.stringify(job, null, 2)}\n`, { mode: 0o600 });
    child.unref();
  }
  return job;
}

export function renderMintJobs(mints) {
  const sections = [
    ['Running', mints.running],
    ['Failed', mints.failed],
    ['Recent (7d)', mints.recent],
  ];
  const lines = [];
  for (const [label, rows] of sections) {
    lines.push(`${label} (${rows.length}):`);
    if (!rows.length) { lines.push('  none'); continue; }
    for (const j of rows) {
      const ids = j.taskIds?.length ? j.taskIds.join(', ') : (j.taskId || '-');
      const extra = j.url ? ` · ${j.url}` : j.error ? ` · ${j.error}` : '';
      lines.push(`  ${j.id}  [${j.status}]  ${ids}  ${j.title}${extra}`);
    }
  }
  return lines.join('\n');
}

export async function main(argv) {
  const { values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      monitor: { type: 'string' },
      title: { type: 'string' },
      type: { type: 'string' },
      kind: { type: 'string' },
      brief: { type: 'string' },
      note: { type: 'string' },
      plan: { type: 'string' },
      provider: { type: 'string', default: 'claude' },
      profile: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      'timeout-ms': { type: 'string' },
      'budget-usd': { type: 'string' },
      list: { type: 'boolean', default: false },
      prune: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  if (values.monitor) {
    await runMonitor(values.monitor);
    return process.exitCode ?? 0;
  }

  const root = topLevel();
  const mainDir = root ? mainCheckout(root) : null;

  if (values.list || values.prune) {
    if (!mainDir) { console.error('orbit pm mints: run inside a git repository'); return 2; }
    const pruned = values.prune ? pruneMintReceipts(mainDir) : { pruned: 0 };
    const jobs = readMintJobs(mainDir);
    console.log(values.json ? JSON.stringify({ ...jobs, ...pruned }, null, 2) : renderMintJobs(jobs));
    return 0;
  }

  let brief = '';
  if (values.brief === '-') brief = readFileSync(0, 'utf8');
  else if (values.brief) brief = readFileSync(resolve(values.brief), 'utf8');

  let plan = null;
  if (values.plan) plan = JSON.parse(readFileSync(resolve(values.plan), 'utf8'));

  const job = startMintJob({
    title: values.title,
    type: values.type,
    kind: values.kind,
    brief,
    note: values.note,
    plan,
    provider: values.provider,
    profile: values.profile,
    dryRun: values['dry-run'],
    timeoutMs: values['timeout-ms'] ? Number(values['timeout-ms']) : DEFAULT_TIMEOUT_MS,
    budgetUsd: values['budget-usd'] ? Number(values['budget-usd']) : DEFAULT_BUDGET_USD,
  });

  if (values.json) {
    console.log(JSON.stringify({ jobId: job.id, status: job.status, mode: job.mode, title: job.title, pid: job.pid, dir: job.dir }, null, 2));
  } else {
    console.log(`Started background mint ${job.id} (${job.mode}): "${job.title}" (pid ${job.pid ?? 'pending'})`);
    console.log(`Check progress with \`orbit pm mints\`; completion will surface automatically in chat.`);
  }
  return 0;
}

if (isMain(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (e) { console.error(e.message || String(e)); process.exitCode = 1; }
}
