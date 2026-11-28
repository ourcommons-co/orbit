// Morse's host (lib/morse/host.mjs, reconcile.mjs, capabilities.mjs; docs/MORSE.md): what Morse answers, what it hands to
// the operator, and what no proposal can make it do. The reasoning turn is a fixture: no model runs here. Triage, the
// grant and the turn itself have their own files: tests/morse-triage, morse-grant and morse-reasoning.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnExited } from './helpers/child-status.mjs';
import { withHeldLock } from '../plugin/lib/state.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { main as runMain } from '../ops/morse.mjs';
import { ask, authenticate, close, complete, decide, enroll, intend, recordReceipt, send } from '../lib/morse/broker.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { bridgeInboxes, deliverInboxAnswers, startHost, stopHost, tick } from '../lib/morse/host.mjs';
import { load, prune, readJournal, transact } from '../lib/morse/store.mjs';
import { ESCALATE_AFTER, LAUNCH_WINDOW_MS, reconcileAction } from '../lib/morse/reconcile.mjs';
import { launchOne } from '../lib/morse/schedule.mjs';
import { attentionOf } from '../lib/morse/attention.mjs';
import { receipt } from '../lib/morse/contracts.mjs';
import { knownAnswer, queue } from '../lib/morse/triage.mjs';
import { capability, recordQualification, readQualifications, supported } from '../lib/morse/capabilities.mjs';
import { MORSE_CAPABILITIES, HARNESS_IDS } from '../chain/harnesses.mjs';
import { appendEnvelope, markDelivered, unreadNotices, workerMessage } from '../lib/inbox.mjs';
import { liveRuns } from '../lib/morse/admission.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const PROJECT = '/work/project';
const ITEMS = [{ question: 'Which parser should the importer use?', options: [{ label: 'yaml' }, { label: 'json' }] }];
function folder(t, prefix = 'morse-host-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const grantTo = (dir, extra = {}) => transact(dir, (s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: PROJECT, ...extra }) }));
const turn = (answers, extra = {}) => async ({ entry, grant }) => ({ usd: 0.01, error: null, proposal: { v: 1, question: entry.question.id, question_revision: entry.revision, action: 'answer', answers, rationale: 'the task names yaml', evidence: ['backlog'], alternatives: ['json'], grant_revision: grant.revision, source: 'model', ...extra } });
const never = async () => { throw new Error('no reasoning turn expected'); };

function running(t, stage = 'answer') {
  const dir = folder(t);
  grantTo(dir);
  const w = enroll(dir, { project: PROJECT, provider: 'claude', native: 'w1', mode: 'headless', task: 'T-AAAA' });
  const { generation } = startHost(dir, { pid: process.pid });
  return { dir, w, generation, stage };
}

test('the host answers a delegated question through a checked proposal', async (t) => {
  const { dir, w, generation, stage } = running(t);
  const q = ask(dir, { credential: w.token, items: ITEMS });
  const r = await tick(dir, { generation, project: PROJECT, stage, reasonFn: turn({ [ITEMS[0].question]: 'yaml' }), taskOf: (id) => ({ id, status: 'IN_PROGRESS' }) });
  assert.deepEqual(r.handled.map((h) => h.outcome), ['decided']);
  const entry = load(dir).state.questions[q.id];
  assert.equal(entry.decision.answers[ITEMS[0].question], 'yaml');
  assert.equal(entry.proposals[0].source, 'model');
  assert.equal(load(dir).state.usage.length, 1);
});

test('in the observe stage the host proposes and applies nothing', async (t) => {
  const { dir, w, generation } = running(t);
  const q = ask(dir, { credential: w.token, items: ITEMS });
  const r = await tick(dir, { generation, project: PROJECT, stage: 'observe', reasonFn: turn({ [ITEMS[0].question]: 'yaml' }) });
  assert.equal(r.handled[0].outcome, 'proposed');
  const entry = load(dir).state.questions[q.id];
  assert.deepEqual([entry.state, entry.decision], ['proposed', null]);
});

test('a proposal outside the options, or escalating, goes to the operator; a malformed turn is retried, then escalated', async (t) => {
  const { dir, w, generation, stage } = running(t);
  const off = ask(dir, { credential: w.token, items: ITEMS });
  await tick(dir, { generation, project: PROJECT, stage, reasonFn: turn({ [ITEMS[0].question]: 'toml' }) });
  assert.equal(load(dir).state.questions[off.id].state, 'escalated');
  const other = ask(dir, { credential: w.token, items: [{ question: 'Which logger?', options: [{ label: 'pino' }, { label: 'console' }] }] });
  const bad = async () => ({ proposal: null, usd: 0, error: 'malformed proposal' });
  await tick(dir, { generation, project: PROJECT, stage, reasonFn: bad });
  await tick(dir, { generation, project: PROJECT, stage, reasonFn: bad });
  const third = await tick(dir, { generation, project: PROJECT, stage, reasonFn: never });
  assert.equal(third.handled.find((h) => h.id === other.id).outcome, 'escalated');
  assert.equal(load(dir).state.questions[other.id].attempts, 2);
});

test('a permission question and an excluded task never reach the model', async (t) => {
  const dir = folder(t);
  grantTo(dir, { excluded: ['T-EXCL'] });
  const w = enroll(dir, { project: PROJECT, provider: 'claude', native: 'w1', mode: 'headless', task: 'T-EXCL' });
  const { generation } = startHost(dir);
  const permission = ask(dir, { credential: w.token, items: [{ question: 'May I use the production credentials?' }], task: 'T-OK' });
  const excluded = ask(dir, { credential: w.token, items: ITEMS });
  const r = await tick(dir, { generation, project: PROJECT, stage: 'answer', reasonFn: never, taskOf: (id) => ({ id, status: 'TODO' }) });
  assert.deepEqual(r.handled.map((h) => h.outcome).sort(), ['escalated', 'escalated']);
  const { state } = load(dir);
  assert.match(state.questions[permission.id].escalation.reason, /permission/);
  assert.match(state.questions[excluded.id].escalation.reason, /excluded/);
});

test('an answer applied before on the same task is reused without a turn', async (t) => {
  const { dir, w, generation, stage } = running(t);
  const first = ask(dir, { credential: w.token, items: ITEMS });
  decide(dir, { qid: first.id, by: 'operator', answers: { [ITEMS[0].question]: 'json' } });
  recordReceipt(dir, first.id, 0, 'applied', 'cli');
  const again = ask(dir, { credential: w.token, items: ITEMS });
  assert.deepEqual(knownAnswer(load(dir).state, load(dir).state.questions[again.id]).answers, { [ITEMS[0].question]: 'json' });
  const r = await tick(dir, { generation, project: PROJECT, stage, reasonFn: never });
  assert.deepEqual(r.handled.map((h) => [h.outcome, h.reason]), [['decided', 'rule']]);
});

test('a revoked grant between the turn and the decision stops the decision', async (t) => {
  const { dir, w, generation, stage } = running(t);
  const q = ask(dir, { credential: w.token, items: ITEMS });
  const revoking = async (args) => { transact(dir, (s, emit) => emit('grant.revoked', { id: s.grant.id, reason: 'operator' })); return turn({ [ITEMS[0].question]: 'yaml' })(args); };
  await tick(dir, { generation, project: PROJECT, stage, reasonFn: revoking });
  const entry = load(dir).state.questions[q.id];
  assert.equal(entry.decision, null);
  assert.match(entry.escalation.reason, /revoked/);
});

test('one generation runs: a second live host is refused, a superseded one decides nothing', async (t) => {
  const { dir, w, generation, stage } = running(t);
  assert.throws(() => startHost(dir, { pid: process.pid + 1, isAlive: () => true }), { code: 'running' });
  const next = startHost(dir, { pid: process.pid + 1, isAlive: () => false });
  assert.equal(next.generation, generation + 1);
  ask(dir, { credential: w.token, items: ITEMS });
  const old = await tick(dir, { generation, project: PROJECT, stage, reasonFn: never });
  assert.equal(old.handled[0].outcome, 'superseded');
});

test('stopping Morse hands waiting questions to the operator and keeps the journal', async (t) => {
  const { dir, w } = running(t);
  const q = ask(dir, { credential: w.token, items: ITEMS });
  const { returned } = stopHost(dir);
  assert.deepEqual(returned, [q.id]);
  const { state } = load(dir);
  assert.equal(state.host.state, 'stopped');
  assert.equal(state.questions[q.id].state, 'escalated');
  assert.equal(queue(state).length, 1, 'still discoverable');
});

/** A git repository whose config enables Morse, for `orbit morse run` (ops/morse.mjs) in this process or a child. */
function hostProject(t) {
  const base = realpathSync(folder(t, 'morse-run-'));
  const repo = join(base, 'repo'), dir = join(repo, '.orbit', 'morse');
  mkdirSync(join(repo, '.orbit'), { recursive: true });
  execFileSync('git', ['init', '-q', repo]); hermeticGit(repo);
  writeFileSync(join(repo, '.orbit', 'config.json'), JSON.stringify({ morse: { enabled: true } }));
  return { repo, dir, env: { ...withoutOrbitEnv(), HOME: base } };
}

/** `orbit morse run` in a child with a terminal on stdin, as the operator runs it; `then` runs in the child once it started. */
async function host(t, p, then = '', interval = '30') {
  const child = spawn(process.execPath, ['--input-type=module', '-e',
    `import { main } from ${JSON.stringify(join(ROOT, 'ops', 'morse.mjs'))}; const running = main(['run', '--json', '--interval', ${JSON.stringify(interval)}], process.env, { tty: true, write: () => process.send('tick') }); ${then}; process.exitCode = await running;`],
  { cwd: p.repo, env: p.env, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], timeout: 30_000, killSignal: 'SIGKILL' });
  let stderr = '';
  child.stderr.on('data', (b) => { stderr += b; });
  const ended = new Promise((r) => child.on('close', (status, signal) => r({ status, signal, stderr })));
  t.after(() => child.kill('SIGKILL'));
  const first = await Promise.race([new Promise(resolve => child.once('message', resolve)), ended]);
  assert.equal(first, 'tick', stderr);
  return { child, ended };
}

