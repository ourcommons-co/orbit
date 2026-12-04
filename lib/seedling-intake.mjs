// A note-local coverage record, not a launch mode or a semantic mint gate.
// CLI reads one ```seedling-intake JSON block from the existing idea note. No writes.
import { readFileSync } from 'node:fs';
import { isMain } from './is-main.mjs';

export const INTENT_FIELDS = ['problem', 'users', 'outcome', 'scope', 'constraints', 'evidence'];
export const BUG_FIELDS = ['actual', 'expected', 'expectationSource', 'trigger', 'environment',
  'frequency', 'occurrence', 'impact', 'urgency', 'coordination', 'evidence', 'workaround',
  'cause', 'verification', 'regression', 'nextCheck'];
export const INTAKE_STAGES = ['Freestyle capture', 'Intent clarification', 'Split / research route',
  'Proportionate investigation', 'Decisions', 'Qualification / mint', 'Host handoff'];
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = x => typeof x === 'string' && x.trim().length > 0;
const strings = x => Array.isArray(x) && x.every(text);

/** Unknowns count as coverage for research, but critical ones need an explicit prerequisite to mint. */
export function checkIntent(record) {
  const issues = [], blockers = [];
  const issue = message => issues.push(message);
  function cell(value, path) {
    if (!object(value)) { issue(`${path}: missing coverage`); return; }
    if (value.critical !== undefined && typeof value.critical !== 'boolean') issue(`${path}: critical must be boolean`);
    if (value.prerequisite !== undefined && !text(value.prerequisite)) issue(`${path}: prerequisite must name a task/check`);
    if (value.source !== undefined && !text(value.source)) issue(`${path}: source must be nonempty`);
    if (value.state === 'known') {
      if (!text(value.value) || !text(value.source)) issue(`${path}: known needs value and source`);
    } else if (value.state === 'not-applicable') {
      if (!text(value.reason)) issue(`${path}: not-applicable needs reason`);
    } else if (value.state === 'unknown' || value.state === 'assumption') {
      if (!text(value.value)) issue(`${path}: ${value.state} needs a question or attributed assumption`);
      if (value.critical !== false && !text(value.prerequisite)) blockers.push(`${path}: resolve or name a prerequisite`);
    } else issue(`${path}: invalid state`);
  }
  if (!object(record)) return { ok: false, researchReady: false, mayMint: false, issues: ['intent: expected an object'], blockers: [] };
  for (const key of INTENT_FIELDS) cell(record[key], key);
  if (!Array.isArray(record.questions)) issue('questions: expected an array (empty when none)');
  else record.questions.forEach((q, i) => cell(q, `questions[${i}]`));
  if (!Number.isInteger(record.revision) || record.revision < 1) issue('revision: expected a positive integer');
  if (record.reviewedRevision !== record.revision) blockers.push('intent changed: revisit route, evidence and decisions, then set reviewedRevision');
  const route = record.route;
  const routed = object(route) && strings(route.corpus) && route.corpus.length > 0 &&
    strings(route.domains) && route.domains.length > 0 && text(route.question);
  if (!routed) issue('route: name corpus, domains and question before substantive research');
  if (!strings(record.relatedTasks)) issue('relatedTasks: expected an array of task ids');
  const verdict = record.verdict;
  if (!object(verdict) || !['ready', 'duplicate', 'parked', 'rejected'].includes(verdict.status) || !text(verdict.reason)) {
    issue('verdict: ready, duplicate, parked or rejected needs a reason');
  } else if (verdict.status === 'duplicate' && (!record.relatedTasks?.length || !text(verdict.comparison))) {
    issue('duplicate: name existing task ids and compare symptoms/reproduction evidence');
  }
  if (record.bug !== undefined) {
    const bug = record.bug;
    if (!object(bug) || !['suspected-bug', 'other'].includes(bug.classification)) issue('bug: visible classification must be suspected-bug or other');
    else {
      if (!text(bug.classificationReason)) issue('bug: classification needs a correctable reason');
      // Keep corrected reports in the handoff without requiring the bug playbook for a feature idea.
      for (const key of BUG_FIELDS) if (bug.classification === 'suspected-bug' || bug[key] !== undefined) cell(bug[key], `bug.${key}`);
      if (bug.classification === 'suspected-bug' || bug.behavior !== undefined || bug.references !== undefined) {
        if (!['deterministic', 'model-output'].includes(bug.behavior)) issue('bug.behavior: deterministic or model-output');
        if (bug.behavior === 'model-output') cell(bug.successCriteria, 'bug.successCriteria');
        if (!Array.isArray(bug.references) || bug.references.length === 0) issue('bug.references: cite current practice/history or explicitly record none/unavailable');
        else bug.references.forEach((ref, i) => {
          if (!object(ref) || !['current', 'stale', 'unavailable', 'none'].includes(ref.state) ||
              !text(ref.reference) || !text(ref.applicability)) issue(`bug.references[${i}]: needs state, reference and applicability`);
        });
      }
    }
  }
  return { ok: issues.length === 0, researchReady: issues.length === 0,
    disposition: object(verdict) ? verdict : null, relatedTasks: strings(record.relatedTasks) ? record.relatedTasks : [],
    mayMint: issues.length === 0 && blockers.length === 0 && verdict?.status === 'ready', issues, blockers };
}

