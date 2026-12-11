// cloud.mjs: what Orbit knows about a cloud Claude Code session (claude.ai/code, the mobile and desktop apps' cloud
// sessions, a project's cloud threads). Claude Code sets CLAUDE_CODE_REMOTE=true there. Such a session runs in an
// ephemeral Linux container on a fresh clone: no Mac, no installed copy, no Keychain, no launchd, no headless
// `claude -p`, pushes limited to the session's own branch, and (in Anthropic-hosted environments) GitHub's GraphQL
// API refused while its REST API works. A project thread also starts above its repositories' clones, so the session's
// directory is not itself an adopted repository. Spec: tests/cloud.test.mjs; the guide is docs/CLOUD.md.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const CLOUD_DOC = "docs/CLOUD.md";

/** True in a cloud Claude Code session; ORBIT_CLOUD=0 or 1 overrides the detection (tests, or a deliberate choice). */
export function isCloud(env = process.env) {
  if (env.ORBIT_CLOUD === "1") return true;
  if (env.ORBIT_CLOUD === "0") return false;
  return env.CLAUDE_CODE_REMOTE === "true";
}

/**
 * The adopted repositories a cloud session can see from dir: dir itself when it holds .orbit/config.json, else the
 * directories one level below it that do (a project thread starts above its clones). Sorted by name.
 */
export function adoptedRepos(dir) {
  if (!dir) return [];
  if (existsSync(join(dir, ".orbit", "config.json"))) return [dir];
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return entries
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map((e) => join(dir, e.name))
    .filter((p) => existsSync(join(p, ".orbit", "config.json")))
    .sort();
}

/**
 * Commands that need the operator's Mac or a headless agent launch, with why. In a cloud session the `orbit` command
 * refuses them with that reason instead of failing halfway. A subcommand list narrows the refusal to those verbs.
 */
export const MAC_ONLY = {
  dispatch: { why: "it launches a headless agent (claude -p or codex exec), which a cloud container cannot run" },
  drain: { why: "it launches headless agents that would die with the session and could not push their branches" },
  chain: { verbs: ["run", "start", "launch"], why: "BATCH launches headless agents, which a cloud container cannot run" },
  land: { why: "the lander is a long-running loop on the operator's machine" },
  deck: { why: "Agent Deck is a macOS app" },
  update: { why: "a cloud session is a fresh clone each time: there is no installed copy to update" },
  adopt: { why: "adopting writes the machine's shell, plugin and hook setup, which a cloud container does not keep" },
  maintain: { why: "the maintenance tick is a launchd job on the operator's machine" },
  wt: { why: "worktrees are per-task branches; a cloud session pushes only to its own branch" },
  socrates: { why: "it starts a model session headless, which a cloud container cannot run" },
  bugbash: { why: "it starts a model session headless, which a cloud container cannot run" },
  aristotle: { why: "it opens a new interactive session; in the cloud, ask in this thread instead" },
  review: { why: "it launches a headless review agent, which a cloud container cannot run" },
  einstein: { verbs: ["run", "schedule"], why: "Einstein runs headless and on a launchd schedule" },
  load: { why: "the load governor manages the operator's machine" },
  pm: { verbs: ["", "mint", "critique"], why: "it starts a new model session (interactive or detached); in the cloud, use `orbit pm status`, `health` or `orbit-info`, or ask in this thread" },
};

/** The refusal for `orbit <cmd> <verb>` in a cloud session, or null when it may run. */
export function cloudRefusal(cmd, verb = "", env = process.env) {
  if (!isCloud(env)) return null;
  const rule = MAC_ONLY[cmd];
  if (!rule) return null;
  if (rule.verbs && !rule.verbs.includes(verb ?? "")) return null;
  const what = `orbit ${cmd}${rule.verbs && verb ? ` ${verb}` : ""}`;
  return `${what} is not available in a cloud session: ${rule.why}. Run it on the operator's machine (${CLOUD_DOC}).`;
}

/** The note a cloud session gets at start, after the operations list. */
export function cloudNote(repos = []) {
  const names = repos.length ? ` Adopted repositories here: ${repos.map((r) => r.split("/").pop()).join(", ")}.` : "";
  return [
    `Orbit cloud mode (${CLOUD_DOC}).${names}`,
    "- This is an ephemeral cloud container: no installed copy, no Keychain, no launchd, no headless `claude -p`. `orbit` refuses the commands that need them (dispatch, drain, BATCH, land, deck, update, wt and the like) and says why.",
    "- Work on the session's own branch: it is the only branch you can push. Do not cut per-task worktrees or `fix/…` branches; declare the task in the pull request (for example an `Implements: <id>` line) where the project's rules accept that.",
    "- GitHub's GraphQL API may be refused here, which breaks `gh pr …`. Use `gh api` (REST): `repos/{owner}/{repo}/pulls`, `…/pulls/{n}/merge`, `search/issues`. `orbit status` falls back to REST itself.",
    "- Fetch the base branch before comparing against it (`git fetch origin <base>`): the clone may start on another branch. `orbit cloud doctor` reports what works in this session.",
  ].join("\n");
}
