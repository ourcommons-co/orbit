#!/usr/bin/env node
// context-pct.mjs: how full is a Claude Code session's context window, right now.
//
// A batch-orchestrator agent (its project's agent brief, docs/BATCH.md) hands
// over to a fresh agent when this reports more than its plan's handover.pct (60 unless
// the plan says otherwise; run.mjs boundary applies it). It reads the session's own
// transcript by explicit id, because `cozempic current` picks the newest transcript for
// the cwd, which in a multi-session repo can be someone else's.
//
// Measure: the LAST main-chain assistant message's usage (input + cache creation +
// cache read + output). That is the size of the context the model just saw, the
// same quantity cozempic's tokens.py uses. Sidechain (subagent) messages and
// synthetic messages carry no usage for this session's window and are skipped.
//
// --session finds the newest matching transcript by id across Claude projects folders.
//
// Usage:
//   orbit chain context-pct --session <uuid> [--window N] [--json]
//   orbit chain context-pct --transcript <path> [--window N] [--json]
// Exit: 0 measured, 2 no usable assistant message or unreadable input, 1 usage error.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { claudeTranscript, mainCheckout, projectDir } from "../plugin/lib/claude-paths.mjs";
import { codexTranscript, measureCodex } from './codex.mjs';

export const DEFAULT_WINDOW = 1_000_000;

/** Where a session's transcript can be: the main checkout's projects folder, then the cwd's. */
export function transcriptCandidates(session, { main = mainCheckout(), cwd = process.cwd(), env = process.env } = {}) {
  const dirs = [...new Set([projectDir(main, env), projectDir(cwd, env)])];
  return dirs.map((d) => join(d, `${session}.jsonl`));
}

/** The context-window measure for one transcript's text, or null when none is usable. */
export function measure(text, window = DEFAULT_WINDOW) {
  let last = null;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue; // a line mid-write at the tail is expected; never fatal
    }
    if (entry?.type !== "assistant" || entry.isSidechain) continue;
    const msg = entry.message;
    if (!msg?.usage || msg.model === "<synthetic>") continue;
    last = msg.usage;
  }
  if (!last || !Number.isFinite(window) || window <= 0) return null;
  if (!["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"].some(k => last[k] !== undefined)) return null;
  for (const key of ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"]) {
    if (last[key] !== undefined && (!Number.isFinite(last[key]) || last[key] < 0)) return null;
  }
  const tokens =
    (last.input_tokens ?? 0) +
    (last.cache_creation_input_tokens ?? 0) +
    (last.cache_read_input_tokens ?? 0) +
    (last.output_tokens ?? 0);
  return { tokens, window, pct: Math.round((tokens / window) * 1000) / 10 };
}

/** The same provider-specific context reading for the CLI and session actuals. */
export function measureContext(provider, text, window = null) {
  if (provider === 'claude') return measure(text, window ?? DEFAULT_WINDOW);
  if (provider === 'codex') return measureCodex(text, window);
  return null;
}

function parseArgs(argv) {
  const provider = process.env.CHAIN_PROVIDER ?? 'claude';
  const out = { provider, window: Number(process.env.CHAIN_CONTEXT_WINDOW) || null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--provider") out.provider = argv[++i];
    else if (a === "--session") out.session = argv[++i];
    else if (a === "--transcript") out.transcript = argv[++i];
    else if (a === "--window") out.window = Number(argv[++i]);
    else if (a === "--json") out.json = true;
    else throw new Error(`unknown argument ${a}`);
  }
  if (out.provider === 'mirror') throw new Error('mirror has no context reader: a Mirror unit hands over with `orbit chain run boundary --pct 100` and logs no measured context');
  if (!out.session === !out.transcript) throw new Error("give exactly one of --session <uuid> or --transcript <path>");
  if (out.session && !/^[0-9a-f-]{36}$/i.test(out.session)) throw new Error("--session must be a UUID");
  if (!['claude', 'codex'].includes(out.provider)) throw new Error('--provider must be claude or codex');
  if (out.window === null && out.provider === 'claude') out.window = DEFAULT_WINDOW;
  if (out.window !== null && (!Number.isInteger(out.window) || out.window <= 0)) throw new Error("--window must be a positive integer");
  return out;
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`context-pct: ${err.message}\n`);
    process.exit(1);
  }
  let path = args.transcript;
  if (!path) {
    path = args.provider === 'codex' ? codexTranscript(args.session) : claudeTranscript(args.session)?.transcript;
  }
  if (!path) {
    process.stderr.write(`context-pct: cannot read ${args.session}.jsonl: transcript not found\n`);
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    process.stderr.write(`context-pct: cannot read ${path}: ${err.message}\n`);
    process.exit(2);
  }
  const result = measureContext(args.provider, text, args.window);
  if (!result) {
    process.stderr.write(`context-pct: no main-chain assistant usage in ${path}\n`);
    process.exit(2);
  }
  process.stdout.write(args.json ? `${JSON.stringify({ ...result, transcript: path })}\n` : `${result.pct}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
