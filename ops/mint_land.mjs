#!/usr/bin/env node
// Finished drafts, one owned attempt, new backlog files in one pull request. No dependency installation.
// --repo lands in another adopted project's main checkout, reading only its config, backlog, hooks and yolo state;
// --pr repairs a mint pull request this attempt record does not know; a repeated --from lands several drafts.
// `orbit bugbash approve` (ops/bugbash_approve.mjs) lands through the same transaction, widened only as far as its
// bugbash extras: pending reproducer tests under bugbash.pendingTest.dir and updates (appended section plus optional
// pending-reproducer regression criterion) on selected open BF tasks.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { stringify } from 'yaml';
import { CONFIG_FILE, expandHome, loadProject, mainCheckout, topLevel } from '../plugin/lib/config.mjs';
import { pendingCriterion } from '../plugin/lib/bugbash-reproducer.mjs';
import { resolvePath, where } from '../plugin/lib/installed.mjs';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { acquireHeldLock, writeAtomic } from '../plugin/lib/state.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { findPullRequest, github, repository, publishPullRequest, landPullRequest } from '../lib/backlog-land.mjs';
import { checkPanel, parsePanelRecord, platformRequiredReviewers } from '../lib/socrates-incorporation.mjs';
import { agentSession } from './dispatch_review.mjs';
import { effectiveConsequence, matchesGlob, MAX_WRITE_PATHS } from '../lib/task-readiness.mjs';
import { backlogOf, CLOSED, create, OPEN, originOf, parseTask, prefixOf, TASK_ID, TYPES } from './backlog_cli.mjs';
import { buildBugfixSpec, findingSpecErrors } from './bugbash_format.mjs';
import { slugOf } from './backlog_mint.mjs';
import { checked as hasCheck, coversOf } from './kind-gaps.mjs';
import { SPEC_KINDS, UNFILLED } from './task-spec.mjs';
import { critiquePath } from './socrates.mjs';

export const USAGE = 'usage: orbit mint --from <draft> [--from <draft> ...] [--repo <main checkout>] [--pr <n>] [--note <note.md>] [--allow-degraded <reason>] [--skip-panel <reason>] [--check] [--json]';
export const PANEL_GATED_TYPES = Object.freeze(['RS', 'AR', 'NF', 'EN']);
const OPS = dirname(fileURLToPath(import.meta.url));
const names = text => text.split('\0').filter(Boolean);
const run = (cwd, command, args, options = {}) => spawnSync(command, args, { cwd, encoding: 'utf8', ...options });
const checked = (cwd, command, args, options) => {
  const r = run(cwd, command, args, options);
  if (r.status !== 0) throw new Error(`${command} ${args.slice(0, 2).join(' ')} failed:\n${r.stdout || ''}${r.stderr || r.error?.message || `exit ${r.status}`}`);
  return r.stdout;
};
const gitWith = env => (cwd, ...args) => checked(cwd, 'git', args, { env }).trimEnd();
// Task records keep their configured alias; Git names the validated target, including on retries.
const gitPath = (cwd, file) => relative(resolvePath(cwd), resolvePath(containedPath(cwd, file)));
const living = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const STAMPED = ['id', 'status', 'created', 'origin'];
const stampsOf = fm => Object.fromEntries(STAMPED.map(k => [k, fm[k]]));
// MINT-ID-<n> (mint-id-<n> in filenames) names the n-th draft of the same run, counted from 1.
const NUMBERED = /(?<![\w-])(MINT-ID|mint-id)-([1-9][0-9]*)(?![\w])/g;

export function mintPaths(main, drafts, stateDir = process.env.ORBIT_STATE_DIR || join(main, '.orbit')) {
  const key = createHash('sha256').update([main, ...[drafts].flat()].join('\0')).digest('hex');
  const dir = resolve(stateDir, 'mint-land');
  return { key, dir, status: join(dir, `${key}.json`), lock: join(dir, `${key}.lock`) };
}

/** MINT-ID-<n> and mint-id-<n> replaced by the n-th id of the run (upper and lower case). */
export function fillNumbered(text, ids = []) {
  return text.replace(NUMBERED, (match, word, n) => {
    const id = ids[Number(n) - 1];
    if (!id) throw new Error(`${match} names no draft of this run`);
    return word === 'MINT-ID' ? id : id.toLowerCase();
  });
}

/** Drafts have the ordinary task schema. Only allocation-owned metadata is replaced; ids are the run's, in order. */
export function stampDraft(text, stamps, ids = []) {
  const numbered = fillNumbered(text, ids);
  const { fm, body, error } = parseTask(numbered);
  if (!fm) throw new Error(`invalid draft: ${error}`);
  return (`---\n${stringify({ ...fm, ...stamps }, { lineWidth: 0 })}---\n\n${body}\n`)
    .replaceAll('MINT-ID', stamps.id).replaceAll('mint-id', stamps.id.toLowerCase());
}

/** Placeholders of a run's drafts: each names a draft of the run, and depends_on between them has no cycle. */
export function checkPlaceholders(texts) {
  const label = i => (texts.length > 1 ? `draft ${i + 1}` : 'the draft');
  const edges = texts.map((text, i) => {
    for (const m of text.matchAll(NUMBERED)) {
      if (Number(m[2]) > texts.length) throw new Error(`${label(i)}: ${m[0]} names no draft of this run (${texts.length} named)`);
    }
    const deps = parseTask(text).fm?.depends_on;
    return (Array.isArray(deps) ? deps : []).flatMap(d => {
      if (d === 'MINT-ID') throw new Error(`${label(i)} depends on itself`);
      const m = String(d).match(/^MINT-ID-([1-9][0-9]*)$/);
      return m ? [Number(m[1]) - 1] : [];
    });
  });
  const state = texts.map(() => 0), path = [];
  const visit = i => {
    if (state[i] === 2) return;
    if (state[i] === 1) throw new Error(`drafts depend on each other in a cycle: ${[...path.slice(path.indexOf(i)), i].map(n => `MINT-ID-${n + 1}`).join(' -> ')}`);
    state[i] = 1; path.push(i);
    for (const j of edges[i]) visit(j);
    path.pop(); state[i] = 2;
  };
  texts.forEach((_, i) => visit(i));
}

const UPDATE_KEYS = new Set(['id', 'append', 'criterion', 'suite', 'spec']);
const CRITERION_KEYS = new Set(['text', 'check', 'covers']);
const CHECK_KEYS = new Set(['command', 'expected_exit']);
const FRONT = /^---\n([\s\S]*?)\n---(?:\n|$)/;
const isPlainObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const suiteCommandOf = main => {
  try { if (JSON.parse(readFileSync(join(main, 'package.json'), 'utf8')).scripts?.test) return 'npm test'; } catch { /* no package.json */ }
  return 'node --test';
};

