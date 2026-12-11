// cloud-setup.mjs: a cloud Claude Code session's per-session setup and its doctor (docs/CLOUD.md). Each adopted
// repository the session can see gets its base branch fetched (the clone may start on another branch) and its
// `cloud.setup` command run in its root (docs/CONFIG.md). The plugin's cloud-session hook starts this in the
// background at session start; `orbit cloud setup` runs it in the foreground. Records go under ~/.orbit-cloud, which
// the container loses with the session, as it should. Spec: tests/cloud.test.mjs.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { adoptedRepos, isCloud } from "./cloud.mjs";

export const stateDir = (env = process.env) => env.ORBIT_CLOUD_STATE_DIR || join(env.HOME || homedir(), ".orbit-cloud");
const nameOf = (repo) => repo.split("/").pop();
const SETUP_TIMEOUT_MS = 15 * 60 * 1000;

/** What setup would do for repo: { repo, name, base, setup } from its .orbit/config.json. */
export function repoPlan(repo) {
  let config = {};
  try { config = JSON.parse(readFileSync(join(repo, ".orbit", "config.json"), "utf8")) ?? {}; } catch { /* defaults */ }
  const base = typeof config.branches?.base === "string" ? config.branches.base : "main";
  const setup = typeof config.cloud?.setup === "string" && config.cloud.setup.trim() ? config.cloud.setup : null;
  return { repo, name: nameOf(repo), base, setup };
}

/** The setup record of one repository, or null when none has run in this container. */
export function readRecord(name, env = process.env) {
  try { return JSON.parse(readFileSync(join(stateDir(env), `${name}.json`), "utf8")); } catch { return null; }
}

function writeRecord(name, record, env) {
  mkdirSync(stateDir(env), { recursive: true });
  writeFileSync(join(stateDir(env), `${name}.json`), `${JSON.stringify(record, null, 2)}\n`);
}

/**
 * Set up each repository in turn: fetch origin/<base>, then run cloud.setup. With check, only report what it would do.
 * Returns one row per repository: { name, base, fetch, setup, log }, each step "ok", "failed: …", "none" or "would …".
 */
export function runSetup(repos, { check = false, env = process.env, run = spawnSync } = {}) {
  return repos.map(repoPlan).map(({ repo, name, base, setup }) => {
    const log = join(stateDir(env), `${name}.log`);
    if (check) return { name, base, fetch: `would git fetch origin ${base}`, setup: setup ? `would run: ${setup}` : "none", log };
    mkdirSync(stateDir(env), { recursive: true });
    const record = { name, base, started: new Date().toISOString(), state: "running", log };
    writeRecord(name, record, env);
    const fd = openSync(log, "a");
    const f = run("git", ["fetch", "--quiet", "origin", `${base}:refs/remotes/origin/${base}`], { cwd: repo, stdio: ["ignore", fd, fd], timeout: 120_000, env });
    record.fetch = f.status === 0 ? "ok" : `failed: git fetch exited ${f.status ?? f.error?.message}`;
    if (setup) {
      const s = run("bash", ["-c", setup], { cwd: repo, stdio: ["ignore", fd, fd], timeout: SETUP_TIMEOUT_MS, env });
      record.setup = s.status === 0 ? "ok" : `failed: exited ${s.status ?? s.error?.message} (see ${log})`;
    } else record.setup = "none";
    record.state = record.fetch === "ok" && !record.setup.startsWith("failed") ? "done" : "failed";
    record.finished = new Date().toISOString();
    writeRecord(name, record, env);
    return { name, base, fetch: record.fetch, setup: record.setup, log };
  });
}

/**
 * Start runSetup in the background for the repositories under dir that have no record yet in this container (a
 * resume or /clear does not start it again). Returns the names started.
 */
export function startBackgroundSetup(dir, env = process.env) {
  if (!isCloud(env)) return [];
  const names = adoptedRepos(dir).filter((r) => !readRecord(nameOf(r), env));
  if (!names.length) return [];
  mkdirSync(stateDir(env), { recursive: true });
  for (const r of names) writeRecord(nameOf(r), { name: nameOf(r), state: "queued", queued: new Date().toISOString() }, env);
  const self = fileURLToPath(import.meta.url);
  const child = spawn(process.execPath, [self, "--run", ...names], { detached: true, stdio: "ignore", env });
  child.unref();
  return names.map(nameOf);
}

/**
 * Put `orbit` on the session's PATH when Orbit's own repository is one of the clones and no orbit command is there yet:
 * a link in binDir (default /usr/local/bin, writable in a cloud container). Returns the orbit path, or null.
 */
