// Real REFRESH closure checks: policy over CLI row shapes, then the command in scratch repositories.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { checkTimeoutErrors } from '../lib/check-timeout.mjs';
import { failedCheck, piles } from '../ops/backlog_refresh.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { readPidFile } from './helpers/pid-file.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { endPids } from './helpers/owned-processes.mjs';
import { readPs } from './helpers/probe.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const ID = 'T-REFRESH00001';
const FILE = 'backlog/t-refresh00001.md';
// Leave room for Node startup under load; the worker must still outlast the real check budget.
const TIMEOUT_S = 5;
const WORK_MS = 60_000;
const quote = value => `'${String(value).replaceAll("'", "'\\''")}'`;
const criterion = (id, check) => ({ id, text: `Criterion ${id}`, done: true, check });
const row = criteria => ({ id: ID, title: 'Bounded refresh checks', kind: 'bugfix', status: 'IN_REVIEW',
  owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, summary: 'Verify closure safely.',
  acceptance_criteria: criteria });

for (const [name, check] of [
  ['omitted', { command: 'true' }],
  ['minimum', { command: 'true', timeout_s: 1 }],
  ['maximum', { command: 'true', timeout_s: 900 }],
]) test(`closable row policy accepts the ${name} budget without changing eligibility`, () => {
  const task = row([criterion('AC1', check)]);
  assert.deepEqual(checkTimeoutErrors(task), []);
  assert.deepEqual(piles({ rows: [task], blockers: [] }).closable, [{ id: ID, title: task.title }]);
});

for (const [name, timeout_s] of [
  ['fractional', 1.5], ['numeric string', '2'], ['nonnumeric', 'soon'], ['zero', 0], ['negative', -1],
  ['above cap', 901], ['null', null], ['boolean', true], ['array', [1]], ['object', {}],
  ['infinite', Infinity], ['NaN', NaN], ['explicit undefined', undefined],
]) test(`closable row policy rejects a ${name} budget with its criterion index`, () => {
  const task = row([criterion('EARLIER', { command: 'true' }), criterion('INVALID', { command: 'true', timeout_s })]);
  assert.deepEqual(checkTimeoutErrors(task), ['acceptance_criteria[1].check.timeout_s: an integer from 1 through 900']);
});

