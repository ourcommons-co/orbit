import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { yoloWorld } from "./helpers/yolo.mjs";
import { mergedPrs, renderReport, sinceDate } from "../lib/yolo-report.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const ORBIT = join(import.meta.dirname, "..", "bin", "orbit");
// The PATH is one folder holding only what bin/orbit needs (symlinks) plus, when asked, a stub gh: a real gh on the
// machine (ubuntu runners ship /usr/bin/gh) can never be found.
const tool = (name) => {
  const r = spawnSync("sh", ["-c", `command -v ${name}`], { encoding: "utf8" });
  assert.equal(r.status, 0, `${name} is needed by the test`);
  return r.stdout.trim();
};
function cli(t, args, { gh = true, adopted = true } = {}) {
  const w = yoloWorld(t);
  const bin = mkdtempSync(join(tmpdir(), "orbit-gh-"));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  for (const n of ["node", "git", "dirname", "readlink"]) symlinkSync(tool(n), join(bin, n));
  if (gh) { writeFileSync(join(bin, "gh"), "#!/bin/sh\necho '[]'\n"); chmodSync(join(bin, "gh"), 0o755); }
  const dir = adopted ? w.main : w.home;
  return spawnExited(tool("bash"), [ORBIT, "yolo", "report", ...args.map((a) => (a === "DIR" ? dir : a))], {
    cwd: dir, encoding: "utf8", env: { HOME: w.home, XDG_CONFIG_HOME: w.env.XDG_CONFIG_HOME, PATH: bin },
  });
}

test("report CLI: dir before or after --since both work", (t) => {
  for (const args of [["DIR", "--since", "2d"], ["--since", "2d", "DIR"], ["--since=2d", "DIR"]]) {
    const r = cli(t, args);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /yolo report for /);
  }
});

test("report CLI: bad flags exit 2", (t) => {
  for (const args of [["--since"], ["--since", "--x"]]) {
    const r = cli(t, args);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /--since needs a value/);
  }
  const u = cli(t, ["--bogus"]);
  assert.equal(u.status, 2);
  assert.match(u.stderr, /usage: orbit yolo/);
});

test("report CLI: failures are one line, no stack", (t) => {
  const na = cli(t, ["DIR"], { adopted: false });
  assert.equal(na.status, 1);
  assert.match(na.stderr, /has not adopted Orbit/);
  assert.doesNotMatch(na.stderr, /\n\s+at /);
  const bad = cli(t, ["--since", "soon", "DIR"]);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /^orbit yolo report: --since/);
  const nogh = cli(t, ["DIR"], { gh: false });
  assert.equal(nogh.status, 1);
  assert.match(nogh.stderr, /ENOENT.*installed and authenticated/);
  assert.doesNotMatch(nogh.stderr, /\n\s+at /);
});

test("mergedPrs: a failing gh throws a clear message", () => {
  const run = () => ({ status: 1, stderr: "not logged in\n" });
  assert.throws(() => mergedPrs("/repo", new Date(), { run }), /gh pr list failed: not logged in/);
  assert.throws(() => mergedPrs("/repo", new Date(), { run: () => ({ status: 0, stdout: "x" }) }), /not JSON/);
});

test("sinceDate: days, hours, ISO", () => {
  const now = new Date("2026-10-06T12:00:00.000Z");
  assert.equal(sinceDate("1d", now).toISOString(), "2026-10-05T12:00:00.000Z");
  assert.equal(sinceDate("6h", now).toISOString(), "2026-10-06T06:00:00.000Z");
  assert.equal(sinceDate("2026-10-01", now).toISOString(), "2026-10-01T00:00:00.000Z");
  assert.throws(() => sinceDate("soon", now), /--since/);
});

