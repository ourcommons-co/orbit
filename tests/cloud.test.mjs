// Orbit in a cloud Claude Code session (docs/CLOUD.md): detection, the Mac-only refusals, the project-hooks bridge,
// per-session setup, the doctor and the REST fallback for pull request reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAC_ONLY, adoptedRepos, cloudNote, cloudRefusal, isCloud } from "../plugin/lib/cloud.mjs";
import { bridgedRepos, matcherMatches, repoPreToolHooks, runBridged } from "../plugin/lib/cloud-hooks.mjs";
import { doctor, readRecord, repoPlan, runSetup, setupScript } from "../plugin/lib/cloud-setup.mjs";
import { graphqlRefused, myOpenPrsRest, repoFromRemote } from "../lib/gh-rest.mjs";
import { validate } from "../plugin/lib/config.mjs";
import { operatorHelp } from "../lib/operator-help.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { hermeticGit } from "./helpers/hermetic-git.mjs";
import { spawnExited } from "./helpers/child-status.mjs";

const ROOT = join(import.meta.dirname, "..");
const CLOUD = hermeticEnv({ CLAUDE_CODE_REMOTE: "true" });
const LOCAL = hermeticEnv({ CLAUDE_CODE_REMOTE: undefined });

function adopted(parent, name, { config = {}, settings } = {}) {
  const repo = join(parent, name);
  mkdirSync(join(repo, ".orbit"), { recursive: true });
  writeFileSync(join(repo, ".orbit", "config.json"), JSON.stringify({ orbit: 1, name, ...config }));
  if (settings) {
    mkdirSync(join(repo, ".claude"), { recursive: true });
    writeFileSync(join(repo, ".claude", "settings.json"), JSON.stringify(settings));
  }
  return repo;
}

function guardSettings(script) {
  return { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: `bash "${script}"` }] }] } };
}

function world() {
  const parent = mkdtempSync(join(tmpdir(), "orbit-cloud-"));
  const guard = join(parent, "guard.sh");
  writeFileSync(guard, '#!/bin/bash\nin=$(cat)\ncase "$in" in *PROD*) echo "BLOCKED: production ($CLAUDE_PROJECT_DIR)" >&2; exit 2;; esac\nexit 0\n');
  chmodSync(guard, 0o755);
  const app = adopted(parent, "app", { config: { branches: { base: "staging" }, cloud: { setup: "echo installed > setup.out" } }, settings: guardSettings(guard) });
  mkdirSync(join(parent, "notes"));
  return { parent, app };
}

test("detection follows CLAUDE_CODE_REMOTE, and ORBIT_CLOUD overrides it either way", () => {
  assert.equal(isCloud({ CLAUDE_CODE_REMOTE: "true" }), true);
  assert.equal(isCloud({}), false);
  assert.equal(isCloud({ CLAUDE_CODE_REMOTE: "true", ORBIT_CLOUD: "0" }), false);
  assert.equal(isCloud({ ORBIT_CLOUD: "1" }), true);
});

test("adopted repositories are the start directory itself, else the adopted ones just below it", () => {
  const { parent, app } = world();
  assert.deepEqual(adoptedRepos(parent), [app]);
  assert.deepEqual(adoptedRepos(app), [app]);
  assert.deepEqual(adoptedRepos(join(parent, "notes")), []);
  assert.deepEqual(adoptedRepos(join(parent, "absent")), []);
});

test("Mac-only commands are refused in the cloud with the reason, and run anywhere else", () => {
  assert.match(cloudRefusal("dispatch", "T-1", CLOUD), /not available in a cloud session: it launches a headless agent/);
  assert.match(cloudRefusal("chain", "start", CLOUD), /BATCH/);
  assert.equal(cloudRefusal("chain", "plan-check", CLOUD), null, "a read-only chain verb runs");
  assert.match(cloudRefusal("pm", "", CLOUD), /orbit pm status/);
  assert.equal(cloudRefusal("pm", "status", CLOUD), null);
  assert.equal(cloudRefusal("status", "", CLOUD), null);
  assert.equal(cloudRefusal("dispatch", "T-1", LOCAL), null);
  for (const [cmd, rule] of Object.entries(MAC_ONLY)) assert.ok(rule.why, `${cmd} says why`);
});

