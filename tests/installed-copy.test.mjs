// The installed copy of Orbit, the checkout a machine runs, is never where Orbit is improved (AGENTS.md). These tests
// pin each guard that keeps it so: which copy is installed (plugin/lib/installed.mjs), the plugin hook that blocks an
// edit there, adopt/update/deck and install.sh refusing to run from a dev copy, orbit update refusing to run over
// local changes, and the git hooks that refuse a commit there or on main and a push to origin's main.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { installedCopies, where } from "../plugin/lib/installed.mjs";
import { update } from "../lib/adopt.mjs";
import { installedBehind } from '../plugin/lib/installed-behind.mjs';
import { installedFixture } from './helpers/installed-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ORBIT = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const GUARD = join(ORBIT, "plugin", "hooks", "installed-copy-guard.mjs");
const ZSH_BLOCK = (dir) => `export KEEP=1\n# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${dir}"\n# <<< orbit <<<\n`;

function world(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "orbit-installed-")));
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 3 }));
  const home = join(base, "home"), copy = join(base, "orbit"), dev = join(base, "orbit-dev");
  for (const d of [home, copy, dev]) mkdirSync(d, { recursive: true });
  const env = {
    PATH: `${dirname(process.execPath)}:/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin`, HOME: home,
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(home, ".gitconfig"),
  };
  writeFileSync(env.GIT_CONFIG_GLOBAL, "[user]\n\tname = Orbit Test\n\temail = orbit@example.invalid\n[init]\n\tdefaultBranch = main\n");
  return { base, home, copy, dev, env };
}
const zshrcNames = (w, dir) => writeFileSync(join(w.home, ".zshrc"), ZSH_BLOCK(dir));
const marketplaceNames = (w, dir) => {
  mkdirSync(join(w.home, ".claude", "plugins"), { recursive: true });
  writeFileSync(join(w.home, ".claude", "plugins", "known_marketplaces.json"), JSON.stringify({ orbit: { source: { source: "directory", path: dir } } }));
};
const git = (w, cwd, ...a) => spawnExited("git", ["-C", cwd, ...a], { env: w.env, encoding: "utf8" });
const ok = (r) => { assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`); return r.stdout.trim(); };

test("the installed copy is the folder ~/.zshrc's Orbit block or Claude's orbit marketplace names", (t) => {
  const w = world(t);
  assert.deepEqual(installedCopies({ home: w.home }), [], "nothing installed");
  zshrcNames(w, w.copy);
  assert.deepEqual(installedCopies({ home: w.home }), [w.copy]);
  symlinkSync(w.copy, join(w.base, "orbit-link"));
  marketplaceNames(w, join(w.base, "orbit-link"));
  assert.deepEqual(installedCopies({ home: w.home }), [w.copy], "one folder, named twice (once through a symlink)");
  marketplaceNames(w, join(w.base, "gone"));
  assert.deepEqual(installedCopies({ home: w.home }), [w.copy], "a folder that no longer exists is not installed");
  writeFileSync(join(w.home, ".zshrc"), `export ORBIT_HOME="${w.dev}"\n`);
  assert.deepEqual(installedCopies({ home: w.home }), [], "an ORBIT_HOME outside Orbit's block is not install.sh's");
});

test("where: inside the installed copy (even a file not made yet), another copy, or nothing installed", (t) => {
  const w = world(t);
  assert.equal(where(w.dev, { home: w.home }).state, "none");
  zshrcNames(w, w.copy);
  assert.deepEqual(where(join(w.copy, "ops", "new", "file.zsh"), { home: w.home }), { state: "installed", copy: w.copy });
  assert.deepEqual(where(w.dev, { home: w.home }), { state: "other", copy: w.copy });
  mkdirSync(join(w.base, "orbit2"));
  assert.equal(where(join(w.base, "orbit2"), { home: w.home }).state, "other", "a sibling whose name starts the same is not inside");
});

test("the plugin hook blocks an edit inside the installed copy, from any session, and only there", (t) => {
  const w = world(t);
  const hook = (input, extra = {}) => spawnExited(GUARD, [], { input: typeof input === "string" ? input : JSON.stringify(input), env: { ...w.env, ...extra }, encoding: "utf8" });
  const edit = (tool, path) => ({ hook_event_name: "PreToolUse", tool_name: tool, tool_input: tool === "NotebookEdit" ? { notebook_path: path } : { file_path: path }, cwd: w.dev });
  assert.equal(hook(edit("Edit", join(w.copy, "ops", "agents.zsh"))).status, 0, "nothing installed: allowed");

  zshrcNames(w, w.copy);
  for (const tool of ["Edit", "Write", "MultiEdit", "NotebookEdit"]) {
    const r = hook(edit(tool, join(w.copy, "ops", "new-dir", "x.zsh")));
    assert.equal(r.status, 2, `${tool}: ${r.stderr}`);
    assert.match(r.stderr, /^BLOCKED: .* is in .*, the installed copy of Orbit that this machine runs\./);
    assert.match(r.stderr, /git clone .* ~\/orbit-dev/); // hermetic-allow: a claim about the guard's message text, not a repository
  }
  assert.equal(hook(edit("Edit", join(w.dev, "ops", "agents.zsh"))).status, 0, "the dev copy is free to edit");
  assert.equal(hook(edit("Write", join(w.base, "orbit2", "x"))).status, 0);
  const relative = hook({ ...edit("Edit", "ops/agents.zsh"), cwd: w.copy });
  assert.equal(relative.status, 2, "a relative path resolves against the session's folder");
  assert.equal(hook("not json").status, 2, "unreadable input is refused (R3)");

  const start = (dir) => hook({ hook_event_name: "SessionStart", cwd: dir }, { CLAUDE_PROJECT_DIR: dir });
  const said = JSON.parse(ok(start(w.copy))).hookSpecificOutput;
  assert.equal(said.hookEventName, "SessionStart");
  assert.match(said.additionalContext, /^INSTALLED ORBIT: this session is in .*, the installed copy of Orbit/);
  assert.equal(ok(start(w.dev)), "", "a session anywhere else hears nothing");
});

test("the plugin registers the hook for every edit tool and at session start", () => {
  const { hooks } = JSON.parse(readFileSync(join(ORBIT, "plugin", "hooks", "hooks.json"), "utf8"));
  const cmd = '"${CLAUDE_PLUGIN_ROOT}/hooks/installed-copy-guard.mjs"';
  const runs = (groups) => groups.filter((g) => g.hooks.some((h) => h.command === cmd)).map((g) => g.matcher);
  assert.deepEqual(runs(hooks.PreToolUse), ["Edit|Write|MultiEdit|NotebookEdit"]);
  assert.deepEqual(runs(hooks.SessionStart), [""]);
  assert.ok(statSync(GUARD).mode & 0o111, "the hook is executable");
});

test("adopt, update and deck refuse to run from a copy the machine does not run, unless --check", (t) => {
  const w = world(t);
  zshrcNames(w, w.copy);
  const env = { ...w.env, ORBIT_OSACOMPILE: "/usr/bin/true", ORBIT_DECK_APP: join(w.home, "Agent Deck.app") };
  const orbit = (args, extra = {}) => spawnExited(join(ORBIT, "bin", "orbit"), args, { cwd: w.dev, env: { ...env, ...extra }, encoding: "utf8" });
  for (const args of [["adopt"], ["adopt", "--all"], ["update"], ["deck"]]) {
    const r = orbit(args);
    assert.equal(r.status, 1, `orbit ${args.join(" ")}: ${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /FAIL\s+copy\s+.* is not the Orbit this machine runs \(.*orbit\): run this from there/);
  }
  assert.doesNotMatch(orbit(["deck", "--check"]).stdout, /copy/, "--check only looks, so it runs");
  assert.doesNotMatch(orbit(["adopt", "--all"], { ORBIT_ALLOW_DEV_COPY: "1" }).stdout, /\bcopy\b/, "the override lets it run");
});

