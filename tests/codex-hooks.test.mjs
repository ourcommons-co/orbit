import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codexHooksStep, codexWorkerHooksSteps, isOrbitHookCommand, orbitHooks, STEP, withOrbitHooks } from '../lib/codex-hooks.mjs';
import { editTargets, patchPaths } from '../codex/hooks/pre-tool.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { register } from '../plugin/lib/config.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ORBIT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const PRE_TOOL = join(ORBIT, 'codex/hooks/pre-tool.mjs');
const SESSION_START = join(ORBIT, 'codex/hooks/session-start.mjs');
const SESSION_END = join(ORBIT, 'codex/hooks/session-end.mjs');
const PRE_COMPACT = join(ORBIT, 'codex/hooks/pre-compact.mjs');
const INBOX = join(ORBIT, 'codex/hooks/inbox.mjs');

test('patchPaths and editTargets extract every target path from Codex apply_patch and edit payloads', () => {
  const patch = [
    '*** Begin Patch',
    '*** Add File: src/new.mjs',
    '+export const x = 1;',
    '*** Update File: ops/ops_menu.zsh',
    '*** Move to: ops/ops_menu_new.zsh',
    '@@ -1 +1 @@',
    '*** Delete File: old/dead.mjs',
    '*** End Patch',
  ].join('\n');
  assert.deepEqual(patchPaths(patch), ['src/new.mjs', 'ops/ops_menu.zsh', 'ops/ops_menu_new.zsh', 'old/dead.mjs']);
  assert.deepEqual(editTargets({ tool_name: 'apply_patch', tool_input: { command: patch } }), ['src/new.mjs', 'ops/ops_menu.zsh', 'ops/ops_menu_new.zsh', 'old/dead.mjs']);
  assert.deepEqual(editTargets({ tool_name: 'Edit', tool_input: { file_path: 'a.js' } }), ['a.js']);
  assert.throws(() => editTargets({ tool_name: 'apply_patch', tool_input: {} }), /unreadable apply_patch/);
});

test('withOrbitHooks merges cleanly, preserves user hooks, replaces stale Orbit paths, and refuses malformed JSON', () => {
  const first = withOrbitHooks(null, ORBIT);
  assert.equal(first.ok, true);
  assert.equal(first.changed, true);
  const parsed = JSON.parse(first.text);
  assert.deepEqual(Object.keys(parsed.hooks).sort(), ['PostToolUse', 'PreCompact', 'PreToolUse', 'SessionEnd', 'SessionStart', 'Stop']);
  assert.match(parsed.hooks.Stop[0].hooks[0].command, /codex\/hooks\/stop-guard\.mjs/);
  assert.match(parsed.hooks.PostToolUse[0].hooks[0].command, /codex\/hooks\/inbox\.mjs/);
  assert.equal(parsed.hooks.Stop.flatMap((g) => g.hooks).length, 1);
  assert.equal(parsed.hooks.SessionEnd[0].hooks[0].timeout, 3, 'SessionEnd uses Codex 3s cap without warnings');
  assert.equal(withOrbitHooks(first.text, ORBIT).changed, false, 'idempotent second merge');

  // Preserves user-authored hooks on both shared and other events, and replaces stale Orbit checkout path
  const existing = JSON.stringify({
    customKey: 42,
    hooks: {
      UserPromptSubmit: [{ matcher: '', hooks: [{ type: 'command', command: '/usr/local/bin/my-prompt-hook' }] }],
      Stop: [{ matcher: '', hooks: [{ type: 'command', command: 'node \"/old/orbit/codex/hooks/inbox.mjs\"' }, { type: 'command', command: '/usr/local/bin/user-stop' }] }],
      PreToolUse: [
        { matcher: 'Bash', hooks: [{ type: 'command', command: 'node "/old/orbit/codex/hooks/pre-tool.mjs"' }] },
        { matcher: 'Bash', hooks: [{ type: 'command', command: '/usr/local/bin/my-guard.sh' }] },
      ],
    },
  }, null, 2);
  const merged = withOrbitHooks(existing, ORBIT);
  assert.equal(merged.ok, true);
  assert.equal(merged.changed, true);
  const out = JSON.parse(merged.text);
  assert.equal(out.customKey, 42);
  assert.equal(out.hooks.UserPromptSubmit.length, 1);
  assert.equal(out.hooks.PreToolUse.length, 2, 'one Orbit group + one user group');
  assert.equal(out.hooks.PreToolUse[0].hooks[0].command, orbitHooks(ORBIT).PreToolUse[0].hooks[0].command);
  assert.equal(out.hooks.PreToolUse[1].hooks[0].command, '/usr/local/bin/my-guard.sh');
  assert.equal(isOrbitHookCommand('node "/any/path/codex/hooks/pre-tool.mjs"'), true);
  assert.equal(out.hooks.Stop.length, 2);
  assert.equal(out.hooks.Stop[1].hooks[0].command, '/usr/local/bin/user-stop');
  assert.equal(isOrbitHookCommand('node \"/any/path/codex/hooks/stop-guard.mjs\"'), true);
  assert.equal(isOrbitHookCommand('/usr/local/bin/my-guard.sh'), false);

  for (const broken of ['{bad', '[]', '{"hooks":[]}', '{"hooks":{"PreToolUse":"nope"}}']) {
    assert.equal(withOrbitHooks(broken, ORBIT).ok, false, broken);
  }
});

