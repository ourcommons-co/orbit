// Read-only local collection and pure presentation of laneOutcomes. No view classifies a lane itself.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, relative, resolve, sep } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { boundedMap, git, repositoryIdentity, worktreeRecords } from '../lib/backlog-index.mjs';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { resolvePath } from '../plugin/lib/installed.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { parseTask, TASK_FILE } from '../lib/backlog-source.mjs';
import { textCols, wrap } from './markdown_view.mjs';
import { commandOf } from '../lib/dispatch-state.mjs';

const execFileAsync = promisify(execFile);
const flat = value => String(value ?? 'none').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
export const failedLanes = lanes => (Array.isArray(lanes) ? lanes : lanes?.rows ?? []).filter(v => v.needs_operator && v.verdict !== 'unknown');
/** A summary names this many unreadable lanes and counts the rest: it is one header line and the top of a pane. */
const UNAVAILABLE_NAMED = 5;
export function lanesUnavailable(lanes) {
  if (lanes?.unavailable) return flat(lanes.unavailable);
  const why = (Array.isArray(lanes) ? lanes : lanes?.rows ?? [])
    .filter(v => v.needs_operator && v.verdict === 'unknown').map(v => flat(`${v.task ?? v.source}: ${v.reason}`));
  return [...why.slice(0, UNAVAILABLE_NAMED), ...(why.length > UNAVAILABLE_NAMED ? [`+${why.length - UNAVAILABLE_NAMED} more`] : [])].join('; ');
}
export function lanesRow(lanes) {
  const why = lanesUnavailable(lanes), count = new Set(failedLanes(lanes).filter(v => v.task && !v.orphaned).map(v => v.task)).size;
  return why ? `needs\tlanes: unavailable · ${why}` : count ? `needs\t${count} task${count === 1 ? '' : 's'} with failed lanes · BACKLOG` : '';
}
export function lanesText(lanes, { width = Infinity, home = homedir() } = {}) {
  const why = lanesUnavailable(lanes), rows = failedLanes(lanes);
  const title = why ? `lanes: unavailable · ${why}` : 'lanes: failed lanes';
  if (!rows.length) return why ? title : `${title}\nNone.`;

  const header = ['Task', 'Verdict', 'PR', 'Reason', 'Run', 'Worktree'];
  const table = [header, ...rows.map(v => {
    const path = flat(v.worktree);
    const pr = v.pr == null ? 'none' : flat(v.pr).replace(/^(?:.*\/pull\/|#)?(\d+)\/?$/, '#$1');
    return [flat(v.task) + (v.orphaned ? ' (orphaned)' : ''), flat(v.verdict), pr, flat(v.reason), flat(v.run),
      path === home ? '~' : path.startsWith(home + '/') ? '~' + path.slice(home.length) : path];
  })];
  const widths = header.map((_, i) => table.reduce((max, row) => Math.max(max, textCols(row[i])), 0));
  // A real run id and worktree rarely fit side by side in the Ops pane. Keep their full text below the task.
  const stacked = widths.reduce((sum, w) => sum + w, 2 * (header.length - 1)) > width;
  const fields = stacked ? 3 : header.length;
  const lines = [title];
  for (const row of table) {
    lines.push(row.slice(0, fields).map((value, i) => i === fields - 1 ? value
      : value + ' '.repeat(widths[i] - textCols(value))).join('  '));
    if (stacked && row !== header) {
      for (let i = fields; i < header.length; i++) lines.push(...wrap(`${header[i]}: ${row[i]}`, width, '  ', '  '));
    }
  }
  return lines.join('\n');
}

/**
 * { id, status } for each task file under the backlog folder as the base holds it, closed and archived ones too,
 * never the executing branch's proposed closure. `builtin` reads Orbit's own files strictly. A project's own files
 * are named and written as it likes, so there a file whose front matter states no id and status is left out.
 * Git records a folder reached through a committed symlink under its target, so the grep names the target as the
 * main checkout resolves it; a link that escapes the checkout is refused (containedPath), not read.
 */
export async function baseTasks(common, main, project, builtin) {
  const dir = relative(resolvePath(main), resolvePath(containedPath(main, project.backlog.dir))).split(sep).join('/') || '.';
  let text;
  try { text = await git(common, ['grep', '-e', '^---$', '-e', '^id:', '-e', '^status:', `origin/${project.base}`, '--', dir]); }
  catch (e) { if (e.code === 1) text = ''; else throw e; }
  const files = new Map();
  for (const line of text.split('\n')) {
    const m = line.match(/^[^:]+:([^:]+):(.*)$/);
    if (!m || !(builtin ? TASK_FILE.test(basename(m[1])) : m[1].endsWith('.md'))) continue;
    const fields = files.get(m[1]) ?? [];
    if (fields.filter(v => v === '---').length < 2) fields.push(m[2]);
    files.set(m[1], fields);
  }
  if (builtin) return [...files.values()].map(lines => {
    const { fm, error } = parseTask(lines.join('\n') + '\n');
    if (error) throw new Error(`base task metadata unreadable: ${error}`);
    return { id: fm.id, status: fm.status };
  }).filter(t => t.id);
  const scalar = (lines, key) => lines.find(v => v.startsWith(`${key}:`))?.slice(key.length + 1).trim().replace(/^(['"])(.*)\1$/, '$2') ?? '';
  return [...files.values()].filter(lines => lines[0] === '---' && lines.at(-1) === '---')
    .map(lines => ({ id: scalar(lines, 'id'), status: scalar(lines, 'status') })).filter(t => t.id && t.status);
}

/**
 * The worktrees the lane records name that Git no longer lists and whose folders are gone (CLEAN UP removed them),
 * as laneOutcomes asks for them: `gone`, and `landed` only on proof. The proof is the task reading DONE on the base,
 * or a branch still held for the run, locally or on origin, with every such branch merged into the base: the branch
 * the record names, else the branches that name its task. No branch left and no DONE proves nothing.
 */
async function goneWorktrees(common, base, rows, listed, status) {
  const gone = new Map();
  for (const v of rows) {
    const path = v.worktree ? resolve(v.worktree) : null;
    if (!path || listed.has(path) || (!gone.has(path) && existsSync(path))) continue;
    gone.set(path, [...(gone.get(path) ?? []), v]);
  }
  if (!gone.size) return [];
  const short = ref => ref.replace(/^refs\/(?:heads|remotes\/origin)\//, '');
  const names = (branch, task) => new RegExp(`(?:^|[^0-9a-z])${task.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:[^0-9a-z]|$)`, 'i').test(branch);
  const done = v => status.get(v.task) === 'DONE';
  // Git is asked only for the runs DONE does not settle, and about only the branches held for them.
  const held = new Map(), merged = new Set();
  if ([...gone.values()].flat().some(v => !done(v))) try {
    const list = async (...args) => (await git(common, ['for-each-ref', '--format=%(refname)', ...args])).split('\n').filter(Boolean);
    const refs = await list('refs/heads', 'refs/remotes/origin');
    for (const v of [...gone.values()].flat()) held.set(v, done(v) ? [] : refs.filter(ref => v.branch ? short(ref) === v.branch : v.task && names(short(ref), v.task)));
    const asked = [...new Set([...held.values()].flat())];
    if (asked.length) for (const ref of await list('--merged', `origin/${base}`, ...asked)) merged.add(ref);
  } catch { /* no base to compare with: no branch is proven landed */ }
  const landed = v => done(v) || (held.get(v)?.length > 0 && held.get(v).every(ref => merged.has(ref)));
  return [...gone].map(([path, runs]) => ({ path, branch: runs[0].branch ?? (held.get(runs[0])?.[0] ? short(held.get(runs[0])[0]) : null),
    dirty: null, unpushed: null, gone: true, landed: runs.every(landed) }));
}

/** Only local Git and the project's read-only backlog contract. Git processes never use a worktree cwd or -C. */
export async function readLanes(repo, { state, env = process.env, tasks, worktrees, prs = [], now = Date.now(), probe } = {}) {
  try {
    state ??= env.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(mainCheckout(repo) ?? repo, '.orbit');
    const nonempty = ['dispatch', 'dispatch-tab', 'dispatch-bg', 'mirror', 'drain'].some(source => {
      try { return readdirSync(join(state, source)).length > 0; }
      catch (e) { if (e.code === 'ENOENT') return false; throw e; }
    });
    if (!nonempty) return [];
    const project = loadProject(repo), main = mainCheckout(repo) ?? repo, common = await repositoryIdentity(repo);
    if (!tasks) {
      if (!project.backlog) tasks = [];
      else if (builtinBacklog(main, project.backlog)) tasks = await baseTasks(common, main, project, true);
      else {
        const { stdout } = await execFileAsync(join(main, project.backlog.cli), ['list', '--json'], { cwd: main, env: { ...env, ORBIT_MAIN: main }, encoding: 'utf8', timeout: 5000, maxBuffer: 16 << 20 });
        const result = JSON.parse(stdout);
        if (result.ok === false || !Array.isArray(result.data)) throw new Error('backlog list --json returned an invalid answer');
        // A project's `list` may answer its open rows only, so the closed and archived ones come from the base's
        // folder. The CLI's row wins for a task both name; the base read adds to its answer and never fails it.
        const closed = project.backlog.dir ? await baseTasks(common, main, project, false).catch(() => []) : [];
        tasks = [...new Map([...closed, ...result.data].map(t => [t.id, t])).values()];
      }
    }
    const supplied = Boolean(worktrees);
    if (!worktrees) {
      const trees = worktreeRecords(await git(common, ['worktree', 'list', '--porcelain', '-z']));
      worktrees = await boundedMap(trees, 4, async w => {
        let own = join(w.path, '.git');
        try {
          if (!statSync(own).isDirectory()) own = resolve(w.path, readFileSync(own, 'utf8').trim().replace(/^gitdir: /, ''));
          const [dirty, unpushed] = await Promise.all([
            git(own, ['--no-optional-locks', `--work-tree=${w.path}`, 'status', '--porcelain', '-z']),
            git(common, ['rev-list', '--count', w.head, '--not', '--remotes']),
          ]);
          // -z renames have a second path, so count status records rather than path fields.
          const fields = dirty.split('\0'); let count = 0;
          for (let i = 0; i < fields.length; i++) if (fields[i]) { count++; if (/^[RC]|^.[RC]/.test(fields[i])) i++; }
          return { ...w, dirty: count, unpushed: Number(unpushed.trim()) };
        } catch { return { ...w, dirty: null, unpushed: null }; }
      });
    }
    const { laneOutcomes } = await import('../lib/lane-outcomes.mjs');
    // The records are read twice when a worktree is gone, so each pid is asked about once and both reads agree.
    const asked = new Map(), ask = pid => { if (!asked.has(pid)) asked.set(pid, (probe ?? commandOf)(pid)); return asked.get(pid); };
    const outcomes = trees => laneOutcomes({ state, tasks, worktrees: trees, prs, now, probe: ask, ...(env.HOME ? { jobs: join(env.HOME, '.claude', 'jobs') } : {}) });
    let rows = outcomes(worktrees);
    if (!supplied) {
      // Which worktrees the records name is only known once they are read: a removed one is then supplied as gone.
      const gone = await goneWorktrees(common, project.base, rows, new Set(worktrees.map(w => resolve(w.path))), new Map(tasks.map(t => [t.id, t.status])));
      if (gone.length) rows = outcomes([...worktrees, ...gone]);
    }
    const unavailable = lanesUnavailable(rows);
    return unavailable ? { unavailable, rows } : rows;
  } catch (e) { return { unavailable: e.message }; }
}
