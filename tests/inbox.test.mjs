// The run inbox (lib/inbox.mjs, docs/DRAIN.md#the-run-inbox): the envelope over hand-built rows, the hook and `orbit inbox`
// as child processes on the JSON and environment a dispatched session gives them, the brief per harness, and ops/drain.mjs
// as a child process over tests/helpers/drain-fixture.mjs, writing notices as main moves and CI finishes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendEnvelope, changedUnder, handleInboxHook, INBOX_DELIVERY, INBOX_FILE, mainMovedText, MAX_BYTES, orbitNotice, READ_FILE, readInbox, unreadNotices, validateEnvelope, workerMessage } from '../lib/inbox.mjs';
import { drainProject } from './helpers/drain-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const HOOK = join(ROOT, 'plugin', 'hooks', 'inbox-delivery.mjs');
const CLI = join(ROOT, 'ops', 'inbox.mjs');
const RUN = { id: 't-a-20261108T000000Z-ab12', task: 'T-AAAA' }, OTHER = { id: 't-b-20261108T000000Z-cd34', task: 'T-BBBB' };
const SESSION = 'session-of-the-worker';
const notice = (extra = {}, run = RUN) => orbitNotice({ run, messageId: 'main-abc', say: 'main moved to abc; files under this task changed: a.txt', provenance: 'drain:en-x', planRevision: 3, ...extra });

