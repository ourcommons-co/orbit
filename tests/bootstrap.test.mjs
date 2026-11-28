// Process boundaries are fake Homebrew/curl/install.sh and a Git wrapper over scratch repositories.
// No fixture inherits the operator's environment, reads their HOME, or reaches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = join(import.meta.dirname, '..');
const BOOTSTRAP = join(ROOT, 'bootstrap.sh');
const realGit = execFileSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
const write = (file, text, mode = 0o644) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text, { mode });
};
const script = (file, text) => write(file, `#!/bin/sh\nset -eu\n${text}\n`, 0o755);

function fixture(t, { brew = true, node = true, existing = false } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-bootstrap-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const f = { base, home: join(base, 'home'), bin: join(base, 'bin'), source: join(base, 'source'), dest: join(base, 'home', 'orbit'), prefix: join(base, 'brew'), remote: join(base, 'remote.git') };
  for (const dir of [f.home, f.bin, f.source, join(f.prefix, 'bin')]) mkdirSync(dir, { recursive: true });
  // A closed PATH lets missing Node/Brew cases stay missing even on a developer's Mac or Linux CI.
  for (const cmd of ['bash', 'dirname', 'mkdir', 'cp', 'ln', 'cat']) {
    const path = execFileSync('/bin/sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' }).trim();
    symlinkSync(path, join(f.bin, cmd));
  }
  f.env = withoutOrbitEnv({
    HOME: f.home, PATH: f.bin, TMPDIR: base, LC_ALL: 'C',
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0',
    GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
    STUB_REAL_GIT: realGit, STUB_NODE: process.execPath, STUB_BIN: f.bin, STUB_PREFIX: f.prefix,
    STUB_BREW: join(base, 'brew-source'),
  });
  Object.assign(f.env, { ORBIT_BREW_PREFIX: f.prefix, ORBIT_BOOTSTRAP_REPO: f.remote });
  f.git = (cwd, ...args) => execFileSync(realGit, args, { cwd, env: f.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  script(join(f.bin, 'uname'), 'case "${1:-}" in -m) echo arm64 ;; *) echo "${STUB_OS:-Darwin}" ;; esac');
  script(join(f.bin, 'git'), `
[ "\${GIT_OPTIONAL_LOCKS:-}" = 0 ] || { echo 'optional Git locks were not disabled' >&2; exit 90; }
case " $* " in
  *" clone "*|*" fetch "*) [ "\${STUB_NETWORK_FAIL:-0}" = 0 ] || { echo 'fixture access denied' >&2; exit 91; } ;;
esac
exec "$STUB_REAL_GIT" "$@"`);
  script(f.env.STUB_BREW, `
case "$*" in
  shellenv) printf 'export PATH="%s/bin:%s"\\n' "$STUB_PREFIX" "$PATH" ;;
  'install node')
    [ "\${STUB_NODE_FAIL:-0}" = 0 ] || exit 92
    ln -sf "$STUB_NODE" "$STUB_PREFIX/bin/node"
    cp "$STUB_BIN/npm-source" "$STUB_PREFIX/bin/npm" ;;
  *) echo "unexpected brew operation: $*" >&2; exit 93 ;;
esac`);
  if (brew) copyFileSync(f.env.STUB_BREW, join(f.prefix, 'bin', 'brew'));
  script(join(f.bin, 'npm-source'), 'exit 0');
  if (node) {
    symlinkSync(process.execPath, join(f.bin, 'node'));
    copyFileSync(join(f.bin, 'npm-source'), join(f.bin, 'npm'));
  }
  script(join(f.bin, 'curl'), `
[ "$*" = '-fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh' ] || exit 94
[ "\${STUB_DOWNLOAD_FAIL:-0}" = 0 ] || { echo 'exit 77'; exit 95; }
cat <<'INSTALLER'
[ "\${STUB_BREW_FAIL:-0}" = 0 ] || exit 96
cp "$STUB_BREW" "$STUB_PREFIX/bin/brew"
echo 'Homebrew fixture installed'
INSTALLER`);
  script(join(f.bin, 'install.sh'), `
if [ "\${STUB_INSTALL_EXIT:-0}" = 1 ]; then echo 'FAIL fixture install'; exit 1; fi
if [ "\${1:-}" = --check ]; then
  echo 'would fixture install'
elif [ -f "$HOME/.installed" ]; then
  echo 'ok fixture install'
else
  printf '%s\\n' 'installed' > "$HOME/.installed"
  echo 'set fixture install'
fi
echo 'Steps install.sh cannot do:'
echo '  todo Claude Code login: claude auth login'
echo '  check macOS Accessibility'
exit "\${STUB_INSTALL_EXIT:-0}"`);
  f.git(f.source, 'init', '-q', '-b', 'main'); hermeticGit(f.source);
  copyFileSync(BOOTSTRAP, join(f.source, 'bootstrap.sh'));
  script(join(f.source, 'install.sh'), 'exec install.sh "$@"');
  write(join(f.source, 'plugin/lib/installed.mjs'), readFileSync(join(ROOT, 'plugin/lib/installed.mjs')));
  write(join(f.source, 'version'), 'one\n');
  f.git(f.source, 'add', '.');
  f.git(f.source, 'commit', '-qm', 'fixture');
  f.git(base, 'clone', '-q', '--no-hardlinks', '--bare', f.source, f.remote); hermeticGit(f.remote);
  f.git(f.source, 'remote', 'add', 'origin', f.remote);
  if (existing) { f.git(base, 'clone', '-q', '--no-hardlinks', f.remote, f.dest); hermeticGit(f.dest); }
  return f;
}

function run(f, { check = false, disk = false, env = {}, args = [] } = {}) {
  const r = spawnExited('/bin/sh', [...(disk ? [join(f.source, 'bootstrap.sh')] : ['-s', '--']), ...(check ? ['--check'] : []), ...args], {
    cwd: f.home, env: { ...f.env, ...env }, input: disk ? undefined : readFileSync(BOOTSTRAP), encoding: 'utf8', timeout: 20000,
  });
  assert.ifError(r.error);
  return { ...r, out: r.stdout + r.stderr };
}

function snapshot(dir, { omitGit = false } = {}) {
  const out = {};
  function walk(d) {
    for (const name of readdirSync(d).sort()) {
      if (omitGit && name === '.git') continue;
      const path = join(d, name), key = relative(dir, path), stat = lstatSync(path);
      if (stat.isSymbolicLink()) out[key] = `link:${readlinkSync(path)}`;
      else if (stat.isDirectory()) { out[key] = 'dir'; walk(path); }
      else out[key] = readFileSync(path).toString('base64');
    }
  }
  walk(dir);
  return out;
}

function advance(f) {
  write(join(f.source, 'version'), 'two\n');
  f.git(f.source, 'commit', '-qam', 'upstream change');
  f.git(f.source, 'push', '-q', 'origin', 'main');
}

test('off macOS refuses in one line before preparing anything', t => {
  const f = fixture(t, { brew: false, node: false }), before = snapshot(f.base);
  const r = run(f, { env: { STUB_OS: 'Linux' } });
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /^\s*FAIL\s+platform\s+bootstrap requires macOS\n$/);
  assert.deepEqual(snapshot(f.base), before);
});

