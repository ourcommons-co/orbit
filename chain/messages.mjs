// Pure run-message projections, shared by the run driver and program reducer.
export const questionDeadline = q => Date.parse(q.ts) + q.timeout_minutes * 60_000;
export function unresolvedQuestions(entries) {
  return entries.filter((q, i) => q.event === 'question' && !entries.slice(i + 1).some(e =>
    e.question_id === q.id && (e.event === 'decision' || (e.event === 'answer' && e.outcome !== 'late'))));
}
export function openFreezes(entries) {
  return entries.filter((e, i) => e.event === 'freeze' && !entries.slice(i + 1).some(d => d.event === 'decision' && d.freeze_id === e.id));
}
export function decisionsParagraph(entries, { unit, includeFreezes = false } = {}) {
  // Replacing the same handover retains its directives. Append order, not timestamps, is the cursor.
  const previous = entries.findLastIndex(e => e.event === 'handover-written' && e.unit !== unit);
  const decisions = entries.slice(previous + 1).filter(e => e.event === 'decision');
  const lines = decisions.map(e => `- ${e.text}`);
  if (includeFreezes) lines.push(...openFreezes(entries).map(e => `- Open freeze ${e.id}: ${e.reason}`));
  return lines.length ? `**Decisions from the program**\n\n${lines.join('\n')}\n` : '';
}