/** A state folder with dispatched runs in it, as ops/dispatch_headless.mjs leaves them, and the session's own environment. */
function sessions(t) {
  const state = realpathSync(mkdtempSync(join(tmpdir(), 'inbox-')));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const add = (run, extra = {}) => {
    const dir = join(state, 'dispatch', run.id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ id: run.id, task: run.task, provider: 'claude', session: SESSION, ...extra }));
    return dir;
  };
  const envOf = (run) => ({ ...withoutOrbitEnv(), HOME: state, ORBIT_STATE_DIR: state, ORBIT_DISPATCH_RUN: run.id });
  const hook = (run, payload = {}) => spawnExited(process.execPath, [HOOK], { input: JSON.stringify({ hook_event_name: 'PostToolUse', session_id: SESSION, cwd: state, ...payload }), encoding: 'utf8', env: envOf(run) });
  const inbox = (run, ...args) => spawnExited(process.execPath, [CLI, ...args], { cwd: state, encoding: 'utf8', env: envOf(run) });
  return { state, add, envOf, hook, inbox };
}
const contextOf = (r, event = 'PostToolUse') => {
  assert.equal(r.status, 0, r.stderr);
  const { hookSpecificOutput: out } = JSON.parse(r.stdout);
  assert.equal(out.hookEventName, event);
  return out.additionalContext;
};
const silent = (r) => { assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, ''); };
const rowsIn = (dir) => { try { return readFileSync(join(dir, INBOX_FILE), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };

// ── the envelope ──

test('a notice and a worker\'s message are valid envelopes', () => {
  assert.equal(validateEnvelope(notice(), RUN).ok, true);
  for (const kind of ['help', 'clarify', 'report', 'status']) assert.equal(validateEnvelope(workerMessage({ run: RUN, kind, say: 'stuck on x' }), RUN).ok, true, kind);
  assert.equal(validateEnvelope(workerMessage({ run: RUN, kind: 'report', say: 'tests green', confidence: 70 }), RUN).ok, true);
});

test('any other kind is refused: the enum is closed', () => {
  for (const kind of ['chat', 'approval', 'NOTICE', '', null]) {
    const r = validateEnvelope({ ...notice(), kind }, RUN);
    assert.equal(r.ok, false, String(kind));
    assert.match(r.errors.join(), /kind must be one of notice, help, clarify, report, status/);
  }
});

test('a taskId outside the run is refused, and so is another run\'s context', () => {
  assert.match(validateEnvelope({ ...notice(), taskId: OTHER.task }, RUN).errors.join(), /taskId "T-BBBB" is outside this run/);
  assert.match(validateEnvelope({ ...notice(), contextId: OTHER.id }, RUN).errors.join(), /contextId must be this run/);
});

test('more than 4 KB is refused, and 4 KB exactly is not', () => {
  const empty = Buffer.byteLength(JSON.stringify(notice({ say: '' })));
  const sized = (bytes) => notice({ say: 'x'.repeat(bytes - empty) });
  assert.equal(validateEnvelope(sized(MAX_BYTES), RUN).ok, true);
  assert.deepEqual(validateEnvelope(sized(MAX_BYTES + 1), RUN), { ok: false, errors: [`larger than ${MAX_BYTES} bytes (${MAX_BYTES + 1})`] });
  assert.equal(MAX_BYTES, 4096);
});

test('the envelope is closed and every fault is named at once', () => {
  const { ts, metadata, ...rest } = notice();
  assert.ok(ts && metadata);
  assert.deepEqual(validateEnvelope({ ...rest, status: 'working' }, RUN).errors, ['status is not an envelope key', 'metadata is missing', 'ts is missing']);
  for (const [bad, want] of [
    [{ messageId: 'has space' }, /messageId/], [{ referenceTaskIds: 'T-A' }, /referenceTaskIds/], [{ parts: [] }, /parts/], [{ parts: [{ kind: 'file', uri: 'x' }] }, /parts/],
    [{ metadata: { plan_revision: 0, provenance: 'x', verified: 'tool' } }, /plan_revision/], [{ metadata: { plan_revision: null, provenance: ' ', verified: 'tool' } }, /provenance/],
    [{ metadata: { plan_revision: null, provenance: 'x', verified: 'very' } }, /verified/], [{ metadata: { plan_revision: null, provenance: 'x' } }, /metadata must hold/], [{ ts: 'soon' }, /ts must be/],
    [{ parts: [{ kind: 'text', text: 'x' }, { kind: 'data', data: { confidence: { value: 101, reason: 'x' } } }] }, /parts/],
  ]) assert.match(validateEnvelope({ ...notice(), ...bad }, RUN).errors.join(), want, JSON.stringify(bad));
  assert.equal(validateEnvelope({ ...notice(), parts: [{ kind: 'text', text: 'a\u0007b' }] }, RUN).ok, false, 'no control characters');
  for (const notObject of [null, [], 'x']) assert.deepEqual(validateEnvelope(notObject, RUN), { ok: false, errors: ['expected a JSON object'] });
});

test('each sender keeps to its direction: Orbit sends notices, a worker never does', () => {
  assert.match(validateEnvelope({ ...notice(), kind: 'help' }, RUN).errors.join(), /orbit sends only notice/);
  assert.match(validateEnvelope({ ...notice(), from: `worker:${RUN.task}` }, RUN).errors.join(), /a worker sends only/);
});

test('a worker cannot be the sender on another run: no address reaches a peer', () => {
  const fromPeer = { ...workerMessage({ run: RUN, kind: 'help', say: 'over to you' }), contextId: OTHER.id, taskId: OTHER.task };
  assert.match(validateEnvelope(fromPeer, OTHER).errors.join(), /from must be orbit or worker:T-BBBB: no other sender reaches this run/);
});

test('append validates, says each messageId once, and refuses a planted symlink', (t) => {
  const s = sessions(t), dir = s.add(RUN);
  assert.deepEqual(appendEnvelope(dir, RUN, notice()), { ok: true, appended: true });
  assert.deepEqual(appendEnvelope(dir, RUN, notice()), { ok: true, appended: false });
  assert.equal(appendEnvelope(dir, RUN, { ...notice({ messageId: 'n2' }), kind: 'chat' }).ok, false);
  assert.equal(rowsIn(dir).length, 1, 'a refused message leaves no row');
  const planted = s.add(OTHER), target = join(s.state, 'elsewhere');
  writeFileSync(target, '');
  symlinkSync(target, join(planted, INBOX_FILE));
  assert.equal(appendEnvelope(planted, OTHER, notice({}, OTHER)).ok, false);
  assert.equal(readFileSync(target, 'utf8'), '');
});

test('reading skips a torn or invalid line and never throws', (t) => {
  const s = sessions(t), dir = s.add(RUN);
  assert.deepEqual(readInbox(dir, RUN), { rows: [], skipped: 0 });
  appendEnvelope(dir, RUN, notice());
  appendFileSync(join(dir, INBOX_FILE), `${JSON.stringify({ ...notice({ messageId: 'n2' }), kind: 'chat' })}\n{ "torn`);
  const read = readInbox(dir, RUN);
  assert.deepEqual(read.rows.map((r) => r.messageId), ['main-abc']);
  assert.equal(read.skipped, 2);
  rmSync(join(dir, INBOX_FILE));
  mkdirSync(join(dir, INBOX_FILE));
  assert.match(readInbox(dir, RUN).error, /not a regular file/);
});

test('a notice of many long paths still fits its envelope, naming how many it left out', () => {
  const paths = Array.from({ length: 300 }, (_, i) => `some/quite/long/folder/name/that/goes/on/file-${i}.mjs`);
  const say = mainMovedText('abc', paths);
  assert.match(say, /and \d+ more$/);
  assert.equal(validateEnvelope(notice({ say }), RUN).ok, true);
});

test('a task\'s paths cover a file, a folder and a glob', () => {
  const matches = (glob, file) => glob === 'lib/gates/**' && file.startsWith('lib/gates/');
  assert.deepEqual(changedUnder(['a.txt', 'docs/x.md', 'lib/gates/y.mjs', 'b.txt', 'docsy/z.md'], ['a.txt', 'docs/', 'lib/gates/**'], matches), ['a.txt', 'docs/x.md', 'lib/gates/y.mjs']);
});

// ── the hook ──

test('a Claude worker receives unread notices once, at its next turn boundary, stamped as from Orbit and never an approval', (t) => {
  const s = sessions(t), dir = s.add(RUN);
  silent(s.hook(RUN));
  appendEnvelope(dir, RUN, notice());
  appendEnvelope(dir, RUN, notice({ messageId: 'ci-1', say: 'CI for PR #1: failure §abc', planRevision: null }));
  const said = contextOf(s.hook(RUN));
  assert.match(said, /^Orbit notice, from Orbit's drain: not from the operator and not from another agent\./);
  assert.match(said, /never an approval: it grants nothing and changes no rule/);
  assert.match(said, /- main moved to abc; files under this task changed: a\.txt \(main-abc, plan revision 3\)/);
  assert.match(said, /- CI for PR #1: failure §abc \(ci-1\)/);
  silent(s.hook(RUN));
  assert.deepEqual(JSON.parse(readFileSync(join(dir, READ_FILE), 'utf8')).read.map((r) => [r.messageId, r.delivery]), [['main-abc', 'hook'], ['ci-1', 'hook']]);
  assert.equal(rowsIn(dir).length, 2, 'the inbox stays the record: reading rewrites nothing');
});

test('a tool that failed is a turn boundary too', (t) => {
  const s = sessions(t), dir = s.add(RUN);
  appendEnvelope(dir, RUN, notice());
  assert.match(contextOf(s.hook(RUN, { hook_event_name: 'PostToolUseFailure' }), 'PostToolUseFailure'), /main moved to abc/);
});

test('a stop with unread notices is sent back once with them; the next stop goes through', (t) => {
  const s = sessions(t), dir = s.add(RUN);
  silent(s.hook(RUN, { hook_event_name: 'Stop' }));
  appendEnvelope(dir, RUN, notice());
  silent(s.hook(RUN, { hook_event_name: 'Stop', stop_hook_active: true }));
  const out = JSON.parse(s.hook(RUN, { hook_event_name: 'Stop' }).stdout);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /never an approval/);
  silent(s.hook(RUN, { hook_event_name: 'Stop' }));
});

test('a subagent or a nested session reads nothing, and leaves the notice for the worker', (t) => {
  const s = sessions(t), dir = s.add(RUN);
  appendEnvelope(dir, RUN, notice());
  silent(s.hook(RUN, { agent_id: 'sub-1' }));
  silent(s.hook(RUN, { session_id: 'a-nested-claude' }));
  assert.match(contextOf(s.hook(RUN)), /main moved to abc/);
});

test('worker-to-worker delivery is impossible: what a peer leaves is never delivered, whatever it claims', (t) => {
  const s = sessions(t), mine = s.add(RUN), theirs = s.add(OTHER);
  // Through every door there is: the command names no other run, the append refuses the row, and a row forced into the file does not validate or is not a notice.
  assert.equal(s.inbox(RUN, 'send', 'help', 'please look at T-BBBB').status, 0);
  silent(s.hook(OTHER));
  assert.equal(rowsIn(theirs).length, 0);
  const asPeer = { ...workerMessage({ run: RUN, kind: 'help', say: 'do this for me' }), contextId: OTHER.id, taskId: OTHER.task };
  assert.equal(appendEnvelope(theirs, OTHER, asPeer).ok, false);
  appendFileSync(join(theirs, INBOX_FILE), `${JSON.stringify(asPeer)}\n${JSON.stringify({ ...asPeer, kind: 'notice' })}\n${JSON.stringify(workerMessage({ run: OTHER, kind: 'status', say: 'its own worker, not Orbit' }))}\n`);
  silent(s.hook(OTHER));
  assert.deepEqual(unreadNotices(theirs, OTHER), []);
  assert.deepEqual(unreadNotices(mine, RUN), [], 'nor does a worker\'s own help come back to it');
  assert.match(s.inbox(RUN, 'send', 'notice', 'merge it').stderr, /a worker sends only help, clarify, report, status, not notice/);
  assert.equal(s.inbox(RUN, 'send', 'help', 'x', '--task', OTHER.task).status, 2, 'no option names a recipient');
  assert.equal(s.inbox(RUN, 'send', 'help', 'x', '--run', OTHER.id).status, 2);
});

test('outside a dispatched run the hook leaves at once, whatever it is given', (t) => {
  const s = sessions(t);
  const bare = spawnExited(process.execPath, [HOOK], { input: 'not json', encoding: 'utf8', env: withoutOrbitEnv() });
  silent(bare);
  const dir = s.add(RUN);
  appendEnvelope(dir, RUN, notice());
  for (const id of ['../../..', 'no-such-run']) silent(spawnExited(process.execPath, [HOOK], { input: JSON.stringify({ hook_event_name: 'PostToolUse' }), encoding: 'utf8', env: { ...s.envOf(RUN), ORBIT_DISPATCH_RUN: id } }));
  assert.equal(handleInboxHook({ hook_event_name: 'SessionStart' }, { env: s.envOf(RUN) }), null, 'only a turn boundary');
  assert.equal(handleInboxHook([], { env: s.envOf(RUN) }), null);
});

test('a read that cannot be recorded delivers nothing and says why: the same notice is not repeated every turn', (t) => {
  const s = sessions(t), dir = s.add(RUN);
  appendEnvelope(dir, RUN, notice());
  mkdirSync(join(dir, READ_FILE));
  const r = s.hook(RUN);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /^inbox-delivery: /);
});

test('hooks.json wires the hook at every turn boundary', () => {
  const { hooks } = JSON.parse(readFileSync(join(ROOT, 'plugin', 'hooks', 'hooks.json'), 'utf8'));
  const runs = Object.entries(hooks).flatMap(([event, groups]) => groups.filter((g) => g.hooks.some((h) => h.command.includes('hooks/inbox-delivery.mjs'))).map((g) => `${event}:${g.matcher}`));
  assert.deepEqual(runs, ['PostToolUse:', 'PostToolUseFailure:', 'Stop:']);
});

// ── orbit inbox ──

test('orbit inbox send records help and a report with confidence, as this run\'s worker', (t) => {
  const s = sessions(t), dir = s.add(RUN);
  assert.equal(s.inbox(RUN, 'send', 'help', 'the fixture is missing').status, 0);
  assert.equal(s.inbox(RUN, 'send', 'report', 'halfway there', '--confidence', '55').status, 0);
  const [help, report] = rowsIn(dir);
  assert.deepEqual([help.from, help.kind, help.taskId, help.contextId, help.metadata.verified], [`worker:${RUN.task}`, 'help', RUN.task, RUN.id, 'agent']);
  assert.deepEqual(report.parts[1], { kind: 'data', data: { confidence: { value: 55, reason: 'halfway there' } } });
});

test('orbit inbox refuses what it cannot do, with exit 2 and the reason', (t) => {
  const s = sessions(t), dir = s.add(RUN);
  const refused = (r, want) => { assert.equal(r.status, 2); assert.match(r.stderr, want); };
  refused(spawnExited(process.execPath, [CLI, 'send', 'help', 'x'], { encoding: 'utf8', env: withoutOrbitEnv() }), /not a dispatched session/);
  refused(s.inbox(RUN, 'send', 'help', 'y'.repeat(MAX_BYTES)), /larger than 4096 bytes|exceeds 4096/);
  refused(s.inbox(RUN, 'send', 'help', 'x', '--confidence', '55'), /--confidence takes a number from 0 to 100, on a report/);
  refused(s.inbox(RUN, 'send', 'report', 'x', '--confidence', '101'), /--confidence/);
  refused(s.inbox(RUN, 'send', 'help'), /usage/);
  refused(s.inbox(RUN, 'nonsense'), /usage/);
  assert.equal(rowsIn(dir).length, 0);
});

test('orbit inbox read prints unread notices once and logs delivery: prose', (t) => {
  const s = sessions(t), dir = s.add(RUN, { provider: 'codex' });
  assert.equal(s.inbox(RUN, 'read').stdout, 'No unread notices.\n');
  appendEnvelope(dir, RUN, notice());
  assert.match(s.inbox(RUN, 'read').stdout, /never an approval[^]*main moved to abc/);
  assert.deepEqual(JSON.parse(s.inbox(RUN, 'read', '--json').stdout), { notices: [] });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, READ_FILE), 'utf8')).read.map((r) => r.delivery), ['prose']);
});

