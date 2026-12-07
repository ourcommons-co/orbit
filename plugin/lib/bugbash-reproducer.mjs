// bugbash-reproducer.mjs: a bugbash member's pending reproducer, as completion and landing read it (docs/BUGBASH.md,
// "Bash"). `orbit bugbash approve` commits each approved bug's reproducer with a node:test file that runs it, marked
// `todo` (or `skip`) with the text `bugbash-pending`, and the bug's regression criterion is
// `node --test <test> && ! grep -q bugbash-pending <test>`: the fix takes the marker out and the test must then pass.
// Here, shared by lib/router/completion.mjs (the Router's independent check), plugin/lib/rule-guard.mjs (`gh pr merge`)
// and ops/land.mjs (the lander), so the three agree on what a pending reproducer is and when it may land. It lives in
// plugin/lib because the rule guard runs from the plugin's cached copy, which has no lib/ beside it.
import { createHash } from "node:crypto";

export const PENDING_MARKER = "bugbash-pending";

// A path as bugbash approve writes it: plain path characters, optionally single-quoted (ops/bugbash_approve.mjs shellQuote).
const PATH = String.raw`'?([A-Za-z0-9_@%+=:,./-]+\.test\.[cm]?js)'?`;
const CRITERION = new RegExp(String.raw`^node --test ${PATH} && ! grep -q ${PENDING_MARKER} ${PATH}$`);
// The pending option the approval writes: `, { todo: 'bugbash-pending: <id>' }` (or skip), with either quote.
const MARKER_OPTION = new RegExp(String.raw`,\s*\{\s*(?:todo|skip)\s*:\s*(['"\`])${PENDING_MARKER}[^'"\`]*\1\s*,?\s*\}`, "g");
const REPRODUCER = /[A-Za-z0-9_@%+=:,./-]+\.reproducer\.[A-Za-z0-9]+/g;

/** The test a pending-reproducer criterion command names, or null when `command` is not one. */
export function pendingCriterion(command) {
  if (typeof command !== "string") return null;
  const m = CRITERION.exec(command.trim()); // safety-allow: regular-expression match, no child process
  if (!m || m[1] !== m[2] || m[1].split("/").some((part) => part === ".." || part === "")) return null;
  return { test: m[1] };
}

/** Whether the test text still carries its pending marker. */
export const stillPending = (text) => typeof text === "string" && text.includes(PENDING_MARKER);

/** The test with its pending option taken out: what un-marking leaves, so un-marking alone changes nothing here. */
export const unmarked = (text) => String(text).replace(MARKER_OPTION, "");

/** The committed reproducers a pending test runs, named in its command. */
export const reproducersOf = (text) => [...new Set(String(text).match(REPRODUCER) ?? [])].filter((p) => !p.split("/").includes(".."));

/**
 * The digest of a pending test and the reproducers it runs: the test with its marker removed, then each reproducer's
 * bytes. `read(path)` returns a file's text or null. null when the test cannot be read. An edited assertion or
 * reproducer changes it; removing the marker does not.
 */
