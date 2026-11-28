// The state-record report-back (T-MW4MLKKS4DL3, docs/DRAIN.md#the-state-record): the schema over hand-built records, the
// brief that asks for it, and ops/drain.mjs as a child process over the scratch project of tests/helpers/drain-fixture.mjs,
// reading what a stub agent left in its run folder, with `orbit plan` the real command under the temporary HOME.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readStateRecord, validateStateRecord } from '../lib/state-record.mjs';
import { transition } from '../lib/durable-plan.mjs';
import { noteFor } from '../ops/drain.mjs';
import { drainProject, outcomes } from './helpers/drain-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const record = (extra = {}) => ({ facts: ['the drain reads final.json'], numbers: { tests: 12 }, uncertainty: [], conclusion: 'It works.', next_action: null,
  changed_paths: ['ops/drain.mjs'], ac_results: { AC1: 'pass', AC2: 'skip' }, pr: 42, decisions: ['kept the pattern'], left_undone: [],
  confidence: { value: 80, reason: 'the suite is green' }, ...extra });
const plans = (p, k, ...args) => {
  const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'plan.mjs'), ...args, '--json'], { cwd: p.worktree(k), env: p.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const shown = (p, k) => plans(p, k, 'show').plan;
const statusRevisions = (p, k) => plans(p, k, 'history').revisions.filter((x) => x.event.operation === 'status');
const reportMd = (p) => readFileSync(join(p.dir, 'REPORT.md'), 'utf8');

// ── the schema ──

test('a complete record is valid: ok, in schema order, nothing ignored', () => {
  const r = validateStateRecord(record());
  assert.equal(r.ok, true);
  assert.deepEqual(r.record, record());
  assert.deepEqual(r.ignored, []);
  assert.equal(validateStateRecord(record({ next_action: 'merge it', pr: 'https://example.invalid/pr/1', confidence: { value: 0, reason: 'nothing ran' } })).ok, true);
});

test('every missing key is named at once', () => {
  const { facts, confidence, ...rest } = record();
  assert.ok(facts && confidence);
  assert.deepEqual(validateStateRecord(rest), { ok: false, errors: ['facts is missing', 'confidence is missing'] });
});

test('a key of the wrong type is refused, naming what it must be', () => {
  for (const [key, bad] of [['facts', 'one fact'], ['facts', ['']], ['numbers', { tests: 'twelve' }], ['uncertainty', {}], ['conclusion', '  '], ['next_action', 3], ['changed_paths', [1]],
    ['ac_results', { AC1: 'passed' }], ['pr', 0], ['pr', -1], ['decisions', null], ['left_undone', 'none']]) {
    const r = validateStateRecord(record({ [key]: bad }));
    assert.equal(r.ok, false, `${key}: ${JSON.stringify(bad)}`);
    assert.match(r.errors[0], new RegExp(`^${key} must be `));
  }
});

test('confidence takes a value from 0 to 100 and a reason', () => {
  for (const bad of [{ value: 101, reason: 'x' }, { value: -1, reason: 'x' }, { value: '80', reason: 'x' }, { value: 80 }, { value: 80, reason: ' ' }, 80]) {
    const r = validateStateRecord(record({ confidence: bad }));
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.match(r.errors[0], /^confidence must be /);
  }
  assert.equal(validateStateRecord(record({ confidence: { value: 100, reason: 'x' } })).ok, true);
});

test('unknown keys are dropped and named, not a refusal', () => {
  const r = validateStateRecord(record({ notes: 'extra', confidence: { value: 5, reason: 'x', source: 'gut' } }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.ignored, ['notes']);
  assert.equal(r.record.notes, undefined);
  assert.deepEqual(r.record.confidence, { value: 5, reason: 'x' });
});

test('text the plan would refuse is refused here: control characters, an unsafe key, a long string', () => {
  assert.equal(validateStateRecord(record({ conclusion: 'a\u0007b' })).ok, false);
  assert.equal(validateStateRecord(record({ facts: ['x'.repeat(4097)] })).ok, false);
  assert.equal(validateStateRecord(JSON.parse(JSON.stringify(record()).replace('{', '{"__proto__":1,'))).ok, false);
  for (const notObject of [null, [], 'text', 3]) assert.deepEqual(validateStateRecord(notObject), { ok: false, errors: ['expected a JSON object'] });
});

test('readStateRecord tells missing from invalid, and never throws', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'state-record-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.deepEqual(readStateRecord(null), { state: 'missing' });
  assert.deepEqual(readStateRecord(join(dir, 'gone')), { state: 'missing' });
  assert.deepEqual(readStateRecord(dir), { state: 'missing' });
  const file = join(dir, 'final.json');
  writeFileSync(file, '{ not json');
  assert.equal(readStateRecord(dir).state, 'invalid');
  writeFileSync(file, 'x'.repeat(64 * 1024 + 1));
  assert.deepEqual(readStateRecord(dir), { state: 'invalid', errors: ['larger than 65536 bytes'] });
  rmSync(file); mkdirSync(file);
  assert.deepEqual(readStateRecord(dir), { state: 'invalid', errors: ['not a regular file'] });
  rmSync(file, { recursive: true });
  writeFileSync(file, JSON.stringify(record()));
  assert.equal(readStateRecord(dir).record.conclusion, 'It works.');
});

// ── the plan's status operation ──

test('the status operation replaces the block whole; create may not seed it', () => {
  const identity = { repository: '/r', worktree: '/r', git_dir: '/r/.git' }, writer = { provider: 'orbit', session_id: 'drain-x' };
  const create = (extensions) => transition(null, 'create', { writer, reason: 'start', goal: { text: 'g', source: { kind: 'task', ref: 'T' } }, bindings: [{ kind: 'task', id: 'T' }], steps: [{ text: 's', status: 'pending' }], extensions }, { identity, revision: 1, branch: 'b' });
  assert.throws(() => create({ status: { version: 1 } }), /use status/);
  const one = transition(create({}), 'status', { writer, reason: 'first', status: { a: 1, old: true } }, { identity, revision: 2 });
  const two = transition(one, 'status', { writer, reason: 'second', status: { a: 2 } }, { identity, revision: 3 });
  assert.deepEqual(two.extensions.status, { a: 2, version: 1 }, 'nothing of the first block survives');
  assert.throws(() => transition(two, 'status', { writer, reason: 'bad' }, { identity, revision: 4 }), /status must be an object/);
});

// ── the brief ──

test('a headless brief asks for final.json with every key; an attended one does not', () => {
  const row = { id: 'T-7K3M9P2Q4R5W', title: 'Fixture', status: 'TODO', owner: 'agent', acceptance_criteria: [] };
  const brief = (...args) => {
    const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'task_brief.mjs'), row.id, 'claude', '/repo', ...args], { input: JSON.stringify({ data: [row] }), encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const headless = brief('feat/x', '/repo', '', 'inside', 'headless');
  assert.match(headless, /\$ORBIT_STATE_DIR\/dispatch\/\$ORBIT_DISPATCH_RUN\/final\.json/);
  for (const key of ['facts', 'numbers', 'uncertainty', 'conclusion', 'next_action', 'changed_paths', 'ac_results', 'pr', 'decisions', 'left_undone', 'confidence']) assert.ok(headless.includes(`\`${key}\``), key);
  assert.match(headless, /value: 0 to 100/);
  assert.doesNotMatch(brief('feat/x', '/repo'), /final\.json/);
});

test('the continuation note points at the state record only when the plan took it', () => {
  const previous = { run_dir: '/runs/1', exit_code: 1, pr: null, final: 'stopped' };
  const note = (extra) => noteFor({ drain: { id: 'en-x', initiative: 'EN-X' }, task: 'T-A', attempt: 2, grantFile: 'g.md', previous: { ...previous, ...extra } });
  assert.match(note({ status: true }), /plan\.extensions\.status/);
  assert.doesNotMatch(note({ status: false }), /plan\.extensions\.status/);
});

// BF-MWQBKRR9BC0O: under agents a worker read the lander's pin steps from this note and left its green pull request
// pinned for a lander that was not running.
test('drain note under landing.authority agents tells the worker to merge and never to pin', () => {
  const projectNote = readFileSync(join(ROOT, 'batches', 'DRAIN-NOTE.md'), 'utf8');
  const note = (landing) => noteFor({ drain: { id: 'en-x', initiative: 'EN-X' }, task: 'T-A', attempt: 1, grantFile: 'batches/DRAIN-GRANT.md', projectNote, landing });
  for (const agents of [note({ authority: 'agents' }), note(undefined)]) {
    assert.match(agents, /gh pr merge <n> --merge --delete-branch/);
    assert.match(agents, /merge it yourself once `ci-ok` passes/);
    assert.match(agents, /only when GitHub reports a conflict \(`DIRTY`\)/);
    for (const lander of [/ready-to-land/, /pin the exact tested head/, /Never run `gh pr merge`/, /lander/, /a batch unit's terms/]) assert.doesNotMatch(agents, lander);
  }
  const lander = note({ authority: 'lander' });
  assert.match(lander, /ready-to-land/);
  assert.match(lander, /do not poll or merge/);
  assert.match(lander, /Never run `gh pr merge`/);
  assert.doesNotMatch(lander, /merge it yourself/);
  assert.doesNotMatch(lander, /--delete-branch/);
  // A project note with no landing sections is carried whole, under either authority.
  assert.ok(noteFor({ drain: { id: 'en-x', initiative: 'EN-X' }, task: 'T-A', attempt: 1, grantFile: 'g.md', projectNote: 'Run the linter first.\n', landing: { authority: 'lander' } }).includes('Run the linter first.'));
});

// ── the path the brief names ──

test('the real dispatch gives its session the path: what it writes there is read from the run folder', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const bin = join(p.base, 'provider-bin');
  mkdirSync(bin);
  // The provider is the process boundary: a session that does just what the brief says.
  writeFileSync(join(bin, 'claude'), `#!/bin/sh\ncat > /dev/null\nprintf '%s' '${JSON.stringify(record())}' > "$ORBIT_STATE_DIR/dispatch/$ORBIT_DISPATCH_RUN/final.json"\n`);
  chmodSync(join(bin, 'claude'), 0o755);
  const env = { ...p.env, PATH: `${bin}${delimiter}${p.env.PATH}` };
  const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'launch', '--task', p.ids.a, '--provider', 'claude', '--dir', p.main], { cwd: p.main, env, encoding: 'utf8', input: 'the brief' });
  assert.equal(r.status, 0, r.stderr);
  const runDir = /log=(.+)$/m.exec(r.stdout)[1];
  await p.until(() => existsSync(join(runDir, 'exit.json')), 'the run to end');
  assert.equal(readStateRecord(runDir).state, 'valid');
});

