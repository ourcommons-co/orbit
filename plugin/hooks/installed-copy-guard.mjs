#!/usr/bin/env node
// installed-copy-guard.mjs: Claude Code hook (PreToolUse Edit|Write|MultiEdit|NotebookEdit, SessionStart), the Orbit
// plugin. Spec: tests/installed-copy.test.mjs.
//
// The installed copy of Orbit (plugin/lib/installed.mjs) is the code this machine runs: the shell layer and the orbit
// command read it live, and orbit update refreshes this plugin from it. An edit there changes the tools under every
// running session at once, a half-made change breaks them, and a local commit stops orbit update. So Orbit is improved
// in a dev copy and lands through a pull request (AGENTS.md).
//
// Unlike Orbit's other hooks this one acts in every session, adopted repository or not: the edit that breaks Orbit is
// as likely to come from a session working in some other repository.
//   PreToolUse    an edit to a file inside the installed copy is blocked (exit 2, the reason on stderr).
//   SessionStart  warn any session when the installed tools are behind; a session inside the copy is told so too.
// Unreadable edit input is refused. Bash is not parsed; Orbit's git hooks refuse a commit in the installed
// copy, and orbit update refuses to run over local changes there.
import { readFileSync } from "node:fs";
import { copyHolding, installedCopies, resolvePath } from "../lib/installed.mjs";
import { installedBehind, refreshInstalledBehind, updateContext } from '../lib/installed-behind.mjs';

let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { console.error("BLOCKED: installed-copy guard could not parse its input"); process.exit(2); }
if (!input || typeof input !== "object" || Array.isArray(input)) { console.error("BLOCKED: invalid hook input"); process.exit(2); }
let copies;
try { copies = installedCopies(); } catch { console.error("BLOCKED: cannot read the installed-copy registry"); process.exit(2); }
if (!copies.length) process.exit(0);
const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();

const devCopy = (copy) => {
  return [
    "Make the change in a dev copy of Orbit instead, on a branch:",
    `  git clone <the URL of Orbit's repository> ~/orbit-dev     (once; afterwards git -C ~/orbit-dev pull)`,
    "  then edit and test there (npm test), and open a pull request. Once it merges, orbit update brings it to this machine.",
    "The rules for changing Orbit are in AGENTS.md at the root of the dev copy.",
  ].join("\n");
};

if (input.hook_event_name === "SessionStart") {
  const notice = updateContext(installedBehind({ cachedOnly: true }));
  refreshInstalledBehind();
  const copy = copyHolding(resolvePath(process.env.CLAUDE_PROJECT_DIR || cwd), copies);
  const messages = [];
  if (copy) {
    const msg = `INSTALLED ORBIT: this session is in ${copy}, the installed copy of Orbit that this machine runs. Do not edit files here: Orbit's guard blocks it, and a change here would alter the tools under every running session.\n${devCopy(copy)}`;
    messages.push(msg);
  }
  if (notice) messages.push(notice);
  if (messages.length) process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: messages.join('\n') } })}\n`);
  process.exit(0);
}

const target = input.tool_input?.file_path || input.tool_input?.notebook_path;
if (!target) process.exit(0);
let path;
try { path = resolvePath(target, cwd); } catch (e) { console.error(`BLOCKED: ${e.message}`); process.exit(2); }
const copy = copyHolding(path, copies);
if (!copy) process.exit(0);
process.stderr.write(`BLOCKED: ${path} is in ${copy}, the installed copy of Orbit that this machine runs. Do not retry this edit, and do not make it another way (Bash, a script).\n${devCopy(copy)}\n`);
process.exit(2);
