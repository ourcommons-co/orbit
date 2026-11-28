// Shared task claim validation for the backlog and the program's evidence gate.
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export function blockClaimErrors(row, rows) {
  const errors = [];
  if (row.critical !== undefined && typeof row.critical !== 'boolean') errors.push('critical: a boolean');
  if (row.blocks === undefined) return errors;
  if (!Array.isArray(row.blocks)) return [...errors, 'blocks: a list of { task, ac, evidence }'];
  for (const [i, claim] of row.blocks.entries()) {
    const prefix = `blocks[${i}]`;
    if (!object(claim)) { errors.push(`${prefix}: { task, ac, evidence }`); continue; }
    for (const key of Object.keys(claim)) if (!['task', 'ac', 'evidence'].includes(key)) errors.push(`${prefix}.${key}: unknown field`);
    const target = rows.get(claim.task);
    if (!target) errors.push(`${prefix}.task: unknown task ${claim.task}`);
    else {
      if (target.id === row.id) errors.push(`${prefix}.task: cannot block itself`);
      if (typeof claim.ac !== 'string' || !claim.ac.trim() || !target.acceptance_criteria?.some(ac => ac.id === claim.ac)) errors.push(`${prefix}.ac: unknown criterion ${claim.ac} of ${claim.task}`);
      if (!target.depends_on?.includes(row.id)) errors.push(`${prefix}: ${claim.task}.depends_on must name the found blocker ${row.id} for this claim`);
    }
    if (typeof claim.evidence !== 'string' || !claim.evidence.trim()) errors.push(`${prefix}.evidence: a non-empty command or file:line`);
  }
  return errors;
}