test('streamed source is mandatory even when run from a checkout', t => {
  const f = fixture(t), before = snapshot(f.base);
  f.home = f.source;
  const r = run(f, { env: { ORBIT_BOOTSTRAP_REPO: '' } });
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /^\s*FAIL\s+source\s+set ORBIT_BOOTSTRAP_REPO.*when streaming bootstrap\.sh\n$/);
  assert.deepEqual(snapshot(f.base), before);
});

test('on-disk invocation derives origin and respects a destination containing spaces', t => {
  const f = fixture(t), dest = join(f.home, 'custom orbit');
  const r = run(f, { disk: true, env: { ORBIT_BOOTSTRAP_REPO: '', ORBIT_HOME: dest } });
  assert.equal(r.status, 0, r.out);
  assert.equal(f.git(dest, 'remote', 'get-url', 'origin'), f.remote);
  assert.equal(readFileSync(join(dest, 'version'), 'utf8'), 'one\n');
  assert.ok(existsSync(join(f.home, '.installed')));
});

test('a source checkout without origin refuses unless an explicit source is provided', t => {
  const f = fixture(t);
  f.git(f.source, 'remote', 'remove', 'origin');
  const refused = run(f, { disk: true, env: { ORBIT_BOOTSTRAP_REPO: '' } });
  assert.equal(refused.status, 1, refused.out);
  assert.match(refused.out, /cannot derive origin; set ORBIT_BOOTSTRAP_REPO/);
  assert.ok(!existsSync(f.dest));
  assert.equal(run(f, { disk: true }).status, 0);
});

