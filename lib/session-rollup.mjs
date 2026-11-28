#!/usr/bin/env node
// session-rollup.mjs: the one-week attention roll-up over ~/.claude/logs/orbit-sessions.jsonl.
//
// The log holds one line per Claude Code Stop event (the plugin's hooks/orbit-session-log.py)
// and one line per Codex turn (the Codex notifier install.sh puts at ~/.codex/orbit-notify.sh,
// from codex/orbit-notify.sh). This script collapses
// the Claude lines by session_id (min start, max end, last turn/tool/token counts),
// counts Codex lines as turns with the latest cumulative tokens, classifies each session by first-prompt
// keywords, and prints one table: sessions, hours and tokens per class and per
// engine over a window. One JSONL in, one table out; no dashboard, no register.
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_LOG = join(homedir(), ".claude", "logs", "orbit-sessions.jsonl");
export const CLASSES = ["merge-poll", "implement", "verify", "decide", "plan", "triage", "other", "unlabelled"];

/**
 * First matching rule wins; order is most specific first. Keyword classes are the
 * plan's (merge-poll, implement, decide, plan, triage, other) plus `verify`, because
 * the Codex verifier lane is the single largest prompt family in the log, and
 * `unlabelled` for lines that carried no prompt at all.
 */
export const RULES = [
  ["merge-poll", /coordinator (?:prepare|inspect|observe)|poll(?:ing)?\b.*\b(?:pr|checks|ci)\b|gh pr (?:checks|merge)|pr (?:queue|drain)|drain (?:the )?prs?|merge (?:pr|#\d)|land (?:the )?prs?|wait(?:ing)? for (?:ci|checks|the checks)/iu],
  ["verify", /fresh-context verifier|verifier for|\bverif(?:y|ies|ication)\b|falsif|refut|adjudicat/iu],
  ["triage", /\btriage\b|catch-up|catch up|single-line task title|task title of at most|summari[sz]e (?:the|this)|status (?:report|update)|what(?: else)? (?:remains|is) outstanding|remains? outstanding/iu],
  ["decide", /\bdecide\b|\bdecision\b|should (?:we|i)\b|do we need|is .{0,40}viable|assess the feasibility|which option|go[-/ ]no[- ]go|approve|sign[- ]off/iu],
  ["plan", /\bplan(?:ning|ner)?\b|\bdesign\b|architect|\bdebate\b|reviewer model|\bspec\b|proposal|roadmap|hitlist|scope\b/iu],
  ["implement", /implement|\bfix(?:es|ing)?\b|\bbuild\b|\bwrite\b|\badd\b|refactor|migrat|remediat|\bunit \d+|orbit lane|handoff|step s\d|\bcreate\b|\bupdate\b|\bpatch\b/iu],
];

/** `unlabelled` is a session whose log lines carried no first prompt (some Codex notify payloads); `other` had a prompt that matched no rule. */
export function classify(prompt) {
  const text = String(prompt ?? "").trim();
  if (!text) return "unlabelled";
  for (const [name, rule] of RULES) if (rule.test(text)) return name;
  return "other";
}

/** Parse the JSONL, skipping lines that are not JSON objects; never throws on a bad line. */
export function parseLog(text) {
  const out = [];
  for (const line of String(text).split("\n")) {
    if (!line.trim()) continue;
    try {
      const entry = JSON.parse(line);
      if (entry && typeof entry === "object" && !Array.isArray(entry)) out.push(entry);
    } catch { /* one bad line must not lose the week */ }
  }
  return out;
}

const ms = (iso) => { const t = Date.parse(iso ?? ""); return Number.isFinite(t) ? t : null; };
const zeroTokens = () => ({ input: 0, output: 0, cache_read: 0, cache_create: 0 });
const tokensOf = (entry) => {
  const t = entry.tokens;
  if (!t || typeof t !== "object") return null;
  return { input: +t.input || 0, output: +t.output || 0, cache_read: +t.cache_read || 0, cache_create: +t.cache_create || 0 };
};

/**
 * One record per session. A Claude session emits a Stop line per turn with
 * cumulative counts, so the last line's counts stand and start/end span the
 * lines. A Codex session emits one line per turn with cumulative rollout counts
 * when available; its turns are its line count and its span is first to last turn end.
 */
export function collapse(entries) {
  const sessions = new Map();
  for (const entry of entries) {
    const engine = entry.engine === "codex" ? "codex" : "claude-code";
    const key = `${engine}:${entry.session_id || `anon-${sessions.size}`}`;
    const start = ms(entry.start), end = ms(entry.end);
    const current = sessions.get(key) ?? { engine, session_id: entry.session_id ?? null, start: null, end: null, cwd: entry.cwd ?? null,
      branch: entry.branch ?? null, first_prompt: entry.first_prompt ?? null, class: null, lines: 0, turns: 0, tool_calls: 0, tokens: null, usage_export: entry.usage_export ?? null };
    current.lines += 1;
    const first = start ?? end;
    if (first !== null && (current.start === null || first < current.start)) current.start = first;
    if (end !== null && (current.end === null || end > current.end)) current.end = end;
    if (!current.first_prompt && entry.first_prompt) current.first_prompt = entry.first_prompt;
    if (!current.branch && entry.branch) current.branch = entry.branch;
    if (engine === "codex") current.turns = current.lines;
    else {
      current.turns = Math.max(current.turns, +entry.turns || 0);
      current.tool_calls = Math.max(current.tool_calls, +entry.tool_calls || 0);
    }
    const t = tokensOf(entry);
    if (t) current.tokens = t; // cumulative per session: the latest known counts stand
    sessions.set(key, current);
  }
  return [...sessions.values()].map((s) => ({ ...s, class: classify(s.first_prompt),
    hours: s.start !== null && s.end !== null && s.end > s.start ? (s.end - s.start) / 3_600_000 : 0 }));
}

/** `7d`, `36h` or an ISO timestamp, relative to `now`. */
export function parseSince(value, now = Date.now()) {
  const m = /^(\d+)([dh])$/u.exec(String(value ?? "").trim()); // safety-allow: regular-expression match, no child process
  if (m) return now - Number(m[1]) * (m[2] === "d" ? 86_400_000 : 3_600_000);
  const t = Date.parse(value);
  if (!Number.isFinite(t)) throw new Error(`--since wants Nd, Nh or an ISO timestamp, got ${JSON.stringify(value)}`);
  return t;
}

const add = (into, s) => {
  into.sessions += 1; into.hours += s.hours; into.turns += s.turns; into.tool_calls += s.tool_calls;
  if (s.tokens) { into.tokens = into.tokens ?? zeroTokens(); for (const k of Object.keys(into.tokens)) into.tokens[k] += s.tokens[k]; into.token_sessions += 1; }
  else into.untokened_sessions += 1;
};
const bucket = () => ({ sessions: 0, hours: 0, turns: 0, tool_calls: 0, tokens: null, token_sessions: 0, untokened_sessions: 0 });

/** Sessions whose end falls inside [since, until], grouped by class and by engine. */
export function rollup(sessions, { since, until = Infinity } = {}) {
  const inWindow = sessions.filter((s) => s.end !== null && s.end >= since && s.end <= until);
  const classes = Object.fromEntries(CLASSES.map((c) => [c, bucket()]));
  const engines = { "claude-code": bucket(), codex: bucket() };
  const total = bucket();
  for (const s of inWindow) { add(classes[s.class], s); add(engines[s.engine], s); add(total, s); }
  const active = new Set(inWindow.map((s) => new Date(s.end).toISOString().slice(0, 10)));
  return { since: new Date(since).toISOString(), until: until === Infinity ? null : new Date(until).toISOString(),
    sessions: inWindow.length, active_days: [...active].sort(), classes, engines, total,
    share: Object.fromEntries(CLASSES.map((c) => [c, total.hours ? classes[c].hours / total.hours : 0])) };
}

const fmtH = (h) => h.toFixed(2);
const fmtK = (n) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(0)}k` : String(n));
const row = (name, b, share) => [name.padEnd(12), String(b.sessions).padStart(8), fmtH(b.hours).padStart(8), share === null ? "".padStart(6) : `${(share * 100).toFixed(0)}%`.padStart(6),
  String(b.turns).padStart(6), fmtK(b.tokens?.output ?? 0).padStart(8), fmtK(b.tokens?.cache_read ?? 0).padStart(10), String(b.untokened_sessions).padStart(9)].join(" ");

export function renderTable(r) {
  const head = ["class".padEnd(12), "sessions".padStart(8), "hours".padStart(8), "share".padStart(6), "turns".padStart(6), "out-tok".padStart(8), "cache-read".padStart(10), "no-usage".padStart(9)].join(" ");
  const lines = [`orbit-sessions roll-up: ${r.since} to ${r.until ?? "now"}; ${r.sessions} sessions on ${r.active_days.length} active days`, head, "-".repeat(head.length)];
  for (const c of CLASSES) lines.push(row(c, r.classes[c], r.share[c]));
  lines.push("-".repeat(head.length));
  for (const e of Object.keys(r.engines)) lines.push(row(e, r.engines[e], null));
  lines.push(row("total", r.total, 1));
  lines.push("hours = wall clock from first to last recorded event of a session (a single-line session is 0 h); no-usage = sessions with no recorded token usage. Codex tokens come from cumulative rollout counts, never dollars.");
  return lines.join("\n");
}

export function runRollup({ log = DEFAULT_LOG, since = "7d", until = null, now = Date.now() } = {}) {
  if (!existsSync(log)) throw new Error(`log not found: ${log}`);
  const sessions = collapse(parseLog(readFileSync(log, "utf8")));
  const r = rollup(sessions, { since: parseSince(since, now), until: until ? parseSince(until, now) : Infinity });
  return { ...r, log, table: renderTable(r) };
}

function main(args) {
  const opts = {};
  let json = false;
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--json") json = true;
    else if (["--log", "--since", "--until"].includes(a) && args[i + 1]) opts[a.slice(2)] = args[++i];
    else throw new Error("usage: orbit sessions [--log <path>] [--since 7d|Nh|ISO] [--until ISO] [--json]");
  }
  const result = runRollup(opts);
  if (json) { const { table, ...rest } = result; console.log(JSON.stringify(rest, null, 2)); } else console.log(result.table);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`session-rollup: ${e.message}`); process.exitCode = 1; }
}
