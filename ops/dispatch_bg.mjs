#!/usr/bin/env node
// Claude --bg returns before its session ends. Keep the printed job id and copy its terminal job state before
// Claude prunes it. The detached observer only reads that one job and writes this launch's record.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { constants, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isMain } from '../lib/is-main.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';

export const JOB_DONE = new Set(['done', 'completed']);
export const JOB_FAILED = new Set(['failed', 'stopped', 'cancelled', 'canceled', 'error']);
export const JOB_LIVE = new Set(['working', 'running', 'idle', 'blocked', 'pending', 'starting']);
export const jobsRoot = () => join(homedir(), '.claude', 'jobs');
export function readJob(root, id) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id ?? '')) return { error: 'the launch holds no valid job id' };
  try {
    const job = JSON.parse(readFileSync(join(root, id, 'state.json'), 'utf8'));
    return job && typeof job === 'object' && typeof job.state === 'string' ? { job } : { error: 'the job entry holds no state' };
  } catch (e) { return e.code === 'ENOENT' ? { missing: true } : { error: e.code ?? 'not valid JSON' }; }
}
const save = (file, record) => writeAtomic(file, `${JSON.stringify(record, null, 2)}\n`);
const terminal = job => JOB_DONE.has(job?.state) || JOB_FAILED.has(job?.state);

/** Copy a single registry observation. A missing or torn entry never invents a successful end. */
export function observe(file, root = jobsRoot()) {
  const record = JSON.parse(readFileSync(file, 'utf8'));
  if (terminal(record.job)) return false;
  const read = readJob(root, record.job_id);
  if (!read.job) {
    save(file, { ...record, observation_error: read.missing ? 'the job entry is missing before a terminal state was recorded' : `the job entry is unreadable (${read.error})` });
    return false;
  }
  if (record.job?.sessionId && record.job.sessionId !== read.job.sessionId) {
    save(file, { ...record, observation_error: 'the job id now names another session' });
    return false;
  }
  const job = Object.fromEntries(['state', 'sessionId', 'failure', 'ended', 'pid'].filter(key => read.job[key] !== undefined).map(key => [key, read.job[key]]));
  if (JSON.stringify(record.job) === JSON.stringify(job) && !record.observation_error) return !terminal(job) && JOB_LIVE.has(job.state);
  save(file, { ...record, job, session: read.job.sessionId ?? null, observed: new Date().toISOString(),
    ended: terminal(read.job) ? new Date().toISOString() : null, observation_error: null });
  return !terminal(read.job) && JOB_LIVE.has(read.job.state);
}

function printedJob(output, root) {
  // Prefer a printed token that is also a registry id, so changes to the client's surrounding prose are harmless.
  let ids = [];
  try { ids = readdirSync(root); } catch { /* a launch can fail before the registry exists */ }
  const tokens = new Set(output.match(/[a-zA-Z0-9_-]+/g) ?? []);
  const matches = ids.filter(id => tokens.has(id));
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) return null;
  try { const row = JSON.parse(output); if (/^[a-zA-Z0-9_-]+$/.test(row.id ?? '')) return row.id; } catch { /* plain client output */ }
  return /(?:job|agent|session)(?:\s+id)?\s*[:=]\s*([a-zA-Z0-9_-]+)/i.exec(output)?.[1] // safety-allow: regular-expression match, no child process
    ?? (/^[a-zA-Z0-9_-]+$/.test(output.trim()) ? output.trim() : null);
}

async function launch(args) {
  const sep = args.indexOf('--'), opts = args.slice(0, sep), command = args.slice(sep + 1);
  const opt = key => opts[opts.indexOf(key) + 1];
  for (const key of ['--state', '--task', '--worktree']) if (!opts.includes(key) || !opt(key)) throw new Error(`launch needs ${key}`);
  if (sep < 0 || !command.length) throw new Error('launch needs -- <client> <args>');
  const start = new Date(), task = opt('--task'), worktree = resolve(opt('--worktree'));
  const id = `${task.toLowerCase()}-${start.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')}-${randomUUID().slice(0, 8)}`;
  const file = join(resolve(opt('--state')), 'dispatch-bg', `${id}.json`);
  let record = { id, task, worktree, provider: 'claude', started: start.toISOString(), ended: null, job_id: null, job: null, launch_exit_code: null };
  save(file, record); // Even a killed wrapper leaves a launch, never a fabricated completion.
  let output = '';
  const child = spawn(command[0], command.slice(1), { stdio: ['inherit', 'pipe', 'pipe'] });
  for (const [stream, sink] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) stream.on('data', chunk => {
    if (output.length < 1024 * 1024) output += chunk.toString();
    sink.write(chunk);
  });
  const code = await new Promise(resolveCode => {
    child.once('error', error => { process.stderr.write(`dispatch-bg: ${error.message}\n`); resolveCode(1); });
    child.once('close', (code, signal) => resolveCode(code ?? 128 + (constants.signals[signal] ?? 1)));
  });
  const root = jobsRoot();
  record = { ...record, job_id: printedJob(output, root), launch_exit_code: code };
  save(file, record);
  if (!code && observe(file, root)) {
    const watcher = spawn(process.execPath, [import.meta.filename, 'watch', file, root], { detached: true, stdio: 'ignore' });
    watcher.on('error', error => save(file, { ...JSON.parse(readFileSync(file, 'utf8')), observation_error: `the job observer could not start (${error.message})` }));
    watcher.unref();
  }
  return code;
}

if (isMain(import.meta.url)) {
  try {
    if (process.argv[2] === 'launch') process.exitCode = await launch(process.argv.slice(3));
    else if (process.argv[2] === 'watch') { while (observe(process.argv[3], process.argv[4])) await delay(1000); }
    else throw new Error('expected launch or watch');
  } catch (e) { process.stderr.write(`dispatch-bg: ${e.message}\n`); process.exitCode = 1; }
}
