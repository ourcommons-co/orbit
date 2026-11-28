// One structural check for backlog lint and the yolo report. Human review still judges whether options are real.
export const DECISION_FORMAT = "Agent decision (YYYY-MM-DD, yolo): <choice>. Why: <reason>. Alternatives: <option> (rejected: <reason>); <option> (rejected: <reason>)";
// Decisions use the operator's calendar date. Preserve exact lines committed before this rollout as well, since
// earlier agents on the rollout day already wrote the old format (including dates ahead of UTC).
export const DECISION_SINCE = "2026-10-13";
export const DECISION_ROLLOUT = "2026-10-12T16:06:39Z";

// Semicolons separate options only outside parentheses; reasons may contain punctuation and nested parentheses.
function optionParts(text) {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth < 0) return [];
    else if (text[i] === ";" && depth === 0) { parts.push(text.slice(start, i)); start = i + 1; }
  }
  return depth === 0 ? [...parts, text.slice(start)] : [];
}

function balanced(text) {
  let depth = 0;
  for (const c of text) {
    if (c === "(") depth++;
    else if (c === ")" && --depth < 0) return false;
  }
  return depth === 0;
}

/** Decision lines, their date (null if absent), and whether they lack two distinct options with rejection reasons. */
export function decisionLines(body) {
  return String(body ?? "").split("\n").flatMap((raw, index) => {
    if (!/Agent decision \(/.test(raw)) return [];
    const text = raw.trim();
    const content = text.replace(/^(?:[-*]\s+)?`(Agent decision .*)`$/, "$1");
    const date = /Agent decision \((\d{4}-\d{2}-\d{2})(?:,[^)]*)?\)/.exec(text)?.[1] ?? null; // safety-allow: regular-expression match
    const alternatives = content.split("Alternatives:").slice(1).join("Alternatives:");
    const options = optionParts(alternatives).flatMap((part) => {
      const m = /^\s*(.+?)\s*\(rejected:\s*(.+)\)\.?\s*$/.exec(part); // safety-allow: regular-expression match
      return m?.[1].trim() && m[2].trim() && balanced(m[1]) && balanced(m[2])
        ? [m[1].trim().replace(/\s+/g, " ").toLowerCase()] : [];
    });
    return [{ raw, text, line: index + 1, date, thin: new Set(options).size < 2 }];
  });
}
