#!/usr/bin/env node
// pm_mint.mjs: detached, bounded background task minting for Orbit PM sessions.
//
// Supports:
//   - Single task: `orbit pm mint --title "<t>" [--type CODE] [--kind K] [--brief <file>|-] [--note <idea.md>] [--provider claude|codex|antigravity] [--profile <id>] [--dry-run] [--json]`
//   - Initiative batch (one PR): `orbit pm mint --plan <plan.json> [--provider ...] [--dry-run] [--json]`
//   - List/prune jobs: `orbit pm mints [--prune] [--clear-failed] [--json]`
//
// Returns a job receipt immediately (<100ms) so the PM conversation continues uninterrupted.
// The detached monitor bounds wall clock (10m) and Claude spend ($2), lands single tasks via
// ops/mint_land.mjs (1-file confinement + disposable worktree removal) and batches via one
// backlog-only PR, and writes a turn-boundary notice to <state>/pm/mints/notices.jsonl.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { isMain } from '../lib/is-main.mjs';
import { HOLD_RELEASE } from '../lib/antigravity-adapter.mjs';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';
import { loadProject, mainCheckout, topLevel } from '../plugin/lib/config.mjs';
import { where } from '../plugin/lib/installed.mjs';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { findPullRequest, github, landPullRequest, publishPullRequest, repository } from '../lib/backlog-land.mjs';
import { parseTask, rowOf } from '../lib/backlog-source.mjs';
import { appendPmNotice, consumePmNotices, formatPmNotices, MINT_LANDED, mintsRoot, staleMintFailure } from '../lib/pm-notices.mjs';
import { slugOf, cutMintWorktree } from './backlog_mint.mjs';
import { CODEX_DISABLE, sq } from './brainstorm.mjs';
import { TASK_ID, TYPES } from './backlog_cli.mjs';
import { formatPanelGateProvenance, mintFrom, verifySpecPanelGate } from './mint_land.mjs';
import { readiness } from './readiness.mjs';
import { readMintJobs } from '../lib/pm-snapshot.mjs';

export { appendPmNotice, consumePmNotices, formatPmNotices, mintsRoot };

const OPS = dirname(fileURLToPath(import.meta.url));
export const MAX_CONCURRENT_MINTS = 3;
export const MAX_BATCH_TASKS = 50;
export const DEFAULT_TIMEOUT_MS = 10 * 60_000;
export const DEFAULT_BUDGET_USD = 2;
export const RECEIPT_TTL_DAYS = 14;
const DAY_MS = 86_400_000;

