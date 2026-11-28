// One bounded native CLI session, separate from the parent's model session. Never relax an inherited sandbox.
import { providerEnv } from './provider-key.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { readParent, beginChild, reconcileChild, finishChild, independentChildEvidence, childBrief } from './children.mjs';
import { readActivation } from './activation.mjs';
import { codexLaunch, claudeLaunch, observedCodex, observedClaude, launchReceipt } from './launch.mjs';
import { codexTranscript, jsonLines } from '../../chain/codex.mjs';
import { assertWriter, takeWriter, releaseWriter, prepareWriter, publishPatch } from './child-writer.mjs';
import { requireProjectGuards } from './project-guards.mjs';
import { check, writeHold } from './supervisor.mjs';
import { evaluate } from './acceptance.mjs';
import { privateRouterDir } from './gates.mjs';

/** Read only completed agent output, never tool output, reasoning or a partial item. */
export function finalChildMessage(harness, rows) {
  let message = null;
  for (const row of rows) {
    let text = null;
    if (harness === 'codex' && row.type === 'item.completed' && row.item?.type === 'agent_message'
      && (!row.item.phase || row.item.phase === 'final_answer')) text = row.item.text;
    if (harness === 'claude' && row.type === 'result' && row.subtype === 'success' && !row.is_error) text = row.result;
    if (typeof text === 'string' && text.trim()) message = text;
  }
  return message;
}

export function managedChildText(result) {
  if (result.hold) return [`State: held`, `${result.hold.failure.code}: ${result.hold.failure.detail}`,
    ...(result.artifact ? [`Artifact: ${result.artifact}`, `Receipt: ${result.receipt.observation}`] : [])].join('\n') + '\n';
  return [`State: ${result.state}`, `Artifact: ${result.artifact}`, ...(result.patch ? [`Patch: ${result.patch}`, `Base: ${result.base_commit}`] : []), `Receipt: ${result.receipt.observation}`,
    `Acceptance: ${result.acceptance.state}`, ...result.acceptance.reasons.map(r => `  ${r.code}: ${r.detail}`),
    `Exit code: ${result.exit_code ?? 'unknown'}`, ...(result.failure ? [`Failure: ${result.failure}`] : []),
    result.final_message_status === 'available' ? `Final message:\n${result.final_message}` : 'Final message: missing (no final agent message in the run JSONL)'].join('\n') + '\n';
}

const waiting = (code, detail) => ({ state: 'held', hold: { failure: { code, detail } } });

function writerStopped(pid) {
  if (!pid) return false;
  try { process.kill(-pid, 0); }
  catch (e) { if (e.code === 'ESRCH') return true; }
  return false;
}

// A returned, reaped exec is distinct from its native session identity. A listing hint can only
// reconcile that attempt when the dedicated home's own rollout names the unique writer checkout.
function listedWriter(session, home, workspace) {
  const file = codexTranscript(session, { CODEX_HOME: home });
  if (!file) return null;
  const rows = [...jsonLines(readFileSync(file, 'utf8'))], meta = rows[0];
  if (meta?.type !== 'session_meta' || meta.payload?.id !== session || meta.payload.cwd !== workspace
    || meta.payload.parent_thread_id || meta.payload.source?.subagent) return null;
  return rows;
}

function completeManaged({ parentFile, key, child, root, rows, nativeSession, exitCode, failure, env }, commit) {
  const parent = readParent(parentFile), artifact = join(root, 'artifact.txt'), choice = child.decision.choice;
  const final_message = finalChildMessage(choice.harness, [...jsonLines(readFileSync(artifact, 'utf8'))]);
  if (nativeSession) reconcileChild(parentFile, key, nativeSession);
  const observed = choice.harness === 'codex' ? observedCodex(rows) : observedClaude(rows, readActivation(parent.main, { env })?.builds.claude);
  let patch = null;
  if (child.writer) {
    assertWriter(parent, key, child.writer.token);
    try { patch = publishPatch(root, child, env); }
    catch (e) { failure ??= e.message; }
  }
  const checkEnv = patch ? { ...env, ORBIT_ROUTER_CHILD_PATCH: patch } : env;
  const evidence = independentChildEvidence(parentFile, key, artifact, { env: checkEnv, budgetMs: 60000 });
  return commit(() => {
    const end = finishChild(parentFile, key, { observed, artifact, patch, evidence, env: checkEnv, executionSucceeded: !failure && exitCode === 0 });
    if (child.writer) {
      releaseWriter(parent, key, child.writer.token);
      // Keep the receipt, original stdout and the immutable patch. No later attempt reuses this checkout.
      for (const name of ['workspace', 'repository']) {
        try { rmSync(join(root, name), { recursive: true, force: true }); } catch { /* retain scratch for inspection */ }
      }
    }
    return { ...end, final_message, final_message_status: final_message === null ? 'missing' : 'available', exit_code: exitCode, failure };
  });
}

