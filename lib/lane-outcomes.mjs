// lane-outcomes.mjs: one verdict per task for its newest lane run, derived on read (EN-MWEN51OK3GDY). A lane is one
// dispatched session working one task. Nothing here is written when a lane ends: the verdict is classified from the
// records the launchers already leave, so it cannot be lost in a crash, needs no pull request and no CI run, and works
// in an adopting project whose own backlog CLI has no `route` verb (docs/CONFIG.md, the required verbs): none of it
// calls the project's backlog CLI.
//
// Read from, under <state> ($ORBIT_STATE_DIR, else <main checkout>/.orbit):
//   dispatch/<run>/         a headless dispatch (ops/dispatch_headless.mjs): run.json, exit.json, final.md, final.json
//   drain/<id>/attempts.jsonl   a drain's attempts (ops/drain.mjs). An attempt and its headless run are one run, joined
//                           by run id and never counted twice: the run's verdict carries the attempt number. An attempt
//                           that left no run folder (refused, not launched, the folder since removed) is read alone.
//   dispatch-bg/<launch>.json   a Claude background launch and its observed terminal job state
//   mirror/<worktree>-<hash>/record.json   a Mirror tab launch and its turn outcome
//   dispatch-tab/<launch>.json  an interactive dispatch's exit, written by the tab wrapper (ops/dispatch_tab.mjs)
//
// The verdicts:
//   running    its monitor lives (a silent run is still running)
//   crashed    the monitor's pid is gone or reused and no exit.json exists
//   failed     a non-zero exit code, a signal, Mirror's failed or interrupted turn (its failure is passed through), or
//              a drain launch that was refused
//   unlanded   exit 0, but the worktree holds uncommitted or unpushed work and no pull request is known
//   ended      exit 0 otherwise: a pushed, clean branch, or a pull request named by final.json or the open-PR cache
//   unknown    a record that cannot be read (a torn line in attempts.jsonl, an unreadable run.json or exit.json, a run
//              folder that vanished during the read, a worktree whose state was not supplied, a worktree that is gone
//              with nothing proving its branch landed), with the reason. An unreadable record is never `ended`.
//
// Only a task's newest run counts; an older failure is history. `needs_operator` is true for crashed, failed, unlanded
// and unknown, and a verdict clears (needs_operator false, `cleared` says why) when the task reads DONE on the base, or
// when its worktree is gone and its branch landed. A newer run of the task replaces the verdict. A task id the supplied
// backlog rows do not hold is still listed, `orphaned`.
//
// The reader is pure over its inputs: it reads the state folder and asks `probe` for a live monitor's command line
// (ps, as `orbit dispatch status` does), makes no network call, runs no git and writes nothing. The caller supplies
// what is outside the state folder: the worktrees' facts, the backlog rows and the open pull requests it has cached.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { commandOf, runState } from './dispatch-state.mjs';
import { readStateRecord } from './state-record.mjs';
import { isMirrorCommand } from '../ops/mirror_dispatch.mjs';
import { JOB_DONE, JOB_FAILED, JOB_LIVE, jobsRoot, readJob } from '../ops/dispatch_bg.mjs';

export const VERDICTS = ['running', 'crashed', 'failed', 'unlanded', 'ended', 'unknown'];
const NEEDS_OPERATOR = new Set(['crashed', 'failed', 'unlanded', 'unknown']);
/** Folders and files whose names do not say their task are read up to this many per source, newest name first. */
export const SCAN_LIMIT = 200;

// A launch names its record <task id, lower case>-<UTC stamp>-<suffix>, so the name alone orders a task's runs.
const NAMED = /^([a-z]+-[0-9a-z]{12})-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z-[0-9a-z]+$/;
const named = (name) => {
  const m = NAMED.exec(name); // safety-allow: regular-expression match, no child process
  return m ? { task: m[1].toUpperCase(), at: `${m[2]}-${m[3]}-${m[4]}T${m[5]}:${m[6]}:${m[7]}.000Z` } : null;
};

/** { value } for a parsed file, { missing: true } when it is not there, else { error }. Never throws. */
function json(file) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? { missing: true } : { error: e.code ?? e.message }; }
  try { return { value: JSON.parse(text) }; } catch { return { error: 'not valid JSON' }; }
}
const there = (path) => { try { statSync(path); return true; } catch { return false; } };
const names = (dir, keep) => {
  try { return { list: readdirSync(dir, { withFileTypes: true }).filter(keep).map((d) => d.name) }; }
  catch (e) { return e.code === 'ENOENT' ? { list: [] } : { list: [], error: e.code ?? e.message }; }
};

