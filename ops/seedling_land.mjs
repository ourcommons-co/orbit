#!/usr/bin/env node
// Host-only follow-up to a seedling: validate and propose its backlog changes, then land under yolo.
// brainstorm.mjs appends this AFTER the sandboxed agent (and any Einstein qualification import).
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { resolvePath } from '../plugin/lib/installed.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { withHeldLock, writeAtomic } from '../plugin/lib/state.mjs';
import { findPullRequest, github, repository, publishPullRequest, landPullRequest } from '../lib/backlog-land.mjs';
export { mergeFlag } from '../lib/backlog-land.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { claimParentLanding, claimParentWorker } from './seedling_split_results.mjs';
import { followLanding, landingProgress, ownerAlive } from './seedling_landing_progress.mjs';
import { parseTask } from './backlog_cli.mjs';

const OPS = dirname(fileURLToPath(import.meta.url));
const names = text => text.split('\0').filter(Boolean);
const inside = (file, dir) => file.startsWith(`${dir}/`);

/** A literal note path relative to HOME, including notes kept beside a checkout outside HOME. */
export function noteLabel(note, home = homedir()) {
  return `~/${relative(home, resolve(note)).split(sep).join('/')}`;
}

async function consent(branch) {
  const lines = createInterface({ input: process.stdin });
  const decline = () => lines.close();
  process.once('SIGHUP', decline);
  try {
    // A visible prompt can be hung up immediately; protect it before publishing readiness.
    process.stdout.write(`Seedling: commit and push ${branch}, and open/update its pull request (no merge)? [y/N] `);
    for await (const line of lines) return /^(y|yes)$/i.test(line.trim());
  }
  finally { process.removeListener('SIGHUP', decline); lines.close(); }
  return false;
}

function prepare({ main, worktree, base, note }) {
  main = realpathSync(main); worktree = realpathSync(worktree);
  const run = (command, args, options = {}) => spawnSync(command, args, { cwd: worktree, encoding: 'utf8', ...options });
  const checked = (command, args, options = {}) => {
    const result = run(command, args, options);
    if (result.status !== 0) throw new Error(`${command} ${args.slice(0, 2).join(' ')} failed: ${(result.stderr || result.stdout || result.error?.message || `exit ${result.status}`).trim()}`);
    return result.stdout ?? '';
  };
  const git = (...args) => checked('git', args);
  const config = loadProject(main);
  if (!builtinBacklog(main, config.backlog)) throw new Error('landing needs Orbit\'s built-in backlog');
  // Git reports and stages target paths, even when all files under the alias were deleted.
  const dir = relative(worktree, resolvePath(containedPath(worktree, config.backlog.dir))).split(sep).join('/');
  const common = cwd => realpathSync(resolve(cwd, checked('git', ['rev-parse', '--git-common-dir'], { cwd }).trim()));
  if (worktree === main || common(main) !== common(worktree) || realpathSync(git('rev-parse', '--show-toplevel').trim()) !== worktree) {
    throw new Error('expected a separate backlog worktree belonging to --main');
  }
  // Resolving the ref explicitly prevents a misspelled/missing base from looking like an empty diff.
  const ref = `refs/remotes/origin/${base}`;
  git('rev-parse', '--verify', `${ref}^{commit}`);
  const untracked = names(git('ls-files', '--others', '--exclude-standard', '-z'));
  // Compare branch commits with their fork point: unrelated advances on base are not this seedling's edits.
  // Check both sides of the index separately, including paths moved into the backlog and then restored.
  const fork = git('merge-base', ref, 'HEAD').trim();
  const changes = [...new Set([
    ...names(git('diff', '--name-only', '--no-renames', '-z', fork, 'HEAD', '--')),
    ...names(git('diff', '--cached', '--name-only', '--no-renames', '-z', '--')),
    ...names(git('diff', '--name-only', '--no-renames', '-z', '--')), ...untracked,
  ])];
  // Landing work must be authored here AND still differ from the current base.
  const authored = new Set(changes);
  // A file absent from the index is reported as deleted by diff, even if its untracked
  // content is already on the base. Compare its blob explicitly before counting it.
  const untrackedBacklog = untracked.filter(f => inside(f, dir));
  const alreadyOnBase = new Set(untrackedBacklog.filter(file => {
    const entry = git('ls-tree', '-z', ref, '--', file);
    return entry && entry.slice(0, entry.indexOf('\t')).split(' ')[2] === git('hash-object', '--', file).trim();
  }));
  const net = [...names(git('diff', '--name-only', '--no-renames', '-z', ref, '--', dir)),
    ...untrackedBacklog].filter(f => authored.has(f) && !alreadyOnBase.has(f));
  if (!net.length) return null;

  const branch = git('branch', '--show-current').trim();
  if (!/^chore\/mint-brainstorm-.+/.test(branch)) throw new Error('the branch is not chore/mint-brainstorm-*');
  const outside = changes.filter(f => !inside(f, dir));
  if (outside.length) throw new Error(`changes outside the backlog folder: ${outside.join(', ')}`);
  const tasks = new Map(), files = [];
  for (const file of [...new Set(net)].sort()) {
    const path = containedPath(worktree, file);
    const text = existsSync(path) ? readFileSync(path, 'utf8') : git('show', `${ref}:${file}`);
    files.push({ path: file, blob: existsSync(path) ? git('hash-object', '--', file).trim() : null });
    const fm = parseTask(text).fm;
    if (fm?.id && fm?.title) tasks.set(fm.id, `${fm.id}: ${String(fm.title).replace(/[\r\n]+/g, ' ')}`);
  }
  const title = `Mint seedling tasks (${tasks.size})`;
  const body = `Seedling note: ${noteLabel(note)}\n\n${[...tasks.values()].map(t => `- ${t}`).join('\n')}\n`;
  return { main, worktree, base, dir, branch, config, tasks, files, title, body, run, checked, git };
}

