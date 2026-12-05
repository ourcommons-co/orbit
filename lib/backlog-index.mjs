// Disposable derived state. One owner publishes complete generations; files and Git remain authority.
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { setImmediate as yieldTurn } from 'node:timers/promises';
import { promisify } from 'node:util';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { shq } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { PARSER_VERSION, TASK_FILE, parseTask, rowOf, projectRows } from './backlog-source.mjs';
const execFileAsync = promisify(execFile);
export const SCHEMA_VERSION = 1;
// The stored tables' own version: 2 stores a source's rows as [file, archived] pairs, rebuilt from its parsed records.
const STORE_VERSION = 2;
export const identity = s => `${s.dev}:${s.ino}:${s.size}:${s.mtimeMs}:${s.ctimeMs}`;
export const hash = text => createHash('sha256').update(text).digest('hex');
// A deadline's next step. What was parsed outlives a failed reconcile only in a process that stays: the observer, which owns the database.
const rerun = db => db ? 'run it again: the observer kept what it parsed' : 'run it again';
const gone = path => lstat(path).then(() => false, e => e.code === 'ENOENT');
async function verifyWorktreeFolder({ path, locked }) {
  if (!await gone(path)) return;
  const arg = /^[A-Za-z0-9_./-]+$/.test(path) ? path : shq(path);
  const unlock = locked ? `\`git worktree unlock ${arg}\`, then ` : '';
  throw new Error(`worktree ${path} is registered but its folder is gone: run ${unlock}\`git worktree prune\` in the main checkout`);
}
// Why a fresh read is refused, on one line: each source that is not fresh with the errors it recorded, and each path
// the observer cannot watch. Bounded for a large repository: the first three of each, a source's first two errors.
export function staleReason({ sources = [], watchErrors = {} }) {
  const flat = s => String(s).replace(/\s+/g, ' ').trim();
  const first = (list, n) => list.length > n ? [...list.slice(0, n), `and ${list.length - n} more`] : list;
  const stale = sources.filter(s => s.state !== 'fresh').map(s => `${s.worktree ? `worktree ${s.worktree}` : 'base'} is ${s.state}${s.errors?.length ? ` (${first(s.errors.map(flat), 2).join('; ')})` : ''}`);
  const unwatched = Object.entries(watchErrors).map(([path, error]) => `${path} (${flat(error)})`);
  const why = [
    stale.length && `${first(stale, 3).join('; ')}: correct what each names, then run it again`,
    unwatched.length && `the observer cannot watch ${first(unwatched, 3).join('; ')}: it tries each watch again on its next read, so run it again`,
  ].filter(Boolean).join('; ');
  return `fresh backlog state unavailable${why && `: ${why}`}`;
}
// Rows of one parsed record, file and CLI are the same row. Only rows that differ there are serialised to compare
// them: serialising every row of every worktree held the event loop for seconds (T-MW22UH220H30).
const sameRow = (a, aKey, b, bKey) => !!a && !!b && (aKey !== undefined && aKey === bKey && a.file === b.file && a.archived === b.archived
  && a.close_with === b.close_with && a.mark_with === b.mark_with || JSON.stringify(a) === JSON.stringify(b));