test("bin/orbit refuses a Mac-only command in the cloud with exit 3, and leaves the rest alone", () => {
  const orbit = join(ROOT, "bin", "orbit");
  const refused = spawnExited(orbit, ["drain", "EN-X"], { env: CLOUD, encoding: "utf8" });
  assert.equal(refused.status, 3, refused.stderr);
  assert.match(refused.stderr, /orbit drain is not available in a cloud session/);
  const help = spawnExited(orbit, ["help", "cloud"], { env: CLOUD, encoding: "utf8" });
  assert.equal(help.status, 0, help.stderr);
  assert.equal(help.stdout.trim(), operatorHelp("cloud"));
  const local = spawnExited(orbit, ["drain", "--help"], { env: LOCAL, encoding: "utf8" });
  assert.doesNotMatch(local.stderr, /cloud session/);
});

test("the cloud note names the repositories and the session-branch, REST and setup rules", () => {
  const note = cloudNote(["/x/app", "/x/orbit"]);
  for (const part of ["app, orbit", "session's own branch", "gh api", "orbit cloud doctor", "docs/CLOUD.md"]) assert.ok(note.includes(part), part);
});

test("hook matchers follow Claude Code: empty and * match all, else an anchored regex", () => {
  assert.equal(matcherMatches("", "Bash"), true);
  assert.equal(matcherMatches("*", "Write"), true);
  assert.equal(matcherMatches("Bash", "Bash"), true);
  assert.equal(matcherMatches("Bash", "BashOutput"), false);
  assert.equal(matcherMatches("mcp__supabase__.*|Write", "mcp__supabase__execute_sql"), true);
  assert.equal(matcherMatches("(", "Bash"), false, "an invalid regex matches nothing");
});

test("the bridge runs adopted repositories' own PreToolUse hooks in a cloud project thread and passes on a block", () => {
  const { parent, app } = world();
  assert.equal(repoPreToolHooks(app, "Bash").length, 1);
  assert.equal(repoPreToolHooks(app, "Write").length, 0);
  const blocked = runBridged({ tool_name: "Bash", tool_input: { command: "psql PROD" } }, { dir: parent, env: CLOUD });
  assert.equal(blocked.code, 2);
  assert.match(blocked.stderr, new RegExp(`BLOCKED: production \\(${app}\\)`), "the hook runs with CLAUDE_PROJECT_DIR set to its repository");
  assert.match(blocked.stderr, /app's own PreToolUse hook, run by Orbit's cloud bridge/);
  assert.equal(runBridged({ tool_name: "Bash", tool_input: { command: "ls" } }, { dir: parent, env: CLOUD }).code, 0);
});

test("the bridge does nothing outside the cloud, inside a single repository, or when turned off", () => {
  const { parent, app } = world();
  const prod = { tool_name: "Bash", tool_input: { command: "PROD" } };
  assert.equal(runBridged(prod, { dir: parent, env: LOCAL }).code, 0);
  assert.equal(runBridged(prod, { dir: app, env: CLOUD }).code, 0, "Claude Code runs a single repository's hooks itself");
  assert.equal(runBridged(prod, { dir: parent, env: { ...CLOUD, ORBIT_CLOUD_PROJECT_HOOKS: "0" } }).code, 0);
  assert.deepEqual(bridgedRepos(parent, CLOUD), [app]);
});

test("the bridge passes on a hook's JSON denial and does not block on a crashing hook", () => {
  const parent = mkdtempSync(join(tmpdir(), "orbit-cloud-"));
  const deny = JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "no" } });
  adopted(parent, "a", { settings: { hooks: { PreToolUse: [{ matcher: "Write", hooks: [{ type: "command", command: `echo '${deny}'` }] }, { matcher: "Read", hooks: [{ type: "command", command: "exit 7" }] }] } } });
  const denied = runBridged({ tool_name: "Write" }, { dir: parent, env: CLOUD });
  assert.equal(denied.code, 0);
  assert.equal(JSON.parse(denied.stdout).hookSpecificOutput.permissionDecision, "deny");
  const crashed = runBridged({ tool_name: "Read" }, { dir: parent, env: CLOUD });
  assert.equal(crashed.code, 0);
  assert.match(crashed.stderr, /a hook exited 7/);
});

test("the plugin's bridge hook script blocks through Claude Code's exit code", () => {
  const { parent } = world();
  const r = spawnExited(process.execPath, [join(ROOT, "plugin/hooks/cloud-project-hooks.mjs")], {
    input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "PROD" } }), encoding: "utf8", env: { ...CLOUD, CLAUDE_PROJECT_DIR: parent },
  });
  assert.equal(r.status, 2, r.stderr);
  const local = spawnExited(process.execPath, [join(ROOT, "plugin/hooks/cloud-project-hooks.mjs")], {
    input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "PROD" } }), encoding: "utf8", env: { ...LOCAL, CLAUDE_PROJECT_DIR: parent },
  });
  assert.equal(local.status, 0);
});

