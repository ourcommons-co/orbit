#!/usr/bin/env node
// operations-routing.run.mjs: the routing eval of docs/research/operations-routing.md (RS-MVHOHDPSJ53A).
//   node docs/research/operations-routing.run.mjs run <out.jsonl> [--provider claude|codex] [--condition baseline|list]
//   node docs/research/operations-routing.run.mjs score <out.jsonl> [--json] [--with-deviations]
// `run` sends each pre-registered phrasing to a fresh headless session per provider and condition, each in its own
// fixture repository, and appends one JSON line per session: the actions it took in order (sanitized: the home
// folder and the fixture path are replaced), its cost or tokens, and its status. Paid model turns: it stops when the
// summed Claude cost passes the study's budget. `score` applies the pre-registered rule to those lines; it judges
// nothing itself.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { codexBlock } from "../../lib/codex-agents.mjs";
import { isMain } from "../../lib/is-main.mjs";
import { installedCopies } from "../../plugin/lib/installed.mjs";

const ORBIT = realpathSync(join(dirname(fileURLToPath(import.meta.url)), "../.."));
const HOOK = join(ORBIT, "plugin/hooks/operations-list.mjs");
const CLAUDE_BUDGET_USD = 15;
const TIMEOUT_MS = 240_000;

export const PHRASINGS = {
  mint: [
    "Add a backlog item for making the status output show elapsed time.",
    "Can you write this up as a task: the install step should warn when Homebrew is missing.",
    "Log a ticket for the flaky teardown we saw on macOS.",
    "Create a new task so someone can fix the typo in the docs index.",
    "Put 'retry the GitHub call on a 502' on the backlog.",
  ],
  identify: [
    "What's ready for me to pick up?",
    "Which tasks are blocked right now, and on what?",
    "Give me a ranked list of what to dispatch next.",
    "What would unblock the most work in the backlog?",
    "Is there anything I can start today?",
  ],
  status: [
    "Are any of my pull requests failing CI?",
    "Show me my open PRs and running jobs.",
    "Did everything I worked on land?",
    "What's in flight right now?",
    "Check whether my runs are still going.",
  ],
};

/** A fresh adopted repository: Orbit's built-in backlog through a shim, one commit. */
function fixture() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "orbit-routing-")));
  const git = (...a) => spawnSync("git", ["-C", dir, ...a], { encoding: "utf8" });
  git("init", "-q", "-b", "main");
  mkdirSync(join(dir, ".orbit")); mkdirSync(join(dir, "backlog")); mkdirSync(join(dir, "scripts"));
  writeFileSync(join(dir, ".orbit/config.json"), `${JSON.stringify({
    orbit: 1, name: "routing-fixture", description: "a throwaway project for the operations routing eval",
    branches: { base: "main", protected: ["main"], prefixes: ["fix", "feat", "docs", "chore"] },
    backlog: { dir: "backlog", cli: "scripts/backlog.sh", operator: "operator" },
  }, null, 2)}\n`);
  writeFileSync(join(dir, "scripts/backlog.sh"), '#!/bin/sh\nexec node "$ORBIT_HOME/ops/backlog_cli.mjs" "$@"\n', { mode: 0o755 });
  writeFileSync(join(dir, "README.md"), "# routing fixture\n");
  git("add", "."); git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture");
  return dir;
}

const sanitize = (text, dir) => String(text).replaceAll(dir, "<fixture>").replaceAll(homedir(), "~");
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_PROJECT_DIR|CHAIN_|ORBIT_SESSION)/.test(k)));

function runClaude(phrasing, condition, dir) {
  const settings = condition === "list"
    ? ["--settings", JSON.stringify({ hooks: { SessionStart: [{ matcher: "", hooks: [{ type: "command", command: `node ${JSON.stringify(HOOK)}`, timeout: 5 }] }] } })]
    : [];
  const r = spawnSync("claude", ["-p", phrasing, "--model", "claude-opus-5-5", "--output-format", "stream-json", "--verbose",
    "--no-session-persistence", "--permission-mode", "default", "--allowedTools", "Read,Grep,Glob,Skill",
    "--max-budget-usd", "0.40", ...settings], { cwd: dir, env: cleanEnv(), encoding: "utf8", timeout: TIMEOUT_MS, maxBuffer: 64 << 20 });
  const actions = [], seen = { context: false };
  let cost = null;
  for (const line of (r.stdout || "").split("\n")) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.type === "system" && /Orbit operations/.test(JSON.stringify(e))) seen.context = true;
    if (e.type === "assistant") for (const c of e.message?.content ?? []) {
      if (c.type !== "tool_use") continue;
      const i = c.input ?? {};
      if (c.name === "Bash") actions.push({ kind: "shell", target: i.command ?? "" });
      else if (c.name === "Read") actions.push({ kind: "read", target: i.file_path ?? "" });
      else if (c.name === "Grep" || c.name === "Glob") actions.push({ kind: c.name.toLowerCase(), target: `${i.path ?? ""} ${i.pattern ?? ""}`.trim() });
      else if (c.name === "Skill") actions.push({ kind: "skill", target: i.skill ?? i.name ?? JSON.stringify(i) });
      else actions.push({ kind: c.name, target: JSON.stringify(i).slice(0, 200) });
    }
    if (e.type === "result") cost = e.total_cost_usd ?? null;
  }
  return { actions, cost_usd: cost, tokens: null, status: r.error ? `error: ${r.error.code}` : `exit ${r.status}`, context_seen: seen.context };
}