export function reproducerDigest(read, test) {
  const text = read(test);
  if (typeof text !== "string") return null;
  const parts = [[test, unmarked(text)], ...reproducersOf(text).map((p) => [p, read(p)])];
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

/** node --test's summary counts from its output (TAP or spec reporter), or null when it printed none. */
export function testCounts(output) {
  const count = (name) => {
    const m = new RegExp(String.raw`^(?:#|ℹ)\s*${name}\s+(\d+)\s*$`, "m").exec(String(output ?? "")); // safety-allow: regular-expression match
    return m ? Number(m[1]) : null;
  };
  const counts = { tests: count("tests"), pass: count("pass"), fail: count("fail"), skipped: count("skipped"), todo: count("todo") };
  return counts.tests === null && counts.pass === null ? null : counts;
}

/** Did a run actually execute the test and pass it, rather than skip it or report it todo? */
export const activePass = (r) => {
  const c = testCounts(`${r?.stdout ?? ""}\n${r?.stderr ?? ""}`);
  return r?.status === 0 && !!c && (c.pass ?? 0) > 0 && !c.fail && !c.skipped && !c.todo;
};

const globRe = (glob) => new RegExp(`^${glob.split("**").map((part) => part.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")).join(".*")}$`);

/**
 * Whether the project's test command reaches `test`. Bare `node --test` (or `npm test` resolving to it) finds every
 * `*.test.*` file; otherwise one of its arguments must be the file, a folder holding it, or a glob that matches it.
 * `testCommand` is the command line, after `npm test` is resolved to its script; null when it cannot be read.
 */
export function discoveredBy(testCommand, test) {
  if (typeof testCommand !== "string" || !testCommand.trim()) return false;
  const words = testCommand.split(/[\s;&|]+/).map((w) => w.replace(/^['"]|['"]$/g, "")).filter(Boolean);
  const at = words.indexOf("--test");
  if (at === -1) return false;
  const args = words.slice(at + 1).filter((w) => !w.startsWith("-"));
  const paths = args.filter((w) => /[/*.]/.test(w));
  if (!paths.length) return true;
  return paths.some((p) => {
    const plain = p.replace(/^\.\//, "").replace(/\/$/, "");
    if (plain.includes("*")) return globRe(plain).test(test);
    return test === plain || test.startsWith(`${plain}/`);
  });
}

/**
 * The landing verdict for one pending reproducer at a fix's head: `{ ok, code, detail }`. `base` and `head` read a
 * file's text at the base and at the head (null when absent). `testCommand` is the project's resolved test command at
 * the head. `passing` is what running the test on the head showed: true, false, or null when it was not run.
 * In order: the test must exist, carry no pending marker, keep the base's assertions and reproducer, be reached by the
 * test command, and pass on the head.
 */
export function landingVerdict({ test, base, head, testCommand, passing = null, requirePassing = true }) {
  const at = `the bugbash reproducer ${test}`;
  const headText = head(test);
  if (typeof headText !== "string") return { ok: false, code: "reproducer-missing", detail: `${at} is not on the head` };
  if (stillPending(headText)) return { ok: false, code: "reproducer-pending", detail: `${at} is still marked ${PENDING_MARKER}: the fix must remove its todo/skip option and make it pass` };
  const was = reproducerDigest(base, test);
  if (was !== null && was !== reproducerDigest(head, test)) return { ok: false, code: "reproducer-altered", detail: `${at} or the reproducer it runs differs from the base beyond its pending marker: a rung challenges a wrong reproducer, it never edits it` };
  if (!discoveredBy(testCommand, test)) return { ok: false, code: "reproducer-undiscovered", detail: `${at} is not reached by the project's test command (${testCommand ?? "unreadable"}), so CI never runs it` };
  if (requirePassing && passing !== true) return { ok: false, code: "reproducer-not-passing", detail: passing === false ? `${at} did not run and pass on the head (todo, skipped or failing)` : `${at} could not be run on the head here: merge from the worktree at the pull request's head` };
  return { ok: true, code: null, detail: null };
}

/**
 * The pending reproducers a change between `baseRev` and `headRev` must satisfy: each pending test file it changes, and
 * the test of each bugbash member whose task file it changes (a closing fix). `changed` lists the changed paths;
 * `read(rev, path)` returns text or null; `backlogDir` is the project's task folder.
 */
export function reproducersTouched({ changed, read, baseRev, headRev, backlogDir = "backlog" }) {
  const tests = new Set();
  for (const path of changed) {
    if (/\.test\.[cm]?js$/.test(path) && stillPending(read(baseRev, path))) tests.add(path);
    if (path.startsWith(`${backlogDir}/`) && path.endsWith(".md")) {
      for (const text of [read(headRev, path), read(baseRev, path)]) {
        for (const m of String(text ?? "").matchAll(/command:\s*(['"]?)(node --test .+? && ! grep -q bugbash-pending .+?)\1\s*$/gm)) {
          const c = pendingCriterion(m[2].replace(/\\'/g, "'"));
          if (c) tests.add(c.test);
        }
      }
    }
  }
  return [...tests].sort();
}

/** The project's test command from its package.json text: its `test` script, else bare `node --test` (bugbash approve's suite). */
export function testCommandOf(packageJson) {
  if (typeof packageJson !== "string") return "node --test";
  try { return JSON.parse(packageJson)?.scripts?.test ?? "node --test"; } catch { return null; }
}

/**
 * The landing hold for one pull request head, or null when it may land as far as its bugbash reproducers go. `git(args)`
 * runs git in a checkout holding both commits and returns `{ code, stdout }`; `baseRef` is the base it lands on and
 * `head` its head commit; `pendingDir` the project's bugbash.pendingTest.dir, where a base with no pending reproducer
 * holds nothing. `passing(test)` says what running the test on the head showed (true, false or null).
 * Returns `{ ok: false, code, detail, test }` for the first reproducer that may not land, or `{ ok: false, code:
 * 'reproducer-unreadable' }` when git cannot say; null otherwise.
 */
export function reproducerHold({ git, baseRef, head, backlogDir = "backlog", pendingDir = "tests/bugbash", passing = () => null, requirePassing = true }) {
  // Only a base that holds a pending reproducer can be landing a bugbash fix: anywhere else this costs one git grep.
  if (!git(["grep", "-l", "-e", PENDING_MARKER, baseRef, "--", pendingDir]).stdout.trim()) return null;
  const show = (rev, path) => { const r = git(["show", `${rev}:${path}`]); return r.code === 0 ? r.stdout : null; };
  const unreadable = (what) => ({ ok: false, code: "reproducer-unreadable", detail: `cannot read ${what} to check its bugbash reproducers; failing closed`, test: null });
  const mb = git(["merge-base", baseRef, head]);
  if (mb.code !== 0) return unreadable(`the merge base of ${head} and ${baseRef}`);
  const base = mb.stdout.trim();
  const diff = git(["diff", "--name-only", "--no-renames", base, head]);
  if (diff.code !== 0) return unreadable(`the change ${base}..${head}`);
  const tests = reproducersTouched({ changed: diff.stdout.split("\n").filter(Boolean), read: show, baseRev: base, headRev: head, backlogDir });
  if (!tests.length) return null;
  const testCommand = testCommandOf(show(head, "package.json"));
  for (const test of tests) {
    const v = landingVerdict({ test, base: (p) => show(base, p), head: (p) => show(head, p), testCommand, passing: requirePassing ? passing(test) : true, requirePassing });
    if (!v.ok) return { ...v, test };
  }
  return null;
}
