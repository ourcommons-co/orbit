// fixture.test.mjs: the offline transfer probe of docs/research/project-memory-delivery.md (RS-MWYQGMYGSYXB).
//
//   node --test docs/research/project-memory-delivery/fixture.test.mjs
//
// What it builds, all under one temporary folder, with synthetic lessons only:
//   - a disposable operator home, a second-device home and an empty worker home;
//   - project A (a main checkout, a linked worktree and a fresh clone) and an unrelated project B;
//   - project A's memory folder, where Orbit's own resolver puts it, driven through Orbit's own code (fixture.mjs): the
//     lesson is captured with plugin/scripts/memory-inbox-add.mjs from the linked worktree, approved with runSwap from
//     plugin/scripts/memory-swap.mjs, then edited again with inbox-add, so the edit is pending: staged in _staged/
//     since EN-MWYXU6GZ8B8U, with the approved body still live.
// The approved body answers the probe question one way, the pending edit another, project B's lesson a third.
//
// What it compares: the text each launch delivers today, the index Claude Code's documented loader would read, and
// three candidates from candidate.mjs. The launches are Orbit's two: a drain (orbit drain, which starts each task with
// orbit dispatch --headless and appends its note) and a manual dispatch (Ops' task command to a terminal, or orbit
// dispatch --headless by hand). Their text is ops/task_brief.mjs, the drain's own note (ops/drain.mjs) and the real
// pack prepend; SEEDLING's read-only brief is beside them. Each text is handed to reader.mjs, a separate process that
// is given only that text, a folder and a home.
//
// Stand-ins, named so nothing here is read as more than it is:
//   - the proposal files are written by this fixture, where /memory-consolidate (a model) writes them;
//   - runSwap's confirmation is injected, where the operator types `swap` at a terminal;
//   - the "native index" rows apply Claude Code's documented rule to files; no Claude Code process runs;
//   - reader.mjs is not a model, and --confine is a path check, not a sandbox.
// So every row is a fixture observation of what a session could reach. Whether a model opens the file, and whether an
// isolated worker's sandbox allows the read, are live observations (the note's "Live observations still needed").
//
// The table it produces is pinned in observations.json; PROBE_WRITE_OBSERVATIONS=1 rewrites that file.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ANSWER, INDEX, INDEX_HEAD, KEY, ROW, TASK, TOPIC, approve, build, capture, cliMemoryDir, destroy, drainNote, env, fx, git, node, propose, script,
  setProcesses, swap, taskBrief, topic,
} from './fixture.mjs';
import { hermeticEnv } from '../../../tests/helpers/hermetic-env.mjs';
import { hermeticGit } from '../../../tests/helpers/hermetic-git.mjs';
import { memoryDir, projectSlug } from '../../../plugin/lib/claude-paths.mjs';
import { INBOX_FILE, STAGED_DIR } from '../../../plugin/scripts/memory-row-validator.mjs';
import { commitMessage } from '../../../plugin/scripts/memory-swap.mjs';
import {
  GENERIC_POINTER, INDEX_FILE, LIMITS, MANIFEST_FILE, SNAPSHOT_DIR, approvedRevision, exportApproved, memoryPointer, snapshotState, withMemoryPointer,
} from './candidate.mjs';

const HERE = fileURLToPath(new URL('./', import.meta.url));
const READER = join(HERE, 'reader.mjs');
const OBSERVATIONS = join(HERE, 'observations.json');

