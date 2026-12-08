#!/usr/bin/env node
// session-name.mjs: Claude Code SessionStart hook, the Orbit plugin. Spec: tests/session-interactive-registration.test.mjs;
// contract: docs/PROVIDERS.md#interactive-launches-and-hand-started-sessions.
//
// A managed launch (claude through Orbit's wrapper) reserves a spoken session name and hands the session its launch
// reference in ORBIT_SESSION_LAUNCH_REF; this hook joins the hook's session_id to that reservation and shows the name
// in the session's own context. A /clear (source "clear") that allocates a new UUID under the same launch gets a new
// name; a resume of a conversation this project already named keeps its name, announced only while its transcript
// still agrees. A hand-started session is never published here, even one that inherited a managed shell's reference
// (another provider, or a startup with a new ID): it registers explicitly with `orbit session register`.
//
// The binding store lives in Orbit's lib/ (lib/session-names.mjs): in a checkout this file finds it two folders up;
// installed as a plugin, in the installed copy. Without either it does nothing. It never blocks: it always exits 0.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { installedCopies } from "../lib/installed.mjs";

const MODULE = join("lib", "session-names.mjs");
try {
  let payload;
  try { payload = JSON.parse(readFileSync(0, "utf8") || "null"); } catch { process.exit(0); }
  if (!payload?.session_id || payload.hook_event_name !== "SessionStart") process.exit(0);
  const local = fileURLToPath(new URL(`../../${MODULE}`, import.meta.url));
  let file = existsSync(local) ? local : null;
  if (!file) { try { file = installedCopies().map((c) => join(c, MODULE)).find((p) => existsSync(p)) ?? null; } catch { /* none */ } }
  if (!file) process.exit(0);
  const { sessionStartIdentity } = await import(pathToFileURL(file).href);
  const cwd = payload.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const identity = await sessionStartIdentity({ provider: "claude", nativeId: payload.session_id, cwd, source: payload.source ?? null, env: process.env });
  if (identity?.context) {
    process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: identity.context } })}\n`);
  }
} catch { /* never block a session */ }
process.exit(0);
