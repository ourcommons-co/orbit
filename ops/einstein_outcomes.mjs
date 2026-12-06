// Host-only join. Proposal commands are data here: only `--replay` runs them, one at a time under the live lock and
// the bounded containment of ops/einstein_replay.mjs, and records what each printed as a dated reading.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { acquireStateLock, writeAtomic } from '../plugin/lib/state.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { CLOSED, readTasks, statusLandings } from './backlog_cli.mjs';
import { readProposalPool, readQualifications } from './einstein_pool.mjs';
import { replayCommand } from './einstein_replay.mjs';

const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const DAY_MS = 86400000;

/** The readings each proposal already has in an earlier OUTCOMES.md, by proposal id: the history a rewrite keeps. */
function earlierReadings(file) {
  if (!existsSync(file)) return new Map();
  const yaml = readFileSync(file, 'utf8').match(/```yaml\n([\s\S]*)```/)?.[1];
  const doc = yaml === undefined ? null : parse(yaml);
  if (!Array.isArray(doc?.proposals) || !doc.proposals.every(p => typeof p?.proposal === 'string' && Array.isArray(p.readings))) {
    throw new Error(`cannot read the earlier readings in ${file}; fix or remove it`);
  }
  return new Map(doc.proposals.map(p => [p.proposal, p.readings]));
}

export async function outcomesMain(argv, { env = process.env } = {}) {
  const bad = argv.find(a => a !== '--replay');
  if (bad !== undefined) { console.error(`einstein outcomes: invalid argument ${bad}`); return 64; }
  const replay = argv.includes('--replay');
  let release = null;
  const cancellation = new AbortController();
  const interrupt = signal => cancellation.abort(new Error(`interrupted by ${signal}`));
  try {
    const main = mainCheckout(env.ORBIT_MAIN || process.cwd()), project = loadProject(main);
    if (!builtinBacklog(main, project.backlog)) throw new Error('outcomes requires the built-in backlog');
    const root = containedPath(env.ORBIT_IDEAS || project.ideas, 'einstein');
    const state = join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'einstein');
    if (replay) {
      // One replay at a time, and never beside a live investigation that may still be writing its run folder.
      try { release = acquireStateLock(join(state, 'live.lock'), { retries: 0 }); }
      catch (e) { if (!e.message.startsWith('state lock busy:')) throw e; throw new Error('another Einstein run or replay is live; replay refused'); }
      for (const signal of SIGNALS) process.on(signal, interrupt);
    }
    const { qualified, verdicts } = readQualifications(state);
    const { pool, invalidRuns } = readProposalPool(root);
    if (invalidRuns.length) throw new Error(`invalid proposal run ${invalidRuns[0].run}: ${invalidRuns[0].reason}`);
    const backlogDir = containedPath(main, project.backlog.dir);
    const tasks = readTasks({ root: main, dir: backlogDir });
    const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: main, env, encoding: 'utf8' });
    if (git.status !== 0) throw new Error('cannot read join HEAD');
    const now = new Date(), date = now.toISOString(), head = git.stdout.trim();
    let landings = null;
    const daysSinceClose = task => {
      if (!task || !CLOSED.includes(task.fm.status)) return 'unknown';
      const at = (landings ??= statusLandings({ root: main, dir: backlogDir, rel: project.backlog.dir })).get(task.rel)?.at;
      return Number.isFinite(at) ? Math.max(0, Math.floor((now.getTime() - at) / DAY_MS)) : 'unknown';
    };
    // Prepare every join before writing, so malformed source records leave previous outcomes intact.
    const files = pool.filter(r => [...qualified, ...verdicts].some(q => q.run === r.run)).map(run => {
      const file = containedPath(root, join(run.run, 'OUTCOMES.md')), earlier = earlierReadings(file);
      const proposals = run.problems.map(p => {
        const q = qualified.find(q => q.run === run.run && q.proposal === p.id);
        const v = verdicts.find(q => q.run === run.run && q.proposal === p.id);
        if (q && v) throw new Error(`conflicting verdicts for ${run.run}/${p.id}`);
        const record = { proposal: p.id, lens: p.lens, family: p.family, verdict: q ? 'graduated' : v?.verdict ?? 'unqualified', reason: q?.reason ?? v?.reason ?? 'unknown' };
        let task = null;
        if (q) {
          const matches = tasks.filter(t => t.fm?.id === q.task);
          if (matches.length > 1) throw new Error(`duplicate task ${q.task}`);
          task = matches[0] ?? null;
          if (task && (task.fm.origin?.via !== 'einstein' || task.fm.origin?.run !== run.run)) throw new Error(`task ${q.task} has mismatched Einstein origin`);
          record.task = q.task;
          record.status = task?.fm.status ?? 'unknown';
          record.actuals = { ...task?.fm.actuals };
          for (const key of ['pr', 'outcome', 'ci_attempts', 'cost_usd', 'run', 'unit']) record.actuals[key] ??= 'unknown';
        }
        return { record: { ...record, falsifier: p.falsifier ?? 'unknown', readings: [...(earlier.get(p.id) ?? [])] }, task };
      });
      return { run: run.run, runDir: containedPath(root, run.run), file, proposals };
    });
    if (replay) {
      const limits = project.einstein.replay;
      let count = 0;
      replays: for (const { runDir, proposals } of files) {
        for (const { record, task } of proposals) {
          // Only a parser-accepted command form replays; `none — <reason>` and a missing falsifier get no reading.
          if (typeof record.falsifier !== 'object') continue;
          if (cancellation.signal.aborted) break replays;
          const { command, baseline } = record.falsifier;
          const { exit, reading } = await replayCommand(command, { cwd: main, runDir, limits, env, signal: cancellation.signal });
          record.readings.push({ date, head, days_since_close: daysSinceClose(task), command, baseline, exit, reading });
          count++;
        }
      }
      console.log(`EINSTEIN: replayed ${count} falsifier${count === 1 ? '' : 's'}`);
    }
    for (const { run, file, proposals } of files) {
      // Quoted strings keep raw multiline values inside the YAML record.
      const yaml = stringify({ run, date, head, proposals: proposals.map(p => p.record) }, { defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' });
      writeAtomic(file, `# Einstein outcomes\n\n\`\`\`yaml\n${yaml}\`\`\`\n`);
    }
    console.log(`EINSTEIN: wrote ${files.length} OUTCOMES.md files`);
    return cancellation.signal.aborted ? 1 : 0;
  } catch (e) { console.error(`einstein outcomes: ${e.message}`); return 1; }
  finally {
    for (const signal of SIGNALS) process.off(signal, interrupt);
    release?.();
  }
}
