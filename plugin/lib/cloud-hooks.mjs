// cloud-hooks.mjs: run adopted repositories' own PreToolUse hooks in a cloud project thread, where Claude Code does
// not. A project's cloud thread starts above its clones and runs none of their `.claude/settings.json` hooks, so a
// repository's own guards (a production guard, a migration guard) would silently stop guarding. In a cloud session
// that starts above adopted repositories, the plugin's cloud-project-hooks hook runs each adopted repository's
// PreToolUse hooks whose matcher matches the tool, in that repository's root with CLAUDE_PROJECT_DIR set to it,
// and passes on the first block. A session started inside one repository already runs that repository's hooks, so
// it bridges nothing. ORBIT_CLOUD_PROJECT_HOOKS=0 turns the bridge off. Spec: tests/cloud.test.mjs; docs/CLOUD.md.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { adoptedRepos, isCloud } from "./cloud.mjs";

const DEFAULT_TIMEOUT_S = 60;

/** Whether a Claude Code hook matcher matches a tool name: empty and "*" match all, else an anchored regex. */
export function matcherMatches(matcher, tool) {
  if (matcher === undefined || matcher === null || matcher === "" || matcher === "*") return true;
  try { return new RegExp(`^(?:${matcher})$`).test(tool); } catch { return false; }
}

/** The PreToolUse hook commands of repo's `.claude/settings.json` that match tool: [{ command, timeout }]. */
export function repoPreToolHooks(repo, tool) {
  const file = join(repo, ".claude", "settings.json");
  if (!existsSync(file)) return [];
  let settings;
  try { settings = JSON.parse(readFileSync(file, "utf8")); } catch { return []; }
  const entries = settings?.hooks?.PreToolUse;
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((e) => e && matcherMatches(e.matcher, tool))
    .flatMap((e) => (Array.isArray(e.hooks) ? e.hooks : []))
    .filter((h) => h?.type === "command" && typeof h.command === "string" && h.command.trim())
    .map((h) => ({ command: h.command, timeout: Number.isFinite(h.timeout) && h.timeout > 0 ? h.timeout : DEFAULT_TIMEOUT_S }));
}

/** The repositories whose hooks this session needs bridged: none unless cloud and started above adopted repos. */
export function bridgedRepos(dir, env = process.env) {
  if (!isCloud(env) || env.ORBIT_CLOUD_PROJECT_HOOKS === "0" || !dir) return [];
  const repos = adoptedRepos(dir);
  return repos.length === 1 && repos[0] === dir ? [] : repos;
}

/** A hook's stdout that denies the call (Claude Code's JSON form), or null. */
function denial(stdout) {
  const text = (stdout ?? "").trim();
  if (!text.startsWith("{")) return null;
  try {
    const out = JSON.parse(text);
    const d = out?.hookSpecificOutput?.permissionDecision ?? out?.decision;
    return d === "deny" || d === "block" ? text : null;
  } catch { return null; }
}

/**
 * Run the bridged hooks for one tool call. Returns { code, stdout, stderr }: code 2 with the blocking hook's reason on
 * stderr, or code 0 with a denying hook's JSON on stdout, or code 0 and nothing when every hook allows the call.
 * A hook that fails any other way (it crashes, times out) is reported on stderr and does not block, as in Claude Code.
 */
export function runBridged(input, { dir = process.env.CLAUDE_PROJECT_DIR || input?.cwd, env = process.env, run = spawnSync } = {}) {
  const tool = typeof input?.tool_name === "string" ? input.tool_name : "";
  const notes = [];
  for (const repo of bridgedRepos(dir, env)) {
    const name = repo.split("/").pop();
    for (const hook of repoPreToolHooks(repo, tool)) {
      const r = run("bash", ["-c", hook.command], {
        cwd: repo, input: JSON.stringify(input), encoding: "utf8", timeout: hook.timeout * 1000,
        env: { ...env, CLAUDE_PROJECT_DIR: repo },
      });
      if (r.status === 2) return { code: 2, stdout: "", stderr: `${(r.stderr || "").trim() || "blocked"}\n(${name}'s own PreToolUse hook, run by Orbit's cloud bridge)` };
      const deny = r.status === 0 ? denial(r.stdout) : null;
      if (deny) return { code: 0, stdout: deny, stderr: "" };
      if (r.error || (r.status !== 0 && r.status !== null)) notes.push(`${name} hook ${r.error ? `failed: ${r.error.message}` : `exited ${r.status}`}`);
    }
  }
  return { code: 0, stdout: "", stderr: notes.join("\n") };
}
