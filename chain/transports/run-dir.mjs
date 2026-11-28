// File events are the protocol. This adapter only reads an ended session in a bounded fork.
import { existsSync, readFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { transcriptCandidates } from '../context-pct.mjs';
import { readUsage } from '../usage.mjs';
import { chainConfig } from '../plan-check.mjs';
import { prepareUnattended } from '../../lib/router/unattended.mjs';

export function readSession(id, { cwd, costUsd = null, env = process.env } = {}) {
  const transcript = transcriptCandidates(id, { main: cwd, cwd, env }).find(existsSync) ?? null;
  return { id, cwd, transcript, costUsd: (transcript && readUsage(readFileSync(transcript, 'utf8'))?.cost_usd) ?? costUsd };
}

/** Stop only guards belonging to this fork. A failed kill is a failed hook, never silently ignored. */
export function stopForkGuard(forkId, { probe = spawnSync, kill = process.kill } = {}) {
  if (!/^[0-9a-f-]{36}$/i.test(forkId)) throw new Error('invalid fork id');
  const r = probe('pgrep', ['-f', `cozempic.*guard.*${forkId}`], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
  if (r.status === 1) return;
  if (r.status !== 0) throw new Error(`could not inspect fork SessionStart guard: ${JSON.stringify({ status: r.status, error: r.error?.message, stdout: r.stdout, stderr: r.stderr })}`);
  for (const value of r.stdout.trim().split(/\s+/)) {
    const pid = Number(value);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    try { kill(pid, 'SIGTERM'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
  }
}

/** One bounded child, with a guard sweep throughout startup and after every exit path. */
export function runFork(args, { cwd, timeoutMs, forkId, stopGuard = stopForkGuard }) {
  const modelIndex = args.indexOf('--model');
  const routed = prepareUnattended({ dir: cwd, run: forkId, role: 'coordinate', fixed: { harness: 'claude', model: modelIndex >= 0 ? args[modelIndex + 1] : null, effort: null },
    // A fork inherits an existing engine snapshot; changing it requires explicit recovery/replan.
    ownModel: true, args, summary: 'Bounded background coordination turn', scope: [cwd] });
  args = routed.args;
  return new Promise(resolve => {
    const env = { ...routed.env, CI: 'true' };
    for (const key of ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CHAIN_SESSION_ID', 'CHAIN_PROGRAM_SESSION_ID', 'ORBIT_SESSION_ROLE']) delete env[key];
    let child, stdout = '', stderr = '', guardError = null, timedOut = false;
    let timer, watcher;
    const terminate = () => {
      // Own a process group: a hook child inheriting stdout must not keep close pending past the deadline.
      if (!child?.pid) return;
      try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') child.kill('SIGKILL'); }
    };
    const sweep = () => { try { stopGuard(forkId); } catch (e) { guardError = e.message; terminate(); } };
    const finish = (code, error = null) => {
      clearTimeout(timer); clearInterval(watcher); sweep();
      routed.finish({ outcome: code === 0 ? 'exited-successfully' : 'failed' });
      resolve({ code, stdout, stderr, guardError, timedOut, error, started: Boolean(child?.pid) });
    };
    try { child = spawn('claude', args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { finish(null, e.message); return; }
    // Cap output as well as time. A fork is an answer, never an unbounded stream.
    child.stdout.on('data', data => { stdout += data; if (stdout.length > 4 * 1024 * 1024) { stderr = 'fork output limit exceeded'; terminate(); } });
    child.stderr.on('data', data => { stderr = (stderr + data).slice(-16_384); });
    child.on('error', e => { stderr = e.message; });
    child.on('close', code => finish(code));
    timer = setTimeout(() => { timedOut = true; terminate(); }, Math.max(1, timeoutMs));
    watcher = setInterval(sweep, 250);
  });
}

/** resume({engine, session: {id,cwd,transcript,costUsd}, forkId, prompt, budgetUsd, timeoutMs})
 * budgetUsd is cumulative (inherited spend + allowance); returned costUsd is incremental.
 * Dependencies are injectable; no transport retries or protocol writes happen here.
 */
export async function resume({ engine, session, forkId, prompt, budgetUsd, timeoutMs }, { execute = runFork, stopGuard = stopForkGuard } = {}) {
  let answer = { outcome: 'hook-failed', text: 'fork exited before answering', forkSessionId: null, costUsd: null };
  try {
    const name = typeof engine === 'string' ? engine : engine.provider ?? engine.name ?? (/^(claude-|opus|sonnet|haiku|fable)/.test(engine.model ?? '') ? 'claude' : engine.model ?? 'unknown');
    if (name !== 'claude' || engine.capabilities?.resume === false) return Object.assign(answer, { outcome: 'unavailable', text: `${name} has no resume capability` });
    if (!session.transcript) return Object.assign(answer, { outcome: 'no-transcript', text: 'agent transcript was not found' });
    if (!Number.isFinite(session.costUsd) || session.costUsd < 0) return Object.assign(answer, { outcome: 'budget-exhausted', text: 'inherited transcript cost is unknown; cannot bound fork spend' });
    if (!(budgetUsd > session.costUsd)) return Object.assign(answer, { outcome: 'budget-exhausted', text: 'no question allowance remains' });
    if (!(timeoutMs > 0)) return Object.assign(answer, { outcome: 'late', text: 'question deadline passed before resume' });
    const args = ['-p', '--resume', session.id, '--fork-session', '--session-id', forkId,
      '--output-format', 'json', '--max-budget-usd', String(budgetUsd), '--tools', '',
      '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--disable-slash-commands'];
    if (engine.model) args.push('--model', engine.model);
    args.push('--', prompt);
    answer.forkSessionId = forkId;
    const r = await execute(args, { cwd: session.cwd, timeoutMs, forkId, stopGuard });
    if (r.started === false) answer.forkSessionId = null;
    let result;
    try { result = JSON.parse(r.stdout); } catch { /* an interrupted or refused fork has no result */ }
    const resultText = typeof result?.result === 'string' ? result.result : null;
    if (Number.isFinite(result?.total_cost_usd)) answer.costUsd = Math.round((result.total_cost_usd - session.costUsd) * 1e6) / 1e6;
    if (r.timedOut) { answer.outcome = 'late'; answer.text = resultText || 'fork exceeded the question deadline'; }
    else if (/no conversation found|session not found/i.test(`${r.stderr ?? ''} ${r.stdout ?? ''}`)) { answer.outcome = 'no-transcript'; answer.text = 'agent transcript could not be resumed'; }
    else if (r.guardError) answer.text = `fork SessionStart guard: ${r.guardError}`;
    else if (result?.subtype === 'error_max_budget_usd' || result?.terminal_reason === 'budget_exhausted') {
      answer.outcome = 'budget-exhausted'; answer.text = resultText || 'fork budget exhausted';
    } else if (r.code === 0 && !result?.is_error && typeof result?.result === 'string' && result.result.trim()) {
      answer.outcome = 'answered'; answer.text = result.result;
    } else answer.text = resultText || r.error || r.stderr || answer.text;
  } catch (e) { answer.text = e.message; }
  finally {
    // Also runs for unavailable engines, missing transcripts and launch exceptions.
    try { stopGuard(forkId); } catch (e) { answer.outcome = 'hook-failed'; answer.text = `fork SessionStart guard: ${e.message}`; }
  }
  return answer;
}

/** Optional future idle wake-up; never carry protocol content over messaging. */
export async function nudge({ transport = chainConfig().transport, send } = {}) {
  if (!transport.nudge || !send) return false;
  await send('check the run dir');
  return true;
}