test('codexHooksStep writes ~/.codex/hooks.json and trusts only Orbit user hooks via codex app-server', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-codex-hooks-step-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const bin = join(base, 'bin');
  const trustLog = join(base, 'trust-writes.jsonl');
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });

  // Fake codex app-server returning Orbit user hooks, a non-Orbit user hook, and a project hook
  writeFileSync(join(bin, 'codex'), `#!${process.execPath}
const fs = require('node:fs'), readline = require('node:readline'), path = require('node:path');
if (process.argv[2] !== 'app-server') process.exit(0);
const hooksFile = path.join(process.env.CODEX_HOME, 'hooks.json');
const manifest = JSON.parse(fs.readFileSync(hooksFile, 'utf8')).hooks;
const hooks = [];
for (const [ev, groups] of Object.entries(manifest)) {
  groups.forEach((g, i) => g.hooks.forEach((h, j) => {
    hooks.push({ key: hooksFile + ':' + ev + ':' + i + ':' + j, eventName: ev, command: h.command, source: 'user', trustStatus: 'untrusted', currentHash: 'sha256:' + String(hooks.length).padStart(64, 'a') });
  }));
}
hooks.push({ key: hooksFile + ':user_custom:0:0', eventName: 'PreToolUse', command: '/usr/local/bin/other.sh', source: 'user', trustStatus: 'untrusted', currentHash: 'sha256:' + 'b'.repeat(64) });
hooks.push({ key: '/proj/.codex/hooks.json:pre_tool_use:0:0', eventName: 'PreToolUse', command: 'node "' + ${JSON.stringify(join(ORBIT, 'codex/hooks/pre-tool.mjs'))} + '"', source: 'project', trustStatus: 'untrusted', currentHash: 'sha256:' + 'c'.repeat(64) });
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  if (!m.id) return;
  if (m.method === 'initialize') console.log(JSON.stringify({ id: m.id, result: {} }));
  else if (m.method === 'hooks/list') console.log(JSON.stringify({ id: m.id, result: { data: [{ cwd: process.cwd(), hooks }] } }));
  else if (m.method === 'config/value/write') {
    fs.appendFileSync(${JSON.stringify(trustLog)}, JSON.stringify(m.params) + '\\n');
    console.log(JSON.stringify({ id: m.id, result: {} }));
  }
});
`, { mode: 0o755 });

  const env = hermeticEnv({ HOME: home, PATH: `${bin}:/usr/bin:/bin` });
  const check = codexHooksStep({ check: true, home, orbit: ORBIT, env });
  assert.equal(check.status, 'would');
  assert.equal(check.step, STEP);
  assert.equal(existsSync(join(home, '.codex/hooks.json')), false);

  const applied = codexHooksStep({ home, orbit: ORBIT, env });
  assert.equal(applied.status, 'set');
  assert.match(applied.detail, /trusted 6 hooks/);
  const writes = readFileSync(trustLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(writes.length, 6, 'only the 6 Orbit user hooks are trusted');
  assert.ok(writes.some((w) => /Stop/.test(w.keyPath)), 'composed Stop is trusted');
  assert.ok(writes.every((w) => !w.keyPath.includes('user_custom') && !w.keyPath.includes('/proj/')), 'never trusts non-Orbit or project hooks');
});

