#!/usr/bin/env node
// The acceptance-evidence audit (docs/BATCH.md, "Acceptance evidence"; docs/research/acceptance-evidence.md, audit R).
// CI runs it after the suite: for each task a change closes (a task file under <backlog> whose status is closed at
// head and was not at base, and DONE when read through the project's backlog CLI), it runs every criterion's check
// command in the checkout and writes one record per task, bound to the revision the checks ran on. The record is written by the runner,
// never by the agent whose marks it audits, and it gates nothing: a wrong exit is a row and a run warning. The
// script exits 0 whatever the checks say and 2 only on its own failure (an unreadable task, a missing CLI, a
// bad argument), so a step that runs it is red only when the audit itself could not be produced.
//
//   acceptance_evidence.mjs --base <rev> --head <rev> [--out <file>] [--timeout <s>] [--by ci|recheck]
//                           [--suite-command <cmd>] [--suite-job <job> [--suite-shard <i>/<n>] [--suite-aggregate <check>]
//                            [--suite-rev <rev>]]
//
// The full suite is never run again here. A criterion whose command is the project's full-suite command in the
// documented grammar (`npm test`, or `env -u NAME [-u NAME…] npm test`: whitespace-separated, no quotes, no
// operators) is not executed; it is `covered` by the suite job the step names, as a dependency on that job's
// aggregate (every required shard green), on the same revision and with the named variables unset in this
// environment. Without that evidence, or when it does not match, the criterion is `uncovered`, with the reason,
// and the task is not-accepted. A command that mentions the full suite in any other form (extra steps, a
// pipeline, an assignment prefix, extra arguments, a redirection or substitution) is `uncovered` too and is not
// executed either: starting another full suite inside the audit is what the exemption exists to avoid, and a
// command killed at the timeout proves nothing. Substrings never count: `grep -q 'npm test' docs/X.md` is an
// ordinary check and runs.
import { reason } from '../lib/child-reason.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, writeSync, writeFileSync } from 'node:fs';
import { constants as osConstants } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { backlogOf, CLOSED, parseTask, TASK_FILE } from './backlog_cli.mjs';
import { hasValidExpectedExit } from './readiness.mjs';
import { checkTimeoutErrors } from '../lib/check-timeout.mjs';

export const SCHEMA = 'acceptance-evidence/1';
export const DEFAULT_TIMEOUT_S = 120;
export const DEFAULT_SUITE_COMMAND = 'npm test';
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SHARD = /^[1-9]\d*\/[1-9]\d*$/;

class AuditError extends Error {}
const fail = (message) => { throw new AuditError(message); };
const say = (line) => writeSync(1, `${line}\n`);

// ── The full-suite grammar ──

/** The index of the `)` matching the `(` at s[open], skipping quoted text; -1 when unbalanced. */
function matchParen(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === "'") { const close = s.indexOf("'", i + 1); if (close < 0) return -1; i = close; continue; }
    if (c === '"') { let j = i + 1; for (; j < s.length && s[j] !== '"'; j++) if (s[j] === '\\') j++; if (j >= s.length) return -1; i = j; continue; }
    if (c === '\\') { i++; continue; }
    if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return -1;
}

/**
 * Split a shell command into its simple commands (token lists, quotes removed; the commands inside a subshell or
 * a substitution are listed too) and note the shell features it uses outside quotes: list operators, pipelines,
 * redirections, substitutions, subshells, background jobs, quoting, line continuations. Null when quotes or
 * parentheses are unbalanced (sh refuses the command; the audit runs it and records sh's exit).
 */