export function readIntent(note) {
  const blocks = [...note.matchAll(/^```seedling-intake\r?\n([\s\S]*?)^```\s*$/gm)];
  if (blocks.length !== 1) throw new Error('note: expected exactly one seedling-intake JSON block');
  return JSON.parse(blocks[0][1]);
}

/** The agent copies this into the task, alongside verbatim decisions and existing origin instructions. */
export function intentHandoff(record) {
  const result = checkIntent(record);
  if (!result.mayMint) return { ...result, handoff: null };
  const lines = ['### Seedling intent and evidence'];
  const show = (key, value) => {
    lines.push(`- ${key}: ${value.state === 'not-applicable' ? `not-applicable: ${value.reason}` : `${value.state}: ${value.value}`}${value.source ? ` (source: ${value.source})` : ''}${value.prerequisite ? `; prerequisite: ${value.prerequisite}` : ''}${value.critical === false ? '; noncritical' : ''}`);
  };
  for (const key of INTENT_FIELDS) show(key, record[key]);
  lines.push(`- Research route: ${JSON.stringify(record.route)}`, `- Related tasks: ${record.relatedTasks.join(', ') || 'none'}`);
  for (const q of record.questions) show('Unresolved question', q);
  if (record.bug) {
    lines.push(`- Classification: ${record.bug.classification}: ${record.bug.classificationReason}`);
    if (record.bug.behavior) lines.push(`- Behavior: ${record.bug.behavior}`);
    for (const key of BUG_FIELDS) if (record.bug[key]) show(key, record.bug[key]);
    if (record.bug.references) {
      if (record.bug.behavior === 'model-output') show('successCriteria', record.bug.successCriteria);
      for (const ref of record.bug.references) lines.push(`- Reference (${ref.state}): ${ref.reference}; applicability: ${ref.applicability}`);
    }
    if (record.bug.classification === 'suspected-bug') lines.push('- Execution: use templates/kinds/bugfix.md and Orbit plugin/skills/orbit-mint/SKILL.md with the repository mint method; recheck source/hypothesis freshness. Intake does not supply failing-before/passing-after regression proof.');
  }
  return { ...result, handoff: lines.join('\n') };
}

