import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { antigravityPluginStep, hasAntigravity, pluginRoot, STEP, withPluginEntry } from '../lib/antigravity-plugin.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ORBIT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const PRE_TOOL = join(ORBIT, 'plugin/antigravity/orbit/hooks/pre-tool.mjs');
const SESSION_START = join(ORBIT, 'plugin/antigravity/orbit/hooks/session-start.mjs');

test('antigravityPluginStep skips cleanly when neither agy nor ~/.gemini is present', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-agy-none-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = hermeticEnv({ HOME: home, PATH: '/usr/bin:/bin' });
  assert.equal(hasAntigravity({ home, env }), false);
  const res = antigravityPluginStep({ home, orbit: ORBIT, env });
  assert.equal(res.status, 'ok');
  assert.equal(res.step, STEP);
  assert.match(res.detail, /not installed/i);
  assert.equal(existsSync(join(home, '.gemini')), false, 'must not create ~/.gemini on machines without agy');
});

test('antigravityPluginStep registers Orbit plugin idempotently when ~/.gemini or agy exists, preserving user entries', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-agy-reg-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const bin = join(base, 'bin');
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'agy'), '#!/bin/sh\necho "1.5.20"\n');
  chmodSync(join(bin, 'agy'), 0o755);
  const env = hermeticEnv({ HOME: home, PATH: `${bin}:/usr/bin:/bin` });
  const file = join(home, '.gemini/config/plugins.json');
  const expectedRoot = pluginRoot(ORBIT);

  // --check reports would and writes nothing
  const check = antigravityPluginStep({ check: true, home, orbit: ORBIT, env });
  assert.equal(check.status, 'would');
  assert.equal(existsSync(file), false);

  // apply creates plugins.json
  const created = antigravityPluginStep({ home, orbit: ORBIT, env });
  assert.equal(created.status, 'set');
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { entries: [{ path: expectedRoot }] });

  // second run is idempotent ok
  const again = antigravityPluginStep({ home, orbit: ORBIT, env });
  assert.equal(again.status, 'ok');

  // preserves unrelated user entries & top-level keys (e.g. inherits)
  writeFileSync(file, JSON.stringify({ inherits: [{ path: '~/shared.json' }], entries: [{ path: '~/custom-plugins' }] }, null, 2));
  const merged = antigravityPluginStep({ home, orbit: ORBIT, env });
  assert.equal(merged.status, 'set');
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), {
    inherits: [{ path: '~/shared.json' }],
    entries: [{ path: '~/custom-plugins' }, { path: expectedRoot }],
  });

  // replaces a stale Orbit checkout path without losing user entries
  const oldOrbit = join(base, 'old-orbit');
  mkdirSync(join(oldOrbit, 'plugin/antigravity/orbit'), { recursive: true });
  writeFileSync(join(oldOrbit, 'plugin/antigravity/orbit/plugin.json'), JSON.stringify({ name: 'orbit' }));
  writeFileSync(file, JSON.stringify({ entries: [{ path: '~/custom-plugins' }, { path: join(oldOrbit, 'plugin/antigravity') }] }, null, 2));
  const updated = antigravityPluginStep({ home, orbit: ORBIT, env });
  assert.equal(updated.status, 'set');
  assert.match(updated.detail, /updated/);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), {
    entries: [{ path: '~/custom-plugins' }, { path: expectedRoot }],
  });
});

test('antigravityPluginStep reports manual and refuses to clobber malformed plugins.json', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-agy-bad-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const file = join(home, '.gemini/config/plugins.json');
  mkdirSync(join(home, '.gemini/config'), { recursive: true });
  const env = hermeticEnv({ HOME: home, PATH: '/usr/bin:/bin' });

  for (const broken of ['{bad json', '[]', '{"entries":"nope"}']) {
    writeFileSync(file, broken);
    const res = antigravityPluginStep({ home, orbit: ORBIT, env });
    assert.equal(res.status, 'manual', broken);
    assert.equal(readFileSync(file, 'utf8'), broken, 'broken file stays untouched');
  }
  assert.equal(withPluginEntry('123', '/orbit/plugin/antigravity').ok, false);
});