function perform(p, report, yolo) {
  const { main, base, dir, branch, config, title, body, run, checked, git } = p;
  report.line(`Seedling: landing ${p.tasks.size} tasks`);
  report.update({ step: 'lint' });
  checked(process.execPath, [join(OPS, 'backlog_cli.mjs'), 'lint'], {
    env: { ...process.env, ORBIT_MAIN: main, ORBIT_BACKLOG_DIR: dir, ORBIT_BACKLOG_CLI: config.backlog.cli, ORBIT_BACKLOG_OPERATOR: config.backlog.operator || 'operator' },
  });
  report.line('✓ lint');
  report.update({ step: 'pull request lookup' });
  const repo = repository(main), api = github(main, repo.nameWithOwner);
  const pr = findPullRequest(api, branch, base);

  report.update({ step: 'commit' });
  git('add', '-A', '--', dir);
  const stagedTree = git('write-tree').trim();
  const entries = names(git('ls-tree', '-z', stagedTree, '--', ...p.files.map(f => f.path)));
  const blobs = new Map(entries.map(entry => {
    const tab = entry.indexOf('\t');
    return [entry.slice(tab + 1), entry.slice(0, tab).split(' ')[2]];
  }));
  if (p.files.some(f => (blobs.get(f.path) ?? null) !== f.blob) ||
      JSON.stringify(prepare(report.record)?.files) !== JSON.stringify(p.files)) {
    throw new Error('backlog contents changed since handoff; review the retained work');
  }
  const staged = run('git', ['diff', '--cached', '--quiet', '--', dir]);
  if (staged.status === 1) {
    checked('git', ['commit', '-F', '-'], { input: `${title}\n\n${body}` });
    report.line('✓ commit');
  } else if (staged.status === 0) report.line('✓ already committed');
  else throw new Error(`could not inspect staged backlog: ${staged.stderr}`);
  const head = git('rev-parse', 'HEAD').trim();
  if (git('rev-parse', `${head}^{tree}`).trim() !== stagedTree) throw new Error('committed contents differ from the reviewed index');
  report.update({ step: 'push', repo: repo.nameWithOwner, head });
  git('push', '--set-upstream', 'origin', branch);
  report.line('✓ push');
  report.update({ step: 'pull request' });

  const published = publishPullRequest({ api, pr, base, branch, title, body });
  report.update({ url: published.url });
  landPullRequest({ api, repo, pr: published, base, branch, head,
    yolo, authority: config.landing?.authority, land: config.commands?.land, cwd: main, report, watchOptions: { stdio: ['ignore', 1, 'pipe'] } });
}

