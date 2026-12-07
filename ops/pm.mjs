#!/usr/bin/env node
// pm.mjs: Orbit's single front-door Project Manager CLI & interactive launcher.
//
//   orbit pm [--provider claude|codex|antigravity] [--model <m>] [--effort <e>] [--topic <t>] [--note <file>] [--resume [id]] [--sandbox] [--print-cmd]
//   orbit pm status [--offline] [--json]
//   orbit pm health [--json]
//   orbit pm orbit-info [--json]
//   orbit pm pulse [--offline]
//   orbit pm mint --title <t> [...] | --plan <plan.json> [...]
//   orbit pm mints [--prune] [--json]
//   orbit pm critique <note.md | initiative-id> [--reviewer antigravity|claude|codex] [--single] [--reviewers codex,claude,antigravity] [--require-all] [--allow-degraded <reason>] [--again <reason>] [--profile <name>] [--json]
//   orbit pm notebook [--decide "<text>"] [--prune] [--json]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isMain } from '../lib/is-main.mjs';
import { loadProject, mainCheckout, topLevel } from '../plugin/lib/config.mjs';
import { pmClaudeAllow, pmClaudeDeny } from '../plugin/lib/pm-guard.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { collectPmSnapshot, readAllBuiltinTasks, renderPmStatus, renderProjectPulse } from '../lib/pm-snapshot.mjs';
import { collectPmHealth, renderPmHealth } from '../lib/pm-health.mjs';
import { collectOrbitInfo, renderOrbitInfo } from '../lib/pm-info.mjs';
import { pruneDecisions, readDecisions, recordDecision, writeLastSession } from '../lib/pm-notebook.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { HOLD_RELEASE } from '../lib/antigravity-adapter.mjs';
import { TASK_ID } from './backlog_cli.mjs';
import { deliveryMap, deliveryMapText } from './delivery_map.mjs';
import { pruneMintReceipts, main as mintMain } from './pm_mint.mjs';
import { renderPmBrief } from './pm_brief.mjs';
import { DEFAULT_MODEL, brainstormProject, sq } from './brainstorm.mjs';
import {
  crossFamilyReviewer,
  findLatestSocratesReview,
  initiativeRevision,
  parsePanelRecord,
  pickPanelReviewer,
  pmCritiqueDir,
  pmCritiqueRecordPath,
} from '../lib/socrates-incorporation.mjs';
import { loadProfile } from './socrates_profile.mjs';
import { failureReason, withCarbonNotice, writeCritiqueAtomic } from './socrates_mcp.mjs';

const OPS = dirname(fileURLToPath(import.meta.url));
const ORBIT_HOME = resolve(OPS, '..');
export const PM_PROVIDERS = Object.freeze(['claude', 'codex', 'antigravity']);
export const CRITIQUE_REVIEWERS = Object.freeze(['antigravity', 'claude', 'codex']);

function gitOut(cwd, args, env = process.env) {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', env, timeout: 10_000 });
  return r.status === 0 ? r.stdout.trim() : null;
}

/**
 * Build Claude interactive PM settings: no OS sandbox, full view + web/browser, read-only CLI allowlist (with the
 * dispatch, drain and merge commands `pm`, the main checkout's pm authority, enables), secret-read deny.
 */
export function pmClaudeSettings({ ideas, pm = null, home = homedir(), env = process.env }) {
  return {
    permissions: {
      defaultMode: 'default',
      allow: pmClaudeAllow(ideas, pm),
      deny: pmClaudeDeny({ home, env }),
    },
  };
}

