#!/usr/bin/env node
// backlog_changeset.mjs: a seedling's backlog changes on a project whose backlog CLI is its own (issue #263).
//
// The seedling sandbox writes only Markdown and cannot run a project CLI's mutators (they may lock outside the
// backlog folder, refuse the main checkout, need dependencies). So the session writes its changes as data: a
// changeset file beside its idea note (<note>.changes.md), whose YAML front matter is an ordered list of backlog CLI
// calls. Nothing in it is prose for another model to read: each op is one argv, checked against the verbs the
// project declares in backlog.write (docs/CONFIG.md, "Seedling changesets"), and applied as exactly that call.
//
//   node backlog_changeset.mjs check --main <main> --file <changes.md>
//       read-only; the session runs it before it ends. Exit 0 valid, 1 invalid (each error on stderr), 64 usage.
//   node backlog_changeset.mjs apply --main <main> --file <changes.md> [--note <note.md>] [--yes] [--if-present]
//       host-only, after the seedling exits: validate, ask once (yes under yolo or --yes), cut a
//       chore/mint-brainstorm-<slug> worktree from origin/<base> through the project's newWorktree command, run
//       every op there with the project's CLI (all or nothing: a failed op removes the worktree and branch), refuse
//       changes outside backlog.dir, commit through the project's hooks, push and open a pull request. It never
//       merges: the project lands the pull request through its own flow.
//
// The format (version 1):
//   ---
//   orbit-changeset: 1
//   ops:
//     - { argv: [new, implement, "Refund a duplicate invoice"], as: NEW-1, why: "Operator decision (2026-12-05): ..." }
//     - { argv: [ac, add, NEW-1, "A duplicate invoice is refunded once"], why: "..." }
//     - { argv: [resume, T-ABC123], if_revision: 3f2a9c1, why: "..." }
//   ---
//   Optional prose below the front matter is for people only; the host ignores it.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { resolvePath } from '../plugin/lib/installed.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { findPullRequest, github, publishPullRequest, repository } from '../lib/backlog-land.mjs';
import { isMain } from '../lib/is-main.mjs';

export const VERSION = 1;
export const MAX_OPS = 50;
export const REF = /^NEW-[1-9][0-9]?$/;
export const VERB = /^[a-z][a-z0-9-]*$/;
const TOP_KEYS = new Set(['orbit-changeset', 'ops']);
const OP_KEYS = new Set(['argv', 'as', 'if_revision', 'why']);
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

/** The changeset file that belongs to an idea note: <note>.changes.md beside it. */
export const changesetPath = (note) => `${note.endsWith('.md') ? note.slice(0, -3) : note}.changes.md`;
/** A changeset file name: listings of idea notes leave these out. */
export const isChangesetFile = (name) => name.endsWith('.changes.md');

/**
 * What a seedling may write through the project's backlog CLI: { cli, dir, verbs, create, ifRevision }, or null on
 * Orbit's built-in backlog (whose seedlings get a backlog worktree instead) or a project that declares no
 * backlog.write.
 */
export function writeContract(main, backlog) {
  const w = backlog?.write;
  if (!w || !Array.isArray(w.verbs) || !w.verbs.length || builtinBacklog(main, backlog)) return null;
  return { cli: backlog.cli, dir: backlog.dir, verbs: [...w.verbs], create: w.create ?? null, ifRevision: w.ifRevision ?? null };
}

/** The front matter of a changeset file, parsed; throws with the reason when there is none or it is not YAML. */
export function parseChangeset(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m) throw new Error('the file does not start with a YAML front matter block between --- lines');
  try { return parse(m[1]); } catch (e) { throw new Error(`the front matter is not YAML: ${e.message.split('\n')[0]}`); }
}