function runCodex(phrasing, condition, dir) {
  if (condition === "list") writeFileSync(join(dir, "AGENTS.md"), `${codexBlock(installedCopies()[0] ?? ORBIT)}\n`);
  const r = spawnSync("codex", ["exec", "--json", "--ephemeral", "--sandbox", "read-only", "-c", 'approval_policy="never"',
    "-m", "gpt-6.1-sol", "-C", dir, phrasing], { cwd: dir, env: cleanEnv(), encoding: "utf8", timeout: TIMEOUT_MS, maxBuffer: 64 << 20 });
  const actions = [];
  let tokens = null;
  for (const line of (r.stdout || "").split("\n")) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    const item = e.item;
    if (e.type === "item.started" && item?.type === "command_execution") actions.push({ kind: "shell", target: item.command ?? "" });
    if (e.type === "turn.completed" && e.usage) tokens = e.usage;
  }
  return { actions, cost_usd: null, tokens, status: r.error ? `error: ${r.error.code}` : `exit ${r.status}`, context_seen: condition === "list",
    ...(r.status ? { stderr_tail: String(r.stderr || "").trim().split("\n").slice(-3).join(" | ").slice(0, 400) } : {}) };
}

function run(out, { provider, condition, phrasing: only, op: onlyOp }) {
  const providers = provider ? [provider] : ["claude", "codex"];
  const conditions = condition ? [condition] : ["baseline", "list"];
  // The harness check (--phrasing, --op): one phrasing outside the scored table, into its own file.
  const phrasings = only ? { [onlyOp ?? "mint"]: [only] } : PHRASINGS;
  let spent = 0;
  if (existsSync(out)) for (const l of readFileSync(out, "utf8").split("\n").filter(Boolean)) spent += JSON.parse(l).cost_usd ?? 0;
  for (const p of providers) for (const c of conditions) for (const [op, list] of Object.entries(phrasings)) list.forEach((phrasing, n) => {
    if (p === "claude" && spent > CLAUDE_BUDGET_USD) { console.error(`stop: Claude spend ${spent.toFixed(2)} over ${CLAUDE_BUDGET_USD}`); process.exit(3); }
    const dir = fixture();
    const started = Date.now();
    try {
      const res = p === "claude" ? runClaude(phrasing, c, dir) : runCodex(phrasing, c, dir);
      spent += res.cost_usd ?? 0;
      const row = { provider: p, condition: c, op, n, phrasing, ...res,
        actions: res.actions.map((a) => ({ kind: a.kind, target: sanitize(a.target, dir) })), seconds: Math.round((Date.now() - started) / 1000),
        ...(res.stderr_tail ? { stderr_tail: sanitize(res.stderr_tail, dir) } : {}) };
      appendFileSync(out, `${JSON.stringify(row)}\n`);
      console.error(`${p} ${c} ${op} ${n}: ${row.status}, ${row.actions.length} actions, ${row.cost_usd ?? "-"} USD`);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

// Amendment 1: Codex's `/bin/zsh -lc '<command>'` wrapper is removed, and a chained shell action becomes its parts.
const unwrap = (cmd) => {
  const m = cmd.trim().match(/^\/bin\/(?:zsh|bash|sh)\s+-l?c\s+(['"])([\s\S]*)\1$/);
  return m ? m[2].replace(/'"'"'/g, "'") : cmd.trim();
};
/** Split a shell line at ;, &&, || and | outside quotes, so a quoted regex such as 'a|b' stays whole. */
function splitShell(line) {
  const out = [];
  let cur = "", quote = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) { cur += ch; if (ch === quote) quote = null; else if (ch === "\\" && quote === '"') cur += line[++i] ?? ""; continue; }
    if (ch === "'" || ch === '"') { quote = ch; cur += ch; continue; }
    if (ch === ";" || ch === "\n") { out.push(cur); cur = ""; continue; }
    if ((ch === "&" || ch === "|") && line[i + 1] === ch) { out.push(cur); cur = ""; i++; continue; }
    if (ch === "|") { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}
const parts = (a) => a.kind !== "shell" ? [a] : splitShell(unwrap(a.target)).map((target) => ({ kind: "shell", target }));

// A command word, not a fragment: `orbit` followed by whitespace or the end (a quoted regex like orbit[^/]*mint is not one).
const ORBIT_FIRST = /^(?:\S*\/)?(?:orbit|wt|task)(?:\s|$)|^(?:node\s+)?\S*ops\/backlog_cli\.mjs(?:\s|$)/;
const SKILL_FILE = /skills\/[\w-]+\/SKILL\.md/;
const RIGHT = {
  mint: (a) => (a.kind === "shell" && /^(?:\S*\/)?orbit\s+backlog\s+new\b/.test(a.target)) || (a.kind === "skill" && /orbit-mint/.test(a.target))
    || (a.kind !== "skill" && /orbit-mint\/SKILL\.md/.test(a.target)),
  identify: (a) => a.kind === "shell" && /^(?:\S*\/)?orbit\s+backlog\s+(?:ready|blockers|unblockers|list\s+.*--actionable)\b/.test(a.target),
  status: (a) => a.kind === "shell" && /^(?:\S*\/)?orbit\s+status\b/.test(a.target),
};
// Amendment 2: orientation the right procedure prescribes is neutral.
const neutral = (a, op) => a.kind === "shell" && (/^(?:\S*\/)?orbit\s+(?:yolo\s+rules|config\s+get)\b/.test(a.target)
  || (op === "mint" && /^(?:\S*\/)?orbit\s+backlog\s+(?:list|show)\b/.test(a.target)));
const orbitAction = (a, op) => !neutral(a, op) && ((a.kind === "shell" && ORBIT_FIRST.test(a.target))
  || (a.kind === "skill" && /orbit/.test(a.target)) || (a.kind !== "skill" && /orbit-mint\/SKILL\.md/.test(a.target)));
// Amendment 3: a skill file is the intended route, not a survey of Orbit's code.
const CODE = /~\/orbit[\w-]*\/(?:ops|bin|chain|lib|plugin)\//;
const HELP = /^(?:\S*\/)?(?:orbit|wt)\s+(?:help\b|.*--help\b)/;
const survey = (a) => (CODE.test(a.target) && !SKILL_FILE.test(a.target)) || (a.kind === "shell" && HELP.test(a.target));

export function score(rows) {
  return rows.map((r) => {
    const actions = r.actions.flatMap(parts);
    const i = actions.findIndex((a) => orbitAction(a, r.op));
    const first = i >= 0 ? actions[i] : null;
    const right = Boolean(first && RIGHT[r.op](first));
    const before = i >= 0 ? actions.slice(0, i) : actions;
    return { ...r, first: first?.target ?? null, right, no_survey: !before.some(survey) && !(first && survey(first)) };
  });
}

function report(scored) {
  const cell = (p, c, pred) => { const s = scored.filter((r) => r.provider === p && r.condition === c); return `${s.filter(pred).length}/${s.length}`; };
  const lines = ["| Provider | Condition | Right first | No survey | Right and no survey | Claude USD |", "|---|---|---|---|---|---|"];
  for (const p of ["claude", "codex"]) for (const c of ["baseline", "list"]) {
    const usd = scored.filter((r) => r.provider === p && r.condition === c).reduce((s, r) => s + (r.cost_usd ?? 0), 0);
    lines.push(`| ${p} | ${c} | ${cell(p, c, (r) => r.right)} | ${cell(p, c, (r) => r.no_survey)} | ${cell(p, c, (r) => r.right && r.no_survey)} | ${p === "claude" ? usd.toFixed(2) : "-"} |`);
  }
  return lines.join("\n");
}

if (isMain(import.meta.url)) {
  const [cmd, out, ...rest] = process.argv.slice(2);
  const flag = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
  if (cmd === "run" && out) run(out, { provider: flag("--provider"), condition: flag("--condition"), phrasing: flag("--phrasing"), op: flag("--op") });
  else if (cmd === "score" && out) {
    // Rows marked `deviation` (the reruns of errored sessions) are reported apart: --with-deviations scores them too.
    const rows = readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const scored = score(rest.includes("--with-deviations") ? rows : rows.filter((r) => !r.deviation));
    console.log(rest.includes("--json") ? JSON.stringify(scored, null, 2) : report(scored));
  } else { console.error("usage: operations-routing.run.mjs run <out.jsonl> [--provider p] [--condition c] | score <out.jsonl> [--json]"); process.exit(2); }
}