// ── the drain ──

test('a valid record replaces the plan status, and REPORT.md and report.json show the confidence', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ record: record({ notes: 'dropped', confidence: { value: 72, reason: 'green,\nbut one flake' } }) }] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.deepEqual(outcomes(p, report).landed, ['a']);
  const [e] = report.landed[0].evidence;
  assert.deepEqual(e.report_back, { state: 'valid', confidence: { value: 72, reason: 'green,\nbut one flake' }, ignored: ['notes'], plan: 'replaced' });
  assert.match(reportMd(p), /confidence 72 \(green, but one flake\), ignored keys: notes/, 'an agent\'s words stay on the evidence line');
  const { status } = shown(p, 'a').extensions;
  assert.equal(status.conclusion, 'It works.');
  assert.equal(status.attempt, 1);
  assert.equal(status.run, e.run);
  assert.equal(status.notes, undefined);
  assert.equal(p.log('outcome')[0].report_back, 'valid');
});

test('a second run replaces the first run\'s status, never appends; history keeps the first', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ land: false, exit: 1, record: record({ conclusion: 'first', facts: ['only in the first'], next_action: 'fix it' }) }, { record: record({ conclusion: 'second', facts: ['only in the second'] }) }] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  const { status } = shown(p, 'a').extensions;
  assert.equal(status.conclusion, 'second');
  assert.equal(status.attempt, 2);
  assert.deepEqual(status.facts, ['only in the second']);
  assert.doesNotMatch(JSON.stringify(status), /first/);
  assert.deepEqual(statusRevisions(p, 'a').map((x) => x.extensions.status.conclusion), ['first', 'second']);
  assert.match(p.calls()[1].note, /plan\.extensions\.status/, 'the continuation is told where the record is');
});

