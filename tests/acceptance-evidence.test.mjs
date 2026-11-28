// The acceptance-evidence audit (ops/acceptance_evidence.mjs): CI runs each closed task's criterion checks at the
// revision it checked out and records the result; the full suite is never run again, only named as a dependency
// on the suite job's aggregate. The command runs as a child process on a scratch project whose backlog.cli is a
// shim onto Orbit's CLI, with a temporary HOME and no inherited ORBIT_*, CHAIN_* or CI facts; the full-suite
// grammar is tested as a pure module over hand-built commands.
import { pgrepFixture, markedProcess } from './helpers/pgrep-fixture.mjs';
import { readPs, waitForExit } from './helpers/probe.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acceptance from '../ops/acceptance_evidence.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = join(ROOT, 'ops', 'acceptance_evidence.mjs');
const CLI = join(ROOT, 'ops', 'backlog_cli.mjs');
const WARNING = /^::warning title=acceptance evidence::(.*)$/gm;
const { classifyFullSuite, coverage, DEFAULT_SUITE_COMMAND, terminateCheckTree, tokenize } = acceptance;

function sandbox(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-acceptance-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  mkdirSync(home);
  // No CHAIN_* (a suite inside a batch agent), no CI or colour facts: the audit reads the environment it runs in.
  const outside = Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_') && !['GITHUB_ACTIONS', 'NO_COLOR', 'NODE_TEST_CONTEXT'].includes(k)));
  const env = { ...outside, HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Acceptance Test\n\temail = acceptance@example.invalid\n[commit]\n\tgpgsign = false\n');
  const git = (...a) => { const r = spawnExited('git', a, { env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  return { base, env, git };
}

/** A task file in the shape the backlog CLI reads: DONE (or another status) with these criteria. */
function taskFile(id, criteria, status) {
  const ac = criteria.map((c, i) => [
    `  - id: AC${i + 1}`,
    `    covers: ${c.covers ?? 'behaviour-test'}`,
    `    text: ${JSON.stringify(c.text ?? `criterion ${i + 1}`)}`,
    ...(c.command == null ? [] : [`    check:`, `      command: ${JSON.stringify(c.command)}`, `      expected_exit: ${c.expected ?? 0}`]),
  ].join('\n')).join('\n');
  return `---\nid: ${id}\ntitle: "fixture task ${id}"\ntype: T\nstatus: ${status}\nowner: agent\nstream: implement\nkind: feature\npoints: 1\ndepends_on: []\nblocked_reason: null\ncreated: 2026-10-16\nacceptance_criteria:\n${ac}\n---\n\nA fixture task.\n`;
}

/** A project on main whose backlog.cli is a shim onto Orbit's CLI, with helpers to close tasks and run the audit. */
function project(t) {
  const s = sandbox(t);
  const main = join(s.base, 'main');
  mkdirSync(join(main, 'bin'), { recursive: true });
  adoptFixture(main);
  const file = join(main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.backlog = { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(CLI)} "$@"\n`);
  chmodSync(join(main, 'bin', 'backlog'), 0o755);
  mkdirSync(join(main, 'backlog', 'archive'), { recursive: true });
  writeFileSync(join(main, 'backlog', 'README.md'), 'not a task\n');
  s.git('init', '-q', '-b', 'main', main); hermeticGit(main);
  s.git('-C', main, 'add', '-A'); s.git('-C', main, 'commit', '-q', '-m', 'project');
  const git = (...a) => s.git('-C', main, ...a);
  const rev = (r = 'HEAD') => git('rev-parse', r);
  let n = 0;
  const nextId = () => `T-${String(++n).padStart(12, '0')}`;
  /** Commit a closed task under backlog/archive/; returns its id. */
  const close = (criteria, { status = 'DONE', id = nextId() } = {}) => {
    writeFileSync(join(main, 'backlog', 'archive', `${id.toLowerCase()}.md`), taskFile(id, criteria, status));
    git('add', '-A'); git('commit', '-q', '-m', `close ${id}`);
    return id;
  };
  const run = (args, { env = {}, cwd = main } = {}) => spawnExited(process.execPath, [SCRIPT, ...args], { cwd, env: { ...s.env, ...env }, encoding: 'utf8' });
  let outs = 0;
  /** Run the audit for base..head with extra arguments; returns the process result and the written report. */
  const audit = (base, head, args = [], opts = {}) => {
    const out = join(s.base, `evidence-${++outs}.json`);
    const r = run(['--base', base, '--head', head, '--out', out, ...args], opts);
    const report = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null; // safety-allow: the audit ran under spawnSync, so it had exited before the read
    const warnings = [...r.stdout.matchAll(WARNING)].map((m) => m[1]);
    return { r, report, record: report?.records[0] ?? null, warnings, out };
  };
  return { ...s, main, git, rev, close, nextId, run, audit };
}

const SUITE = ['--suite-command', 'touch suite-ran', '--suite-job', 'test', '--suite-shard', '1/2', '--suite-aggregate', 'ci-ok'];

test('acceptance evidence rejects malformed expected exits', async (t) => {
  for (const expected of ['zero', -1, 1.5, 256, null, true]) {
    for (const later of [false, true]) await t.test(`${JSON.stringify(expected)}, ${later ? 'later' : 'first'} criterion`, async (t) => {
      const s = sandbox(t);
      const command = 'touch check-ran; exit 0';
      const task = {
        id: 'T-000000000001',
        acceptance_criteria: [
          ...(later ? [{ id: 'AC1', check: { command } }] : []),
          { id: later ? 'AC2' : 'AC1', check: { command, expected_exit: expected } },
        ],
      };
      await assert.rejects(acceptance.auditTask(task, {
        root: s.base, env: s.env, timeoutMs: 5000, suiteCommand: DEFAULT_SUITE_COMMAND, log: () => {},
      }), new RegExp(`${task.id}.*${later ? 'AC2' : 'AC1'}.*expected_exit.*integer.*0.*255`));
      assert.equal(existsSync(join(s.base, 'check-ran')), false, 'all criteria must be validated before any command runs');
    });
  }
});

test('acceptance evidence preserves valid expected exits and defaults only omission to zero', async (t) => {
  const s = sandbox(t);
  const exits = [0, 1, 255, undefined];
  const task = {
    id: 'T-000000000001',
    acceptance_criteria: exits.map((expected, i) => ({
      id: `AC${i + 1}`,
      check: { command: `exit ${expected ?? 0}`, ...(expected === undefined ? {} : { expected_exit: expected }) },
    })),
  };
  const { record, warnings } = await acceptance.auditTask(task, {
    root: s.base, env: s.env, timeoutMs: 5000, suiteCommand: DEFAULT_SUITE_COMMAND, log: () => {},
  });
  assert.equal(record.disposition, 'accepted');
  assert.deepEqual(warnings, []);
  assert.deepEqual(record.criteria.map(({ id, command, expected_exit, exit, outcome }) => ({ id, command, expected_exit, exit, outcome })),
    exits.map((expected, i) => ({ id: `AC${i + 1}`, command: `exit ${expected ?? 0}`, expected_exit: expected ?? 0, exit: expected ?? 0, outcome: 'pass' })));
});

test('acceptance evidence CLI refuses malformed expected exits supplied by a backlog adapter', (t) => {
  const p = project(t), base = p.rev();
  const id = p.close([{ command: 'exit 0' }]);
  const task = {
    id, status: 'DONE', acceptance_criteria: [
      { id: 'AC1', check: { command: 'touch check-ran; exit 0' } },
      { id: 'AC2', check: { command: 'touch check-ran; exit 0', expected_exit: 'zero' } },
    ],
  };
  writeFileSync(join(p.main, 'bin', 'adapter.mjs'), `process.stdout.write(${JSON.stringify(JSON.stringify({ ok: true, data: task }))});\n`);
  writeFileSync(join(p.main, 'bin', 'backlog'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} bin/adapter.mjs "$@"\n`);
  const { r, report } = p.audit(base, p.rev());
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, new RegExp(`${id}.*AC2.*expected_exit.*integer.*0.*255`));
  assert.equal(report, null, 'invalid declarations must not produce accepted evidence');
  assert.equal(existsSync(join(p.main, 'check-ran')), false, 'adapter checks must be validated before execution');
});

test('acceptance evidence: a node --test operand that does not exist fails its check', (t) => {
  const p = project(t), base = p.rev();
  mkdirSync(join(p.main, 'tests'));
  writeFileSync(join(p.main, 'tests/a.test.mjs'), "import { test } from 'node:test'; test('a', () => {});\n");
  p.close([{ command: 'node --test tests/a.test.mjs tests/missing.test.mjs' }]);
  const { r, record, warnings } = p.audit(base, p.rev());
  assert.equal(r.status, 0, r.stderr);
  assert.equal(record.criteria[0].outcome, 'fail', JSON.stringify(record.criteria[0]));
  assert.match(record.criteria[0].reason, /tests\/missing\.test\.mjs/);
  assert.equal(record.disposition, 'not-accepted');
  assert.ok(warnings.some(w => w.includes('tests/missing.test.mjs')));
});

test('acceptance evidence: existing node test operands retain real exits with quotes, globs and option values', (t) => {
  const p = project(t), base = p.rev();
  mkdirSync(join(p.main, 'tests'));
  writeFileSync(join(p.main, 'tests/a test.mjs'), "import { test } from 'node:test'; test('a', () => {});\n");
  writeFileSync(join(p.main, 'tests/fail.test.mjs'), "import { test } from 'node:test'; test('fails', () => { throw Error('fixture'); });\n");
  p.close([
    { command: 'node --test "tests/a test.mjs"' },
    { command: "node --test --test-name-pattern '^a$|not a path' --test-reporter spec tests/*.mjs" },
    { command: 'node --test --test-name-pattern=a "tests/a*.mjs"' },
    { command: 'node --test --unhandled-rejections strict --title testing "tests/a test.mjs"' },
    { command: 'node --test --diagnostic-dir reports "tests/a test.mjs"' },
    { command: 'node --test "tests/a test.mjs" # fixture commentary' },
    { command: 'node --test tests/fail.test.mjs' },
    { command: 'node --test tests/fail.test.mjs', expected: 1 },
  ]);
  const { r, record } = p.audit(base, p.rev());
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(record.criteria.map(c => [c.exit, c.outcome]), [[0, 'pass'], [0, 'pass'], [0, 'pass'], [0, 'pass'], [0, 'pass'], [0, 'pass'], [1, 'fail'], [1, 'pass']]);
});

test('acceptance evidence: missing literal operands are checked after options, prefixes and shell lists', (t) => {
  const p = project(t), base = p.rev();
  mkdirSync(join(p.main, 'tests'));
  writeFileSync(join(p.main, 'tests/a.test.mjs'), "import { test } from 'node:test'; test('a', () => {});\n");
  p.close([
    { command: 'true && node --test --test-name-pattern a tests/a.test.mjs "tests/missing file.mjs"' },
    { command: 'env -u NO_COLOR node --no-warnings --test --test-reporter=spec tests/a.test.mjs tests/missing.test.mjs' },
    { command: 'node --test -- tests/a.test.mjs --missing.test.mjs' },
    { command: 'node --test tests/missing.test.mjs', expected: 1 },
    { command: "printf '%s' 'node --test tests/missing.test.mjs'" },
  ]);
  const { r, record } = p.audit(base, p.rev());
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(record.criteria.map(c => c.outcome), ['fail', 'fail', 'fail', 'fail', 'pass']);
  for (const [i, path] of ['tests/missing file.mjs', 'tests/missing.test.mjs', '--missing.test.mjs', 'tests/missing.test.mjs'].entries()) {
    assert.ok(record.criteria[i].reason.includes(path), record.criteria[i].reason);
  }
});

test('execCheck normal completion cannot authorize a group signal with an exited shell PID', (t) => {
  const p = project(t), registry = join(p.base, 'completion.json');
  const helper = join(ROOT, 'tests/helpers/acceptance-processes.py');
  const driver = join(p.base, 'completion.mjs');
  const shellPid = join(p.base, 'shell.pid');
  writeFileSync(driver, `
    import assert from 'node:assert/strict';
    import { spawnSync } from 'node:child_process';
    import { readFileSync, writeFileSync } from 'node:fs';
    import { setTimeout as sleep } from 'node:timers/promises';
    import { execCheck } from ${JSON.stringify(new URL('../ops/acceptance_evidence.mjs', import.meta.url).href)};
    import { readPs } from ${JSON.stringify(new URL('./helpers/probe.mjs', import.meta.url).href)};
    const kill = process.kill;
    const signals = [];
    // The OS boundary is controlled: even a stale/recycled group address is
    // recorded without ever delivering a destructive signal to that group.
    process.kill = (pid, signal) => {
      if (signal === 0) return kill(pid, signal);
      signals.push([pid, signal]);
      throw Object.assign(new Error('group ownership is unknown'), { code: 'EPERM' });
    };
    let result;
    try {
      result = execCheck(${JSON.stringify(`printf '%s' "$$" > ${JSON.stringify(shellPid)}; python3 ${JSON.stringify(helper)} complete ${JSON.stringify(registry)}; exit 0`)}, { cwd: ${JSON.stringify(p.main)}, timeoutMs: 15000 });
      let ready;
      const deadline = performance.now() + 5000;
      while (!ready && performance.now() < deadline) {
        try { ready = JSON.parse(readFileSync(${JSON.stringify(registry)}, 'utf8')); } catch {}
        if (!ready) await sleep(10);
      }
      assert.ok(ready, 'worker reported readiness before shell completion');
      const shell = Number(readFileSync(${JSON.stringify(shellPid)}, 'utf8'));
      assert.equal(ready.group, shell, 'worker still belongs to the original shell group');
      writeFileSync(${JSON.stringify(registry + '.complete')}, 'complete');
      const evidence = await result;
      assert.deepEqual({ ...evidence, duration_ms: 0 }, { exit: 0, signal: null, timed_out: false, duration_ms: 0 });
      const probe = readPs(shell);
      assert.equal(probe.state, 'dead', 'the shell was reaped before completion resolved: ' + probe.detail);
      assert.equal(kill(ready.pid, 0), true, 'completion cannot claim the orphaned worker');
      assert.equal(kill(Number(process.env.ACCEPTANCE_SENTINEL_PID), 0), true, 'independent sentinel survives');
      assert.deepEqual(signals, [], 'a reaped shell PID does not authorize any completion signal');
    } finally {
      // Release the fixture even when readiness or an assertion fails. The
      // independent Python supervisor owns final kill/wait, not execCheck.
      writeFileSync(${JSON.stringify(registry + '.complete')}, 'complete');
      if (result) await result;
      process.kill = kill;
    }
  `);
  const r = spawnExited('python3', [helper, 'supervise', registry, process.execPath, driver], { cwd: p.main, env: p.env, encoding: 'utf8', timeout: 30000 });
  // Check independent cleanup before surfacing a red regression assertion.
  assert.ok(existsSync(registry + '.reaped'), r.stderr);
  const owned = JSON.parse(readFileSync(registry + '.reaped', 'utf8'));
  assert.ok(owned.length > 0, 'supervisor recorded the owned fixture processes');
  for (const pid of owned) {
    const probe = readPs(pid);
    assert.equal(probe.state, 'dead', 'fixture PID must be reaped: ' + probe.detail);
  }
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('execCheck timeout contains a ready detached descendant and leaves an unrelated sentinel alive', (t) => {
  const p = project(t);
  const registry = join(p.base, 'detached.json');
  const helper = join(ROOT, 'tests/helpers/acceptance-processes.py');
  const driver = join(p.base, 'driver.mjs');
  writeFileSync(driver, `
    import assert from 'node:assert/strict';
    import { mock } from 'node:test';
    import { spawnSync } from 'node:child_process';
    import { readFileSync } from 'node:fs';
    import { setTimeout as sleep } from 'node:timers/promises';
    import { execCheck } from ${JSON.stringify(new URL('../ops/acceptance_evidence.mjs', import.meta.url).href)};
    import { exited, readPs } from ${JSON.stringify(new URL('./helpers/probe.mjs', import.meta.url).href)};
    let result;
    try {
      // Advance only the check's deadline, after a bounded real readiness wait.
      mock.timers.enable({ apis: ['setTimeout'] });
      result = execCheck(${JSON.stringify(`exec python3 ${JSON.stringify(helper)} check ${JSON.stringify(registry)}`)}, { cwd: ${JSON.stringify(p.main)}, timeoutMs: 1000 });
      let ready;
      const deadline = performance.now() + 5000;
      while (!ready && performance.now() < deadline) {
        try { ready = JSON.parse(readFileSync(${JSON.stringify(registry)}, 'utf8')); } catch {}
        if (!ready) await sleep(10);
      }
      assert.ok(ready, 'detached worker reported readiness');
      const parent = readPs(ready.parent, { fields: ['pgid'] });
      assert.equal(parent.state, 'alive', parent.detail);
      const parentGroup = Number(parent.rows[0].pgid);
      assert.ok(parentGroup > 0);
      assert.equal(ready.group, ready.pid);
      assert.notEqual(ready.group, parentGroup, 'worker escaped the check process group');
      mock.timers.tick(1000);
      const evidence = await result;
      assert.deepEqual({ ...evidence, duration_ms: 0 }, { exit: null, signal: 'SIGKILL', timed_out: true, duration_ms: 0 });
      assert.equal(process.kill(Number(process.env.ACCEPTANCE_SENTINEL_PID), 0), true, 'unrelated sentinel survives');
      let ended;
      const goneDeadline = performance.now() + 2000;
      while (!(ended = exited(ready.pid)) && performance.now() < goneDeadline) await sleep(10);
      if (!ended) assert.fail('owned detached descendant survived: ' + readPs(ready.pid, { fields: ['pid', 'ppid', 'pgid', 'stat'] }).detail);
    } finally {
      mock.timers.tick(1000);
      mock.timers.reset();
      if (result) await result;
    }
  `);
  const r = spawnExited('python3', [helper, 'supervise', registry, process.execPath, driver], { cwd: p.main, env: p.env, encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('execCheck preserves success output, nonzero and signal exits, missing command and launch failure evidence', (t) => {
  const p = project(t);
  const driver = join(p.base, 'results.mjs');
  writeFileSync(driver, `
    import { execCheck } from ${JSON.stringify(new URL('../ops/acceptance_evidence.mjs', import.meta.url).href)};
    const r = await execCheck(process.env.CHECK, { cwd: process.cwd(), timeoutMs: 5000 });
    console.log('RESULT ' + JSON.stringify(r));
  `);
  for (const [command, want, env] of [
    ['printf output-ok; printf error-ok >&2', { exit: 0, signal: null, timed_out: false }],
    ['exit 7', { exit: 7, signal: null, timed_out: false }],
    ['kill -TERM $$', { exit: 143, signal: 'SIGTERM', timed_out: false }],
    ['exec orbit-missing-acceptance-command', { exit: 127, signal: null, timed_out: false }],
    ['true', { exit: null, signal: null, timed_out: false }, { PATH: '' }],
  ]) {
    const r = spawnExited(process.execPath, [driver], { cwd: p.main, env: { ...p.env, ...env, CHECK: command }, encoding: 'utf8', timeout: 10000 });
    assert.equal(r.status, 0, r.stderr);
    const match = r.stdout.match(/RESULT (.+)/);
    assert.ok(match, r.stdout);
    const { duration_ms, error, ...evidence } = JSON.parse(match[1]);
    assert.deepEqual(evidence, want, command);
    assert.ok(Number.isInteger(duration_ms) && duration_ms >= 0);
    if (env) assert.match(error, /ENOENT/);
    else assert.equal(error, undefined);
    if (command.startsWith('printf')) {
      assert.ok(r.stdout.startsWith('output-ok'));
      assert.equal(r.stderr, 'error-ok');
    }
  }
});

for (const replacementBirth of ['replacement birth', 'worker birth']) test(`timeout cleanup refuses a reused descendant PID (${replacementBirth}) and unrelated rows`, () => {
  const root = { pid: 100, parent: process.pid, identity: 'root birth', state: 'S' };
  const worker = { pid: 101, parent: 100, identity: 'worker birth', state: 'S' };
  const sentinel = { pid: 102, parent: process.pid, identity: 'sentinel birth', state: 'S' };
  const rows = [root, worker, sentinel];
  const signals = [];
  terminateCheckTree(100, {
    table: () => rows.map(p => ({ ...p })),
    inspect: pid => rows.find(p => p.pid === pid),
    owner: 'owned-check',
    signal: (pid, sig) => {
      signals.push([pid, sig]);
      assert.equal(pid, 100, 'neither replacement nor unrelated sentinel can be signalled');
      root.state = sig === 'SIGSTOP' ? 'T' : 'Z';
      // Include a same-second birth collision: parent change needs the check's
      // inherited random owner, not merely lstart's second-granularity timestamp.
      worker.identity = replacementBirth;
      worker.parent = process.pid;
    },
  });
  assert.deepEqual(signals, [[100, 'SIGSTOP'], [100, 'SIGKILL']]);
});

for (const sig of ['SIGSTOP', 'SIGKILL']) for (const [code, after, fails] of [
  ['EPERM', 'absent', false],
  ['EPERM', 'zombie', false],
  ['EPERM', 'replaced', false],
  ['EPERM', 'live', true],
  ['EPERM', 'owned orphan', true],
  ['EPERM', 'uninspectable', true],
  ['ESRCH', 'absent', false],
  ['EIO', 'absent', true],
]) test(`timeout cleanup handles ${sig} ${code} when the process is ${after}`, () => {
  const root = { pid: 100, parent: process.pid, identity: 'root birth', state: 'S' };
  const worker = { pid: 101, parent: 100, identity: 'worker birth', state: 'S', owner: 'owned-check' };
  const sibling = { pid: 102, parent: 100, identity: 'sibling birth', state: 'S' };
  let rows = [root, worker, sibling], injected = false;
  const denied = Object.assign(new Error(`denied ${sig}: ${code}`), { code });
  const cleanup = () => terminateCheckTree(100, {
    table: () => rows.map(p => ({ ...p })),
    inspect: pid => {
      if (injected && after === 'uninspectable' && pid === worker.pid) throw new Error('inspection unavailable');
      return rows.find(p => p.pid === pid);
    },
    owner: 'owned-check',
    signal: (pid, signal) => {
      if (pid === worker.pid && signal === sig && !injected) {
        injected = true;
        if (after === 'absent') rows = rows.filter(p => p !== worker);
        if (after === 'zombie') worker.state = 'Z';
        if (after === 'replaced') {
          worker.identity = 'replacement birth';
          worker.parent = process.pid;
          worker.owner = 'another-check';
        }
        if (after === 'owned orphan') worker.parent = 1;
        throw denied;
      }
      assert.ok(!(pid === worker.pid && injected && after === 'replaced'), 'never signal the replacement');
      rows.find(p => p.pid === pid).state = signal === 'SIGSTOP' ? 'T' : 'Z';
    },
  });
  if (fails) assert.throws(cleanup, after === 'uninspectable'
    ? /inspection unavailable|denied/ : error => error === denied);
  else assert.doesNotThrow(cleanup);
  assert.equal(injected, true, 'race reached the signal boundary');
  assert.equal(root.state, 'Z', 'a failed signal does not skip the ancestor');
  assert.equal(sibling.state, 'Z', 'a failed signal does not skip other descendants');
});

test('timeout cleanup retains an observed grandchild when its intermediate parent exits', () => {
  const root = { pid: 100, parent: process.pid, identity: 'root birth', state: 'S' };
  const child = { pid: 101, parent: 100, identity: 'child birth', state: 'S' };
  const grandchild = { pid: 102, parent: 101, identity: 'grandchild birth', state: 'S', owner: 'owned-check' };
  let rows = [root, child, grandchild];
  terminateCheckTree(100, {
    table: () => rows.map(p => ({ ...p })),
    inspect: pid => rows.find(p => p.pid === pid),
    owner: 'owned-check',
    signal: (pid, sig) => {
      rows.find(p => p.pid === pid).state = sig === 'SIGSTOP' ? 'T' : 'Z';
      if (pid === 100 && sig === 'SIGSTOP') {
        rows = [root, grandchild];
        grandchild.parent = 1;
      }
    },
  });
  assert.equal(grandchild.state, 'Z', 'already observed ownership survives reparenting');
});

test('timeout cleanup verifies the real inherited owner after a detached grandchild is reparented', (t) => {
  const p = project(t), registry = join(p.base, 'reparented.json');
  const helper = join(ROOT, 'tests/helpers/acceptance-processes.py');
  const driver = join(p.base, 'reparented.mjs');
  writeFileSync(driver, `
    import assert from 'node:assert/strict';
    import { spawn, spawnSync } from 'node:child_process';
    import { once } from 'node:events';
    import { randomUUID } from 'node:crypto';
    import { readFileSync } from 'node:fs';
    import { setTimeout as sleep } from 'node:timers/promises';
    import { terminateCheckTree } from ${JSON.stringify(new URL('../ops/acceptance_evidence.mjs', import.meta.url).href)};
    import { exited, readPs } from ${JSON.stringify(new URL('./helpers/probe.mjs', import.meta.url).href)};
    const owner = randomUUID();
    const root = spawn('python3', [${JSON.stringify(helper)}, 'tree', ${JSON.stringify(registry)}], {
      detached: true, stdio: 'ignore', env: { ...process.env, ACCEPTANCE_CHECK_OWNER: owner }, // owned-allow: the driver runs under acceptance-processes.py supervise, whose reaper ends this tree // env-allow: this child forwards the environment the test built for it
    });
    const closed = once(root, 'close');
    try {
      let ready;
      const deadline = performance.now() + 5000;
      while (!ready && performance.now() < deadline) {
        try { ready = JSON.parse(readFileSync(${JSON.stringify(registry)}, 'utf8')); } catch {}
        if (!ready) await sleep(10);
      }
      assert.ok(ready, 'grandchild ready');
      assert.equal(ready.root, root.pid);
      terminateCheckTree(root.pid, { owner, signal(pid, sig) {
        process.kill(pid, sig);
        if (pid === root.pid && sig === 'SIGSTOP') {
          // Only the race trigger is injected: use the production census,
          // per-PID identity/environment inspection, and actual OS signals.
          process.kill(ready.parent, 'SIGKILL');
          const deadline = performance.now() + 5000;
          for (;;) {
            const probe = readPs(ready.pid, { fields: ['ppid'] });
            assert.equal(probe.state, 'alive', probe.detail);
            if (Number(probe.rows[0].ppid) !== ready.parent) break;
            assert.ok(performance.now() < deadline, 'grandchild reparented');
          }
        }
      }});
      assert.ok(exited(ready.pid), 'owned orphan survived');
      assert.equal(process.kill(Number(process.env.ACCEPTANCE_SENTINEL_PID), 0), true);
    } finally {
      root.kill('SIGKILL');
      await closed;
    }
  `);
  const r = spawnExited('python3', [helper, 'supervise', registry, process.execPath, driver], { cwd: p.main, env: p.env, encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('timeout cleanup releases stopped descendants when the full census fails', () => {
  const root = { pid: 100, parent: process.pid, identity: 'root birth', state: 'S' };
  const worker = { pid: 101, parent: 100, identity: 'worker birth', state: 'S' };
  const rows = [root, worker];
  let censusFailed = false;
  assert.throws(() => terminateCheckTree(100, {
    table: () => {
      if (censusFailed) throw new Error('census unavailable');
      return rows.map(p => ({ ...p }));
    },
    // Per-PID identity inspection remains independent of a failed full census.
    inspect: pid => rows.find(p => p.pid === pid),
    signal: (pid, sig) => {
      rows.find(p => p.pid === pid).state = sig === 'SIGSTOP' ? 'T' : 'Z';
      if (pid === 101 && sig === 'SIGSTOP') censusFailed = true;
    },
  }), /census unavailable/);
  assert.deepEqual(rows.map(p => p.state), ['Z', 'Z']);
});

for (const boundary of ['inspect', 'signal']) test(`timeout cleanup preserves ${boundary} permission failures as errors`, () => {
  const root = { pid: 100, parent: process.pid, identity: 'root birth', state: 'S' };
  const denied = Object.assign(new Error(`${boundary} denied`), { code: 'EPERM' });
  assert.throws(() => terminateCheckTree(root.pid, {
    table: () => [{ ...root }],
    inspect: () => { if (boundary === 'inspect') throw denied; return { ...root }; },
    signal: () => { throw denied; },
  }), error => error === denied, 'permission failure is not evidence that the process ended');
});

test('the independent fixture reaper cleans its descendants after a failed driver assertion', (t) => {
  const p = project(t), registry = join(p.base, 'failed-driver.json');
  const helper = join(ROOT, 'tests/helpers/acceptance-processes.py');
  const driver = join(p.base, 'failed-driver.mjs');
  writeFileSync(driver, `
    import assert from 'node:assert/strict';
    import { spawn } from 'node:child_process';
    import { readFileSync } from 'node:fs';
    import { setTimeout as sleep } from 'node:timers/promises';
    spawn('python3', [${JSON.stringify(helper)}, 'check', ${JSON.stringify(registry)}], { detached: true, stdio: 'ignore' }).unref(); // owned-allow: the driver runs under acceptance-processes.py supervise, whose reaper ends this tree
    let ready;
    const deadline = performance.now() + 5000;
    while (!ready && performance.now() < deadline) {
      try { ready = JSON.parse(readFileSync(${JSON.stringify(registry)}, 'utf8')); } catch {}
      if (!ready) await sleep(10);
    }
    assert.ok(ready, 'worker ready before deliberate failure');
    assert.fail('deliberate fixture assertion');
  `);
  const r = spawnExited('python3', [helper, 'supervise', registry, process.execPath, driver], { cwd: p.main, env: p.env, encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /deliberate fixture assertion/);
  assert.ok(existsSync(registry + '.reaped'), r.stderr);
  for (const pid of JSON.parse(readFileSync(registry + '.reaped', 'utf8'))) {
    const probe = readPs(pid);
    assert.equal(probe.state, 'dead', 'fixture PID must be reaped: ' + probe.detail);
  }
});

test('a closed task\'s checks run in the checkout at the revision checked out, and the record binds each result to it', (t) => {
  const p = project(t);
  const base = p.rev();
  const id = p.close([
    { command: 'test -f backlog/README.md', covers: 'docs-updated' },
    { command: 'exit 3', expected: 3 },
    { text: 'a judgement with no command' },
  ]);
  const head = p.rev();
  const { r, report, record, warnings } = p.audit(base, head);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(report.schema, 'acceptance-evidence/1');
  assert.deepEqual(report.requested, { base, head });
  assert.equal(report.tested_rev, head);
  assert.equal(report.tested_rev_is_head, true);
  assert.equal(report.checkout_clean, true);
  assert.equal(report.suite, null);
  assert.equal(report.timeout_s, 120);
  assert.equal(report.records.length, 1);
  assert.equal(record.task, id);
  assert.equal(record.file, `backlog/archive/${id.toLowerCase()}.md`);
  assert.equal(record.tested_rev, head);
  assert.equal(record.base_rev, base);
  assert.deepEqual(record.requested, { base, head });
  assert.deepEqual(record.runner, { by: 'recheck', os: process.platform, node: process.version });
  assert.equal(record.disposition, 'accepted');
  const [ac1, ac2, ac3] = record.criteria;
  assert.deepEqual({ ...ac1, duration_ms: 0 }, { id: 'AC1', covers: 'docs-updated', command: 'test -f backlog/README.md', expected_exit: 0, timeout_s: 120, exit: 0, timed_out: false, duration_ms: 0, outcome: 'pass' });
  assert.ok(Number.isInteger(ac1.duration_ms) && ac1.duration_ms >= 0);
  assert.equal(ac2.outcome, 'pass');
  assert.equal(ac2.exit, 3);
  assert.equal(ac2.expected_exit, 3, 'the criterion\'s own expected exit decides');
  assert.deepEqual(ac3, { id: 'AC3', covers: 'behaviour-test', command: null, expected_exit: null, exit: null, timed_out: false, duration_ms: 0, outcome: 'no-check', reason: 'the criterion has no check command' });
  assert.deepEqual(warnings, []);
  assert.match(r.stdout, new RegExp(`^${id}: accepted \\(3 criteria: 2 pass, 0 fail, 0 timeout, 0 covered, 0 uncovered, 1 no check\\)$`, 'm'));
  assert.match(r.stdout, /acceptance evidence: 1 closed task\(s\) audited at [0-9a-f]{40} by recheck; 0 warning\(s\)/);
  // The runner is CI only on GitHub's runner, or when the caller says so; a local re-run is a recheck.
  assert.equal(p.audit(base, head, [], { env: { GITHUB_ACTIONS: 'true' } }).record.runner.by, 'ci');
  assert.equal(p.audit(base, head, ['--by', 'ci']).record.runner.by, 'ci');
  assert.equal(p.audit(base, head, ['--by', 'agent']).r.status, 2, 'an agent cannot sign the record');
  // --out defaults to acceptance-evidence.json in the working directory.
  const d = p.run(['--base', base, '--head', head]);
  assert.equal(d.status, 0, d.stderr);
  assert.ok(existsSync(join(p.main, 'acceptance-evidence.json')));
});

test('a wrong exit is a row, a run warning and not-accepted; the command still exits 0', (t) => {
  const p = project(t);
  const base = p.rev();
  const id = p.close([{ command: 'exit 1' }, { command: 'true' }]);
  const { r, record, warnings } = p.audit(base, p.rev());
  assert.equal(r.status, 0, r.stderr);
  assert.equal(record.disposition, 'not-accepted');
  assert.equal(record.criteria[0].outcome, 'fail');
  assert.equal(record.criteria[0].exit, 1);
  assert.equal(record.criteria[1].outcome, 'pass');
  assert.deepEqual(warnings, [`${id} AC1: exit 1, expected 0 (exit 1)`]);
  assert.match(r.stdout, /1 pass, 1 fail/);
});

async function assertGrandchildExited(marker) {
  await waitForExit(marker, { tries: 30, intervalMs: 100, what: 'grandchild' });
}

test('grandchild exit probe tolerates non-UTF-8 argv and waits for a real survivor', async t => {
  const f = pgrepFixture(t), marker = `grandchild-probe-${process.pid}`;
  const finished = join(f.root, 'finished');
  await markedProcess(t, marker, { finishFile: finished });
  await f.inEnv(() => assertGrandchildExited(marker));
  assert.equal(existsSync(finished), true, 'absence must follow the surviving child exiting');
});

test('grandchild exit probe preserves persistent inspection errors', async t => {
  const f = pgrepFixture(t, { error: true });
  await f.inEnv(() => assert.rejects(assertGrandchildExited('missing'), /Cannot get process list/));
});

test('a check past the timeout is killed with its whole process group and recorded as timed out', async (t) => {
  const p = project(t);
  const base = p.rev();
  const marker = `orbit-acceptance-${process.pid}-${Date.now()}`;
  // sh backgrounds a grandchild that would outlive sh alone; the audit kills the group.
  const id = p.close([{ command: `${JSON.stringify(process.execPath)} -e "setTimeout(() => {}, 30000)" ${marker} & wait` }]);
  const { r, record, warnings } = p.audit(base, p.rev(), ['--timeout', '1']);
  assert.equal(r.status, 0, r.stderr);
  const [ac] = record.criteria;
  assert.equal(ac.outcome, 'timeout');
  assert.equal(ac.timed_out, true);
  assert.equal(ac.exit, null);
  assert.ok(ac.duration_ms >= 900, String(ac.duration_ms));
  assert.equal(record.disposition, 'not-accepted');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], new RegExp(`^${id} AC1: timed out after 1 s `));
  await assertGrandchildExited(marker);
});

test('the full-suite command and its env -u forms are never run: they are covered by the suite job as a dependency on its aggregate', (t) => {
  const p = project(t);
  const base = p.rev();
  p.close([
    { command: 'touch suite-ran', covers: 'suite-green' },
    { command: 'env -u NO_COLOR touch suite-ran' },
    { command: 'env -u NO_COLOR -u CHAIN_PROVIDER touch suite-ran' },
    { command: 'npm test' },
  ]);
  const head = p.rev();
  const { r, report, record, warnings } = p.audit(base, head, SUITE);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(p.main, 'suite-ran')), false, 'the suite command was not executed');
  assert.deepEqual(report.suite, { command: 'touch suite-ran', job: 'test', shard: '1/2', aggregate: 'ci-ok', rev: head });
  const dependency = (env) => ({ job: 'test', shard: '1/2', aggregate: 'ci-ok', rev: head, env, proof: 'dependency' });
  assert.equal(record.criteria[0].outcome, 'covered');
  assert.equal(record.criteria[0].exit, null);
  assert.deepEqual(record.criteria[0].covered_by, dependency({}));
  assert.deepEqual(record.criteria[1].covered_by, dependency({ NO_COLOR: null }));
  assert.deepEqual(record.criteria[2].covered_by, dependency({ NO_COLOR: null, CHAIN_PROVIDER: null }));
  assert.equal(record.criteria[3].outcome, 'fail', 'with another suite command, a literal npm test is an ordinary check (and there is no package.json here)');
  assert.equal(record.disposition, 'not-accepted', 'the disposition reports executed results only');
  assert.deepEqual(warnings.map((w) => w.split(':')[0]), [`${record.task} AC4`]);
  // The literal default: `npm test` is the full-suite command unless the caller names another.
  p.close([{ command: 'npm test' }, { command: 'env -u NO_COLOR npm test' }]);
  const literal = p.audit(head, p.rev(), ['--suite-job', 'test', '--suite-aggregate', 'ci-ok']);
  assert.equal(literal.r.status, 0, literal.r.stderr);
  assert.equal(literal.report.suite.command, DEFAULT_SUITE_COMMAND);
  assert.deepEqual(literal.record.criteria.map((c) => c.outcome), ['covered', 'covered']);
  assert.equal(literal.record.criteria[0].covered_by.shard, null, 'no shard: the job ran the whole suite');
  assert.equal(literal.record.disposition, 'accepted');
  assert.deepEqual(literal.warnings, []);
});

test('a mismatched environment, absent suite evidence, another revision or an unaggregated shard leave the criterion uncovered and the task not-accepted', (t) => {
  const p = project(t);
  const base = p.rev();
  const id = p.close([{ command: 'env -u NO_COLOR touch suite-ran' }, { command: 'touch suite-ran' }]);
  const head = p.rev();
  const uncovered = (args, opts, pattern, index = 0) => {
    const { r, record, warnings } = p.audit(base, head, args, opts);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(existsSync(join(p.main, 'suite-ran')), false, 'never executed');
    const c = record.criteria[index];
    assert.equal(c.outcome, 'uncovered');
    assert.equal(c.covered_by, undefined);
    assert.match(c.reason, pattern);
    assert.equal(record.disposition, 'not-accepted');
    assert.ok(warnings.some((w) => w.startsWith(`${id} AC${index + 1}: uncovered full-suite criterion: `) && pattern.test(w)), warnings.join('\n'));
    return record;
  };
  const mismatch = uncovered(SUITE, { env: { NO_COLOR: '1' } }, /environment mismatch: NO_COLOR set in the suite job; the criterion requires it unset/);
  assert.equal(mismatch.criteria[1].outcome, 'covered', 'a criterion that names no variable is compatible with any environment');
  const absent = uncovered(['--suite-command', 'touch suite-ran'], {}, /no full-suite evidence was supplied/);
  assert.equal(absent.criteria[1].outcome, 'uncovered');
  uncovered(['--suite-command', 'touch suite-ran', '--suite-job', 'test', '--suite-aggregate', 'ci-ok', '--suite-rev', base], {}, new RegExp(`full-suite evidence is for ${base}; the checkout is ${head}`), 1);
  uncovered(['--suite-command', 'touch suite-ran', '--suite-job', 'test', '--suite-shard', '1/2'], {}, /shard 1\/2 of the suite without a named aggregate/, 1);
  // A completed shard index is still only a dependency: nothing in the record claims the aggregate passed.
  const second = p.audit(base, head, ['--suite-command', 'touch suite-ran', '--suite-job', 'test', '--suite-shard', '2/2', '--suite-aggregate', 'ci-ok']);
  assert.equal(second.record.criteria[1].covered_by.shard, '2/2');
  assert.equal(second.record.criteria[1].covered_by.proof, 'dependency');
  assert.doesNotMatch(JSON.stringify(second.report), /"(passed|proved|green)"/);
  for (const bad of [['--suite-shard', '1/2'], ['--suite-aggregate', 'ci-ok'], ['--suite-job', 'test', '--suite-shard', '0/2'], ['--suite-job', 'test', '--suite-shard', '3'], ['--suite-command', ' ']]) {
    assert.equal(p.audit(base, head, bad).r.status, 2, bad.join(' '));
  }
});

test('near-matches of the full suite are neither covered nor executed, while a quoted mention is an ordinary check that runs', (t) => {
  const p = project(t);
  const base = p.rev();
  const id = p.nextId();
  p.close([
    { command: 'touch suite-ran && true' },
    { command: 'NO_COLOR=1 touch suite-ran' },
    { command: 'touch suite-ran -- --test-concurrency=4' },
    { command: 'touch suite-ran | cat' },
    { command: 'timeout 600 touch suite-ran' },
    { command: '(touch suite-ran)' },
    { command: 'touch suite-ran-x' },
    { command: `grep -c 'touch suite-ran' backlog/archive/${id.toLowerCase()}.md` },
  ], { id });
  const { r, record, warnings } = p.audit(base, p.rev(), SUITE);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(p.main, 'suite-ran')), false, 'no near-match started the suite');
  assert.deepEqual(record.criteria.map((c) => c.outcome), ['uncovered', 'uncovered', 'uncovered', 'uncovered', 'uncovered', 'uncovered', 'pass', 'pass']);
  assert.ok(existsSync(join(p.main, 'suite-ran-x')), 'a different command ran');
  assert.equal(record.criteria[7].exit, 0, 'the quoted mention ran as a grep');
  for (const c of record.criteria.slice(0, 6)) assert.match(c.reason, /^not the documented full-suite grammar: /);
  assert.equal(record.disposition, 'not-accepted');
  assert.equal(warnings.length, 6);
  assert.ok(warnings.every((w) => w.startsWith(`${id} AC`) && w.includes('uncovered full-suite criterion')));
});

test('the full-suite grammar: exactly the suite command with env -u NAME prefixes; every other form that runs the suite is unrecognised, and nothing else is a mention', () => {
  const covered = (c, unset = []) => assert.deepEqual(classifyFullSuite(c), { recognised: true, unset }, c);
  const uncovered = (c, why) => { const r = classifyFullSuite(c); assert.equal(r?.recognised, false, c); assert.match(r.reason, why, c); };
  const ordinary = (c) => assert.equal(classifyFullSuite(c), null, c);
  covered('npm test');
  covered('npm  test');
  covered('npm\ttest');
  covered('env -u NO_COLOR npm test', ['NO_COLOR']);
  covered('env -u NO_COLOR -u CHAIN_PROVIDER npm test', ['NO_COLOR', 'CHAIN_PROVIDER']);
  uncovered('env -u NO_COLOR -u CHAIN_PROVIDER -u CHAIN_SESSION_ID -u CHAIN_SESSION_FILE npm test -- --test-concurrency=4', /extra arguments/);
  uncovered('NO_COLOR=1 npm test', /NAME=value prefix/);
  uncovered('CHAIN_PROVIDER=codex npm test', /NAME=value prefix/);
  uncovered('env -u CHAIN_PROVIDER NO_COLOR=1 npm test', /env options other than -u NAME/);
  uncovered('env -i npm test', /env options other than -u NAME/);
  uncovered('env -u 1BAD npm test', /env options other than -u NAME/);
  uncovered('env npm test', /env without -u NAME/);
  uncovered('npm test && shellcheck -S warning chain/launch-agent.sh', /extra steps/);
  uncovered('zsh -n ops/agents.zsh && npm test', /extra steps/);
  uncovered('grep -q /unblock plugin/.claude-plugin/plugin.json && grep -q /unblock README.md && npm test', /extra steps/);
  uncovered('npm test && CHAIN_PROVIDER=codex npm test', /extra steps/);
  uncovered('NO_COLOR=1 npm test && env -u NO_COLOR npm test', /extra steps/);
  uncovered('npm test && CHAIN_RUNS_DIR=$(mktemp -d) npm test', /command substitution/);
  uncovered('npm test; true', /extra steps/);
  uncovered('npm test\ntrue', /extra steps/);
  uncovered('npm test | cat', /pipeline/);
  uncovered('npm test > /dev/null', /redirection/);
  uncovered('npm test >/dev/null 2>&1', /redirection/);
  uncovered('npm test &', /background job/);
  uncovered('(npm test)', /subshell/);
  uncovered('echo $(npm test)', /command substitution/);
  uncovered('echo `npm test`', /command substitution/);
  uncovered('timeout 600 npm test', /behind another command/);
  uncovered('nice npm test', /behind another command/);
  uncovered("'npm' test", /quoted words/);
  uncovered('npm "test"', /quoted words/);
  uncovered('env -u NO_COLOR \\\n npm test', /line continuation/);
  ordinary('npmx test');
  ordinary('npm testing');
  ordinary('npm');
  ordinary('node --test tests/ci-workflow.test.mjs');
  ordinary("grep -q 'npm test' docs/BATCH.md");
  ordinary('grep -q "npm test" docs/BATCH.md');
  ordinary("grep -q 'Acceptance evidence' docs/BATCH.md && grep -q 'acceptance-evidence' .github/workflows/test.yml");
  ordinary("sh -c 'npm test'");
  ordinary('env -u npm test');
  ordinary("npm test 'unbalanced");
  ordinary('npm test (');
  assert.equal(tokenize("a 'b"), null);
  assert.equal(tokenize('a $(b'), null);
  assert.deepEqual(tokenize('a "b c" d\\ e | f && g; h'), { commands: [['a', 'b c', 'd e'], ['f'], ['g'], ['h']], features: new Set(['quoting', 'pipeline', 'list']) });
  // Another project's suite command works the same way.
  assert.deepEqual(classifyFullSuite('env -u CI make check', 'make check'), { recognised: true, unset: ['CI'] });
  assert.equal(classifyFullSuite('npm test', 'make check'), null);
});

test('coverage names the suite job as a dependency only when revision, aggregate and environment match', () => {
  const rev = 'a'.repeat(40);
  const suite = { job: 'test', shard: '1/2', aggregate: 'ci-ok', rev };
  assert.deepEqual(coverage({ unset: ['NO_COLOR'] }, suite, {}, rev), { covered_by: { job: 'test', shard: '1/2', aggregate: 'ci-ok', rev, env: { NO_COLOR: null }, proof: 'dependency' } });
  assert.match(coverage({ unset: [] }, null, {}, rev).reason, /no full-suite evidence/);
  assert.match(coverage({ unset: [] }, { ...suite, rev: 'b'.repeat(40) }, {}, rev).reason, /evidence is for b{40}; the checkout is a{40}/);
  assert.match(coverage({ unset: [] }, { ...suite, aggregate: undefined }, {}, rev).reason, /without a named aggregate/);
  assert.match(coverage({ unset: ['NO_COLOR', 'CHAIN_PROVIDER'] }, suite, { NO_COLOR: '', CHAIN_PROVIDER: 'codex' }, rev).reason, /NO_COLOR, CHAIN_PROVIDER set in the suite job; the criterion requires them unset/);
  assert.equal(coverage({ unset: ['NO_COLOR'] }, suite, { OTHER: '1' }, rev).covered_by.env.NO_COLOR, null);
});

test('a change that closes no task writes an empty audit; open, dropped and merely edited tasks are not audited; a move into the archive is a close', (t) => {
  const p = project(t);
  const base = p.rev();
  writeFileSync(join(p.main, 'backlog', 'README.md'), 'edited\n');
  const open = p.nextId();
  writeFileSync(join(p.main, 'backlog', `${open.toLowerCase()}.md`), taskFile(open, [{ command: 'exit 1' }], 'TODO'));
  p.git('add', '-A'); p.git('commit', '-q', '-m', 'edit and open');
  const none = p.audit(base, p.rev());
  assert.equal(none.r.status, 0, none.r.stderr);
  assert.deepEqual(none.report.records, []);
  assert.equal(none.report.tested_rev, p.rev());
  assert.match(none.r.stdout, /0 closed task\(s\)/);
  const dropped = p.close([{ command: 'exit 1' }], { status: 'DROPPED' });
  assert.deepEqual(p.audit(base, p.rev()).report.records, [], `${dropped} is not DONE`);
  // The open task moves into the archive and closes: git reports a rename, the audit reads an addition.
  const before = p.rev();
  renameSync(join(p.main, 'backlog', `${open.toLowerCase()}.md`), join(p.main, 'backlog', 'archive', `${open.toLowerCase()}.md`));
  writeFileSync(join(p.main, 'backlog', 'archive', `${open.toLowerCase()}.md`), taskFile(open, [{ command: 'exit 1' }], 'DONE'));
  p.git('add', '-A'); p.git('commit', '-q', '-m', `close ${open}`);
  assert.match(p.git('diff', '--name-status', before, 'HEAD'), /^R\d+\tbacklog\/t-/m, 'git itself sees a rename');
  const moved = p.audit(before, p.rev());
  assert.deepEqual(moved.report.records.map((x) => [x.task, x.disposition]), [[open, 'not-accepted']]);
  // A closed task edited after its close is not re-audited by a change that only touches it.
  const edited = p.rev();
  writeFileSync(join(p.main, 'backlog', 'archive', `${open.toLowerCase()}.md`), taskFile(open, [{ command: 'true' }], 'DONE'));
  p.git('add', '-A'); p.git('commit', '-q', '-m', 'edit the closed task');
  assert.deepEqual(p.audit(edited, p.rev()).report.records, []);
});

test('on a pull request merge ref the tested revision is the merge commit, recorded apart from the requested head and base', (t) => {
  const p = project(t);
  const base = p.rev();
  p.git('switch', '-q', '-c', 'topic');
  const id = p.close([{ command: 'true' }, { command: 'touch suite-ran' }]);
  const head = p.rev();
  p.git('switch', '-q', 'main');
  writeFileSync(join(p.main, 'moved.txt'), 'the base moved\n');
  p.git('add', '-A'); p.git('commit', '-q', '-m', 'base moved');
  const movedBase = p.rev();
  p.git('merge', '-q', '--no-ff', 'topic', '-m', 'merge topic');   // what refs/pull/<n>/merge holds
  const merge = p.rev();
  const { r, report, record } = p.audit(base, head, SUITE);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(report.tested_rev, merge);
  assert.equal(report.tested_rev_is_head, false);
  assert.deepEqual(report.requested, { base, head });
  assert.equal(record.task, id);
  assert.equal(record.tested_rev, merge);
  assert.equal(record.base_rev, base);
  assert.equal(record.criteria[1].covered_by.rev, merge, 'the suite evidence is for the tree the suite ran on');
  assert.equal(record.disposition, 'accepted');
  // A push to main: the merge commit's first parent and the commit.
  const push = p.audit(movedBase, merge, SUITE);
  assert.equal(push.record.task, id);
  assert.equal(push.report.tested_rev_is_head, true);
  assert.equal(push.record.base_rev, movedBase);
  // Checked out at the head itself, the two coincide.
  p.git('checkout', '-q', head);
  const detached = p.audit(base, head, SUITE);
  assert.equal(detached.report.tested_rev, head);
  assert.equal(detached.report.tested_rev_is_head, true);
  // A dirty checkout is recorded as such.
  writeFileSync(join(p.main, 'backlog', 'README.md'), 'dirty\n');
  assert.equal(p.audit(base, head).report.checkout_clean, false);
});

test('the audit\'s own failures exit 2: a missing CLI, an unreadable task, a bad argument or an unknown revision', (t) => {
  const p = project(t);
  const base = p.rev();
  p.close([{ command: 'true' }]);
  const head = p.rev();
  const fails = (args, pattern, opts) => {
    const { r, report } = p.audit(base, head, args, opts);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stderr, pattern);
    assert.equal(report, null, 'no record is written');
  };
  fails(['--timeout', '0'], /--timeout must be a positive number/);
  fails(['--timeout', 'soon'], /--timeout must be a positive number/);
  fails(['--unknown'], /Unknown option/);
  const bad = p.run(['--head', head]);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /usage:/);
  assert.equal(p.audit('0'.repeat(40), head).r.status, 2);
  assert.match(p.audit('0'.repeat(40), head).r.stderr, /git rev-parse/);
  // A task file the change touched whose front matter has no status: the audit cannot tell whether it closed.
  writeFileSync(join(p.main, 'backlog', 'archive', 't-000000000bad.md'), 'no front matter\n');
  p.git('add', '-A'); p.git('commit', '-q', '-m', 'garbage');
  const unreadable = p.audit(base, p.rev());
  assert.equal(unreadable.r.status, 2);
  assert.match(unreadable.r.stderr, /backlog\/archive\/t-000000000bad\.md at [0-9a-f]{12}: no status in its front matter/);
  // The config names a CLI that does not exist.
  const file = join(p.main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.backlog.cli = 'bin/missing';
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  p.git('add', '-A'); p.git('commit', '-q', '-m', 'lose the cli');
  fails([], /bin\/missing/);
});