/** Stable per-worktree status address; logs are kept per attempt. Callers pass canonical paths. */
export function landingPaths(main, worktree, stateDir = process.env.ORBIT_STATE_DIR || join(main, '.orbit')) {
  const key = createHash('sha256').update(worktree).digest('hex');
  const dir = resolve(stateDir, 'seedling-land');
  return { dir, status: join(dir, `${key}.json`), logPrefix: join(dir, key) };
}

function journal(file, record) {
  const update = (fields, { start = false } = {}) => withHeldLock(file + '.lock', () => {
    const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    if (start && old?.state === 'landing' && ownerAlive(old)) throw new Error('another landing is in progress: ' + old.log);
    if (!start && old?.attempt !== record.attempt) throw new Error('landing attempt superseded');
    Object.assign(record, fields, { updatedAt: new Date().toISOString() });
    writeAtomic(file, `${JSON.stringify(record)}\n`);
  });
  const line = text => appendFileSync(record.log, `${text}\n`);
  const fail = error => {
    line(`✗ ${record.step}: ${error.message}\nNot landed: Ops → NOT LANDED lists it\nLog: ${record.log}`);
    update({ state: 'failed', error: error.message });
  };
  return { update, line, fail, record };
}

function unchanged(report) {
  report.line('Seedling: no backlog changes to land.');
  report.line('✓ Safe to close this tab. Nothing to land.');
  report.update({ state: 'unchanged' });
}