function newJobId() {
  return `pm-mint-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
}

/** Validate a batch --plan JSON object: unique keys, non-empty titles, acyclic depends_on, optional spec/ACs and existing initiative members. */
export function validateMintPlan(plan) {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) throw new Error('mint plan must be a JSON object');
  const rawTasks = plan.tasks == null ? [] : plan.tasks;
  if (!Array.isArray(rawTasks)) throw new Error('mint plan tasks must be an array');
  const rawMembers = Array.isArray(plan.initiative?.members) ? plan.initiative.members.map((m) => String(m).trim().toUpperCase()).filter(Boolean) : [];
  for (const m of rawMembers) {
    if (!TASK_ID.test(m)) throw new Error(`invalid initiative member id: ${m}`);
  }
  if (rawTasks.length === 0 && rawMembers.length === 0) {
    throw new Error('mint plan must contain a non-empty tasks array (or initiative.members with existing task ids)');
  }
  if (rawTasks.length > MAX_BATCH_TASKS) throw new Error(`mint plan supports at most ${MAX_BATCH_TASKS} tasks per batch`);
  const keys = new Set();
  for (const t of rawTasks) {
    if (!t || typeof t !== 'object') throw new Error('each task in mint plan must be an object');
    if (typeof t.key !== 'string' || !/^[a-z0-9_-]{1,32}$/i.test(t.key)) throw new Error(`invalid task key: ${t.key}`);
    if (keys.has(t.key)) throw new Error(`duplicate task key in mint plan: ${t.key}`);
    keys.add(t.key);
    if (typeof t.title !== 'string' || !t.title.trim()) throw new Error(`task ${t.key} needs a title`);
    if (t.type != null && !Object.hasOwn(TYPES, t.type)) throw new Error(`task ${t.key} has invalid type: ${t.type}`);
    if (t.spec != null && (typeof t.spec !== 'object' || Array.isArray(t.spec))) throw new Error(`task ${t.key} spec must be an object`);
    if (t.acceptance_criteria != null && !Array.isArray(t.acceptance_criteria)) throw new Error(`task ${t.key} acceptance_criteria must be an array`);
  }
  // Cycle detection over local keys
  const visiting = new Set(), visited = new Set();
  const byKey = new Map(rawTasks.map((t) => [t.key, t]));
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
  if (plan.panelNote !== undefined && plan.panelNote !== null && (typeof plan.panelNote !== 'string' || !plan.panelNote.trim())) {
    throw new Error('mint plan panelNote must be a non-empty file path string');
  }
  if (plan.allowDegraded !== undefined && plan.allowDegraded !== null && (typeof plan.allowDegraded !== 'string' || !plan.allowDegraded.trim())) {
    throw new Error('mint plan allowDegraded must be a non-empty reason string');
  }
  if (plan.skipPanel !== undefined && plan.skipPanel !== null && (typeof plan.skipPanel !== 'string' || !plan.skipPanel.trim())) {
    throw new Error('mint plan skipPanel must be a non-empty reason string');
  }
  for (const k of keys) dfs(k);
  return {
    ...(plan.panelNote ? { panelNote: plan.panelNote.trim() } : {}),
    ...(plan.allowDegraded ? { allowDegraded: plan.allowDegraded.trim() } : {}),
    ...(plan.skipPanel ? { skipPanel: plan.skipPanel.trim() } : {}),
    initiative: plan.initiative && typeof plan.initiative === 'object' && plan.initiative.title
      ? {
          title: String(plan.initiative.title).trim(),
          summary: String(plan.initiative.summary ?? '').trim(),
          points: Number(plan.initiative.points) || 2,
          members: [...new Set(rawMembers)],
        }
      : null,
    tasks: rawTasks.map((t) => ({
      key: t.key,
      title: String(t.title).trim(),
      type: t.type || 'NF',
      kind: t.kind || 'feature',
      points: Number(t.points) || 2,
      summary: String(t.summary ?? '').trim(),
      depends_on: Array.isArray(t.depends_on) ? t.depends_on.map(String) : [],
      ...(t.spec ? { spec: t.spec } : {}),
      ...(t.acceptance_criteria ? { acceptance_criteria: t.acceptance_criteria } : {}),
    })),
  };
}

/** Build the single-task headless worker prompt instructing it to write one validated draft.md. */
export function buildSingleMintPrompt({ title, type, kind, brief, note, draftFile, main }) {
  const mintSkill = readFileSync(new URL('../plugin/skills/orbit-mint/SKILL.md', import.meta.url), 'utf8')
    .replace(/^---\n[\s\S]*?\n---\n/, '').trim();
  return [
    `You are a scoped Orbit background minting worker for ${main}.`,
    `Your ONLY job is to research the codebase and backlog (read-only), then write ONE finished Orbit backlog task draft to: ${draftFile}`,
    `Do NOT edit any repository files, do NOT run git commit/push/worktree commands, and do NOT open a pull request. The host lands ${draftFile} via \`orbit mint --from\`.`,
    '',
    `Task request:`,
    `- Title: ${title}`,
    ...(type ? [`- Type: ${type}`] : []),
    ...(kind ? [`- Kind: ${kind}`] : []),
    ...(note ? [`- Source idea note (read and carry relevant Operator/Agent decision lines verbatim): ${resolve(main, note)}`] : []),
    ...(brief ? ['', 'Context / decisions from PM session:', brief] : []),
    '',
    'Follow the unallocated draft path below. Write Markdown with YAML frontmatter, using `id: MINT-ID`, `owner: agent` and `stream: implement`. The host handles allocation, validation and landing.',
    `For the skill’s $ORBIT_HOME paths, use ${resolve(OPS, '..')}.`,
    '',
    '## Shared orbit-mint skill',
    '',
    mintSkill,
  ].join('\n');
}

