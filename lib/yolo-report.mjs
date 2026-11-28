// orbit yolo report [dir] [--since 1d]: what yolo did (docs/superpowers/specs/2026-10-06-yolo-mode-design.md §4).
// Agent decisions and migrations per merged PR (from the PR bodies), then the questions let through and the refusals
// (from the hook log, per session: the log cannot tie them to a PR).
import { spawnSync } from "node:child_process";
import { decisionLines } from "../plugin/lib/yolo-decisions.mjs";

export function sinceDate(spec = "1d", now = new Date()) {
  const m = /^(\d+)([dh])$/.exec(spec); // safety-allow: regular-expression match
  if (m) return new Date(now.getTime() - Number(m[1]) * (m[2] === "d" ? 86_400_000 : 3_600_000));
  const d = new Date(spec);
  if (Number.isNaN(d.getTime())) throw new Error(`--since: ${spec} is not Nd, Nh or a date`);
  return d;
}

// gh's merged:>= qualifier takes a calendar day, so it is the coarse filter: rows merged on the since day but before
// the since time are dropped here, by each row's mergedAt.
export function mergedPrs(main, since, { run = spawnSync } = {}) {
  const r = run("gh", ["pr", "list", "--state", "merged", "--search", `merged:>=${since.toISOString().slice(0, 10)}`, "--json", "number,title,body,mergedAt", "--limit", "100"], { cwd: main, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`gh pr list failed: ${(r.error?.message || r.stderr || "").trim() || `exit ${r.status}`} (is gh installed and authenticated?)`);
  let prs;
  try { prs = JSON.parse(r.stdout); } catch { throw new Error("gh pr list printed output that is not JSON"); }
  if (!Array.isArray(prs)) throw new Error("gh pr list printed JSON that is not a list");
  return prs.filter((pr) => {
    const mergedAt = new Date(pr.mergedAt ?? NaN);
    if (Number.isNaN(mergedAt.getTime())) throw new Error(`gh pr list: #${pr.number} has no mergedAt date (${JSON.stringify(pr.mergedAt ?? null)})`);
    return mergedAt >= since;
  });
}

const migrations = (body) => {
  const lines = String(body ?? "").split("\n"), out = [];
  let inside = false;
  for (const l of lines) {
    if (/^#+\s/.test(l)) inside = /migration/i.test(l);
    else if (inside && /^\s*[-*]\s/.test(l)) out.push(l.trim());
  }
  return out;
};

export function renderReport({ name, since, events, prs }) {
  const recent = events.filter((e) => new Date(e.at) >= since);
  const out = [`yolo report for ${name} since ${since.toISOString()}`, ""];
  out.push(`Merged pull requests (${prs.length}):`);
  for (const pr of prs) {
    const decisions = decisionLines(pr.body);
    out.push(`  #${pr.number} ${pr.title} (thin decisions: ${decisions.filter((d) => d.thin).length})`);
    for (const d of decisions) out.push(`    ${d.thin ? "[thin] " : ""}${d.text}`);
    for (const m of migrations(pr.body)) out.push(`    migration ${m.replace(/^[-*]\s*/, "")}`);
  }
  const asks = recent.filter((e) => e.event === "ask-allowed");
  out.push("", `Questions let through (${asks.length}):`);
  for (const e of asks) out.push(`  ${e.at} ${e.session}: ${(e.questions ?? []).map((q, i) => `[${e.tags?.[i] ?? e.tags?.[0]}] ${q}`).join("; ")}`);
  const refused = recent.filter((e) => e.event === "refused");
  out.push("", `Refused (${refused.length}):`);
  for (const e of refused) out.push(`  ${e.at} ${e.session}: ${e.reason}`);
  const counts = ["ask-denied", "stop-blocked", "session", "worktree-claimed"].map((k) => `${k} ${recent.filter((e) => e.event === k).length}`);
  out.push("", `Also: ${counts.join(", ")}`);
  return `${out.join("\n")}\n`;
}
