// Session commands select the current credential without borrowing an outer session or a launcher's identity.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enroll, retire, send } from '../lib/morse/broker.mjs';
import { recordQualification } from '../lib/morse/capabilities.mjs';
import { processBirth } from '../lib/morse/process.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { keepCredential, sessionsFolder } from '../lib/morse/session.mjs';
import { setupMorse } from '../lib/morse/settings.mjs';
import { load, transact } from '../lib/morse/store.mjs';
import { requestTransfer } from '../lib/morse/transfer.mjs';
import { listTrees, treeAt } from '../plugin/lib/worktree-owner.mjs';
import { backgroundClaudePs, DAEMON, SPARE } from './helpers/claude-bg-ps.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

import { main, notOperator } from '../ops/morse.mjs';

const cli = fileURLToPath(new URL('../ops/morse.mjs', import.meta.url));
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { env: hermeticEnv(), encoding: 'utf8' });

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-credential-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'repo'), home = join(base, 'home'), dir = join(base, 'morse');
  const bin = join(base, 'bin'), sessions = join(base, 'sessions');
  mkdirSync(bin); mkdirSync(sessions);
  execFileSync('git', ['init', '-q', main], { env: hermeticEnv() }); hermeticGit(main);
  git(main, 'commit', '--allow-empty', '-qm', 'root');
  mkdirSync(join(main, '.orbit'));
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify({ morse: { enabled: true, stage: 'transfer' } }));
  setupMorse(main, { dir, stage: 'transfer' });
  const session = (native = 'resumed', provider = 'claude') => enroll(dir, { project: main, provider, native, mode: 'interactive', version: '9.9.9' });
  const keep = (s, extra = {}) => keepCredential(s.ref.native, { dir, token: s.token, address: s.ref.id, pid: SPARE, ...extra }, home);
  const environment = (s) => ({ ORBIT_MORSE_DIR: dir, ORBIT_MORSE_TOKEN: s.token, ORBIT_MORSE_SESSION: s.ref.id });
  const run = (args = ['inbox', '--json'], extra = {}) => spawnExited(process.execPath, [cli, ...args], {
    cwd: main, encoding: 'utf8',
    env: hermeticEnv({ HOME: home, OPS_CLAUDE_SESSIONS: sessions, PATH: `${bin}:${process.env.PATH}`, ...extra }), // path-allow: fixture ps/lsof alongside git and shell utilities
  });
  const mail = (s, body) => send(dir, { from: 'operator', to: s.ref.id, kind: 'notice', body });
  return { main, home, dir, bin, sessions, session, keep, environment, run, mail };
}

test("a resumed session's shell uses its kept credential over a retired one in its environment", async (t) => {
  const f = fixture(t), first = f.session(), current = f.session();
  f.keep(current);
  const env = f.environment(first);
  await t.test('inbox authenticates the current incarnation', () => {
    f.mail(current, 'current session');
    const r = f.run(undefined, env);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).messages[0].body, 'current session');
  });
  await t.test('the predecessor releases its worktree', () => {
    const wt = join(f.main, '..', 'wt'), successor = f.session('successor');
    git(f.main, 'worktree', 'add', '-qb', 'feat', wt);
    git(f.main, 'worktree', 'lock', '--reason', `orbit:session=${current.ref.native}@${SPARE}`, wt);
    transact(f.dir, (state, emit) => emit('grant.set', { grant: projectLeadGrant({ project: f.main, transfer: true }) }));
    recordQualification({ harness: 'claude', mode: 'interactive', capability: 'pause', version: '9.9.9', evidence: 'fixture', home: f.home });
    // Request after reenrollment: the separate pending-transfer resume defect is outside this task.
    const ticket = requestTransfer(f.dir, { main: f.main, worktree: wt, successor: successor.ref.id, home: f.home });
    writeFileSync(join(f.bin, 'ps'), '#!/bin/sh\nprintf "1 0 1 init\\n"\n', { mode: 0o755 });
    writeFileSync(join(f.bin, 'lsof'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const r = f.run(['transfer', 'release', ticket.id], env);
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.equal(load(f.dir).state.transfers[ticket.id].state, 'assigned');
    assert.equal(treeAt(listTrees(f.main), wt).locked, `orbit:transfer=${ticket.id}`);
  });
});