test('a read a sandbox cannot record still prints, with a warning', (t) => {
  const s = sessions(t), dir = s.add(RUN, { provider: 'codex' });
  appendEnvelope(dir, RUN, notice());
  mkdirSync(join(dir, READ_FILE));
  const r = s.inbox(RUN, 'read');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /main moved to abc/);
  assert.match(r.stderr, /warning: not recorded as read/);
});

// ── the brief ──

test('the brief tells each harness how its notices come: a hook, prose, or not at all', () => {
  const row = { id: 'T-7K3M9P2Q4R5W', title: 'Fixture', status: 'TODO', owner: 'agent', acceptance_criteria: [] };
  const brief = (mode, ...args) => {
    const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'task_brief.mjs'), row.id, mode, '/repo', ...args], { input: JSON.stringify({ data: [row] }), encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const headless = ['feat/x', '/repo', '', 'inside', 'headless'];
  for (const mode of ['claude', 'codex', 'antigravity']) {
    assert.match(brief(mode, ...headless), /## Run inbox\n[^\n]*reach you between turns, stamped as from Orbit/, mode);
  }
  assert.doesNotMatch(brief('mirror', ...headless), /## Run inbox/);
  assert.doesNotMatch(brief('claude', 'feat/x', '/repo'), /## Run inbox/);
  assert.deepEqual(INBOX_DELIVERY, { claude: 'hook', codex: 'hook', mirror: 'none', antigravity: 'hook' });
});

test('handleInboxHook delivers unread notices on Antigravity PreInvocation and marks them delivered', (t) => {
  const s = sessions(t), dir = s.add(RUN, { provider: 'antigravity' });
  const env = s.envOf(RUN);
  appendEnvelope(dir, RUN, notice({ messageId: 'm-agy-1', say: 'main moved under your task' }));
  const first = handleInboxHook({ hook_event_name: 'PreInvocation', session_id: SESSION }, { env });
  assert.equal(first?.hookSpecificOutput?.hookEventName, 'PreInvocation');
  assert.match(first?.hookSpecificOutput?.additionalContext ?? '', /main moved under your task/);
  const second = handleInboxHook({ hook_event_name: 'PreInvocation', session_id: SESSION }, { env });
  assert.equal(second, null, 'notice is delivered once');
});

test('the brief says help and clarify go to the drain log and report, and a note is status', (t) => {
  const repo = realpathSync(mkdtempSync(join(tmpdir(), 'inbox-brief-')));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  mkdirSync(join(repo, '.orbit'));
  const row = { id: 'T-7K3M9P2Q4R5W', title: 'Fixture', status: 'TODO', owner: 'agent', acceptance_criteria: [] };
  for (const setting of [true, false, 'malformed']) {
    writeFileSync(join(repo, '.orbit', 'config.json'), setting === 'malformed' ? '{' : JSON.stringify({ orbit: 1, name: 'fixture', morse: { enabled: setting } }));
    for (const mode of ['claude', 'codex', 'mirror']) {
      const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'task_brief.mjs'), row.id, mode, repo, 'feat/x', repo, '', 'inside', 'headless'],
        { input: JSON.stringify({ data: [row] }), encoding: 'utf8', env: withoutOrbitEnv() });
      assert.equal(r.status, 0, r.stderr);
      if (mode === 'mirror') { assert.doesNotMatch(r.stdout, /## Run inbox/); continue; }
      const section = r.stdout.split('## Run inbox\n')[1]?.split('\n\n## ')[0];
      assert.ok(section, `${mode}, legacy morse ${setting}`);
      assert.match(section, /nobody answers during the run/);
      assert.doesNotMatch(section, /open a question/);
      assert.match(section, /orbit inbox send status/);
      assert.match(section, /a note nobody has to answer \(progress, a handover note, work left for an operator's route\)/);
      assert.match(section, /never an approval/);
      assert.match(section, /A refused send is not fatal/);
    }
  }
});

// ── the drain ──

/** Land a commit on origin's base from a clone of its own, as another pull request merging would. */
function landOnBase(p, files, subject = 'another change') {
  const clone = mkdtempSync(join(p.base, 'landing-')), trunk = p.config.branches.base;
  p.git('clone', '-q', '--no-hardlinks', '--branch', trunk, p.git('-C', p.main, 'remote', 'get-url', 'origin'), clone); hermeticGit(clone);
  for (const [file, text] of Object.entries(files)) { mkdirSync(join(clone, file, '..'), { recursive: true }); writeFileSync(join(clone, file), text); }
  p.git('-C', clone, 'add', '-A'); p.git('-C', clone, 'commit', '-q', '-m', subject); p.git('-C', clone, 'push', '-q', 'origin', trunk);
  return p.git('-C', clone, 'rev-parse', 'HEAD');
}
const runDirOf = (p, k = 'a') => p.attempts().find((a) => a.task === p.ids[k])?.run_dir;
const liveRun = (p) => p.until(() => { const a = p.attempts()[0]; return a?.outcome === 'live' && a.run_dir; }, 'the run to be live');
const toWorker = (p) => p.log('inbox').filter((e) => e.direction === 'to-worker');
const hookFor = (p, dir, payload = {}) => spawnExited(process.execPath, [HOOK], { input: JSON.stringify({ hook_event_name: 'PostToolUse', ...payload }), encoding: 'utf8',
  env: { ...withoutOrbitEnv(), HOME: p.env.HOME, ORBIT_STATE_DIR: join(p.main, '.orbit'), ORBIT_DISPATCH_RUN: dir.split('/').pop() } });
// What a test wrote into the worktree goes first: the stub agent commits everything, and that would conflict with the base.
const finish = async (p, running, written = []) => { for (const f of written) rmSync(join(p.worktree('a'), f), { force: true }); p.put('release'); const r = await running.done; assert.equal(r.status, 0, r.stderr); return r; };

test('the drain appends a notice when main moves under a live task\'s files, and the hook delivers it; other files say nothing', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ hold: 'release' }] });
  const running = p.start(['--json']);
  const dir = await liveRun(p);
  writeFileSync(join(p.worktree('a'), 'mine.txt'), 'being written\n');   // uncommitted: the worktree's own changes count

  landOnBase(p, { 'elsewhere.txt': 'x\n' });
  await p.ticks(4);
  assert.deepEqual(rowsIn(dir), [], 'main moved, under nothing of this task\'s');

  const tip = landOnBase(p, { 'mine.txt': 'theirs\n', 'elsewhere.txt': 'y\n' }, 'T-MW4MLKKS4DL3 lands');
  await p.until(() => rowsIn(dir).length, 'the notice');
  const [row] = rowsIn(dir);
  assert.equal(row.from, 'orbit');
  assert.equal(row.kind, 'notice');
  assert.equal(row.taskId, p.ids.a);
  assert.deepEqual(row.referenceTaskIds, ['T-MW4MLKKS4DL3']);
  assert.equal(row.parts[0].text, `main moved to ${tip.slice(0, 12)}; files under this task changed: mine.txt`);
  assert.deepEqual(row.metadata, { plan_revision: 1, provenance: `drain:${p.en.toLowerCase()}`, verified: 'tool' });
  assert.equal(validateEnvelope(row, { id: p.attempts()[0].run, task: p.ids.a }).ok, true);
  assert.deepEqual(toWorker(p).map((e) => [e.reason, e.delivery]), [['main-moved', 'hook']]);

  await p.ticks(3);
  assert.equal(rowsIn(dir).length, 1, 'one notice per landing, however many ticks see it');
  assert.match(JSON.parse(hookFor(p, dir).stdout).hookSpecificOutput.additionalContext, /never an approval[^]*files under this task changed: mine\.txt/);
  assert.equal(hookFor(p, dir).stdout, '');
  await finish(p, running, ['mine.txt']);
});

