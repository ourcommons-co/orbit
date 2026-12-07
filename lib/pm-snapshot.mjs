// pm-snapshot.mjs: unified read-only Project Manager status aggregator & compact Project Pulse renderer.
// Composes existing Orbit inspectors (backlog, deliveryMap, drains, agent_holds, status, systems_state,
// backlog_refresh, pm-mint receipts) without ever cd-ing into another session's worktree or mutating state.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { loadProject, mainCheckout, homeRelative, topLevel } from '../plugin/lib/config.mjs';
import { builtinBacklog } from './builtin-backlog.mjs';
import { githubWaitFacts } from './backlog-wait-facts.mjs';
import { waitLedger, actionable, blockers as findBlockers, parseTask, rowOf, unblockers as findUnblockers } from './backlog-source.mjs';
import { deliveryMap } from '../ops/delivery_map.mjs';
import { blockerMap } from '../ops/backlog_map.mjs';
import { piles as refreshPiles } from '../ops/backlog_refresh.mjs';
import { collect as collectAgentHolds } from '../ops/agent_holds.mjs';
import { collectSystemsState } from '../ops/systems_state.mjs';
import { drainState, loopAlive, openHold, openInboxQuestions, quarantinedTasks, readDrains, seatEscalations, tripwireEvents } from '../ops/drain_view.mjs';
import { inspectIntegrationReview } from '../ops/drain_integration_review.mjs';
import { linkedWorktrees } from '../ops/worktree_footprint.mjs';
import { status as orbitStatus } from '../ops/status.mjs';
import { readDecisions, readLastSession, scanIdeaNotes } from './pm-notebook.mjs';
import { staleMintFailure } from './pm-notices.mjs';
import { behindWhat, installedBehind } from '../plugin/lib/installed-behind.mjs';

const attempt = (fn) => { try { return fn(); } catch (e) { return { unavailable: e.message || String(e) }; } };
const stateDirOf = (main, env = process.env) => (env?.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(main, '.orbit'));

function gitOut(cwd, args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', timeout: 8000 });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** Resolve a git ref (HEAD or refs/...) directly from .git without spawning git. */
function resolveGitDir(repoDir) {
  const dotGit = join(repoDir, '.git');
  if (!existsSync(dotGit)) return null;
  try {
    const raw = readFileSync(dotGit, 'utf8').trim();
    const m = raw.match(/^gitdir:\s*(.+)$/);
    if (m) return resolve(repoDir, m[1].trim());
  } catch { /* dotGit is a directory */ }
  return dotGit;
}

function readGitRefShort(repoDir, ref) {
  const gitDir = resolveGitDir(repoDir);
  if (!gitDir) return null;
  const readRef = (name, depth = 0) => {
    if (depth > 4) return null;
    const file = join(gitDir, name);
    if (existsSync(file)) {
      try {
        const text = readFileSync(file, 'utf8').trim();
        if (text.startsWith('ref:')) return readRef(text.slice(4).trim(), depth + 1);
        if (/^[0-9a-f]{7,40}$/i.test(text)) return text.slice(0, 7);
      } catch { /* ignore */ }
    }
    const commonDirFile = join(gitDir, 'commondir');
    const commonDir = existsSync(commonDirFile)
      ? resolve(gitDir, readFileSync(commonDirFile, 'utf8').trim())
      : gitDir;
    const commonRef = join(commonDir, name);
    if (commonRef !== file && existsSync(commonRef)) {
      try {
        const text = readFileSync(commonRef, 'utf8').trim();
        if (/^[0-9a-f]{7,40}$/i.test(text)) return text.slice(0, 7);
      } catch { /* ignore */ }
    }
    const packed = join(commonDir, 'packed-refs');
    if (existsSync(packed)) {
      try {
        for (const line of readFileSync(packed, 'utf8').split('\n')) {
          if (!line || line.startsWith('#') || line.startsWith('^')) continue;
          const [sha, target] = line.trim().split(/\s+/);
          if (target === name && /^[0-9a-f]{7,40}$/i.test(sha)) return sha.slice(0, 7);
        }
      } catch { /* ignore */ }
    }
    return null;
  };
  return readRef(ref);
}

/** Read all tasks (open + closed/archived) from the built-in backlog folder, read-only. */
export function readAllBuiltinTasks(main, backlogDir) {
  const root = join(main, backlogDir);
  if (!existsSync(root)) return [];
  const tasks = [];
  const loadDir = (dir, archived) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name === 'README.md') continue;
      const full = join(dir, entry.name);
      try {
        const parsed = parseTask(readFileSync(full, 'utf8'));
        if (!parsed.fm?.id) continue;
        const row = rowOf(parsed.fm, parsed.body, full, null);
        tasks.push({ ...row, archived, file: full, summary: parsed.body ?? '' });
      } catch { /* skip malformed file; lint reports it */ }
    }
  };
  loadDir(root, false);
  loadDir(join(root, 'archive'), true);
  return tasks;
}