test('pre-tool hook blocks write_file and edit_file into the installed Orbit copy and enforces .codex file-edit hooks', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-agy-pretool-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const installed = join(base, 'installed-orbit');
  const project = join(base, 'project');
  mkdirSync(home, { recursive: true });
  mkdirSync(installed, { recursive: true });
  mkdirSync(join(project, '.codex/hooks'), { recursive: true });
  writeFileSync(join(home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${installed}"\n# <<< orbit <<<\n`);
  writeFileSync(join(project, '.codex/hooks.json'), JSON.stringify({
    hooks: { PreToolUse: [{ matcher: '^(Edit|Write)$', hooks: [{ type: 'command', command: './.codex/hooks/guard.sh' }] }] },
  }));
  writeFileSync(join(project, '.codex/hooks/guard.sh'), '#!/bin/sh\ninput=$(cat)\ncase "$input" in *secret-table.sql*) echo "BLOCKED: protected schema" >&2; exit 2;; esac\nexit 0\n', { mode: 0o755 });

  const env = hermeticEnv({ HOME: home });
  const runHook = (payload) => {
    const r = spawnExited(process.execPath, [PRE_TOOL], { input: JSON.stringify(payload), encoding: 'utf8', env });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };

  for (const [name, args] of [
    ['write_file', { Path: join(installed, 'ops/ops_menu.zsh'), Content: 'bad' }],
    ['edit_file', { Path: join(installed, 'ops/ops_menu.zsh'), Target: 'a', Replacement: 'b' }],
  ]) {
    const out = runHook({ cwd: project, conversationId: 'conv-1', toolCall: { name, args } });
    assert.equal(out.decision, 'deny', `${name} into installed copy must be denied`);
    assert.match(out.reason, /installed copy of Orbit/);
  }

  const codexWriteDeny = runHook({
    cwd: project, conversationId: 'conv-1',
    toolCall: { name: 'write_file', args: { Path: join(project, 'db/secret-table.sql'), Content: 'DROP TABLE;' } },
  });
  assert.equal(codexWriteDeny.decision, 'deny');
  assert.match(codexWriteDeny.reason, /protected schema/);

  const codexEditDeny = runHook({
    cwd: project, conversationId: 'conv-1',
    toolCall: { name: 'edit_file', args: { Path: join(project, 'db/secret-table.sql'), Target: 'a', Replacement: 'b' } },
  });
  assert.equal(codexEditDeny.decision, 'deny');
  assert.match(codexEditDeny.reason, /protected schema/);

  const allowed = runHook({
    cwd: project, conversationId: 'conv-1',
    toolCall: { name: 'edit_file', args: { Path: join(project, 'src/ok.js'), Target: 'a', Replacement: 'b' } },
  });
  assert.equal(allowed.decision, 'allow');
});

test('session-start hook injects yolo rules when yolo is active in an adopted repository', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-agy-yolo-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const repo = join(base, 'repo');
  mkdirSync(join(home, '.config/orbit'), { recursive: true });
  mkdirSync(join(repo, '.orbit'), { recursive: true });
  const env = hermeticEnv({ HOME: home, GIT_CONFIG_NOSYSTEM: '1' });
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, stdio: 'pipe' });
  git('init', '-q', '-b', 'main'); hermeticGit(repo, { env });
  writeFileSync(join(repo, '.orbit/config.json'), JSON.stringify({ orbit: 1, name: 'fixture-proj', branches: { base: 'main', protected: ['main'] }, yolo: { migrations: 'none' } }));
  const yoloFile = switchFile(env, home);
  mkdirSync(join(yoloFile, '..'), { recursive: true });
  writeFileSync(yoloFile, JSON.stringify({ [repo]: { since: '2026-11-30' } }));

  const r = spawnExited(process.execPath, [SESSION_START], {
    input: JSON.stringify({ cwd: repo, conversationId: 'conv-yolo' }),
    encoding: 'utf8',
    env,
  });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  const text = out.injectSteps?.map((s) => s.systemMessage?.systemMessage ?? '').join('\n') ?? '';
  assert.match(text, /YOLO/i, 'yolo rules should be injected at SessionStart');
});
