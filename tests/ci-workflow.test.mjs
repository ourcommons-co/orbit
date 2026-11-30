// The CI workflow (.github/workflows/test.yml): a pull request whose changes all sit under backlog/ skips the heavy
// matrix and runs backlog lint, scan and doc integrity; an exact merge/head tree match on a main push reuses PR evidence.
// Other changes and every merge-queue group run the matrix. The scope step's own script is run here against a scratch repository, the way the runner runs it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { proofFacts, ambiguous } from './helpers/proof-fixture.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import * as verdict from '../chain/base-verdict.mjs';
import { spawnExited, exited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const wf = parse(readFileSync(join(ROOT, '.github', 'workflows', 'test.yml'), 'utf8'));
const scopeStep = wf.jobs.scope.steps.find((s) => s.id === 'scope');

function copyReadAudit(dir) {
  for (const file of ['tests/helpers/backlog-read-audit.mjs', 'chain/base-verdict.mjs',
    ...['config.mjs', 'builtin-backlog.mjs', 'pronunciation.mjs', 'state.mjs', 'paths.mjs', 'installed.mjs', 'design-map-domains.mjs'].map(f => `plugin/lib/${f}`)]) {
    mkdirSync(join(dir, file, '..'), { recursive: true }); cpSync(join(ROOT, file), join(dir, file));
  }
}

/**
 * Run the scope step's script for an event, in a repository whose head commit changes files; returns its output.
 * For a push, `before` is what GitHub reports as the commit before the push: the base (default), 'zeros' (a new
 * branch or a force push), 'unknown' (a commit this repository does not have) or 'head' (an empty diff).
 * `land` makes the push one that creates a lander's batch branch (before all zeros): 'readable' leaves origin/main on the
 * base, so the merge base is found; 'unreadable' leaves the checkout with no such ref.
 */
function scopeOf(t, event, files, { before, merge = false, movedBase = false, badProof, reuse = true, tests = {}, moves = [], land = null, changedFiles } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.gitconfig') }; // path-allow: bash, git and node execute workflow snippets against scratch repositories
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = CI Test\n\temail = ci@example.invalid\n[commit]\n\tgpgsign = false\n');
  const repo = join(dir, 'repo');
  const git = (...a) => { const r = spawnExited('git', ['-C', repo, ...a], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  mkdirSync(repo);
  git('init', '-q', '-b', 'main'); hermeticGit(repo);
  writeFileSync(join(repo, 'README.md'), 'base\n');
  mkdirSync(join(repo, '.orbit')); mkdirSync(join(repo, '.github/workflows'), { recursive: true });
  writeFileSync(join(repo, '.orbit/config.json'), JSON.stringify({ ci: { reuse } }));
  writeFileSync(join(repo, '.github/workflows/test.yml'), 'name: test\n');
  for (const [p, text] of Object.entries(tests)) { mkdirSync(join(repo, p, '..'), { recursive: true }); writeFileSync(join(repo, p), text); }
  for (const [from] of moves) { mkdirSync(join(repo, from, '..'), { recursive: true }); writeFileSync(join(repo, from), 'export const moved = 1;\n'); }
  git('add', '-A'); git('commit', '-q', '-m', 'base');
  let base = git('rev-parse', 'HEAD');
  if (merge) git('switch', '-q', '-c', 'topic');
  for (const f of files) { mkdirSync(join(repo, f, '..'), { recursive: true }); writeFileSync(join(repo, f), 'changed\n'); }
  for (const [from, to] of moves) { mkdirSync(join(repo, to, '..'), { recursive: true }); git('mv', from, to); }
  git('add', '-A'); git('commit', '-q', '--allow-empty', '-m', 'change');
  const head = git('rev-parse', 'HEAD');
  if (merge) {
    git('switch', '-q', 'main');
    if (movedBase) {
      writeFileSync(join(repo, 'base-moved.txt'), 'new base content\n');
      git('add', '-A'); git('commit', '-q', '-m', 'base moved');
      base = git('rev-parse', 'HEAD');
    }
    git('merge', '-q', '--no-ff', 'topic', '-m', 'merge topic');
    assert.equal(git('rev-parse', 'HEAD^2'), head);
    assert.equal(git('rev-parse', 'HEAD^{tree}') === git('rev-parse', 'HEAD^2^{tree}'), !movedBase);
  }
  const sha = git('rev-parse', 'HEAD');
  if (land === 'readable') git('update-ref', 'refs/remotes/origin/main', base);
  const f = proofFacts(); f.runs[0].head_sha = head; f.runAfter.head_sha = head; for (const a of f.attempts) a.head_sha = head;
  for (const j of f.jobPages[0].jobs) j.head_sha = head;
  Object.assign(f.record, { head_sha: head, base_sha: base, merge_sha: sha,
    tested_tree: git('rev-parse', 'HEAD^{tree}'), workflow_blob: git('rev-parse', 'HEAD:.github/workflows/test.yml') });
  if (badProof) badProof(f);
  mkdirSync(join(repo, 'plugin/lib'), { recursive: true });
  for (const name of ['config.mjs', 'builtin-backlog.mjs', 'pronunciation.mjs', 'state.mjs', 'paths.mjs', 'installed.mjs', 'design-map-domains.mjs']) cpSync(join(ROOT, 'plugin/lib', name), join(repo, 'plugin/lib', name));
  mkdirSync(join(repo, 'chain'));
  writeFileSync(join(repo, 'chain/base-verdict.mjs'), readFileSync(join(ROOT, 'chain/base-verdict.mjs')));
  mkdirSync(join(dir, 'bin')); writeFileSync(join(dir, 'facts.json'), JSON.stringify(f));
  writeFileSync(join(dir, 'bin/gh'), `#!/usr/bin/env node
const fs=require('fs'),p=require('path'),a=process.argv.slice(2),f=JSON.parse(fs.readFileSync(p.join(process.env.HOME,'facts.json')));let d;
if(a[0]==='repo'){console.log('example/project');process.exit(0);}
if(a[1]==='download'){fs.writeFileSync(p.join(a[a.indexOf('--dir')+1],'tested-tree.json'),JSON.stringify(f.record));process.exit(0);}
const u=a[1];if(u.includes('/workflows/'))d={total_count:f.runs.length,workflow_runs:f.runs};else if(u.includes('/artifacts'))d={total_count:f.artifacts.length,artifacts:f.artifacts};else if(u.includes('/jobs'))d=f.jobPages[0];else if(/attempts\\/\\d+$/.test(u))d=f.attempts[Number(u.split('/').pop())-1];else d=f.runAfter;console.log(JSON.stringify(d));
`, { mode: 0o755 });
  env.PATH = `${join(dir, 'bin')}:${env.PATH}`;
  const befores = { zeros: '0'.repeat(40), unknown: '0123456789abcdef0123456789abcdef01234567', head };
  const out = join(dir, 'output');
  writeFileSync(out, '');
  const script = join(dir, 'step.sh');
  writeFileSync(script, scopeStep.run);
  // the runner's own bash invocation for a run step
  const r = spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], {
    cwd: repo, encoding: 'utf8',
    env: { ...env, GITHUB_OUTPUT: out, EVENT: event, BASE: event === 'pull_request' ? base : '', HEAD: event === 'pull_request' ? head : '',
      BEFORE: event === 'push' ? (land ? befores.zeros : before ? befores[before] : base) : '', SHA: event === 'push' ? sha : '',
      REF: land ? 'refs/heads/land/b-0123456789ab' : 'refs/heads/main', DEFAULT_BRANCH: 'main' },
  });
  assert.equal(r.status, 0, r.stderr);
  const outputs = Object.fromEntries(readFileSync(out, 'utf8').trim().split('\n').map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
  if (changedFiles) assert.deepEqual(JSON.parse(outputs.changed_files), changedFiles);
  if (f.runs[0].diagnostic) {   // oversized raw facts: printed in the scope log, never carried in the output
    assert.ok(!outputs.proof.includes(f.runs[0].diagnostic), 'the output carries the compact proof only');
    assert.ok(r.stdout.includes(f.runs[0].diagnostic), 'the scope log prints the raw facts in full');
  }
  if (outputs.proven === 'true') assert.equal(JSON.parse(outputs.proof).proven, true);
  return `backlog_only=${outputs.backlog_only}\nproven=${outputs.proven}`;
}

test('pushes run only on main and land/**, pull requests on every branch, and a merge queue runs the same checks', () => {
  assert.deepEqual(wf.on.push, { branches: ['main', 'land/**'] });
  assert.ok('pull_request' in wf.on);
  assert.ok('merge_group' in wf.on, 'a merge queue, once enabled, needs the checks to run on its groups');
});

test('CH-MV7HZZSETTUQ: a new run on a pull request cancels the one in progress; on main every merge commit keeps its own run and none queues behind another', () => {
  // On main the group is the commit, so a merge never waits for the previous merge's run (11 of a unit's 22 CI
  // minutes in program 2026-10-11-3) and never cancels it: the next unit's green-base gate reads the run on the
  // merge commit (BF-MV3V41DJK1ZV: a boundary PR landed minutes after a unit's and cancelled it, and the unit after
  // stopped with base-red). Cancelling a merge-group run would eject its pull request from the queue.
  assert.equal(wf.concurrency.group, "${{ github.workflow }}-${{ (github.event_name == 'schedule' || github.event_name == 'workflow_dispatch') && 'macos-full' || github.ref == 'refs/heads/main' && github.sha || github.ref }}");
  assert.equal(wf.concurrency['cancel-in-progress'], "${{ github.event_name == 'pull_request' }}");
});

test('a backlog-only change still runs the generality and secret scan, so a home path or key in a task fails its own PR', () => {
  // Backlog-only runs skip the matrix that carries tests/scan.test.mjs; without this step a task file naming a home
  // folder merged green and turned the next unrelated pull request red (Einstein signal-scan P1, 2026-10-15).
  const runs = wf.jobs.backlog.steps.map(s => s.run ?? '');
  const scan = wf.jobs.backlog.steps.find(s => s.name === 'generality and secret scan');
  assert.equal(wf.jobs.scope.outputs.changed_files, '${{ steps.scope.outputs.changed_files }}');
  assert.deepEqual(scan.env, { CHANGED_FILES: '${{ needs.scope.outputs.changed_files }}' });
  assert.equal(scan.run, 'printf \'%s\' "$CHANGED_FILES" > "$RUNNER_TEMP/backlog-scan-files.json"\nORBIT_SCAN_FILES="$RUNNER_TEMP/backlog-scan-files.json" node --test tests/scan.test.mjs\n');
  assert.equal(scan.if, undefined, 'the scan always runs on the backlog path');
  assert.equal(scan['continue-on-error'], undefined);
  const full = wf.jobs.test.steps.find(s => s.name === 'scan for project-specific names and secrets');
  assert.equal(full.run.trim(), 'node --test tests/scan.test.mjs');
  assert.equal(full.env?.ORBIT_SCAN_FILES, undefined, 'the matrix keeps the whole-repository scan');
  assert.ok(runs.some(r => /ops\/backlog_cli\.mjs lint/.test(r)), 'and still runs the backlog lint');
});

test('scope carries every changed file from its classification diff on PRs and both push forms', t => {
  const files = ['backlog/a task=1.md', 'backlog/b.md'];
  for (const [event, options] of [['pull_request', {}], ['push', {}], ['push', { land: 'readable' }]]) {
    assert.equal(scopeOf(t, event, files, { ...options, changedFiles: files }), 'backlog_only=true\nproven=false');
  }
  scopeOf(t, 'push', files, { before: 'unknown', changedFiles: [] });
  scopeOf(t, 'pull_request', [], { moves: [['backlog/old.md', 'backlog/new.md']], changedFiles: ['backlog/new.md', 'backlog/old.md'] });
});

test('scope carries an empty list for an oversized diff so the backlog scanner falls back to the full scan', t => {
  const files = Array.from({ length: 400 }, (_, i) => `backlog/${'x'.repeat(170)}-${i}.md`);
  assert.equal(scopeOf(t, 'pull_request', files, { changedFiles: [] }), 'backlog_only=true\nproven=false');
});

test('the backlog job rejects deletion of a task whose id only its doc names', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-doc-task-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const id = `BF-${'Z8'.repeat(6)}`, file = `backlog/${id.toLowerCase()}.md`;
  const reader = `import {test} from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync,existsSync} from 'node:fs';
    test('doc task integrity',()=>{ const id=readFileSync('docs/tasks.md','utf8').trim(); assert.ok(existsSync('backlog/'+id.toLowerCase()+'.md')); });`;
  const initial = { 'docs/tasks.md': id, [file]: 'task', 'ops/backlog_cli.mjs': 'console.log("lint ok")',
    'tests/scan.test.mjs': "import {test} from 'node:test';test('scan',()=>{});",
    'tests/operator-docs.test.mjs': reader,
    'tests/static-safety.test.mjs': reader };
  for (const [p, text] of Object.entries(initial)) { mkdirSync(join(dir, p, '..'), { recursive: true }); writeFileSync(join(dir, p), text); }
  mkdirSync(join(dir, 'chain')); cpSync(join(ROOT, 'chain/base-verdict.mjs'), join(dir, 'chain/base-verdict.mjs'));
  mkdirSync(join(dir, 'plugin/lib'), { recursive: true });
  for (const name of ['config.mjs', 'builtin-backlog.mjs', 'pronunciation.mjs', 'state.mjs', 'paths.mjs', 'installed.mjs', 'design-map-domains.mjs']) cpSync(join(ROOT, 'plugin/lib', name), join(dir, 'plugin/lib', name));
  assert.equal(scopeOf(t, 'pull_request', [file], { tests: { 'docs/tasks.md': id, 'tests/doc-reader.test.mjs': reader } }), 'backlog_only=true\nproven=false');
  const script = wf.jobs.backlog.steps.filter(s => s.run && !s.run.startsWith('npm ')).map(s => s.run).join('\n');
  const run = () => spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
    cwd: dir, env: { PATH: process.env.PATH, HOME: dir, RUNNER_TEMP: dir, CHANGED_FILES: '[]' }, encoding: 'utf8', // path-allow: bash, git and node execute workflow snippets against scratch repositories
  });
  let r = run(); assert.equal(r.status, 0, r.stdout + r.stderr);
  rmSync(join(dir, file)); r = run(); assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /not ok/);
});

