// /handoff carries a session's handoff across /clear: plugin/scripts/handoff-save.mjs writes it to the session's
// projects folder, and plugin/hooks/handoff-load.mjs (SessionStart, matcher clear) loads it into the fresh session
// once. Each test runs against a temporary CLAUDE_CONFIG_DIR and a PATH it controls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { projectSlug } from "../plugin/lib/claude-paths.mjs";

const ORBIT = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const SAVE = join(ORBIT, "plugin", "scripts", "handoff-save.mjs");
const LOAD = join(ORBIT, "plugin", "hooks", "handoff-load.mjs");
const CLIPBOARD_TRACE = join(ORBIT, "tests", "helpers", "handoff-clipboard-trace.mjs");
const HANDOFF = "## Goal\nShip the thing.\n\n## Next steps\n1. npm test\n";

function world(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "orbit-handoff-")));
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 3 }));
  const claude = join(base, "claude"), bin = join(base, "bin"), repo = join(base, "repo"), tree = join(base, "repo", ".claude", "worktrees", "x");
  for (const d of [claude, bin, repo, tree]) mkdirSync(d, { recursive: true });
  // No clipboard tool unless a test puts one in bin/.
  const env = { HOME: base, PATH: bin, CLAUDE_CONFIG_DIR: claude };
  const file = (cwd, name = "handoff.md") => join(claude, "projects", projectSlug(cwd), name);
  return { base, claude, bin, repo, tree, env, file };
}
const save = (w, cwd, input = HANDOFF, env = {}) => {
  const trace = join(w.base, "clipboard-probes.jsonl");
  writeFileSync(trace, "");
  const result = spawnExited(process.execPath, ["--import", CLIPBOARD_TRACE, SAVE], {
    cwd, input, env: { ...w.env, ...env, ORBIT_TEST_CLIPBOARD_TRACE: trace }, encoding: "utf8",
  });
  result.clipboard = readFileSync(trace, "utf8").split("\n").filter(Boolean).map(line => JSON.parse(line));
  return result;
};
const load = (w, payload) =>
  spawnExited(process.execPath, [LOAD], {
    input: typeof payload === "string" ? payload : JSON.stringify(payload), env: w.env, encoding: "utf8",
  });
const clear = (w, cwd) => load(w, { hook_event_name: "SessionStart", source: "clear", session_id: "s2", cwd });
const context = (r) => {
  assert.equal(r.status, 0, r.stderr);
  if (!r.stdout.trim()) return null;
  const out = JSON.parse(r.stdout).hookSpecificOutput;
  assert.equal(out.hookEventName, "SessionStart");
  return out.additionalContext;
};
const fakeClipboard = (w, name, body) => {
  const p = join(w.bin, name);
  writeFileSync(p, `#!/bin/sh\n${body}\n`);
  chmodSync(p, 0o755);
};

test("save then load: the handoff lands in the session's projects folder and comes back after /clear", (t) => {
  const w = world(t);
  const r = save(w, w.repo);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(w.file(w.repo), "utf8"), HANDOFF);
  assert.match(r.stdout, /\/clear/, "the save tells the operator what to type next");
  const said = context(clear(w, w.repo));
  assert.match(said, /^HANDOFF from the previous session/);
  assert.ok(said.endsWith(HANDOFF), said);
  assert.ok(!existsSync(w.file(w.repo)));
  assert.equal(readFileSync(w.file(w.repo, "handoff.consumed.md"), "utf8"), HANDOFF);
});

test("load consumes once: a second /clear injects nothing", (t) => {
  const w = world(t);
  assert.equal(save(w, w.repo).status, 0);
  assert.ok(context(clear(w, w.repo)));
  assert.equal(context(clear(w, w.repo)), null);
});

test("a handoff saved in one worktree is not loaded in another", (t) => {
  const w = world(t);
  assert.equal(save(w, w.tree).status, 0);
  assert.equal(context(clear(w, w.repo)), null);
  assert.ok(existsSync(w.file(w.tree)), "the worktree's handoff is left for its own session");
  assert.ok(context(clear(w, w.tree)));
});

test("a handoff older than 24 hours is ignored and left alone", (t) => {
  const w = world(t);
  assert.equal(save(w, w.repo).status, 0);
  const old = new Date(Date.now() - 25 * 3600 * 1000);
  utimesSync(w.file(w.repo), old, old);
  assert.equal(context(clear(w, w.repo)), null);
  assert.equal(readFileSync(w.file(w.repo), "utf8"), HANDOFF);
  assert.ok(!existsSync(w.file(w.repo, "handoff.consumed.md")));
});

test("no clipboard tool on PATH still saves", (t) => {
  const w = world(t);
  const r = save(w, w.repo);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(w.file(w.repo), "utf8"), HANDOFF);
  assert.deepEqual(r.clipboard.map(p => [p.command, p.error]), [
    ["pbcopy", "ENOENT"], ["wl-copy", "ENOENT"], ["xclip", "ENOENT"],
  ]);
});

