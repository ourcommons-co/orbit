#!/usr/bin/env node
// inbox.mjs: `orbit inbox`, a dispatched session's side of its run's inbox (lib/inbox.mjs, docs/DRAIN.md#the-run-inbox).
//
//   orbit inbox send <help|clarify|report|status> "<one line>" [--confidence 0-100] [--json]
//       append a message from this run's worker to this run's inbox. --confidence goes with report.
//   orbit inbox read [--json]
//       print the unread notices from Orbit and record them as read (delivery: prose). A read that cannot be recorded still
//       prints, with a warning: a sandboxed session may read the state folder and not write it.
//
// The run comes from the session's environment (ORBIT_STATE_DIR, ORBIT_DISPATCH_RUN) and nowhere else: there is no option
// that names another run, a task or a recipient. Exit 0 done, 2 refused.
import { parseArgs } from 'node:util';
import { homedir } from 'node:os';
import { isMain } from '../lib/is-main.mjs';
import { appendEnvelope, INBOX_DELIVERY, markDelivered, noticeText, planRevision, sessionRun, unreadNotices, workerMessage, WORKER_KINDS } from '../lib/inbox.mjs';

const USAGE = `usage: orbit inbox send <${WORKER_KINDS.join('|')}> "<one line>" [--confidence 0-100] [--json] | orbit inbox read [--json]`;
const refuse = (why) => { process.stderr.write(`orbit inbox: ${why}\n`); return 2; };

export function main(argv, env = process.env) {
  let o, pos;
  try {
    ({ values: o, positionals: pos } = parseArgs({ args: argv, allowPositionals: true, options: { confidence: { type: 'string' }, json: { type: 'boolean' } } }));
  } catch (e) { return refuse(`${e.message}\n${USAGE}`); }
  const [verb, kind, say] = pos;
  if (!['send', 'read'].includes(verb)) return refuse(USAGE);
  const at = sessionRun(env);
  if (!at) return refuse('not a dispatched session: this command works only inside a run orbit dispatch --headless started');
  if (verb === 'read') {
    if (pos.length !== 1 || o.confidence !== undefined) return refuse(USAGE);
    let notices;
    try { notices = unreadNotices(at.dir, at.run); } catch (e) { return refuse(e.message); }
    try { if (notices.length) markDelivered(at.dir, notices, INBOX_DELIVERY.codex); }
    catch (e) { process.stderr.write(`orbit inbox: warning: not recorded as read: ${e.message}\n`); }
    process.stdout.write(o.json ? `${JSON.stringify({ notices })}\n` : notices.length ? `${noticeText(notices)}\n` : 'No unread notices.\n');
    return 0;
  }
  if (pos.length !== 3 || !say?.trim()) return refuse(USAGE);
  if (!WORKER_KINDS.includes(kind)) return refuse(`a worker sends only ${WORKER_KINDS.join(', ')}, not ${kind}`);
  let confidence = null;
  if (o.confidence !== undefined) {
    confidence = Number(o.confidence);
    if (kind !== 'report' || !o.confidence.trim() || !Number.isFinite(confidence) || confidence < 0 || confidence > 100) return refuse('--confidence takes a number from 0 to 100, on a report');
  }
  const message = workerMessage({ run: at.run, kind, say, confidence, planRevision: planRevision(process.cwd(), env.HOME ?? homedir()) });
  const r = appendEnvelope(at.dir, at.run, message);
  if (!r.ok) return refuse(r.errors.join('; '));
  process.stdout.write(o.json ? `${JSON.stringify({ messageId: message.messageId })}\n` : `sent ${message.messageId}\n`);
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
