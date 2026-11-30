// Codex 0.166.0 persists `[projects."<cwd>"] trust_level = "trusted"` into $CODEX_HOME/config.toml whenever it
// starts with a writable sandbox (workspace-write, danger-full-access or the approvals-and-sandbox bypass), even
// with --ignore-user-config and over an explicit "untrusted" entry (docs/research/model-routing-probes.md, v2
// result). Under the same writable launch flags, 0.171.0 persisted no project trust under $CODEX_HOME.
// For clients that write trust, Orbit snapshots the directory's entry before launch and reverses only that
// entry on exit. For clients that leave trust unchanged, restore is a no-op; keep this guard for older clients.
// The rest of the file keeps its bytes. If it changes during the restore, Orbit reads it again.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { writeAtomic } from '../plugin/lib/state.mjs';

export const codexConfigPath = (env = process.env) => join(env.CODEX_HOME || join(env.HOME || homedir(), '.codex'), 'config.toml');
const sha = (text) => createHash('sha256').update(text).digest('hex');
const header = (dir) => `[projects.${JSON.stringify(dir)}]`;
const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null);

/** The table for `dir`: its text from the header line to the next table or end of file, or null. */
function block(text, dir) {
  if (text === null) return null;
  const lines = text.split('\n'), start = lines.indexOf(header(dir));
  if (start === -1) return null;
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith('[')) end++;
  while (end - 1 > start && lines[end - 1] === '') end--;   // blank lines after the table separate it from the next
  return { start, end, text: lines.slice(start, end).join('\n') };
}
const keysOf = (dir) => { let real = dir; try { real = realpathSync(dir); } catch { /* missing: keep the name */ } return [...new Set([dir, real])]; };

/** Record the trust entries a launch in `dir` could change, before Codex starts. */
export function trustSnapshot(dir, { env = process.env } = {}) {
  const file = codexConfigPath(env), text = read(file);
  return { file, entries: keysOf(dir).map((key) => ({ key, before: block(text, key)?.text ?? null })) };
}

/** Undo what this launch added: a new trust-only table is removed; a changed trust_level gets its old line back. */
export function restoreText(text, entries) {
  let out = text;
  const changed = [];
  for (const { key, before } of entries) {
    const now = block(out, key);
    if (!now || now.text === before) continue;
    const lines = out.split('\n');
    const trustOnly = now.text.split('\n').slice(1).filter((l) => l.trim() !== '').every((l) => /^trust_level = "trusted"$/.test(l));
    if (before === null && trustOnly) {
      // Codex appends "\n<header>\ntrust_level = ...\n": drop the table and the blank line it added before it.
      const from = now.start > 0 && lines[now.start - 1] === '' ? now.start - 1 : now.start;
      const to = now.end < lines.length && lines[now.end] === '' && from === now.start ? now.end + 1 : now.end;
      lines.splice(from, to - from);
      changed.push({ key, action: 'removed' });
    } else if (before !== null) {
      const old = before.split('\n').find((l) => l.startsWith('trust_level = '));
      const at = lines.findIndex((l, i) => i > now.start && i < now.end && l.startsWith('trust_level = '));
      if (!old || at === -1 || lines[at] === old) continue;
      lines[at] = old;
      changed.push({ key, action: 'restored' });
    } else continue;   // a new table that also holds other keys was not written by the trust persist alone: leave it
    out = lines.join('\n');
  }
  return { text: out, changed };
}

/** After Codex exits: reverse the snapshot's entries in place; never fails the launch. */
export function restoreTrust(snapshot, { attempts = 3 } = {}) {
  for (let i = 0; i < attempts; i++) {
    const text = read(snapshot.file);
    if (text === null) return { changed: [] };
    const { text: next, changed } = restoreText(text, snapshot.entries);
    if (!changed.length) return { changed };
    if (sha(read(snapshot.file) ?? '') !== sha(text)) continue;   // another writer moved on: recompute from its bytes
    try { writeAtomic(snapshot.file, next); } catch (error) { return { changed: [], error: error.message }; }
    return { changed };
  }
  return { changed: [], error: 'config kept changing; trust entry left as Codex wrote it' };
}