test('no workflow is skipped by a paths filter: the jobs gate themselves, so a required check never sits pending', () => {
  for (const [event, conf] of Object.entries(wf.on)) {
    assert.ok(!conf?.paths && !conf?.['paths-ignore'], `${event} has a paths filter`);
  }
  assert.equal(wf.jobs.backlog.if, "needs.scope.outputs.backlog_only == 'true'");
  assert.equal(wf.jobs.test.if, "(github.event_name == 'push' || github.event_name == 'merge_group' || (github.event_name == 'pull_request' && needs.scope.outputs.fall_open != 'false')) && needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.proven != 'true'");
});

test('a pull request whose changes all sit under backlog/ is backlog-only; any other change, or a merge group, is not', (t) => {
  assert.equal(wf.jobs.scope.outputs.backlog_only, '${{ steps.scope.outputs.backlog_only }}');
  assert.equal(scopeStep.env.EVENT, '${{ github.event_name }}');
  assert.equal(scopeStep.env.BASE, '${{ github.event.pull_request.base.sha }}');
  assert.equal(scopeStep.env.HEAD, '${{ github.event.pull_request.head.sha }}');
  assert.equal(wf.jobs.scope.steps.find((s) => s.uses?.startsWith('actions/checkout'))?.with?.['fetch-depth'], 0);
  assert.equal(scopeOf(t, 'pull_request', ['backlog/t-aaaaaaaaaaaa.md', 'backlog/archive/t-bbbbbbbbbbbb.md']), 'backlog_only=true\nproven=false');
  assert.equal(scopeOf(t, 'pull_request', ['backlog/t-aaaaaaaaaaaa.md', 'ops/backlog_cli.mjs']), 'backlog_only=false\nproven=false');
  assert.equal(scopeOf(t, 'pull_request', ['docs/backlog/t-aaaaaaaaaaaa.md']), 'backlog_only=false\nproven=false', 'only the top-level backlog/');
  assert.equal(scopeOf(t, 'merge_group', ['backlog/t-aaaaaaaaaaaa.md']), 'backlog_only=false\nproven=false', 'a merge group always runs the matrix');
});

// BF-MVF5W26G1LBN: a suite test that reads one of the repository's own task files makes that task suite input, so
// a change to it runs the matrix, not lint and scan alone. A test names the task by its id or its file name.
test('a backlog-only change to a task file a suite test names runs the matrix; an unnamed task keeps the fast path', (t) => {
  const reads = { 'tests/docs.test.mjs': "assert.match(readFileSync('backlog/t-aaaaaaaaaaaa.md', 'utf8'), /status: BLOCKED/);\n" };
  const byId = { 'tests/spec.test.mjs': "// the design record of T-BBBBBBBBBBBB, open or archived\n" };
  for (const event of ['pull_request', 'push']) {
    assert.equal(scopeOf(t, event, ['backlog/t-aaaaaaaaaaaa.md'], { tests: reads }), 'backlog_only=false\nproven=false', `${event}: read by path`);
    assert.equal(scopeOf(t, event, ['backlog/archive/t-bbbbbbbbbbbb.md'], { tests: byId }), 'backlog_only=false\nproven=false', `${event}: named by id`);
    assert.equal(scopeOf(t, event, ['backlog/t-cccccccccccc.md'], { tests: { ...reads, ...byId } }), 'backlog_only=true\nproven=false', `${event}: unnamed`);
    // a rename lists only its new path unless renames are off: code moved under backlog/ is not backlog-only
    assert.equal(scopeOf(t, event, [], { moves: [['src/moved.mjs', 'backlog/moved.mjs']] }), 'backlog_only=false\nproven=false', `${event}: a move into backlog/`);
  }
});

test('the reported inputs: this repository\'s suite names the open gate task', () => {
  // Built at run time, so this file does not name it itself: the suite's own readers must.
  const gate = `backlog/${['en', 'mv9gskjywb8l'].join('-')}.md`;
  const unnamed = `backlog/archive/${['t', 'q7'.repeat(6)].join('-')}.md`;
  assert.deepEqual(verdict.suiteNamedTasks(ROOT, [gate, unnamed]), [gate]);
  assert.deepEqual(verdict.suiteNamedTasks(ROOT, [unnamed]), []);
});

test('CH-MV7HZZSETTUQ: a push to main is classified by its first-parent diff, and an unclassifiable push runs the matrix', (t) => {
  // A merge commit's diff from github.event.before (the previous tip, its first parent) is the pull request's
  // change, so a boundary merge of task files alone runs the lint alone and the next unit's gate waits two
  // minutes, not twelve. Anything the script cannot classify (an empty diff, a before of zeros for a new branch
  // or a force push, a before this checkout lacks) keeps the matrix: skipping it must never be the default.
  assert.equal(scopeStep.env.BEFORE, '${{ github.event.before }}');
  assert.equal(scopeStep.env.SHA, '${{ github.sha }}');
  assert.equal(scopeStep.env.REF, '${{ github.ref }}');
  assert.equal(scopeStep.env.DEFAULT_BRANCH, '${{ github.event.repository.default_branch }}');
  assert.equal(scopeOf(t, 'push', ['backlog/t-aaaaaaaaaaaa.md', 'backlog/archive/t-bbbbbbbbbbbb.md']), 'backlog_only=true\nproven=false', 'a backlog-only merge runs the lint alone');
  assert.equal(scopeOf(t, 'push', ['backlog/t-aaaaaaaaaaaa.md', 'ops/backlog_cli.mjs']), 'backlog_only=false\nproven=false');
  assert.equal(scopeOf(t, 'push', [], { before: 'head' }), 'backlog_only=false\nproven=false', 'an empty diff keeps the matrix');
  assert.equal(scopeOf(t, 'push', ['backlog/t-aaaaaaaaaaaa.md'], { before: 'zeros' }), 'backlog_only=false\nproven=false', 'a before of zeros keeps the matrix');
  assert.equal(scopeOf(t, 'push', ['backlog/t-aaaaaaaaaaaa.md'], { before: 'unknown' }), 'backlog_only=false\nproven=false', 'a before this checkout lacks keeps the matrix');
});

test('a batch branch of task files alone runs the backlog checks, not the matrix', (t) => {
  // The push that creates land/<id> has no before: the batch is what its tip adds to the merge base with the default branch.
  const tasks = ['backlog/t-aaaaaaaaaaaa.md', 'backlog/t-bbbbbbbbbbbb.md'];
  assert.equal(scopeOf(t, 'push', tasks, { land: 'readable' }), 'backlog_only=true\nproven=false', 'two task files');
  assert.equal(scopeOf(t, 'push', [...tasks, 'ops/backlog_cli.mjs'], { land: 'readable' }), 'backlog_only=false\nproven=false', 'one runtime file');
  assert.equal(scopeOf(t, 'push', tasks, { land: 'readable', tests: { 'tests/reader.test.mjs': 't-bbbbbbbbbbbb' } }), 'backlog_only=false\nproven=false', 'a task file a suite test names');
  assert.equal(scopeOf(t, 'push', tasks, { land: 'unreadable' }), 'backlog_only=false\nproven=false', 'a merge base that cannot be read');
  assert.equal(scopeOf(t, 'push', [], { land: 'readable', moves: [['src/moved.mjs', 'backlog/moved.mjs']] }), 'backlog_only=false\nproven=false', 'a move into backlog/ lists its old path');
  assert.equal(scopeOf(t, 'push', tasks, { land: 'readable', reuse: false }), 'backlog_only=false\nproven=false', 'ci.reuse off keeps the matrix');
  // A zero before on a branch that is not a batch stays the matrix, as before.
  assert.equal(scopeOf(t, 'push', tasks, { before: 'zeros' }), 'backlog_only=false\nproven=false', 'not a land/** branch');
});

test('only a non-backlog push merging the exact head tree skips the matrix', (t) => {
  assert.equal(scopeOf(t, 'push', ['code.mjs'], { merge: true }), 'backlog_only=false\nproven=true');
  assert.equal(scopeOf(t, 'push', ['code.mjs'], { merge: true, movedBase: true }), 'backlog_only=false\nproven=true');
  assert.equal(scopeOf(t, 'push', ['backlog/task.md'], { merge: true }), 'backlog_only=true\nproven=false');
  assert.equal(scopeOf(t, 'push', ['code.mjs']), 'backlog_only=false\nproven=false', 'direct or squash commit has no second parent');
  for (const event of ['pull_request', 'merge_group']) {
    assert.equal(scopeOf(t, event, ['code.mjs'], { merge: true }), 'backlog_only=false\nproven=false', event);
  }
});

