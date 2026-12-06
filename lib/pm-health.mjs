// pm-health.mjs: unified read-only systems, Einstein, memory/knowledge, skills-sync, and workspace health check.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { loadProject, mainCheckout, homeRelative, topLevel } from '../plugin/lib/config.mjs';
import { installedCopies } from '../plugin/lib/installed.mjs';
import { memoryDir } from '../plugin/lib/claude-paths.mjs';
import { collectSystemsState } from '../ops/systems_state.mjs';
import { buildEinsteinView, readEinsteinSnapshot } from '../ops/einstein_view.mjs';
import { linkedWorktrees } from '../ops/worktree_footprint.mjs';
import { orbitSkillsSteps, personalRulesSteps, sharedSkillsSteps } from './personal-sync.mjs';
import { scanIdeaNotes } from './pm-notebook.mjs';
import { inspectFrontierSeats } from '../ops/socrates.mjs';
export { inspectFrontierSeats };

export const MEMORY_INDEX_CAP_BYTES = 25 * 1024;
export const PACK_MAX_BYTES = 12 * 1024;
const REPO_PATH_REF = /`((?:ops|lib|plugin|chain|docs|codex|packs|templates|bin|tests)\/[A-Za-z0-9_./-]+\.[A-Za-z0-9]+)`/g;

/** Inspect Claude project auto-memory (MEMORY.md size vs 25 KiB cap, topic files, broken repo-path refs). */
export function inspectAutoMemory(main, { env = process.env, home = homedir() } = {}) {
  const dir = memoryDir({ from: main, env: { ...env, CLAUDE_CONFIG_DIR: env.CLAUDE_CONFIG_DIR || join(home, '.claude') } });
  const label = homeRelative(dir, home);
  if (!existsSync(dir)) {
    return { present: false, path: label, indexBytes: 0, capBytes: MEMORY_INDEX_CAP_BYTES, overCap: false, topicFiles: 0, lastModified: null, brokenRefs: [] };
  }
  const indexFile = join(dir, 'MEMORY.md');
  let indexBytes = 0;
  let lastModified = null;
  const brokenRefs = [];
  if (existsSync(indexFile)) {
    try {
      const st = statSync(indexFile);
      indexBytes = st.size;
      lastModified = new Date(st.mtimeMs).toISOString();
      const text = readFileSync(indexFile, 'utf8');
      const seen = new Set();
      for (const m of text.matchAll(REPO_PATH_REF)) {
        const rel = m[1];
        if (seen.has(rel) || rel.includes('*') || rel.includes('<')) continue;
        seen.add(rel);
        if (!existsSync(join(main, rel))) brokenRefs.push(rel);
      }
    } catch { /* unreadable index handled gracefully */ }
  }
  let topicFiles = 0;
  try {
    topicFiles = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'MEMORY.md').length;
  } catch { /* ignore */ }
  return {
    present: existsSync(indexFile) || topicFiles > 0,
    path: label,
    indexBytes,
    capBytes: MEMORY_INDEX_CAP_BYTES,
    overCap: indexBytes > MEMORY_INDEX_CAP_BYTES,
    topicFiles,
    lastModified,
    brokenRefs: brokenRefs.slice(0, 15),
  };
}

/** Inspect packs/*.md sizes when the repository maintains knowledge packs. */
export function inspectPacks(main) {
  const dir = join(main, 'packs');
  if (!existsSync(dir)) return { present: false, count: 0, oversized: [] };
  let files = [];
  try { files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort(); } catch { return { present: false, count: 0, oversized: [] }; }
  const oversized = [];
  for (const name of files) {
    try {
      const bytes = statSync(join(dir, name)).size;
      if (bytes > PACK_MAX_BYTES) oversized.push({ name, bytes, capBytes: PACK_MAX_BYTES });
    } catch { /* ignore */ }
  }
  return { present: files.length > 0, count: files.length, oversized };
}

/** Inspect cross-harness Orbit plugin skills, shared skills & personal rules drift (read-only --check). */
export function inspectPersonalSync({ home = homedir(), env = process.env, orbit } = {}) {
  try {
    let resolvedOrbit = orbit;
    if (!resolvedOrbit) {
      try { resolvedOrbit = installedCopies({ home })[0] || undefined; } catch { /* fall back to running checkout */ }
    }
    const orbitOpt = resolvedOrbit ? { orbit: resolvedOrbit } : {};
    const steps = [
      ...orbitSkillsSteps({ check: true, home, env, ...orbitOpt }),
      ...sharedSkillsSteps({ check: true, home, env, ...orbitOpt }),
      ...personalRulesSteps({ check: true, home, env }),
    ];
    const drift = steps.filter((s) => s.status !== 'ok').map((s) => ({ step: s.step, status: s.status, detail: s.detail }));
    return { status: drift.length ? 'warn' : 'ok', drift };
  } catch (error) {
    return { status: 'unavailable', unavailable: error.message || String(error), drift: [] };
  }
}