/** Read tasks from a custom (non-built-in) backlog CLI via its list/blockers/unblockers JSON contract. */
function readCustomBacklog(main, backlog, env) {
  const runCli = (args) => {
    const cli = resolve(main, backlog.cli);
    const r = cli.endsWith('.mjs')
      ? spawnSync(process.execPath, [cli, ...args], { cwd: main, encoding: 'utf8', timeout: 15_000, maxBuffer: 16 * 1024 * 1024 })
      : spawnSync(cli, args, { cwd: main, encoding: 'utf8', timeout: 15_000, maxBuffer: 16 * 1024 * 1024 });
    if (r.status !== 0) throw new Error((r.stderr || r.error?.message || `exit ${r.status}`).trim());
    const payload = JSON.parse(r.stdout);
    if (payload?.ok === false) {
      throw new Error(typeof payload.error === 'string' ? payload.error : payload.error?.message || 'custom backlog query failed');
    }
    return payload && !Array.isArray(payload) && Object.hasOwn(payload, 'data') ? payload.data : payload;
  };
  const rows = (payload) => Array.isArray(payload) ? payload : [];
  const isOpen = (row) => !row.archived && row.status !== 'DONE' && row.status !== 'WONTFIX';
  const listed = rows(runCli(['list', '--json']));
  const open = listed.filter(isOpen);
  const allRows = attempt(() => runCli(['list', '--all', '--json']));
  const byId = new Map([...rows(allRows), ...listed].map((row) => [row.id, row]));
  // Older CLIs may reject --all or silently ignore it. Only probe missing ended initiatives.
  const probed = new Set();
  for (const d of readDrains(stateDirOf(main, env))) {
    const id = d.meta?.initiative;
    if (!d.meta?.ended || !id || byId.has(id) || probed.has(id)) continue;
    probed.add(id);
    const row = attempt(() => runCli(['show', id, '--json']));
    if (row?.id === id) byId.set(id, row);
  }
  const blocked = attempt(() => runCli(['blockers', '--json']));
  const unblocks = attempt(() => runCli(['unblockers', '--json']));
  return { all: [...byId.values()], open, blockers: rows(blocked), unblockers: rows(unblocks), custom: true };
}

/** Read background PM mint job receipts from <state>/pm/mints/. */
export function readMintJobs(main, { env = process.env, now = Date.now() } = {}) {
  const root = join(stateDirOf(main, env), 'pm', 'mints');
  if (!existsSync(root)) return { running: [], recent: [], failed: [] };
  let entries = [];
  try { entries = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()); } catch { return { running: [], recent: [], failed: [] }; }
  const jobs = [];
  for (const e of entries) {
    const file = join(root, e.name, 'job.json');
    if (!existsSync(file)) continue;
    try {
      const job = JSON.parse(readFileSync(file, 'utf8'));
      if (!job || typeof job !== 'object') continue;
      // Check liveness for jobs still marked running
      if (job.status === 'running' && Number.isInteger(job.pid)) {
        let alive = true;
        try { process.kill(job.pid, 0); } catch (err) { if (err.code === 'ESRCH') alive = false; }
        if (!alive) job.status = 'crashed';
      }
      jobs.push(job);
    } catch { /* skip corrupt receipt */ }
  }
  jobs.sort((a, b) => String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? '')));
  const running = jobs.filter((j) => j.status === 'running');
  const failed = jobs.filter((j) => (j.status === 'failed' || j.status === 'crashed') && !staleMintFailure(j, jobs));
  const recent = jobs.filter((j) => (['landed', 'pr-open', 'merge-queued', 'lander-queued', 'dry-run'].includes(j.status))
    && (!j.endedAt || now - Date.parse(j.endedAt) <= 7 * 86_400_000));
  return { running, recent, failed };
}

/**
 * Each drain's state for pm status. An ended drain is judged by drainState over the backlog's rows (`byId`), as HOME's
 * DRAIN row is, so a closed initiative or leftovers that landed since read complete in both.
 */