test('six Ubuntu executions are required by the proof, scope reuse and the reader', t => {
  const required = [
    'test (ubuntu-latest, 1)', 'test (ubuntu-latest, 2)', 'test (ubuntu-latest, 3)',
    'test (ubuntu-latest, 4)', 'test (ubuntu-latest, 5)', 'test (ubuntu-latest, 6)',
    'test-macos',
  ];
  const f = proofFacts();
  const proof = verdict.judgeProof(f);
  assert.equal(proof.proven, true, proof.reason);
  assert.deepEqual(proof.executions.map(j => j.name), required);
  for (const conclusion of ['missing', 'failure', 'cancelled', 'skipped']) {
    const mutate = facts => {
      facts.jobPages[0].jobs = facts.jobPages[0].jobs.filter(j => j.name !== required[5]);
      if (conclusion !== 'missing') facts.jobPages[0].jobs.push({ ...facts.jobPages[0].jobs[1], id: 25, name: required[5], conclusion });
      facts.jobPages[0].total_count = facts.jobPages[0].jobs.length;
    };
    const bad = structuredClone(f); mutate(bad);
    assert.equal(verdict.judgeProof(bad).proven, false, conclusion);
    assert.equal(scopeOf(t, 'push', ['code.mjs'], { merge: true, badProof: mutate }), 'backlog_only=false\nproven=false', conclusion);
  }
  const run = { id: 55, status: 'completed', conclusion: 'success', jobs: ['ci-ok', ...required] };
  const facts = { reuse: { enabled: false, state: 'disabled' }, chain: [{ sha: f.target.sha, runs: [run] }] };
  assert.equal(verdict.judge(facts).status, 'green');
  run.jobs = run.jobs.filter(name => name !== required[5]);
  assert.equal(verdict.judge(facts).status, 'unknown', 'a successful aggregate alone cannot replace shard 6 evidence');
});

// BF-MWTVSZRV9P0Q: where the merged tree's own workflow places macOS on neither pull requests nor landings, scope proves a
// push from the PR run's three Ubuntu shards; any other placement, a skipped shard or the switch off runs the matrix.
test('scope reuses full-Ubuntu PR evidence only where the merged workflow places no macOS on PRs or landings', t => {
  const noMacos = f => { const [page] = f.jobPages; page.jobs = page.jobs.filter(j => j.name !== 'test-macos'); page.total_count = page.jobs.length; };
  const placed = (pr, landing) => ({ '.github/workflows/test.yml': `MACOS_ON_PR: '${pr}'\nMACOS_ON_LANDING: '${landing}'\n` });
  const scope = (tests, over = {}) => scopeOf(t, 'push', ['code.mjs'], { merge: true, tests, badProof: noMacos, ...over });
  assert.equal(scope(placed(false, false)), 'backlog_only=false\nproven=true');
  for (const tests of [placed(true, false), placed(false, true), { '.github/workflows/test.yml': "MACOS_ON_LANDING: 'false'\n" }, {}]) {
    assert.equal(scope(tests), 'backlog_only=false\nproven=false', JSON.stringify(tests));
  }
  const skipped = f => { noMacos(f); for (const j of f.jobPages[0].jobs.filter(j => j.name === 'test (ubuntu-latest, 2)')) j.conclusion = 'skipped'; };
  assert.equal(scope(placed(false, false), { badProof: skipped }), 'backlog_only=false\nproven=false', 'a skipped shard is no evidence');
  assert.equal(scope(placed(false, false), { reuse: false }), 'backlog_only=false\nproven=false', 'ci.reuse false runs the matrix');
});

test('reuse-verified is a step of ci-ok, after its verdict, printing the carried proof; only scope and ci-ok have actions read', t => {
  // Read scopes only: pull-requests read is the live-body read of the design-map lint step (T-MW2ALAIIIM2N).
  assert.deepEqual(wf.jobs.scope.permissions, { contents: 'read', actions: 'read', 'pull-requests': 'read' });
  for (const [name, job] of Object.entries(wf.jobs)) {
    if (!['scope', 'ci-ok'].includes(name)) assert.equal(job.permissions?.actions, undefined);
    for (const step of job.steps ?? []) if (step.uses?.startsWith('actions/checkout')) assert.equal(step.with?.ref, undefined);
  }
  assert.ok(!wf.jobs['reuse-verified'], 'no runner of its own');
  const steps = wf.jobs['ci-ok'].steps;
  const marker = steps.at(-1); assert.equal(marker.name, 'reuse-verified');
  assert.equal(steps.findIndex(s => s.run), 0, 'the verdict comes first, so the marker means it passed');
  assert.equal(marker.if, "needs.scope.outputs.proven == 'true'");
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-marker-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const summary = join(dir, 'summary');
  const p = { proven: true, via: 'tree', run: 42, reason: 'tested tree', raw_facts: 'printed in the scope job log' };   // the compact proof scope carries
  const r = spawnExited('bash', ['-e', '-c', marker.run], { encoding: 'utf8', env: { PATH: process.env.PATH, GITHUB_STEP_SUMMARY: summary, PROOF: JSON.stringify(p) } }); // path-allow: bash, git and node execute workflow snippets against scratch repositories
  assert.equal(r.status, 0, r.stderr); assert.deepEqual(JSON.parse(r.stdout), p);
  const upload = wf.jobs.scope.steps.find(s => s.with?.name === 'tested-tree');
  assert.equal(upload?.uses, 'actions/upload-artifact@v7'); assert.equal(upload?.with?.overwrite, true);
  assert.equal(upload?.if, "github.event_name == 'pull_request' && steps.prescreen.outputs.fall_open != 'false'");
  assert.equal(wf.jobs.scope.steps.find(s => s.name === 'npm ci'), undefined, 'scope uses only Node built-ins and skips npm ci');
  for (const jobName of ['backlog', 'prescreen', 'test', 'test-macos-subset', 'test-macos-full']) {
    const setupNode = wf.jobs[jobName].steps.find(s => s.uses?.startsWith('actions/setup-node'));
    assert.equal(setupNode?.with?.cache, 'npm', `${jobName} caches npm`);
  }
});

for (const [name, mutate] of Object.entries(ambiguous)) test(`scope falls back for ambiguous provenance: ${name}`, t => {
  assert.equal(scopeOf(t, 'push', ['code.mjs'], { merge: true, badProof: mutate }), 'backlog_only=false\nproven=false');
});
test('reuse switch overrides backlog-only skipping and tree reuse', t => {
  for (const files of [['backlog/task.md'], ['code.mjs']]) assert.equal(scopeOf(t, 'push', files, { merge: true, reuse: false }), 'backlog_only=false\nproven=false');
});

test('CH-MV7I005ZYOSR: Ubuntu shards cover every index and the full macOS run takes the whole suite', () => {
  const job = wf.jobs.test;
  assert.equal(job.needs, 'scope');
  assert.equal(job.if, "(github.event_name == 'push' || github.event_name == 'merge_group' || (github.event_name == 'pull_request' && needs.scope.outputs.fall_open != 'false')) && needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.proven != 'true'");
  assert.equal(job['runs-on'], '${{ matrix.runner }}');
  assert.ok(job.strategy.matrix.include.every((e) => e.runner === 'ubuntu-26.04'), 'every Ubuntu shard runs on the newer image');
  const entries = job.strategy.matrix.include;
  assert.ok(entries, 'explicit matrix entries avoid multiplying macOS across Ubuntu shards');
  const ubuntu = entries.filter((e) => e.os === 'ubuntu-latest');
  const macos = entries.filter((e) => e.os === 'macos-latest');
  assert.equal(ubuntu.length, 6, 'six shards share the recorded serial Ubuntu workload');
  assert.deepEqual(ubuntu.map((e) => e.shard), Array.from({ length: ubuntu.length }, (_, i) => i + 1));
  assert.ok(ubuntu.every((e) => e.total === ubuntu.length), 'every shard uses the same total');
  assert.deepEqual(macos, []);
  assert.equal(entries.length, ubuntu.length);
  const linux = job.steps.find((s) => s.name === 'Ubuntu functional shard');
  const macJob = wf.jobs['test-macos-full'];
  const mac = macJob?.steps.find((s) => s.name === 'macOS functional suite');
  assert.equal(linux?.if, "matrix.os == 'ubuntu-latest'");
  assert.equal(mac?.if, undefined);
  assert.equal(macJob.name, 'test-macos-full (${{ matrix.shard }})');
  assert.equal(macJob.strategy['fail-fast'], false);
  assert.deepEqual(macJob.strategy.matrix.include, [{ shard: 1, total: 3 }, { shard: 2, total: 3 }, { shard: 3, total: 3 }]);
  assert.equal(linux.shell, 'bash', 'explicit bash enables pipefail when capturing timings');
  assert.ok(linux.run.includes(`node tests/helpers/ci-shard.mjs \${{ matrix.shard }}/\${{ matrix.total }} "\${files[@]}" | tee ci-timings.log`));
  assert.equal(mac.run.trim().split('\n').at(-1), 'node tests/helpers/ci-shard.mjs ${{ matrix.shard }}/${{ matrix.total }} tests/*.test.mjs');
});

