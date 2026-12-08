// Read-only Bugbash projection for Ops: hunts, plans awaiting approval, and live bash rungs/attempts/budgets.
//
//   node ops/bugbash_view.mjs preview --main <checkout> [--width N]
//   node ops/bugbash_view.mjs pane --main <checkout> [--width N] [--row <file>]
//   node ops/bugbash_view.mjs plans --main <checkout>
//   node ops/bugbash_view.mjs initiatives --main <checkout>
//   node ops/bugbash_view.mjs live --main <checkout>
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { BUGBASH_LADDER, loadProject } from '../plugin/lib/config.mjs';
import { builtinBacklog } from '../plugin/lib/builtin-backlog.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { pendingCriterion } from '../plugin/lib/bugbash-reproducer.mjs';
import { attemptCost, rungsOf } from '../lib/router/attempts.mjs';
import { routerDir } from '../lib/router/gates.mjs';
import { bugbashException } from '../lib/router/grants.mjs';
import { backlogOf, readTasks } from './backlog_cli.mjs';
import { defaultExclusion } from './bugbash_approve.mjs';
import { parsePlan, validatePlan } from './bugbash_format.mjs';
import { readRuns } from './einstein.mjs';
import { drainState, loopAlive, readDrains } from './drain_view.mjs';
import { wrap } from './markdown_view.mjs';
import { paint, spinner } from './style.mjs';