/** Build the provider command + argv + env for an interactive PM front-door session. */
export function buildPmLaunch({
  provider = 'claude',
  model = null,
  effort = null,
  main,
  base = 'main',
  ideas,
  startSha = '',
  brief,
  projectName = 'project',
  resume = null,
  pm = null,
  home = homedir(),
  env = process.env,
}) {
  if (!PM_PROVIDERS.includes(provider)) {
    throw new Error(`orbit pm: unknown provider "${provider}" (expected claude, codex or antigravity)`);
  }
  const title = `🧭 PM · ${projectName}`;
  const launchEnv = {
    ORBIT_SESSION_ROLE: 'pm',
    ORBIT_PM_PROVIDER: provider,
    ORBIT_INTERACTIVE_NO_YOLO: '1',
    ORBIT_MAIN: main,
    ORBIT_BASE: base,
    ORBIT_PM_IDEAS: ideas,
    ORBIT_PM_START_SHA: startSha || '',
    AGENT_SHARE: '1',
    AGENT_LABEL: title,
  };

  let command;
  let args;
  if (provider === 'claude') {
    const settings = pmClaudeSettings({ ideas, pm, home, env });
    command = 'claude';
    args = [
      '-n', `pm: ${projectName}`,
      ...(model ? ['--model', model] : []),
      ...(resume === true ? ['--continue'] : typeof resume === 'string' && resume ? ['--resume', resume] : []),
      '--settings', JSON.stringify(settings),
      '--', brief,
    ];
  } else if (provider === 'codex') {
    if (resume) {
      throw new Error('orbit pm: --resume is not supported for Codex PM sessions; start fresh (external DECISIONS.md preserves continuity)');
    }
    command = 'codex';
    args = [
      '-c', 'approval_policy="on-request"',
      ...(model ? ['-m', model] : []),
      ...(effort ? ['-c', `model_reasoning_effort=${JSON.stringify(effort)}`] : []),
      brief,
    ];
  } else {
    // Hold the release AGY_CHECKED was checked on, as headless workers do (HOLD_RELEASE); an explicit caller value,
    // such as AGY_CLI_DISABLE_AUTO_UPDATE=false, is the operator's choice and is kept.
    launchEnv.AGY_CLI_DISABLE_AUTO_UPDATE = env.AGY_CLI_DISABLE_AUTO_UPDATE || HOLD_RELEASE.AGY_CLI_DISABLE_AUTO_UPDATE;
    command = 'agy';
    args = [
      ...(model ? ['--model', model] : []),
      ...(effort ? ['--effort', effort] : []),
      ...(resume === true ? ['--continue'] : typeof resume === 'string' && resume ? ['--resume', resume] : []),
      '--prompt-interactive', brief,
    ];
  }

  const envPrefix = Object.entries(launchEnv).map(([k, v]) => `${k}=${sq(v)}`);
  const shellCommand = [...envPrefix, command, ...args.map(sq)].join(' ');
  return { provider, title, cwd: main, command, args, env: launchEnv, shellCommand };
}

/**
 * Why a task is not an initiative umbrella `orbit pm critique <id>` can review, or null when it is one: type EN, no
 * kind, no acceptance criteria and at least one member other than itself. The id prefix does not matter (a T- task
 * may be an umbrella), so a single implementation task or an empty umbrella is refused before any drain check runs.
 */
export function umbrellaRefusal(row, memberIds) {
  if (String(row?.type ?? '').toUpperCase() !== 'EN') return `is type ${row?.type ?? 'unknown'}, not an initiative (type: EN)`;
  if (row.kind) return `is an implementation task (kind: ${row.kind})`;
  if (Array.isArray(row.acceptance_criteria) && row.acceptance_criteria.length > 0) return 'is an implementation task (it has acceptance criteria)';
  if (!memberIds.length) return 'has no member tasks (nothing in depends_on and no task file linked)';
  return null;
}

