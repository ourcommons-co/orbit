import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import { changeProblems, foldFragments, fragmentProblems, unreleasedSection } from '../ops/changelog.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const ROOT = join(import.meta.dirname, '..');
const LOG = '# Changelog\n\nIntro.\n\n## [Unreleased]\n\n- Loose.\n\n### Added\n\n- Older.\n\n## [1.0.0]\n\n- Shipped.\n';
const FOLDED = '# Changelog\n\nIntro.\n\n## [Unreleased]\n\n- Loose.\n\n- a one.\n\n- b two.\n  more.\n\n### Added\n\n- Older.\n\n## [1.0.0]\n\n- Shipped.\n';
const README = 'Fragments live here.\n';

/** A scratch repository on `main` holding these files, committed; run its command under a temporary HOME. */
function repo(t, files) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'changelog-')));
  const home = mkdtempSync(join(tmpdir(), 'changelog-home-'));
  t.after(() => { rmSync(dir, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true }); });
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, env, encoding: 'utf8' }).trim();
  const write = (changes) => {
    for (const [path, text] of Object.entries(changes)) {
      if (text === null) { rmSync(join(dir, path)); continue; }
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
  };
  const commit = (changes) => { write(changes); git('add', '-A'); git('commit', '-qm', 'change', '--allow-empty'); };
  git('init', '-q', '-b', 'main'); hermeticGit(dir, { env });
  commit(files);
  const orbit = (...args) => spawnExited('bash', [join(ROOT, 'bin/orbit'), 'changelog', ...args], { cwd: dir, env, encoding: 'utf8' });
  return { dir, git, commit, write, orbit, read: path => readFileSync(join(dir, path), 'utf8') };
}
const branch = (t, files) => { const r = repo(t, files); r.git('switch', '-qc', 'work'); return r; };
const settled = { 'CHANGELOG.md': LOG, 'changelog.d/README.md': README };

test('fragmentProblems accepts one bullet with continuation lines', () => {
  assert.deepEqual(fragmentProblems('t-1.md', '- One bullet\n  over two lines.\n'), []);
});

test('fragmentProblems refuses a second bullet, a blank line, prose and a name that is not a task id', () => {
  assert.match(fragmentProblems('t-1.md', '- One.\n- Two.\n')[0], /one bullet/);
  assert.match(fragmentProblems('t-1.md', '- One.\n\n  Two.\n')[0], /one bullet/);
  assert.match(fragmentProblems('t-1.md', 'Prose.\n')[0], /starts with one/);
  assert.match(fragmentProblems('t-1.md', '')[0], /starts with one/);
  assert.match(fragmentProblems('T-1.md', '- One.\n')[0], /lowercase/);
  assert.match(fragmentProblems('sub/t-1.md', '- One.\n')[0], /lowercase/);
});

test('foldFragments puts bullets, sorted by name, after the loose bullets and before the first subheading', () => {
  assert.equal(foldFragments(LOG, [{ name: 'b.md', text: '- b two.\n  more.\n' }, { name: 'a.md', text: '- a one.\n' }]), FOLDED);
});

test('foldFragments fills an empty [Unreleased], at the end of the file or before the next version', () => {
  assert.equal(foldFragments('## [Unreleased]\n', [{ name: 'a.md', text: '- a.\n' }]), '## [Unreleased]\n\n- a.\n');
  assert.equal(foldFragments('## [Unreleased]\n\n## [1.0.0]\n', [{ name: 'a.md', text: '- a.\n' }]), '## [Unreleased]\n\n- a.\n\n## [1.0.0]\n');
});