test('codex pre-tool hook blocks apply_patch into installed Orbit copy and blocks Bash rule-bypass commands', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-codex-pretool-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const installed = join(base, 'installed-orbit');
  const repo = join(base, 'repo');
  mkdirSync(home, { recursive: true });
  mkdirSync(installed, { recursive: true });
  mkdirSync(join(repo, '.orbit'), { recursive: true });
  writeFileSync(join(home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${installed}"\n# <<< orbit <<<\n`);
  const env = hermeticEnv({ HOME: home, GIT_CONFIG_NOSYSTEM: '1' });
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, stdio: 'pipe' });
  git('init', '-q', '-b', 'main'); hermeticGit(repo, { env });
  writeFileSync(join(repo, '.orbit/config.json'), JSON.stringify({
    orbit: 1, name: 'fixture-proj', branches: { base: 'main', protected: ['main'] },
    landing: { authority: 'lander' }, yolo: { migrations: 'none' },
  }));

  const runHook = (payload) => spawnExited(process.execPath, [PRE_TOOL], { input: JSON.stringify(payload), encoding: 'utf8', env });

  // 1. apply_patch targeting the installed Orbit copy is blocked (exit 2)
  const patchInstalled = runHook({
    cwd: repo, session_id: 'codex-1', hook_event_name: 'PreToolUse', tool_name: 'apply_patch',
    tool_input: { command: `*** Begin Patch\n*** Update File: ${join(installed, 'ops/ops_menu.zsh')}\n@@\n+x\n*** End Patch` },
  });
  assert.equal(patchInstalled.status, 2);
  assert.match(patchInstalled.stderr, /installed copy of Orbit/);

  // 2. Bash rule-bypass (ORBIT_ALLOW_MAIN_PUSH=1, gh pr merge under lander) is blocked (exit 2)
  const overrideBash = runHook({
    cwd: repo, session_id: 'codex-1', hook_event_name: 'PreToolUse', tool_name: 'Bash',
    tool_input: { command: 'ORBIT_ALLOW_MAIN_PUSH=1 git push origin main' },
  });
  assert.equal(overrideBash.status, 2);
  assert.match(overrideBash.stderr, /ORBIT_ALLOW_MAIN_PUSH/);

  const landerMerge = runHook({
    cwd: repo, session_id: 'codex-1', hook_event_name: 'PreToolUse', tool_name: 'Bash',
    tool_input: { command: 'gh pr merge 42 --merge' },
  });
  assert.equal(landerMerge.status, 2);
  assert.match(landerMerge.stderr, /lander|merge/i);

  // 3. Normal command and normal patch in repo (with yolo off) are allowed (exit 0)
  const okBash = runHook({
    cwd: repo, session_id: 'codex-1', hook_event_name: 'PreToolUse', tool_name: 'Bash',
    tool_input: { command: 'git status' },
  });
  assert.equal(okBash.status, 0, okBash.stderr);

  const okPatch = runHook({
    cwd: repo, session_id: 'codex-1', hook_event_name: 'PreToolUse', tool_name: 'apply_patch',
    tool_input: { command: '*** Begin Patch\n*** Add File: src/ok.js\n+1\n*** End Patch' },
  });
  assert.equal(okPatch.status, 0, okPatch.stderr);
});