test("install.sh from a copy the machine does not run changes nothing", (t) => {
  const w = world(t);
  zshrcNames(w, w.copy);
  const before = readFileSync(join(w.home, ".zshrc"), "utf8");
  // only node on PATH, so a regression here meets no real tool: the guard needs node, and nothing else may run
  const bin = join(w.base, "bin");
  mkdirSync(bin);
  symlinkSync(process.execPath, join(bin, "node"));
  const r = spawnExited("bash", [join(ORBIT, "install.sh")], { env: { ...w.env, PATH: `${bin}:/usr/bin:/bin`, ORBIT_BREW_PREFIX: join(w.base, "no-brew") }, encoding: "utf8" });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /FAIL\s+copy\s+this machine runs Orbit from .*orbit, and .* is another copy: run .*\/install\.sh/);
  assert.match(r.stdout, /Nothing was changed\.\n$/);
  assert.doesNotMatch(r.stdout, /homebrew|zshrc/, "no step after it ran");
  assert.equal(readFileSync(join(w.home, ".zshrc"), "utf8"), before);
});

test("orbit update refuses while the installed copy has changes of its own", (t) => {
  const w = world(t);
  const remote = join(w.base, "remote.git"), machine = join(w.base, "machine");
  ok(git(w, w.base, "init", "-q", "--bare", "-b", "main", remote)); hermeticGit(remote);
  ok(git(w, w.base, "clone", "-q", "--no-hardlinks", remote, machine)); hermeticGit(machine);
  writeFileSync(join(machine, "tool.sh"), "echo 1\n");
  ok(git(w, machine, "add", "-A")); ok(git(w, machine, "commit", "-q", "-m", "one")); ok(git(w, machine, "push", "-q", "origin", "main"));

  writeFileSync(join(machine, "untracked-note"), "x\n");
  mkdirSync(join(machine, ".orbit"));
  writeFileSync(join(machine, ".orbit/config.json"), JSON.stringify({ update: { follow: "main" } }));   // tests/update-tags.test.mjs proves the tags
  zshrcNames(w, machine);
  installedBehind({ home: w.home, env: w.env });
  const clean = update({ check: true, env: { ...w.env, ORBIT_CLAUDE: join(w.base, "no-claude") }, home: w.home, orbit: machine });
  assert.equal(clean[0].detail, 'up to date', "an untracked file is not a change to the tools");

  writeFileSync(join(machine, "tool.sh"), "echo 2\n");
  for (const check of [true, false]) {
    const steps = update({ check, env: w.env, home: w.home, orbit: machine });
    assert.equal(steps.length, 1);
    assert.equal(steps[0].status, "FAIL");
    assert.match(steps[0].detail, /has uncommitted changes\. It is the copy this machine runs and must match its remote/);
  }
  ok(git(w, machine, "commit", "-q", "-am", "local"));
  const head = ok(git(w, machine, "rev-parse", "HEAD"));
  ok(git(w, w.base, "clone", "-q", "--no-hardlinks", remote, join(w.base, "other"))); hermeticGit(join(w.base, "other"));
  ok(git(w, join(w.base, "other"), "commit", "-q", "--allow-empty", "-m", "upstream moved"));
  ok(git(w, join(w.base, "other"), "push", "-q", "origin", "main"));
  assert.match(update({ env: w.env, home: w.home, orbit: machine })[0].detail, /has 1 commit\(s\) its remote does not have/);
  assert.equal(ok(git(w, machine, "rev-parse", "HEAD")), head, "nothing was pulled");
});

