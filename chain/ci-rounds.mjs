#!/usr/bin/env node
// ci-rounds.mjs: a pull request's ci_attempts and first_pass, by the ledger's one definition (ciRounds in
// ops/backlog_ledger.mjs, docs/CONFIG.md): executed attempts of its `test` workflow on pull_request, through the
// first successful `ci-ok`. Other workflows (a `design-map PR record` run from a body edit), cancelled attempts,
// billing refusals with no executed steps and reruns after the first green do not count.
//
// A BATCH unit's `unit-end` and program acceptance take ci_attempts from here. A queued PR, not yet merged, is
// measured through now. Unavailable GitHub, incomplete history or no green ci-ok reports both fields unknown.
//
// Usage:
//   orbit chain ci-rounds --pr <n> [--json]
// Exit: 0 measured, 1 unknown (the reason on stderr; JSON still printed), 2 usage error.

import { fileURLToPath } from 'node:url';
import { githubApi, prCiRounds } from '../ops/backlog_ledger_ci.mjs';

/** { pr, ci_attempts, first_pass, unknown? }: `unknown` says why both fields are null. */
export function readCiRounds(pr, { cwd = process.cwd(), env = process.env, sh, now = Date.now() } = {}) {
  try {
    const rounds = prCiRounds(pr, githubApi({ cwd, env, sh }), { now });
    return rounds.ci_attempts === null ? { pr, ...rounds, unknown: 'no successful ci-ok in the test workflow history' } : { pr, ...rounds };
  } catch (error) {
    return { pr, ci_attempts: null, first_pass: null, unknown: error.message };
  }
}

function main(argv) {
  const at = argv.indexOf('--pr'), pr = at >= 0 ? Number(argv[at + 1]) : NaN, json = argv.includes('--json');
  const known = new Set(['--pr', '--json']);
  if (!Number.isInteger(pr) || pr <= 0 || argv.some((a, i) => a.startsWith('-') && !known.has(a) && i !== at + 1)) {
    console.error('usage: orbit chain ci-rounds --pr <n> [--json]');
    return 2;
  }
  const r = readCiRounds(pr);
  if (json) console.log(JSON.stringify(r));
  else console.log(r.unknown ? `PR #${pr}: ci_attempts unknown, first_pass unknown` : `PR #${pr}: ci_attempts ${r.ci_attempts}, first_pass ${r.first_pass}`);
  if (r.unknown) console.error(`ci-rounds: PR #${pr}: ${r.unknown}; both fields unknown`);
  return r.unknown ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
