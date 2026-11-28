// /unblock: the queue of what holds the backlog back (ops/unblock_queue.mjs) and the worktree its ctrl-u key in
// the BACKLOG view cuts (ops/unblock.mjs). The queue tests run on hand-built ledgers in the shapes the backlog
// CLI's list, blockers and unblockers --json answer; the command tests run on a temporary git repository with a
// scratch origin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { actionable, blockers, create, setStatus, unblockers } from '../ops/backlog_cli.mjs';
import { queue, queueText } from '../ops/unblock_queue.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPS = join(ROOT, 'ops');
const OP = { operator: 'operator' };

/** One open row, as list --json gives it. */
const row = (id, f = {}) => ({ id, title: f.title ?? `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, ...f });

/** A ledger as backlog_view.mjs loadLedger reads it, from open rows and the ids of closed ones. */
function ledgerOf(rows, done = []) {
  const status = new Map([...done.map((id) => [id, 'DONE']), ...rows.map((r) => [r.id, r.status])]);
  const l = { rows, statusOf: (id) => status.get(id) ?? null };
  return { rows, actionable: actionable(l).map((r) => r.id), blockers: blockers(l), unblockers: unblockers(l) };
}

const ids = (q) => q.map((c) => c.items.map((i) => i.id));

test('each kind is recognised: blocked, decision and prerequisite, and nothing else is', () => {
  const q = queue(ledgerOf([
    row('T-BLOCKED00001', { status: 'BLOCKED', blocked_reason: 'waiting on the vendor' }),
    row('T-DECIDESTRM01', { owner: 'operator', stream: 'resolve_intent' }),
    row('T-DECIDETITLE1', { owner: 'operator', stream: 'needs_operator', title: 'Decide the file format' }),
    row('T-PREREQ000001'),
    row('T-WAITSONPRE01', { owner: 'operator', title: 'Decide what to ship', depends_on: ['T-PREREQ000001'] }),
    row('T-OPERATORONLY', { owner: 'operator', stream: 'needs_operator', title: 'Rotate the keys' }),
    row('T-AGENTDECIDE1', { title: 'Decide nothing: an agent row' }),
    row('T-PLAINAGENT01'),
  ]), OP);
  const kinds = Object.fromEntries(q.flatMap((c) => c.items).map((i) => [i.id, i.kind]));
  assert.deepEqual(kinds, {
    'T-BLOCKED00001': 'blocked',
    'T-DECIDESTRM01': 'decision',
    'T-DECIDETITLE1': 'decision',
    'T-WAITSONPRE01': 'decision',
    'T-PREREQ000001': 'prerequisite',
  });
  const blocked = q.flatMap((c) => c.items).find((i) => i.id === 'T-BLOCKED00001');
  assert.equal(blocked.reason, 'waiting on the vendor');
  assert.deepEqual(q.flatMap((c) => c.items).find((i) => i.id === 'T-PREREQ000001').holds, ['T-WAITSONPRE01'], 'a prerequisite names the held rows that wait on it');
});

test('items rank by how many open rows answering them frees, direct plus transitive', () => {
  const q = queue(ledgerOf([
    row('T-FREESNONE001', { status: 'BLOCKED', blocked_reason: 'no one waits' }),
    row('T-FREESONE0001', { owner: 'operator', stream: 'resolve_intent' }),
    row('T-WAITER000001', { depends_on: ['T-FREESONE0001'] }),
    row('T-FREESTWO0001', { status: 'BLOCKED', blocked_reason: 'a licence' }),
    row('T-WAITER000002', { depends_on: ['T-FREESTWO0001'] }),
    row('T-WAITER000003', { depends_on: ['T-WAITER000002'] }),
  ]), OP);
  assert.deepEqual(ids(q), [['T-FREESTWO0001'], ['T-FREESONE0001'], ['T-FREESNONE001']]);
  assert.deepEqual(q.map((c) => c.frees), [2, 1, 0]);
  const top = q[0].items[0];
  assert.deepEqual(top.freed, ['T-WAITER000002', 'T-WAITER000003']);
  assert.deepEqual(top.tree, ['T-WAITER000002  Task T-WAITER000002', '  T-WAITER000003  Task T-WAITER000003'], 'the downstream rows as an indented tree');
});

test('interacting items fall into one cluster, ranked by its combined count; an unrelated one stays separate', () => {
  const q = queue(ledgerOf([
    // two holds that share a waiting row
    row('T-SHAREA000001', { status: 'BLOCKED', blocked_reason: 'a contract' }),
    row('T-SHAREB000001', { owner: 'operator', stream: 'resolve_intent' }),
    row('T-SHAREDWAIT01', { depends_on: ['T-SHAREA000001', 'T-SHAREB000001'] }),
    row('T-ONLYB0000001', { depends_on: ['T-SHAREB000001'] }),
    // a decision that depends on its prerequisite
    row('T-PREREQ000001'),
    row('T-DECIDEPRE001', { owner: 'operator', title: 'Decide the layout', depends_on: ['T-PREREQ000001'] }),
    // unrelated, and on its own frees the most
    row('T-ALONE0000001', { status: 'BLOCKED', blocked_reason: 'a review' }),
    row('T-ALONEWAIT001', { depends_on: ['T-ALONE0000001'] }),
    row('T-ALONEWAIT002', { depends_on: ['T-ALONE0000001'] }),
    row('T-ALONEWAIT003', { depends_on: ['T-ALONEWAIT001'] }),
  ]), OP);
  assert.deepEqual(ids(q), [
    ['T-ALONE0000001'],
    ['T-SHAREB000001', 'T-SHAREA000001'],
    ['T-PREREQ000001', 'T-DECIDEPRE001'],
  ]);
  assert.deepEqual(q.map((c) => c.frees), [3, 2, 1], "a cluster's count is every open row its answers free, each once");
  assert.deepEqual(q[1].freed, ['T-ONLYB0000001', 'T-SHAREDWAIT01']);
});

test('an empty backlog, or one with nothing held, gives an empty queue', () => {
  assert.deepEqual(queue(ledgerOf([]), OP), []);
  assert.deepEqual(queue({ rows: [], actionable: [], blockers: [], unblockers: [] }, OP), []);
  assert.deepEqual(queue(ledgerOf([
    row('T-READY0000001'),
    row('T-READY0000002', { depends_on: ['T-LANDED000001'] }),
    row('T-OPERATOR0001', { owner: 'operator', stream: 'needs_operator', title: 'Rotate the keys' }),
  ], ['T-LANDED000001']), OP), []);
});

test('the /unblock command: the queue through ORBIT_HOME, one question at a time, answers in the task, one backlog-only landing', () => {
  const cmd = readFileSync(join(ROOT, 'plugin', 'commands', 'unblock.md'), 'utf8');
  assert.match(cmd, /^---\ndescription: .+\n---\n/, 'a plugin command with a description');
  assert.ok(cmd.includes('node "$ORBIT_HOME/ops/unblock_queue.mjs" --repo "$PWD" --json'));
  assert.ok(cmd.includes('ONE AskUserQuestion call'), 'one question call per cluster');
  for (const kind of ['**blocked**', '**decision**', '**prerequisite**']) assert.ok(cmd.includes(kind), kind);
  assert.ok(cmd.includes('`Operator decision (YYYY-MM-DD): <the answer, in the operator\'s terms>`'));
  assert.ok(cmd.includes('`<backlog cli> status <id> TODO`') && cmd.includes('`owner: agent`'), 'the status and owner change an answer implies');
  assert.ok(cmd.includes('`chore/refresh-unblock-<YYYY-MM-DD>`') && cmd.includes('edit nothing'), 'refuses to edit outside its branch');
  assert.ok(cmd.includes('`<backlog cli> lint`') && cmd.includes('Commit only files under the backlog folder, by explicit path'));
  assert.ok(cmd.includes('never implement a task'));
});

