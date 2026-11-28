// pack-delivery.mjs: a knowledge pack (docs/PACKS.md) in a task's worktree. Dispatch writes the task kind's pack to
// .orbit/pack.md; the plugin's hook (plugin/hooks/pack-delivery.mjs) gives a Claude session its ## Pinned section at
// every session start and, before a compaction, writes .orbit/checkpoint.md, which the post-compact session start
// injects instead, so what survives compaction comes from a file and not from the summary. Codex re-reads the pack by
// prose (the brief, the managed AGENTS block) and Mirror's one turn starts with it. Each launch records which of the
// three it got. Spec: tests/hooks-packs.test.mjs; design: docs/plans/target-architecture.md §2 and §10.
import { createHash } from 'node:crypto';
import { appendFileSync, lstatSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPlan } from './durable-plan-store.mjs';
import { readStateRecord, STATE_RECORD_FILE } from './state-record.mjs';
import { mainCheckout, topLevel } from '../plugin/lib/config.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';

export const PACK_FILE = '.orbit/pack.md';
export const CHECKPOINT_FILE = '.orbit/checkpoint.md';
export const LEDGER_FILE = 'pack-delivery.jsonl';
export const PINNED_MAX_BYTES = 1500;
const STATE_MAX_BYTES = 1500;   // with Pinned, the 3 KB a boundary may re-inject (target-architecture §2)
const FILE_MAX_BYTES = 16_000;  // a pack is under 12,000 (ops/packs.mjs); anything larger is not one
const PACKS = fileURLToPath(new URL('../packs', import.meta.url));

/** How a launch's harness gets the pack: a hook re-injects it, prose asks for it to be re-read, or the one turn starts with it. */
export const PACK_DELIVERY = Object.freeze({ claude: 'hook', codex: 'prose', mirror: 'prepend', antigravity: 'prepend' });

/** The Pinned lines of a pack, untouched: the lines between `## Pinned` and the next section, blanks dropped. */
export function pinnedLines(text) {
  const lines = String(text).split('\n');
  const from = lines.indexOf('## Pinned');
  if (from < 0) return [];
  const rest = lines.slice(from + 1);
  const to = rest.findIndex((line) => line.startsWith('## '));
  return (to < 0 ? rest : rest.slice(0, to)).filter((line) => line.trim());
}

const bytes = (text) => Buffer.byteLength(text);

/** The whole rules that fit the cap, never a cut one: Pinned is verbatim. `omitted` counts the rest (the lint keeps it 0). */
function pinnedWithin(text) {
  const lines = pinnedLines(text);
  let kept = 0, used = 0;
  while (kept < lines.length && used + bytes(lines[kept]) + 1 <= PINNED_MAX_BYTES + 1) used += bytes(lines[kept++]) + 1;
  return { pinned: lines.slice(0, kept).join('\n'), omitted: lines.length - kept };
}