export async function boundedMap(items, limit, fn) {
  const result = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) { const i = next++; if (i >= items.length) return; result[i] = await fn(items[i], i); }
  }));
  return result;
}
export async function git(common, args, { input, timeout = 5000 } = {}) {
  // No worktree cwd: infrastructure must never appear to own a worktree.
  const child = execFileAsync('git', ['--git-dir', common, ...args], { cwd: '/', encoding: 'utf8', timeout, maxBuffer: 128 << 20 });
  if (input !== undefined) child.child.stdin.end(input);
  return (await child).stdout;
}
export async function repositoryIdentity(repo) {
  try { if ((await lstat(join(repo, '.git'))).isDirectory()) return await realpath(join(repo, '.git')); } catch { /* subdirectory or linked worktree: ask Git */ }
  const { stdout } = await execFileAsync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: repo, encoding: 'utf8', timeout: 5000 });
  return realpath(stdout.trim());
}
export function worktreeRecords(text) {
  return text.split('\0\0').filter(Boolean).map(block => {
    const fields = Object.fromEntries(block.split('\0').filter(Boolean).map(line => { const i = line.indexOf(' '); return i < 0 ? [line, true] : [line.slice(0, i), line.slice(i + 1)]; }));
    return { path: fields.worktree, head: fields.HEAD, branch: String(fields.branch ?? '').replace(/^refs\/heads\//, ''), locked: Object.hasOwn(fields, 'locked') };
  }).filter(w => w.path && w.head);
}
/** A checkout's own Git directory and its repository's common one, read from its files; null when `path` is no checkout. */
function gitDirs(path) {
  try {
    let own = join(path, '.git');
    if (!lstatSync(own).isDirectory()) {
      const link = /^gitdir: ([^\r\n]+)\s*$/.exec(readFileSync(own, 'utf8'));
      if (!link) return null;
      own = resolve(path, link[1]);
    }
    let common = own;
    try { common = resolve(own, readFileSync(join(own, 'commondir'), 'utf8').trim()); } catch { /* the main checkout: its own directory is the common one */ }
    return { own, common: realpathSync(common) };
  } catch { return null; }
}
// Rebase HEAD can contain none of the topic's commits. Keep its original identity separately
// from the published (still detached) branch, including when reloading an association cache.
function rebaseState(path) {
  const dirs = gitDirs(path);
  if (!dirs) return null;
  for (const backend of ['rebase-merge', 'rebase-apply']) {
    const folder = join(dirs.own, backend);
    let name;
    try { name = readFileSync(join(folder, 'head-name'), 'utf8').trim(); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; } // git am has no head-name
    const head = readFileSync(join(folder, 'orig-head'), 'utf8').trim();
    if (!head) throw new Error(`empty rebase original tip in ${folder}`);
    return { branch: name.startsWith('refs/heads/') ? name.slice(11) : '', head };
  }
  return null;
}
// Which of a worktree's unmerged commits give it task ids (BF-MWYBSBJVBYLC). Raise it when that rule changes: a list
// stored with a snapshot is reloaded only under the same version, so one computed by an older rule is read again.
const ASSOCIATION_RULE = 2;
const associationKey = (common, wt, base, dir) => JSON.stringify([ASSOCIATION_RULE, dir ?? null, common, wt.head, base, wt.branch, wt.path, wt.rebase?.branch ?? '', wt.rebase?.head ?? '']);
const idsIn = text => [...text.matchAll(/\b(?:AR|DB|BF|NF|EN|CH|DO|RS|T)-[0-9A-Z]{12}\b/gi)].map(m => m[0].toUpperCase());
// The one `git log` an association reads per tip: each commit's message and the files it changes, NUL-separated.
const CLAIM_LOG = ['log', '-z', '--no-renames', '--name-only', '--format=%x00%s%n%b'];
/** The task ids the commits in `log` (CLAIM_LOG's output) claim, newest first. A commit that changes at least one file,
 * and only task files (`<dir>/<type>-<id>.md` or `<dir>/archive/...`), claims the ids its message names whose files it
 * changes: a mention of another task is not work on it. Every other commit (one that changes any other file, an empty
 * commit, a merge commit, for which Git lists no files) claims every id its message names, as does any commit when the
 * backlog folder is unknown. _wt_tasks in ops/agents.zsh applies the same rule. */
export function commitClaims(log, dir) {
  const tokens = log.split('\0'), claims = [];
  const isTask = file => !!dir && TASK_FILE.test(basename(file)) && [dir, `${dir}/archive`].includes(dirname(file));
  // -z output: per commit, an empty token (the format's leading NUL), the message, then each changed file.
  for (let i = 0; i < tokens.length;) {
    if (tokens[i] !== '' || i + 1 >= tokens.length) { i++; continue; }
    const message = tokens[i + 1], files = [];
    for (i += 2; i < tokens.length && tokens[i] !== ''; i++) files.push(files.length ? tokens[i] : tokens[i].replace(/^\n/, ''));
    const named = idsIn(message);
    claims.push(...(files.length && files.every(isTask) ? files.map(file => basename(file, '.md').toUpperCase()).filter(id => named.includes(id)) : named));
  }
  return claims;
}
const ancestryKey = (common, head, base) => JSON.stringify([common, head, base]);
/** Every local and origin branch as Git's files hold them: packed-refs whole, then each loose ref with what it holds. */
function refFiles(common) {
  const parts = [];
  try { parts.push(readFileSync(join(common, 'packed-refs'), 'utf8')); } catch { parts.push(''); }
  const walk = (dir) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries.sort((x, y) => x.name < y.name ? -1 : 1)) {
      const path = join(dir, e.name);
      if (e.isDirectory()) walk(path);
      else try { parts.push(`${path} ${readFileSync(path, 'utf8').trim()}`); } catch { parts.push(`${path} gone`); }
    }
  };
  walk(join(common, 'refs', 'heads')); walk(join(common, 'refs', 'remotes', 'origin'));
  return parts.join('\n');
}
/** What every checkout of a repository is at: `head(worktree)`, what that worktree has checked out, and `refs`, one
 * text of every local and origin branch. `refs` is null when Git cannot say, so a caller that keeps answers by it
 * keeps none. Read from Git's own files, with no process start: the Ops menu asks on every rebuild, inside its start
 * budget (tests/ops-ui.test.mjs). There `head` is the HEAD file's text, a branch name that `refs` resolves or a
 * commit. A repository whose refs are not files (reftable) is asked through Git instead. */
