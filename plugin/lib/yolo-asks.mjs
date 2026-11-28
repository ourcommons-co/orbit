// When a yolo session may still ask the operator (docs/superpowers/specs/2026-10-06-yolo-mode-design.md §3).
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ASK_CAP, ASK_TAGS, orbitStateDir } from "./autonomy.mjs";
import { withLock, writeAtomic } from "./state.mjs";
import { DECISION_FORMAT } from "./yolo-decisions.mjs";

export const TAG_LIST = Object.keys(ASK_TAGS).join(", ");
export const HOWTO = `Take your recommended option, record it on one line as \`${DECISION_FORMAT}\` in the task file and the pull request body under \`## Agent decisions\`, with at least two distinct alternatives and a nonempty rejection reason for each, and continue.`;
export const DENY = {
  untagged: `Yolo: do not ask. ${HOWTO} Only a question whose header is one of ${TAG_LIST} may reach the operator (orbit yolo rules says when).`,
  "no-recommendation": `Yolo: an exception question still leads with your recommendation: make its first option the one you recommend and end its label with "(Recommended)".`,
  cap: `Yolo: this session has used its ${ASK_CAP} exception questions. ${HOWTO} If only a human can unblock this, route the task to the operator with the reason and carry on with the rest.`,
  headless: `Yolo: no one answers in a headless session. ${HOWTO} If only a human can unblock this, route the task to the operator with the reason and carry on with the rest.`,
};

export const isHeadless = (env = process.env) => env.ORBIT_HEADLESS === "1" || env.CI === "true";

export function judgeAsk(questions, { asked = 0, headless = false, role = "execute" } = {}) {
  if (headless) return { allow: false, why: "headless" };
  if (role === "scoping") return { allow: true };
  if (!Array.isArray(questions) || !questions.length) return { allow: false, why: "untagged" };
  const tags = [];
  for (const q of questions) {
    const tag = String(q?.header ?? "").trim().toLowerCase();
    if (!Object.hasOwn(ASK_TAGS, tag)) return { allow: false, why: "untagged" };
    if (tag !== "access" && !/\(Recommended\)\s*$/.test(q.options?.[0]?.label ?? "")) return { allow: false, why: "no-recommendation" };
    tags.push(tag);
  }
  if (asked >= ASK_CAP) return { allow: false, why: "cap" };
  return { allow: true, tags };
}

const asksFile = (env, home) => join(orbitStateDir(env, home), "yolo-asks.json");
const read = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {});

// Take one of the session's exception questions, atomically. { claimed, count }: claimed is false when the cap was
// already reached (nothing written). null when the count cannot be read or written: no more exceptions.
export function claimAsk(session, { env = process.env, home = env.HOME || homedir() } = {}) {
  try {
    const f = asksFile(env, home);
    return withLock(`${f}.lock`, () => {
      const s = read(f);
      const count = Number(s[session] ?? 0);
      if (!Number.isFinite(count)) return null;
      if (count >= ASK_CAP) return { claimed: false, count };
      s[session] = count + 1;
      writeAtomic(f, `${JSON.stringify(s, null, 2)}\n`);
      return { claimed: true, count: count + 1 };
    });
  } catch { return null; }
}

const TAG_OPEN = new RegExp(`^\\s*\\[(${Object.keys(ASK_TAGS).join("|")})\\]`, "i");
const ASKING = /\b(should i|shall i|do you want|want me to|would you like|would you prefer|ok(?:ay)? to|can i go ahead|may i|let me know (?:if|whether|which)|which (?:option|approach|one) (?:do|would) you)\b/i;

/** The final paragraph asks the operator something, and does not open with an exception tag in brackets. */
export function askingInProse(text, { headless = false } = {}) {
  const paras = String(text ?? "").trim().split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const last = paras.at(-1) ?? "";
  if (!last || (!headless && TAG_OPEN.test(last))) return false;
  return ASKING.test(last) || /\?[\s*_`]*$/.test(last);
}

/** The text of the last assistant message in a Claude Code transcript (JSONL), or "". */
export function lastAssistantText(file) {
  let lines;
  try { lines = readFileSync(file, "utf8").split("\n"); } catch { return ""; }
  for (let i = lines.length - 1; i >= 0; i--) {
    let e; try { e = JSON.parse(lines[i]); } catch { continue; }
    if (e?.type !== "assistant" || !Array.isArray(e.message?.content)) continue;
    const text = e.message.content.filter((c) => c?.type === "text").map((c) => c.text).join("\n").trim();
    if (text) return text;
  }
  return "";
}

export const STOP_REASON = `Yolo: do not ask. ${HOWTO} If the question is one of the exceptions (${TAG_LIST}), open the final message with the tag in brackets, e.g. [access].`;
