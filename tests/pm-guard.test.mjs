// identity-allow: tests command-string matching against `git commit` literals without running git
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
    assert.equal(judgePm({ tool, readPath: join(repo, '.env.example'), cwd: repo }, { ideas, home, env }), null);
    assert.equal(judgePm({ tool, readPath: join(repo, 'src', 'app.mjs'), cwd: repo }, { ideas, home, env }), null);
  }
  assert.equal(isSecretPath('~/.netrc', { cwd: repo, home, env }), true);
});

test('pm-guard blocks direct git/PR mutations and allows read-only orbit/git/gh inspection', (t) => {
  const { home, repo, ideas } = makeScratch(t);
  const env = { HOME: home, ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_IDEAS: ideas };

  for (const tool of ['Bash', 'run_command']) {
    for (const cmd of ['git commit -m "x"', 'git push origin main', 'git worktree add /tmp/wt', 'git switch -c feat/x', 'gh pr create --title x', 'gh pr merge 12']) {
      assert.ok(judgePm({ tool, command: cmd, cwd: repo }, { ideas, home, env }), `${tool} should block: ${cmd}`);
    }
    for (const cmd of ['orbit pm status --json', 'orbit pm health', 'orbit pm mint --title "x"', 'git status', 'git log -n 5', 'gh pr list', 'orbit wt clean -n']) {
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
