#!/usr/bin/env node
// cloud-session.mjs: Claude Code SessionStart hook (the Orbit plugin). Never blocks. Only in a cloud Claude Code
// session (plugin/lib/cloud.mjs): gives the session Orbit's cloud note, naming the adopted repositories it can see,
// and starts each one's setup (fetch the base branch, run cloud.setup) in the background, once per container
// (plugin/lib/cloud-setup.mjs). Elsewhere it prints nothing. Spec: tests/cloud.test.mjs; docs/CLOUD.md.
import { readFileSync } from "node:fs";
import { adoptedRepos, cloudNote, isCloud } from "../lib/cloud.mjs";

if (!isCloud()) process.exit(0);
let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}") ?? {}; } catch { process.exit(0); }
try {
  const dir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const repos = adoptedRepos(dir);
  if (!repos.length) process.exit(0);
  let started = [], orbit = null;
  if (process.env.ORBIT_CLOUD_SETUP !== "0") {
    const { linkOrbit, startBackgroundSetup } = await import("../lib/cloud-setup.mjs");
    orbit = linkOrbit(dir);
    started = startBackgroundSetup(dir);
  }
  const orbitLine = orbit ? `\n- The \`orbit\` command is ${orbit}.` : "\n- Orbit's own repository is not attached to this session, so the `orbit` command is unavailable; the plugin's hooks still apply.";
  const setupLine = started.length ? `\n- Setup is running in the background for ${started.join(", ")}: \`orbit cloud doctor\` shows when it is done.` : "";
  process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: cloudNote(repos) + orbitLine + setupLine } })}\n`);
} catch { /* never block a session start */ }
process.exit(0);
