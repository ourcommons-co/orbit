#!/usr/bin/env node
// usage.mjs: what a Claude Code session has used so far, in tokens and (estimated) dollars.
//
// A batch-run agent (its project's agent brief, docs/BATCH.md) passes this into `unit-end` as `usage`, `cost_usd`
// and `throttled`, so the run log records what each unit cost. The figure is the session's cumulative total at that
// moment; a unit's own share is the difference between a session's consecutive `unit-end` lines.
//
// Measure: every assistant message in the session's transcript (subagent messages in it included), each counted
// once by message id, as ops/tokens.mjs does: a message spans an entry per content block, and a resumed session
// repeats earlier ones. Synthetic messages carry no usage. `cost_usd` prices each message by its own model from
// chain/prices.json, a 1-hour cache write at its own rate where the transcript says so; any message on a model the
// table lacks, or in fast mode, makes the cost null rather than a guess. `model` is the last message's.
//
// --log counts `throttled`: the 429 retry lines the installed CLI writes to the agent's log
// (`API error (attempt N/M): 429 ...`, RETRY_LINE). It counts only what the CLI wrote there: zero means none seen.
//
// --session finds the newest transcript by id across Claude projects folders, as context-pct.mjs does.
//
// Usage:
//   orbit chain usage --session <uuid> [--log <agent log>] [--json]
//   orbit chain usage --transcript <path> [--log <agent log>] [--json]
//   orbit chain usage --provider mirror --session <conversation id> [--json]   Mirror's agent store; cost unknown
//   orbit chain usage --provider antigravity --transcript <agent log> [--json]
// Exit: 0 measured, 2 no usable assistant message or unreadable input, 1 usage error.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { claudeTranscript } from "../plugin/lib/claude-paths.mjs";
import { codexSessionUsage, readCodexUsage } from './codex.mjs';
import { MIRROR_SESSION_ID, mirrorSessionUsage } from './mirror.mjs';

export const PRICES = JSON.parse(readFileSync(new URL("./prices.json", import.meta.url), "utf8"));

/** A 429 retry line as the installed CLI writes it. */
export const RETRY_LINE = /API error \(attempt \d+\/\d+\): 429\b/;

/** A model's rates (US dollars per million tokens): the longest prefix in the table that its id starts with, or null. */
export function priceFor(model, table = PRICES) {
  const key = Object.keys(table.models).filter((p) => typeof model === "string" && model.startsWith(p)).sort((a, b) => b.length - a.length)[0];
  return key ? table.models[key] : null;
}

const count = (v) => (v === undefined ? 0 : Number.isInteger(v) && v >= 0 ? v : null);

/**
 * Cumulative counters, the observed cache-write TTL split, and the first main-chain request's counters.
 * Missing/incomplete TTL evidence stays null; pricing retains the default five-minute write rate.
 * Returns null when there is no usable assistant message.
 */
export function readUsage(text, table = PRICES) {
  const byMessage = new Map();
  let lastModel = null;
  for (const line of text.split("\n")) {
    if (!line.includes('"usage"')) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; } // a line mid-write at the tail is expected
    const m = e?.message;
    if (e?.type !== "assistant" || !m?.usage || m.model === "<synthetic>") continue;
    const u = m.usage;
    const four = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens, u.output_tokens].map(count);
    if (four.includes(null)) continue;
    const split = u.cache_creation ?? {};
    const h1 = count(split.ephemeral_1h_input_tokens) ?? 0;
    const ttl = [split.ephemeral_5m_input_tokens, split.ephemeral_1h_input_tokens];
    const hasSplit = ttl.every(v => Number.isInteger(v) && v >= 0) && ttl[0] + ttl[1] === four[1];
    const entry = { model: m.model, speed: u.speed ?? "standard", four, ttl: hasSplit ? ttl : null,
      main: !e.isSidechain, h1: Math.min(h1, four[1]), total: four.reduce((a, b) => a + b, 0) };
    const key = m.id || e.requestId || e.uuid || line;
    const was = byMessage.get(key);
    if (!was || entry.total > was.total || (entry.total === was.total && !was.ttl && entry.ttl)) byMessage.set(key, entry);
    lastModel = m.model;
  }
  if (!byMessage.size) return null;
  const counters = ({ four: [input, cache_creation, cache_read, output], ttl }) => ({
    input, cache_creation, cache_read, output, cache_creation_5m: ttl?.[0] ?? null, cache_creation_1h: ttl?.[1] ?? null,
  });
  const first = [...byMessage.values()].find(e => e.main);
  const tokens = { input: 0, cache_creation: 0, cache_read: 0, output: 0,
    cache_creation_5m: 0, cache_creation_1h: 0, first_request: first?.ttl ? counters(first) : null };
  let cost = 0;
  for (const { model, speed, four: [input, write, read, output], h1, ttl } of byMessage.values()) {
    tokens.input += input; tokens.cache_creation += write; tokens.cache_read += read; tokens.output += output;
    for (const [i, key] of ['cache_creation_5m', 'cache_creation_1h'].entries()) {
      tokens[key] = ttl && tokens[key] !== null ? tokens[key] + ttl[i] : null;
    }
    const p = priceFor(model, table);
    if (!p || speed !== "standard" || cost === null) { cost = null; continue; }
    cost += input * p.input + (write - h1) * p.cache_write_5m + h1 * p.cache_write_1h + read * p.cache_read + output * p.output;
  }
  return { tokens, model: lastModel, messages: byMessage.size, cost_usd: cost === null ? null : Math.round(cost) / 1e6 };
}