/** Build the provider CLI command + argv for a scoped headless mint turn. */
export function workerInvocation({ provider = 'claude', prompt, main, jobDir, budgetUsd = DEFAULT_BUDGET_USD, profile = null }) {
  if ((provider === 'claude' || provider === 'codex') && !isAbsolute(jobDir ?? '')) {
    throw new Error('pm mint: worker write confinement requires an absolute job directory');
  }
  if (provider === 'claude') {
    const guard = [process.execPath, join(OPS, 'brainstorm.mjs'), 'edit-guard', '--allow', jobDir].map(sq).join(' ');
    const settings = {
      permissions: { allow: ['Read(//**)', 'Edit(./draft.md)'], blockWritesOutsideWorkingDirectories: true },
      hooks: { PreToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command: `${guard} || exit 2` }] }] },
    };
    return {
      command: 'claude',
      args: [
        '-p', prompt,
        '--output-format', 'json',
        '--permission-mode', 'dontAsk', '--tools', 'Read,Glob,Grep,Write',
        '--setting-sources', '', '--settings', JSON.stringify(settings),
        '--strict-mcp-config', '--disable-slash-commands',
        '--max-budget-usd', String(budgetUsd),
        '--no-session-persistence',
        '--no-chrome',
      ],
      cwd: jobDir,
    };
  }
  if (provider === 'codex') {
    return {
      command: 'codex',
      args: [
        '--no-daemon', 'exec', '--json', '--ephemeral', '-C', jobDir, '--skip-git-repo-check',
        '--ignore-user-config', '--ignore-rules',
        '-c', 'default_permissions="orbit_mint"', '-c', 'permissions.orbit_mint.extends=":read-only"',
        // The only project root is -C. A literal path here would parse brackets in directory names as a glob.
        '-c', 'permissions.orbit_mint.filesystem={":project_roots"="write"}',
        '-c', 'approval_policy="never"', '-c', 'mcp_servers={}',
        ...[...CODEX_DISABLE, 'plugins', 'remote_plugin', 'hooks', 'image_generation'].flatMap(f => ['--disable', f]),
        ...CODEX_CONTRACT, '--', prompt,
      ],
      cwd: jobDir,
    };
  }
  if (provider === 'antigravity') {
    const args = ['-p', prompt, '--output-format', 'stream-json', '--dangerously-skip-permissions'];
    if (profile) args.push('--model', profile);
    return { command: 'agy', args, cwd: main };
  }
  throw new Error(`pm mint: unsupported provider "${provider}" (expected claude, codex or antigravity)`);
}

/**
 * Prune mint receipts: landed and dry-run ones older than maxAgeDays; failed and crashed ones older than maxAgeDays,
 * dry-run probes, and failures a later mint of the same slug landed past; with clearFailed, every failed or crashed
 * receipt. A running receipt is never pruned, nor a corrupt one.
 */
export function pruneMintReceipts(main, { env = process.env, now = Date.now(), maxAgeDays = RECEIPT_TTL_DAYS, clearFailed = false } = {}) {
  const root = mintsRoot(main, env);
  if (!existsSync(root)) return { pruned: 0 };
  const receipts = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = join(root, entry.name);
    const file = join(dir, 'job.json');
    if (!existsSync(file)) continue;
    try {
      const job = JSON.parse(readFileSync(file, 'utf8'));
      if (job && typeof job === 'object') receipts.push({ dir, job });
    } catch { /* skip corrupt */ }
  }
  const jobs = receipts.map((r) => r.job);
  let pruned = 0;
  for (const { dir, job } of receipts) {
    const endedMs = Date.parse(job.endedAt ?? job.startedAt ?? '');
    const expired = Number.isFinite(endedMs) && now - endedMs > maxAgeDays * DAY_MS;
    const drop = MINT_LANDED.has(job.status) || job.status === 'dry-run' ? expired
      : job.status === 'failed' || job.status === 'crashed' ? clearFailed || expired || staleMintFailure(job, jobs)
        : false;
    if (!drop) continue;
    rmSync(dir, { recursive: true, force: true });
    pruned++;
  }
  return { pruned };
}

