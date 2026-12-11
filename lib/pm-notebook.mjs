// pm-notebook.mjs: lightweight external state for temporal PM sessions (<ideas>/pm/DECISIONS.md,
// idea-note status scans, and <state>/pm/last-session.json). Read paths never create files.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { homeRelative } from '../plugin/lib/config.mjs';

export const MAX_DECISIONS = 25;
export const STALE_IDEA_DAYS = 30;
const DAY_MS = 86_400_000;

export function pmNotebookPaths(ideas) {
  const dir = join(ideas, 'pm');
  return { dir, decisions: join(dir, 'DECISIONS.md'), archiveDir: join(dir, 'archive') };
}

export function lastSessionPath(main, env = process.env) {
  const stateDir = env?.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(main, '.orbit');
  return join(stateDir, 'pm', 'last-session.json');
}

/** Read the last recorded PM session checkpoint, or null if absent/unreadable. */
export function readLastSession(main, { env = process.env } = {}) {
  if (!main) return null;
  const file = lastSessionPath(main, env);
  if (!existsSync(file)) return null;
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    return {
      sha: typeof data.sha === 'string' ? data.sha : null,
      at: typeof data.at === 'string' ? data.at : null,
      provider: typeof data.provider === 'string' ? data.provider : null,
      session: typeof data.session === 'string' ? data.session : null,
    };
  } catch {
    return null;
  }
}

/** Atomically record the current PM session checkpoint for the next session's "Since last PM" delta. */
export function writeLastSession(main, record, { env = process.env } = {}) {
  if (!main) return null;
  const file = lastSessionPath(main, env);
  mkdirSync(join(file, '..'), { recursive: true });
  const payload = {
    version: 1,
    sha: record.sha ?? null,
    at: record.at ?? new Date().toISOString(),
    provider: record.provider ?? null,
    session: record.session ?? null,
  };
  writeAtomic(file, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  return file;
}

/** Parse bullet lines from <ideas>/pm/DECISIONS.md without touching disk. */
export function readDecisions(ideas, { maxLines = MAX_DECISIONS } = {}) {
  if (!ideas) return { exists: false, path: null, entries: [], total: 0 };
  const { decisions } = pmNotebookPaths(ideas);
  if (!existsSync(decisions)) return { exists: false, path: decisions, entries: [], total: 0 };
  let text = '';
  try { text = readFileSync(decisions, 'utf8'); } catch { return { exists: false, path: decisions, entries: [], total: 0 }; }
  const entries = text.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('- '));
  return {
    exists: true,
    path: decisions,
    total: entries.length,
    entries: entries.slice(-maxLines),
  };
}

/** Append one decision line and automatically archive older entries beyond MAX_DECISIONS. */
export function recordDecision(ideas, line, { now = new Date(), maxEntries = MAX_DECISIONS } = {}) {
  const { dir, decisions } = pmNotebookPaths(ideas);
  mkdirSync(dir, { recursive: true });
  const stamp = now.toISOString().slice(0, 10);
  const clean = String(line ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) throw new Error('decision text is required');
  const bullet = clean.startsWith('- ') ? clean : `- (${stamp}) ${clean}`;
  const current = readDecisions(ideas, { maxLines: Infinity }).entries;
  const next = [...current, bullet];
  return writeDecisionsCapped(ideas, next, { now, maxEntries });
}

/** Prune DECISIONS.md to at most maxEntries, archiving overflow into archive/DECISIONS-YYYY-MM.md. */
export function pruneDecisions(ideas, { now = new Date(), maxEntries = MAX_DECISIONS } = {}) {
  const current = readDecisions(ideas, { maxLines: Infinity });
  if (!current.exists || current.entries.length <= maxEntries) {
    return { pruned: 0, kept: current.entries.length, archive: null };
  }
  return writeDecisionsCapped(ideas, current.entries, { now, maxEntries });
}

function writeDecisionsCapped(ideas, entries, { now = new Date(), maxEntries = MAX_DECISIONS } = {}) {
  const { dir, decisions, archiveDir } = pmNotebookPaths(ideas);
  mkdirSync(dir, { recursive: true });
  let pruned = 0;
  let archive = null;
  let kept = entries;
  if (entries.length > maxEntries) {
    const overflow = entries.slice(0, entries.length - maxEntries);
    kept = entries.slice(-maxEntries);
    pruned = overflow.length;
    mkdirSync(archiveDir, { recursive: true });
    const ym = now.toISOString().slice(0, 7);
    archive = join(archiveDir, `DECISIONS-${ym}.md`);
    const prev = existsSync(archive) ? readFileSync(archive, 'utf8').trimEnd() : `# Archived PM decisions (${ym})`;
    writeAtomic(archive, `${prev}\n\n${overflow.join('\n')}\n`, { mode: 0o600 });
  }
  const header = '# PM Decisions & Active Threads\n\n<!-- Capped rolling digest read by temporal orbit pm sessions. Older entries archive automatically. -->\n';
  writeAtomic(decisions, `${header}\n${kept.join('\n')}\n`, { mode: 0o600 });
  return { pruned, kept: kept.length, archive, path: decisions };
}

/** Extract status/verdict from an idea note header or ## Verdict section. */
export function ideaStatus(text) {
  const explicit = text.match(/^Status:\s*(exploring|ready|minted|parked|rejected)\b/mi)?.[1]?.toLowerCase();
  if (explicit) return explicit;
  const verdict = text.match(/^## Verdict\s*\n+([^\n#]+)/m)?.[1]?.toLowerCase() ?? '';
  if (/\bminted\b/.test(verdict)) return 'minted';
  if (/\bready\b/.test(verdict)) return 'ready';
  if (/\bparked\b/.test(verdict)) return 'parked';
  if (/\brejected\b/.test(verdict)) return 'rejected';
  return 'exploring';
}

/** Scan top-level idea notes in <ideas>/ (excluding Socrates/second-opinion files) without writing anything. */
export function scanIdeaNotes(ideas, { main = null, now = Date.now(), staleDays = STALE_IDEA_DAYS, home = homedir() } = {}) {
  if (!ideas || !existsSync(ideas)) return { notes: [], active: [], stale: [] };
  let names = [];
  try { names = readdirSync(ideas); } catch { return { notes: [], active: [], stale: [] }; }
  const notes = [];
  for (const name of names) {
    if (!name.endsWith('.md') || name.includes('.socrates-') || name.includes('.second-opinion-') || name.endsWith('.changes.md')) continue;
    const file = join(ideas, name);
    try {
      const st = statSync(file);
      if (!st.isFile()) continue;
      const text = readFileSync(file, 'utf8');
      const project = text.match(/^Project:\s*(.+)$/m)?.[1]?.trim() ?? '';
      if (main && project && resolve(project) !== resolve(main)) continue;
      const title = text.match(/^# (.+)$/m)?.[1]?.trim() || basename(file, '.md').replace(/^\d{4}-\d{2}-\d{2}-/, '');
      const status = ideaStatus(text);
      const ageDays = Math.max(0, Math.floor((now - st.mtimeMs) / DAY_MS));
      notes.push({
        path: file,
        label: homeRelative(file, home),
        title,
        status,
        ageDays,
        mtimeMs: st.mtimeMs,
      });
    } catch { /* skip unreadable files */ }
  }
  notes.sort((a, b) => b.mtimeMs - a.mtimeMs || a.path.localeCompare(b.path));
  const active = notes.filter((n) => n.status === 'exploring' || n.status === 'ready');
  const stale = notes.filter((n) => n.status === 'exploring' && n.ageDays >= staleDays);
  return { notes, active, stale };
}
