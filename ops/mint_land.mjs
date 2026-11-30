#!/usr/bin/env node
// One finished draft, one owned attempt, one new backlog file. No dependency installation.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { stringify } from 'yaml';
import { loadProject } from '../plugin/lib/config.mjs';
import { resolvePath, where } from '../plugin/lib/installed.mjs';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { acquireHeldLock, writeAtomic } from '../plugin/lib/state.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { findPullRequest, github, repository, publishPullRequest, landPullRequest } from '../lib/backlog-land.mjs';
import { backlogOf, create, originOf, parseTask, TYPES } from './backlog_cli.mjs';
import { cutMintWorktree, slugOf } from './backlog_mint.mjs';

const OPS = dirname(fileURLToPath(import.meta.url));
const names = text => text.split('\0').filter(Boolean);
const run = (cwd, command, args, options = {}) => spawnSync(command, args, { cwd, encoding: 'utf8', ...options });
const checked = (cwd, command, args, options) => {
  const r = run(cwd, command, args, options);
  if (r.status !== 0) throw new Error(`${command} ${args.slice(0, 2).join(' ')} failed:\n${r.stdout || ''}${r.stderr || r.error?.message || `exit ${r.status}`}`);
  return r.stdout;
};
const git = (cwd, ...args) => checked(cwd, 'git', args).trimEnd();
// Task records keep their configured alias; Git names the validated target, including on retries.
const gitPath = (cwd, file) => relative(resolvePath(cwd), resolvePath(containedPath(cwd, file)));

export function mintPaths(main, draft, stateDir = process.env.ORBIT_STATE_DIR || join(main, '.orbit')) {
  const key = createHash('sha256').update(`${main}\0${draft}`).digest('hex');
  const dir = resolve(stateDir, 'mint-land');
  return { key, dir, status: join(dir, `${key}.json`), lock: join(dir, `${key}.lock`) };
}

