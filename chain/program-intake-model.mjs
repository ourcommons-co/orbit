// Pure intake facts; a logged ruling alone never certifies a scope expansion.
import { createHash } from 'node:crypto';
export const scopeTasks = snapshot => [...new Set(snapshot.stages.flatMap(s => s.lanes.flatMap(l => l.plan_snapshot.units.flatMap(u => u.scope.tasks ?? []))))];
export function isFoundTask(ctx, row) {
  if (scopeTasks(ctx.state.snapshot).includes(row.id) || ctx.state.intake_baseline?.includes(row.id)) return false;
  if (row.origin?.by !== 'agent') return false;
  return row.origin.program === ctx.state.snapshot.program || ctx.runs.some(r => r.run_id === row.origin.run);
}
export function remainingClaimTargets(ctx, row) {
  const planned = new Set(scopeTasks(ctx.state.snapshot));
  const disposed = new Set(ctx.entries.filter(e => e.event === 'unit-skipped').flatMap(e => e.tasks));
  const rows = new Map(ctx.records.map(r => [r.id, r]));
  return (Array.isArray(row.blocks) ? row.blocks : []).flatMap(claim => {
    const target = rows.get(claim?.task), ac = target?.acceptance_criteria?.find(a => a.id === claim.ac);
    return planned.has(target?.id) && !disposed.has(target.id) && target.status !== 'DONE' && target.status !== 'WONTFIX' && !target.route && ac && !ac.done
      ? [{ claim, target, ac }] : [];
  });
}
export function intakeFingerprint(ctx, row) {
  const rows = new Map(ctx.records.map(r => [r.id, r]));
  const facts = { id: row.id, origin: row.origin, blocks: row.blocks, critical: row.critical,
    targets: (Array.isArray(row.blocks) ? row.blocks : []).map(c => {
      const target = rows.get(c?.task);
      return { id: target?.id, status: target?.status, route: target?.route, depends_on: target?.depends_on,
        ac: target?.acceptance_criteria?.find(a => a.id === c?.ac) };
    }) };
  return createHash('sha256').update(JSON.stringify(facts)).digest('hex');
}
export function intakeReviewTasks(ctx) {
  return ctx.records.filter(row => isFoundTask(ctx, row) && !['DONE', 'WONTFIX'].includes(row.status)
    && (row.critical === true || (Array.isArray(row.blocks) ? row.blocks.length : row.blocks !== undefined))
    && (ctx.state.intake_verified?.[row.id]?.fingerprint !== intakeFingerprint(ctx, row)
      || ctx.state.intake_verified?.[row.id]?.outcome === 'admitted' && ctx.state.intake_verified[row.id].program_sha256 !== ctx.state.program_sha256)).map(r => r.id);
}
export function verifiedBlockers(ctx) {
  return ctx.records.filter(row => {
    const proof = ctx.state.intake_verified?.[row.id];
    return isFoundTask(ctx, row) && row.status === 'TODO' && !row.route && row.critical !== true && remainingClaimTargets(ctx, row).length
      && proof?.outcome === 'admitted' && proof.program_sha256 === ctx.state.program_sha256 && proof.fingerprint === intakeFingerprint(ctx, row);
  }).map(r => r.id);
}
export function blockerStages(ctx, tasks) {
  const targets = new Set(ctx.records.filter(r => tasks.includes(r.id)).flatMap(r => remainingClaimTargets(ctx, r).map(t => t.target.id)));
  const superseded = new Set(ctx.entries.filter(e => e.event === 'replan' && e.outcome === 'landed').flatMap(e => Object.keys(e.supersedes ?? {})));
  return ctx.state.snapshot.stages.filter(s => !superseded.has(s.id) && !ctx.entries.some(e => e.event === 'stage-end' && e.stage === s.id)
    && s.lanes.some(l => l.plan_snapshot.units.some(u => u.scope.tasks?.some(t => targets.has(t)))));
}