/** A file's text if it is a regular file of a pack's size, null if absent; a symlink or an oversized file throws. */
function readSmall(file) {
  let stat;
  try { stat = lstatSync(file); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  if (!stat.isFile()) throw new Error(`${file} is not a regular file`);
  if (stat.size > FILE_MAX_BYTES) throw new Error(`${file} is larger than ${FILE_MAX_BYTES} bytes`);
  return readFileSync(file, 'utf8');
}

/** A worktree's file written only as a regular file under a real .orbit: a planted symlink is never followed out of it. */
function writeInWorktree(root, relative, text) {
  const dir = join(root, '.orbit'), file = join(root, relative);
  mkdirSync(dir, { recursive: true });
  if (!lstatSync(dir).isDirectory()) throw new Error(`${dir} is not a directory`);
  try { if (!lstatSync(file).isFile()) throw new Error(`${file} is not a regular file`); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  writeAtomic(file, text);
}

const pointer = (root) => `The whole pack, its guidance included, is ${join(root, PACK_FILE)}: read it when you need more than these rules.`;

/**
 * Dispatch's write: the task kind's pack to the worktree, kept out of git status (a project that does not ignore .orbit/
 * has the two files excluded locally, so the worktree still reads as untouched). Returns the pack's name, or null for a
 * task whose kind has no pack.
 */
export function writePack({ kind, worktree, packs = PACKS }) {
  if (typeof kind !== 'string' || !/^[a-z][a-z-]*$/.test(kind)) return null;
  const name = `implement-${kind}`;
  const text = readSmall(join(packs, `${name}.md`));
  if (text === null) return null;
  writeInWorktree(worktree, PACK_FILE, text);
  const git = (...args) => spawnSync('git', ['-C', worktree, ...args], { encoding: 'utf8' });
  if (git('check-ignore', '-q', PACK_FILE).status === 1) {
    const exclude = git('rev-parse', '--path-format=absolute', '--git-path', 'info/exclude').stdout.trim();
    mkdirSync(join(exclude, '..'), { recursive: true });
    appendFileSync(exclude, `\n${PACK_FILE}\n${CHECKPOINT_FILE}\n`);
  }
  return name;
}

/** The brief a Mirror turn runs: the worktree's pack, then the brief. One turn, nothing to re-read. */
export function prependPack(worktree, brief) {
  let text = null;
  try { text = readSmall(join(worktree, PACK_FILE)); } catch { /* unreadable: the brief alone */ }
  return text === null ? brief : `${text.trimEnd()}\n\n${brief}`;
}

/**
 * Append this launch's delivery to <state>/pack-delivery.jsonl, for Einstein to compare harnesses, and return its
 * pack_delivery; null, with no row, when the worktree has no pack. Telemetry never stops a launch: a failure goes to `warn`.
 */
export function recordDelivery({ state, worktree, task, harness, site, run = null, now = new Date(), warn = () => {} }) {
  const delivery = PACK_DELIVERY[harness] ?? null;
  try {
    const text = readSmall(join(worktree, PACK_FILE));
    if (text === null || !delivery) return null;
    const row = { v: 1, at: now.toISOString(), task, run, site, harness, pack: text.match(/^# (\S+)/)?.[1] ?? null,
      pack_sha: createHash('sha256').update(text).digest('hex').slice(0, 12), pack_delivery: delivery };
    mkdirSync(state, { recursive: true });
    appendFileSync(join(state, LEDGER_FILE), `${JSON.stringify(row)}\n`, { mode: 0o600 });
  } catch (e) { warn(`pack-delivery: not recorded: ${e.message}`); }
  return delivery;
}

/** <state> for a worktree: ORBIT_STATE_DIR, else its main checkout's .orbit. */
export function stateDir(worktree, env = process.env) {
  if (env.ORBIT_STATE_DIR) return env.ORBIT_STATE_DIR;
  const root = topLevel(worktree) ?? worktree;
  return join(mainCheckout(root) ?? root, '.orbit');
}

/**
 * The latest state record: this run's own final.json if it wrote one yet, else the status block of the worktree's active
 * plan (where the drain put an earlier attempt's record). { record, source } or null.
 */
function latestRecord(root, { env, home }) {
  if (env.ORBIT_STATE_DIR && env.ORBIT_DISPATCH_RUN) {
    const runDir = join(env.ORBIT_STATE_DIR, 'dispatch', env.ORBIT_DISPATCH_RUN);
    const own = readStateRecord(runDir);
    if (own.state === 'valid') return { record: own.record, source: join(runDir, STATE_RECORD_FILE) };
  }
  try {
    const { version: _version, ...status } = readPlan({ cwd: root, home }).plan.extensions?.status ?? {};
    if (Object.keys(status).length) return { record: status, source: 'the durable plan\'s status (orbit plan show)' };
  } catch { /* no active plan: no record */ }
  return null;
}

const STATE_ORDER = ['conclusion', 'next_action', 'left_undone', 'uncertainty', 'decisions', 'facts', 'ac_results', 'pr', 'changed_paths', 'numbers', 'confidence', 'run', 'attempt'];

/** One `- key: <JSON>` line a field, what the next turn needs first; JSON keeps a record's text from forging a heading. */
function renderRecord({ record, source }) {
  const keys = [...STATE_ORDER.filter((k) => Object.hasOwn(record, k)), ...Object.keys(record).filter((k) => !STATE_ORDER.includes(k))];
  let out = '', cut = false;
  for (const key of keys) {
    const line = `- ${key}: ${JSON.stringify(record[key])}\n`;
    if (bytes(out) + bytes(line) > STATE_MAX_BYTES) { cut = true; continue; }
    out += line;
  }
  return `${out}${cut ? `Longer fields left out; the whole record is ${source}.\n` : ''}`;
}

/** The checkpoint: a record of what was so before compaction, in the pack's own words. */
export function checkpointText({ packText, record, now = new Date() }) {
  return `# Orbit checkpoint\n\nWritten by the PreCompact hook at ${now.toISOString()}. A record of what was said, not verification: check git status and re-read files before editing.\n\n` +
    `## Pinned\n\n${pinnedWithin(packText).pinned}\n\n## State record\n\n${record ? renderRecord(record) : 'None written yet.\n'}`;
}

const sessionContext = (context) => ({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } });

/** The post-compact checkpoint, if PreCompact left one no older than the pack: a re-dispatch's new pack wins over an old one. */
function freshCheckpoint(root) {
  const text = readSmall(join(root, CHECKPOINT_FILE));
  if (text === null) return null;
  return lstatSync(join(root, CHECKPOINT_FILE)).mtimeMs >= lstatSync(join(root, PACK_FILE)).mtimeMs ? text : null;
}

/**
 * The hook. SessionStart: { hookSpecificOutput } with Pinned and a pointer, from the checkpoint after a compaction.
 * PreCompact: writes the checkpoint and returns null. { error } is one stderr line; a worktree without a pack gets null.
 */
export function handlePackHook(payload, { env = process.env, home = homedir(), now = new Date() } = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const { hook_event_name: event, source, cwd } = payload;
  if (!['SessionStart', 'PreCompact'].includes(event) || typeof cwd !== 'string' || !cwd) return null;
  const root = topLevel(cwd);
  if (!root) return null;
  let packText;
  try { packText = readSmall(join(root, PACK_FILE)); } catch (e) { return { error: e.message }; }
  if (packText === null) return null;
  if (event === 'PreCompact') {
    try { writeInWorktree(root, CHECKPOINT_FILE, checkpointText({ packText, record: latestRecord(root, { env, home }), now })); return null; }
    catch (e) {
      try { rmSync(join(root, CHECKPOINT_FILE), { force: true }); } catch { /* the age check still applies */ }
      return { error: `could not write the checkpoint: ${e.message}` };
    }
  }
  if (source === 'compact') {
    let checkpoint = null;
    try { checkpoint = freshCheckpoint(root); } catch { /* the pack below still holds */ }
    if (checkpoint !== null) return sessionContext(`Orbit checkpoint for this task, read from ${join(root, CHECKPOINT_FILE)}, not from the compaction summary. Its pinned rules hold as written. ${pointer(root)}\n\n${checkpoint.trimEnd()}`);
  }
  const { pinned, omitted } = pinnedWithin(packText);
  const more = omitted ? ` ${omitted} more pinned rules did not fit here: read them there.` : '';
  return sessionContext(`Orbit pack for this task: its pinned rules, word for word from the file. ${pointer(root)}${more}\n\n${pinned}`);
}