test('codex session-start and pre-compact hooks inject yolo rules, pack Pinned rules, and write checkpoints', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-codex-session-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const repo = join(base, 'repo');
  mkdirSync(home, { recursive: true });
  mkdirSync(join(repo, '.orbit'), { recursive: true });
  const env = hermeticEnv({ HOME: home, GIT_CONFIG_NOSYSTEM: '1' });
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, stdio: 'pipe' });
  git('init', '-q', '-b', 'main'); hermeticGit(repo, { env });
  writeFileSync(join(repo, '.orbit/config.json'), JSON.stringify({ orbit: 1, name: 'fixture-proj', branches: { base: 'main', protected: ['main'] }, yolo: { migrations: 'none' } }));
  writeFileSync(join(repo, '.orbit/pack.md'), '# implement-feature\n\nFeature rules.\n\n## Pinned\n\n- R-test Keep tests green.\n\n## Guidance\n\n- R-guid Keep it small.\n');
  const yoloFile = switchFile(env, home);
  mkdirSync(join(yoloFile, '..'), { recursive: true });
  writeFileSync(yoloFile, JSON.stringify({ [repo]: { since: '2026-11-30' } }));

  const start = spawnExited(process.execPath, [SESSION_START], {
    input: JSON.stringify({ cwd: repo, session_id: 'codex-s1', hook_event_name: 'SessionStart', source: 'startup' }),
    encoding: 'utf8', env,
  });
  assert.equal(start.status, 0, start.stderr);
  const ctx = JSON.parse(start.stdout).hookSpecificOutput?.additionalContext ?? '';
  assert.match(ctx, /YOLO/i, 'yolo rules injected');
  assert.match(ctx, /R-test Keep tests green\./, 'pack Pinned injected');

  const compact = spawnExited(process.execPath, [PRE_COMPACT], {
    input: JSON.stringify({ cwd: repo, session_id: 'codex-s1', hook_event_name: 'PreCompact' }),
    encoding: 'utf8', env,
  });
  assert.equal(compact.status, 0, compact.stderr);
  assert.equal(existsSync(join(repo, '.orbit/checkpoint.md')), true, 'checkpoint written on PreCompact');
  assert.match(readFileSync(join(repo, '.orbit/checkpoint.md'), 'utf8'), /R-test Keep tests green\./);

  // inbox hook exits 0 quietly outside headless dispatch
  const inbox = spawnExited(process.execPath, [INBOX], {
    input: JSON.stringify({ cwd: repo, session_id: 'codex-s1', hook_event_name: 'PostToolUse' }),
    encoding: 'utf8', env,
  });
  assert.equal(inbox.status, 0, inbox.stderr);
  assert.equal(inbox.stdout, '');
});

test('codexWorkerHooksSteps skips absent worker homes, installs Orbit hooks into an existing openai home and leaves a retired deepseek home alone', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-codex-workers-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  mkdirSync(home, { recursive: true });
  const env = hermeticEnv({ HOME: home, PATH: '/usr/bin:/bin' });

  // No worker homes exist yet -> empty array, creates nothing
  assert.deepEqual(codexWorkerHooksSteps({ home, orbit: ORBIT, env }), []);
  assert.equal(existsSync(join(home, '.orbit')), false);

  // An openai worker home, and the DeepSeek one a machine still holds from before DeepSeek's retirement (BF-MX3WI4TYVTEF)
  const openai = join(home, '.orbit/router/workers/openai');
  const deepseek = join(home, '.orbit/router/workers/deepseek');
  mkdirSync(openai, { recursive: true });
  mkdirSync(deepseek, { recursive: true });
  writeFileSync(join(deepseek, 'models.json'), '{"models":[]}');

  const preview = codexWorkerHooksSteps({ check: true, home, orbit: ORBIT, env });
  assert.equal(preview.length, 1);
  assert.ok(preview.every((s) => s.status === 'would'));
  assert.equal(existsSync(join(openai, 'hooks.json')), false);

  const applied = codexWorkerHooksSteps({ home, orbit: ORBIT, env });
  assert.equal(applied.length, 1);
  assert.ok(applied.every((s) => s.status === 'set'));
  assert.ok(existsSync(join(openai, 'hooks.json')));
  // Never written and never deleted: the operator removes it by hand.
  assert.deepEqual(readdirSync(deepseek), ['models.json']);
  assert.equal(readFileSync(join(deepseek, 'models.json'), 'utf8'), '{"models":[]}');

  const again = codexWorkerHooksSteps({ home, orbit: ORBIT, env });
  assert.ok(again.every((s) => s.status === 'ok'));

  // Also picks up a custom router.workerHome from a registered adopted project (skipping operator ~/.codex)
  const customWorker = join(base, 'custom-codex-worker');
  const proj = join(base, 'proj');
  mkdirSync(customWorker, { recursive: true });
  mkdirSync(join(proj, '.orbit'), { recursive: true });
  writeFileSync(join(proj, '.orbit/config.json'), JSON.stringify({ orbit: 1, name: 'proj', router: { workerHome: customWorker } }));
  register(proj, { env, home });
  const withCustom = codexWorkerHooksSteps({ home, orbit: ORBIT, env });
  assert.equal(withCustom.length, 2);
  assert.ok(existsSync(join(customWorker, 'hooks.json')));
});