/** A fresh reader: its own process, started in `cwd` under `home`, given `text` and nothing else. */
function reader(text, { cwd = fx.wtA, home = fx.worker, confine = false } = {}) {
  const r = spawnSync(process.execPath, [READER, '--key', KEY, ...(confine ? ['--confine'] : [])],
    { cwd, input: text, encoding: 'utf8', env: hermeticEnv({ HOME: home, GIT_CONFIG_GLOBAL: env.GIT_CONFIG_GLOBAL, GIT_CONFIG_NOSYSTEM: '1' }) });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

/**
 * Claude Code's documented loader, applied to files: the first 200 lines or 25 KB of MEMORY.md in the folder of the
 * session's main checkout, under the session's home; a topic is then opened from that folder. No Claude Code runs.
 */
function nativeIndex({ cwd, home }) {
  const dir = cliMemoryDir(cwd, home);
  if (!existsSync(join(dir, INDEX_FILE))) return { pointer: null, index_read: false, topic_read: false, revision: null, answer: null, refused: [] };
  const loaded = readFileSync(join(dir, INDEX_FILE), 'utf8').split('\n').slice(0, 200).join('\n').slice(0, 25_000);
  return { ...reader(`${loaded}\n\nAuto-memory folder: ${dir}/\n`, { cwd, home }), pointer: 'native index' };
}

const WHICH = Object.fromEntries(Object.entries(ANSWER).map(([k, v]) => [v, k === 'other' ? 'other project' : k]));
/** One table row: what was supplied, what was read, at which revision, and which answer came back. */
function observe(arm, session, o) {
  const row = {
    arm, session,
    pointer: o.pointer ?? 'none',
    read: o.topic_read ? 'index and lesson' : o.index_read ? 'index only' : o.refused.length ? `refused: ${o.refused.join(', ')}` : 'nothing',
    revision: !o.topic_read ? 'none' : o.revision === fx.approved ? 'approved' : o.revision ? 'another' : 'unknown: the live file',
    answer: o.answer === null ? 'none' : WHICH[o.answer] ?? 'unexpected',
  };
  fx.rows.push(row);
  return row;
}

before(build);
after(destroy);

test('resolution: a linked worktree shares its main checkout\'s store; a fresh clone, a second device and a worker home do not', () => {
  assert.equal(fx.memA, memoryDir({ from: fx.projA, env: { CLAUDE_CONFIG_DIR: join(fx.operator, '.claude') } }));
  assert.equal(fx.memA, join(fx.operator, '.claude', 'projects', projectSlug(fx.projA), 'memory'));
  assert.equal(cliMemoryDir(fx.wtA, fx.operator), fx.memA, 'the worktree resolves to the main checkout\'s folder');
  assert.notEqual(cliMemoryDir(fx.cloneA, fx.operator), fx.memA, 'a clone is another main checkout, so another folder');
  assert.notEqual(cliMemoryDir(fx.wtA, fx.device), fx.memA);
  assert.equal(cliMemoryDir(fx.wtA, fx.worker), join(fx.worker, '.claude', 'projects', projectSlug(fx.projA), 'memory'),
    'a session whose HOME is a worker home is pointed at a folder under that home');
  assert.notEqual(fx.memB, fx.memA);
  for (const dir of [cliMemoryDir(fx.cloneA, fx.operator), cliMemoryDir(fx.wtA, fx.device), cliMemoryDir(fx.wtA, fx.worker)]) assert.equal(existsSync(dir), false, dir);
});

test('lifecycle: the swap approves the index row; a later inbox-add stages the indexed lesson\'s edit and the approved body stays live', () => {
  assert.match(fx.firstCapture.stdout, /is now its own git repository/, 'the first capture made the folder a repository');
  // Approval left the index holding the row, and the approved body in the approval commit.
  assert.equal(fx.indexAtApproval, INDEX);
  assert.match(git(fx.memA, ['show', `${fx.approved}:${TOPIC}`]), new RegExp(`^answer: ${ANSWER.approved}$`, 'm'));
  assert.equal(git(fx.memA, ['log', '-1', '--format=%s', fx.approved]).trim(), commitMessage('2026-01-05'));
  // The pending edit (EN-MWYXU6GZ8B8U): the same index, byte for byte, still leads to the approved body; the edit waits
  // in _staged/ for the swap to install it.
  assert.equal(readFileSync(join(fx.memA, INDEX_FILE), 'utf8'), fx.indexAtApproval, 'the live index did not change');
  assert.match(readFileSync(join(fx.memA, TOPIC), 'utf8'), new RegExp(`^answer: ${ANSWER.approved}$`, 'm'), 'the live lesson is still the approved body');
  assert.match(readFileSync(join(fx.memA, STAGED_DIR, TOPIC), 'utf8'), new RegExp(`^answer: ${ANSWER.pending}$`, 'm'), 'the edit is staged');
  assert.match(fx.pendingCapture.stdout, /the edit is staged/);
  assert.match(readFileSync(join(fx.memA, INBOX_FILE), 'utf8'), /\(probe-lesson\.md\)/, 'its replacement row waits in the inbox');
  assert.equal(git(fx.memA, ['log', '-1', '--format=%s']).trim(), `memory-inbox-add: queue ${TOPIC}`);
  assert.deepEqual(git(fx.memA, ['show', '--name-only', '--format=', 'HEAD']).trim().split('\n').sort(), [INBOX_FILE, `${STAGED_DIR}/${TOPIC}`].sort(),
    'that commit names the staged copy and the inbox, never the index or the live lesson');
  // The candidate's resolver still names the approval, and says the index itself is clean.
  assert.deepEqual(approvedRevision({ memoryDir: fx.memA, env }), { state: 'approved', revision: fx.approved, dirty: false });
});

test('capture under a worker home never reaches the project\'s store: today it is stranded in a new store under that home', (t) => {
  const head = git(fx.memA, ['rev-parse', 'HEAD']).trim();
  const r = capture({ cwd: fx.wtA, home: fx.worker, answer: 'stranded-00' });
  const stranded = join(fx.worker, '.claude', 'projects', projectSlug(fx.projA), 'memory');
  // The store the operator curates is untouched either way.
  assert.equal(git(fx.memA, ['rev-parse', 'HEAD']).trim(), head);
  assert.match(readFileSync(join(fx.memA, TOPIC), 'utf8'), new RegExp(`^answer: ${ANSWER.approved}$`, 'm'));
  // Today the command reports success: its gate lock creates the missing folder (acquireStateLock in plugin/lib/state.mjs),
  // so the "memory dir does not exist" refusal is never reached, and the lesson sits where no session and no
  // consolidation looks. A refusal (exit 1) is the repaired behaviour; either way the lesson misses the operator's store.
  if (r.status === 0) {
    assert.ok(r.stdout.includes(`queued in ${join(stranded, INBOX_FILE)}`), r.stdout);
    assert.match(readFileSync(join(stranded, TOPIC), 'utf8'), /^answer: stranded-00$/m);
    t.diagnostic('inbox-add under a worker home: exit 0, the lesson is stranded under that home');
    rmSync(join(fx.worker, '.claude'), { recursive: true, force: true });   // later rows start from an empty worker home
  } else {
    assert.match(r.stderr, /memory dir does not exist/);
    t.diagnostic('inbox-add under a worker home: refused');
  }
});

test('baseline: no Orbit-managed launch supplies a pointer; the native index leads to the approved body, the edit being staged', async () => {
  // What Orbit hands the session, by harness and launch. A drain takes Claude Code, Codex or Mirror (ops/drain.mjs
  // refuses Antigravity, which needs a pinned profile); a manual dispatch takes all four, Antigravity headless only.
  // Every brief asks for a lesson to be captured; none says where to read one.
  const SAYS = { drain: 'drain', interactive: 'manual dispatch to a terminal', headless: 'manual headless dispatch' };
  fx.briefs = {};
  for (const [mode, launch] of [['claude', 'drain'], ['codex', 'drain'], ['mirror', 'drain'],
    ['claude', 'interactive'], ['codex', 'interactive'], ['mirror', 'interactive'],
    ['claude', 'headless'], ['codex', 'headless'], ['mirror', 'headless'], ['antigravity', 'headless']]) {
    const brief = fx.briefs[`${mode} ${launch}`] = taskBrief(mode, launch);
    const session = `${mode}, ${SAYS[launch]}, linked worktree`;
    assert.match(brief, /orbit memory inbox-add --topic-file/, `${session}: asked to capture`);
    assert.ok(!brief.includes(fx.memA) && !brief.includes('.claude/projects'), `${session}: no memory folder named`);
    assert.deepEqual(observe('baseline: the brief Orbit hands the session', session, reader(brief)),
      { arm: 'baseline: the brief Orbit hands the session', session, pointer: 'none', read: 'nothing', revision: 'none', answer: 'none' });
  }
  assert.ok(fx.briefs['mirror headless'].startsWith('# implement-docs'), 'the pack starts Mirror\'s turn');
  // A drain's brief ends with its note: who launched the task, the landing terms and the project's own drain note,
  // the one place a drain already hands every harness the repository's recurring friction. It carries no lesson.
  const note = drainNote();
  assert.match(note, /^Drain `en-probe0000001` dispatched this task/);
  assert.ok(fx.briefs['codex drain'].endsWith(`## Note from the operator\n${note}`));
  assert.ok(!/memory/i.test(note), 'the drain\'s note says nothing about memory');

  // The one brief that names the folder today: SEEDLING's, for a read-only session, and it names the live folder,
  // which holds the approved body while the edit is staged.
  const seedling = node(['--input-type=module', '-e', `import { renderBrief } from ${JSON.stringify(script('ops/brainstorm_brief.mjs'))};
    process.stdout.write(renderBrief({ agent: 'codex', topic: 'probe', sha: '0000000', note: ${JSON.stringify(join(fx.base, 'note.md'))}, ops: ${JSON.stringify(script('ops'))}, main: ${JSON.stringify(fx.projA)} }));`], { cwd: fx.projA });
  assert.equal(seedling.status, 0, seedling.stderr);
  assert.ok(seedling.stdout.includes(`cross-session memory (${fx.memA}/)`));
  assert.equal(observe('baseline: SEEDLING brief', 'codex, read-only brainstorm, main checkout', reader(seedling.stdout, { cwd: fx.projA })).answer, 'approved');

  // Claude Code's own loader (documented; applied to the files, not run).
  assert.equal(observe('baseline: native Claude index', 'main checkout, operator home', nativeIndex({ cwd: fx.projA, home: fx.operator })).answer, 'approved');
  assert.deepEqual(observe('baseline: native Claude index', 'linked worktree, operator home', nativeIndex({ cwd: fx.wtA, home: fx.operator })),
    { arm: 'baseline: native Claude index', session: 'linked worktree, operator home', pointer: 'native index', read: 'index and lesson', revision: 'unknown: the live file', answer: 'approved' });
  for (const [session, where] of [['fresh clone, operator home', { cwd: fx.cloneA, home: fx.operator }], ['linked worktree, second device', { cwd: fx.wtA, home: fx.device }],
    ['linked worktree, worker home', { cwd: fx.wtA, home: fx.worker }]]) {
    assert.equal(observe('baseline: native Claude index', session, nativeIndex(where)).read, 'nothing', session);
  }
  assert.equal(observe('baseline: native Claude index', 'project B main checkout, operator home', nativeIndex({ cwd: fx.projB, home: fx.operator })).answer, 'other project');
});

test('candidates: only a copy at the approved revision, inside the worktree, gives every reader the approved answer', () => {
  // Each candidate is what dispatch would add to a drain's brief, the task brief and the drain's note together.
  const brief = fx.briefs['codex drain'];
  const section = (text) => withMemoryPointer(brief, text);

  // A. A pointer to the live folder (what SEEDLING's brief does). With the edit staged it is the approved body, at no
  // revision a reader can name, and a confined reader is refused.
  const live = section(`## Project memory\nThis project's lessons are in ${fx.memA}/: read MEMORY.md there and open the rows that fit this task.`);
  assert.equal(observe('candidate A: pointer to the live folder', 'codex, drain, linked worktree', reader(live)).answer, 'approved');
  assert.match(observe('candidate A: pointer to the live folder', 'codex, drain, confined to the worktree', reader(live, { confine: true })).read, /^refused/);

  // B. A pointer pinned to the approved revision, read with git. Right for a reader with the host path and git; refused when confined.
  const pinned = section(`## Project memory\nThis project's approved lessons: run \`git -C ${fx.memA} show ${fx.approved}:${INDEX_FILE}\`, then the same command for each row that fits this task.`);
  assert.deepEqual(observe('candidate B: pointer pinned to the approved revision', 'codex, drain, linked worktree', reader(pinned)),
    { arm: 'candidate B: pointer pinned to the approved revision', session: 'codex, drain, linked worktree', pointer: 'pinned', read: 'index and lesson', revision: 'approved', answer: 'approved' });
  assert.match(observe('candidate B: pointer pinned to the approved revision', 'codex, drain, confined to the worktree', reader(pinned, { confine: true })).read, /^refused/);

  // C. The smallest candidate: the approved index and its lessons copied into the worktree, and a bounded pointer.
  const exported = exportApproved({ memoryDir: fx.memA, worktree: fx.wtA, env });
  assert.equal(exported.state, 'delivered');
  assert.deepEqual({ revision: exported.manifest.revision, pending_rows: exported.manifest.pending_rows, changed: exported.manifest.topics_changed_since_approval, states: exported.manifest.topics.map((t) => t.state) },
    { revision: fx.approved, pending_rows: 1, changed: 1, states: ['ok'] });
  const pointer = memoryPointer(exported);
  assert.ok(Buffer.byteLength(pointer) <= LIMITS.pointerBytes, `${Buffer.byteLength(pointer)} bytes`);
  assert.ok(!pointer.includes(fx.base), 'the pointer names no host path');
  fx.pointerBytes = Buffer.byteLength(pointer);
  const snapshot = section(pointer);
  for (const [session, how] of [['codex, drain, linked worktree', {}], ['codex, drain, confined to the worktree', { confine: true }]]) {
    assert.deepEqual(observe('candidate C: approved copy in the worktree', session, reader(snapshot, how)),
      { arm: 'candidate C: approved copy in the worktree', session, pointer: 'copy', read: 'index and lesson', revision: 'approved', answer: 'approved' });
  }
  // Mirror in a drain, Antigravity by hand: one turn, so the pointer starts it, before the pack.
  assert.equal(observe('candidate C: approved copy in the worktree', 'mirror, drain, one turn, confined',
    reader(withMemoryPointer(fx.briefs['mirror drain'], pointer), { confine: true })).answer, 'approved');
  assert.equal(observe('candidate C: approved copy in the worktree', 'antigravity, manual headless dispatch, one turn, worker home, confined',
    reader(withMemoryPointer(fx.briefs['antigravity headless'], pointer), { confine: true, home: fx.worker })).answer, 'approved');
  // The pointer is in the brief once. A drain's bounded recovery relaunches from the saved brief, which already holds
  // it; a relaunch with nothing to deliver drops it, so no brief points at a copy that is not there.
  const relaunch = `${snapshot}\n\nBounded recovery: the predecessor has stopped. Continue the existing branch and PR.`;
  assert.equal(withMemoryPointer(relaunch, pointer).match(/^## Project memory$/gm).length, 1);
  assert.ok(withMemoryPointer(relaunch, pointer).startsWith(`${pointer}\n\n`) && withMemoryPointer(relaunch, pointer).includes('## Note from the operator'));
  assert.equal(withMemoryPointer(relaunch, ''), `${brief}\n\nBounded recovery: the predecessor has stopped. Continue the existing branch and PR.`);
  assert.equal(withMemoryPointer(brief, ''), brief, 'nothing delivered: the brief is byte-equal to today\'s');
  // A project's own brief carries nothing of Orbit's: the copy is there and nothing points at it, until an
  // instruction the harness always loads (a managed AGENTS block, a session-start hook) does.
  const custom = 'You are working on T-PROBE0000001. Follow AGENTS.md and open a pull request.';
  assert.equal(observe('candidate C: approved copy in the worktree', 'codex, custom project brief, no pointer', reader(custom, { confine: true })).pointer, 'none');
  assert.equal(observe('candidate C: approved copy in the worktree', 'codex, custom project brief, generic pointer in the managed instructions', reader(`${GENERIC_POINTER}\n\n${custom}`, { confine: true })).answer, 'approved');

  // The copy holds project A's approved lesson and nothing else of the store.
  const copied = join(fx.wtA, SNAPSHOT_DIR);
  assert.deepEqual(git(fx.wtA, ['status', '--porcelain', '--', '.orbit']).trim(), '', 'excluded like the pack, so the worktree reads as untouched');
  for (const absent of [INBOX_FILE, 'MEMORY.proposed.summary.md', '_archive']) assert.equal(existsSync(join(copied, absent)), false, absent);
  const all = [INDEX_FILE, TOPIC, MANIFEST_FILE].map((f) => readFileSync(join(copied, f), 'utf8')).join('\n');
  assert.ok(!all.includes(ANSWER.pending) && !all.includes(ANSWER.other) && !all.includes(fx.base), 'no pending body, no other project, no host path');
  assert.equal(snapshotState({ memoryDir: fx.memA, worktree: fx.wtA, env }), 'current');
});

test('the table of observations is the one the note prints', () => {
  const table = { fixture: 'docs/research/project-memory-delivery/fixture.test.mjs', kind: 'fixture observations: a stand-in reader, no model and no sandbox',
    pointer_bytes: fx.pointerBytes, rows: fx.rows };
  if (process.env.PROBE_WRITE_OBSERVATIONS) writeFileSync(OBSERVATIONS, `${JSON.stringify(table, null, 2)}\n`);
  assert.deepEqual(table, JSON.parse(readFileSync(OBSERVATIONS, 'utf8')));
});

test('candidate failure cases: nothing is delivered unless a revision can be named, and what is left out is listed', (t) => {
  const scratch = mkdtempSync(join(fx.base, 'cases-'));
  const worktree = join(scratch, 'worktree');
  mkdirSync(worktree);
  // A store as a swap leaves it: the index it replaced sits in _archive/. `swapped: false` is a folder committed without one.
  const store = (name, files, { repo = true, swapped = true } = {}) => {
    const dir = join(scratch, name);
    mkdirSync(join(dir, '_archive'), { recursive: true });
    for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text);
    if (swapped) writeFileSync(join(dir, '_archive/MEMORY.2025-12-01.md'), `${INDEX_HEAD.join('\n')}\n`);
    if (repo) { git(dir, ['init', '-q']); hermeticGit(dir, { env }); git(dir, ['add', '.']); git(dir, ['commit', '-q', '-m', 'memory-init: fixture']); }
    return dir;
  };
  const deliver = (memoryDir) => exportApproved({ memoryDir, worktree, env });

  // A good copy first, so each refusal below also shows the older copy being removed.
  assert.equal(deliver(fx.memA).state, 'delivered');
  assert.equal(deliver(join(scratch, 'absent')).state, 'missing');
  assert.equal(existsSync(join(worktree, SNAPSHOT_DIR)), false, 'a refusal leaves no older copy behind');
  assert.equal(memoryPointer(deliver(join(scratch, 'absent'))), '', 'and no section: the brief is the baseline brief');
  assert.equal(deliver(store('unversioned', { [INDEX_FILE]: INDEX, [TOPIC]: topic('x') }, { repo: false })).state, 'unversioned');
  // An index that was only ever committed, never swapped: project B's, and any folder whose first commit an agent's
  // capture made. Nobody approved it, so nothing is delivered until the first swap.
  assert.equal(deliver(store('never-swapped', { [INDEX_FILE]: INDEX, [TOPIC]: topic('x') }, { swapped: false })).state, 'unapproved');
  assert.equal(deliver(fx.memB).state, 'unapproved');
  assert.equal(deliver(store('empty', { [INDEX_FILE]: `${INDEX_HEAD.join('\n')}\n` })).state, 'empty');
  assert.equal(deliver(store('no-index', { [TOPIC]: topic('x') })).state, 'unapproved');
  assert.equal(deliver(store('big-index', { [INDEX_FILE]: `${INDEX}${'x'.repeat(LIMITS.indexBytes)}\n` })).state, 'oversize');

  // Oversize, uncommitted and escaping rows are left out one by one; the rest is delivered and the pointer says so.
  const mixed = store('mixed', { [INDEX_FILE]: [...INDEX_HEAD, '## Reference', ROW, '- [Big](big.md) - When the probe needs a long lesson',
    '- [Late](late.md) - When the probe needs a lesson written after approval', '- [Out](../out.md) - When a probe row points outside', ''].join('\n'),
  [TOPIC]: topic(ANSWER.approved), 'big.md': 'x'.repeat(LIMITS.topicBytes + 1) });
  writeFileSync(join(mixed, 'late.md'), topic('late'));
  const r = deliver(mixed);
  assert.deepEqual(r.manifest.topics.map((x) => [x.file, x.state]), [[TOPIC, 'ok'], ['big.md', 'oversize'], ['late.md', 'missing'], ['../out.md', 'refused']]);
  assert.match(memoryPointer(r), /3 indexed lesson\(s\) could not be copied/);
  assert.equal(existsSync(join(worktree, SNAPSHOT_DIR, 'big.md')), false);
  assert.equal(existsSync(join(scratch, 'out.md')), false);

  // An edited copy is detected, not trusted.
  writeFileSync(join(worktree, SNAPSHOT_DIR, TOPIC), topic('tampered'));
  assert.equal(snapshotState({ memoryDir: mixed, worktree, env }), 'corrupt');

  // A store whose history predates staging: an indexed lesson's body changed by a commit between two swaps, and the
  // second swap did not commit it. Nobody approved those bytes, so the lesson is left out as `unverified`.
  const legacy = store('legacy', { [INDEX_FILE]: INDEX, [TOPIC]: topic(ANSWER.approved) });
  writeFileSync(join(legacy, TOPIC), topic('edited-in-place'));
  git(legacy, ['commit', '-q', '-am', `memory-inbox-add: queue ${TOPIC}`]);
  writeFileSync(join(legacy, '_archive/MEMORY.2025-12-02.md'), INDEX);
  git(legacy, ['add', '--', '_archive/MEMORY.2025-12-02.md']);
  git(legacy, ['commit', '-q', '-m', 'memory-consolidate: swap in 2025-12-02 proposal']);
  const old = deliver(legacy);
  assert.deepEqual(old.manifest.topics.map((x) => [x.file, x.state]), [[TOPIC, 'unverified']]);
  assert.match(memoryPointer(old), /1 indexed lesson\(s\) could not be copied/);
  t.diagnostic('states exercised: missing, unversioned, empty, unapproved, oversize index; per lesson: oversize, missing, refused, unverified (a store from before staging); corrupt copy');
});

test('a second approval moves the revision: the old copy reads as stale and a new export carries the newly approved body', async () => {
  const before2 = approvedRevision({ memoryDir: fx.memA, env }).revision;
  // Concurrent proposals: a second pending lesson arrives; the approved revision and the copy do not move.
  const draft = join(fx.wtA, 'second-draft.md');
  writeFileSync(draft, topic('second').replace('probe-lesson', 'second-lesson').replace('Which bird the probe names', 'A second synthetic lesson'));
  const add = node([script('plugin/scripts/memory-inbox-add.mjs'), '--topic-file', draft, '--section', 'Reference', '--file', 'second-lesson.md',
    '--name', 'Second lesson', '--hook', 'When a second synthetic lesson is wanted'], { cwd: fx.wtA, home: fx.operator });
  rmSync(draft);
  assert.equal(add.status, 0, add.stderr);
  assert.equal(approvedRevision({ memoryDir: fx.memA, env }).revision, before2);
  assert.equal(snapshotState({ memoryDir: fx.memA, worktree: fx.wtA, env }), 'current');
  // The operator approves a proposal whose index is byte-equal to the live one (the edited lesson's queued row is
  // placed as it reads, the second lesson is not placed): MEMORY.md does not change, so only the archive paths show
  // that an approval happened. The edit's queued row reads the same as the installed row; before EN-MWYXU6GZ8B8U that
  // was the case nothing could tell apart. Now the disposition list places that row with the staged body's sha256,
  // and the swap installs those bytes in its own commit: the edited body is delivered because the operator placed it.
  const second = await approve(fx.memA, '2026-02-02', INDEX);
  assert.notEqual(second, before2);
  assert.ok(git(fx.memA, ['show', '--no-renames', '--name-only', '--format=', second]).split('\n').includes(TOPIC), 'the swap committed the installed body');
  assert.match(git(fx.memA, ['show', `${second}:_archive/probe-lesson.2026-02-02.topic.md`]), new RegExp(`^answer: ${ANSWER.approved}$`, 'm'), 'and kept the body it replaced');
  assert.equal(git(fx.memA, ['rev-parse', `${second}:${INDEX_FILE}`]), git(fx.memA, ['rev-parse', `${before2}:${INDEX_FILE}`]), 'the index blob is the same');
  assert.equal(git(fx.memA, ['log', '-1', '--format=%H', '--', INDEX_FILE]).trim(), before2, 'the index alone would still name the first approval');
  assert.equal(approvedRevision({ memoryDir: fx.memA, env }).revision, second);
  assert.equal(snapshotState({ memoryDir: fx.memA, worktree: fx.wtA, env }), 'stale');
  const again = exportApproved({ memoryDir: fx.memA, worktree: fx.wtA, env });
  assert.deepEqual([again.manifest.revision, again.manifest.pending_rows, again.manifest.topics_changed_since_approval], [second, 0, 0]);
  const o = reader(memoryPointer(again), { confine: true });
  assert.deepEqual([o.answer, o.revision], [ANSWER.pending, second], 'what was pending is now the approved body, at the new revision');

  // A later approval places the second lesson, and one after it withdraws the row: each export follows the index.
  const both = [...INDEX_HEAD, '## Reference', ROW, '- [Second lesson](second-lesson.md) - When a second synthetic lesson is wanted', ''].join('\n');
  const third = await approve(fx.memA, '2026-03-02', both);
  assert.deepEqual(exportApproved({ memoryDir: fx.memA, worktree: fx.wtA, env }).manifest.topics.map((x) => [x.file, x.state]), [[TOPIC, 'ok'], ['second-lesson.md', 'ok']]);
  const fourth = await approve(fx.memA, '2026-04-06', INDEX);
  assert.notEqual(fourth, third);
  assert.equal(approvedRevision({ memoryDir: fx.memA, env }).revision, fourth);
  const last = exportApproved({ memoryDir: fx.memA, worktree: fx.wtA, env });
  assert.deepEqual(last.manifest.topics.map((x) => x.file), [TOPIC], 'the withdrawn row is no longer delivered');
  assert.equal(existsSync(join(fx.wtA, SNAPSHOT_DIR, 'second-lesson.md')), false, 'and its file is gone from the copy');
});

test('an edit queued before a swap that keeps the old row stays out of the approved tree: nothing is unverified', async () => {
  // Before EN-MWYXU6GZ8B8U the edit replaced the body at once, so a swap that kept the old row committed the edit under
  // it, and the copy had to leave the lesson out as `unverified`. Now the edit is staged; the swap that does not place
  // its row archives the staged body, and the tree keeps the body approved before.
  const approvedBody = readFileSync(join(fx.memA, TOPIC), 'utf8');
  const edit = capture({ cwd: fx.wtA, home: fx.operator, answer: 'wren-99', hook: 'When asked once more which bird the probe names' });
  assert.equal(edit.status, 0, edit.stderr);
  assert.equal(readFileSync(join(fx.memA, TOPIC), 'utf8'), approvedBody, 'the edit is staged, not live');
  const kept = await approve(fx.memA, '2026-05-04', INDEX);
  assert.equal(git(fx.memA, ['show', `${kept}:${TOPIC}`]), approvedBody, 'the lesson\'s blob at the swap commit is the approved body');
  assert.equal(git(fx.memA, ['show', `${kept}:${INDEX_FILE}`]), INDEX, 'under the row the operator kept');
  assert.match(git(fx.memA, ['show', `${kept}:_archive/probe-lesson.2026-05-04.staged.md`]), /^answer: wren-99$/m, 'the edit the swap did not place is archived');
  assert.equal(existsSync(join(fx.memA, STAGED_DIR, TOPIC)), false);
  const r = exportApproved({ memoryDir: fx.memA, worktree: fx.wtA, env });
  assert.deepEqual(r.manifest.topics.map((x) => [x.file, x.state]), [[TOPIC, 'ok']], 'delivered, not unverified');
  const o = reader(memoryPointer(r), { confine: true });
  assert.deepEqual([o.topic_read, o.answer], [true, ANSWER.pending], 'the reader gets the body approved before (the earlier edit, placed on 2026-02-02)');
  // A later swap that places the queued wording installs the staged body with it.
  const again = capture({ cwd: fx.wtA, home: fx.operator, answer: 'wren-99', hook: 'When asked once more which bird the probe names' });
  assert.equal(again.status, 0, again.stderr);
  await approve(fx.memA, '2026-06-01', [...INDEX_HEAD, '## Reference', `- [Probe lesson](${TOPIC}) - When asked once more which bird the probe names`, ''].join('\n'));
  const placed = exportApproved({ memoryDir: fx.memA, worktree: fx.wtA, env });
  assert.deepEqual(placed.manifest.topics.map((x) => [x.file, x.state]), [[TOPIC, 'ok']]);
  assert.equal(reader(memoryPointer(placed), { confine: true }).answer, 'wren-99');
});

test('the swap\'s quiet point in a drain: a live worker holds the swap; the drain loop waiting between launches does not', async (t) => {
  const before = approvedRevision({ memoryDir: fx.memA, env }).revision;
  propose(fx.memA, '2026-07-06', readFileSync(join(fx.memA, INDEX_FILE), 'utf8'));
  // A drain's worker: the headless session a dispatch started in the task's worktree.
  setProcesses([{ pid: 4101, ppid: 1, args: 'codex exec --json', cwd: fx.wtA, files: [] }]);
  const held = await swap(fx.memA);
  assert.equal(held.code, 1, held.said);
  assert.match(held.said, /waiting for a quiet point/);
  assert.match(held.said, /swap live/, 'the operator may still override, knowingly');
  assert.equal(approvedRevision({ memoryDir: fx.memA, env }).revision, before, 'nothing moved');
  // The drain loop alone, as bin/orbit starts it: its workers have exited and it waits on their pull requests, up to
  // 90 minutes a task. Today that reads as a quiet point, so a swap can land between two launches of one drain.
  setProcesses([{ pid: 4100, ppid: 1, args: `node --import ${script('lib/activation-entry.mjs')} ${script('ops/drain.mjs')} EN-PROBE0000001 --workers 2`, cwd: fx.projA, files: [] }]);
  const waiting = await swap(fx.memA);
  setProcesses([]);
  if (waiting.code === 0) {
    assert.notEqual(approvedRevision({ memoryDir: fx.memA, env }).revision, before);
    t.diagnostic('a drain loop with no live worker: the swap proceeds, so later launches of that drain read a newer revision');
  } else {
    assert.match(waiting.said, /waiting for a quiet point/);
    t.diagnostic('a drain loop with no live worker: the swap is held');
  }
});

// What the first slice has to turn green. Each fails on main today; `todo` keeps this probe's exit status 0 until then.
const TODO = 'the first slice of docs/research/project-memory-delivery.md';
/** lib/memory-delivery.mjs is PROPOSED: the import fails until the first slice adds it. */
async function shippedDelivery() {
  try { return await import(new URL('../../../lib/memory-delivery.mjs', import.meta.url)); }
  catch { assert.fail('lib/memory-delivery.mjs does not exist'); }
}
test('fails today: Orbit ships a resolver for the approved memory revision', { todo: TODO }, async () => {
  const shipped = await shippedDelivery();
  assert.equal(shipped.approvedRevision({ memoryDir: fx.memA, env }).state, 'approved');
});
test('fails today: the default brief for a Codex dispatch carries a Project memory section', { todo: TODO }, () => {
  assert.ok(/^## Project memory$/m.test(fx.briefs['codex headless']), 'the brief has no Project memory section');
});
test('fails today: every harness has a memory delivery mode beside its pack delivery mode', { todo: TODO }, async () => {
  const shipped = await shippedDelivery();
  assert.deepEqual(Object.keys(shipped.MEMORY_DELIVERY).sort(), ['antigravity', 'claude', 'codex', 'mirror']);
});