function validateUpdateCriterion(id, c, checkedTests) {
  if (!isPlainObject(c)) throw new Error(`bugbash extras: ${id} criterion must be an object`);
  const badCrit = Object.keys(c).find(k => !CRITERION_KEYS.has(k));
  if (badCrit) throw new Error(`bugbash extras: unexpected field ${badCrit} in ${id} criterion`);
  if (typeof c.text !== 'string' || !c.text.trim()) throw new Error(`bugbash extras: ${id} criterion needs non-empty text`);
  if (c.covers !== undefined && c.covers !== 'regression-test') throw new Error(`bugbash extras: ${id} criterion covers must be regression-test`);
  if (!isPlainObject(c.check)) throw new Error(`bugbash extras: ${id} criterion needs a check`);
  const badCheck = Object.keys(c.check).find(k => !CHECK_KEYS.has(k));
  if (badCheck) throw new Error(`bugbash extras: unexpected field ${badCheck} in ${id} criterion check`);
  if (c.check.expected_exit !== undefined && c.check.expected_exit !== 0) throw new Error(`bugbash extras: ${id} criterion expected_exit must be 0`);
  const cmd = c.check.command;
  if (typeof cmd !== 'string' || /[\r\n]/.test(cmd) || cmd.trim() !== cmd) throw new Error(`bugbash extras: ${id} criterion check command must be a single trimmed line`);
  const pending = pendingCriterion(cmd);
  if (!pending) throw new Error(`bugbash extras: ${id} criterion check must be a pending-reproducer command (node --test <test> && ! grep -q bugbash-pending <test>)`);
  if (!checkedTests.some(t => t.path === pending.test)) throw new Error(`bugbash extras: ${id} criterion names ${pending.test}, which is not among this approval's pending tests`);
  return { ...(c.covers ? { covers: c.covers } : {}), text: c.text, check: { command: cmd, expected_exit: 0 } };
}

/**
 * A bugbash approval's extras, checked before anything is cut: `tests` are new pending reproducer files, each under the
 * project's test root (bugbash.pendingTest.dir) and outside the backlog folder; `updates` name existing BF tasks by id,
 * each getting `append` (Markdown) after its body and optionally a confined pending-reproducer regression `criterion`
 * (and `suite`), nothing else in the file changed. Text may use MINT-ID-<n> placeholders. Returns { dir, tests, updates,
 * digest }, the digest binding an attempt to this exact payload.
 */
export function bugbashExtras(p, { tests = [], updates = [] } = {}) {
  const dir = p.bugbash?.pendingTest?.dir ?? 'tests/bugbash';
  const backlogDir = p.backlog.dir.replace(/\/+$/, '');
  if (!Array.isArray(tests) || !Array.isArray(updates)) throw new Error('bugbash extras: tests and updates must be lists');
  const seen = new Set();
  const once = path => { if (seen.has(path)) throw new Error(`bugbash extras: ${path} is named twice`); seen.add(path); };
  const checkedTests = tests.map(t => {
    if (typeof t?.path !== 'string' || typeof t.text !== 'string') throw new Error('bugbash extras: a test needs a path and its text');
    containedPath(p.main, t.path);
    if (!t.path.startsWith(`${dir}/`) || t.path.split('/').some(part => !part || part === '.' || part === '..')) throw new Error(`bugbash extras: ${t.path} is not under the test root ${dir}`);
    if (t.path === backlogDir || t.path.startsWith(`${backlogDir}/`)) throw new Error(`bugbash extras: ${t.path} is in the backlog folder`);
    once(t.path);
    return { path: t.path, text: t.text };
  });
  const checkedUpdates = updates.map(u => {
    if (!isPlainObject(u)) throw new Error('bugbash extras: an update must be an object');
    const id = String(u.id ?? '');
    const file = `${backlogDir}/${id.toLowerCase()}.md`;
    let isBf = TASK_ID.test(id) && prefixOf(id) === 'BF';
    if (!isBf && TASK_ID.test(id)) {
      const onMain = containedPath(p.main, file);
      if (existsSync(onMain) && statSync(onMain).isFile()) {
        const { fm } = parseTask(readFileSync(onMain, 'utf8'));
        isBf = fm?.id === id && fm?.type === 'BF';
      }
    }
    if (!isBf) throw new Error(`bugbash extras: ${id || 'an update'} is not a BF task id`);
    const badKey = Object.keys(u).find(k => !UPDATE_KEYS.has(k));
    if (badKey) throw new Error(`bugbash extras: unexpected field ${badKey} in update of ${id}`);
    if (typeof u.append !== 'string' || !u.append.trim()) throw new Error(`bugbash extras: the update of ${id} appends nothing`);
    if (u.suite !== undefined) {
      if (u.suite !== 'npm test' && u.suite !== 'node --test') throw new Error(`bugbash extras: ${id} suite must be "npm test" or "node --test"`);
      if (u.criterion === undefined) throw new Error(`bugbash extras: ${id} names suite without a criterion`);
    }
    if (u.spec !== undefined) {
      if (u.criterion === undefined) throw new Error(`bugbash extras: ${id} names spec without a criterion`);
      const errs = findingSpecErrors(u.spec, { kind: 'bugfix', prefix: `bugbash extras: ${id}` });
      if (errs.length) throw new Error(errs[0]);
    }
    const criterion = u.criterion === undefined ? null : validateUpdateCriterion(id, u.criterion, checkedTests);
    once(file);
    return { id, file, append: u.append, ...(criterion ? { criterion } : {}), ...(u.suite ? { suite: u.suite } : {}), ...(u.spec !== undefined ? { spec: u.spec } : {}) };
  });
  const digest = createHash('sha256').update(JSON.stringify({ dir, tests: checkedTests, updates: checkedUpdates })).digest('hex');
  return { dir, tests: checkedTests, updates: checkedUpdates, digest };
}

const yamlItems = (list, indent) => stringify(list, { lineWidth: 0 }).trimEnd().split('\n').map(l => `${indent}${l}`);