/**
 * Which of a source's names to read: for each task a name states, only its newest; of the names that state none, the
 * newest SCAN_LIMIT by name. So hundreds of old run folders cost one read per task.
 */
function newest(list, limit, readTies = false) {
  const byTask = new Map(), other = [];
  for (const name of list) {
    const n = named(name.replace(/\.json$/, ''));
    if (!n) other.push(name);
    else if (!byTask.has(n.task) || byTask.get(n.task).at < n.at) byTask.set(n.task, { names: [name], at: n.at });
    else if (readTies && byTask.get(n.task).at === n.at) byTask.get(n.task).names.push(name);
  }
  return [...[...byTask.values()].flatMap((x) => x.names), ...other.sort().reverse().slice(0, limit)];
}

const blank = (fields) => ({
  task: null, verdict: 'unknown', reason: null, run: null, source: null, provider: null, exit_code: null, signal: null,
  started: null, ended: null, worktree: null, branch: null, session: null, attempt: null, drain: null, failure: null, pr: null, ...fields,
});

/** An exit record's reading: Mirror's adapter state where it wrote one, else the code and signal. */
function exitOf(exit) {
  const failure = exit.failure ?? null;
  const why = failure && typeof failure === 'object' ? [failure.kind, failure.message].filter(Boolean).join(': ') : failure ? String(failure) : null;
  if (typeof exit.state === 'string') {
    return exit.state === 'answered' ? { ok: true } : { verdict: 'failed', failure, reason: why ?? `the turn ended ${exit.state}` };
  }
  if (exit.signal) return { verdict: 'failed', failure, reason: why ?? `ended by ${exit.signal}` };
  if (!Number.isInteger(exit.code)) return { verdict: 'unknown', failure, reason: 'exit.json holds no exit code' };
  return exit.code === 0 ? { ok: true } : { verdict: 'failed', failure, reason: why ?? `exit ${exit.code}` };
}

/** One headless run folder. `ok` marks an exit 0 whose verdict waits on the worktree's facts (settle). */
function headless(root, name, { probe, now }) {
  const dir = join(root, name), stated = named(name);
  const base = { run: name, source: 'headless', task: stated?.task ?? null, started: stated?.at ?? null };
  const run = json(join(dir, 'run.json'));
  if (!run.value || typeof run.value !== 'object') {
    const reason = !there(dir) ? 'the run folder vanished during the read' : run.missing ? 'run.json is missing' : `run.json is unreadable (${run.error ?? 'not an object'})`;
    return blank({ ...base, reason });
  }
  const exit = json(join(dir, 'exit.json'));
  let last = 0;
  for (const f of names(dir, () => true).list) { try { last = Math.max(last, statSync(join(dir, f)).mtimeMs); } catch { /* gone */ } }
  const files = { exit: exit.value ?? null, final: there(join(dir, 'final.md')), last: last || null };
  const s = runState({ dir, run: run.value, files, command: files.exit || files.final || exit.error ? null : probe(run.value.pid), now });
  const record = readStateRecord(dir);
  const out = blank({ ...base, run: s.id, task: s.task ?? base.task, provider: s.provider, worktree: s.worktree, session: s.session, started: s.started ?? base.started,
    exit_code: s.exit_code, signal: files.exit?.signal ?? null, ended: files.exit?.ended ?? null, pr: record.state === 'valid' ? record.record.pr : null });
  if (!there(dir)) return { ...out, reason: 'the run folder vanished during the read' };
  if (exit.error || (exit.value !== undefined && (exit.value === null || typeof exit.value !== 'object'))) return { ...out, reason: `exit.json is unreadable (${exit.error ?? 'not an object'})` };
  if (s.state === 'running' || s.state === 'silent') return { ...out, verdict: 'running', reason: s.state === 'silent' ? `nothing logged for ${s.silent_minutes}m` : null };
  if (s.state === 'unknown') return { ...out, reason: 'its pid lives but ps cannot read it' };
  if (s.state === 'crashed') return { ...out, verdict: 'crashed', reason: 'its monitor is gone and it left no exit.json' };
  if (!files.exit) return { ...out, reason: 'final.md is written but exit.json is not' };
  const read = exitOf(files.exit);
  return { ...out, failure: read.failure ?? null, ...(read.ok ? { ok: true } : { verdict: read.verdict, reason: read.reason }) };
}