export function linkOrbit(dir, { binDir = "/usr/local/bin", env = process.env } = {}) {
  const orbitRepo = adoptedRepos(dir).find((r) => existsSync(join(r, "bin", "orbit")) && existsSync(join(r, "plugin", "lib", "cloud.mjs")));
  if (!orbitRepo) return null;
  const target = join(orbitRepo, "bin", "orbit");
  const onPath = spawnSync("bash", ["-c", "command -v orbit"], { encoding: "utf8", env }).stdout?.trim();
  if (onPath) return onPath;
  try { symlinkSync(target, join(binDir, "orbit")); return join(binDir, "orbit"); } catch { return target; }
}

/** The checks `orbit cloud doctor` reports: [{ check, state: ok|warn|fail|info, detail }]. */
export function doctor(dir, { env = process.env, run = spawnSync } = {}) {
  const rows = [];
  const add = (check, state, detail) => rows.push({ check, state, detail });
  add("cloud session", isCloud(env) ? "ok" : "info", isCloud(env) ? "CLAUDE_CODE_REMOTE=true" : "not a cloud session: these checks describe this machine instead");
  const repos = adoptedRepos(dir);
  add("adopted repositories", repos.length ? "ok" : "warn", repos.length ? repos.map(nameOf).join(", ") : `none at or below ${dir}`);
  for (const repo of repos) {
    const { name, base, setup } = repoPlan(repo);
    const has = run("git", ["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${base}`], { cwd: repo, encoding: "utf8" }).status === 0;
    const branch = run("git", ["branch", "--show-current"], { cwd: repo, encoding: "utf8" }).stdout?.trim() || "(detached)";
    add(`${name}: base branch`, has ? "ok" : "warn", has ? `origin/${base} present; on ${branch}` : `origin/${base} not fetched (orbit cloud setup); on ${branch}`);
    const rec = readRecord(name, env);
    if (!setup) add(`${name}: setup`, "info", "no cloud.setup in .orbit/config.json");
    else add(`${name}: setup`, !rec ? "warn" : rec.state === "done" ? "ok" : rec.state === "failed" ? "fail" : "info",
      !rec ? `not run in this container: orbit cloud setup` : `${rec.state}${rec.setup ? ` (${rec.setup})` : ""}; log ${rec.log ?? join(stateDir(env), `${name}.log`)}`);
    const hooks = existsSync(join(repo, ".claude", "settings.json"));
    if (hooks) add(`${name}: own hooks`, "info", "a project thread does not run them; Orbit's plugin bridges its PreToolUse hooks when the plugin is on your claude.ai account");
  }
  const rest = run("gh", ["api", "rate_limit", "--jq", ".resources.core.remaining"], { encoding: "utf8", timeout: 20_000, env });
  add("GitHub REST (gh api)", rest.status === 0 ? "ok" : "fail", rest.status === 0 ? `${rest.stdout.trim()} core requests left` : (rest.stderr || "gh api failed").trim().split("\n")[0]);
  const gql = run("gh", ["api", "graphql", "-f", "query={viewer{login}}"], { encoding: "utf8", timeout: 20_000, env });
  add("GitHub GraphQL (gh pr …)", gql.status === 0 ? "ok" : "warn", gql.status === 0 ? "works" : "refused here: use gh api REST; orbit status falls back itself");
  add("headless agents", isCloud(env) ? "info" : "ok", isCloud(env) ? "not available: dispatch, drain and BATCH run on the operator's machine; use project threads for parallel work" : "this machine's own setup");
  return rows;
}

/** The setup script to paste into the cloud environment's settings (runs as root before Claude starts; cached). */
export function setupScript() {
  return `#!/bin/bash
# Orbit cloud environment setup (docs/CLOUD.md). Paste into the environment's Setup script.
# Runs as root before Claude starts, and the result is cached for about two days. Keep it under five minutes.
# Per-repository dependencies are not installed here: each session runs its repositories' cloud.setup itself.
set -u
export DEBIAN_FRONTEND=noninteractive
(apt-get update -qq && apt-get install -y -qq zsh shellcheck jq) >/dev/null 2>&1 || true
corepack enable >/dev/null 2>&1 || true
exit 0
`;
}

// node cloud-setup.mjs --run <repo>...: the background runner startBackgroundSetup starts.
if (process.argv[1] && process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "--run") {
  try { runSetup(process.argv.slice(3)); } catch { /* the records say how far it got */ }
}