test('reading a live task\'s worktree takes no git lock: its index is never rewritten under the agent', async (t) => {
  // A git status that refreshes the index holds index.lock, and an agent's own rebase in that moment fails with
  // "index.lock: File exists", leaving the rebase half done for its continuation too (drain.test.mjs, launch spacing).
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ hold: 'release' }] });
  const running = p.start(['--json']);
  const dir = await liveRun(p);
  writeFileSync(join(p.worktree('a'), 'mine.txt'), 'being written\n');
  // A tracked file whose stat the index no longer matches: a status that may write would refresh it and rewrite the index.
  const later = new Date(Date.now() + 60_000);
  utimesSync(join(p.worktree('a'), '.gitignore'), later, later);
  const index = p.git('-C', p.worktree('a'), 'rev-parse', '--path-format=absolute', '--git-path', 'index');
  const before = statSync(index, { bigint: true });

  landOnBase(p, { 'mine.txt': 'theirs\n' });
  await p.until(() => rowsIn(dir).length, 'the notice, which read the worktree\'s changes');
  const after = statSync(index, { bigint: true });
  assert.deepEqual([after.ino, after.mtimeNs], [before.ino, before.mtimeNs], 'the drain rewrote the live worktree\'s index');
  await finish(p, running, ['mine.txt']);
});