/** Every drain's attempt rows, in file order, with a line that does not parse kept as { torn: true } (and its task, where the text still names one). */
function attempts(root) {
  const out = [];
  const drains = names(root, (d) => d.isDirectory());
  if (drains.error) out.push({ torn: true, drain: null, task: null, reason: `the drain folder is unreadable (${drains.error})` });
  for (const drain of drains.list) {
    let text;
    try { text = readFileSync(join(root, drain, 'attempts.jsonl'), 'utf8'); }
    catch (e) { if (e.code !== 'ENOENT') out.push({ torn: true, drain, task: null, reason: `attempts.jsonl is unreadable (${e.code ?? e.message})` }); continue; }
    let at = null;
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      let row = null;
      try { row = JSON.parse(line); } catch { /* torn */ }
      if (row && typeof row === 'object' && typeof row.task === 'string') { at = row.at ?? at; out.push({ ...row, drain }); continue; }
      const task = /"task"\s*:\s*"([^"]+)"/.exec(line)?.[1] ?? null; // safety-allow: regular-expression match, no child process
      // A torn line is the append in flight, so it is that drain's newest row: it sorts after the last row read.
      out.push({ torn: true, drain, task, at, after: true, reason: 'a torn line in attempts.jsonl' });
    }
  }
  return out;
}

/** A drain attempt that has no run folder to read. */
function attemptAlone(a) {
  const base = { task: a.task, source: 'drain', drain: a.drain, run: a.run ?? null, attempt: a.attempt ?? null, provider: a.provider ?? null,
    worktree: a.worktree ?? null, branch: a.branch ?? null, started: a.at ?? null, ended: a.ended ?? null, exit_code: a.exit_code ?? null, after: Boolean(a.after) };
  if (a.torn) return blank({ ...base, reason: a.reason });
  const gone = a.run ? 'its run folder is gone' : null;
  switch (a.outcome) {
    case 'refused': case 'not-launched': return blank({ ...base, unlaunched: true, verdict: 'failed', reason: a.detail ?? `the launch was ${a.outcome}` });
    case 'landed': return blank({ ...base, verdict: 'ended' });
    case 'ended':
      if (a.exit_code === 0) return blank({ ...base, ok: true });
      return Number.isInteger(a.exit_code) ? blank({ ...base, verdict: 'failed', reason: `exit ${a.exit_code}` }) : blank({ ...base, reason: a.detail ?? gone ?? 'the attempt ended with no exit code' });
    case 'launching': return blank({ ...base, reason: 'the launch was recorded, but no run' });
    case 'live': return blank({ ...base, reason: gone ?? 'the attempt is live, but names no run' });
    default: return blank({ ...base, reason: `attempts.jsonl holds an outcome this reader does not know (${a.outcome ?? 'none'})` });
  }
}

/** One interactive exit record (ops/dispatch_tab.mjs). */
function tab(root, name) {
  const id = name.replace(/\.json$/, ''), stated = named(id);
  const base = { run: id, source: 'tab', task: stated?.task ?? null, started: stated?.at ?? null };
  const rec = json(join(root, name));
  const r = rec.value;
  if (!r || typeof r !== 'object') return blank({ ...base, reason: rec.missing ? 'the exit record vanished during the read' : `the exit record is unreadable (${rec.error ?? 'not an object'})` });
  const out = blank({ ...base, run: r.id ?? id, task: typeof r.task === 'string' ? r.task : base.task, provider: r.provider ?? null, worktree: r.worktree ?? null,
    session: r.session ?? null, started: r.started ?? base.started, ended: r.ended ?? null, exit_code: Number.isInteger(r.exit_code) ? r.exit_code : null, signal: r.signal ?? null });
  if (out.signal) return { ...out, verdict: 'failed', reason: `ended by ${out.signal}` };
  if (out.exit_code === null) return { ...out, reason: 'the exit record holds no exit code' };
  return out.exit_code === 0 ? { ...out, ok: true } : { ...out, verdict: 'failed', reason: `exit ${out.exit_code}` };
}