const HOST_NOTES = new Set(['BRIEF.md', 'AGENT.md', 'INVENTORY.md']);
const clean = value => stripVTControlCharacters(String(value ?? '')).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
const pad2 = n => String(n).padStart(2, '0');
const sha256 = text => createHash('sha256').update(text).digest('hex');
const money = n => Number.isFinite(n) && n >= 0;
const usd = n => `$${Number(n).toFixed(2)}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const when = iso => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? clean(iso) : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
export const duration = ms => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
};

function readJsonOptional(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}

/** True only for a live process whose command line runs ops/bugbash.mjs. */
export function isRunner(pid, probe = spawnSync) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return false; }
  const ps = probe('ps', ['-o', 'args=', '-p', String(pid)], { encoding: 'utf8' });
  return ps.status === 0 && /bugbash\.mjs(\s|$)/.test(ps.stdout);
}

/** Read-only live hunt status from live.json or live.lock under <state>/bugbash. Writes nothing. */
export function readLive(state, { pool = null, isAlive = isRunner } = {}) {
  const file = join(state, 'live.json');
  if (existsSync(file)) {
    let record;
    try { record = JSON.parse(readFileSync(file, 'utf8')); }
    catch { return { stale: true, id: '', pid: null, notes: [], sources: [], staleReason: 'unreadable live.json' }; }
    const runDir = typeof record.runDir === 'string' && isAbsolute(record.runDir) ? record.runDir : '';
    const rel = runDir && pool ? relative(resolve(pool), resolve(runDir)) : '';
    const inside = runDir && (!pool || (rel && !rel.startsWith('..') && !isAbsolute(rel)));
    let notes = [];
    if (inside) { try { notes = readdirSync(runDir).filter(n => n.endsWith('.md') && !HOST_NOTES.has(n)).sort(); } catch { notes = []; } }
    return {
      ...record,
      sources: Array.isArray(record.sources) ? record.sources : [],
      notes,
      stale: !isAlive(record.pid),
    };
  }
  const lock = join(state, 'live.lock');
  if (!existsSync(lock)) return null;
  let started = '';
  try { started = new Date(statSync(lock).mtimeMs).toISOString(); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  return { id: '', pid: null, locked: true, stale: false, started, phase: 'hunt lock held', sources: [], notes: [], lockPath: lock };
}

/** Read Router attempts without calling privateRouterDir (never creates directories or files). */
function readAllRouterAttemptsReadOnly(main) {
  const dir = join(routerDir(main), 'attempts');
  let names = [];
  try { names = readdirSync(dir).filter(n => n.endsWith('.json')); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  const out = [];
  for (const name of names) {
    try {
      const state = JSON.parse(readFileSync(join(dir, name), 'utf8'));
      if (Array.isArray(state?.attempts)) out.push(state);
    } catch { /* unreadable store entries contribute no fabricated state */ }
  }
  return out;
}

function readPoolPlans({ poolRoot, approveDir, now }) {
  const plans = [], invalidPlans = [];
  let entries = [];
  try { entries = readdirSync(poolRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)); }
  catch (e) { if (e.code === 'ENOENT') return { plans, invalidPlans }; throw e; }
  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    let runDir, planFile;
    try {
      runDir = containedPath(poolRoot, entry.name);
      if (!statSync(runDir).isDirectory()) continue;
      planFile = containedPath(runDir, 'PLAN.md');
    } catch (e) {
      invalidPlans.push({ run: entry.name, reason: e.message, note: join(poolRoot, entry.name) });
      continue;
    }
    if (!existsSync(planFile)) continue;
    try {
      const text = readFileSync(planFile, 'utf8');
      const plan = parsePlan(text);
      const verdict = validatePlan(plan, { now });
      if (!verdict.ok) {
        invalidPlans.push({ run: entry.name, reason: verdict.errors.join('; '), note: planFile });
        continue;
      }
      if (plan.run !== entry.name) {
        invalidPlans.push({ run: entry.name, reason: `PLAN.md names run ${plan.run}, not ${entry.name}`, note: planFile });
        continue;
      }
      const runApproveDir = join(approveDir, entry.name);
      let crosscheck = null;
      try { crosscheck = readJsonOptional(join(runApproveDir, 'crosscheck.json')); }
      catch (e) { crosscheck = { error: e.message }; }
      let approval = null;
      try { approval = readJsonOptional(join(runApproveDir, 'approval.json')); }
      catch (e) { approval = { error: e.message }; }
      let inventory = null;
      const invFile = containedPath(runDir, 'INVENTORY.md');
      if (existsSync(invFile)) {
        const block = readFileSync(invFile, 'utf8').match(/```json\n([\s\S]*?)\n```/);
        try { inventory = block ? JSON.parse(block[1]) : null; } catch { inventory = null; }
      }
      const crossChecked = Boolean(crosscheck && !crosscheck.error && crosscheck.planSha256 === sha256(text) && plan.findings.every(f => f.crossCheck));
      if (approval?.error) {
        invalidPlans.push({ run: entry.name, reason: `unreadable approval.json: ${approval.error}`, note: join(runApproveDir, 'approval.json') });
        continue;
      }
      plans.push({
        run: entry.name,
        plan,
        crossChecked,
        crossCheckError: crosscheck?.error ?? null,
        replays: crosscheck?.replays ?? {},
        approved: Boolean(approval),
        approval,
        inventory,
        note: planFile,
      });
    } catch (e) {
      invalidPlans.push({ run: entry.name, reason: e.message, note: planFile });
    }
  }
  return { plans, invalidPlans };
}

/** Read the host's persisted bugbash files strictly read-only. Creates or writes nothing. */
export function readBugbashSnapshot({ main, env = process.env, now = Date.now(), isAlive = loopAlive, isHuntAlive = isRunner } = {}) {
  const repo = resolve(main);
  const project = existsSync(join(repo, '.orbit/config.json')) || !env.ORBIT_IDEAS ? loadProject(repo) : null;
  const ideas = env.ORBIT_IDEAS || project?.ideas;
  const poolRoot = containedPath(ideas, 'bugbash');
  const stateRoot = env.ORBIT_STATE_DIR || join(repo, '.orbit');
  const state = join(stateRoot, 'bugbash');
  const runs = readRuns(join(state, 'runs.jsonl'));
  const live = readLive(state, { pool: poolRoot, isAlive: isHuntAlive });
  const { plans, invalidPlans } = readPoolPlans({ poolRoot, approveDir: join(state, 'approve'), now });

  const hasBacklog = Boolean(project?.backlog && builtinBacklog(repo, project.backlog));
  let tasks = [];
  if (hasBacklog) {
    tasks = readTasks(backlogOf(repo, env)).filter(t => t.fm?.id).map(t => ({
      id: String(t.fm.id).toUpperCase(),
      title: t.fm.title ?? '',
      type: t.fm.type ?? (String(t.fm.id).split('-')[0] || ''),
      status: t.fm.status ?? 'TODO',
      points: t.fm.points ?? null,
      depends_on: Array.isArray(t.fm.depends_on) ? t.fm.depends_on.map(d => String(d).toUpperCase()) : [],
      bugbash: t.fm.bugbash ?? null,
      archived: Boolean(t.archived),
      pendingTest: (Array.isArray(t.fm.acceptance_criteria) ? t.fm.acceptance_criteria : [])
        .map(ac => pendingCriterion(ac?.check?.command)?.test).find(Boolean) ?? null,
    }));
  }

  const byId = new Map(tasks.map(t => [t.id, t]));
  const drainsList = readDrains(stateRoot);
  const attemptStates = readAllRouterAttemptsReadOnly(repo);

  const initiatives = tasks.filter(t => t.type === 'EN' && t.bugbash && !t.archived).map(en => {
    const drain = drainsList.find(d => d.id.toLowerCase() === en.id.toLowerCase() || String(d.meta?.initiative ?? '').toUpperCase() === en.id) ?? null;
    const computedDrain = drain ? drainState(drain, { alive: !drain.meta?.ended && isAlive(drain.meta, en.id), byId }) : null;
    const drainByMember = new Map((drain?.states?.states ?? []).map(s => [String(s.id).toUpperCase(), s]));
    const exception = bugbashException(repo, en.id, { now });
    const rawPolicy = en.bugbash?.policy ?? {};
    const ladder = Array.isArray(rawPolicy.ladder) ? rawPolicy.ladder : [...(project?.bugbash?.ladder ?? BUGBASH_LADDER)];
    const policy = { ...rawPolicy, ladder };

    const members = en.depends_on.map(memberId => {
      const task = byId.get(memberId) ?? null;
      const drainAttempts = (drain?.attempts ?? []).filter(a => String(a.task).toUpperCase() === memberId);
      const worktrees = [...new Set(drainAttempts.map(a => a.worktree).filter(Boolean).map(w => resolve(w)))];
      const artifacts = new Set(worktrees.map(w => `${w}:${memberId}`));
      const routerAttempts = [];
      const seenAttemptIds = new Set();
      for (const st of attemptStates) {
        const matchArtifact = artifacts.has(st.artifact) || String(st.artifact).endsWith(`:${memberId}`);
        if (!matchArtifact) continue;
        for (const a of st.attempts ?? []) {
          if (a?.bugbash?.initiative && String(a.bugbash.initiative).toUpperCase() !== en.id) continue;
          if (!a?.bugbash?.initiative && !artifacts.has(st.artifact)) continue;
          const key = a.id ?? `${st.artifact}:${a.rung ?? routerAttempts.length}`;
          if (seenAttemptIds.has(key)) continue;
          seenAttemptIds.add(key);
          routerAttempts.push(a);
        }
      }
      return {
        id: memberId,
        title: task?.title ?? '',
        type: task?.type ?? memberId.split('-')[0],
        status: task?.status ?? 'MISSING',
        climbs: Boolean(task?.pendingTest),
        drainState: drainByMember.get(memberId) ?? null,
        drainAttempts,
        routerAttempts,
      };
    });

    return {
      id: en.id,
      title: en.title,
      status: en.status,
      run: en.bugbash?.run ?? null,
      hunter: en.bugbash?.hunter ?? null,
      checker: en.bugbash?.checker ?? null,
      policy,
      exception,
      drain,
      drainState: computedDrain,
      members,
    };
  });

  return { runs, plans, invalidPlans, live, initiatives, state, hasBacklog, now };
}

function normalizeHunt(r) {
  const cost = money(r?.cost_usd) ? r.cost_usd : money(r?.cost) ? r.cost : null;
  const reason = r?.reason ?? (Array.isArray(r?.reasons) && r.reasons.length ? r.reasons.join('; ') : null);
  return {
    run: String(r?.id ?? r?.run ?? ''),
    started: r?.started ?? '',
    sources: Array.isArray(r?.sources) ? [...r.sources] : [],
    skipped: Array.isArray(r?.skipped) ? r.skipped : [],
    target: r?.target ?? null,
    focus: r?.focus ?? null,
    provider: r?.provider ?? null,
    outcome: r?.outcome ?? 'unknown',
    findings: Number.isFinite(r?.findings) ? r.findings : 0,
    cost,
    reason,
  };
}

function summarizePlan(entry) {
  const plan = entry.plan;
  const findings = Array.isArray(plan?.findings) ? plan.findings : [];
  const crossChecked = entry.crossChecked ?? (findings.length > 0 && findings.every(f => Boolean(f.crossCheck)));
  const replays = entry.replays ?? {};
  let defaultIncluded = 0, defaultExcluded = 0;
  for (const f of findings) {
    if (defaultExclusion(f, replays[f.id]).length) defaultExcluded++;
    else defaultIncluded++;
  }
  const checker = findings.find(f => f.crossCheck?.provider)?.crossCheck.provider
    ?? (plan.hunter === 'claude' ? 'codex' : plan.hunter ? 'claude' : null);
  return {
    run: entry.run ?? plan.run,
    hunter: plan.hunter ?? null,
    checker,
    focus: plan.focus ?? null,
    sources: Array.isArray(plan.sources) ? [...plan.sources] : [],
    findingsCount: findings.length,
    bugfixes: findings.filter(f => f.kind === 'bugfix').length,
    investigations: findings.filter(f => f.kind === 'investigation').length,
    points: findings.reduce((sum, f) => sum + (Number(f.points) || 0), 0),
    crossChecked,
    crossCheckError: entry.crossCheckError ?? null,
    approved: Boolean(entry.approved),
    defaultIncluded,
    defaultExcluded,
    openBfExcluded: entry.inventory?.openBf?.excluded?.length ?? 0,
    policy: plan.policy ?? null,
    note: entry.note ?? null,
  };
}

function normalizeMember(m, initiative) {
  const policy = initiative.policy ?? {};
  const ladder = Array.isArray(policy.ladder) ? policy.ladder : [];
  const routerAttempts = Array.isArray(m.routerAttempts) ? m.routerAttempts : [];
  const drainAttempts = Array.isArray(m.drainAttempts) ? m.drainAttempts : [];
  const policyMax = policy.maxAttempts ?? ladder.length;
  const inForce = Boolean(initiative.exception?.in_force);
  const excMax = initiative.exception?.record?.maxAttempts ?? policyMax;
  const climbs = m.climbs !== undefined ? Boolean(m.climbs) : (m.type !== 'RS');

  // Rung N (ladder ceiling) respects the active bugbash exception or explicit fixture override.
  const ladderCap = climbs
    ? (inForce ? Math.min(policyMax || ladder.length || 2, excMax || policyMax || 2, ladder.length || policyMax || 2) : 2)
    : 2;
  const totalRungs = Number.isInteger(m.totalRungs) ? m.totalRungs : (Number.isInteger(m.cap) ? m.cap : ladderCap);

  const routerRung = Math.max(0, ...routerAttempts.map(a => (Number.isInteger(a.rung) ? a.rung : 0)));
  const attempts = Number.isInteger(m.attempts) ? m.attempts : Math.max(routerAttempts.length, drainAttempts.length);
  const rung = Number.isInteger(m.rung) ? m.rung : (routerRung || (routerAttempts.length || drainAttempts.length));

  const lastRouter = routerAttempts.at(-1) ?? null;
  const lastDrain = drainAttempts.at(-1) ?? null;
  const rungList = routerAttempts.length ? rungsOf({ attempts: routerAttempts }) : [];
  const profile = m.profile ?? lastRouter?.profile ?? rungList.at(-1)?.profile ?? lastDrain?.profile ?? (rung > 0 ? ladder[rung - 1] ?? null : null);

  // Spend calculation mirrors lib/router/attempts.mjs rungBudget: paid_usd else cost_usd, plus live reserve held.
  let budgetUsedUsd = 0, reservedUsd = 0, unknownCost = false;
  if (typeof m.budgetUsedUsd === 'number') {
    budgetUsedUsd = m.budgetUsedUsd;
    unknownCost = Boolean(m.unknownCost);
    reservedUsd = Number.isFinite(m.reservedUsd) ? m.reservedUsd : 0;
  } else if (routerAttempts.length) {
    for (const a of routerAttempts) {
      const c = attemptCost(a);
      if (a.state === 'stopped') {
        if (c === null) unknownCost = true;
        else budgetUsedUsd += c;
      } else {
        if (c !== null) budgetUsedUsd += c;
        reservedUsd += policy.rungReserveUsd?.[a.profile] ?? 0;
      }
    }
  } else if (drainAttempts.length) {
    for (const a of drainAttempts) {
      const c = money(a.paid_usd) ? a.paid_usd : money(a.cost_usd) ? a.cost_usd : null;
      if (c === null && a.outcome !== 'live' && a.outcome !== 'launching') unknownCost = true;
      else if (c !== null) budgetUsedUsd += c;
    }
  }

  const budgetLimitUsd = m.budgetLimitUsd ?? (money(policy.budgetUsdPerBug) ? policy.budgetUsdPerBug : null);
  const drainWord = m.state ?? m.drainState?.state ?? (m.status === 'DONE' ? 'landed' : initiative.drain ? 'waiting' : 'ready');
  const reasons = Array.isArray(m.reasons) ? m.reasons : Array.isArray(m.drainState?.reasons) ? m.drainState.reasons : [];
  const stop = m.stop ?? (lastRouter?.state === 'stopped' && ['reproducer-challenged', 'reproducer-altered'].includes(lastRouter.failure?.class)
    ? { code: lastRouter.failure.class, detail: lastRouter.failure.evidence ?? lastRouter.failure.class }
    : reasons.find(r => ['budget_exhausted', 'cost_unknown_budget_hold', 'reproducer_challenged', 'reproducer_altered', 'bugbash_exhausted'].includes(r.code)) ?? null);

  return {
    id: m.id,
    title: m.title ?? '',
    type: m.type ?? String(m.id ?? '').split('-')[0],
    status: m.status ?? (drainWord === 'landed' ? 'DONE' : 'TODO'),
    climbs,
    policyMax: climbs ? (policyMax || ladder.length || 2) : 2,
    state: drainWord,
    rung,
    totalRungs,
    attempts,
    profile,
    budgetUsedUsd,
    reservedUsd,
    unknownCost,
    budgetLimitUsd,
    stop,
    reasons,
  };
}

/** Pure projection from readBugbashSnapshot() or fixture rows: hunts, plans awaiting approval, and bashes. */
export function buildBugbashView({ runs = [], plans = [], invalidPlans = [], live = null, initiatives = [], state = '', hasBacklog = true, now = Date.now() } = {}) {
  const hunts = runs.map(normalizeHunt).sort((a, b) => String(b.started).localeCompare(String(a.started)));
  const summarizedPlans = plans.map(summarizePlan);
  const awaitingApproval = summarizedPlans.filter(p => !p.approved && p.findingsCount > 0);
  const bashes = initiatives.map(init => {
    const members = (init.members ?? []).map(m => normalizeMember(m, init));
    const policy = init.policy ?? {};
    const drainWord = init.drainState?.word ?? (init.live ? 'live' : init.drain ? 'active' : 'approved (not started)');
    const bashLive = Boolean(init.live ?? (drainWord === 'live' || drainWord === 'stopping' || members.some(m => m.state === 'running')));
    const bashSpentUsd = Number.isFinite(init.bashSpentUsd)
      ? init.bashSpentUsd
      : members.reduce((sum, m) => sum + m.budgetUsedUsd, 0);
    const bashReservedUsd = members.reduce((sum, m) => sum + m.reservedUsd, 0);
    const bashLimitUsd = money(policy.budgetUsdPerBash) ? policy.budgetUsdPerBash : null;
    const doneCount = members.filter(m => m.state === 'landed' || m.status === 'DONE').length;
    return {
      id: init.id,
      title: init.title ?? '',
      run: init.run ?? null,
      status: init.status ?? 'TODO',
      live: bashLive,
      started: Boolean(init.drain || bashLive),
      drainWord,
      drainDetail: init.drainState?.detail ?? null,
      exception: init.exception ?? { in_force: false, record: null, reason: 'no bugbash exception' },
      policy,
      bashSpentUsd,
      bashReservedUsd,
      bashLimitUsd,
      members,
      openMembers: members.length - doneCount,
      doneCount,
    };
  });

  const liveBashes = bashes.filter(b => b.live);
  return {
    live,
    last: hunts[0] ?? null,
    hunts,
    awaitingApproval,
    invalidPlans,
    bashes,
    liveBashes,
    openInitiatives: bashes.filter(b => b.status !== 'DONE' && b.status !== 'WONTFIX' && (b.openMembers > 0 || b.members.length === 0)),
    state,
    hasBacklog,
    now,
  };
}

const huntLine = h => {
  const sources = h.sources.length ? h.sources.join(', ') : 'none';
  const findings = plural(h.findings, 'finding');
  const cost = h.cost !== null ? usd(h.cost) : 'cost unknown';
  return `${clean(h.run)} · ${clean(h.outcome)} · ${findings} · sources: ${sources} · ${cost}`;
};

const memberLine = m => {
  const rungLabel = `rung ${m.rung} of ${m.totalRungs}${m.profile ? ` (${clean(m.profile)})` : ''}`;
  const attLabel = plural(m.attempts, 'attempt');
  const spentPart = `${usd(m.budgetUsedUsd)}${m.reservedUsd > 0 ? `+${usd(m.reservedUsd)} held` : ''}${m.unknownCost ? '+unknown' : ''}`;
  const budgetLabel = m.budgetLimitUsd !== null ? `${spentPart} / ${usd(m.budgetLimitUsd)}` : spentPart;
  return `${clean(m.id)}  ${clean(m.state)}  ${rungLabel} · ${attLabel} · budget ${budgetLabel}${m.title ? `  ${clean(m.title)}` : ''}`;
};

/** Pure ANSI-styled Bugbash page text, width-wrapped and free of control characters. */
export function previewText(view, { now = Date.now(), width = 80, animate = false } = {}) {
  width = Math.max(20, Number.isFinite(width) ? Math.floor(width) : 80);
  const out = [];
  const add = (text, role = null, indent = '  ', first = indent) => {
    for (const l of wrap(clean(text), width, indent, first)) out.push(role ? paint(role, l) : l);
  };
  const liveHunt = view.live && !view.live.stale ? view.live : null;
  const activeBashes = view.liveBashes?.length ?? 0;

  if (liveHunt) {
    const spin = animate ? '{{spin}}' : spinner[Math.floor(now / 150) % spinner.length];
    const since = animate ? '{{elapsed}}' : (liveHunt.started ? duration(now - Date.parse(liveHunt.started)) : 'active');
    out.push(`${paint('1', 'BUGBASH')}  ${paint('35', `${spin} HUNT LIVE · ${since}`)}`);
    const meta = [liveHunt.phase || 'hunting', liveHunt.provider, liveHunt.focus || 'whole repository', liveHunt.sources?.length ? liveHunt.sources.join(', ') : null].filter(Boolean).join(' · ');
    add(meta, null, '  ', '  ');
    if (liveHunt.id) add(`run ${liveHunt.id}`, 'dim', '  ', '  ');
    if (liveHunt.lockPath) add(`lock ${liveHunt.lockPath}`, 'dim', '  ', '  ');
  } else if (view.live?.stale) {
    out.push(`${paint('1', 'BUGBASH')}  ${paint('33', '⚠ stale live hunt record')}`);
    add(`Run ${view.live.id || '(unreadable)'}${view.live.pid ? ` (pid ${view.live.pid})` : ''} left live.json without a runner. Inspect ${view.state ? `${view.state}/` : ''}live.lock before removing it.`, null, '  ', '  ');
  } else if (activeBashes) {
    out.push(`${paint('1', 'BUGBASH')}  ${paint('35', `${spinner[Math.floor(now / 150) % spinner.length]} BASH LIVE · ${plural(activeBashes, 'initiative')}`)}`);
  } else {
    out.push(`${paint('1', 'BUGBASH')}  ${paint('dim', '○ No hunt or bash running')}`);
  }

  // Live and open bashes first when running, or right after plans when idle so both fit cleanly.
  const drawBash = b => {
    const exc = b.exception?.in_force
      ? `exception ${clean(b.exception.record?.id ?? 'active')} (max ${b.exception.record?.maxAttempts ?? b.policy?.maxAttempts ?? '?'})`
      : 'no exception (cap 2)';
    const bashSpend = `${usd(b.bashSpentUsd)}${b.bashReservedUsd > 0 ? `+${usd(b.bashReservedUsd)} held` : ''}${b.bashLimitUsd !== null ? ` / ${usd(b.bashLimitUsd)}` : ''}`;
    add(`${clean(b.id)} · ${clean(b.drainWord)} · ${exc} · bash budget ${bashSpend}${b.title ? ` · ${clean(b.title)}` : ''}`, b.live ? '36' : null, '  ', '  ');
    if (!b.members.length) add('(no members listed)', 'dim', '    ', '    ');
    for (const m of b.members) {
      const role = m.stop ? '33' : m.state === 'failed' || m.state === 'blocked' ? 'fail' : m.state === 'landed' ? 'ok' : null;
      add(memberLine(m), role, '    ', '    ');
      if (m.stop) add(`stop ${clean(m.stop.code)}: ${clean(m.stop.detail)}`, '33', '      ', '      ');
    }
  };

  if (view.bashes?.length) {
    out.push('', paint('1', `Bashes (${view.bashes.length})`));
    for (const b of view.bashes) drawBash(b);
  } else {
    out.push('', paint('1', 'Bashes (0)'));
    add('none active', 'dim', '  ', '  ');
  }

  out.push('', paint('1', `Plans awaiting approval (${view.awaitingApproval.length})`));
  if (!view.awaitingApproval.length) add('none awaiting approval', 'dim', '  ', '  ');
  for (const p of view.awaitingApproval) {
    const gate = p.crossChecked ? `cross-checked (${p.checker ?? 'other provider'})` : 'needs cross-check';
    add(`${p.run} · ${plural(p.findingsCount, 'finding')} · hunter ${p.hunter ?? '?'} · ${gate}`, '36', '  ', '  ');
    const detail = [
      p.focus ? `focus ${p.focus}` : null,
      `${p.bugfixes} bugfix, ${p.investigations} investigation`,
      `${p.defaultIncluded} included, ${p.defaultExcluded} excluded`,
      p.points ? `${p.points} pts` : null,
    ].filter(Boolean).join(' · ');
    add(detail, 'dim', '    ', '    ');
  }

  if (view.invalidPlans?.length) {
    out.push('', paint('33', `INVALID plans (${view.invalidPlans.length})`));
    for (const inv of view.invalidPlans) {
      add(`INVALID ${inv.run}: ${inv.reason}`, '33', '    ', '  ');
      if (inv.note) add(`File: ${inv.note}`, 'dim', '    ', '    ');
    }
  }

  out.push('', paint('1', `Hunts (${view.hunts.length})`));
  if (!view.hunts.length) add('none recorded yet', 'dim', '  ', '  ');
  for (const h of view.hunts.slice(0, 8)) {
    const time = h.started ? `${when(h.started)} · ` : '';
    add(`${time}${huntLine(h)}`, null, '  ', '  ');
    const sub = [h.focus ? `focus ${h.focus}` : null, h.target ? `target ${h.target}` : null, h.provider ? `provider ${h.provider}` : null, h.reason ? `note: ${h.reason}` : null].filter(Boolean).join(' · ');
    if (sub) add(sub, 'dim', '    ', '    ');
  }
  if (view.hunts.length > 8) add(`… and ${view.hunts.length - 8} earlier hunt(s)`, 'dim', '  ', '  ');

  out.push('');
  add('Enter: Hunt now (optional focus), Approve a waiting plan, or Drain an approved bugbash initiative.', 'dim', '', '');
  return out.join('\n');
}

/** The menu row: "<live|idle><TAB><text>". */
export function rowText(view) {
  if (view.liveBashes?.length) {
    const first = view.liveBashes[0];
    return `live\tBUGBASH · live bash ${clean(first.id)} (${first.openMembers} open)`;
  }
  if (view.live && !view.live.stale) {
    const focus = view.live.focus ? ` · ${clean(view.live.focus)}` : '';
    return `live\tBUGBASH · hunt live${focus}`;
  }
  if (view.live?.stale) return 'idle\tBUGBASH · stale hunt record: inspect';
  const waiting = view.awaitingApproval.length;
  const invalid = view.invalidPlans?.length ?? 0;
  const bashes = view.bashes?.filter(b => b.status !== 'DONE').length ?? 0;
  if (waiting || invalid || bashes) {
    const parts = [];
    if (waiting) parts.push(`${plural(waiting, 'plan')} waiting`);
    if (bashes) parts.push(`${plural(bashes, 'bash')} open`);
    if (invalid) parts.push(`${invalid} INVALID`);
    return `idle\tBUGBASH · ${parts.join(' · ')}`;
  }
  return 'idle\tBUGBASH: hunt, cross-check, approve and bash';
}

export function planRows(view) {
  return view.awaitingApproval.map(p => {
    const gate = p.crossChecked ? 'cross-checked' : 'needs cross-check';
    const focus = p.focus ? ` · ${clean(p.focus)}` : '';
    return `${clean(p.run)}\t${clean(p.run)} · ${plural(p.findingsCount, 'finding')} (${gate})${focus}`;
  }).join('\n');
}

export function initiativeRows(view) {
  return (view.openInitiatives ?? []).map(b => {
    const exc = b.exception?.in_force ? `exception ${clean(b.exception.record?.id ?? 'active')}` : 'needs exception for ladder';
    return `${clean(b.id)}\t${clean(b.id)} · ${clean(b.drainWord)} · ${plural(b.openMembers, 'open member')} of ${b.members.length} (${exc})  ${clean(b.title)}`;
  }).join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
    const main = opt('--main') || process.env.ORBIT_MAIN || process.cwd();
    const width = Number(opt('--width')) || 80;
    const snapshot = readBugbashSnapshot({ main });
    const view = buildBugbashView(snapshot);
    const cmd = args[0];
    if (cmd === 'preview') console.log(previewText(view, { width }));
    else if (cmd === 'pane') {
      const rowFile = opt('--row');
      if (rowFile) writeFileSync(rowFile, `${rowText(view)}\n`);
      console.log(previewText(view, { width }));
    } else if (cmd === 'plans') {
      const out = planRows(view);
      if (out) console.log(out);
    } else if (cmd === 'initiatives') {
      const out = initiativeRows(view);
      if (out) console.log(out);
    } else if (cmd === 'live') {
      if (view.live && !view.live.stale) console.log(view.live.id || 'locked');
      else process.exitCode = 1;
    } else throw new Error('usage: bugbash_view.mjs preview|pane|plans|initiatives|live --main <checkout> [--width N] [--row <file>]');
  } catch (e) {
    console.error(`BUGBASH: ${e.message}`);
    process.exitCode = 1;
  }
}
