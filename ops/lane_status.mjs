// Read-only local collection and pure presentation of laneOutcomes. No view classifies a lane itself.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { boundedMap, git, repositoryIdentity, worktreeRecords } from '../lib/backlog-index.mjs';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { parseTask, TASK_FILE } from '../lib/backlog-source.mjs';

const execFileAsync = promisify(execFile);
const flat = value => String(value ?? '?').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
export const failedLanes = lanes => (Array.isArray(lanes) ? lanes : lanes?.rows ?? []).filter(v => v.needs_operator && v.verdict !== 'unknown');
export function lanesUnavailable(lanes) {
  if (lanes?.unavailable) return flat(lanes.unavailable);
  return [...(Array.isArray(lanes) ? lanes : lanes?.rows ?? [])
    .filter(v => v.needs_operator && v.verdict === 'unknown').map(v => `${v.task ?? v.source}: ${v.reason}`)].filter(Boolean).map(flat).join('; ');
}
export function lanesRow(lanes) {
  const why = lanesUnavailable(lanes), count = new Set(failedLanes(lanes).filter(v => v.task && !v.orphaned).map(v => v.task)).size;
  return why ? `needs\tlanes: unavailable · ${why}` : count ? `needs\t${count} task${count === 1 ? '' : 's'} with failed lanes · BACKLOG` : '';
}
export function lanesText(lanes) {
  const why = lanesUnavailable(lanes), rows = failedLanes(lanes);
  return [why ? `lanes: unavailable · ${why}` : 'lanes: failed lanes',
    ...(rows.length ? ['Task  Verdict  Run  Worktree', ...rows.map(v =>
      `${flat(v.task)}${v.orphaned ? ' (orphaned)' : ''}  ${v.verdict}  ${flat(v.run)}  ${flat(v.worktree)}`)] : why ? [] : ['None.'])].join('\n');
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
      else if (builtinBacklog(main, project.backlog)) {
        // Closed tasks too, from the base, never the executing branch's proposed closure.
        let text;
        try { text = await git(common, ['grep', '-e', '^---$', '-e', '^id:', '-e', '^status:', `origin/${project.base}`, '--', project.backlog.dir]); }
        catch (e) { if (e.code === 1) text = ''; else throw e; }
        const files = new Map();
        for (const line of text.split('\n')) {
          const m = line.match(/^[^:]+:([^:]+):(.*)$/);
          if (!m || !TASK_FILE.test(basename(m[1]))) continue;
          const fields = files.get(m[1]) ?? [];
          if (fields.filter(v => v === '---').length < 2) fields.push(m[2]);
          files.set(m[1], fields);
        }
        tasks = [...files.values()].map(lines => {
          const { fm, error } = parseTask(lines.join('\n') + '\n');
          if (error) throw new Error(`base task metadata unreadable: ${error}`);
          return { id: fm.id, status: fm.status };
        }).filter(t => t.id);
      } else {
        const { stdout } = await execFileAsync(join(main, project.backlog.cli), ['list', '--json'], { cwd: main, env: { ...env, ORBIT_MAIN: main }, encoding: 'utf8', timeout: 5000, maxBuffer: 16 << 20 });
        const result = JSON.parse(stdout);
        if (result.ok === false || !Array.isArray(result.data)) throw new Error('backlog list --json returned an invalid answer');
        tasks = result.data;
      }
    }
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
    const rows = laneOutcomes({ state, tasks, worktrees, prs, now, ...(env.HOME ? { jobs: join(env.HOME, '.claude', 'jobs') } : {}), ...(probe ? { probe } : {}) });
    const unavailable = lanesUnavailable(rows);
    return unavailable ? { unavailable, rows } : rows;
  } catch (e) { return { unavailable: e.message }; }
}