// Mint subprocesses are workers, not interactive PM sessions. Keep the parent's role intact.
function mintWorkerEnv(env, provider) {
  const childEnv = { ...env };
  delete childEnv.ORBIT_SESSION_ROLE;
  if (provider === 'antigravity') {
    childEnv.AGY_CLI_DISABLE_AUTO_UPDATE = env.AGY_CLI_DISABLE_AUTO_UPDATE || HOLD_RELEASE.AGY_CLI_DISABLE_AUTO_UPDATE;
  }
  return childEnv;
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

function mapLandStatus(state) {
  if (state === 'merged') return 'landed';
  if (state === 'merge-queued' || state === 'lander-queued') return state;
  return 'pr-open';
}

function patchTaskFrontmatter(file, patch) {
  const text = readFileSync(file, 'utf8');
  const m = /^---\n([\s\S]*?)\n---(\n[\s\S]*)?$/.exec(text);
  if (!m) throw new Error(`cannot parse frontmatter of ${file}`);
  const fm = parseYaml(m[1]) || {};
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) fm[k] = v;
  }
  const body = m[2] ?? '\n';
  writeFileSync(file, `---\n${stringifyYaml(fm, { lineWidth: 0 })}---${body}`, 'utf8');
}

/** Execute a cohesive batch mint (--plan) inside one disposable worktree and open ONE backlog PR. */
function executeBatchPlan(job, { main, project, dryRun }) {
  const plan = validateMintPlan(job.plan);
  const memberCount = new Set([...(plan.initiative?.members ?? []), ...plan.tasks.map((t) => t.key)]).size;
  const panelGate = verifySpecPanelGate({
    enabled: project.socrates?.specPanelGate === true,
    tasks: plan.tasks,
    initiative: plan.initiative,
    memberCount,
    note: job.note ?? plan.panelNote ?? null,
    allowDegraded: job.allowDegraded ?? plan.allowDegraded ?? null,
    skipPanel: job.skipPanel ?? plan.skipPanel ?? null,
    main,
    ideas: process.env.ORBIT_IDEAS || project.ideas,
    cwd: main,
    env: process.env,
  });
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
    const createdTasks = [];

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
      createdTasks.push({ t, id: out.id, file: createdFile });
      // Only run `backlog_cli.mjs kind` (which adds starter spec + template defaults) when the plan did not supply explicit criteria/spec.
      if (t.kind && !t.acceptance_criteria && !t.spec) {
        runInWt(process.execPath, [join(OPS, 'backlog_cli.mjs'), 'kind', out.id, t.kind]);
      }
    }

    // 2. Wire resolved depends_on edges, kind, spec, and acceptance_criteria on child tasks
    for (const { t, file } of createdTasks) {
      const resolvedDeps = t.depends_on.map((d) => keyToId.get(d) ?? d);
      const patch = {};
      if (resolvedDeps.length) patch.depends_on = resolvedDeps;
      if (t.acceptance_criteria || t.spec) {
        if (t.kind) patch.kind = t.kind;
        if (t.spec) patch.spec = t.spec;
        if (t.acceptance_criteria) patch.acceptance_criteria = t.acceptance_criteria;
      }
      if (Object.keys(patch).length) patchTaskFrontmatter(file, patch);
    }

    // 3. Optionally create the EN- initiative umbrella linking existing + new member tasks
    let initiativeId = null;
    if (plan.initiative) {
      const allMemberIds = [...new Set([...(plan.initiative.members ?? []), ...createdIds])];
      const links = allMemberIds.map((id) => `- [${id}](${id.toLowerCase()}.md)`).join('\n');
      const summary = `${plan.initiative.summary ? `${plan.initiative.summary}\n\n` : ''}## Members\n\n${links}`;
      const args = [
        join(OPS, 'backlog_cli.mjs'), 'new', plan.initiative.title,
        '--type', 'EN', '--points', String(plan.initiative.points),
        '--depends-on', allMemberIds.join(','),
        '--summary', summary, '--json',
      ];
      const raw = JSON.parse(runInWt(process.execPath, args));
      const out = raw.data ?? raw;
      const initFile = resolve(worktree, out.file || out.path || join(project.backlog.dir, `${out.id.toLowerCase()}.md`));
      initiativeId = out.id;
      createdIds.unshift(out.id);
      createdFiles.unshift(relative(realpathSync(worktree), realpathSync(initFile)));
    }

    // 4. Validate the whole batch with backlog lint (and drain readiness when explicit spec/ACs were provided)
    runInWt(process.execPath, [join(OPS, 'backlog_cli.mjs'), 'lint']);
    const requireSpec = project.backlog?.requireSpec === true;
    for (const { t, id, file } of createdTasks) {
      if (!t.spec && !t.acceptance_criteria) continue;
      const parsed = parseTask(readFileSync(file, 'utf8'));
      const row = rowOf(parsed.fm, parsed.body, file, null);
      const check = readiness(row, { requireSpec });
      if (!check.ready) {
        throw new Error(`task ${id} (${t.key}) failed drain readiness: ${check.reasons.map((r) => `${r.code}: ${r.detail}`).join('; ')}`);
      }
    }

    if (dryRun) {
      return { status: 'dry-run', taskId: initiativeId ?? createdIds[0], taskIds: createdIds, pr: null, url: null, ...(panelGate.required ? { panelGate } : {}) };
    }

    // 5. Commit explicit task files, push, and open ONE PR
    runInWt('git', ['add', '--', ...createdFiles]);
    const prTitle = plan.initiative ? `Mint initiative ${initiativeId}: ${plan.initiative.title}` : `Mint PM batch (${createdIds.length} tasks)`;
    const gateProvenance = formatPanelGateProvenance(panelGate);
    const prBody = `Minted via \`orbit pm mint --plan\`.\n\n${createdIds.map((id) => `- ${id}`).join('\n')}${gateProvenance ? `\n\n${gateProvenance}` : ''}\n`;
    runInWt('git', ['commit', '-m', `${prTitle}\n\n${prBody}`]);
    runInWt('git', ['push', '--set-upstream', 'origin', branch]);

    const repo = repository(main);
    const api = github(main, repo.nameWithOwner);
    const existing = findPullRequest(api, branch, project.base);
    const published = publishPullRequest({ api, pr: existing, base: project.base, branch, title: prTitle, body: prBody });
    const yolo = autonomy(main).yolo;
    const head = runInWt('git', ['rev-parse', 'HEAD']).trim();
    const lines = [];
    let landState = 'proposed';
    const report = { line: (s) => lines.push(s), update: (patch) => { if (patch?.state) landState = patch.state; } };
    landPullRequest({ api, repo, pr: published, base: project.base, branch, head, yolo, authority: project.landing?.authority, land: project.commands?.land, cwd: main, report });
    return {
      status: mapLandStatus(landState),
      taskId: initiativeId ?? createdIds[0],
      taskIds: createdIds,
      pr: published.number ?? null,
      url: published.url ?? null,
      ...(panelGate.required ? { panelGate } : {}),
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
        provider: job.provider, prompt, main: job.main, jobDir: job.dir,
        budgetUsd: job.budgetUsd ?? DEFAULT_BUDGET_USD, profile: job.profile ?? null,
      });
      const res = await runBounded(inv.command, inv.args, {
        cwd: inv.cwd, env: mintWorkerEnv(process.env, job.provider), timeoutMs: job.timeoutMs ?? DEFAULT_TIMEOUT_MS, logFile: job.logFile,
      });
      if (res.timedOut) throw new Error(`mint worker timed out after ${Math.round((job.timeoutMs ?? DEFAULT_TIMEOUT_MS) / 1000)}s`);
      if (res.error) throw res.error;
      if (res.code !== 0) throw new Error(`mint worker exited with code ${res.code}${res.signal ? ` (${res.signal})` : ''}`);
    }

    if (!existsSync(job.draftFile)) throw new Error('mint worker exited without writing draft.md');
    const landed = mintFrom({
      from: job.draftFile,
      note: job.note ?? null,
      allowDegraded: job.allowDegraded ?? null,
      skipPanel: job.skipPanel ?? null,
      check: Boolean(job.dryRun),
      json: true,
      cwd: job.main,
    });
    const status = job.dryRun ? 'dry-run' : mapLandStatus(landed?.state);
    const prNum = typeof landed?.pr === 'number' ? landed.pr : (landed?.pr?.number ?? null);
    const prUrl = landed?.url ?? landed?.pr?.url ?? null;
    save({
      status,
      taskId: landed?.id ?? null,
      pr: prNum,
      url: prUrl,
      ...(landed?.panelGate ? { panelGate: landed.panelGate } : {}),
      endedAt: new Date().toISOString(),
    });
    appendPmNotice(job.main, {
      jobId: job.id, status, title: job.title,
      taskId: landed?.id ?? null, pr: prNum, url: prUrl,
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
  allowDegraded = null, skipPanel = null, platform = process.platform,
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
    // A lone task without an initiative names the job; several are a batch.
    effectiveTitle ||= validatedPlan.initiative?.title
      || (validatedPlan.tasks.length === 1 ? String(validatedPlan.tasks[0].title).trim() : `batch-${validatedPlan.tasks.length}-tasks`);
  }
  if (!effectiveTitle) throw new Error('orbit pm mint: --title or --plan is required');
  if (type && !Object.hasOwn(TYPES, type)) throw new Error(`orbit pm mint: invalid --type ${type}`);

  const effectiveNote = note || validatedPlan?.panelNote || null;
  const effectiveAllowDegraded = allowDegraded ?? validatedPlan?.allowDegraded ?? null;
  const effectiveSkipPanel = skipPanel ?? validatedPlan?.skipPanel ?? null;
  const ideas = env.ORBIT_IDEAS || project.ideas;
  const memberCount = validatedPlan
    ? new Set([...(validatedPlan.initiative?.members ?? []), ...validatedPlan.tasks.map((t) => t.key)]).size
    : 1;
  const panelGate = verifySpecPanelGate({
    enabled: project.socrates?.specPanelGate === true,
    tasks: validatedPlan ? validatedPlan.tasks : [{ type: type || null, kind: kind || null }],
    initiative: validatedPlan?.initiative ?? null,
    memberCount,
    note: effectiveNote,
    allowDegraded: effectiveAllowDegraded,
    skipPanel: effectiveSkipPanel,
    main,
    ideas,
    cwd,
    env,
    platform,
  });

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
    note: panelGate.notePath ?? effectiveNote,
    allowDegraded: effectiveAllowDegraded,
    skipPanel: effectiveSkipPanel,
    panelGate: panelGate.required ? panelGate : null,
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
        cwd: main, env: mintWorkerEnv(env), detached: true, stdio: ['ignore', fd, fd],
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
      'allow-degraded': { type: 'string' },
      'skip-panel': { type: 'string' },
      plan: { type: 'string' },
      provider: { type: 'string', default: 'claude' },
      profile: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      'timeout-ms': { type: 'string' },
      'budget-usd': { type: 'string' },
      list: { type: 'boolean', default: false },
      prune: { type: 'boolean', default: false },
      'clear-failed': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  if (values.monitor) {
    await runMonitor(values.monitor);
    return process.exitCode ?? 0;
  }

  const root = topLevel();
  const mainDir = root ? mainCheckout(root) : null;

  if (values.list || values.prune || values['clear-failed']) {
    if (!mainDir) { console.error('orbit pm mints: run inside a git repository'); return 2; }
    const clearFailed = values['clear-failed'];
    const pruned = values.prune || clearFailed ? pruneMintReceipts(mainDir, { clearFailed }) : { pruned: 0 };
    const jobs = readMintJobs(mainDir);
    console.log(values.json ? JSON.stringify({ ...jobs, ...pruned }, null, 2) : renderMintJobs(jobs));
    return 0;
  }

  let brief = '';
  if (values.brief === '-') brief = readFileSync(0, 'utf8');
  else if (values.brief) brief = readFileSync(resolve(values.brief), 'utf8');

  let plan = null;
  if (values.plan === '-') plan = JSON.parse(readFileSync(0, 'utf8'));
  else if (values.plan) plan = JSON.parse(readFileSync(resolve(values.plan), 'utf8'));

  const job = startMintJob({
    title: values.title,
    type: values.type,
    kind: values.kind,
    brief,
    note: values.note,
    allowDegraded: values['allow-degraded'] ?? null,
    skipPanel: values['skip-panel'] ?? null,
    plan,
    provider: values.provider,
    profile: values.profile,
    dryRun: values['dry-run'],
    timeoutMs: values['timeout-ms'] ? Number(values['timeout-ms']) : DEFAULT_TIMEOUT_MS,
    budgetUsd: values['budget-usd'] ? Number(values['budget-usd']) : DEFAULT_BUDGET_USD,
  });

  if (values.json) {
    console.log(JSON.stringify({
      jobId: job.id, status: job.status, mode: job.mode, title: job.title, pid: job.pid, dir: job.dir,
      ...(job.panelGate?.required ? { panelGate: job.panelGate } : {}),
    }, null, 2));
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