test("a clipboard tool on PATH gets a copy, and a failing one never fails the save", (t) => {
  const w = world(t);
  const copied = join(w.base, "copied.txt");
  fakeClipboard(w, "pbcopy", `/bin/cat > '${copied}'`);
  const copy = save(w, w.repo);
  const detail = JSON.stringify({ status: copy.status, signal: copy.signal, error: copy.error?.message,
    stdout: copy.stdout, stderr: copy.stderr, clipboard: copy.clipboard });
  assert.equal(copy.status, 0, detail);
  assert.equal(readFileSync(w.file(w.repo), "utf8"), HANDOFF, detail);
  assert.ok(existsSync(copied), `clipboard helper did not create copied.txt: ${detail}`);
  assert.equal(readFileSync(copied, "utf8"), HANDOFF, detail);
  assert.match(copy.stdout, /copied to the clipboard with pbcopy/, detail);
  assert.deepEqual(copy.clipboard.map(p => [p.command, p.status, p.error]), [["pbcopy", 0, null]], detail);

  const w2 = world(t);
  fakeClipboard(w2, "pbcopy", "/bin/cat >/dev/null; exit 1");
  const r = save(w2, w2.repo);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(w2.file(w2.repo), "utf8"), HANDOFF);
  assert.equal(r.clipboard[0].command, "pbcopy");
  assert.ok(r.clipboard[0].error || r.clipboard[0].status !== 0, JSON.stringify(r.clipboard));
  assert.deepEqual(r.clipboard.slice(1).map(p => [p.command, p.error]), [
    ["wl-copy", "ENOENT"], ["xclip", "ENOENT"],
  ]);
});

test("a clipboard timeout preserves the handoff and records the real probe outcome", (t) => {
  const w = world(t);
  // exec leaves no descendant behind when the real clipboard deadline kills the helper.
  fakeClipboard(w, "pbcopy", "exec /bin/sleep 60");
  const r = save(w, w.repo);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(w.file(w.repo), "utf8"), HANDOFF);
  assert.ok(!existsSync(join(w.base, "copied.txt")));
  assert.doesNotMatch(r.stdout, /copied to the clipboard/);
  assert.deepEqual(r.clipboard?.map(({ command, timeout, status, signal, error }) =>
    ({ command, timeout, status, signal, error })), [
    { command: "pbcopy", timeout: 3000, status: null, signal: "SIGTERM", error: "ETIMEDOUT" },
    { command: "wl-copy", timeout: 3000, status: null, signal: null, error: "ENOENT" },
    { command: "xclip", timeout: 3000, status: null, signal: null, error: "ENOENT" },
  ]);
});

test("--cwd keys the handoff by another folder, and an empty handoff is refused without touching a saved one", (t) => {
  const w = world(t);
  const r = spawnExited(process.execPath, [SAVE, "--cwd", w.tree], { cwd: w.repo, input: HANDOFF, env: w.env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(w.file(w.tree)) && !existsSync(w.file(w.repo)));
  const empty = save(w, w.tree, "  \n");
  assert.equal(empty.status, 1);
  assert.equal(readFileSync(w.file(w.tree), "utf8"), HANDOFF);
});

test("a malformed hook payload exits 0 with no output", (t) => {
  const w = world(t);
  assert.equal(save(w, w.repo).status, 0);
  for (const payload of ["", "not json", "[]", "null", "{\"cwd\": 42}", "{}"]) {
    const r = load(w, payload);
    assert.equal(r.status, 0, `${payload}: ${r.stderr}`);
    assert.equal(r.stdout, "", payload);
  }
  assert.ok(existsSync(w.file(w.repo)), "a malformed payload consumes nothing");
});

test("the plugin registers the loader on SessionStart's clear source, and it is executable", () => {
  const { hooks } = JSON.parse(readFileSync(join(ORBIT, "plugin", "hooks", "hooks.json"), "utf8"));
  const runs = hooks.SessionStart.filter((g) => g.hooks.some((h) => h.command === '"${CLAUDE_PLUGIN_ROOT}/hooks/handoff-load.mjs"' ));
  assert.deepEqual(runs.map((g) => g.matcher), ["clear"]);
  assert.ok(statSync(LOAD).mode & 0o111, "the hook is executable");
  const cmd = readFileSync(join(ORBIT, "plugin", "commands", "handoff.md"), "utf8");
  assert.match(cmd, /\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/handoff-save\.mjs/);
});

import { spawn } from 'node:child_process';
import { symlinkSync } from 'node:fs';
import { spawnExited } from './helpers/child-status.mjs';
test('R17: simultaneous clears consume one handoff only once', async t => {
  const w = world(t); assert.equal(save(w, w.repo).status, 0);
  const outputs = await Promise.all(Array.from({ length: 8 }, () => new Promise((done, fail) => {
    const p = spawn(process.execPath, [LOAD], { env: w.env }); let out = '';
    p.stdout.on('data', d => out += d); p.on('error', fail); p.on('close', () => done(out));
    p.stdin.end(JSON.stringify({ cwd: w.repo }));
  })));
  assert.equal(outputs.filter(Boolean).length, 1);
});
test('R17: a handoff symlink cannot overwrite an outside file', t => {
  const w = world(t); assert.equal(save(w, w.repo).status, 0);
  const outside = join(w.base, 'outside'); writeFileSync(outside, 'keep');
  rmSync(w.file(w.repo)); symlinkSync(outside, w.file(w.repo));
  assert.equal(save(w, w.repo).status, 3);
  assert.equal(readFileSync(outside, 'utf8'), 'keep');
});
