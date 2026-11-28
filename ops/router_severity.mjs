// router_severity.mjs: the facts `orbit router severity <base> <head>` classifies (lib/router/severity.mjs; docs/ROUTER.md,
// "Severity tiers"), read from git objects alone: the working tree, the index, the environment and the session play no
// part, so two commits give one answer on any machine, for any model or harness.
//
// What changed is the diff from the merge base of the two commits to the head, so a base that moved on is not read as
// the head undoing it. What the change is judged by comes from the base as named: the backlog graph, so a change
// cannot lower its own tier by editing who waits on it, and the configured lists, joined with the head's, so a change
// can add a path to a list but not take one off for itself. An input that cannot be read is reported, never guessed.
import { spawnSync } from 'node:child_process';
import { OPEN, parseTask, rowOf } from '../lib/backlog-source.mjs';
import { classify, severityLists } from '../lib/router/severity.mjs';

const CONFIG_FILE = '.orbit/config.json';
const MAX_OUTPUT = 1024 * 1024 * 1024;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const lastLine = (s) => String(s ?? '').trim().split('\n').at(-1);

function git(at, args, input) {
  const r = spawnSync('git', args, { cwd: at.cwd, env: at.env, input, maxBuffer: MAX_OUTPUT });
  return { ok: !r.error && r.status === 0, out: r.stdout ?? Buffer.alloc(0), why: r.error ? r.error.message : lastLine(r.stderr) };
}