test('the host records stopped on hang-up and after --once', async (t) => {
  const once = hostProject(t);
  assert.equal(await runMain(['run', '--once'], once.env, { cwd: once.repo, tty: true, write: () => {} }), 0);
  assert.deepEqual([load(once.dir).state.host.state, load(once.dir).state.host.generation], ['stopped', 1], '--once leaves no running host behind');

  const thrown = hostProject(t);
  const code = await runMain(['run', '--once', '--json'], thrown.env, { cwd: thrown.repo, tty: true, write: () => { throw new Error('write EPIPE'); } });
  assert.equal(code, 1, 'the error is reported');
  assert.equal(load(thrown.dir).state.host.state, 'stopped', 'an error inside the loop still stops the host');
  assert.match(load(thrown.dir).state.host.reason, /EPIPE/);
  assert.equal(existsSync(join(thrown.dir, 'host-exit.json')), false);

  const hung = hostProject(t);
  const h = await host(t, hung);
  h.child.kill('SIGHUP');
  const hangUp = await h.ended;
  assert.deepEqual([hangUp.status, hangUp.signal], [0, null], hangUp.stderr);
  assert.deepEqual([load(hung.dir).state.host.state, load(hung.dir).state.host.reason], ['stopped', 'the host was interrupted (SIGHUP)']);

  const crashed = hostProject(t);
  const c = await host(t, crashed, "process.once('message', () => { throw new Error('boom from nowhere'); })");
  c.child.send('crash');
  const crash = await c.ended;
  assert.equal(crash.status, 1, crash.stderr);
  assert.match(crash.stderr, /boom from nowhere/);
  assert.deepEqual([load(crashed.dir).state.host.state, load(crashed.dir).state.host.reason], ['stopped', 'the host failed: boom from nowhere']);
});

