#!/usr/bin/env node
// orbit review <pr> accept|refuse [--reason <text>] [--state <dir>] [--json]: the operator review seat for dispatched
// gate-trial pull requests (docs/research/dispatched-refusal-evidence.md, "Evidence contract"). One line per decision
// goes to <state>/dispatch/reviews.jsonl: { pr, head, merged, seat, session, decision, reason, ts }. A refusal can be
// recorded at any time; an acceptance only once the pull request has merged, naming its merged head, so the ledger
// can report optional operator feedback separately from objective outcomes. The seat is the operator's: the command
// refuses inside an agent session, so an authoring agent can never review its own work. Reads GitHub through gh.
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dispatchDir } from './dispatch_headless.mjs';

export const reviewLog = (opts = {}) => join(dispatchDir(opts), 'reviews.jsonl');

/** The session an agent runs in, from the environment its harness sets; null for the operator's own terminal. */
export function agentSession(env = process.env) {
  if (env.CODEX_THREAD_ID) return `codex:${env.CODEX_THREAD_ID}`;
  if (env.ORBIT_MIRROR_RECORD) return 'mirror'; // ops/mirror_dispatch.mjs strips the caller's markers and sets this one
  if (env.CLAUDECODE || env.CLAUDE_CODE_ENTRYPOINT) return 'claude';
  if (env.ORBIT_DISPATCH_RUN || env.CHAIN_RUN_ID) return `orbit:${env.ORBIT_DISPATCH_RUN ?? env.CHAIN_RUN_ID}`;
  return null;
}

/** Build the review line, or throw with the reason it cannot be recorded. `view` is gh's pr view JSON. */
export function reviewLine({ pr, decision, reason = null, view, env = process.env, now = new Date() }) {
  if (!Number.isInteger(pr) || pr <= 0) throw new Error('review takes a pull request number');
  if (!['accept', 'refuse'].includes(decision)) throw new Error('review takes accept or refuse');
  const session = agentSession(env);
  if (session) throw new Error(`the review seat is the operator's: run orbit review from your own terminal, not inside an agent session (${session}); a reviewing-session seat is proposed, not built`);
  if (!view || view.number !== pr || typeof view.headRefOid !== 'string' || !/^[0-9a-f]{40}$/.test(view.headRefOid)) throw new Error(`could not read pull request ${pr} from GitHub`);
  const merged = view.state === 'MERGED';
  if (decision === 'accept' && !merged) throw new Error(`pull request ${pr} is ${view.state ?? 'not merged'}: accept it after it merges, so the acceptance names its merged head`);
  return { pr, head: view.headRefOid, merged, seat: 'operator', session: null, decision: decision === 'accept' ? 'accepted' : 'refused', reason: reason || null, ts: now.toISOString() };
}

function main(argv, env = process.env) {
  const flag = (name) => { const i = argv.indexOf(name); return i === -1 ? undefined : argv[i + 1]; };
  const [prText, decision] = argv.filter((a, i) => !a.startsWith('--') && !['--reason', '--state'].includes(argv[i - 1]));
  if (!prText || !decision) {
    process.stderr.write('usage: orbit review <pr> accept|refuse [--reason <text>] [--state <dir>] [--json]\n');
    return 2;
  }
  const pr = Number(prText);
  const gh = spawnSync('gh', ['pr', 'view', String(pr), '--json', 'number,state,headRefOid'], { encoding: 'utf8', env });
  let view = null;
  try { view = gh.status === 0 ? JSON.parse(gh.stdout) : null; } catch { /* unreadable: refused below */ }
  let line;
  try { line = reviewLine({ pr, decision, reason: flag('--reason'), view, env }); } catch (error) { process.stderr.write(`review: ${error.message}\n`); return 1; }
  const file = reviewLog({ state: flag('--state'), env });
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(line)}\n`);
  process.stdout.write(argv.includes('--json') ? `${JSON.stringify(line)}\n` : `review: ${line.decision} PR #${pr} at ${line.head.slice(0, 12)}${line.merged ? ' (merged)' : ''}\n`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