test('unreleasedSection stops at the next version and is null with no heading', () => {
  assert.doesNotMatch(unreleasedSection(LOG), /Shipped/);
  assert.match(unreleasedSection(LOG), /### Added\n\n- Older/);
  assert.equal(unreleasedSection('# Changelog\n'), null);
});

test('changeProblems ignores a repository with no folder on either side', () => {
  const side = changelog => ({ hasFolder: false, changelog, fragments: [] });
  assert.deepEqual(changeProblems(side(LOG), side(LOG.replace('Loose', 'Edited'))), []);
});

test('changeProblems still refuses a direct edit in a change that deletes the folder', () => {
  const problems = changeProblems({ hasFolder: true, changelog: LOG, fragments: [] }, { hasFolder: false, changelog: LOG.replace('Loose', 'Edited'), fragments: [] });
  assert.match(problems[0], /edited directly/);
});

test('changeProblems refuses a changelog that lost its [Unreleased] heading', () => {
  const problems = changeProblems({ hasFolder: true, changelog: LOG, fragments: [] }, { hasFolder: true, changelog: '# Changelog\n', fragments: [] });
  assert.match(problems[0], /edited directly/);
});

test('compile folds the fragments into [Unreleased], deletes them and keeps the README', (t) => {
  const r = repo(t, { ...settled, 'changelog.d/b.md': '- b two.\n  more.\n', 'changelog.d/a.md': '- a one.\n' });
  const run = r.orbit('compile');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /folded 2 fragments/);
  assert.equal(r.read('CHANGELOG.md'), FOLDED);
  assert.equal(existsSync(join(r.dir, 'changelog.d/a.md')), false);
  assert.equal(existsSync(join(r.dir, 'changelog.d/b.md')), false);
  assert.equal(r.read('changelog.d/README.md'), README);
});

test('compile with no fragments changes nothing', (t) => {
  const r = repo(t, settled);
  const run = r.orbit('compile');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /nothing to do/);
  assert.equal(r.git('status', '--porcelain'), '');
});

test('compile leaves a hidden file the operating system dropped in the folder alone', (t) => {
  const r = repo(t, { ...settled, 'changelog.d/a.md': '- a one.\n', 'changelog.d/.DS_Store': 'finder' });
  const run = r.orbit('compile');
  assert.equal(run.status, 0, run.stderr);
  assert.equal(r.read('changelog.d/.DS_Store'), 'finder');
});

test('compile refuses a malformed fragment and writes nothing', (t) => {
  const r = repo(t, { ...settled, 'changelog.d/a.md': '- a one.\n', 'changelog.d/b.md': '- b.\n- c.\n' });
  const run = r.orbit('compile');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /changelog\.d\/b\.md: a fragment is one bullet/);
  assert.match(run.stderr, /nothing written/);
  assert.equal(r.git('status', '--porcelain'), '');
});

test('compile refuses a changelog with no [Unreleased] heading and keeps the fragments', (t) => {
  const r = repo(t, { 'CHANGELOG.md': '# Changelog\n', 'changelog.d/README.md': README, 'changelog.d/a.md': '- a.\n' });
  const run = r.orbit('compile');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no ## \[Unreleased\] heading/);
  assert.equal(r.git('status', '--porcelain'), '');
});

test('compile refuses a repository with no changelog', (t) => {
  const r = repo(t, { 'changelog.d/a.md': '- a.\n' });
  const run = r.orbit('compile');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no CHANGELOG\.md/);
});

test('check passes a pull request that adds a fragment', (t) => {
  const r = branch(t, settled);
  r.commit({ 'changelog.d/t-1.md': '- One.\n' });
  const run = r.orbit('check', '--base', 'main');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /changelog check: ok/);
});

test('check fails a pull request that edits [Unreleased] directly, even with a fragment beside it', (t) => {
  const r = branch(t, settled);
  r.commit({ 'CHANGELOG.md': LOG.replace('- Loose.', '- Loose.\n\n- Direct.'), 'changelog.d/t-1.md': '- One.\n' });
  const run = r.orbit('check', '--base', 'main');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /\[Unreleased\] was edited directly/);
  assert.match(run.stderr, /changelog\.d\/<task-id>\.md/);
});