const commitOf = (at, rev) => {
  const r = git(at, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${rev}^{commit}`]);
  return r.ok ? r.out.toString().trim() : null;
};

/** The text of each named blob (an object id, or `<commit>:<path>`), null where it is absent or not a blob: one git process. */
function blobs(at, names) {
  const texts = new Map(names.map((n) => [n, null]));
  if (!names.length) return texts;
  const r = git(at, ['cat-file', '--batch'], names.map((n) => `${n}\n`).join(''));
  if (!r.ok) throw new Error(`git cat-file: ${r.why}`);
  let from = 0;
  for (const name of names) {
    const end = r.out.indexOf(10, from);
    if (end < 0) break;
    const header = r.out.subarray(from, end).toString().match(/^[0-9a-f]+ (\w+) (\d+)$/);
    from = end + 1;
    if (!header) continue;   // `<name> missing`
    const size = Number(header[2]);
    if (header[1] === 'blob') texts.set(name, r.out.subarray(from, from + size).toString('utf8'));
    from += size + 1;
  }
  return texts;
}

/** The diff as [{ status, path, from?, before, after }]: `before` and `after` are the blob ids on either side. */
function changesOf(raw) {
  const fields = raw.toString('utf8').split('\0'), out = [];
  for (let i = 0; i < fields.length; i++) {
    if (!fields[i].startsWith(':')) continue;
    const [, , before, after, status] = fields[i].slice(1).split(' ');
    const renamed = status[0] === 'R' || status[0] === 'C';
    const from = renamed ? fields[++i] : undefined, path = fields[++i];
    out.push({ status: status[0], path, ...(status[0] === 'R' ? { from } : {}), before: status[0] === 'A' || status[0] === 'C' ? null : before, after: status[0] === 'D' ? null : after });
  }
  return out;
}

const backlogDir = (config) => (typeof config?.backlog?.dir === 'string' && config.backlog.dir.trim()
  ? config.backlog.dir.trim().replace(/^\.\//, '').replace(/\/+$/, '') : null);
const isManifest = (path) => path.split('/').at(-1) === 'package.json' && !path.split('/').includes('node_modules');

/**
 * One file's task: { fm, body }, null when the text is no task file (no front matter, or no id), and `false` with
 * the reason given to `unreadable` when it has front matter that cannot be parsed.
 */
function taskOf(text, where, unreadable) {
  const source = String(text).replaceAll('\r\n', '\n');
  if (!source.startsWith('---\n')) return null;
  const { fm, body, error } = parseTask(source);
  if (!fm) { unreadable(`${where}: ${error}`); return false; }
  return fm.id === undefined || fm.id === null ? null : { fm, body };
}

/** The severity answer for the change from `base` to `head`, two revisions of the repository holding `cwd`. */
export function severity(base, head, { cwd = process.cwd(), env = process.env, tasks: named = [] } = {}) {
  const at = { cwd, env };
  if (!git(at, ['rev-parse', '--git-dir']).ok) throw new Error(`${cwd} is not inside a git repository`);
  const unknown = [], commits = { base: commitOf(at, base), head: commitOf(at, head), merge_base: null };
  const answer = (facts = {}) => {
    const { tier, ...rest } = classify({ ...facts, unknown });
    return { tier, ...commits, ...rest };
  };
  if (!commits.base) unknown.push({ code: 'base-unreadable', detail: `${base} is not a commit this repository can read` });
  if (!commits.head) unknown.push({ code: 'head-unreadable', detail: `${head} is not a commit this repository can read` });
  if (unknown.length) return answer();
  const fork = git(at, ['merge-base', commits.base, commits.head]);
  if (!fork.ok || !fork.out.toString().trim()) {
    unknown.push({ code: 'merge-base-unreadable', detail: `${base} and ${head} have no merge base this repository can read (unrelated histories, or a shallow clone)` });
    return answer();
  }
  commits.merge_base = fork.out.toString().trim();
  // -l0: no rename limit, so a machine's diff.renameLimit never turns a moved test into a deleted one.
  const diff = git(at, ['diff-tree', '-r', '-M', '-l0', '-z', commits.merge_base, commits.head]);
  if (!diff.ok) { unknown.push({ code: 'diff-unreadable', detail: `git diff-tree: ${diff.why}` }); return answer(); }
  const changes = changesOf(diff.out);

  const configNames = [`${commits.base}:${CONFIG_FILE}`, `${commits.head}:${CONFIG_FILE}`];
  const configTexts = blobs(at, configNames);
  const configs = configNames.map((name, i) => {
    const text = configTexts.get(name), where = `${CONFIG_FILE} at the ${i ? 'head' : 'base'}`;
    if (text === null) return null;
    try {
      const config = JSON.parse(text);
      if (!isObject(config)) throw new Error('not an object');
      severityLists(config);
      return config;
    } catch (e) { unknown.push({ code: 'config-unreadable', detail: `${where}: ${e.message}` }); return null; }
  });
  const lists = severityLists(...configs);

  const dirs = [...new Set(configs.map(backlogDir).filter(Boolean))];
  const inBacklog = (path) => Boolean(path) && path.endsWith('.md') && dirs.some((d) => path.startsWith(`${d}/`));
  const taskChanges = changes.filter((c) => inBacklog(c.path) || inBacklog(c.from));
  const manifestChanges = changes.filter((c) => isManifest(c.path));
  const sides = blobs(at, [...new Set([...taskChanges, ...manifestChanges].flatMap((c) => [c.before, c.after]).filter(Boolean))]);

  const changed = new Map();
  // One side of a changed task file: its task, null when that side is absent or no task file, false when unreadable.
  const side = (c, which) => {
    const id = c[which === 'base' ? 'before' : 'after'], path = which === 'base' ? c.from ?? c.path : c.path;
    if (!id) return null;
    const where = `${path} at the ${which === 'base' ? 'merge base' : 'head'}`;
    const unreadable = (detail) => unknown.push({ code: 'task-unreadable', detail });
    if (sides.get(id) === null) { unreadable(`${where}: the file cannot be read`); return false; }
    return taskOf(sides.get(id), where, unreadable);
  };
  for (const c of taskChanges) {
    const found = { base: side(c, 'base'), head: side(c, 'head') };
    if (found.base === false || found.head === false) continue;   // reported as unknown: not compared as if deleted
    for (const which of ['base', 'head']) {
      if (!found[which]) continue;
      const taskId = String(found[which].fm.id);
      changed.set(taskId, { id: taskId, base: null, head: null, ...changed.get(taskId), [which]: found[which].fm });
    }
  }

  const manifests = manifestChanges.map((c) => {
    const parsed = (id, where) => {
      if (!id) return null;
      try {
        const manifest = JSON.parse(sides.get(id) ?? '');
        if (!isObject(manifest)) throw new Error('not an object');
        return manifest;
      } catch { unknown.push({ code: 'manifest-unreadable', detail: `${where} is not valid JSON` }); return null; }
    };
    return { path: c.path, added: c.status === 'A', base: parsed(c.before, `${c.from ?? c.path} at the merge base`), head: parsed(c.after, `${c.path} at the head`) };
  });

  // The graph is read whenever the base has a backlog, whether or not this change turns out to belong to a task: an
  // unreadable graph is an unread input. The change's tasks are those whose files it changes and those named.
  const ids = [...new Set([...changed.keys(), ...named.map(String)])];
  const dir = backlogDir(configs[0]), all = new Map();
  let rows = null;
  if (dir || named.length) {
    const broken = [];
    const listed = dir ? git(at, ['ls-tree', '--full-tree', '-r', '-z', commits.base, '--', dir]) : { ok: true, out: Buffer.alloc(0) };
    if (!dir) broken.push(`${CONFIG_FILE} at the base names no backlog.dir`);
    if (!listed.ok) broken.push(`git ls-tree: ${listed.why}`);
    const files = listed.out.toString('utf8').split('\0').filter(Boolean).map((line) => {
      const [meta, path] = [line.slice(0, line.indexOf('\t')), line.slice(line.indexOf('\t') + 1)];
      return { type: meta.split(' ')[1], id: meta.split(' ')[2], path };
    }).filter((f) => f.type === 'blob' && f.path.endsWith('.md'));
    const texts = blobs(at, [...new Set(files.map((f) => f.id))]);
    for (const f of files) {
      if (texts.get(f.id) === null) { broken.push(`${f.path}: the file cannot be read`); continue; }
      const task = taskOf(texts.get(f.id), f.path, (detail) => broken.push(detail));
      if (task) all.set(String(task.fm.id), rowOf(task.fm, task.body, f.path, null));
    }
    if (broken.length) unknown.push({ code: 'backlog-unreadable', detail: `the backlog graph at the base cannot be read: ${broken.slice(0, 3).join('; ')}${broken.length > 3 ? `; and ${broken.length - 3} more` : ''}` });
    else rows = [...all.values()].filter((r) => OPEN.includes(r.status));
  }
  const list = (v) => (Array.isArray(v) ? v.map(String) : []);
  const scope = ids.flatMap((id) => {
    const task = changed.get(id);
    if (task?.head) return [{ id, depends_on: list(task.head.depends_on) }];
    if (all.has(id)) return [{ id, depends_on: all.get(id).depends_on }];
    if (task?.base) return [{ id, depends_on: list(task.base.depends_on) }];
    if (rows) unknown.push({ code: 'task-unreadable', detail: `${id} is not a task in the backlog at the base or in this change` });
    return [];
  });

  return answer({ changes: changes.map(({ status, path, from }) => ({ status, path, ...(from ? { from } : {}) })), lists, tasks: [...changed.values()], rows, scope, manifests });
}