// ── The commands, on a scratch project ──

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-unblock-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  mkdirSync(home);
  const clean = Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_') && k !== 'NO_COLOR'));
  const env = { ...clean, CHAIN_PROGRAMS_DIR: join(base, 'main', '.orbit', 'programs'), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Unblock Test\n\temail = unblock@example.invalid\n[commit]\n\tgpgsign = false\n');
  const git = (...a) => { const r = spawnExited('git', a, { env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  const main = join(base, 'main'), origin = join(base, 'origin.git');
  mkdirSync(join(main, 'bin'), { recursive: true });
  adoptFixture(main);
  const file = join(main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.backlog = { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' };
  config.chain.plans = 'batches';
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(OPS, 'backlog_cli.mjs'))} "$@"\n`);
  chmodSync(join(main, 'bin', 'backlog'), 0o755);
  mkdirSync(join(main, 'backlog'), { recursive: true });
  writeFileSync(join(main, 'backlog', 'README.md'), 'not a task\n');
  git('init', '-q', '-b', config.branches.base, main); hermeticGit(main);
  git('-C', main, 'add', '-A'); git('-C', main, 'commit', '-q', '-m', 'project');
  git('init', '-q', '--bare', '-b', config.branches.base, origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', 'origin', config.branches.base);
  return { base, env, git, main, config, b: { root: main, dir: join(main, 'backlog'), rel: 'backlog', cli: 'bin/backlog' } };
}

test('unblock_queue.mjs prints the queue of a real backlog, as JSON and as text', (t) => {
  const p = project(t);
  const run = (...a) => spawnExited(process.execPath, [join(OPS, 'unblock_queue.mjs'), '--repo', p.main, ...a], { cwd: p.base, env: p.env, encoding: 'utf8' });
  const empty = run('--json');
  assert.equal(empty.status, 0, empty.stderr);
  assert.deepEqual(JSON.parse(empty.stdout), { ok: true, data: [] });
  assert.match(run().stdout, /nothing holds the backlog back/);

  const stuck = create(p.b, { title: 'Ship the importer' }).id;
  setStatus(p.b, stuck, 'BLOCKED', 'waiting on the vendor');
  const waits = create(p.b, { title: 'Use the importer', dependsOn: [stuck] }).id;
  const q = run('--json');
  assert.equal(q.status, 0, q.stderr);
  const { data } = JSON.parse(q.stdout);
  assert.deepEqual(data.map((c) => c.items.map((i) => [i.id, i.kind, i.frees])), [[[stuck, 'blocked', 1]]]);
  const text = run().stdout;
  assert.ok(text.includes(`${stuck}  blocked`) && text.includes('waiting on the vendor'), text);
  assert.ok(text.includes(`${waits}  Use the importer`), `the downstream tree is shown:\n${text}`);
});

test('answered holds use the latest decision and survive unrelated edits, but each state change reopens them', t => {
  const p = project(t);
  const task = create(p.b, { title: 'Decide the release', owner: 'operator' });
  setStatus(p.b, task.id, 'BLOCKED', 'waiting on sign-off');
  const file = join(p.main, task.file);
  const commit = message => { p.git('-C', p.main, 'add', 'backlog'); p.git('-C', p.main, 'commit', '-qm', message); };
  const edit = fn => writeFileSync(file, fn(readFileSync(file, 'utf8')));
  const item = () => {
    const r = spawnExited(process.execPath, [join(OPS, 'unblock_queue.mjs'), '--repo', p.main, '--json'], { env: p.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).data.flatMap(c => c.items).find(i => i.id === task.id);
  };
  commit('hold');
  assert.equal(item().answered, undefined, 'no decision is an open question');
  edit(text => `${text}\nOperator decision (2026-10-12): keep it blocked.\n`);
  assert.deepEqual(item().answered, { date: '2026-10-12', by: 'operator' }, 'an uncommitted answer also counts');
  commit('answer');
  edit(text => `${text}\nAgent decision (2026-10-13, yolo, follow-up to (pilot)): keep waiting.\nOperator decision (2026-10-11): older note copied later.\n`);
  commit('latest answer');
  assert.deepEqual(item().answered, { date: '2026-10-13', by: 'agent' }, 'latest date wins over physical line order');
  edit(text => text.replace('Decide the release', 'Decide the next release') + '\nMore evidence; the hold is unchanged.\n');
  commit('unrelated edit');
  assert.deepEqual(item().answered, { date: '2026-10-13', by: 'agent' });

  for (const [field, before, after] of [
    ['owner', 'owner: operator', 'owner: agent'],
    ['depends_on', 'depends_on: []', 'depends_on: [T-EXTERNAL0001]'],
    ['blocked_reason', 'blocked_reason: "waiting on sign-off"', 'blocked_reason: "waiting on new evidence"'],
    ['status', 'status: BLOCKED', 'status: TODO'],
  ]) {
    const answeredText = readFileSync(file, 'utf8');
    assert.ok(answeredText.includes(before), field);
    // status TODO remains a decision hold; all other cases remain BLOCKED.
    edit(text => field === 'status' ? text.replace(before, after).replace('owner: agent', 'owner: operator') : text.replace(before, after));
    assert.equal(item().answered, undefined, `uncommitted ${field} change clears the answer`);
    commit(`change ${field}`);
    assert.equal(item().answered, undefined, `committed ${field} change clears the answer, even on the same day`);
    writeFileSync(file, answeredText);
    commit(`restore ${field}`);
    assert.equal(item().answered, undefined, 'restoring the old state does not revive a stale answer');
    edit(text => `${text}\nOperator decision (2026-10-14): keep it blocked.\n`);
    commit(`answer ${field} again`);
    assert.deepEqual(item().answered, { date: '2026-10-14', by: 'operator' });
  }
});

test('a decision line behind a note add date stamp answers the hold', t => {
  const p = project(t);
  const task = create(p.b, { title: 'Wait for stamped answers' });
  setStatus(p.b, task.id, 'BLOCKED', 'waiting on sign-off');
  const file = join(p.main, task.file);
  const original = readFileSync(file, 'utf8');
  const commit = message => { p.git('-C', p.main, 'add', 'backlog'); p.git('-C', p.main, 'commit', '-qm', message); };
  const answered = () => {
    const r = spawnExited(process.execPath, [join(OPS, 'unblock_queue.mjs'), '--repo', p.main, '--json'], { env: p.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).data.flatMap(c => c.items).find(i => i.id === task.id).answered;
  };
  commit('hold');
  writeFileSync(file, `${original}\n**2026-10-20** Operator decision (2026-10-20): keep it blocked.\n`);
  assert.deepEqual(answered(), { date: '2026-10-20', by: 'operator' });
  commit('stamped operator answer');
  writeFileSync(file, `${readFileSync(file, 'utf8')}\n**2026-10-21** Agent decision (2026-10-21, yolo): keep it blocked.\n`);
  commit('stamped agent answer');
  assert.deepEqual(answered(), { date: '2026-10-21', by: 'agent' }, 'the later decision answers the hold');
  writeFileSync(file, `${readFileSync(file, 'utf8')}\n**2026-10-22** Operator decision (2026-10-19): keep it blocked.\n`);
  commit('older decision with newer stamp');
  assert.deepEqual(answered(), { date: '2026-10-21', by: 'agent' }, 'decision dates determine the latest answer');
  writeFileSync(file, `${readFileSync(file, 'utf8')}\nMore evidence; the hold is unchanged.\n`);
  commit('unrelated edit');
  assert.deepEqual(answered(), { date: '2026-10-21', by: 'agent' }, 'the whole stamped line still matches across history');
  const answers = readFileSync(file, 'utf8');
  for (const bullet of ['', '- ', '* ']) {
    writeFileSync(file, `${original}\n**2026-10-22** ${bullet}Operator decision (2026-10-19): keep it blocked.\n`);
    assert.deepEqual(answered(), { date: '2026-10-19', by: 'operator' }, `the decision date counts with bullet ${JSON.stringify(bullet)}`);
  }
  writeFileSync(file, answers);
  setStatus(p.b, task.id, 'BLOCKED', 'waiting on new evidence');
  commit('change hold state');
  assert.equal(answered(), undefined, 'a committed state change clears a stamped answer');
});

test('a note add date stamp does not turn examples or malformed notes into answers', t => {
  const p = project(t);
  const task = create(p.b, { title: 'Wait for an actual decision' });
  setStatus(p.b, task.id, 'BLOCKED', 'waiting on sign-off');
  const file = join(p.main, task.file);
  const original = readFileSync(file, 'utf8');
  p.git('-C', p.main, 'add', 'backlog'); p.git('-C', p.main, 'commit', '-qm', 'hold');
  const decision = 'Operator decision (2026-10-20): keep it blocked.';
  for (const note of [
    '**2026-10-20** Dependency disposition: {"action":"wait"}',
    `\`\`\`text\n**2026-10-20** ${decision}\n\`\`\``,
    `~~~text\n**2026-10-20** ${decision}\n~~~`,
    `    **2026-10-20** ${decision}`,
    `**2026-99-99** ${decision}`,
    `**2026-02-30** ${decision}`,
    `**2026-10-20**${decision}`,
    `**2026-10-20** Mention ${decision}`,
    '**2026-10-20** Operator decision (2026-99-99): keep it blocked.',
  ]) {
    writeFileSync(file, `${original}\n${note}\n`);
    const r = spawnExited(process.execPath, [join(OPS, 'unblock_queue.mjs'), '--repo', p.main, '--json'], { env: p.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).data.flatMap(c => c.items).find(i => i.id === task.id).answered, undefined, note);
  }
});

