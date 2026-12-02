// Real host review, private claims, parent reopen, reserved allocation and landing on a scratch remote.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ops = join(import.meta.dirname, '../ops');
const resultsModule = new URL('../ops/seedling_split_results.mjs', import.meta.url);
const archived = 'BF-000000000001';
const fence = (tag, data) => '```' + tag + '\n' + JSON.stringify(data) + '\n```\n';
const ok = r => { assert.equal(r.status, 0, r.stderr + r.stdout); return r.stdout.trim(); };

function fixture(t, ids, builtin = true) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'parent-results-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'project'), home = join(base, 'home'), ideas = join(home, 'ideas'), bin = join(base, 'bin');
  const wt = join(base, 'trees'), tree = join(wt, 'parent'), note = join(ideas, 'parent.md');
  for (const dir of [main, ideas, bin, wt]) mkdirSync(dir, { recursive: true });
  const clean = withoutOrbitEnv();
  const env = { ...clean, HOME: home, XDG_STATE_HOME: join(home, 'state'), XDG_CONFIG_HOME: join(home, 'config'),
    PATH: [bin, dirname(process.execPath), '/bin', '/usr/bin'].join(':'), GIT_CONFIG_NOSYSTEM: '1', ORBIT_MAIN: main };
  const proc = (command, args, cwd = main, input = '') => spawnExited(command, args, { cwd, env, input, encoding: 'utf8', timeout: 30000 });
  const node = (file, args, cwd, input) => proc(process.execPath, [join(ops, file), ...args], cwd, input);
  const tool = (name, script) => { writeFileSync(join(bin, name), script); chmodSync(join(bin, name), 0o755); };
  tool('fzf', "#!/bin/sh\ncat >/dev/null\nprintf 'ctrl-y\\nselected\\n'\n");
  tool('claude', '#!/bin/sh\nexit 0\n');
  tool('gh', `#!${process.execPath}
const fs = require('node:fs'), args = process.argv.slice(2), verb = args.slice(0, 2).join(' ');
const store = process.env.HOME + '/remote-pr.json', pr = {number: 7, state: 'OPEN', url: 'https://example.invalid/7', baseRefName: 'staging'};
if (verb === 'repo view') console.log(JSON.stringify({nameWithOwner:'test/fixture', mergeCommitAllowed:true}));
else if (verb === 'pr list') console.log(fs.existsSync(store) ? JSON.stringify([pr]) : '[]');
else if (verb === 'pr create') { fs.writeFileSync(store, fs.readFileSync(0), {flag:'wx'}); console.log(pr.url); }
else if (verb === 'pr view') console.log(JSON.stringify(pr));
else process.exit(91);
`);
  adoptFixture(main, { adapter: false, chain: false, extra: { paths: { ideas, worktrees: wt }, brainstorm: { splitMaxChildren: ids.length },
    ...(builtin ? { backlog: { dir: 'backlog', cli: 'ops/backlog_cli.mjs' } } : {}) } });
  const git = (...args) => ok(proc('git', args));
  git('init', '-qb', 'staging'); hermeticGit(main, { env });
  git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid');
  if (builtin) {
    mkdirSync(join(main, 'ops')); writeFileSync(join(main, 'ops/backlog_cli.mjs'), '');
    mkdirSync(join(main, 'backlog/archive'), { recursive: true });
    writeFileSync(join(main, 'backlog/archive', archived.toLowerCase() + '.md'),
      `---\nid: ${archived}\ntitle: Historical incident\nstatus: DONE\nowner: agent\nstream: implement\npoints: 1\ndepends_on: []\n---\n\nArchive fixture shows duplicate picker entries.\n`);
  }
  if (!builtin) { mkdirSync(join(main, 'scripts')); writeFileSync(join(main, 'scripts/backlog.sh'), '#!/bin/sh\nexit 0\n'); }
  writeFileSync(join(main, '.gitignore'), '.orbit/seedling-splits/\n.orbit/seedling-land/\n');
  git('add', '.'); git('commit', '-qm', 'fixture');
  const remote = join(base, 'origin.git');
  git('init', '--bare', '-q', remote); hermeticGit(remote, { env });
  git('remote', 'add', 'origin', remote); git('push', '-qu', 'origin', 'staging');
  if (builtin) git('worktree', 'add', '-qb', 'chore/mint-brainstorm-parent', '--lock', '--reason', 'orbit:brainstorm=parent', tree);
  const children = ids.map(id => ({ id, name: id, scope: 'Trace ' + id, exclude: 'New providers', output: 'Reproduction trace', provider: 'claude' }));
  const draft = { project: main, proposal: 'case', revision: 1, checkout: git('rev-parse', 'HEAD'), decisions: ['Preserve old notes'], concurrency: ids.length, children };
  const intake = { revision: 1, reviewedRevision: 1, questions: [], relatedTasks: [], route: { corpus: ['fixture'], domains: ['picker'], question: 'Which trace?' },
    verdict: { status: 'ready', reason: 'Reproduction checked' } };
  for (const k of ['problem', 'users', 'outcome', 'scope', 'constraints', 'evidence']) intake[k] = { state: 'known', value: k, source: 'fixture trace' };
  writeFileSync(note, '# Parent\nProject: ' + main + (builtin ? '\nBacklog worktree: ' + tree : '') +
    '\n\n## Idea\n' + fence('seedling-split', draft) + fence('seedling-intake', intake));
  ok(node('seedling_split_review.mjs', [main, note]));
  const launchUrl = pathToFileURL(join(ops, 'seedling_split_launch.mjs')).href;
  const claims = JSON.parse(ok(proc(process.execPath, ['--input-type=module', '-e', `
    import { admitSplit, claimChild, recordOpen } from '${launchUrl}';
    const [main, note] = process.argv.slice(1);
    const { wave } = admitSplit({ main, note, readings: {memory:{level:1}, processes:{count:1,limit:100}, claude:{windows:[]}} });
    const claims = {};
    for (const {id} of wave.rows) {
      const c = claimChild({main,note,child:id});
      recordOpen({main,note,child:id,launch:c.launch,ok:true});
      claims[id] = c.launch;
    }
    console.log(JSON.stringify(claims));`, main, note])));
  const launchLedger = JSON.parse(readFileSync(join(main, '.orbit/seedling-splits',
    createHash('sha256').update(note).digest('hex') + '.launch.json'), 'utf8'));
  const rows = launchLedger.waves[0].rows;
  const row = id => rows.find(r => r.id === id);
  const headers = Object.fromEntries(rows.map(r => [r.id, readFileSync(r.attempt.note, 'utf8')]));
  const result = (id, fields = {}, status = 'complete') => {
    writeFileSync(row(id).attempt.note, headers[id] + '\n## Result\nStatus: ' + status + '\n' + fence('seedling-result', {
      attempt: claims[id], child: id, revision: 1, findings: [], questions: [], unknowns: [], suggestions: [], ...fields }));
  };
  const exit = (id, code = 0) => ok(node('seedling_split_launch.mjs', ['exited', main, note, id, claims[id], String(code)]));
  const allocateWithoutAck = key => proc(process.execPath, ['--input-type=module', '-e', `
    import { allocate } from '${resultsModule.href}';
    allocate(...process.argv.slice(1));
    process.exit(73); // the parent died before it could report or review the allocation
  `, main, note, key], tree);
  const run = (cmd, ...args) => proc(process.execPath, [fileURLToPath(resultsModule), cmd, main, note, ...args], builtin && cmd === 'allocate' ? tree : main);
  const call = (cmd, ...args) => JSON.parse(ok(run(cmd, ...args)));
  const resume = () => ok(node('brainstorm.mjs', ['command', 'claude', '--topic', 'Parent', '--main', main, '--ideas', ideas,
    '--note', note, '--fresh', '--dir', main, '--wt', wt, '--sha', draft.checkout, ...(builtin ? ['--backlog-wt', tree] : [])]));
  const land = () => ok(node('seedling_land.mjs', ['--main', main, '--note', note, '--base', 'staging', '--worktree', tree], main, 'yes\n'));
  return { allocateWithoutAck, claims, result, exit, call, run, resume, land, row, tree, home, main, note, git };
}

