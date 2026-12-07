#!/usr/bin/env node
// The drain tests' stand-in for a dispatched agent: `node agent-stub.mjs <run folder> <step JSON>`, started detached by
// orbit-stub.mjs in the task's worktree. It does what its step says, then ends the run the way the headless monitor
// does (evidence.json, final.md, exit.json). A step, every field optional:
//   hold     a file name under <base>: wait until it exists before doing anything (a run a test keeps live)
//   reportHold a file name under <base>: wait after work/landing, before reporting the run's exit
//   mint     a title, or several: mint a task with the project's own backlog CLI, in this worktree, under the environment the
//            loop gave it (so ORBIT_DRAIN_ID stamps the origin), and commit it
//   land     false: end without landing (the commits stay on the branch). Default: close the task and push the branch
//            onto origin's base, as a merged pull request would
//   pr       "open": leave an open pull request for the branch (gh-stub.mjs reads <base>/prs/); "pinned": the same,
//            labelled ready-to-land at its head, as a worker that handed it to a lander leaves it
//   body     the pull request's body        final   the final message        cost   evidence.json's cost_usd
//   exit     exit.json's code (default 0)
//   record   final.json in the run folder: a string is written as it stands, anything else as JSON
//   events   events.jsonl in the run folder, as it stands; null leaves a folder there, which no reader can read
// identity-allow: tests/helpers/drain-fixture.mjs supplies the child environment's git identity.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { spawnExited } from '../../helpers/child-status.mjs';
import { exitWithTestOwner } from '../../helpers/test-owner.mjs';
import { gitRetry } from './git-retry.mjs';
import { makeReady } from './ready-task.mjs';

exitWithTestOwner(JSON.parse(process.env.DRAIN_TEST_OWNER));

const [runDir, stepText] = process.argv.slice(2);
const step = JSON.parse(stepText), run = JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8'));
const base = process.env.DRAIN_STUB, main = join(base, 'main'), dir = run.worktree;
const trunk = JSON.parse(readFileSync(join(main, '.orbit', 'config.json'), 'utf8')).branches.base;
const sh = (cmd, ...a) => cmd === 'git' ? gitRetry(a, { cwd: dir }) : spawnExited(cmd, a, { cwd: dir, encoding: 'utf8' });
const must = async (cmd, ...a) => { const r = await sh(cmd, ...a); if (r.status !== 0) throw new Error(`${cmd} ${a.join(' ')}: ${r.stderr || r.stdout}`); return r.stdout.trim(); };
const number = step.prNumber ?? ([...run.task].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9000, 7) + 1000);
const pr = async (state, labels = [], baseSha = null) => {
  mkdirSync(join(base, 'prs'), { recursive: true });
  writeFileSync(join(base, 'prs', `${number}.json`), JSON.stringify({ number, url: `https://example.invalid/pr/${number}`, headRefName: run.branch, baseRefName: trunk,
    ...(baseSha ? { baseRefOid: baseSha } : {}), state,
    headRefOid: await must('git', 'rev-parse', 'HEAD'),
    autoMergeRequest: step.autoMerge ? { enabledAt: new Date().toISOString() } : null,
    labels: labels.map((name) => ({ name })), mergedAt: state === 'MERGED' ? new Date().toISOString() : null, body: step.body ?? '' }));
};

let code = step.exit ?? 0, final = step.final ?? `finished ${run.task}`;
try {
  // A folder that is gone means the test ended: stop waiting, write nothing.
  while (step.hold && !existsSync(join(base, step.hold))) { if (!existsSync(base)) process.exit(0); await sleep(40); }
  const startBase = await must('git', 'rev-parse', `origin/${trunk}`);
  for (const title of [].concat(step.mint ?? [])) {
    const minted = JSON.parse(await must(join(dir, 'bin', 'backlog'), 'new', title, '--json'));
    makeReady(join(dir, (minted.data ?? minted).file));
    await must('git', 'add', '-A'); await must('git', 'commit', '-q', '-m', `mint: ${title}`);
  }
  if (step.files && typeof step.files === 'object') {
    for (const [rel, text] of Object.entries(step.files)) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), text);
    }
  } else {
    writeFileSync(join(dir, `work-${run.task.toLowerCase()}.txt`), `${run.id}\n`, { flag: 'a' });
  }
  await must('git', 'add', '-A'); await must('git', 'commit', '-q', '-m', `work on ${run.task}`);
  if (step.pr === 'open') await pr('OPEN', step.labels ?? [], startBase);
  if (step.pr === 'pinned') await pr('OPEN', ['ready-to-land', ...(step.labels ?? [])], startBase);
  if (step.land !== false) {
    await must(join(dir, 'bin', 'backlog'), 'done', run.task);
    await must('git', 'add', '-A'); await must('git', 'commit', '-q', '-m', `close ${run.task}`);
    // Two agents land at once: the second rebases onto the first, as a merge of the base would. Every worktree shares
    // the main checkout's origin/<base> ref, so a fetch that finds it locked by another fetch is tried again too.
    let pushed = false, lastPush, landedBase = startBase;
    for (let i = 0; i < 20 && !pushed; i++) {
      await must('git', 'fetch', '-q', 'origin', trunk);
      landedBase = await must('git', 'rev-parse', `origin/${trunk}`);
      await must('git', 'rebase', '-q', `origin/${trunk}`);
      lastPush = await sh('git', 'push', '-q', 'origin', `HEAD:${trunk}`);
      pushed = lastPush.status === 0;
      if (!pushed && !/non-fast-forward|fetch first|cannot lock ref/i.test(lastPush.stderr)) throw new Error(`git push: ${lastPush.stderr}`);
      if (!pushed) await sleep(50);
    }
    if (!pushed) throw new Error(`could not land: ${lastPush?.stderr}`);
    await pr('MERGED', [], landedBase);
  }
} catch (e) { code = 1; final = `agent stub failed: ${e.message}`; }
if (step.reportHold) {
  writeFileSync(join(runDir, 'awaiting-report'), step.reportHold);
  while (!existsSync(join(base, step.reportHold))) { if (!existsSync(base)) process.exit(0); await sleep(40); }
}
const ended = new Date().toISOString();
writeFileSync(join(runDir, 'evidence.json'), `${JSON.stringify({ provider: run.provider, model: 'stub-model', cost_usd: step.cost ?? 1.5, context_pct: 12, ended })}\n`);
if (step.events === null) mkdirSync(join(runDir, 'events.jsonl'));
else if (step.events !== undefined) writeFileSync(join(runDir, 'events.jsonl'), step.events);
if (step.record !== undefined) writeFileSync(join(runDir, 'final.json'), typeof step.record === 'string' ? step.record : JSON.stringify(step.record));
writeFileSync(join(runDir, 'final.md'), `${final}\n`);
writeFileSync(join(runDir, 'exit.json'), `${JSON.stringify({ code, signal: null, ended, ...(step.exitFailure ? { failure: step.exitFailure } : {}) })}\n`);