function summarizeDrains(main, env, byId) {
  const drains = readDrains(stateDirOf(main, env));
  return drains.map((d) => {
    const alive = !d.meta?.ended && loopAlive(d.meta, d.meta?.initiative);
    const hold = openHold(d.log);
    const questions = d.meta?.ended ? [] : openInboxQuestions(d);
    const seatHolds = seatEscalations(d, { byId });
    const quarantined = quarantinedTasks(d);
    const tripwires = tripwireEvents(d);
    const liveCount = (d.attempts ?? []).filter((a) => a.outcome === 'live' || a.outcome === 'launching').length;
    const judged = d.meta?.ended ? drainState(d, { byId }) : null;
    if (judged && byId?.get(String(d.meta.initiative).toUpperCase())?.archived) judged.word = 'complete';
    const state = alive ? (d.stop ? 'stopping' : hold ? 'holding' : 'live')
      : judged ? judged.word
        : d.report ? (d.report.complete ? 'complete' : 'ended-incomplete') : 'stalled';
    const review = inspectIntegrationReview(d.dir);
    const integrationReview = review.status === 'absent' ? null : {
      status: review.status,
      verdict: review.status === 'valid' ? review.record.verdict : 'unreadable',
      findings: review.status === 'valid' ? review.record.findings.length : 0,
      code: review.status === 'valid' ? (review.record.unavailable_reason?.code ?? null) : 'record-unreadable',
      reason: review.status === 'valid'
        ? (review.record.unavailable_reason?.detail ?? review.record.unavailable_reason?.code ?? null)
        : review.error,
      record: review.file,
      markdown: existsSync(review.markdownFile) ? review.markdownFile : null,
    };
    return {
      id: d.id,
      initiative: d.meta?.initiative ?? d.id.toUpperCase(),
      state,
      alive,
      liveWorkers: liveCount,
      started: d.meta?.started ?? null,
      ended: d.meta?.ended ?? null,
      hold: hold ? { reasons: hold.reasons ?? [], at: hold.at ?? null } : null,
      questions,
      seatEscalations: seatHolds,
      quarantined,
      tripwires: tripwires.length,
      ...(state === 'ended' && { leftovers: {
        failed: judged.overlay.counts.failed ?? 0,
        blocked: judged.overlay.counts.blocked ?? 0,
        pending: judged.overlay.counts.pending ?? 0,
      } }),
      failedTasks: Array.isArray(d.report?.failed) ? d.report.failed.map((f) => f.id ?? f.task ?? f) : [],
      ...(integrationReview ? { integrationReview } : {}),
    };
  });
}

function summarizeAgents(main, trees, env) {
  return attempt(() => {
    const res = collectAgentHolds({ worktrees: trees, main, env });
    const agents = [...res.agents.values()].map((a) => ({
      key: a.key,
      tool: a.tool,
      pid: a.pid,
      kind: a.kind,
      status: a.status || 'unknown',
      cwd: a.cwd,
      name: a.name || '',
      helpers: a.helpers ?? [],
    }));
    const holds = [...res.holds.values()].map((h) => ({ wt: h.wt, key: h.key, how: h.how }));
    return { agents, holds, waiting: agents.filter((a) => a.status === 'waiting') };
  });
}

function gitLogRange(main, fromSha, toSha, limit = 10) {
  if (!fromSha || !toSha || fromSha === toSha) return [];
  const raw = gitOut(main, ['log', '--oneline', `-n`, String(limit), `${fromSha}..${toSha}`]);
  return raw ? raw.split('\n').filter(Boolean) : [];
}

/**
 * The installed Orbit copy's lag from the shared advisory cache (plugin/lib/installed-behind.mjs): filesystem only,
 * no git and no network, and the target is the eligible version ops/version.mjs chose when the cache was refreshed.
 * Null when no copy is installed or the cache is cold, stale or unreadable.
 */
function installedLag({ home, env, now }) {
  const s = installedBehind({ cachedOnly: true, home, env, now });
  if (!Number.isSafeInteger(s?.behind)) return null;
  return { behind: s.behind, target: s.target ?? null, branch: s.branch ?? null, blocked: Boolean(s.blocked), checkedAt: new Date(s.checkedAt).toISOString() };
}

/** GitHub metadata only: issue bodies/comments are read on demand by the PM, never executed. */
function readGithubIssues(main, env, gh) {
  const query = (args) => {
    const r = gh('gh', args, { cwd: main, env, encoding: 'utf8', timeout: 8000, maxBuffer: 4 * 1024 * 1024 });
    if (r.status !== 0) throw new Error((r.stderr || r.error?.message || `gh exited ${r.status}`).trim());
    const rows = JSON.parse(r.stdout);
    if (!Array.isArray(rows)) throw new Error('invalid GitHub list response');
    return rows;
  };
  return attempt(() => {
    const issues = query(['issue', 'list', '--state', 'open', '--limit', '50', '--json', 'number,title,labels,createdAt,url']);
    if (issues.some((i) => !Number.isSafeInteger(i?.number) || i.number < 1 || typeof i.title !== 'string' || typeof i.url !== 'string')) {
      throw new Error('invalid GitHub issue metadata');
    }
    // Status lists only the current author's PRs and omits issue links. Query all authors here.
    const prs = issues.length ? attempt(() => query(['pr', 'list', '--state', 'open', '--limit', '1000', '--json', 'title,body,closingIssuesReferences'])) : [];
    return { issues, prs };
  });
}

