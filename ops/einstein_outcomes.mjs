// Host-only join. Proposal commands are data: never launch or replay them here.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { readTasks } from './backlog_cli.mjs';
import { readProposalPool, readQualifications } from './einstein_pool.mjs';

export function outcomesMain(argv, { env = process.env } = {}) {
  if (argv.length) { console.error(`einstein outcomes: invalid argument ${argv[0]}`); return 64; }
  try {
    const main = mainCheckout(env.ORBIT_MAIN || process.cwd()), project = loadProject(main);
    if (!builtinBacklog(main, project.backlog)) throw new Error('outcomes requires the built-in backlog');
    const root = containedPath(env.ORBIT_IDEAS || project.ideas, 'einstein');
    const { qualified, verdicts } = readQualifications(join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'einstein'));
    const { pool, invalidRuns } = readProposalPool(root);
    if (invalidRuns.length) throw new Error(`invalid proposal run ${invalidRuns[0].run}: ${invalidRuns[0].reason}`);
    const tasks = readTasks({ root: main, dir: containedPath(main, project.backlog.dir) });
    const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: main, env, encoding: 'utf8' });
    if (git.status !== 0) throw new Error('cannot read join HEAD');
    const date = new Date().toISOString(), head = git.stdout.trim();
    // Prepare every join before writing, so malformed source records leave previous outcomes intact.
    const files = pool.filter(r => [...qualified, ...verdicts].some(q => q.run === r.run)).map(run => {
      const proposals = run.problems.map(p => {
        const q = qualified.find(q => q.run === run.run && q.proposal === p.id);
        const v = verdicts.find(q => q.run === run.run && q.proposal === p.id);
        if (q && v) throw new Error(`conflicting verdicts for ${run.run}/${p.id}`);
        const record = { proposal: p.id, lens: p.lens, family: p.family, verdict: q ? 'graduated' : v?.verdict ?? 'unqualified', reason: q?.reason ?? v?.reason ?? 'unknown' };
        if (q) {
          const matches = tasks.filter(t => t.fm?.id === q.task);
          if (matches.length > 1) throw new Error(`duplicate task ${q.task}`);
          const task = matches[0];
          if (task && (task.fm.origin?.via !== 'einstein' || task.fm.origin?.run !== run.run)) throw new Error(`task ${q.task} has mismatched Einstein origin`);
          record.task = q.task;
          record.status = task?.fm.status ?? 'unknown';
          record.actuals = { ...task?.fm.actuals };
          for (const key of ['pr', 'outcome', 'ci_attempts', 'cost_usd', 'run', 'unit']) record.actuals[key] ??= 'unknown';
        }
        return { ...record, falsifier: p.falsifier ?? 'unknown', readings: [] };
      });
      // Quoted strings keep raw multiline values inside the YAML record.
      const yaml = stringify({ run: run.run, date, head, proposals }, { defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' });
      return { file: containedPath(root, join(run.run, 'OUTCOMES.md')), markdown: `# Einstein outcomes\n\n\`\`\`yaml\n${yaml}\`\`\`\n` };
    });
    for (const { file, markdown } of files) writeAtomic(file, markdown);
    console.log(`EINSTEIN: wrote ${files.length} OUTCOMES.md files`);
    return 0;
  } catch (e) { console.error(`einstein outcomes: ${e.message}`); return 1; }
}
