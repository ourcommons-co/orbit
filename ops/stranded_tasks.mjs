#!/usr/bin/env node
// stranded_tasks.mjs: backlog tasks that never landed (docs/OPS-MENU.md, NOT LANDED).
//
// Dispatch lists tasks from origin/<base>, so a task file that sits only on a branch is invisible
// to it (an Ops mint whose session never landed it, a unit branch whose PR never merged). This
// lists every <backlog dir>/t-*.md, live or archived, that exists on a local branch, in a worktree
// (committed or not) or on an origin branch but nowhere under the backlog dir on origin/<base>. A
// task that moved (archived on one side, live on the other) counts as landed: files match by name. A
// brainstorm's backlog worktree (a chore/mint-brainstorm-* branch, brainstorm.mjs) is listed for every task
// file its backlog dir changes against origin/<base>, committed or not, edits to tasks already there included;
// one with no backlog change is not listed.
// Read-only: it runs git and gh, never writes to the repository.
//
//   node stranded_tasks.mjs [--repo <dir>] [--json | --tips] [--count-file <file>]
//
// Plain text by default (the Ops NOT LANDED pane and `wt stranded`); --json for scripts; --tips for
// the viewer (a tip, a tab, then each line). --count-file also writes the number of tasks there.
// tab_status.mjs reuses mintLanding and mintPr to tell whether a mint tab's task has landed.
//
// Exit: 0 listed (even when some are stranded), 2 usage, 1 the repository could not be read.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { backlogDir, baseBranch, ensureProjectEnv, trunkRef } from './project.mjs';
import { TASK_FILE as TASK_NAME, TASK_ID } from './backlog_cli.mjs';

export const TASK_FILE = new RegExp(`(^|/)${TASK_NAME.source.slice(1)}`);   // a task file, anywhere in a path

/** run(cmd, args, cwd) -> { ok, out }: spawnSync, never throwing. */
export function run(cmd, args, cwd, timeout = 30_000) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, out: r.stdout ?? '' };
}
// --no-optional-locks: git status would otherwise refresh the index, a write to the repository it only reads
const git = (cwd, ...args) => run('git', ['--no-optional-locks', '-C', cwd, ...args], cwd);
const lines = (s) => s.split('\n').filter(Boolean);

/** The task file names (t-xxxxxxxxxxxx.md) anywhere under the backlog dir on origin/<base>; null if unreadable. */
export function landedFiles(cwd) {
  const r = git(cwd, 'ls-tree', '-r', '--name-only', trunkRef(), '--', backlogDir());
  return r.ok ? new Set(lines(r.out).filter((p) => TASK_FILE.test(p)).map((p) => basename(p))) : null;
}

/** "BF-XXXXXXXXXXXX" for <backlog dir>/.../bf-xxxxxxxxxxxx.md (any type code). */
export const taskId = (path) => basename(path, '.md').toUpperCase();

