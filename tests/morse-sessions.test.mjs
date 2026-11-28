// Reproduces the leaked enrollment at each lifecycle boundary, using the real broker and dispatch monitor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { askBridged, authenticate, enroll, send } from '../lib/morse/broker.mjs';
import { handleMorseHook } from '../lib/morse/claude.mjs';
import { keepCredential, keptCredential } from '../lib/morse/session.mjs';
import { JOURNAL, load, prune, readJournal } from '../lib/morse/store.mjs';
import { main as morse } from '../ops/morse.mjs';
import { homeBlock, morseModel } from '../ops/morse_home.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

const monitor = join(import.meta.dirname, '../ops/dispatch_headless.mjs');
const hook = join(import.meta.dirname, '../plugin/hooks/morse.mjs');
const hooks = JSON.parse(readFileSync(new URL('../plugin/hooks/hooks.json', import.meta.url))).hooks;

function project(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'morse-end-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const repo = join(home, 'repo'), bin = join(home, 'bin'), registry = join(home, 'sessions');
  for (const d of [join(repo, '.orbit'), bin, registry]) mkdirSync(d, { recursive: true });
  const env = hermeticEnv({ HOME: home, ORBIT_STATE_DIR: join(repo, '.orbit'), OPS_PROCS: join(home, 'procs.json'),
    OPS_CLAUDE_SESSIONS: registry, OPS_CLAUDE_PROJECTS: join(home, 'projects'), ORBIT_CLAUDE_VERSION: 'fixture', ORBIT_CODEX_VERSION: 'fixture' });
  env.PATH = `${bin}:${env.PATH}`;
  assert.equal(spawnExited('git', ['init', '-q', repo], { env }).status, 0); hermeticGit(repo);
  writeFileSync(join(repo, '.orbit', 'config.json'), JSON.stringify({ morse: { enabled: true } }));
  writeFileSync(env.OPS_PROCS, '[]');
  const dir = join(repo, '.orbit', 'morse');
  async function cli(args, extra = {}) {
    let out = '';
    const code = await morse(args, { ...env, ...extra }, { cwd: repo, tty: true, write: s => { out += s; } });
    return { code, out };
  }
  return { home, repo, registry, dir, bin, env, cli };
}

test('an ended session is retired, a live one stays', async t => {
  const p = project(t);
  const claude = { project: p.repo, provider: 'claude', mode: 'interactive', worktree: p.repo };
  const live = enroll(p.dir, { ...claude, native: 'live' });
  writeFileSync(join(p.registry, '101.json'), JSON.stringify({ pid: 101, sessionId: 'live', cwd: p.repo }));
  writeFileSync(p.env.OPS_PROCS, JSON.stringify([{ pid: 101, args: 'claude', cwd: p.repo }]));

  assert.ok(hooks.SessionEnd.some(group => group.hooks.some(h => h.command.includes('/hooks/morse.mjs'))));
  function fire(event) {
    const result = spawnExited(process.execPath, [hook], { cwd: p.repo, env: p.env, encoding: 'utf8',
      input: JSON.stringify({ hook_event_name: event, session_id: 'ended', cwd: p.repo, source: 'startup' }) });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
  }
  fire('SessionStart');
  const ended = keptCredential('ended', p.home);
  fire('Stop');
  assert.equal(authenticate(load(p.dir).state, ended.token).id, ended.address);
  fire('SessionEnd');
  fire('SessionEnd');
  const sessions = () => load(p.dir).state.sessions;
  assert.equal(sessions()[ended.token.split('.')[0]].status, 'retired');
  assert.equal(sessions()[live.ref.incarnation].status, 'active');

  for (const [provider, code] of [['claude', 0], ['codex', 9]]) {
    const id = `run-${provider}`;
    const dir = join(p.env.ORBIT_STATE_DIR, 'dispatch', id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'brief.md'), 'fixture');
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ provider, id, task: 'T-AAAA', worktree: p.repo }));
    writeFileSync(join(p.bin, provider), `#!/bin/sh\nexit ${code}\n`, { mode: 0o755 });
    const m = spawnExited(process.execPath, [monitor, 'monitor', dir], { env: p.env, cwd: p.repo, encoding: 'utf8' });
    assert.equal(m.status, 0, m.stderr);
    assert.equal(JSON.parse(readFileSync(join(dir, 'exit.json'))).code, code);
    const run = Object.values(sessions()).find(s => s.ref.run === id);
    assert.equal(run.status, 'retired');
    assert.match(run.reason, new RegExp(`provider exited: ${code}`));
    assert.throws(() => send(p.dir, { credential: live.token, to: run.ref.id, kind: 'notice', body: 'test' }), { code: 'unknown-recipient' });
    askBridged(p.dir, { project: p.repo, provider, run: { id, task: 'T-AAAA' }, envelope: { kind: 'help', messageId: 'fixture' }, items: [{ question: 'Late inbox entry?' }] });
    assert.equal(Object.values(sessions()).filter(s => s.ref.run === id).length, 1, 'a late inbox entry retains its historical session');
  }

  const crashed = enroll(p.dir, { ...claude, native: 'crashed' });
  const gone = enroll(p.dir, { ...claude, native: 'removed-tree', worktree: join(p.repo, 'missing') });
  const sweep = await p.cli(['sessions', '--prune']);
  assert.equal(sweep.code, 0);
  assert.match(sweep.out, /Retired morse:claude:crashed: .*process is not running/);
  assert.match(sweep.out, /Retired morse:claude:removed-tree: worktree is gone/);
  for (const { ref } of [crashed, gone]) assert.equal(sessions()[ref.incarnation].status, 'retired');
  assert.equal(sessions()[live.ref.incarnation].status, 'active');
  const records = readJournal(p.dir).records.filter(r => r.type === 'session.retired');
  assert.equal(records.length, 5);
  assert.ok(records.every(r => r.data.reason && r.data.incarnation !== live.ref.incarnation));
  const journal = () => readFileSync(join(p.dir, JOURNAL), 'utf8');
  const before = journal();
  assert.match((await p.cli(['sessions', '--prune'])).out, /No sessions retired/);
  assert.equal(journal(), before);
  assert.match((await p.cli(['status'])).out, /1 enrolled session\b/);
  assert.match(homeBlock(morseModel(load(p.dir).state)).full.join('\n'), /1 enrolled session\b/);
});