test('an active environment credential keeps its mailbox despite an unrelated kept credential', (t) => {
  const f = fixture(t), active = f.session(), other = f.session('other');
  f.keep(active, { token: other.token, address: other.ref.id });
  f.mail(active, 'environment mailbox'); f.mail(other, 'other mailbox');
  const r = f.run(undefined, f.environment(active));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).messages[0].body, 'environment mailbox');
});

test('an inactive environment credential keeps its refusal without a matching active kept credential', async (t) => {
  for (const scenario of ['missing', 'malformed', 'another address', 'another directory', 'inactive', 'non-Claude']) {
    await t.test(scenario, (t) => {
      const f = fixture(t), provider = scenario === 'non-Claude' ? 'codex' : 'claude';
      const first = f.session('resumed', provider), current = f.session('resumed', provider);
      if (scenario === 'malformed') {
        f.keep(current);
        writeFileSync(join(sessionsFolder(f.home), 'resumed.json'), '{');
      } else if (scenario !== 'missing') {
        const other = f.session('other');
        f.keep(current, scenario === 'another address' ? { token: other.token, address: other.ref.id }
          : scenario === 'another directory' ? { dir: join(f.dir, 'other') }
          : scenario === 'inactive' ? { token: first.token } : {});
      }
      const r = f.run(undefined, f.environment(first));
      assert.equal(r.status, 2, r.stderr);
      assert.match(r.stderr, /is retired \(reenrolled\): enroll again/);
    });
  }
});

test("a session's own shell finds its kept credential by its Claude ancestor", (t) => {
  const f = fixture(t), current = f.session();
  f.keep(current); f.mail(current, 'ancestor mailbox');
  backgroundClaudePs(f.bin, process.pid);
  writeFileSync(join(f.sessions, `${SPARE}.json`), JSON.stringify({ sessionId: current.ref.native, kind: 'bg' }));
  const r = f.run();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).messages[0].body, 'ancestor mailbox');
});

test('a missing first Claude record never borrows the outer session', async (t) => {
  for (const outer of [false, true]) await t.test(outer ? 'outer record only' : 'no record', (t) => {
    const f = fixture(t), current = f.session();
    f.keep(current); backgroundClaudePs(f.bin, process.pid);
    if (outer) writeFileSync(join(f.sessions, `${DAEMON}.json`), JSON.stringify({ sessionId: current.ref.native }));
    const r = f.run();
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /this session is not enrolled with Morse/);
  });
});

test('a launched run uses its own active environment credential beside a Claude ancestor', (t) => {
  const f = fixture(t), ancestor = f.session(), run = f.session('launched', 'codex');
  f.keep(ancestor); f.mail(ancestor, 'ancestor mailbox'); f.mail(run, 'run mailbox');
  backgroundClaudePs(f.bin, process.pid);
  writeFileSync(join(f.sessions, `${SPARE}.json`), JSON.stringify({ sessionId: ancestor.ref.native }));
  const r = f.run(undefined, f.environment(run));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).messages[0].body, 'run mailbox');
});

test('kept credentials fall back from the ancestor to explicit session ids in order', (t) => {
  const f = fixture(t), ancestor = f.session(), claude = f.session('explicit'), codex = f.session('thread');
  backgroundClaudePs(f.bin, process.pid);
  writeFileSync(join(f.sessions, `${SPARE}.json`), JSON.stringify({ sessionId: ancestor.ref.native }));
  f.keep(ancestor); f.keep(claude); f.keep(codex);
  const env = { CLAUDE_SESSION_ID: claude.ref.native, CODEX_THREAD_ID: codex.ref.native };
  for (const s of [ancestor, claude, codex]) {
    f.mail(s, s.ref.native);
    const r = f.run(undefined, env);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).messages[0].body, s.ref.native);
    rmSync(join(sessionsFolder(f.home), `${s.ref.native}.json`));
  }
});