test("the git hooks refuse a commit on main or in the installed copy, and a push to origin's main", (t) => {
  const w = world(t);
  const repo = w.dev, remote = join(w.base, "remote.git");
  ok(git(w, w.base, "init", "-q", "--bare", "-b", "main", remote)); hermeticGit(remote);
  ok(git(w, w.base, "init", "-q", "-b", "main", repo)); hermeticGit(repo);
  ok(git(w, repo, "config", "core.hooksPath", join(ORBIT, ".githooks")));
  ok(git(w, repo, "remote", "add", "origin", remote));
  const commit = (extra = {}) => {
    writeFileSync(join(repo, "f"), `${Math.random()}\n`);
    ok(git(w, repo, "add", "f"));
    return spawnExited("git", ["-C", repo, "commit", "-q", "-m", "c"], { env: { ...w.env, ...extra }, encoding: "utf8" });
  };

  const onMain = commit();
  assert.equal(onMain.status, 1);
  assert.match(onMain.stderr, /pre-commit: no commits on main/);
  ok(commit({ ORBIT_ALLOW_MAIN_COMMIT: "1" }));
  ok(git(w, repo, "switch", "-q", "-c", "fix-thing"));
  ok(commit());

  const push = (...a) => spawnExited("git", ["-C", repo, "push", "-q", ...a], { env: w.env, encoding: "utf8" });
  const toMain = push("origin", "HEAD:main");
  assert.equal(toMain.status, 1);
  assert.match(toMain.stderr, /pre-push: no pushes to main on origin/);
  ok(push("origin", "fix-thing"));
  assert.equal(push(remote, "HEAD:refs/heads/main").status, 1, "R3: the origin URL is protected too");

  zshrcNames(w, repo);
  const inInstalled = commit();
  assert.equal(inInstalled.status, 1);
  assert.match(inInstalled.stderr, /pre-commit: .* is the installed copy of Orbit/);
  assert.ok(existsSync(join(ORBIT, ".githooks", "pre-commit")));
});

test('R3: symlink parents and dangling symlinks cannot hide an installed target', (t) => {
  const w = world(t);
  zshrcNames(w, w.copy);
  mkdirSync(join(w.copy, 'sub'));
  symlinkSync(join(w.copy, 'sub'), join(w.dev, 'link'));
  symlinkSync(join(w.copy, 'future'), join(w.dev, 'dangling'));
  for (const file of [`${w.dev}/link/../new`, join(w.dev, 'dangling')]) {
    const r = spawnExited(GUARD, [], { env: w.env, encoding: 'utf8', input: JSON.stringify({ cwd: w.dev, tool_name: 'Write', tool_input: { file_path: file } }) });
    assert.equal(r.status, 2, r.stderr);
  }
});