const taskIn = value => /\b[A-Z]+-[0-9A-Z]{12}\b/.exec(String(value ?? '').toUpperCase())?.[0] ?? null; // safety-allow: regular-expression match, no child process

/** Mirror owns one launch record per worktree, including its exec outcome and later interactive pid. */
function mirror(root, name, { probe, worktrees }) {
  const tree = worktrees.find(w => `${basename(w.path)}-${createHash('sha1').update(resolve(w.path)).digest('hex').slice(0, 8)}` === name);
  let at = null;
  try { at = statSync(join(root, name, 'record.json')).mtime.toISOString(); } catch { try { at = statSync(join(root, name)).mtime.toISOString(); } catch { /* vanished */ } }
  const base = { source: 'mirror', run: name, task: taskIn(tree?.branch), worktree: tree?.path ?? null, started: at };
  const rec = json(join(root, name, 'record.json')), r = rec.value;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return blank({ ...base, reason: rec.missing ? 'the Mirror launch record is missing' : `the Mirror launch record is unreadable (${rec.error ?? 'not an object'})` });
  if ((r.task != null && typeof r.task !== 'string') || (r.worktree != null && typeof r.worktree !== 'string')) return blank({ ...base, reason: 'the Mirror launch record has invalid task or worktree fields' });
  const out = blank({ ...base, task: r.task ?? base.task, worktree: r.worktree ?? base.worktree, provider: r.provider ?? null,
    session: r.session ?? null, started: ms(r.started) >= ms(r.prepared) ? r.started ?? base.started : r.prepared, ended: r.ended ?? r.exec?.ended ?? null,
    exit_code: r.exec?.exit?.code ?? null, signal: r.exec?.exit?.signal ?? null });
  if (!['prepared', 'exec', 'interactive', 'ended', 'failed'].includes(r.phase)) return { ...out, reason: 'the Mirror launch record holds no known phase' };
  if (r.pid && !['ended', 'failed'].includes(r.phase)) {
    const command = probe(r.pid);
    if (command === undefined) return { ...out, reason: 'its Mirror pid lives but ps cannot read it' };
    if (command && isMirrorCommand(command)) return { ...out, verdict: 'running' };
  }
  if (r.exec?.state && ['answered', 'failed', 'interrupted'].includes(r.exec.state)) {
    const read = exitOf(r.exec);
    return { ...out, failure: read.failure ?? null, ...(read.ok ? { ok: true } : { verdict: read.verdict, reason: read.reason }) };
  }
  return { ...out, reason: r.phase === 'prepared' ? 'the Mirror launch is prepared but has not started' : 'the Mirror launch record holds no terminal turn outcome' };
}

/** Claude's launch is durable even after its job registry is pruned. Only a recorded terminal state proves an end. */
function background(root, name, jobs) {
  const id = name.replace(/\.json$/, ''), stated = named(id);
  const base = { source: 'background', provider: 'claude', run: id, task: stated?.task ?? null, started: stated?.at ?? null };
  const rec = json(join(root, name)), r = rec.value;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return blank({ ...base, reason: rec.missing ? 'the background launch record is missing' : `the background launch record is unreadable (${rec.error ?? 'not an object'})` });
  if ((r.task != null && typeof r.task !== 'string') || (r.worktree != null && typeof r.worktree !== 'string')) return blank({ ...base, reason: 'the background launch record has invalid task or worktree fields' });
  const out = blank({ ...base, task: r.task ?? base.task, worktree: r.worktree ?? null, started: r.started ?? base.started, ended: r.ended ?? null, session: r.session ?? r.job?.sessionId ?? null, job_id: r.job_id ?? null });
  if (Number.isInteger(r.launch_exit_code) && r.launch_exit_code !== 0) return { ...out, verdict: 'failed', exit_code: r.launch_exit_code, reason: `claude --bg launch exited ${r.launch_exit_code}` };
  if (r.launch_exit_code !== 0) return { ...out, reason: 'the background launch has not recorded its result' };
  if (typeof r.job_id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(r.job_id)) return { ...out, reason: 'the background launch holds no valid job id' };
  const savedTerminal = JOB_DONE.has(r.job?.state) || JOB_FAILED.has(r.job?.state);
  const read = savedTerminal ? { job: r.job } : readJob(jobs, r.job_id);
  if (read.error) return { ...out, reason: `the Claude job entry is unreadable (${read.error})` };
  const job = read.job ?? (savedTerminal ? r.job : null);
  if (!job) return { ...out, reason: r.observation_error ?? 'the Claude job entry is missing and no terminal state was recorded' };
  if (r.job?.sessionId && job.sessionId !== r.job.sessionId) return { ...out, reason: 'the Claude job id now names another session' };
  const fields = { ...out, session: job.sessionId ?? out.session, ended: r.ended ?? job.ended ?? null };
  if (JOB_DONE.has(job.state)) return { ...fields, ok: true };
  if (JOB_FAILED.has(job.state)) {
    const failure = job.failure ?? null;
    return { ...fields, verdict: 'failed', failure, reason: failure && typeof failure === 'object' ? [failure.kind, failure.message].filter(Boolean).join(': ') || `the Claude job ended ${job.state}` : failure ? String(failure) : `the Claude job ended ${job.state}` };
  }
  return JOB_LIVE.has(job.state) ? { ...fields, verdict: 'running' } : { ...fields, reason: `the Claude job holds an unknown state (${job.state})` };
}

