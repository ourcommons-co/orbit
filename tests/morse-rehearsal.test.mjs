// The transfer rehearsal, `orbit morse probe transfer` (lib/morse/probe.mjs rehearseTransfer; docs/MORSE.md "Transfers"):
// on a scratch worktree of an adopted fixture project, Claude to Claude, Claude to Codex, Codex to Claude, an abort
// mid-release and a release refused for a live writer, each through Orbit's real transfer path, rule-bypass guard and
// (where zsh is installed) clean-up. The boundaries a test cannot run for real stand in at the process edge: lsof (the
// writers it would report: the fixture app-server and the live writer, by their real pids, while they live) and the
// app-server binary (tests/fixtures/morse-codex-server.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { readParsed } from './helpers/probe.mjs';
import { cleanupRetire, holdIn, ProbeRefusal, rehearseTransfer, TRANSFER_LEGS } from '../lib/morse/probe.mjs';
import { alive, listTrees } from '../plugin/lib/worktree-owner.mjs';
import { main as morseMain } from '../ops/morse.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/morse-codex-server.mjs', import.meta.url));
const onPath = (bin) => spawnExited('sh', ['-c', `command -v ${bin}`]).status === 0;
const ZSH = onPath('zsh');
const NO_TOOLS = ZSH && onPath('lsof') ? false : 'the command\'s own boundaries need zsh and lsof, which this runner lacks';