export function intakeBrief({ checker, research, qualification = false }) {
  return `## Adaptive intake
### 1. ${INTAKE_STAGES[0]}
Accept freestyle input. Read the saved note first on resume; reuse already-known answers. Fill coverage yourself, never require the operator to complete a form.
### 2. ${INTAKE_STAGES[1]}
Ask one consequential missing question at a time. Record problem/current symptom, users, desired outcome/success signal, scope/non-goals, constraints/risks, evidence/assumptions and unresolved questions. A small already-specified fix needs quick qualification, not a full interview or web survey. Early orientation reads may inform clarification, without starting substantive research. Never turn an inferred operator answer into a decision. When evidence changes the premise, increment revision, return to clarification and revisit the route and decisions before setting reviewedRevision.
### 3. ${INTAKE_STAGES[2]}
Before substantive research, display a concise route: corpus (specific repo docs, code/tests/logs, backlog/history or primary web sources), domains and the question each lookup will settle. Unknowns can be research targets. Follow project guidance; bug routes consider testing-and-verification, code-design-and-refactoring and reliability-and-operations where applicable. Say what you are checking briefly; no approval for every lookup. Propose any split with the matters assigned to each proposed session first; require explicit operator approval, with fresh approval for further subdivision. This workflow launches no children.
For an ordinary parent note, stage one fenced \`seedling-split\` JSON object. Include project (absolute main checkout path), proposal (stable ID), revision (positive integer), checkout (full commit SHA of the snapshot), decisions (verbatim shared decision strings), concurrency (exact child count) and children. Each child needs id (unique stable ID), name, provider (claude or codex), scope, exclude and output. IDs use ASCII letters, digits, hyphens or underscores. Keep text fields on one line. The operator selects the saved parent in Ops → Seedling and presses Ctrl-R to review. A smaller roster, changed context or further subdivision needs a higher revision at the root. Only the host records consent.
### 4. ${INTAKE_STAGES[3]}
Investigate only enough to qualify the idea using the displayed route. Compare open and archived tasks, inspect relevant code/tests/logs and history, verify claims with specific sources, and use web or read-only data only when it settles a named unknown. Cite sources and distinguish observations from hypotheses. Deep research (a field survey or more than a few searches): ${research}; name the bounded question, sources and stopping condition. Do not substitute a broad investigation for missing intent.
### 5. ${INTAKE_STAGES[4]}
Keep the operator's answers separate from agent assumptions. Record decisions, reasons and alternatives under Decisions using the existing one-line format. Evidence can send you back to clarification. Never silently preserve a decision whose premise changed.
### 6. ${INTAKE_STAGES[5]}
Use the coverage checker below before implementation-task minting. Only qualified ready work may be minted. Resolve decision-critical unknowns or name explicit prerequisite tasks/checks carried into the draft and dependency review; do not invent a fix. An RS task may instead answer a bounded unknown. Duplicate points to existing task ids with comparison evidence and is not a new ready task. Parked and rejected retain their own reasons. Choose the kind using the canonical templates and repository mint instructions; suspected bug does not force bugfix kind or dispatch priority.
### 7. ${INTAKE_STAGES[6]}
Keep the note current and report disposition, evidence, remaining prerequisites and any minted task ids. Follow Ending for the existing mint/host landing path; the sandbox never commits, pushes or dispatches.

### Intent coverage in the existing note
${qualification ? 'For the current Einstein proposal keep exactly one fenced `seedling-intake` JSON record under Qualification; replace that active record when moving to the next proposal, retaining its evidence and decisions in prose. Preserve the PROPOSALS.md format and qualification provenance; do not create ordinary idea-note sections.' : 'Under Idea keep exactly one fenced `seedling-intake` JSON record; keep the existing eight sections and Project/Provider/Session/Launch/Backlog worktree metadata.'} This is agent-maintained coverage, not a second spec. Use this shape (fill every unknown from the conversation or a named source):
\`\`\`seedling-intake
${JSON.stringify({ revision: 1, reviewedRevision: 1,
    ...Object.fromEntries(INTENT_FIELDS.map(key => [key, { state: 'unknown', value: `Clarify ${key}` }])),
    questions: [], route: { corpus: ['repository documentation'], domains: ['intent'], question: 'What needs to change?' },
    relatedTasks: [], verdict: { status: 'parked', reason: 'Intent not yet qualified' } }, null, 2)}
\`\`\`
Each coverage cell is {state: "known", value: "...", source: "conversation/file/task/URL"}, {state: "unknown", value: "question", prerequisite: "explicit task/check if critical"}, {state: "assumption", value: "attributed assumption"}, or {state: "not-applicable", reason: "why"}. Unknowns/assumptions are decision-critical unless critical:false is explicitly justified in their value. questions is an array of such cells, empty only when none remain. scope includes non-goals; constraints includes risks; evidence distinguishes assumptions. verdict is {status: "ready|duplicate|parked|rejected", reason: "why"}; duplicate also needs comparison and relatedTasks. Use revision and reviewedRevision to expose changed intent. ${qualification ? "Retain the facts, unresolved questions and decisions for each proposal under Qualification and use the proposal YAML verdict rules below." : "Record the facts in the appropriate prose sections too: users in Who it is for, sources in What already exists, unresolved questions in Open questions and disposition in Verdict."}
Run ${checker} to read/check this note (JSON output, exit 1 for invalid coverage); add --handoff for task-ready Markdown (exit 1 unless qualified ready). Copy the handoff, applicable verbatim decision lines and origin provenance into each task; preserve existing tasks' origins. These checks validate coverage and recorded prerequisites, not semantic quality, actual model compliance or detection accuracy. They are a read-only aid, not an enforced mint gate; an adapter may replace this brief.

### Bug / defect playbook
When the operator reports a defect or you suspect one, show "suspected bug" with a reason and invite correction in ordinary conversation. Reuse answers when corrected; classification is not proof of a defect. There is no launch picker or persisted launch mode. Populate optional bug in the same record with classification: "suspected-bug" (or "other" when corrected), classificationReason and behavior: "deterministic" or "model-output". For suspected bugs, use coverage cells for ${BUG_FIELDS.join(', ')}; for model-output also successCriteria. references is a nonempty array of {state: "current|stale|unavailable|none", reference: "file/task/URL or unavailable source", applicability: "why it applies, limitations"}.
- Fill known facts before asking one consequential missing question: preserve exact reported trigger/inputs, environment/version, actual versus expected and expectationSource, frequency/reproducibility and first/last occurrence, impact versus urgency and coordination need, evidence and workaround. Keep observations separate from cause hypotheses. Intermittency alone never disproves a defect; unknown cause can be noncritical when scope and regression acceptance are clear.
- Verify the expected behavior, compare duplicate/history evidence, inspect implicated code/tests/logs and recent changes, compare working and failing conditions, then name a hypothesis and the smallest nextCheck that could refute it. Compare symptoms and reproduction, not matching words or a guessed cause: repeated identical reports reuse the task and preserve evidence; similar distinct failures can need separate tasks. Already-fixed or premise-disproved reports are parked/rejected with evidence, not silently minted.
- For model-output complaints establish successCriteria and distinguish systematic failure from expected variation using available evidence. This variation guidance does not apply to deterministic components. Do not mandate rerun counts or thresholds, start paid/mutating reruns, clean builds, or implement a fix. Record verification as observed, reported, not-run or unavailable with its source; unavailable reproduction can name a bounded next experiment or prerequisite. Impact and urgency may differ; neither classification nor alarming symptoms assign dispatch priority.
- Handoff reproduction, actual/expected and source, verification including what was not run, candidate regression, hypotheses/next check, related task ids, current repository practices and historical references with applicability. Mark stale/unavailable sources explicitly; recheck historical claims against current sources. Use relevant repository documentation first; record none found/unavailable rather than inventing knowledge. No map service is required. Use Orbit's templates/kinds/bugfix.md and plugin/skills/orbit-mint/SKILL.md, the repository's mint instructions and execution consultation; intake never discharges the implementer's failing-before/passing-after proof. All investigation stays bounded and read-only inside the existing sandbox.`;
}

if (isMain(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args[0] !== '--note' || !args[1] || args.length > 3 || (args[2] && args[2] !== '--handoff')) throw new Error('usage: seedling-intake.mjs --note <note.md> [--handoff]');
    const record = readIntent(readFileSync(args[1], 'utf8'));
    const result = args[2] ? intentHandoff(record) : checkIntent(record);
    console.log(args[2] && result.handoff ? result.handoff : JSON.stringify(result));
    process.exitCode = (args[2] ? result.mayMint : result.ok) ? 0 : 1;
  } catch (error) {
    console.log(JSON.stringify({ ok: false, mayMint: false, issues: [error.message] }));
    process.exitCode = 1;
  }
}
