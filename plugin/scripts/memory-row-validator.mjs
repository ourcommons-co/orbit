// memory-row-validator.mjs: the ONE definition of what a valid auto-memory
// index row is. Consumed by memory-inbox-add.mjs
// (rows entering MEMORY.inbox.md) and memory-index-lint.mjs (rows in
// MEMORY.md and the inbox), so the two can never disagree on a marker, a byte
// limit or a section name.
//
// A row is:   - [<name>](<file>.md) - <hook> [<!-- priority: high|low -->]
//   section   one of SECTIONS (the H0 index order)
//   file      basename only, ends in .md, exists in the memory dir, not MEMORY*.md
//   hook      1..80 characters, single line, says WHEN to open the file
//   priority  high, normal (untagged), low; retention at consolidation
//   row       at most 120 UTF-8 bytes rendered
//   forbidden dates, PR references, commit SHAs, closed-work / status markers
import { existsSync, statSync } from 'node:fs';
import { containedPath } from '../lib/paths.mjs';
import { join, basename } from 'node:path';

export const SECTIONS = ['Feedback', 'Procedural', 'Reference', 'Episodic', 'Project'];
export const PRIORITIES = ['high', 'normal', 'low'];
export const ROW_MAX_BYTES = 120;
export const HOOK_MAX_CHARS = 80;
export const INBOX_MAX_ROWS = 25;

// Identical to the lint's historic closed-marker test; the lint imports this.
export const CLOSED_RE = /\b(RESOLVED|DONE|CLOSED|COMPLETE[D]?|merged|landed|archived)\b|PR ?#\d+/i;
export const DATE_RE = /\b(19|20)\d{2}-\d{2}(-\d{2})?\b/;
export const PR_RE = /\b(PR|PRs|pull request)\s?#?\d+\b/i;
export const SHA_RE = /\b[0-9a-f]{7,40}\b/;

export const ROW_RE = /^- \[([^\]]+)\]\(([^)\s]+\.md)\) - (.+)$/;
export const SECTION_RE = /^## (Feedback|Procedural|Reference|Episodic|Project)\b/;

export const INBOX_FILE = 'MEMORY.inbox.md';
export const INBOX_HEADER = '# Memory inbox: pending index rows, drained only by /memory-consolidate';
export const INDEX_FILE = 'MEMORY.md';

// An edit to a topic the live index links waits here, as STAGED_DIR/<file>, until the operator's swap installs it
// (memory-inbox-add.mjs writes it, memory-swap.mjs installs or archives it). A subfolder, so the loader, the lint's
// topic list and a reader of the folder's top level never take it for a lesson.
export const STAGED_DIR = '_staged';
// The fourth proposal file /memory-consolidate writes: every inbox row's disposition, and the sha256 of each
// staged body the proposal read. memory-swap.mjs parses it strictly.
export const DISPOSITIONS_FILE = 'MEMORY.proposed.dispositions.json';

// A link in an index line, as the lint counts it (a list row or a table row).
const INDEX_LINK_RE = /^(?:- |\| )?\[[^\]]*\]\(([^)]+\.md)\)/;

/** The links of an index's rows, in order: { line, link, text }. */
export function indexLinks(text) {
  const out = [];
  String(text).split('\n').forEach((l, i) => {
    const m = l.match(INDEX_LINK_RE);
    if (m) out.push({ line: i + 1, link: m[1].replace(/^`|`$/g, ''), text: l });
  });
  return out;
}

/** The topic basenames an index links. */
export function indexedFiles(text) {
  return new Set(indexLinks(text).map((r) => basename(r.link)));
}

export function priorityError(priority) {
  return PRIORITIES.includes(priority) ? null : `priority must be one of ${PRIORITIES.join(', ')}; got ${JSON.stringify(priority)}`;
}

export function renderRow({ name, file, hook, priority = 'normal' }) {
  return `- [${name}](${file}) - ${hook}${priority === 'normal' ? '' : ` <!-- priority: ${priority} -->`}`;
}

export function parseRow(line) {
  const m = line.match(ROW_RE);
  if (!m) return null;
  const tagged = m[3].match(/^(.*?) <!-- priority: (.*?) -->$/);
  return { name: m[1], file: m[2], hook: tagged ? tagged[1] : m[3], priority: tagged ? tagged[2] : 'normal' };
}

function byteLength(s) {
  return Buffer.byteLength(s, 'utf8');
}

/**
 * Validate one row. `dir` is the memory directory the file must exist in;
 * pass null to skip the existence check (never done by the CLI or the lint).
 * Returns { ok, errors, row } where row is the rendered line when ok.
 */