const ms = (iso) => { const t = Date.parse(iso ?? ''); return Number.isFinite(t) ? t : -Infinity; };

/**
 * laneOutcomes({ state, worktrees, tasks, prs }): one verdict per task, sorted by task id; a record that names no
 * task is listed with task null.
 *   state      the state folder
 *   worktrees  [{ path, branch, dirty, unpushed, gone, landed }]: each task worktree's facts as the caller read them:
 *              the counts of uncommitted files and unpushed commits (null when unreadable), `gone` when the folder is
 *              no longer a worktree, `landed` when its branch is on the base
 *   tasks      [{ id, status }] as the base holds them (every task, closed ones too), or null when not read
 *   prs        the open pull requests the caller has cached: [{ number, branch, ids }]
 *   jobs       optional Claude job registry folder; defaults to ~/.claude/jobs for recorded background launches
 *   probe      pid → its command line, null when no process has it, undefined when ps cannot say (commandOf)
 * Each verdict: task, verdict, reason, needs_operator, cleared, orphaned, run, source (headless, drain, tab, mirror or background),
 * provider, exit_code, signal, started, ended, worktree, branch, session, dirty, unpushed, attempt, drain, failure, pr.
 */
export function laneOutcomes({ state, worktrees = [], tasks = null, prs = [], probe = commandOf, now = Date.now(), limit = SCAN_LIMIT, jobs } = {}) {
  if (!state) throw new TypeError('laneOutcomes needs the state folder');
  const dispatch = join(state, 'dispatch'), tabs = join(state, 'dispatch-tab');
  const found = [];

  const runs = names(dispatch, (d) => d.isDirectory());
  if (runs.error) found.push(blank({ source: 'headless', reason: `the dispatch folder is unreadable (${runs.error})` }));
  const rows = attempts(join(state, 'drain'));
  // An attempt and its run are one run: the run's verdict carries the attempt, and the attempt is not read again.
  const byRun = new Map(rows.filter((a) => a.run).map((a) => [a.run, a]));
  const folders = new Set(runs.list);
  for (const name of newest(runs.list, limit)) {
    const v = headless(dispatch, name, { probe, now });
    const a = byRun.get(v.run) ?? byRun.get(name);
    found.push(a ? { ...v, attempt: a.attempt ?? null, drain: a.drain, worktree: v.worktree ?? a.worktree ?? null, branch: a.branch ?? null } : v);
  }
  for (const a of rows) if (!a.run || !folders.has(a.run)) found.push(attemptAlone(a));

  const records = names(tabs, (d) => d.isFile() && d.name.endsWith('.json'));
  if (records.error) found.push(blank({ source: 'tab', reason: `the dispatch-tab folder is unreadable (${records.error})` }));
  for (const name of newest(records.list, limit)) found.push(tab(tabs, name));

  const mirrors = names(join(state, 'mirror'), d => d.isDirectory());
  if (mirrors.error) found.push(blank({ source: 'mirror', reason: `the mirror folder is unreadable (${mirrors.error})` }));
  for (const name of newest(mirrors.list, limit)) found.push(mirror(join(state, 'mirror'), name, { probe, worktrees }));

  const bg = join(state, 'dispatch-bg'), launches = names(bg, d => d.isFile() && d.name.endsWith('.json'));
  if (launches.error) found.push(blank({ source: 'background', reason: `the dispatch-bg folder is unreadable (${launches.error})` }));
  // A background client can return within a second: compare the tied records' millisecond start times.
  for (const name of newest(launches.list, limit, true)) found.push(background(bg, name, jobs ?? jobsRoot()));
  // A supplied registry can identify a missing launch, but cannot replace the evidence that the launch should hold.
  if (jobs) for (const id of names(jobs, d => d.isDirectory()).list.sort().reverse().slice(0, limit)) {
    const { job } = readJob(jobs, id);
    const task = taskIn(job?.name), tree = task && worktrees.find(w => !w.gone && taskIn(w.branch) === task);
    if (!tree || (job.cwd && resolve(job.cwd) !== resolve(tree.path)) || found.some(v => v.source === 'background' && (v.job_id === id || v.task === task))) continue;
    let at = job.started ?? null;
    if (!at) try { at = statSync(join(jobs, id, 'state.json')).mtime.toISOString(); } catch { /* vanished */ }
    found.push(blank({ source: 'background', provider: 'claude', task, worktree: tree.path, session: job.sessionId ?? null,
      started: at, reason: 'the background launch record is missing' }));
  }

  // Only the newest run of a task counts. Records are compared by their start; a torn attempt line sorts after its drain's rows.
  const latest = new Map(), launched = new Map(), loose = [];
  function keepNewest(records, v) {
    const prev = records.get(v.task);
    if (!prev || ms(v.started) > ms(prev.started)
        || (ms(v.started) === ms(prev.started) && (v.after || !prev.after))) records.set(v.task, v);
  }
  for (const v of found) {
    if (!v.task) { loose.push(v); continue; }
    keepNewest(latest, v);
    if (v.run && !v.unlaunched) keepNewest(launched, v);
  }

  const trees = new Map(worktrees.map((w) => [resolve(w.path), w]));
  const status = tasks ? new Map(tasks.map((t) => [t.id, t.status])) : null;
  const settle = ({ ok, after, unlaunched, ...v }) => {
    // A refusal owns the verdict. Its predecessor supplies the location the operator can resume.
    const previous = unlaunched && !v.run && !v.worktree ? launched.get(v.task) : null;
    if (previous) Object.assign(v, { run: previous.run, worktree: previous.worktree, branch: previous.branch });
    const tree = v.worktree ? trees.get(resolve(v.worktree)) ?? null : null;
    const branch = v.branch ?? tree?.branch ?? null;
    const open = v.task ? prs.find((p) => (branch && p.branch === branch) || p.ids?.includes(v.task)) : null;
    const out = { ...v, branch, pr: v.pr ?? open?.number ?? previous?.pr ?? null, dirty: tree?.dirty ?? null, unpushed: tree?.unpushed ?? null };
    if (ok) {
      // The dirty and unpushed tests are clean-up's resume rule (ops/clean_view.mjs rowAction): either one is work to keep.
      if (out.pr !== null) out.verdict = 'ended';
      else if (!tree) Object.assign(out, { verdict: 'unknown', reason: "the worktree's state was not supplied" });
      else if (tree.gone && tree.landed) out.verdict = 'ended';
      else if (out.dirty === null || out.unpushed === null) Object.assign(out, { verdict: 'unknown', reason: tree.gone ? 'the worktree is gone and its branch is not known to have landed' : "the worktree's state could not be read" });
      else if (out.dirty > 0 || out.unpushed > 0) Object.assign(out, { verdict: 'unlanded', reason: [out.dirty && `${out.dirty} uncommitted file(s)`, out.unpushed && `${out.unpushed} unpushed commit(s)`].filter(Boolean).join(', ') });
      else out.verdict = 'ended';
    }
    const cleared = status?.get(v.task) === 'DONE' ? 'the task is DONE on the base' : tree?.gone && tree.landed ? 'the worktree is gone and its branch landed' : null;
    return { ...out, needs_operator: NEEDS_OPERATOR.has(out.verdict) && !cleared, cleared: NEEDS_OPERATOR.has(out.verdict) ? cleared : null,
      orphaned: status && v.task ? !status.has(v.task) : null };
  };
  return [...[...latest.values()].sort((a, b) => a.task.localeCompare(b.task)), ...loose].map(settle);
}
