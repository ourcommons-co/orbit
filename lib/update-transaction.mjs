// Update's write-ahead journal and bounded recovery. The activation gate is held by the caller.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { updateState, readUpdateState, writeUpdateState, unfinishedUpdate } from './update-gate.mjs';
import { readRunProgramLog, runIsLive } from '../chain/run-state.mjs';

const step = (status, name, detail) => ({ status, step: name, detail });
const run = (cmd, args, options) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 120_000, ...options });
  if (r.error || r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${r.error?.message || r.stderr?.trim() || r.stdout?.trim() || `exit ${r.status}`}`);
  return r.stdout.trim();
};

/** Fresh processes exercise the installed CLI, config reader and chain's dependency graph.
 * The intentionally absent run verb must reach its real usage handler, not fail on import. */
export function updateHealth({ orbit, env }) {
  const options = { cwd: orbit, env };
  run('bash', [join(orbit, 'bin/orbit'), 'version'], options);
  run('bash', [join(orbit, 'bin/orbit'), 'config', 'projects'], options);
  const r = spawnSync('bash', [join(orbit, 'bin/orbit'), 'chain', 'run'], { ...options, encoding: 'utf8', timeout: 30_000 });
  if (r.error || r.status !== 2 || !r.stderr.includes('unknown command (none); one of init')) {
    throw new Error(`orbit chain run health check failed: ${r.error?.message || r.stderr?.trim() || `exit ${r.status}`}`);
  }
}

export function restoreDependencies(orbit, env) {
  if (existsSync(join(orbit, 'package-lock.json'))) run('npm', ['ci', '--no-audit', '--no-fund', '--silent'], { cwd: orbit, env });
  else rmSync(join(orbit, 'node_modules'), { recursive: true, force: true });
}

export function updateTransaction({ orbit, env, home, rollback = false, atPhase = () => {}, activate }) {
  const root = updateState(home), journalFile = join(root, 'journal.json'), goodFile = join(root, 'last-good.json');
  const git = (...args) => run('git', ['-C', orbit, ...args], { env });
  const previousJournal = readUpdateState(journalFile);
  if (unfinishedUpdate(previousJournal) && !rollback) return [step('FAIL', 'recovery', `interrupted update at ${previousJournal.phase}; run orbit update --rollback; plugin and adopter changes may already have been written`)];
  const head = git('rev-parse', 'HEAD');
  let good = readUpdateState(goodFile);
  if (good && good.orbit !== orbit) throw new Error(`last-good belongs to ${good.orbit}, not ${orbit}`);
  if (rollback && !good) return [step('FAIL', 'rollback', 'no last-good recorded; nothing restored')];
  // First use starts from the installed copy. Do not replace this baseline until health succeeds.
  good ??= { orbit, current: head, previous: null };
  const journal = { orbit, before: head, target: null, rollback: rollback ? (unfinishedUpdate(previousJournal) ? previousJournal.rollback : good.previous || good.current) : good.current, phase: 'prepared', started: new Date().toISOString() };
  if (!/^[a-f0-9]{40,64}$/.test(journal.rollback ?? '')) throw new Error('invalid last-good commit');
  const phase = (name, action) => {
    journal.phase = name; journal.finished = false; writeUpdateState(journalFile, journal);
    const result = action();
    journal.finished = true; writeUpdateState(journalFile, journal); atPhase(name);
    return result;
  };
  writeUpdateState(goodFile, good);
  phase('prepared', () => {});
  const restore = () => {
    // --keep also protects a new local edit made since the initial cleanliness check.
    phase('rollback-checkout', () => git('reset', '--keep', journal.rollback));
    phase('rollback-dependencies', () => restoreDependencies(orbit, env));
    phase('rollback-health', () => updateHealth({ orbit, env }));
    writeUpdateState(goodFile, { orbit, current: journal.rollback, previous: null });
    phase('rolled-back', () => {});
    return step('set', 'rollback', `restored checkout and dependencies to last-good ${journal.rollback}; plugin and adopter files are not restored; client themes and terminal settings are not restored`);
  };
  if (rollback) {
    try { return [restore()]; }
    catch (e) { return [step('FAIL', 'rollback', `${e.message}; recovery incomplete, journal ${journalFile}; starts remain blocked`)]; }
  }
  const out = [];
  try {
    activate(phase, out);
    phase('health', () => updateHealth({ orbit, env }));
    out.push(step('ok', 'health', 'orbit version, config projects and chain run passed in fresh processes'));
    journal.target = git('rev-parse', 'HEAD');
    writeUpdateState(goodFile, { orbit, current: journal.target, previous: journal.target === good.current ? good.previous : good.current });
    phase('complete', () => {});
    return out;
  } catch (e) {
    out.push(step('FAIL', journal.phase === 'checkout' ? 'pull' : journal.phase, e.message));
    try { out.push(restore()); }
    catch (error) { out.push(step('FAIL', 'rollback', `${error.message}; recovery incomplete, journal ${journalFile}; starts remain blocked`)); }
    return out;
  }
}

/** Advisory only: no live-run policy here. Include uncertain records rather than claiming quiet. */
export function updateLiveRuns(mains) {
  const found = [];
  for (const main of mains) for (const [kind, folder, marker] of [['run', 'chain', 'run.json'], ['program', 'programs', 'program.json'], ['dispatch', 'dispatch', 'run.json'], ['drain', 'drain', 'drain.json']]) {
    const root = join(main, '.orbit', folder);
    let entries;
    try { entries = readdirSync(root, { withFileTypes: true }); }
    catch (e) { if (e.code !== 'ENOENT') found.push(`${main}: ${kind} state unreadable`); continue; }
    for (const entry of entries.filter(e => e.isDirectory())) {
      const dir = join(root, entry.name);
      if (!existsSync(join(dir, marker))) continue;
      try {
        const record = readUpdateState(join(dir, marker));
        if (record.ended || existsSync(join(dir, 'exit.json'))) continue;
        const log = existsSync(join(dir, 'log.jsonl')) ? readFileSync(join(dir, 'log.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
        if (kind === 'program' && log.some(e => e.event === 'program-stop')) continue;
        if (kind === 'run') {
          const programEntries = record.program ? readRunProgramLog(record, { root: main }) : [];
          // The program's terminal record is authoritative even without a supervisor stop.
          if (programEntries.some(e => e.event === 'run-ended' && e.run_id === record.run_id)) continue;
          // An earlier stop does not finish a restarted supervisor. A stop written by
          // an agent may also precede its supervisor's exit, so use the shared probe.
          const last = log.findLast(e => ['stop', 'supervisor-start', 'supervisor-stop'].includes(e.event));
          if (['stop', 'supervisor-stop'].includes(last?.event) && !runIsLive(log, { run: record, root: main, programEntries })) continue;
        }
        found.push(`${kind} ${entry.name} (${main}; live or not yet confirmed ended)`);
      } catch { found.push(`${kind} ${entry.name} (${main}; state unreadable)`); }
    }
  }
  return found;
}

/** The emergency command must not import adopt.mjs/YAML: npm may have died after deleting dependencies. */
export async function rollbackUpdate({ orbit, env, home, check = false }) {
  const { where, installedCopies } = await import('../plugin/lib/installed.mjs');
  if (check) orbit = installedCopies({ home })[0] || orbit;
  const location = where(orbit, { home });
  if (!check && location.state === 'other' && env.ORBIT_ALLOW_DEV_COPY !== '1') {
    return [step('FAIL', 'copy', `${orbit} is not the Orbit this machine runs (${location.copy}); run this from there or use --check`)];
  }
  const git = (...args) => run('git', ['-C', orbit, ...args], { env: { ...env, GIT_OPTIONAL_LOCKS: '0' } });
  const dirty = git('status', '--porcelain', '--untracked-files=no');
  const ahead = Number(git('rev-list', '--count', '@{u}..HEAD'));
  if (dirty || ahead) return [step('FAIL', 'pull', `${orbit} has ${dirty ? 'uncommitted changes' : `${ahead} commit(s) its remote does not have`}; move that work to a dev copy first (AGENTS.md)` )];
  if (check) {
    const { updateRecoveryNotice } = await import('./update-gate.mjs');
    const notice = updateRecoveryNotice(home);
    return [...(notice ? [step('warn', 'recovery', notice)] : []), step('would', 'rollback', 'restore the recorded last-good checkout and dependencies; plugin and adopter files are not restored')];
  }
  return updateTransaction({ orbit, env, home, rollback: true });
}