test("hooks.json registers the cloud hooks for every tool and at session start", () => {
  const hooks = JSON.parse(readFileSync(join(ROOT, "plugin/hooks/hooks.json"), "utf8")).hooks;
  assert.ok(hooks.PreToolUse.some((e) => e.matcher === "" && e.hooks.some((h) => h.command.includes("cloud-project-hooks.mjs"))));
  assert.ok(hooks.SessionStart[0].hooks.some((h) => h.command.includes("cloud-session.mjs")));
});

function gitRepo(parent, name, config) {
  const origin = join(parent, `${name}-origin.git`);
  spawnExited("git", ["init", "-q", "--bare", "-b", "staging", origin], { env: LOCAL }); hermeticGit(origin);
  const repo = adopted(parent, name, { config });
  const git = (...a) => spawnExited("git", ["-C", repo, ...a], { encoding: "utf8", env: LOCAL });
  git("init", "-q", "-b", "staging"); hermeticGit(repo); git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "x");
  git("remote", "add", "origin", origin); git("push", "-q", "origin", "staging"); git("switch", "-q", "-c", "claude/session");
  git("update-ref", "-d", "refs/remotes/origin/staging");
  return repo;
}

test("setup fetches each repository's base branch and runs its cloud.setup, recording both", () => {
  const parent = mkdtempSync(join(tmpdir(), "orbit-cloud-"));
  const state = join(parent, "state");
  const env = { ...CLOUD, ORBIT_CLOUD_STATE_DIR: state };
  const repo = gitRepo(parent, "app", { branches: { base: "staging" }, cloud: { setup: "echo installed > setup.out" } });
  assert.deepEqual(repoPlan(repo), { repo, name: "app", base: "staging", setup: "echo installed > setup.out" });
  const check = runSetup([repo], { check: true, env });
  assert.equal(check[0].fetch, "would git fetch origin staging");
  assert.equal(existsSync(join(repo, "setup.out")), false, "--check writes nothing");
  const [row] = runSetup([repo], { env });
  assert.equal(row.fetch, "ok");
  assert.equal(row.setup, "ok");
  assert.equal(readFileSync(join(repo, "setup.out"), "utf8").trim(), "installed");
  assert.equal(readRecord("app", env).state, "done");
  assert.equal(spawnExited("git", ["-C", repo, "rev-parse", "--verify", "-q", "refs/remotes/origin/staging"], { env: LOCAL }).status, 0);
});

test("a failing cloud.setup is recorded as failed with its log", () => {
  const parent = mkdtempSync(join(tmpdir(), "orbit-cloud-"));
  const env = { ...CLOUD, ORBIT_CLOUD_STATE_DIR: join(parent, "state") };
  const repo = gitRepo(parent, "app", { branches: { base: "staging" }, cloud: { setup: "echo boom; exit 4" } });
  const [row] = runSetup([repo], { env });
  assert.match(row.setup, /^failed: exited 4/);
  assert.equal(readRecord("app", env).state, "failed");
  assert.match(readFileSync(row.log, "utf8"), /boom/);
});

test("the doctor reports repositories, base branches, setup, GitHub REST and GraphQL", () => {
  const { parent } = world();
  const run = (cmd, args) => cmd === "gh" ? (args[1] === "graphql" ? { status: 1, stderr: "GraphQL is not allowed" } : { status: 0, stdout: "4999\n" })
    : args[0] === "branch" ? { status: 0, stdout: "claude/x\n" } : { status: 1, stdout: "" };
  const rows = doctor(parent, { env: { ...CLOUD, ORBIT_CLOUD_STATE_DIR: join(parent, "state") }, run });
  const by = Object.fromEntries(rows.map((r) => [r.check, r]));
  assert.equal(by["adopted repositories"].detail, "app");
  assert.equal(by["app: base branch"].state, "warn");
  assert.match(by["app: setup"].detail, /not run in this container/);
  assert.equal(by["GitHub REST (gh api)"].state, "ok");
  assert.equal(by["GitHub GraphQL (gh pr …)"].state, "warn");
});

test("the setup script exits zero and installs only machine tools", () => {
  const script = setupScript();
  assert.match(script, /^#!\/bin\/bash/);
  assert.match(script, /exit 0\n$/);
  assert.doesNotMatch(script, /npm ci|pnpm install/);
});

test("orbit cloud setup --check and doctor --json run from a project thread's parent directory", () => {
  const { parent } = world();
  const env = { ...CLOUD, CLAUDE_PROJECT_DIR: parent, ORBIT_CLOUD_STATE_DIR: join(parent, "state") };
  const orbit = join(ROOT, "bin", "orbit");
  const check = spawnExited(orbit, ["cloud", "setup", "--check"], { env, encoding: "utf8", cwd: parent });
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /app: fetch would git fetch origin staging; setup would run: echo installed/);
  assert.equal(spawnExited(orbit, ["cloud", "bogus"], { env, encoding: "utf8" }).status, 2);
});

