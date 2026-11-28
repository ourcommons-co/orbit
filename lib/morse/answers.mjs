// One validation/presentation contract for CLI, FOR YOU and the Morse panel.
import { createHash } from 'node:crypto';
import { guidanceFor } from './guidance.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function answersFit(entry, answers) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return { ok: false, reason: 'Answers must be an object' };
  const questions = entry.question.items.map(i => i.question);
  if (new Set(questions).size !== questions.length) return { ok: false, reason: 'Duplicate question wording is ambiguous in this worker protocol' };
  for (const item of entry.question.items) {
    const answer = answers[item.question];
    if (typeof answer !== 'string' || !answer.trim()) return { ok: false, reason: `no answer for "${item.question}"` };
    if (item.options?.length) {
      const labels = item.options.map(o => o.label);
      if (new Set(labels).size !== labels.length || (item.multiSelect && labels.some(l => l.includes(',')))) return { ok: false, reason: 'Ambiguous options in this worker protocol' };
      const chosen = item.multiSelect ? answer.split(',').map(s => s.trim()) : [answer];
      if (new Set(chosen).size !== chosen.length || !chosen.every(c => labels.includes(c))) return { ok: false, reason: `"${answer}" is not an option of "${item.question}"` };
    }
  }
  return Object.keys(answers).some(k => !questions.includes(k)) ? { ok: false, reason: 'answers for questions not asked' } : { ok: true, reason: null };
}

export function currentSuggestion(state, entry, now = Date.now()) {
  const p = entry.proposals.at(-1);
  if (!p || p.action !== 'answer' || p.question_revision !== entry.revision || p.grant_revision !== (state.grant?.revision ?? null)
    || (p.guidance_revision ?? '0') !== guidanceFor(state, entry.question.task, now).revision || !answersFit(entry, p.answers).ok
    || (entry.question.validity?.expires && Date.parse(entry.question.validity.expires) <= now) || state.grant?.revoked || (state.grant?.valid_until && Date.parse(state.grant.valid_until) <= now)) return null;
  return { ...p, identity: digest(p) };
}

export function submissionToken(state, entry, now = Date.now()) {
  return digest({ id: entry.question.id, revision: entry.revision, state: entry.state, delivery: entry.delivery,
    items: entry.question.items, guidance: guidanceFor(state, entry.question.task, now).revision, decision: entry.decision, suggestion: currentSuggestion(state, entry, now)?.identity ?? null });
}
