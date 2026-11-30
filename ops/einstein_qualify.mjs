// The seedling can write Markdown only. The host snapshots initial verdicts and validates mint provenance
// after it exits, before updating scheduling backpressure. Investigator text cannot self-qualify.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expandHome, loadProject } from '../plugin/lib/config.mjs';
import { containedPath, validRunId } from '../plugin/lib/paths.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { listTrees } from '../plugin/lib/worktree-owner.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { originErrors, readTasks, TASK_ID } from './backlog_cli.mjs';
import { parseProposals, proposalKey, qualifiedKeys, readQualifications } from './einstein_pool.mjs';

function mintTree(main, worktree) {
  const project = loadProject(main);
  if (!builtinBacklog(main, project.backlog)) throw new Error('Einstein qualification requires the built-in backlog');
  const tree = listTrees(main).find(t => t.path === worktree && t.branch?.startsWith('chore/mint-brainstorm-') && t.locked?.startsWith('orbit:brainstorm='));
  if (!tree) throw new Error('qualification needs a registered locked seedling backlog worktree');
  return { root: worktree, dir: containedPath(worktree, project.backlog.dir) };
}
/** A path's real location (symlinked temp and home folders compare equal), or its resolved form if absent. */
const canonical = p => { try { return realpathSync(p); } catch { return resolve(p); } };
function qualificationFile(ideas, run, note) {
  if (!validRunId(run)) throw new Error('invalid Einstein run');
  const expected = containedPath(ideas, join('einstein', run, 'PROPOSALS.md'));
  if (resolve(note) !== resolve(expected)) throw new Error('qualification note must be the chosen run’s PROPOSALS.md');
  return expected;
}
export function qualificationNote(ideas, run, note) {
  const markdown = readFileSync(qualificationFile(ideas, run, note), 'utf8');
  const parsed = parseProposals(markdown);
  if (parsed.run !== run) throw new Error('qualification note names another run');
  return { ...parsed, markdown };
}
const receiptPath = (state, receipt) => {
  if (!/^[0-9a-f-]{36}$/i.test(receipt)) throw new Error('invalid qualification receipt');
  return containedPath(state, join('qualifications', `${receipt}.json`));
};
// The host redirects both worker streams here before detaching; no terminal descriptors reach import.
export const qualificationLog = (state, receipt) => receiptPath(state, receipt).replace(/\.json$/, '.log');