/** Read exactly this Claude session, including its tail once the CLI exits. Missing telemetry stays unknown. */
export function claudeSessionUsage(session, { log, ...options } = {}) {
  if (!/^[0-9a-f-]{36}$/i.test(session ?? '')) return null;
  const transcript = claudeTranscript(session, options.env)?.transcript;
  let result;
  try { result = readUsage(readFileSync(transcript, 'utf8')); } catch { return null; }
  if (!result) return null;
  if (log) {
    try { result.throttled = throttledIn(readFileSync(log, 'utf8')); } catch { /* no agent log yet */ }
  }
  return { ...result, transcript };
}

/** The 429 retry lines in an agent's log. */
export const throttledIn = (text) => text.split("\n").filter((l) => RETRY_LINE.test(l)).length;

function parseArgs(argv) {
  const out = { json: false, provider: process.env.CHAIN_PROVIDER ?? 'claude' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--provider") out.provider = argv[++i];
    else if (a === "--session") out.session = argv[++i];
    else if (a === "--transcript") out.transcript = argv[++i];
    else if (a === "--log") out.log = argv[++i];
    else if (a === "--json") out.json = true;
    else throw new Error(`unknown argument ${a}`);
  }
  if (!out.session === !out.transcript) throw new Error("give exactly one of --session <uuid> or --transcript <path>");
  if (!['claude', 'codex', 'mirror', 'antigravity'].includes(out.provider)) throw new Error('--provider must be claude, codex, mirror or antigravity');
  if (out.provider === 'mirror' && !out.session) throw new Error('--provider mirror reads its session records: give --session <conversation id>');
  const sessionShape = out.provider === 'mirror' ? MIRROR_SESSION_ID : /^[0-9a-f-]{36}$/i;
  if (out.session && !sessionShape.test(out.session)) throw new Error(out.provider === 'mirror' ? '--session must be a Mirror conversation id (32 hex digits)' : '--session must be a UUID');
  if ("log" in out && !out.log) throw new Error("--log needs a path");
  return out;
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`usage: ${err.message}\n`);
    process.exit(1);
  }
  let path = args.transcript;
  if (args.provider === 'antigravity') {
    const { antigravityRunUsage, antigravitySessionUsage } = await import('./antigravity.mjs');
    let result;
    if (args.session) result = antigravitySessionUsage(args.session, { log: args.log });
    else {
      try { result = antigravityRunUsage(readFileSync(path, 'utf8')); }
      catch (error) { process.stderr.write(`usage: ${error.message}\n`); process.exit(2); }
    }
    if (!result) { process.stderr.write('usage: no Antigravity result usage for this stream or session\n'); process.exit(2); }
    const cost = result.cost_usd === null ? 'cost unknown' : `estimated $${result.cost_usd.toFixed(6)}`;
    process.stdout.write(args.json ? `${JSON.stringify(result)}\n` : `tokens ${JSON.stringify(result.tokens)} (Antigravity; ${cost})\n`);
    return;
  }
  if (args.provider === 'mirror') {
    const result = mirrorSessionUsage(args.session);
    if (!result) { process.stderr.write('usage: no Mirror usage yet\n'); process.exit(2); }
    process.stdout.write(args.json ? `${JSON.stringify(result)}\n` : `tokens ${JSON.stringify(result.tokens)} (Mirror; cost unknown: capped at the hosted provider)\n`);
    return;
  }
  if (args.provider === 'codex' && args.session) {
    const result = codexSessionUsage(args.session, { log: args.log });
    if (!result) { process.stderr.write('usage: no Codex usage yet\n'); process.exit(2); }
    process.stdout.write(args.json ? `${JSON.stringify(result)}\n` : `tokens ${JSON.stringify(result.tokens)} (Codex; cost unknown)\n`);
    return;
  }
  if (!path) {
    path = claudeTranscript(args.session)?.transcript;
  }
  if (!path) {
    process.stderr.write(`usage: cannot read ${args.session}.jsonl: transcript not found\n`);
    process.exit(2);
  }
  const read = (file) => {
    try { return readFileSync(file, "utf8"); } catch (err) {
      process.stderr.write(`usage: cannot read ${file}: ${err.message}\n`);
      process.exit(2);
    }
  };
  const result = args.provider === 'codex' ? readCodexUsage(read(path)) : readUsage(read(path));
  if (!result) {
    process.stderr.write(`usage: no assistant usage in ${path}\n`);
    process.exit(2);
  }
  if (args.log) result.throttled = throttledIn(read(args.log));
  const t = result.tokens;
  const cost = result.cost_usd === null ? "cost unknown" : `$${result.cost_usd.toFixed(4)}`;
  process.stdout.write(args.json ? `${JSON.stringify({ ...result, transcript: path })}\n`
    : `${cost} (${t.input} in, ${t.cache_creation} cache write, ${t.cache_read} cache read, ${t.output} out; ${result.model})${args.log ? `, ${result.throttled} throttled` : ""}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
