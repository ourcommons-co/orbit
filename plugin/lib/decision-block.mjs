// Codex's retained carrier qualification is recorded in docs/STYLE.md.
export function decisionBlockRule(provider) {
  if (provider !== 'codex') return '';
  return "Red is for input only. When you need the operator's input, put the background summary, the options with your recommendation marked (Recommended), and exactly what to reply in ONE decision block. In Codex, write the block as ONE blockquote: prefix every line, including blank lines, with >. Use plain text inside it (no nested code, headings or links that override the red colour). Use that carrier for nothing else. Give every other code block a language tag (```text for plain output); never use an untagged fence for ordinary output. Never use red emoji (🔴 ❌ 🛑 ⛔ 🚨) for anything but input. This presentation rule does not grant permission to ask or override the session's ask rules.";
}