function taskReferencesIssue(task, issue) {
  const text = [task.title, task.summary, task.body, JSON.stringify(task)].filter(Boolean).join('\n');
  // Match a local #number or this issue's full URL, never #12 inside #123 or another repo's #12.
  return new RegExp(`(^|[\\s(\\[])#${issue.number}(?![\\w])`, 'm').test(text)
    || text.split(issue.url).slice(1).some((suffix) => !/^[\w/]/.test(suffix));
}

/** Build the complete, read-only Project Manager status snapshot. */
export async function collectPmSnapshot(root, { main: explicitMain = null, env = process.env, now = Date.now(), home = homedir(), offline = false, skipStatus = false, skipWorktrees = false, gh = spawnSync } = {}) {
  const main = explicitMain ? resolve(explicitMain) : (() => {
    const r = root ?? topLevel();
    return r ? mainCheckout(r) : null;
  })();
  if (!main) return { unavailable: root ? 'cannot find the main checkout' : 'current directory is not inside a git repository' };
  const effectiveRoot = root ? resolve(root) : main;
  const project = loadProject(main);
  const ideasDir = env.ORBIT_IDEAS || project.ideas;
  const base = project.base;

  const headSha = readGitRefShort(main, 'HEAD') || (skipWorktrees ? null : gitOut(main, ['rev-parse', '--short', 'HEAD']));
  const originSha = readGitRefShort(main, `refs/remotes/origin/${base}`)
    || (skipWorktrees ? null : gitOut(main, ['rev-parse', '--short', `origin/${base}`]))
    || headSha;
  const startSha = env.ORBIT_PM_START_SHA || null;
  const tipDriftCommits = !skipWorktrees && startSha && originSha && startSha !== originSha
    ? gitLogRange(main, startSha, `origin/${base}`, 15) : [];

  const trees = skipWorktrees ? [] : attempt(() => linkedWorktrees(main));
  const treeList = Array.isArray(trees) ? trees : [];
  const systems = collectSystemsState(main, { env, now });
  const agentInfo = summarizeAgents(main, treeList, env);
  const mints = readMintJobs(main, { env, now });

  // Backlog, initiatives, blockers, unblockers, dispatch candidates, refresh piles
  let backlogData;
  if (!project.backlog) {
    backlogData = { unavailable: 'no backlog configured' };
  } else if (builtinBacklog(main, project.backlog)) {
    backlogData = attempt(() => {
      const records = readAllBuiltinTasks(main, project.backlog.dir);
      const ledger = waitLedger(records, githubWaitFacts(records, main));
      const { all, rows: open } = ledger;
      const ready = actionable(ledger);
      const bl = findBlockers(ledger);
      const un = findUnblockers(ledger);
      const map = blockerMap(open, { statusOf: ledger.statusOf });
      const rp = refreshPiles({ rows: open, blockers: bl }, null);
      return { all, open, ready, blockers: bl, unblockers: un, cycles: map.cycles ?? [], refresh: rp };
    });
  } else {
    backlogData = attempt(() => {
      const custom = readCustomBacklog(main, project.backlog, env);
      return { ...custom, ready: custom.open.filter((t) => t.status === 'TODO'), cycles: [], refresh: null };
    });
  }

  const drains = summarizeDrains(main, env, Array.isArray(backlogData?.all) ? new Map(backlogData.all.map((t) => [t.id, t])) : undefined);

  // PRs, legacy runs, stranded tasks (via existing ops/status.mjs unless offline)
  const remoteStatus = (offline || skipStatus)
    ? { prs: { unavailable: 'offline/local-only snapshot' }, runs: [], stranded: [] }
    : await orbitStatus(effectiveRoot);
  const openPrs = Array.isArray(remoteStatus.prs) ? remoteStatus.prs : [];
  const github = (offline || skipStatus)
    ? { unavailable: 'offline/local-only snapshot' }
    : readGithubIssues(main, env, gh);
  const issues = github.unavailable ? github : github.issues;
  const untrackedIssues = Array.isArray(issues) ? issues.filter((issue) =>
    !(backlogData.open ?? []).some((task) => taskReferencesIssue(task, issue))
    && !(Array.isArray(github.prs) ? github.prs : []).some((pr) =>
      (pr.closingIssuesReferences ?? []).some((ref) => ref.url === issue.url) || taskReferencesIssue(pr, issue))) : [];


  // Build in-flight initiatives rollup
  let initiatives = [];
  let backlogSummary = { unavailable: backlogData?.unavailable };
  let nextDispatch = [];
  if (!backlogData?.unavailable) {
    const open = backlogData.open;
    const all = backlogData.all;
    const titleById = new Map(open.map((t) => [t.id, t.title]));
    const unblockScore = new Map((backlogData.unblockers ?? []).map((u) => [
      u.id,
      (u.direct?.length ?? 0) + (u.transitive?.length ?? 0) || (u.unblocks?.length ?? u.count ?? 0),
    ]));
    const drainByInit = new Map();
    for (const d of drains) {
      if (!drainByInit.has(d.initiative)) drainByInit.set(d.initiative, d);
    }
    const enTasks = open.filter((t) => /^EN-/i.test(t.id));
    initiatives = enTasks.map((en) => {
      const dm = deliveryMap(en.id, all);
      const drain = drainByInit.get(en.id.toUpperCase()) ?? null;
      const memberIds = new Set((dm?.members ?? []).map((m) => m.id));
      const memberPrs = openPrs.filter((pr) => [...memberIds].some((id) => pr.branch?.toLowerCase().includes(id.toLowerCase()) || pr.title?.toUpperCase().includes(id)));
      const activeHeadless = (systems.headless?.running ?? []).filter((r) => r.task && memberIds.has(r.task));
      const doneCount = dm?.counts?.DONE ?? 0;
      const totalMembers = dm?.members?.length ?? 0;
      const blockedMembers = (dm?.members ?? []).filter((m) => m.status === 'BLOCKED').map((m) => m.id);
      return {
        id: en.id,
        title: en.title,
        status: en.status,
        membersTotal: totalMembers,
        membersDone: doneCount,
        counts: dm?.counts ?? {},
        missingMembers: dm?.missing ?? [],
        blockedMembers,
        drain: drain ? { state: drain.state, liveWorkers: drain.liveWorkers, quarantined: drain.quarantined, questions: drain.questions.length, seatEscalations: drain.seatEscalations.length, hold: drain.hold } : null,
        openPrs: memberPrs.map((p) => ({ number: p.number, ci: p.ci, title: p.title })),
        activeHeadless: activeHeadless.map((r) => ({ task: r.task, provider: r.provider })),
      };
    })
      .filter((i) => i.membersTotal > 0 || i.drain !== null)
      .sort((a, b) => Number(Boolean(b.drain)) - Number(Boolean(a.drain))
        || (b.membersTotal - b.membersDone) - (a.membersTotal - a.membersDone)
        || a.id.localeCompare(b.id));

    const byStatus = {};
    for (const t of open) byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
    const rankedUnblockers = (backlogData.unblockers ?? [])
      .map((u) => ({ id: u.id, title: u.title || titleById.get(u.id) || '', count: unblockScore.get(u.id) ?? 0 }))
      .filter((u) => u.count > 0)
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
    backlogSummary = {
      open: open.length,
      ready: backlogData.ready.length,
      inFlight: (byStatus.IN_PROGRESS ?? 0) + (byStatus.IN_REVIEW ?? 0),
      blocked: byStatus.BLOCKED ?? 0,
      deferred: byStatus.DEFERRED ?? 0,
      topUnblockers: rankedUnblockers.slice(0, 5),
      cycles: (backlogData.cycles ?? []).length,
      refresh: backlogData.refresh ? {
        closable: backlogData.refresh.closable.length,
        unblockable: backlogData.refresh.unblockable.length,
        unjudged: backlogData.refresh.unjudged.length,
      } : null,
    };

    // Ranked Next Dispatch Candidates (actionable agent-owned tasks, most-unblocking first)
    const operator = project.backlog?.operator || 'operator';
    nextDispatch = backlogData.ready
      .filter((t) => !/^EN-/i.test(t.id) && t.owner !== operator)
      .map((t) => ({
        id: t.id,
        title: t.title,
        points: t.points ?? null,
        unblocks: unblockScore.get(t.id) ?? 0,
        command: `task  # pick ${t.id}`,
      }))
      .sort((a, b) => b.unblocks - a.unblocks || (a.points ?? 99) - (b.points ?? 99) || a.id.localeCompare(b.id))
      .slice(0, 5);
  }

  // Since-last-PM delta
  const lastSession = readLastSession(main, { env });
  let sinceLastPm = null;
  if (lastSession?.at) {
    const lastMs = Date.parse(lastSession.at);
    const ageHours = Number.isFinite(lastMs) ? Math.max(0, Math.round((now - lastMs) / 3_600_000)) : null;
    const commits = !skipWorktrees && lastSession.sha && originSha ? gitLogRange(main, lastSession.sha, `origin/${base}`, 10) : [];
    const finishedMints = [...mints.recent, ...mints.failed].filter((j) => j.endedAt && Date.parse(j.endedAt) > lastMs);
    sinceLastPm = { since: lastSession.at, ageHours, commits, finishedMints: finishedMints.map((j) => ({ id: j.id, status: j.status, taskId: j.taskId ?? null, title: j.title, pr: j.pr ?? null })) };
  }

  // Ranked "Needs You" list
  const needsYou = [];
  if (!agentInfo.unavailable) {
    for (const a of agentInfo.waiting) needsYou.push({ urgency: 'high', kind: 'agent', text: `${a.tool} (${basename(a.cwd || '') || a.key}) waiting on you` });
  }
  for (const r of systems.headless?.silent ?? []) needsYou.push({ urgency: 'high', kind: 'headless', text: `dispatch ${r.task || r.id} silent ${r.silentMinutes}m (${r.provider})` });
  for (const r of systems.headless?.crashed ?? []) needsYou.push({ urgency: 'high', kind: 'headless', text: `dispatch ${r.task || r.id} crashed (${r.provider})` });
  for (const d of drains) {
    if (['stalled', 'needs you', 'ended-incomplete'].includes(d.state)) needsYou.push({ urgency: 'high', kind: 'drain', text: `drain ${d.initiative} ${d.state}${d.quarantined.length ? ` (${d.quarantined.length} quarantined)` : ''}` });
    for (const q of d.questions) needsYou.push({ urgency: 'high', kind: 'drain-inbox', text: `drain ${d.initiative} ${q.task} asks (${q.kind}): ${q.text}` });
    for (const s of d.seatEscalations ?? []) {
      const prPart = s.pr ? ` PR #${s.pr}` : '';
      const headPart = s.head ? ` @ ${String(s.head).slice(0, 12)}` : '';
      needsYou.push({
        urgency: 'high',
        kind: 'drain-seat',
        drain: d.id,
        initiative: d.initiative,
        task: s.task,
        code: s.code,
        pr: s.pr ?? null,
        head: s.head ?? null,
        text: `drain ${d.initiative} ${s.task}${prPart}${headPart} (${s.code}): ${s.detail || 'independent seat escalation'}`,
      });
    }
  }
  for (const f of mints.failed) needsYou.push({ urgency: 'medium', kind: 'mint', text: `mint job ${f.id} (${f.title}) ${f.status}: ${f.error || 'check log'}` });
  if (systems.lander?.held) needsYou.push({ urgency: 'high', kind: 'lander', text: `lander held batch ${systems.lander.held.batch} (${systems.lander.held.reason})` });
  if (systems.router && ['expired', 'none', 'unavailable'].includes(systems.router.state)) needsYou.push({ urgency: 'high', kind: 'router', text: `router activation ${systems.router.state}` });
  if (systems.freezes?.longBlocks?.length) needsYou.push({ urgency: 'medium', kind: 'freeze', text: `${systems.freezes.longBlocks.length} long-blocked freeze(s)` });
  const strandedList = Array.isArray(remoteStatus.stranded) ? remoteStatus.stranded : (remoteStatus.stranded?.tasks ?? []);
  if (strandedList.length) needsYou.push({ urgency: 'medium', kind: 'stranded', text: `${strandedList.length} unlanded/stranded task(s)` });
  const orbitUpdate = installedLag({ home, env, now });
  if (orbitUpdate?.behind > 0) {
    needsYou.push({ urgency: 'medium', kind: 'orbit-update', text: `installed Orbit is ${orbitUpdate.behind} commit(s) behind ${behindWhat(orbitUpdate)}: ${orbitUpdate.blocked ? 'orbit update would refuse over local changes (AGENTS.md, "The installed copy has changes")' : 'the operator runs orbit update'}` });
  }
  for (const d of drains) {
    const ir = d.integrationReview;
    if (ir?.status === 'valid' && ir.verdict === 'findings' && ir.findings > 0) {
      needsYou.push({
        urgency: 'medium',
        kind: 'integration-review',
        drain: d.id,
        initiative: d.initiative,
        findings: ir.findings,
        record: ir.record,
        ...(ir.markdown ? { markdown: ir.markdown } : {}),
        text: `drain ${d.id} integration review: ${ir.findings} finding(s) (${ir.record})`,
      });
    }
  }

  for (const d of drains) {
    const ir = d.integrationReview;
    if (ir?.status === 'valid' && ir.verdict === 'unavailable') {
      const code = ir.code || 'unavailable';
      const reason = ir.reason || code;
      needsYou.push({
        urgency: 'low',
        kind: 'integration-review-unavailable',
        drain: d.id,
        initiative: d.initiative,
        code,
        reason,
        record: ir.record,
        text: `drain ${d.id} integration review unavailable (${code}): ${reason} (${ir.record})`,
      });
    } else if (ir?.status === 'unreadable') {
      needsYou.push({
        urgency: 'low',
        kind: 'integration-review-unavailable',
        drain: d.id,
        initiative: d.initiative,
        code: 'record-unreadable',
        reason: ir.reason,
        record: ir.record,
        text: `drain ${d.id} integration review unreadable: ${ir.reason} (${ir.record})`,
      });
    }
  }

  if (untrackedIssues.length) needsYou.push({ urgency: 'low', kind: 'github-issues', text: `${untrackedIssues.length} open GitHub issue(s) need intake: ${untrackedIssues.map((i) => `#${i.number}`).join(', ')}${github.prs?.unavailable ? ' (PR issue links unavailable; verify before minting)' : ''}` });

  return {
    version: 1,
    capturedAt: new Date(now).toISOString(),
    project: { name: project.name, main: homeRelative(main, home), base, headSha, originSha },
    tipDrift: startSha ? { startSha, originSha, moved: tipDriftCommits.length > 0, commits: tipDriftCommits } : null,
    sinceLastPm,
    needsYou,
    orbitUpdate,
    initiatives,
    backlog: backlogSummary,
    nextDispatch,
    agents: agentInfo.unavailable ? agentInfo : {
      liveCount: agentInfo.agents.length,
      waitingCount: agentInfo.waiting.length,
      sessions: agentInfo.agents,
      headlessRunning: systems.headless?.running ?? [],
    },
    drains: drains.filter((d) => d.state !== 'complete'),
    prs: remoteStatus.prs,
    issues,
    stranded: remoteStatus.stranded,
    mints,
    ideas: scanIdeaNotes(ideasDir, { main, now, home }).active.slice(0, 8),
  };
}

export function renderPmStatus(snap) {
  if (snap?.unavailable) return `PM status unavailable: ${snap.unavailable}`;
  const lines = [`PM Status · ${snap.project.name} (${snap.project.base} @ ${snap.project.originSha || snap.project.headSha || 'unknown'})`];
  if (snap.tipDrift?.moved) {
    lines.push(`⚠ Tip moved +${snap.tipDrift.commits.length} commit(s) since session start (${snap.tipDrift.startSha} → ${snap.tipDrift.originSha}): open a fresh \`orbit pm\` tab when convenient.`);
  }
  lines.push('', `Needs you (${snap.needsYou.length}):`);
  if (!snap.needsYou.length) lines.push('  ✓ nothing urgent');
  else for (const n of snap.needsYou) lines.push(`  [${n.urgency}] ${n.text}`);

  lines.push('', `In-flight initiatives (${snap.initiatives.length}):`);
  if (!snap.initiatives.length) lines.push('  none');
  else for (const i of snap.initiatives) {
    const drain = i.drain ? ` · drain: ${i.drain.state}${i.drain.liveWorkers ? ` (${i.drain.liveWorkers} live)` : ''}` : '';
    const prs = i.openPrs.length ? ` · PRs: ${i.openPrs.map((p) => `#${p.number}(${p.ci})`).join(', ')}` : '';
    const blk = i.blockedMembers.length ? ` · blocked: ${i.blockedMembers.join(', ')}` : '';
    lines.push(`  ${i.id}  ${i.membersDone}/${i.membersTotal} done  ${i.title}${drain}${prs}${blk}`);
  }

  lines.push('', 'Backlog:');
  if (snap.backlog?.unavailable) lines.push(`  unavailable (${snap.backlog.unavailable})`);
  else {
    const b = snap.backlog;
    lines.push(`  ${b.open} open · ${b.ready} ready · ${b.inFlight} in flight · ${b.blocked} blocked${b.cycles ? ` · ⚠ ${b.cycles} cycle(s)` : ''}`);
    if (b.refresh && (b.refresh.closable || b.refresh.unblockable)) {
      lines.push(`  refreshable: ${b.refresh.closable} closable, ${b.refresh.unblockable} unblockable`);
    }
    if (b.topUnblockers.length) {
      lines.push(`  top unblockers: ${b.topUnblockers.map((u) => `${u.id} (unblocks ${u.count})`).join(', ')}`);
    }
  }

  if (snap.nextDispatch.length) {
    lines.push('', 'Next dispatch candidates (ranked):');
    for (const c of snap.nextDispatch) {
      lines.push(`  ${c.id}${c.points ? ` (${c.points}pt)` : ''}${c.unblocks ? ` [unblocks ${c.unblocks}]` : ''}  ${c.title}`);
    }
  }

  lines.push('', 'Agents & Runs:');
  if (snap.agents?.unavailable) lines.push(`  unavailable (${snap.agents.unavailable})`);
  else lines.push(`  ${snap.agents.liveCount} live interactive/bg (${snap.agents.waitingCount} waiting) · ${snap.agents.headlessRunning.length} headless running`);

  lines.push('', 'Open GitHub issues:');
  if (snap.issues?.unavailable) lines.push(`  unavailable (${snap.issues.unavailable})`);
  else if (!snap.issues?.length) lines.push('  none');
  else for (const issue of snap.issues) lines.push(`  #${issue.number} ${issue.title} (${issue.url})`);

  lines.push('', 'Open PRs:');
  if (snap.prs?.unavailable) lines.push(`  unavailable (${snap.prs.unavailable})`);
  else if (!snap.prs.length) lines.push('  none');
  else for (const pr of snap.prs) lines.push(`  #${pr.number} [${pr.ci}] ${pr.branch} — ${pr.title}`);

  if (snap.mints.running.length || snap.mints.failed.length || snap.mints.recent.length) {
    lines.push('', `Background mints (${snap.mints.running.length} running, ${snap.mints.recent.length} recent, ${snap.mints.failed.length} failed):`);
    for (const j of [...snap.mints.running, ...snap.mints.failed, ...snap.mints.recent.slice(0, 5)]) {
      lines.push(`  ${j.id} [${j.status}] ${j.taskId ? `${j.taskId} ` : ''}${j.title}${j.url ? ` (${j.url})` : ''}`);
    }
  }
  return lines.join('\n');
}

/** Ultra-compact startup Project Pulse (~15 lines, ≤1.5 KB) injected into every fresh temporal PM session. */
export function renderProjectPulse(snap, { ideasDir = null } = {}) {
  if (snap?.unavailable) return `Project pulse unavailable: ${snap.unavailable}`;
  const lines = [
    `## Project Pulse (${snap.project.name} · ${snap.project.base}@${snap.project.originSha || snap.project.headSha || 'unknown'})`,
  ];
  if (snap.sinceLastPm && (snap.sinceLastPm.commits.length || snap.sinceLastPm.finishedMints.length)) {
    const age = snap.sinceLastPm.ageHours != null ? `${snap.sinceLastPm.ageHours}h ago` : 'last session';
    const parts = [];
    if (snap.sinceLastPm.commits.length) parts.push(`${snap.sinceLastPm.commits.length} commit(s) landed`);
    if (snap.sinceLastPm.finishedMints.length) parts.push(`${snap.sinceLastPm.finishedMints.length} mint(s) finished`);
    lines.push(`- Since last PM (${age}): ${parts.join(', ')}`);
    for (const c of snap.sinceLastPm.commits.slice(0, 5)) lines.push(`  - ${c}`);
  }
  // The installed-Orbit advisory always shows: a stale toolchain explains other odd behaviour, so it is never cut off.
  const shown = snap.needsYou.slice(0, 4);
  const update = snap.needsYou.find((n) => n.kind === 'orbit-update');
  if (update && !shown.includes(update)) shown.push(update);
  lines.push(`- Needs you: ${shown.length ? shown.map((n) => n.text).join('; ') : 'nothing urgent'}`);
  if (!snap.backlog?.unavailable) {
    lines.push(`- Backlog: ${snap.backlog.ready} ready · ${snap.backlog.inFlight} in flight · ${snap.backlog.blocked} blocked (${snap.backlog.open} open)`);
  }
  if (Array.isArray(snap.issues) && snap.issues.length) lines.push(`- GitHub issues: ${snap.issues.length} open`);
  if (snap.initiatives.length) {
    lines.push(`- Initiatives: ${snap.initiatives.slice(0, 4).map((i) => `${i.id} (${i.membersDone}/${i.membersTotal}${i.drain ? `, drain ${i.drain.state}` : ''})`).join('; ')}`);
  }
  if (!snap.agents?.unavailable) {
    lines.push(`- Agents: ${snap.agents.liveCount} live (${snap.agents.waitingCount} waiting) · ${snap.agents.headlessRunning.length} headless`);
  }
  if (snap.mints.running.length || snap.mints.failed.length) {
    lines.push(`- Background mints: ${snap.mints.running.length} running, ${snap.mints.failed.length} failed`);
  }
  if (ideasDir) {
    const dec = readDecisions(ideasDir, { maxLines: 6 });
    if (dec.entries.length) {
      lines.push('', '### Recent PM Decisions (from DECISIONS.md)');
      for (const e of dec.entries) lines.push(e);
    }
  }
  if (snap.ideas?.length) {
    lines.push('', `Active idea notes (${snap.ideas.length}): ${snap.ideas.slice(0, 5).map((n) => `${n.title} [${n.status}] (${n.label})`).join('; ')}`);
  }
  return lines.join('\n');
}