test('decision examples and unavailable task history never suppress a question', t => {
  const p = project(t);
  const task = create(p.b, { title: 'Untracked hold', summary: 'Operator decision (2026-10-12): keep it blocked.' });
  setStatus(p.b, task.id, 'BLOCKED', 'vendor');
  const run = () => {
    const r = spawnExited(process.execPath, [join(OPS, 'unblock_queue.mjs'), '--repo', p.main, '--json'], { env: p.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).data[0].items[0];
  };
  assert.equal(run().answered, undefined, 'an untracked task has no trustworthy state history');
  const file = join(p.main, task.file);
  writeFileSync(file, readFileSync(file, 'utf8').replace('Operator decision (2026-10-12): keep it blocked.',
    'An example follows:\n```text\nOperator decision (2026-10-12): keep it blocked.\n```\nMention Operator decision (2026-10-13): in prose.'));
  p.git('-C', p.main, 'add', 'backlog'); p.git('-C', p.main, 'commit', '-qm', 'example only');
  assert.equal(run().answered, undefined, 'quoted examples and inline mentions are not answers');
});

test('malformed decision dates leave the hold unanswered without breaking the queue', t => {
  const p = project(t);
  const task = create(p.b, { title: 'Wait for evidence', summary: 'Operator decision (2026-99-99): keep waiting.' });
  setStatus(p.b, task.id, 'BLOCKED', 'vendor');
  p.git('-C', p.main, 'add', 'backlog'); p.git('-C', p.main, 'commit', '-qm', 'malformed note');
  const r = spawnExited(process.execPath, [join(OPS, 'unblock_queue.mjs'), '--repo', p.main, '--json'], { env: p.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).data[0].items[0].answered, undefined);
});

test('merging an answer followed by a state change keeps the hold unanswered', t => {
  const p = project(t);
  const task = create(p.b, { title: 'Hold through merge' });
  setStatus(p.b, task.id, 'BLOCKED', 'original evidence');
  const file = join(p.main, task.file);
  const commit = message => { p.git('-C', p.main, 'add', 'backlog'); p.git('-C', p.main, 'commit', '-qm', message); };
  const answered = () => {
    const r = spawnExited(process.execPath, [join(OPS, 'unblock_queue.mjs'), '--repo', p.main, '--json'], { env: p.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).data[0].items[0].answered;
  };
  commit('initial hold');
  p.git('-C', p.main, 'switch', '-qc', 'answer');
  writeFileSync(file, `${readFileSync(file, 'utf8')}\nOperator decision (2026-10-12): keep waiting.\n`);
  commit('answer hold');
  setStatus(p.b, task.id, 'BLOCKED', 'new evidence required');
  commit('reopen question');
  assert.equal(answered(), undefined);
  p.git('-C', p.main, 'switch', '-q', p.config.branches.base);
  p.git('-C', p.main, 'merge', '--no-ff', '-qm', 'land answer and later change', 'answer');
  assert.equal(answered(), undefined, 'merging must preserve the order inside the branch');

  p.git('-C', p.main, 'switch', '-qc', 'answer-again');
  writeFileSync(file, `${readFileSync(file, 'utf8')}\nOperator decision (2026-10-13): keep waiting for new evidence.\n`);
  commit('answer the new state');
  p.git('-C', p.main, 'switch', '-q', p.config.branches.base);
  p.git('-C', p.main, 'merge', '--no-ff', '-qm', 'land fresh answer', 'answer-again');
  assert.deepEqual(answered(), { date: '2026-10-13', by: 'operator' }, 'a fresh answer survives a normal merge');
});

test('answered holds remain ranked and counted, while text, pane and dry run separate unanswered questions', async () => {
  const { unblockRow, unblockPane, unblockDryRun } = await import('../ops/unblock_view.mjs');
  const q = queue(ledgerOf([
    row('T-HOLD0000001', { status: 'BLOCKED', blocked_reason: 'vendor sign-off' }),
    row('T-HOLD0000002', { owner: 'operator', title: 'Decide the format' }),
    row('T-WAIT0000001', { depends_on: ['T-HOLD0000001', 'T-HOLD0000002'] }),
  ]), OP);
  q[0].items[0].answered = { date: '2026-10-12', by: 'operator' };
  assert.deepEqual(q.map(c => c.frees), [1]);
  assert.equal(unblockRow(q), 'UNBLOCK · 2 holds · 1 to answer · frees 1');
  for (const text of [queueText(q), unblockPane(q)]) {
    assert.match(text, /2 holds · 1 to answer/);
    assert.match(text, /answered.*2026-10-12.*operator/);
    for (const id of ['T-HOLD0000001', 'T-HOLD0000002', 'T-WAIT0000001']) assert.ok(text.includes(id), id);
  }
  const options = { plan: { branch: 'chore/refresh-unblock-2026-10-12', worktree: '/fixture/wt', action: 'cut', from: 'origin/staging' }, base: 'staging' };
  const dry = unblockDryRun(q, options);
  const questions = dry.slice(dry.indexOf('Questions ('));
  assert.doesNotMatch(questions, /T-HOLD0000001 \(blocked\):/, 'default questions skip an answered hold');
  assert.match(questions, /T-HOLD0000002 \(decision\):/);
  assert.match(dry, /explicit.*re-ask/i);
  q[0].items[1].answered = { date: '2026-10-13', by: 'agent' };
  assert.equal(unblockRow(q), 'UNBLOCK · 2 holds · 0 to answer · frees 1');
  assert.doesNotMatch(unblockDryRun(q, options), /T-HOLD000000[12] \((blocked|decision)\):/);
});

test('unblock.mjs cuts chore/refresh-unblock-<date> from origin/<base>, and reuses it on a second run the same day', (t) => {
  const p = project(t);
  const wt = join(p.base, 'wt');
  const run = () => spawnExited(process.execPath, [join(OPS, 'unblock.mjs'), '--root', wt], { cwd: p.main, env: p.env, encoding: 'utf8' });
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  const u = JSON.parse(r.stdout);
  assert.match(u.branch, /^chore\/refresh-unblock-\d{4}-\d{2}-\d{2}$/);
  assert.equal(u.worktree, join(wt, u.branch.replace(/\//g, '-')));
  assert.equal(p.git('-C', u.worktree, 'rev-parse', 'HEAD'), p.git('-C', p.main, 'rev-parse', `origin/${p.config.branches.base}`));
  assert.equal(p.git('-C', u.worktree, 'branch', '--show-current'), u.branch);

  writeFileSync(join(u.worktree, 'backlog', 'answers.txt'), 'kept\n');   // an earlier session's answers
  const again = run();
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(JSON.parse(again.stdout), u, "the same day's branch and worktree are reused");
  assert.ok(existsSync(join(u.worktree, 'backlog', 'answers.txt')), 'nothing in the reused worktree is reset');

  p.git('-C', p.main, 'worktree', 'remove', '--force', u.worktree);
  const third = run();
  assert.equal(third.status, 0, third.stderr);
  assert.deepEqual(JSON.parse(third.stdout), u, 'a branch whose worktree was removed is checked out again');
});

test('a reused unblock branch says when it is behind origin', async (t) => {
  for (const removed of [false, true]) await t.test(removed ? 'removed worktree' : 'existing worktree', (t) => {
    const p = project(t);
    const run = () => spawnExited(process.execPath, [join(OPS, 'unblock.mjs'), '--root', join(p.base, 'wt')],
      { cwd: p.main, env: p.env, encoding: 'utf8' });
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    const u = JSON.parse(first.stdout), from = `origin/${p.config.branches.base}`;
    const answer = join(u.worktree, 'backlog', 'answers.txt');
    writeFileSync(answer, 'committed answer\n');
    p.git('-C', u.worktree, 'add', 'backlog/answers.txt');
    p.git('-C', u.worktree, 'commit', '-qm', 'answer');
    const head = p.git('-C', p.main, 'rev-parse', u.branch);
    const current = run();
    assert.equal(current.status, 0, current.stderr);
    assert.equal(current.stdout, first.stdout);
    assert.doesNotMatch(current.stderr, /behind/);
    if (removed) p.git('-C', p.main, 'worktree', 'remove', u.worktree);
    else writeFileSync(answer, 'committed answer\nuncommitted answer\n');

    // A separate clone advances origin without updating this checkout's remote-tracking ref.
    const peer = join(p.base, 'peer');
    p.git('clone', '-q', '--no-hardlinks', join(p.base, 'origin.git'), peer); hermeticGit(peer);
    for (let i = 0; i < 2; i++) p.git('-C', peer, 'commit', '--allow-empty', '-qm', `land ${i}`);
    p.git('-C', peer, 'push', '-q', 'origin', p.config.branches.base);
    const remoteHead = p.git('-C', peer, 'rev-parse', 'HEAD');
    assert.notEqual(p.git('-C', p.main, 'rev-parse', from), remoteHead);
    const again = run();
    assert.equal(again.status, 0, again.stderr);
    assert.equal(again.stdout, first.stdout, 'stdout remains exactly the same JSON');
    assert.ok(again.stderr.includes(`${u.branch} is behind ${from} by 2 commits; nothing was moved`), again.stderr);
    assert.equal(p.git('-C', p.main, 'rev-parse', from), remoteHead, 'reuse fetched origin');
    assert.equal(p.git('-C', u.worktree, 'rev-parse', 'HEAD'), head);
    assert.equal(readFileSync(answer, 'utf8'), removed ? 'committed answer\n' : 'committed answer\nuncommitted answer\n');
    const status = p.git('-C', u.worktree, 'status', '--porcelain');
    const worktrees = p.git('-C', p.main, 'worktree', 'list', '--porcelain');

    if (removed) p.git('-C', p.main, 'worktree', 'remove', u.worktree);
    const missing = join(p.base, 'no-such-remote.git');
    p.git('-C', p.main, 'remote', 'set-url', 'origin', missing);
    const offline = run();
    assert.equal(offline.status, 0, offline.stderr);
    assert.equal(offline.stdout, first.stdout);
    assert.match(offline.stderr, /fetch failed.*no-such-remote.git.*does not appear to be a git repository.*may be behind/s);
    assert.doesNotMatch(offline.stderr, /is behind|up to date/);
    assert.equal(p.git('-C', u.worktree, 'rev-parse', 'HEAD'), head);
    assert.equal(p.git('-C', u.worktree, 'status', '--porcelain'), status);
    assert.equal(p.git('-C', p.main, 'worktree', 'list', '--porcelain'), worktrees);
    assert.equal(readFileSync(answer, 'utf8'), removed ? 'committed answer\n' : 'committed answer\nuncommitted answer\n');
  });
});

// The new surface must preserve queue order, deduplicate shared waiters and retain each item's explanation.
test('UNBLOCK row and pane preserve the ranked queue, owners, reasons and downstream trees', async () => {
  const { unblockRow, unblockPane } = await import('../ops/unblock_view.mjs');
  const q = queue(ledgerOf([
    row('T-HOLD0000001', { status: 'BLOCKED', blocked_reason: 'vendor sign-off' }),
    row('T-HOLD0000002', { owner: 'operator', title: 'Decide the format' }),
    row('T-WAIT0000001', { depends_on: ['T-HOLD0000001', 'T-HOLD0000002'] }),
    row('T-WAIT0000002', { depends_on: ['T-WAIT0000001'] }),
    row('T-PREREQ00001'),
    row('T-DECIDE00001', { owner: 'operator', stream: 'resolve_intent', depends_on: ['T-PREREQ00001'] }),
  ]), OP);
  const strip = s => s.replace(/\x1b\[[0-9;]*m/g, '');
  assert.equal(strip(unblockRow(q)), 'UNBLOCK · 4 holds · 4 to answer · frees 3');
  assert.equal(strip(unblockRow([])), 'UNBLOCK · nothing held');
  const pane = strip(unblockPane(q));
  assert.ok(pane.indexOf('T-HOLD0000001') < pane.indexOf('T-PREREQ00001'), pane);
  for (const text of ['blocked', 'decision', 'prerequisite', 'vendor sign-off', 'owner: operator', 'frees 2',
    'T-WAIT0000001  Task T-WAIT0000001', '  T-WAIT0000002  Task T-WAIT0000002']) assert.ok(pane.includes(text), text);
  assert.match(strip(unblockPane([])), /nothing held/);
});

test('day-worktree planning covers cut, branch reuse, worktree reuse and a conflicting destination', async () => {
  const { planDayWorktree } = await import('../ops/unblock.mjs');
  assert.equal(typeof planDayWorktree, 'function', 'the dry run and cutter share a pure decision');
  const args = { root: '/fixture/wt', base: 'staging', branch: 'chore/refresh-unblock-2026-10-12' };
  assert.deepEqual(planDayWorktree(args), { branch: args.branch, worktree: '/fixture/wt/chore-refresh-unblock-2026-10-12', action: 'cut', from: 'origin/staging' });
  assert.equal(planDayWorktree({ ...args, branchExists: true }).action, 'reuse-branch');
  assert.deepEqual(planDayWorktree({ ...args, heldWorktree: '/fixture/held', pathExists: true }),
    { branch: args.branch, worktree: '/fixture/held', action: 'reuse-worktree', from: 'origin/staging' });
  assert.throws(() => planDayWorktree({ ...args, pathExists: true }), /exists but does not have/);
});

test('dry-run questions mirror the command kinds and spell out answer effects and landing', async () => {
  const { unblockDryRun, questionOptions } = await import('../ops/unblock_view.mjs');
  const command = readFileSync(join(ROOT, 'plugin/commands/unblock.md'), 'utf8');
  for (const name of ['resolved', 'unblock it this way', 'keep it blocked', 'drop it']) {
    assert.ok(questionOptions({ kind: 'blocked' }).some(o => o.name === name), name);
    assert.ok(command.includes(name), name);
  }
  for (const name of ['approve it as is', 'reorder', 'drop it']) {
    assert.ok(questionOptions({ kind: 'prerequisite' }).some(o => o.name === name), name);
    assert.ok(command.includes(name), name);
  }
  const q = queue(ledgerOf([row('T-BLOCK000001', { status: 'BLOCKED', blocked_reason: 'vendor' }),
    row('T-PREREQ00001'), row('T-DECIDE00001', { title: 'Decide format', owner: 'operator', depends_on: ['T-PREREQ00001'] })]), OP);
  const plan = { branch: 'chore/refresh-unblock-2026-10-12', worktree: '/fixture/wt', action: 'cut', from: 'origin/staging' };
  const text = unblockDryRun(q, { plan, base: 'staging', yolo: true });
  for (const term of ['origin/staging', 'vendor', 'approve it as is', 'depends_on', 'TODO', 'WONTFIX', 'archive/',
    'owner: agent', 'decision line alone', 'scoping session asks the operator', 'one backlog-only PR to staging', 'stop']) assert.ok(text.includes(term), term);
  assert.match(unblockDryRun(q, { plan, base: 'staging', yolo: false }), /landing consent/);
});

/** What a read-only dry run leaves as it was: every file under a checkout (its .git too), its branches and worktrees. */
function repoSnapshot(p, dir) {
  const h = createHash('sha256');
  const walk = d => { for (const e of readdirSync(d, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
    const f = join(d, e.name); h.update(f); if (e.isDirectory()) walk(f); else if (e.isFile()) h.update(readFileSync(f));
  } }; walk(dir);
  return [h.digest('hex'), p.git('-C', dir, 'branch', '--list'), p.git('-C', dir, 'worktree', 'list', '--porcelain')];
}

/** A PATH whose git refuses every fetch and leaves `fetched` behind, so a dry run that fetches is caught. */
function noFetchPath(p) {
  const bin = join(p.base, 'shims'); mkdirSync(bin);
  const realGit = spawnSync('sh', ['-c', 'command -v git'], { env: p.env, encoding: 'utf8' }).stdout.trim();
  const fetched = join(p.base, 'fetched');
  writeFileSync(join(bin, 'git'), `#!/bin/sh\nfor arg in "$@"; do if [ "$arg" = fetch ]; then touch '${fetched}'; exit 97; fi; done\nexec '${realGit}' "$@"\n`);
  chmodSync(join(bin, 'git'), 0o755);
  return { PATH: `${bin}:${process.env.PATH}`, fetched }; // path-allow: git and zsh exercise the scratch worktree cutter with provider stubs
}

test('UNBLOCK dry run fetches nothing and leaves files, branches and worktrees untouched, including reuse', async t => {
  const { today, cutUnblockWorktree } = await import('../ops/unblock.mjs');
  const p = project(t), root = join(p.base, 'wt');
  const stuck = create(p.b, { title: 'Ship importer' }).id;
  setStatus(p.b, stuck, 'BLOCKED', 'vendor approval');
  const { PATH, fetched } = noFetchPath(p);
  const run = () => spawnExited(process.execPath, [join(OPS, 'unblock_view.mjs'), '--repo', p.main, '--root', root, '--dry-run'],
    { cwd: p.base, env: { ...p.env, PATH }, encoding: 'utf8' });
  const snapshot = () => repoSnapshot(p, p.main);
  for (const action of ['cut', 'reuse branch', 'reuse worktree']) {
    const before = snapshot(), out = run();
    assert.equal(out.status, 0, out.stderr);
    assert.ok(out.stdout.includes(`chore/refresh-unblock-${today()}`));
    assert.ok(out.stdout.includes(action), out.stdout);
    assert.ok(out.stdout.includes('vendor approval'));
    assert.deepEqual(snapshot(), before, action);
    assert.ok(!existsSync(fetched), 'no git fetch');
    if (action === 'cut') p.git('-C', p.main, 'branch', `chore/refresh-unblock-${today()}`);
    if (action === 'reuse branch') cutUnblockWorktree({ main: p.main, root, base: p.config.branches.base });
  }
});

/**
 * The scratch project with its own configured worktree root (~/local-wt), an external linked worktree of it, and a
 * second adopted repository (~/other-wt) whose complete exported snapshot the dry run inherits (T-MVKFJWNQJ2H4).
 */
async function foreignSnapshotProject(t) {
  const { today } = await import('../ops/unblock.mjs');
  const p = project(t), home = p.env.HOME, day = `chore-refresh-unblock-${today()}`;
  const file = join(p.main, '.orbit', 'config.json');
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), paths: { worktrees: '~/local-wt' } }, null, 2)}\n`);
  p.git('-C', p.main, 'commit', '-qam', 'local worktree root');
  const linked = join(p.base, 'linked');
  p.git('-C', p.main, 'worktree', 'add', '-qb', 'task', linked);
  const other = join(p.base, 'other');
  adoptFixture(other, { extra: { name: 'other', paths: { worktrees: '~/other-wt' } } });
  p.git('init', '-q', '-b', 'staging', other); hermeticGit(other);
  p.git('-C', other, 'add', '-A'); p.git('-C', other, 'commit', '-q', '-m', 'other project');
  const foreign = {
    ORBIT_MAIN: other, ORBIT_WT: join(home, 'other-wt'), ORBIT_BASE: 'staging', ORBIT_BACKLOG_DIR: 'docs/backlog',
    ORBIT_BACKLOG_CLI: 'scripts/backlog.sh', ORBIT_ADAPTER: join(other, '.orbit', 'adapter.mjs'), ORBIT_BACKLOG_OPERATOR: 'operator',
    ORBIT_IDEAS: join(home, 'other-ideas'), ORBIT_PROJECT: 'other',
  };
  const { PATH, fetched } = noFetchPath(p);
  const dry = (repo, facts, ...args) => spawnExited(process.execPath, [join(OPS, 'unblock_view.mjs'), '--repo', repo, ...args, '--dry-run'],
    { cwd: p.base, env: { ...p.env, ...facts, PATH }, encoding: 'utf8' });
  return { p, home, day, linked, other, foreign, dry, fetched };
}

test('UNBLOCK dry run plans under the explicit repository\'s worktree root, not a foreign snapshot\'s ORBIT_WT', async t => {
  const { p, home, day, linked, other, foreign, dry, fetched } = await foreignSnapshotProject(t);
  const worktree = (r, why) => {
    assert.equal(r.status, 0, `${why}: ${r.stderr}`);
    return r.stdout.match(/^Worktree: (.*)$/m)?.[1];
  };
  const explicit = join(p.base, 'explicit'), override = join(p.base, 'override-wt');
  const before = [repoSnapshot(p, p.main), repoSnapshot(p, other)];
  for (const repo of [p.main, linked]) {
    assert.equal(worktree(dry(repo, foreign), `foreign snapshot, --repo ${repo}`), join(home, 'local-wt', day),
      `the foreign ORBIT_WT is not this repository's root (--repo ${repo})`);
    assert.equal(worktree(dry(repo, foreign, '--root', explicit), `--root, --repo ${repo}`), join(explicit, day), 'explicit --root wins');
  }
  assert.equal(worktree(dry(p.main, { ORBIT_MAIN: linked, ORBIT_WT: override }), 'same repository'), join(override, day),
    'a snapshot scoped to a linked worktree of the same repository keeps its ORBIT_WT');
  assert.equal(worktree(dry(p.main, { ORBIT_WT: override }), 'unscoped'), join(override, day), 'an unscoped ORBIT_WT is kept');
  assert.deepEqual([repoSnapshot(p, p.main), repoSnapshot(p, other)], before, 'no file, branch or worktree changes in either repository');
  assert.ok(!existsSync(fetched), 'no git fetch');
  for (const root of ['local-wt', 'other-wt']) assert.ok(!existsSync(join(home, root)), `dry run creates no ${root}`);
});

test('a foreign ORBIT_WT cannot hide an occupied day path in the explicit repository\'s worktree root', async t => {
  const { p, home, day, foreign, dry } = await foreignSnapshotProject(t);
  const occupied = join(home, 'local-wt', day);
  mkdirSync(occupied, { recursive: true });
  const r = dry(p.main, foreign);
  assert.notEqual(r.status, 0, r.stdout);
  assert.ok(r.stderr.includes(`${occupied} exists but does not have`), r.stderr);
  assert.equal(r.stdout, '');
});

test('UNBLOCK dry run records operator decisions in both yolo modes', async () => {
  const { unblockDryRun } = await import('../ops/unblock_view.mjs');
  const plan = { branch: 'chore/refresh-unblock-2026-10-12', worktree: '/fixture/wt', action: 'cut', from: 'origin/staging' };
  const autonomous = unblockDryRun([], { plan, base: 'staging', yolo: true });
  assert.match(autonomous, /Operator decision \(YYYY-MM-DD\)/);
  assert.doesNotMatch(autonomous, /Agent decision/);
  assert.match(unblockDryRun([], { plan, base: 'staging', yolo: false }), /Operator decision \(YYYY-MM-DD\)/);
});

test('dry run cannot write a row file, even when both flags are supplied', t => {
  const p = project(t), file = join(p.main, 'backlog', 'dry-row');
  const r = spawnExited(process.execPath, [join(OPS, 'unblock_view.mjs'), '--repo', p.main, '--dry-run', '--row-file', file],
    { cwd: p.main, env: p.env, encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.ok(!existsSync(file));
});

test('dry-run CLI reads the fixture repository YOLO switch rather than assuming interactive mode', async t => {
  const { switchOn } = await import('../lib/yolo.mjs');
  const p = project(t);
  const config = join(p.main, '.orbit', 'config.json');
  const c = JSON.parse(readFileSync(config, 'utf8')); c.yolo = { migrations: 'none' };
  writeFileSync(config, JSON.stringify(c));
  const on = switchOn(p.main, { env: p.env, installed: () => false });
  assert.equal(on.ok, true, on.message);
  const r = spawnExited(process.execPath, [join(OPS, 'unblock_view.mjs'), '--repo', p.main, '--dry-run'],
    { cwd: p.main, env: p.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /scoping session asks the operator/);
  assert.match(r.stdout, /Operator decision/);
  assert.doesNotMatch(r.stdout, /Agent decision/);
});


test('UNBLOCK tab declares scoping before Claude starts', { skip: spawnSync('sh', ['-c', 'command -v zsh']).status !== 0 }, t => {
  const p = project(t), root = join(p.base, 'wt'), seen = join(p.base, 'role');
  const bin = join(p.base, 'shims'); mkdirSync(bin);
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\nprintf "%s" "$ORBIT_SESSION_ROLE" > "$ROLE_SEEN"\n'); chmodSync(join(bin, 'claude'), 0o755);
  const r = spawnExited('zsh', ['-f', '-c', `source ${JSON.stringify(join(OPS, 'agents.zsh'))}
claude() { command claude "$@"; }
_agent_tab() { (cd "$2" && eval "$4"); }
_backlog_unblock`], { cwd: p.main, env: { ...p.env, PATH: `${bin}:${process.env.PATH}`, ORBIT_WT: root, ROLE_SEEN: seen, ORBIT_SESSION_ROLE: 'execute' }, encoding: 'utf8' }); // path-allow: git and zsh exercise the scratch worktree cutter with provider stubs
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(seen, 'utf8'), 'scoping');
});

// Removing discovery collection, title matching or durable answer filtering must fail these entry-point tests.
test('found sweep reads committed cursors and held events, deduplicates, and filters open and archived titles', t => {
  const p = project(t);
  const run = (...args) => spawnExited(process.execPath, [join(OPS, 'unblock_queue.mjs'), '--repo', p.main, ...args],
    { cwd: p.base, env: p.env, encoding: 'utf8' });
  const cursor = join(p.main, 'batches', 'one', 'CURSOR.md');
  mkdirSync(join(p.main, 'batches', 'one'), { recursive: true });
  writeFileSync(cursor, '# Cursor\n- Found: Retain discoveries\n- Found: Already open\n- Found: Already archived\n- Found: none\nFound work: legacy free text\n');
  create(p.b, { title: 'Already open' });
  const archived = create(p.b, { title: 'Already archived' }).id;
  setStatus(p.b, archived, 'WONTFIX');
  const blocked = create(p.b, { title: 'Blocked importer' }).id;
  setStatus(p.b, blocked, 'BLOCKED', 'vendor');
  p.git('-C', p.main, 'add', 'batches', 'backlog');
  p.git('-C', p.main, 'commit', '-q', '-m', 'committed discoveries');
  // Neither an edited committed file nor a new untracked cursor contributes its working text.
  writeFileSync(cursor, '- Found: Working edit\n');
  mkdirSync(join(p.main, 'batches', 'untracked'), { recursive: true });
  writeFileSync(join(p.main, 'batches', 'untracked', 'CURSOR.md'), '- Found: Untracked discovery\n');
  const programs = join(p.main, '.orbit', 'programs', 'program-one');
  mkdirSync(programs, { recursive: true });
  writeFileSync(join(programs, 'log.jsonl'), [
    { event: 'found-held', items: [' retain   DISCOVERIES ', 'Repair held work'], run_id: 'run-one', unit: 2 },
    { event: 'held', detail: 'Not a discovery' },
  ].map(e => JSON.stringify(e)).join('\n') + '\n' + '{\"event\":');
  const out = run('--json');
  assert.equal(out.status, 0, out.stderr);
  const q = JSON.parse(out.stdout).data;
  assert.deepEqual(q[0].items.map(i => [i.id, i.kind]), [[blocked, 'blocked']], 'the existing holds stay first');
  assert.equal(q.length, 2, 'one hold cluster and one found cluster');
  assert.equal(q[1].kind, 'found');
  assert.deepEqual(q[1].items.map(i => [i.title, i.kind]), [['Retain discoveries', 'found'], ['Repair held work', 'found']]);
  assert.deepEqual(q[1].items[0].sources, ['batches/one/CURSOR.md:2', `${join(programs, 'log.jsonl')}:1`]);
  assert.deepEqual([q[1].frees, q[1].freed], [0, []]);
  assert.match(run().stdout, /Retain discoveries/);
  // A different title after mint still has a durable association to the original discovery.
  writeFileSync(join(p.b.dir, 'found-decisions.json'), JSON.stringify([
    { found: ' RETAIN discoveries ', decision: 'decline', date: '2026-10-12', reason: 'not needed' },
    { found: 'Repair held work', decision: 'mint', task: create(p.b, { title: 'A scoped repair title' }).id,
      date: '2026-10-12', reason: 'needed' },
  ]));
  p.git('-C', p.main, 'add', 'backlog/found-decisions.json', 'backlog');
  p.git('-C', p.main, 'commit', '-q', '-m', 'answers in the backlog-only change');
  const after = run('--json');
  assert.equal(after.status, 0, after.stderr);
  assert.deepEqual(JSON.parse(after.stdout).data.map(c => c.items.map(i => i.kind)), [['blocked']], 'answered discoveries never resurface');
});

test('found sweep follows project plans and backlog directories and linked worktrees share program evidence', t => {
  const p = project(t);
  const configFile = join(p.main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.chain.plans = 'docs/batches'; config.backlog.dir = 'docs/backlog';
  mkdirSync(join(p.main, 'docs', 'backlog'), { recursive: true });
  mkdirSync(join(p.main, 'docs', 'batches', 'two'), { recursive: true });
  writeFileSync(configFile, JSON.stringify(config));
  writeFileSync(join(p.main, 'docs', 'batches', 'two', 'CURSOR.md'), '- Found: Configured path discovery\n');
  p.git('-C', p.main, 'add', '.orbit/config.json', 'docs'); p.git('-C', p.main, 'commit', '-q', '-m', 'custom paths');
  const wt = join(p.base, 'linked');
  p.git('-C', p.main, 'worktree', 'add', '-q', '-b', 'chore/test', wt);
  const program = join(p.env.CHAIN_PROGRAMS_DIR, 'held'); mkdirSync(program, { recursive: true });
  writeFileSync(join(program, 'log.jsonl'), JSON.stringify({ event: 'found-held', items: ['Shared held discovery'] }) + '\n');
  // No override: the linked checkout must resolve the main checkout's runtime logs.
  const { CHAIN_PROGRAMS_DIR, ...env } = p.env;
  const r = spawnExited(process.execPath, [join(OPS, 'unblock_queue.mjs'), '--repo', wt, '--json'], { cwd: wt, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).data.length, 1, 'discovery-only queue');
  assert.deepEqual(JSON.parse(r.stdout).data[0].items.map(i => i.title), ['Configured path discovery', 'Shared held discovery']);
  const source = JSON.parse(r.stdout).data[0].items[1].sources[0].replace(/:\d+$/, '');
  assert.equal(readFileSync(source, 'utf8'), JSON.stringify({ event: 'found-held', items: ['Shared held discovery'] }) + '\n',
    'program source is readable from the linked worktree');
});

test('invalid discovery decisions fail visibly rather than silently asking declined work again', t => {
  const p = project(t);
  writeFileSync(join(p.b.dir, 'found-decisions.json'), '{broken');
  const r = spawnExited(process.execPath, [join(OPS, 'unblock_queue.mjs'), '--repo', p.main, '--json'],
    { cwd: p.main, env: p.env, encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.equal(JSON.parse(r.stdout).ok, false);
  assert.match(r.stderr, /found-decisions/);
});

test('found questions preview mint, decline and covered, with sources and durable backlog-only answers', async () => {
  const { questionOptions, unblockDryRun, unblockRow } = await import('../ops/unblock_view.mjs');
  const item = { id: 'found-one', kind: 'found', title: 'Repair retained work', sources: ['batches/one/CURSOR.md:2'],
    frees: 0, freed: [], holds: [], tree: [] };
  const q = [{ kind: 'found', frees: 0, freed: [], items: [item] }];
  assert.deepEqual(questionOptions(item).map(o => o.name), ['mint', 'decline', 'covered', 'stop']);
  assert.match(questionOptions(item).find(o => o.name === 'covered').effect, /existing task id.*original sources/);
  assert.equal(unblockRow(q), 'UNBLOCK · 0 holds · 0 to answer · frees 0 · 1 found');
  const text = unblockDryRun(q, { plan: { branch: 'chore/test', worktree: '/fixture/wt', action: 'cut', from: 'origin/main' }, base: 'main' });
  for (const expected of ['mint / decline', 'batches/one/CURSOR.md:2', 'kind template', 'found-decisions.json', 'one backlog-only PR']) assert.ok(text.includes(expected), expected);
});

test('/unblock found contract asks mint / decline / covered and records all three in its single PR', () => {
  const command = readFileSync(join(ROOT, 'plugin', 'commands', 'unblock.md'), 'utf8');
  for (const expected of ['**found**', 'mint / decline / covered', 'templates/kinds/<kind>.md', 'found-decisions.json', '"decision":"decline"', '"decision":"mint"', '"decision":"covered"', '- Found: <text>']) assert.ok(command.includes(expected), expected);
});


test('found-only dry run shows the mint / decline / covered protocol without changing the checkout or runtime log', t => {
  const p = project(t);
  const program = join(p.env.CHAIN_PROGRAMS_DIR, 'held'); mkdirSync(program, { recursive: true });
  const log = join(program, 'log.jsonl');
  const evidence = JSON.stringify({ event: 'found-held', items: ['Review held work'] }) + '\n';
  writeFileSync(log, evidence);
  const before = p.git('-C', p.main, 'status', '--porcelain');
  const r = spawnExited(process.execPath, [join(OPS, 'unblock_view.mjs'), '--repo', p.main, '--dry-run'],
    { cwd: p.base, env: p.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /mint \/ decline \/ covered: Review held work/);
  assert.match(r.stdout, /0 holds · 0 to answer · frees 0 · 1 found/);
  assert.equal(p.git('-C', p.main, 'status', '--porcelain'), before);
  assert.equal(readFileSync(log, 'utf8'), evidence);
  assert.ok(!existsSync(join(p.b.dir, 'found-decisions.json')));
});
