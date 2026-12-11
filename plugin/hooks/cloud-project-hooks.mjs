#!/usr/bin/env node
// cloud-project-hooks.mjs: Claude Code PreToolUse hook (the Orbit plugin), every tool. Only in a cloud session that
// started above adopted repositories (a project's cloud thread), runs each adopted repository's own PreToolUse hooks,
// which Claude Code does not run there, and passes on the first block (plugin/lib/cloud-hooks.mjs). Elsewhere it
// leaves at once. Spec: tests/cloud.test.mjs; docs/CLOUD.md.
import { readFileSync } from "node:fs";
import { isCloud } from "../lib/cloud.mjs";

if (!isCloud()) process.exit(0);
let input;
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { process.exit(0); }
if (!input || typeof input !== "object" || Array.isArray(input)) process.exit(0);
const { runBridged } = await import("../lib/cloud-hooks.mjs");
const r = runBridged(input);
if (r.stdout) process.stdout.write(`${r.stdout}\n`);
if (r.stderr) process.stderr.write(`${r.stderr}\n`);
process.exit(r.code);