test('pruning preserves a terminal match, an unidentified provider and the journal on probe failure', async t => {
  const p = project(t);
  const ref = { project: p.repo, provider: 'claude', mode: 'interactive', worktree: p.repo };
  const tty = enroll(p.dir, { ...ref, native: 'on-tty', terminal: '/dev/ttys006' });
  const unknown = enroll(p.dir, { ...ref, native: 'unknown' });
  writeFileSync(p.env.OPS_PROCS, JSON.stringify([{ pid: 29, args: 'claude', tty: 'ttys006', cwd: p.repo }]));
  const owner = enroll(p.dir, { ...ref, native: 'owner' });
  keepCredential('owner', { dir: p.dir, token: owner.token, address: owner.ref.id, pid: 29 }, p.home);
  const seq = load(p.dir).state.seq;
  const result = await p.cli(['sessions', '--prune', '--json']);
  assert.equal(result.code, 0);
  const { retired, uncertain } = JSON.parse(result.out);
  assert.deepEqual(retired, []);
  assert.deepEqual(uncertain.map(row => row.id), [unknown.ref.id]);
  assert.equal(authenticate(load(p.dir).state, tty.token).id, tty.ref.id);
  writeFileSync(p.env.OPS_PROCS, 'invalid process snapshot');
  assert.equal((await p.cli(['sessions', '--prune'])).code, 1);
  assert.equal((await p.cli(['sessions', '--prune'], { ORBIT_MORSE_TOKEN: tty.token })).code, 2);
  assert.equal(load(p.dir).state.seq, seq);
});

test('a stale or invalid SessionEnd credential cannot retire a replacement', async t => {
  const p = project(t);
  const ref = { project: p.repo, provider: 'claude', native: 'resumed', mode: 'interactive' };
  const old = enroll(p.dir, ref), current = enroll(p.dir, ref);
  for (const cred of [{ token: old.token }, { token: current.ref.incarnation + '.wrong' }, { token: current.token, pid: -1 }]) {
    keepCredential(ref.native, { ...cred, dir: p.dir, address: current.ref.id }, p.home);
    await handleMorseHook({ hook_event_name: 'SessionEnd', session_id: ref.native }, { home: p.home, env: p.env });
    assert.equal(authenticate(load(p.dir).state, current.token).id, current.ref.id);
  }
});

test('a legacy exited app-server keeps its mailbox, and a running dispatch keeps its credential', async t => {
  const p = project(t);
  const root = join(p.env.ORBIT_STATE_DIR, 'dispatch');
  function run(id, mode, pid) {
    const dir = join(root, id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ id, task: 'T-AAAA', worktree: p.repo, provider: 'codex', codex_mode: mode, session: 'thread', pid }));
    return enroll(p.dir, { project: p.repo, provider: 'codex', mode, native: id, run: id, task: 'T-AAAA', worktree: p.repo });
  }
  const idle = run('old-server', 'app-server', 11);
  writeFileSync(join(root, 'old-server', 'exit.json'), '{"code":0}');
  const active = run('live-exec', 'exec', 12);
  writeFileSync(p.env.OPS_PROCS, JSON.stringify([{ pid: 12, args: `node dispatch_headless.mjs monitor ${join(root, 'live-exec')}`, cwd: p.repo }]));
  assert.equal((await p.cli(['sessions', '--prune'])).code, 0);
  const { state } = load(p.dir);
  assert.throws(() => authenticate(state, idle.token), { code: 'stale' });
  assert.equal(state.sessions[idle.ref.incarnation].resumable, true);
  assert.equal(authenticate(state, active.token).id, active.ref.id);
  const mail = send(p.dir, { credential: active.token, to: idle.ref.id, body: 'wake up', kind: 'notice' });
  const compacted = prune(load(p.dir).state, Date.now() + 8 * 86400_000);
  assert.equal(compacted.messages[mail.id].delivery, 'pending');
  assert.equal(compacted.sessions[idle.ref.incarnation].resumable, true);
});