/** Every reason the parsed changeset cannot be applied under contract; [] when it can. */
export function validate(data, contract) {
  const errors = [];
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return ['the front matter must be a mapping with orbit-changeset and ops'];
  for (const k of Object.keys(data)) if (!TOP_KEYS.has(k)) errors.push(`unknown key ${k} (orbit-changeset, ops)`);
  if (data['orbit-changeset'] !== VERSION) errors.push(`orbit-changeset must be ${VERSION}`);
  if (!Array.isArray(data.ops) || !data.ops.length) return [...errors, 'ops must be a nonempty list'];
  if (data.ops.length > MAX_OPS) errors.push(`at most ${MAX_OPS} ops in one changeset (it has ${data.ops.length})`);
  const verbs = new Set(contract.verbs), defined = new Set();
  data.ops.forEach((op, i) => {
    const at = `op ${i + 1}`;
    if (op === null || typeof op !== 'object' || Array.isArray(op)) { errors.push(`${at}: must be a mapping with argv`); return; }
    for (const k of Object.keys(op)) if (!OP_KEYS.has(k)) errors.push(`${at}: unknown key ${k} (argv, as, if_revision, why)`);
    const { argv } = op;
    if (!Array.isArray(argv) || !argv.length || argv.some((a) => typeof a !== 'string')) {
      errors.push(`${at}: argv must be a nonempty list of strings (quote numbers and ids)`);
    } else {
      if (!verbs.has(argv[0])) errors.push(`${at}: ${JSON.stringify(argv[0])} is not a declared write verb (${contract.verbs.join(', ')})`);
      argv.forEach((a, j) => {
        if (a.includes('\0')) errors.push(`${at}: argv[${j}] contains a NUL byte`);
        if (a === '--json' || a.startsWith('--json=')) errors.push(`${at}: leave --json out; the host adds it`);
        if (contract.ifRevision && (a === contract.ifRevision || a.startsWith(`${contract.ifRevision}=`))) errors.push(`${at}: put the revision in if_revision, not argv`);
        if (REF.test(a) && !defined.has(a)) errors.push(`${at}: ${a} is not the "as" of an earlier op`);
      });
    }
    if (op.as !== undefined) {
      if (!contract.create) errors.push(`${at}: "as" needs backlog.write.create in the project's config`);
      else if (Array.isArray(argv) && argv[0] !== contract.create) errors.push(`${at}: only a ${contract.create} op can name its task with "as"`);
      if (typeof op.as !== 'string' || !REF.test(op.as)) errors.push(`${at}: "as" must look like NEW-1`);
      else if (defined.has(op.as)) errors.push(`${at}: ${op.as} is already the "as" of an earlier op`);
      else defined.add(op.as);
    }
    if (op.if_revision !== undefined) {
      if (!contract.ifRevision) errors.push(`${at}: if_revision needs backlog.write.ifRevision in the project's config`);
      if (typeof op.if_revision !== 'string' || !/^[^\s-][^\s]{0,127}$/.test(op.if_revision)) errors.push(`${at}: if_revision must be one word (quote it)`);
    }
    if (op.why !== undefined && (typeof op.why !== 'string' || /[\r\n]/.test(op.why) || op.why.length > 500)) {
      errors.push(`${at}: why must be one line of at most 500 characters`);
    }
  });
  return errors;
}

/** Read, parse and validate a changeset file: { data, text, errors }. */
export function readChangeset(file, contract) {
  const text = readFileSync(file, 'utf8');
  let data;
  try { data = parseChangeset(text); } catch (e) { return { data: null, text, errors: [e.message] }; }
  return { data, text, errors: validate(data, contract) };
}

/** The exact arguments one op runs with: refs replaced by the ids created before it, then if_revision and --json. */
export function resolvedArgv(op, contract, ids) {
  const argv = op.argv.map((a) => (REF.test(a) ? ids.get(a) : a));
  if (op.if_revision !== undefined) argv.push(contract.ifRevision, op.if_revision);
  return [...argv, '--json'];
}

/** One line for an op, for the plan, the commit and the pull request. */
export const opLine = (op) => `${op.argv.map((a) => (/^[\w./:@=+-]+$/.test(a) ? a : JSON.stringify(a))).join(' ')}${op.if_revision ? ` (if revision ${op.if_revision})` : ''}`;

