// The machine hygiene step (BF-MVSY10WTO40E, AC5; lib/hygiene.mjs): orbit adopt, adopt --all, update and install.sh
// keep Time Machine and Spotlight out of each adopted project's worktree folders and wt clean's trash, turn off
// automatic git maintenance in its main checkout, then print the checklist of what Orbit cannot do. hygieneStep runs
// here with a temporary HOME, a fixture project and an injected runner: tmutil is a stand-in that keeps its
// exclusions in memory (and can be made to fail); git runs for real against the fixture, and every call is recorded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checklist, hygieneStep } from '../lib/hygiene.mjs';
import { report } from '../lib/adopt.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

function fixture(t, { tmutilFails = false } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'machine-hygiene-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), main = join(base, 'demo');
  mkdirSync(home); mkdirSync(main);
  const env = { ...withoutOrbitEnv(), HOME: home, ORBIT_WATCHMAN: join(base, 'absent-watchman'), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n');
  const git = (...a) => { const r = spawnExited('git', ['-C', main, ...a], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  writeFileSync(join(main, '.gitignore'), '.orbit/\n.claude/worktrees/\n');
  adoptFixture(main, { backlog: false, chain: false });
  git('init', '-q', '-b', 'staging'); // hermetic-allow: this test exercises hygieneStep's git maintenance config itself and asserts the keys are unset first
  git('add', '.gitignore'); git('commit', '-q', '-m', 'fixture');
  const calls = [], excluded = new Set();
  const run = (cmd, args, opts) => {
    calls.push([cmd, ...args]);
    if (cmd === 'tmutil') {
      if (args[0] === 'isexcluded') return { code: 0, stdout: `[${excluded.has(args[1]) ? 'Excluded' : 'Included'}]  ${args[1]}\n`, stderr: '' };
      if (tmutilFails) return { code: 22, stdout: '', stderr: `${args[1]}: Error (100002) while attempting to change exclusion setting.\n` };
      excluded.add(args[1]);
      return { code: 0, stdout: '', stderr: '' };
    }
    const r = spawnExited(cmd, args, { env: opts.env, encoding: 'utf8' });
    return { code: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  };
  const folders = [`${main}-wt`, join(main, '.claude', 'worktrees'), join(home, '.cache', 'wt-trash')];
  const step = (opts = {}) => hygieneStep({ mains: [main], env, home, run, platform: 'darwin', ...opts });
  const config = (key) => spawnSync('git', ['-C', main, 'config', '--get', key], { env, encoding: 'utf8' }).stdout.trim();
  return { base, home, main, env, calls, excluded, folders, step, config, git };
}

const tilde = (fx, p) => p.replace(`${fx.home}/`, '~/');
const lines = (steps) => steps.map((s) => [s.status, s.step, s.detail]);

// The checklist the step prints, verbatim, for the fixture's three folders.
const CHECKLIST = (fx) => [
  'what Orbit cannot do or check for you:',
  `      1. System Settings > Spotlight > Search Privacy: add ${fx.folders.map((f) => tilde(fx, f)).join(', ')} (Spotlight may ignore their .metadata_never_index)`,
  '      2. If orbit load check warns fseventsd-wedged, reboot: sudo killall fseventsd and sudo launchctl kickstart -k system/com.apple.fseventsd both fail under System Integrity Protection',
].join('\n');

test('hygiene on macOS: excludes the worktree folders and the trash, turns git maintenance off, prints the checklist; a second run is all ok', (t) => {
  const fx = fixture(t);
  const [wt, claude, trash] = fx.folders.map((f) => tilde(fx, f));
  const first = fx.step();
  assert.deepEqual(lines(first), [
    ['set', 'hygiene', `${wt}: excluded from Time Machine (tmutil addexclusion)`],
    ['set', 'hygiene', `${wt}: wrote .metadata_never_index (Spotlight, best effort)`],
    ['set', 'hygiene', `${claude}: excluded from Time Machine (tmutil addexclusion)`],
    ['set', 'hygiene', `${claude}: wrote .metadata_never_index (Spotlight, best effort)`],
    ['set', 'hygiene', `${trash}: excluded from Time Machine (tmutil addexclusion)`],
    ['set', 'hygiene', `${trash}: wrote .metadata_never_index (Spotlight, best effort)`],
    ['set', 'hygiene', `${fx.main}: git maintenance.auto is false now (git config maintenance.auto false)`],
    ['set', 'hygiene', `${fx.main}: git gc.auto is 0 now (git config gc.auto 0)`],
    ['note', 'checklist', CHECKLIST(fx)],
  ]);
  assert.equal(checklist(fx.folders, fx.home), CHECKLIST(fx));
  assert.equal(report(first).code, 0, 'set lines and the checklist leave the exit code 0');
  for (const f of fx.folders) assert.ok(existsSync(join(f, '.metadata_never_index')) && fx.excluded.has(f), f);
  assert.deepEqual([fx.config('maintenance.auto'), fx.config('gc.auto')], ['false', '0']);
  assert.deepEqual(fx.calls.filter((c) => c[0] === 'tmutil' && c[1] === 'addexclusion').map((c) => c[2]), fx.folders);
  assert.equal(spawnSync('git', ['-C', fx.main, 'status', '--porcelain'], { env: fx.env, encoding: 'utf8' }).stdout, '', 'the marker in .claude/worktrees is one git ignores');

  fx.calls.length = 0;
  const again = fx.step();
  assert.deepEqual(again.filter((s) => s.step === 'hygiene').map((s) => s.status), Array(8).fill('ok'), JSON.stringify(again, null, 2));
  assert.deepEqual(lines(again).slice(0, 2), [
    ['ok', 'hygiene', `${wt}: excluded from Time Machine`],
    ['ok', 'hygiene', `${wt}: .metadata_never_index present (Spotlight, best effort)`],
  ]);
  assert.deepEqual(lines(again).at(-2), ['ok', 'hygiene', `${fx.main}: git gc.auto is 0`]);
  assert.deepEqual(again.at(-1), { status: 'note', step: 'checklist', detail: CHECKLIST(fx) });
  assert.equal(report(again).code, 0);
  assert.ok(!fx.calls.some((c) => c[1] === 'addexclusion' || (c[0] === 'git' && c.length === 6)), 'a second run writes nothing');
});

test('hygiene --check says what it would do and writes nothing; --no-hygiene is one line and runs nothing', (t) => {
  const fx = fixture(t);
  const check = fx.step({ check: true });
  const statuses = check.filter((s) => s.step === 'hygiene').map((s) => s.status);
  assert.deepEqual(statuses, Array(8).fill('would'), JSON.stringify(check, null, 2));
  assert.equal(check[0].detail, `${tilde(fx, fx.folders[0])}: make the folder and exclude it from Time Machine (tmutil addexclusion)`);
  assert.equal(check.at(-1).detail, CHECKLIST(fx), 'the checklist is printed under --check too');
  assert.equal(report(check).code, 2);
  for (const f of fx.folders) assert.ok(!existsSync(f), `${f} not made`);
  assert.deepEqual([fx.config('maintenance.auto'), fx.config('gc.auto')], ['', '']);
  assert.ok(!fx.calls.some((c) => c[1] === 'addexclusion'));

  fx.calls.length = 0;
  const skipped = fx.step({ skip: true });
  assert.deepEqual(lines(skipped), [['ok', 'hygiene', 'skipped (--no-hygiene): no Time Machine or Spotlight exclusions, no git maintenance change']]);
  assert.deepEqual(fx.calls, [], 'nothing runs');
  assert.equal(report(skipped).code, 0);
});

test('hygiene on Linux: no tmutil or Spotlight marker ("not macOS"), the git config still changes, no checklist', (t) => {
  const fx = fixture(t);
  const steps = fx.step({ platform: 'linux' });
  const [wt] = fx.folders.map((f) => tilde(fx, f));
  assert.deepEqual(lines(steps).slice(0, 2), [
    ['ok', 'hygiene', `${wt}: Time Machine exclusion: not macOS`],
    ['ok', 'hygiene', `${wt}: Spotlight .metadata_never_index: not macOS`],
  ]);
  assert.equal(steps.filter((s) => /not macOS$/.test(s.detail)).length, 6);
  assert.deepEqual(steps.filter((s) => s.status === 'set').map((s) => s.detail), [
    `${fx.main}: git maintenance.auto is false now (git config maintenance.auto false)`,
    `${fx.main}: git gc.auto is 0 now (git config gc.auto 0)`,
  ]);
  assert.ok(!steps.some((s) => s.step === 'checklist'));
  assert.ok(!fx.calls.some((c) => c[0] === 'tmutil'));
  for (const f of fx.folders) assert.ok(!existsSync(f), `${f}: nothing made off macOS`);
  assert.deepEqual([fx.config('maintenance.auto'), fx.config('gc.auto')], ['false', '0']);
});

test('hygiene: a failing tmutil is a FAIL line naming the folder, never a thrown error, and the other actions still run', (t) => {
  const fx = fixture(t, { tmutilFails: true });
  const steps = fx.step();
  const fails = steps.filter((s) => s.status === 'FAIL');
  assert.deepEqual(fails.map((s) => s.detail), fx.folders.map((f) =>
    `${tilde(fx, f)}: tmutil addexclusion failed: ${f}: Error (100002) while attempting to change exclusion setting.`));
  assert.equal(steps.filter((s) => /wrote \.metadata_never_index/.test(s.detail)).length, 3, 'the markers are still written');
  assert.deepEqual([fx.config('maintenance.auto'), fx.config('gc.auto')], ['false', '0'], 'and the git config still changes');
  assert.equal(report(steps).code, 1);
});

test('hygiene: a folder inside a checkout that does not ignore it gets no marker, so git sees nothing new', (t) => {
  const fx = fixture(t);
  writeFileSync(join(fx.main, '.gitignore'), '.orbit/\n');   // .claude/worktrees is not ignored here
  const steps = fx.step();
  const claude = tilde(fx, fx.folders[1]);
  assert.ok(steps.some((s) => s.status === 'ok' && s.detail === `${claude}: no .metadata_never_index: git would see it there (Spotlight, best effort; the checklist covers the folder)`), JSON.stringify(steps, null, 2));
  assert.ok(!existsSync(join(fx.folders[1], '.metadata_never_index')));
  assert.ok(fx.excluded.has(fx.folders[1]), 'Time Machine still excludes it');
});

function watchmanFixture(t) {
  const fx = fixture(t);
  const log = join(fx.base, 'watchman-calls');
  fx.env.ORBIT_WATCHMAN = join(fx.base, 'watchman');
  writeFileSync(fx.env.ORBIT_WATCHMAN, `#!${process.execPath}\nrequire('fs').appendFileSync(${JSON.stringify(log)}, process.argv.slice(2).join(' ') + '\\n');\n`);
  chmodSync(fx.env.ORBIT_WATCHMAN, 0o755);
  const worktree = (folder) => fx.git('worktree', 'add', '--detach', join(folder, 'unit'));
  const notes = (opts = {}) => {
    const result = report(fx.step({ platform: 'linux', ...opts }));
    assert.equal(result.code, opts.check ? 2 : 0, result.text);
    return result.text.split('\n').filter((line) => /watchman:/.test(line));
  };
  return { ...fx, log, worktree, notes };
}

test('hygiene: an unignored worktree folder inside the main checkout gets one watchman note', (t) => {
  const fx = watchmanFixture(t);
  fx.worktree(fx.folders[1]);
  const custom = join(fx.main, 'local-trees');
  adoptFixture(fx.main, { backlog: false, chain: false, extra: { paths: { worktrees: custom } } });
  fx.worktree(custom);
  for (const config of [null, { ignore_dirs: ['other', '.claude/worktrees-other'] }]) {
    if (config) writeFileSync(join(fx.main, '.watchmanconfig'), JSON.stringify(config));
    const notes = fx.notes();
    assert.equal(notes.length, 1);
    for (const folder of [fx.folders[1], custom]) assert.ok(notes[0].includes(folder));
    assert.match(notes[0], /note\s+hygiene/);
    assert.match(notes[0], /ignore_dirs/);
    assert.match(notes[0], /test clients with watchman off/);
    assert.match(notes[0], /nested worktree can see no files/);
    assert.ok(notes[0].includes(`watchman watch-del ${JSON.stringify(fx.main)}`));
    assert.match(notes[0], /re-add the watch.*only when a watch starts/);
  }
});

test('hygiene: no watchman note when ignored, empty, outside the checkout or watchman absent', (t) => {
  const fx = watchmanFixture(t);
  fx.worktree(fx.folders[0]); // default sibling is outside, even with a real worktree
  assert.deepEqual(fx.notes(), []); // missing nested folder
  mkdirSync(fx.folders[1], { recursive: true });
  assert.deepEqual(fx.notes(), []); // empty
  writeFileSync(join(fx.folders[1], '.metadata_never_index'), '');
  mkdirSync(join(fx.folders[1], 'ordinary'));
  mkdirSync(join(fx.folders[1], 'ordinary', '.git')); // a git directory is not a linked worktree
  assert.deepEqual(fx.notes(), []);
  fx.worktree(fx.folders[1]);
  for (const ignored of ['.claude/worktrees', '.claude', './.claude/worktrees/']) {
    writeFileSync(join(fx.main, '.watchmanconfig'), JSON.stringify({ ignore_dirs: [ignored] }));
    assert.deepEqual(fx.notes(), []);
  }
  rmSync(join(fx.main, '.watchmanconfig'));
  fx.env.ORBIT_WATCHMAN = join(fx.base, 'absent');
  assert.deepEqual(fx.notes(), []);
});

test('hygiene: malformed or unreadable watchman config is advisory and never throws', (t) => {
  const fx = watchmanFixture(t);
  fx.worktree(fx.folders[1]);
  const path = join(fx.main, '.watchmanconfig');
  for (const text of ['{broken', 'null', '{"ignore_dirs":".claude"}', '{"ignore_dirs":[7]}']) {
    writeFileSync(path, text);
    const notes = fx.notes();
    assert.equal(notes.length, 1);
    assert.match(notes[0], /cannot read or malformed \.watchmanconfig/);
  }
  rmSync(path);
  mkdirSync(path); // deterministic read failure, including when tests run as root
  assert.match(fx.notes()[0], /cannot read or malformed \.watchmanconfig/);
});

test('hygiene: the watchman check writes no .watchmanconfig and runs no watchman command', (t) => {
  const fx = watchmanFixture(t);
  fx.worktree(fx.folders[1]);
  for (const check of [true, false]) {
    assert.equal(fx.notes({ check }).length, 1);
    assert.ok(!existsSync(join(fx.main, '.watchmanconfig')));
    assert.ok(!existsSync(fx.log), 'watchman executable was never invoked');
  }
  fx.env.PATH = `${fx.base}:${fx.env.PATH}`;
  fx.env.ORBIT_WATCHMAN = 'watchman';
  assert.equal(fx.notes().length, 1, 'finds a command on PATH without invoking it');
  assert.ok(!existsSync(fx.log));
  assert.deepEqual(fx.notes({ skip: true }), []);
});