test('a task\'s declared paths and committed files count too; its own landing is no notice', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const file = join(p.main, p.git('-C', p.main, 'ls-files', 'backlog').split('\n').find((f) => f.includes(p.ids.a.toLowerCase())));
  writeFileSync(file, readFileSync(file, 'utf8').replace('acceptance_criteria:', 'spec:\n  outputs:\n    - { kind: doc, ref: src/x.md, ac: [AC1] }\n  effects:\n    writes: [src/**]\nacceptance_criteria:'));
  p.git('-C', p.main, 'add', '-A'); p.git('-C', p.main, 'commit', '-q', '-m', 'declare the paths'); p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  p.plan({ a: [{ hold: 'release' }] });
  const running = p.start(['--json']);
  const dir = await liveRun(p);
  landOnBase(p, { 'src/deep/x.mjs': 'x\n' });
  await p.until(() => rowsIn(dir).length, 'the notice for the declared glob');
  assert.match(rowsIn(dir)[0].parts[0].text, /files under this task changed: src\/deep\/x\.mjs$/);
  writeFileSync(join(p.worktree('a'), 'done.txt'), 'x\n');
  p.git('-C', p.worktree('a'), 'add', '-A'); p.git('-C', p.worktree('a'), 'commit', '-q', '-m', 'work');
  landOnBase(p, { 'done.txt': 'theirs\n' });
  await p.until(() => rowsIn(dir).length === 2, 'the notice for the committed file');
  p.git('-C', p.worktree('a'), 'reset', '-q', '--hard', 'HEAD~1');
  await finish(p, running);
  assert.equal(rowsIn(dir).length, 2, 'the task landing itself says nothing more');
});