test('a running host records its exit on a newer journal without changing the journal', async (t) => {
  for (const [kind, detail] of [
    ['version 3 record', /version 3/],
    ['version 3 batch member', /record of version 3/],
    ['unknown record type', /version 2.*future.event/],
    ['version 3 checkpoint', /checkpoint.json is version 3/],
  ]) {
    await t.test(kind, async t => {
      const p = hostProject(t);
      const { child, ended } = await host(t, p, '', '0.5');
      const journal = join(p.dir, 'journal.jsonl');
      const { original, host: recorded } = withHeldLock(join(p.dir, 'journal.lock'), () => {
        const { state } = load(p.dir);
        const record = { v: 3, seq: state.seq + 1, at: new Date().toISOString(), type: 'host.heartbeat', data: { generation: state.host.generation } };
        if (kind === 'version 3 checkpoint') writeFileSync(join(p.dir, 'checkpoint.json'), JSON.stringify({ v: 3, seq: state.seq, state }));
        else {
          let line = record;
          if (kind === 'unknown record type') line = { ...record, v: 2, type: 'future.event' };
          if (kind === 'version 3 batch member') line = { v: 2, type: 'batch', records: [record] };
          appendFileSync(journal, JSON.stringify(line) + '\n');
        }
        return { original: readFileSync(journal), host: state.host };
      });
      const { status, stderr } = await ended;
      assert.equal(status, 1, stderr);
      assert.deepEqual(readFileSync(journal), original);
      assert.match(stderr, detail);
      assert.match(stderr.trim(), /^orbit morse: .*Orbit was updated; restart Morse with orbit morse start$/);
      const note = JSON.parse(readFileSync(join(p.dir, 'host-exit.json'), 'utf8'));
      assert.deepEqual([note.generation, note.pid, note.identity, note.code], [recorded.generation, child.pid, recorded.identity, 'version']);
      assert.ok(Number.isFinite(Date.parse(note.at)));
      assert.equal(stderr, `orbit morse: ${note.reason}\n`);
    });
  }
});