/** Run Socrates critique on an idea note (.md) or an initiative umbrella's bundle (parallel frontier panel by default). */
export async function runCritique(target, {
  reviewer = null,
  single = false,
  reviewers = null,
  requireAll = false,
  allowDegraded = null,
  again = null,
  profile = null,
  json = false,
  cwd = process.cwd(),
  env = process.env,
} = {}) {
  const root = topLevel(cwd);
  if (!root) throw new Error('orbit pm critique: run inside a git repository');
  const main = mainCheckout(root);
  const project = loadProject(main);
  const ideas = env.ORBIT_IDEAS || project.ideas;
  const planAuthor = PM_PROVIDERS.includes(env.ORBIT_PM_PROVIDER) ? env.ORBIT_PM_PROVIDER : 'claude';
  const crossFamily = crossFamilyReviewer(planAuthor, { carbonFirst: false });
  const carbonFirst = project.socrates?.carbonFirst !== false;
  const explicit = reviewer !== null && reviewer !== undefined;
  if (explicit && !CRITIQUE_REVIEWERS.includes(reviewer)) {
    throw new Error(`orbit pm critique: --reviewer must be antigravity, claude or codex (got ${reviewer || 'empty'})`);
  }
  const hasPanelFlags = Boolean(reviewers || requireAll || allowDegraded !== null || again !== null);
  if (explicit && single) {
    throw new Error('orbit pm critique: --reviewer and --single cannot be combined');
  }
  if ((explicit || single) && hasPanelFlags) {
    throw new Error('orbit pm critique: --reviewer/--single cannot be combined with panel options (--reviewers, --require-all, --allow-degraded, --again)');
  }
  if (allowDegraded !== null && !String(allowDegraded).trim()) {
    throw new Error('orbit pm critique: --allow-degraded requires a non-empty reason');
  }
  if (again !== null && !String(again).trim()) {
    throw new Error('orbit pm critique: --again requires a non-empty reason');
  }
  const usePanel = !explicit && !single;
  const primary = explicit ? reviewer : crossFamilyReviewer(planAuthor, { carbonFirst });
  const fallback = !explicit && single && primary === 'antigravity' ? crossFamily : null;

  const isDesignMapInjected = () => {
    try {
      const loaded = loadProfile({ main, config: project.socrates, ...(profile ? { name: profile } : {}) });
      if (!loaded.corpusDir) return false;
      const dmDir = project.designMap?.dir ? resolve(project.designMap.dir) : null;
      const corpus = resolve(loaded.corpusDir);
      return Boolean(dmDir && (corpus === dmDir || corpus.startsWith(`${dmDir}${sep}`)));
    } catch {
      return false;
    }
  };

  let fileToReview = null;
  let tempDir = null;
  let initiativeMeta = null;
  try {
    // An existing file always wins; otherwise a task id names an initiative umbrella on the built-in backlog.
    const candidate = resolve(cwd, target);
    if (!existsSync(candidate) && TASK_ID.test(target.toUpperCase())) {
      if (!builtinBacklog(main, project.backlog)) {
        throw new Error('orbit pm critique <initiative-id> requires Orbit\'s built-in backlog');
      }
      const all = readAllBuiltinTasks(main, project.backlog.dir);
      const dm = deliveryMap(target.toUpperCase(), all);
      if (!dm) throw new Error(`orbit pm critique: initiative ${target} not found in ${project.backlog.dir}/`);
      const byId = new Map(all.map((t) => [String(t.id).toUpperCase(), t]));
      const enRow = byId.get(dm.id.toUpperCase()) ?? { id: dm.id, title: dm.title };
      // The drain's own scope (ops/drain.mjs scopeOf): a body link back to the umbrella itself is not a member.
      const self = dm.id.toUpperCase();
      const members = dm.members.filter((m) => String(m.id).toUpperCase() !== self);
      const memberIds = members.map((m) => String(m.id).toUpperCase());
      const refusal = umbrellaRefusal(enRow, memberIds);
      if (refusal) throw new Error(`orbit pm critique: ${dm.id} ${refusal}; critique an initiative umbrella (type: EN, no kind, no acceptance criteria, at least one member) or a note file`);
      const memberRows = memberIds.map((id) => byId.get(id)).filter(Boolean);
      const revision = initiativeRevision(enRow, memberRows);
      const headSha = gitOut(main, ['rev-parse', 'HEAD'], env);
      const priorRecord = findLatestSocratesReview(main, dm.id)?.record ?? null;
      let changedFiles = [];
      if (priorRecord?.base_sha && headSha && priorRecord.base_sha !== headSha) {
        const anc = spawnSync('git', ['-C', main, 'merge-base', '--is-ancestor', priorRecord.base_sha, headSha], { encoding: 'utf8', env, timeout: 10_000 });
        if (anc.status === 0) {
          const diff = gitOut(main, ['diff', '--name-only', `${priorRecord.base_sha}..${headSha}`], env);
          changedFiles = diff ? diff.split('\n').map((s) => s.trim()).filter(Boolean) : [];
        }
      }
      initiativeMeta = {
        id: dm.id,
        revision,
        baseSha: headSha,
        changedFiles,
        recordPath: pmCritiqueRecordPath(main, dm.id),
      };
      const drainCheck = spawnSync(process.execPath, [join(OPS, 'drain.mjs'), dm.id, '--check'], { cwd: main, env, encoding: 'utf8', timeout: 30_000 });
      const bundle = [
        `# Pre-Drain Initiative Critique Bundle: ${dm.id} — ${dm.title}`,
        '',
        '## Delivery Map',
        '```',
        deliveryMapText(dm),
        '```',
        '',
        '## Drain Check (Compiled Order & Projected Plans)',
        '```',
        (drainCheck.stdout || drainCheck.stderr || '(unavailable)').trim(),
        '```',
        '',
        '## Member Task Specifications',
        ...members.map((m) => {
          const text = m.file && existsSync(m.file) ? readFileSync(m.file, 'utf8') : '(missing file)';
          return `\n### ${m.id}: ${m.title ?? 'missing'}\n\n${text}`;
        }),
      ].join('\n');
      const critiqueDir = pmCritiqueDir(main);
      mkdirSync(critiqueDir, { recursive: true });
      tempDir = mkdtempSync(join(critiqueDir, 'orbit-pm-critique-'));
      fileToReview = join(tempDir, `${dm.id.toLowerCase()}-pre-drain.md`);
      writeFileSync(fileToReview, bundle, 'utf8');
    } else {
      if (!existsSync(candidate)) throw new Error(`orbit pm critique: file not found: ${target}`);
      fileToReview = realpathSync(candidate);
    }

    const writeInitiativeRecord = ({ mode, reviewer: recReviewer, reviewersRan = null, critiquePath: outFile, critiques = null, carbonRefusal = null }) => {
      if (!initiativeMeta) return null;
      const record = {
        version: 1,
        initiative: initiativeMeta.id,
        initiative_revision: initiativeMeta.revision,
        ...(initiativeMeta.baseSha ? { base_sha: initiativeMeta.baseSha } : {}),
        created_at: new Date().toISOString(),
        mode,
        reviewer: recReviewer,
        ...(Array.isArray(reviewersRan) ? { reviewers_ran: reviewersRan } : {}),
        plan_author: planAuthor,
        design_map_injected: isDesignMapInjected(),
        critique_path: outFile,
        ...(critiques ? { critiques } : {}),
        carbon_refusal: carbonRefusal,
        dispositions: [],
        changed_files: initiativeMeta.changedFiles,
      };
      writeAtomic(initiativeMeta.recordPath, `${JSON.stringify(record, null, 2)}\n`);
      return initiativeMeta.recordPath;
    };

    if (usePanel) {
      const panelArgs = [
        join(OPS, 'socrates.mjs'),
        'panel',
        '--file', fileToReview,
        '--context', main,
        ...(reviewers ? ['--reviewers', reviewers] : []),
        ...(profile ? ['--profile', profile] : []),
        ...(requireAll ? ['--require-all'] : []),
        ...(allowDegraded ? ['--allow-degraded', String(allowDegraded).trim()] : []),
        ...(again ? ['--again', String(again).trim()] : []),
      ];
      const res = spawnSync(process.execPath, panelArgs, { cwd: main, env: { ...env, ORBIT_IDEAS: ideas }, encoding: 'utf8' });
      const panelOut = String(res.stdout ?? '').trim().split('\n').at(-1) || '';
      if (res.status !== 0 || !panelOut || !existsSync(panelOut)) {
        throw new Error(`socrates panel failed: ${(res.stderr || res.stdout || res.error?.message || `exit ${res.status}`).trim()}`);
      }
      const parsed = parsePanelRecord(readFileSync(panelOut, 'utf8'));
      const reviewerRows = parsed.reviewers.map(([rev, status, reason, model, how, critique]) => ({
        reviewer: rev, status, reason, model, how, critique,
      }));
      const reviewersRan = reviewerRows.filter((r) => r.status === 'ran').map((r) => r.reviewer);
      const carbonRow = reviewerRows.find((r) => r.reviewer === 'antigravity');
      const carbonRefusal = carbonRow && carbonRow.status !== 'ran'
        ? (carbonRow.reason || 'antigravity did not run')
        : null;
      const selectedReviewer = pickPanelReviewer(reviewersRan, planAuthor, { carbonFirst });
      const critiques = Object.fromEntries(reviewerRows.filter((r) => r.status === 'ran' && r.critique).map((r) => [r.reviewer, r.critique]));
      const reviewRecordPath = writeInitiativeRecord({
        mode: 'panel',
        reviewer: selectedReviewer,
        reviewersRan,
        critiquePath: panelOut,
        critiques,
        carbonRefusal,
      });
      if (json) {
        console.log(JSON.stringify({
          ok: true,
          mode: 'panel',
          target,
          output: panelOut,
          reviewers: reviewerRows,
          reviewers_ran: reviewersRan,
          carbon_refusal: carbonRefusal,
          ...(reviewRecordPath ? { review_record: reviewRecordPath, initiative_revision: initiativeMeta.revision } : {}),
        }, null, 2));
      } else {
        process.stdout.write(`${panelOut}\n`);
      }
      return 0;
    }

    const runTurn = (rev) => spawnSync(process.execPath, [
      join(OPS, 'socrates.mjs'),
      '--reviewer', rev,
      '--file', fileToReview,
      '--context', main,
      ...(profile ? ['--profile', profile] : []),
    ], { cwd: main, env: { ...env, ORBIT_IDEAS: ideas }, encoding: 'utf8' });
    const turnOutput = (r) => {
      const out = String(r.stdout ?? '').trim().split('\n').at(-1) || '';
      return r.status === 0 && out && existsSync(out) ? out : null;
    };
    const turnFailure = (r) => ({ code: r.status ?? 1, out: r.stdout ?? '', err: r.stderr || r.error?.message || r.stdout || '' });

    let ranReviewer = primary;
    let carbonRefusal = null;
    const first = runTurn(primary);
    let outPath = turnOutput(first);
    if (!outPath) {
      if (fallback) {
        carbonRefusal = failureReason(turnFailure(first));
        const second = runTurn(fallback);
        outPath = turnOutput(second);
        if (!outPath) {
          throw new Error(`socrates failed: Carbon (antigravity) failed: ${carbonRefusal}; fallback (${fallback}) failed: ${failureReason(turnFailure(second))}`);
        }
        const annotated = withCarbonNotice(readFileSync(outPath, 'utf8'), carbonRefusal);
        writeCritiqueAtomic(outPath, annotated);
        ranReviewer = fallback;
      } else {
        throw new Error(`socrates failed: ${(first.stderr || first.stdout || first.error?.message || `exit ${first.status}`).trim()}`);
      }
    }
    const reviewRecordPath = writeInitiativeRecord({
      mode: 'single',
      reviewer: ranReviewer,
      critiquePath: outPath,
      carbonRefusal,
    });
    if (json) {
      console.log(JSON.stringify({
        ok: true,
        target,
        reviewer: ranReviewer,
        output: outPath,
        carbon_refusal: carbonRefusal,
        ...(reviewRecordPath ? { review_record: reviewRecordPath, initiative_revision: initiativeMeta.revision } : {}),
      }, null, 2));
    } else {
      process.stdout.write(`${outPath}\n`);
    }
    return 0;
  } finally {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  }
}

