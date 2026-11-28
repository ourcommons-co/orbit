// The launch admission Morse and drain share, and Morse's schedule (lib/morse/admission.mjs, lib/morse/schedule.mjs;
// docs/MORSE.md "Launches"): two launchers racing for one task start it once, the ceiling counts every live headless
// run, a revoked grant launches nothing, and a replacement carries its predecessors' lineage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { admissionProblem, admit, liveRuns } from '../lib/morse/admission.mjs';
import { launchNext, launchOne, plan } from '../lib/morse/schedule.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { startHost, tick } from '../lib/morse/host.mjs';
import { setupMorse } from '../lib/morse/settings.mjs';
import { load, transact } from '../lib/morse/store.mjs';
import { create, parseTask } from '../ops/backlog_cli.mjs';
import { main as morseMain } from '../ops/morse.mjs';
import { project } from './helpers/backlog-fixture.mjs';
import { stringify as stringifyYaml } from 'yaml';

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'morse-adm-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const runAt = (root, id, task, extra = {}) => { mkdirSync(join(root, id)); writeFileSync(join(root, id, 'run.json'), JSON.stringify({ id, task, pid: 4242, started: new Date().toISOString(), ...extra })); };

test('a live run per task, and every live run against the ceiling', (t) => {
  const root = folder(t);
  runAt(root, 'r-1', 'T-A');
  runAt(root, 'r-2', 'T-B', { pid: 4243 });
  runAt(root, 'r-3', 'T-C'); writeFileSync(join(root, 'r-3', 'exit.json'), '{}');
  runAt(root, 'r-4', 'T-D'); writeFileSync(join(root, 'r-4', 'final.md'), 'done');
  runAt(root, 'r-5', 'T-E', { pid: null });
  runAt(root, 'r-6', 'T-F', { pid: 4246 });
  // 4242 is r-1's monitor; ps cannot read 4243; 4246 is a reused pid running something else; r-5's spawn failed.
  const seen = { 4242: `node dispatch_headless.mjs monitor ${join(root, 'r-1')}`, 4243: undefined, 4246: '/usr/bin/vim notes.txt' };
  const probe = (pid) => (pid in seen ? seen[pid] : null);
  assert.deepEqual(liveRuns(root, { probe }).map((r) => r.task).sort(), ['T-A', 'T-B'], 'a pid ps cannot read is live; a reused pid is not');
  assert.match(admissionProblem({ task: 'T-A', root, probe }), /already has a live headless run/);
  assert.equal(admissionProblem({ task: 'T-F', root, probe }), null, 'a dead monitor whose pid was reused does not hold its task');
  assert.match(admissionProblem({ task: 'T-Z', root, ceiling: 2, probe }), /ceiling is 2/);
  assert.equal(admissionProblem({ task: 'T-Z', root, ceiling: 3, probe }), null);
});

test('two launchers racing for one task: the second waits for the lock, then sees the first run and is refused', (t) => {
  const root = folder(t);
  const first = admit({ task: 'T-A', root, env: { ORBIT_ADMISSION_BY: 'morse' } });
  assert.equal(first.checked, true);
  runAt(root, 'r-1', 'T-A');   // the first launch writes its run folder under the lock
  first.release();
  const probe = () => `node dispatch_headless.mjs monitor ${join(root, 'r-1')}`;
  assert.throws(() => admit({ task: 'T-A', root, env: { ORBIT_ADMISSION_BY: 'drain' }, probe }), /admission refused for drain: T-A already has a live headless run/);
  assert.equal(admit({ task: 'T-A', root, env: {} }).checked, false, "an operator's dispatch is not checked");
  assert.throws(() => admit({ task: 'T-Z', root, env: { ORBIT_ADMISSION_BY: 'morse', ORBIT_ADMISSION_CEILING: '0' } }), /above 0/);
});

test('an admission lock its holder left behind is taken over, never a permanent refusal', (t) => {
  const root = folder(t);
  mkdirSync(join(root, '.admission.lock'));
  writeFileSync(join(root, '.admission.lock', 'holder.json'), JSON.stringify({ pid: 999999, token: 'dead', at: Date.now() }));
  const a = admit({ task: 'T-A', root, env: { ORBIT_ADMISSION_BY: 'drain' } });
  a.release();
  assert.equal(existsSync(join(root, '.admission.lock')), false);
});

const grantFor = (dir, extra = {}) => transact(dir, (s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: '/p', limits: { workers: 2 }, ...extra }) }));
const rows = [
  { id: 'T-HUB', title: 'hub', status: 'TODO', depends_on: [] },
  { id: 'T-LEAF', title: 'leaf', status: 'TODO', depends_on: [] },
  { id: 'T-WAIT', title: 'waits', status: 'TODO', depends_on: ['T-HUB'] },
  { id: 'T-BLOCKED', title: 'blocked', status: 'BLOCKED', depends_on: [] },
  { id: 'T-EXCL', title: 'excluded', status: 'TODO', depends_on: [] },
  { id: 'T-OP', title: 'operator', status: 'TODO', depends_on: [], route: { class: 'product', detail: 'premise: x' }, stream: 'needs_operator' },
  { id: 'T-THIRD', title: 'third', status: 'TODO', depends_on: [] },
];
const statusOf = (id) => rows.find((r) => r.id === id)?.status ?? null;