export function tokenize(command) {
  const features = new Set();
  const commands = [];
  let tokens = [], token = '', has = false;
  const endToken = () => { if (has) tokens.push(token); token = ''; has = false; };
  const endCommand = (feature) => { endToken(); if (tokens.length) commands.push(tokens); tokens = []; features.add(feature); };
  const inner = (text, feature) => {
    const t = tokenize(text);
    if (!t) return false;
    features.add(feature);
    for (const f of t.features) features.add(f);
    commands.push(...t.commands);
    return true;
  };
  for (let i = 0; i < command.length; i++) {
    const c = command[i], next = command[i + 1];
    if (c === "'") {
      features.add('quoting');
      const close = command.indexOf("'", i + 1);
      if (close < 0) return null;
      token += command.slice(i + 1, close); has = true; i = close; continue;
    }
    if (c === '"') {
      features.add('quoting');
      let j = i + 1;
      for (; j < command.length && command[j] !== '"'; j++) {
        if (command[j] === '\\' && j + 1 < command.length) { token += command[++j]; continue; }
        if (command[j] === '`' || (command[j] === '$' && command[j + 1] === '(')) features.add('substitution');
        token += command[j];
      }
      if (j >= command.length) return null;
      has = true; i = j; continue;
    }
    if (c === '\\') {
      if (next === '\n') { features.add('continuation'); i++; continue; }
      features.add('quoting');
      if (next !== undefined) { token += next; has = true; i++; }
      continue;
    }
    if (c === '$' && next === '(') {
      const close = matchParen(command, i + 1);
      if (close < 0 || !inner(command.slice(i + 2, close), 'substitution')) return null;
      token += command.slice(i, close + 1); has = true; i = close; continue;
    }
    if (c === '`') {
      const close = command.indexOf('`', i + 1);
      if (close < 0 || !inner(command.slice(i + 1, close), 'substitution')) return null;
      token += command.slice(i, close + 1); has = true; i = close; continue;
    }
    if (c === '(') {
      const close = matchParen(command, i);
      endToken();
      if (close < 0 || !inner(command.slice(i + 1, close), 'subshell')) return null;
      i = close; continue;
    }
    if (c === ')') return null;
    if (c === '\n') { endCommand('list'); continue; }
    if (/\s/.test(c)) { endToken(); continue; }
    if ((c === '&' && next === '&') || (c === '|' && next === '|')) { endCommand('list'); i++; continue; }
    if (c === ';') { endCommand('list'); continue; }
    if (c === '|') { endCommand('pipeline'); continue; }
    if (c === '&') {
      if (next === '>') { features.add('redirection'); token += c; has = true; continue; }
      endCommand('background'); continue;
    }
    if (c === '>' || c === '<') {
      features.add('redirection');
      endToken();
      token += c; has = true;
      if (next === '&' || next === c) { token += next; i++; }
      continue;
    }
    token += c; has = true;
  }
  endToken();
  if (tokens.length) commands.push(tokens);
  return { commands, features };
}

/** Leading NAME=value assignments and an `env` word with its options, then what the simple command runs. */
function prefixOf(tokens) {
  let i = 0;
  const assignments = [], unset = [], envOther = [];
  const assignment = (t) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(t);
  while (i < tokens.length && assignment(tokens[i])) assignments.push(tokens[i++]);
  const env = tokens[i] === 'env';
  if (env) {
    i++;
    while (i < tokens.length) {
      const t = tokens[i];
      if (t === '-u' && i + 1 < tokens.length) {
        if (NAME.test(tokens[i + 1])) unset.push(tokens[i + 1]); else envOther.push(`-u ${tokens[i + 1]}`);
        i += 2; continue;
      }
      if (t.startsWith('-') || assignment(t)) { envOther.push(t); i++; continue; }
      break;
    }
  }
  return { assignments, env, unset, envOther, rest: tokens.slice(i) };
}

const startsWith = (tokens, prefix) => prefix.length > 0 && prefix.every((t, i) => tokens[i] === t);
const contains = (tokens, run) => tokens.some((_, i) => startsWith(tokens.slice(i), run));

const FEATURE = {
  list: 'extra steps beside the full suite', pipeline: 'a pipeline around the full suite', background: 'a background job',
  redirection: 'a redirection', substitution: 'a command substitution', subshell: 'a subshell', quoting: 'quoted words',
  continuation: 'a line continuation',
};

/**
 * How a criterion command relates to the project's full-suite command: null when no simple command runs the suite
 * (an ordinary check, executed); { recognised: true, unset } for the documented grammar; { recognised: false,
 * reason } for any other command that runs the suite, which the audit neither executes nor covers.
 */