export function runManagedChild(parentFile, key, { env = process.env, execute = spawnSync, supervise = spawn, reconcile = null } = {}) {
  const parent = readParent(parentFile), prior = parent.children[key];
  if (!prior || prior.spec.mechanism !== 'managed') throw new Error('no qualified managed child decision');
  const writable = !prior.spec.readOnly, choice = prior.decision.choice;
  const router = privateRouterDir(parent.main), holds = join(router, 'holds');
  const attempt = prior.decision.child.reservation, scope = { work: parent.id, attempt, boundary: 'managed-child' };
  const holdPath = join(holds, `${parent.id}-${attempt}.json`);
  const held = () => ({ state: 'held', hold: JSON.parse(readFileSync(holdPath, 'utf8')) });
  if (existsSync(holdPath)) return held();
  const activation = readActivation(parent.main, { env });
  if (!activation) throw new Error('parent activation expired');
  const workerHome = activation.homes[choice.provider ?? 'openai'];
  if (reconcile) {
    if (prior.state !== 'launching' || !prior.writer) return waiting('reconciliation-unavailable', 'no uncertain writer to reconcile');
    const { root } = prior.writer, stopped = join(root, 'stopped.json');
    if (!existsSync(stopped)) return waiting('writer-not-stopped', 'the controller has not confirmed the writer stopped');
    return withLock(stopped + '.lock', () => {
      const rows = listedWriter(reconcile, workerHome, join(root, 'workspace'));
      if (!rows) return waiting('native-session-unconfirmed', 'the native listing does not identify this writer checkout');
      return completeManaged({ parentFile, key, child: prior, root, rows, nativeSession: reconcile, env, ...JSON.parse(readFileSync(stopped, 'utf8')) }, finish => finish());
    });
  }
  if (prior.state === 'launching') return waiting('launch-uncertain', 'reconcile this launch before any retry');
  if (prior.state !== 'reserved') throw new Error('child already launched; reconcile before retry');
  if (writable && existsSync(join(env.HOME, '.codex')) && workerHome && realpathSync(workerHome) === realpathSync(join(env.HOME, '.codex'))) {
    return waiting('worker-home-required', 'a writable Codex child requires a dedicated worker home');
  }
  const children = join(router, 'children');
  mkdirSync(children, { recursive: true, mode: 0o700 });
  const token = writable ? takeWriter(parent, key) : null;
  if (writable && token === null) return waiting('child-writer-busy', 'another managed writer owns this worktree; retry the reserved request after release');
  let root, cwd = parent.dir, adapter, child;
  try {
    root = writable ? mkdtempSync(join(children, 'writer-')) : join(children, `${parent.id}-${attempt}`);
    const assignmentFile = join(root, 'assignment.json');
    adapter = choice.harness === 'codex' ? codexLaunch(choice, { writable, workerHome })
      : choice.harness === 'claude' && !writable ? claudeLaunch(choice, { assignmentFile, depth: 0 }) : { refused: [{ detail: 'managed harness boundary unqualified' }] };
    if (adapter.refused.length) throw new Error(adapter.refused.map(r => r.detail).join('; '));
    if (adapter.assignment) writeAtomic(assignmentFile, `${JSON.stringify({ ...adapter.assignment, status: 'revoked' })}\n`);
    if (writable) {
      cwd = prepareWriter(root, parent, prior, env);
      requireProjectGuards({ harness: choice.harness, main: parent.main, cwd, workerHome, env });
    }
    child = beginChild(parentFile, key, { env, writer: writable ? { token, root } : null });
  } catch (e) {
    if (writable) releaseWriter(parent, key, token);
    throw e;
  }
  const events = join(root, 'events.jsonl'), artifact = join(root, 'artifact.txt');
  const args = choice.harness === 'codex'
    ? ['exec', '--json', '--skip-git-repo-check', '-s', writable ? 'workspace-write' : 'read-only',
      ...(writable ? ['-c', 'sandbox_workspace_write.network_access=false',
        '-c', 'sandbox_workspace_write.writable_roots=[]', '-c', 'sandbox_workspace_write.exclude_slash_tmp=true',
        '-c', 'sandbox_workspace_write.exclude_tmpdir_env_var=true'] : []), '-c', 'approval_policy="never"', ...adapter.args, childBrief(child.spec)]
    : ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'dontAsk',
      '--allowedTools', 'Read,Glob,Grep', '--disallowedTools', 'Write,Edit,Bash,Agent,Task', ...adapter.args, childBrief(child.spec)];
  try {
    writeAtomic(events, '');
    const watcher = supervise(process.execPath, [fileURLToPath(new URL('./supervisor.mjs', import.meta.url)),
      '--controller-pid', String(process.pid), '--events', events, '--expect', 'started', '--deadline-ms', '5000',
      '--evidence', parentFile, '--holds', holds, '--scope', JSON.stringify(scope), '--applied', JSON.stringify(choice)],
    { env, detached: true, stdio: 'ignore' });
    watcher.unref?.();
    appendFileSync(events, `${JSON.stringify({ event: 'started' })}\n`);
    const childEnv = { ...providerEnv(choice.provider, env, { main: parent.main }), ...adapter.env };
    delete childEnv.ORBIT_ROUTER_PARENT;
    const result = execute(choice.harness, args, { cwd, env: childEnv,
      encoding: 'utf8', timeout: 120000, killSignal: 'SIGKILL', detached: true, maxBuffer: 1024 * 1024 });
    if (result.error && result.pid) { try { process.kill(-result.pid, 'SIGKILL'); } catch { /* stopped */ } }
    writeAtomic(artifact, result.stdout ?? '');
    let rows = [...jsonLines(result.stdout ?? '')];
    const nativeSession = choice.harness === 'codex' ? rows.find(r => r.type === 'thread.started')?.thread_id
      : rows.find(r => r.type === 'system' && r.subtype === 'init')?.session_id;
    if (choice.harness === 'codex' && nativeSession) {
      try { rows = [...jsonLines(readFileSync(codexTranscript(nativeSession, childEnv), 'utf8'))]; } catch { /* use this launch's stdout */ }
    }
    if (writable && !writerStopped(result.pid)) throw new Error('writer process group not confirmed stopped');
    const exitCode = result.status, failure = result.error?.code ?? (exitCode !== 0 ? 'native-exit' : null);
    const commit = finish => withLock(events + '.lock', () => {
      if (existsSync(holdPath)) return held();
      const now = Date.now();
      const fault = check({ controllerPid: process.pid, events, expect: 'started', deadlineAt: now, evidence: parentFile, now });
      if (fault?.hold) {
        writeHold(holds, { scope, applied: choice, failure: fault.hold });
        return held();
      }
      const end = finish();
      appendFileSync(events, `${JSON.stringify({ event: 'completed', outcome: end.state })}\n`);
      return end;
    });
    if (writable && !nativeSession) {
      const end = commit(() => ({ ...waiting('launch-uncertain', 'writer stopped without a native id; reconcile its Codex rollout'), artifact,
        receipt: launchReceipt({ harness: choice.harness, requested: choice }), acceptance: evaluate(child.contract, []) }));
      if (end.hold.failure.code === 'launch-uncertain') writeAtomic(join(root, 'stopped.json'), JSON.stringify({ exitCode, failure }));
      return end;
    }
    return completeManaged({ parentFile, key, child, root, rows, nativeSession, exitCode, failure, env }, commit);
  } catch (e) {
    if (!existsSync(holdPath)) writeHold(holds, { scope, applied: choice, failure: { code: 'managed-child-failed', detail: e.message } });
    return held();
  }
}