test('the schedule: most unblocking first, within free slots; dependencies, exclusions and operator tasks held', (t) => {
  const dir = folder(t);
  grantFor(dir, { excluded: ['T-EXCL'] });
  const p = plan(load(dir).state, { rows, statusOf, score: (id) => (id === 'T-HUB' ? 3 : 0), live: [{ task: 'T-RUNNING' }] });
  assert.equal(p.slots, 1, 'a live run, whoever launched it, takes a slot');
  assert.deepEqual(p.launch.map((x) => x.id), ['T-HUB']);
  const held = Object.fromEntries(p.held.map((h) => [h.id, h.reason]));
  assert.match(held['T-WAIT'], /waits on T-HUB/);
  assert.match(held['T-EXCL'], /excluded/);
  assert.match(held['T-OP'], /operator's/);
  assert.equal(held['T-BLOCKED'], undefined, 'a blocked task is never a candidate');
  transact(dir, (s, emit) => emit('grant.revoked', { id: s.grant.id, reason: 'operator' }));
  assert.deepEqual(plan(load(dir).state, { rows, statusOf }).launch, [], 'a revoked grant launches nothing');
});

test('a launch records intent first, carries its predecessors in its note, and shares the admission', (t) => {
  const dir = folder(t);
  grantFor(dir);
  const calls = [];
  const spawn = (cmd, args, opts) => { calls.push({ args, env: opts.env }); return calls.length === 1 ? { status: 1, stdout: '', stderr: 'dispatch: admission refused for morse: T-A already has a live headless run (r-9)' } : { status: 0, stdout: 'run=r-2 pid=1 log=/x\n', stderr: '' }; };
  const grant = load(dir).state.grant;
  const refused = launchOne(dir, { main: '/p', task: 'T-A', provider: 'codex', grant, spawn });
  assert.equal(refused.ok, false);
  assert.match(refused.detail, /admission refused/);
  const ok = launchOne(dir, { main: '/p', task: 'T-A', provider: 'codex', grant, spawn });
  assert.equal(ok.run, 'r-2');
  assert.deepEqual([calls[1].env.ORBIT_ADMISSION_BY, calls[1].env.ORBIT_ADMISSION_CEILING], ['morse', '2']);
  const note = readFileSync(calls[1].args[calls[1].args.indexOf('--note') + 1], 'utf8');
  assert.match(note, /Earlier attempts/);
  assert.match(note, /refused: dispatch: admission refused/);
  const actions = Object.values(load(dir).state.actions).map((a) => [a.key, a.state]);
  assert.deepEqual(actions, [['launch:T-A:1', 'failed'], ['launch:T-A:2', 'applied']]);
});

test('the host launches one task per tick at coordinate only', async (t) => {
  /** `orbit dispatch --headless` at its process boundary: it writes the run folder, then names the run, or refuses. */
  const dispatcher = (root, { refuse = new Set() } = {}) => (cmd, args) => {
    const task = args[1];
    if (refuse.has(task)) return { status: 1, stdout: '', stderr: `dispatch: ${task} is not ready` };
    const id = `r-${task.toLowerCase()}`;
    runAt(root, id, task);
    return { status: 0, stdout: `run=${id} pid=4242 log=${join(root, id)}\n`, stderr: '' };
  };
  const host = (extra = {}) => {
    const dir = folder(t), root = folder(t);
    if (extra.grant !== false) grantFor(dir, { excluded: ['T-EXCL'] });
    if (extra.withoutLaunch) transact(dir, (s, emit) => emit('grant.set', { grant: { ...s.grant, revision: 2, allowed: s.grant.allowed.filter((a) => a !== 'launch') } }));
    const { generation } = startHost(dir);
    const inputs = { rows, all: rows, statusOf, score: (id) => (id === 'T-HUB' ? 3 : 0), ready: () => ({ ready: true, reasons: [] }), dispatchRoot: root };
    // ps can read no pid here, so every run folder without exit.json is live, as the admission counts it.
    const launch = () => launchNext(dir, { main: '/p', inputs, provider: 'codex', spawn: dispatcher(root, extra), probe: () => undefined });
    const once = (stage) => tick(dir, { generation, project: '/p', stage, dispatchRoot: root, launch });
    const launched = () => Object.values(load(dir).state.launches).sort((a, b) => a.at.localeCompare(b.at)).map((l) => [l.task, l.outcome]);
    return { dir, root, inputs, once, launched };
  };

  const h = host();
  for (const stage of ['observe', 'answer']) {
    const r = await h.once(stage);
    assert.deepEqual([r.handled, h.launched()], [[], []], `the ${stage} stage launches nothing`);
  }
  const order = plan(load(h.dir).state, { ...h.inputs, live: [] }).launch.map((x) => x.id);
  const first = await h.once('coordinate');
  assert.deepEqual(first.handled, [{ id: order[0], outcome: 'launched', reason: 'r-t-hub' }], "the first of `orbit morse schedule --check`'s order, through launchOne");
  assert.deepEqual(h.launched(), [['T-HUB', 'launched']], 'one launch per tick, though the grant has two slots');
  await h.once('coordinate');
  assert.deepEqual(h.launched(), [['T-HUB', 'launched'], ['T-LEAF', 'launched']]);
  const full = await h.once('coordinate');
  assert.deepEqual([full.handled, h.launched().length], [[], 2], 'two live runs fill the ceiling of 2: nothing more launches');
  assert.deepEqual(Object.values(load(h.dir).state.actions).map((a) => [a.key, a.state]), [['launch:T-HUB:1', 'applied'], ['launch:T-LEAF:1', 'applied']]);

  for (const [why, extra] of [['no grant', { grant: false }], ['a grant without launch', { withoutLaunch: true }]]) {
    const n = host(extra);
    const r = await n.once('coordinate');
    assert.deepEqual([r.handled, n.launched()], [[], []], `${why}: nothing launches`);
  }

  const refused = host({ refuse: new Set(['T-HUB']) });
  const r = await refused.once('coordinate');
  assert.deepEqual([r.handled[0].outcome, r.handled[0].reason], ['launch-refused', 'dispatch: T-HUB is not ready'], 'a refused dispatch is reported, not taken for a launch');
  const next = await refused.once('coordinate');
  assert.deepEqual(next.handled.map((x) => x.id), ['T-LEAF'], 'a refused task is held for a while, not retried every tick');
  assert.deepEqual(refused.launched(), [['T-HUB', 'refused'], ['T-LEAF', 'launched']]);
});

function readyDoc(p, title) {
  const task = create(p.b, { title, points: 1 });
  const fm = parseTask(readFileSync(join(p.main, task.file), 'utf8')).fm;
  const check = { command: 'true', expected_exit: 0 };
  writeFileSync(join(p.main, task.file), `---\n${stringifyYaml({ ...fm, kind: 'docs', acceptance_criteria: [{ id: 'AC1', covers: 'docs-accurate', text: 'docs', check }, { id: 'AC2', covers: 'suite-green', text: 'suite', check }] }, { lineWidth: 0 }).trimEnd()}\n---\n\nDocs.\n`);
  return task.id;
}

test('the host launches with the saved provider', async (t) => {
  const p = project(t);
  const dir = join(p.main, '.orbit', 'morse');
  setupMorse(p.main, { dir, provider: 'codex' });
  // `orbit` on PATH is the dispatch's stand-in: it writes the run folder, as the dispatch does under the admission lock.
  const bin = join(p.base, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'orbit'), `#!/bin/sh
printf '%s\\n' "$@" > "${p.base}/dispatch-args"
mkdir -p "${p.main}/.orbit/dispatch/r-$2"
printf '{"id":"r-%s","task":"%s","pid":1}' "$2" "$2" > "${p.main}/.orbit/dispatch/r-$2/run.json"
echo "run=r-$2 pid=1 log=x"
`);
  chmodSync(join(bin, 'orbit'), 0o755);
  const env = { ...p.env, PATH: `${bin}:${p.env.PATH}` };
  const lines = [];
  const run = (args) => morseMain(args, env, { cwd: p.main, tty: true, write: (x) => lines.push(x) });
  for (const [provider, args] of [['codex', []], ['claude', ['--provider', 'claude']]]) {
    const id = readyDoc(p, `Write the ${provider} importer docs`);
    assert.equal(await run(['run', '--once', '--stage', 'coordinate', '--json', ...args]), 0);
    assert.deepEqual(JSON.parse(lines.at(-1)).handled, [{ id, outcome: 'launched', reason: `r-${id}` }]);
    assert.deepEqual(readFileSync(join(p.base, 'dispatch-args'), 'utf8').split('\n').slice(0, 5),
      ['dispatch', id, '--headless', '--provider', provider]);
    assert.ok(Object.values(load(dir).state.launches).some(l => l.task === id && l.run === `r-${id}` && l.outcome === 'launched'));
  }
});

test('orbit morse run reports an unreadable backlog', async (t) => {
  const p = project(t);
  setupMorse(p.main, { dir: join(p.main, '.orbit', 'morse') });
  const cfgFile = join(p.main, '.orbit', 'config.json');
  rmSync(join(p.main, 'backlog'), { recursive: true });
  writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(readFileSync(cfgFile, 'utf8')), backlog: undefined }));
  let out = '';
  assert.equal(await morseMain(['run', '--once', '--stage', 'coordinate', '--json'], p.env, { cwd: p.main, tty: true, write: s => { out += s; } }), 0, 'the host carries on');
  const broken = JSON.parse(out).handled;
  assert.deepEqual(broken.map((h) => h.outcome), ['launch-error']);
  assert.match(broken[0].reason, /no backlog/);
});