/** Foreground consent and log follower. The detached worker owns publication. The view only observes it. */
export async function land(options) {
  const main = realpathSync(options.main), worktree = realpathSync(options.worktree);
  const paths = landingPaths(main, worktree);
  const splitHandoff = claimParentLanding({ main, note: options.note, worktree }, paths.status);
  if (!splitHandoff) {
    process.stdout.write('Seedling: parent split landing deferred or already handed off. Review the saved parent for its disposition.\n');
    return;
  }
  mkdirSync(paths.dir, { recursive: true });
  const attempt = randomUUID();
  const log = `${paths.logPrefix}-${Date.now()}-${attempt}.log`;
  writeFileSync(log, '', { mode: 0o600 });
  const report = journal(paths.status, { version: 2, attempt, startedAt: new Date().toISOString(), foregroundPid: process.pid, state: 'landing', step: 'validation', pr: null, log,
    main, worktree, base: options.base, note: options.note, yolo: autonomy(main).yolo, pid: null, ...(typeof splitHandoff === 'string' ? { splitHandoff } : {}) });
  report.update({}, { start: true });
  const quote = arg => "'" + arg.replaceAll("'", "'\\''") + "'";
  process.stdout.write(`Reopen progress: node ${quote(fileURLToPath(import.meta.url))} --progress ${quote(paths.status)}\n`);
  try {
    const p = prepare(options);
    if (!p) { unchanged(report); process.stdout.write(readFileSync(log)); return; }
    report.update({ files: p.files, taskIds: [...p.tasks.keys()] });
    if (!report.record.yolo) {
      report.update({ step: 'consent' });
      process.stdout.write(landingProgress(report.record).text + '\n');
      if (!await consent(p.branch)) {
        report.line('Seedling: landing declined; the worktree is unchanged. NOT LANDED will warn.');
        report.update({ state: 'declined' });
        process.stdout.write(`\n${readFileSync(log, 'utf8')}`);
        return;
      }
    }
    report.update({ step: 'starting' });
    const fd = openSync(log, 'a');
    let child;
    try {
      // A new session, closed stdin, and file descriptors for BOTH output streams: no terminal survives here.
      const worker = [fileURLToPath(import.meta.url), '--worker', paths.status, '--attempt', attempt];
      if (report.record.splitHandoff) worker.push('--split-handoff', report.record.splitHandoff);
      child = spawn(process.execPath, worker, {
        cwd: worktree, detached: true, stdio: ['ignore', fd, fd],
      });
    } finally { closeSync(fd); }
    const finished = new Promise(resolveExit => {
      child.once('error', error => resolveExit({ error }));
      child.once('exit', (code, signal) => resolveExit({ code, signal }));
    });
    child.unref();
    let outcome, offset = 0;
    finished.then(result => { outcome = result; });
    const follow = () => {
      const bytes = readFileSync(log);
      if (bytes.length > offset) { process.stdout.write(bytes.subarray(offset)); offset = bytes.length; }
    };
    let previous;
    while (!outcome) {
      follow();
      if (options.follow) {
        const r = JSON.parse(readFileSync(paths.status, 'utf8'));
        if (r.attempt !== attempt) return;
        if (r.state === 'landing') {
          const view = landingProgress(r);
          if (view.text !== previous) process.stdout.write(view.text + '\n');
          previous = view.text;
        }
      }
      await delay(100);
    }
    const final = JSON.parse(readFileSync(paths.status, 'utf8'));
    if (final.attempt !== attempt) return;
    if (final.state === 'landing') {
      const failure = journal(paths.status, final);
      failure.fail(outcome.error || new Error(`landing worker exited with ${outcome.signal || outcome.code}`));
    }
    follow();
    if (outcome.error || outcome.code !== 0) {
      const failed = JSON.parse(readFileSync(paths.status, 'utf8'));
      throw new Error(failed.error);
    }
  } catch (error) {
    // A worker already recorded its failure. Before spawning, validation/start failures need the same receipt.
    const current = JSON.parse(readFileSync(paths.status, 'utf8'));
    if (current.attempt !== attempt) throw error;
    if (current.state !== 'failed') report.fail(error);
    const failed = JSON.parse(readFileSync(paths.status, 'utf8'));
    throw new Error(`✗ ${failed.step}: ${failed.error}\nNot landed: Ops → NOT LANDED lists it\nLog: ${log}`);
  }
  if (options.follow) await followLanding(paths.status);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const strings = ['main', 'worktree', 'base', 'note', 'worker', 'attempt', 'progress', 'split-handoff'];
    const options = Object.fromEntries(strings.map(k => [k, { type: 'string' }]));
    const { values } = parseArgs({ options: { ...options, follow: { type: 'boolean' } } });
    if (values.progress) {
      const file = values.main
        ? landingPaths(realpathSync(values.main), realpathSync(values.progress)).status
        : values.progress;
      await followLanding(file);
    } else if (values.worker) {
      const report = journal(values.worker, JSON.parse(readFileSync(values.worker, 'utf8')));
      if (values.attempt !== report.record.attempt) throw new Error('landing attempt superseded');
      if (values['split-handoff'] && (report.record.splitHandoff !== values['split-handoff'] ||
          !claimParentWorker(report.record.main, report.record.note, report.record.worktree, values['split-handoff']))) process.exit(0);
      report.update({ pid: process.pid, step: 'validation' });
      report.line('Handoff accepted · closing this view leaves the host worker running.');
      try {
        const p = prepare(report.record);
        if (!p || JSON.stringify(p.files) !== JSON.stringify(report.record.files)) {
          throw new Error('backlog contents changed since handoff; review the retained work');
        }
        perform(p, report, report.record.yolo);
      } catch (error) { report.fail(error); process.exitCode = 1; }
    } else {
      if (!['main', 'worktree', 'base', 'note'].every(k => values[k])) throw new Error('usage: seedling_land.mjs --main M --worktree W --base B --note N');
      await land(values);
    }
  } catch (e) {
    console.error(`Seedling land: ${e.message}`);
    process.exitCode = 1;
  }
}
