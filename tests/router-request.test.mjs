// T-MW1A1X09E9D6: `orbit router request`, the production route input (lib/router/request.mjs, ops/router.mjs). A real
// backlog in a scratch repository and a temporary HOME; only the process list and the harness are stand-ins. AC1: the
// file holds the live facts and names what it could not read. AC2: the file through `orbit plan route` into a shadow
// launch, which records the recommendation and runs the fixed configuration unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plainData } from '../lib/durable-plan.mjs';
import { readPlan } from '../lib/durable-plan-store.mjs';
import { stageHistory } from '../lib/router/assignments.mjs';
import { handoutReasons } from '../lib/router/eligibility.mjs';
import { routeInput } from '../lib/router/request.mjs';
import { create } from '../ops/backlog_cli.mjs';
import { childRouteInput } from '../lib/router/children.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { actor } from './helpers/durable-plan-fixture.mjs';
import { FABLE, OPUS, codes, qual } from './helpers/router-fixture.mjs';
import { INCUMBENT, fixture } from './helpers/router-request-fixture.mjs';
import { childSpec, practicalFixture } from './helpers/practical-router.mjs';
import { dispatchPreviewInput } from '../ops/router.mjs';
import { offlineSmallTask } from '../lib/router/characterization.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NO_ZSH = spawnExited('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here';
const LEDGER_ROW = { kind: 'feature', harness: OPUS.harness, model: OPUS.model, outcome: 'accepted', first_pass: true, ci_attempts: 1, refusals: 0 };

const readers = (over = {}) => ({
  row: (id) => ({ id, status: 'TODO', owner: 'agent', depends_on: [], title: 'never carried' }), holds: () => [], ledger: () => [],
  store: () => [], availability: () => ({ state: 'available', as_of: 1 }), ...over,
});
const build = (over = {}, read = {}) => routeInput({ taskId: 'T-A', role: 'implement', now: 1, read: readers(read), ...over });
const refuse = (what) => () => { throw new Error(what); };

test('child metadata obeys durable text bounds', async t => {
  for (const [name, spec, version, field] of [
    ['reference tab', childSpec({ requirements_ref: 'ref\tbad' }), 'fixture', /request\.requirements_ref/],
    ['long build', childSpec(), 'v'.repeat(4200), /builds\.claude/],
    ['build control', childSpec(), 'fixture\tbad', /builds\.claude/],
  ]) {
    for (const surface of ['producer', 'CLI']) await t.test(`${name}: ${surface}`, t => {
      const f = practicalFixture(t), before = readFileSync(f.parent, 'utf8');
      if (surface === 'producer') {
        assert.throws(() => childRouteInput(f.parent, spec, { env: f.env,
          probe: () => ({ status: 0, stdout: version + '\n' }) }), field);
      } else {
        writeFileSync(join(f.env.HOME, 'bin/claude'), `#!/usr/bin/env node\nconsole.log(${JSON.stringify(version)});\n`);
        const contract = join(f.root, 'child.json'), output = join(f.root, 'route.json');
        writeFileSync(contract, JSON.stringify(spec), { mode: 0o600 });
        const r = spawnExited(join(ROOT, 'bin/orbit'), ['router', 'request', 'T-CHILD', '--role', spec.role,
          '--boundary', 'child', '--input', contract, '--out', output], { cwd: f.root, env: f.env, encoding: 'utf8', timeout: 15_000 });
        assert.equal(r.status, 2, r.stderr);
        assert.match(r.stderr, field);
        assert.equal(r.stdout, '');
        assert.ok(!existsSync(output));
      }
      assert.equal(readFileSync(f.parent, 'utf8'), before);
    });
  }
  await t.test('valid reference and build are unchanged', t => {
    const f = practicalFixture(t), reference = ' reference:é/😀\nnext ', version = 'v'.repeat(4094) + '😀';
    const input = childRouteInput(f.parent, childSpec({ requirements_ref: reference }), { env: f.env,
      probe: () => ({ status: 0, stdout: version + '\n' }) });
    assert.equal(input.request.requirements_ref, reference);
    assert.equal(input.ctx.builds.claude, version);
    assert.equal(input.sources.builds.build, version);
    assert.doesNotThrow(() => plainData(input));
  });
});

test('route metadata is validated before assembly', async t => {
  for (const [field, options, row] of [
    ['request.task.id', { taskId: 'i'.repeat(4200) }],
    ['request.role', { role: 'bad\trole' }],
    ['request.caller.session', { session: 's'.repeat(4200) }],
    ['request.requires.tools[0]', { requires: { tools: ['bad\ttool'] } }],
    ['request.requires.permissions[0]', { requires: { permissions: ['p'.repeat(4200)] } }],
    ...['id', 'status', 'owner', 'kind'].map(k => [`request.task.${k}`, {}, { [k]: 'x'.repeat(4200) }]),
    ['request.task.depends_on[0]', {}, { depends_on: ['bad\tdependency'] }],
  ]) await t.test(field, () => {
    let readContext = false;
    assert.throws(() => build(options, {
      row: id => ({ id, status: 'TODO', owner: 'agent', depends_on: [], ...row }),
      holds: () => { readContext = true; return []; },
    }), e => e.message.includes(field));
    assert.equal(readContext, false, 'invalid identity must be refused before gathering context');
  });
  await t.test('dependency row status', () => {
    assert.throws(() => build({}, { row: id => id === 'T-A'
      ? { id, status: 'TODO', depends_on: ['T-B'] } : { id, status: 'bad\tstatus' } }),
    /ctx\.rows\["T-B"\]\.status/);
  });
  for (const [field, dispatch] of [
    ['reason', { reason: 'r'.repeat(4200) }],
    ['refs.acceptance_ref', { refs: { acceptance_ref: 'ref\tbad' } }],
    ['writer.session_id', { writer: { ...actor, session_id: 's'.repeat(4200) } }],
    ['fallbacks[0].reference', { fallbacks: [{ reference: 'ref\tbad' }] }],
  ]) await t.test(`CLI dispatch ${field}`, t => {
    const f = fixture(t), dispatchFile = join(f.base, 'dispatch.json'), marker = join(f.base, 'reader-called');
    const shim = join(f.main, 'bin/backlog');
    writeFileSync(shim, readFileSync(shim, 'utf8').replace('#!/bin/sh\n', `#!/bin/sh\ntouch ${JSON.stringify(marker)}\n`));
    writeFileSync(dispatchFile, JSON.stringify(dispatch), { mode: 0o600 });
    const r = f.request('--dispatch', dispatchFile);
    assert.equal(r.status, 2, r.stderr);
    assert.ok(r.stderr.includes(field), r.stderr);
    assert.equal(r.stdout, '');
    assert.ok(!existsSync(f.out));
    assert.ok(!existsSync(marker), 'invalid dispatch metadata must be refused before reading task/context');
  });
  await t.test('CLI task owner', t => {
    const f = fixture(t), task = join(f.main, 'backlog', `${f.id.toLowerCase()}.md`);
    writeFileSync(task, readFileSync(task, 'utf8').replace('owner: agent', `owner: ${'o'.repeat(4200)}`));
    const r = f.request();
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /request\.task\.owner/);
    assert.equal(r.stdout, '');
    assert.ok(!existsSync(f.out));
  });
  await t.test('valid authority metadata is unchanged', t => {
    const identity = ' identity:é/😀\nnext ', task = { id: 'T-A', status: identity, owner: identity, kind: identity, depends_on: ['T-B'] };
    const input = build({ session: identity, role: identity, requires: { tools: [identity], permissions: [identity] } },
      { row: id => id === 'T-A' ? task : { id, status: identity } });
    assert.deepEqual(input.request.task, task);
    assert.equal(input.ctx.rows['T-B'].status, identity);
    assert.equal(input.request.caller.session, identity);
    assert.equal(input.request.role, identity);
    assert.deepEqual(input.request.requires, { tools: [identity], permissions: [identity] });
    assert.doesNotThrow(() => plainData(input));
    const f = fixture(t), dispatchFile = join(f.base, 'dispatch.json');
    const dispatch = { writer: actor, reason: 'r'.repeat(4094) + '😀', refs: { acceptance_ref: identity, policy_ref: identity },
      fallbacks: [{ reference: identity }] };
    writeFileSync(dispatchFile, JSON.stringify(dispatch), { mode: 0o600 });
    const r = f.request('--dispatch', dispatchFile);
    assert.equal(r.status, 0, r.stderr);
    const output = f.read();
    for (const key of Object.keys(dispatch)) assert.deepEqual(output[key], dispatch[key]);
    assert.doesNotThrow(() => plainData(output));
  });
});

