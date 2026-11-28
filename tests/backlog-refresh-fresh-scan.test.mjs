// REFRESH's live scan over the shared backlog observer (T-MVZSK9Q8E0YG, part A): `_backlog_live_records` asks
// `backlog_state.mjs associations --fresh`, and REFRESH stops when that fails. Each case below runs the request
// directly and through `backlog_refresh.mjs --summary`, on the fixture of tests/backlog-refresh.test.mjs (a built-in
// backlog whose bin/backlog wraps backlog_cli.mjs, so the scan takes the shared path), under a temporary HOME:
//
//   cold        no observer running, and task listings too slow for a full reconcile (associations skip them)
//   busy        a reconcile holding the observer's queue when the fresh request arrives, ending once it is queued
//   outlasted   the same, with the reconcile outlasting the request
//   prunable    a worktree indexed, then its folder deleted without `git worktree prune`
//   unparsable  a task in a live worktree cannot be parsed (Git associations still hold it)
//   silent      the gather ending with no output at all, by an exit status and by a signal
//
// What must hold in each: the scan succeeds with the live worktree's hold still bound, or it stops with
// backlog-state's own error, on one line that names the cause and the next step, which REFRESH relays whole. A case
// that stops then takes the step it was told, and the scan succeeds with the hold bound. No refusal has an empty
// reason. Every run's exit status, stdout and stderr is printed as a `capture` diagnostic. The observer is slowed by
// tests/helpers/slow-backlog-observer.mjs, a preload this fixture owns, and each step waits on what that preload
// logs, never on a sleep. The cases share nothing (each has its own HOME, observer and socket folder) and two of them
// wait out a deadline of the code under test, so they run at once.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { exited, spawnExited } from './helpers/child-status.mjs';
import { endGroups } from './helpers/owned-processes.mjs';
import { exited as processGone, publish, readParsed, readPs } from './helpers/probe.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPS = join(ROOT, 'ops');
const SLOW_OBSERVER = fileURLToPath(new URL('./helpers/slow-backlog-observer.mjs', import.meta.url));
const HELD = 'T-HELDTASK0001', GONE = 'T-GONETASK0001';
// Two listings a worktree (its backlog folder and the archive), so the first worktree alone overruns the observer's
// five seconds.
const SLOW_LISTING_MS = 2700;
// backlog-state's refusals, whole: the cause, then the next step.
const NO_REPLY = 'backlog-state unavailable: request deadline exceeded: the backlog observer gave no reply within 10 s, so it is busy or stuck; run it again';
const folderGone = (worktree) => `worktree ${worktree} is registered but its folder is gone: run \`git worktree prune\` in the main checkout`;
const quote = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A task file, as the built-in backlog writes one. */
function task(dir, id, f = {}) {
  const fm = { id, title: `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, created: '2026-10-06', ...f };
  const yaml = Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
  const sub = ['DONE', 'WONTFIX'].includes(fm.status) ? join(dir, 'archive') : dir;
  mkdirSync(sub, { recursive: true });
  writeFileSync(join(sub, `${id.toLowerCase()}.md`), `---\n${yaml}\n---\n\nWhy ${id} matters.\n`);
}
const passing = [{ id: 'AC1', text: 'works', done: true, covers: ['regression-test', 'suite-green'], check: { command: 'true', expected_exit: 0 } }];

/**
 * A project on the built-in backlog with one worktree that holds HELD, its own HOME (so its own observer, index and
 * socket folder) and the slow-observer preload in every Node child. The teardown ends every run still going, the
 * observer's process group and any request still waiting on it before it removes the folders.
 */
function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-fresh-scan-')));
  const home = join(base, 'home'), control = join(base, 'observer-fixture'), tmp = join(base, 'tmp');
  mkdirSync(home); mkdirSync(control); mkdirSync(tmp);
  // Match the backlog CLI sandbox: caller run and session identities must not reach fixture children.
  const outside = Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE|CODEX_|OPS_CLAUDE|OPS_CODEX)/.test(k)));
  const stubs = join(base, 'agent-probe.zsh');
  // Keep the real worktree and task gather; only the machine-wide agent probe is replaced, by one that finds no agent.
  const NO_AGENT = '_agent_holds() { return 0 }\n';
  writeFileSync(stubs, NO_AGENT);
  const env = { ...outside, HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1',
    CHAIN_RUNS_DIR: join(base, 'runs'), CHAIN_PROGRAMS_DIR: join(base, 'programs'), OPS_TEST_STUBS: stubs,
    BACKLOG_OBSERVER_FIXTURE: control, NODE_OPTIONS: `${outside.NODE_OPTIONS ?? ''} --import=${JSON.stringify(SLOW_OBSERVER)}`.trim() };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Refresh Test\n\temail = refresh@example.invalid\n[commit]\n\tgpgsign = false\n');
  const git = (...a) => { const r = spawnExited('git', a, { env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  const main = join(base, 'main'), origin = join(base, 'origin.git'), held = join(base, 'held');
  mkdirSync(join(main, 'bin'), { recursive: true });
  adoptFixture(main);
  const file = join(main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.backlog = { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' };
  config.commands.refresh = 'node ops/backlog_refresh.mjs';
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(OPS, 'backlog_cli.mjs'))} "$@"\n`);
  chmodSync(join(main, 'bin', 'backlog'), 0o755);
  const dir = join(main, 'backlog');
  task(dir, 'T-LANDED000001', { status: 'DONE' });
  task(dir, 'T-CLOSEME00001', { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: passing });
  task(dir, HELD, { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: passing });
  task(dir, GONE, { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: passing });
  git('init', '-q', '-b', config.branches.base, main); hermeticGit(main);
  git('-C', main, 'add', '-A'); git('-C', main, 'commit', '-q', '-m', 'project');
  git('init', '-q', '--bare', '-b', config.branches.base, origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', '-u', 'origin', config.branches.base);
  git('-C', main, 'worktree', 'add', '-q', '-b', `fix/${HELD.toLowerCase()}-work`, held);

  // The state folder and the socket folder under /tmp both derive from this HOME (lib/backlog-state.mjs statePaths).
  const paths = spawnExited(process.execPath, ['--input-type=module', '-e', `import { statePaths } from ${JSON.stringify(join(ROOT, 'lib/backlog-state.mjs'))}; console.log(JSON.stringify(statePaths()));`], { cwd: main, env, encoding: 'utf8' });
  assert.equal(paths.status, 0, paths.stderr);
  const state = JSON.parse(paths.stdout);
  assert.ok(state.dir.startsWith(`${home}/`) && /^\/tmp\/orbit-state-\d+-[0-9a-f]{16}\/observer\.sock$/.test(state.socket), `the fixture's own state: ${paths.stdout}`);

  const eventsFile = join(control, 'events.log');
  const events = (from = 0) => { try { return readFileSync(eventsFile, 'utf8').split('\n').filter(Boolean).slice(from); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
  const until = async (ready, what) => {
    for (let i = 0; i < 1500; i++) { if (await ready()) return; await sleep(20); }
    throw new Error(`timed out waiting for ${what}; the observer logged: ${events().join(' | ')}`);
  };
  const running = new Set(), waiting = new Set();
  /**
   * One run of a command under test, in its own process group so two can wait on one observer: how it ended, what it
   * printed, and what reached the observer meanwhile. A run that ends without an exit status fails here, named.
   */
  const capture = (command, args) => new Promise((resolve, reject) => {
    const mark = events().length, start = Date.now();
    const child = spawn(process.execPath, args, { cwd: main, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('spawn', () => running.add(child.pid));
    child.on('close', (status, signal) => {
      running.delete(child.pid);
      try { resolve({ command, ...exited({ status, signal, stdout, stderr }, command), ms: Date.now() - start, observer: events(mark) }); }
      catch (e) { reject(e); }
    });
  });
  /** End the fixture's observer the way its idle exit does (SIGTERM runs its cleanup), then make sure its group is gone. */
  const stopObserver = async () => {
    const owner = readParsed(join(state.lock, 'owner.json'));
    const pid = owner?.pid;
    if (Number.isSafeInteger(pid) && pid > 0) {
      // Only the process that wrote this identity: a pid recycled since belongs to something else.
      const reading = readPs(pid, { fields: ['lstart'] });
      if (reading.state === 'alive' && reading.rows[0].lstart === owner.start) {
        try { process.kill(-pid, 'SIGTERM'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
        for (let i = 0; i < 250 && !processGone(pid); i++) await sleep(20);
        await endGroups([pid]);
      }
    }
    rmSync(state.lock, { recursive: true, force: true }); rmSync(state.socket, { force: true });
  };
  t.after(async () => {
    await endGroups([...running]);
    for (const child of waiting) { const ended = once(child, 'exit'); child.kill('SIGKILL'); await ended; }
    await stopObserver();
    rmSync(dirname(state.socket), { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true, maxRetries: 3 });
  });
  return {
    base, env, git, main, held, tmp, events, until, stopObserver,
    /** `backlog_state.mjs associations --fresh`, as _backlog_live_records runs it for REFRESH. */
    fresh: () => capture('backlog-state', [join(OPS, 'backlog_state.mjs'), 'associations', '--repo', main, '--fresh']),
    refresh: () => capture('REFRESH', [join(OPS, 'backlog_refresh.mjs'), '--summary']),
    plan: (value) => publish(join(control, 'plan.json'), JSON.stringify(value)),
    /** More zsh for the gather to load after Orbit's own, on top of the agent probe that finds no agent. */
    stub: (zsh) => writeFileSync(stubs, `${NO_AGENT}${zsh}\n`),
    /**
     * A reconcile that holds the observer's queue: BACKLOG's observed read, started on a cold observer, waits in the
     * first task-folder listing while the gate file exists. Resolves once the observer is inside that listing, with
     * { gate, ended }: ended resolves to the read's exit status once the gate is gone.
     */
    async holdQueue({ untilFresh }) {
      const gate = join(control, 'gate'), mark = events().length;
      writeFileSync(gate, '');
      publish(join(control, 'plan.json'), JSON.stringify({ under: base, gate, untilFresh }));
      const child = spawn(process.execPath, [join(OPS, 'backlog_state.mjs'), 'associations', '--repo', main], { cwd: main, env, stdio: 'ignore' });
      waiting.add(child);
      const ended = once(child, 'exit').then(([status, signal]) => { waiting.delete(child); return status ?? signal; });
      await until(() => events(mark).some((line) => line.startsWith('readdir ')), 'the observer to start a reconcile');
      return { gate, ended };
    },
  };
}

function report(t, name, ...captures) {
  for (const c of captures) t.diagnostic(`capture ${JSON.stringify({ case: name, ...c })}`);
}
/** The direct request answers: the live worktree's record with its task. */
function directHolds(c, p) {
  assert.equal(c.status, 0, `exit status; stderr: ${c.stderr}`);
  assert.match(c.stdout, new RegExp(`^WT\\t${quote(p.held)}\\t[^\\t]+\\t(?:.* )?${HELD}(?: |$)`, 'm'), `the live worktree's record carries its task: ${c.stdout}`);
}
/** REFRESH answers: the live worktree's task kept as held. */
function refreshHolds(c, p) {
  assert.equal(c.status, 0, `exit status; stderr: ${c.stderr}`);
  assert.match(c.stdout, new RegExp(`${HELD}[^\\n]*\\n +held by worktree ${quote(p.held)}`), `the live worktree still holds its task: ${c.stdout}`);
}
const whole = (why) => typeof why === 'string' ? quote(why) : why.source;
/** The direct request refuses with backlog-state's error (the message, or a pattern for it), whole on one line. */
function directRefuses(c, why) {
  assert.equal(c.status, 1, `exit status; stdout: ${c.stdout}; stderr: ${c.stderr}`);
  assert.match(c.stderr, new RegExp(`^backlog-state: ${whole(why)}$`, 'm'), 'the refusal names its cause and the next step');
}
/** REFRESH stops at the live scan and relays that error from its first word to its last. */
function refreshRefuses(c, why) {
  assert.equal(c.status, 1, `exit status; stdout: ${c.stdout}; stderr: ${c.stderr}`);
  assert.match(c.stderr, new RegExp(`^refresh: live backlog scan failed: backlog-state: ${whole(why)}`, 'm'), 'REFRESH relays backlog-state\'s own error, cause and next step');
}

describe('REFRESH\'s live scan over the shared backlog observer', { concurrency: true }, () => {
  test('cold: no observer running and slow task listings do not delay Git associations', async (t) => {
    // Each run meets no observer. Slow task listings must never be reached by the fresh association request.
    const cold = async (run) => {
      const p = project(t);
      p.plan({ under: p.base, delayMs: SLOW_LISTING_MS });
      const first = await run(p);
      p.plan({});
      return { p, first, again: await run(p) };
    };
    const [direct, refresh] = await Promise.all([cold((p) => p.fresh()), cold((p) => p.refresh())]);
    report(t, 'cold', direct.first, direct.again, refresh.first, refresh.again);
    await t.test('backlog-state associations --fresh', () => { directHolds(direct.first, direct.p); assert.ok(!direct.first.observer.some(line => line.startsWith('readdir '))); });
    await t.test('REFRESH --summary', () => refreshHolds(refresh.first, refresh.p));
    await t.test('the same observer answers again with the hold bound', () => { directHolds(direct.again, direct.p); refreshHolds(refresh.again, refresh.p); });
  });

  test('busy: a reconcile holds the queue until the fresh request is waiting behind it', async (t) => {
    const p = project(t);
    const during = async (run) => {
      const { gate, ended } = await p.holdQueue({ untilFresh: true });
      const c = await run();
      rmSync(gate, { force: true });
      assert.equal(await ended, 0, 'the read whose reconcile held the queue completes once released');
      await p.stopObserver();
      return c;
    };
    const direct = await during(p.fresh), refresh = await during(p.refresh);
    report(t, 'busy', direct, refresh);
    // The request waits ten seconds for its turn and its own reconcile: it answers, or a machine too slow for that says so.
    await t.test('backlog-state associations --fresh', () => direct.status === 0 ? directHolds(direct, p) : directRefuses(direct, NO_REPLY));
    await t.test('REFRESH --summary', () => refresh.status === 0 ? refreshHolds(refresh, p) : refreshRefuses(refresh, NO_REPLY));
  });

  test('outlasted: a reconcile holds the queue for longer than the fresh request waits', async (t) => {
    const p = project(t);
    // Both requests wait behind the one reconcile, which ends only after both have given up.
    const { gate, ended } = await p.holdQueue({ untilFresh: false });
    const [direct, refresh] = await Promise.all([p.fresh(), p.refresh()]);
    rmSync(gate, { force: true });
    assert.equal(await ended, 0, 'the read whose reconcile held the queue completes once released');
    const again = [await p.fresh(), await p.refresh()];
    report(t, 'outlasted', direct, refresh, ...again);
    await t.test('backlog-state associations --fresh', () => directRefuses(direct, NO_REPLY));
    await t.test('REFRESH --summary', () => refreshRefuses(refresh, NO_REPLY));
    await t.test('run again, the observer answers with the hold bound', () => { directHolds(again[0], p); refreshHolds(again[1], p); });
  });

  test('prunable: a worktree indexed, then its folder deleted without git worktree prune', async (t) => {
    const p = project(t);
    const gone = join(p.base, 'gone');
    p.git('-C', p.main, 'worktree', 'add', '-q', '-b', `fix/${GONE.toLowerCase()}-work`, gone);
    const indexed = await p.fresh();
    assert.equal(indexed.status, 0, indexed.stderr);
    assert.match(indexed.stdout, new RegExp(`^WT\\t${quote(gone)}\\t[^\\t]+\\t(?:.* )?${GONE}(?: |$)`, 'm'), 'the worktree is indexed with its task');
    rmSync(gone, { recursive: true });
    assert.match(p.git('-C', p.main, 'worktree', 'list', '--porcelain'), /^prunable /m, 'git still lists the deleted worktree, as prunable');
    const direct = await p.fresh(), refresh = await p.refresh();
    // The index is on disk, so a new observer starts from the same sources.
    await p.stopObserver();
    const restarted = { ...await p.fresh(), command: 'backlog-state, observer restarted' };
    p.git('-C', p.main, 'worktree', 'prune');
    const pruned = [await p.fresh(), await p.refresh()];
    report(t, 'prunable', { ...indexed, command: 'backlog-state, before the deletion' }, direct, refresh, restarted, ...pruned);
    await t.test('backlog-state associations --fresh', () => directRefuses(direct, folderGone(gone)));
    await t.test('REFRESH --summary', () => refreshRefuses(refresh, folderGone(gone)));
    await t.test('backlog-state associations --fresh, observer restarted', () => directRefuses(restarted, folderGone(gone)));
    await t.test('pruned as told, the scan answers with the hold bound', () => { directHolds(pruned[0], p); refreshHolds(pruned[1], p); });
  });

  test('unparsable: a task indexed in a live worktree, then written so it cannot be parsed', async (t) => {
    const p = project(t);
    const indexed = await p.fresh();
    directHolds(indexed, p);
    writeFileSync(join(p.held, 'backlog', `${HELD.toLowerCase()}.md`), '---\nid: [');
    const direct = await p.fresh(), refresh = await p.refresh();
    p.git('-C', p.held, 'checkout', '--', 'backlog');
    const corrected = [await p.fresh(), await p.refresh()];
    report(t, 'unparsable', { ...indexed, command: 'backlog-state, before the write' }, direct, refresh, ...corrected);
    await t.test('backlog-state associations --fresh', () => directHolds(direct, p));
    await t.test('REFRESH --summary', () => refreshHolds(refresh, p));
    await t.test('valid task records also retain the hold', () => { directHolds(corrected[0], p); refreshHolds(corrected[1], p); });
  });

  test('silent: a gather that ends with no output still gives REFRESH a reason', async (t) => {
    const p = project(t);
    // What the gather's shell leaves behind when it is killed stays under the fixture.
    p.env.TMPDIR = p.tmp;
    // The agent-jobs probe discards its own stderr (ops/agents.zsh _agent_jobs), so its failure prints nothing.
    p.stub('_agent_jobs() { return 7 }');
    const status = await p.refresh();
    p.stub('_agent_jobs() { kill -KILL $$ }');
    const signal = await p.refresh();
    report(t, 'silent', status, signal);
    const reason = (c) => /^refresh: live backlog scan failed: ?(.*)$/m.exec(c.stderr)?.[1];
    await t.test('an exit status', () => { assert.equal(status.status, 1, status.stderr); assert.match(reason(status) ?? '', /\b(?:exit status|exited) 7\b/, `REFRESH names how the gather ended: ${status.stderr}`); });
    await t.test('a signal', () => { assert.equal(signal.status, 1, signal.stderr); assert.match(reason(signal) ?? '', /\bSIGKILL\b/, `REFRESH names how the gather ended: ${signal.stderr}`); });
  });
});