async function runNotebook(argv) {
  const { values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      decide: { type: 'string' },
      prune: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });
  const root = topLevel();
  if (!root) { console.error('orbit pm notebook: run inside a git repository'); return 2; }
  const main = mainCheckout(root);
  const project = loadProject(main);
  const ideas = process.env.ORBIT_IDEAS || project.ideas;
  let result;
  if (values.decide) result = recordDecision(ideas, values.decide);
  else if (values.prune) result = pruneDecisions(ideas);
  else result = readDecisions(ideas);
  if (values.json) console.log(JSON.stringify(result, null, 2));
  else if (values.decide) console.log(`Recorded decision in ${result.path} (${result.kept} kept, ${result.pruned} archived)`);
  else if (values.prune) console.log(`Pruned ${result.pruned} decision(s) (${result.kept} kept)`);
  else console.log(result.entries.length ? result.entries.join('\n') : 'No PM decisions recorded yet.');
  return 0;
}

async function launchInteractive(argv) {
  const { values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      provider: { type: 'string', default: 'claude' },
      model: { type: 'string' },
      effort: { type: 'string' },
      topic: { type: 'string' },
      note: { type: 'string' },
      resume: { type: 'boolean', default: false },
      'resume-id': { type: 'string' },
      sandbox: { type: 'boolean', default: false },
      offline: { type: 'boolean', default: false },
      'print-cmd': { type: 'boolean', default: false },
      'record-session': { type: 'boolean', default: false },
      'no-fetch': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  const root = topLevel();
  if (!root) { console.error('orbit pm: run inside a git repository adopted with .orbit/config.json'); return 2; }
  const main = mainCheckout(root);
  const project = loadProject(main);
  const ideas = process.env.ORBIT_IDEAS || project.ideas;

  // Optional --sandbox delegates to legacy strict OS-sandboxed seedling launcher
  if (values.sandbox) {
    const provider = values.provider === 'codex' ? 'codex' : 'claude';
    const topic = values.topic || `pm-sandbox-${project.name}`;
    const sha = gitOut(main, ['rev-parse', '--short', `origin/${project.base}`]) || gitOut(main, ['rev-parse', '--short', 'HEAD']) || 'HEAD';
    const dir = project.brainstorm || main;
    const args = [join(OPS, 'brainstorm.mjs'), 'command', provider, '--topic', topic, '--dir', dir, '--main', main, '--wt', project.worktrees, '--sha', sha, '--ideas', ideas];
    if (values.note) args.push('--note', resolve(values.note));
    const r = spawnSync(process.execPath, args, { cwd: main, encoding: 'utf8' });
    if (r.status !== 0) { console.error((r.stderr || r.stdout || 'sandbox launch failed').trim()); return 1; }
    process.stdout.write(r.stdout);
    return 0;
  }

  // Non-destructive fetch of origin/<base> so the startup pulse sees the latest repo tip without touching any live checkout
  if (!values['no-fetch'] && !values.offline) {
    spawnSync('git', ['-C', main, 'fetch', '-q', 'origin', project.base], { encoding: 'utf8', timeout: 10_000 });
  }

  // Opportunistically prune stale (>14d) completed mint receipts
  if (!values['print-cmd']) {
    try { pruneMintReceipts(main); } catch { /* non-fatal */ }
  }

  const snap = await collectPmSnapshot(main, { offline: values.offline || values['print-cmd'], skipStatus: values['print-cmd'] });
  const startSha = snap?.project?.originSha || snap?.project?.headSha || '';
  const pulse = renderProjectPulse(snap, { ideasDir: ideas });

  let notePath = null;
  let noteText = null;
  if (values.note) {
    notePath = resolve(values.note);
    if (existsSync(notePath)) noteText = readFileSync(notePath, 'utf8');
  }

  const defaultClaudeModel = brainstormProject(project).model || DEFAULT_MODEL;
  const effectiveModel = values.model || (values.provider === 'claude' ? defaultClaudeModel : null);
  const brief = renderPmBrief({
    projectName: project.name,
    description: project.description ?? '',
    main,
    base: project.base,
    startSha,
    ideas,
    provider: values.provider,
    pulse,
    topic: values.topic || null,
    note: notePath,
    noteText,
    orbitHome: ORBIT_HOME,
    pm: project.pm,
  });

  const resumeOpt = values['resume-id'] || (values.resume ? true : null);
  const launch = buildPmLaunch({
    provider: values.provider,
    model: effectiveModel,
    effort: values.effort || null,
    main,
    base: project.base,
    ideas,
    startSha,
    brief,
    projectName: project.name,
    resume: resumeOpt,
    pm: project.pm,
  });

  if (values['print-cmd']) {
    if (values['record-session']) {
      try { writeLastSession(main, { sha: startSha, provider: values.provider }); } catch { /* best effort */ }
    }
    if (values.json) console.log(JSON.stringify({ title: launch.title, cwd: launch.cwd, provider: launch.provider, command: launch.shellCommand }, null, 2));
    else process.stdout.write(`${launch.title}\n${launch.shellCommand}\n`);
    return 0;
  }

  // Record session start checkpoint for next temporal session's "Since last PM" delta
  try { writeLastSession(main, { sha: startSha, provider: values.provider }); } catch { /* best effort */ }

  // Spawn interactive session attached to current terminal
  const child = spawnSync(launch.command, launch.args, {
    cwd: launch.cwd,
    env: { ...process.env, ...launch.env },
    stdio: 'inherit',
  });
  return child.status ?? (child.error ? 1 : 0);
}

export async function main(argv) {
  const [sub, ...rest] = argv;
  if (sub === 'status') {
    const { values } = parseArgs({ args: rest, options: { json: { type: 'boolean', default: false }, offline: { type: 'boolean', default: false } } });
    const snap = await collectPmSnapshot(undefined, { offline: values.offline });
    console.log(values.json ? JSON.stringify(snap, null, 2) : renderPmStatus(snap));
    return snap?.unavailable ? 1 : 0;
  }
  if (sub === 'health') {
    const { values } = parseArgs({ args: rest, options: { json: { type: 'boolean', default: false } } });
    const h = collectPmHealth();
    console.log(values.json ? JSON.stringify(h, null, 2) : renderPmHealth(h));
    return h?.unavailable ? 1 : 0;
  }
  if (sub === 'orbit-info') {
    const { values } = parseArgs({ args: rest, options: { json: { type: 'boolean', default: false } } });
    const info = collectOrbitInfo();
    console.log(values.json ? JSON.stringify(info, null, 2) : renderOrbitInfo(info));
    return info?.unavailable ? 1 : 0;
  }
  if (sub === 'pulse') {
    const { values } = parseArgs({
      args: rest,
      options: {
        offline: { type: 'boolean', default: false },
        preview: { type: 'boolean', default: false },
        main: { type: 'string' },
      },
    });
    const mainDir = values.main ? resolve(values.main) : (() => {
      const root = topLevel();
      return root ? mainCheckout(root) : null;
    })();
    const ideas = mainDir ? (process.env.ORBIT_IDEAS || loadProject(mainDir).ideas) : null;
    const snap = await collectPmSnapshot(mainDir || undefined, {
      main: mainDir,
      offline: values.offline || values.preview,
      skipStatus: true,
      skipWorktrees: values.preview,
    });
    console.log(renderProjectPulse(snap, { ideasDir: ideas }));
    return snap?.unavailable ? 1 : 0;
  }
  if (sub === 'mint') return mintMain(rest);
  if (sub === 'mints') return mintMain(['--list', ...rest]);
  if (sub === 'notebook') return runNotebook(rest);
  if (sub === 'critique') {
    const { values, positionals } = parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        reviewer: { type: 'string' },
        single: { type: 'boolean', default: false },
        reviewers: { type: 'string' },
        'require-all': { type: 'boolean', default: false },
        'allow-degraded': { type: 'string' },
        again: { type: 'string' },
        profile: { type: 'string' },
        json: { type: 'boolean', default: false },
      },
    });
    if (!positionals[0]) {
      console.error('usage: orbit pm critique <note.md | initiative-id> [--reviewer antigravity|claude|codex] [--single] [--reviewers codex,claude,antigravity] [--require-all] [--allow-degraded <reason>] [--again <reason>] [--profile <name>] [--json]');
      return 2;
    }
    return runCritique(positionals[0], {
      reviewer: values.reviewer,
      single: values.single,
      reviewers: values.reviewers ?? null,
      requireAll: values['require-all'],
      allowDegraded: values['allow-degraded'] ?? null,
      again: values.again ?? null,
      profile: values.profile ?? null,
      json: values.json,
    });
  }
  return launchInteractive(argv);
}

if (isMain(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (e) { console.error(e.message || String(e)); process.exitCode = 1; }
}
