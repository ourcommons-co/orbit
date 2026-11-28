// messages.mjs: what Morse receives and sends, kept and shown (docs/MORSE.md, "Broker and state" and "Activity and
// evidence retention"). The journal records every message (`message.accepted`, `.delivered`) and every question with its
// decision and receipts; compaction prunes settled ones from the checkpoint. Before it does, the store (lib/morse/store.mjs
// transact) appends the messages and questions being pruned to `messages.jsonl`, so nothing is lost and a send or an ask
// writes nothing more than its journal line. The log is local (mode 0600, under the git-ignored `.orbit/`), rotates at
// morse.messageLog.maxBytes into at most morse.messageLog.keep files and drops records older than morse.messageLog.days.
// Readers here run no model and write nothing. Nothing here imports the store, which calls in.
// Spec: tests/morse-messages.test.mjs.
import { closeSync, constants, existsSync, fsyncSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { readConfig } from '../../plugin/lib/config.mjs';
import { writeAtomic } from '../../plugin/lib/state.mjs';
import { COMPACT_BYTES, MAX_DISCUSSION_BYTES, MAX_JOURNAL_BYTES } from './contracts.mjs';

export const MESSAGE_LOG = 'messages.jsonl';
const DAY = 86_400_000;
/** The log's bounds unless the project sets morse.messageLog: about 32 MB on disk, 90 days of history. */
export const LOG_DEFAULTS = Object.freeze({ maxBytes: 8 * 1024 * 1024, keep: 4, days: 90 });

/** The n-th file of the log: 0 is the one appended to, 1 … keep-1 the rotated ones, oldest last. */
const logFile = (dir, n) => join(dir, n ? `messages.${n}.jsonl` : MESSAGE_LOG);

/**
 * The project's log bounds. Morse's folder is <main>/.orbit/morse, so the project's config sits two levels up; under
 * ORBIT_MORSE_DIR elsewhere the defaults hold. A malformed key falls back to its default (orbit config check refuses it).
 */
export function logLimits(dir) {
  let configured = {};
  if (basename(dir) === 'morse' && basename(dirname(dir)) === '.orbit') {
    try { configured = readConfig(dirname(dirname(dir)))?.morse?.messageLog ?? {}; } catch { configured = {}; }
  }
  const whole = (v, min, max, d) => (Number.isInteger(v) && v >= min && v <= max ? v : d);
  return { maxBytes: whole(configured.maxBytes, 4096, 1024 ** 3, LOG_DEFAULTS.maxBytes), keep: whole(configured.keep, 1, 64, LOG_DEFAULTS.keep), days: whole(configured.days, 1, 36_500, LOG_DEFAULTS.days) };
}

const readLines = (file) => {
  let raw;
  try { raw = readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  return raw.split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
};
const writeLines = (file, rows) => (rows.length ? writeAtomic(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', { mode: 0o600 }) : rmSync(file, { force: true }));

/** The log's records, oldest file first: the rotated files from the oldest, then the current one. */
export function readMessageLog(dir, { keep = logLimits(dir).keep } = {}) {
  const rows = [];
  for (let n = keep - 1; n >= 0; n--) rows.push(...readLines(logFile(dir, n)));
  return rows;
}

/** Shift each log file one place older; the oldest drops off the end. */
function rotate(dir, keep) {
  rmSync(logFile(dir, keep - 1), { force: true });
  for (let n = keep - 2; n >= 0; n--) if (existsSync(logFile(dir, n))) renameSync(logFile(dir, n), logFile(dir, n + 1));
}

/**
 * Append records to the log, under the caller's journal lock: first drop records older than `days` from every file,
 * then append, rotating whenever the current file would pass `maxBytes`. Each record is { v, folded, type, at, entry }.
 */
export function appendMessageLog(dir, records, { maxBytes, keep, days } = logLimits(dir), now = new Date()) {
  const cutoff = +now - days * DAY;
  for (let n = 0; n < keep; n++) {
    const file = logFile(dir, n), rows = readLines(file);
    const fresh = rows.filter((r) => Date.parse(r.at) >= cutoff);
    if (fresh.length !== rows.length) writeLines(file, fresh);
  }
  // Files past `keep` (a smaller keep than before) are dropped.
  for (const name of safeList(dir)) {
    const m = /^messages\.(\d+)\.jsonl$/.exec(name);
    if (m && Number(m[1]) >= keep) rmSync(join(dir, name), { force: true });
  }
  for (const record of records.filter((r) => Date.parse(r.at) >= cutoff)) {
    const line = `${JSON.stringify(record)}\n`;
    const size = sizeOf(logFile(dir, 0));
    if (size > 0 && size + Buffer.byteLength(line) > maxBytes) rotate(dir, keep);
    const fd = openSync(logFile(dir, 0), constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | constants.O_NOFOLLOW, 0o600);
    try { writeSync(fd, line); fsyncSync(fd); } finally { closeSync(fd); }
  }
}

const safeList = (dir) => { try { return readdirSync(dir); } catch { return []; } };
const sizeOf = (file) => { try { return statSync(file).size; } catch { return 0; } };

/**
 * The log records for what compaction is about to prune: each message and question in `before` that `kept` no longer
 * holds. `at` is when the message was sent or the question opened, which the age limit reads.
 */
export function prunedRecords(before, kept, now = new Date()) {
  const folded = now.toISOString(), out = [];
  for (const [id, m] of Object.entries(before.messages ?? {})) if (!kept.messages?.[id]) out.push({ v: 1, folded, type: 'message', at: m.message.at, entry: m });
  for (const [id, q] of Object.entries(before.questions ?? {})) if (!kept.questions?.[id]) out.push({ v: 1, folded, type: 'question', at: q.question.opened, entry: q });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

// ── exchanges: one row per message, question or answer, the same shape from the live state and from the log ──

/** Text as data: escape sequences and control characters removed, whitespace folded. */
export const clean = (s) => String(s ?? '')
  .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
  .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
  .replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ')
  .replace(/\s+/g, ' ').trim();

const answerRows = (q, decision, superseded) => {
  if (!decision) return [];
  const receipts = (q.receipts ?? []).filter((r) => r.revision === decision.revision);
  const delivered = receipts.find((r) => r.stage === 'delivered'), applied = receipts.find((r) => r.stage === 'applied');
  const failed = receipts.find((r) => ['failed', 'uncertain'].includes(r.stage));
  const receipt = superseded ? 'superseded by a later answer'
    : applied ? `applied ${applied.at}${applied.via ? ` via ${applied.via}` : ''}${delivered ? ` · delivered ${delivered.at}` : ''}`
      : delivered ? `delivered ${delivered.at}${delivered.via ? ` via ${delivered.via}` : ''}` : failed ? `${failed.stage}${failed.reason ? `: ${failed.reason}` : ''}` : 'pending';
  return [{ id: `${q.question.id}:r${decision.revision}`, question: q.question.id, at: decision.at, kind: 'answer', from: decision.by === 'operator' ? 'operator' : 'morse', to: q.question.session,
    task: q.question.task ?? null, body: Object.values(decision.answers ?? {}).map(clean).join(' / '), why: clean(decision.proposal?.rationale ?? ''),
    receipt, delivery: superseded ? 'superseded' : applied ? 'applied' : delivered ? 'delivered' : failed ? 'failed' : 'pending', trail: receipts.map((r) => ({ stage: r.stage, at: r.at, via: r.via ?? null })) }];
};

/** A message's row, or a question's ask and answer rows (every answer it had, a correction's earlier one superseded). */
export function rowsOf(type, entry) {
  if (type === 'message') {
    const m = entry.message;
    return [{ id: m.id, at: m.at, kind: m.kind, from: m.from, to: m.to ?? m.purpose ?? null, task: m.task ?? null, body: clean(m.body),
      receipt: entry.delivery === 'delivered' ? `delivered ${entry.delivered}${entry.via ? ` via ${entry.via}` : ''}` : 'pending', delivery: entry.delivery,
      trail: entry.delivery === 'delivered' ? [{ stage: 'delivered', at: entry.delivered, via: entry.via ?? null }] : [] }];
  }
  const q = entry, items = q.question.items ?? [];
  const ask = { id: q.question.id, at: q.question.opened, kind: 'ask', from: q.question.session, to: q.question.authority === 'operator' ? 'operator' : 'morse', task: q.question.task ?? null,
    body: items.map((i) => `${clean(i.question)}${i.options?.length ? ` [${i.options.map((o) => clean(o.label)).join(' | ')}]` : ''}`).join(' / '),
    receipt: ['closed', 'cancelled', 'stale'].includes(q.state) ? `${q.state}${q.close_reason ? `: ${clean(q.close_reason)}` : ''}` : q.state, delivery: null, trail: [], class: q.question.class };
  return [ask, ...(q.corrections ?? []).flatMap((c) => answerRows(q, c.from, true)), ...answerRows(q, q.decision, false)];
}

/**
 * Every exchange Morse has a record of, oldest first: the log's folded records, then the live state's (the checkpoint
 * and journal, reduced), each at most once. Filters: `session` (sender or recipient), `task`, `since` (an ISO time).
 */
export function exchanges(state, { log = [], session = null, task = null, since = null } = {}) {
  const seen = new Set(), rows = [];
  const add = (r, source) => { if (!seen.has(r.id)) { seen.add(r.id); rows.push({ ...r, source }); } };
  for (const rec of log) for (const r of rowsOf(rec.type, rec.entry)) add(r, 'log');
  // The live record wins over a folded one with the same id: it is the newer state of that exchange.
  const live = [...Object.values(state?.messages ?? {}).flatMap((m) => rowsOf('message', m)), ...Object.values(state?.questions ?? {}).flatMap((q) => rowsOf('question', q))];
  for (const r of live) { if (seen.has(r.id)) rows.splice(rows.findIndex((x) => x.id === r.id), 1); seen.add(r.id); rows.push({ ...r, source: 'live' }); }
  const from = since ? Date.parse(since) : null;
  return rows.filter((r) => (!session || r.from === session || r.to === session) && (!task || r.task === task) && (from === null || Date.parse(r.at) >= from))
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

/** One exchange as a line of `orbit morse log --messages`: time, sender → recipient, kind, task, body, receipt. */
export const exchangeLine = (r) => `${r.at}  ${clean(r.from)} → ${clean(r.to ?? '-')}  ${r.kind}  ${clean(r.task ?? '-')}  ${JSON.stringify(r.body)}${r.why ? `  why: ${JSON.stringify(r.why)}` : ''}  [${clean(r.receipt)}]`;

// ── store sizes ──

const MB = 1024 * 1024;
const JOURNAL_CAP = MAX_JOURNAL_BYTES, COMPACT_AT = COMPACT_BYTES;
const filesIn = (dir, test) => safeList(dir).filter(test).map((n) => sizeOf(join(dir, n)));

/**
 * Every Morse store with its size and its bound: [{ store, path, bytes, files?, cap, limit, over }]. `cap` is a byte
 * bound a store must stay inside (null where the store is bounded another way, which `limit` says); `over` is true past it.
 */
export function storeSizes(dir, { limits = logLimits(dir), compactAt = Number(process.env.ORBIT_MORSE_COMPACT_BYTES) || COMPACT_AT } = {}) {
  const human = (b) => (b >= MB ? `${(b / MB).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${b} B`);
  const transcripts = filesIn(join(dir, 'discussions'), (n) => n.endsWith('.json'));
  const reviews = filesIn(join(dir, 'reviews'), (n) => n.endsWith('.json'));
  const log = filesIn(dir, (n) => n === MESSAGE_LOG || /^messages\.\d+\.jsonl$/.test(n));
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  const rows = [
    { store: 'journal', path: join(dir, 'journal.jsonl'), bytes: sizeOf(join(dir, 'journal.jsonl')), cap: JOURNAL_CAP, limit: `folded into the checkpoint at ${human(compactAt)}; refused past ${human(JOURNAL_CAP)}` },
    { store: 'checkpoint', path: join(dir, 'checkpoint.json'), bytes: sizeOf(join(dir, 'checkpoint.json')), cap: null, limit: 'rewritten at each compaction, settled history pruned' },
    { store: 'snapshot', path: join(dir, 'snapshot.json'), bytes: sizeOf(join(dir, 'snapshot.json')), cap: null, limit: 'the reduced state, rewritten after each append' },
    { store: 'evidence', path: join(dir, 'evidence.json'), bytes: sizeOf(join(dir, 'evidence.json')), cap: null, limit: 'turn, question, grant and guidance evidence, kept until exported' },
    { store: 'transcripts', path: join(dir, 'discussions'), bytes: sum(transcripts), files: transcripts.length, largest: Math.max(0, ...transcripts), cap: MAX_DISCUSSION_BYTES, limit: `${human(MAX_DISCUSSION_BYTES)} a discussion, then start another` },
    { store: 'reviews', path: join(dir, 'reviews'), bytes: sum(reviews), files: reviews.length, cap: null, limit: 'one receipt a document review' },
    { store: 'message log', path: join(dir, MESSAGE_LOG), bytes: sum(log), files: log.length, cap: limits.maxBytes * limits.keep, limit: `rotates at ${human(limits.maxBytes)} into at most ${limits.keep} files; drops records older than ${limits.days} days` },
  ];
  return rows.map((r) => ({ ...r, size: human(r.bytes), over: r.cap !== null && (r.store === 'transcripts' ? r.largest > r.cap : r.bytes > r.cap) }));
}
