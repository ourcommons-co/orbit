// PlanFence, pure: compares a plan's cited inputs with the current ones, and refuses the amendments that leave a rival
// value for the same key. Contract: docs/DURABLE-PLAN.md#planfence. No filesystem, subprocess or provider access.
import { fail } from './durable-plan.mjs';

const SINGLE_INPUTS = ['base_sha', 'kind_template_sha', 'pack_revision'];
const MUTABLE_HEADING = /^#{1,6}[ \t]+(status|next)[ \t]*$/gim;
const HEADING = /^(#{1,6})[ \t]+(.*)$/;
const refuse = message => fail(`${message}; rewrite the status block instead of adding to it`, 'fence');

/** What changed since the citation. A null citation cites nothing; a cited input now unreadable is a change. */
export function changedInputs(cited, current) {
  const changed = [];
  const note = (input, was, now) => { if (was !== now) changed.push({ input, cited: was, current: now }); };
  if (cited.task_file_sha !== null) note('task_file_sha', cited.task_file_sha, current.task_file_sha);
  if (cited.deps !== null) {
    if (current.deps === null) changed.push({ input: 'deps', cited: cited.deps, current: null });
    else for (const id of [...new Set([...Object.keys(cited.deps), ...Object.keys(current.deps)])].sort()) {
      // A dependency added or removed is a change even when its status cannot be read.
      if (!Object.hasOwn(cited.deps, id) || !Object.hasOwn(current.deps, id) || cited.deps[id] !== current.deps[id]) changed.push({ input: `deps.${id}`, cited: cited.deps[id] ?? null, current: current.deps[id] ?? null });
    }
  }
  for (const input of SINGLE_INPUTS) if (cited[input] !== null) note(input, cited[input], current[input]);
  return changed;
}

const live = plan => plan.steps.filter(s => s.status !== 'deleted');
const texts = plan => [plan.goal.text, ...live(plan).map(s => s.text)];

/** Each `## Pinned...` section of a text, heading through the line before the next heading of its level or higher. */
function pinnedSections(text) {
  const sections = [];
  let open = null;
  for (const line of text.split('\n')) {
    const heading = HEADING.exec(line); // safety-allow: regular-expression match, no child process
    if (heading && open && heading[1].length <= open.level) { sections.push(open.lines.join('\n').trimEnd()); open = null; }
    if (heading && !open && /^pinned\b/i.test(heading[2])) open = { level: heading[1].length, lines: [] };
    open?.lines.push(line);
  }
  if (open) sections.push(open.lines.join('\n').trimEnd());
  return sections;
}

/** Whole-array input only: a repeated id is a rival for one key, named before the store's generic duplicate check. */
export function refuseRepeatedSteps(input) {
  const seen = new Set();
  for (const { id } of Array.isArray(input.steps) ? input.steps : []) {
    if (id !== undefined && seen.has(id)) refuse(`step id ${id} appears twice`);
    seen.add(id);
  }
}

const unchanged = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Whether `next` only adds steps at the tail of `previous`, the goal and every prior live step byte-identical. */
export function appendsAtTail(previous, next) {
  const before = live(previous), after = live(next);
  return after.length > before.length && previous.goal.text === next.goal.text && before.every((s, i) => unchanged(s, after[i]));
}

/** Refuse a candidate revision that amends by addition. `previous` is null for a new plan: nothing to compare with. */
export function refuseAmendment(previous, next, input) {
  const headings = texts(next).flatMap(t => [...t.matchAll(MUTABLE_HEADING)].map(m => m[1].toLowerCase()));
  for (const [name, title] of [['status', 'Status'], ['next', 'Next']]) {
    const copies = headings.filter(h => h === name).length;
    if (copies > 1) refuse(`## ${title} exists in ${copies} copies`);
  }
  if (!previous) return;
  const before = live(previous), after = live(next);
  if (appendsAtTail(previous, next)) {
    refuse(`this revision only appends ${after.slice(before.length).map(s => s.id).join(', ')} at the tail with every prior block byte-identical`);
  }
  if (input.replan === true) return;
  const declared = new Set((input.steps ?? []).filter(s => s.semantic_change === true).map(s => s.id));
  const silent = (name, was, now) => {
    const sections = pinnedSections(now);
    if (!pinnedSections(was).every(s => sections.includes(s))) fail(`a pinned section of ${name} changed silently; restore it byte for byte, or declare the change with semantic_change on the step or replan on the update`, 'fence');
  };
  silent('the goal', previous.goal.text, next.goal.text);
  for (const s of before) if (!declared.has(s.id)) silent(`step ${s.id}`, s.text, after.find(x => x.id === s.id)?.text ?? '');
}
