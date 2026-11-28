// `orbit test affected` selects this file for changes under backlog.dir (ops/test_affected.mjs).
// Shape lint reads this checkout; opt-in check execution uses isolated scratch projects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { readPidFile } from './helpers/pid-file.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { exited, readPs } from './helpers/probe.mjs';
import { spawnExited, exited as childExited } from './helpers/child-status.mjs';

const ROOT = resolve(import.meta.dirname, '..');

test("Orbit's backlog is well formed", () => {
  // The CLI's real path, so its run-as-main check holds where ops/ is a link (the test of this file's selection).
  const cli = realpathSync(join(ROOT, 'ops', 'backlog_cli.mjs'));
  const l = childExited(spawnSync(process.execPath, [cli, 'lint'], { cwd: ROOT, env: withoutOrbitEnv(), encoding: 'utf8' }));
  assert.equal(l.status, 0, l.stdout + l.stderr);
});

function project(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-lint-checks-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  mkdirSync(home);
  // Nested Node test commands must execute normally rather than inherit the outer test runner's context.
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_') && k !== 'NODE_TEST_CONTEXT')),
    HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  const git = spawnExited('git', ['init', '-q', root], { env, encoding: 'utf8' }); hermeticGit(root);
  assert.equal(git.status, 0, git.stderr);
  mkdirSync(join(root, 'bin'));
  writeFileSync(join(root, 'bin/backlog'), '#!/bin/sh\n');
  adoptFixture(root, { chain: false, adapter: false, extra: { commands: {},
    backlog: { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' } } });
  const task = (id, checks, { status = 'TODO', kind = 'feature', created } = {}) => {
    const dir = join(root, 'backlog', ['DONE', 'WONTFIX'].includes(status) ? 'archive' : '');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${id.toLowerCase()}.md`);
    writeFileSync(file, `---\n${JSON.stringify({ id, title: 'Fixture task', status, kind, created,
      acceptance_criteria: [
        ...(kind === 'docs'
          ? [{ id: 'AC1', text: 'Docs', covers: 'docs-accurate', check: { command: 'exit 1' } }]
          : [
            { id: 'AC1', text: 'Behaviour', covers: 'behaviour-test', check: { command: 'exit 1' } },
            { id: 'AC2', text: 'Docs', covers: 'docs-updated', check: { command: 'exit 1' } },
          ]),
        { id: 'AC3', text: 'Suite', covers: 'suite-green', check: { command: 'npm test' } },
        ...checks,
      ] })}\n---\nFixture summary.\n`);
    return file;
  };
  const argv = args => [realpathSync(join(ROOT, 'ops/backlog_cli.mjs')), 'lint', ...args];
  const cli = (args, nodeArgs = []) => spawnExited(process.execPath, [...nodeArgs, ...argv(args)], { cwd: root, env, encoding: 'utf8', timeout: 30_000 });
  const start = args => spawn(process.execPath, argv(args), { cwd: root, env, stdio: 'ignore' });
  return { root, env, task, cli, start };
}

const check = (id, command, expected_exit = 0) => ({ id, text: `Criterion ${id}`, check: { command, expected_exit } });

test('lint refuses an open feature task created on or after the spec rollout date with no spec block', async t => {
  for (const created of ['2026-11-27', '2026-11-28']) await t.test(created, t => {
    const p = project(t);
    const configFile = join(p.root, '.orbit/config.json');
    const config = JSON.parse(readFileSync(configFile, 'utf8'));
    config.backlog.requireSpec = true;
    writeFileSync(configFile, JSON.stringify(config));
    p.task('T-000000000001', [], { created });
    const result = p.cli([]);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout, /backlog\/t-000000000001\.md: spec_missing/);
  });
});

for (const [name, overrides] of [
  ['lint accepts the same feature task created before the spec rollout date', { created: '2026-11-26' }],
  ['lint accepts the same feature task once DONE', { status: 'DONE' }],
  ['lint accepts a docs task with no spec block', { kind: 'docs' }],
  ['lint accepts a legacy feature task without a created date', { created: undefined }],
]) test(name, t => {
  const p = project(t);
  const configFile = join(p.root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.backlog.requireSpec = true;
  writeFileSync(configFile, JSON.stringify(config));
  p.task('T-000000000001', [], { created: '2026-11-27', ...overrides });
  const result = p.cli([]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

for (const requireSpec of [false, undefined]) test(`lint accepts every missing-spec case with requireSpec ${requireSpec === false ? 'false' : 'unset'}`, t => {
  const p = project(t);
  const configFile = join(p.root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.backlog.requireSpec = requireSpec;
  writeFileSync(configFile, JSON.stringify(config));
  for (const [i, overrides] of [
    { created: '2026-11-27' }, { created: '2026-11-26' },
    { created: '2026-11-27', status: 'DONE' }, { created: '2026-11-27', kind: 'docs' },
  ].entries()) p.task(`T-00000000000${i}`, [], overrides);
  const result = p.cli([]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('lint rejects an expected_exit that is not an integer from 0 to 255', async t => {
  for (const [value, valid] of [
    ['zero', false], [-1, false], [1.5, false], [256, false],
    [null, false], [true, false],
    [0, true], [1, true], [255, true], [undefined, true],
  ]) {
    await t.test(value === undefined ? 'absent' : JSON.stringify(value), t => {
      const p = project(t);
      const criterion = check('EXIT', 'exit 0', value);
      if (value === undefined) delete criterion.check.expected_exit;
      p.task('T-000000000001', [criterion]);
      const result = p.cli(['--json']);
      assert.equal(result.status, valid ? 0 : 1, result.stdout + result.stderr);
      const lint = JSON.parse(result.stdout);
      if (valid) assert.deepEqual(lint, { ok: true, data: [] });
      else {
        assert.equal(lint.ok, false);
        assert.equal(lint.errors.length, 1, result.stdout);
        assert.match(lint.errors[0], /backlog\/t-000000000001\.md:/);
        assert.match(lint.errors[0], /EXIT.*expected_exit.*integer from 0 to 255/);
      }
    });
  }
});

test('lint rejects invalid expected_exit in archived tasks', t => {
  const p = project(t);
  p.task('T-000000000001', [check('EXIT', 'exit 0', 256)], { status: 'DONE' });
  const result = p.cli([]);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /backlog\/archive\/t-000000000001\.md:.*EXIT.*expected_exit/);
});

test('lint still accepts drafts with no criteria', t => {
  const p = project(t);
  const file = p.task('T-000000000001', []);
  writeFileSync(file, '---\nid: T-000000000001\ntitle: Draft\nstatus: TODO\nacceptance_criteria: []\n---\n');
  const result = p.cli(['--json']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { ok: true, data: [] });
});

test('run-checks does not call a missing node test operand already passing', t => {
  const p = project(t);
  mkdirSync(join(p.root, 'tests'));
  writeFileSync(join(p.root, 'tests/a.test.mjs'), "import { test } from 'node:test'; test('a', () => {});\n");
  p.task('T-000000000001', [check('MISSING', 'node --test tests/a.test.mjs tests/missing.test.mjs')]);
  const result = p.cli(['--run-checks', '--strict', '--json']);
  const warnings = JSON.parse(result.stdout);
  assert.ok(!warnings.data.includes('check already passes: T-000000000001 MISSING'), result.stdout);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(warnings, { ok: true, data: [] });
});

test('run-checks does not call wholly missing or quoted node test operands already passing', t => {
  const p = project(t);
  mkdirSync(join(p.root, 'tests'));
  writeFileSync(join(p.root, 'tests/a test.mjs'), "import { test } from 'node:test'; test('a', () => {});\n");
  p.task('T-000000000001', [
    check('MISSING', 'node --test tests/missing.test.mjs'),
    check('QUOTED', 'node --test "tests/a test.mjs" "tests/missing file.mjs"'),
    check('NONZERO', 'node --test tests/missing.test.mjs', 1),
  ]);
  const result = p.cli(['--run-checks', '--strict', '--json']);
  assert.deepEqual(JSON.parse(result.stdout), { ok: true, data: [] });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('run-checks preserves real node test exits with quoted paths, matching globs and option values', t => {
  const p = project(t);
  mkdirSync(join(p.root, 'tests'));
  const passing = "import { test } from 'node:test'; test('a', () => {});\n";
  writeFileSync(join(p.root, 'tests/a.test.mjs'), passing);
  writeFileSync(join(p.root, 'tests/a test.mjs'), passing);
  writeFileSync(join(p.root, 'tests/fail.mjs'), "import { test } from 'node:test'; test('fails', () => { throw Error('fixture'); });\n");
  p.task('T-000000000001', [
    check('PLAIN', 'node --test tests/a.test.mjs'),
    check('QUOTED', 'node --test "tests/a test.mjs"'),
    check('GLOB', 'node --test tests/*.test.mjs'),
    check('NODEGLOB', "node --test 'tests/a*.mjs'"),
    check('OPTIONS', "node --test --test-name-pattern '^a$|not a path' --test-skip-pattern 'never a path' --test-reporter spec --test-reporter-destination stdout tests/*.mjs"),
    check('EQUALS', 'node --test --test-name-pattern=a --test-reporter=spec "tests/a test.mjs"'),
    check('FAIL', 'node --test tests/fail.mjs'),
    check('EXPECTEDFAIL', 'node --test tests/fail.mjs', 1),
  ]);
  const result = p.cli(['--run-checks', '--strict', '--json']);
  assert.deepEqual(JSON.parse(result.stdout), { ok: false, data: [
    'check already passes: T-000000000001 PLAIN',
    'check already passes: T-000000000001 QUOTED',
    'check already passes: T-000000000001 GLOB',
    'check already passes: T-000000000001 NODEGLOB',
    'check already passes: T-000000000001 OPTIONS',
    'check already passes: T-000000000001 EQUALS',
    'check already passes: T-000000000001 EXPECTEDFAIL',
  ] });
  assert.equal(result.status, 1, result.stdout + result.stderr);
});

test('plain lint accepts a TODO check naming a test file the task will create', t => {
  const p = project(t);
  p.task('T-000000000001', [check('FUTURE', 'node --test tests/not-created-yet.test.mjs')]);
  const result = p.cli(['--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { ok: true, data: [] });
  assert.equal(existsSync(join(p.root, 'tests/not-created-yet.test.mjs')), false);
});

test('plain lint preserves its output and never executes criterion checks', t => {
  const p = project(t);
  const file = p.task('T-000000000001', [check('PASS', 'touch executed')]);
  const before = readFileSync(file, 'utf8');
  const result = p.cli([]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'ok: 1 task file(s) under backlog\n');
  assert.equal(existsSync(join(p.root, 'executed')), false);
  assert.equal(readFileSync(file, 'utf8'), before);
  assert.deepEqual(JSON.parse(p.cli(['--json']).stdout), { ok: true, data: [] });
});

test('run-checks warns for expected exits, skips failing checks, and strict rejects only warnings', t => {
  const p = project(t);
  const file = p.task('T-000000000001', [check('PASS', 'test -f present && printf ran > executed'),
    check('FAIL', 'exit 1'), check('NONZERO', 'exit 7', 7)]);
  writeFileSync(join(p.root, 'present'), 'fixture');
  const before = readFileSync(file, 'utf8');
  for (const [args, status] of [[['--run-checks'], 0], [['--run-checks', '--strict'], 1]]) {
    const result = p.cli(args);
    assert.equal(result.status, status, result.stdout + result.stderr);
    assert.match(result.stdout, /^check already passes: T-000000000001 PASS$/m);
    assert.match(result.stdout, /^check already passes: T-000000000001 NONZERO$/m);
    assert.doesNotMatch(result.stdout, /check already passes: .*FAIL/);
    assert.equal(readFileSync(join(p.root, 'executed'), 'utf8'), 'ran');
  }
  assert.equal(readFileSync(file, 'utf8'), before);
});

test('run-checks shell launch failure produces no passing or timeout warning', t => {
  const p = project(t);
  p.task('T-000000000001', [check('LAUNCH', 'touch executed')]);
  const preload = join(p.root, 'launch-failure.mjs');
  writeFileSync(preload, `
    import cp from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    import { writeFileSync } from 'node:fs';
    const spawn = cp.spawn;
    cp.spawn = (file, args, options) => {
      if (file === '/bin/sh') {
        writeFileSync('launch-attempted', 'yes');
        // Let the OS produce a real spawn ENOENT, without removing /bin/sh.
        options = { ...options, cwd: ${JSON.stringify(join(p.root, 'missing-directory'))} };
      }
      return spawn(file, args, options);
    };
    syncBuiltinESMExports();
    process.kill = () => { throw new Error('launch failure has no owned PID to signal'); };
  `);
  const r = p.cli(['--run-checks', '--strict', '--json'], ['--import', preload]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { ok: true, data: [] });
  assert.equal(existsSync(join(p.root, 'launch-attempted')), true);
  assert.equal(existsSync(join(p.root, 'executed')), false);
});

test('run-checks never broadcasts to a completed shell\'s potentially reused process group', t => {
  const p = project(t);
  p.task('T-000000000001', [check('PASS', 'true'), check('NONZERO', 'exit 7', 7)]);
  const preload = join(p.root, 'no-group-signals.mjs');
  writeFileSync(preload, `
    const kill = process.kill;
    process.kill = (pid, signal) => {
      if (pid <= 0) throw new Error('unverified process group broadcast');
      return kill(pid, signal);
    };
  `);
  const r = p.cli(['--run-checks', '--json'], ['--import', preload]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { ok: true, data: [
    'check already passes: T-000000000001 PASS',
    'check already passes: T-000000000001 NONZERO',
  ] });
});

for (const [name, code, gone] of [
  ['run-checks treats EPERM on a timed-out check as gone', 'EPERM', true],
  ['run-checks surfaces EPERM when the timed-out process is still owned and live', 'EPERM', false],
  ['run-checks surfaces other signal errors even when the timed-out process is gone', 'EIO', true],
]) test(name, t => signalRace(t, { code, gone }));

// Only the OS boundary is controlled: run-checks, its parser and independent
// identity checks all execute normally. The detached-tree integration below
// separately proves that real process ownership and teardown match this model.
function controlledCensus(p, { outcome = 'gone', code = 'EPERM', children = false } = {}) {
  const preload = join(p.root, 'signal-race.mjs');
  writeFileSync(preload, `
    import assert from 'node:assert/strict';
    import cp from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    import { appendFileSync } from 'node:fs';
    const spawn = cp.spawn, spawnSync = cp.spawnSync, kill = process.kill;
    const events = event => appendFileSync('boundary.jsonl', JSON.stringify(event) + '\\n');
    const records = new Map();
    let root, injected = false;
    cp.spawn = (file, args, options) => {
      const child = spawn(file, args, options);
      if (file === '/bin/sh' && args[1].includes('setInterval')) {
        root = child.pid;
        records.set(root, { pid: root, parent: process.pid, state: 'S', birth: 2024, owner: options.env.ACCEPTANCE_CHECK_OWNER });
        if (${children}) records.set(90000001, { pid: 90000001, parent: root, state: 'S', birth: 2024, owner: options.env.ACCEPTANCE_CHECK_OWNER });
      }
      return child;
    };
    cp.spawnSync = (file, args, options) => {
      if (file !== '/bin/ps') return spawnSync(file, args, options);
      assert.equal(options.timeout, 1000, 'production census budget stays unchanged');
      assert.ok(root, 'the timeout check was spawned before inspecting ownership');
      const census = args[0] === '-axo';
      const pid = census ? null : Number(args[2]);
      events({ kind: census ? 'census' : 'inspect', pid, injected });
      if (${JSON.stringify(outcome)} === 'unavailable' && injected) {
        return { status: null, stdout: '', stderr: '', error: new Error('spawnSync /bin/ps ETIMEDOUT') };
      }
      // Even after the check exits, the inspecting CLI remains in a real census.
      const rows = census ? [{ pid: process.pid, parent: 1, state: 'S', birth: 2024 }, ...records.values()]
        : [records.get(pid)].filter(Boolean);
      return { status: rows.length ? 0 : 1, stderr: '', stdout: rows.map(p =>
        p.pid + ' ' + p.parent + ' ' + p.state + ' 501 Mon Jan 1 00:00:00 ' + p.birth +
        (census ? '' : ' node ACCEPTANCE_CHECK_OWNER=' + p.owner)).join('\\n') };
    };
    process.kill = (pid, signal) => {
      assert.ok(records.has(pid), 'only a verified fixture identity may be signalled');
      events({ kind: 'signal', pid, signal });
      if (!${children} && signal === 'SIGSTOP' && !injected) {
        assert.equal(pid, root, 'exercise the individually owned timeout path');
        injected = true;
        if (['gone', 'replaced'].includes(${JSON.stringify(outcome)})) {
          // Reap the real direct child independently of the controlled evidence.
          kill(root, 'SIGKILL');
          if (${JSON.stringify(outcome)} === 'gone') records.delete(root);
          else records.get(root).birth = 2025;
        }
        throw Object.assign(new Error('injected signal ${code}'), { code: '${code}' });
      }
      assert.ok(!injected || ${JSON.stringify(outcome)} !== 'replaced', 'never signal the replacement identity');
      if (signal === 'SIGSTOP') records.get(pid).state = 'T';
      else if (signal === 'SIGKILL') {
        records.delete(pid);
        if (pid === root) return kill(pid, signal);
      } else assert.fail('unexpected signal ' + signal);
      return true;
    };
    syncBuiltinESMExports();
  `);
  return preload;
}

function signalRace(t, { code = 'EPERM', gone = true, outcome = gone ? 'gone' : 'live', delayed = false } = {}) {
  const p = project(t);
  const timeout = check('TIMEOUT', 'exec node -e "setInterval(() => {}, 1000)"');
  timeout.check.timeout_s = 1;
  p.task('T-000000000001', [timeout, check('NEXT', 'touch next')]);
  const delay = join(p.root, 'host-census-delay.mjs');
  writeFileSync(delay, `
    import cp from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    const spawnSync = cp.spawnSync;
    // The result a host census returns after exhausting its one-second budget.
    // Controlled evidence must not delegate back to this failing host boundary.
    cp.spawnSync = (file, args, options) => file === '/bin/ps'
      ? { status: null, stdout: '', stderr: '', error: new Error('spawnSync /bin/ps ETIMEDOUT') }
      : spawnSync(file, args, options);
    syncBuiltinESMExports();
  `);
  const preload = controlledCensus(p, { outcome, code });
  const r = p.cli(['--run-checks', '--json'], [...(delayed ? ['--import', delay] : []), '--import', preload]);
  const events = readFileSync(join(p.root, 'boundary.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  assert.ok(events.some(e => e.kind === 'census'), r.stdout + r.stderr);
  assert.ok(events.some(e => e.kind === 'signal' && e.signal === 'SIGSTOP'), r.stdout + r.stderr);
  assert.ok(events.some(e => e.kind === 'inspect' && e.injected), 'independent identity inspection after signal failure');
  if (code === 'EPERM' && ['gone', 'replaced'].includes(outcome)) {
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), { ok: true, data: [
      'check timed out: T-000000000001 TIMEOUT',
      'check already passes: T-000000000001 NEXT',
    ] });
    assert.equal(existsSync(join(p.root, 'next')), true);
    assert.deepEqual(events.filter(e => e.kind === 'signal').map(e => e.signal), ['SIGSTOP']);
  } else {
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, outcome === 'unavailable'
      ? /cannot inspect check processes: spawnSync \/bin\/ps ETIMEDOUT/
      : new RegExp('injected signal ' + code));
    assert.equal(existsSync(join(p.root, 'next')), false);
  }
}

test('EPERM race remains discriminating with delayed process census', async t => {
  for (const outcome of ['gone', 'replaced', 'live', 'unavailable']) {
    await t.test(outcome, t => signalRace(t, { outcome, delayed: true }));
  }
});

test('run-checks skips suite commands and suite-green criteria without executing them', t => {
  const p = project(t);
  mkdirSync(join(p.root, 'tools'));
  for (const name of ['npm', 'orbit']) writeFileSync(join(p.root, 'tools', name), '#!/bin/sh\ntouch suite-ran\n', { mode: 0o755 });
  p.task('T-000000000001', [
    check('NPM', 'PATH="$PWD/tools:$PATH" npm test'), // path-allow: sh and touch are needed if the suite-command refusal regresses; npm and orbit are stubbed
    check('NPMFLAGS', 'PATH="$PWD/tools:$PATH" npm --silent test'), // path-allow: sh and touch are needed if the suite-command refusal regresses; npm and orbit are stubbed
    check('NPMQUOTED', 'PATH="$PWD/tools:$PATH" "npm" --prefix "." "test"'), // path-allow: sh and touch are needed if the suite-command refusal regresses; npm and orbit are stubbed
    check('ORBIT', 'PATH="$PWD/tools:$PATH" orbit test'), // path-allow: sh and touch are needed if the suite-command refusal regresses; npm and orbit are stubbed
    check('COMPOUND', 'true && PATH="$PWD/tools:$PATH" npm run test -- --flag'), // path-allow: sh and touch are needed if the suite-command refusal regresses; npm and orbit are stubbed
    { ...check('TAGGED', 'touch suite-ran'), covers: ['behaviour-test', 'suite-green'] },
  ]);
  const result = p.cli(['--run-checks', '--strict']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(existsSync(join(p.root, 'suite-ran')), false);
  assert.doesNotMatch(result.stdout, /check already passes:/);
});

test('run-checks selects one task case-insensitively and excludes archived tasks', t => {
  const p = project(t);
  p.task('T-000000000001', [check('PASS', 'touch chosen')]);
  p.task('T-000000000002', [check('PASS', 'touch other')]);
  p.task('T-000000000003', [check('PASS', 'touch archived')], { status: 'DONE' });
  const selected = p.cli(['--run-checks', 't-000000000001']);
  assert.equal(selected.status, 0, selected.stderr);
  assert.match(selected.stdout, /check already passes: T-000000000001 PASS/);
  assert.doesNotMatch(selected.stdout, /T-000000000002|T-000000000003/);
  assert.equal(existsSync(join(p.root, 'chosen')), true);
  assert.equal(existsSync(join(p.root, 'other')), false);
  const all = p.cli(['--run-checks']);
  assert.equal(all.status, 0, all.stderr);
  assert.match(all.stdout, /check already passes: T-000000000002 PASS/);
  assert.equal(existsSync(join(p.root, 'archived')), false);
  const unknown = p.cli(['--run-checks', 'T-000000000099']);
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /no open task/);
});

test('run-checks executes docs checks that only mention a suite command in quoted text', t => {
  const p = project(t);
  writeFileSync(join(p.root, 'guide.md'), 'Use npm test or orbit test.\n');
  p.task('T-000000000001', [check('DOCS', "grep -q 'npm test' guide.md && grep -q 'orbit test' guide.md && touch docs-checked")]);
  const result = p.cli(['--run-checks']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /check already passes: T-000000000001 DOCS/);
  assert.equal(existsSync(join(p.root, 'docs-checked')), true);
});

test('run-checks keeps JSON machine-readable and strict preserves structural lint errors', t => {
  const p = project(t);
  p.task('T-000000000001', [check('PASS', 'printf noise')]);
  const result = p.cli(['--run-checks', '--strict', '--json']);
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { ok: false, data: ['check already passes: T-000000000001 PASS'] });
  writeFileSync(join(p.root, 'backlog/t-000000000002.md'), '---\nid: T-000000000002\nstatus: TODO\n---\n');
  const invalid = p.cli(['--run-checks', '--strict']);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stdout, /title: required/);
});

test('run-checks times out a command and its children, then continues with the next check', t => {
  const p = project(t);
  const timeout = check('TIMEOUT', 'exec node -e "setInterval(() => {}, 1000)"');
  timeout.check.timeout_s = 1;
  p.task('T-000000000001', [timeout, check('NEXT', 'touch next')]);
  const preload = controlledCensus(p, { children: true });
  const result = p.cli(['--run-checks'], ['--import', preload]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /check timed out: T-000000000001 TIMEOUT/);
  assert.doesNotMatch(result.stdout, /check already passes: .*TIMEOUT/);
  assert.equal(existsSync(join(p.root, 'next')), true);
  const signals = readFileSync(join(p.root, 'boundary.jsonl'), 'utf8').trim().split('\n')
    .map(line => JSON.parse(line)).filter(e => e.kind === 'signal');
  const root = signals[0].pid;
  assert.deepEqual(signals.map(({ pid, signal }) => [pid, signal]), [
    [root, 'SIGSTOP'], [90000001, 'SIGSTOP'], [90000001, 'SIGKILL'], [root, 'SIGKILL'],
  ], 'stop ancestors before children; kill children before ancestors');
});

for (const censusFailure of [false, true]) test(censusFailure
  ? 'run-checks reaps its direct child and surfaces an initial containment census failure'
  : 'run-checks timeout contains ready detached descendants and preserves an unrelated sentinel', t => {
  const p = project(t);
  const registry = join(p.root, 'detached.json');
  // R16 runs a copy of this test with ops/ linked to the implementation checkout.
  const helper = resolve(realpathSync(join(ROOT, 'ops')), '../tests/helpers/acceptance-processes.py');
  const driver = join(p.root, 'timeout-driver.mjs');
  const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
  p.task('T-000000000001', [
    check('TIMEOUT', `exec python3 ${quote(helper)} tree ${quote(registry)}`),
    check('NEXT', 'touch next'),
  ]);
  writeFileSync(driver, `
    import assert from 'node:assert/strict';
    import { mock } from 'node:test';
    import cp from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    import { readFileSync } from 'node:fs';
    import { setTimeout as sleepTimer } from 'node:timers/promises';
    import { exited, readPs } from ${JSON.stringify(new URL('./helpers/probe.mjs', import.meta.url).href)};
    const sleep = sleepTimer; // Keep real readiness waits across syncBuiltinESMExports.
    process.argv = [process.execPath, ${JSON.stringify(realpathSync(join(ROOT, 'ops/backlog_cli.mjs')))}, 'lint', '--run-checks'];
    let lint;
    try {
      mock.timers.enable({ apis: ['setTimeout'] });
      lint = import(${JSON.stringify(new URL('../ops/backlog_cli.mjs', import.meta.url).href)});
      let ready;
      const deadline = performance.now() + 5000;
      while (!ready && performance.now() < deadline) {
        try { ready = JSON.parse(readFileSync(${JSON.stringify(registry)}, 'utf8')); } catch {}
        if (!ready) await sleep(10);
      }
      assert.ok(ready, 'detached worker reported readiness');
      const group = pid => { const r = readPs(pid, { fields: ['pgid'] }); assert.equal(r.state, 'alive', r.detail); return Number(r.rows[0].pgid); };
      assert.equal(ready.group, ready.pid);
      assert.ok(group(ready.root) > 0);
      assert.notEqual(ready.group, group(ready.root), 'worker escaped the criterion shell group');
      assert.notEqual(ready.group, group(ready.parent), 'worker also escaped its immediate parent group');
      // Fire the production lint deadline only after the real tree is ready.
      if (${censusFailure}) {
        const realSpawnSync = cp.spawnSync;
        cp.spawnSync = (file, args, options) => file === '/bin/ps' && args[0] === '-axo'
          ? { status: 1, stdout: '', stderr: 'fixture census unavailable' }
          : realSpawnSync(file, args, options);
        syncBuiltinESMExports();
        assert.throws(() => mock.timers.tick(10000), /cannot inspect check processes: fixture census unavailable/);
      } else mock.timers.tick(10000);
      assert.equal(process.kill(Number(process.env.ACCEPTANCE_SENTINEL_PID), 0), true, 'unrelated sentinel survives');
      // Failed inspection cannot establish descendant ownership. The retained
      // ChildProcess handle still owns the direct child, and the error surfaces.
      for (const pid of ${censusFailure} ? [ready.root] : [ready.pid, ready.parent, ready.root]) {
        let ended;
        const goneDeadline = performance.now() + 2000;
        while (!(ended = exited(pid)) && performance.now() < goneDeadline) await sleep(10);
        if (!ended) assert.fail('owned detached descendant survived: ' + readPs(pid, { fields: ['pid', 'ppid', 'pgid', 'stat'] }).detail);
      }
      await lint;
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    } finally {
      mock.timers.tick(10000);
      mock.timers.reset();
      if (lint && !${censusFailure}) await lint;
    }
    // A failed driver must not wait for the very child that exposed the leak.
    // The independent Python supervisor owns cleanup on this red path.
    if (process.exitCode) process.exit(process.exitCode);
  `);
  const r = spawnExited('python3', [helper, 'supervise', registry, process.execPath, driver], {
    cwd: p.root, env: p.env, encoding: 'utf8', timeout: 30000,
  });
  // The supervisor is outside lint's tree. Verify its finally cleanup even
  // before asserting driver success, so the unfixed parent cannot leak children.
  assert.ok(existsSync(registry + '.reaped'), r.stdout + r.stderr);
  const reaped = JSON.parse(readFileSync(registry + '.reaped', 'utf8'));
  assert.equal(reaped.length, 3);
  for (const pid of reaped) {
    const probe = readPs(pid);
    assert.equal(probe.state, 'dead', 'fixture PID must be reaped: ' + probe.detail);
  }
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /check timed out: T-000000000001 TIMEOUT/);
  assert.doesNotMatch(r.stdout, /check already passes: .*TIMEOUT/);
  assert.match(r.stdout, /check already passes: T-000000000001 NEXT/);
  assert.equal(existsSync(join(p.root, 'next')), true);
});

test('interrupted run-checks stops its active check processes', async t => {
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) await t.test(signal, async t => {
    const p = project(t);
    // The worker publishes its pid by rename, so the teardown never reads a prefix of it as another process's pid.
    writeFileSync(join(p.root, 'worker.cjs'), "const fs = require('node:fs'); fs.writeFileSync('worker.pid.next', String(process.pid)); fs.renameSync('worker.pid.next', 'worker.pid'); fs.writeFileSync('activity', 'x'); setInterval(() => fs.appendFileSync('activity', 'x'), 20);\n");
    p.task('T-000000000001', [check('ACTIVE', 'node worker.cjs; true')]);
    const child = p.start(['--run-checks']);
    t.after(() => {
      child.kill('SIGKILL');
      const pid = readPidFile(join(p.root, 'worker.pid'));
      if (pid !== null) {
        try { process.kill(pid, 'SIGKILL'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
      }
    });
    const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
    const deadline = Date.now() + 5000;
    while (!existsSync(join(p.root, 'activity')) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(existsSync(join(p.root, 'activity')), true, 'check process started');
    child.kill(signal);
    assert.deepEqual(await exited, { code, signal: null });
    const before = readFileSync(join(p.root, 'activity'), 'utf8');
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.equal(readFileSync(join(p.root, 'activity'), 'utf8'), before, 'interrupted check must stop');
  });
});


test('an interrupted run-checks exits by its signal when the process census fails', { timeout: 30_000 }, async t => {
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) await t.test(signal, async t => {
    const p = project(t);
    const preload = join(p.root, 'census-timeout.mjs');
    writeFileSync(preload, `
      import assert from 'node:assert/strict';
      import cp from 'node:child_process';
      import { syncBuiltinESMExports } from 'node:module';
      const spawnSync = cp.spawnSync;
      cp.spawnSync = (file, args, options) => {
        if (file !== '/bin/ps') return spawnSync(file, args, options);
        assert.equal(options.timeout, 1000, 'production census budget stays unchanged');
        return { status: null, stdout: '', stderr: '',
          error: Object.assign(new Error('spawnSync /bin/ps ETIMEDOUT'), { code: 'ETIMEDOUT' }) };
      };
      // Failed inspection supplies no authority to signal a PID or a group.
      // ChildProcess.kill retains its independent direct-child handle.
      process.kill = () => { throw new Error('must not signal an uninspected process'); };
      syncBuiltinESMExports();
    `);
    writeFileSync(join(p.root, 'worker.cjs'), "const fs = require('node:fs'); fs.writeFileSync('worker.pid.next', String(process.pid)); fs.renameSync('worker.pid.next', 'worker.pid'); setInterval(() => {}, 1000);\n");
    const active = check('ACTIVE', 'exec node worker.cjs');
    active.check.timeout_s = 60;
    p.task('T-000000000001', [active]);
    const child = spawn(process.execPath, ['--import', preload,
      realpathSync(join(ROOT, 'ops/backlog_cli.mjs')), 'lint', '--run-checks'],
    { cwd: p.root, env: p.env, stdio: ['ignore', 'ignore', 'pipe'], timeout: 10_000, killSignal: 'SIGKILL' });
    let stderr = '';
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    const closed = new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
    t.after(() => {
      child.kill('SIGKILL');
      const pid = readPidFile(join(p.root, 'worker.pid'));
      if (pid !== null) {
        try { process.kill(pid, 'SIGKILL'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
      }
    });
    const deadline = Date.now() + 5000;
    while (readPidFile(join(p.root, 'worker.pid')) === null && Date.now() < deadline)
      await new Promise(resolve => setTimeout(resolve, 20));
    const pid = readPidFile(join(p.root, 'worker.pid'));
    assert.notEqual(pid, null, 'direct child check reported readiness');
    child.kill(signal);
    const result = await closed;
    const goneDeadline = Date.now() + 2000;
    while (!exited(pid) && Date.now() < goneDeadline) await new Promise(resolve => setTimeout(resolve, 20));
    assert.ok(exited(pid), 'direct child must end even when process inspection fails');
    assert.match(stderr, /cannot inspect check processes: spawnSync \/bin\/ps ETIMEDOUT/);
    assert.deepEqual(result, { code, signal: null }, stderr);
    assert.doesNotMatch(stderr, /at (?:checkProcesses|terminateCheckTree)/, 'cleanup failure is reported without an uncaught error');
  });
});

// Install probe policy data only in the CLI child; the real scanner and command remain unchanged.
function scanProject(t, generalityScan = true) {
  const p = project(t);
  const configPath = join(p.root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  config.backlog.generalityScan = generalityScan;
  writeFileSync(configPath, JSON.stringify(config));
  const probe = [[8, createHash('sha256').update('zzprobez').digest('hex')]];
  const preload = join(p.root, 'probe-policy.mjs');
  const scanner = new URL('../plugin/lib/generality.mjs', pathToFileURL(realpathSync(join(ROOT, 'ops/backlog_cli.mjs')))).href;
  writeFileSync(preload, `import { DENYLIST } from ${JSON.stringify(scanner)};
DENYLIST.splice(0, DENYLIST.length, ...${JSON.stringify(probe)});
`);
  const git = (...args) => {
    const result = spawnExited('git', args, { cwd: p.root, env: p.env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return result.stdout.trim();
  };
  const commit = () => {
    git('add', '-A');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Fixture');
  };
  const base = () => { commit(); git('update-ref', 'refs/remotes/origin/staging', 'HEAD'); };
  const task = (id = 'T-000000000001', text = 'zzprobez', options) => {
    const file = p.task(id, [], options);
    const content = readFileSync(file, 'utf8');
    writeFileSync(file, content + text + '\n');
    return { file, line: content.split('\n').length };
  };
  const cli = args => p.cli(args, ['--import', preload]);
  return { ...p, git, commit, base, task, cli };
}

function scanErrors(p, expected, forbidden = []) {
  const json = p.cli(['--json']);
  const text = p.cli([]);
  for (const result of [json, text]) {
    assert.equal(result.status, expected.length ? 1 : 0, result.stdout + result.stderr);
    for (const word of forbidden) assert.ok(!(result.stdout + result.stderr).includes(word), 'diagnostics must not echo a match');
  }
  assert.deepEqual(JSON.parse(json.stdout), expected.length ? { ok: false, errors: expected } : { ok: true, data: [] });
  if (expected.length) assert.equal(text.stdout.trim(), expected.join('\n'));
}

for (const state of ['untracked', 'staged', 'committed']) {
  test(`backlog.generalityScan reports a ${state} new task without echoing its denylisted name`, t => {
    const p = scanProject(t);
    p.base();
    const { line } = p.task();
    if (state === 'staged') p.git('add', 'backlog');
    if (state === 'committed') p.commit();
    scanErrors(p, [`backlog/t-000000000001.md:${line}: a denylisted name`], ['zzprobez']);
  });
}

for (const value of [false, undefined]) {
  test(`backlog.generalityScan ${value === false ? 'false' : 'absent'} preserves existing lint`, t => {
    // Remove the default argument explicitly for the absent-key case.
    const p = scanProject(t, false);
    if (value === undefined) {
      const path = join(p.root, '.orbit/config.json');
      const config = JSON.parse(readFileSync(path, 'utf8'));
      delete config.backlog.generalityScan;
      writeFileSync(path, JSON.stringify(config));
    }
    p.base();
    p.task();
    scanErrors(p, [], ['zzprobez']);
  });
}

test('backlog.generalityScan skips tasks unchanged against the configured remote base', t => {
  const p = scanProject(t);
  p.task();
  p.base();
  scanErrors(p, [], ['zzprobez']);
});

for (const staged of [false, true]) {
  test(`backlog.generalityScan reports ${staged ? 'staged' : 'unstaged'} changes to existing tasks`, t => {
    const p = scanProject(t);
    p.task('T-000000000001', 'Clean summary');
    p.base();
    const { line } = p.task();
    if (staged) p.git('add', 'backlog');
    scanErrors(p, [`backlog/t-000000000001.md:${line}: a denylisted name`], ['zzprobez']);
  });
}

test('backlog.generalityScan reports home folders and secrets with their source lines and kinds', t => {
  const p = scanProject(t);
  p.base();
  const home = `/${'Users'}/fixture-person/project`;
  const secret = `sbp_${'0123456789abcdef'.repeat(2)}01234567`;
  const { line } = p.task('T-000000000001', `${home}\n${secret}`);
  scanErrors(p, [
    `backlog/t-000000000001.md:${line}: a home folder that names someone`,
    `backlog/t-000000000001.md:${line + 1}: a Supabase access token`,
  ], [home, secret]);
});

test('backlog.generalityScan scans every task when origin/base is unreadable', t => {
  const p = scanProject(t);
  const live = p.task();
  const archived = p.task('T-000000000002', 'zzprobez', { status: 'DONE' });
  p.commit();
  scanErrors(p, [
    `backlog/t-000000000001.md:${live.line}: a denylisted name`,
    `backlog/archive/t-000000000002.md:${archived.line}: a denylisted name`,
  ], ['zzprobez']);
});

for (const toArchive of [true, false]) {
  test(`backlog.generalityScan scans unchanged content moved ${toArchive ? 'into' : 'out of'} an archive folder`, t => {
    const p = scanProject(t);
    const task = p.task('T-000000000001', 'zzprobez', { status: 'DONE' });
    const live = join(p.root, 'backlog/t-000000000001.md');
    const folder = join(p.root, 'backlog/archive/completed work');
    mkdirSync(folder, { recursive: true });
    const archived = join(folder, 't-000000000001.md');
    renameSync(task.file, toArchive ? live : archived);
    p.base();
    renameSync(toArchive ? live : archived, toArchive ? archived : live);
    p.git('add', '-A');
    scanErrors(p, [`backlog/${toArchive ? 'archive/completed work/' : ''}t-000000000001.md:${task.line}: a denylisted name`], ['zzprobez']);
  });
}

test('backlog.generalityScan reads the running checkout config instead of the main checkout', t => {
  const p = scanProject(t, false);
  const task = p.task();
  p.base();
  const worktree = join(p.root, 'linked-checkout');
  p.git('worktree', 'add', '-q', '-b', 'lint-feature', worktree);
  const configPath = join(worktree, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  config.backlog.generalityScan = true;
  writeFileSync(configPath, JSON.stringify(config));
  const file = join(worktree, 'backlog/t-000000000001.md');
  writeFileSync(file, readFileSync(file, 'utf8') + 'Changed summary.\n');
  const result = spawnExited(process.execPath, ['--import', join(p.root, 'probe-policy.mjs'),
    realpathSync(join(ROOT, 'ops/backlog_cli.mjs')), 'lint', '--json'],
  { cwd: worktree, env: p.env, encoding: 'utf8' });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { ok: false,
    errors: [`backlog/t-000000000001.md:${task.line}: a denylisted name`] });
});
