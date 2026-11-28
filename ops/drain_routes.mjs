// The optional publication after a drain's report: one backlog-only branch, never a merge.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { backlogOf, ledger } from './backlog_cli.mjs';

/** Re-read the base: preserve existing routes and tasks that have since closed. Missing rows are errors. */
export function routeCandidates(failed, rows) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return failed.flatMap((task) => {
    const row = byId.get(task.id);
    if (!row) throw new Error(`no task ${task.id} on the fetched base`);
    return row.route || ['DONE', 'WONTFIX'].includes(row.status) ? [] : [{ ...task, file: row.file }];
  });
}

/** Returns additive report fields. Publication cannot change the drain's own outcome or exit code. */
export function publishRoutes(ctx, report) {
  if (!report.failed.length) return {};
  const branch = `drain/${ctx.id}-routes`, worktree = join(ctx.dir, 'routes-worktree');
  let created = false, branched = false, committed = false, baseTip;
  const run = (cmd, args, cwd = ctx.main, input, env = ctx.env) => {
    try {
      return execFileSync(cmd, args, { cwd, env, input, encoding: 'utf8', timeout: 120_000,
        stdio: ['pipe', 'pipe', 'pipe'] }).trim();
    } catch (e) {
      throw new Error(`${cmd} ${args[0]}: ${String(e.stderr || e.message).trim()}`);
    }
  };
  const git = (args, cwd) => run('git', args, cwd);
  try {
    git(['fetch', 'origin', ctx.base]);
    baseTip = git(['rev-parse', `origin/${ctx.base}`]);
    git(['worktree', 'add', '--detach', worktree, `origin/${ctx.base}`]);
    created = true;
    // Ignore the launching shell's backlog paths: this checkout is the only mutation destination.
    const backlog = backlogOf(worktree, {});
    const tasks = routeCandidates(report.failed, ledger(backlog).all);
    if (!tasks.length) {
      git(['worktree', 'remove', worktree]);
      created = false;
      return {};
    }
    git(['switch', '-c', branch], worktree);
    branched = true;
    // Use the project's CLI from the main checkout, where its dependencies are installed, but run in our worktree.
    // The CLI resolves task paths from cwd; arguments are passed without a shell.
    const cli = join(ctx.main, backlog.cli);
    const routeEnv = { ...ctx.env, ORBIT_BACKLOG_DIR: backlog.rel, ORBIT_BACKLOG_CLI: backlog.cli, ORBIT_BACKLOG_OPERATOR: backlog.operator };
    for (const task of tasks) run(cli, ['route', task.id, 'ops', '--detail', task.route.detail], worktree, undefined, routeEnv);
    const paths = tasks.map((task) => task.file);
    git(['add', '--', ...paths], worktree);
    git(['commit', '-m', `Route failed tasks from drain ${ctx.id}`, '--', ...paths], worktree);
    committed = true;
    git(['push', '-u', 'origin', branch], worktree);
    const body = [`Route twice-failed tasks from drain ${ctx.id} to the operator.`, '',
      'This pull request changes only their backlog files. The drain merges nothing; the operator or a later grant must merge it.', '',
      ...tasks.flatMap((task) => [`- ${task.id}: ${task.title ?? ''}`, ...task.run_folders.map((folder) => `  - Run: \`${folder}\``)]), ''].join('\n');
    const url = run('gh', ['pr', 'create', '--base', ctx.base, '--head', branch,
      '--title', `Route failed tasks from drain ${ctx.id}`, '--body-file', '-'], worktree, body);
    const match = /https?:\/\/\S+\/pull\/(\d+)\s*$/.exec(url); // safety-allow: regular-expression match, no child process
    if (!match) throw new Error(`gh pr create returned no pull request URL: ${url}`);
    const routes_pr = { number: Number(match[1]), url: match[0].trim() };
    // Keep the published branch; only the disposable checkout goes away.
    try { git(['worktree', 'remove', worktree]); }
    catch (e) { return { routes_pr, routes_pr_error: `Published, but cleanup failed: ${e.message}; worktree ${worktree}` }; }
    return { routes_pr };
  } catch (e) {
    let reason = e.message;
    // A post-commit hook can time out after Git has written the commit. Prove the checkout has none before removal.
    if (created && !committed) {
      try { committed = git(['rev-parse', 'HEAD'], worktree) !== baseTip; }
      catch { return { routes_pr_error: `${reason}; could not verify HEAD, retained worktree ${worktree}` }; }
    }
    if (created && !committed) {
      try {
        git(['worktree', 'remove', '--force', worktree]);
        if (branched) git(['branch', '-d', branch]);
      } catch (cleanup) { reason += `; cleanup failed: ${cleanup.message}`; }
    } else if (committed) reason += `; retained commit on ${branch} in ${worktree}`;
    return { routes_pr_error: reason };
  }
}