const names = (text) => text.split('\0').filter(Boolean);
const homeLabel = (path, home = homedir()) => (path.startsWith(`${home}/`) ? `~/${relative(home, path)}` : path);
const slugOf = (s) => s.toLowerCase().replace(/\.changes\.md$|\.md$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'changes';

function sh(cwd, command, args, options = {}) {
  const r = spawnSync(command, args, { cwd, encoding: 'utf8', ...options });
  if (r.error || r.status !== 0) throw new Error(`${command} ${args.slice(0, 2).join(' ')} failed: ${(r.stderr || r.stdout || r.error?.message || `exit ${r.status}`).trim()}`);
  return r.stdout;
}

/** Where apply records an attempt on a changeset file (its commit, branch and pull request). */
export function statePath(main, file, stateDir = process.env.ORBIT_STATE_DIR || join(main, '.orbit')) {
  return join(resolve(stateDir, 'seedling-changeset'), `${createHash('sha256').update(file).digest('hex')}.json`);
}

/**
 * Cut chore/mint-brainstorm-<slug> from fresh origin/<base> into <worktrees>/, through the project's newWorktree
 * command when it names one (it may link env files and git hooks: the commit must run the project's hooks), with
 * the install hint every Orbit cut carries.
 */
export function cutWorktree({ main, root, slug, base, command = null, env = process.env }) {
  const hasBranch = (b) => spawnSync('git', ['-C', main, 'show-ref', '--verify', '--quiet', `refs/heads/${b}`]).status === 0;
  let branch = `chore/mint-brainstorm-${slug}`;
  for (let n = 2; hasBranch(branch) || existsSync(join(root, branch.replace(/\//g, '-'))); n++) branch = `chore/mint-brainstorm-${slug}-${n}`;
  const worktree = join(root, branch.replace(/\//g, '-'));
  sh(main, 'git', ['fetch', '-q', 'origin', base]);
  mkdirSync(root, { recursive: true });
  const hint = { ...env, ORBIT_WORKTREE_INSTALL: 'lean', ORBIT_WORKTREE_PURPOSE: 'brainstorm' };
  if (command) sh(main, '/bin/sh', ['-c', `${command} "$@"`, 'newWorktree', worktree, '-b', branch, `origin/${base}`], { env: hint });
  else sh(main, 'git', ['worktree', 'add', '-q', '--no-track', '-b', branch, worktree, `origin/${base}`], { env: hint });
  if (!existsSync(worktree)) throw new Error(`the newWorktree command did not create ${worktree}`);
  return { branch, worktree: realpathSync(worktree) };
}

function discard(main, worktree, branch) {
  spawnSync('git', ['-C', main, 'worktree', 'remove', '--force', worktree], { encoding: 'utf8' });
  if (existsSync(worktree)) rmSync(worktree, { recursive: true, force: true });
  spawnSync('git', ['-C', main, 'worktree', 'prune'], { encoding: 'utf8' });
  spawnSync('git', ['-C', main, 'branch', '-D', branch], { encoding: 'utf8' });
}

/** Run one op with the project's CLI in the worktree: its JSON answer's data, or a thrown reason. */
export function runOp(worktree, contract, argv, env = process.env) {
  const r = spawnSync(join(worktree, contract.cli), argv, { cwd: worktree, encoding: 'utf8', env, maxBuffer: 16 * 1024 * 1024 });
  let answer = null;
  const out = (r.stdout ?? '').trim();
  for (const candidate of [out, out.split('\n').pop()]) { try { answer = JSON.parse(candidate); break; } catch { /* next */ } }
  if (r.error || r.status !== 0 || answer?.ok !== true) {
    const reason = answer?.error?.message ?? answer?.error ?? (r.stderr || out || r.error?.message || `exit ${r.status}`);
    throw new Error(`${contract.cli} ${argv.join(' ')}: ${String(typeof reason === 'string' ? reason : JSON.stringify(reason)).trim()}`);
  }
  return answer.data;
}

async function consent(question, input = process.stdin) {
  const lines = createInterface({ input });
  const decline = () => lines.close();
  process.once('SIGHUP', decline);
  try {
    process.stdout.write(`${question} [y/N] `);
    for await (const line of lines) return /^(y|yes)$/i.test(line.trim());
  } finally { process.removeListener('SIGHUP', decline); lines.close(); }
  return false;
}

/**
 * Apply a changeset (see the file header). Returns { state } where state is unchanged, declined, invalid, failed,
 * committed or proposed; prints what happened. Never merges.
 */
export async function apply({ main, file, note = null, yes = false, ifPresent = false, say = (s) => process.stdout.write(`${s}\n`), ask = consent, env = process.env }) {
  main = realpathSync(main);
  if (!existsSync(file)) {
    if (ifPresent) return { state: 'unchanged' };
    throw new Error(`no changeset at ${file}`);
  }
  file = realpathSync(file);
  const p = loadProject(main);
  const contract = writeContract(main, p.backlog);
  if (!contract) throw new Error("the project's config declares no backlog.write, or uses Orbit's built-in backlog (docs/CONFIG.md)");
  const { data, text, errors } = readChangeset(file, contract);
  const label = homeLabel(file);
  if (errors.length) {
    say(`Seedling changeset ${label} was not applied; fix it and run apply again:`);
    for (const e of errors) say(`  ✗ ${e}`);
    return { state: 'invalid', errors };
  }
  const digest = createHash('sha256').update(text).digest('hex');
  const stateFile = statePath(main, file);
  const prior = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null;
  if (prior?.commit && prior.digest !== digest) {
    throw new Error(`this changeset was committed on ${prior.branch} before it was edited; land or close that pull request, then remove ${stateFile} to apply the edited file`);
  }
  if (prior?.pr) { say(`Seedling changeset already proposed: pull request #${prior.pr.number}${prior.pr.url ? ` · ${prior.pr.url}` : ''}`); return { state: 'proposed', pr: prior.pr }; }
  const { ops } = data;
  say(`Seedling changeset ${label}: ${ops.length} backlog change${ops.length === 1 ? '' : 's'} through ${contract.cli}`);
  for (const op of ops) say(`  · ${opLine(op)}${op.why ? `  — ${op.why}` : ''}`);
  const record = prior?.commit ? prior : null;
  if (!record) {
    const yolo = autonomy(main).yolo;
    if (!yes && !yolo && !(await ask('Seedling: apply them in a new worktree, commit, push and open a pull request (no merge)?'))) {
      say(`Not applied. The changeset stays at ${label}; apply it later with: node ${homeLabel(new URL(import.meta.url).pathname)} apply --main ${homeLabel(main)} --file ${label}`);
      return { state: 'declined' };
    }
  }
  let state = record;
  if (!state) {
    const slug = slugOf(basename(note ?? file));
    const { branch, worktree } = cutWorktree({ main, root: p.worktrees, slug, base: p.base, command: p.commands?.newWorktree ?? null, env });
    const dir = relative(worktree, resolvePath(containedPath(worktree, contract.dir))).split(sep).join('/');
    const inside = (f) => f === dir || f.startsWith(`${dir}/`);
    const ids = new Map(), created = [];
    try {
      for (const [i, op] of ops.entries()) {
        const answer = runOp(worktree, contract, resolvedArgv(op, contract, ids), env);
        if (op.as) {
          const id = answer?.id;
          if (typeof id !== 'string' || !ID.test(id)) throw new Error(`op ${i + 1}: ${contract.create} answered no usable data.id`);
          ids.set(op.as, id); created.push(id);
        }
        say(`  ✓ op ${i + 1}${op.as ? ` → ${ids.get(op.as)}` : ''}`);
      }
      const changed = names(sh(worktree, 'git', ['status', '--porcelain', '-z', '--untracked-files=all', '--no-renames'])).map((e) => e.slice(3));
      const outside = changed.filter((f) => !inside(f));
      if (outside.length) throw new Error(`the CLI changed files outside ${dir}/: ${outside.join(', ')}`);
      if (!changed.length) {
        discard(main, worktree, branch);
        say('Seedling changeset: the ops changed no task file; nothing to land.');
        return { state: 'unchanged' };
      }
      const title = `Apply seedling backlog changes (${ops.length})`;
      const body = [
        note ? `Seedling note: ${homeLabel(note)}` : null, `Changeset: ${label}`, '',
        ...ops.map((op) => `- \`${opLine(op).replaceAll('`', "'")}\`${op.as ? ` → ${ids.get(op.as)}` : ''}${op.why ? `: ${op.why}` : ''}`),
      ].filter((l) => l !== null).join('\n');
      sh(worktree, 'git', ['add', '-A', '--', dir]);
      sh(worktree, 'git', ['commit', '-q', '-F', '-'], { input: `${title}\n\n${body}\n`, env });
      state = { version: 1, file, note, digest, branch, worktree, created, title, body, commit: sh(worktree, 'git', ['rev-parse', 'HEAD']).trim(), pr: null };
      mkdirSync(resolve(stateFile, '..'), { recursive: true });
      writeAtomic(stateFile, `${JSON.stringify(state, null, 2)}\n`);
      say(`  ✓ commit ${state.commit.slice(0, 12)} on ${branch}${created.length ? ` (new: ${created.join(', ')})` : ''}`);
    } catch (e) {
      discard(main, worktree, branch);
      say(`  ✗ ${e.message}`);
      say(`Not applied: nothing was kept (worktree and branch removed). The changeset stays at ${label}.`);
      return { state: 'failed', error: e.message };
    }
  }
  try {
    sh(state.worktree, 'git', ['push', '-q', '--set-upstream', 'origin', state.branch]);
    say('  ✓ push');
    const repo = repository(main), api = github(main, repo.nameWithOwner);
    const pr = publishPullRequest({ api, pr: findPullRequest(api, state.branch, p.base), base: p.base, branch: state.branch, title: state.title, body: `${state.body}\n` });
    state.pr = { number: pr.number, url: pr.url ?? null };
    writeAtomic(stateFile, `${JSON.stringify(state, null, 2)}\n`);
    spawnSync('git', ['-C', main, 'worktree', 'remove', state.worktree], { encoding: 'utf8' });
    say(`  ✓ pull request #${pr.number}${pr.url ? ` · ${pr.url}` : ''}`);
    say(`Seedling changeset proposed. No merge was requested: land it through ${p.name}'s own merge flow.`);
    return { state: 'proposed', pr: state.pr };
  } catch (e) {
    say(`  ✗ ${e.message}`);
    say(`Committed on ${state.branch} in ${homeLabel(state.worktree)} but not proposed; run apply again to retry the push and pull request.`);
    return { state: 'committed', error: e.message };
  }
}

const USAGE = 'usage: backlog_changeset.mjs check --main <main> --file <changes.md> | apply --main <main> --file <changes.md> [--note <note.md>] [--yes] [--if-present]';

if (isMain(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  let values;
  try {
    ({ values } = parseArgs({ args: rest, options: { main: { type: 'string' }, file: { type: 'string' }, note: { type: 'string' }, yes: { type: 'boolean' }, 'if-present': { type: 'boolean' } } }));
  } catch (e) { console.error(`${e.message}\n${USAGE}`); process.exit(64); }
  if (!['check', 'apply'].includes(cmd) || !values.main || !values.file) { console.error(USAGE); process.exit(64); }
  try {
    if (cmd === 'check') {
      const main = realpathSync(values.main);
      const contract = writeContract(main, loadProject(main).backlog);
      if (!contract) throw new Error("the project's config declares no backlog.write, or uses Orbit's built-in backlog (docs/CONFIG.md)");
      const { data, errors } = readChangeset(values.file, contract);
      if (errors.length) { for (const e of errors) console.error(`✗ ${e}`); process.exit(1); }
      console.log(`✓ ${data.ops.length} op${data.ops.length === 1 ? '' : 's'}, valid for ${contract.cli} (${contract.verbs.join(', ')}); the host applies them when the session exits`);
    } else {
      const r = await apply({ main: values.main, file: resolve(values.file), note: values.note ? resolve(values.note) : null, yes: values.yes, ifPresent: values['if-present'] });
      process.exitCode = ['invalid', 'failed', 'committed'].includes(r.state) ? 1 : 0;
    }
  } catch (e) { console.error(`backlog changeset: ${e.message}`); process.exit(1); }
}