export function classifyFullSuite(command, suiteCommand = DEFAULT_SUITE_COMMAND) {
  const suite = suiteCommand.trim().split(/\s+/);
  const parsed = tokenize(command);
  if (!parsed) return null;
  const parts = parsed.commands.map(prefixOf);
  const mentions = parts.filter((p) => contains(p.rest, suite));
  if (!mentions.length) return null;
  const why = [];
  for (const f of Object.keys(FEATURE)) if (parsed.features.has(f)) why.push(FEATURE[f]);
  const p = parts.length === 1 ? parts[0] : mentions[0];
  if (p.assignments.length) why.push('a NAME=value prefix (only env -u NAME is recognised)');
  if (p.envOther.length) why.push('env options other than -u NAME');
  if (p.env && !p.unset.length && !p.envOther.length) why.push('env without -u NAME');
  if (!startsWith(p.rest, suite)) why.push('the full suite behind another command');
  else if (p.rest.length > suite.length) why.push('extra arguments after the full-suite command');
  if (!why.length) return { recognised: true, unset: p.unset };
  return { recognised: false, reason: `not the documented full-suite grammar: ${why.join(', ')}` };
}

/** Whether the suite evidence the step supplied covers a recognised full-suite criterion, or why it does not. */
export function coverage({ unset }, suite, env, testedRev) {
  if (!suite) return { reason: 'no full-suite evidence was supplied (--suite-job): the audit did not see the suite run' };
  if (suite.rev !== testedRev) return { reason: `full-suite evidence is for ${suite.rev}; the checkout is ${testedRev}` };
  if (suite.shard && !suite.aggregate) return { reason: `shard ${suite.shard} of the suite without a named aggregate: nothing covers the other shards` };
  const set = unset.filter((name) => env[name] !== undefined);
  if (set.length) return { reason: `environment mismatch: ${set.join(', ')} set in the suite job; the criterion requires ${set.length === 1 ? 'it' : 'them'} unset` };
  return {
    covered_by: {
      job: suite.job, shard: suite.shard ?? null, aggregate: suite.aggregate ?? null, rev: suite.rev,
      env: Object.fromEntries(unset.map((name) => [name, null])),
      proof: 'dependency',
    },
  };
}

// ── Running a check ──

function checkProcesses(pid = null) {
  const fields = 'pid=,ppid=,stat=,uid=,lstart=';
  const args = pid === null ? ['-axo', fields] : ['eww', '-p', String(pid), '-o', `${fields},args=`];
  const r = spawnSync('/bin/ps', args, {
    encoding: 'utf8', timeout: 1000, maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' },
  });
  if (pid !== null && r.status === 1 && !r.stdout.trim()) return [];
  if (r.status !== 0) throw new Error(`cannot inspect check processes: ${reason(r)}`);
  return r.stdout.trim().split('\n').map(line => {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+\S+\s+\d+)(?:\s+(.*))?\s*$/);
    if (!m) throw new Error('cannot parse check process table');
    const owner = m[6]?.match(/(?:^|\s)ACCEPTANCE_CHECK_OWNER=([a-f0-9-]+)(?=\s|$)/)?.[1];
    return { pid: +m[1], parent: +m[2], state: m[3], identity: `${m[4]}:${m[5].replace(/\s+/g, ' ')}`, owner };
  });
}

/** Stop before walking: a stopped parent cannot fork or reap/reuse a child's PID.
 * Session/group changes do not change ancestry. Recheck birth identity/parent
 * at each signal; never broadcast to a detached group or chase a recycled PID.
 * A reparented record also needs our inherited random token: ps start times
 * alone have only second precision. An env-clearing orphan is not guessed at.
 * This contains the live tree at interruption, not daemons orphaned before it.
 */