test('check fails a direct edit while only the README keeps the folder', (t) => {
  const r = branch(t, settled);
  r.commit({ 'CHANGELOG.md': LOG.replace('Older', 'Reworded') });
  assert.equal(r.orbit('check', '--base', 'main').status, 1);
});

test('check passes a change to the changelog outside [Unreleased]', (t) => {
  const r = branch(t, settled);
  r.commit({ 'CHANGELOG.md': LOG.replace('Intro.', 'A new intro.').replace('Shipped', 'Reworded') });
  assert.equal(r.orbit('check', '--base', 'main').status, 0);
});

test('check passes a real compile of fragments the base already held', (t) => {
  const r = branch(t, { ...settled, 'changelog.d/a.md': '- a one.\n', 'changelog.d/b.md': '- b two.\n  more.\n' });
  assert.equal(r.orbit('compile').status, 0);
  r.commit({});
  const run = r.orbit('check', '--base', 'main');
  assert.equal(run.status, 0, run.stderr);
});

test('check fails a compile with a direct edit smuggled in', (t) => {
  const r = branch(t, { ...settled, 'changelog.d/a.md': '- a one.\n' });
  assert.equal(r.orbit('compile').status, 0);
  r.commit({ 'CHANGELOG.md': r.read('CHANGELOG.md').replace('- a one.', '- a one.\n\n- Smuggled.') });
  const run = r.orbit('check', '--base', 'main');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /edited directly/);
});

test('check fails a pull request that adds a malformed fragment', (t) => {
  const r = branch(t, settled);
  r.commit({ 'changelog.d/t-1.md': 'Not a bullet.\n' });
  const run = r.orbit('check', '--base', 'main');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /changelog\.d\/t-1\.md: a fragment starts with one/);
});

test('check on a branch behind main does not count what main compiled meanwhile', (t) => {
  const r = branch(t, { ...settled, 'changelog.d/a.md': '- a one.\n' });
  r.commit({ 'changelog.d/t-1.md': '- One.\n' });
  r.git('switch', '-q', 'main');
  assert.equal(r.orbit('compile').status, 0);
  r.commit({});
  r.git('switch', '-q', 'work');
  const run = r.orbit('check', '--base', 'main');
  assert.equal(run.status, 0, run.stderr);
});

test('check on the merge checkout CI sees compares the merge with its first parent', (t) => {
  const r = branch(t, settled);
  r.commit({ 'CHANGELOG.md': LOG.replace('- Loose.', '- Direct.') });
  r.git('switch', '-q', 'main');
  r.commit({ 'changelog.d/other.md': '- Other.\n' });
  r.git('merge', '-q', '--no-ff', '-m', 'merge', 'work');
  const run = r.orbit('check', '--base', 'HEAD^1');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /edited directly/);
});

test('check reports an unreadable revision and refuses bad arguments with exit 2', (t) => {
  const r = branch(t, settled);
  const bad = r.orbit('check', '--base', 'no-such-rev');
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /no-such-rev/);
  assert.equal(r.orbit('check').status, 2);
  assert.equal(r.orbit('nonsense').status, 2);
  assert.match(r.orbit('compile', '--extra').stderr, /usage: orbit changelog/);
});

test('every pull request runs the check in the scope job, against the merge checkout\'s base', () => {
  const workflow = parse(readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8'));
  const step = workflow.jobs.scope.steps.find(s => s.run?.includes('ops/changelog.mjs check'));
  assert.equal(step.if, "github.event_name == 'pull_request'");
  assert.match(step.run, /--base HEAD\^1/);
});

test('the repository holds its own folder and AGENTS.md sends a change to it', () => {
  assert.ok(existsSync(join(ROOT, 'changelog.d/README.md')));
  assert.match(readFileSync(join(ROOT, 'AGENTS.md'), 'utf8').split('## Making a change')[1], /changelog\.d\//);
});