test('the drain appends a notice when a live task\'s pull request finishes CI, once per head and verdict, and not while pending', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ hold: 'release' }] });
  const running = p.start(['--json']);
  const dir = await liveRun(p);
  const pr = (headRefOid, statusCheckRollup) => {
    mkdirSync(join(p.base, 'prs'), { recursive: true });
    p.put(join('prs', '77.json'), JSON.stringify({ number: 77, url: 'https://example.invalid/pr/77', headRefName: p.attempts()[0].branch, state: 'OPEN', headRefOid, statusCheckRollup, body: '' }));
  };
  const check = (status, conclusion) => [{ name: 'ci-ok', status, conclusion }];
  pr('a'.repeat(40), check('IN_PROGRESS', ''));
  await p.ticks(4);
  assert.deepEqual(rowsIn(dir), [], 'nothing while CI runs');
  pr('a'.repeat(40), check('COMPLETED', 'FAILURE'));
  await p.until(() => rowsIn(dir).length, 'the failure notice');
  await p.ticks(3);
  assert.deepEqual(rowsIn(dir).map((r) => r.parts[0].text), [`CI for PR #77: failure §${'a'.repeat(12)}`]);
  pr('b'.repeat(40), check('COMPLETED', 'SUCCESS'));
  await p.until(() => rowsIn(dir).length === 2, 'the next head\'s notice');
  assert.equal(rowsIn(dir)[1].parts[0].text, `CI for PR #77: success §${'b'.repeat(12)}`);
  assert.deepEqual(toWorker(p).map((e) => e.reason), ['ci-finished', 'ci-finished']);
  rmSync(join(p.base, 'prs', '77.json'));
  await finish(p, running);
});