export function terminateCheckTree(pid, { table = checkProcesses, inspect = pid => checkProcesses(pid)[0], signal = process.kill, owner } = {}) {
  const deadline = performance.now() + 5000;
  const same = (p, record) => p.pid === record.pid && p.identity === record.identity;
  const matches = (p, record) => p && same(p, record) && (p.parent === record.parent || (owner && p.owner === owner));
  const current = record => {
    const p = inspect(record.pid); // independent of a failed/oversized whole census
    return matches(p, record) && !p.state.startsWith('Z') ? p : null;
  };
  const send = (record, sig) => {
    if (!current(record)) return;
    try { signal(record.pid, sig); }
    catch (e) {
      if (e.code === 'ESRCH') return;
      // Ownership/liveness can change between inspection and signal. EPERM
      // alone proves nothing: only ignore it after confirming this record ended.
      if (e.code === 'EPERM' && !current(record)) return;
      throw e;
    }
  };
  const initial = table();
  const root = initial.find(p => p.pid === pid && p.parent === process.pid);
  if (!root) return;
  const queue = [root];
  const discover = snapshot => {
    // Remember the whole observed tree before signalling. An intermediate may
    // exit while being stopped; its already-recorded children still belong to
    // this check after reparenting, with birth identity and owner corroboration.
    for (const record of queue) {
      const p = snapshot.find(p => same(p, record));
      if (!p || (p.parent !== record.parent && !current(record))) continue;
      for (const p of snapshot.filter(p => p.parent === record.pid)) {
        if (!queue.some(known => same(p, known))) queue.push(p);
      }
    }
  };
  discover(initial);
  let failure;
  try {
    for (const record of queue) {
      if (performance.now() >= deadline) throw new Error('check process cleanup deadline exceeded');
      send(record, 'SIGSTOP');
      let snapshot, live;
      do {
        snapshot = table();
        live = current(record);
        if (performance.now() >= deadline) throw new Error('check process did not stop before cleanup deadline');
      } while (live && !live.state.startsWith('T'));
      discover(snapshot);
    }
  } catch (e) { failure = e; }
  // Keep ancestors stopped until every child has been signalled. No parent
  // callbacks are required, and one failed signal must not skip the others.
  for (const record of [...queue].reverse()) {
    try { send(record, 'SIGKILL'); }
    catch (e) { failure ??= e; }
  }
  if (!failure) {
    for (;;) {
      const live = queue.filter(record => current(record));
      if (!live.length) break;
      if (performance.now() >= deadline) throw new Error(`check processes survived cleanup: ${live.map(p => p.pid).join(', ')}`);
    }
  }
  if (failure) throw failure;
}

/** Run one check through sh -c; contain its live descendants before timeout kill. */
export function execCheck(command, { cwd, timeoutMs, env = process.env }) {
  return new Promise((done) => {
    const started = Date.now();
    let settled = false, timedOut = false, cleanupError;
    const finish = (r) => { if (!settled) { settled = true; done({ ...r, duration_ms: Date.now() - started }); } };
    const owner = randomUUID();
    let child;
    try { child = spawn('sh', ['-c', command], { cwd, env: { ...env, ACCEPTANCE_CHECK_OWNER: owner }, stdio: 'inherit', detached: true }); }
    catch (e) { finish({ exit: null, signal: null, timed_out: false, error: e.message }); return; }
    const timer = setTimeout(() => {
      timedOut = true;
      try { terminateCheckTree(child.pid, { owner }); }
      catch (e) { cleanupError = e.message; }
      // Still reap our direct child if inspection failed; report that failure
      // rather than guessing which other processes it might have owned.
      child.kill('SIGKILL');
    }, timeoutMs);
    child.on('error', (e) => { clearTimeout(timer); finish({ exit: null, signal: null, timed_out: false, error: e.message }); });
    child.on('exit', (code, signal) => {
      clearTimeout(timer);
      // The shell is reaped. We retained no live descendant identities on
      // normal completion, so its PID cannot authorize a group signal (the
      // group may have been reused). Only timeout owns live-tree containment.
      const exit = timedOut ? null : code ?? (signal ? 128 + (osConstants.signals[signal] ?? 0) : null);
      finish({ exit, signal: timedOut ? 'SIGKILL' : signal ?? null, timed_out: timedOut, ...(cleanupError ? { error: cleanupError } : {}) });
    });
  });
}

// ── The audit ──

function git(root, ...args) {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.error) fail(`git ${args[0]}: ${r.error.message}`);
  if (r.status !== 0) fail(`git ${args.join(' ')}: ${reason(r)}`);
  return r.stdout;
}

const revision = (root, rev) => git(root, 'rev-parse', '--verify', '-q', `${rev}^{commit}`).trim();

/** A task file's front-matter status at a revision: the string, or null when the file is not there or has none. */
function statusAt(root, rev, file) {
  const r = spawnSync('git', ['-C', root, 'show', `${rev}:${file}`], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.error) fail(`git show ${rev}:${file}: ${r.error.message}`);
  if (r.status !== 0) return null;
  const { fm } = parseTask(r.stdout);
  return typeof fm?.status === 'string' ? fm.status : null;
}