test('a valid budget cannot make an unmarked or missing-command row closable', () => {
  const unmarked = row([{ ...criterion('AC1', { command: 'true', timeout_s: 1 }), done: false }]);
  assert.deepEqual(piles({ rows: [unmarked], blockers: [] }).closable, []);
  const missing = row([criterion('AC1', { timeout_s: 1 })]);
  const p = piles({ rows: [missing], blockers: [] });
  assert.deepEqual(p.closable, []);
  assert.match(p.unjudged[0].reasons.join('; '), /no check command/);
});

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-refresh-timeout-')));
  const main = join(base, 'main'), home = join(base, 'home'), origin = join(base, 'origin.git');
  mkdirSync(join(main, 'bin'), { recursive: true });
  mkdirSync(home);
  // An inherited NODE_TEST_CONTEXT would make a criterion's own node --test report to this runner.
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([key]) => !/^(CHAIN_|CODEX_|CLAUDE_|NODE_TEST_CONTEXT$)/.test(key))),
    HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', CHAIN_RUNS_DIR: join(base, 'runs') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Refresh Test\n email = refresh@example.invalid\n[commit]\n gpgsign = false\n');
  // Only replace the machine-wide agent probe; all repository scans, checks and mutations are real.
  env.OPS_TEST_STUBS = join(base, 'agent-probe.zsh');
  writeFileSync(env.OPS_TEST_STUBS, '_agent_holds() { return 0; }\n');
  adoptFixture(main, { chain: false, adapter: false, extra: { commands: {},
    backlog: { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' } } });
  writeFileSync(join(main, 'bin/backlog'), `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(join(ROOT, 'ops/backlog_cli.mjs'))} "$@"\n`, { mode: 0o755 });
  const git = (...args) => {
    const r = spawnExited('git', args, { cwd: main, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'staging'); hermeticGit(main);
  git('init', '-q', '--bare', '-b', 'staging', origin); hermeticGit(origin);
  git('remote', 'add', 'origin', origin);
  const pidFiles = [];
  t.after(async () => {
    // The pids are grandchildren read from their files, published by rename, not children whose exit can be awaited:
    // endPids ends them and waits until they are gone before the folder goes.
    await endPids(pidFiles.map((file) => readPidFile(file)).filter((pid) => pid !== null));
    rmSync(base, { recursive: true, force: true });
  });
  let worktree, original;
  const read = file => readFileSync(join(worktree, file), 'utf8');
  const exists = file => existsSync(join(worktree, file));
  const args = [join(ROOT, 'ops/backlog_refresh.mjs'), '--root', join(base, 'wt'), '--pick', ID, '--no'];
  const prepare = criteria => {
    mkdirSync(join(main, 'backlog'), { recursive: true });
    const task = row(criteria);
    task.acceptance_criteria[0].covers = ['regression-test', 'suite-green'];
    original = `---\n${Object.entries(task).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\nVerify closure safely.\n`;
    writeFileSync(join(main, FILE), original);
    git('add', '-A'); git('commit', '-qm', 'fixture'); git('push', '-q', 'origin', 'staging');
  };
  const finished = r => {
    const branch = git('branch', '--list', '--format=%(refname:short)', 'chore/refresh-*');
    worktree = join(base, 'wt', branch.replaceAll('/', '-'));
    assert.match(r.stdout, /closable · 1/);
    assert.equal(readFileSync(join(main, FILE), 'utf8'), original, 'main checkout remains untouched');
    return r;
  };
  const run = criteria => {
    prepare(criteria);
    const r = spawnExited(process.execPath, args, { cwd: main, env, encoding: 'utf8', timeout: 30_000 });
    assert.equal(r.status, 0, r.stdout + r.stderr); // Dropping a candidate is REFRESH's existing advisory policy.
    finished(r);
    if (/timed out after/.test(r.stderr)) {
      const missing = pidFiles.map(file => file.replace(/\.pid$/, '.ready')).filter(file => !existsSync(file));
      assert.equal(missing.length, 0, `criterion fixture descendants not ready before the budget: ${missing.map(file => basename(file)).join(', ')} missing`);
    }
    return r;
  };
  // ps's state for a descendant, or null once it has ended: ps cannot find it, or finds a zombie not yet reaped. An
  // unknown reading (probe.mjs's readPs) throws, never read as either.
  const stat = name => {
    const r = readPs(readFileSync(join(base, `${name}.pid`), 'utf8').trim(), { fields: ['stat'], env });
    if (r.state === 'unknown') throw new Error(`${name}: ps reading is unknown, not dead or alive: ${r.detail}`);
    return r.state === 'dead' || r.rows[0].stat.startsWith('Z') ? null : r.rows[0].stat;
  };
  // SIGKILL each descendant that published its pid, then wait (2 s at most) until every one has ended.
  const reap = async () => {
    const pids = pidFiles.map(file => [basename(file, '.pid'), readPidFile(file)]).filter(([, pid]) => pid !== null);
    const names = pids.map(([name]) => name);
    for (const [, pid] of pids) {
      try { process.kill(pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
    }
    for (const until = performance.now() + 2000; names.some(name => stat(name) !== null) && performance.now() < until;)
      await new Promise(resolve => setTimeout(resolve, 20));
  };
  // stopped() reads each descendant's pid and activity, so the signal waits, once every descendant has started, for
  // the ready marker each publishes after both: a signal between its pid and its activity ended the child before it
  // wrote any (BF-MVT54VPBTEHR). A marker missing at its deadline fails without the requested signal: REFRESH is killed and its
  // started descendants reaped.
  const interrupt = async (criteria, signal, { readyMs = 30_000 } = {}) => {
    prepare(criteria);
    const child = spawn(process.execPath, args, { cwd: main, env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000, killSignal: 'SIGKILL' });
    let stdout = '', stderr = '';
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    const closed = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (status, signal) => resolve({ status, signal, stdout, stderr }));
    });
    const markers = async (files, ms, state) => {
      for (const deadline = performance.now() + ms; ;) {
        const missing = files.filter(file => !existsSync(file));
        if (!missing.length) return;
        assert.ok(child.exitCode === null && child.signalCode === null, `criterion descendants did not start: ${stdout}${stderr}`);
        if (performance.now() >= deadline) {
          child.kill('SIGKILL');
          const refresh = await closed;
          await reap();
          throw Object.assign(new Error(`criterion descendants not ${state} after ${ms} ms: `
            + `${missing.map(file => basename(file)).join(', ')} missing\n${refresh.stdout}${refresh.stderr}`), { refresh });
        }
        await new Promise(resolve => setTimeout(resolve, 25));
      }
    };
    try {
      await markers(pidFiles, 30_000, 'started');
      await markers(pidFiles.map(file => file.replace(/\.pid$/, '.ready')), readyMs, 'ready');
      child.kill(signal);
      return finished(await closed);
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
  };
  const unchanged = () => {
    assert.equal(read(FILE), original, 'status and every criterion mark stay byte-for-byte unchanged');
    assert.equal(git('-C', worktree, 'rev-parse', 'HEAD'), git('rev-parse', 'HEAD'), 'no close-out commit');
  };
  // A close leaves the file where it is: status is the lifecycle, and nothing is added to backlog/archive/.
  const closed = () => {
    const text = read(FILE);
    assert.match(text, /status: DONE/);
    assert.match(text, /"done":true/);
    assert.equal(exists('backlog/archive/t-refresh00001.md'), false);
  };
  // startup models runtime load before pid publication; pause holds the child between pid and activity.
  // Infinity never publishes activity. These are injected regression delays, not readiness coordination.
  const worker = (delay, { descendants = false, exit = 0, pause = 0, startup = 0 } = {}) => {
    for (const name of descendants ? ['worker', 'child'] : ['worker']) pidFiles.push(join(base, `${name}.pid`));
    const activity = (name, hold = 0, startupMs = 0) => `
const fs = require('node:fs');
${startupMs ? `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${startupMs});\n` : ''}
fs.writeFileSync(${JSON.stringify(join(base, `${name}.pid.next`))}, String(process.pid));
fs.renameSync(${JSON.stringify(join(base, `${name}.pid.next`))}, ${JSON.stringify(join(base, `${name}.pid`))});
${hold ? `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${hold});\n` : ''}
fs.writeFileSync(${JSON.stringify(join(base, `${name}.activity`))}, 'x');
process.on('SIGTERM', () => {});
const tick = setInterval(() => fs.appendFileSync(${JSON.stringify(join(base, `${name}.activity`))}, 'x'), 20);
setTimeout(() => { clearInterval(tick); fs.writeFileSync(${JSON.stringify(join(base, `${name}.finished`))}, 'yes'); process.exit(${exit}); }, ${delay});
fs.writeFileSync(${JSON.stringify(join(base, `${name}.ready`))}, '');
`;
    if (descendants) writeFileSync(join(main, 'child.cjs'), activity('child', pause, startup));
    writeFileSync(join(main, 'worker.cjs'), activity('worker') + (descendants
      ? `require('node:child_process').spawn(process.execPath, ['child.cjs'], { stdio: 'inherit' });\n` : ''));
    // Keep the shell alive too: killing only the shell leaves the worker and grandchild running.
    return `${quote(process.execPath)} worker.cjs & wait; exit ${exit}`;
  };
  const stopped = async () => {
    for (const name of ['worker', 'child']) {
      const file = join(base, `${name}.activity`);
      assert.ok(existsSync(file), `${name} started`);
      const before = readFileSync(file, 'utf8');
      await new Promise(resolve => setTimeout(resolve, 150));
      assert.equal(readFileSync(file, 'utf8'), before, `${name} stopped writing`);
      const state = stat(name);
      assert.equal(state, null, `${name} still alive: ${state}`);
      assert.equal(existsSync(join(base, `${name}.finished`)), false, `${name} did not complete naturally`);
    }
  };
  const write = (file, content) => { mkdirSync(join(main, file, '..'), { recursive: true }); writeFileSync(join(main, file), content); };
  return { base, run, interrupt, worker, stat, stopped, unchanged, closed, exists, write };
}

test('REFRESH rejects an invalid later budget before any command on that task executes', t => {
  const p = project(t);
  const r = p.run([criterion('EARLIER', { command: 'touch earlier-ran' }),
    criterion('INVALID', { command: 'touch invalid-ran', timeout_s: 1.5 })]);
  assert.match(r.stderr, /dropped T-REFRESH00001:.*acceptance_criteria\[1\]\.check\.timeout_s: an integer from 1 through 900/);
  assert.equal(p.exists('earlier-ran'), false);
  assert.equal(p.exists('invalid-ran'), false);
  p.unchanged();
});

test('REFRESH exceeding its budget kills owned descendants and cannot pass an expected signal-style exit', async t => {
  const p = project(t);
  const r = p.run([criterion('SLOW', { command: p.worker(WORK_MS, { descendants: true, exit: 137 }), timeout_s: TIMEOUT_S, expected_exit: 137 }),
    criterion('LATER', { command: 'touch later-ran' })]);
  assert.match(r.stderr, new RegExp(`dropped T-REFRESH00001: SLOW:.*timed out after ${TIMEOUT_S} s`));
  assert.equal(p.exists('later-ran'), false);
  p.unchanged();
  await p.stopped();
});

test('a timed-out check tolerates delayed descendant startup', async t => {
  const p = project(t);
  const r = p.run([criterion('SLOW', {
    // Model runtime startup as well as the required pid-to-activity gap, even on an idle host.
    command: p.worker(WORK_MS, { descendants: true, startup: 750, pause: 500 }), timeout_s: TIMEOUT_S,
  })]);
  assert.match(r.stderr, new RegExp(`timed out after ${TIMEOUT_S} s`));
  p.unchanged();
  await p.stopped();
});

test('a timed-out check reports a descendant not ready before the budget', async t => {
  const p = project(t);
  assert.throws(() => p.run([criterion('SLOW', {
    command: p.worker(WORK_MS, { descendants: true, pause: Infinity }), timeout_s: TIMEOUT_S,
  })]), /criterion fixture descendants not ready before the budget: child\.ready missing/);
  p.unchanged();
  assert.equal(existsSync(join(p.base, 'child.activity')), false, 'the child never published its activity');
  for (const name of ['worker', 'child']) {
    assert.equal(p.stat(name), null, `${name} still alive`);
    assert.equal(existsSync(join(p.base, `${name}.finished`)), false, `${name} did not complete naturally`);
  }
});

test('REFRESH closes a bounded successful check with a nonzero expected exit', t => {
  const p = project(t);
  const r = p.run([criterion('BOUNDED', { command: p.worker(100, { exit: 3 }), timeout_s: 900, expected_exit: 3 })]);
  assert.match(r.stderr, /committed on chore\/refresh-/);
  assert.doesNotMatch(r.stderr, /timed out|dropped/);
  assert.equal(readFileSync(join(p.base, 'worker.finished'), 'utf8'), 'yes');
  p.closed();
});

test('REFRESH omission preserves execution past the minimum explicit budget', t => {
  const p = project(t);
  const r = p.run([criterion('UNBOUNDED', { command: p.worker(1200) })]);
  assert.match(r.stderr, /committed on chore\/refresh-/);
  assert.equal(readFileSync(join(p.base, 'worker.finished'), 'utf8'), 'yes');
  p.closed();
});

test('REFRESH reports an ordinary bounded command failure distinctly and leaves marks unchanged', t => {
  const p = project(t);
  const r = p.run([criterion('FAIL', { command: 'exit 4', timeout_s: 1, expected_exit: 0 })]);
  assert.match(r.stderr, /dropped T-REFRESH00001: FAIL:.*exited 4, expected 0/);
  assert.doesNotMatch(r.stderr, /timed out/);
  p.unchanged();
});

const interrupted = async (t, signal, status, pause) => {
  const p = project(t);
  const r = await p.interrupt([criterion('INTERRUPTED', {
    command: p.worker(4000, { descendants: true, pause }), timeout_s: 900,
  })], signal);
  p.unchanged();
  await p.stopped();
  assert.equal(r.status, status, r.stdout + r.stderr);
  assert.doesNotMatch(r.stderr, /committed on|timed out/);
};
for (const [signal, status] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
  test(`REFRESH ${signal} stops its active bounded check and descendants without closing`, t => interrupted(t, signal, status));
}

// BF-MVT54VPBTEHR: the child publishes its pid before its activity; a signal between the two ended it with no activity.
test('REFRESH interruption waits for descendant activity readiness', t => interrupted(t, 'SIGTERM', 143, 300));
test('REFRESH interruption reports missing descendant readiness', { timeout: 60_000 }, async t => {
  const p = project(t);
  await assert.rejects(p.interrupt([criterion('INTERRUPTED', {
    command: p.worker(4000, { descendants: true, pause: Infinity }), timeout_s: 900,
  })], 'SIGTERM', { readyMs: 500 }), error => {
    assert.match(error.message, /^criterion descendants not ready after 500 ms: child\.ready missing\n/);
    assert.deepEqual([error.refresh.status, error.refresh.signal], [null, 'SIGKILL'], 'REFRESH never received the SIGTERM');
    return true;
  });
  assert.equal(existsSync(join(p.base, 'child.activity')), false, 'the child never published its activity');
  for (const name of ['worker', 'child']) {
    const state = p.stat(name);
    assert.equal(state, null, `${name} still alive: ${state}`);
  }
});

// BF-MVS0M44BHDYE: Node exits 0 after silently skipping a missing literal operand when another one exists.
const NODE_TESTS = {
  'tests/a.test.mjs': "import { test } from 'node:test';\ntest('a', () => {});\n",
  'tests/with space.test.mjs': "import { test } from 'node:test';\ntest('spaced', () => {});\n",
  'tests/fails.test.mjs': "import { test } from 'node:test';\ntest('fails', () => { throw new Error('genuine'); });\n",
};
const nodeTests = p => { for (const [file, content] of Object.entries(NODE_TESTS)) p.write(file, content); };
const budgets = [['omitted', {}], ['explicit', { timeout_s: 900 }]];

test('REFRESH rejects malformed expected exits', async t => {
  for (const expected_exit of ['zero', -1, 1.5, 256, null, true]) {
    for (const later of [false, true]) for (const [budget, timeout] of budgets) {
      await t.test(`${JSON.stringify(expected_exit)}, ${later ? 'later' : 'first'} criterion, ${budget} timeout`, async t => {
        const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-refresh-exits-')));
        t.after(() => rmSync(dir, { recursive: true, force: true }));
        const task = row([
          ...(later ? [criterion('EARLIER', { command: 'touch earlier-ran; exit 0', ...timeout })] : []),
          criterion('INVALID', { command: 'touch refresh-ran; exit 0', expected_exit, ...timeout }),
        ]);
        const why = await failedCheck(task, dir);
        assert.match(why ?? '', /T-REFRESH00001.*INVALID.*expected_exit must be an integer from 0 to 255/);
        assert.equal(existsSync(join(dir, 'earlier-ran')), false);
        assert.equal(existsSync(join(dir, 'refresh-ran')), false);
      });
    }
  }
});

test('REFRESH preserves valid expected exits and omission', async t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-refresh-valid-exits-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const expected_exit of [0, 1, 255, undefined]) for (const [budget, timeout] of budgets) {
    const expected = expected_exit ?? 0;
    const check = { ...timeout, ...(expected_exit === undefined ? {} : { expected_exit }) };
    const label = `${expected_exit ?? 'omitted'}, ${budget} timeout`;
    assert.equal(await failedCheck(row([criterion('AC1', { ...check, command: `exit ${expected}` })]), dir), null, label);
    const mismatch = expected === 0 ? 1 : 0;
    assert.match(await failedCheck(row([criterion('AC1', { ...check, command: `exit ${mismatch}` })]), dir),
      new RegExp(`AC1:.*exited ${mismatch}, expected ${expected}$`), label);
  }
});

test('REFRESH adapter cannot close a task with a malformed later expected exit', t => {
  const p = project(t);
  // The adapter supplies malformed rows independently of the built-in backlog's stored task and lint.
  p.write('bin/backlog', `#!/bin/sh\nexec ${quote(process.execPath)} bin/adapter.cjs "$@"\n`);
  p.write('bin/adapter.cjs', `
const { spawnSync } = require('node:child_process');
const args = process.argv.slice(2);
const r = spawnSync(process.execPath, [${JSON.stringify(join(ROOT, 'ops/backlog_cli.mjs'))}, ...args], { encoding: 'utf8' });
if (r.status === 0 && args[0] === 'list' && args.includes('--json')) {
  const result = JSON.parse(r.stdout);
  for (const task of result.data) task.acceptance_criteria[1].check.expected_exit = null;
  process.stdout.write(JSON.stringify(result));
} else process.stdout.write(r.stdout);
process.stderr.write(r.stderr);
process.exit(r.status ?? 1);
`);
  const r = p.run([
    criterion('EARLIER', { command: 'touch earlier-ran; exit 0' }),
    criterion('INVALID', { command: 'touch refresh-ran; exit 0', expected_exit: 0 }),
  ]);
  assert.match(r.stderr, /dropped T-REFRESH00001:.*INVALID.*expected_exit must be an integer from 0 to 255/);
  assert.equal(p.exists('earlier-ran'), false);
  assert.equal(p.exists('refresh-ran'), false);
  p.unchanged();
});

for (const [budget, timeout] of budgets) {
  test(`BF-MVS0M44BHDYE: REFRESH keeps a task open when node --test names an existing and a missing file (${budget} timeout_s)`, t => {
    const p = project(t);
    nodeTests(p);
    const r = p.run([criterion('AC1', { command: 'node --test tests/a.test.mjs tests/missing.test.mjs', expected_exit: 0, ...timeout })]);
    assert.match(r.stderr, /dropped T-REFRESH00001: AC1: .*node --test file operand does not exist: tests\/missing\.test\.mjs/);
    p.unchanged();
  });
}

test('REFRESH closes on quoted paths, globs, option values and expected node --test failures', t => {
  const p = project(t);
  nodeTests(p);
  const r = p.run([
    criterion('QUOTED', { command: "node --test 'tests/with space.test.mjs'" }),
    criterion('GLOB', { command: "node --test 'tests/[a].test.mjs'", timeout_s: 900 }),
    criterion('VALUES', { command: "node --test --test-name-pattern '^a$' --test-reporter dot tests/a.test.mjs" }),
    criterion('EXPECTED', { command: 'node --test tests/fails.test.mjs', expected_exit: 1, timeout_s: 900 }),
  ]);
  assert.doesNotMatch(r.stderr, /dropped|does not exist/);
  p.closed();
});

test('failedCheck rejects missing node --test operands on both paths, whatever exit is expected, and keeps real results', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-refresh-operands-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [file, content] of Object.entries(NODE_TESTS)) {
    mkdirSync(join(dir, file, '..'), { recursive: true });
    writeFileSync(join(dir, file), content);
  }
  const cases = [
    ['node --test tests/a.test.mjs tests/missing.test.mjs', 0, /node --test file operand does not exist: tests\/missing\.test\.mjs$/],
    ['node --test tests/missing.test.mjs', 1, /node --test file operand does not exist: tests\/missing\.test\.mjs$/],
    ["node --test 'tests/no such.test.mjs'", 1, /node --test file operand does not exist: tests\/no such\.test\.mjs$/],
    ['node --test tests/fails.test.mjs', 0, /`node --test tests\/fails\.test\.mjs` exited 1, expected 0; its output ended:\n/],
    ['node --test tests/fails.test.mjs', 1, null],
    ["node --test 'tests/with space.test.mjs'", 0, null],
    ["node --test 'tests/[a].test.mjs' tests/*.test.mjs", 1, null],
    ["node --test --test-name-pattern '^a$' --test-reporter dot tests/a.test.mjs", 0, null],
  ].flatMap(([command, expected_exit, want]) => budgets.map(([budget, timeout]) => ({ command, budget, want,
    row: { id: ID, acceptance_criteria: [criterion('AC1', { command, expected_exit, ...timeout })] } })));
  const env = hermeticEnv();
  const r = spawnExited(process.execPath, ['--input-type=module', '-e', `
    import { failedCheck } from ${JSON.stringify(join(ROOT, 'ops/backlog_refresh.mjs'))};
    const out = [];
    for (const row of ${JSON.stringify(cases.map(c => c.row))}) out.push(await failedCheck(row, process.cwd()));
    console.log(JSON.stringify(out));`], { cwd: dir, env, encoding: 'utf8', timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  for (const [i, why] of JSON.parse(r.stdout).entries()) {
    const { command, budget, want, row } = cases[i];
    const label = `${command} (expect ${row.acceptance_criteria[0].check.expected_exit}, ${budget} timeout_s)`;
    if (want) assert.match(why ?? '', want, label);
    else assert.equal(why, null, label);
  }
});