test("the cloud key is validated: one non-empty setup command", () => {
  assert.deepEqual(validate({ orbit: 1, name: "x", cloud: { setup: "npm ci" } }).filter((e) => e.startsWith("cloud")), []);
  assert.ok(validate({ orbit: 1, name: "x", cloud: { setup: "" } }).some((e) => e.startsWith("cloud.setup")));
  assert.ok(validate({ orbit: 1, name: "x", cloud: "npm ci" }).some((e) => e.startsWith("cloud")));
});

test("the cloud-session hook gives the note and starts setup once per container", () => {
  const { parent } = world();
  const env = { ...CLOUD, CLAUDE_PROJECT_DIR: parent, ORBIT_CLOUD_STATE_DIR: join(parent, "state") };
  const hook = (e) => spawnExited(process.execPath, [join(ROOT, "plugin/hooks/cloud-session.mjs")], { input: "{}", encoding: "utf8", env: e });
  const first = hook(env);
  assert.equal(first.status, 0, first.stderr);
  const context = JSON.parse(first.stdout).hookSpecificOutput.additionalContext;
  assert.match(context, /Orbit cloud mode/);
  assert.match(context, /Setup is running in the background for app/);
  assert.ok(readRecord("app", env), "the background setup left a record");
  assert.doesNotMatch(JSON.parse(hook(env).stdout).hookSpecificOutput.additionalContext, /Setup is running/, "a second start does not run it again");
  assert.equal(hook({ ...LOCAL, CLAUDE_PROJECT_DIR: parent }).stdout, "", "outside the cloud it prints nothing");
});

test("the operations list reaches a cloud project thread that starts above its clones", () => {
  const { parent } = world();
  const r = spawnExited(process.execPath, [join(ROOT, "plugin/hooks/operations-list.mjs")], { input: JSON.stringify({ cwd: parent }), encoding: "utf8", env: CLOUD });
  assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /Orbit operations/);
  const local = spawnExited(process.execPath, [join(ROOT, "plugin/hooks/operations-list.mjs")], { input: JSON.stringify({ cwd: parent }), encoding: "utf8", env: LOCAL });
  assert.equal(local.stdout, "");
});

test("remote URLs give owner/name, including a cloud session's proxy URL", () => {
  assert.equal(repoFromRemote("https://github.com/acme/app.git"), "acme/app");
  assert.equal(repoFromRemote("git@github.com:acme/app.git"), "acme/app");
  assert.equal(repoFromRemote("http://local_proxy@127.0.0.1:1234/git/acme/app\n"), "acme/app");
  assert.equal(repoFromRemote(""), null);
  assert.equal(graphqlRefused('non-200 OK status code: 403 Forbidden body: "{\\"message\\":\\"GitHub GraphQL is not allowed'), true);
  assert.equal(graphqlRefused("could not resolve host"), false);
});

test("the REST fallback lists the user's open pull requests with their ci-ok runs, shaped like gh pr list", async () => {
  const calls = [];
  const gh = async (args) => {
    calls.push(args.join(" "));
    const path = args.find((a) => a.startsWith("repos/") || a === "user");
    if (path === "user") return { status: 0, stdout: JSON.stringify({ login: "me" }) };
    if (path.endsWith("/pulls")) return { status: 0, stdout: JSON.stringify([
      { number: 7, title: "mine", user: { login: "me" }, head: { ref: "claude/x", sha: "abc" } },
      { number: 8, title: "theirs", user: { login: "you" }, head: { ref: "y", sha: "def" } },
    ]) };
    return { status: 0, stdout: JSON.stringify({ check_runs: [{ name: "ci-ok", status: "completed", conclusion: "success", started_at: "2026-12-11T00:00:00Z", details_url: "https://github.com/acme/app/actions/runs/1/job/2" }] }) };
  };
  const rows = await myOpenPrsRest(gh, "acme/app");
  assert.deepEqual(rows.map((r) => [r.number, r.headRefName]), [[7, "claude/x"]]);
  assert.deepEqual(rows[0].statusCheckRollup.map((c) => [c.name, c.status, c.conclusion]), [["ci-ok", "COMPLETED", "SUCCESS"]]);
  assert.ok(calls.some((c) => c.includes("repos/acme/app/commits/abc/check-runs")));
  const { pullRequests } = await import("../lib/status.mjs");
  assert.deepEqual(pullRequests(rows), [{ number: 7, title: "mine", branch: "claude/x", ci: "success" }]);
});