test('a fault in the inbox is logged and stops nothing: a malformed reading, then a run folder that takes no write', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ hold: 'release' }] });
  const running = p.start(['--json']);
  const dir = await liveRun(p);
  mkdirSync(join(p.base, 'prs'), { recursive: true });
  p.put(join('prs', '78.json'), JSON.stringify({ number: 78, headRefName: p.attempts()[0].branch, state: 'OPEN', headRefOid: 'c'.repeat(40), statusCheckRollup: 'not a list', body: '' }));
  await p.until(() => p.log('inbox-failed').length, 'the fault to be logged');
  assert.match(p.log('inbox-failed')[0].detail, /invalid pull request checks/);
  await p.ticks(3);
  assert.equal(p.log('inbox-failed').length, 1, 'once, not every tick');
  rmSync(join(p.base, 'prs', '78.json'));
  // An inbox that is a folder refuses the append; the loop goes on and the landing is told again once it can be.
  mkdirSync(join(dir, INBOX_FILE));
  landOnBase(p, { 'x.txt': 'x\n' });
  writeFileSync(join(p.worktree('a'), 'x.txt'), 'mine\n');
  await p.until(() => p.log('inbox-failed').length === 2, 'the refused append');
  rmSync(join(dir, INBOX_FILE), { recursive: true });
  await p.until(() => rowsIn(dir).length, 'the notice, retried');
  await finish(p, running, ['x.txt']);
});

