// A program can dispatch a lane without a coordinator only when every remaining task is free.
import { existsSync, readdirSync } from 'node:fs';
import { batchClaims, readBatchRuns } from '../ops/batch_claims.mjs';
import { extractTaskIds } from './backlog_records.mjs';

export function checkProgramClaims({ main, runs, runId, lane, firstUnit, verdict, sh, outsideTasks = [] }) {
  // Only durable operator handoffs supplied by startMemberRun exempt active claims. Ordinary
  // pre-flight drops still follow the strict DONE-only exemption below.
  const outside = new Set(outsideTasks);
  const tasks = [...new Set(lane.plan_snapshot.units.slice(firstUnit - 1).flatMap(u => u.scope.tasks ?? []))].filter(id => !outside.has(id));
  if (!tasks.length) return null;
  const firstTasks = lane.plan_snapshot.units[firstUnit - 1].scope.tasks ?? [];
  const branch = lane.plan_snapshot.workspace?.branch;
  const firstBranch = typeof branch === 'string' ? branch.replaceAll('{unit}', String(firstUnit)) : null;
  const refuse = detail => ({ code: 'plan-invalid', detail: `program task claims: ${detail}` });
  const facts = verdict.facts;
  for (const id of tasks) {
    const row = facts.rows?.[id];
    if (!row) return refuse(`${id}: backlog record missing`);
    const dropped = verdict.drop.find(d => d.task === id);
    // A task that landed before this start (DONE, so the pre-flight drops its unit) is finished, not claimed:
    // the run starts with --yes-drops and leaves that unit out, as the program file foresaw.
    if (row.status === 'DONE' && !row.route && dropped) continue;
    if (row.status !== 'TODO' || row.route) return refuse(`${id}: backlog status ${row.status}${row.route ? ', routed' : ''}`);
    if (dropped) return refuse(`${id}: ${dropped.reasons.map(r => r.detail).join('; ')}`);
    if (!facts.prs || facts.prs.error || facts.prs.unknown?.length) return { code: 'open-prs-unknown', detail: facts.prs?.error ?? 'program task claims: incomplete PR facts' };
    if (facts.prs.holds?.[id]?.length) return refuse(`${id}: ${facts.prs.holds[id].join('; ')}`);
    if (!Array.isArray(facts.worktrees)) return refuse('worktree claims unavailable');
    const tree = facts.worktrees.find(w => w.ids.includes(id));
    if (tree) return refuse(`${id}: dispatched in worktree ${tree.path}`);
  }
  // The default adapter has no PR reader. Always make a complete paginated query as well as
  // respecting the adapter's project-specific holds, so an absent adapter cannot prove tasks free.
  const prs = sh('gh', ['api', '--paginate', '--slurp', 'repos/{owner}/{repo}/pulls?state=open&per_page=100'], { cwd: main });
  try {
    if (prs.code !== 0) throw new Error(prs.stderr || prs.stdout || 'PR query failed');
    const pages = JSON.parse(prs.stdout);
    if (!Array.isArray(pages) || !pages.every(Array.isArray)) throw new Error('malformed PR pages');
    for (const pr of pages.flat()) {
      if (!Number.isInteger(pr.number) || typeof pr.title !== 'string' || typeof pr.head?.ref !== 'string'
        || !(pr.body === null || typeof pr.body === 'string')) throw new Error('malformed PR record');
      // A test-failure retry resumes its first unit's open PR. It cannot take another branch's
      // claim or a later unit's task, even when that task appears on its own branch's PR.
      const held = extractTaskIds(pr.title, pr.body ?? '', pr.head.ref).filter(id => tasks.includes(id)
        && !(pr.head.ref === firstBranch && firstTasks.includes(id)));
      if (held.length) return refuse(`${held.join(', ')}: open PR #${pr.number}`);
    }
  } catch (e) { return { code: 'open-prs-unknown', detail: `program task claims: ${e.message}` }; }
  // readBatchRuns reports malformed members and a runs dir it cannot list; the direct read first keeps
  // program start's own answer to the latter, a thrown error. launch.lock is this launcher's own lock directory.
  if (existsSync(runs)) readdirSync(runs);
  const batch = readBatchRuns(runs, { root: main });
  const errors = Object.entries(batch.errors).filter(([id]) => id !== 'launch.lock');
  if (errors.length) return refuse(`cannot read live run claims: ${errors.map(([id, why]) => `${id}: ${why}`).join('; ')}`);
  const others = batch.runs.filter(r => r.runId !== runId);
  const claims = batchClaims(others);
  for (const id of tasks) if (claims[id]) return refuse(`${id}: live batch ${claims[id].run} unit ${claims[id].unit}`);
  // An initialized program member can be awaiting its supervisor acknowledgment; its reservation counts.
  for (const r of others.filter(r => r.run.program && !r.entries.some(e => ['supervisor-start', 'supervisor-stop'].includes(e.event)))) {
    const held = r.plan.units.slice((r.run.first_unit ?? 1) - 1).flatMap(u => u.scope.tasks ?? []).filter(id => tasks.includes(id));
    if (held.length) return refuse(`${held.join(', ')}: pending batch ${r.runId}`);
  }
  return null;
}