test('the parent serializes questions and preserves unknowns', t => {
  const fx = fixture(t, ['one', 'two', 'declined', 'missing', 'failed', 'stale']);
  const question = (id, text) => ({ text, scope: 'Trace ' + id, reason: 'Select reproduction inputs' });
  fx.result('one', { questions: [question('one', 'Include old notes?')] });
  const firstKey = fx.call('review').nextQuestion.key;
  fx.result('two', { questions: [question('two', 'include  old notes'), question('two', 'Which sample?')] });
  fx.result('declined', {}, 'declined'); fx.exit('declined'); fx.exit('missing'); fx.exit('failed', 3);
  fx.result('stale', { attempt: fx.claims.one }); fx.exit('stale');
  let r = fx.call('review');
  assert.deepEqual(r.rows.map(row => [row.child, row.revision, row.attempt, row.state]),
    Object.entries(fx.claims).map(([id, attempt], i) => [id, 1, attempt, ['opened', 'opened', 'declined', 'missing', 'failed', 'stale'][i]]));
  assert.match(fx.run('answer', firstKey, 'clarify', 'Corpus A').stderr, /Stale question/);
  assert.deepEqual(r.nextQuestion.sources.map(s => s.child), ['one', 'two']);
  assert.equal(fx.run('answer', r.questions[1].key, 'clarify', 'Sample A').status, 1);
  assert.match(fx.run('answer', r.nextQuestion.key, 'amend', 'Add a new provider').stderr, /new parent review/);
  fx.call('answer', r.nextQuestion.key, 'clarify', 'Use the approved corpus');
  for (const id of ['one', 'two']) assert.match(readFileSync(join(fx.row(id).attempt.result, 'answers.md'), 'utf8'), /operator .*Use the approved corpus/);
  assert.equal(existsSync(join(fx.row('stale').attempt.result, 'answers.md')), false);
  fx.result('two'); // A disappearing question must survive in the parent's ledger.
  assert.ok(fx.resume().includes(r.file));
  r = JSON.parse(readFileSync(r.file, 'utf8'));
  assert.equal(r.nextQuestion.text, 'Which sample?');
  assert.equal(r.questions.length, 2);
  assert.equal(r.findings.length, 0);
});