/** An adopted fixture project with one commit, a HOME, and the fixture app-server as `codex` on a PATH of its own. */
function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-rehearsal-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'repo'), home = join(base, 'home'), bin = join(base, 'bin'), pidFile = join(base, 'app-server.pid');
  for (const d of [main, home, bin]) mkdirSync(d, { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'staging', main]); hermeticGit(main);
  writeFileSync(join(main, 'a.txt'), 'a\n');
  writeFileSync(join(main, '.gitignore'), '.orbit/\n');
  execFileSync('git', ['-C', main, '-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '.']);
  execFileSync('git', ['-C', main, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'root']);
  adoptFixture(main, { backlog: false, chain: false, adapter: false });
  writeFileSync(join(bin, 'codex'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(FIXTURE)} "$@"\n`, { mode: 0o755 });
  const inherited = withoutOrbitEnv();
  const env = { ...inherited, HOME: home, PATH: [bin, inherited.PATH].join(delimiter), FIXTURE_PID: pidFile };
  return { main, home, bin, env, pidFile, trees: () => listTrees(main).map((x) => x.path) };
}

/**
 * The rehearsal's process boundaries over fixtures. `fail` names a leg and what goes wrong there: lsof sees a writer
 * that is not there, lsof cannot run, lsof misses the live writer, clean-up removes the worktree, or the app-server
 * outlives SIGTERM.
 */
function boundaries(p, fail = {}) {
  const held = new Set();
  const live = (wt) => {
    // The fixture app-server writes its pid before it reads its first line, so it is whole by any release's check.
    const app = readParsed(p.pidFile, Number);
    return [...(app && alive(app) ? [app] : []), ...[...held].filter(alive)].map((pid) => ({ pid, cwd: wt }));
  };
  return {
    codex: process.execPath, args: [FIXTURE, 'app-server'], grace: 1500,
    env: { ...hermeticEnv({ FIXTURE_PID: p.pidFile }), ...(fail.leg === 'codex-to-claude' ? { FIXTURE_SCENARIO: 'stubborn' } : {}) },
    writers: (wt, { leg }) => {
      if (leg === fail.leg && fail.writers === 'phantom') return [{ pid: 4321, cwd: wt }];
      if (leg === fail.leg && fail.writers === 'broken') throw new Error('lsof: command not found');
      if (leg === fail.leg && fail.writers === 'blind') return [];
      return live(wt);
    },
    hold: (wt) => { const h = holdIn(wt); held.add(h.pid); return h; },
    cleanup: (c) => (c.leg === fail.leg && fail.cleanup === 'removes' ? { status: 0, said: '' }
      : ZSH ? cleanupRetire(c) : { status: 1, said: `its lock is a Morse transfer's (${c.lock}): it is changing owner (zsh is not installed here)` }),
  };
}

const FAILURES = {
  'claude-to-claude': [{ writers: 'phantom' }, /the release did not go through: 1 other process\(es\) still work in the worktree \(4321\)/],
  'claude-to-codex': [{ cleanup: 'removes' }, /clean-up did not leave the worktree alone while the ticket held it \(status 0\)/],
  'codex-to-claude': [{}, /the release did not go through: .*did not exit after SIGTERM/],
  'abort-mid-release': [{ writers: 'broken' }, /nothing was aborted mid-release: the writer check failed: lsof: command not found/],
  'live-writer-refused': [{ writers: 'blind' }, /the release was not refused for the live writer \(pid \d+\): the ticket is assigned/],
};

test('the transfer rehearsal passes each leg and restores on failure', async (t) => {
  const p = project(t);
  const lines = [];
  const ok = await rehearseTransfer({ main: p.main, ...boundaries(p), say: (s) => lines.push(s) });
  assert.equal(ok.ok, true, lines.join('\n'));
  assert.deepEqual(ok.legs.map((l) => [l.leg, l.ok]), TRANSFER_LEGS.map((l) => [l, true]));
  assert.deepEqual(lines.filter((l) => /^(pass|fail|skip) /.test(l)).map((l) => l.split(/\s+/).slice(0, 2).join(' ')), TRANSFER_LEGS.map((l) => `pass ${l}`), 'one pass line per leg, in order');
  const [cc, cx, xc, abort, writer] = ok.legs;
  assert.match(cc.lock, /^orbit:session=rehearsal-b-/, 'Claude to Claude ends as the successor\'s');
  assert.match(cx.lock, /^orbit:session=codex:rehearsal-x-/, 'Claude to Codex ends under the Codex session\'s enrolled id');
  assert.match(xc.lock, /^orbit:session=rehearsal-a-/, 'Codex to Claude ends as the Claude successor\'s');
  for (const l of [cc, cx, xc]) {
    assert.equal(l.state, 'acknowledged');
    assert.match(l.detail, /snapshots equal at [0-9a-f]{12}; the former owner's write refused; clean-up kept it \(.*Morse transfer's/);
  }
  for (const l of [abort, writer]) assert.deepEqual([l.state, l.lock], ['aborted', xc.lock], `${l.leg}: the ticket aborted, the lock still the predecessor's`);
  assert.match(writer.detail, /the release stayed pending naming pid \d+/);
  assert.equal(ok.removed, true);
  assert.deepEqual(p.trees(), [p.main], 'the scratch worktree is gone from the project');
  assert.equal(existsSync(dirname(ok.worktree)), false, 'and so is its scratch folder');

  // One injected failure per leg: the legs before it pass, it fails with the reason, its ticket is aborted and the lock
  // put back to the one it started from, the rest are not run, and the scratch worktree is still removed.
  for (const [i, leg] of TRANSFER_LEGS.entries()) {
    const [fail, why] = FAILURES[leg];
    const out = [];
    const r = await rehearseTransfer({ main: p.main, ...boundaries(p, { leg, ...fail }), say: (s) => out.push(s) });
    assert.equal(r.ok, false, `${leg}\n${out.join('\n')}`);
    assert.deepEqual(r.legs.map((l) => l.ok), TRANSFER_LEGS.map((_, j) => (j < i ? true : j === i ? false : null)), leg);
    const failed = r.legs[i];
    assert.match(failed.reason, why, leg);
    assert.equal(failed.state, 'aborted', `${leg}: the ticket is aborted`);
    assert.equal(failed.restored, true, `${leg}: ${failed.reason}`);
    assert.equal(failed.lock, failed.expected, `${leg}: the lock is the one the leg started from`);
    assert.match(failed.reason, new RegExp(`; ticket ${failed.ticket} aborted; the lock is back to orbit:session=`));
    assert.ok(out.some((l) => l.startsWith(`fail  ${leg}  `)), out.join('\n'));
    assert.equal(out.filter((l) => l.startsWith('skip  ')).length, TRANSFER_LEGS.length - i - 1);
    assert.equal(r.removed, true, leg);
    assert.equal(existsSync(dirname(r.worktree)), false, `${leg}: its scratch folder is removed after a failure too`);
    assert.deepEqual(p.trees(), [p.main], `${leg}: the scratch worktree is removed after a failure too`);
  }
});

test("a concurrent rehearsal's scratch folder does not fail the cleanup check", async (t) => {
  const p = project(t);
  let foreign;
  const r = await rehearseTransfer({ main: p.main, ...boundaries(p), say: (line) => {
    if (!foreign && line.startsWith('pass  ')) {
      foreign = mkdtempSync(join(tmpdir(), 'orbit-morse-rehearsal-'));
      t.after(() => rmSync(foreign, { recursive: true, force: true }));
    }
  } });
  assert.ok(foreign, 'a foreign scratch folder was created during the rehearsal');
  assert.equal(r.ok, true);
  assert.equal(r.removed, true);
  assert.deepEqual(p.trees(), [p.main]);
  assert.equal(existsSync(dirname(r.worktree)), false, 'its own scratch folder is removed');
  assert.equal(existsSync(foreign), true, 'the concurrent rehearsal\'s folder is still present');
});

test('the rehearsal refuses a checkout that is not an adopted project\'s main, and adds nothing', async (t) => {
  const p = project(t);
  rmSync(join(p.main, '.orbit'), { recursive: true });
  await assert.rejects(rehearseTransfer({ main: p.main, ...boundaries(p) }), (e) => e instanceof ProbeRefusal && /has not adopted Orbit/.test(e.message));
  const bare = realpathSync(mkdtempSync(join(tmpdir(), 'morse-rehearsal-none-')));
  t.after(() => rmSync(bare, { recursive: true, force: true }));
  await assert.rejects(rehearseTransfer({ main: bare, ...boundaries(p) }), (e) => e instanceof ProbeRefusal && /is not a repository's main checkout/.test(e.message));
  assert.deepEqual(p.trees(), [p.main]);
});

test('orbit morse probe transfer prints a line per leg, exits 0 when every leg passes and 1 on a failure', { skip: NO_TOOLS }, async (t) => {
  const p = project(t);
  const run = async (env = p.env) => { let stdout = ''; const status = await morseMain(['probe', 'transfer'], env, { cwd: p.main, tty: true, write: (s) => { stdout += s; } }); return { status, stdout }; };
  const ok = await run();
  assert.equal(ok.status, 0, ok.stdout);
  for (const leg of TRANSFER_LEGS) assert.match(ok.stdout, new RegExp(`^pass  ${leg}  `, 'm'));
  assert.match(ok.stdout, /The scratch worktree is removed\. The rehearsal passed\.\n$/);
  // --json: the result on stdout (the leg lines go to stderr)
  let stdout = '';
  assert.equal(await morseMain(['probe', 'transfer', '--json'], p.env, { cwd: p.main, tty: true, write: (s) => { stdout += s; } }), 0);
  const r = JSON.parse(stdout);
  assert.deepEqual([r.ok, r.removed, r.legs.length], [true, true, TRANSFER_LEGS.length]);
  assert.equal(existsSync(dirname(r.worktree)), false, 'the CLI rehearsal removed its own scratch folder');
  // An app-server that exits at once: the Codex leg fails naming why, its ticket is aborted, the lock goes back, exit 1.
  writeFileSync(join(p.bin, 'codex'), '#!/bin/sh\nexit 3\n', { mode: 0o755 });
  const missing = await run();
  assert.equal(missing.status, 1, missing.stdout);
  assert.match(missing.stdout, /^pass  claude-to-codex  /m);
  assert.match(missing.stdout, /^fail  codex-to-claude  the release did not go through: app-server exited 3; ticket tr-\S+ aborted; the lock is back to orbit:session=codex:rehearsal-x-\S+$/m);
  assert.match(missing.stdout, /^skip  abort-mid-release  /m);
  assert.match(missing.stdout, /The scratch worktree is removed\. The rehearsal failed\.\n$/);
  assert.deepEqual(p.trees(), [p.main]);
  // An agent's shell has no terminal: refused before anything is made.
  assert.equal(await morseMain(['probe', 'transfer'], p.env, { cwd: p.main, tty: false, write: () => {} }), 2);
  assert.equal(await morseMain(['probe', 'transfer', 'extra'], p.env, { cwd: p.main, tty: true, write: () => {} }), 2);
});
