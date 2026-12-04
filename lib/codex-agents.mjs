// codex-agents.mjs: the Orbit-managed block in Codex's global ~/.codex/AGENTS.md (EN-MVHOHDKWVPVD). Codex reads that
// file in every repository, so the block carries the operations list (plugin/lib/operations.mjs) headed by where it
// applies, then the delegation guidance with Codex's child route (plugin/lib/delegation-guidance.mjs, the codex row of
// chain/harnesses.mjs). Only the block between Orbit's markers is ever written: the operator's own text stays byte for byte.
// install.sh (step codex-agents) and `orbit update` (lib/adopt.mjs) both apply it. Spec: tests/install.test.mjs and
// tests/adopt.test.mjs.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GLOBAL_LEAD, REFERENCE_DOC, renderOperations } from "../plugin/lib/operations.mjs";
import { writeAtomic } from "../plugin/lib/state.mjs";
import { decisionBlockRule } from "../plugin/lib/decision-block.mjs";
import { guidanceOff, renderDelegationGuidance } from "../plugin/lib/delegation-guidance.mjs";
import { HARNESSES } from "../chain/harnesses.mjs";

export const BEGIN = "<!-- >>> orbit (install.sh and orbit update manage this block) >>> -->";
export const END = "<!-- <<< orbit <<< -->";
export const STEP = "codex-agents";
const LABEL = "~/.codex/AGENTS.md";
// Codex SessionStart and PreCompact hooks deliver the pack (lib/pack-delivery.mjs); this pointer and the brief
// also require re-reading it before pushes and after context summaries (docs/PACKS.md#delivery).
export const PACK_POINTER = "In a worktree with `.orbit/pack.md` (the rules for the task's kind, written by Orbit's dispatch), re-read that file before every push and after any context summary.";

/** The block, markers included, with the agent reference's real path in this Orbit checkout; `env` may opt out of the guidance. */
export function codexBlock(orbit, env = process.env) {
  const body = renderOperations({ reference: join(orbit, REFERENCE_DOC), lead: GLOBAL_LEAD });
  const guidance = guidanceOff(env) ? "" : `${renderDelegationGuidance(HARNESSES.codex.child_route)}\n\n`;
  return `${BEGIN}\n${body}\n\n${guidance}${PACK_POINTER}\n\n${decisionBlockRule('codex')}\n${END}`;
}

const count = (text, line) => text.split("\n").filter((l) => l === line).length;

/** `text` with its one block replaced by `block`, or `block` appended after a blank line; null if the markers are unusable. */
export function withBlock(text, block) {
  const begins = count(text, BEGIN), ends = count(text, END);
  if (begins > 1 || begins !== ends) return null;
  if (begins === 1) {
    const from = text.indexOf(BEGIN), to = text.indexOf(END, from);
    if (to < from) return null;
    return text.slice(0, from) + block + text.slice(to + END.length);
  }
  if (!text) return `${block}\n`;
  return `${text}${text.endsWith("\n") ? "" : "\n"}\n${block}\n`;
}

/** The step for install.sh's and update's reports: { status, step, detail }. Writes nothing with check. */
export function codexAgentsStep({ check = false, home = homedir(), orbit }) {
  const dir = join(home, ".codex"), file = join(dir, "AGENTS.md");
  if (existsSync(join(dir, "AGENTS.override.md"))) {
    return { status: "manual", step: STEP, detail: `~/.codex/AGENTS.override.md exists, so Codex ignores ${LABEL}: copy Orbit's block into the override yourself, or remove it` };
  }
  let text = "";
  try { text = readFileSync(file, "utf8"); } catch (e) { if (e.code !== "ENOENT") return { status: "FAIL", step: STEP, detail: `could not read ${LABEL}: ${e.code}` }; }
  const block = codexBlock(orbit);
  const next = withBlock(text, block);
  if (next === null) return { status: "manual", step: STEP, detail: `${LABEL} has ${count(text, BEGIN)} Orbit begin and ${count(text, END)} end markers: leave one pair (or none), then re-run` };
  if (next === text) return { status: "ok", step: STEP, detail: `Orbit's operations block in ${LABEL} is current` };
  const verb = !existsSync(file) ? "create" : count(text, BEGIN) ? "update" : "add";
  if (check) return { status: "would", step: STEP, detail: `${verb} Orbit's operations block in ${LABEL}` };
  try {
    mkdirSync(dir, { recursive: true });
    // writeAtomic follows a symlinked AGENTS.md to its target and keeps an existing file's mode.
    writeAtomic(file, next, { mode: 0o644 });
  } catch (e) { return { status: "FAIL", step: STEP, detail: `could not write ${LABEL}: ${e.code || e.message}` }; }
  return { status: "set", step: STEP, detail: `${verb === "create" ? "created" : verb === "update" ? "updated" : "added"} Orbit's operations block in ${LABEL}` };
}

// install.sh: node lib/codex-agents.mjs [--check] <orbit> prints "<status>\t<detail>".
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const orbit = args.filter((a) => a !== "--check")[0] || dirname(dirname(fileURLToPath(import.meta.url)));
  const s = codexAgentsStep({ check: args.includes("--check"), orbit });
  process.stdout.write(`${s.status}\t${s.detail}\n`);
}