test('an uncaught version error records the same exit reason without a second journal transaction', async t => {
  const p = hostProject(t);
  const script = `import { load } from ${JSON.stringify(join(ROOT, 'lib/morse/store.mjs'))}; process.once('message', dir => load(dir))`;
  const { child, ended } = await host(t, p, script);
  const journal = join(p.dir, 'journal.jsonl'), { state } = load(p.dir);
  appendFileSync(journal, JSON.stringify({ v: 3, seq: state.seq + 1 }) + '\n');
  const original = readFileSync(journal);
  child.send(p.dir);
  const { status, stderr } = await ended;
  assert.equal(status, 1);
  const note = JSON.parse(readFileSync(join(p.dir, 'host-exit.json')));
  assert.match(note.reason, /version 3.*Orbit was updated; restart Morse with orbit morse start$/);
  assert.equal(stderr, `orbit morse: ${note.reason}\n`);
  assert.deepEqual(readFileSync(journal), original);
});

test('a host starting on a newer journal gives restart advice without claiming an exit', t => {
  const p = hostProject(t);
  mkdirSync(p.dir);
  const newer = '{"v":3,"seq":1}\n';
  writeFileSync(join(p.dir, 'journal.jsonl'), newer);
  const code = `import { main } from ${JSON.stringify(join(ROOT, 'ops/morse.mjs'))}; process.exitCode = await main(['run', '--once'], process.env, { tty: true });`;
  const r = spawnExited(process.execPath, ['--input-type=module', '-e', code], { cwd: p.repo, env: p.env, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr.trim(), /^orbit morse: .*version 3.*Orbit was updated; restart Morse with orbit morse start$/);
  assert.equal(readFileSync(join(p.dir, 'journal.jsonl'), 'utf8'), newer);
  assert.equal(existsSync(join(p.dir, 'host-exit.json')), false);
});

test('the host reconciles an uncertain launch', async (t) => {
  const { dir, w, generation, stage } = running(t);
  const dispatch = folder(t, 'morse-dispatch-');
  const t0 = new Date('2026-11-17T10:00:00Z');
  const at = (minutes) => () => new Date(+t0 + minutes * 60_000);
  // A launch whose host ended after `orbit dispatch` wrote its run folder, and one whose dispatch never started a run.
  const found = intend(dir, { kind: 'launch', target: 'T-FOUND', key: 'launch:T-FOUND:1', params: { provider: 'claude' }, now: t0 });
  const lost = intend(dir, { kind: 'launch', target: 'T-LOST', key: 'launch:T-LOST:1', params: { provider: 'claude' }, now: t0 });
  complete(dir, lost.id, 'uncertain', receipt('uncertain', 'dispatch', { reason: 'the host ended mid-launch', now: t0 }), { now: t0 });
  mkdirSync(join(dispatch, 'r-found'));
  writeFileSync(join(dispatch, 'r-found', 'run.json'), JSON.stringify({ id: 'r-found', task: 'T-FOUND', started: at(1)().toISOString(), pid: 1 }));
  mkdirSync(join(dispatch, 'r-old'));
  writeFileSync(join(dispatch, 'r-old', 'run.json'), JSON.stringify({ id: 'r-old', task: 'T-LOST', started: at(-120)().toISOString(), pid: 2 }));
  // Codex replies whose questions were applied and closed, and one whose answer is still on its way.
  const qid = (question) => { const q = ask(dir, { credential: w.token, items: [{ question }] }); decide(dir, { qid: q.id, by: 'operator', answers: { [question]: 'yes' } }); return q.id; };
  const resolved = qid('Is the importer yaml?'), closed = qid('Is the logger pino?'), pending = qid('Is the cache on?');
  const reply = (q) => intend(dir, { kind: 'codex-reply', target: q, key: `codex-reply:${q}:0`, params: { request: '7' }, now: t0 }).id;
  const [applied, dropped, waiting] = [reply(resolved), reply(closed), reply(pending)];
  recordReceipt(dir, resolved, 0, 'applied', 'codex-app-server', { evidence: 'serverRequest/resolved 7', now: t0 });
  close(dir, closed, { by: 'operator', reason: 'the worker moved on', now: t0 });
  const unknown = intend(dir, { kind: 'notice', target: 's-1', key: 'notice:s-1:1', now: t0 });

  const first = await tick(dir, { generation, project: PROJECT, stage, dispatchRoot: dispatch, reasonFn: never, now: at(2) });
  const states = () => Object.fromEntries(Object.values(load(dir).state.actions).map((a) => [a.id, a.state]));
  assert.deepEqual(states(), { [found.id]: 'applied', [lost.id]: 'uncertain', [applied]: 'applied', [dropped]: 'failed', [waiting]: 'intended', [unknown.id]: 'intended' },
    'a run folder settles its launch; a launch inside its window waits; a reply follows its question');
  assert.equal(load(dir).state.actions[found.id].receipt.evidence, 'r-found');
  assert.match(load(dir).state.actions[dropped].receipt.reason, /closed: the worker moved on/);
  assert.deepEqual(first.handled.map((h) => h.outcome).sort(), ['reconciled-applied', 'reconciled-applied', 'reconciled-failed']);

  const late = await tick(dir, { generation, project: PROJECT, stage, dispatchRoot: dispatch, reasonFn: never, now: at(LAUNCH_WINDOW_MS / 60_000 + 1) });
  assert.equal(states()[lost.id], 'failed', 'no run folder after the launch window, and an older run of the same task does not count');
  assert.match(late.handled.find((h) => h.id === lost.id).reason, /no run folder for T-LOST/);
  const launches = Object.values(load(dir).state.launches).map((l) => [l.task, l.run, l.outcome]).sort();
  assert.deepEqual(launches, [['T-FOUND', 'r-found', 'launched'], ['T-LOST', null, 'lost']], 'settled launches join the lineage, so the next attempt has a new key');

  for (let n = 3; n <= ESCALATE_AFTER; n++) await tick(dir, { generation, project: PROJECT, stage, dispatchRoot: dispatch, reasonFn: never, now: at(20 + n) });
  const { state } = load(dir);
  assert.deepEqual([state.actions[waiting].state, state.actions[unknown.id].state], ['escalated', 'escalated'], `escalated after ${ESCALATE_AFTER} ticks unsettled`);
  assert.match(state.actions[unknown.id].escalation.reason, /no rule settles a notice action\): the operator decides whether it happened/);
  const after = await tick(dir, { generation, project: PROJECT, stage, dispatchRoot: dispatch, reasonFn: never, now: at(40) });
  assert.deepEqual(after.handled, [], 'an escalated action is not checked again');
  assert.deepEqual(attentionOf(load(dir).state).failures.filter((f) => f.state === 'escalated').map((f) => f.id).sort(), [waiting, unknown.id].sort(), 'the operator sees it');

  await t.test('the operator settles an escalated action', async t => {
    const { repo, env } = hostProject(t);
    const cliEnv = { ...env, ORBIT_MORSE_DIR: dir };
    const cli = (args) => spawnExited(process.execPath, [join(ROOT, 'ops/morse.mjs'), ...args], { cwd: repo, env: cliEnv, encoding: 'utf8' });
    const before = cli(['status', '--details']);
    assert.equal(before.status, 0, before.stderr);
    assert.match(before.stdout, new RegExp(`^  ${unknown.id}  notice  escalated  s-1`, 'm'));
    assert.equal(await runMain(['settle', unknown.id, 'failed', '--reason', 'checked by hand'], cliEnv, { cwd: repo, tty: true }), 0);
    const settled = load(dir).state;
    const action = settled.actions[unknown.id];
    assert.deepEqual([action.state, action.receipt.via, action.receipt.reason], ['failed', 'operator', 'checked by hand']);
    assert.equal(readJournal(dir).records.filter(r => r.type === 'action.completed' && r.data.id === unknown.id).length, 1);
    const failures = [waiting, lost.id, dropped].sort();
    assert.deepEqual(attentionOf(settled).failures.map(f => f.id).sort(), failures);
    const status = cli(['status', '--json']);
    assert.equal(status.status, 0, status.stderr);
    assert.deepEqual(JSON.parse(status.stdout).failures.map(f => f.id).sort(), failures);
    await t.test('prune drops an operator-settled escalation after seven days and keeps the outstanding one', () => {
      const day = 86_400_000;
      const receiptAt = Date.parse(action.receipt.at);
      assert.equal(prune(settled, receiptAt + 6 * day).actions[unknown.id].state, 'failed');
      const later = prune(settled, receiptAt + 8 * day);
      assert.equal(later.actions[unknown.id], undefined);
      assert.equal(later.actions[waiting].state, 'escalated');
    });
  });
});