export function validateRow({ section, file, name, hook, priority = 'normal', dir }) {
  const errors = [];
  const invalidPriority = priorityError(priority);
  if (invalidPriority) errors.push(invalidPriority);
  if (!SECTIONS.includes(section)) errors.push(`section must be one of ${SECTIONS.join(', ')}; got ${JSON.stringify(section)}`);

  if (typeof file !== 'string' || file.length === 0) errors.push('file is required');
  else {
    if (file !== basename(file) || file.includes('/') || file.includes('\\')) errors.push(`file must be a basename, not a path: ${file}`);
    if (/[\s()\x00-\x1f\x7f]/.test(file)) errors.push('file contains row delimiters or control characters');
    if (!file.endsWith('.md')) errors.push(`file must end in .md: ${file}`);
    if (/^MEMORY(\.|$)/i.test(file)) errors.push(`file may not be an index or inbox artefact: ${file}`);
    if (dir != null && errors.length === 0) {
      let p;
      try { p = containedPath(dir, file); } catch (e) { errors.push(e.message); }
      if (!p) return { ok: false, errors, row: null };
      if (!existsSync(p) || !statSync(p).isFile()) errors.push(`topic file does not exist: ${p}`);
    }
  }

  if (typeof name !== 'string' || name.trim().length === 0) errors.push('name is required');
  else if (/[\[\]\x00-\x1f\x7f]/.test(name)) errors.push('name may not contain brackets or newlines');

  if (typeof hook !== 'string' || hook.trim().length === 0) errors.push('hook is required');
  else {
    if (/[\x00-\x1f\x7f]/.test(hook)) errors.push('hook must be a single line');
    if (/<!--\s*priority\b/.test(hook)) errors.push('hook may not contain priority metadata; use --priority');
    if (hook.length > HOOK_MAX_CHARS) errors.push(`hook is ${hook.length} chars; max ${HOOK_MAX_CHARS}`);
    for (const [label, re] of [['a date', DATE_RE], ['a PR reference', PR_RE], ['a commit SHA', SHA_RE], ['a closed-work or status marker', CLOSED_RE]]) {
      if (re.test(hook)) errors.push(`hook contains ${label} (${hook.match(re)[0]}); say when to open the file instead`);
      else if (typeof name === 'string' && re.test(name)) errors.push(`name contains ${label} (${name.match(re)[0]})`);
    }
  }

  let row = null;
  if (errors.length === 0) {
    row = renderRow({ name, file, hook, priority });
    const bytes = byteLength(row);
    if (bytes > ROW_MAX_BYTES) errors.push(`rendered row is ${bytes} bytes; max ${ROW_MAX_BYTES}`);
  }
  return { ok: errors.length === 0, errors, row: errors.length === 0 ? row : null };
}

/**
 * Parse and validate inbox text. Empty text (zero bytes) is valid with no rows.
 * Returns { rows: [{ section, line, name, file, hook, priority, text }], errors: [{ line, message }] }.
 * Every row is validated against `dir` when given (dangling links are errors).
 */
export function validateInboxText(text, dir = null) {
  const rows = [];
  const errors = [];
  if (text.length === 0) return { rows, errors };
  const lines = text.split('\n');
  let section = null;
  const seen = new Map();
  lines.forEach((raw, i) => {
    const line = raw.replace(/\r$/, '');
    const n = i + 1;
    if (line.trim() === '') return;
    if (line.startsWith('# ')) return; // file title
    const sm = line.match(SECTION_RE);
    if (sm) { section = sm[1]; return; }
    const parsed = parseRow(line);
    if (!parsed) { errors.push({ line: n, message: `not a row or section heading: ${line.slice(0, 80)}` }); return; }
    if (!section) { errors.push({ line: n, message: 'row appears before any ## section heading' }); return; }
    const v = validateRow({ section, ...parsed, dir });
    for (const e of v.errors) errors.push({ line: n, message: e });
    if (v.ok && byteLength(line) > ROW_MAX_BYTES) errors.push({ line: n, message: `rendered row is ${byteLength(line)} bytes; max ${ROW_MAX_BYTES}` });
    if (seen.has(parsed.file)) errors.push({ line: n, message: `duplicate pending row for ${parsed.file} (first at line ${seen.get(parsed.file)})` });
    else seen.set(parsed.file, n);
    rows.push({ section, line: n, ...parsed, text: line });
  });
  return { rows, errors };
}

/** Render a full inbox from a map of section -> rows (each { name, file, hook, priority }). */
export function renderInbox(bySection) {
  const out = [INBOX_HEADER, ''];
  for (const s of SECTIONS) {
    const rows = bySection.get(s) ?? [];
    if (rows.length === 0) continue;
    out.push(`## ${s}`);
    for (const r of rows) out.push(renderRow(r));
    out.push('');
  }
  return out.join('\n');
}