// ── The assembler over hand-built readers ──

test('a reader that throws names its source as unknown, with why, and leaves that fact out of ctx', () => {
  const { ctx, sources, unknown } = build({}, { ledger: refuse('ledger broke'), store: (name) => { if (name === 'qualifications') throw new Error('no store'); return []; } });
  assert.deepEqual(sources.ledger, { status: 'unknown', detail: 'ledger broke' });
  assert.deepEqual(sources.qualifications, { status: 'unknown', detail: 'no store' });
  assert.ok(unknown.includes('ledger') && unknown.includes('qualifications'));
  assert.ok(!Object.hasOwn(ctx, 'ledger') && !Object.hasOwn(ctx, 'qualifications'));
  assert.deepEqual(ctx.exceptions, [], 'a store read as empty is a fact, not an unknown');
  assert.equal(sources.exceptions.status, 'none-recorded');
});

test('an unread availability leaves that harness out, so eligibility reports it unknown rather than available', () => {
  // Mirror and Antigravity have no account window: the real reader throws for both (ops/router.mjs readAvailability).
  const { ctx, unknown } = build({}, { availability: (h) => { if (h === 'mirror' || h === 'antigravity') throw new Error('no window'); return { state: h === 'codex' ? 'exhausted' : 'available' }; } });
  assert.deepEqual(ctx.availability, { claude: 'available', codex: 'exhausted' });
  assert.ok(unknown.includes('availability:mirror') && unknown.includes('availability:antigravity'));
});