test('an enrolled session shell without its token is still refused the operator commands', async (t) => {
  const f = fixture(t), current = f.session('thread', 'codex');
  f.keep(current);
  const env = { HOME: f.home, ORBIT_MORSE_DIR: f.dir, OPS_CLAUDE_SESSIONS: f.sessions, CODEX_THREAD_ID: current.ref.native };
  let stderr = '';
  t.mock.method(process.stderr, 'write', (s) => { stderr += s; return true; });
  for (const args of [['grant', 'project-lead'], ['answer', 'missing', 'yes'], ['start'], ['transfer', 'request', f.main]]) {
    stderr = '';
    assert.equal(await main(args, env, { cwd: f.main, tty: true, write: () => {} }), 2);
    assert.match(stderr, /this shell belongs to an enrolled session/);
  }
  assert.match(notOperator(env, true), /enrolled session/);
  assert.match(notOperator({ ...env, ORBIT_MORSE_TOKEN: 'token' }, true), /enrolled session/);
  assert.match(notOperator({ ...env, ORBIT_DISPATCH_RUN: 'run' }, true), /dispatched run/);
  assert.match(notOperator(env, false), /no terminal on stdin/);
  for (const verb of ['status', 'queue']) {
    assert.equal(await main([verb, '--json'], env, { cwd: f.main, tty: false, write: () => {} }), 0);
  }
  stderr = '';
  assert.equal(await main(['transfer', 'abort', 'missing'], env, { cwd: f.main, tty: false, write: () => {} }), 2);
  assert.doesNotMatch(stderr, /operator command|this shell belongs/);
  assert.match(stderr, /no transfer/);

  // The host start launches is admitted by its recorded process identity before shell attribution.
  transact(f.dir, (state, emit) => emit('grant.set', { grant: projectLeadGrant({ project: f.main }) }));
  writeFileSync(join(f.dir, 'host-launch.json'), JSON.stringify({ key: 'owned', pid: process.pid, identity: processBirth(process.pid) }));
  assert.equal(await main(['run', '--owned-host', '--once', '--stage', 'observe'],
    { ...env, ORBIT_MORSE_HOST_KEY: 'owned' }, { cwd: f.main, tty: false, write: () => {} }), 0, stderr);
});

test('operator attribution leaves absent, ended and unreadable credentials to the existing checks', async (t) => {
  const f = fixture(t), current = f.session('thread', 'codex');
  const env = { HOME: f.home, ORBIT_MORSE_DIR: f.dir, OPS_CLAUDE_SESSIONS: f.sessions, CODEX_THREAD_ID: current.ref.native };
  const admitted = async (extra = {}) => {
    assert.equal(notOperator({ ...env, ...extra }, true), null);
    assert.equal(await main(['grant', 'show'], { ...env, ...extra }, { cwd: f.main, tty: true, write: () => {} }), 0);
  };
  await admitted(); // No kept credential, even though a session id exists.
  await admitted({ CODEX_THREAD_ID: undefined }); // Plain operator terminal.
  f.keep(current);
  retire(f.dir, current.ref.incarnation, 'ended');
  await admitted();
  writeFileSync(join(sessionsFolder(f.home), 'thread.json'), '{');
  await admitted();
  f.keep(current, { dir: join(f.dir, 'unreadable') });
  writeFileSync(join(f.dir, 'unreadable'), 'not a directory');
  await admitted();
  const blockedHome = join(f.home, 'not-a-home');
  writeFileSync(blockedHome, 'not a directory');
  await admitted({ HOME: blockedHome });
});