test('reconciliation replay reuses the parent task', t => {
  const fx = fixture(t, ['one', 'two', 'missing']);
  const issue = { symptom: 'Repeated rows', observation: 'Two rows', evidence: 'trace A line 4' };
  const duplicate = { symptom: 'Duplicate picker entries', observation: 'Row repeated', evidence: 'Archive fixture' };
  fx.result('one', { findings: [issue, duplicate] }); fx.exit('one');
  fx.result('two', { findings: [issue, { ...issue, observation: 'One row', evidence: 'trace B line 2' }] }); fx.exit('two');
  fx.exit('missing');
  const r = fx.call('review');
  const [group, existing] = r.findings;
  assert.deepEqual(group.observations.map(o => [o.observation, o.sources.map(s => s.child)]), [['Two rows', ['one', 'two']], ['One row', ['two']]]);
  assert.deepEqual(existing.matches.map(t => [t.id, t.archived]), [[archived, true]]);
  fx.result('one', { findings: [{ ...issue, evidence: 'late replacement' }] });
  assert.deepEqual(fx.call('review').findings, r.findings);
  assert.match(fx.run('decide', existing.key, existing.digest, 'ready', 'Looks similar').stderr, /link each matching/);
  fx.call('decide', existing.key, existing.digest, 'duplicate', 'Same archived reproduction', archived);
  const intent = fx.call('decide', group.key, group.digest, 'ready', 'The second trace uses a distinct input');
  assert.match(fx.land(), /deferred/);
  assert.equal(fx.allocateWithoutAck(group.key).status, 73);
  // The allocation process has exited. No disposition acknowledgement has been written; retry it before resuming.
  assert.equal(fx.call('allocate', group.key), intent.taskId);
  assert.ok(fx.resume().includes(r.file));
  const resumed = JSON.parse(readFileSync(r.file, 'utf8'));
  assert.deepEqual(resumed.dispositions[existing.key].links, [archived]);
  assert.equal(resumed.dispositions[group.key].state, 'allocated');
  assert.equal(fx.run('close', 'partial', 'Recheck missing trace').status, 1);
  const file = join(fx.tree, 'backlog', intent.taskId.toLowerCase() + '.md');
  const task = readFileSync(file, 'utf8');
  assert.ok(task.includes('via: seedling') && task.includes(group.key) && task.includes(fx.claims.one) && task.includes(fx.claims.two));
  writeFileSync(file, task.replace('acceptance_criteria: []', 'kind: docs\nacceptance_criteria:\n' +
    '  - {id: AC1, covers: docs-accurate, text: Check trace, check: {command: "test -f fixture.md"}}\n' +
    '  - {id: AC2, covers: suite-green, text: Run suite, check: {command: "npm test"}}').replace('points: null', 'points: 1'));
  assert.match(fx.run('close', 'full').stderr, /missing/);
  const closure = fx.call('close', 'partial', 'Recheck the missing trace');
  assert.ok(closure.unknowns.includes('missing revision 1: missing'));
  assert.equal(closure.prerequisite, 'Recheck the missing trace');
  assert.match(fx.land(), /PR #7/);
  assert.match(fx.land(), /already handed off/);
  assert.ok(readFileSync(join(fx.home, 'remote-pr.json'), 'utf8').includes(intent.taskId));
  assert.equal(fx.git('diff', '--name-only', 'staging', 'origin/chore/mint-brainstorm-parent'), 'backlog/' + intent.taskId.toLowerCase() + '.md');
});

test('custom backlog keeps a qualified finding in one parent draft', t => {
  const fx = fixture(t, ['one'], false);
  fx.result('one', { findings: [{ symptom: 'Missing summary', observation: 'Empty summary', evidence: 'note fixture' }] }); fx.exit('one');
  const [f] = fx.call('review').findings;
  const intent = fx.call('decide', f.key, f.digest, 'ready', 'Compared the custom backlog history');
  assert.equal(intent.taskId, null);
  fx.call('allocate', f.key); fx.call('allocate', f.key);
  assert.deepEqual(readFileSync(fx.note, 'utf8').match(/^## Draft task$/gm), ['## Draft task']);
  assert.equal(fx.call('close', 'full').worktree, null);
  assert.doesNotMatch(fx.resume(), /seedling_land\.mjs/);
  assert.equal(existsSync(join(fx.home, 'remote-pr.json')), false);
});
