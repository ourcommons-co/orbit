// A change committed in Orbit reaches every adopted project after `orbit update`, with no edit in any project.
//
// The world: Orbit's own repository as the remote, a machine's Orbit checkout cloned from it, and two projects
// adopted on that machine. A developer commits two changes to the remote: one to the Ops shell layer and one to
// a plugin hook, and CI tags them a version. Before the update neither project sees them; after `orbit update` (a move to that version, the plugin refreshed
// through `claude plugin update`, every project re-applied) both do, and neither project's checkout changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hermeticGit } from "./helpers/hermetic-git.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const ORBIT = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const NO_ZSH = spawnSync("sh", ["-c", "command -v zsh"]).status === 0 ? false : "zsh is not installed here (the Linux CI runner)";

test("a change committed in Orbit reaches two adopted projects after orbit update, with no edit in either", (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "orbit-propagation-")));
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 3 }));
  const home = join(base, "home"), bin = join(base, "bin");
  for (const d of [home, bin]) mkdirSync(d);
  const env = {
    PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin`, HOME: home,
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(home, ".gitconfig"), ORBIT_OSACOMPILE: "/usr/bin/true", ORBIT_DECK_APP: join(home, "Agent Deck.app"),
    ORBIT_CLAUDE: join(bin, "claude"), ORBIT_TOOLS: "off", TERM_PROGRAM: "",
  };
  writeFileSync(env.GIT_CONFIG_GLOBAL, "[user]\n\tname = Orbit Test\n\temail = orbit@example.invalid\n[init]\n\tdefaultBranch = main\n");
  const git = (cwd, ...a) => { const r = spawnExited("git", ["-C", cwd, ...a], { env, encoding: "utf8" }); assert.equal(r.status, 0, `git ${a.join(" ")}: ${r.stderr}`); return r.stdout.trim(); };
  // claude: `plugin marketplace update` and `plugin update` are logged (the real ones refresh Claude's plugin cache)
  const claudeLog = join(base, "claude.log");
  writeFileSync(join(bin, "claude"), `#!/bin/sh\necho "claude $*" >> ${JSON.stringify(claudeLog)}\n`, { mode: 0o755 });

  // Orbit's history as the remote, a machine's checkout of it (its npm dependencies shared, not downloaded)
  const remote = join(base, "orbit.git"), machine = join(base, "orbit"), dev = join(base, "dev-orbit");
  // the remote's main is this checkout's HEAD, whatever branch (or detached PR head, in CI) it is on
  git(base, "init", "-q", "--bare", "-b", "main", remote); hermeticGit(remote);
  // The push below would start the remote's auto-gc, which writes objects/info/commit-graphs/tmp_graph_* while
  // the local clones hardlink its objects: "hardlink different from source" (BF-MV4B83QN7SQY, Linux CI). No
  // maintenance on the fixture remote, and clones that copy rather than hardlink.
  git(remote, "config", "receive.autogc", "false");
  git(ORBIT, "push", "-q", remote, "HEAD:refs/heads/main");
  git(base, "clone", "-q", "--no-hardlinks", remote, machine); hermeticGit(machine);
  git(base, "clone", "-q", "--no-hardlinks", remote, dev); hermeticGit(dev);
  if (existsSync(join(ORBIT, "node_modules"))) symlinkSync(join(ORBIT, "node_modules"), join(machine, "node_modules"));
  const orbit = (cwd, ...args) => spawnExited(join(machine, "bin", "orbit"), args, { cwd, env, encoding: "utf8" });

  // two projects, each with its own config, both adopted on this machine
  const project = (name, base_) => {
    const dir = join(base, name);
    mkdirSync(join(dir, ".orbit"), { recursive: true });
    git(base, "init", "-q", "-b", base_, dir); hermeticGit(dir);
    writeFileSync(join(dir, ".orbit", "config.json"), JSON.stringify({ orbit: 1, name, branches: { base: base_, protected: [base_] } }));
    git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", "adopt Orbit");
    git(dir, "switch", "-q", "-c", "fix/elsewhere");   // off its base, so the launch-checkout guard speaks
    const r = orbit(dir, "adopt");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return { dir, head: git(dir, "rev-parse", "HEAD") };
  };
  const a = project("alpha", "main"), b = project("beta", "trunk");

  // what each project sees of Orbit right now: the guard's words, and (with zsh) the shell layer's
  const guard = (p) => {
    const r = spawnExited("bash", [join(machine, "plugin", "hooks", "launch-checkout-guard.sh")], { input: "{}", env: { ...env, CLAUDE_PROJECT_DIR: p.dir }, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  };
  const shell = (p) => spawnSync("zsh", ["-f", "-c", `source ${JSON.stringify(join(machine, "ops", "agents.zsh"))}; whence orbit_probe >/dev/null && orbit_probe || print none`],
    { cwd: p.dir, env, encoding: "utf8" }).stdout.trim();
  for (const p of [a, b]) {
    assert.doesNotMatch(guard(p), /\(Orbit probe\)/);
    if (!NO_ZSH) assert.equal(shell(p), "none");
  }

  // a developer commits two changes to Orbit: the guard's warning, and a new shell function
  const hook = join(dev, "plugin", "hooks", "launch-checkout-guard.sh");
  writeFileSync(hook, readFileSync(hook, "utf8").replace('MSG="LAUNCH CHECKOUT WARNING:', 'MSG="LAUNCH CHECKOUT WARNING (Orbit probe):'));
  appendFileSync(join(dev, "ops", "agents.zsh"), '\norbit_probe() { print -r -- "probe from $ORBIT_PROJECT on $ORBIT_BASE"; }\n');
  git(dev, "commit", "-q", "-am", "probe: a change every project should see");
  git(dev, "push", "-q", "origin", "HEAD:main");
  for (const p of [a, b]) assert.doesNotMatch(guard(p), /\(Orbit probe\)/, "nothing changes before the update");
  // CI's cut, its evidence read from job lists: eligible the moment it is tagged
  const list = (name, jobs) => { const file = join(base, name); writeFileSync(file, JSON.stringify({ jobs: jobs.map((n) => ({ name: n, conclusion: "success" })) })); return file; };
  const cut = spawnExited("node", [join(dev, "ops/version.mjs"), "cut", "--commit", git(dev, "rev-parse", "HEAD"), "--run-id", "7", "--jobs", list("full.json", ["ci-ok", "test-macos-full"]), "--push-jobs", list("push.json", ["ci-ok"])],
    { cwd: dev, env: { ...env, GITHUB_ACTIONS: "true", ORBIT_HOME: dev }, encoding: "utf8" });
  assert.equal(cut.status, 0, cut.stderr);

  // orbit update, from anywhere
  const up = orbit(home, "update");
  assert.equal(up.status, 0, up.stdout + up.stderr);
  assert.match(up.stdout, /set\s+pull\s+moved .* to version \d{4}\.\d{2}\.\d{2}-1: [0-9a-f]+\.\.[0-9a-f]+/);
  assert.match(up.stdout, /set\s+plugin\s+refreshed orbit@orbit from the checkout/);
  assert.deepEqual(readFileSync(claudeLog, "utf8").trim().split("\n"), ["claude plugin marketplace update orbit", "claude plugin update orbit@orbit"]);

  // both projects see both changes, through their own configs; neither project changed
  for (const p of [a, b]) {
    assert.match(guard(p), /^LAUNCH CHECKOUT WARNING \(Orbit probe\): /, `${p.dir} sees the hook change`);
    assert.equal(git(p.dir, "rev-parse", "HEAD"), p.head, "no commit in the project");
    assert.equal(git(p.dir, "status", "--porcelain"), "", "no edit in the project");
  }
  if (!NO_ZSH) {
    assert.equal(shell(a), "probe from alpha on main");
    assert.equal(shell(b), "probe from beta on trunk");
  }
  // and a second update has nothing to move to
  assert.match(orbit(home, "update").stdout, /ok\s+pull\s+.* is current/);
});