test('settling a launch records the attempt once and frees its next launch key', async t => {
  const { repo, env, dir } = hostProject(t);
  const task = 'T-LAUNCH';
  const { id } = intend(dir, { kind: 'launch', target: task, key: `launch:${task}:1` });
  assert.equal(reconcileAction(dir, { id }, { escalateAfter: 1 }).outcome, 'escalated');
  const settle = (action, outcome) => runMain(['settle', action, outcome, '--reason', 'checked by hand'], env, { cwd: repo, tty: true });
  assert.equal(await settle(id, 'failed'), 0);
  const first = load(dir).state.launches['launch-t-launch-1'];
  assert.deepEqual([first.task, first.outcome, first.run, first.detail, first.previous], [task, 'lost', null, 'checked by hand', []]);
  const lastBatch = JSON.parse(readFileSync(join(dir, 'journal.jsonl'), 'utf8').trimEnd().split('\n').at(-1));
  assert.deepEqual(lastBatch.records.map(r => r.type), ['action.completed', 'launch.recorded']);
  complete(dir, id, 'uncertain', receipt('uncertain', 'dispatch'));
  assert.equal(load(dir).state.actions[id].receipt.via, 'operator', 'a late completion preserves the operator receipt');

  const retry = launchOne(dir, { main: repo, task, provider: 'codex', grant: projectLeadGrant({ project: repo }), env,
    spawn: () => ({ status: 1, stderr: 'dispatch refused' }) });
  assert.equal(retry.detail, 'dispatch refused');
  const second = Object.values(load(dir).state.actions).find(a => a.key === `launch:${task}:2`);
  assert.equal(second.state, 'failed');
  assert.equal(await settle(second.id, 'applied'), 0);
  const { launches } = load(dir).state;
  assert.deepEqual(Object.keys(launches), ['launch-t-launch-1', 'launch-t-launch-2'], 'acknowledging a recorded launch adds no phantom attempt');
  assert.deepEqual([launches['launch-t-launch-2'].outcome, launches['launch-t-launch-2'].run], ['launched', null]);
});