test('a pre-launch Git failure does not consume the worker report configured by the fixture', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'broken' }] });
  p.plan({ broken: [{ record: '{ not json' }] });
  const git = spawnExited('sh', ['-c', 'command -v git'], { env: p.env, encoding: 'utf8' }).stdout.trim();
  const shim = join(p.base, 'stub-bin', 'git');
  // Force the dispatch stub's initial fetch to fail once, as a shared ref lock can do.
  // Drain retries this refusal; it must still launch the configured first worker step.
  writeFileSync(shim, `#!/bin/sh\nif [ -n "$ORBIT_DRAIN_PLAN" ] && [ "$1" = -C ] && [ "$3" = fetch ] && [ ! -f "$DRAIN_STUB/fetch-failed" ]; then\n  touch "$DRAIN_STUB/fetch-failed"\n  echo 'fixture: initial fetch refused' >&2\n  exit 1\nfi\nexec ${JSON.stringify(git)} "$@"\n`);
  chmodSync(shim, 0o755);
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(p.attempts().map(a => a.outcome), ['refused', 'landed']);
  const report = JSON.parse(r.stdout);
  assert.equal(report.landed[0].evidence[0].report_back.state, 'invalid', JSON.stringify(p.attempts()));
});

test('a missing or invalid file is reported, changes no outcome and leaves the plan status alone', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'none' }, { key: 'broken' }, { key: 'wrong' }] });
  p.plan({ none: [{}], broken: [{ record: '{ not json' }], wrong: [{ record: record({ pr: 'x', confidence: { value: 900, reason: 'sure' } }) }] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.deepEqual(outcomes(p, report).landed, ['broken', 'none', 'wrong'], 'a bad report does not stop a task landing');
  const back = (k) => report.landed.find((x) => x.id === p.ids[k]).evidence[0].report_back;
  assert.deepEqual(back('none'), { state: 'missing' });
  assert.equal(back('broken').state, 'invalid', `${r.stderr}\n${JSON.stringify(p.attempts())}`);
  assert.deepEqual(back('wrong'), { state: 'invalid', errors: ['confidence must be an object { value: 0 to 100, reason: a nonempty string }'] });
  const md = reportMd(p);
  assert.match(md, /final\.json missing/);
  assert.match(md, /final\.json invalid \(confidence must be/);
  for (const k of ['none', 'broken', 'wrong']) assert.equal(shown(p, k).extensions.status, undefined, k);
});

test('a plan that cannot take the record is reported, not fatal', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  // The plan is retired while the run is live, so it has no active plan to take the record when the run ends.
  p.plan({ a: [{ hold: 'release', record: record() }] });
  const running = p.start(['--json']);
  await p.until(() => p.attempts()[0]?.outcome === 'live', 'the run to be live');
  const retire = spawnExited(process.execPath, [join(ROOT, 'ops', 'plan.mjs'), 'retire', '--plan', shown(p, 'a').plan_id, '--expected-revision', String(shown(p, 'a').revision), '--input', '-', '--json'],
    { cwd: p.worktree('a'), env: p.env, encoding: 'utf8', input: JSON.stringify({ writer: { provider: 'orbit', session_id: `drain-${p.en.toLowerCase()}` }, reason: 'fixture retires it' }) });
  assert.equal(retire.status, 0, retire.stderr);
  p.put('release');
  const r = await running.done;
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout), back = report.landed[0].evidence[0].report_back;
  assert.equal(back.state, 'valid');
  assert.equal(back.plan, 'not written');
  assert.match(back.plan_error, /active plan/);
  assert.match(reportMd(p), /confidence 80 \(the suite is green\), plan status not written: /);
});

test('the same record read again writes no revision', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ record: record() }] });
  const first = p.killedAt('reported');
  await first.done;
  assert.equal(statusRevisions(p, 'a').length, 1, 'the loop was killed after writing the plan');
  // A kill between the plan's write and the row's leaves this: the row still live. Rewind it, so the restart reads the run again.
  const rows = p.attempts().map((a) => ({ ...a, outcome: 'live', report_back: undefined }));
  writeFileSync(join(p.dir, 'attempts.jsonl'), rows.map((a) => `${JSON.stringify(a)}\n`).join(''));
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).landed[0].evidence[0].report_back.plan, 'unchanged');
  assert.equal(statusRevisions(p, 'a').length, 1);
});