test('codex session-end hook releases only this session worktree lock without touching foreign locks', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-codex-se-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const repo = join(base, 'repo');
  const wt = join(base, 'wt');
  mkdirSync(home, { recursive: true });
  mkdirSync(join(repo, '.orbit'), { recursive: true });
  const env = hermeticEnv({ HOME: home, GIT_CONFIG_NOSYSTEM: '1' });
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, stdio: 'pipe', encoding: 'utf8' });
  git('init', '-q', '-b', 'main'); hermeticGit(repo, { env });
  writeFileSync(join(repo, '.orbit/config.json'), JSON.stringify({ orbit: 1, name: 'fixture-proj', branches: { base: 'main', protected: ['main'] } }));
  git('add', '.');
  git('-c', 'user.name=fixture', '-c', 'user.email=fixture@example.test', 'commit', '-qm', 'init');
  git('worktree', 'add', '-q', '-b', 'feat/end', wt);
  git('worktree', 'lock', '--reason', 'orbit:session=codex-end-1@999999999', wt);

  // Another session cannot release our lock
  const other = spawnExited(process.execPath, [SESSION_END], {
    input: JSON.stringify({ cwd: wt, session_id: 'other-session', hook_event_name: 'SessionEnd' }),
    encoding: 'utf8', env,
  });
  assert.equal(other.status, 0);
  assert.match(git('worktree', 'list', '--porcelain'), /locked orbit:session=codex-end-1@999999999/);

  // Our own session releases its lock cleanly
  const own = spawnExited(process.execPath, [SESSION_END], {
    input: JSON.stringify({ cwd: wt, session_id: 'codex-end-1', hook_event_name: 'SessionEnd' }),
    encoding: 'utf8', env,
  });
  assert.equal(own.status, 0, own.stderr);
  assert.doesNotMatch(git('worktree', 'list', '--porcelain'), /locked /);
});

// A Codex worktree fixture: an adopted repository with one linked worktree, locked as `orbit:session=codex:<ms>` (what
// the launcher's reservation writes, worktree-owner.mjs reserveIn), and a fake `ps` on PATH whose answers decide the
// hook's Codex ancestor: FAKE_CODEX_PID (a live pid) is reported as a `codex exec` process above every other pid;
// unset, ps fails and the hook has no Codex ancestor. Deterministic whichever harness runs the suite.
function codexWorktree(t, prefix) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), repo = join(base, 'repo'), wt = join(base, 'wt'), bin = join(base, 'bin');
  for (const d of [home, join(repo, '.orbit'), bin]) mkdirSync(d, { recursive: true });
  writeFileSync(join(bin, 'ps'), `#!/bin/sh
[ -n "$FAKE_CODEX_PID" ] || exit 1
[ "$3" = -p ] || exit 1
if [ "$2" = args= ]; then [ "$4" = "$FAKE_CODEX_PID" ] && printf '%s\\n' '/fixture/bin/codex exec --json'; exit 0; fi
[ "$2" = ppid=,comm= ] || exit 1
if [ "$4" = "$FAKE_CODEX_PID" ]; then printf '%s\\n' '1 /fixture/bin/codex'; else printf '%s\\n' "$FAKE_CODEX_PID /bin/zsh"; fi
`, { mode: 0o755 });
  const env = (extra = {}) => hermeticEnv({ HOME: home, GIT_CONFIG_NOSYSTEM: '1', PATH: `${bin}:${process.env.PATH}`, ...extra }); // path-allow: the fixture's fake ps goes before the real tools
  const git = (...args) => execFileSync('git', args, { cwd: repo, env: env(), stdio: 'pipe', encoding: 'utf8' });
  git('init', '-q', '-b', 'main'); hermeticGit(repo, { env: env() });
  writeFileSync(join(repo, '.orbit/config.json'), JSON.stringify({ orbit: 1, name: 'fixture-proj', branches: { base: 'main', protected: ['main'] } }));
  git('add', '.');
  git('-c', 'user.name=fixture', '-c', 'user.email=fixture@example.test', 'commit', '-qm', 'init');
  git('worktree', 'add', '-q', '-b', 'feat/codex', wt);
  git('worktree', 'lock', '--reason', 'orbit:session=codex:1764460800000', wt);
  const lock = () => /^locked (.*)$/m.exec(git('worktree', 'list', '--porcelain').split('\n\n').find((b) => b.includes(`worktree ${wt}`)) ?? '')?.[1] ?? null;
  const hook = (file, payload, extra) => spawnExited(process.execPath, [file], { input: JSON.stringify(payload), encoding: 'utf8', env: env(extra) });
  return { wt, lock, hook, git };
}