test('settle refuses an ineligible action, outcome or caller without writing to the journal', async t => {
  const { repo, env, dir } = hostProject(t);
  const action = (key) => intend(dir, { kind: 'notice', target: 's-1', key }).id;
  const pending = action('pending'), uncertain = action('uncertain'), applied = action('applied');
  complete(dir, uncertain, 'uncertain', receipt('uncertain', 'dispatch'));
  complete(dir, applied, 'applied', receipt('applied', 'dispatch'));
  const journal = () => readFileSync(join(dir, 'journal.jsonl'));
  const before = journal();
  for (const [id, outcome, extra] of [
    ['act-missing', 'failed', {}], [uncertain, 'uncertain', {}], [applied, 'failed', {}], [pending, 'failed', {}],
    [uncertain, 'failed', { ORBIT_MORSE_TOKEN: 'enrolled' }], [uncertain, 'failed', { ORBIT_DISPATCH_RUN: 'worker' }],
  ]) {
    assert.equal(await runMain(['settle', id, outcome], { ...env, ...extra }, { cwd: repo, tty: true }), 2);
    assert.deepEqual(journal(), before);
  }
  const noTty = spawnExited(process.execPath, [join(ROOT, 'ops/morse.mjs'), 'settle', uncertain, 'failed'], { cwd: repo, env, encoding: 'utf8' });
  assert.equal(noTty.status, 2, noTty.stderr);
  assert.match(noTty.stderr, /no terminal/);
  assert.deepEqual(journal(), before);

  assert.equal(await runMain(['settle', uncertain, 'failed'], env, { cwd: repo, tty: true }), 0);
  const after = journal();
  assert.equal(await runMain(['settle', uncertain, 'applied'], env, { cwd: repo, tty: true }), 2);
  assert.deepEqual(journal(), after);
});

test('run inboxes are bridged: a clarify opens one question, its answer returns as a notice, and reading it applies it', async (t) => {
  const { dir, generation } = running(t);
  const dispatch = folder(t, 'morse-dispatch-');
  const run = { id: 't-aaaa-20261115T000000Z-ab12', task: 'T-AAAA' };
  const runDir = join(dispatch, run.id);
  mkdirSync(runDir);
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({ ...run, provider: 'codex', session: null }));
  appendEnvelope(runDir, run, workerMessage({ run, kind: 'clarify', say: 'Should the importer read yaml?' }));
  appendEnvelope(runDir, run, workerMessage({ run, kind: 'status', say: 'tests green' }));
  const b1 = bridgeInboxes(dir, { project: PROJECT, dispatchRoot: dispatch });
  const b2 = bridgeInboxes(dir, { project: PROJECT, dispatchRoot: dispatch });
  assert.equal(b1.opened.length, 1);
  assert.equal(b2.opened.length, 0, 'once per inbox message');
  const qid = b1.opened[0];
  const r = await tick(dir, { generation, project: PROJECT, stage: 'answer', reasonFn: turn({ 'Should the importer read yaml?': 'Yes: the fixture files are yaml.' }), dispatchRoot: dispatch });
  assert.deepEqual(r.delivered.delivered, [qid]);
  const notices = unreadNotices(runDir, run);
  assert.match(notices[0].parts[0].text, /Morse answered your question/);
  markDelivered(runDir, notices, 'prose');
  deliverInboxAnswers(dir, { dispatchRoot: dispatch });
  assert.equal(load(dir).state.questions[qid].state, 'resolved');
  assert.ok(Object.values(load(dir).state.messages).some((m) => m.message.kind === 'status' && /tests green/.test(m.message.body)));
});