export function prepareQualification({ main, ideas, state, run, note, worktree, session }) {
  mintTree(main, worktree);
  if (existsSync(join(state, 'live.lock'))) throw new Error('an Einstein investigation is live; qualify after it ends');
  const parsed = qualificationNote(ideas, run, note), keys = qualifiedKeys(readQualifications(state));
  const before = parsed.problems.filter(p => !keys.has(proposalKey(run,p.id))).map(p => ({ id:p.id, lens:p.lens, verdict:p.verdict }));
  writeAtomic(receiptPath(state,session), JSON.stringify({ main, run, note, worktree, before }), { exclusive:true });
  writeAtomic(qualificationLog(state, session), '', { exclusive: true });
  return session;
}
export function finishQualification({ main, ideas, state, receipt }) {
  const file = receiptPath(state, receipt);
  return withLock(`${file}.lock`, () => {
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    if (saved.main !== main) throw new Error('qualification receipt belongs to another project');
    if (saved.completed) return saved.count;
    if (saved.exitMarkdown === undefined) {
      const markdown = readFileSync(qualificationFile(ideas, saved.run, saved.note), 'utf8');
      const launch = markdown.split(/^## /m)[0].match(/^Launch: (.*)$/m)?.[1]?.trim();
      if (launch !== receipt) throw new Error('qualification note belongs to another launch; reopen Qualify to reaffirm its verdicts');
      // Pin the raw exit note before parsing or validating tasks, including malformed/failing imports.
      saved.exitMarkdown = markdown;
      writeAtomic(file, JSON.stringify(saved));
    }
    if (!saved.after) {
      const parsed = parseProposals(saved.exitMarkdown);
      if (parsed.run !== saved.run) throw new Error('qualification note names another run');
      saved.after = parsed.problems.map(p => ({
        id: p.id, lens: p.lens, verdict: p.verdict, ...(p.qualification ? { qualification: p.qualification } : {}),
      }));
      writeAtomic(file, JSON.stringify(saved));
    }
    const b = mintTree(main, saved.worktree);
    const tasks = readTasks(b), changes = [], taskIds = new Set();
    for (const p of saved.after) {
      const before = saved.before.find(q => q.id === p.id);
      if (!before || (before.verdict === p.verdict && p.qualification !== receipt)) continue;
      if (p.qualification && p.qualification !== receipt) throw new Error('proposal was affirmed by another qualification launch');
      if (before.lens !== p.lens) throw new Error('qualification cannot change the proposal lens');
      const match = p.verdict.match(/^(graduated|parked|rejected):\s*(\S[\s\S]*)$/i);
      if (!match) continue; // still discussing: no decision
      const verdict = match[1].toLowerCase(), value = match[2].trim();
      if (verdict === 'graduated') {
        if (!TASK_ID.test(value)) throw new Error('graduated verdict requires one task id');
        const task = tasks.find(t => t.fm?.id === value), origin = task?.fm?.origin;
        if (!task || originErrors(origin).length || origin.by !== 'agent' || origin.via !== 'einstein' ||
            origin.run !== saved.run || typeof origin.note !== 'string' || canonical(expandHome(origin.note)) !== canonical(saved.note)) {
          throw new Error(`${value} was not minted with this proposal’s Einstein origin`);
        }
        if (taskIds.has(value)) throw new Error('two proposals cannot graduate into the same task');
        taskIds.add(value);
        changes.push({ run: saved.run, proposal: p.id, task: value });
      } else changes.push({ run: saved.run, proposal: p.id, verdict, reason: value });
    }
    const count = withLock(containedPath(state, 'qualification.lock'), () => {
      const { qualified, verdicts } = readQualifications(state);
      for (const change of changes) {
        const key = proposalKey(change.run, change.proposal);
        const existing = [...qualified, ...verdicts].find(q => proposalKey(q.run, q.proposal) === key);
        if (change.task && qualified.some(q => q.task === change.task && proposalKey(q.run,q.proposal) !== key)) {
          throw new Error('another proposal already graduated into the same task');
        }
        if (existing && Object.keys(change).some(k => existing[k] !== change[k])) throw new Error('proposal already has another host qualification');
        if (!existing) (change.task ? qualified : verdicts).push(change);
      }
      writeAtomic(containedPath(state, 'qualified.json'), JSON.stringify(qualified) + '\n');
      writeAtomic(containedPath(state, 'verdicts.json'), JSON.stringify(verdicts) + '\n');
      return changes.length;
    });
    writeAtomic(file, JSON.stringify({ ...saved, completed: true, count }));
    return count;
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2), opt=k=>args[args.indexOf(k)+1];
    if (args.includes('--detached')) {
      // The shell waits for this host-only worker, but the worker and its Git children own a new session.
      // Its stdin is closed and its output descriptors are the receipt log supplied by the host tail.
      const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...args.filter(a => a !== '--detached')], {
        detached: true, stdio: ['ignore', 1, 2],
      });
      if (child.error) throw child.error;
      process.exitCode = child.status ?? 1;
    } else {
      const count = finishQualification({ main: opt('--main'), ideas: opt('--ideas'), state: opt('--state'), receipt: opt('--receipt') });
      console.log(`EINSTEIN: recorded ${count} qualification verdicts`);
    }
  } catch(e) { console.error(`EINSTEIN qualification: ${e.message}`); process.exitCode=1; }
}
