// ops/macos_runner_check.mjs as a child process: a stub PATH holds each tool (or not) and a temporary HOME is clean or
// holds what the operator's account would. The Darwin, osascript and sandbox-exec probes are stubbed at the process
// boundary, so the test runs on Linux.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const SCRIPT = fileURLToPath(new URL('../ops/macos_runner_check.mjs', import.meta.url));
const TOOLS = ['git', 'zsh', 'python3', 'rg', 'shellcheck'];

function machine(t, { missing = [], nodeVersion = 'v22.4.0', osascript = 0, sandbox = 0 } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-runner-check-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, 'bin'), home = join(dir, 'home');
  mkdirSync(bin); mkdirSync(home);
  const stub = (name, body) => writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  for (const tool of TOOLS) if (!missing.includes(tool)) stub(tool, 'exit 0');
  if (!missing.includes('node')) stub('node', `echo ${nodeVersion}`);
  if (!missing.includes('osascript')) stub('osascript', `[ "$1" = -e ] || exit 3\nexit ${osascript}`);
  if (!missing.includes('sandbox-exec')) stub('sandbox-exec', `[ "$1" = -p ] && case "$2" in *'(deny default)'*) exit ${sandbox} ;; esac\nexit 3`);
  const env = { ...withoutOrbitEnv(), HOME: home, PATH: bin, MACOS_RUNNER_CHECK_PLATFORM: 'darwin' };
  delete env.SSH_AUTH_SOCK; delete env.GH_TOKEN; delete env.GITHUB_TOKEN;
  return { dir, bin, home, work: join(dir, 'work'), env };
}

function check(m, { env = {}, args = [] } = {}) {
  const r = spawnExited(process.execPath, [SCRIPT, '--work', m.work, ...args], { env: { ...m.env, ...env }, encoding: 'utf8' });
  const lines = String(r.stdout).split('\n');
  return { status: r.status, stdout: String(r.stdout), stderr: String(r.stderr), failed: lines.filter(l => l.startsWith('FAIL ')).map(l => l.split(':')[0].slice(5)) };
}

test('the runner check names every requirement a machine fails', t => {
  const pass = machine(t);
  const ok = check(pass);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.deepEqual(ok.failed, []);

  const cases = {
    darwin: { env: { MACOS_RUNNER_CHECK_PLATFORM: 'linux' } },
    node: { missing: ['node'] },
    git: { missing: ['git'] },
    zsh: { missing: ['zsh'] },
    python3: { missing: ['python3'] },
    ripgrep: { missing: ['rg'] },
    shellcheck: { missing: ['shellcheck'] },
    osascript: { opts: { osascript: 1 } },
    'sandbox-exec': { opts: { sandbox: 1 } },
    'work-folder': { setup: m => { mkdirSync(join(m.work, 'repo-from-last-job'), { recursive: true }); } },
    'installed-orbit': { setup: m => {
      const copy = join(m.dir, 'orbit'); mkdirSync(copy);
      writeFileSync(join(m.home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${copy}"\n# <<< orbit <<<\n`);
    } },
    'gh-login': { setup: m => { mkdirSync(join(m.home, '.config', 'gh'), { recursive: true }); writeFileSync(join(m.home, '.config', 'gh', 'hosts.yml'), 'github.com:\n  user: someone\n'); } },
    'ssh-agent': { env: { SSH_AUTH_SOCK: '/tmp/agent.sock' } },
    'ai-credentials': { setup: m => { mkdirSync(join(m.home, '.claude')); } },
  };
  for (const [id, c] of Object.entries(cases)) {
    const m = machine(t, { missing: c.missing, ...c.opts });
    c.setup?.(m);
    const r = check(m, { env: c.env });
    assert.equal(r.status, 1, `${id}: ${r.stdout}`);
    assert.deepEqual(r.failed, [id], `${id}: only that requirement fails, on its own line`);
  }
  // Node older than 22 is its own failure, saying which version it found.
  const old = check(machine(t, { nodeVersion: 'v20.11.1' }));
  assert.equal(old.status, 1);
  assert.deepEqual(old.failed, ['node']);
  assert.match(old.stdout, /v20\.11\.1/);
  // Several failures are each named.
  const bad = machine(t, { missing: ['rg', 'zsh'] }); mkdirSync(join(bad.home, '.codex'));
  assert.deepEqual(check(bad).failed, ['zsh', 'ripgrep', 'ai-credentials']);
});

test('a work folder that does not exist yet passes, and a malformed registry refuses rather than passes', t => {
  const fresh = machine(t);
  assert.equal(check(fresh).status, 0, 'no work folder: nothing left over');
  const m = machine(t);
  mkdirSync(join(m.home, '.claude', 'plugins'), { recursive: true });
  writeFileSync(join(m.home, '.claude', 'plugins', 'known_marketplaces.json'), '{not json');
  const r = check(m);
  assert.equal(r.status, 1);
  assert.ok(r.failed.includes('installed-orbit'), 'an unreadable registry is a failure, not a clean account');
});

test('--json prints the same verdict as one object, and bad arguments exit 2', t => {
  const m = machine(t, { missing: ['shellcheck'] });
  const r = check(m, { args: ['--json'] });
  assert.equal(r.status, 1);
  const body = JSON.parse(r.stdout);
  assert.equal(body.ok, false);
  assert.deepEqual(body.requirements.filter(q => !q.ok).map(q => q.id), ['shellcheck']);
  assert.match(body.requirements.find(q => q.id === 'shellcheck').detail, /shellcheck is not on PATH/);
  assert.equal(body.requirements.filter(q => q.ok).length, body.requirements.length - 1);
  const good = JSON.parse(check(machine(t), { args: ['--json'] }).stdout);
  assert.equal(good.ok, true);
  const unknown = spawnExited(process.execPath, [SCRIPT, '--nope'], { env: m.env, encoding: 'utf8' });
  assert.equal(unknown.status, 2);
});