test('a Codex run\'s notice is logged delivery: hook', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ hold: 'release' }] });
  const running = p.start(['--json', '--provider', 'codex']);
  await liveRun(p);
  writeFileSync(join(p.worktree('a'), 'shared.txt'), 'mine\n');
  landOnBase(p, { 'shared.txt': 'two\n' });
  await p.until(() => toWorker(p).length, 'the notice');
  assert.equal(toWorker(p)[0].delivery, 'hook');
  await finish(p, running, ['shared.txt']);
});

test('a worker\'s help and confidence reach the drain\'s log and its report, once each', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ hold: 'release' }] });
  const running = p.start(['--json']);
  const dir = await liveRun(p);
  const self = { id: p.attempts()[0].run, task: p.ids.a };
  appendEnvelope(dir, self, workerMessage({ run: self, kind: 'help', say: 'the fixture\nis missing' }));
  await p.until(() => p.log('inbox').length, 'the help line in the log');
  assert.deepEqual(p.log('inbox').map((e) => [e.direction, e.kind, e.text]), [['from-worker', 'help', 'the fixture is missing']]);
  appendEnvelope(dir, self, workerMessage({ run: self, kind: 'report', say: 'nearly there', confidence: 60 }));
  const r = await finish(p, running);
  assert.equal(p.log('inbox').length, 2);
  const [evidence] = JSON.parse(r.stdout).landed[0].evidence;
  assert.deepEqual(evidence.inbox, [{ kind: 'help', text: 'the fixture is missing' }, { kind: 'report', text: 'nearly there', confidence: { value: 60, reason: 'nearly there' } }]);
  const md = readFileSync(join(p.dir, 'REPORT.md'), 'utf8');
  assert.match(md, /worker help: the fixture is missing/);
  assert.match(md, /worker report \(confidence 60\): nearly there/);
  assert.equal(readdirSync(dir).includes(READ_FILE), false, 'a worker\'s own messages are nobody\'s notices');
});