/** Collect all read-only health signals for the repository holding `root`. */
export function collectPmHealth(root = topLevel(), { env = process.env, home = homedir(), now = Date.now(), orbit, platform = process.platform } = {}) {
  if (!root) return { status: 'unavailable', unavailable: 'current directory is not inside a git repository' };
  const main = mainCheckout(root);
  if (!main) return { status: 'unavailable', unavailable: 'cannot find the main checkout' };
  const project = loadProject(main);
  const ideasDir = env.ORBIT_IDEAS || project.ideas;

  const systems = collectSystemsState(main, { env, now });
  let einstein;
  try {
    const snap = readEinsteinSnapshot({ main, env });
    const view = buildEinsteinView(snap);
    einstein = {
      live: view.live && !view.live.stale ? { id: view.live.id, phase: view.live.phase, provider: view.live.provider, started: view.live.started } : null,
      staleLock: Boolean(view.live?.stale),
      schedule: view.schedule?.invalid ? `invalid (${view.schedule.invalid})` : view.schedule?.cadence ?? 'off',
      lastRun: view.last ? { id: view.last.id, outcome: view.last.outcome, proposals: view.last.proposals ?? 0, started: view.last.started } : null,
      openProposals: view.open.length,
      invalidRuns: view.invalidRuns.length,
      backpressure: view.backpressure,
    };
  } catch (error) {
    einstein = { unavailable: error.message || String(error) };
  }

  const memory = inspectAutoMemory(main, { env, home });
  const sync = inspectPersonalSync({ home, env, orbit });
  const packs = inspectPacks(main);
  const ideaScan = scanIdeaNotes(ideasDir, { main, now, home });
  const socratesPanel = inspectFrontierSeats(main, { env: { ...env, HOME: env.HOME || home }, platform, now });
  let worktrees;
  try {
    const linked = linkedWorktrees(main);
    worktrees = { linkedCount: linked.length, paths: linked.map((p) => homeRelative(p, home)) };
  } catch (error) {
    worktrees = { unavailable: error.message || String(error) };
  }

  const warnings = [];
  if (systems.maintain?.refusal) warnings.push(`maintain pull refused: ${systems.maintain.refusal.result}`);
  if (systems.health?.status === 'warn') warnings.push(`BAU health scorecard warn: ${systems.health.warnings.join(', ')}`);
  if (systems.lander?.held) warnings.push(`lander held batch ${systems.lander.held.batch} (${systems.lander.held.reason})`);
  if (systems.router && ['expired', 'none', 'unavailable'].includes(systems.router.state)) warnings.push(`router activation ${systems.router.state}`);
  if (systems.freezes?.longBlocks?.length) warnings.push(`${systems.freezes.longBlocks.length} long-blocked freeze(s)`);
  if (systems.headless?.silent?.length) warnings.push(`${systems.headless.silent.length} silent headless dispatch(es)`);
  if (systems.headless?.crashed?.length) warnings.push(`${systems.headless.crashed.length} crashed headless dispatch(es)`);
  if (einstein?.staleLock) warnings.push('Einstein stale live.lock / live.json');
  if (einstein?.backpressure && einstein.backpressure.items >= einstein.backpressure.limit) {
    warnings.push(`Einstein pool backpressure full (${einstein.backpressure.items}/${einstein.backpressure.limit})`);
  }
  if (memory.overCap) warnings.push(`Claude auto-memory MEMORY.md exceeds 25 KiB (${Math.round(memory.indexBytes / 1024)} KiB)`);
  if (memory.brokenRefs.length) warnings.push(`Claude auto-memory cites ${memory.brokenRefs.length} missing repo path(s)`);
  if (sync.drift?.length) {
    const steps = [...new Set(sync.drift.map((d) => d.step))].join(', ');
    warnings.push(`cross-harness skills/personal-rules drift (${sync.drift.length} item(s): ${steps})`);
  }
  if (packs.oversized.length) warnings.push(`${packs.oversized.length} knowledge pack(s) over size budget`);
  if (ideaScan.stale.length) warnings.push(`${ideaScan.stale.length} exploring idea note(s) untouched >30d`);
  if (socratesPanel.missingRequired.length) {
    warnings.push(`Socrates panel 3-seat readiness degraded (${socratesPanel.readyCount}/${socratesPanel.totalCount} ready; missing: ${socratesPanel.missingRequired.join(', ')})`);
  }

  return {
    version: 1,
    capturedAt: new Date(now).toISOString(),
    project: project.name,
    status: warnings.length ? 'warn' : 'ok',
    warnings,
    systems,
    socratesPanel,
    einstein,
    memory,
    sync,
    packs,
    worktrees,
    ideas: {
      total: ideaScan.notes.length,
      active: ideaScan.active.length,
      stale: ideaScan.stale.map((n) => ({ label: n.label, title: n.title, ageDays: n.ageDays })),
    },
  };
}

