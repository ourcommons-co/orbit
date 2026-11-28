#!/usr/bin/env node
// mirror.mjs: the chain's readers for a Mirror unit (EN-MVOJ0ATHSDVY), the way chain/codex.mjs reads Codex. Every
// fact about Mirror's CLI, stores and records comes from lib/mirror-adapter.mjs; this module only shapes what the
// run log, `orbit chain usage` and the launcher need. Nothing here launches a process or parses Mirror's output.
//
//   node chain/mirror.mjs preflight <worktree> <hosted provider>   exit 0 when a unit can launch there (the executable,
//                                                                   the key, no base-URL override, the operator's
//                                                                   consent for that folder), else the problems, one
//                                                                   per line, exit 1: launch-agent.sh refuses before
//                                                                   anything is held, logged or spawned.
import { providerEnv } from '../lib/router/provider-key.mjs';
import { fileURLToPath } from 'node:url';
import { HOSTED_PROVIDERS, MIRROR_CHECKED, MirrorAdapterError, preflight, readSessionUsageSync } from '../lib/mirror-adapter.mjs';
import { HARNESSES } from './harnesses.mjs';

/** The session id Mirror assigns (a 32-hex conversation id), as the registry row records its shape. */
export const MIRROR_SESSION_ID = HARNESSES.mirror.session_id;

/** The hosted endpoint a unit's requests go to for `provider` (OpenRouter's), recorded as the launch's `host`. */
export const hostOf = provider => HOSTED_PROVIDERS[provider]?.endpoint ?? null;

/**
 * The usage Mirror's agent store recorded for `session`, in the shape `unit-end` and `agent-usage` take: the four
 * token buckets, the model the records name (null when none or several), `cost_usd` always null (no hosted rate card
 * is read here) and `transcript`, the store read. Null when the store or the session is absent, when the store
 * cannot be read, or when any record is malformed or cannot be normalised: a unit's total is whole or unknown, never
 * the sum of the records that happened to decode (the adapter counts those; a unit does not guess from them).
 */
export function mirrorSessionUsage(session, { env = process.env, database = null } = {}) {
  if (!MIRROR_SESSION_ID.test(session ?? '')) return null;
  let usage;
  try { usage = readSessionUsageSync({ session, env, database }); }
  catch (e) { if (e instanceof MirrorAdapterError) return null; throw e; }
  if (!usage?.tokens || usage.malformed > 0 || usage.unnormalised > 0) return null;
  const served = usage.models.filter(m => m && m !== 'unknown');
  return { tokens: usage.tokens, model: served.length === 1 ? served[0] : null, messages: usage.requests, cost_usd: null, transcript: usage.transcript ?? null };
}

/** The problems between a unit launch in `worktree` on `provider` and Mirror, as the adapter's preflight lists them. */
export const unitPreflight = ({ env = process.env, worktree, provider }) => preflight({ env: providerEnv(provider, env, { dir: worktree }), worktree, provider });

function main(argv) {
  const [cmd, worktree, provider] = argv;
  if (cmd !== 'preflight' || !worktree || !provider) { process.stderr.write('usage: mirror.mjs preflight <worktree> <hosted provider>\n'); return 2; }
  const problems = unitPreflight({ worktree, provider });
  for (const p of problems) process.stdout.write(`${p.message}\n`);
  if (problems.length) process.stdout.write(`(mirror ${MIRROR_CHECKED.version}; docs/PROVIDERS.md, "Mirror native adapter")\n`);
  return problems.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2));