test('fresh setup installs Homebrew and Node, clones, runs install once and prints the next commands', t => {
  const f = fixture(t, { brew: false, node: false });
  const r = run(f);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /set\s+homebrew/);
  assert.match(r.out, /set\s+node/);
  assert.equal(f.git(f.dest, 'remote', 'get-url', 'origin'), f.remote);
  assert.equal(readFileSync(join(f.home, '.installed'), 'utf8'), 'installed\n');
  assert.equal(r.out.match(/Steps install\.sh cannot do:/g)?.length, 1);
  assert.match(r.stdout, /Claude Code login.*\n.*macOS Accessibility/);
  assert.match(r.stdout, /\n  exec zsh\n  ops\n$/);
  const installed = snapshot(f.home, { omitGit: true });
  const again = run(f, { env: { STUB_DOWNLOAD_FAIL: '1', STUB_NODE_FAIL: '1' } });
  assert.equal(again.status, 0, again.out);
  for (const step of ['homebrew', 'node', 'git', 'checkout']) assert.match(again.out, new RegExp(`ok\\s+${step}`));
  assert.match(again.out, /ok fixture install/);
  assert.deepEqual(snapshot(f.home, { omitGit: true }), installed);
});

test('an existing clean checkout is fast-forwarded without cloning or invoking Homebrew installer', t => {
  const f = fixture(t, { existing: true });
  advance(f);
  const r = run(f, { env: { STUB_DOWNLOAD_FAIL: '1', STUB_NODE_FAIL: '1' } });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /set\s+checkout.*fast-forwarded/);
  assert.equal(f.git(f.dest, 'rev-parse', 'HEAD'), f.git(f.source, 'rev-parse', 'HEAD'));
  assert.equal(readFileSync(join(f.dest, 'version'), 'utf8'), 'two\n');
});

for (const kind of ['modified', 'untracked', 'committed', 'detached', 'no upstream', 'wrong origin', 'not a checkout']) {
  test(`an existing ${kind} destination refuses before fetching or installing`, t => {
    const f = fixture(t, { existing: true });
    if (kind === 'modified' || kind === 'committed') write(join(f.dest, 'version'), 'local\n');
    if (kind === 'committed') f.git(f.dest, 'commit', '-qam', 'local work');
    if (kind === 'untracked') write(join(f.dest, 'notes'), 'keep\n');
    if (kind === 'detached') f.git(f.dest, 'checkout', '-q', '--detach');
    if (kind === 'no upstream') f.git(f.dest, 'branch', '--unset-upstream');
    if (kind === 'wrong origin') f.git(f.dest, 'remote', 'set-url', 'origin', join(f.base, 'other.git'));
    if (kind === 'not a checkout') rmSync(join(f.dest, '.git'), { recursive: true });
    advance(f);
    const before = snapshot(f.home), r = run(f);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /local changes|local commits|detached HEAD|no upstream|origin differs|not a Git checkout/);
    assert.deepEqual(snapshot(f.home), before);
  });
}

test('a newly diverged remote refuses after fetch without merging local files', t => {
  const f = fixture(t, { existing: true });
  f.git(f.source, 'checkout', '--orphan', 'replacement');
  write(join(f.source, 'version'), 'replacement\n');
  f.git(f.source, 'add', '.');
  f.git(f.source, 'commit', '-qm', 'replacement root');
  // A fixture-only rewrite models a remote that changed since the last fetch.
  f.git(f.remote, 'fetch', f.source, '+replacement:main');
  const before = snapshot(f.home, { omitGit: true }), head = f.git(f.dest, 'rev-parse', 'HEAD');
  const r = run(f);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /local commits or diverged history/);
  assert.equal(f.git(f.dest, 'rev-parse', 'HEAD'), head);
  assert.deepEqual(snapshot(f.home, { omitGit: true }), before);
});