export function renderPmHealth(h) {
  if (h?.unavailable) return `PM health unavailable: ${h.unavailable}`;
  const lines = [`Orbit Health · ${h.project} · ${h.status.toUpperCase()}`];
  if (h.warnings.length) {
    lines.push('', 'Warnings:');
    for (const w of h.warnings) lines.push(`  - ${w}`);
  } else {
    lines.push('', 'Warnings: none');
  }
  const s = h.systems;
  lines.push(
    '',
    'Systems:',
    `  maintain:   ${s.maintain.optedIn && s.maintain.enrolled ? `on (${s.maintain.cadence})` : 'off'}${s.maintain.refusal ? ` · refused: ${s.maintain.refusal.result}` : ''}`,
    `  scorecard:  ${s.health.present ? `${s.health.status} (as of ${s.health.date}${s.health.stale ? ', stale' : ''})` : 'not recorded'}`,
    `  freezes:    ${s.freezes.active} active (${s.freezes.longBlocks.length} long-blocked)`,
    `  headless:   ${s.headless.running.length} running · ${s.headless.silent.length} silent · ${s.headless.crashed.length} crashed`,
  );
  if (s.lander) lines.push(`  lander:     ${s.lander.state}${s.lander.held ? ` (held: ${s.lander.held.batch})` : ''}`);
  if (s.router) lines.push(`  router:     ${s.router.state}${s.router.daysLeft != null ? ` (${s.router.daysLeft}d left)` : ''}`);
  if (h.socratesPanel) {
    const sp = h.socratesPanel;
    lines.push('', `Socrates Panel (3-seat readiness: ${sp.readyCount}/${sp.totalCount} ready, required on ${sp.platform}: ${sp.required.join(', ')}):`);
    for (const reviewer of ['codex', 'claude', 'antigravity']) {
      const seat = sp.seats?.[reviewer];
      if (!seat) continue;
      const summary = seat.ready
        ? (seat.fallback
          ? `${seat.seat} (${seat.model}, ${seat.effort}) · fallback from ${seat.fallbackFrom}: ${seat.fallbackReason}`
          : `${seat.seat} (${seat.model}, ${seat.effort}) · ready`)
        : `unavailable (${seat.reason})`;
      lines.push(`  ${(`${reviewer}:`).padEnd(12)} ${summary}`);
    }
  }
  lines.push(
    '',
    'Einstein:',
    h.einstein?.unavailable
      ? `  unavailable (${h.einstein.unavailable})`
      : `  status: ${h.einstein.live ? `LIVE (${h.einstein.live.phase})` : h.einstein.staleLock ? 'stale lock' : 'idle'} · schedule: ${h.einstein.schedule} · pool: ${h.einstein.openProposals} open / ${h.einstein.backpressure.limit} limit${h.einstein.invalidRuns ? ` (${h.einstein.invalidRuns} invalid)` : ''}`,
    '',
    'Memory & Harness Hygiene:',
    `  auto-memory: ${h.memory.present ? `${Math.round(h.memory.indexBytes / 1024)}/${Math.round(h.memory.capBytes / 1024)} KiB · ${h.memory.topicFiles} topic files · ${h.memory.brokenRefs.length} broken refs` : 'none'} (${h.memory.path})`,
    `  skills/rules sync: ${h.sync.status}${h.sync.drift?.length ? ` (${[...new Set(h.sync.drift.map((d) => d.step))].join(', ')})` : ''}`,
    `  packs:       ${h.packs.present ? `${h.packs.count} pack(s), ${h.packs.oversized.length} oversized` : 'none'}`,
    `  worktrees:   ${h.worktrees?.unavailable ? `unavailable (${h.worktrees.unavailable})` : `${h.worktrees.linkedCount} linked`}`,
    `  idea notes:  ${h.ideas.active} active / ${h.ideas.total} total (${h.ideas.stale.length} stale >30d)`,
  );
  return lines.join('\n');
}