test("renderReport: decisions per PR, then questions and refusals", () => {
  const out = renderReport({
    name: "fixture", since: new Date("2026-10-05T00:00:00.000Z"),
    prs: [{ number: 12, title: "Add export", body: "Done.\n\nAgent decision (2026-10-05, yolo): CSV not XLSX. Why: existing pattern. Alternatives: XLSX\n\n## Migrations\n- 0042 add export_jobs (additive)" }],
    events: [
      { at: "2026-10-05T01:00:00.000Z", event: "ask-allowed", session: "S1", tags: ["access"], questions: ["Where is the token?"] },
      { at: "2026-10-05T02:00:00.000Z", event: "refused", session: "S1", reason: "a force push rewrites published history" },
      { at: "2026-10-04T02:00:00.000Z", event: "refused", session: "S0", reason: "older than the window" },
    ],
  });
  assert.match(out, /#12 Add export/);
  assert.match(out, /Agent decision \(2026-10-05, yolo\): CSV not XLSX/);
  assert.match(out, /0042 add export_jobs/);
  assert.match(out, /\[access\] Where is the token\?/);
  assert.match(out, /a force push rewrites published history/);
  assert.doesNotMatch(out, /older than the window/);
});

test("mergedPrs: asks gh for PRs merged since the date", () => {
  let seen;
  const run = (cmd, args) => { seen = [cmd, ...args]; return { status: 0, stdout: JSON.stringify([{ number: 1, title: "t", body: "b", mergedAt: "2026-10-05T04:08:00Z" }]) }; };
  assert.equal(mergedPrs("/repo", new Date("2026-10-05T00:00:00.000Z"), { run }).length, 1);
  assert.deepEqual(seen.slice(0, 6), ["gh", "pr", "list", "--state", "merged", "--search"]);
  assert.equal(seen[6], "merged:>=2026-10-05");
});

// R-BF-MUWLBBYZC3ZA: gh's merged:>= filter is a calendar day, so a --since 1d report listed PR #1 (merged
// 2026-10-05T04:08Z) in a report since 2026-10-05T11:22Z. The exact cutoff is applied to each row's mergedAt.
test("mergedPrs: drops PRs merged on the since day but before the since time", () => {
  const since = new Date("2026-10-05T11:22:00.000Z");
  const run = () => ({ status: 0, stdout: JSON.stringify([
    { number: 2, title: "after", body: "", mergedAt: "2026-10-05T15:00:00Z" },
    { number: 1, title: "before", body: "", mergedAt: "2026-10-05T04:08:00Z" },
    { number: 3, title: "at the cutoff", body: "", mergedAt: "2026-10-05T11:22:00Z" },
  ]) });
  assert.deepEqual(mergedPrs("/repo", since, { run }).map((pr) => pr.number), [2, 3]);
});

test("mergedPrs: a row without a parseable mergedAt is an error, not a silent drop or keep", () => {
  const since = new Date("2026-10-05T11:22:00.000Z");
  for (const mergedAt of ["x", undefined, null]) {
    const run = () => ({ status: 0, stdout: JSON.stringify([{ number: 9, title: "t", body: "", mergedAt }]) });
    assert.throws(() => mergedPrs("/repo", since, { run }), /gh pr list: #9 has no mergedAt date/, String(mergedAt));
  }
  assert.throws(() => mergedPrs("/repo", since, { run: () => ({ status: 0, stdout: "{}" }) }), /not a list/);
});


test("renderReport marks thin decisions of any age and counts them separately for each PR", () => {
  const good = "Agent decision (2026-10-13, yolo): reuse the parser. Why: consistency. Alternatives: copy it (rejected: drift); lint only (rejected: no operator view)";
  const old = "Agent decision (2026-10-12, yolo): reuse it. Why: consistency. Alternatives: copy it";
  const empty = "Agent decision (2026-10-13, yolo): reuse it. Why: consistency. Alternatives: copy it (rejected: drift); lint only (rejected: )";
  const out = renderReport({ name: "fixture", since: new Date("2026-10-12"), events: [], prs: [
    { number: 1, title: "Mixed", body: `## Agent decisions\n${good}\n${old}\n${empty}` },
    { number: 2, title: "Complete", body: good },
    { number: 3, title: "No decisions", body: "Done" },
  ] });
  assert.match(out, /#1 Mixed \(thin decisions: 2\)/);
  assert.match(out, /#2 Complete \(thin decisions: 0\)/);
  assert.match(out, /#3 No decisions \(thin decisions: 0\)/);
  assert.ok(out.includes(`[thin] ${old}`), out);
  assert.ok(out.includes(`[thin] ${empty}`), out);
  assert.ok(out.includes(`    ${good}`), out);
  assert.ok(!out.includes(`[thin] ${good}`), out);
});


test('renderReport rejects malformed reasons and duplicate options while allowing punctuation within reasons', () => {
  const out = renderReport({ name: 'fixture', since: new Date('2026-10-12'), events: [], prs: [
    { number: 1, title: 'Malformed', body: 'Agent decision (2026-10-13, yolo): reuse it. Why: pattern. Alternatives: one (rejected: effort) junk (rejected: ); two (rejected: scope)' },
    { number: 2, title: 'Duplicate', body: 'Agent decision (2026-10-13, yolo): reuse it. Why: pattern. Alternatives: one  path (rejected: effort); one path (rejected: scope)' },
    { number: 3, title: 'Punctuation', body: 'Agent decision (2026-10-13, yolo): reuse it. Why: pattern. Alternatives: one (rejected: effort (extra)); two (rejected: scope; cost)' },
  ] });
  assert.match(out, /#1 Malformed \(thin decisions: 1\)/);
  assert.match(out, /#2 Duplicate \(thin decisions: 1\)/);
  assert.match(out, /#3 Punctuation \(thin decisions: 0\)/);
});


test('renderReport accepts a complete decision wrapped in Markdown inline code', () => {
  const decision = 'Agent decision (2026-10-13, yolo): reuse it. Why: pattern. Alternatives: one (rejected: effort); two (rejected: scope)';
  const out = renderReport({ name: 'fixture', since: new Date('2026-10-12'), events: [], prs: [
    { number: 1, title: 'Inline code', body: `## Agent decisions\n- \`${decision}\`` },
  ] });
  assert.match(out, /#1 Inline code \(thin decisions: 0\)/);
  assert.ok(out.includes(decision), out);
  assert.doesNotMatch(out, /\[thin\]/);
});