test('an undeclared characterization and no declared requirements are reported, and the declared ones are not', () => {
  assert.ok(build().unknown.includes('declared') && build().unknown.includes('requires'));
  const declared = { consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent' };
  const full = build({ declared, requires: { tools: ['shell'] } });
  assert.ok(!full.unknown.includes('declared') && !full.unknown.includes('requires'));
  assert.deepEqual(full.request.requires, { tools: ['shell'], permissions: [] });
});

test('task text never enters the request: only the fields the handout reads', () => {
  const { request, ctx } = build();
  assert.deepEqual(request.task, { id: 'T-A', status: 'TODO', owner: 'agent', depends_on: [] });
  assert.ok(!JSON.stringify(ctx.rows).includes('never carried'));
  assert.ok(!Object.hasOwn(ctx, 'predictor'));
});

test('holds that could not be read refuse the handout; a read empty list does not', () => {
  const task = { id: 'T-A', status: 'TODO', owner: 'agent' };
  assert.deepEqual(codes(handoutReasons({ task }, { holds: build({}, { holds: refuse('scan incomplete') }).ctx.holds })), ['holds-unknown']);
  assert.deepEqual(handoutReasons({ task }, { holds: build().ctx.holds }), []);
});

// ── The command as a child process ──

test('router request: a task summary over 4096 characters still yields a decision', async t => {
  for (const length of [4096, 5000]) await t.test(`${length} characters`, t => {
    const f = practicalFixture(t), id = 'T-FIXTURE00001';
    const row = { id, status: 'TODO', owner: 'agent', depends_on: [], kind: 'bugfix',
      summary: 's'.repeat(length), spec: { complexity: 'small', consequence: 'low', effects: { writes: ['fixture.mjs'] } },
      acceptance_criteria: [{ id: 'AC1', text: 'Pass acceptance', check: { command: 'node --test tests/fixture.test.mjs', expected_exit: 0 } }] };
    writeFileSync(join(f.root, 'bin/backlog'), `#!/usr/bin/env node\nconsole.log(JSON.stringify({ok:true,data:process.argv[2]==='show'?${JSON.stringify(row)}:[]}));\n`, { mode: 0o755 });
    const procs = join(f.root, 'procs.json'); writeFileSync(procs, '[]');
    Object.assign(f.env, { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(f.root, 'sessions'), OPS_CLAUDE_PROJECTS: join(f.root, 'projects') });
    const orbit = args => spawnExited(join(ROOT, 'bin/orbit'), args, { cwd: f.root, env: f.env, encoding: 'utf8', timeout: 30_000 });
    const plan = join(f.root, 'plan.json'), dispatch = join(f.root, 'dispatch.json'), input = join(f.root, 'input.json'), decision = join(f.root, 'decision.json');
    writeFileSync(plan, JSON.stringify({ writer: actor, reason: 'fixture plan', goal: { text: 'Route it', source: { kind: 'task', ref: id } },
      bindings: [{ kind: 'task', id }], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }] }));
    const created = orbit(['plan', 'create', '--input', plan, '--expected-revision', '0', '--json']);
    assert.equal(created.status, 0, created.stderr);
    writeFileSync(dispatch, JSON.stringify({ writer: actor, refs: { acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1' }, reason: 'dispatch the build' }));
    const asked = orbit(['router', 'request', id, '--role', 'implement', '--out', input, '--dispatch', dispatch, '--boundary', 'headless', '--tool', 'shell', '--permission', 'workspace-write']);
    assert.equal(asked.status, 0, asked.stderr);
    assert.equal(JSON.parse(readFileSync(input)).request.work.summary, 's'.repeat(4096));
    const routed = orbit(['plan', 'route', '--step', 'build', '--binding', `task:${id}`, '--input', input, '--out', decision, '--json']);
    assert.equal(routed.status, 0, routed.stderr + routed.stdout);
    const written = JSON.parse(readFileSync(decision));
    assert.equal(written.outcome, 'selected');
    assert.ok(written.choice.model);
  });
});

test('router request: a task shaped like BF-MWLPSYELY0DZ still yields a decision', t => {
  const f = practicalFixture(t), id = 'T-FIXTURE00001';
  const row = { id, status: 'TODO', owner: 'agent', depends_on: [], kind: 'bugfix',
    summary: 's'.repeat(4095) + '😀' + 's'.repeat(4190), spec: { complexity: 'small', consequence: 'low', effects: { writes: ['fixture.mjs'] } },
    acceptance_criteria: Array.from({ length: 9 }, (_, i) => ({ id: `AC${i + 1}`, text: 'a'.repeat(445) + '\t' + 'b'.repeat(395), check: { command: 'node --test tests/fixture.test.mjs', expected_exit: 0 } })) };
  writeFileSync(join(f.root, 'bin/backlog'), `#!/usr/bin/env node\nconsole.log(JSON.stringify({ok:true,data:process.argv[2]==='show'?${JSON.stringify(row)}:[]}));\n`, { mode: 0o755 });
  const procs = join(f.root, 'procs.json'); writeFileSync(procs, '[]');
  Object.assign(f.env, { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(f.root, 'sessions'), OPS_CLAUDE_PROJECTS: join(f.root, 'projects') });
  const orbit = args => spawnExited(join(ROOT, 'bin/orbit'), args, { cwd: f.root, env: f.env, encoding: 'utf8', timeout: 30_000 });
  const plan = join(f.root, 'plan.json'), dispatch = join(f.root, 'dispatch.json'), input = join(f.root, 'input.json'), decision = join(f.root, 'decision.json');
  writeFileSync(plan, JSON.stringify({ writer: actor, reason: 'fixture plan', goal: { text: 'Route it', source: { kind: 'task', ref: id } },
    bindings: [{ kind: 'task', id }], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }] }));
  const created = orbit(['plan', 'create', '--input', plan, '--expected-revision', '0', '--json']);
  assert.equal(created.status, 0, created.stderr);
  writeFileSync(dispatch, JSON.stringify({ writer: actor, refs: { acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1' }, reason: 'dispatch the build' }));
  const asked = orbit(['router', 'request', id, '--role', 'implement', '--out', input, '--dispatch', dispatch, '--boundary', 'headless', '--tool', 'shell', '--permission', 'workspace-write']);
  assert.equal(asked.status, 0, asked.stderr);
  assert.equal(JSON.parse(readFileSync(input)).request.work.summary, 's'.repeat(4095));
  const routed = orbit(['plan', 'route', '--step', 'build', '--binding', `task:${id}`, '--input', input, '--out', decision, '--json']);
  assert.equal(routed.status, 0, routed.stderr + routed.stdout);
  const written = JSON.parse(readFileSync(decision));
  assert.equal(written.outcome, 'selected');
  assert.ok(written.choice.model);
});

test('a refused route input string names its field', async t => {
  for (const [name, value, reason] of [
    ['control', 'a\tb', /control character/],
    ['length', 'a'.repeat(4097), /4096/],
    ['bidi', 'a\u202eb', /control character/],
    ['surrogate', '\ud800', /surrogate/],
  ]) await t.test(name, () => {
    assert.throws(() => plainData({ request: { work: { scope: { value: [value] } } } }), e => {
      assert.match(e.message, /request\.work\.scope\.value\[0\]/);
      assert.match(e.message, reason);
      return true;
    });
  });
});

test('router request bounds reader errors and cached ledger skip diagnostics', t => {
  const f = fixture(t), shim = join(f.main, 'bin/backlog'), real = readFileSync(shim, 'utf8');
  const error = 'bad\t\u202e' + 'e'.repeat(5000);
  writeFileSync(shim, real.replace('#!/bin/sh\n', `#!/bin/sh\n[ "$1" = ledger ] && { printf '%s' '${error}' >&2; exit 1; }\n`));
  const failed = f.request();
  assert.equal(failed.status, 0, failed.stderr);
  const first = f.read();
  assert.equal(first.sources.ledger.status, 'unknown');
  assert.ok(first.unknown.includes('ledger'));
  assert.ok(!Object.hasOwn(first.ctx, 'ledger'));
  assert.match(first.sources.ledger.detail, /bad  e/);
  assert.equal(first.sources.ledger.detail.length, 4096);
  assert.doesNotThrow(() => plainData(first));
  const head = spawnExited('git', ['rev-parse', 'HEAD'], { cwd: f.main, env: f.env, encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(f.stores, 'ledger-rows.json'), JSON.stringify({ v: 1, head, as_of: new Date().toISOString(), rows: [], source: 'launches',
    skipped: Array(100).fill({ run: 'run\t' + 'r'.repeat(300), why: 'bad\u0085' + 'w'.repeat(1020) + '😀' }) }));
  const cached = f.request('--ledger-cached');
  assert.equal(cached.status, 0, cached.stderr);
  const second = f.read();
  assert.doesNotThrow(() => plainData(second));
  assert.equal(second.sources.ledger.skipped.length, 32);
  assert.deepEqual(second.sources.ledger.skipped[0], { run: 'run ' + 'r'.repeat(252), why: 'bad ' + 'w'.repeat(1020) });
});

test('AC1: the command writes the input from the live sources and no plan', (t) => {
  const f = fixture(t);
  const r = f.request('--session', 'session-a', '--boundary', 'headless', '--declare', 'consequence=low', '--tool', 'shell', '--permission', 'write');
  assert.equal(r.status, 0, r.stderr);
  const { request, ctx, sources } = f.read();
  assert.deepEqual(request.task, { id: f.id, status: 'TODO', owner: 'agent', depends_on: [f.dep], tags: [], kind: request.task.kind, points: 2 });
  assert.deepEqual([request.boundary, request.caller, request.role, request.declared, request.requires],
    ['headless', { authorized: true, session: 'session-a' }, 'implement', { consequence: 'low' }, { tools: ['shell'], permissions: ['write'] }]);
  assert.equal(ctx.rows[f.dep].status, 'DONE');
  assert.deepEqual(ctx.holds, []);
  assert.ok(ctx.roster.some((m) => m.id === OPUS.model));
  assert.deepEqual(ctx.qualifications, [qual(OPUS)]);
  assert.deepEqual(ctx.incumbents, [INCUMBENT]);
  assert.equal(ctx.ledger.length, 1);
  assert.deepEqual(Object.fromEntries(Object.keys(LEDGER_ROW).map((k) => [k, ctx.ledger[0][k]])), { ...LEDGER_ROW, kind: ctx.ledger[0].kind });
  assert.equal(ctx.availability.claude, 'available');
  assert.ok(!Object.hasOwn(ctx.availability, 'codex'), 'no Codex reading in this HOME');
  assert.ok(Number.isFinite(ctx.now));
  assert.ok(!Object.hasOwn(ctx, 'predictor'));
  assert.equal(sources.task.status, 'read');
  assert.match(sources['availability:mirror'].detail, /no account window/);
  assert.deepEqual([f.decide().outcome, f.decide().stage], ['selected', 'eligibility']);
  assert.equal(f.orbit(['plan', 'show', '--json']).status, 4, 'nothing here writes a plan');
});

test('AC1: with several eligible and no predictor, the decision over the file keeps the incumbent', (t) => {
  const f = fixture(t, { qualifications: [qual(OPUS), qual(FABLE)] });
  f.store('exceptions', [{ id: 'exception-1', ...FABLE, roles: ['implement'], authorized_by: 'operator', reference: 'grant:1' }]);
  assert.equal(f.request().status, 0);
  const d = f.decide();
  assert.deepEqual([d.outcome, d.stage, d.choice.model, d.predictor.called], ['selected', 'choice', OPUS.model, false]);
  assert.deepEqual(codes(d.reasons), ['trusted-incumbent']);
});

test('AC1: an unreadable ledger and a missing qualification store are named as unknown, and nothing is eligible', (t) => {
  const f = fixture(t, { qualifications: null });
  const shim = join(f.main, 'bin', 'backlog'), real = readFileSync(shim, 'utf8');
  writeFileSync(shim, real.replace('#!/bin/sh\n', '#!/bin/sh\n[ "$1" = ledger ] && { echo "ledger store is corrupt" >&2; exit 1; }\n'));
  chmodSync(shim, 0o755);
  const r = f.request();
  assert.equal(r.status, 0, r.stderr);
  const { ctx, sources, unknown } = f.read();
  assert.match(sources.ledger.detail, /backlog ledger --json: exit 1: ledger store is corrupt/);
  assert.match(sources.qualifications.detail, /no store at \.orbit\/router\/qualifications\.json: nothing recorded yet by orbit router grant qualification/);
  assert.ok(unknown.includes('ledger') && unknown.includes('qualifications'));
  assert.ok(!Object.hasOwn(ctx, 'ledger') && !Object.hasOwn(ctx, 'qualifications'), 'unknown is left out, never an empty default');
  assert.match(r.stdout, /router: unknown: ledger: /);
  assert.match(r.stdout, /router: unknown: qualifications: /);
  const d = f.decide();
  assert.deepEqual([d.outcome, d.stage], ['refused', 'eligibility']);
  assert.ok(d.excluded.filter((x) => x.config.model === OPUS.model).flatMap((x) => codes(x.reasons)).includes('unqualified-role'));
});

test('AC1: a store that does not parse is unknown; an empty one has no records yet', (t) => {
  const f = fixture(t);
  f.store('exceptions', '{not json');
  f.store('approvedBounds', { not: 'a list' });
  f.store('qualifications', []);
  assert.equal(f.request().status, 0);
  const { ctx, sources } = f.read();
  assert.equal(sources.exceptions.status, 'unknown');
  assert.match(sources.approvedBounds.detail, /expected a list of strings/);
  assert.deepEqual([sources.qualifications.status, ctx.qualifications], ['none-recorded', []]);
});

test('AC2: a store holding a malformed record is unknown, named by its record and field, never read as empty', (t) => {
  const f = fixture(t);
  const { expires_at: _gone, ...noExpiry } = qual(OPUS);
  f.store('qualifications', [qual(FABLE), noExpiry]);
  f.store('incumbents', [{ ...INCUMBENT, by: 'someone' }]);
  f.store('exceptions', [{ id: 'exception-1', ...FABLE, roles: [], authorized_by: 'operator', reference: 'grant:1' }]);
  f.store('approvedBounds', ['claude', 7]);
  f.store('fallbacks', [{ id: 'fallback-1', ...OPUS, effort: null, roles: ['implement'], consequence: 'medium', valid_until: '2099-01-01', authority: 'operator:ref' }]);
  f.store('boundaryQualifications', [{ id: 'boundary-1', harness: 'claude', mechanism: 'native', build: '2.1.309', status: 'qualified', reference: 'trust me' }]);
  const r = f.request();
  assert.equal(r.status, 0, r.stderr);
  const { ctx, sources, unknown } = f.read();
  for (const [name, detail] of [
    ['qualifications', /qualifications\.json: record 2: expires_at is missing or malformed/],
    ['incumbents', /incumbents\.json: record 1: by is not a field/],
    ['exceptions', /exceptions\.json: record 1: roles is missing or malformed/],
    ['approvedBounds', /approved-bounds\.json: record 2: not a harness name/],
    ['fallbacks', /fallbacks\.json: record 1: consequence is missing or malformed/],
    ['boundaryQualifications', /boundary-qualifications\.json: record 1: reference is missing or malformed/],
  ]) {
    assert.equal(sources[name].status, 'unknown', name);
    assert.match(sources[name].detail, detail);
    assert.ok(unknown.includes(name) && !Object.hasOwn(ctx, name), name);
    assert.match(r.stdout, new RegExp(`router: unknown: ${name}: `));
  }
  assert.ok(codes(f.decide().excluded.find((x) => x.config.model === OPUS.model).reasons).includes('unqualified-role'));
});

test('AC2: a store naming one record twice is unknown', (t) => {
  const f = fixture(t, { qualifications: [qual(OPUS), qual(OPUS)] });
  assert.equal(f.request().status, 0);
  assert.match(f.read().sources.qualifications.detail, /is recorded twice/);
});

test('AC1: an unknown task is reported and refused at the handout, not defaulted', (t) => {
  const f = fixture(t);
  const r = f.orbit(['router', 'request', 'T-NOSUCHTASK00', '--role', 'implement', '--out', f.out]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(f.read().sources.task.detail, /no task T-NOSUCHTASK00/);
  assert.deepEqual(f.read().request.task, { id: 'T-NOSUCHTASK00' });
  assert.deepEqual(codes(f.decide().reasons).slice(0, 2), ['task-not-open', 'task-owner']);
});

test('a launcher that holds the worktree itself is named as the launcher, not as competing work', (t) => {
  const f = fixture(t), wt = join(f.base, 'wt');
  f.git('-C', f.main, 'worktree', 'add', '-q', '-b', `feat/${f.id.toLowerCase()}-route-me`, wt);
  // bin/orbit execs the Router, so the test process is its parent.
  const agent = process.pid + 1, other = process.pid + 2;
  const procs = [
    { pid: agent, ppid: 1, args: 'claude', cwd: f.main },
    { pid: process.pid, ppid: agent, args: 'sh', cwd: wt },
  ];
  const reasons = () => {
    writeFileSync(f.env.OPS_PROCS, JSON.stringify(procs));
    const r = f.request();
    assert.equal(r.status, 0, r.stderr);
    return f.decide().reasons;
  };
  const launcher = { code: 'agent-launcher', detail: `an agent session cannot launch this: claude:${agent} is the session asking, not competing work; hand the operator the list` };
  assert.deepEqual(reasons(), [launcher]);
  procs.push({ pid: other, ppid: 1, args: 'claude', cwd: wt });
  assert.deepEqual(reasons(), [launcher, { code: 'competing-work', detail: `${f.id} is held by claude:${other}` }]);
});

// T-MX7N8ATRB01X: a PM session's own dispatch (ops/agents.zsh _task_headless names the launcher `pm`) reaches the Router
// with the PM session above it, holding the worktree through the request it runs there. The reported inputs: automatic
// routing, pm.allowDispatch in the main checkout, ORBIT_ADMISSION_BY=pm from ORBIT_SESSION_ROLE=pm, cwd the task's worktree.
test('T-MX7N8ATRB01X: a PM session\'s admitted dispatch is not refused as agent-launcher; every other agent launcher still is', async (t) => {
  const f = fixture(t), wt = join(f.base, 'wt'), agent = process.pid + 1, other = process.pid + 2;
  f.git('-C', f.main, 'worktree', 'add', '-q', '-b', `feat/${f.id.toLowerCase()}-route-me`, wt);
  // pm null: the config has no pm block at all.
  const configure = (dir, pm) => {
    const { pm: _dropped, ...rest } = f.config;
    writeFileSync(join(dir, '.orbit', 'config.json'), `${JSON.stringify({ ...rest, router: { mode: 'automatic' }, ...(pm === null ? {} : { pm }) }, null, 2)}\n`);
  };
  // bin/orbit execs the Router, so the test process is its parent: the agent above it is the session asking.
  const asking = [{ pid: agent, ppid: 1, args: 'claude', cwd: f.main }, { pid: process.pid, ppid: agent, args: 'sh', cwd: wt }];
  const PM = { ORBIT_SESSION_ROLE: 'pm', ORBIT_ADMISSION_BY: 'pm' };
  const ask = ({ env = {}, main = { allowDispatch: true }, worktree = main, procs = asking } = {}) => {
    configure(f.main, main); configure(wt, worktree);
    writeFileSync(f.env.OPS_PROCS, JSON.stringify(procs));
    rmSync(f.out, { force: true });
    const r = f.orbit(['router', 'request', f.id, '--role', 'implement', '--out', f.out, '--boundary', 'headless'], { cwd: wt, env });
    assert.equal(r.status, 0, r.stderr);
    return { holds: f.read().ctx.holds, mode: f.read().sources.mode.mode, decision: f.decide() };
  };
  const hold = { task: f.id, holder: `claude:${agent}`, launcher: true };
  const refusal = { code: 'agent-launcher', detail: `an agent session cannot launch this: claude:${agent} is the session asking, not competing work; hand the operator the list` };

  await t.test('the PM session\'s launch is admitted, as an operator\'s is', () => {
    const operator = ask({ procs: [] }).decision;
    assert.deepEqual(operator.reasons.filter(r => ['agent-launcher', 'competing-work'].includes(r.code)), []);
    const pm = ask({ env: PM });
    assert.equal(pm.mode, 'automatic');
    assert.deepEqual(pm.decision.reasons, operator.reasons);
    assert.deepEqual(pm.holds, [{ ...hold, admitted: 'pm' }], 'the hold stays on the record, named as admitted');
    assert.deepEqual([pm.decision.outcome, pm.decision.stage], [operator.outcome, operator.stage]);
    assert.notEqual(pm.decision.stage, 'handout');
  });

  await t.test('the admission waives only the asking session\'s hold: another agent on the worktree is still competing work', () => {
    const { holds, decision } = ask({ env: PM, procs: [...asking, { pid: other, ppid: 1, args: 'claude', cwd: wt }] });
    assert.deepEqual(holds, [{ ...hold, admitted: 'pm' }, { task: f.id, holder: `claude:${other}` }]);
    assert.deepEqual(decision.reasons, [{ code: 'competing-work', detail: `${f.id} is held by claude:${other}` }]);
  });

  for (const [name, options] of [
    ['an ordinary agent session', {}],
    ['a session that names the launcher pm without being a PM session', { env: { ORBIT_ADMISSION_BY: 'pm' } }],
    ['a PM session whose launch is not admitted as pm', { env: { ORBIT_SESSION_ROLE: 'pm' } }],
    ['a PM session above a drain\'s dispatch where the main checkout grants only pm.allowDispatch', { env: { ORBIT_SESSION_ROLE: 'pm', ORBIT_ADMISSION_BY: 'drain' } }],
    ['a PM session above another launcher\'s dispatch', { env: { ORBIT_SESSION_ROLE: 'pm', ORBIT_ADMISSION_BY: 'morse' }, main: { allowDispatch: true, allowDrain: true } }],
    ['a PM session\'s own dispatch where the main checkout grants only pm.allowDrain', { env: PM, main: { allowDrain: true } }],
    ['a PM session where the main checkout grants nothing', { env: PM, main: null }],
    ['a PM session where the main checkout says no', { env: PM, main: { allowDispatch: false } }],
    ['a PM session where only the worktree\'s config grants it', { env: PM, main: null, worktree: { allowDispatch: true } }],
  ]) await t.test(`still refused as agent-launcher: ${name}`, () => {
    const { holds, decision } = ask(options);
    assert.deepEqual(holds, [hold]);
    assert.deepEqual(decision.reasons, [refusal]);
    assert.deepEqual([decision.outcome, decision.stage], ['refused', 'handout']);
  });

  await t.test('a malformed grant in the main checkout refuses the request and writes no route input', () => {
    configure(f.main, { allowDispatch: 'true' }); configure(wt, { allowDispatch: true });
    writeFileSync(f.env.OPS_PROCS, JSON.stringify(asking));
    rmSync(f.out, { force: true });
    const r = f.orbit(['router', 'request', f.id, '--role', 'implement', '--out', f.out, '--boundary', 'headless'], { cwd: wt, env: PM });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /pm\.allowDispatch: true or false/);
    assert.ok(!existsSync(f.out), 'nothing for a launch to read as admitted');
  });
});

test('T-MX7N8ATRB01X: the handout waives a launcher hold only when it is marked admitted by pm', () => {
  const request = { task: { id: 'T-A', status: 'TODO', owner: 'agent', depends_on: [] }, caller: { authorized: true, session: null } };
  const reasons = (hold) => codes(handoutReasons(request, { holds: [{ task: 'T-A', holder: 'claude:42', ...hold }] }));
  assert.deepEqual(reasons({ launcher: true, admitted: 'pm' }), []);
  assert.deepEqual(reasons({ launcher: true }), ['agent-launcher']);
  for (const admitted of ['backlog', 'morse', 'operator', true, '', null]) assert.deepEqual(reasons({ launcher: true, admitted }), ['agent-launcher'], JSON.stringify(admitted));
  assert.deepEqual(reasons({ admitted: 'pm' }), ['competing-work'], 'an admission mark on a hold that is not the launcher\'s waives nothing');
});

// T-MX86M83MBNRA: a drain a PM session started (docs/DRAIN.md, "Started by a PM session") runs in the PM session's
// shell and launches each unit with `orbit dispatch <id> --headless` and ORBIT_ADMISSION_BY=drain on top of its own
// environment, so ORBIT_SESSION_ROLE=pm is still set and the PM session is an agent ancestor of the Router request that
// runs in the task's worktree. The reported inputs: automatic routing, pm.allowDrain in the main checkout,
// ORBIT_ADMISSION_BY=drain from ORBIT_SESSION_ROLE=pm, cwd the task's worktree.
test('T-MX86M83MBNRA: a PM-started drain\'s dispatch is admitted under pm.allowDrain; every other agent launcher still is refused', async (t) => {
  const f = fixture(t), wt = join(f.base, 'wt'), agent = process.pid + 1, other = process.pid + 2;
  f.git('-C', f.main, 'worktree', 'add', '-q', '-b', `feat/${f.id.toLowerCase()}-route-me`, wt);
  const configure = (dir, pm) => {
    const { pm: _dropped, ...rest } = f.config;
    writeFileSync(join(dir, '.orbit', 'config.json'), `${JSON.stringify({ ...rest, router: { mode: 'automatic' }, ...(pm === null ? {} : { pm }) }, null, 2)}\n`);
  };
  // bin/orbit execs the Router, so the test process is its parent: the PM session is the agent above it.
  const asking = [{ pid: agent, ppid: 1, args: 'claude', cwd: f.main }, { pid: process.pid, ppid: agent, args: 'sh', cwd: wt }];
  const DRAIN = { ORBIT_SESSION_ROLE: 'pm', ORBIT_ADMISSION_BY: 'drain', ORBIT_DRAIN_ID: 'en-test' };
  const ask = ({ env = {}, main = { allowDrain: true }, worktree = main, procs = asking } = {}) => {
    configure(f.main, main); configure(wt, worktree);
    writeFileSync(f.env.OPS_PROCS, JSON.stringify(procs));
    rmSync(f.out, { force: true });
    const r = f.orbit(['router', 'request', f.id, '--role', 'implement', '--out', f.out, '--boundary', 'headless'], { cwd: wt, env });
    assert.equal(r.status, 0, r.stderr);
    return { holds: f.read().ctx.holds, mode: f.read().sources.mode.mode, decision: f.decide() };
  };
  const hold = { task: f.id, holder: `claude:${agent}`, launcher: true };
  const refusal = { code: 'agent-launcher', detail: `an agent session cannot launch this: claude:${agent} is the session asking, not competing work; hand the operator the list` };

  await t.test('the drain\'s launch is admitted, as an operator-started drain\'s is', () => {
    const operator = ask({ procs: [] }).decision;
    assert.deepEqual(operator.reasons.filter(r => ['agent-launcher', 'competing-work'].includes(r.code)), []);
    const drain = ask({ env: DRAIN });
    assert.equal(drain.mode, 'automatic');
    assert.deepEqual(drain.holds, [{ ...hold, admitted: 'drain' }], 'the hold stays on the record, named as admitted');
    assert.deepEqual(drain.decision.reasons, operator.reasons);
    assert.deepEqual([drain.decision.outcome, drain.decision.stage], [operator.outcome, operator.stage]);
    assert.notEqual(drain.decision.stage, 'handout');
  });

  await t.test('the admission waives only the asking session\'s hold: another agent on the worktree is still competing work', () => {
    const { holds, decision } = ask({ env: DRAIN, procs: [...asking, { pid: other, ppid: 1, args: 'claude', cwd: wt }] });
    assert.deepEqual(holds, [{ ...hold, admitted: 'drain' }, { task: f.id, holder: `claude:${other}` }]);
    assert.deepEqual(decision.reasons, [{ code: 'competing-work', detail: `${f.id} is held by claude:${other}` }]);
  });

  for (const [name, options] of [
    ['a drain where the main checkout grants nothing', { env: DRAIN, main: null }],
    ['a drain where the main checkout says no', { env: DRAIN, main: { allowDrain: false } }],
    ['a drain where the main checkout grants only pm.allowDispatch', { env: DRAIN, main: { allowDispatch: true } }],
    ['a drain where only the worktree\'s config grants it', { env: DRAIN, main: null, worktree: { allowDrain: true } }],
    ['a drain started from an agent session that is not a PM session', { env: { ORBIT_ADMISSION_BY: 'drain' } }],
    ['a drain started from a session of another role', { env: { ...DRAIN, ORBIT_SESSION_ROLE: 'scoping' } }],
  ]) await t.test(`still refused as agent-launcher: ${name}`, () => {
    const { holds, decision } = ask(options);
    assert.deepEqual(holds, [hold]);
    assert.deepEqual(decision.reasons, [refusal]);
    assert.deepEqual([decision.outcome, decision.stage], ['refused', 'handout']);
  });

  await t.test('a malformed pm.allowDrain in the main checkout refuses the request and writes no route input', () => {
    configure(f.main, { allowDrain: 'true' }); configure(wt, { allowDrain: true });
    writeFileSync(f.env.OPS_PROCS, JSON.stringify(asking));
    rmSync(f.out, { force: true });
    const r = f.orbit(['router', 'request', f.id, '--role', 'implement', '--out', f.out, '--boundary', 'headless'], { cwd: wt, env: DRAIN });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /pm\.allowDrain: true or false/);
    assert.ok(!existsSync(f.out), 'nothing for a launch to read as admitted');
  });
});

test('T-MX86M83MBNRA: the handout waives a launcher hold marked admitted by drain, as by pm', () => {
  const request = { task: { id: 'T-A', status: 'TODO', owner: 'agent', depends_on: [] }, caller: { authorized: true, session: null } };
  const reasons = (hold) => codes(handoutReasons(request, { holds: [{ task: 'T-A', holder: 'claude:42', ...hold }] }));
  assert.deepEqual(reasons({ launcher: true, admitted: 'drain' }), []);
  assert.deepEqual(reasons({ admitted: 'drain' }), ['competing-work'], 'an admission mark on a hold that is not the launcher\'s waives nothing');
});

test('AC1: a live agent on the task\'s worktree is competing work unless it is the caller; an unreadable scan refuses', (t) => {
  const f = fixture(t);
  const wt = join(f.base, 'wt');
  f.git('-C', f.main, 'worktree', 'add', '-q', '-b', `feat/${f.id.toLowerCase()}-route-me`, wt);
  mkdirSync(f.env.OPS_CLAUDE_SESSIONS, { recursive: true });
  writeFileSync(join(f.env.OPS_CLAUDE_SESSIONS, '4242.json'), JSON.stringify({ sessionId: 'other-session', status: 'busy' }));
  writeFileSync(f.env.OPS_PROCS, JSON.stringify([{ pid: 4242, ppid: 1, args: 'claude', cwd: wt, started: 1, files: [] }]));
  assert.equal(f.request().status, 0);
  assert.deepEqual(f.read().ctx.holds, [{ task: f.id, holder: 'other-session' }]);
  assert.ok(codes(f.decide().reasons).includes('competing-work'));
  assert.equal(f.request('--session', 'other-session').status, 0);
  assert.notEqual(f.decide().stage, 'handout');

  writeFileSync(f.env.OPS_PROCS, '{not json');
  assert.equal(f.request().status, 0);
  assert.equal(f.read().ctx.holds, null);
  assert.equal(f.read().sources.holds.status, 'unknown');
  assert.deepEqual(codes(f.decide().reasons), ['holds-unknown']);
});

test('AC1: a full account window reads exhausted, never eligible', (t) => {
  const f = fixture(t);
  f.windows(100);
  assert.equal(f.request().status, 0);
  assert.equal(f.read().ctx.availability.claude, 'exhausted');
  const d = f.decide();
  assert.equal(d.outcome, 'refused');
  assert.ok(d.excluded.filter((x) => x.config.model === OPUS.model).flatMap((x) => codes(x.reasons)).includes('unavailable'));
});

test('a usage or input error exits 2 and writes nothing', (t) => {
  const f = fixture(t);
  for (const args of [
    ['router', 'request', f.id, '--out', f.out],
    ['router', 'request', f.id, '--role', 'implement'],
    ['router', 'request', f.id, '--role', 'implement', '--out', f.out, '--boundary', 'child'],
    ['router', 'request', f.id, '--role', 'implement', '--out', f.out, '--declare', 'consequence=enormous'],
    ['router', 'request', f.id, '--role', 'implement', '--out', f.out, '--unknown', 'x'],
    ['router', 'nothing'],
  ]) {
    assert.equal(f.orbit(args).status, 2, args.join(' '));
    assert.ok(!existsSync(f.out), args.join(' '));
  }
  const extra = join(f.base, 'dispatch.json');
  writeFileSync(extra, JSON.stringify({ writer: actor, ctx: {} }));
  const r = f.request('--dispatch', extra);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /ctx is not one of writer, refs, fallbacks, reason/);
  assert.ok(!existsSync(f.out));
});

test('router request: a missing --dispatch file exits 2, names the file and writes nothing', (t) => {
  const f = fixture(t), missing = join(f.main, 'dispatch.json');
  const r = f.request('--dispatch', 'dispatch.json');
  assert.equal(r.status, 2, r.stderr);
  assert.ok(r.stderr.includes('--dispatch: missing file dispatch.json'), r.stderr);
  assert.doesNotMatch(r.stderr, /untrusted plan path/);
  assert.equal(r.stdout, '');
  assert.ok(!existsSync(f.out));
  assert.ok(!existsSync(missing));
});

test('router request: an untrusted --dispatch file exits 2 and writes nothing', async (t) => {
  for (const kind of ['symlink', 'dangling symlink', 'group-writable', 'world-writable']) await t.test(kind, (t) => {
    const f = fixture(t), dispatch = join(f.main, 'dispatch.json');
    if (kind.includes('symlink')) {
      const target = join(f.main, 'target.json');
      if (kind === 'symlink') writeFileSync(target, '{}', { mode: 0o600 });
      symlinkSync(target, dispatch);
    } else {
      writeFileSync(dispatch, '{}');
      chmodSync(dispatch, kind === 'group-writable' ? 0o620 : 0o602);
    }
    const r = f.request('--dispatch', dispatch);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /untrusted|symlink .*refused/);
    assert.doesNotMatch(r.stderr, /missing file/);
    assert.equal(r.stdout, '');
    assert.ok(!existsSync(f.out));
  });
});

for (const kind of ['missing', 'symlink', 'dangling symlink', 'group-writable', 'world-writable']) {
  test(`router request --boundary child: ${kind} --input contract fails without output or state mutation`, t => {
    const f = practicalFixture(t), input = 'child-contract.json', file = join(f.root, input), output = join(f.root, 'route.json');
    if (kind.includes('symlink')) {
      const target = join(f.root, 'target.json');
      if (kind === 'symlink') writeFileSync(target, JSON.stringify(childSpec()), { mode: 0o600 });
      symlinkSync(target, file);
    } else if (kind !== 'missing') {
      writeFileSync(file, JSON.stringify(childSpec()));
      chmodSync(file, kind === 'group-writable' ? 0o620 : 0o602);
    }
    const before = readFileSync(f.parent, 'utf8'), paths = readdirSync(f.root, { recursive: true }).sort();
    const result = spawnExited(join(ROOT, 'bin/orbit'), ['router', 'request', 'T-CHILD', '--role', 'extract',
      '--boundary', 'child', '--input', input, '--out', output], { cwd: f.root, env: f.env, encoding: 'utf8', timeout: 15_000 });
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
    assert.ok(!existsSync(output));
    assert.equal(readFileSync(f.parent, 'utf8'), before);
    assert.deepEqual(readdirSync(f.root, { recursive: true }).sort(), paths);
    if (kind === 'missing') {
      assert.ok(result.stderr.includes(`--input: missing file ${file}`), result.stderr);
      assert.doesNotMatch(result.stderr, /untrusted plan path/);
    } else {
      assert.match(result.stderr, /untrusted|symlink .*refused/);
      assert.doesNotMatch(result.stderr, /missing file/);
    }
  });
}

test('a file over the bound orbit plan route reads under exits 2 and writes nothing', (t) => {
  const f = fixture(t);
  const big = join(f.base, 'big.json'), shim = join(f.main, 'bin', 'backlog');
  writeFileSync(big, JSON.stringify({ ok: true, data: Array.from({ length: 1500 }, (_, i) => ({ ...LEDGER_ROW, cycle_minutes: i, cycle_source: 'x'.repeat(200) })) }));
  writeFileSync(shim, readFileSync(shim, 'utf8').replace('#!/bin/sh\n', `#!/bin/sh\n[ "$1" = ledger ] && { cat ${JSON.stringify(big)}; exit 0; }\n`));
  const r = f.request();
  assert.equal(r.status, 2);
  assert.match(r.stderr, /exceeds/);
  assert.ok(!existsSync(f.out));
});

test('a usage error from either family, or no family, names both', (t) => {
  const f = fixture(t);
  for (const args of [[], ['nothing'], ['request'], ['request', f.id, '--unknown', 'x'], ['gate'], ['gate', 'nothing'], ['gate', 'record', 'G1', 'pass', '--nope', 'x'], ['grant'], ['grant', 'nothing'], ['grant', 'incumbent', '--nope', 'x'], ['grant', 'withdraw', 'nothing', 'x', '--reference', 'why']]) {
    const r = f.orbit(['router', ...args]);
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stderr, /usage: orbit router request /, args.join(' '));
    assert.match(r.stderr, /orbit router gate record /, args.join(' '));
    assert.match(r.stderr, /orbit router gate show /, args.join(' '));
    assert.match(r.stderr, /orbit router grant qualification /, args.join(' '));
  }
});

// ── AC2: the chain through the real CLIs into a shadow launch ──

test('AC2: request, then plan route, then a shadow launch records the recommendation and runs fixed unchanged', { skip: NO_ZSH }, (t) => {
  const f = fixture(t);
  const config = join(f.main, '.orbit', 'config.json');
  writeFileSync(config, JSON.stringify({ ...JSON.parse(readFileSync(config, 'utf8')), router: { mode: 'shadow' } }));
  const plan = join(f.base, 'plan.json'), dispatch = join(f.base, 'dispatch.json'), decision = join(f.base, 'decision.json');
  const binding = { kind: 'task', id: f.id };
  writeFileSync(plan, JSON.stringify({ writer: actor, reason: 'fixture plan', goal: { text: 'Route it', source: { kind: 'task', ref: f.id } }, bindings: [binding], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }] }));
  const created = f.orbit(['plan', 'create', '--input', plan, '--expected-revision', '0', '--json']);
  assert.equal(created.status, 0, created.stderr);

  writeFileSync(dispatch, JSON.stringify({ writer: actor, refs: { acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1' }, reason: 'dispatch the build' }));
  const asked = f.request('--dispatch', dispatch);
  assert.equal(asked.status, 0, asked.stderr);
  const routed = f.orbit(['plan', 'route', '--step', 'build', '--binding', `task:${f.id}`, '--input', f.out, '--out', decision, '--json']);
  assert.equal(routed.status, 0, routed.stderr + routed.stdout);
  const written = JSON.parse(readFileSync(decision, 'utf8'));
  assert.deepEqual([written.outcome, written.choice.model], ['selected', OPUS.model]);
  assert.deepEqual(written.sources.mode, { status: 'read', mode: 'shadow', source: 'main' });

  // The stand-in harness records the arguments it was given.
  const bin = join(f.base, 'bin'), call = join(f.base, 'call.json');
  mkdirSync(bin);
  writeFileSync(join(bin, 'claude'), `#!/usr/bin/env node\nrequire('fs').writeFileSync(${JSON.stringify(call)}, JSON.stringify(process.argv.slice(2)));\n`);
  chmodSync(join(bin, 'claude'), 0o755);
  const stubs = ['_agent_guard', '_agent_reserve', '_agent_term', '_agent_tab_record', '_agent_tint', '_agent_retitle', '_tab_watch', '_agent_ops_hint', '_yolo_flags'].map((s) => `${s}() { return 0; }`).join('\n');
  const body = `source ${JSON.stringify(join(ROOT, 'ops', 'agents.zsh'))}\n${stubs}\n_agent_launch claude ${JSON.stringify(f.main)} hello`;
  const launched = spawnExited('zsh', ['-f', '-c', body], { cwd: f.main, encoding: 'utf8', timeout: 30_000,
    env: { ...f.env, ORBIT_HOME: resolve(ROOT), PATH: `${bin}${delimiter}${process.env.PATH}`, TMPDIR: f.base, ORBIT_ROUTER_DECISION: decision, ORBIT_NO_SESSION_NAME: '1' } }); // path-allow: zsh, git and node run the wrapper with a stand-in harness
  assert.equal(launched.status, 0, launched.stderr);
  assert.deepEqual(JSON.parse(readFileSync(call, 'utf8')), ['hello'], 'the fixed configuration, unchanged');
  const lines = readFileSync(join(f.main, '.orbit', 'router', 'launches.jsonl'), 'utf8').trim().split('\n');
  assert.equal(lines.length, 1);
  const row = JSON.parse(lines[0]);
  assert.deepEqual([row.shadow.recommended.harness, row.shadow.recommended.model, row.shadow.disagrees, row.receipt, row.fixed],
    [OPUS.harness, OPUS.model, null, 'unknown', { harness: 'claude', model: null, effort: null }]);
});

// Dispatch requests use the shared cache and report the main ceiling and local lower-mode source.
test('AC3: sources.mode names main, a lower worktree, and main when a worktree tries to raise', t => {
  const f = fixture(t), configFile = join(f.main, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  writeFileSync(configFile, JSON.stringify({ ...config, router: { mode: 'automatic' } }));
  assert.equal(f.request().status, 0);
  assert.deepEqual(f.read().sources.mode, { status: 'read', mode: 'automatic', source: 'main' });
  const wt = join(f.base, 'trial');
  f.git('-C', f.main, 'worktree', 'add', '-q', '-b', 'trial', wt);
  mkdirSync(join(wt, '.orbit'), { recursive: true });
  writeFileSync(join(wt, '.orbit/config.json'), JSON.stringify({ ...config, router: { mode: 'shadow' } }));
  const args = ['router', 'request', f.id, '--role', 'implement', '--out', f.out];
  assert.equal(f.orbit(args, { cwd: wt }).status, 0);
  assert.deepEqual(f.read().sources.mode, { status: 'read', mode: 'shadow', source: 'worktree:trial' });
  writeFileSync(configFile, JSON.stringify({ ...config, router: { mode: 'fixed' } }));
  const raised = f.orbit(args, { cwd: wt });
  assert.equal(raised.status, 0, raised.stderr);
  assert.match(raised.stderr, /mode-raise-refused.*shadow.*fixed/);
  assert.deepEqual(f.read().sources.mode, { status: 'read', mode: 'fixed', source: 'main' });
  rmSync(join(wt, '.orbit/config.json'));
  assert.equal(f.orbit(args, { cwd: wt }).status, 0);
  assert.deepEqual(f.read().sources.mode, { status: 'read', mode: 'fixed', source: 'main' });
});

test('cached request reads ledger rows without walking history and limits the roster to its harness', t => {
  const f = fixture(t), shim = join(f.main, 'bin/backlog');
  writeFileSync(shim, readFileSync(shim, 'utf8').replace('#!/bin/sh\n', '#!/bin/sh\n[ "$1" = ledger ] && { echo "must not walk history" >&2; exit 1; }\n'));
  const head = f.git('-C', f.main, 'rev-parse', 'HEAD');
  writeFileSync(join(f.stores, 'ledger-rows.json'), JSON.stringify({ v: 1, head, as_of: new Date().toISOString(), rows: [{ id: f.dep, ...LEDGER_ROW }] }));
  const r = f.request('--ledger-cached', '--harness', 'claude');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(f.read().ctx.ledger, [LEDGER_ROW]);
  assert.equal(f.read().sources.ledger.source, 'ledger-rows.json');
  assert.ok(f.read().ctx.roster.length > 0 && f.read().ctx.roster.every(m => m.harness === 'claude'));
  assert.equal(f.request('--harness', 'unrecognized').status, 2);
});

test('missing cached ledger starts a refresh and reports input pending without writing an input', async t => {
  const f = fixture(t);
  const r = f.request('--ledger-cached');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /input pending/);
  assert.ok(!existsSync(f.out));
  assert.ok(existsSync(join(f.stores, 'ledger-request.json')), 'refresh was scheduled');
  // Wait for the fixture-owned worker before removing its project and HOME.
  for (let i = 0; i < 200 && !existsSync(join(f.stores, 'ledger-rows.json')); i++) await new Promise(r => setTimeout(r, 50));
  assert.ok(existsSync(join(f.stores, 'ledger-rows.json')));
});

test('WONTFIX closure parity: Router request retains tags and distinguishes terminal, open and missing dependencies', () => {
  for (const tags of [[], ['initiative-closure']]) for (const status of ['DONE', 'WONTFIX', 'TODO', null]) {
    const input = build({}, { row: id => id === 'T-A'
      ? { id, status: 'TODO', owner: 'agent', kind: 'docs', tags, depends_on: ['T-B'] }
      : status === null ? null : { id, status } });
    assert.deepEqual(input.request.task.tags, tags);
    const reasons = handoutReasons(input.request, input.ctx);
    assert.deepEqual(codes(reasons), status === null ? ['dependency-unknown']
      : status === 'DONE' || (tags.length && status === 'WONTFIX') ? [] : ['dependency-unmet']);
    if (status) assert.equal(input.ctx.rows['T-B'].status, status);
  }
});

// BF-MX5MS4ZKCZTA: a CI retry in the task's own worktree, after its first attempt proposed the closure there. The task
// row and its dependency rows are main's; the worktree answers only for a task main does not have.
function linkedWorktree(t, { mainStatus = 'TODO', branchStatus = 'DONE' } = {}) {
  const f = fixture(t), file = (root, id) => join(root, 'backlog', `${id.toLowerCase()}.md`);
  const setStatus = (root, id, status) => writeFileSync(file(root, id), readFileSync(file(root, id), 'utf8').replace(/^status: \S+$/m, `status: ${status}`));
  f.git('-C', f.main, 'add', '-A');
  f.git('-C', f.main, 'commit', '-q', '-m', 'tasks');
  const wt = join(f.base, 'wt');
  f.git('-C', f.main, 'worktree', 'add', '-q', '-b', `feat/${f.id.toLowerCase()}-route-me`, wt);
  setStatus(wt, f.id, branchStatus);
  writeFileSync(file(wt, f.id), `${readFileSync(file(wt, f.id), 'utf8')}\nEvidence: the first attempt's proposed closure.\n`);
  f.git('-C', wt, 'commit', '-q', '-am', 'proposed closure');
  setStatus(f.main, f.id, mainStatus);
  const request = (id = f.id) => {
    const r = f.orbit(['router', 'request', id, '--role', 'implement', '--out', f.out], { cwd: wt });
    assert.equal(r.status, 0, r.stderr);
    return f.read();
  };
  return { ...f, wt, file, setStatus, request };
}

test('BF-MX5MS4ZKCZTA (a): a worktree\'s proposed closure is not the task\'s status: main\'s TODO is, and the retry is not refused', t => {
  const f = linkedWorktree(t);
  const input = f.request();
  assert.deepEqual(f.decide().reasons.filter(r => r.code === 'task-not-open'), []);
  assert.equal(input.sources.task.status, 'read');
  assert.equal(input.request.task.status, 'TODO');
});

test('BF-MX5MS4ZKCZTA (b): a task closed on main is refused task-not-open, even from a worktree that still reads TODO', t => {
  for (const [mainStatus, branchStatus] of [['DONE', 'DONE'], ['DONE', 'TODO'], ['WONTFIX', 'TODO'], ['BLOCKED', 'TODO']]) {
    const f = linkedWorktree(t, { mainStatus, branchStatus });
    assert.equal(f.request().request.task.status, mainStatus);
    assert.deepEqual(codes(f.decide().reasons).filter(c => c === 'task-not-open'), ['task-not-open'], `${mainStatus} on main, ${branchStatus} on the branch`);
  }
});

test('BF-MX5MS4ZKCZTA (b): dependency rows are main\'s too', t => {
  const f = linkedWorktree(t);
  f.setStatus(f.wt, f.dep, 'TODO');   // a branch cut before the dependency closed on main
  assert.equal(f.request().ctx.rows[f.dep].status, 'DONE');
  assert.ok(!codes(f.decide().reasons).includes('dependency-unmet'), JSON.stringify(f.decide().reasons));
  f.setStatus(f.wt, f.dep, 'DONE');
  f.setStatus(f.main, f.dep, 'TODO');  // reopened on main
  assert.equal(f.request().ctx.rows[f.dep].status, 'TODO');
  assert.ok(codes(f.decide().reasons).includes('dependency-unmet'));
});

test('BF-MX5MS4ZKCZTA (c): a branch-only task main does not have is read from the worktree', t => {
  const f = linkedWorktree(t);
  const draft = create({ root: f.wt, dir: join(f.wt, 'backlog'), rel: 'backlog', cli: 'bin/backlog' }, { title: 'Branch-only draft', points: 1 }).id;
  assert.ok(!existsSync(f.file(f.main, draft)));
  const input = f.request(draft);
  assert.equal(input.sources.task.status, 'read', input.sources.task.detail);
  assert.equal(input.request.task.id, draft);
  assert.equal(input.request.task.status, 'TODO');
  assert.ok(!codes(f.decide().reasons).includes('task-not-open'));
});

test('BF-MX5MS4ZKCZTA: a main checkout whose backlog CLI cannot run is unknown, never answered by the worktree', t => {
  const f = linkedWorktree(t, { mainStatus: 'DONE', branchStatus: 'TODO' });
  chmodSync(join(f.main, 'bin', 'backlog'), 0o644);
  const input = f.request();
  assert.equal(input.sources.task.status, 'unknown');
  assert.match(input.sources.task.detail, /EACCES/);
  assert.deepEqual(input.request.task, { id: f.id });
  assert.ok(codes(f.decide().reasons).includes('task-not-open'));
});

// BF-MX88YPWDYZNB: `orbit dispatch <id> --headless --provider codex` asks for `--harness codex`. The request recorded no
// operator lock, so `orbit plan route` revalidated a stage recorded on another harness against codex alone and held it
// (automatic-refused, binding-invalid, no-authorized-fallback) instead of revising it onto codex.
function pinnedProject(t, spec = {}) {
  const f = practicalFixture(t), id = 'T-FIXTURE00001';
  const row = { id, status: 'TODO', owner: 'agent', depends_on: [], kind: 'bugfix', summary: 'Pin the provider',
    spec: { complexity: 'small', consequence: 'low', effects: { writes: ['fixture.mjs'] }, ...spec },
    acceptance_criteria: [{ id: 'AC1', text: 'Pass acceptance', check: { command: 'node --test tests/fixture.test.mjs', expected_exit: 0 } }] };
  writeFileSync(join(f.root, 'bin/backlog'), `#!/usr/bin/env node\nconsole.log(JSON.stringify({ok:true,data:process.argv[2]==='show'?${JSON.stringify(row)}:[]}));\n`, { mode: 0o755 });
  const procs = join(f.root, 'procs.json'); writeFileSync(procs, '[]');
  Object.assign(f.env, { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(f.root, 'sessions'), OPS_CLAUDE_PROJECTS: join(f.root, 'projects') });
  const orbit = args => spawnExited(join(ROOT, 'bin/orbit'), args, { cwd: f.root, env: f.env, encoding: 'utf8', timeout: 30_000 });
  const input = join(f.root, 'input.json'), dispatch = join(f.root, 'dispatch.json'), decision = join(f.root, 'decision.json');
  const ask = (...extra) => {
    const r = orbit(['router', 'request', id, '--role', 'implement', '--out', input, '--boundary', 'headless', '--tool', 'shell', '--permission', 'workspace-write', ...extra]);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(readFileSync(input, 'utf8'));
  };
  const route = () => {
    const r = orbit(['plan', 'route', '--step', 'build', '--binding', `task:${id}`, '--input', input, '--out', decision, '--json']);
    return { status: r.status, result: JSON.parse(r.stdout || '{}'), stderr: r.stderr };
  };
  return { f, id, row, orbit, ask, route, dispatch };
}

test('BF-MX88YPWDYZNB: --harness records the operator harness lock and narrows candidates before the work is characterized', t => {
  const p = pinnedProject(t);
  const codex = p.ask('--harness', 'codex');
  assert.deepEqual(codex.request.locks, [{ by: 'operator', harness: 'codex' }]);
  assert.ok(codex.ctx.roster.length && codex.ctx.roster.every(m => m.harness === 'codex'));
  assert.ok(codex.ctx.candidates.length && codex.ctx.candidates.every(m => m.harness === 'codex'));
  assert.deepEqual(codex.sources.roster, { status: 'read', count: codex.ctx.roster.length, harness: 'codex' });
  // The work's eligible classes are those the pinned harness can serve: Mirror's one profile serves none of this task's.
  const all = p.ask();
  assert.ok(!Object.hasOwn(all.request, 'locks'), 'no --harness, no lock');
  assert.ok(all.request.work.eligible_classes.length > 0);
  assert.deepEqual(p.ask('--harness', 'mirror').request.work.eligible_classes, []);
  assert.deepEqual(codex.request.work.eligible_classes, all.request.work.eligible_classes, 'codex serves every class this task can take');

  // A running BATCH snapshot keeps its own lock: --harness adds no operator lock beside it.
  writeFileSync(p.dispatch, JSON.stringify({ writer: actor, snapshot: { provider: 'codex', model: 'gpt-6.1-sol' } }));
  const snapshot = p.ask('--harness', 'codex', '--dispatch', p.dispatch, '--session', 'run-1');
  assert.ok(!Object.hasOwn(snapshot.request, 'locks'));
  assert.equal(snapshot.request.plan.snapshot.provider, 'codex');
});

test('BF-MX88YPWDYZNB: a stage recorded on claude revises onto codex under --harness codex instead of holding binding-invalid', t => {
  const p = pinnedProject(t);
  writeFileSync(join(p.f.root, 'plan.json'), JSON.stringify({ writer: actor, reason: 'fixture plan', goal: { text: 'Route it', source: { kind: 'task', ref: p.id } },
    bindings: [{ kind: 'task', id: p.id }], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }] }));
  const created = p.orbit(['plan', 'create', '--input', join(p.f.root, 'plan.json'), '--expected-revision', '0', '--json']);
  assert.equal(created.status, 0, created.stderr);
  writeFileSync(p.dispatch, JSON.stringify({ writer: actor, refs: { acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1' }, reason: 'dispatch the build' }));
  p.ask('--harness', 'claude', '--dispatch', p.dispatch);
  const first = p.route();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(JSON.parse(readFileSync(join(p.f.root, 'decision.json'), 'utf8')).choice.harness, 'claude');

  p.ask('--harness', 'codex', '--dispatch', p.dispatch);
  const switched = p.route();
  assert.equal(switched.status, 0, `${switched.stderr}${JSON.stringify(switched.result)}`);
  assert.deepEqual([switched.result.outcome, switched.result.operation], ['selected', 'revise']);
  assert.ok(!codes(switched.result.reasons).includes('binding-invalid'));
  assert.equal(JSON.parse(readFileSync(join(p.f.root, 'decision.json'), 'utf8')).choice.harness, 'codex');
  const history = stageHistory(readPlan({ cwd: p.f.root, home: p.f.env.HOME }).plan, 'build', { kind: 'task', id: p.id });
  assert.deepEqual(history.map(a => [a.requested.provider, a.mode, a.operator_lock, a.provenance.kind]),
    [['claude', 'override', true, 'operator'], ['codex', 'override', true, 'operator']]);

  // The next dispatch pinned to codex reuses the codex assignment.
  p.ask('--harness', 'codex', '--dispatch', p.dispatch);
  const again = p.route();
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual([again.result.outcome, again.result.operation], ['reused', 'revalidate']);
  assert.equal(stageHistory(readPlan({ cwd: p.f.root, home: p.f.env.HOME }).plan, 'build', { kind: 'task', id: p.id }).length, 2, 'reuse writes nothing');
});

// BF-MX9SL95AZ4AG: in Wave 8 a headless dispatch of a small-fix task (offlineSmallTask) had its request forced to
// workspace-write and its work.sandbox set, so dispatch_headless dropped the yolo flag and ran Codex under
// --sandbox workspace-write. That sandbox keeps the linked worktree's .git/worktrees/<name> read-only, so the worker's
// own git commit failed (index.lock EPERM; docs/research/bounded-codex-worker.md) and the task was stranded. Until the
// host lands a bounded worker's work, the request keeps the permission the launcher asked for.
test('BF-MX9SL95AZ4AG: a headless offlineSmallTask request does not force workspace-write while the worker lands its own work', t => {
  const p = pinnedProject(t, { capabilities: { required: ['node-tests'] } });
  assert.equal(offlineSmallTask(p.row), true, 'the fixture row is the small-fix contract the bounded launch matched');
  for (const permission of ['unrestricted-write', 'workspace-write']) {
    const input = dispatchPreviewInput(p.id, { cwd: p.f.root, env: p.f.env, permission });
    assert.equal(input.sources.task.status, 'read', JSON.stringify(input.sources.task));
    assert.deepEqual(input.request.requires.permissions, [permission], `${permission}: the launcher's permission is kept`);
    assert.equal(input.request.work.sandbox, undefined, `${permission}: no sandbox for dispatch_headless to impose`);
    assert.ok(input.ctx.candidates.some(c => c.harness !== 'codex'), `${permission}: candidates are not narrowed to Codex`);
  }
});