/**
 * The tasks a change closes, by status rather than location: task files under <backlog> (archive/ too) that the
 * change added or edited, closed at head and open or absent at base: [{ id, file }]. A task closed where it sits
 * is a one-line edit; one an older branch still moves under archive/ is absent at base at its new path; a closed
 * task merely edited is not re-audited. A task file at head whose front matter has no status is the audit's own
 * failure: it cannot say whether the change closed it.
 */
export function closedTaskFiles(root, b, base, head) {
  const out = git(root, 'diff', '--name-status', '--no-renames', '--diff-filter=AM', '-z', `${base}...${head}`, '--', `${b.rel}/`);
  const fields = out.split('\0').filter(Boolean);
  const files = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const file = fields[i + 1];
    if (!TASK_FILE.test(basename(file))) continue;
    const status = statusAt(root, head, file);
    if (status === null) fail(`${file} at ${head.slice(0, 12)}: no status in its front matter, so the audit cannot tell whether the change closed it`);
    if (!CLOSED.includes(status) || CLOSED.includes(statusAt(root, base, file))) continue;
    files.push({ id: basename(file, '.md').toUpperCase(), file });
  }
  return files;
}

/** One task through the project's backlog CLI (`show <id> --json`); any failure is the audit's own (exit 2). */
export function showTask(b, id, env = process.env) {
  if (!b.cli) fail("the project's Orbit config names no backlog CLI");
  const cli = join(b.root, b.cli);
  if (!existsSync(cli)) fail(`backlog CLI ${b.cli} is missing`);
  const argv = cli.endsWith('.mjs') ? [process.execPath, cli] : [cli];
  const r = spawnSync(argv[0], [...argv.slice(1), 'show', id, '--json'], { cwd: b.root, env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.error) fail(`${b.cli} show ${id}: ${r.error.message}`);
  if (r.status !== 0) fail(`${b.cli} show ${id}: ${reason(r)}`);
  let j;
  try { j = JSON.parse(r.stdout); } catch { fail(`${b.cli} show ${id} --json: not JSON`); }
  if (!j || j.ok === false || !j.data) fail(`${b.cli} show ${id}: ${j?.error ?? 'no data'}`);
  return j.data;
}

const oneLine = (s) => String(s).replace(/\s+/g, ' ').trim();

// Options with a separate value must not turn their patterns, counts or reporter names into file operands.
const NODE_VALUE_OPTIONS = new Set([
  '--test-name-pattern', '--test-skip-pattern', '--test-reporter', '--test-reporter-destination',
  '--test-concurrency', '--test-timeout', '--test-shard', '--test-isolation',
  '--test-coverage-include', '--test-coverage-exclude', '--test-coverage-lines',
  '--test-coverage-branches', '--test-coverage-functions', '--test-rerun-failures',
  '--import', '--require', '-r', '--loader', '--experimental-loader', '--conditions', '-C',
  '--inspect-port', '--env-file', '--env-file-if-exists', '--title', '--unhandled-rejections',
]);
const NODE_BOOLEAN_OPTIONS = new Set([
  '--test-only', '--experimental-test-coverage', '--experimental-test-module-mocks',
  '--no-warnings', '--trace-warnings', '--no-deprecation', '--trace-deprecation', '--enable-source-maps',
]);

/** Literal operands of direct node --test commands. Expansion belongs to the shell/Node, not existsSync. */
export function missingNodeTestFiles(command, root) {
  const parsed = tokenize(command);
  if (!parsed) return [];
  // This tokenizer does not model shell redirection targets or changes of working directory.
  if (['redirection', 'substitution', 'subshell'].some(f => parsed.features.has(f))) return [];
  if (parsed.commands.some(words => prefixOf(words).rest[0] === 'cd')) return [];
  const missing = [];
  for (const words of parsed.commands) {
    const [exe, ...args] = prefixOf(words).rest;
    if (!exe || basename(exe) !== 'node') continue;
    let test = false, operands = false, unknownOption = false;
    const files = [];
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (!operands) {
        if (arg === '--') { operands = true; continue; }
        if (arg === '--test') { test = true; continue; }
        if (NODE_VALUE_OPTIONS.has(arg)) { i++; continue; }
        if (NODE_BOOLEAN_OPTIONS.has(arg) || /^--[^=]+=/.test(arg)) continue;
        // Do not guess an unfamiliar option's arity and label its value a missing file.
        if (arg.startsWith('-')) { unknownOption = true; break; }
        operands = true;
      }
      // Quotes have been removed, so a comment-like token's literal meaning is ambiguous.
      if (arg.startsWith('#')) break;
      files.push(arg);
    }
    if (!test || unknownOption) continue;
    for (const file of files) {
      // Globs and dynamic words are not literal paths; do not report them as missing files.
      if (/[*?[\]{}$`~]/.test(file)) continue;
      if (!existsSync(resolve(root, file))) missing.push(file);
    }
  }
  return [...new Set(missing)];
}

/** Audit one task: every criterion executed or classified, and the disposition the executed results support. */
export async function auditTask(task, { root, testedRev, baseRev, requested, runner, suite, suiteCommand, timeoutMs, env, log }) {
  const errors = checkTimeoutErrors(task);
  for (const [i, a] of (task.acceptance_criteria ?? []).entries()) {
    if (a.check && !hasValidExpectedExit(a.check)) {
      errors.push(`${a.id ?? `#${i + 1}`}: expected_exit must be an integer from 0 to 255`);
    }
  }
  if (errors.length) fail(`${task.id}: ${errors.join('; ')}`);
  const criteria = [];
  const warnings = [];
  for (const a of task.acceptance_criteria ?? []) {
    const id = a.id ?? `#${criteria.length + 1}`;
    const command = typeof a.check?.command === 'string' && a.check.command.trim() ? a.check.command : null;
    const expected = a.check?.expected_exit ?? 0;
    const row = { id, covers: a.covers ?? null, command, expected_exit: command ? expected : null, exit: null, timed_out: false, duration_ms: 0 };
    if (!command) { criteria.push({ ...row, outcome: 'no-check', reason: 'the criterion has no check command' }); continue; }
    const full = classifyFullSuite(command, suiteCommand);
    if (full) {
      const c = full.recognised ? coverage(full, suite, env, testedRev) : { reason: full.reason };
      if (c.covered_by) { criteria.push({ ...row, outcome: 'covered', covered_by: c.covered_by }); continue; }
      criteria.push({ ...row, outcome: 'uncovered', reason: c.reason });
      warnings.push(`${task.id} ${id}: uncovered full-suite criterion: ${c.reason} (${oneLine(command)})`);
      continue;
    }
    const effectiveTimeoutMs = a.check.timeout_s === undefined ? timeoutMs : a.check.timeout_s * 1000;
    log(`::group::${task.id} ${id}: ${oneLine(command)}`);
    const r = await execCheck(command, { cwd: root, timeoutMs: effectiveTimeoutMs, env });
    log('::endgroup::');
    const missing = missingNodeTestFiles(command, root);
    const reason = missing.length ? `node --test file operand does not exist: ${missing.join(', ')}` : null;
    const outcome = r.timed_out ? 'timeout' : reason || r.exit !== expected ? 'fail' : 'pass';
    criteria.push({ ...row, timeout_s: effectiveTimeoutMs / 1000, exit: r.exit, timed_out: r.timed_out, duration_ms: r.duration_ms, outcome, ...(reason ? { reason } : {}), ...(r.signal ? { signal: r.signal } : {}), ...(r.error ? { error: r.error } : {}) });
    if (outcome === 'timeout') warnings.push(`${task.id} ${id}: timed out after ${effectiveTimeoutMs / 1000} s (${oneLine(command)})`);
    else if (outcome === 'fail') warnings.push(`${task.id} ${id}: ${reason ?? `exit ${r.exit ?? 'none'}, expected ${expected}`} (${oneLine(command)})`);
  }
  const bad = criteria.filter((c) => c.outcome === 'fail' || c.outcome === 'timeout' || c.outcome === 'uncovered');
  const record = {
    task: task.id, file: task.file ?? null, tested_rev: testedRev, base_rev: baseRev, requested, runner, criteria,
    disposition: bad.length ? 'not-accepted' : 'accepted',
  };
  return { record, warnings };
}

/** The whole audit for a base..head change in the checkout at root. */
export async function audit({ root, base, head, timeoutMs = DEFAULT_TIMEOUT_S * 1000, by, suiteCommand = DEFAULT_SUITE_COMMAND, suite = null, env = process.env, log = say }) {
  const b = backlogOf(root, env);
  const baseRev = revision(root, base);
  const headRev = revision(root, head);
  const testedRev = revision(root, 'HEAD');
  const clean = git(root, 'status', '--porcelain', '--untracked-files=no').trim() === '';
  const runner = { by, os: process.platform, node: process.version };
  const requested = { base: baseRev, head: headRev };
  if (suite) suite = { ...suite, rev: suite.rev ? revision(root, suite.rev) : testedRev };
  const records = [];
  const warnings = [];
  for (const { id, file } of closedTaskFiles(root, b, baseRev, headRev)) {
    const task = showTask(b, id, env);
    if (task.status !== 'DONE') continue;
    const r = await auditTask({ ...task, file }, { root, testedRev, baseRev, requested, runner, suite, suiteCommand, timeoutMs, env, log });
    records.push(r.record);
    warnings.push(...r.warnings);
  }
  return {
    report: {
      schema: SCHEMA, generated_at: new Date().toISOString(), runner,
      requested, tested_rev: testedRev, tested_rev_is_head: testedRev === headRev, checkout_clean: clean,
      suite: suite ? { command: suiteCommand, ...suite } : null,
      timeout_s: timeoutMs / 1000,
      records,
    },
    warnings,
  };
}

// ── The command ──

export async function main(argv = process.argv.slice(2), { cwd = process.cwd(), env = process.env } = {}) {
  let o;
  try {
    ({ values: o } = parseArgs({
      args: argv, strict: true, options: {
        base: { type: 'string' }, head: { type: 'string' }, out: { type: 'string', default: 'acceptance-evidence.json' },
        timeout: { type: 'string' }, by: { type: 'string' },
        'suite-command': { type: 'string', default: DEFAULT_SUITE_COMMAND }, 'suite-job': { type: 'string' },
        'suite-shard': { type: 'string' }, 'suite-aggregate': { type: 'string' }, 'suite-rev': { type: 'string' },
      },
    }));
  } catch (e) { fail(e.message); }
  if (!o.base || !o.head) fail('usage: acceptance_evidence.mjs --base <rev> --head <rev> [--out <file>] [--timeout <s>] [--by ci|recheck] [--suite-command <cmd>] [--suite-job <job> [--suite-shard <i>/<n>] [--suite-aggregate <check>] [--suite-rev <rev>]]');
  const timeoutS = o.timeout === undefined ? DEFAULT_TIMEOUT_S : Number(o.timeout);
  if (!Number.isFinite(timeoutS) || timeoutS <= 0) fail('--timeout must be a positive number of seconds');
  const by = o.by ?? (env.GITHUB_ACTIONS === 'true' ? 'ci' : 'recheck');
  if (!['ci', 'recheck'].includes(by)) fail('--by must be ci or recheck');
  if (!o['suite-command'].trim()) fail('--suite-command must name the full-suite command');
  if (o['suite-shard'] !== undefined && !SHARD.test(o['suite-shard'])) fail('--suite-shard must be <index>/<total>');
  if (!o['suite-job'] && (o['suite-shard'] || o['suite-aggregate'] || o['suite-rev'])) fail('--suite-shard, --suite-aggregate and --suite-rev need --suite-job');
  const suite = o['suite-job'] ? { job: o['suite-job'], shard: o['suite-shard'], aggregate: o['suite-aggregate'], rev: o['suite-rev'] } : null;
  const { report, warnings } = await audit({ root: cwd, base: o.base, head: o.head, timeoutMs: timeoutS * 1000, by, suiteCommand: o['suite-command'], suite, env });
  const out = resolve(cwd, o.out);
  try { writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`); } catch (e) { fail(`cannot write ${out}: ${e.message}`); }
  for (const r of report.records) {
    const n = (outcome) => r.criteria.filter((c) => c.outcome === outcome).length;
    say(`${r.task}: ${r.disposition} (${r.criteria.length} criteria: ${n('pass')} pass, ${n('fail')} fail, ${n('timeout')} timeout, ${n('covered')} covered, ${n('uncovered')} uncovered, ${n('no-check')} no check)`);
  }
  for (const w of warnings) say(`::warning title=acceptance evidence::${w}`);
  say(`acceptance evidence: ${report.records.length} closed task(s) audited at ${report.tested_rev} by ${by}; ${warnings.length} warning(s); written to ${out}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => { process.exitCode = code; }, (e) => {
    process.stderr.write(`acceptance evidence: ${e instanceof AuditError ? e.message : e.stack ?? e}\n`);
    process.exitCode = 2;
  });
}