function appendYamlList(lines, { key, at, endLimit, keyIndent, current, added, cannot }) {
  if (at < 0) { lines.splice(endLimit + 1, 0, `${keyIndent}${key}:`, ...yamlItems(added, `${keyIndent}  `)); return; }
  const rest = lines[at].slice(`${keyIndent}${key}:`.length).replace(/\s+#.*$/, '').trim();
  if (rest) {
    if (!rest.startsWith('[') || !rest.endsWith(']')) throw cannot();
    lines.splice(at, 1, `${keyIndent}${key}:`, ...yamlItems([...current, ...added], `${keyIndent}  `));
    return;
  }
  let end = at;
  for (let i = at + 1; i <= endLimit; i++) {
    const l = lines[i];
    if (l.trim() === '' || /^#/.test(l)) continue;
    if (l.startsWith(keyIndent) && !l.startsWith(`${keyIndent} `) && !l.startsWith(`${keyIndent}-`)) break;
    end = i;
  }
  const indent = /^(\s*)- /.exec(lines.slice(at + 1, end + 1).find(l => /^\s*- /.test(l)) ?? '')?.[1] ?? `${keyIndent}  `; // safety-allow: regular-expression match, no child process
  lines.splice(end + 1, 0, ...yamlItems(added, indent));
}

function setTaskKind(lines, kind) {
  const k = lines.findIndex(l => /^kind:/.test(l));
  if (k >= 0) { lines[k] = `kind: ${kind}`; return; }
  const after = ['stream', 'type', 'title'].map(key => lines.findIndex(l => l.startsWith(`${key}:`))).find(i => i >= 0);
  lines.splice(after == null ? lines.length : after + 1, 0, `kind: ${kind}`);
}

function appendSpecOutput(lines, fm, newOutput, wantOutputs, cannot) {
  const s = lines.findIndex(l => /^spec:/.test(l));
  if (s < 0) throw cannot();
  const sRest = lines[s].slice('spec:'.length).replace(/\s+#.*$/, '').trim();
  if (sRest) {
    if (!sRest.startsWith('{') || !sRest.endsWith('}')) throw cannot();
    lines.splice(s, 1, 'spec:', ...yamlItems({ ...fm.spec, outputs: wantOutputs }, '  '));
    return;
  }
  let specEnd = s;
  for (let i = s + 1; i < lines.length && (/^\s/.test(lines[i]) || lines[i].trim() === '' || /^#/.test(lines[i])); i++) {
    if (lines[i].trim()) specEnd = i;
  }
  const childKey = lines.slice(s + 1, specEnd + 1).map(l => /^(\s+)[A-Za-z_][\w-]*:/.exec(l)).find(Boolean); // safety-allow: regular-expression match, no child process
  const specIndent = childKey?.[1] ?? '  ';
  const o = lines.findIndex((l, i) => i > s && i <= specEnd && l.startsWith(`${specIndent}outputs:`));
  appendYamlList(lines, { key: 'outputs', at: o, endLimit: specEnd, keyIndent: specIndent, current: fm.spec.outputs ?? [], added: [newOutput], cannot });
}

const isStarterSpec = spec => isPlainObject(spec)
  && (spec.consequence === UNFILLED || spec.complexity === UNFILLED || !(Array.isArray(spec.effects?.writes) && spec.effects.writes.length));

function setSpecBlock(lines, wantSpec, cannot) {
  const block = ['spec:', ...yamlItems(wantSpec, '  ')];
  const s = lines.findIndex(l => /^spec:/.test(l));
  if (s < 0) { lines.push(...block); return; }
  const sRest = lines[s].slice('spec:'.length).replace(/\s+#.*$/, '').trim();
  if (sRest) {
    // An empty spec, or a whole single-line flow mapping (as appendSpecOutput reads one); the parse-back check confirms it.
    if (!/^(?:null|~)$/.test(sRest) && !(sRest.startsWith('{') && sRest.endsWith('}'))) throw cannot();
    if (s + 1 < lines.length && /^\s+\S/.test(lines[s + 1])) throw cannot();
    lines.splice(s, 1, ...block);
    return;
  }
  let specEnd = s;
  for (let i = s + 1; i < lines.length && (/^\s/.test(lines[i]) || lines[i].trim() === '' || /^#/.test(lines[i])); i++) {
    if (lines[i].trim()) specEnd = i;
  }
  lines.splice(s, specEnd - s + 1, ...block);
}

export function appendTaskFrontMatter(text, update, ids, main) {
  const { fm } = parseTask(text);
  const cannot = (why = 'its front matter has a layout bugbash approve cannot edit safely') => new Error(`${update.file}: ${why}`);
  const m = FRONT.exec(text); // safety-allow: regular-expression match, no child process
  if (!m) throw cannot();
  if (fm.acceptance_criteria !== undefined && !Array.isArray(fm.acceptance_criteria)) {
    throw new Error(`${update.file}: acceptance_criteria is not a list`);
  }
  const acs = fm.acceptance_criteria ?? [];
  let n = Math.max(0, ...acs.map(a => Number(/^AC(\d+)$/.exec(String(a?.id ?? ''))?.[1] ?? 0))); // safety-allow: regular-expression match, no child process
  const setKindTo = fm.kind == null ? 'bugfix' : null;
  const effectiveKind = setKindTo ?? fm.kind;
  const regId = `AC${++n}`;
  const added = [{
    id: regId,
    ...(effectiveKind === 'bugfix' ? { covers: 'regression-test' } : {}),
    text: fillNumbered(update.criterion.text, ids),
    check: { command: update.criterion.check.command, expected_exit: 0 },
  }];
  if (effectiveKind === 'bugfix' && !acs.some(a => coversOf(a).includes('suite-green') && hasCheck(a))) {
    added.push({ id: `AC${++n}`, covers: 'suite-green', text: 'The whole suite passes.', check: { command: update.suite ?? suiteCommandOf(main), expected_exit: 0 } });
  }
  const pendingPath = pendingCriterion(update.criterion.check.command).test;
  let newOutput = null, wantSpec = null;
  if ((fm.spec == null || isStarterSpec(fm.spec)) && SPEC_KINDS.includes(effectiveKind)) {
    if (isPlainObject(fm.spec) && fm.spec.outputs !== undefined && !Array.isArray(fm.spec.outputs)) throw cannot();
    wantSpec = buildBugfixSpec(update.spec, {
      pendingTestPath: pendingPath,
      regId,
      existingCriteria: acs,
      existingSpec: isPlainObject(fm.spec) ? fm.spec : null,
    });
  } else if (isPlainObject(fm.spec) && (fm.spec.outputs === undefined || Array.isArray(fm.spec.outputs))) {
    const extraAcs = fm.spec.outputs === undefined
      ? acs.filter(a => typeof a?.id === 'string' && a.id.trim() && !coversOf(a).includes('suite-green')).map(a => a.id)
      : [];
    newOutput = { kind: 'path', ref: pendingPath, ac: [...new Set([regId, ...extraAcs])] };
    wantSpec = { ...fm.spec, outputs: [...(fm.spec.outputs ?? []), newOutput] };
    if (!isStarterSpec(fm.spec)) {
      // A complete spec: the fix un-marks the pending test, so it joins the write set (and the finding's own narrow
      // targets with it), or the post-run scope check refuses the fix; a High-tier write promotes the consequence.
      const writes = [];
      for (const w of [...(fm.spec.effects?.writes ?? []), ...(update.spec?.effects?.writes ?? [])]) if (typeof w === 'string' && !writes.includes(w)) writes.push(w);
      if (!writes.some(w => matchesGlob(w, pendingPath))) writes.push(pendingPath);
      if (writes.length > MAX_WRITE_PATHS) throw cannot(`spec.effects.writes would have ${writes.length} paths, above ${MAX_WRITE_PATHS}, with the pending reproducer merged in; narrow the write set first`);
      const high = fm.spec.consequence === 'high' || update.spec?.consequence === 'high'
        || effectiveConsequence({ spec: { consequence: 'low', effects: { writes } } }).consequence === 'high';
      wantSpec = { ...wantSpec, effects: { ...fm.spec.effects, writes }, ...(high ? { consequence: 'high' } : {}) };
      newOutput = null;
    }
  }

  const lines = m[1].split('\n');
  const at = lines.findIndex(l => /^acceptance_criteria:/.test(l));
  appendYamlList(lines, { key: 'acceptance_criteria', at, endLimit: lines.length - 1, keyIndent: '', current: acs, added, cannot });
  if (setKindTo) setTaskKind(lines, setKindTo);
  if (newOutput) appendSpecOutput(lines, fm, newOutput, wantSpec.outputs, cannot);
  else if (wantSpec) setSpecBlock(lines, wantSpec, cannot);

  const next = `---\n${lines.join('\n')}\n---${text.slice(m[0].length) ? `\n${text.slice(m[0].length)}` : '\n'}`;
  const p = parseTask(next);
  const mask = obj => ({ ...obj, kind: null, acceptance_criteria: null, ...(wantSpec ? { spec: null } : {}) });
  if (!p.fm || p.fm.kind !== effectiveKind || !isDeepStrictEqual(p.fm.acceptance_criteria ?? [], [...acs, ...added])
    || (wantSpec && !isDeepStrictEqual(p.fm.spec, wantSpec)) || !isDeepStrictEqual(mask(p.fm), mask(fm))) {
    throw cannot();
  }
  return next;
}

/** The selected open BF task with `append` after its body (and optional regression criterion), read from the attempt's fork so a resumed run writes the same. */
function updatedBf(record, update, ids, env, main) {
  const rel = gitPath(record.worktree, update.file);
  const at = run(record.worktree, 'git', ['show', `${record.fork}:${rel}`], { env });
  if (at.status !== 0) throw new Error(`bugbash approve updates only an existing open BF task: ${update.file} is not on ${record.base}`);
  const { fm } = parseTask(at.stdout);
  if (fm?.id !== update.id || (fm.type ?? prefixOf(fm.id)) !== 'BF') throw new Error(`bugbash approve: ${update.file} is not the BF task ${update.id}`);
  if (CLOSED.includes(fm.status) || !OPEN.includes(fm.status)) throw new Error(`bugbash approve updates only an open BF task: ${update.id} is ${fm.status}`);
  const base = update.criterion ? appendTaskFrontMatter(at.stdout, update, ids, main) : at.stdout;
  return `${base.trimEnd()}\n\n${fillNumbered(update.append, ids).trim()}\n`;
}

/**
 * The project the command lands in. With no --repo, or --repo naming the session's own repository, it is the
 * current one, exactly as before. Another repository must be named by its main checkout; it is read alone: its
 * state folder, and an environment without the session's own ORBIT_* facts (ORBIT_HOME kept).
 */
export function targetOf(cwd, repo = null, env = process.env) {
  const own = () => {
    const p = loadProject(cwd);
    return { p, own: true, env, stateDir: env.ORBIT_STATE_DIR || join(p.main, '.orbit') };
  };
  if (repo == null) return own();
  let path;
  try { path = realpathSync(resolve(cwd, repo)); } catch { throw new Error(`--repo ${repo}: no such folder`); }
  const found = mainCheckout(path), main = found && realpathSync(found);
  if (!main) throw new Error(`--repo ${path} is not a git checkout; name the main checkout of an adopted project`);
  if (path !== main) {
    const top = topLevel(path), inWorktree = top && realpathSync(top) !== main;
    throw new Error(`--repo ${path} is ${inWorktree ? 'a worktree' : 'not the top of its checkout'}; name its main checkout, ${main}`);
  }
  const session = mainCheckout(cwd);
  if (session && realpathSync(session) === main) return own();
  if (!existsSync(join(main, CONFIG_FILE))) throw new Error(`--repo ${main} has not adopted Orbit (no ${CONFIG_FILE})`);
  const foreign = Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('ORBIT_') || k === 'ORBIT_HOME'));
  return { p: loadProject(main), own: false, env: foreign, stateDir: join(main, '.orbit') };
}

// Check declared Node dependencies without installing or linking them. Other ecosystems signal missing
// dependencies in their command's diagnostic; every other failure remains a failed preflight.
function missingDependencies(worktree) {
  const file = join(worktree, 'package.json');
  if (!existsSync(file)) return [];
  const pkg = JSON.parse(readFileSync(file, 'utf8')), require = createRequire(file);
  return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter(name => {
    try { require.resolve(name); return false; } catch { return true; }
  });
}
const missingDiagnostic = text => /ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|Cannot find (?:package|module)|ModuleNotFoundError|No module named|command not found|:\s+\S+:\s+not found/.test(text);

function preflight(p, record, line, baseEnv) {
  const cwd = record.worktree, ids = record.tasks.map(t => t.id);
  const env = { ...baseEnv, ORBIT_MAIN: p.main, ORBIT_BACKLOG_DIR: p.backlog.dir,
    ORBIT_BACKLOG_CLI: p.backlog.cli, ORBIT_BACKLOG_OPERATOR: p.backlog.operator || 'operator' };
  for (const args of [['lint'], ...ids.map(id => ['ready', id])]) {
    line(checked(cwd, process.execPath, [join(OPS, 'backlog_cli.mjs'), ...args], { env }).trim());
  }
  for (const id of ids) {
    const advisory = run(cwd, process.execPath, [join(OPS, 'backlog_cli.mjs'), 'lint', '--run-checks', id], { env });
    line(`Advisory lint --run-checks${ids.length > 1 ? ` ${id}` : ''}:\n${advisory.stdout || ''}${advisory.stderr || advisory.error?.message || ''}`.trim());
  }
  for (const entry of p.backlog.preflight ?? []) {
    const missing = entry.deps ? missingDependencies(cwd) : [];
    if (missing.length) { line(`${entry.name}: left to CI (dependencies unavailable: ${missing.join(', ')})`); continue; }
    const r = run(cwd, '/bin/sh', ['-c', entry.run], { env }); // safety-allow: project's configured backlog.preflight command, not draft metadata
    const output = `${r.stdout || ''}${r.stderr || r.error?.message || ''}`;
    if (r.status !== 0) {
      if (entry.deps && missingDiagnostic(output)) { line(`${entry.name}: left to CI (dependencies unavailable)\n${output}`); continue; }
      throw new Error(`${entry.name} failed:\n${output || `exit ${r.status}`}`);
    }
    line(`${entry.name}: passed${output ? `\n${output.trim()}` : ''}`);
  }
}

/** Assert both the final tree and each dirty/index path; checks and hooks cannot smuggle another file. */
function confine(record, git) {
  const { worktree: cwd, fork } = record;
  const files = record.tasks.map(t => gitPath(cwd, t.file));
  const tests = (record.extras?.tests ?? []).map(f => gitPath(cwd, f));
  const updates = (record.extras?.updates ?? []).map(f => gitPath(cwd, f));
  if (git(cwd, 'branch', '--show-current') !== record.branch) throw new Error('mint worktree changed branches');
  const changes = [
    ...names(git(cwd, 'diff', '--name-only', '--no-renames', '-z', fork, 'HEAD', '--')),
    ...names(git(cwd, 'diff', '--name-only', '--no-renames', '-z', '--')),
    ...names(git(cwd, 'diff', '--cached', '--name-only', '--no-renames', '-z', '--')),
    ...names(git(cwd, 'ls-files', '--others', '--exclude-standard', '-z')),
  ];
  const allowed = [...files, ...tests, ...updates];
  if (changes.some(f => !allowed.includes(f))) {
    throw new Error(record.extras
      ? `bugbash approve may change only its new task files, the selected open BF tasks and pending tests under ${record.extras.dir}`
      : `mint may change only ${files.length > 1 ? 'its new files' : 'one new file'} under the backlog folder`);
  }
  if (record.extras) {
    // The test root and the backlog folder as Git names them, so a link in the worktree cannot move a file across.
    const root = `${gitPath(cwd, record.extras.dir)}/`, backlog = `${gitPath(cwd, record.extras.backlog)}/`;
    if (tests.some(f => !f.startsWith(root) || f.startsWith(backlog))) throw new Error(`bugbash approve writes pending tests only under ${record.extras.dir}`);
    if (updates.some(f => {
      if (!f.startsWith(backlog) || f.slice(backlog.length).includes('/')) return true;
      const base = basename(f);
      if (!/^(?:bf|t)-[0-9a-z]{8,16}\.md$/.test(base)) return true;
      if (base.startsWith('t-')) {
        const { fm } = parseTask(readFileSync(containedPath(cwd, f), 'utf8'));
        return fm?.type !== 'BF';
      }
      return false;
    })) throw new Error('bugbash approve updates only open BF task files in the backlog folder');
  }
  for (const file of [...files, ...tests]) {
    if (git(cwd, 'ls-tree', fork, '--', file)) throw new Error(files.includes(file) ? 'mint cannot overwrite an existing task' : `bugbash approve cannot overwrite the existing file ${file}`);
  }
  for (const file of updates) if (!git(cwd, 'ls-tree', fork, '--', file)) throw new Error(`bugbash approve updates only an existing open BF task: ${file} is not on the base`);
  for (const file of allowed) {
    const mode = git(cwd, 'ls-files', '--stage', '--', file).split(' ')[0];
    if (mode && mode !== '100644') throw new Error('mint task must be an ordinary file');
  }
  return allowed;
}

/** A pid of a live process holding another attempt on this branch, else null. */
function liveAttempt(dir, branch, own) {
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    if (!name.endsWith('.json') || name === `${own}.json`) continue;
    let other, holder;
    try { other = JSON.parse(readFileSync(join(dir, name), 'utf8')); } catch { continue; }
    if (other?.branch !== branch) continue;
    try { holder = JSON.parse(readFileSync(join(dir, `${name.slice(0, -'.json'.length)}.lock`, 'holder.json'), 'utf8')); } catch { continue; }
    if (Number.isInteger(holder?.pid) && living(holder.pid)) return holder.pid;
  }
  return null;
}

/**
 * --pr: the attempt record of an open chore/mint-* pull request whose diff adds only task files under the backlog
 * folder. The branch is its head, each task keeps the id and stamps of its file. Refuses before changing anything.
 */
function adoptPullRequest({ p, number, drafts, fms, paths, root, api, git, env, line }) {
  const view = api.json(['pr', 'view', String(number), '--json', 'number,state,headRefName,baseRefName,url,isCrossRepository']);
  if (view?.state !== 'OPEN') throw new Error(`pull request #${number} is ${String(view?.state ?? 'unreadable').toLowerCase()}; --pr repairs only an open pull request`);
  const branch = view.headRefName;
  if (typeof branch !== 'string' || !/^chore\/mint-[A-Za-z0-9][A-Za-z0-9._-]*$/.test(branch)) throw new Error(`pull request #${number} is not a mint pull request: its head is ${branch}, not a chore/mint-* branch`);
  if (view.isCrossRepository) throw new Error(`pull request #${number} comes from another repository; --pr repairs only a branch of this one`);
  if (view.baseRefName !== p.base) throw new Error(`pull request #${number} targets ${view.baseRefName}, not ${p.base}`);
  if (p.protected.includes(branch)) throw new Error('mint refuses a protected branch name');
  const pid = liveAttempt(paths.dir, branch, paths.key);
  if (pid) throw new Error(`${branch} is held by a running mint attempt (pid ${pid}); retry once it ends`);
  line(`fetching ${branch}…`);
  const existed = run(p.main, 'git', ['show-ref', '-q', '--verify', `refs/heads/${branch}`], { env }).status === 0;
  // No force: a local branch that is ahead of, or apart from, its origin, or checked out anywhere, is refused by git.
  git(p.main, 'fetch', '-q', 'origin', p.base, `refs/heads/${branch}:refs/heads/${branch}`);
  try {
    return { ...tasksOfPullRequest({ p, number, drafts, fms, branch, git }), version: 2, main: p.main, drafts, base: p.base, root, branch,
      worktree: join(root, branch.replaceAll('/', '-')), pr: number, url: view.url ?? null, state: 'adopted', ownsBranch: !existed };
  } catch (error) {
    if (!existed) git(p.main, 'branch', '-D', branch);
    throw error;
  }
}

function tasksOfPullRequest({ p, number, drafts, fms, branch, git }) {
  const fork = git(p.main, 'merge-base', `origin/${p.base}`, branch);
  const dir = gitPath(p.main, p.backlog.dir) || '.';
  const entries = names(git(p.main, 'diff', '--name-status', '--no-renames', '-z', fork, branch, '--'));
  const tasks = [];
  for (let i = 0; i < entries.length; i += 2) {
    const [status, path] = [entries[i], entries[i + 1]], name = basename(path, '.md');
    const fm = status === 'A' && dirname(path) === dir && path.endsWith('.md') && name === name.toLowerCase() && TASK_ID.test(name.toUpperCase())
      ? parseTask(git(p.main, 'show', `${branch}:${path}`)).fm : null;
    if (typeof fm?.id !== 'string' || fm.id.toLowerCase() !== name) throw new Error(`pull request #${number} changes ${path}; --pr repairs only new task files under ${p.backlog.dir}`);
    tasks.push({ id: fm.id, file: `${p.backlog.dir}/${name}.md`, stamps: stampsOf(fm) });
  }
  if (!tasks.length) throw new Error(`pull request #${number} holds no task file`);
  if (tasks.length !== drafts.length) throw new Error(`pull request #${number} holds ${tasks.length} task files; name ${tasks.length} drafts`);
  const ordered = drafts.length === 1 ? tasks : fms.map(fm => tasks.find(t => t.id === fm.id));
  if (ordered.some(t => !t) || new Set(ordered).size !== ordered.length) throw new Error(`pull request #${number} holds several tasks: give each draft the id of the task it replaces`);
  return { tasks: ordered, fork };
}

/** Legacy single-draft records carried the task as id/file/stamps; read them as a run of one. */
function readRecord(file) {
  const r = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(r.drafts)) r.drafts = typeof r.draft === 'string' ? [r.draft] : [];
  if (!Array.isArray(r.tasks)) r.tasks = r.id ? [{ id: r.id, file: r.file, stamps: r.stamps }] : [];
  delete r.draft;
  return r;
}

/** Whether a mint payload triggers `socrates.specPanelGate`: RS/AR/NF/EN, multi-task wave (>= 2), or consequence: high. */
export function needsSpecPanelGate({ tasks = [], initiative = null, memberCount = null } = {}) {
  const list = Array.isArray(tasks) ? tasks.filter(Boolean) : [];
  const gatedTypes = new Set();
  if (initiative) gatedTypes.add('EN');
  let highConsequenceCount = 0;
  for (const t of list) {
    const type = typeof t.type === 'string' ? t.type.trim().toUpperCase() : '';
    if (PANEL_GATED_TYPES.includes(type)) gatedTypes.add(type);
    if (effectiveConsequence(t).consequence === 'high') highConsequenceCount++;
  }
  const totalCount = Number.isInteger(memberCount)
    ? memberCount
    : list.length + (Array.isArray(initiative?.members) ? initiative.members.length : 0);
  const reasons = [];
  if (gatedTypes.size > 0) reasons.push(`type ${[...gatedTypes].join('/')}`);
  if (totalCount >= 2) reasons.push(`multi-task wave (${totalCount} tasks/members)`);
  if (highConsequenceCount > 0) reasons.push('consequence: high');
  return {
    required: reasons.length > 0,
    reasons,
    gatedTypes: [...gatedTypes],
    totalCount,
    highConsequenceCount,
  };
}

/**
 * Enforce `socrates.specPanelGate` before minting: requires a passing `panel check --require-all --require-rewrite`
 * on the source spec/plan note (`--note` or `plan.panelNote`) with platform-aware seats, unless `--skip-panel <reason>`
 * records explicit operator override provenance, or `operatorApproval` records the operator's own approval of the
 * whole plan (`orbit bugbash approve`, outside any agent session, as `orbit router grant` is).
 */
export function verifySpecPanelGate({
  enabled = false,
  tasks = [],
  initiative = null,
  memberCount = null,
  note = null,
  allowDegraded = null,
  skipPanel = null,
  operatorApproval = null,
  main,
  ideas = null,
  cwd = process.cwd(),
  env = process.env,
  platform = process.platform,
} = {}) {
  if (allowDegraded !== null && allowDegraded !== undefined && !String(allowDegraded).trim()) {
    throw new Error('--allow-degraded requires a non-empty reason');
  }
  if (skipPanel !== null && skipPanel !== undefined && !String(skipPanel).trim()) {
    throw new Error('--skip-panel requires a non-empty reason');
  }
  const cleanDegraded = allowDegraded != null ? String(allowDegraded).trim() : null;
  const cleanSkip = skipPanel != null ? String(skipPanel).trim() : null;
  if (!enabled) {
    return { ok: true, required: false, skipped: false, reasons: [], reasonSummary: '', skipReason: null, notePath: null, panelRecordPath: null, reviewersRan: [], degraded: null };
  }
  const need = needsSpecPanelGate({ tasks, initiative, memberCount });
  if (!need.required) {
    return { ok: true, required: false, skipped: false, reasons: [], reasonSummary: '', skipReason: null, notePath: null, panelRecordPath: null, reviewersRan: [], degraded: null };
  }
  const reasonSummary = need.reasons.join('; ');
  if (cleanSkip) {
    return { ok: true, required: true, skipped: true, reasons: need.reasons, reasonSummary, skipReason: cleanSkip, notePath: null, panelRecordPath: null, reviewersRan: [], degraded: null };
  }
  if (operatorApproval) {
    // The caller's own environment too: a --repo target's env has the session's ORBIT_* markers stripped.
    const session = agentSession(env) ?? agentSession(process.env);
    if (session) throw new Error(`socrates.specPanelGate: operator approval is the operator's act, not an agent session's (${session})`);
    if (typeof operatorApproval.command !== 'string' || !operatorApproval.command.trim() || typeof operatorApproval.at !== 'string' || !operatorApproval.at.trim()) {
      throw new Error('socrates.specPanelGate: operator approval names no command and time');
    }
    return { ok: true, required: true, skipped: false, approved: { command: operatorApproval.command, at: operatorApproval.at, tty: operatorApproval.tty === true },
      reasons: need.reasons, reasonSummary, skipReason: null, notePath: null, panelRecordPath: null, reviewersRan: [], degraded: null };
  }
  if (!note || typeof note !== 'string' || !note.trim()) {
    throw new Error(
      `socrates.specPanelGate requires a verified panel-synthesized spec/plan note (--note <note.md> or plan.panelNote) for ${reasonSummary}; `
      + 'run `orbit socrates panel --file <note.md> --require-all`, rewrite V2, and verify `orbit socrates panel check --file <note.md> --require-rewrite`, or pass --skip-panel "<reason>"',
    );
  }
  const home = env?.HOME || homedir();
  const expanded = expandHome(note.trim(), home);
  const candidate = resolve(cwd || main || process.cwd(), expanded);
  if (!existsSync(candidate)) {
    throw new Error(`socrates.specPanelGate: source spec/plan note not found: ${note}`);
  }
  const realNote = realpathSync(candidate);
  if (!realNote.endsWith('.md') || !candidate.endsWith('.md') || !statSync(realNote).isFile()) {
    throw new Error(`socrates.specPanelGate: source spec/plan note must be a Markdown (.md) file: ${note}`);
  }
  const realMain = main && existsSync(main) ? realpathSync(main) : main;
  const realIdeas = ideas && existsSync(ideas) ? realpathSync(ideas) : ideas;
  let panelRecordPath;
  if (realIdeas && realNote.startsWith(realIdeas + sep)) {
    panelRecordPath = critiquePath(realNote, 'panel', { ideas: realIdeas, main: realMain });
  } else if (realMain && realNote.startsWith(realMain + sep)) {
    panelRecordPath = critiquePath(realNote, 'panel', { ideas: realIdeas, main: realMain });
  } else {
    panelRecordPath = realNote.replace(/\.md$/, '') + '.socrates-panel.md';
  }
  if (!existsSync(panelRecordPath)) {
    throw new Error(
      `socrates.specPanelGate: missing Socrates panel record (${panelRecordPath}) for ${note} (${reasonSummary}); `
      + `run \`orbit socrates panel --file ${note} --require-all\`, rewrite V2, and verify \`orbit socrates panel check --file ${note} --require-rewrite\`, or pass --skip-panel "<reason>"`,
    );
  }
  const noteText = readFileSync(realNote, 'utf8');
  const recordText = readFileSync(panelRecordPath, 'utf8');
  const gaps = checkPanel(noteText, recordText, {
    requireAll: true,
    allowDegraded: cleanDegraded,
    requireRewrite: true,
    platform,
    documentPath: realNote,
  });
  if (gaps.length > 0) {
    throw new Error(
      `socrates.specPanelGate: panel check --require-rewrite failed for ${note} (${reasonSummary}) on ${platform} `
      + `(required seats: ${platformRequiredReviewers(platform).join(',')}): ${gaps.join('; ')}`,
    );
  }
  const parsed = parsePanelRecord(recordText);
  const reviewersRan = parsed.reviewers.filter((r) => r[1] === 'ran').map((r) => r[0]);
  return {
    ok: true,
    required: true,
    skipped: false,
    reasons: need.reasons,
    reasonSummary,
    skipReason: null,
    notePath: realNote,
    panelRecordPath,
    reviewersRan,
    degraded: cleanDegraded ?? parsed.degradedReason ?? null,
  };
}

/** One-line provenance string for mint PR bodies when `socrates.specPanelGate` applies. */
export function formatPanelGateProvenance(gate) {
  if (!gate?.required) return '';
  const oneLine = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (gate.skipped) {
    return `Spec panel gate: skipped (--skip-panel: ${oneLine(gate.skipReason)}) [${gate.reasonSummary}]`;
  }
  if (gate.approved) {
    return `Spec panel gate: operator approval (${oneLine(gate.approved.command)} at ${oneLine(gate.approved.at)}${gate.approved.tty ? ', at a terminal' : ''}) [${gate.reasonSummary}]`;
  }
  const seats = gate.reviewersRan?.length ? gate.reviewersRan.join(', ') : 'none';
  const deg = gate.degraded ? `; degraded: ${oneLine(gate.degraded)}` : '';
  return `Spec panel gate: verified (${basename(gate.notePath)}; seats: ${seats}${deg}) [${gate.reasonSummary}]`;
}

/**
 * bugbash ({ tests, updates }, see bugbashExtras) and operatorApproval come only from `orbit bugbash approve`, in
 * process: the mint command line takes neither.
 */
export function mintFrom({ from, repo = null, pr = null, note = null, allowDegraded = null, skipPanel = null, bugbash = null, operatorApproval = null, platform = process.platform, check = false, json = false, cwd = process.cwd() }) {
  const sources = [from ?? []].flat();
  if (!sources.length) throw new Error(USAGE);
  const number = pr == null ? null : Number(pr);
  if (pr != null && !(Number.isInteger(number) && number > 0 && /^[0-9]+$/.test(String(pr)))) throw new Error('--pr takes a pull request number');
  if (bugbash && pr != null) throw new Error('--pr repairs a plain mint, not a bugbash approval: rerun orbit bugbash approve to resume');
  const target = targetOf(cwd, repo), { p, env } = target, git = gitWith(env);
  if (where(p.main).state === 'installed' || (target.own && where(cwd).state === 'installed')) throw new Error('mint refuses the installed copy of Orbit');
  if (!builtinBacklog(p.main, p.backlog)) throw new Error('mint needs Orbit\'s built-in backlog');
  const drafts = sources.map(s => realpathSync(resolve(cwd, s)));
  if (new Set(drafts).size !== drafts.length) throw new Error('a draft is named more than once');
  const texts = drafts.map(d => readFileSync(d, 'utf8'));
  const fms = texts.map((text, i) => {
    const at = drafts.length > 1 ? ` (draft ${i + 1}, ${drafts[i]})` : '';
    const parsed = parseTask(text);
    if (!parsed.fm || typeof parsed.fm.title !== 'string' || !parsed.fm.title.trim()) throw new Error(`invalid draft${at}: ${parsed.error || 'a title is required'}`);
    if (parsed.fm.type != null && !Object.hasOwn(TYPES, parsed.fm.type)) throw new Error(`invalid draft task type${at}`);
    return parsed.fm;
  });
  checkPlaceholders(texts);
  const extras = bugbash ? bugbashExtras(p, bugbash) : null;
  const originNotes = [...new Set(fms.map((fm) => (typeof fm?.origin?.note === 'string' && fm.origin.note.trim() ? fm.origin.note.trim() : null)).filter(Boolean))];
  const resolvedNote = note ?? (originNotes.length === 1 ? originNotes[0] : null);
  const panelGate = verifySpecPanelGate({
    enabled: p.socrates?.specPanelGate === true,
    tasks: fms,
    memberCount: fms.length,
    note: resolvedNote,
    allowDegraded,
    skipPanel,
    operatorApproval,
    main: p.main,
    ideas: (target.own ? env.ORBIT_IDEAS : null) || p.ideas,
    cwd,
    env,
    platform,
  });
  containedPath(p.main, p.backlog.dir);
  const slug = slugOf(fms[0].title);
  if (p.protected.includes(`chore/mint-${slug}`)) throw new Error('mint refuses a protected branch name');
  const paths = mintPaths(p.main, drafts, target.stateDir);
  mkdirSync(paths.dir, { recursive: true });
  const release = acquireHeldLock(paths.lock, { waitMs: 0, maxHoldMs: Infinity });
  let record, abandoned = null, active = false, checkedAttempt = null;
  const line = message => (json ? process.stderr : process.stdout).write(`${message}\n`);
  const update = fields => { Object.assign(record, fields); writeAtomic(paths.status, `${JSON.stringify(record)}\n`); };
  // id, file and stamps name the run's first task, as a single-draft record always has.
  const setTasks = tasks => update({ tasks, id: tasks[0]?.id ?? null, file: tasks[0]?.file ?? null, stamps: tasks[0]?.stamps ?? null });
  const remove = () => {
    if (active) { git(p.main, 'worktree', 'remove', '--force', record.worktree); active = false; }
  };
  const rootOf = () => {
    const nested = join(p.main, '.orbit', 'mint-worktrees');
    const ignored = run(p.main, 'git', ['check-ignore', '-q', '--', `${nested}/probe`], { env }).status === 0;
    return join(ignored ? nested : resolve(p.main, p.worktrees), paths.key);
  };
  try {
    record = existsSync(paths.status) ? readRecord(paths.status) : null;
    // A dry run of a correction borrows the recorded branch without changing its commit or receipt.
    if (check && record?.branch) checkedAttempt = JSON.stringify(record);
    if (record && (record.main !== p.main || JSON.stringify(record.drafts) !== JSON.stringify(drafts))) throw new Error('attempt belongs to a different draft or repository');
    const extrasRecord = extras && { dir: extras.dir, backlog: p.backlog.dir, tests: extras.tests.map(t => t.path), updates: extras.updates.map(u => u.file), digest: extras.digest };
    if (record && (record.extras?.digest ?? null) !== (extras?.digest ?? null)) {
      // An attempt with a branch is bound to its payload; one that failed before cutting holds nothing to protect.
      if (record.branch) throw new Error('attempt belongs to a different bugbash approval');
      if (extrasRecord) record.extras = extrasRecord; else delete record.extras;
    }
    let repoInfo, api, open, lookedUp = false;
    if (number != null && record?.branch) {
      if (record.pr !== number) throw new Error(`this draft's own attempt is on ${record.branch}${record.pr ? ` (#${record.pr})` : ''}; rerun without --pr to resume it`);
    } else if (number != null) {
      repoInfo = repository(p.main); api = github(p.main, repoInfo.nameWithOwner);
      const adopted = adoptPullRequest({ p, number, drafts, fms, paths, root: rootOf(), api, git, env, line });
      record = adopted; update({}); setTasks(adopted.tasks);
    }
    if (!record?.branch && !record?.root) {
      record = { version: 2, main: p.main, drafts, base: p.base, root: rootOf(), tasks: [], branch: null, pr: null, state: 'cutting', ...(extras ? { extras: extrasRecord } : {}) };
      setTasks([]);
    }
    // Recover the cut -> journal gap using only this attempt's private, pre-recorded root.
    const trees = git(p.main, 'worktree', 'list', '--porcelain').split('\n\n').map(block => ({
      path: block.match(/^worktree (.+)$/m)?.[1], branch: block.match(/^branch refs\/heads\/(.+)$/m)?.[1],
    }));
    abandoned = trees.find(t => t.path?.startsWith(`${record.root}/`));
    if (abandoned) {
      if (record.branch && abandoned.branch !== record.branch) throw new Error('attempt worktree changed branches');
      update({ branch: abandoned.branch, worktree: abandoned.path });
      if (!record.fork) update({ fork: git(p.main, 'merge-base', `origin/${record.base}`, record.branch) });
      if (record.tasks.length < drafts.length) {
        // Allocation journals each task as it is made: at most the one being made is on disk unrecorded.
        const known = record.tasks.map(t => gitPath(record.worktree, t.file));
        const extraFiles = [...(record.extras?.tests ?? []), ...(record.extras?.updates ?? [])].map(f => gitPath(record.worktree, f));
        const files = [...new Set([...names(git(record.worktree, 'ls-files', '--others', '--exclude-standard', '-z')),
          ...names(git(record.worktree, 'diff', '--name-only', '-z', record.fork, '--'))])].filter(f => !known.includes(f) && !extraFiles.includes(f));
        const dir = gitPath(record.worktree, p.backlog.dir);
        if (files.length === 1 && dirname(files[0]) === (dir || '.')) {
          const fm = parseTask(readFileSync(containedPath(record.worktree, files[0]), 'utf8')).fm;
          if (typeof fm?.id === 'string') {
            const file = `${p.backlog.dir}/${fm.id.toLowerCase()}.md`;
            if (gitPath(record.worktree, file) === files[0]) setTasks([...record.tasks, { id: fm.id, file, stamps: stampsOf(fm) }]);
          }
        }
        if (files.length && record.tasks.length === known.length) throw new Error(`mint may change only ${drafts.length > 1 ? 'its new files' : 'one new file'} under the backlog folder`);
      }
      // Never hand an abandoned worktree to another session: recreate our own attachment this run.
      if (record.tasks.length) confine(record, git);
      git(p.main, 'worktree', 'remove', '--force', abandoned.path);
      abandoned = null;
    }
    if (record.branch) {
      repoInfo ??= repository(p.main); api ??= github(p.main, repoInfo.nameWithOwner);
      open = findPullRequest(api, record.branch, record.base); lookedUp = true;
    }
    if (record.branch) {
      if (p.protected.includes(record.branch)) throw new Error('mint refuses a protected branch name');
      mkdirSync(record.root, { recursive: true });
      git(p.main, 'worktree', 'add', '-q', '--', record.worktree, record.branch);
    } else {
      let candidate = `chore/mint-${slug}`;
      for (let n = 2; run(p.main, 'git', ['show-ref', '-q', '--verify', `refs/heads/${candidate}`], { env }).status === 0
        || existsSync(join(record.root, candidate.replaceAll('/', '-'))); n++) candidate = `chore/mint-${slug}-${n}`;
      if (p.protected.includes(candidate)) throw new Error('mint refuses a protected branch name');
      const worktree = join(record.root, candidate.replaceAll('/', '-'));
      process.stderr.write(`fetching origin/${p.base}…\n`);
      git(p.main, 'fetch', '-q', 'origin', p.base);
      mkdirSync(record.root, { recursive: true });
      git(p.main, 'worktree', 'add', '-q', '--no-track', '-b', candidate, worktree, `origin/${p.base}`);
      update({ branch: candidate, worktree, fork: git(p.main, 'rev-parse', candidate), state: 'cut' });
    }
    active = true;
    if (p.protected.includes(record.branch)) throw new Error('mint refuses a protected branch name');
    const b = backlogOf(record.worktree, { ORBIT_BACKLOG_DIR: p.backlog.dir, ORBIT_BACKLOG_CLI: p.backlog.cli });
    for (let i = record.tasks.length; i < drafts.length; i++) {
      const made = create(b, { title: fms[i].title, type: fms[i].type, origin: originOf(env, p.main) });
      const fm = parseTask(readFileSync(containedPath(record.worktree, made.file), 'utf8')).fm;
      setTasks([...record.tasks, { id: made.id, file: made.file, stamps: stampsOf(fm) }]);
    }
    const ids = record.tasks.map(t => t.id);
    record.tasks.forEach((task, i) => {
      const file = containedPath(record.worktree, task.file);
      if (!file.startsWith(`${b.dir}/`) || relative(b.dir, file) !== `${task.id.toLowerCase()}.md`) throw new Error('mint may write only new files under the backlog folder');
      writeAtomic(file, stampDraft(texts[i], task.stamps, ids), { mode: 0o644 });
    });
    for (const t of extras?.tests ?? []) {
      const file = containedPath(record.worktree, t.path);
      mkdirSync(dirname(file), { recursive: true });
      containedPath(record.worktree, t.path);
      writeAtomic(file, fillNumbered(t.text, ids), { mode: 0o644 });
    }
    for (const u of extras?.updates ?? []) writeAtomic(containedPath(record.worktree, u.file), updatedBf(record, u, ids, env, p.main), { mode: 0o644 });
    update({ state: 'checking', error: null });
    confine(record, git);
    preflight(p, record, line, env);
    const gitFiles = confine(record, git);
    const one = s => s.replace(/[\r\n]+/g, ' ');
    const title = ids.length === 1 ? `backlog: mint ${ids[0]}, ${one(fms[0].title)}` : `backlog: mint ${ids.join(', ')}`;
    if (panelGate.required) update({ panelGate });
    if (check) {
      const gateLine = formatPanelGateProvenance(panelGate);
      if (gateLine) line(gateLine);
      line(`Would push ${record.branch}: ${record.tasks.map(t => t.file).join(', ')}\n${title}`);
      remove();
      if (checkedAttempt) {
        writeAtomic(paths.status, `${checkedAttempt}\n`);
        record.state = 'checked';
      } else {
        // A --pr dry run deletes only the local branch it fetched itself.
        if (record.ownsBranch !== false) git(p.main, 'branch', '-D', record.branch);
        update({ state: 'checked', branch: null, root: null });
      }
      if (json) process.stdout.write(`${JSON.stringify(record)}\n`);
      return record;
    }
    repoInfo ??= repository(p.main); api ??= github(p.main, repoInfo.nameWithOwner);
    if (!lookedUp) open = findPullRequest(api, record.branch, record.base);
    const gateProvenance = formatPanelGateProvenance(panelGate);
    const extraLines = extras ? [...extras.updates.map(u => `Update ${u.id}: bugbash member and evidence`), ...extras.tests.map(t => `Pending test ${t.path}`)] : [];
    const body = `${[...record.tasks.map((t, i) => `Mint ${t.id}: ${one(fms[i].title)}`), ...extraLines].join('\n')}${gateProvenance ? `\n\n${gateProvenance}` : ''}\n`;
    const bodyFile = join(paths.dir, `${paths.key}-body.md`); writeFileSync(bodyFile, body);
    git(record.worktree, 'add', '--', ...gitFiles);
    confine(record, git);
    if (run(record.worktree, 'git', ['diff', '--cached', '--quiet', '--', ...gitFiles], { env }).status !== 0) {
      git(record.worktree, 'commit', '--only', '-m', title, '--', ...gitFiles);
    }
    confine(record, git);
    update({ state: 'committed', head: git(record.worktree, 'rev-parse', 'HEAD') });
    git(record.worktree, 'push', '--set-upstream', 'origin', record.branch);
    update({ state: 'pushed' });
    remove();
    open = publishPullRequest({ api, pr: open, base: record.base, branch: record.branch, title, body, bodyFile });
    update({ state: 'proposed', pr: open.number, url: open.url ?? null });
    // The landing is the target's: its yolo and landing authority, never the session's own project's.
    landPullRequest({ api, repo: repoInfo, pr: open, base: record.base, branch: record.branch, head: record.head,
      yolo: autonomy(p.main, { env }).yolo, authority: p.landing?.authority, land: p.commands?.land, cwd: p.main, report: { update, line } });
    if (json) process.stdout.write(`${JSON.stringify(record)}\n`);
    return record;
  } catch (error) {
    if (record) {
      // A committed task remains discoverable in NOT LANDED. An uncommitted failed preflight leaves nothing.
      const committed = record.branch && record.fork && git(p.main, 'rev-parse', record.branch) !== record.fork;
      remove();
      if (checkedAttempt) writeAtomic(paths.status, `${checkedAttempt}\n`);
      else if (record.branch && !committed && !abandoned) { git(p.main, 'branch', '-D', record.branch); update({ branch: null, root: null }); setTasks([]); }
      if (!checkedAttempt) update({ state: 'failed', error: error.message });
    }
    throw error;
  } finally { release(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { from: { type: 'string', multiple: true }, repo: { type: 'string' }, pr: { type: 'string' },
      note: { type: 'string' }, 'allow-degraded': { type: 'string' }, 'skip-panel': { type: 'string' },
      check: { type: 'boolean' }, json: { type: 'boolean' } } });
    if (!values.from?.length) throw new Error(USAGE);
    mintFrom({
      from: values.from,
      repo: values.repo,
      pr: values.pr,
      note: values.note ?? null,
      allowDegraded: values['allow-degraded'] ?? null,
      skipPanel: values['skip-panel'] ?? null,
      check: values.check,
      json: values.json,
    });
  } catch (error) { console.error(`mint: ${error.message}`); process.exitCode = 1; }
}
