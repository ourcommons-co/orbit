#!/usr/bin/env node
// memory-index-lint.mjs — Orbit H0 step 5.
//
// Lints the Claude Code auto-memory index (MEMORY.md). Claude Code loads only
// the first 25 KB or 200 lines of that file, whichever comes first, so every
// row past the cut is silently dropped each session. This script reports:
//   bytes, lines, rows, rows dropped by the cap, rows over 120 bytes,
//   closed-marker rows (finished-work narrative that belongs in _archive/),
//   dangling links (row -> missing file), orphan files (file with no row),
//   and the staged edits waiting in _staged/ for the swap (never orphans or links).
//
// Usage:
//   orbit memory lint [--file <MEMORY.md>] [--json] [--one-line] [--strict] [--index-only]
// Exit code: 0 always, except --strict exits 1 when any row is dropped,
// any closed-marker row exists, any link dangles, or (unless --index-only)
// the inbox next to the index holds more than INBOX_MAX_ROWS pending rows or
// any malformed / over-long / marker-bearing / dangling row. --index-only is
// for linting a PROPOSED index while the live inbox is legitimately full.
//
// Called from the plugin's hooks/memory-index-lint.sh (SessionStart, one line) and
// by /wrap-up before rows are added.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
// One definition of row validity, shared with memory-inbox-add.mjs: markers,
// byte limits, sections and inbox parsing.
import {
  CLOSED_RE, INBOX_FILE, INBOX_MAX_ROWS, ROW_MAX_BYTES, SECTIONS, STAGED_DIR, indexLinks, validateInboxText,
} from './memory-row-validator.mjs';
import { memoryDir } from '../lib/claude-paths.mjs';

const CAP_BYTES = 25 * 1024;
const CAP_LINES = 200;
const TARGET_BYTES = 20 * 1024;
const TARGET_LINES = 180;
const ROW_MAX = ROW_MAX_BYTES;

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i === -1 ? null : (args[i + 1] ?? true); };
const file = opt('--file') || join(memoryDir(), 'MEMORY.md');
const asJson = args.includes('--json');
const oneLine = args.includes('--one-line');
const strict = args.includes('--strict');
const indexOnly = args.includes('--index-only');
const withCounts = args.includes('--with-counts');

if (!existsSync(file)) {
  const msg = `memory-index-lint: ${file} not found`;
  console.log(asJson ? JSON.stringify({ ok: false, error: msg }) : msg);
  process.exit(strict ? 1 : 0);
}

const dir = dirname(file);
const text = readFileSync(file, 'utf8');
const bytes = Buffer.byteLength(text, 'utf8');
const lines = text.split('\n');
const lineCount = text.endsWith('\n') ? lines.length - 1 : lines.length;

// Where the loader cuts: first line at which cumulative bytes exceed CAP_BYTES, or line CAP_LINES.
let cum = 0, cutLine = lineCount;
for (let i = 0; i < lines.length; i++) {
  cum += Buffer.byteLength(lines[i], 'utf8') + 1;
  if (cum > CAP_BYTES || i + 1 > CAP_LINES) { cutLine = i; break; }
}

const rows = indexLinks(text).map((r) => ({ ...r, bytes: Buffer.byteLength(r.text, 'utf8') }));

const dropped = rows.filter(r => r.line > cutLine);
const longRows = rows.filter(r => r.bytes > ROW_MAX);
const closedRows = rows.filter(r => CLOSED_RE.test(r.text));
const dangling = rows.filter(r => !existsSync(join(dir, r.link)));
const linked = new Set(rows.map(r => basename(r.link)));
const topicFiles = readdirSync(dir).filter(f => f.endsWith('.md') && f !== 'MEMORY.md' && !f.startsWith('MEMORY.') && statSync(join(dir, f)).isFile());
// Orphans are computed against the MAIN index only: a topic file that is merely
// pending in the inbox is still not reachable from any loaded session.
const orphans = topicFiles.filter(f => !linked.has(f));
// Staged edits (STAGED_DIR/<file>, written by memory-inbox-add.mjs for a topic the index links) wait for the swap.
// They live below the top level, so they are neither orphans nor link targets; they are listed, not linted.
const stagedDir = join(dir, STAGED_DIR);
const stagedFiles = existsSync(stagedDir) && statSync(stagedDir).isDirectory()
  ? readdirSync(stagedDir).filter(f => f.endsWith('.md') && !f.startsWith('.') && statSync(join(stagedDir, f)).isFile()).sort()
  : [];

