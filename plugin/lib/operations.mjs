// operations.mjs: the one source of the operations list, the always-loaded routing table that maps an operator's
// plain request to the Orbit command (or skill) for it, so an agent runs the command instead of surveying Orbit's
// code to rediscover the procedure. The SessionStart hook (plugin/hooks/operations-list.mjs) gives it to every
// Claude session in an adopted repository; EN-MVHOHDKWVPVD renders the same list for Codex; docs/AGENT-REFERENCE.md's
// Operations table is checked against it. Spec: tests/operations-list.test.mjs.

/** The operations, in the order an agent reads them. `commands` and `skills` must resolve (the test proves it). */
export const OPERATIONS = Object.freeze([
  Object.freeze({
    name: "Mint a task",
    purpose: "write a scoped backlog task",
    phrasings: ["mint a task for this", "turn this idea into a backlog item", "capture this as found work"],
    commands: ["orbit mint", "orbit backlog new"],
    skills: ["orbit-mint"],
    example: 'orbit mint --from <draft>',
    note: "Mint when authorized, target code read, evidence cited, done settled, no open operator decision. Otherwise WORK → SEEDLING (headless: route). Execution found work: backlog new in assigned PR.",
  }),
  Object.freeze({
    name: "Identify work",
    purpose: "find what is ready, what is blocked and what unblocks the most",
    phrasings: ["what should I work on next", "what's ready to dispatch", "what is blocking the backlog"],
    commands: ["orbit backlog ready", "orbit backlog blockers", "orbit backlog unblockers"],
    skills: [],
    example: "orbit backlog list --actionable",
    note: "Hand back a ranked list: dispatch stays the operator's.",
  }),
  Object.freeze({
    name: "Status of my PRs and runs",
    purpose: "open PRs with ci-ok state, live runs and programs, unlanded tasks",
    phrasings: ["what's the status of my PRs", "is anything stuck", "what hasn't landed"],
    commands: ["orbit status"],
    skills: [],
    example: "orbit status --json",
  }),
  Object.freeze({
    name: "Drain an initiative",
    purpose: "dispatch an initiative's tasks headless, each as it frees up",
    phrasings: ["drain this initiative", "work through this umbrella while I'm away", "what would the drain start next"],
    commands: ["orbit drain"],
    skills: [],
    example: "orbit drain <EN-id> --check (writes nothing), then orbit drain <EN-id>",
    note: "It launches agents under the drain grant: run it only when the operator asks.",
  }),
  Object.freeze({
    name: "Audit the pull request pipeline",
    purpose: "weekly time to merge, reopens, catch-up merges and failed runs by job, read-only",
    phrasings: ["how healthy is our PR pipeline", "what is our time to merge", "which CI job fails most"],
    commands: ["orbit pr audit"],
    skills: [],
    example: "orbit pr audit --since <date> --json",
  }),
]);

export const RULE = "For these requests run the command; do not survey Orbit's code to rediscover the procedure.";
export const REFERENCE_DOC = "docs/AGENT-REFERENCE.md";
/**
 * The rendered list stays inside this many bytes: it is loaded into every session (BAAA-08A). The Claude session's
 * whole text, this list and the delegation guidance after it (plugin/lib/delegation-guidance.mjs), shares the budget.
 */
export const BYTE_BUDGET = 2000;

export const SESSION_LEAD = "Orbit operations (this repository has adopted Orbit).";
/** Codex reads one global AGENTS.md for every repository, so its copy says where the list applies. */
export const GLOBAL_LEAD = "Orbit operations, in a repository with `.orbit/config.json` (one that has adopted Orbit).";

/**
 * The list as plain text for a session's context. `reference` is the absolute path to the agent reference on this
 * machine, rendered at run time so the repository names no home folder; without it the pointer names the doc only.
 */
export function renderOperations({ reference = null, lead = SESSION_LEAD } = {}) {
  const lines = [`${lead} ${RULE}`, ""];
  for (const op of OPERATIONS) {
    const via = [...op.commands.map((c) => `\`${c}\``), ...op.skills.map((s) => `skill \`${s}\``)].join(", ");
    lines.push(`- ${op.name}: ${op.purpose}. Requests like "${op.phrasings[0]}". Run ${via}; e.g. ${op.example}.${op.note ? ` ${op.note}` : ""}`);
  }
  lines.push("", `Orbit's flows and how to build it: ${reference ?? REFERENCE_DOC}.`);
  return lines.join("\n");
}

/** The Markdown table docs/AGENT-REFERENCE.md carries between its operations markers. */
export function renderOperationsTable() {
  const rows = OPERATIONS.map((op) => {
    const via = [...op.commands.map((c) => `\`${c}\``), ...op.skills.map((s) => `skill \`${s}\``)].join(", ");
    return `| ${op.name} | ${via}${op.note ? `. ${op.note}` : ""} |`;
  });
  return ["| Request | Command |", "|---|---|", ...rows].join("\n");
}

export const TABLE_BEGIN = "<!-- operations: rendered from plugin/lib/operations.mjs; tests/operations-list.test.mjs checks it -->";
export const TABLE_END = "<!-- /operations -->";