for (const registration of ['shell', 'plugin', 'malformed']) {
  test(`installed-copy preflight protects a dev destination with ${registration} registration before fetching`, t => {
    const f = fixture(t, { existing: true }), installed = join(f.home, 'installed');
    mkdirSync(installed);
    if (registration === 'shell') write(join(f.home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${installed}"\n# <<< orbit <<<\n`);
    else write(join(f.home, '.claude/plugins/known_marketplaces.json'), registration === 'malformed' ? '{' : JSON.stringify({ orbit: { source: { source: 'directory', path: installed } } }));
    advance(f);
    const before = snapshot(f.home), r = run(f);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /FAIL\s+copy/);
    assert.deepEqual(snapshot(f.home), before);
  });
}

test('an existing checkout without Node prepares it before the installed-copy check and install', t => {
  const f = fixture(t, { existing: true, node: false }), r = run(f);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /set\s+node/);
  assert.ok(existsSync(join(f.home, '.installed')));
});

test('an unsupported Node on PATH is replaced by Homebrew Node before installing', t => {
  const f = fixture(t, { node: false });
  script(join(f.bin, 'node'), 'exit 1');
  const r = run(f);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /set\s+node/);
  assert.ok(existsSync(join(f.home, '.installed')));
});

test('--check reports an installed-copy mismatch without fetching or changing registration', t => {
  const f = fixture(t, { existing: true }), installed = join(f.home, 'installed');
  mkdirSync(installed);
  write(join(f.home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${installed}"\n# <<< orbit <<<\n`);
  const before = snapshot(f.base), r = run(f, { check: true });
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /would\s+copy.*real run refuses/);
  assert.deepEqual(snapshot(f.base), before);
});

for (const existing of [false, true]) {
  test(`--check ${existing ? 'uses local refs and installer preview' : 'on a bare machine'} writes nothing and never fetches`, t => {
    const f = fixture(t, { existing, brew: existing, node: existing });
    if (existing) advance(f);
    const before = snapshot(f.base), r = run(f, { check: true, env: { STUB_NETWORK_FAIL: '1', STUB_DOWNLOAD_FAIL: '1' } });
    assert.equal(r.status, 2, r.out);
    assert.match(r.out, /would\s+checkout/);
    assert.match(r.out, existing ? /preview uses local refs only/ : /would\s+homebrew/);
    assert.match(r.out, existing ? /would fixture install/ : /would\s+install/);
    assert.deepEqual(snapshot(f.base), before);
  });
}

test('--check on an existing checkout without Node previews its guard and installer without running either', t => {
  const f = fixture(t, { existing: true, node: false }), before = snapshot(f.base);
  const r = run(f, { check: true });
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /would\s+copy.*needs Node/);
  assert.match(r.out, /would\s+install/);
  assert.deepEqual(snapshot(f.base), before);
});

test('installer exit 3 and manual steps survive both apply and preview', t => {
  const f = fixture(t);
  for (const check of [false, true]) {
    const r = run(f, { check, env: { STUB_INSTALL_EXIT: '3' } });
    assert.equal(r.status, 3, r.out);
    assert.match(r.out, /Steps install\.sh cannot do:/);
    assert.match(r.stdout, /\n  exec zsh\n  ops\n$/);
  }
});

for (const [boundary, env, options, message] of [
  ['download', { STUB_DOWNLOAD_FAIL: '1' }, { brew: false }, /could not download/],
  ['Homebrew', { STUB_BREW_FAIL: '1' }, { brew: false }, /Homebrew installation failed/],
  ['Node', { STUB_NODE_FAIL: '1' }, { node: false }, /brew install node failed/],
  ['clone', { STUB_NETWORK_FAIL: '1' }, {}, /clone failed.*gh auth login/],
  ['fetch', { STUB_NETWORK_FAIL: '1' }, { existing: true }, /fetch failed.*gh auth login/],
  ['installer', { STUB_INSTALL_EXIT: '1' }, {}, /install\.sh exited 1/],
]) {
  test(`${boundary} failure reports its recovery and does not continue installation`, t => {
    const f = fixture(t, options), r = run(f, { env });
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, message);
    assert.ok(!existsSync(join(f.home, '.installed')));
    assert.doesNotMatch(r.out, /\n  exec zsh\n  ops\n$/);
  });
}

test('unknown options refuse before any machine changes', t => {
  const f = fixture(t), before = snapshot(f.base), r = run(f, { args: ['--unknown'] });
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /usage: sh bootstrap\.sh/);
  assert.deepEqual(snapshot(f.base), before);
});
