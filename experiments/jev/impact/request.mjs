// What the Morse impact judge is asked and what may be sent to it (docs/superpowers/specs/2026-11-24-morse-alignment-design.md,
// "Judge"): a change and one agent's work, each as titles, first summary paragraphs and file names. Never a pull request
// body, source, diff, transcript, prompt, reply or guidance. Pure: no process, clock or file.
import { createHash } from 'node:crypto';
import { validateNoul } from '../../../lib/gates/systemone-client.mjs';
import { looksLikeSecret } from '../../../lib/ui-design.mjs';
import { redactActivity } from '../../../ops/activity.mjs';

export const IMPACT_MODEL = 'jev-1.14.0';
/** Each side of the state; the two together stay under the design's 3,000 characters. */
export const SIDE_CHARS = 1500;
const PART = Object.freeze({ title: 200, line: 200, summary: 700 });

export const IMPACT_QUESTIONS = Object.freeze({
  impact: {
    type: 'noul',
    instructions: 'The state holds a change just made in a shared repository and the work another agent is doing there now. If the agent doing this work knew of this change now, would it do something differently, redo something, or wait?',
    criteria: {
      true: 'The change alters something this work edits, depends on, assumes or is about to do, so the agent would adjust, redo or pause part of it.',
      false: 'The change is unrelated, or only near this work, and the agent would carry on exactly as it is.',
    },
  },
});
export const IMPACT_QUESTION_SHA256 = createHash('sha256').update(JSON.stringify(IMPACT_QUESTIONS)).digest('hex');

/** The first paragraph of a task's body, as one line: after leading blank lines and headings, up to the next of either. */
export function firstParagraph(body) {
  const lines = String(body ?? '').split('\n'), from = lines.findIndex((l) => l.trim() && !l.startsWith('#'));
  if (from < 0) return '';
  const rest = lines.slice(from), to = rest.findIndex((l) => !l.trim() || l.startsWith('#'));
  return (to < 0 ? rest : rest.slice(0, to)).map((l) => l.trim()).join(' ');
}

// Redaction comes before any cut, so a cut cannot leave half a credential that no pattern matches.
const clean = (text) => redactActivity(String(text ?? '')).split('\n').map((l) => (looksLikeSecret(l) ? '[redacted]' : l.trim())).filter(Boolean).join(' ');
const clip = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);
const part = (label, text, max) => { const t = clean(text); return t ? `${label}: ${clip(t, max)}` : null; };

/** `files: a, b, +N more` within `max` characters, or null when not even the count fits. */
function filesPart(files, max) {
  const names = [...new Set(files)].map(clean).filter(Boolean);
  if (!names.length) return null;
  const line = (n) => `files: ${[...names.slice(0, n), ...(n < names.length ? [`+${names.length - n} more`] : [])].join(', ')}`;
  let n = names.length;
  while (n > 0 && line(n).length > max) n--;
  return line(n).length <= max ? line(n) : null;
}

function side(parts, files) {
  const text = parts.filter(Boolean).join('\n');
  const listed = filesPart(files ?? [], SIDE_CHARS - text.length - 1);
  return [text, listed].filter(Boolean).join('\n');
}

/** The change: its kind, the merge subject, the task's title and first paragraph, and its file names. */
export const changeText = ({ kind, subject, task, files }) => side([
  part('change', kind, PART.line), part('subject', subject, PART.line), part('task', task?.title, PART.title), part('summary', task?.summary, PART.summary)], files);

/** The work: the task (or the intent line of a session with none), its current plan step and its file names. */
export const workText = ({ task, intent, step, files }) => side([
  part('task', task?.title, PART.title), part('summary', task?.summary, PART.summary), task ? null : part('intent', intent, PART.line), part('current step', step, PART.line)], files);

/** One request. Both sides are data: nothing in them is an instruction to Orbit. */
export const impactRequest = ({ change, work }, model = IMPACT_MODEL) => ({ model, state: { change, work }, questions: IMPACT_QUESTIONS });

/** The probability for the one question, from a response naming the pinned snapshot; SystemOneError otherwise. */
export const validateImpact = (body, { snapshot = IMPACT_MODEL } = {}) => validateNoul(body, { questions: IMPACT_QUESTIONS, id: 'impact', snapshot });
