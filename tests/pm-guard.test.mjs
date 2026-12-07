// identity-allow: tests command-string matching against `git commit` literals without running git
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { isSecretPath, judgePm, pmClaudeAllow, pmClaudeDeny, pmEditAllowed } from '../plugin/lib/pm-guard.mjs';

function makeScratch(t) {
  const base = mkdtempSync(join(tmpdir(), 'orbit-pm-guard-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const repo = join(base, 'repo');
  const ideas = join(base, 'ideas');
  mkdirSync(join(home, '.ssh'), { recursive: true });
  mkdirSync(join(home, '.aws'), { recursive: true });
  mkdirSync(join(home, '.config', 'gh'), { recursive: true });
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(ideas, { recursive: true });
  writeFileSync(join(home, '.ssh', 'id_ed25519'), 'secret\n');
  writeFileSync(join(repo, '.env'), 'SECRET=1\n');
  writeFileSync(join(repo, '.env.example'), 'SECRET=\n');
  writeFileSync(join(repo, 'src', 'app.mjs'), 'export const x = 1;\n');
  return { base, home, repo, ideas };
}

test('pm-guard is completely inactive outside ORBIT_SESSION_ROLE=pm', (t) => {
  const { home, repo, ideas } = makeScratch(t);
  const env = { HOME: home };
  assert.equal(judgePm({ tool: 'Edit', targets: [join(repo, 'src', 'app.mjs')], cwd: repo }, { ideas, home, env }), null);
  assert.equal(judgePm({ tool: 'Read', readPath: join(home, '.ssh', 'id_ed25519'), cwd: repo }, { ideas, home, env }), null);
  assert.equal(judgePm({ tool: 'Bash', command: 'git commit -m "hi"', cwd: repo }, { ideas, home, env }), null);
});

test('pm-guard confines edits across Claude, Codex, and Antigravity tools to .md files inside ideas/', (t) => {
  const { home, repo, ideas } = makeScratch(t);
  const env = { HOME: home, ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_IDEAS: ideas };
  const okNote = join(ideas, '2026-11-30-feature.md');
  const okNested = join(ideas, 'pm', 'DECISIONS.md');
  const badExt = join(ideas, 'script.mjs');
  const badOutside = join(repo, 'src', 'app.mjs');
  const escapeLink = join(ideas, 'escape.md');
  symlinkSync(badOutside, escapeLink);

  for (const tool of ['Edit', 'Write', 'apply_patch', 'write_file', 'edit_file', 'replace_file_content']) {
    assert.equal(judgePm({ tool, targets: [okNote], cwd: repo }, { ideas, home, env }), null, `${tool} allows ideas .md`);
    assert.equal(judgePm({ tool, targets: [okNested], cwd: repo }, { ideas, home, env }), null, `${tool} allows ideas/pm .md`);
    assert.match(judgePm({ tool, targets: [badExt], cwd: repo }, { ideas, home, env }) ?? '', /not a \.md file/);
    assert.match(judgePm({ tool, targets: [badOutside], cwd: repo }, { ideas, home, env }) ?? '', /outside the ideas folder/);
    assert.match(judgePm({ tool, targets: [escapeLink], cwd: repo }, { ideas, home, env }) ?? '', /outside the ideas folder/);
  }
  assert.equal(pmEditAllowed(okNote, { cwd: repo, ideas, env }).ok, true);
  assert.equal(pmEditAllowed('', { cwd: repo, ideas, env }).ok, false);
});

test('pm-guard denies reading secret/credential files while allowing normal repo files and .env.example', (t) => {
  const { home, repo, ideas } = makeScratch(t);
  const env = { HOME: home, ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_IDEAS: ideas };

  for (const tool of ['Read', 'read_file', 'view_file']) {
    assert.match(judgePm({ tool, readPath: join(home, '.ssh', 'id_ed25519'), cwd: repo }, { ideas, home, env }) ?? '', /denied/);
    assert.match(judgePm({ tool, readPath: join(home, '.aws', 'credentials'), cwd: repo }, { ideas, home, env }) ?? '', /denied/);
    assert.match(judgePm({ tool, readPath: join(home, '.config', 'gh', 'hosts.yml'), cwd: repo }, { ideas, home, env }) ?? '', /denied/);
    assert.match(judgePm({ tool, readPath: join(repo, '.env'), cwd: repo }, { ideas, home, env }) ?? '', /denied/);
    assert.match(judgePm({ tool, readPath: join(home, '.orbit', 'router', 'workers', 'google-sub', '.gemini', 'antigravity-cli', 'antigravity-oauth-token'), cwd: repo }, { ideas, home, env }) ?? '', /denied/, 'a worker home\'s file-store sign-in');
    assert.equal(judgePm({ tool, readPath: join(repo, '.env.example'), cwd: repo }, { ideas, home, env }), null);
    assert.equal(judgePm({ tool, readPath: join(repo, 'src', 'app.mjs'), cwd: repo }, { ideas, home, env }), null);
  }
  assert.equal(isSecretPath('~/.netrc', { cwd: repo, home, env }), true);
});

test('pm-guard blocks direct git/PR mutations and allows read-only orbit/git/gh inspection', (t) => {
  const { home, repo, ideas } = makeScratch(t);
  const env = { HOME: home, ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_IDEAS: ideas };

  for (const tool of ['Bash', 'run_command']) {
    for (const cmd of ['git commit -m "x"', 'git push origin main', 'git worktree add /tmp/wt', 'git switch -c feat/x', 'gh pr create --title x', 'gh pr merge 12', 'gh api -X PUT repos/o/r/pulls/12/merge']) {
      assert.ok(judgePm({ tool, command: cmd, cwd: repo }, { ideas, home, env }), `${tool} should block: ${cmd}`);
    }
    for (const cmd of ['orbit pm status --json', 'orbit pm health', 'orbit pm mint --title "x"', 'orbit socrates panel --file ideas/spec.md --require-all', 'orbit socrates panel check --file ideas/spec.md --require-rewrite', 'git status', 'git log -n 5', 'gh pr list', 'orbit wt clean -n']) {
      assert.equal(judgePm({ tool, command: cmd, cwd: repo }, { ideas, home, env }), null, `${tool} should allow: ${cmd}`);
    }
  }
});

test('pmClaudeAllow enables wide web access + read-only CLI while excluding mutating ops from auto-allow', () => {
  const allow = pmClaudeAllow('/tmp/ideas');
  assert.ok(allow.includes('WebSearch'));
  assert.ok(allow.includes('WebFetch(domain:*)'));
  assert.ok(allow.includes('Skill'));
  assert.ok(allow.includes('Edit(//tmp/ideas/**)'));
  assert.ok(allow.includes('Bash(orbit pm status*)'));
  assert.ok(allow.includes('Bash(orbit socrates panel*)'));
  assert.ok(allow.includes('Bash(orbit backlog ready*)'));
  assert.ok(allow.includes('Bash(orbit backlog refresh --summary*)'));
  assert.ok(allow.includes('Bash(orbit pr audit*)'));
  assert.ok(allow.includes('Bash(orbit land status*)'));
  assert.ok(!allow.some((r) => /orbit pm mint\b/.test(r)), 'orbit pm mint must prompt for approval');
  assert.ok(allow.every((r) => !r.includes('orbit drain') || r.includes('--check')), 'real orbit drain must not be auto-allowed');
  const deny = pmClaudeDeny();
  assert.ok(deny.includes('Read(~/.ssh)'));
  assert.ok(deny.includes('Read(**/.env*)'));
});


// A scratch main checkout whose .orbit/config.json carries `pm`, and a linked worktree whose own config may differ.
function adopted(t, pm) {
  const scratch = makeScratch(t);
  const env = hermeticEnv({ HOME: scratch.home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' });
  const git = (...a) => assert.equal(spawnExited('git', a, { cwd: scratch.repo, encoding: 'utf8', env }).status, 0, a.join(' '));
  mkdirSync(join(scratch.repo, '.orbit'), { recursive: true });
  const config = { orbit: 1, name: 'pm-fixture', branches: { base: 'main', protected: ['main'] }, paths: { ideas: scratch.ideas }, ...(pm ? { pm } : {}) };
  writeFileSync(join(scratch.repo, '.orbit', 'config.json'), JSON.stringify(config));
  writeFileSync(join(scratch.repo, '.gitignore'), '.env\n');
  git('init', '-q', '-b', 'main'); hermeticGit(scratch.repo);
  git('add', '-A');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-q', '-m', 'fixture');
  return { ...scratch, config };
}

test('pm.allowMerge false or absent: gh pr merge is refused, naming the flag', (t) => {
  for (const pm of [null, { allowMerge: false }, { allowDispatch: true, allowDrain: true }]) {
    const { home, repo, ideas } = adopted(t, pm);
    const env = { HOME: home, ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_IDEAS: ideas };
    const why = judgePm({ tool: 'Bash', command: 'gh pr merge 12 --merge --delete-branch', cwd: repo }, { ideas, home, env });
    assert.match(why ?? '', /gh pr merge.*pm\.allowMerge: true/, JSON.stringify(pm));
  }
});

test('pm.allowMerge true in the main checkout: any PR merges through gh pr merge, never with --admin or --bypass', (t) => {
  const { home, repo, ideas } = adopted(t, { allowMerge: true });
  const env = { HOME: home, ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_IDEAS: ideas };
  const judge = (command) => judgePm({ tool: 'Bash', command, cwd: repo }, { ideas, home, env });
  for (const cmd of ['gh pr merge 12', 'gh pr merge 12 --merge --delete-branch', 'gh pr merge 7 --auto --merge', 'gh pr merge https://github.com/o/r/pull/3 --squash']) {
    assert.equal(judge(cmd), null, `allows: ${cmd}`);
  }
  for (const cmd of ['gh pr merge 12 --admin', 'gh pr merge --admin 12 --merge', 'gh pr merge 12 --bypass', 'gh pr list && gh pr merge 12 --merge --admin']) {
    assert.match(judge(cmd) ?? '', /--admin`\/`--bypass` skips the required checks/, `refuses: ${cmd}`);
  }
  // The rest of the orchestrator's limits are unchanged by the grant.
  for (const cmd of ['gh pr create --title x', 'git commit -m "x"', 'git push origin feat/x', 'git worktree add /tmp/wt', 'git checkout -b feat/x', 'gh api -X PUT repos/o/r/pulls/12/merge']) {
    assert.ok(judge(cmd), `still refuses: ${cmd}`);
  }
  assert.match(judgePm({ tool: 'Edit', targets: [join(repo, 'src', 'app.mjs')], cwd: repo }, { ideas, home, env }) ?? '', /outside the ideas folder/);
  assert.match(judgePm({ tool: 'Read', readPath: join(repo, '.env'), cwd: repo }, { ideas, home, env }) ?? '', /denied/);
});

test('pm.allowMerge is read from the main checkout: a worktree that sets it grants nothing', (t) => {
  const { home, repo, ideas, config } = adopted(t, null);
  const linked = join(repo, '..', 'linked');
  assert.equal(spawnExited('git', ['-C', repo, 'worktree', 'add', '-q', '--detach', linked], { encoding: 'utf8', env: hermeticEnv({ HOME: home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' }) }).status, 0);
  writeFileSync(join(linked, '.orbit', 'config.json'), JSON.stringify({ ...config, pm: { allowMerge: true } }));
  const env = { HOME: home, ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_IDEAS: ideas };
  assert.match(judgePm({ tool: 'Bash', command: 'gh pr merge 12', cwd: linked }, { ideas, home, env }) ?? '', /pm\.allowMerge/);
  // A config the guard cannot load is no grant.
  writeFileSync(join(repo, '.orbit', 'config.json'), '{ not json');
  assert.match(judgePm({ tool: 'Bash', command: 'gh pr merge 12', cwd: repo }, { ideas, home, env }) ?? '', /pm\.allowMerge/);
});

test('pmClaudeAllow emits the dispatch, drain and merge rules only for the flags that are true', () => {
  const has = (allow, re) => allow.some((r) => re.test(r));
  const off = pmClaudeAllow('/tmp/ideas', { allowDispatch: false, allowDrain: false, allowMerge: false });
  assert.deepEqual(off, pmClaudeAllow('/tmp/ideas'), 'absent and false are the same');
  assert.ok(!has(off, /orbit dispatch/) && !has(off, /gh pr merge/));
  assert.ok(off.every((r) => !r.includes('orbit drain') || r.includes('--check')));
  const strings = pmClaudeAllow('/tmp/ideas', { allowDispatch: 'true', allowDrain: 1, allowMerge: 'yes' });
  assert.deepEqual(strings, off, 'only a literal true enables a rule');
  const dispatch = pmClaudeAllow('/tmp/ideas', { allowDispatch: true });
  assert.ok(dispatch.includes('Bash(orbit dispatch * --headless*)'));
  assert.ok(!has(dispatch, /gh pr merge/) && dispatch.every((r) => !r.includes('orbit drain') || r.includes('--check')));
  const drain = pmClaudeAllow('/tmp/ideas', { allowDrain: true });
  assert.ok(drain.includes('Bash(orbit drain *)'));
  assert.ok(!has(drain, /orbit dispatch|gh pr merge/));
  const merge = pmClaudeAllow('/tmp/ideas', { allowMerge: true });
  assert.ok(merge.includes('Bash(gh pr merge *)'));
  assert.ok(!has(merge, /orbit dispatch/) && merge.every((r) => !r.includes('orbit drain') || r.includes('--check')));
  assert.ok(!has(pmClaudeAllow('/tmp/ideas', { allowDispatch: true, allowDrain: true, allowMerge: true }), /gh pr create|git (commit|push)/));
});

const CONV = '8f83ef0e-f7bc-4f65-9964-d3d4be40ab55';
const OTHER_CONV = '1b2c3d4e-0000-4aaa-8bbb-123456789abc';

function brain(t) {
  const s = makeScratch(t);
  const root = join(s.home, '.gemini', 'antigravity-cli', 'brain');
  const own = join(root, CONV);
  mkdirSync(join(own, '.system_generated', 'logs'), { recursive: true });
  mkdirSync(join(own, 'scratch'), { recursive: true });
  mkdirSync(join(root, OTHER_CONV), { recursive: true });
  symlinkSync(join(s.repo, 'src', 'app.mjs'), join(own, 'escape.md'));
  return { ...s, own, other: join(root, OTHER_CONV) };
}

test('pm-guard allows Antigravity plan artifacts only as top-level .md files in the session\'s own brain/<conversationId>/', (t) => {
  const { home, repo, ideas, own, other } = brain(t);
  const env = { HOME: home, ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_IDEAS: ideas };
  const write = (target, conversationId = CONV) => judgePm({ tool: 'write_file', targets: [target], cwd: repo, conversationId }, { ideas, home, env });
  assert.equal(write(join(own, 'implementation_plan.md')), null, 'own conversation plan artifact');
  assert.equal(write(join(ideas, 'note.md')), null, 'the ideas folder still works alongside it');
  for (const [target, conversationId, why] of [
    [join(own, 'implementation_plan.md'), null, 'absent conversationId (Claude, Codex)'],
    [join(own, 'implementation_plan.md'), 'antigravity', 'non-UUID conversationId'],
    [join(own, 'implementation_plan.md'), `${CONV}/../${CONV}`, 'conversationId with a path in it'],
    [join(other, 'plan.md'), CONV, "another conversation's folder"],
    [join(own, 'evil.mjs'), CONV, 'a non-.md file'],
    [join(own, '.system_generated', 'logs', 'transcript.md'), CONV, '.system_generated/'],
    [join(own, 'scratch', 'x.md'), CONV, 'scratch/'],
    [join(own, 'escape.md'), CONV, 'a symlink resolving outside the folder'],
    [join(own, '..', 'plan.md'), CONV, 'the brain folder itself'],
  ]) assert.match(write(target, conversationId) ?? '', /PM guard: .*(outside the ideas folder|not a \.md file)/, why);
});

test('pm-guard refuses a conversation folder that is itself a symlink out of brain/', (t) => {
  const { home, repo, ideas } = makeScratch(t);
  const root = join(home, '.gemini', 'antigravity-cli', 'brain');
  mkdirSync(root, { recursive: true });
  symlinkSync(join(repo, 'src'), join(root, CONV));
  const env = { HOME: home, ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_IDEAS: ideas };
  const why = judgePm({ tool: 'write_file', targets: [join(root, CONV, 'plan.md')], cwd: repo, conversationId: CONV }, { ideas, home, env });
  assert.match(why ?? '', /outside the ideas folder/);
});

test('Antigravity pre-tool hook passes its conversationId to the PM guard', (t) => {
  const { home, repo, ideas, own, other } = brain(t);
  const env = hermeticEnv({ HOME: home, ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_IDEAS: ideas });
  const hook = (Path, conversationId) => {
    const r = spawnExited(process.execPath, [new URL('../plugin/antigravity/orbit/hooks/pre-tool.mjs', import.meta.url).pathname], {
      input: JSON.stringify({ cwd: repo, conversationId, toolCall: { name: 'write_file', args: { Path, Content: '# plan\n' } } }), encoding: 'utf8', env,
    });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  assert.equal(hook(join(own, 'implementation_plan.md'), CONV).decision, 'allow');
  for (const [Path, conversationId] of [[join(own, 'implementation_plan.md'), undefined], [join(other, 'plan.md'), CONV], [join(own, 'scratch', 'x.md'), CONV]]) {
    const out = hook(Path, conversationId);
    assert.equal(out.decision, 'deny', `${Path} (${conversationId})`);
    assert.match(out.reason, /PM guard/);
  }
});