test('capabilities: every harness has a row; a documented capability needs a probe for this exact version', (t) => {
  assert.deepEqual(Object.keys(MORSE_CAPABILITIES).sort(), [...HARNESS_IDS].sort());
  assert.equal(capability('claude', 'headless', 'answer').status, 'qualified');
  assert.equal(capability('claude', 'interactive', 'answer', { version: '3.1.0' }).status, 'unprobed');
  assert.equal(capability('mirror', 'exec', 'answer').status, 'unsupported');
  assert.match(capability('mirror', 'exec', 'answer').fallback, /FOR YOU/);
  const home = folder(t, 'morse-home-');
  assert.throws(() => recordQualification({ harness: 'claude', mode: 'headless', capability: 'answer', version: '1', evidence: 'x', home }), /only a documented/);
  recordQualification({ harness: 'claude', mode: 'interactive', capability: 'answer', version: '3.1.0', evidence: 'hook answer observed; the tool returned it', home });
  const probes = readQualifications(home);
  assert.equal(capability('claude', 'interactive', 'answer', { version: '3.1.0', probes }).status, 'probed');
  assert.equal(capability('claude', 'interactive', 'answer', { version: '3.2.0', probes }).status, 'unprobed');
  assert.ok(supported('codex', 'app-server').every((c) => c === 'discover'), 'codex app-server answers nothing until probed');
});

