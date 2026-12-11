#!/usr/bin/env node
// operations-list.mjs: Claude Code SessionStart hook (the Orbit plugin). Never blocks. In a repository with
// .orbit/config.json, gives the session the operations list (plugin/lib/operations.mjs) as context, on startup,
// resume, /clear and compaction alike, with the agent reference's real path on this machine, followed by the
// delegation guidance (plugin/lib/delegation-guidance.mjs) with the child route this launch has. Elsewhere, and on
// malformed input, it prints nothing. Spec: tests/hooks.test.mjs, tests/operations-list.test.mjs and
// tests/delegation-guidance.test.mjs.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_FILE, topLevel } from "../lib/config.mjs";
import { installedCopies } from "../lib/installed.mjs";
import { adoptedRepos, isCloud } from "../lib/cloud.mjs";
import { REFERENCE_DOC, renderOperations } from "../lib/operations.mjs";
import { AGENT_TOOL, ROUTER_PARENT, guidanceOff, renderDelegationGuidance } from "../lib/delegation-guidance.mjs";

let input;
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { process.exit(0); }
// Claude Code sends an object; anything else (null, an array, a string) is malformed, not "use the defaults".
if (!input || typeof input !== "object" || Array.isArray(input)) process.exit(0);
try {
  const cwd = typeof input.cwd === "string" && input.cwd ? input.cwd : process.env.CLAUDE_PROJECT_DIR || process.cwd();
  // A cloud project thread starts above its clones: the list then speaks for the adopted repositories below it.
  const root = topLevel(cwd) || (isCloud() ? adoptedRepos(cwd)[0] : null);
  if (!root || !existsSync(join(root, CONFIG_FILE))) process.exit(0);
  // The installed copy holds the docs; a machine without one still gets the list, with the doc named relatively.
  const reference = installedCopies().map((copy) => join(copy, REFERENCE_DOC)).find((p) => existsSync(p)) ?? null;
  let context = renderOperations({ reference }), section = "";
  // An interactive task session its wrapper registered as a Router parent may delegate read-only work (docs/ROUTER.md).
  // A routed unattended session's brief already says so (its assignment is strict), so it gets nothing here. The native
  // route is offered only under the interactive passthrough guard. Loaded only then, so other sessions skip the modules.
  // A background (`claude --bg`) parent's process has no such variable: the guard's own SessionStart hook, which names
  // its assignment in its arguments, offers that session the section (lib/router/delegation-guard.mjs).
  // The guidance's child route: a Router parent's delegation section (this hook's, or its brief's) where one applies,
  // else the Agent tool, which a routed launch without a child grant keeps (chain/harnesses.mjs, the claude row).
  const parent = process.env.ORBIT_ROUTER_PARENT;
  let route = AGENT_TOOL;
  if (parent) {
    try {
      let assignment = null;
      if (process.env.ORBIT_ROUTER_ASSIGNMENT) assignment = JSON.parse(readFileSync(process.env.ORBIT_ROUTER_ASSIGNMENT, "utf8"));
      if (assignment && assignment.passthrough !== true) route = ROUTER_PARENT;
      const { delegationBrief, readParent } = await import("../../lib/router/children.mjs");
      const p = readParent(parent);
      if (p.status === "active" && (!assignment || assignment.passthrough === true)) {
        section = `\n${delegationBrief({ harness: "claude", limit: p.grant.limit, native: assignment?.passthrough === true, passthrough: true })}`;
        route = ROUTER_PARENT;
      }
    } catch { /* a missing or unreadable parent or assignment adds nothing */ }
  }
  context += `${guidanceOff() ? "" : `\n\n${renderDelegationGuidance(route)}`}${section}`;
  process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: context } })}\n`);
} catch { /* never block a session start */ }
process.exit(0);
