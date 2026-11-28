// Export ignored program evidence into the boundary's branch; landing remains the brief's job.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { repoRoot } from './run.mjs';
import { dryNow } from './dry-clock.mjs';
import { loadProgram, observations, programDir, programStatus } from './program.mjs';

/** Intake is evidence, never an admission decision. Titles come from the landed ledger or mint event. */
export function programIntake(ctx) {
  const records = ctx.state.intake_records ?? ctx.records;
  const rows = new Map(records.map(r => [r.id, r]));
  const planned = new Set(ctx.state.snapshot.stages.flatMap(s => s.lanes.flatMap(l => l.plan_snapshot.units.flatMap(u => u.scope.tasks))));
  const runIds = new Set(ctx.runs.map(r => r.run_id));
  const mints = new Map(ctx.entries.filter(e => e.event === 'minted').map(e => [e.task, e]));
  for (const run of ctx.runs) for (const e of run.entries) if (e.event === 'task-minted') mints.set(e.task, { ...mints.get(e.task), ...e });
  for (const row of records) if (row.origin?.by === 'agent' &&
    (row.origin.program === ctx.state.snapshot.program || runIds.has(row.origin.run))) mints.set(row.id, mints.get(row.id) ?? {});
  const decisions = new Map(ctx.entries.filter(e => e.event === 'intake-decision').map(e => [`${e.outcome === 'critical' ? 'critical' : 'blocking'}:${e.task}`, e]));
  const task = (id, reason = null) => ({ id, title: rows.get(id)?.title || mints.get(id)?.title || 'title unavailable', reason });
  const intake = { critical: [], 'minted-not-admitted': [], 'found-held': [], 'operator-minted': [], 'claimed-blocking-but-rejected': [] };
  for (const e of decisions.values()) {
    const id = e.task;
    if (e.outcome === 'critical') intake.critical.push(task(id, e.reason));
    if (e.outcome === 'rejected') intake['claimed-blocking-but-rejected'].push(task(id, e.reason));
  }
  for (const id of mints.keys()) if (!planned.has(id)) intake['minted-not-admitted'].push(task(id));
  const baseline = Array.isArray(ctx.state.intake_baseline) ? new Set(ctx.state.intake_baseline) : null;
  if (baseline) for (const row of records) {
    if (row.origin?.by === 'operator' && !baseline.has(row.id) && !planned.has(row.id)) intake['operator-minted'].push(task(row.id));
  }
  const normal = text => text.trim().replace(/\s+/g, ' ').toLowerCase();
  const reservations = new Map(ctx.entries.filter(e => e.event === 'mint-reserved').map(e => [e.slot, normal(e.found)]));
  const mintedText = new Set([...mints].flatMap(([id, e]) => [normal(rows.get(id)?.title || e.title || ''), reservations.get(e.slot)].filter(Boolean)));
  const seen = new Set();
  for (const text of ctx.entries.filter(e => e.event === 'found-held').flatMap(e => e.items)) {
    const key = normal(text);
    if (seen.has(key) || mintedText.has(key)) continue;
    seen.add(key);
    const row = records.find(r => [r.id, r.title || '', r.id + ' ' + r.title, r.id + ' — ' + r.title].some(value => normal(value) === key));
    if (row && (mints.has(row.id) || planned.has(row.id))) continue;
    intake['found-held'].push(row ? task(row.id) : { id: null, title: text.trim(), reason: null });
  }
  for (const [key, items] of Object.entries(intake)) intake[key] = [...new Map(items.map(item => [item.id ?? normal(item.title), item])).values()]
    .sort((a, b) => (a.id ?? a.title).localeCompare(b.id ?? b.title));
  return { categories: intake, operator_baseline_available: baseline !== null };
}