test('CH-MVFUHYUBL1CI: macOS prints runner parallelism and default test concurrency before the unchanged suite', () => {
  const step = wf.jobs['test-macos-full'].steps.find(s => s.name === 'macOS functional suite');
  const lines = step.run.trim().split('\n');
  assert.equal(lines.length, 2, 'one diagnostic command before the existing suite command');
  assert.match(lines[0], /^node -e /);
  const result = spawnExited('bash', ['-e', '-c', lines[0]], { env: withoutOrbitEnv(), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const output = result.stdout.trim().split('\n');
  assert.equal(output.length, 1);
  assert.match(output[0], /^# CI_MACOS /);
  const parallelism = availableParallelism();
  assert.deepEqual(JSON.parse(output[0].slice('# CI_MACOS '.length)), {
    parallelism, test_concurrency: Math.max(1, parallelism - 1),
  });
  assert.doesNotMatch(lines[1], /--test-concurrency|--experimental-test-isolation|--test-isolation/);
});

test('suite steps cover every file exactly once per platform; isolated performance budgets stay outside that count', async t => {
  const partition = await shardPartition();
  const files = readdirSync(join(ROOT, 'tests')).filter(f => f.endsWith('.test.mjs')).map(f => `tests/${f}`).sort();
  const dir = mkdtempSync(join(tmpdir(), 'orbit-ci-selection-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'tests'));
  // Expand the real workflow glob without running the suite. An unseen file must also be selected.
  const current = [...files, 'tests/new-unmeasured.test.mjs'].sort();
  for (const file of current) writeFileSync(join(dir, file), '');
  const argsOf = (step, total = 6) => {
    const script = step.run.replaceAll('${{ matrix.shard }}', '1').replaceAll('${{ matrix.total }}', String(total));
    const result = spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c',
      `node() { "$SELECTION_NODE" -e 'console.log(JSON.stringify(process.argv.slice(1)))' -- "$@"; };\n${script}`],
    { cwd: dir, env: { ...withoutOrbitEnv(), HOME: dir, SELECTION_NODE: process.execPath }, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return JSON.parse(result.stdout.trim().split('\n').at(-1));
  };
  const acceptance = ['tests/scan.test.mjs', 'tests/adopt.test.mjs', 'tests/propagation.test.mjs'];
  const budgets = [
    'token pane performance (isolated 500 ms budget)',
    'backlog map performance (isolated 1000 ms budget)',
  ];
  for (const [platform, job, functionalName] of [
    ['Ubuntu', wf.jobs.test, 'Ubuntu functional shard'],
    ['macOS', wf.jobs['test-macos-full'], 'macOS functional suite'],
  ]) {
    const shardCount = job.strategy.matrix.include.length;
    const functional = job.steps.find(s => s.name === functionalName);
    const args = argsOf(functional, shardCount);
    const selected = args.filter(a => a.startsWith('tests/') && a.endsWith('.test.mjs'));
    assert.notEqual(functional.env?.ORBIT_PERF_CHECK, '1');
    const named = job.steps.filter(s => /^node --test tests\/[^/]+\.test\.mjs$/.test(s.run ?? ''));
    for (const step of named) assert.equal(step.if, platform === 'Ubuntu' ? 'matrix.shard == 1' : undefined);
    const namedFiles = named.flatMap(s => argsOf(s, shardCount).filter(a => a.endsWith('.test.mjs')));
    assert.deepEqual(namedFiles.sort(), platform === 'Ubuntu' ? [...acceptance].sort() : []);
    const functionalFiles = partition(selected, {}, shardCount).flatMap(s => s.files);
    assert.deepEqual([...namedFiles, ...functionalFiles].sort(), current, `${platform}: no missing or duplicate suite files`);
    assert.deepEqual(job.steps.filter(s => s.env?.ORBIT_PERF_CHECK === '1').map(s => s.name), budgets);
    for (const name of budgets) {
      const step = job.steps.find(s => s.name === name);
      assert.match(step.run, /--test-name-pattern=/, `${name} is an isolated budget, outside suite coverage`);
    }
  }
});

test('isolated performance budgets run once per OS, before the suite and never on every Ubuntu shard', () => {
  const job = wf.jobs.test;
  const once = "matrix.shard == 1";
  const commands = [
    "node --test --test-name-pattern='building the pane' tests/ops-tokens.test.mjs",
    "node --test --test-name-pattern='map runs in well under a second' tests/backlog-cli.test.mjs",
  ];
  for (const cmd of commands) {
    const steps = job.steps.filter((s) => s.run === cmd);
    assert.equal(steps.length, 1, cmd);
    assert.equal(steps[0].if, once, cmd);
    const mac = wf.jobs['test-macos-full']?.steps.filter((s) => s.run === cmd);
    assert.equal(mac?.length, 1, cmd);
    assert.equal(mac[0].if, once, `${cmd}: macOS isolated budget runs on shard 1 only`);
    if (cmd.includes('--test-name-pattern')) {
      assert.equal(mac[0].env?.ORBIT_PERF_CHECK, '1');
      assert.ok(wf.jobs['test-macos-full'].steps.indexOf(mac[0]) < wf.jobs['test-macos-full'].steps.findIndex(s => s.name === 'macOS functional suite'));
    }
    if (cmd.includes('--test-name-pattern')) {
      assert.equal(steps[0].env?.ORBIT_PERF_CHECK, '1');
      for (const suite of job.steps.filter((s) => /tests\/\*\.test\.mjs/.test(s.run))) {
        assert.ok(job.steps.indexOf(steps[0]) < job.steps.indexOf(suite), 'budget runs before the functional suite');
        assert.notEqual(suite.env?.ORBIT_PERF_CHECK, '1');
      }
    }
  }
  for (const env of [wf.env, job.env]) assert.notEqual(env?.ORBIT_PERF_CHECK, '1');
});

test('a backlog-only pull request runs lint, scan and the shared doc integrity checks without the matrix', () => {
  const job = wf.jobs.backlog;
  assert.equal(job.needs, 'scope');
  assert.equal(job.if, "needs.scope.outputs.backlog_only == 'true'");
  assert.ok(!job.strategy, 'one runner, no matrix');
  const runs = job.steps.map((s) => s.run).filter(Boolean);
  assert.ok(runs.includes('node ops/backlog_cli.mjs lint'), runs.join('\n'));
  assert.equal(job.steps.find(s => s.name === 'doc-to-task integrity')['continue-on-error'], undefined);
  assert.ok(!runs.some(r => /tests\/\*|npm test/.test(r)), 'the full suite stays in the matrix');
});

test('CI timings record each file once, excluding the cumulative summary and individual tests', async () => {
  const { default: timings } = await import('./helpers/ci-timings.mjs');
  const events = [
    { type: 'test:pass', data: { file: join(ROOT, 'tests/a.test.mjs'), details: { duration_ms: 9 } } },
    { type: 'test:summary', data: { file: join(ROOT, 'tests/a.test.mjs'), duration_ms: 1234, success: true } },
    { type: 'test:summary', data: { file: join(ROOT, 'tests/b.test.mjs'), duration_ms: 5678, success: false } },
    { type: 'test:summary', data: { duration_ms: 6000, success: false } },
  ];
  const lines = [];
  for await (const line of timings(events)) lines.push(line);
  assert.deepEqual(lines, [
    'CI_TIMING {"file":"tests/a.test.mjs","duration_ms":1234,"success":true}\n',
    'CI_TIMING {"file":"tests/b.test.mjs","duration_ms":5678,"success":false}\n',
  ]);
});

test('ci-ok always waits for scope, backlog lint and every matrix entry; only timing advice tolerates failure', () => {
  const aggregate = wf.jobs['ci-ok'];
  assert.ok(aggregate, 'one stable aggregate check');
  assert.deepEqual(aggregate.needs, ['scope', 'backlog', 'prescreen', 'test', 'test-macos-subset', 'test-macos-full']);
  assert.equal(aggregate.if, 'always()');
  assert.ok(!aggregate.strategy, 'one aggregate, not a matrix');
  assert.equal(wf.jobs.test.strategy['fail-fast'], false, 'keep all shard results');
  for (const job of Object.values(wf.jobs)) {
    assert.ok(!job['continue-on-error']);
    for (const step of job.steps) {
      if (job === wf.jobs.test && step.name === 'suite timing advisory') assert.equal(step['continue-on-error'], true);
      else assert.ok(!step['continue-on-error']);
    }
  }
});

test('CI job timeouts bound a stuck process while leaving the aggregate able to report failure', () => {
  // The October audit found a macOS job spending six hours in a stuck suite. A timeout
  // must fail the job and reach the existing always() aggregate, never become a green skip.
  assert.equal(wf.jobs.test['timeout-minutes'], 45);
  assert.equal(wf.jobs['test-macos-full']['timeout-minutes'], 30);
  assert.equal(wf.jobs['test-macos-subset']['timeout-minutes'], 15);
  for (const name of ['scope', 'ci-ok']) assert.equal(wf.jobs[name]['timeout-minutes'], 5);
  assert.equal(wf.jobs.backlog['timeout-minutes'], 10);
  assert.equal(wf.jobs['ci-ok'].if, 'always()');
});

test('macOS placement matches the aggregate flag, with every fallback covered in both placements', () => {
  const subset = wf.jobs['test-macos-subset'];
  const flags = wf.jobs['ci-ok'].steps[0].env;
  const trial = flags.MACOS_ON_PR === 'true', landing = flags.MACOS_ON_LANDING === 'true';
  // Pull requests too (the trial), landing trees only, or nowhere: the job's condition follows the two flags.
  assert.equal(subset.if, trial ? "needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.proven != 'true'"
    : landing ? "(github.event_name == 'push' || github.event_name == 'merge_group') && needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.proven_via != 'sha'"
      : "false && ((github.event_name == 'push' || github.event_name == 'merge_group') && needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.proven_via != 'sha')");
  const rawWorkflow = readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8');
  assert.doesNotMatch(rawWorkflow, /\b(CI_MACOS_RUNNER|MACOS_OWNED)\b/, 'public repo uses hosted macos-latest directly with no self-hosted runner branching');
  for (const job of [subset, wf.jobs['test-macos-full']]) {
    assert.equal(job.needs, 'scope');
    assert.equal(job['runs-on'], 'macos-latest', 'macOS jobs run directly on GitHub-hosted macos-latest');
    if (job === subset) assert.ok(!job.strategy);
    else assert.deepEqual(job.strategy.matrix.include, [{ shard: 1, total: 3 }, { shard: 2, total: 3 }, { shard: 3, total: 3 }]);
    assert.equal(job.steps.find(s => s.uses?.startsWith('actions/checkout'))?.with?.['fetch-depth'], 0);
    assert.equal(job.steps.find(s => s.uses?.startsWith('actions/setup-node'))?.with?.['node-version'], 22);
    assert.ok(job.steps.some(s => s.run === 'npm ci --no-audit --no-fund'));
    assert.notEqual(job.env?.ORBIT_PERF_CHECK, '1');
  }
  assert.notEqual(wf.jobs['test-macos-full'].steps.find(s => s.name === 'macOS functional suite').env?.ORBIT_PERF_CHECK, '1');
  const install = wf.jobs.test.steps.find(s => /apt-get install.*shellcheck/.test(s.run));
  assert.match(install?.run ?? '', /apt-get install[^\n]*\bzsh\b/);
  assert.ok(!install.if || install.if === "matrix.os == 'ubuntu-latest'", 'zsh is installed on every shard');
});

test('a custom runner must prove macOS before checking out PR code', (t) => {
  const step = wf.jobs['test-macos-subset'].steps[0];
  for (const job of [wf.jobs['test-macos-subset'], wf.jobs['test-macos-full']]) {
    assert.deepEqual(job.steps[0], step);
    assert.equal(job.steps.find(s => s.uses?.startsWith('actions/checkout')).with['persist-credentials'], false);
  }
  assert.equal(step.name, 'require a macOS runner');
  assert.equal(step.shell, 'bash');
  const dir = mkdtempSync(join(tmpdir(), 'orbit-macos-runner-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const uname = join(dir, 'uname');
  writeFileSync(uname, '#!/bin/sh\nprintf "%s\\n" "$FAKE_KERNEL"\n', { mode: 0o755 });
  for (const [runnerOS, kernel, status] of [['macOS', 'Darwin', 0], ['Linux', 'Linux', 1], ['macOS', 'Linux', 1], ['Linux', 'Darwin', 1]]) {
    const result = spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', step.run], {
      encoding: 'utf8', env: { ...withoutOrbitEnv(), HOME: dir, PATH: `${dir}:/usr/bin:/bin`, RUNNER_OS: runnerOS, FAKE_KERNEL: kernel },
    });
    assert.equal(result.status, status, `${runnerOS}/${kernel}: ${result.stderr}`);
  }
});

test('the Linux confinement step loads bwrap-userns-restrict from either location and fails setup when neither exists', async (t) => {
  const oldPath = '/usr/share/apparmor/extra-profiles/bwrap-userns-restrict';
  const newPath = '/etc/apparmor.d/bwrap-userns-restrict';
  for (const jobName of ['prescreen', 'test']) {
    const step = wf.jobs[jobName].steps.find(s => s.name === 'install Linux encoder confinement runtime');
    assert.ok(!step['continue-on-error'], 'confinement setup cannot be skipped');
    for (const [present, parserFails] of [[oldPath, false], [newPath, false], [null, false], [newPath, true]]) {
      await t.test(`${jobName}: ${present ?? 'neither'}${parserFails ? ' (reload fails)' : ''}`, () => {
        const dir = mkdtempSync(join(tmpdir(), 'orbit-ci-profile-'));
        t.after(() => rmSync(dir, { recursive: true, force: true }));
        const rooted = path => join(dir, path);
        if (present) {
          mkdirSync(join(rooted(present), '..'), { recursive: true });
          writeFileSync(rooted(present), '# packaged profile fixture\n');
        }
        const log = join(dir, 'parser.log');
        const stub = (name, script) => writeFileSync(join(dir, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
        stub('sudo', 'exec "$@"');
        stub('apt-get', 'exit 0');
        stub('rg', 'exit 0');
        stub('dpkg-query', 'printf "%s\\n" "$PROFILE_INVENTORY"');
        stub('apparmor_parser', 'printf "%s\\n" "$@" > "$PARSER_LOG"; test "$1" = -r && test -f "$2" && test "$PARSER_FAILS" != true');
        // Relocate only filesystem paths; execute the workflow's actual selection and reload logic.
        const script = step.run.replaceAll(oldPath, rooted(oldPath)).replaceAll(newPath, rooted(newPath));
        const result = spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
          encoding: 'utf8', env: { ...withoutOrbitEnv(), HOME: dir, PATH: `${dir}:/usr/bin:/bin`,
            PROFILE_INVENTORY: [rooted(newPath), rooted(oldPath)].join('\n'), PARSER_LOG: log, PARSER_FAILS: String(parserFails) },
        });
        if (present && !parserFails) {
          assert.equal(result.status, 0, result.stdout + result.stderr);
          assert.equal(readFileSync(log, 'utf8'), `-r\n${rooted(present)}\n`);
        } else {
          assert.notEqual(result.status, 0, 'missing profiles and reload failures must fail setup');
          if (!present) {
            assert.match(result.stderr, /No packaged bwrap-userns-restrict profile found/);
            assert.ok(!existsSync(log), 'do not ask the parser to load a missing profile');
          }
        }
      });
    }
  }
});

test('the Linux CI bwrap child is confined and denied mount capabilities', {
  skip: process.platform !== 'linux' || process.env.GITHUB_ACTIONS !== 'true'
    ? 'requires the Linux CI AppArmor runtime' : false,
}, () => {
  const result = spawnExited('/usr/bin/bwrap', [
    '--unshare-all', '--die-with-parent', '--ro-bind', '/', '/', '--proc', '/proc', '--dev', '/dev',
    '--tmpfs', '/tmp', '--cap-add', 'ALL', '--', '/usr/bin/python3', '-c', `
import ctypes, errno
from pathlib import Path
profile = Path('/proc/self/attr/current').read_text()
assert 'unpriv_bwrap' in profile and '(enforce)' in profile, profile
libc = ctypes.CDLL(None, use_errno=True)
result = libc.mount(b'none', b'/tmp', b'tmpfs', 0, None)
assert result == -1 and ctypes.get_errno() == errno.EPERM, (result, ctypes.get_errno())
print('bwrap child profile enforced; mount capability denied')
`], { encoding: 'utf8', env: withoutOrbitEnv(), timeout: 30_000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /mount capability denied/);
});

test('CH-MVBT0995Y5FA: Ubuntu suspends needrestart without changing confinement setup', (t) => {
  const install = wf.jobs.test.steps.find(s => s.name === 'install Linux encoder confinement runtime');
  assert.ok(install, 'all Ubuntu shards install the confinement runtime');
  assert.equal(install.if, "matrix.os == 'ubuntu-latest'");
  const commands = install.run.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  assert.deepEqual(commands.slice(0, 2), [
    'sudo apt-get update',
    'sudo env NEEDRESTART_SUSPEND=1 apt-get install -y bubblewrap python3-venv apparmor apparmor-profiles shellcheck zsh ripgrep',
  ], 'suspension reaches apt through sudo before profile discovery and reload');
  assert.deepEqual(commands.slice(-2), ['sudo apparmor_parser -r "$profile"', 'rg --version']);
  assert.ok(!install['continue-on-error'], 'missing dependencies fail setup');
  const setupIndex = wf.jobs.test.steps.indexOf(install);
  const auditIndex = wf.jobs.test.steps.findIndex(s => s.name === 'acceptance evidence');
  assert.ok(auditIndex > setupIndex, 'ripgrep is verified before task criteria execute');
  const dir = mkdtempSync(join(tmpdir(), 'orbit-ci-install-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const script = join(dir, 'step.sh');
  writeFileSync(script, install.run);
  const result = spawnSync('shellcheck', ['-S', 'warning', '-s', 'bash', script], { encoding: 'utf8' });
  if (!result.error) exited(result);
  if (result.error) assert.equal(result.error.code, 'ENOENT');
  else assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('ci-ok executes every event/scope/result combination and accepts only its selected path plus required macOS', (t) => {
  const step = wf.jobs['ci-ok'].steps.find(s => s.run);
  assert.deepEqual(step.env, {
    GH_TOKEN: '${{ github.token }}',
    MACOS_ON_PR: step.env.MACOS_ON_PR,
    MACOS_ON_LANDING: step.env.MACOS_ON_LANDING,
    EVENT: '${{ github.event_name }}',
    SCOPE_RESULT: '${{ needs.scope.result }}',
    BACKLOG_ONLY: '${{ needs.scope.outputs.backlog_only }}',
    BACKLOG_RESULT: '${{ needs.backlog.result }}',
    PROVEN: '${{ needs.scope.outputs.proven }}',
    PROVEN_VIA: '${{ needs.scope.outputs.proven_via }}',
    FALL_OPEN: '${{ needs.scope.outputs.fall_open }}',
    PRESCREEN_RESULT: '${{ needs.prescreen.result }}',
    TEST_RESULT: '${{ needs.test.result }}',
    MACOS_RESULT: '${{ needs.test-macos-subset.result }}',
    MACOS_FULL: '${{ needs.scope.outputs.macos_full }}',
    MACOS_FULL_RESULT: '${{ needs.test-macos-full.result }}',
  });
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-verdict-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const script = join(dir, 'verdict.sh');
  writeFileSync(script, step.run);
  // An unreadable answer about a cancelled macOS keeps it required; the never-acquired path has its own test below.
  // Every row here takes the matrix path; tests/ci-prescreen.test.mjs runs the pre-screen's own combinations.
  writeFileSync(join(dir, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  writeFileSync(join(dir, 'sleep'), '#!/bin/sh\n', { mode: 0o755 });
  for (const trial of [false, true]) for (const landing of [false, true]) {
  const check = (event, scope, only, equal, backlog, suite, macos, expected) => {
    const r = spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], {
      cwd: dir, encoding: 'utf8', env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir, // path-allow: bash, git and node execute workflow snippets against scratch repositories
        MACOS_ON_PR: String(trial), MACOS_ON_LANDING: String(landing), EVENT: event, SCOPE_RESULT: scope, BACKLOG_ONLY: only, PROVEN: equal, PROVEN_VIA: equal === 'true' ? 'tree' : 'none',
        BACKLOG_RESULT: backlog, FALL_OPEN: 'true', PRESCREEN_RESULT: 'skipped', TEST_RESULT: suite, MACOS_RESULT: macos, MACOS_FULL_RESULT: 'skipped' },
    });
    assert.equal(r.status, expected, JSON.stringify({ trial, landing, event, scope, only, equal, backlog, suite, macos, stdout: r.stdout, stderr: r.stderr }));
  };
  // A landing tree (a push or a merge group) wants the subset successful only where MACOS_ON_LANDING places it, else skipped.
  const placed = landing ? 'success' : 'skipped';
  const valid = new Set([
    'pull_request,true,false,success,skipped,skipped',
    'push,true,false,success,skipped,skipped',
    `pull_request,false,false,skipped,success,${trial ? 'success' : 'skipped'}`,
    `push,false,false,skipped,success,${placed}`,
    `merge_group,false,false,skipped,success,${placed}`,
    `push,false,true,skipped,skipped,${trial ? 'skipped' : placed}`,
  ]);
  const results = ['success', 'failure', 'cancelled', 'skipped'];
  // The landing flag has no say on a pull request, so its rows run once.
  for (const event of landing ? ['push', 'merge_group'] : ['pull_request', 'push', 'merge_group']) {
    for (const only of ['true', 'false']) for (const equal of ['true', 'false']) {
      for (const backlog of results) for (const suite of results) for (const macos of results) {
        check(event, 'success', only, equal, backlog, suite, macos,
          valid.has([event, only, equal, backlog, suite, macos].join(',')) ? 0 : 1);
      }
    }
  }
  for (const path of valid) {
    const [event, ...rest] = path.split(',');
    for (const scope of ['failure', 'cancelled', 'skipped', '']) check(event, scope, ...rest, 1);
  }
  for (const invalid of ['', 'garbage']) {
    check(invalid, 'success', 'false', 'false', 'skipped', 'success', 'success', 1);
    check('push', 'success', invalid, 'false', 'skipped', 'success', 'success', 1);
    check('push', 'success', 'false', invalid, 'skipped', 'success', 'success', 1);
    check('push', 'success', 'false', 'true', 'skipped', 'skipped', invalid, 1);
  }
  }
});

// The reported inputs, from attempt 2 of run 41853763953: its ci-ok log printed macos=abandoned, while the jobs API said
// cancelled, with no runner, no steps and this failure annotation beside the capacity notices.
test('ci-ok on a macOS runner that was never acquired', (t) => {
  const step = wf.jobs['ci-ok'].steps.find(s => s.run);
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-never-acquired-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const script = join(dir, 'verdict.sh'), calls = join(dir, 'gh-calls');
  writeFileSync(script, step.run);
  writeFileSync(join(dir, 'sleep'), '#!/bin/sh\n', { mode: 0o755 });
  writeFileSync(join(dir, 'gh'), `#!/bin/sh
printf '%s\\n' "$2" >> "$HOME/gh-calls"
case "$2" in
  */attempts/*/jobs*) [ -n "$FAKE_JOBS" ] || exit 1; printf '%s' "$FAKE_JOBS" ;;
  */annotations*) [ -n "$FAKE_ANNOTATIONS" ] || exit 1
    if [ "$(grep -c annotations "$HOME/gh-calls")" -ge "\${FAKE_READY_AT:-1}" ]; then printf '%s' "$FAKE_ANNOTATIONS"; else printf '[]'; fi ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  const unstarted = { id: 126672714835, name: 'test-macos-subset', status: 'completed', conclusion: 'cancelled', runner_id: 0, runner_name: '', steps: [] };
  const started = { ...unstarted, runner_id: 7, runner_name: 'GitHub Actions 7', steps: [{ name: 'Set up job', conclusion: 'success' }] };
  const scope = { id: 1, name: 'scope', status: 'completed', conclusion: 'success', runner_id: 3, runner_name: 'GitHub Actions 3', steps: [{ name: 'Set up job' }] };
  const capacity = { annotation_level: 'notice', message: 'Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times.' };
  const notAcquired = { annotation_level: 'failure', message: 'The job was not acquired by Runner of type hosted even after multiple attempts' };
  const jobs = (...rows) => JSON.stringify({ total_count: rows.length, jobs: rows });
  const ciOk = ({ env = {}, job = [scope, unstarted], notes = [capacity, notAcquired] }) => {
    rmSync(calls, { force: true });
    const r = spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], {
      cwd: dir, encoding: 'utf8', env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir, // path-allow: bash, git and node execute workflow snippets against scratch repositories
        GITHUB_REPOSITORY: 'owner/repo', GITHUB_RUN_ID: '41853763953', GITHUB_RUN_ATTEMPT: '2', GH_TOKEN: 'fake',
        MACOS_ON_PR: 'true', MACOS_ON_LANDING: 'true', EVENT: 'pull_request', SCOPE_RESULT: 'success', BACKLOG_ONLY: 'false', PROVEN: 'false',
        BACKLOG_RESULT: 'skipped', FALL_OPEN: 'true', PRESCREEN_RESULT: 'skipped', TEST_RESULT: 'success', MACOS_RESULT: 'abandoned', MACOS_FULL_RESULT: 'skipped',
        FAKE_JOBS: job === null ? '' : typeof job === 'string' ? job : jobs(...job),
        FAKE_ANNOTATIONS: notes === null ? '' : typeof notes === 'string' ? notes : JSON.stringify(notes), ...env },
    });
    return { ...r, calls: existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n') : [] };
  };

  const passed = ciOk({});
  assert.equal(passed.status, 0, passed.stdout + passed.stderr);
  assert.match(passed.stdout, /^::warning .*never acquired a hosted macOS runner.*merge commit/m, 'the reason is visible in the job output');
  assert.deepEqual(passed.calls, ['repos/owner/repo/actions/runs/41853763953/attempts/2/jobs?per_page=100', 'repos/owner/repo/check-runs/126672714835/annotations?per_page=100']);
  assert.equal(ciOk({ env: { MACOS_RESULT: 'cancelled' } }).status, 0, 'the documented result name reads the same record');
  const late = ciOk({ env: { FAKE_READY_AT: '2' } });
  assert.equal(late.status, 0, 'an annotation written just after the job ended is read on a later try');
  assert.match(late.stdout, /^::warning /m);

  for (const [name, input] of Object.entries({
    'a subset that started and failed': { env: { MACOS_RESULT: 'failure' }, job: [scope, { ...started, conclusion: 'failure' }] },
    'a subset that timed out': { env: { MACOS_RESULT: 'failure' }, job: [scope, { ...started, conclusion: 'timed_out' }] },
    'a subset skipped without a named path': { env: { MACOS_RESULT: 'skipped' } },
    'a push to main': { env: { EVENT: 'push' } },
    'a merge group': { env: { EVENT: 'merge_group' } },
  })) {
    const r = ciOk(input);
    assert.equal(r.status, 1, `${name}: ${r.stdout}${r.stderr}`);
    assert.deepEqual(r.calls, [], `${name}: only a pull request's cancellation asks GitHub why`);
    assert.doesNotMatch(r.stdout, /::warning/, name);
  }
  for (const [name, input] of Object.entries({
    'a subset that started and was then cancelled': { env: { MACOS_RESULT: 'cancelled' }, job: [scope, started] },
    'a started job carrying the annotation': { job: [scope, started] },
    // as run 41984862338 recorded a superseded job: the annotation alone tells this from a runner never acquired
    'a job cancelled before a runner, with no annotation (a superseding push or a person)': { env: { MACOS_RESULT: 'cancelled' }, job: [scope, { ...unstarted, runner_id: null }], notes: [capacity] },
    'a failure annotation with another message': { notes: [capacity, { ...notAcquired, message: 'The job was not acquired by Runner of type self-hosted' }] },
    'the matching message at notice level': { notes: [{ ...notAcquired, annotation_level: 'notice' }] },
    'a job that did not end cancelled': { job: [scope, { ...unstarted, conclusion: 'failure' }] },
    'no subset job in the listing': { job: [scope] },
    'two subset rows': { job: [unstarted, { ...unstarted, id: 2 }] },
    'an unreadable job listing': { job: null },
    'a malformed job listing': { job: 'not json' },
    'unreadable annotations': { notes: null },
    'malformed annotations': { notes: 'not json' },
  })) {
    const r = ciOk(input);
    assert.equal(r.status, 1, `${name}: ${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /macOS stays required/, `${name}: the refusal says why`);
    assert.doesNotMatch(r.stdout, /::warning/, name);
  }
  assert.equal(ciOk({ env: { TEST_RESULT: 'failure' } }).status, 1, 'a red Ubuntu shard still fails ci-ok');
  assert.deepEqual(ciOk({ env: { TEST_RESULT: 'failure' } }).calls, []);
  assert.equal(ciOk({ env: { MACOS_ON_PR: 'false' } }).status, 1, 'the rollback placement expects a skip');
  const prescreened = { FALL_OPEN: 'false', TEST_RESULT: 'skipped' };
  assert.equal(ciOk({ env: { ...prescreened, PRESCREEN_RESULT: 'success' } }).status, 0, 'a green pre-screen stands in as the shards do');
  assert.equal(ciOk({ env: { ...prescreened, PRESCREEN_RESULT: 'failure' } }).status, 1, 'a red pre-screen still fails ci-ok');

  // The aggregate reads the run and nothing more: it has no checkout, so the token reaches no pull request code.
  assert.deepEqual(wf.jobs['ci-ok'].permissions, { actions: 'read', checks: 'read' });
  assert.equal(step.shell, 'bash', 'GitHub runs the step with the -eo pipefail this test runs it with');
  assert.ok(!wf.jobs['ci-ok'].steps.some(s => s.uses?.startsWith('actions/checkout')));
  assert.equal(step.env.GH_TOKEN, '${{ github.token }}');

  // The merge commit's push is what keeps macOS evidence: this pull request's run cannot prove reuse, so main runs macOS.
  const unproven = facts => { facts.jobPages[0].jobs.find(j => j.name === 'test-macos' && j.id === 14).conclusion = 'cancelled'; };
  const bad = proofFacts(); unproven(bad);
  assert.equal(verdict.judgeProof(bad).proven, false);
  assert.equal(scopeOf(t, 'push', ['code.mjs'], { merge: true, badProof: unproven }), 'backlog_only=false\nproven=false');
});


async function shardPartition() {
  assert.ok(existsSync(join(ROOT, 'tests/helpers/ci-shard.mjs')), 'duration-based shard runner exists');
  return (await import('./helpers/ci-shard.mjs')).partition;
}

test('duration split schedules longest files first into the lighter shard, with stable ties', async () => {
  const partition = await shardPartition();
  const files = ['e', 'd', 'c', 'b', 'a'];
  const weights = { a: 8, b: 7, c: 6, d: 5, e: 4 };
  const expected = [{ files: ['a', 'd', 'e'], duration_ms: 17 }, { files: ['b', 'c'], duration_ms: 13 }];
  assert.deepEqual(partition(files, weights, 2), expected);
  assert.deepEqual(partition([...files].reverse(), weights, 2), expected);
  assert.deepEqual(partition(['d', 'b', 'c', 'a'], { a: 1, b: 1, c: 1, d: 1 }, 2), [
    { files: ['a', 'c'], duration_ms: 2 }, { files: ['b', 'd'], duration_ms: 2 },
  ]);
  assert.deepEqual(files, ['e', 'd', 'c', 'b', 'a'], 'caller file order is not mutated');
});

test('new files use the active measured median, deleted files never run, and every current file runs once', async () => {
  const partition = await shardPartition();
  assert.deepEqual(partition(['d', 'c', 'b', 'a'], { a: 2, b: 6, deleted: 100 }, 2), [
    { files: ['a', 'b'], duration_ms: 8 }, { files: ['c', 'd'], duration_ms: 8 },
  ]);
  assert.deepEqual(partition(['b', 'a'], {}, 2).map(s => s.files), [['a'], ['b']]);
  for (const count of [0, -1, 1.5, 3]) assert.throws(() => partition(['a', 'b'], {}, count));
  assert.throws(() => partition([], {}, 2));
  assert.throws(() => partition(['a', 'a'], {}, 2));
  for (const value of [0, -1, '5', NaN, Infinity]) assert.throws(() => partition(['a', 'b'], { a: value }, 2));
});

test('recorded timings produce a balanced complete six-shard partition of the current suite', async () => {
  const partition = await shardPartition();
  const timing = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/ci-timings.json'), 'utf8'));
  assert.ok(timing.source.run_id && timing.source.commit, 'timings are traceable to a hosted run');
  const files = readdirSync(join(ROOT, 'tests')).filter(f => f.endsWith('.test.mjs')).map(f => `tests/${f}`).sort();
  const entries = wf.jobs.test.strategy.matrix.include;
  assert.deepEqual(entries.map(e => [e.shard, e.total]), [[1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 6]]);
  const shards = partition(files, timing.duration_ms, entries[0].total);
  assert.deepEqual(shards.flatMap(s => s.files).sort(), files);
  const totals = shards.map(s => s.duration_ms);
  assert.ok(Math.max(...totals) / Math.min(...totals) < 1.3, JSON.stringify(totals));
});

test('shard 1 fixed overhead displaces functional work while preserving stable complete placement', async () => {
  const partition = await shardPartition();
  const files = 'abcdefghijkl'.split('');
  const weights = Object.fromEntries(files.slice(0, -1).map(file => [file, 100]));
  const expected = [
    { files: ['g', 'j'], duration_ms: 200 },
    { files: ['a', 'c', 'e', 'h', 'k'], duration_ms: 500 },
    { files: ['b', 'd', 'f', 'i', 'l'], duration_ms: 500 },
  ];
  assert.deepEqual(partition(files, weights, 3, 300), expected);
  assert.deepEqual(partition([...files].reverse(), weights, 3, 300), expected);
  assert.deepEqual(partition(files, weights, 3, 300).flatMap(s => s.files).sort(), files);
  for (const offset of [-1, '300', null, NaN, Infinity]) {
    assert.throws(() => partition(files, weights, 3, offset), /overhead/);
  }
});

test('the recorded shard-1 offset balances the current functional selection and has step-level provenance', async () => {
  const partition = await shardPartition();
  const timing = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/ci-timings.json'), 'utf8'));
  const overhead = timing.shard1_overhead;
  assert.ok(overhead, 'shard-1 overhead is recorded separately from per-file timings');
  assert.ok(overhead.observations.length > 0);
  for (const observation of overhead.observations) {
    assert.ok(observation.run_id > 0 && observation.job_id > 0 && observation.attempt > 0);
    assert.equal(observation.event, 'pull_request');
    assert.match(observation.head_sha, /^[a-f0-9]{40}$/);
    const measured = observation.steps.reduce((sum, step) => {
      const ms = Date.parse(step.completed_at) - Date.parse(step.started_at);
      assert.ok(Number.isFinite(ms) && ms >= 0, step.name);
      assert.equal(step.duration_ms, ms);
      return sum + ms;
    }, 0);
    assert.equal(observation.duration_ms, measured);
  }
  assert.equal(overhead.duration_ms, overhead.observations.reduce((sum, o) => sum + o.duration_ms, 0) / overhead.observations.length);
  const named = new Set(['tests/scan.test.mjs', 'tests/adopt.test.mjs', 'tests/propagation.test.mjs']);
  const files = readdirSync(join(ROOT, 'tests')).filter(f => f.endsWith('.test.mjs')).map(f => `tests/${f}`).filter(f => !named.has(f)).sort();
  const shards = partition(files, timing.duration_ms, 6, overhead.duration_ms);
  assert.deepEqual(shards.flatMap(s => s.files).sort(), files);
  const functional = shards.map(s => s.duration_ms);
  const combined = functional.map((ms, i) => ms + (i === 0 ? overhead.duration_ms : 0));
  assert.ok(functional[0] < Math.min(...functional.slice(1)), JSON.stringify(functional));
  assert.ok(Math.max(...combined) / Math.min(...combined) < 1.3, JSON.stringify(combined));
});

test('shard command runs only its assigned files, reports timings, and preserves failures', async (t) => {
  await shardPartition();
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-shard-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'tests'));
  mkdirSync(join(dir, 'tests/helpers'));
  mkdirSync(join(dir, 'tests/fixtures'));
  copyReadAudit(dir);
  for (const name of ['ci-shard.mjs', 'ci-timings.mjs']) cpSync(join(ROOT, 'tests/helpers', name), join(dir, 'tests/helpers', name));
  writeFileSync(join(dir, 'tests/fixtures/ci-timings.json'), JSON.stringify({ duration_ms: {} }));
  for (const name of ['a', 'b', 'c', 'd']) {
    writeFileSync(join(dir, `tests/${name}.test.mjs`), `import { test } from 'node:test';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
test('${name}', () => { appendFileSync(join(process.env.HOME, 'seen'), '${name}'); ${name === 'a' ? "throw new Error('fixture failure');" : ''} });`);
  }
  const files = ['a', 'b', 'c', 'd'].map(n => `tests/${n}.test.mjs`);
  const run = shard => spawnExited(process.execPath, [join(dir, 'tests/helpers/ci-shard.mjs'), shard, ...files], {
    cwd: dir, env: { PATH: process.env.PATH, HOME: dir }, encoding: 'utf8', // path-allow: bash, git and node execute workflow snippets against scratch repositories
  });
  const first = run('1/3');
  assert.equal(first.status, 1, first.stderr);
  assert.match(first.stdout, /fixture failure/);
  assert.match(first.stdout, /CI_TIMING .*tests\/a.test.mjs/);
  assert.equal(readFileSync(join(dir, 'seen'), 'utf8').split('').sort().join(''), 'ad');
  rmSync(join(dir, 'seen'));
  const second = run('2/3');
  assert.equal(second.status, 0, second.stdout + second.stderr);
  assert.equal(readFileSync(join(dir, 'seen'), 'utf8'), 'b');
  rmSync(join(dir, 'seen'));
  const third = run('3/3');
  assert.equal(third.status, 0, third.stdout + third.stderr);
  assert.equal(readFileSync(join(dir, 'seen'), 'utf8'), 'c');
  for (const [i, result] of [first, second, third].entries()) {
    const line = result.stdout.split('\n').find(line => line.startsWith('# CI_SHARD '));
    assert.ok(line, result.stdout);
    const { index, total, parallelism } = JSON.parse(line.slice('# CI_SHARD '.length));
    assert.equal(index, i + 1);
    assert.equal(total, 3);
    assert.ok(Number.isInteger(parallelism) && parallelism > 0, line);
  }
  rmSync(join(dir, 'seen'));
  for (const shard of ['0/2', '3/2', '1/0', 'garbage']) assert.notEqual(run(shard).status, 0);
  assert.equal(existsSync(join(dir, 'seen')), false, 'invalid indices never fall back to running the entire suite');
});

test('shard command applies the recorded offset and an empty shard never discovers tests', (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-offset-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'tests/helpers'), { recursive: true });
  mkdirSync(join(dir, 'tests/fixtures'));
  copyReadAudit(dir);
  for (const name of ['ci-shard.mjs', 'ci-timings.mjs']) cpSync(join(ROOT, 'tests/helpers', name), join(dir, 'tests/helpers', name));
  writeFileSync(join(dir, 'tests/fixtures/ci-timings.json'), JSON.stringify({ duration_ms: {}, shard1_overhead: { duration_ms: 2000 } }));
  for (const name of ['a', 'b', 'c', 'd', 'unselected']) {
    writeFileSync(join(dir, `tests/${name}.test.mjs`), `import { appendFileSync } from 'node:fs'; appendFileSync(process.env.HOME + '/seen', '${name}');`);
  }
  const files = ['a', 'b', 'c', 'd'].map(n => `tests/${n}.test.mjs`);
  for (const [i, expected] of ['empty', 'ac', 'bd'].entries()) {
    const result = spawnExited(process.execPath, [join(dir, 'tests/helpers/ci-shard.mjs'), `${i + 1}/3`, ...files], {
      cwd: dir, env: { PATH: process.env.PATH, HOME: dir }, encoding: 'utf8', // path-allow: bash, git and node execute workflow snippets against scratch repositories
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const line = result.stdout.split('\n').find(line => line.startsWith('# CI_SHARD '));
    const prediction = JSON.parse(line.slice('# CI_SHARD '.length));
    assert.equal(prediction.overhead_ms, i === 0 ? 2000 : 0);
    assert.equal(prediction.predicted_total_ms, 2000);
    if (expected === 'empty') {
      assert.deepEqual(prediction.files, []);
      assert.equal(existsSync(join(dir, 'seen')), false);
    } else {
      assert.equal(readFileSync(join(dir, 'seen'), 'utf8').split('').sort().join(''), expected);
      rmSync(join(dir, 'seen'));
    }
  }
});

test('npm test keeps spec failure details and summary beside per-file timings, with unchanged exit status', (t) => {
  const script = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts.test;
  assert.equal(script, 'node --import ./tests/helpers/backlog-read-audit.mjs --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=./tests/helpers/ci-timings.mjs --test-reporter-destination=stdout tests/*.test.mjs');
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-npm-test-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'tests/helpers'), { recursive: true });
  cpSync(join(ROOT, 'tests/helpers/ci-timings.mjs'), join(dir, 'tests/helpers/ci-timings.mjs'));
  copyReadAudit(dir);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ private: true, scripts: { test: script } }));
  writeFileSync(join(dir, 'tests/pass.test.mjs'), "import { test } from 'node:test'; test('fixture pass', () => {});\n");
  writeFileSync(join(dir, 'tests/fail.test.mjs'), "import { test } from 'node:test'; import assert from 'node:assert/strict'; test('fixture failure', () => assert.equal('actual-value', 'expected-value'));\n");
  const run = () => spawnExited('npm', ['test'], {
    cwd: dir, env: { PATH: process.env.PATH, HOME: dir }, encoding: 'utf8', timeout: 30_000, // path-allow: bash, git and node execute workflow snippets against scratch repositories
  });
  const rows = output => output.split('\n').filter(line => line.startsWith('CI_TIMING ')).map(line => JSON.parse(line.slice('CI_TIMING '.length)));
  const failed = run();
  assert.equal(failed.status, 1, failed.stdout + failed.stderr);
  assert.match(failed.stdout, /AssertionError/);
  assert.match(failed.stdout, /actual-value/);
  assert.match(failed.stdout, /expected-value/);
  assert.match(failed.stdout, /tests 2/);
  assert.match(failed.stdout, /pass 1/);
  assert.match(failed.stdout, /fail 1/);
  const failedRows = rows(failed.stdout).sort((a, b) => a.file.localeCompare(b.file));
  assert.deepEqual(failedRows.map(({ file, success }) => ({ file, success })), [
    { file: 'tests/fail.test.mjs', success: false }, { file: 'tests/pass.test.mjs', success: true },
  ]);
  assert.ok(failedRows.every(row => Number.isFinite(row.duration_ms) && row.duration_ms > 0));
  rmSync(join(dir, 'tests/fail.test.mjs'));
  const passed = run();
  assert.equal(passed.status, 0, passed.stdout + passed.stderr);
  assert.match(passed.stdout, /tests 1/);
  assert.match(passed.stdout, /fail 0/);
  assert.deepEqual(rows(passed.stdout).map(({ file, success }) => ({ file, success })), [
    { file: 'tests/pass.test.mjs', success: true },
  ]);
});

test('NF-MV9GSKK3617S: the acceptance-evidence audit runs after the suite on Ubuntu shard 1, uploads its record, and nothing hides a script failure', (t) => {
  // The record is an audit, not a gate (docs/BATCH.md, "Acceptance evidence"): a failing criterion is a warning
  // from the script, which exits 0; only its own failure (exit 2) fails the step, and the step must show it.
  const job = wf.jobs.test;
  const steps = job.steps;
  const suite = steps.findIndex((s) => s.name === 'Ubuntu functional shard');
  const audit = steps.findIndex((s) => s.name === 'acceptance evidence');
  const upload = steps.findIndex((s) => s.name === 'upload acceptance evidence');
  assert.ok(suite >= 0 && audit > suite && upload === audit + 1, 'after the functional suite, then its upload');
  const step = steps[audit];
  assert.equal(step.if, 'matrix.shard == 1');
  assert.equal(steps[upload].if, 'matrix.shard == 1');
  assert.deepEqual(step.env, {
    EVENT: '${{ github.event_name }}',
    BASE: '${{ github.event.pull_request.base.sha }}',
    HEAD: '${{ github.event.pull_request.head.sha }}',
    SHA: '${{ github.sha }}',
    SHARD: '${{ matrix.shard }}/${{ matrix.total }}',
  });
  assert.match(step.run, /node ops\/acceptance_evidence\.mjs --base "\$base" --head "\$head" --out acceptance-evidence\.json/);
  assert.match(step.run, /--suite-command 'npm test' --suite-job test --suite-shard "\$SHARD" --suite-aggregate ci-ok/);
  assert.doesNotMatch(step.run, /--by\b/, 'the runner signs as ci through GITHUB_ACTIONS, not a flag');
  for (const s of [step, steps[upload]]) {
    assert.ok(!s['continue-on-error']);
    assert.doesNotMatch(s.if, /failure\(\)|always\(\)/);
  }
  assert.equal(steps[upload].uses, 'actions/upload-artifact@v7');
  assert.deepEqual(steps[upload].with, { name: 'acceptance-evidence', path: 'acceptance-evidence.json' });
  // The audit reads its own environment as the suite's: the suite step sets none, and nothing on the job or
  // workflow sets a variable a criterion may require unset.
  assert.equal(steps[suite].env, undefined);
  for (const env of [wf.env, job.env]) for (const name of ['NO_COLOR', 'CHAIN_PROVIDER']) assert.equal(env?.[name], undefined);
  for (const name of ['test-macos-subset', 'test-macos-full']) assert.ok(!wf.jobs[name].steps.some((s) => /acceptance_evidence/.test(s.run ?? '')), 'one audit per run, on the shard that carries the acceptance checks');
  // The shell selects the pull request's base and head, or a push's first parent and commit, and runs the script
  // once; a node shim records what it was asked.
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-evidence-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { PATH: `${join(dir, 'bin')}:${process.env.PATH}`, HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.gitconfig') }; // path-allow: bash, git and node execute workflow snippets against scratch repositories
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = CI Test\n\temail = ci@example.invalid\n[commit]\n\tgpgsign = false\n');
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'bin', 'node'), `#!/bin/sh\nprintf '%s\\n' "$@" >> "$HOME/node-args"\n`, { mode: 0o755 });
  const repo = join(dir, 'repo');
  mkdirSync(repo);
  const git = (...a) => { const r = spawnExited('git', ['-C', repo, ...a], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main'); hermeticGit(repo);
  writeFileSync(join(repo, 'README.md'), 'base\n');
  mkdirSync(join(repo, '.orbit')); mkdirSync(join(repo, '.github/workflows'), { recursive: true });
  writeFileSync(join(repo, '.orbit/config.json'), '{}');
  writeFileSync(join(repo, '.github/workflows/test.yml'), 'name: test\n');
  git('add', '-A'); git('commit', '-q', '-m', 'base');
  const base = git('rev-parse', 'HEAD');
  git('switch', '-q', '-c', 'topic');
  writeFileSync(join(repo, 'README.md'), 'topic\n');
  git('add', '-A'); git('commit', '-q', '-m', 'topic');
  const head = git('rev-parse', 'HEAD');
  git('switch', '-q', 'main');
  git('merge', '-q', '--no-ff', 'topic', '-m', 'merge');
  const merge = git('rev-parse', 'HEAD');
  const script = join(dir, 'step.sh');
  writeFileSync(script, step.run);
  const asked = (event, vars) => {
    rmSync(join(dir, 'node-args'), { force: true });
    const r = spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], {
      cwd: repo, encoding: 'utf8', env: { ...env, EVENT: event, BASE: '', HEAD: '', SHA: '', SHARD: '1/2', ...vars },
    });
    assert.equal(r.status, 0, r.stderr);
    return readFileSync(join(dir, 'node-args'), 'utf8').trim().split('\n');
  };
  const expected = (b, h) => ['ops/acceptance_evidence.mjs', '--base', b, '--head', h, '--out', 'acceptance-evidence.json', '--suite-command', 'npm test', '--suite-job', 'test', '--suite-shard', '1/2', '--suite-aggregate', 'ci-ok'];
  assert.deepEqual(asked('pull_request', { BASE: base, HEAD: head, SHA: merge }), expected(base, head));
  assert.deepEqual(asked('push', { SHA: merge }), expected(base, merge), 'a push: the merge commit against its first parent');
  assert.deepEqual(asked('merge_group', { SHA: merge }), expected(base, merge));
  const shellcheck = spawnSync('shellcheck', ['-S', 'warning', '-s', 'bash', script], { encoding: 'utf8' });
  if (!shellcheck.error) exited(shellcheck);
  if (!shellcheck.error) assert.equal(shellcheck.status, 0, shellcheck.stdout);
});

test('scope records the merge-ref checkout tree and workflow blob, prints and overwrites its artifact', t => {
  const step = wf.jobs.scope.steps.find(s => s.name === 'record tested tree');
  assert.equal(step?.if, "github.event_name == 'pull_request' && steps.prescreen.outputs.fall_open != 'false'");
  // BF-MVEMUCI6SKGA: base and head are the merge ref's own parents. The event payload's base can name an older main
  // than the one GitHub merged onto, so neither parent is taken from the event.
  assert.equal(step.env.BASE_SHA, undefined); assert.equal(step.env.HEAD_SHA, undefined);
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-tree-record-'))); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, 'config'), RUN_ID: '42', WRITER_ATTEMPT: '2', HEAD_SHA: 'a'.repeat(40), BASE_SHA: 'b'.repeat(40), MERGE_SHA: 'c'.repeat(40) }; // path-allow: bash, git and node execute workflow snippets against scratch repositories
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Test\n email = test@example.invalid\n[commit]\n gpgsign = false\n');
  const git = (...args) => { const r = spawnExited('git', args, { cwd: dir, env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main'); hermeticGit(dir); mkdirSync(join(dir, '.github/workflows'), { recursive: true }); writeFileSync(join(dir, '.github/workflows/test.yml'), 'name: test'); git('add', '.'); git('commit', '-qm', 'fixture');
  const record = () => spawnExited('bash', ['-eo', 'pipefail', '-c', step.run], { cwd: dir, env, encoding: 'utf8' });
  // A checkout that is not exactly a two-parent merge is no proof, but no red check either: it writes no record (a
  // stale one is removed), the upload only warns, and the reader's missing-artifact rule sends main to the matrix.
  const none = () => { writeFileSync(join(dir, 'tested-tree.json'), 'stale'); const r = record(); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /::warning::.*not a two-parent merge/); assert.equal(existsSync(join(dir, 'tested-tree.json')), false); };
  none();
  assert.ok(!['error', 'ignore'].includes(wf.jobs.scope.steps.find(s => s.with?.name === 'tested-tree').with['if-no-files-found']));
  git('switch', '-qc', 'topic'); writeFileSync(join(dir, 'topic'), 'topic'); git('add', '.'); git('commit', '-qm', 'topic');
  git('switch', '-qc', 'other', 'main'); writeFileSync(join(dir, 'other'), 'other'); git('add', '.'); git('commit', '-qm', 'other');
  git('switch', '-q', 'main'); writeFileSync(join(dir, 'moved'), 'moved'); git('add', '.'); git('commit', '-qm', 'moved');
  git('switch', '-q', '--detach'); git('merge', '-q', '--no-ff', 'topic', 'other', '-m', 'octopus'); none();
  git('switch', '-q', 'main'); git('merge', '-q', '--no-ff', 'topic', '-m', 'merge ref');
  writeFileSync(join(dir, 'tested-tree.json'), 'stale');
  const r = record();
  assert.equal(r.status, 0, r.stderr);
  const written = JSON.parse(readFileSync(join(dir, 'tested-tree.json')));
  assert.deepEqual(written, { schema: 'tested-tree/1', run_id: 42, writer_attempt: 2, head_sha: git('rev-parse', 'HEAD^2'), base_sha: git('rev-parse', 'HEAD^1'), merge_sha: env.MERGE_SHA, tested_tree: git('rev-parse', 'HEAD^{tree}'), workflow_blob: git('rev-parse', 'HEAD:.github/workflows/test.yml') });
  assert.deepEqual(JSON.parse(r.stdout), written);
});
test('every extracted workflow shell script passes shellcheck', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-ci-shell-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, job] of Object.entries(wf.jobs)) for (const [i, step] of job.steps.entries()) if (step.run) {
    const path = join(dir, `${name}-${i}.sh`); writeFileSync(path, step.run.replace(/\$\{\{[^}]+\}\}/g, '1')); // Actions expands expressions before bash
    const r = spawnSync('shellcheck', ['-S', 'warning', '-s', 'bash', path], { encoding: 'utf8' });
    if (r.error?.code === 'ENOENT') { t.skip('shellcheck unavailable'); return; }
    exited(r);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  }
});

// BF-MVFEMGJCLAEA: a valid proof's raw facts (runs, every attempt's jobs and steps) passed 110,000 bytes in ordinary
// merges (#441: 110,535), so the scope step dropped it and main reran the matrix. The raw facts now go to the scope
// log and only the compact proof travels; the size guard stays on what travels (the CLI's transport case).
test('a valid proof whose raw facts exceed the transport limit is still carried, its raw facts printed in the scope log', t => {
  assert.equal(scopeOf(t, 'push', ['code.mjs'], { merge: true, badProof: f => { f.runs[0].diagnostic = 'x'.repeat(140000); } }), 'backlog_only=false\nproven=true');
});


test('suite timing advisory runs only on Ubuntu shard 1 beside budgets and cannot gate ci-ok', () => {
  const job = wf.jobs.test;
  const step = job.steps.find(s => s.name === 'suite timing advisory');
  assert.ok(step, 'timing advisory step exists');
  assert.equal(step.if, "always() && matrix.os == 'ubuntu-latest' && matrix.shard == 1");
  assert.equal(step['continue-on-error'], true);
  assert.equal(step.run, 'node tests/helpers/ci-timings-budget.mjs report ci-timings.log >> "$GITHUB_STEP_SUMMARY"');
  assert.ok(job.steps.indexOf(step) > job.steps.findIndex(s => s.name === 'backlog map performance (isolated 1000 ms budget)'));
  assert.equal(step.id, undefined, 'advisory exports no status for the aggregate');
  assert.equal(job.outputs, undefined);
  assert.deepEqual(wf.jobs['ci-ok'].needs, ['scope', 'backlog', 'prescreen', 'test', 'test-macos-subset', 'test-macos-full']);
  assert.doesNotMatch(JSON.stringify(wf.jobs['ci-ok']), /advisory|ci-timings/);
});

test('timing log capture preserves runner failure and the advisory writes unavailable evidence to the summary', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-timing-workflow-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(), HOME: dir, GITHUB_STEP_SUMMARY: join(dir, 'summary') };
  const functional = wf.jobs.test.steps.find(s => s.name === 'Ubuntu functional shard');
  const script = functional.run.replaceAll('${{ matrix.shard }}', '1').replaceAll('${{ matrix.total }}', '6');
  assert.match(script, /tee ci-timings.log/);
  // A child standing in for the runner fails after producing output. The runner's
  // explicit bash invocation must retain its exit, rather than tee's success.
  const r = spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c',
    'node() { echo runner-failed; return 7; }; ' + script], { cwd: dir, env, encoding: 'utf8' });
  assert.equal(r.status, 7, r.stderr);
  assert.match(readFileSync(join(dir, 'ci-timings.log'), 'utf8'), /runner-failed/);
  const advisory = wf.jobs.test.steps.find(s => s.name === 'suite timing advisory');
  assert.ok(advisory);
  const result = spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c',
    advisory.run.replace('tests/helpers/ci-timings-budget.mjs', '"' + join(ROOT, 'tests/helpers/ci-timings-budget.mjs') + '"')],
    { cwd: dir, env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /unavailable/i);
});

test('scope job no longer runs the retired design-map PR record lint', () => {
  assert.equal(wf.jobs.scope.steps.find(s => s.name === 'lint design-map PR record'), undefined);
});

test('CH-MX04OIV660DS: workflow actions use Node 24-native majors with no Node 20 @v4 pins', () => {
  const dir = join(ROOT, '.github/workflows');
  const files = readdirSync(dir).filter(f => f.endsWith('.yml') || f.endsWith('.yaml')).sort();
  assert.ok(files.length >= 3, 'expected test, version, and full-run-watch workflows');
  for (const file of files) {
    const raw = readFileSync(join(dir, file), 'utf8');
    assert.doesNotMatch(raw, /uses:\s*actions\/(?:checkout|setup-node|upload-artifact)@v[1-4]\b/,
      `${file}: refuses Node 20 @v4 (or older) GitHub Action pins`);
    const parsed = parse(raw);
    for (const [jobName, job] of Object.entries(parsed.jobs ?? {})) {
      for (const step of job.steps ?? []) {
        const m = /^actions\/(checkout|setup-node|upload-artifact)@v(\d+)$/.exec(step.uses ?? '');
        if (m) assert.ok(Number(m[2]) >= 6, `${file} ${jobName}: ${step.uses} must be Node 24-native (>= v6)`);
      }
    }
  }
});

test('backlog.preflight and lint cover every backlog CI check', () => {
  const config = JSON.parse(readFileSync(join(ROOT, '.orbit/config.json'), 'utf8'));
  const preflight = config.backlog.preflight;
  const integrity = wf.jobs.backlog.steps.find(s => s.name === 'doc-to-task integrity').run.trim();
  assert.ok(preflight.some(p => p.deps === true && p.run.trim() === integrity));
  assert.ok(config.backlog.generalityScan, 'lint must cover the changed-task generality scan');
  const covered = new Set(['npm ci --no-audit --no-fund', 'node ops/backlog_cli.mjs lint', ...preflight.map(p => p.run.trim())]);
  for (const step of wf.jobs.backlog.steps.filter(s => s.run)) {
    if (step.name === 'generality and secret scan') {
      assert.equal(step.run.trim(), `printf '%s' "$CHANGED_FILES" > "$RUNNER_TEMP/backlog-scan-files.json"\nORBIT_SCAN_FILES="$RUNNER_TEMP/backlog-scan-files.json" node --test tests/scan.test.mjs`);
    } else assert.ok(covered.has(step.run.trim()), `uncovered backlog CI check: ${step.name}`);
  }
});