// The inbox (MEMORY.inbox.md next to the index): missing or zero-byte = valid,
// zero pending rows. Rows are validated with the shared validator; a dangling,
// malformed, over-long or marker-bearing row is a diagnostic, and strict mode
// fails on any of those or on more than INBOX_MAX_ROWS pending rows.
const inboxPath = join(dir, INBOX_FILE);
const inboxText = existsSync(inboxPath) ? readFileSync(inboxPath, 'utf8') : '';
const inbox = validateInboxText(inboxText, dir);
const inboxRows = inbox.rows.length;
const inboxErrors = inbox.errors.map(e => `${INBOX_FILE}:${e.line}: ${e.message}`);
const inboxOk = inboxErrors.length === 0 && inboxRows <= INBOX_MAX_ROWS;

const report = {
  file, bytes, lines: lineCount, rows: rows.length,
  cap: { bytes: CAP_BYTES, lines: CAP_LINES, cutLine },
  target: { bytes: TARGET_BYTES, lines: TARGET_LINES },
  sections: SECTIONS,
  droppedRows: dropped.length,
  rowsOver120B: longRows.length,
  closedMarkerRows: closedRows.length,
  danglingLinks: dangling.map(r => r.link),
  orphanFiles: orphans,
  stagedFiles,
  inboxFile: inboxPath,
  inboxRows,
  inboxMaxRows: INBOX_MAX_ROWS,
  inboxErrors,
  inboxOk,
  indexOnly,
  ok: dropped.length === 0 && closedRows.length === 0 && dangling.length === 0 && (indexOnly || inboxOk),
};

if (withCounts) console.log(`${inboxRows} ${INBOX_MAX_ROWS}`);

if (asJson) {
  console.log(JSON.stringify(report));
} else if (oneLine) {
  const flag = report.ok ? 'OK' : 'WARN';
  console.log(`memory-index-lint ${flag}: ${bytes} B / ${lineCount} lines (cap ${CAP_BYTES} B / ${CAP_LINES}); ${rows.length} rows, ${dropped.length} dropped, ${closedRows.length} closed-marker, ${longRows.length} over ${ROW_MAX} B, ${dangling.length} dangling, ${orphans.length} orphan files; inbox ${inboxRows} rows pending`);
} else {
  console.log(`memory-index-lint: ${file}`);
  console.log(`  size        ${bytes} B / ${lineCount} lines (cap ${CAP_BYTES} B / ${CAP_LINES} lines; target ${TARGET_BYTES} B / ${TARGET_LINES})`);
  console.log(`  rows        ${rows.length} (${dropped.length} dropped past line ${cutLine})`);
  console.log(`  over 120 B  ${longRows.length}`);
  console.log(`  closed-mark ${closedRows.length}`);
  console.log(`  dangling    ${dangling.length}${dangling.length ? ': ' + dangling.map(r => r.link).join(', ') : ''}`);
  console.log(`  orphans     ${orphans.length}${orphans.length ? ': ' + orphans.join(', ') : ''}`);
  console.log(`  staged      ${stagedFiles.length}${stagedFiles.length ? ': ' + stagedFiles.join(', ') : ''} (edits to indexed topics, waiting for the swap)`);
  console.log(`  inbox       ${inboxRows} rows pending (limit ${INBOX_MAX_ROWS}; drain with /memory-consolidate)${inboxErrors.length ? `; ${inboxErrors.length} invalid: ` + inboxErrors.join(' | ') : ''}`);
  if (dropped.length) console.log(`  first dropped row: line ${dropped[0].line}: ${dropped[0].text.slice(0, 100)}`);
}
process.exit(strict && !report.ok ? 1 : 0);
