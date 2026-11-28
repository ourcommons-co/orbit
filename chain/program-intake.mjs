// Boundary verification derives checks from planned ACs and test references, never discovery commands.
import { readFileSync, realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { blockClaimErrors } from '../lib/task-claims.mjs';
import { setRoute } from '../ops/backlog_cli.mjs';
import { hasValidExpectedExit } from '../ops/readiness.mjs';
import { readConfig, loadProject, shq } from '../plugin/lib/config.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { withLock } from '../plugin/lib/state.mjs';
import { programRecords } from './program-check.mjs';
import { repoRoot } from './run.mjs';
import { loadProgram, programDir, appendProgramEvent, saveState } from './program.mjs';
import { intakeFingerprint, isFoundTask, remainingClaimTargets } from './program-intake-model.mjs';

function boundaryWorktree(root, worktree) {
  const git = (cwd, ...args) => {
    const r = spawnSync('git', ['-C', cwd, 'rev-parse', ...args], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`intake worktree: ${r.stderr.trim()}`);
    return realpathSync(r.stdout.trim());
  };
  const common = git(worktree, '--path-format=absolute', '--git-common-dir');
  if (git(worktree, '--path-format=absolute', '--git-dir') === common || common !== git(root, '--path-format=absolute', '--git-common-dir')) throw new Error('intake verification requires a linked worktree of the same repository');
}

function failedTestAt(events, file, line) {
  const locations = [file, pathToFileURL(file).href].map(location => {
    const escaped = location.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^\\s+at (?:.*\\()?${escaped}:${line}:[0-9]+\\)?$`);
  });
  return events.some(e => e.type === 'test:fail' && e.file === file && e.failureType === 'testCodeFailure'
    && typeof e.stack === 'string' && (e.line === line || e.stack.split('\n').some(frame => locations.some(location => location.test(frame)))));
}

/** Failure is evidence only when a complete target check (or its cited suite test) disagrees. */
export function checkBlockingEvidence(ctx, row, { worktree, env = process.env, timeoutMs = 120_000 }) {
  const errors = blockClaimErrors(row, new Map(ctx.records.map(r => [r.id, r])));
  if (errors.length) return { confirmed: false, reason: errors.join('; '), evidence: [] };
  const targets = remainingClaimTargets(ctx, row), evidence = [];
  if (!targets.length) return { confirmed: false, reason: 'No claim names an unfinished planned acceptance criterion', evidence };
  // Validate every target before any command runs, including targets after a passing check.
  for (const { target, ac } of targets) {
    if (ac.check && !hasValidExpectedExit(ac.check)) return { confirmed: false, reason: `${target.id}/${ac.id}: expected_exit must be an integer from 0 to 255`, evidence };
  }
  for (const { claim, target, ac } of targets) {
    let command = ac.check?.command;
    const expected = ac.check?.expected_exit ?? 0;
    if (typeof command !== 'string' || !command.trim()) return { confirmed: false, reason: `${target.id}/${ac.id}: no executable acceptance check`, evidence };
    let source, testFile;
    const reference = /^([^\n\r]+):([1-9][0-9]*)$/.exec(claim.evidence.trim()); // safety-allow: regular-expression match, no child process
    if (reference) {
      try {
        const file = containedPath(worktree, reference[1]);
        const real = realpathSync(file);
        if (!real.startsWith(realpathSync(worktree) + path.sep)) throw new Error('reference escapes the worktree');
        source = readFileSync(real, 'utf8').split(/\r?\n/)[Number(reference[2]) - 1];
        if (source === undefined || !source.trim()) throw new Error('referenced line is absent or empty');
        if (ac.covers === 'suite-green') {
          if (!/^tests\/.*\.test\.[cm]?js$/.test(reference[1])) throw new Error('suite-green reference must name a tests/ JavaScript test file');
          testFile = real;
        }
      } catch (error) { return { confirmed: false, reason: `${claim.evidence}: ${error.message}`, evidence }; }
    } else if (claim.evidence.trim() !== command.trim()) return { confirmed: false, reason: `${target.id}/${ac.id}: command evidence must match the referenced acceptance check`, evidence };
    const execution = { cwd: worktree, env, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 1024 * 1024 };
    if (testFile) command = `node --test ${shq(reference[1])}`;
    const run = testFile
      ? spawnSync(process.execPath, ['--test', `--test-reporter=${path.join(import.meta.dirname, 'program-intake-reporter.mjs')}`, testFile], execution)
      : spawnSync('/bin/sh', ['-c', command], execution); // safety-allow: only the referenced planned AC check, after evidence matching
    const fact = { task: target.id, ac: ac.id, command, expected_exit: expected, exit: run.status,
      ...(source === undefined ? {} : { source }), output: ((run.stdout ?? '') + (run.stderr ?? '')).slice(-4000) };
    evidence.push(fact);
    if (run.error || run.signal || run.status === null || [126, 127].includes(run.status)) return { confirmed: false, reason: `${target.id}/${ac.id}: evidence command unavailable or incomplete (${run.error?.message ?? run.signal ?? run.status})`, evidence };
    if (testFile) {
      let events;
      try { events = run.stdout.trim().split('\n').map(line => JSON.parse(line)); } catch { events = []; }
      if (events.at(-1)?.type !== 'intake:complete') return { confirmed: false, reason: `${target.id}/${ac.id}: evidence command unavailable or incomplete (no test report)`, evidence };
      if (run.status !== 0 && !failedTestAt(events, testFile, Number(reference[2]))) return { confirmed: false, reason: `${target.id}/${ac.id}: referenced line does not identify a failing test`, evidence };
      if (!events.some(e => e.type === 'test:summary' && e.file === testFile && e.cancelled === 0)) return { confirmed: false, reason: `${target.id}/${ac.id}: evidence command unavailable or incomplete (no completed test-file report)`, evidence };
    }
    if (run.status === expected || testFile && run.status === 0) return { confirmed: false, reason: `${target.id}/${ac.id}: acceptance check passes without the found task`, evidence };
  }
  return { confirmed: true, reason: 'Referenced acceptance checks fail with the recorded dependency still open', evidence };
}

export async function verifyProgramIntake(id, task, { root = repoRoot(), worktree = process.cwd(), dir = programDir(id), reason, ...options } = {}) {
  if (typeof reason !== 'string' || !reason.trim()) throw new Error('intake verification needs a non-empty boundary reason');
  boundaryWorktree(root, worktree);
  const records = options.records ?? await programRecords(root, { base: options.base });
  return withLock(path.join(dir, 'lock'), () => {
    const ctx = loadProgram(id, { ...options, records, dir });
    if (!ctx.authorised || ctx.state.terminal || ctx.state.stopping || ctx.stopFile) throw new Error('program is unauthorised, stopping or terminal');
    const lease = ctx.state.boundary;
    if (!ctx.state.session_id || !lease || !Number.isInteger(lease.lease) || lease.lease < 1
      || lease.session_id !== ctx.state.session_id || ctx.entries.some(e => e.event === 'boundary-ended' && e.lease === lease.lease)) throw new Error('intake verification requires a leased boundary session');
    const session = options.session ?? process.env.CHAIN_PROGRAM_SESSION_ID ?? null;
    if (session !== ctx.state.session_id) throw new Error('session is not the registered program session');
    const leasedTree = lease.worktree ?? path.join(loadProject(root).worktrees, `program-${id}-boundary`);
    if (realpathSync(worktree) !== realpathSync(leasedTree)) throw new Error('intake verification requires the leased boundary worktree');
    const row = records.find(r => r.id === task);
    if (!row || !isFoundTask(ctx, row) || ['DONE', 'WONTFIX'].includes(row.status)) throw new Error('intake task must be open found work from this program, never an operator mint');
    const check = checkBlockingEvidence(ctx, row, { worktree, ...options });
    let outcome = check.confirmed ? 'admitted' : 'rejected';
    let detail = check.confirmed ? `${reason.trim()}: ${check.reason}` : check.reason;
    if (row.critical === true) {
      // Preserve a rejected blocking reason independently of the severe, non-blocking route.
      if (row.blocks?.length) appendProgramEvent(ctx, 'intake-decision', { task, outcome: 'rejected', reason: check.confirmed ? 'Critical work is routed to the operator rather than admitted' : check.reason, evidence: check.evidence }, session);
      const config = readConfig(worktree)?.backlog;
      if (!config?.cli) throw new Error('critical intake routing needs a configured backlog CLI');
      if (builtinBacklog(worktree, config)) setRoute({ root: worktree, dir: containedPath(worktree, config.dir), rel: config.dir, operator: config.operator ?? 'operator' }, task, 'ops', reason.trim());
      else {
        const route = spawnSync('/bin/sh', ['-c', `${config.cli} route "$1" ops --detail "$2"`, 'orbit-intake', task, reason.trim()], { cwd: worktree, env: options.env ?? process.env, encoding: 'utf8', timeout: options.timeoutMs ?? 120_000 }); // safety-allow: trusted configured CLI; discovery values are positional arguments
        if (route.status !== 0) throw new Error(`critical intake route failed: ${route.stderr || route.stdout || route.error?.message || route.signal}`);
      }
      outcome = 'critical'; detail = `${reason.trim()}: critical task routed as ops`;
    }
    const ruling = appendProgramEvent(ctx, 'intake-decision', { task, outcome, reason: detail, evidence: check.evidence }, session);
    ctx.state.intake_verified ??= {};
    ctx.state.intake_verified[task] = { fingerprint: intakeFingerprint(ctx, row), outcome, program_sha256: ctx.state.program_sha256 };
    saveState(ctx);
    return ruling;
  });
}