test('codex session-start claims a codex:<ms> worktree reservation so pre-tool allows edits and commits', (t) => {
  const { wt, lock, hook } = codexWorktree(t, 'orbit-codex-claim-');
  const codex = { FAKE_CODEX_PID: String(process.pid) };
  const patch = (session, extra = codex) => hook(PRE_TOOL, { cwd: wt, session_id: session, hook_event_name: 'PreToolUse', tool_name: 'apply_patch',
    tool_input: { command: `*** Begin Patch\n*** Add File: ${join(wt, 'src/ok.js')}\n+1\n*** End Patch` } }, extra);
  const commit = (session, extra = codex) => hook(PRE_TOOL, { cwd: wt, session_id: session, hook_event_name: 'PreToolUse', tool_name: 'Bash',
    tool_input: { command: 'git commit -m work' } }, extra);

  // The reservation's own session starts: the lock moves to it, with its Codex process.
  const start = hook(SESSION_START, { cwd: wt, session_id: 'codex-thread-1', hook_event_name: 'SessionStart', source: 'startup' }, codex);
  assert.equal(start.status, 0, start.stderr);
  assert.equal(lock(), `orbit:session=codex-thread-1@${process.pid}`, 'the codex:<ms> reservation is claimed by the session');
  assert.match(JSON.parse(start.stdout).hookSpecificOutput.additionalContext, /WORKTREE: this session works in its own worktree/);

  const edit = patch('codex-thread-1');
  assert.equal(edit.status, 0, edit.stderr);
  const own = commit('codex-thread-1');
  assert.equal(own.status, 0, own.stderr);

  // A different session in a different (or no) Codex process is still refused.
  const successor = patch('codex-thread-2');
  assert.equal(successor.status, 0, 'same Codex process: a successor session (/new) owns it, as in Claude');
  const foreignEdit = patch('codex-thread-2', {});
  assert.equal(foreignEdit.status, 2);
  assert.match(foreignEdit.stderr, /another session's worktree/);
  const foreignCommit = commit('codex-thread-2', {});
  assert.equal(foreignCommit.status, 2);
  assert.match(foreignCommit.stderr, /another session's worktree/);

  // A second Codex SessionStart elsewhere sees a normal session lock: no claim, and no false ownership notice.
  const second = hook(SESSION_START, { cwd: wt, session_id: 'codex-thread-2', hook_event_name: 'SessionStart', source: 'startup' }, {});
  assert.equal(second.status, 0, second.stderr);
  assert.equal(lock(), `orbit:session=codex-thread-1@${process.pid}`, 'never stolen');
  const ctx = JSON.parse(second.stdout).hookSpecificOutput.additionalContext;
  assert.match(ctx, /WORKTREE LAUNCH NOTICE/);
  assert.doesNotMatch(ctx, /WORKTREE: this session works in its own worktree/);
});

test('codex session-start reports a launch notice, not ownership, when the lock is foreign or refused', (t) => {
  const { wt, lock, hook, git } = codexWorktree(t, 'orbit-codex-refused-');
  git('worktree', 'unlock', wt);
  git('worktree', 'lock', '--reason', 'ops brainstorm space', wt);
  const start = hook(SESSION_START, { cwd: wt, session_id: 'codex-thread-3', hook_event_name: 'SessionStart', source: 'startup' }, {});
  assert.equal(start.status, 0, start.stderr);
  assert.equal(lock(), 'ops brainstorm space', 'a foreign lock is never claimed');
  assert.match(JSON.parse(start.stdout).hookSpecificOutput.additionalContext, /WORKTREE LAUNCH NOTICE/);
});

test('codex session-end releases a claimed codex worktree lock on exit', (t) => {
  // With a Codex ancestor: the claim carries its pid, and SessionEnd in that process releases it.
  {
    const { wt, lock, hook } = codexWorktree(t, 'orbit-codex-end-pid-');
    const codex = { FAKE_CODEX_PID: String(process.pid) };
    assert.equal(hook(SESSION_START, { cwd: wt, session_id: 'codex-end-a', hook_event_name: 'SessionStart' }, codex).status, 0);
    assert.equal(lock(), `orbit:session=codex-end-a@${process.pid}`);
    const other = hook(SESSION_END, { cwd: wt, session_id: 'codex-end-b', hook_event_name: 'SessionEnd' }, codex);
    assert.equal(other.status, 0);
    assert.equal(lock(), `orbit:session=codex-end-a@${process.pid}`, 'another session never releases it');
    const own = hook(SESSION_END, { cwd: wt, session_id: 'codex-end-a', hook_event_name: 'SessionEnd' }, codex);
    assert.equal(own.status, 0, own.stderr);
    assert.match(own.stdout, /released session lock/);
    assert.equal(lock(), null);
  }
  // Without a Codex ancestor: a pid-less claim, released by its own session id only.
  {
    const { wt, lock, hook } = codexWorktree(t, 'orbit-codex-end-nopid-');
    assert.equal(hook(SESSION_START, { cwd: wt, session_id: 'codex-end-c', hook_event_name: 'SessionStart' }, {}).status, 0);
    assert.equal(lock(), 'orbit:session=codex-end-c');
    assert.equal(hook(SESSION_END, { cwd: wt, session_id: 'codex-end-d', hook_event_name: 'SessionEnd' }, {}).status, 0);
    assert.equal(lock(), 'orbit:session=codex-end-c');
    const own = hook(SESSION_END, { cwd: wt, session_id: 'codex-end-c', hook_event_name: 'SessionEnd' }, {});
    assert.equal(own.status, 0, own.stderr);
    assert.equal(lock(), null);
  }
  // An unclaimed codex:<ms> reservation and a foreign lock are never released by SessionEnd.
  {
    const { wt, lock, hook, git } = codexWorktree(t, 'orbit-codex-end-foreign-');
    assert.equal(hook(SESSION_END, { cwd: wt, session_id: 'codex-end-e', hook_event_name: 'SessionEnd' }, {}).status, 0);
    assert.equal(lock(), 'orbit:session=codex:1764460800000');
    git('worktree', 'unlock', wt);
    git('worktree', 'lock', '--reason', 'ops brainstorm space', wt);
    assert.equal(hook(SESSION_END, { cwd: wt, session_id: 'codex-end-e', hook_event_name: 'SessionEnd' }, {}).status, 0);
    assert.equal(lock(), 'ops brainstorm space');
  }
});

test('installer requires the composed Stop entrypoint before changing user hooks', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'orbit-stop-missing-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const dir = join(base, 'checkout/codex/hooks');
  mkdirSync(dir, { recursive: true });
  for (const name of ['session-start', 'session-end', 'pre-compact', 'pre-tool', 'inbox']) writeFileSync(join(dir, `${name}.mjs`), '');
  const result = codexHooksStep({ home: join(base, 'home'), orbit: join(base, 'checkout'), trust: false });
  assert.equal(result.status, 'FAIL');
  assert.match(result.detail, /missing .*stop-guard\.mjs/);
  assert.equal(existsSync(join(base, 'home/.codex/hooks.json')), false);
});