export async function checkoutState(repo) {
  const main = gitDirs(repo);
  if (main && !existsSync(join(main.common, 'reftable'))) {
    return { refs: refFiles(main.common), head(worktree) {
      const dirs = gitDirs(worktree);
      if (dirs?.common !== main.common) return undefined;
      try { return readFileSync(join(dirs.own, 'HEAD'), 'utf8').trim(); } catch { return undefined; }
    } };
  }
  try {
    const common = await repositoryIdentity(repo);
    const [refs, listed] = await Promise.all([
      git(common, ['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads', 'refs/remotes/origin']),
      git(common, ['worktree', 'list', '--porcelain', '-z']),
    ]);
    const heads = new Map(worktreeRecords(listed).map(w => [w.path, w.head]));
    return { refs, head: worktree => heads.get(worktree) };
  } catch { return { refs: null, head: () => undefined }; }
}
export class BacklogIndex {
  constructor(db, { now = Date.now } = {}) {
    this.db = db; this.now = now; this.stats = { reads: 0, bytes: 0, parses: 0, gitProcesses: 0, reconciliations: 0 };
    this.sources = new Map(); this.parsed = new Map(); this.snapshots = new Map(); this.blobs = new Map(); this.associations = new Map(); this.storedParsed = new Set();
    this.associationDirs = new Map(); // repository → the backlog folder its stored association lists were computed with
    this.mergeBaseTasks = new Map();
    // Verification clocks are not content. A restart still verifies and publishes its first complete generation.
    this.snapshotDigests = new Map(); this.sourceDigests = new Map();
    if (db) {
      const version = db.prepare('PRAGMA user_version').get().user_version;
      if (version !== STORE_VERSION) db.exec('DROP TABLE IF EXISTS sources; DROP TABLE IF EXISTS parsed; DROP TABLE IF EXISTS snapshots;'); // safety-allow: SQLite statements, not a shell command
      db.exec( // safety-allow: SQLite statements, not a shell command
        `PRAGMA journal_mode=DELETE; PRAGMA user_version=${STORE_VERSION};
        CREATE TABLE IF NOT EXISTS sources (id TEXT PRIMARY KEY, repo TEXT NOT NULL, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS parsed (hash TEXT PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS snapshots (repo TEXT PRIMARY KEY, body TEXT NOT NULL);`);
      // Node 22 truncates SQLite TEXT results at NUL. JSON escapes the source ID's separator,
      // so restore the full key from the body, including for databases written before this fix.
      for (const r of db.prepare('SELECT * FROM parsed').all()) { this.parsed.set(r.hash, JSON.parse(r.body)); this.storedParsed.add(r.hash); }
      for (const r of db.prepare('SELECT body FROM sources').all()) {
        const { cli, ...source } = JSON.parse(r.body);
        const rows = source.rows.map(([file, archived]) => {
          const parsed = this.parsed.get(source.entries[file]?.key);
          return parsed && { ...rowOf(parsed.fm, parsed.body, file, cli), archived };
        });
        // A source with a row whose parsed record is gone is not loaded: the next reconcile reads it from its files.
        if (rows.every(Boolean)) this.sources.set(source.id, { ...source, rows });
      }
      for (const r of db.prepare('SELECT * FROM snapshots').all()) {
        let value = JSON.parse(r.body);
        // New snapshots reference the source rows already stored in this transaction. Older full snapshots still
        // load as before; no schema migration or compaction of the user's database is needed.
        if (value.rowReferences) {
          const { rowReferences: _, ...metadata } = value;
          const landed = this.sources.get(`${r.repo}\0base`)?.rows;
          const observations = value.observations.map(({ row: [source, file], ...o }) => ({ ...o,
            row: this.sources.get(source)?.rows.find(r => r.file === file) }));
          if (!landed || observations.some(o => !o.row)) continue; // missing parsed records: reconcile rebuilds it
          value = { ...metadata, landed, observations, ledger: projectRows(landed) };
          if (value.sources.find(s => !s.worktree)?.state !== 'fresh') value.ledger.actionable = [];
        }
        // A list stored under an older association rule, or before rules were stored, is computed again.
        const { associationRule: rule, ...current } = value;
        this.snapshots.set(r.repo, current);
        if (rule?.version !== ASSOCIATION_RULE) continue;
        this.associationDirs.set(r.repo, rule.dir);
        for (const wt of current.worktrees ?? []) this.associations.set(associationKey(r.repo, wt, current.observedBaseSha, rule.dir), wt.tasks ?? []);
      }
    }
  }
  async command(common, args, options) { this.stats.gitProcesses++; return git(common, args, options); }
  parse(text) {
    const key = `${PARSER_VERSION}:${hash(text)}`;
    if (!this.parsed.has(key)) { this.stats.parses++; this.parsed.set(key, parseTask(text)); }
    const parsed = this.parsed.get(key);
    if (!parsed.fm?.id || parsed.error) throw new Error(parsed.error ?? 'task has no id');
    if (!/^[A-Z]{1,3}-[0-9A-Z]{12}$/.test(parsed.fm.id) || typeof parsed.fm.title !== 'string' || !parsed.fm.title.trim()) throw new Error('task id or title is invalid');
    if (!['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DEFERRED', 'DONE', 'WONTFIX'].includes(parsed.fm.status)) throw new Error('invalid task status');
    if (parsed.fm.depends_on !== undefined && !Array.isArray(parsed.fm.depends_on)) throw new Error('depends_on must be a list');
    return { key, parsed };
  }
  async indexedFiles(worktree, dir, deadline) {
    // Ask Git to compare its stat cache to this checkout, including racily clean entries. A tracked
    // record (H) followed by a modification (C), a conflict or a skip/assume flag is no proof.
    // Filters can change bytes without changing size. Never reuse a blob for such paths.
    const pathspec = `:(top,literal,attr:!filter !ident !working-tree-encoding)${dir}`;
    let listing;
    try {
      listing = await this.command(join(worktree, '.git'), [`--work-tree=${worktree}`,
        '-c', 'core.fsmonitor=false', '-c', 'core.trustctime=true', '-c', 'core.checkStat=default',
        '-c', 'core.symlinks=true', 'ls-files', '--stage', '--modified', '-v', '--debug', '-z', '--', pathspec],
      { timeout: Math.max(1, deadline - this.now()) });
    } catch { return new Map(); } // An unreadable worktree index leaves every file on the normal read path.
    const files = new Map();
    // --debug supplies the indexed working size (line-ending conversion can change it) and the
    // stat identity to check again at verification. An unfamiliar format invalidates the whole hint.
    const record = /([A-Za-z]) (\d{6}) ([0-9a-f]+) ([0-3])\t([^\0]+)\0  ctime: (\d+:\d+)\n  mtime: (\d+:\d+)\n  dev: (\d+)\tino: (\d+)\n  uid: \d+\tgid: \d+\n  size: (\d+)\tflags: ([0-9a-f]+)\n/y;
    while (record.lastIndex < listing.length) {
      const match = record.exec(listing); // safety-allow: match a Git index record with a regular expression
      if (!match) return new Map();
      const [, tag, mode, oid, stage, file, ctime, mtime, dev, ino, size, flags] = match;
      if (tag === 'H' && stage === '0' && flags === '0' && (mode === '100644' || mode === '100755')) {
        files.set(file, { oid, size: Number(size), stamp: `git:${oid}:${dev}:${ino}:${size}:${mtime}:${ctime}` });
      } else files.delete(file);
    }
    return files;
  }
  async fileSource(common, wt, config, deadline, base, fileLimit = 8) {
    const id = `${common}\0${wt.path}`, prior = this.sources.get(id);
    const priorRows = new Map((prior?.rows ?? []).map(r => [r.file, r]));
    const entries = {}, rows = [], errors = [], directories = {};
    const dir = containedPath(wt.path, config.dir);
    if (!dir.startsWith(`${wt.path}/`)) throw new Error('backlog.dir must be inside its worktree');
    const indexed = base?.state === 'fresh' ? await this.indexedFiles(wt.path, config.dir, deadline) : new Map();
    for (const sub of ['', 'archive']) {
      const folder = join(dir, sub);
      let names;
      try { directories[folder] = identity(await lstat(folder)); names = await readdir(folder); }
      catch (e) {
        if (e.code === 'ENOENT' && (sub || !prior?.rows?.length)) continue;
        errors.push(`${folder}: ${e.message}`);
        // Preserve this directory's last-good records even when the other directory remains readable.
        for (const row of prior?.rows ?? []) if (dirname(join(wt.path, row.file)) === folder) {
          rows.push(row); entries[row.file] = { ...prior.entries[row.file], error: e.message };
        }
        continue;
      }
      const files = names.filter(n => TASK_FILE.test(n)).sort();
      await boundedMap(files, fileLimit, async name => {
        const file = join(folder, name), rel = relative(wt.path, file), old = prior?.entries?.[rel];
        try {
          if (this.now() > deadline) throw new Error(`index deadline exceeded: reading the task files took too long; ${rerun(this.db)}`);
          const cached = indexed.get(rel), landed = base?.entries?.[rel];
          let stamp, key, parsed;
          if (cached && cached.oid === landed?.identity && cached.size === landed.size) {
            stamp = cached.stamp;
            key = landed.key;
            parsed = this.parsed.get(key);
          } else {
            const before = await lstat(file);
            stamp = identity(before);
            if (!before.isFile() || before.isSymbolicLink()) throw new Error('task is not a regular file');
            key = old?.key; parsed = key && this.parsed.get(key);
            if (stamp !== old?.identity || !parsed || old?.error) {
              const text = await readFile(file, 'utf8'); this.stats.reads++; this.stats.bytes += Buffer.byteLength(text);
              if (identity(await lstat(file)) !== stamp) throw new Error('task changed while reading');
              ({ key, parsed } = this.parse(text));
            }
          }
          if (String(parsed.fm.id) !== basename(file, '.md').toUpperCase()) throw new Error('task id does not match its filename');
          // Most reconciles verify stamps only. Keep their immutable rows too, rather than allocating every
          // task's fields and criterion/dependency arrays again in every worktree on each watcher event.
          const previous = priorRows.get(rel);
          const row = old?.key === key && previous?.archived === !!sub
            && previous.close_with === (config.cli ? `${config.cli} done ${parsed.fm.id}` : null)
            ? previous : { ...rowOf(parsed.fm, parsed.body, rel, config.cli), archived: !!sub };
          entries[rel] = { identity: stamp, key, changedAt: key === old?.key ? old.changedAt : this.now(), verifiedAt: this.now() };
          rows.push(row);
        } catch (e) {
          errors.push(`${rel}: ${e.message}`);
          if (old) { entries[rel] = { ...old, error: e.message }; const row = priorRows.get(rel); if (row) rows.push(row); }
        }
      });
    }
    rows.sort((a, b) => a.file.localeCompare(b.file));
    if (new Set(rows.map(r => r.id)).size !== rows.length) errors.push('duplicate task id');
    // A directory failure cannot erase its previous records or manufacture a healthy empty source.
    if (errors.length && !rows.length && prior) { rows.push(...prior.rows); Object.assign(entries, prior.entries); }
    return { id, repo: common, worktree: wt.path, head: wt.head, branch: wt.branch, entries, directories, rows,
      state: errors.length ? (prior ? 'stale' : 'unavailable') : 'fresh', errors,
      changedAt: prior && rows.length === prior.rows.length && rows.every((row, i) => sameRow(row, entries[row.file]?.key, prior.rows[i], prior.entries[prior.rows[i].file]?.key)) ? prior.changedAt : this.now(),
      verifiedAt: errors.length ? prior?.verifiedAt ?? null : this.now() };
  }
  async taskTree(common, sha, dir, options) {
    const tree = await this.command(common, ['ls-tree', '-rz', sha, '--', dir], options);
    return tree.split('\0').filter(Boolean).map(line => {
      const [meta, file] = line.split('\t'); return { file, oid: meta.split(' ')[2], mode: meta.split(' ')[0] };
    }).filter(f => TASK_FILE.test(basename(f.file)) && [dir, `${dir}/archive`].includes(dirname(f.file)));
  }
  async baseSource(common, base, config, deadline) {
    const sha = (await this.command(common, ['rev-parse', '--verify', `${base}^{commit}`])).trim();
    const id = `${common}\0base`, old = this.sources.get(id);
    if (old?.head === sha && old.config === JSON.stringify(config)) return { ...old, verifiedAt: this.now(), state: 'fresh', errors: [] };
    const files = await this.taskTree(common, sha, config.dir);
    const missing = [...new Set(files.filter(f => !this.blobs.has(f.oid)).map(f => f.oid))];
    if (missing.length) {
      const batch = await this.command(common, ['cat-file', '--batch'], { input: missing.join('\n') + '\n', timeout: Math.max(1, deadline - this.now()) });
      const bytes = Buffer.from(batch); let offset = 0;
      for (const [i, oid] of missing.entries()) {
        if (i && i % 32 === 0) await yieldTurn();
        const end = bytes.indexOf(10, offset), header = bytes.subarray(offset, end).toString().split(' '), size = Number(header[2]);
        if (header[1] !== 'blob' || !Number.isFinite(size)) throw new Error('invalid Git blob');
        const text = bytes.subarray(end + 1, end + 1 + size).toString(); offset = end + 2 + size;
        this.stats.bytes += size;
        this.blobs.set(oid, { key: this.parse(text).key, size });
      }
    }
    const entries = {}, rows = [];
    for (const [i, f] of files.entries()) {
      if (i && i % 32 === 0) await yieldTurn();
      if (f.mode !== '100644' && f.mode !== '100755') throw new Error('base task is not a regular file');
      const { key, size } = this.blobs.get(f.oid), parsed = this.parsed.get(key);
      if (String(parsed.fm.id) !== basename(f.file, '.md').toUpperCase()) throw new Error('base task id does not match its filename');
      entries[f.file] = { key, size, identity: f.oid, changedAt: old?.entries[f.file]?.key === key ? old.entries[f.file].changedAt : this.now(), verifiedAt: this.now() };
      rows.push({ ...rowOf(parsed.fm, parsed.body, f.file, config.cli), archived: dirname(f.file).endsWith('/archive') });
    }
    if (new Set(rows.map(r => r.id)).size !== rows.length) throw new Error('duplicate task id in base');
    return { id, repo: common, head: sha, base, entries, rows, config: JSON.stringify(config), state: 'fresh', errors: [], changedAt: this.now(), verifiedAt: this.now() };
  }
  async tasksAtMergeBase(common, source, base, dir, landedById, deadline) {
    if (source.head === base) return landedById;
    const key = ancestryKey(common, source.head, base), cached = this.mergeBaseTasks.get(key);
    if (cached?.dir === dir) return cached.ids;
    const remaining = () => {
      const timeout = deadline - this.now();
      if (timeout <= 0) throw new Error(`index deadline exceeded: checking task history took too long; ${rerun(this.db)}`);
      return { timeout };
    };
    let ancestor;
    try {
      ancestor = (await this.command(common, ['merge-base', source.head, base], remaining())).trim();
    } catch (e) {
      // Exit 1 means the histories have no visible common ancestor (including in a shallow clone).
      if (e.code === 1) return new Set();
      throw e;
    }
    let ids;
    if (ancestor === base) ids = new Set(landedById.keys());
    else {
      const files = await this.taskTree(common, ancestor, dir, remaining());
      ids = new Set(files.filter(f => f.mode === '100644' || f.mode === '100755').map(f => basename(f.file, '.md').toUpperCase()));
    }
    this.mergeBaseTasks.set(key, { dir, ids });
    return ids;
  }
  /** A worktree's task ids: those in its branch, folder and rebased branch names, and those its unmerged commits
   * (the rebase's original ones too) claim by commitClaims' rule with the backlog folder `dir`. */
  async associate(common, wt, base, options, dir) {
    try {
      wt.rebase = rebaseState(wt.path);
      const key = associationKey(common, wt, base, dir);
      if (!this.associations.has(key)) {
        const claims = async tip => base ? commitClaims(await this.command(common, [...CLAIM_LOG, `${base}..${tip}`], options), dir) : [];
        const history = await claims(wt.head);
        const original = wt.rebase ? await claims(wt.rebase.head) : [];
        const ids = [...idsIn(`${wt.branch} ${basename(wt.path)} ${wt.rebase?.branch ?? ''}`), ...history, ...original];
        this.associations.set(key, [...new Set(ids)]);
      }
      wt.tasks = this.associations.get(key);
    } catch (e) { throw new Error(`cannot read Git state of worktree ${wt.path}: ${e.message.replace(/\s+/g, ' ').trim()}; correct the Git error, then run it again`); }
  }
  // Holds depend on Git, not on task records. Never publish this as a verified task snapshot.
  async freshAssociations({ common, base, config }, { timeout = 5000 } = {}) {
    const deadline = this.now() + timeout;
    const remaining = () => {
      const timeout = deadline - this.now();
      if (timeout <= 0) throw new Error('fresh association deadline exceeded: reading Git state took too long; run it again');
      return { timeout };
    };
    const topology = async () => {
      const text = await this.command(common, ['worktree', 'list', '--porcelain', '-z'], remaining());
      // The general parser omits incomplete records; a holds request must refuse them instead.
      for (const block of text.split('\0\0').filter(Boolean)) {
        const path = block.split('\0').find(line => line.startsWith('worktree '))?.slice(9);
        if (path && !block.split('\0').some(line => /^HEAD (?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(line))) throw new Error(`cannot read Git state of worktree ${path}: missing or invalid HEAD; repair the worktree, then run it again`);
      }
      return worktreeRecords(text);
    };
    const revision = async () => (await this.command(common, ['rev-parse', '--verify', `${base}^{commit}`], remaining())).trim();
    const worktrees = await topology(), observedBaseSha = await revision();
    await boundedMap(worktrees, 8, async wt => {
      await verifyWorktreeFolder(wt);
      try {
        const dotgit = join(wt.path, '.git'), stat = await lstat(dotgit);
        let gitdir = dotgit;
        if (stat.isFile()) {
          const link = /^gitdir: ([^\r\n]+)\s*$/.exec(await readFile(dotgit, 'utf8'));
          if (!link) throw new Error('invalid .git file');
          gitdir = resolve(wt.path, link[1]);
        } else if (!stat.isDirectory()) throw new Error('invalid .git directory');
        const head = (await this.command(gitdir, ['rev-parse', '--verify', 'HEAD^{commit}'], remaining())).trim();
        if (head !== wt.head) throw new Error('HEAD changed during fresh verification; run it again');
      } catch (e) {
        throw new Error(`cannot read Git state of worktree ${wt.path}: ${e.message.replace(/\s+/g, ' ').trim()}; repair the worktree, then run it again`);
      }
    });
    await boundedMap(worktrees, 8, wt => this.associate(common, wt, observedBaseSha, remaining(), config?.dir));
    const branches = (await this.command(common, ['for-each-ref', '--format=%(refname:short)', 'refs/heads'], remaining())).trim().split('\n').filter(Boolean);
    if (await revision() !== observedBaseSha || JSON.stringify(await topology()) !== JSON.stringify(worktrees.map(({ tasks, rebase, ...wt }) => wt))) throw new Error('Git source changed during fresh verification: the base or the worktrees changed while associations were read; run it again');
    remaining();
    return { schemaVersion: SCHEMA_VERSION, state: 'fresh', observedBaseSha, worktrees, branches };
  }
  async reconcile({ common, main, base, config }, { paths = null, timeout = 25000, verify = false } = {}) {
    const deadline = this.now() + timeout, previous = this.snapshots.get(common);
    this.stats.reconciliations++;
    const worktrees = worktreeRecords(await this.command(common, ['worktree', 'list', '--porcelain', '-z']));
    const selected = [];
    let landed;
    try { landed = await this.baseSource(common, base, config, deadline); }
    catch (e) { const old = this.sources.get(`${common}\0base`); landed = { ...old, id: `${common}\0base`, repo: common, rows: old?.rows ?? [], state: old ? 'stale' : 'unavailable', errors: [e.message], verifiedAt: old?.verifiedAt ?? null }; }
    selected.push(landed);
    // Overlap the per-checkout Git processes while keeping at most eight task-file operations in flight.
    const treeLimit = Math.min(4, worktrees.length) || 1, fileLimit = Math.floor(8 / treeLimit);
    const locals = await boundedMap(worktrees, treeLimit, async wt => {
      const prior = this.sources.get(`${common}\0${wt.path}`);
      if (paths && !paths.has(wt.path) && prior && prior.head === wt.head) return prior;
      const source = await this.fileSource(common, wt, config, deadline, landed, fileLimit);
      if (this.now() > deadline) throw new Error(`index deadline exceeded: reading the task files took too long; ${rerun(this.db)}`);
      return source;
    });
    selected.push(...locals);
    for (const wt of worktrees) await this.associate(common, wt, landed.head, undefined, config.dir);
    const landedById = new Map(landed.rows.map(r => [r.id, r]));
    const observations = selected.slice(1).flatMap(source => source.rows.filter(r => !sameRow(r, source.entries[r.file]?.key, landedById.get(r.id), landed.entries?.[r.file]?.key)).map(row => ({
      task: row.id, worktree: source.worktree, head: source.head, branch: source.branch, row,
      delivery: !landedById.has(row.id) ? 'unlanded-new' : row.status === 'DONE' && landedById.get(row.id).status !== 'DONE' ? 'completed-unlanded' : 'local-progress',
      changedAt: source.entries[row.file]?.changedAt, verifiedAt: source.entries[row.file]?.verifiedAt, state: source.state,
    })));
    for (const source of selected.slice(1)) if (source.state === 'fresh') {
      const present = new Set(source.rows.map(r => r.id));
      const missing = landed.rows.filter(r => !present.has(r.id));
      if (!missing.length) continue;
      // A missing task can have landed after the worktree branched. Only their shared history establishes a deletion.
      const inherited = await this.tasksAtMergeBase(common, source, landed.head, config.dir, landedById, deadline);
      for (const row of missing) if (inherited.has(row.id)) observations.push({ task: row.id, worktree: source.worktree, head: source.head, branch: source.branch,
        row, deleted: true, delivery: 'local-deletion', verifiedAt: source.verifiedAt, state: source.state });
    }
    if (verify) {
      // A source that recorded a failure is refused with that failure: its last-good stamps differ, which is no change during this read.
      if (landed.state !== 'fresh') throw new Error(staleReason({ sources: selected }));
      const currentBase = (await this.command(common, ['rev-parse', '--verify', `${base}^{commit}`])).trim();
      const currentTrees = worktreeRecords(await this.command(common, ['worktree', 'list', '--porcelain', '-z']));
      if (currentBase !== landed.head || JSON.stringify(currentTrees.map(w => [w.path, w.head, w.branch])) !== JSON.stringify(worktrees.map(w => [w.path, w.head, w.branch]))) throw new Error('Git source changed during fresh verification: the base or the worktrees changed while the backlog was read; run it again');
      const registered = new Map(currentTrees.map(w => [w.path, w]));
      // A path missing here: Git still lists a worktree whose folder is gone, a live worktree lost its task folder, or
      // the path went while the backlog was read. Only the last is a change a second run gets past.
      const same = async (source, path, stamp, what, failed) => {
        let current;
        try { current = identity(await lstat(path)); }
        catch (e) {
          if (e.code !== 'ENOENT') throw e;
          await verifyWorktreeFolder(registered.get(source.worktree));
          if (await gone(dirname(path))) throw new Error(`task folder ${dirname(path)} of worktree ${source.worktree} is gone: restore it, or run \`orbit backlog-state rebuild\` in the main checkout to index the worktree without it`);
        }
        if (current !== stamp) throw new Error(failed ? staleReason({ sources: selected }) : `${what} changed during fresh verification: ${path} changed while the backlog was read; run it again`);
      };
      for (const source of selected.slice(1)) {
        const folders = Object.entries(source.directories ?? {});
        if (!folders.length) await verifyWorktreeFolder(registered.get(source.worktree));
        for (const [folder, stamp] of folders) await same(source, folder, stamp, 'task directory');
      }
      await boundedMap(locals, treeLimit, async source => {
        const entries = Object.entries(source.entries ?? {});
        const indexed = entries.some(([, entry]) => entry.identity?.startsWith('git:'))
          ? await this.indexedFiles(source.worktree, config.dir, deadline) : null;
        await boundedMap(entries, fileLimit, async ([file, entry]) => {
          if (this.now() > deadline) throw new Error(`fresh verification deadline exceeded: checking the task files again took too long; ${rerun(this.db)}`);
          if (entry.identity?.startsWith('git:') && indexed.get(file)?.stamp === entry.identity) return;
          await same(source, join(source.worktree, file), entry.identity, 'task source', entry.error);
        });
      });
    }
    const branches = (await this.command(common, ['for-each-ref', '--format=%(refname:short)', 'refs/heads'])).trim().split('\n').filter(Boolean);
    // Parsed keys compare task content without stringifying its bodies again for every worktree. Keep source
    // failures and Git topology in the identity, but exclude the clocks and collector counters that tick on reads.
    const content = selected.map(s => [s.id, s.head, s.branch, s.state, s.errors,
      s.rows.map(r => [r.file, r.archived, s.entries[r.file]?.key])]);
    const digest = hash(JSON.stringify([main, base, config, worktrees, branches, content]));
    const changed = this.snapshotDigests.get(common) !== digest;
    const snapshot = { schemaVersion: SCHEMA_VERSION, repository: common, main, observedBaseSha: landed.head ?? null, base,
      generation: changed ? (previous?.generation ?? 0) + 1 : previous.generation, publishedAt: changed ? this.now() : previous.publishedAt, state: selected.every(s => s.state === 'fresh') ? 'fresh' : 'stale',
      sources: selected.map(({ entries, rows, config: _, ...s }) => s), landed: landed.rows, ledger: changed ? projectRows(landed.rows) : previous.ledger, observations, worktrees, branches,
      diagnostics: { ...this.stats }, freshness: { targetMs: 2000, reconciliationMs: 30000, remote: 'existing fetches only' } };
    if (landed.state !== 'fresh') snapshot.ledger.actionable = [];
    const sourceDigests = new Map(selected.map((s, i) => [s.id, hash(JSON.stringify([config.cli, content[i], s.directories,
      Object.entries(s.entries ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([file, e]) => [file, e.identity, e.error])]))]));
    if (this.db) {
      this.db.exec('BEGIN IMMEDIATE'); // safety-allow: SQLite statements, not a shell command
      try {
        const present = new Set(selected.map(s => s.id));
        const remove = this.db.prepare('DELETE FROM sources WHERE id = ?');
        for (const [id, source] of this.sources) if (source.repo === common && !present.has(id)) remove.run(id);
        const put = this.db.prepare('INSERT OR REPLACE INTO sources VALUES (?, ?, ?)');
        // A row is stored as its file alone: its record is in `parsed`, and whole rows made each source megabytes to write.
        for (const s of selected) if (this.sourceDigests.get(s.id) !== sourceDigests.get(s.id)) put.run(s.id, common, JSON.stringify({ ...s, rows: s.rows.map(r => [r.file, r.archived]), cli: config.cli }));
        const parsed = this.db.prepare('INSERT OR IGNORE INTO parsed VALUES (?, ?)');
        for (const [key, value] of this.parsed) if (!this.storedParsed.has(key)) parsed.run(key, JSON.stringify(value));
        // Bodies and the open ledger are derived from the source rows, whose parsed content is stored once.
        if (changed) this.db.prepare('INSERT OR REPLACE INTO snapshots VALUES (?, ?)').run(common, JSON.stringify({
          ...snapshot, rowReferences: true, landed: undefined, ledger: undefined, associationRule: { version: ASSOCIATION_RULE, dir: config.dir },
          observations: observations.map(({ row, ...o }) => ({ ...o, row: [`${common}\0${o.deleted ? 'base' : o.worktree}`, row.file] })),
        }));
        this.db.exec('COMMIT'); // safety-allow: SQLite statements, not a shell command
      } catch (e) { this.db.exec('ROLLBACK'); throw e; } // safety-allow: SQLite statements, not a shell command
    }
    this.storedParsed = new Set(this.parsed.keys());
    for (const [id, s] of this.sources) if (s.repo === common) this.sources.delete(id);
    for (const s of selected) this.sources.set(s.id, s);
    for (const [id, digest] of sourceDigests) this.sourceDigests.set(id, digest);
    this.snapshotDigests.set(common, digest);
    this.snapshots.set(common, snapshot);
    this.associationDirs.set(common, config.dir);
    return snapshot;
  }
  prune() {
    const associations = new Set([...this.snapshots].flatMap(([repo, value]) => value.worktrees.map(w => associationKey(repo, w, value.observedBaseSha, this.associationDirs.get(repo)))));
    for (const key of this.associations.keys()) if (!associations.has(key)) this.associations.delete(key);
    const ancestry = new Set([...this.snapshots].flatMap(([repo, value]) => value.worktrees.map(w => ancestryKey(repo, w.head, value.observedBaseSha))));
    for (const key of this.mergeBaseTasks.keys()) if (!ancestry.has(key)) this.mergeBaseTasks.delete(key);
    for (const id of this.sourceDigests.keys()) if (!this.sources.has(id)) this.sourceDigests.delete(id);
    const used = new Set([...this.sources.values()].flatMap(s => Object.values(s.entries ?? {}).map(e => e.key)));
    for (const key of this.parsed.keys()) if (!used.has(key)) { this.parsed.delete(key); this.storedParsed.delete(key); }
    for (const [oid, { key }] of this.blobs) if (!used.has(key)) this.blobs.delete(oid);
    if (this.db) { const remove = this.db.prepare('DELETE FROM parsed WHERE hash = ?'); for (const r of this.db.prepare('SELECT hash FROM parsed').all()) if (!used.has(r.hash)) remove.run(r.hash); }
  }
}
