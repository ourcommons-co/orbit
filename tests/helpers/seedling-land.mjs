import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { adoptFixture, withoutOrbitEnv } from './ops-fixture.mjs';
import { hermeticGit } from './hermetic-git.mjs';
import { spawnExited } from './child-status.mjs';
import { endGroups } from './owned-processes.mjs';

export const CLI = join(import.meta.dirname, '../../ops/seedling_land.mjs');
export const TASK_ID = 'NF-123456789ABC';
export const TITLE = 'Mint a task with `ticks`, $dollars and a quote "';
export const task = (id = TASK_ID, title = TITLE) => `---\nid: ${id}\ntitle: ${JSON.stringify(title)}\nstatus: TODO\nowner: agent\nstream: implement\npoints: 1\ndepends_on: []\n---\n\nA minted task.\n`;

export function fixture(t, { yolo = true, required = true, checks = 'pass', method = 'merge', pr = null, seeded = false, authority = 'agents', backlogSymlink = false, land = undefined } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'seedling-land-')));
  const cleanup = [], stateDirs = new Set();
  t.after(async () => {
    for (const finish of cleanup.reverse()) await finish();
    for (const dir of stateDirs) {
      const status = landingStatus({ main }, dir);
      if (status?.worktree === worktree && Number.isSafeInteger(status.pid) && status.pid > 0) await endGroups([status.pid]);
    }
    rmSync(root, { recursive: true, force: true });
  });
  const home = join(root, 'home'), main = join(home, 'project'), worktree = join(home, "mint tree's"), bin = join(root, 'bin');
  stateDirs.add(join(main, '.orbit'));
  for (const p of [home, main, bin]) mkdirSync(p, { recursive: true });
  const origin = join(root, 'origin.git'), log = join(root, 'gh.jsonl'), state = join(root, 'gh-state.json');
  const note = join(home, "ideas/a seedling's note.md");
  mkdirSync(dirname(note), { recursive: true }); writeFileSync(note, '# Idea\n');
  const env = { ...withoutOrbitEnv(), HOME: home, XDG_CONFIG_HOME: join(home, '.config'),
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), // path-allow: git runs scratch repository landing and hooks while gh is stubbed
    XDG_CACHE_HOME: join(home, '.cache'), GIT_CONFIG_NOSYSTEM: '1', GH_LOG: log, GH_STATE: state, GH_ORIGIN: origin,
    LAND_READY: join(root, 'ready'), LAND_RELEASE: join(root, 'release') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Fixture\n email = fixture@example.invalid\n');
  const git = (...argv) => {
    const r = spawnExited('git', argv, { cwd: main, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${argv.join(' ')}: ${r.stderr}`);
    return r.stdout.trimEnd();
  };
  const config = adoptFixture(main, { base: 'staging', adapter: false, chain: false, commands: { land }, extra: {
    backlog: { dir: 'docs/backlog', cli: 'ops/backlog_cli.mjs', operator: 'operator' }, yolo: { migrations: 'none' }, landing: { authority },
  } });
  mkdirSync(join(main, 'ops')); writeFileSync(join(main, 'ops/backlog_cli.mjs'), '// builtin marker\n');
  writeFileSync(join(main, 'docs/backlog/.keep'), '');
  writeFileSync(join(main, 'outside.txt'), 'base\n');
  if (seeded) {
    const seeds = { 'base-edit': '111111111111', 'base-delete': '222222222222', 'own-edit': '333333333333', 'own-delete': '444444444444' };
    for (const [name, suffix] of Object.entries(seeds)) writeFileSync(join(main, 'docs/backlog', `${name}.md`), task(`NF-${suffix}`, name));
  }
  if (backlogSymlink) {
    renameSync(join(main, 'docs/backlog'), join(main, 'docs/tasks'));
    symlinkSync('tasks', join(main, 'docs/backlog'));
  }
  git('init', '-q', '-b', 'staging'); hermeticGit(main); git('add', '.'); git('commit', '-qm', 'base');
  git('init', '-q', '--bare', origin); hermeticGit(origin); git('remote', 'add', 'origin', origin); git('push', '-qu', 'origin', 'staging');
  const branch = 'chore/mint-brainstorm-fixture';
  git('worktree', 'add', '-qb', branch, worktree, 'origin/staging');
  if (yolo) {
    mkdirSync(join(env.XDG_CONFIG_HOME, 'orbit'), { recursive: true });
    writeFileSync(join(env.XDG_CONFIG_HOME, 'orbit/yolo.json'), JSON.stringify({ [main]: { since: '2026-10-15' } }));
  }
  const settings = { required, checks, method, pr, queue: false };
  const set = (updates) => { Object.assign(settings, updates); writeFileSync(state, JSON.stringify(settings)); };
  set({});
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}
const fs = require('fs');
const a = process.argv.slice(2), s = JSON.parse(fs.readFileSync(process.env.GH_STATE, 'utf8'));
const body = a.includes('--body-file') ? fs.readFileSync(a[a.indexOf('--body-file') + 1] === '-' ? 0 : a[a.indexOf('--body-file') + 1], 'utf8') : null;
fs.appendFileSync(process.env.GH_LOG, JSON.stringify({ argv: a, cwd: process.cwd(), body }) + '\\n');
const out = x => console.log(JSON.stringify(x));
const save = () => { fs.writeFileSync(process.env.GH_STATE + '.tmp', JSON.stringify(s)); fs.renameSync(process.env.GH_STATE + '.tmp', process.env.GH_STATE); };
const pause = () => {
  fs.writeFileSync(process.env.LAND_READY, String(process.pid));
  const deadline = Date.now() + 20000;
  while (!fs.existsSync(process.env.LAND_RELEASE)) {
    if (Date.now() > deadline) { console.error('fixture barrier timed out'); process.exit(98); }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  }
};
if (s.pause === a.slice(0, 2).join(' ') || (s.pause === 'watch' && a.includes('--watch'))) pause();
if (s.error === a.slice(0, 2).join(' ')) { console.error('GitHub unavailable'); process.exit(1); }
if (a[0] === 'pr' && a[1] === 'list') out(s.pr ? [s.pr] : []);
else if (a[0] === 'pr' && a[1] === 'create') { s.pr = { number: 42, state: 'OPEN', baseRefName: 'staging', url: 'https://example.invalid/pull/42' }; save(); console.log(s.pr.url); }
else if (a[0] === 'pr' && a[1] === 'edit') { if (a.includes('--add-label')) { s.label = a[a.indexOf('--add-label') + 1]; save(); } }
else if (a[0] === 'pr' && a[1] === 'comment') { s.pin = a[a.indexOf('--body') + 1]; save(); }
else if (a[0] === 'pr' && a[1] === 'view') out(s.pr);
else if (a[0] === 'repo' && a[1] === 'view') out({ nameWithOwner: 'fixture/project', mergeCommitAllowed: s.method === 'merge', squashMergeAllowed: s.method === 'squash', rebaseMergeAllowed: s.method === 'rebase' });
else if (a[0] === 'api' && a[1] === 'graphql') {
  const git = (...args) => require('node:child_process').execFileSync('git', args, { encoding: 'utf8' }).trim();
  const head = git('rev-parse', 'chore/mint-brainstorm-fixture');
  const repo = { nameWithOwner: 'fixture/project', pullRequest: { ...s.pr, state: s.observedState || s.pr.state,
    headRefOid: head, mergedAt: '2026-11-01T00:00:00Z', mergeCommit: { oid: head },
    autoMergeRequest: { enabledAt: '2026-10-31T00:00:00Z' }, mergeQueueEntry: null } };
  for (const arg of a.filter(v => /^path[0-9]+=/.test(v))) {
    const [key, ref] = arg.split('=');
    try { repo['file' + key.slice(4)] = { oid: git('--git-dir', process.env.GH_ORIGIN, 'rev-parse', '--verify', ref) }; }
    catch { repo['file' + key.slice(4)] = null; }
  }
  out({ data: { repository: repo } });
}
else if (a[0] === 'api') out([...(s.queue ? [{ type: 'merge_queue' }] : []), ...(s.requiredRule ? [{ type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'ci-ok', integration_id: 1 }] } }] : [])]);
else if (a[0] === 'pr' && a[1] === 'checks') {
  if (a.includes('--watch')) { console.log('watching checks'); if (s.checks === 'fail') console.error('ci-ok failed'); process.exit(s.checks === 'fail' ? 1 : 0); }
  if (a.includes('--required') && (!s.required || s.reported === false)) { console.error("no " + (s.noChecks ? '' : 'required ') + "checks reported on the 'chore/mint-brainstorm-fixture' branch"); process.exit(1); }
  const rows = a.includes('--required') ? (s.required ? [{ name: 'ci-ok', bucket: 'pending' }] : []) : (s.checks === 'empty' ? [] : [{ name: 'ci-ok', bucket: s.checks }]);
  if (!a.includes('--required') && s.skips) rows.push({ name: 'not-applicable', bucket: 'skipping' });
  out(rows); process.exit(rows.some(x => x.bucket === 'pending') ? 8 : rows.some(x => x.bucket === 'fail') ? 1 : 0);
} else if (a[0] === 'pr' && a[1] === 'merge') {
  if (!a.includes('--repo')) { console.error('failed to run git: base already used by worktree (gh 2.96 local deletion)'); process.exit(1); }
  s.pr.state = a.includes('--auto') ? 'OPEN' : 'MERGED'; s.pr.mergeQueued = a.includes('--auto');
  save();
}
else { console.error('Unexpected gh: ' + a.join(' ')); process.exit(99); }
`);
  chmodSync(join(bin, 'gh'), 0o755);
  const mint = (id = TASK_ID, title = TITLE) => {
    const file = join(worktree, config.backlog.dir, `${id.toLowerCase()}.md`);
    writeFileSync(file, task(id, title)); return file;
  };
  const run = (input = '', extraEnv = {}) => {
    if (extraEnv.ORBIT_STATE_DIR) stateDirs.add(extraEnv.ORBIT_STATE_DIR);
    return spawnExited(process.execPath, [CLI, '--main', main, '--worktree', worktree, '--base', 'staging', '--note', note],
      { cwd: main, env: { ...env, ...extraEnv }, encoding: 'utf8', input, timeout: 20000 });
  };
  const calls = () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []; // safety-allow: callers wait for the CLI or the worker's terminal status before reading completed gh calls
  const snapshot = () => ({ head: git('-C', worktree, 'rev-parse', 'HEAD'), index: git('-C', worktree, 'diff', '--cached', '--binary'), diff: git('-C', worktree, 'diff', '--binary'), status: git('-C', worktree, 'status', '--porcelain=v1', '-uall') });
  const remote = () => JSON.parse(readFileSync(state, 'utf8'));
  return { root, home, main, worktree, origin, branch, note, env, git, mint, run, calls, set, snapshot, remote, cleanup };
}
// The actual host tail is a foreground command in the tab's shell. Give that shell its own
// process group; the worker must escape it and must not inherit the tab's pipes.
export function tab(t, fx, extraEnv = {}) {
  const generated = spawnExited(process.execPath, [join(dirname(CLI), 'brainstorm.mjs'), 'command', 'claude',
    '--topic', 'fixture', '--main', fx.main, '--dir', fx.main, '--wt', fx.root, '--sha', fx.snapshot().head,
    '--ideas', dirname(fx.note), '--backlog-wt', fx.worktree], { env: fx.env, encoding: 'utf8' });
  assert.equal(generated.status, 0, generated.stderr);
  const command = generated.stdout.trimEnd().split('\n').slice(2).join('\n');
  const child = spawn('zsh', ['-f', '-c', `claude() { print agent-exited; return 0; }; ${command}`],
  { cwd: fx.main, env: { ...fx.env, ...extraEnv }, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let output = '', closed = false;
  child.stdout.on('data', b => { output += b; }); child.stderr.on('data', b => { output += b; });
  child.on('error', e => { output += e.message; });
  child.on('close', () => { closed = true; });
  child.stdin.on('error', () => {});
  const hup = () => { process.kill(-child.pid, 'SIGHUP'); child.stdin.destroy(); };
  fx.cleanup.push(() => endGroups(child.pid ? [child.pid] : []));
  return { child, output: () => output, closed: () => closed, hup };
}
export async function until(predicate, description, timeout = 10000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (predicate()) return; await delay(20); }
  assert.fail(`timed out: ${description}`);
}
export function landingStatus(fx, stateDir = join(fx.main, '.orbit')) {
  const dir = join(stateDir, 'seedling-land');
  if (!existsSync(dir)) return null;
  const file = readdirSync(dir).find(f => f.endsWith('.json'));
  return file ? JSON.parse(readFileSync(join(dir, file), 'utf8')) : null; // safety-allow: status is published whole by rename
}