/** Drafts have the ordinary task schema. Only allocation-owned metadata is replaced. */
export function stampDraft(text, stamps) {
  const { fm, body, error } = parseTask(text);
  if (!fm) throw new Error(`invalid draft: ${error}`);
  return (`---\n${stringify({ ...fm, ...stamps }, { lineWidth: 0 })}---\n\n${body}\n`)
    .replaceAll('MINT-ID', stamps.id).replaceAll('mint-id', stamps.id.toLowerCase());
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

function preflight(p, record, line) {
  const cwd = record.worktree;
  const env = { ...process.env, ORBIT_MAIN: p.main, ORBIT_BACKLOG_DIR: p.backlog.dir,
    ORBIT_BACKLOG_CLI: p.backlog.cli, ORBIT_BACKLOG_OPERATOR: p.backlog.operator || 'operator' };
  for (const args of [['lint'], ['ready', record.id]]) {
    line(checked(cwd, process.execPath, [join(OPS, 'backlog_cli.mjs'), ...args], { env }).trim());
  }
  const advisory = run(cwd, process.execPath, [join(OPS, 'backlog_cli.mjs'), 'lint', '--run-checks', record.id], { env });
  line(`Advisory lint --run-checks:\n${advisory.stdout || ''}${advisory.stderr || advisory.error?.message || ''}`.trim());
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
function confine(record) {
  const { worktree: cwd, fork } = record;
  const file = gitPath(cwd, record.file);
  if (git(cwd, 'branch', '--show-current') !== record.branch) throw new Error('mint worktree changed branches');
  const changes = [
    ...names(git(cwd, 'diff', '--name-only', '--no-renames', '-z', fork, 'HEAD', '--')),
    ...names(git(cwd, 'diff', '--name-only', '--no-renames', '-z', '--')),
    ...names(git(cwd, 'diff', '--cached', '--name-only', '--no-renames', '-z', '--')),
    ...names(git(cwd, 'ls-files', '--others', '--exclude-standard', '-z')),
  ];
  if (changes.some(f => f !== file)) throw new Error('mint may change only one new file under the backlog folder');
  if (git(cwd, 'ls-tree', fork, '--', file)) throw new Error('mint cannot overwrite an existing task');
  const mode = git(cwd, 'ls-files', '--stage', '--', file).split(' ')[0];
  if (mode && mode !== '100644') throw new Error('mint task must be an ordinary file');
  return file;
}

export function mintFrom({ from, check = false, json = false, cwd = process.cwd() }) {
  const p = loadProject(cwd);
  if (where(p.main).state === 'installed' || where(cwd).state === 'installed') throw new Error('mint refuses the installed copy of Orbit');
  if (!builtinBacklog(p.main, p.backlog)) throw new Error('mint needs Orbit\'s built-in backlog');
  const draft = realpathSync(resolve(cwd, from)), text = readFileSync(draft, 'utf8');
  const parsed = parseTask(text);
  if (!parsed.fm || typeof parsed.fm.title !== 'string' || !parsed.fm.title.trim()) throw new Error(`invalid draft: ${parsed.error || 'a title is required'}`);
  if (parsed.fm.type != null && !Object.hasOwn(TYPES, parsed.fm.type)) throw new Error('invalid draft task type');
  containedPath(p.main, p.backlog.dir);
  const slug = slugOf(parsed.fm.title);
  if (p.protected.includes(`chore/mint-${slug}`)) throw new Error('mint refuses a protected branch name');
  const paths = mintPaths(p.main, draft);
  mkdirSync(paths.dir, { recursive: true });
  const release = acquireHeldLock(paths.lock, { waitMs: 0, maxHoldMs: Infinity });
  let record, abandoned = null, active = false, checkedAttempt = null;
  const line = message => (json ? process.stderr : process.stdout).write(`${message}\n`);
  const update = fields => { Object.assign(record, fields); writeAtomic(paths.status, `${JSON.stringify(record)}\n`); };
  const remove = () => {
    if (active) { git(p.main, 'worktree', 'remove', '--force', record.worktree); active = false; }
  };
  try {
    record = existsSync(paths.status) ? JSON.parse(readFileSync(paths.status, 'utf8')) : null;
    // A dry run of a correction borrows the recorded branch without changing its commit or receipt.
    if (check && record?.branch) checkedAttempt = JSON.stringify(record);
    if (record && (record.main !== p.main || record.draft !== draft)) throw new Error('attempt belongs to a different draft or repository');
    if (!record?.branch && !record?.root) {
      const nested = join(p.main, '.orbit', 'mint-worktrees');
      const ignored = run(p.main, 'git', ['check-ignore', '-q', '--', `${nested}/probe`]).status === 0;
      record = { version: 1, main: p.main, draft, base: p.base, root: join(ignored ? nested : resolve(p.main, p.worktrees), paths.key),
        id: null, branch: null, pr: null, state: 'cutting' };
      update({});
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
      if (!record.id) {
        const files = [...names(git(record.worktree, 'ls-files', '--others', '--exclude-standard', '-z')),
          ...names(git(record.worktree, 'diff', '--name-only', '-z', record.fork, '--'))];
        const dir = gitPath(record.worktree, p.backlog.dir);
        if (files.length === 1 && dirname(files[0]) === (dir || '.')) {
          const fm = parseTask(readFileSync(containedPath(record.worktree, files[0]), 'utf8')).fm;
          if (typeof fm?.id === 'string') {
            const file = `${p.backlog.dir}/${fm.id.toLowerCase()}.md`;
            if (gitPath(record.worktree, file) === files[0]) update({ id: fm.id, file,
              stamps: Object.fromEntries(['id', 'status', 'created', 'origin'].map(k => [k, fm[k]])) });
          }
        }
        if (files.length && !record.id) throw new Error('mint may change only one new file under the backlog folder');
      }
      // Never hand an abandoned worktree to another session: recreate our own attachment this run.
      if (record.file) confine(record);
      git(p.main, 'worktree', 'remove', '--force', abandoned.path);
      abandoned = null;
    }
    let repo, api, pr, lookedUp = false;
    if (record.branch) {
      repo = repository(p.main); api = github(p.main, repo.nameWithOwner);
      pr = findPullRequest(api, record.branch, record.base); lookedUp = true;
    }
    if (record.branch) {
      if (p.protected.includes(record.branch)) throw new Error('mint refuses a protected branch name');
      git(p.main, 'worktree', 'add', '-q', '--', record.worktree, record.branch);
    } else {
      let candidate = `chore/mint-${slug}`;
      for (let n = 2; run(p.main, 'git', ['show-ref', '-q', '--verify', `refs/heads/${candidate}`]).status === 0
        || existsSync(join(record.root, candidate.replaceAll('/', '-'))); n++) candidate = `chore/mint-${slug}-${n}`;
      if (p.protected.includes(candidate)) throw new Error('mint refuses a protected branch name');
      const cut = cutMintWorktree({ main: p.main, root: record.root, slug, base: p.base });
      update({ ...cut, fork: git(p.main, 'rev-parse', cut.branch), state: 'cut' });
    }
    active = true;
    if (p.protected.includes(record.branch)) throw new Error('mint refuses a protected branch name');
    const b = backlogOf(record.worktree, { ORBIT_BACKLOG_DIR: p.backlog.dir, ORBIT_BACKLOG_CLI: p.backlog.cli });
    if (!record.id) {
      const made = create(b, { title: parsed.fm.title, type: parsed.fm.type, origin: originOf(process.env, p.main) });
      const fm = parseTask(readFileSync(containedPath(record.worktree, made.file), 'utf8')).fm;
      update({ ...made, stamps: Object.fromEntries(['id', 'status', 'created', 'origin'].map(k => [k, fm[k]])) });
    }
    const file = containedPath(record.worktree, record.file);
    if (!file.startsWith(`${b.dir}/`) || relative(b.dir, file) !== `${record.id.toLowerCase()}.md`) throw new Error('mint may write only one new file under the backlog folder');
    writeAtomic(file, stampDraft(text, record.stamps), { mode: 0o644 });
    update({ state: 'checking', error: null });
    confine(record);
    preflight(p, record, line);
    const gitFile = confine(record);
    const title = `backlog: mint ${record.id}, ${parsed.fm.title.replace(/[\r\n]+/g, ' ')}`;
    if (check) {
      line(`Would push ${record.branch}: ${record.file}\n${title}`);
      remove();
      if (checkedAttempt) {
        writeAtomic(paths.status, `${checkedAttempt}\n`);
        record.state = 'checked';
      } else {
        git(p.main, 'branch', '-D', record.branch); update({ state: 'checked', branch: null, root: null });
      }
      if (json) process.stdout.write(`${JSON.stringify(record)}\n`);
      return record;
    }
    repo ??= repository(p.main); api ??= github(p.main, repo.nameWithOwner);
    if (!lookedUp) pr = findPullRequest(api, record.branch, record.base);
    const body = `Mint ${record.id}: ${parsed.fm.title}\n`;
    const bodyFile = join(paths.dir, `${paths.key}-body.md`); writeFileSync(bodyFile, body);
    git(record.worktree, 'add', '--', gitFile);
    confine(record);
    if (run(record.worktree, 'git', ['diff', '--cached', '--quiet', '--', gitFile]).status !== 0) {
      git(record.worktree, 'commit', '--only', '-m', title, '--', gitFile);
    }
    confine(record);
    update({ state: 'committed', head: git(record.worktree, 'rev-parse', 'HEAD') });
    git(record.worktree, 'push', '--set-upstream', 'origin', record.branch);
    update({ state: 'pushed' });
    remove();
    pr = publishPullRequest({ api, pr, base: record.base, branch: record.branch, title, body, bodyFile });
    update({ state: 'proposed', pr: pr.number, url: pr.url ?? null });
    landPullRequest({ api, repo, pr, base: record.base, branch: record.branch, head: record.head,
      yolo: autonomy(p.main).yolo, authority: p.landing?.authority, report: { update, line } });
    if (json) process.stdout.write(`${JSON.stringify(record)}\n`);
    return record;
  } catch (error) {
    if (record) {
      // A committed task remains discoverable in NOT LANDED. An uncommitted failed preflight leaves nothing.
      const committed = record.branch && record.fork && git(p.main, 'rev-parse', record.branch) !== record.fork;
      remove();
      if (checkedAttempt) writeAtomic(paths.status, `${checkedAttempt}\n`);
      else if (record.branch && !committed && !abandoned) { git(p.main, 'branch', '-D', record.branch); update({ branch: null, root: null, id: null }); }
      if (!checkedAttempt) update({ state: 'failed', error: error.message });
    }
    throw error;
  } finally { release(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { from: { type: 'string' }, check: { type: 'boolean' }, json: { type: 'boolean' } } });
    if (!values.from) throw new Error('usage: orbit mint --from <draft> [--check] [--json]');
    mintFrom(values);
  } catch (error) { console.error(`mint: ${error.message}`); process.exitCode = 1; }
}