test('R3: malformed installed registry and failed checker refuse edits and commits', (t) => {
  const w = world(t);
  marketplaceNames(w, w.copy);
  writeFileSync(join(w.home, '.claude/plugins/known_marketplaces.json'), '{');
  assert.throws(() => installedCopies({ home: w.home }));
  assert.equal(spawnExited(GUARD, [], { env: w.env, input: '{}', encoding: 'utf8' }).status, 2);
  ok(git(w, w.dev, 'init', '-q', '-b', 'feature')); hermeticGit(w.dev);
  const r = spawnExited('sh', [join(ORBIT, '.githooks/pre-commit')], { cwd: w.dev, env: w.env, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /cannot check the installed copy/);
});

test('R6: update --check refuses an unknown upstream and does not fetch', t => {
  const w = world(t);
  ok(git(w, w.dev, 'init', '-q', '-b', 'feature')); hermeticGit(w.dev);
  ok(git(w, w.dev, 'commit', '-q', '--allow-empty', '-m', 'initial'));
  const result = update({ check: true, env: w.env, home: w.home, orbit: w.dev });
  assert.equal(result[0].status, 'FAIL');
  assert.match(result[0].detail, /git rev-list failed/);
  assert.equal(existsSync(join(w.dev, '.git/FETCH_HEAD')), false);
});

test('R16: a fabricated merge marker cannot permit a main commit', t => {
  const w = world(t);
  ok(git(w, w.dev, 'init', '-q', '-b', 'main')); hermeticGit(w.dev);
  writeFileSync(join(w.dev, '.git/MERGE_HEAD'), '0'.repeat(40) + '\n');
  const r = spawnExited('sh', [join(ORBIT, '.githooks/pre-commit')], { cwd: w.dev, env: w.env, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no commits on main/);
});

test('SessionStart warns in every repository from the shared cache and never fetches on the hook path', (t) => {
  const w = installedFixture(t);
  w.push(2); installedBehind(w);
  const trace = join(w.base, 'trace');
  const hook = (cwd) => spawnExited(GUARD, [], { input: JSON.stringify({ hook_event_name: 'SessionStart', cwd }),
    env: { ...w.env, GIT_TRACE: trace }, encoding: 'utf8' });
  for (const cwd of [w.other, w.home, w.copy]) {
    const r = hook(cwd); assert.equal(r.status, 0, r.stderr);
    const context = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
    assert.match(context, /installed copy is 2 commit\(s\) behind origin\/trunk/);
    assert.match(context, /Ask the operator to run orbit update; never run it yourself \(AGENTS.md\)/);
    assert.equal(context.split('\n').filter(l => l.startsWith('ORBIT UPDATE:')).length, 1);
  }
  assert.equal(existsSync(trace), false, 'fresh cached hook does not even run git');
  writeFileSync(join(w.copy, 'tool'), 'changed'); installedBehind(w);
  assert.match(JSON.parse(hook(w.other).stdout).hookSpecificOutput.additionalContext, /would make update refuse.*recovery/);
  w.git(w.copy, 'restore', 'tool'); w.git(w.copy, 'merge', '--ff-only', 'origin/trunk'); installedBehind(w);
  assert.equal(hook(w.other).stdout, '', 'current installed copy is silent');
});

test('SessionStart returns immediately on a cold cache and refreshes in a detached worker', async (t) => {
  const w = installedFixture(t); w.push(1);
  const bin = join(w.base, 'bin'), release = join(w.base, 'release'); mkdirSync(bin);
  const realGit = spawnSync('sh', ['-c', 'command -v git'], { env: w.env, encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(bin, 'git'), '#!/bin/sh\nfor arg do\n if [ "$arg" = fetch ]; then gate_deadline=2400; gate_ticks=0; while [ ! -f "$RELEASE" ]; do [ -d "${RELEASE%/*}" ] && [ "$gate_ticks" -lt "$gate_deadline" ] || exit 1; gate_ticks=$((gate_ticks + 1)); sleep 0.05; done; [ -d "${RELEASE%/*}" ] || exit 1; fi\ndone\nexec "$REAL_GIT" "$@"\n');
  chmodSync(join(bin, 'git'), 0o755);
  w.env = { ...w.env, PATH: `${bin}:${w.env.PATH}`, RELEASE: release, REAL_GIT: realGit };
  const r = spawnExited(GUARD, [], { input: JSON.stringify({ hook_event_name: 'SessionStart', cwd: w.other }),
    env: w.env, encoding: 'utf8', timeout: 2000 });
  writeFileSync(release, 'go'); // the fetch cannot complete until AFTER the hook has returned
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, '', 'unknown is silent');
  let s;
  for (let i = 0; i < 100; i++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    s = installedBehind({ ...w, cachedOnly: true });
    if (s.behind === 1) break;
  }
  assert.equal(s.behind, 1, 'the detached refresh populated the shared cache');
});