/** title and status from a task file's front matter (quoted or plain YAML scalars). */
export function taskMeta(text) {
  const field = (k) => {
    const m = text.match(new RegExp(`^${k}:[ \\t]*(.*)$`, 'm'));
    if (!m) return null;
    const v = m[1].trim();
    if (v.startsWith('"')) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
    if (v.startsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
    return v || null;
  };
  return { title: field('title'), status: field('status') };
}

/** Uncommitted new task files in a worktree (untracked or added to the index), as paths. */
function uncommitted(dir, read = git) {
  const r = read(dir, 'status', '--porcelain', '--untracked-files=all', '--', backlogDir());
  if (!r.ok) return [];
  return lines(r.out).filter((l) => /^(\?\?|A[ MD])/.test(l)).map((l) => l.slice(3)).filter((p) => TASK_FILE.test(p));
}

/**
 * The task files a worktree's backlog dir changes against origin/<base>: added, edited, moved or removed, committed
 * on its branch or not. { path -> uncommitted }.
 */
function backlogChanges(dir, read = git) {
  const out = new Map();
  for (const p of lines(read(dir, 'diff', '--no-renames', '--name-only', `${trunkRef()}...HEAD`, '--', backlogDir()).out)) out.set(p, false);
  for (const l of lines(read(dir, 'status', '--porcelain', '--untracked-files=all', '--no-renames', '--', backlogDir()).out)) out.set(l.slice(3), true);
  return new Map([...out].filter(([p]) => TASK_FILE.test(p)));
}

/**
 * A mint worktree's landing, for the tab status: null when dir is not on a chore/mint-* branch (or
 * git cannot tell); otherwise { branch, tasks }, the ids of the task files the branch or its working
 * tree adds that origin/<base> does not have. An empty tasks list means landed.
 */
export function mintLanding(dir) {
  const head = git(dir, 'symbolic-ref', '--short', '-q', 'HEAD');
  const branch = head.out.trim();
  if (!head.ok || !branch.startsWith('chore/mint-')) return null;
  const landed = landedFiles(dir);
  if (!landed) return null;
  const added = git(dir, 'diff', '--no-renames', '--name-only', '--diff-filter=A', `${trunkRef()}...HEAD`, '--', backlogDir());
  if (!added.ok) return null;
  const files = [...lines(added.out).filter((p) => TASK_FILE.test(p)), ...uncommitted(dir)];
  return { branch, tasks: [...new Set(files.filter((p) => !landed.has(basename(p))).map(taskId))].sort() };
}

/** The newest pull request for branch: { number, state } (OPEN, MERGED, CLOSED), or null for none or unknown. */
export function mintPr(dir, branch) {
  const r = run('gh', ['pr', 'list', '--head', branch, '--state', 'all', '--json', 'number,state', '--limit', '10'], dir, 15_000);
  if (!r.ok) return null;
  let prs;
  try { prs = JSON.parse(r.out); } catch { return null; }
  if (!Array.isArray(prs) || !prs.length) return null;
  return prs.find((p) => p.state === 'MERGED') ?? prs.find((p) => p.state === 'OPEN') ?? prs[0];
}

/** Open pull requests by head branch name, or null when gh cannot say. */
function openPrs(dir) {
  const r = run('gh', ['pr', 'list', '--state', 'open', '--json', 'number,headRefName', '--limit', '500'], dir, 20_000);
  if (!r.ok) return null;
  try { return new Map(JSON.parse(r.out).map((p) => [p.headRefName, p.number])); } catch { return null; }
}

/** Branch names on origin, from the server (null when it cannot be reached: fall back to tracking refs). */
function originBranches(dir) {
  const r = git(dir, 'ls-remote', '--heads', 'origin');
  return r.ok ? new Set(lines(r.out).map((l) => l.split('\t')[1]?.replace(/^refs\/heads\//, '')).filter(Boolean)) : null;
}

/** Every worktree: { dir, branch, head } (branch null when detached). */
function worktrees(repo, read = git) {
  const r = read(repo, 'worktree', 'list', '--porcelain');
  const out = [];
  let cur = null;
  for (const l of r.out.split('\n')) {
    if (l.startsWith('worktree ')) { cur = { dir: l.slice(9), branch: null, head: null }; out.push(cur); }
    else if (cur && l.startsWith('HEAD ')) cur.head = l.slice(5);
    else if (cur && l.startsWith('branch refs/heads/')) cur.branch = l.slice(18);
  }
  return out.filter((w) => existsSync(w.dir));
}

/**
 * Every stranded task in repo: [{ id, title, status, archived, path, branches: [{ branch, pushed,
 * pr, local, worktree, uncommitted }] }], plus what could not be checked ({ prs, origin }).
 * strict makes failed mandatory Git reads unavailable to summary callers instead of best-effort empty.
 */
export function scanStranded(repo, { strict = false } = {}) {
  const read = (cwd, ...args) => {
    const result = git(cwd, ...args);
    if (strict && !result.ok) throw new Error(`cannot read git ${args[0]} in ${cwd}`);
    return result;
  };
  if (!backlogDir()) return { tasks: [], checked: { origin: true, prs: true } };   // a project with no backlog
  const landed = landedFiles(repo);
  if (!landed) throw new Error(`cannot read ${trunkRef()} in ${repo} (fetch it first)`);
  const origin = originBranches(repo);
  const wts = worktrees(repo, read);
  const wtOf = new Map(wts.filter((w) => w.branch).map((w) => [w.branch, w.dir]));
  const detached = wts.filter((w) => !w.branch && w.head).map((w) => w.head);
  const found = new Map();   // id -> { path, text, branches: Map(branch -> entry) }
  const note = (path, branch, entry, text) => {
    const id = taskId(path);
    const t = found.get(id) ?? found.set(id, { path, text, branches: new Map() }).get(id);
    const prev = t.branches.get(branch);
    t.branches.set(branch, {
      pushed: Boolean(entry.pushed || prev?.pushed), local: Boolean(entry.local || prev?.local),
      worktree: entry.worktree ?? prev?.worktree ?? null, uncommitted: Boolean(entry.uncommitted || prev?.uncommitted),
    });
  };

  // 1. Commits on any local or origin branch (or a detached worktree) that origin/<base> lacks and
  //    that add a task file it has nowhere: then the refs that still carry that file at their tip.
  const log = read(repo, 'log', '--branches', '--remotes=origin', ...detached, '--not', trunkRef(),
    '--no-renames', '--diff-filter=A', '--name-only', '--format=@%H', '--', backlogDir());
  const byCommit = new Map();
  let commit = null;
  for (const l of lines(log.out)) {
    if (l.startsWith('@')) { commit = l.slice(1); continue; }
    if (TASK_FILE.test(l) && !landed.has(basename(l))) byCommit.set(commit, [...(byCommit.get(commit) ?? []), l]);
  }
  const refPaths = new Map();   // ref (or a detached worktree's HEAD) -> Set(path)
  for (const [c, paths] of byCommit) {
    const refs = lines(read(repo, 'for-each-ref', '--contains', c, '--format=%(refname)', 'refs/heads', 'refs/remotes/origin').out)
      .filter((r) => r !== 'refs/remotes/origin/HEAD' && r !== `refs/remotes/${trunkRef()}`);
    refs.push(...detached.filter((h) => git(repo, 'merge-base', '--is-ancestor', c, h).ok));
    for (const r of refs) for (const p of paths) (refPaths.get(r) ?? refPaths.set(r, new Set()).get(r)).add(p);
  }
  for (const [ref, paths] of refPaths) {
    const remote = ref.startsWith('refs/remotes/origin/');
    const branch = ref.startsWith('refs/') ? ref.replace(/^refs\/(heads|remotes\/origin)\//, '') : `(detached ${ref.slice(0, 7)})`;
    if (remote && origin && !origin.has(branch)) continue;   // a stale tracking ref: gone from origin
    const tip = new Set(lines(read(repo, 'ls-tree', '-r', '--name-only', ref, '--', ...paths).out));
    for (const p of paths) {
      if (!tip.has(p)) continue;   // added, then removed again on this branch
      // pushed: the origin branch carries the file too (its ref lands here as well), not merely exists
      note(p, branch, { pushed: remote, local: !remote, worktree: wtOf.get(branch) ?? wts.find((w) => w.head === ref)?.dir ?? null },
        () => read(repo, 'show', `${ref}:${p}`).out);
    }
  }

  // 2. New task files a worktree has not committed yet (a mint whose session ended before its commit).
  for (const w of wts) {
    for (const p of uncommitted(w.dir, read)) {
      if (landed.has(basename(p))) continue;
      const branch = w.branch ?? `(detached ${w.head?.slice(0, 7)})`;
      note(p, branch, { pushed: false, local: true, worktree: w.dir, uncommitted: true },
        () => { try { return readFileSync(join(w.dir, p), 'utf8'); } catch (error) { if (strict) throw error; return ''; } });
    }
  }

  // 3. A brainstorm's backlog worktree: every task it adds or edits, even one already on origin/<base>, until the
  //    branch lands. Per task, the path that still exists there (a reopen moves an archived file out of archive/).
  for (const w of wts) {
    if (!w.branch?.startsWith('chore/mint-brainstorm-')) continue;
    const byId = new Map();
    for (const [p, open] of backlogChanges(w.dir, read)) {
      const id = taskId(p), was = byId.get(id);
      const here = existsSync(join(w.dir, p));
      if (!was || (here && !was.here)) byId.set(id, { p, here, open: open || Boolean(was?.open) });
      else if (open) was.open = true;
    }
    if (!byId.size) continue;
    const pushed = Boolean(origin?.has(w.branch)) && git(repo, 'merge-base', '--is-ancestor', w.head, `refs/remotes/origin/${w.branch}`).ok;
    for (const { p, here, open } of byId.values()) {
      note(p, w.branch, { pushed: pushed && !open, local: true, worktree: w.dir, uncommitted: open },
        () => (here ? readFileSync(join(w.dir, p), 'utf8') : read(repo, 'show', `${trunkRef()}:${p}`).out));
    }
  }

  const prs = found.size ? openPrs(repo) : new Map();
  const tasks = [...found].map(([id, t]) => {
    const text = typeof t.text === 'function' ? t.text() : t.text;
    const branches = [...t.branches].map(([branch, e]) => ({
      branch, pushed: Boolean(e.pushed), pr: prs?.get(branch) ?? null, local: Boolean(e.local),
      worktree: e.worktree ?? null, uncommitted: Boolean(e.uncommitted),
    })).sort((a, b) => (b.pr ? 1 : 0) - (a.pr ? 1 : 0) || Number(b.pushed) - Number(a.pushed) || a.branch.localeCompare(b.branch));
    return { id, ...taskMeta(text), archived: t.path.includes('/archive/'), path: t.path, branches };
  }).sort((a, b) => a.branches[0].branch.localeCompare(b.branches[0].branch) || a.id.localeCompare(b.id));
  return { tasks, checked: { prs: prs !== null, origin: origin !== null } };
}

/** Where a branch stands, in a few words. */
export function branchState(b) {
  if (b.uncommitted) return `not committed${b.worktree ? ` (${b.worktree.replace(process.env.HOME ?? '\0', '~')})` : ''}`;
  if (!b.pushed) return 'local only, not pushed';
  return b.pr ? `pushed · PR #${b.pr} open` : 'pushed · no PR';
}

/** The plain list: a headline, then per task its id, status and title, and each branch that carries it. */
export function renderText({ tasks, checked }) {
  const out = [];
  if (!tasks.length) {
    out.push(`No stranded tasks: every task file on a branch or in a worktree is on ${trunkRef()}.`);
  } else {
    out.push(`${tasks.length} task${tasks.length === 1 ? '' : 's'} not landed: on a branch but not on ${trunkRef()}, so dispatch cannot see ${tasks.length === 1 ? 'it' : 'them'}.`);
    for (const t of tasks) {
      out.push('', `${t.id}  ${(t.status ?? '?').padEnd(11)} ${t.title ?? '(no title)'}${t.archived ? '  [archived]' : ''}`);
      for (const b of t.branches) out.push(`    ${b.branch}  ${branchState(b)}`);
    }
    out.push('', `Land one through a PR to ${baseBranch()} from its branch (a mint branch: push it, gh pr create --base ${baseBranch()},`);
    out.push('then land the PR the project\'s way), or delete the branch if the task is not wanted.');
  }
  if (!checked.origin) out.push('', '(origin could not be reached: "pushed" is from the local tracking refs)');
  if (tasks.length && !checked.prs) out.push('', '(gh could not list pull requests: PR numbers are missing)');
  return out.join('\n');
}

/** The viewer rows: "<tip><TAB><line>", the tip naming the task and branch the line is about. */
export function renderTips(result) {
  const text = renderText(result).split('\n');
  let tip = `Task files that exist on a branch or in a worktree but not on ${trunkRef()}.`;
  return text.map((line) => {
    const task = line.match(new RegExp(`^(${TASK_ID.source.slice(1, -1)}) `));
    const t = task && result.tasks.find((x) => x.id === task[1]);
    if (t) tip = `${t.id}: ${t.path} on ${t.branches.map((b) => `${b.branch} (${branchState(b)})`).join(', ')}`;
    return `${tip.replace(/[\t\\]/g, ' ')}\t${line}`;
  }).join('\n');
}

// Stdin and embedded callers need not have a resolvable entry file; keep symlink CLI invocation.
const isMain = (() => {
  try { return Boolean(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1]); }
  catch { return false; }
})();
if (isMain) {
  let v;
  try {
    ({ values: v } = parseArgs({ options: { repo: { type: 'string' }, json: { type: 'boolean' }, tips: { type: 'boolean' }, 'count-file': { type: 'string' } } }));
  } catch (e) {
    process.stderr.write(`stranded_tasks: ${e.message}\nusage: stranded_tasks.mjs [--repo <dir>] [--json | --tips] [--count-file <file>]\n`);
    process.exit(2);
  }
  const repo = v.repo ?? process.env.ORBIT_MAIN ?? process.cwd();
  ensureProjectEnv(repo);
  let result;
  try { result = scanStranded(repo); } catch (e) {
    process.stderr.write(`stranded_tasks: ${e.message}\n`);
    process.exit(1);
  }
  if (v['count-file']) writeFileSync(v['count-file'], `${result.tasks.length}\n`);
  process.stdout.write(`${v.json ? JSON.stringify(result, null, 2) : v.tips ? renderTips(result) : renderText(result)}\n`);
}