export function intakeMarkdown(ctx) {
  const { categories, operator_baseline_available } = programIntake(ctx);
  const text = value => String(value).replace(/\s+/g, ' ').replace(/[\\`*_<>[\]]/g, '\\$&').trim();
  return '## Intake\n\n' + (operator_baseline_available ? '' : 'Operator-minted baseline unavailable for this legacy program; mint times are not inferred.\n\n') +
    Object.entries(categories).map(([name, items]) => '### ' + name + '\n\n' +
      (items.length ? items.map(item => '- ' + (item.id ?? 'unminted') + ' — ' + text(item.title) +
        (item.reason ? ' — ' + text(item.reason) : '')).join('\n') : '- none')).join('\n\n') + '\n';
}

// Normalize nested path fields at export, preserving narrative text such as slash-prefixed titles.
function reportPaths(root, targetRoot, common, dir) {
  const roots = [[loadProject(root).worktrees, '<worktrees>'], [dir, '<program-state>'],
    [targetRoot, '<repo>'], [root, '<repo>'], [path.dirname(common), '<repo>']]
    .flatMap(([base, label]) => [...new Set([path.resolve(base), ...(existsSync(base) ? [realpathSync(base)] : [])])].map(base => [base, label]));
  const portable = value => {
    if (typeof value !== 'string' || !path.isAbsolute(value)) return value;
    for (const [base, label] of roots) {
      const rel = path.relative(base, value);
      if (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel)) {
        return label + (rel ? '/' + rel.split(path.sep).join('/') : '');
      }
    }
    return '<local>/' + path.basename(value);
  };
  return (key, value) => {
    // A saved boundary lease may predate the current worktree configuration.
    if (key === 'boundary' && typeof value?.worktree === 'string' && path.isAbsolute(value.worktree)) {
      return { ...value, worktree: '<worktrees>/' + path.basename(value.worktree) };
    }
    return /(?:^|_)(?:worktrees?|paths?|files?|dirs?|roots?|report)$/.test(key)
      ? (Array.isArray(value) ? value.map(portable) : portable(value)) : value;
  };
}

export async function recordProgram(id, { root = repoRoot(), worktree = process.cwd(), dir = programDir(id), ...injected } = {}) {
  const git = (...args) => execFileSync('git', ['-C', worktree, 'rev-parse', ...args], { encoding: 'utf8' }).trim();
  const targetRoot = git('--show-toplevel');
  const common = realpathSync(git('--path-format=absolute', '--git-common-dir'));
  if (realpathSync(git('--path-format=absolute', '--git-dir')) === common) throw new Error('program report requires a linked worktree');
  const sourceCommon = execFileSync('git', ['-C', root, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim();
  if (common !== realpathSync(sourceCommon)) throw new Error('program report requires a worktree of the same repository');
  if (!existsSync(path.join(dir, 'program.json'))) throw new Error('program is not initialised');
  const options = injected.readings ? injected : { ...await observations(root), ...injected };
  options.at ??= dryNow();
  return withLock(path.join(dir, 'lock'), () => {
    const ctx = loadProgram(id, { ...options, dir }), status = programStatus(ctx, options);
    if (status.decision.action !== 'end') throw new Error('program has not ended; finish or drain it before recording');
    const destination = containedPath(targetRoot, path.posix.dirname(ctx.state.file));
    const report = containedPath(destination, 'REPORT.md');
    const stages = ctx.state.snapshot.stages.map(stage => {
      const end = ctx.entries.findLast(e => e.event === 'stage-end' && e.stage === stage.id);
      if (!end) return { stage: stage.id };
      const file = `report-${stage.id}.md`;
      // Read every report before writing any destination: missing evidence is never silently dropped.
      return { stage: stage.id, file, target: containedPath(destination, file), text: readFileSync(containedPath(dir, end.report), 'utf8') };
    });
    const intake = intakeMarkdown(ctx);
    const finalStage = stages.findLast(s => s.file);
    if (finalStage) finalStage.text = finalStage.text.trimEnd() + '\n\n' + intake;
    const index = stages.map(s => s.file ? `- [${s.stage}](${s.file})` : `- ${s.stage}: no end-stage report (unfinished or superseded).`).join('\n');
    const body = `# Program ${id} report\n\nStatus snapshot at ${new Date(options.at).toISOString()}. Accounting and coverage are as reported by \`program status --json\`; outstanding settlement remains explicit.\n\n## Status and metrics\n\n\`\`\`json\n${JSON.stringify(status, reportPaths(root, targetRoot, common, dir), 2)}\n\`\`\`\n\n## Stage reports\n\n${index}\n\n${intake}`;
    for (const stage of stages) if (stage.file) writeAtomic(stage.target, stage.text);
    writeAtomic(report, body);
    return { program: id, files: [report, ...stages.filter(s => s.file).map(s => s.target)].map(file => path.relative(targetRoot, file).split(path.sep).join('/')) };
  });
}