// EN-MWL92PYHU6X2: the host wakes an exited app-server Codex session for the messages sent after its run ended. The
// session runner and the host are real; `codex` on the wake's PATH is the fixture app-server (the process boundary).
const CODEX_SERVER = fileURLToPath(new URL('./fixtures/morse-codex-server.mjs', import.meta.url));
const THREAD = '01a1e7f0-4eed-73b1-a0d8-95f2058b1876';
const dirOf = (tool) => dirname(execFileSync('sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).trim());
function wakeProject(t, { workers } = {}) {
  const base = realpathSync(folder(t, 'morse-wake-'));
  const dir = join(base, 'morse'), dispatch = join(base, 'dispatch'), bin = join(base, 'bin'), home = join(base, 'home'), got = join(base, 'server-got.jsonl');
  for (const d of [dir, dispatch, bin, home]) mkdirSync(d, { recursive: true });
  grantTo(dir, workers ? { limits: { workers } } : {});
  const { generation } = startHost(dir, { pid: process.pid });
  writeFileSync(join(bin, 'codex'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(CODEX_SERVER)} "$@"\n`, { mode: 0o755 });
  const sender = enroll(dir, { project: PROJECT, provider: 'claude', native: 'sender', mode: 'interactive' });
  /** A headless run folder and its enrolled session: `exited` writes exit.json, `thread` is run.json's session. */
  const run = (id, { mode = 'app-server', thread = THREAD, exited = true, task = `T-${id.toUpperCase()}` } = {}) => {
    const runDir = join(dispatch, id), worktree = join(base, 'worktrees', id);
    mkdirSync(runDir, { recursive: true }); mkdirSync(worktree, { recursive: true });
    writeFileSync(join(runDir, 'run.json'), JSON.stringify({ id, task, provider: 'codex', worktree, session: mode === 'app-server' ? thread : null, started: new Date().toISOString(), pid: process.pid,
      ...(mode === 'app-server' ? { codex_mode: 'app-server' } : {}) }));
    if (exited) writeFileSync(join(runDir, 'exit.json'), JSON.stringify({ code: 0, signal: null, mode, state: 'completed', thread }));
    const s = enroll(dir, { project: PROJECT, provider: 'codex', native: id, mode, task, run: id, worktree, version: 'codex-cli 0.169.0' });
    return { runDir, worktree, session: s, task, file: (name) => join(runDir, name) };
  };
  const message = (to, body) => send(dir, { credential: sender.token, to: to.session.ref.id, kind: 'notice', body }).id;
  const delivery = (id) => { const m = load(dir).state.messages[id]; return [m.delivery, m.via]; };
  const env = (extra = {}) => hermeticEnv({ PATH: [bin, dirname(process.execPath), dirOf('git')].join(':'), HOME: home, FIXTURE_OUT: got, ...extra });
  const hostTick = (wakeEnv = env()) => tick(dir, { generation, project: PROJECT, stage: 'coordinate', dispatchRoot: dispatch, reasonFn: never, taskOf: (id) => ({ id, status: 'IN_PROGRESS' }), wakeEnv });
  const received = () => { try { return readFileSync(got, 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
  const ended = async (r, n) => {
    for (const end = Date.now() + 60_000; Date.now() < end; await new Promise((res) => setTimeout(res, 50))) {
      try { const x = JSON.parse(readFileSync(r.file('wake-exit.json'), 'utf8')); if (x.n === n) return x; } catch { /* not yet */ }
    }
    let log = '';
    try { log = readFileSync(r.file('stderr.log'), 'utf8'); } catch { /* no log written */ }
    throw new Error(`wake ${n} of ${r.runDir} did not end: ${log}`);
  };
  return { dir, dispatch, run, message, delivery, env, hostTick, received, ended };
}

test('the host wakes an idle codex session for its messages', async (t) => {
  const p = wakeProject(t);
  const idle = p.run('r-idle'), exec = p.run('r-exec', { mode: 'exec' }), threadless = p.run('r-nothread', { thread: null }), live = p.run('r-live', { exited: false });
  const later = p.message(idle, 'rebase before you push');
  const left = [p.message(exec, 'your run is next'), p.message(threadless, 'still there?'), p.message(live, 'the parser is json')];

  const first = await p.hostTick();
  const woken = first.handled.find((h) => h.outcome === 'woken');
  assert.equal(woken?.id, idle.session.ref.id, JSON.stringify(first.handled));
  assert.deepEqual(first.handled.filter((h) => h.outcome === 'wake-held').map((h) => h.id), [threadless.session.ref.id]);
  assert.match(first.handled.find((h) => h.outcome === 'wake-held').reason, /records no Codex thread to resume/);
  assert.throws(() => authenticate(load(p.dir).state, idle.session.token), { code: 'stale' }, 'a new incarnation was enrolled before the replacement started');

  const exit = await p.ended(idle, 1);
  const wokenSession = Object.values(load(p.dir).state.sessions).findLast(s => s.ref.id === idle.session.ref.id);
  assert.equal(wokenSession.status, 'retired');
  assert.equal(wokenSession.resumable, true);
  assert.deepEqual([exit.state, exit.thread, exit.delivered], ['completed', THREAD, [later]]);
  const wire = p.received();
  assert.deepEqual(wire.filter((m) => /^thread\//.test(m.method)).map((m) => [m.method, m.params.threadId]), [['thread/resume', THREAD]], 'resumed by id, not a fresh thread');
  const starts = wire.filter((m) => m.method === 'turn/start');
  assert.deepEqual(starts.map((m) => m.params.threadId), [THREAD], 'one turn, on the same thread');
  assert.match(starts[0].params.input[0].text, new RegExp(`rebase before you push \\(${later}\\)`));
  assert.equal(exit.final, `NOTICE=${later}`);
  assert.deepEqual(p.delivery(later), ['delivered', 'codex-app-server']);
  assert.deepEqual(left.map(p.delivery), [['pending', null], ['pending', null], ['pending', null]], 'an exec session, a session with no thread and a live run are left alone');
  assert.deepEqual([exec, threadless, live].map((r) => existsSync(r.file('wake.json'))), [false, false, false]);

  const quiet = await p.hostTick();
  assert.equal(quiet.handled.some((h) => h.outcome === 'woken'), false, 'nothing unread: no wake and no paid turn');

  // A wake whose turn/start fails leaves the message pending, and the next tick reports it instead of waking again.
  const refused = p.message(idle, 'and squash the fixups');
  assert.equal((await p.hostTick(p.env({ FIXTURE_SCENARIO: 'refuse-turn' }))).handled.find((h) => h.outcome === 'woken')?.id, idle.session.ref.id);
  const failed = await p.ended(idle, 2);
  assert.deepEqual([failed.state, failed.error, failed.delivered], ['failed', 'turn refused', []]);
  assert.deepEqual(p.delivery(refused), ['pending', null]);
  const reported = await p.hostTick();
  const report = reported.handled.find((h) => h.id === idle.session.ref.id);
  assert.equal(report?.outcome, 'wake-failed', JSON.stringify(reported.handled));
  assert.match(report.reason, /1 message\(s\) wait .* ended failed: turn refused; woken again from /);
  assert.equal(JSON.parse(readFileSync(idle.file('wake.json'), 'utf8')).n, 2, 'not woken again within the retry window');
});

test('a wake is a worker: it counts against the ceiling, and a full ceiling refuses one', async (t) => {
  const p = wakeProject(t, { workers: 1 });
  const busy = p.run('r-busy'), idle = p.run('r-idle');
  // A wake of r-busy that is still running: its process names its run folder, as the wake process does.
  const proc = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)', busy.runDir], { stdio: 'ignore' });
  t.after(() => proc.kill('SIGKILL'));
  writeFileSync(busy.file('wake.json'), JSON.stringify({ n: 1, pid: proc.pid, session: busy.session.ref.id, thread: THREAD, messages: [], started: new Date().toISOString() }));
  assert.deepEqual(liveRuns(p.dispatch).map((r) => [r.id, r.wake]), [['r-busy', 1]], 'an exited run whose wake is live counts as live');
  const waiting = p.message(idle, 'your turn');
  const r = await p.hostTick();
  const refused = r.handled.find((h) => h.id === idle.session.ref.id);
  assert.equal(refused?.outcome, 'wake-refused', JSON.stringify(r.handled));
  assert.match(refused.reason, /admission refused for morse: 1 headless runs are live in this project: the ceiling is 1/);
  assert.deepEqual([p.delivery(waiting), existsSync(idle.file('wake.json'))], [['pending', null], false]);
  assert.doesNotThrow(() => authenticate(load(p.dir).state, idle.session.token), 'a refused wake enrolls nothing');
});
