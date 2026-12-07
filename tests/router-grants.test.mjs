// EN-MW2S37ACPR36: `orbit router grant`, the operator's records (lib/router/grants.mjs, ops/router.mjs). The command runs
// as a child process over a scratch project and temporary HOME, then `orbit router request` over what it wrote. T05, T24,
// T45 and T48. AC1: each kind writes its store and the Router reads it, inside the record's scope. AC2: each refusal
// writes nothing. AC3: a grant without trial evidence stays labelled through the decision, inspection and plan record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { activationPreview, writeActivation, readActivation } from '../lib/router/activation.mjs';
import { PROFILES, POLICY_VERSION, profileConfig } from '../lib/router/profiles.mjs';
import { prepareGoogleSubHome } from '../lib/router/provider-home.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { makeProject } from './helpers/project.mjs';
import { main as routerCommand } from '../ops/router.mjs';
import { appendGateRecord, gateRecord } from '../lib/router/gates.mjs';
import { boundaryCheck, characterize, eligibility } from '../lib/router/eligibility.mjs';
import { driftCheck } from '../lib/router/drift.mjs';
import { launchGuard, tupleHash, validFallback } from '../lib/router/fallback.mjs';
import { BOUNDARY_EVIDENCE, KINDS, bugbashException, grantHistory, recordProblems, recordGrant, readStore, grantView, withdrawGrant } from '../lib/router/grants.mjs';
import { inspect, isException } from '../lib/router/modes.mjs';
import { bugbashContext, completeAttempt } from '../lib/router/attempts.mjs';
import { beginRouted, recoveryRoute } from '../ops/dispatch_headless.mjs';
import { ladderProject } from './helpers/bugbash-ladder.mjs';
import { STORES } from '../lib/router/request.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { actor } from './helpers/durable-plan-fixture.mjs';
import { FABLE, LOW, OPUS, SOL, codes } from './helpers/router-fixture.mjs';
import { fixture } from './helpers/router-request-fixture.mjs';

const FUTURE = '2099-01-01', PAST = '2020-01-01', EXPIRES = '2099-01-01T00:00:00.000Z';
const V2 = BOUNDARY_EVIDENCE[0];
const ALL_LOW = Object.entries(LOW).flatMap(([field, value]) => ['--declare', `${field}=${value}`]);
const ON = ['--tool', 'shell', '--permission', 'write'];
const config = ({ harness, model }) => ['--harness', harness, '--model', model];
const empty = (t) => fixture(t, { qualifications: null, incumbents: null });

const grant = (f, ...args) => f.orbit(['router', 'grant', ...args]);
function granted(f, ...args) {
  const r = grant(f, ...args);
  assert.equal(r.status, 0, r.stderr);
  return r;
}
const qualificationFlags = (c, over = {}) => {
  const flags = { role: 'implement', consequence: 'high', tool: 'shell', permission: 'write', authority: 'evidence', reference: 'trial:one', expires: FUTURE, ...over };
  return [...config(c), ...Object.entries(flags).flatMap(([k, v]) => [`--${k}`, v])];
};
const qualify = (f, c, over) => granted(f, 'qualification', ...qualificationFlags(c, over));
const WEEK = () => new Date(Date.now() + 7 * 86_400_000).toISOString();
const bugbashFlags = (over = {}) => ['--initiative', over.initiative ?? 'EN-BUGBASHINIT1', '--max-attempts', over.max ?? '3', ...(over.ladder ?? ['sonnet-high', 'opus-high', 'astra-high']).flatMap((p) => ['--ladder', p]),
  '--reference', over.reference ?? 'seedling 2026-12-05', '--expires', over.expires ?? WEEK()];
const incumbent = (f, c) => granted(f, 'incumbent', ...config(c), '--reference', 'runs:today');
const except = (f, c, role = 'implement') => granted(f, 'exception', ...config(c), '--role', role, '--reference', 'amendment:3');
const stored = (f, name) => JSON.parse(readFileSync(join(f.stores, STORES[name].file), 'utf8'));
const historyLines = (f) => readFileSync(grantHistory(f.main), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const asked = (f, ...extra) => {
  const r = f.request(...extra);
  assert.equal(r.status, 0, r.stderr);
  return f.read();
};
const excludedFor = (d, c) => codes(d.excluded.find((x) => x.config.model === c.model && x.config.effort === null).reasons);
/** Nothing of the Router's folder exists: the refusal left no store, history or folder. */
const nothingWritten = (f, why) => assert.equal(existsSync(f.stores), false, why);

test('stored authority metadata obeys durable text bounds', async t => {
  const f = empty(t);
  const values = { ...OPUS, role: ['implement'], consequence: 'low', tool: ['shell'], permission: ['write'],
    authority: 'evidence', reference: 'trial:' + 'r'.repeat(4088) + '😀', expires: FUTURE };
  const valid = recordGrant(f.main, 'qualification', values);
  assert.equal(valid.reference, values.reference);
  assert.deepEqual(readStore(f.main, 'qualifications'), [valid]);
  const file = join(f.stores, STORES.qualifications.file);
  const original = readFileSync(file, 'utf8'), history = readFileSync(grantHistory(f.main), 'utf8');
  for (const [name, value] of [['tab', 'ref\tbad'], ['oversized', 'r'.repeat(4200)], ['control', 'ref\x85bad'], ['bidi', 'ref\u202ebad'], ['surrogate', 'ref\ud800']]) {
    await t.test(name, () => {
      for (const field of ['reference', 'id']) {
        const record = { ...valid, [field]: value };
        assert.ok(recordProblems('qualifications', record).some(p => p.includes(field)), field);
        writeFileSync(file, JSON.stringify([record]));
        assert.throws(() => readStore(f.main, 'qualifications'), new RegExp(field));
        const row = grantView(f.main).kinds.find(k => k.kind === 'qualification');
        assert.equal(row.status, 'unknown');
        assert.deepEqual(row.records, []);
        assert.match(row.detail, new RegExp(field));
        assert.throws(() => recordGrant(f.main, 'qualification', values), new RegExp(field));
        assert.equal(readFileSync(file, 'utf8'), JSON.stringify([record]));
        assert.equal(readFileSync(grantHistory(f.main), 'utf8'), history);
        writeFileSync(file, original);
      }
      assert.throws(() => recordGrant(f.main, 'qualification', { ...values, reference: value }), /reference/);
      assert.throws(() => recordGrant(f.main, 'bound', { ...OPUS, reference: value }), /reference/);
      assert.throws(() => withdrawGrant(f.main, 'qualification', valid.id, { reference: value }), /reference/);
      assert.equal(readFileSync(file, 'utf8'), original);
      assert.equal(readFileSync(grantHistory(f.main), 'utf8'), history);
      assert.equal(existsSync(join(f.stores, STORES.approvedBounds.file)), false);
    });
  }
  const exact = { ...valid, id: '  qualification:😀  ', reference: '  trial:😀\nline two  ' };
  writeFileSync(file, JSON.stringify([exact]));
  assert.deepEqual(readStore(f.main, 'qualifications'), [exact]);
  assert.equal(recordGrant(f.main, 'qualification', { ...values, reference: exact.reference }).reference, exact.reference);
});

// ── AC1: each kind writes its store, and the Router reads it inside the record's scope ──

test('qualification: the record lands privately in the main checkout and request reports the source as read', (t) => {
  const f = empty(t);
  assert.match(asked(f).sources.qualifications.detail, /no store at .*orbit router grant qualification/);
  const r = qualify(f, OPUS, { 'policy-version': 'p1', reference: 'trial:one' });
  assert.match(r.stdout, /router: granted qualification qualification-1, authority evidence/);
  assert.deepEqual(stored(f, 'qualifications'), [{
    id: 'qualification-1', ...OPUS, effort: null, roles: ['implement'], consequence: 'high', tools: ['shell'], permissions: ['write'], policy_version: 'p1',
    authority: 'evidence', reference: 'trial:one', expires_at: EXPIRES,
  }]);
  assert.equal(statSync(join(f.stores, 'qualifications.json')).mode & 0o777, 0o600);
  assert.equal(statSync(grantHistory(f.main)).mode & 0o777, 0o600);
  assert.equal(statSync(f.stores).mode & 0o777, 0o700);
  const status = spawnExited('git', ['-C', f.main, 'status', '--porcelain', '--untracked-files=all'], { encoding: 'utf8', env: f.env });
  assert.equal(status.status, 0, status.stderr);
  assert.doesNotMatch(status.stdout, /\.orbit\/router/, 'the store never shows up in Git status');
  const input = asked(f);
  assert.deepEqual(input.sources.qualifications, { status: 'read', count: 1 });
  assert.deepEqual(input.ctx.qualifications, stored(f, 'qualifications'));
});

test('T05: a granted configuration is eligible only inside its roles, consequence, tools and permissions', (t) => {
  const f = empty(t);
  incumbent(f, OPUS);
  qualify(f, OPUS, { consequence: 'low' });
  asked(f, ...ALL_LOW, ...ON);
  assert.deepEqual([f.decide().outcome, f.decide().choice.model, f.decide().qualification.id], ['selected', OPUS.model, 'qualification-1']);

  const exclusion = (...extra) => { asked(f, ...extra); return excludedFor(f.decide(), OPUS); };
  assert.deepEqual(exclusion(...ON), ['consequence-not-covered'], 'undeclared work needs high coverage');
  assert.deepEqual(exclusion(...ALL_LOW, '--tool', 'web', '--permission', 'write'), ['tool-missing']);
  assert.deepEqual(exclusion(...ALL_LOW, '--tool', 'shell', '--permission', 'admin'), ['permission-missing']);
  const other = f.orbit(['router', 'request', f.id, '--role', 'review', '--out', f.out, ...ALL_LOW, ...ON]);
  assert.equal(other.status, 0, other.stderr);
  assert.deepEqual(excludedFor(f.decide(), OPUS), ['unqualified-role']);
});

test('incumbent: admits only its own configuration, and the file keeps the shape admission reads', (t) => {
  const f = empty(t);
  assert.match(incumbent(f, OPUS).stdout, /granted incumbent incumbent-1/);
  assert.deepEqual(stored(f, 'incumbents'), [{ id: 'incumbent-1', ...OPUS, reference: 'runs:today' }]);
  qualify(f, OPUS);
  qualify(f, FABLE);
  const input = asked(f);
  assert.equal(input.sources.incumbents.status, 'read');
  const d = f.decide();
  assert.deepEqual([d.choice.model, d.admission.label], [OPUS.model, 'incumbent']);
  assert.ok(excludedFor(d, FABLE).includes('registered-only'));
});

test('T24: an exception admits only its roles and is labelled apart from a gate; registration alone is rejected', (t) => {
  const f = empty(t);
  qualify(f, FABLE, { role: 'implement' });
  qualify(f, FABLE, { role: 'review' });
  asked(f);
  assert.ok(excludedFor(f.decide(), FABLE).includes('registered-only'));
  assert.match(except(f, FABLE).stdout, /granted exception exception-1/);
  assert.deepEqual(stored(f, 'exceptions'), [{ id: 'exception-1', ...FABLE, roles: ['implement'], authorized_by: 'operator', reference: 'amendment:3' }]);
  asked(f);
  const d = f.decide();
  assert.deepEqual([d.outcome, d.choice.model, d.admission.label, d.admission.exception.reference], ['selected', FABLE.model, 'exception', 'amendment:3']);
  const other = f.orbit(['router', 'request', f.id, '--role', 'review', '--out', f.out]);
  assert.equal(other.status, 0, other.stderr);
  assert.ok(excludedFor(f.decide(), FABLE).includes('exception-out-of-scope'));
});

test('bound: an approved bound lets an unread quota pass for that harness, and the file stays a list of strings', (t) => {
  const f = empty(t);
  incumbent(f, SOL);
  qualify(f, SOL);
  asked(f);
  assert.ok(excludedFor(f.decide(), SOL).includes('availability-unknown'), 'no Codex window in this HOME');
  assert.match(granted(f, 'bound', '--harness', 'codex', '--reference', 'quota:approved').stdout, /granted bound codex/);
  assert.deepEqual(stored(f, 'approvedBounds'), ['codex']);
  assert.deepEqual(historyLines(f).at(-1).reference, 'quota:approved', 'a bound\'s reference is in the history');
  const input = asked(f);
  assert.equal(input.sources.approvedBounds.status, 'read');
  assert.deepEqual([f.decide().outcome, f.decide().choice.model], ['selected', SOL.model]);
});

test('T45: a stored fallback is validFallback\'s shape; withdrawing its qualification holds it and the launch', (t) => {
  const f = empty(t);
  incumbent(f, OPUS);
  qualify(f, OPUS);
  assert.match(granted(f, 'fallback', ...config(OPUS), '--role', 'implement', '--consequence', 'high', '--reference', 'amendment:3', '--expires', FUTURE).stdout, /granted fallback fallback-1, authority operator:amendment:3/);
  const record = { id: 'fallback-1', ...OPUS, effort: null, roles: ['implement'], consequence: 'high', valid_until: EXPIRES, authority: 'operator:amendment:3' };
  assert.deepEqual(stored(f, 'fallbacks'), [record]);

  const before = asked(f);
  assert.equal(before.sources.fallbacks.status, 'read');
  assert.deepEqual(before.ctx.fallbacks, [record]);
  const at = { now: before.ctx.now, qualifications: before.ctx.qualifications };
  assert.equal(validFallback(record, before.request, at).valid, true);

  granted(f, 'withdraw', 'qualification', 'qualification-1', '--reference', 'revoked');
  const after = asked(f);
  assert.equal(after.sources.qualifications.status, 'none-recorded');
  assert.deepEqual(codes(validFallback(record, after.request, { now: after.ctx.now, qualifications: after.ctx.qualifications }).reasons), ['fallback-revoked']);
  const choice = { ...OPUS, effort: null };
  const guard = launchGuard({ choice }, { recorded: { tuple_hash: tupleHash(choice), source: 'fallback' }, fallback: record, request: after.request, now: after.ctx.now, qualifications: after.ctx.qualifications });
  assert.deepEqual([guard.launch, codes(guard.reasons)], [false, ['qualification-revoked', 'fallback-revoked']]);
});

test('T45: a cheap configuration with a fallback but no role qualification stays excluded', (t) => {
  const f = empty(t);
  granted(f, 'fallback', ...config(FABLE), '--role', 'implement', '--consequence', 'low', '--reference', 'amendment:3', '--expires', FUTURE);
  except(f, FABLE);
  asked(f, ...ALL_LOW);
  const d = f.decide();
  assert.deepEqual([d.outcome, d.choice], ['refused', null]);
  assert.ok(excludedFor(d, FABLE).includes('unqualified-role'));
});

test('boundary: a record covers child requests only on its pinned build, citing the probes', (t) => {
  const f = empty(t);
  assert.match(granted(f, 'boundary', '--harness', 'claude', '--mechanism', 'native', '--build', '2.1.309', '--reference', V2).stdout, /granted boundary boundary-1/);
  assert.deepEqual(stored(f, 'boundaryQualifications'), [{ id: 'boundary-1', harness: 'claude', mechanism: 'native', build: '2.1.309', status: 'qualified', reference: V2 }]);
  const { ctx, sources } = asked(f);
  assert.equal(sources.boundaryQualifications.status, 'read');
  const child = (build) => boundaryCheck({ caller: { authorized: true }, boundary: 'child', child: { harness: 'claude', mechanism: 'native' } }, { ...ctx, builds: { claude: build } }).coverage;
  assert.equal(child('2.1.309'), 'child');
  assert.equal(child('2.1.310'), 'unsupported', 'a build change drops it (R15)');
});

test('the boundary evidence named in code is a section of the probes', () => {
  const doc = readFileSync(new URL('../docs/research/model-routing-probes.md', import.meta.url), 'utf8');
  const anchors = [...doc.matchAll(/^#+ (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^a-z0-9 -]/g, '').replaceAll(' ', '-'));
  for (const reference of BOUNDARY_EVIDENCE) {
    const [file, anchor] = reference.split('#');
    assert.equal(file, 'docs/research/model-routing-probes.md');
    assert.ok(anchors.includes(anchor), reference);
  }
});

test('a qualification\'s pins are what driftCheck reads: a changed build invalidates it', (t) => {
  const f = empty(t);
  qualify(f, OPUS, { 'pin-build': '2.1.309', 'pin-alias-target': 'opus-5-5', 'pin-effort-semantics': 'v1', 'pin-permission': 'write' });
  const [record] = stored(f, 'qualifications');
  assert.deepEqual(record.pinned, { build: '2.1.309', alias_target: 'opus-5-5', effort_semantics: 'v1', permissions: ['write'] });
  const observed = { aliases: { [OPUS.model]: 'opus-5-5' }, effortSemantics: { claude: 'v1' }, permissions: { claude: ['write'] } };
  assert.equal(driftCheck(asked(f).ctx.qualifications, { ...observed, builds: { claude: '2.1.309' } }).valid.length, 1);
  assert.deepEqual(driftCheck(asked(f).ctx.qualifications, { ...observed, builds: { claude: '2.1.310' } }).invalidated[0].reasons.map((r) => r.code), ['drift']);
});

test('show lists every kind\'s current records, a granted model apart from a proven one, and answers in an agent session', (t) => {
  const f = empty(t);
  incumbent(f, OPUS);
  qualify(f, OPUS, { reference: 'trial:one' });
  qualify(f, FABLE, { consequence: 'low', authority: 'operator-exception', reference: 'amendment:3' });
  granted(f, 'bound', '--harness', 'codex', '--reference', 'quota');
  granted(f, 'boundary', '--harness', 'claude', '--mechanism', 'native', '--build', '2.1.309', '--reference', V2);
  const text = f.orbit(['router', 'grant', 'show']);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /^qualification qualification-1 claude\/claude-opus-5-5\[1m\]@default: authority evidence \(trial:one\); roles implement; consequence high/m);
  assert.match(text.stdout, /^qualification qualification-2 claude\/claude-fable-5-1\[1m\]@default: authority operator-exception \(amendment:3\)/m);
  assert.match(text.stdout, /^incumbent incumbent-1 /m);
  assert.match(text.stdout, /^exception none recorded /m);
  assert.match(text.stdout, /^bound codex /m);
  assert.match(text.stdout, /^boundary boundary-1 claude native children on build 2\.1\.309/m);
  assert.match(text.stdout, /^history: .*grants\.jsonl$/m);

  const json = f.orbit(['router', 'grant', 'show', '--json'], { env: { CLAUDECODE: '1' } });
  assert.equal(json.status, 0, json.stderr);
  const view = JSON.parse(json.stdout);
  assert.deepEqual(view.kinds.map((k) => k.kind), Object.keys(KINDS));
  const qualifications = view.kinds.find((k) => k.kind === 'qualification');
  assert.deepEqual(qualifications.records.map((r) => [r.id, r.record.authority, r.current]), [['qualification-1', 'evidence', true], ['qualification-2', 'operator-exception', true]]);
  assert.equal(view.kinds.find((k) => k.kind === 'exception').status, 'none-recorded');
});

test('show names an expired record and an unreadable store rather than dropping either', (t) => {
  const f = empty(t);
  qualify(f, OPUS);
  f.store('qualifications', stored(f, 'qualifications').map((q) => ({ ...q, expires_at: '2020-01-01T00:00:00.000Z' })));
  f.store('incumbents', '{not json');
  const r = f.orbit(['router', 'grant', 'show']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^qualification qualification-1 .*; expired, does not count$/m);
  assert.match(r.stdout, /^incumbent unknown: .*incumbents\.json/m);
});

test('an expired record is well formed: request reads it and eligibility excludes it as expired', (t) => {
  const f = empty(t);
  incumbent(f, OPUS);
  qualify(f, OPUS);
  f.store('qualifications', stored(f, 'qualifications').map((q) => ({ ...q, expires_at: '2020-01-01T00:00:00.000Z' })));
  assert.equal(asked(f).sources.qualifications.status, 'read');
  assert.deepEqual(excludedFor(f.decide(), OPUS), ['qualification-expired']);
});

test('withdraw removes one record, request then reads none recorded, and the history is only ever appended to', (t) => {
  const f = empty(t);
  incumbent(f, OPUS);
  qualify(f, OPUS);
  qualify(f, OPUS, { role: 'review' });
  const before = readFileSync(grantHistory(f.main), 'utf8');
  assert.match(granted(f, 'withdraw', 'qualification', 'qualification-1', '--reference', 'changed my mind').stdout, /router: withdrew qualification qualification-1/);
  assert.deepEqual(stored(f, 'qualifications').map((q) => q.id), ['qualification-2']);
  const after = readFileSync(grantHistory(f.main), 'utf8');
  assert.ok(after.startsWith(before), 'earlier lines stay byte for byte');
  const lines = historyLines(f);
  assert.deepEqual(lines.map((l) => [l.action, l.kind, l.id, l.seat]), [
    ['grant', 'incumbent', 'incumbent-1', 'operator'], ['grant', 'qualification', 'qualification-1', 'operator'],
    ['grant', 'qualification', 'qualification-2', 'operator'], ['withdraw', 'qualification', 'qualification-1', 'operator'],
  ]);
  assert.equal(lines.at(-1).reference, 'changed my mind');
  assert.equal(lines.at(-1).record.authority, 'evidence', 'the history keeps the record it removed');
  asked(f, ...ON);
  assert.ok(excludedFor(f.decide(), OPUS).includes('unqualified-role'));

  granted(f, 'withdraw', 'qualification', 'qualification-2', '--reference', 'gone');
  assert.deepEqual(asked(f).sources.qualifications, { status: 'none-recorded', count: 0 });
  assert.match(qualify(f, OPUS).stdout, /qualification-3/, 'a withdrawn number is not used again');
  assert.deepEqual(readdirSync(f.stores).filter((n) => n.includes('lock') || n.startsWith('.orbit-write')), [], 'no lock or temporary file stays behind');
});

test('a bound is withdrawn by its harness name', (t) => {
  const f = empty(t);
  granted(f, 'bound', '--harness', 'codex', '--reference', 'quota');
  granted(f, 'withdraw', 'bound', 'codex', '--reference', 'over');
  assert.deepEqual(stored(f, 'approvedBounds'), []);
});

test('a torn last history line stays, and the next grant starts on a line of its own', (t) => {
  const f = empty(t);
  incumbent(f, OPUS);
  writeFileSync(grantHistory(f.main), `${readFileSync(grantHistory(f.main), 'utf8')}{"action":"gra`);
  qualify(f, OPUS);
  const lines = readFileSync(grantHistory(f.main), 'utf8').split('\n');
  assert.equal(lines[1], '{"action":"gra');
  assert.equal(JSON.parse(lines[2]).id, 'qualification-1');
});

test('a linked worktree grants into the main checkout, so every worktree reads one store', (t) => {
  const f = empty(t), worktree = join(f.base, 'linked');
  f.git('-C', f.main, 'worktree', 'add', '-q', '-b', 'linked', worktree);
  const r = f.orbit(['router', 'grant', 'incumbent', ...config(OPUS), '--reference', 'runs'], { cwd: worktree });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(worktree, '.orbit', 'router')), false);
  assert.deepEqual(stored(f, 'incumbents').map((i) => i.id), ['incumbent-1']);
});

// ── AC2: each refusal writes nothing ──

test('T48: a grant from an agent session is refused and writes nothing, for every session and every verb', (t) => {
  const f = empty(t);
  const flags = qualificationFlags(OPUS);
  for (const session of [{ CLAUDECODE: '1' }, { CLAUDE_CODE_ENTRYPOINT: 'cli' }, { CODEX_THREAD_ID: 'thread-1' }, { ORBIT_MIRROR_RECORD: '/run/mirror.json' }, { ORBIT_DISPATCH_RUN: 'run-1' }, { CHAIN_RUN_ID: 'run-2' }]) {
    const r = f.orbit(['router', 'grant', 'qualification', ...flags], { env: session });
    assert.equal(r.status, 1, JSON.stringify(session));
    assert.match(r.stderr, /the operator's act.*not inside an agent session/);
    nothingWritten(f, JSON.stringify(session));
  }
  for (const verb of [['incumbent', ...config(OPUS), '--reference', 'r'], ['exception', ...config(OPUS), '--role', 'implement', '--reference', 'r'], ['bound', '--harness', 'codex', '--reference', 'r'],
    ['fallback', ...config(OPUS), '--role', 'implement', '--consequence', 'low', '--reference', 'r', '--expires', FUTURE], ['boundary', '--harness', 'claude', '--mechanism', 'native', '--build', '1', '--reference', V2],
    ['bugbash', ...bugbashFlags()], ['withdraw', 'incumbent', 'incumbent-1', '--reference', 'r']]) {
    const r = f.orbit(['router', 'grant', ...verb], { env: { CLAUDECODE: '1' } });
    assert.equal(r.status, 1, verb[0]);
    assert.match(r.stderr, /not inside an agent session/, verb[0]);
    nothingWritten(f, verb[0]);
  }
});

test('a missing field is refused by name and writes nothing, for every kind', (t) => {
  const f = empty(t);
  const required = {
    qualification: { flags: qualificationFlags(OPUS), names: ['harness', 'model', 'role', 'consequence', 'tool', 'permission', 'authority', 'reference', 'expires'] },
    incumbent: { flags: [...config(OPUS), '--reference', 'r'], names: ['harness', 'model', 'reference'] },
    exception: { flags: [...config(OPUS), '--role', 'implement', '--reference', 'r'], names: ['harness', 'model', 'role', 'reference'] },
    bound: { flags: ['--harness', 'codex', '--reference', 'r'], names: ['harness', 'reference'] },
    fallback: { flags: [...config(OPUS), '--role', 'implement', '--consequence', 'low', '--reference', 'r', '--expires', FUTURE], names: ['harness', 'model', 'role', 'consequence', 'reference', 'expires'] },
    boundary: { flags: ['--harness', 'claude', '--mechanism', 'native', '--build', '1', '--reference', V2], names: ['harness', 'mechanism', 'build', 'reference'] },
    bugbash: { flags: bugbashFlags(), names: ['initiative', 'max-attempts', 'ladder', 'reference', 'expires'] },
  };
  assert.deepEqual(Object.keys(required), Object.keys(KINDS));
  for (const [kind, { flags, names }] of Object.entries(required)) {
    for (const name of names) {
      // Every use of the flag goes: a repeatable flag (bugbash's --ladder) is missing only when none is left.
      const without = flags.filter((x, i) => x !== `--${name}` && flags[i - 1] !== `--${name}`);
      const r = grant(f, kind, ...without);
      assert.equal(r.status, 1, `${kind} --${name}: ${r.stderr}`);
      assert.match(r.stderr, new RegExp(`--${name} is required`), `${kind} --${name}`);
      nothingWritten(f, `${kind} --${name}`);
    }
  }
});

test('a malformed field is refused by name and writes nothing', (t) => {
  const f = empty(t);
  const q = (over) => ['qualification', ...qualificationFlags(OPUS, over)];
  const b = (over = {}) => ['boundary', '--harness', 'claude', '--mechanism', over.mechanism ?? 'native', '--build', over.build ?? '1', '--reference', over.reference ?? V2];
  for (const [args, why] of [
    [['incumbent', '--harness', 'nothing', '--model', 'x', '--reference', 'r'], /--harness nothing is not a harness/],
    [['incumbent', '--harness', 'codex', '--model', OPUS.model, '--reference', 'r'], /codex takes no model/],
    [['qualification', ...qualificationFlags(OPUS, { effort: 'ultra' })], /takes no effort ultra/],
    [q({ consequence: 'medium' }), /--consequence medium is not on the scale: low, high/],
    [q({ authority: 'gate' }), /--authority gate is not one of evidence, operator-exception/],
    [q({ authority: 'incumbent' }), /--authority incumbent is not one of evidence, operator-exception/],
    [q({ reference: '  ' }), /--reference is required/],
    [q({ expires: PAST }), /--expires 2020-01-01 has passed/],
    [q({ expires: '2099-02-31' }), /--expires takes a date/],
    [q({ expires: 'next week' }), /--expires takes a date/],
    [['fallback', ...config(OPUS), '--role', 'implement', '--consequence', 'low', '--reference', 'r', '--expires', PAST], /has passed/],
    [b({ mechanism: 'fork' }), /--mechanism fork is not one of native, managed/],
    [b({ reference: 'docs/research/model-routing-probes.md#recorded-native-result--2026-11-02' }), /is not the v2 or v2\.1 evidence/],
    [b({ reference: 'trust me' }), /is not the v2 or v2\.1 evidence/],
  ]) {
    const r = grant(f, ...args);
    assert.equal(r.status, 1, `${args.join(' ')}: ${r.stderr}`);
    assert.match(r.stderr, why);
    nothingWritten(f, args.join(' '));
  }
});

test('an unknown flag, kind or withdraw form is a usage error and writes nothing', (t) => {
  const f = empty(t);
  for (const args of [['nothing'], ['incumbent', ...config(OPUS), '--reference', 'r', '--role', 'implement'], ['incumbent', 'stray', ...config(OPUS), '--reference', 'r'],
    ['withdraw', 'incumbent', '--reference', 'r'], ['withdraw', 'nothing', 'x', '--reference', 'r'], ['show', '--nope']]) {
    assert.equal(grant(f, ...args).status, 2, args.join(' '));
    nothingWritten(f, args.join(' '));
  }
});

test('T48: an operator-exception at high consequence for a non-incumbent is refused; at low, or for an incumbent, it is granted', (t) => {
  const f = empty(t);
  const refused = grant(f, 'qualification', ...qualificationFlags(FABLE, { authority: 'operator-exception', consequence: 'high' }));
  assert.equal(refused.status, 1, refused.stderr);
  assert.match(refused.stderr, /covers high consequence only for an incumbent/);
  nothingWritten(f, 'the high grant');

  qualify(f, FABLE, { authority: 'operator-exception', consequence: 'low' });
  incumbent(f, OPUS);
  const before = readFileSync(join(f.stores, 'qualifications.json'), 'utf8');
  assert.equal(grant(f, 'qualification', ...qualificationFlags(FABLE, { authority: 'operator-exception', consequence: 'high' })).status, 1, 'the other incumbent does not cover it');
  assert.equal(readFileSync(join(f.stores, 'qualifications.json'), 'utf8'), before);
  qualify(f, OPUS, { authority: 'operator-exception', consequence: 'high' });
  assert.deepEqual(stored(f, 'qualifications').map((q) => [q.model, q.consequence]), [[FABLE.model, 'low'], [OPUS.model, 'high']]);
});

test('T48: withdrawing the incumbent stops its operator-exception qualification covering high consequence', (t) => {
  const f = empty(t);
  incumbent(f, OPUS);
  qualify(f, OPUS, { authority: 'operator-exception', consequence: 'high' });
  except(f, OPUS);
  asked(f);
  assert.deepEqual([f.decide().outcome, f.decide().choice.model], ['selected', OPUS.model]);
  granted(f, 'withdraw', 'incumbent', 'incumbent-1', '--reference', 'no longer run');
  asked(f);
  const d = f.decide();
  assert.deepEqual(excludedFor(d, OPUS), ['consequence-not-covered']);
  assert.match(d.excluded.find((x) => x.config.model === OPUS.model).reasons[0].detail, /only for an incumbent/);
  asked(f, ...ALL_LOW);
  assert.deepEqual([f.decide().outcome, f.decide().choice.model], ['selected', OPUS.model], 'it still covers low');
});

test('T48: a hand-written operator-exception at high for a non-incumbent is excluded when read', (t) => {
  const f = empty(t);
  except(f, FABLE);
  f.store('qualifications', [{ id: 'hand-1', ...FABLE, effort: null, roles: ['implement'], consequence: 'high', tools: ['shell'], permissions: ['write'], authority: 'operator-exception', reference: 'hand', expires_at: EXPIRES }]);
  assert.equal(asked(f).sources.qualifications.status, 'read');
  assert.deepEqual(excludedFor(f.decide(), FABLE), ['consequence-not-covered']);
});

test('a second record of the same incumbent, exception, bound or boundary is refused, since withdrawing one would leave the other', (t) => {
  const f = empty(t);
  const boundary = ['boundary', '--harness', 'claude', '--mechanism', 'native', '--build', '1', '--reference', V2];
  for (const [first, twice] of [
    [['incumbent', ...config(OPUS), '--reference', 'r'], ['incumbent', ...config(OPUS), '--reference', 'other']],
    [['exception', ...config(FABLE), '--role', 'implement', '--reference', 'r'], ['exception', ...config(FABLE), '--role', 'review', '--reference', 'r']],
    [['bound', '--harness', 'codex', '--reference', 'r'], ['bound', '--harness', 'codex', '--reference', 'other']],
    [boundary, boundary],
  ]) {
    granted(f, ...first);
    const r = grant(f, ...twice);
    assert.equal(r.status, 1, first[0]);
    assert.match(r.stderr, /already records this .*withdraw it first/, first[0]);
  }
});

test('a store that cannot be read refuses a grant or withdrawal and is left exactly as it is', (t) => {
  const f = empty(t);
  f.store('incumbents', '{not json');
  f.store('exceptions', [{ id: 'exception-1', bad: true }]);
  const before = (name) => readFileSync(join(f.stores, STORES[name].file), 'utf8');
  const incumbents = before('incumbents'), exceptions = before('exceptions');
  for (const args of [['incumbent', ...config(OPUS), '--reference', 'r'], ['withdraw', 'exception', 'exception-1', '--reference', 'r'],
    ['qualification', ...qualificationFlags(OPUS, { authority: 'operator-exception', consequence: 'low' })]]) {
    const r = grant(f, ...args);
    assert.equal(r.status, 1, args[0]);
    assert.match(r.stderr, /(incumbents|exceptions)\.json/, args[0]);
  }
  assert.deepEqual([before('incumbents'), before('exceptions')], [incumbents, exceptions]);
  assert.equal(existsSync(grantHistory(f.main)), false);
});

test('withdrawing what is not there, or with no reference, is refused and writes nothing', (t) => {
  const f = empty(t);
  incumbent(f, OPUS);
  const before = readFileSync(grantHistory(f.main), 'utf8');
  const none = grant(f, 'withdraw', 'incumbent', 'incumbent-9', '--reference', 'r');
  assert.equal(none.status, 1);
  assert.match(none.stderr, /no incumbent incumbent-9/);
  const bare = grant(f, 'withdraw', 'incumbent', 'incumbent-1');
  assert.equal(bare.status, 1);
  assert.match(bare.stderr, /--reference is required/);
  assert.equal(readFileSync(grantHistory(f.main), 'utf8'), before);
  assert.deepEqual(stored(f, 'incumbents').map((i) => i.id), ['incumbent-1']);
});

test('a folder outside an adopted project is refused rather than starting a store there', (t) => {
  const f = empty(t), outside = join(f.base, 'outside');
  mkdirSync(outside);
  const r = f.orbit(['router', 'grant', 'incumbent', ...config(OPUS), '--reference', 'r'], { cwd: outside });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not in a Git repository/);
  assert.equal(existsSync(join(outside, '.orbit')), false);
});

// ── AC3: a grant without trial evidence stays labelled ──

test('T48: an operator-exception qualification is labelled through the decision and the inspection, never as gate or incumbent', (t) => {
  const f = empty(t);
  except(f, FABLE);
  qualify(f, FABLE, { authority: 'operator-exception', consequence: 'low', reference: 'amendment:3' });
  asked(f, ...ALL_LOW);
  const d = f.decide();
  assert.deepEqual([d.outcome, d.choice.model], ['selected', FABLE.model]);
  assert.deepEqual(d.qualification, { id: 'qualification-1', authority: 'operator-exception', reference: 'amendment:3' });
  assert.equal(d.admission.label, 'exception');
  assert.equal(d.eligible[0].authority, 'operator-exception');
  const view = inspect(d);
  assert.deepEqual([view.admission, view.qualification.authority, view.qualification.reference], ['exception', 'operator-exception', 'amendment:3']);
  assert.match(view.text, /admission: exception; qualification: qualification-1, authority operator-exception \(amendment:3\)/);
  assert.doesNotMatch(view.text, /admission: (gate|incumbent)/);
});

test('T48: the same grant at high for an incumbent keeps its own label beside the admission', (t) => {
  const f = empty(t);
  incumbent(f, OPUS);
  qualify(f, OPUS, { authority: 'operator-exception', consequence: 'high', reference: 'amendment:3' });
  asked(f);
  const d = f.decide();
  assert.deepEqual([d.admission.label, d.qualification.authority], ['incumbent', 'operator-exception']);
  assert.match(inspect(d).text, /admission: incumbent; qualification: qualification-1, authority operator-exception \(amendment:3\)/);
});

test('T48: through orbit plan route the label reaches the decision file and the stored assignment', (t) => {
  const f = empty(t);
  except(f, FABLE);
  qualify(f, FABLE, { authority: 'operator-exception', consequence: 'low', reference: 'amendment:3' });
  const plan = join(f.base, 'plan.json'), dispatch = join(f.base, 'dispatch.json'), decision = join(f.base, 'decision.json');
  writeFileSync(plan, JSON.stringify({ writer: actor, reason: 'fixture plan', goal: { text: 'Route it', source: { kind: 'task', ref: f.id } }, bindings: [{ kind: 'task', id: f.id }], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }] }));
  const created = f.orbit(['plan', 'create', '--input', plan, '--expected-revision', '0', '--json']);
  assert.equal(created.status, 0, created.stderr);
  writeFileSync(dispatch, JSON.stringify({ writer: actor, refs: { acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1' }, reason: 'dispatch the build' }));
  asked(f, ...ALL_LOW, '--dispatch', dispatch);
  const routed = f.orbit(['plan', 'route', '--step', 'build', '--binding', `task:${f.id}`, '--input', f.out, '--out', decision, '--json']);
  assert.equal(routed.status, 0, routed.stderr + routed.stdout);
  const file = JSON.parse(readFileSync(decision, 'utf8'));
  assert.deepEqual([file.outcome, file.admission, file.qualification], ['selected', 'exception', { id: 'qualification-1', authority: 'operator-exception', reference: 'amendment:3' }]);
  const shown = f.orbit(['plan', 'show', '--json']);
  assert.equal(shown.status, 0, shown.stderr);
  const [assignment] = JSON.parse(shown.stdout).plan.extensions.routing.assignments;
  assert.deepEqual([assignment.admission, assignment.qualification_ref, assignment.qualification_authority, assignment.qualification_reference], ['exception', 'qualification-1', 'operator-exception', 'amendment:3']);
});

// BF-MX4KRPE43MX2, decision 1B: the activation trusted only Claude and Codex profiles, so the Gemini profiles the
// preference order puts on consequential and complex work were qualified for low consequence and never eligible there.
test('R4: an activation that names Google trusts neon-sub-xhigh and neon-xhigh for high-consequence work, and no other Gemini profile', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'router-trusted-gemini-')));
  const main = makeProject({ patch: c => ({ ...c, router: { mode: 'automatic', policy: POLICY_VERSION } }) });
  t.after(() => { rmSync(base, { recursive: true, force: true }); rmSync(main, { recursive: true, force: true }); });
  const home = join(base, 'operator');
  mkdirSync(home);
  const now = Date.parse('2026-12-01T00:00:00.000Z');
  const { env, homes, record, settings, gates } = fixtureActivation(main, home, { google: true, publish: false, now });
  const sub = prepareGoogleSubHome({ env, home: join(home, 'google-sub') }).home;
  const both = { ...settings, homes: { ...homes, 'google-sub': sub },
    verification: { ...settings.verification, 'antigravity-sub-profile': { policy: POLICY_VERSION, result: 'pass', reference: 'fixture-only' } } };
  const preview = activationPreview(main, { env, now, gates, builds: record.builds, settings: both });
  assert.equal(preview.ready, true, preview.blockers.join('; '));
  const { grants } = preview.record, neon = { harness: 'antigravity', model: 'gemini-4-neon-xhigh' };
  const consequence = id => grants.qualifications.find(q => q.id === `activation-${id}`).consequence;
  assert.deepEqual(PROFILES.filter(p => p.harness === 'antigravity' && consequence(p.id) === 'high').map(p => p.id).sort(), ['neon-sub-xhigh', 'neon-xhigh']);
  assert.deepEqual(PROFILES.filter(p => consequence(p.id) === 'high').map(p => p.id).sort(),
    ['astra-62-high', 'astra-high', 'fable-medium', 'neon-sub-xhigh', 'neon-xhigh', 'opus-high', 'sol-high', 'sol-medium', 'sonnet-high', 'sonnet-medium']);
  // One harness and model on two providers: one incumbent and one fallback row covers both profiles.
  assert.deepEqual(grants.incumbents.filter(i => i.harness === 'antigravity'), [{ ...neon, reference: preview.record.reference }]);
  assert.deepEqual(grants.fallbacks.filter(f => f.harness === 'antigravity').map(f => [f.model, f.effort, f.consequence, f.roles]),
    [[neon.model, 'xhigh', 'high', ['implement']]], 'Antigravity implements only, as its qualification says');
  // Work whose consequence is undeclared needs high coverage: the two trusted Neon profiles are eligible, the rest of Gemini is not.
  const request = { task: { id: 'T-TRUSTED', status: 'TODO', owner: 'agent', depends_on: [] }, caller: { authorized: true }, boundary: 'headless', role: 'implement',
    declared: {}, requires: { tools: ['read', 'shell', 'edit'], permissions: ['unrestricted-write'] }, policy_version: POLICY_VERSION };
  const offered = eligibility(request, characterize(request), { ...grants, candidates: PROFILES.map(profileConfig), now });
  const gemini = PROFILES.filter(p => p.harness === 'antigravity').map(p => p.id);
  assert.deepEqual(offered.eligible.map(e => e.config.profile).filter(id => gemini.includes(id)).sort(), ['neon-sub-xhigh', 'neon-xhigh']);
  for (const id of gemini.filter(id => !['neon-sub-xhigh', 'neon-xhigh'].includes(id))) {
    assert.deepEqual(offered.excluded.find(x => x.config.profile === id).reasons.map(r => r.code), ['consequence-not-covered'], id);
  }
  // The recovery ladders the record freezes name only successors this activation holds.
  assert.deepEqual(preview.record.recovery.mapping['sol-high'], ['opus-high', 'neon-sub-xhigh', 'astra-high']);
  // Left out of the activation, Google gets no trust: the grants name no Antigravity row, and no ladder a Gemini successor.
  const plain = activationPreview(main, { env, now, gates, builds: { claude: 'fixture', codex: 'fixture', mirror: 'mirror 0.1.1' },
    settings: { ...settings, homes: { openai: homes.openai }, bounds: { reflection: settings.bounds.reflection },
      verification: Object.fromEntries(Object.entries(settings.verification).filter(([name]) => name !== 'antigravity-profile')) } });
  assert.equal(plain.ready, true, plain.blockers.join('; '));
  assert.deepEqual([plain.record.grants.incumbents, plain.record.grants.fallbacks].map(rows => rows.filter(r => r.harness === 'antigravity')), [[], []]);
  assert.deepEqual(plain.record.recovery.mapping['sol-high'], ['opus-high', 'astra-high']);
  // With only the API-key provider named, its Neon xhigh profile alone carries the trust.
  const api = activationPreview(main, { env, now, gates, builds: record.builds, settings });
  assert.deepEqual(api.record.grants.qualifications.filter(q => q.harness === 'antigravity' && q.consequence === 'high').map(q => q.id), ['activation-neon-xhigh']);
  assert.deepEqual(api.record.recovery.mapping['sol-high'], ['opus-high', 'astra-high'], 'neon-sub-xhigh is not activated, so no ladder names it');
});

// EN-MX4KRPJM16HU: the activation preview holds the Sonnet and gpt-6.2-astra profiles in every activation, as it holds
// the other Claude and Codex ones, and the two Carbon high profiles only with their own Google provider named. The
// Sonnet and astra-62 profiles are trusted with high-consequence work; Carbon at high is not.
test('activation preview holds sonnet-medium, sonnet-high and astra-62-high always, and carbon-high and carbon-sub-high only with their provider', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'router-added-profiles-')));
  const main = makeProject({ patch: c => ({ ...c, router: { mode: 'automatic', policy: POLICY_VERSION } }) });
  t.after(() => { rmSync(base, { recursive: true, force: true }); rmSync(main, { recursive: true, force: true }); });
  const home = join(base, 'operator');
  mkdirSync(home);
  const now = Date.parse('2026-12-01T00:00:00.000Z');
  const { env, homes, record, settings, gates } = fixtureActivation(main, home, { google: true, publish: false, now });
  const sub = prepareGoogleSubHome({ env, home: join(home, 'google-sub') }).home;
  const subRecord = { 'antigravity-sub-profile': { policy: POLICY_VERSION, result: 'pass', reference: 'fixture-only' } };
  const preview = over => activationPreview(main, { env, now, gates, builds: record.builds, settings: { ...settings, ...over } });
  const added = ['sonnet-medium', 'sonnet-high', 'astra-62-high', 'carbon-sub-high', 'carbon-high'];
  const held = p => added.filter(id => p.record.profiles.includes(id));

  const both = preview({ homes: { ...homes, 'google-sub': sub }, verification: { ...settings.verification, ...subRecord } });
  assert.equal(both.ready, true, both.blockers.join('; '));
  assert.deepEqual(held(both), added);
  const q = id => both.record.grants.qualifications.find(x => x.id === `activation-${id}`);
  assert.deepEqual(Object.fromEntries(added.map(id => [id, [q(id).model, q(id).effort, q(id).consequence, q(id).roles.length]])), {
    'sonnet-medium': ['claude-sonnet-5-5[1m]', 'medium', 'high', 6],
    'sonnet-high': ['claude-sonnet-5-5[1m]', 'high', 'high', 6],
    'astra-62-high': ['gpt-6.2-astra', 'high', 'high', 6],
    'carbon-sub-high': ['gemini-4-carbon-high', 'high', 'low', 1],
    'carbon-high': ['gemini-4-carbon-high', 'high', 'low', 1],
  });
  assert.deepEqual(both.record.grants.fallbacks.filter(f => ['claude-sonnet-5-5[1m]', 'gpt-6.2-astra'].includes(f.model)).map(f => [f.model, f.effort]),
    [['claude-sonnet-5-5[1m]', 'medium'], ['claude-sonnet-5-5[1m]', 'high'], ['gpt-6.2-astra', 'high']]);
  assert.deepEqual(both.record.recovery.mapping['sonnet-high'], ['neon-sub-xhigh', 'astra-high', 'opus-high']);
  assert.deepEqual(both.record.recovery.mapping['carbon-sub-high'], ['opus-high', 'astra-high']);

  // Only the API-key provider named: carbon-high is in, carbon-sub-high is not, and no ladder names a Gemini successor it lacks.
  const api = preview({});
  assert.deepEqual(held(api), ['sonnet-medium', 'sonnet-high', 'astra-62-high', 'carbon-high']);
  assert.deepEqual(api.record.recovery.mapping['sonnet-high'], ['astra-high', 'opus-high']);

  // Google left out: the Claude and Codex profiles stay and neither Carbon high profile is activated.
  const plain = preview({ homes: { openai: homes.openai }, bounds: { reflection: settings.bounds.reflection },
    verification: Object.fromEntries(Object.entries(settings.verification).filter(([name]) => name !== 'antigravity-profile')) });
  assert.equal(plain.ready, true, plain.blockers.join('; '));
  assert.deepEqual(held(plain), ['sonnet-medium', 'sonnet-high', 'astra-62-high']);

  // Named but not ready: a google-sub home without its settings blocks carbon-sub-high by name, and the preview refuses.
  const bare = join(home, 'bare-sub'); mkdirSync(bare);
  const broken = preview({ homes: { ...homes, 'google-sub': bare }, verification: { ...settings.verification, ...subRecord } });
  assert.equal(broken.ready, false);
  assert.ok(broken.blockers.some(b => /^carbon-sub-high: Antigravity subscription worker settings missing/.test(b)), broken.blockers.join('; '));
});

// NF-MWWRKC0OCHUR: Google is the one optional part of an activation. Naming homes.google or bounds.google opts the
// project in, and then the Gemini profiles, the agy build, G1 for antigravity, the antigravity-profile record and a
// provider-enforced google bound are all required, and the bound caps the activation as Reflection's does.
test('google bound caps the activation like reflection', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'router-optional-provider-')));
  const main = makeProject({ patch: c => ({ ...c, router: { mode: 'automatic', policy: POLICY_VERSION } }) });
  t.after(() => { rmSync(base, { recursive: true, force: true }); rmSync(main, { recursive: true, force: true }); });
  const home = join(base, 'operator');
  mkdirSync(home);
  const now = Date.parse('2026-11-26T00:00:00.000Z'), future = '2099-01-01T00:00:00.000Z';
  const { env, homes, record } = fixtureActivation(main, home, { google: true, publish: false });
  const settings = { homes, bounds: record.bounds, verification: Object.fromEntries(['unattended-launches', 'native-children', 'managed-children', 'runtime-recovery', 'paid-budget', 'mirror-profile', 'antigravity-profile']
    .map(s => [s, { policy: POLICY_VERSION, result: 'pass', reference: 'fixture-only' }])), boundaries: record.grants.boundaryQualifications };
  const gemini = ['hydrogen-low', 'hydrogen-xhigh', 'carbon-medium', 'neon-high', 'neon-xhigh'];
  const preview = (over = {}) => activationPreview(main, { env, now, builds: record.builds, settings: { ...structuredClone(settings), ...over.settings }, days: over.days ?? 7, ...(over.builds ? { builds: over.builds } : {}) });
  const ready = preview();
  assert.equal(ready.ready, true, ready.blockers.join('; '));
  assert.deepEqual(ready.record.profiles, PROFILES.filter(p => p.provider !== 'google-sub').map(p => p.id), 'every API-key profile, the five Gemini google ones included');
  assert.equal(ready.record.builds.antigravity, '1.5.24', 'agy --version prints the bare number');
  assert.ok(ready.record.grants.approvedBounds.includes('antigravity'));
  for (const id of gemini) assert.deepEqual(ready.record.grants.qualifications.find(q => q.id === `activation-${id}`).roles, ['implement'], `${id} implements only`);
  assert.ok(ready.record.gates.antigravity.G1, 'G1 for antigravity is copied as for the other harnesses');

  // The compatibility record for the new surface is required before any Gemini profile activates.
  const unverified = structuredClone(settings.verification); delete unverified['antigravity-profile'];
  assert.deepEqual(preview({ settings: { verification: unverified } }).blockers, ['antigravity-profile: policy-specific compatibility evidence required']);
  // A google bound that expires first blocks, naming its time and the fractional days that fit; those days then fit.
  const expires_at = new Date(now + 2.5 * 86400000).toISOString();
  const late = preview({ settings: { bounds: { ...settings.bounds, google: { ...settings.bounds.google, expires_at } } } });
  assert.equal(late.ready, false);
  assert.equal(late.blockers.length, 1);
  for (const text of ['google', expires_at, late.record.expires_at, 'renew', 'settings']) assert.ok(late.blockers[0].includes(text), late.blockers[0]);
  const days = Number(late.blockers[0].match(/--days ([0-9.]+)/)?.[1]);
  assert.equal(days, 2.5);
  assert.equal(preview({ settings: { bounds: { ...settings.bounds, google: { ...settings.bounds.google, expires_at } } }, days }).ready, true);
  // An expired, unbounded or missing google bound is no allowance.
  for (const google of [{ ...settings.bounds.google, expires_at: '2020-01-01T00:00:00.000Z' }, { ...settings.bounds.google, usd: 0 }, { ...settings.bounds.google, kind: 'budget-alert' }, undefined]) {
    const bounds = { ...settings.bounds, google };
    if (!google) delete bounds.google;
    assert.ok(preview({ settings: { bounds } }).blockers.includes('google: current provider-enforced allowance required'), JSON.stringify(google));
  }
  // A different agy, or none, blocks every Gemini profile by name.
  const blocked = preview({ builds: { ...record.builds, antigravity: null } }).blockers;
  for (const id of gemini) assert.ok(blocked.includes(`${id}: antigravity executable/build unavailable`), blocked.join('; '));

  // Without any google key the activation is the one it always was: no Gemini profile, build, gate, home or bound.
  const plain = activationPreview(main, { env, now, builds: { claude: 'fixture', codex: 'fixture', mirror: 'mirror 0.1.1' }, days: 7,
    settings: { homes: { openai: homes.openai }, bounds: { typesafe: settings.bounds.typesafe, reflection: settings.bounds.reflection },
      verification: unverified, boundaries: settings.boundaries } });
  assert.equal(plain.ready, true, plain.blockers.join('; '));
  assert.deepEqual(plain.record.profiles, PROFILES.filter(p => !['google', 'google-sub'].includes(p.provider)).map(p => p.id));
  assert.doesNotMatch(JSON.stringify(plain.record), /antigravity|google|gemini/);

  // Through the command: --check prints the blocker and writes nothing; the activation then routes Gemini.
  const file = join(base, 'settings.json');
  writeFileSync(file, JSON.stringify({ ...settings, bounds: { ...settings.bounds, google: { ...settings.bounds.google, expires_at } } }));
  let out = '', err = '';
  const io = { env, now, cwd: main, out: s => { out += s; }, err: s => { err += s; } };
  assert.equal(routerCommand(['activate', '--check', '--policy', POLICY_VERSION, '--settings', file, '--days', '7'], io), 0, err);
  const checked = JSON.parse(out);
  assert.equal(checked.ready, false);
  assert.match(checked.blockers[0], /^google: bound expires at .*--days [0-9.]+ \(rounded down to fit both paid bounds\)/);
  assert.equal(readActivation(main, { env }), null, '--check writes nothing');
  assert.equal(routerCommand(['activate', '--policy', POLICY_VERSION, '--settings', file, '--days', '7'], io), 1);
  assert.match(err, /activation incomplete: google: bound expires/);
  assert.equal(readActivation(main, { env }), null);
});

// T-MWX86ROYAX6G: Reflection is in or out per activation by its settings key, as Google is. Naming bounds.reflection
// brings in beam-low with the mirror build, G1 for mirror, the mirror-profile record and the bound; naming none leaves
// all of that out. DeepSeek, optional the same way until BF-MX3WI4TYVTEF, is retired: settings that still name
// homes.deepseek or bounds.deepseek activate everything else and warn, and the record holds no DeepSeek part.
test('reflection is optional like google, and settings naming the retired deepseek activate the rest with a warning', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'router-optional-provider-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const now = Date.parse('2026-11-26T00:00:00.000Z');
  // One project and HOME per variant: what a left-out provider needs was never there, in the store or on PATH.
  const variant = (name, options = {}) => {
    const main = makeProject({ patch: c => ({ ...c, router: { mode: 'automatic', policy: POLICY_VERSION } }) });
    t.after(() => rmSync(main, { recursive: true, force: true }));
    const home = join(base, name);
    mkdirSync(home);
    const f = fixtureActivation(main, home, { publish: false, now, ...options });
    const preview = (over = {}) => activationPreview(main, { env: over.env ?? f.env, now, days: 7, gates: over.gates ?? f.gates, builds: over.builds ?? f.builds,
      settings: { ...structuredClone(f.settings), ...over.settings } });
    return { ...f, main, home, preview };
  };
  const without = (object, key) => Object.fromEntries(Object.entries(object).filter(([k]) => k !== key));
  const named = record => ({ profiles: record.profiles, harnesses: record.grants.approvedBounds, gates: Object.keys(record.gates), builds: Object.keys(record.builds),
    bounds: Object.keys(record.bounds), homes: Object.keys(record.homes), recovery: Object.keys(record.recovery.mapping).sort(),
    qualified: record.grants.qualifications.map(q => q.id.replace('activation-', '')), excepted: record.grants.exceptions.map(e => e.model) });
  const core = PROFILES.filter(p => ['anthropic', 'openai'].includes(p.provider));

  // Reflection named: the activation it always was, less DeepSeek, with nothing left out to say.
  const all = variant('all'), full = all.preview();
  assert.equal(full.ready, true, full.blockers.join('; '));
  assert.deepEqual(full.record.profiles, PROFILES.filter(p => !['google', 'google-sub'].includes(p.provider)).map(p => p.id));
  assert.equal(Object.hasOwn(full.record, 'left_out'), false);
  assert.deepEqual(full.warnings, []);

  // Reflection in: each of its parts is required, and each missing one is named.
  assert.deepEqual(all.preview({ builds: { ...all.builds, mirror: null } }).blockers, ['beam-low: mirror executable/build unavailable']);
  assert.deepEqual(all.preview({ gates: { ...all.gates, mirror: {} } }).blockers, ['mirror: G1 control evidence missing or expired']);
  assert.deepEqual(all.preview({ settings: { verification: without(all.settings.verification, 'mirror-profile') } }).blockers, ['mirror-profile: policy-specific compatibility evidence required']);
  assert.deepEqual(all.preview({ env: without(all.env, 'REFLECTION_API_KEY') }).blockers, ['beam-low: REFLECTION_API_KEY missing']);
  for (const reflection of [{ ...all.settings.bounds.reflection, expires_at: '2020-01-01T00:00:00.000Z' }, { ...all.settings.bounds.reflection, kind: 'budget-alert' }])
    assert.deepEqual(all.preview({ settings: { bounds: { ...all.settings.bounds, reflection } } }).blockers, ['reflection: current provider-enforced allowance required'], JSON.stringify(reflection));

  // Reflection out: Claude and Codex on OpenAI alone; no beam-low, mirror build, G1, record, bound or key, and none of
  // them is asked for, while everything shared is still required.
  const noReflection = variant('no-reflection', { reflection: false }), mirrorless = noReflection.preview();
  assert.equal(noReflection.settings.bounds.reflection, undefined);
  assert.equal(mirrorless.ready, true, mirrorless.blockers.join('; '));
  assert.deepEqual(mirrorless.record.left_out, ['reflection', 'google']);
  const ids = core.map(p => p.id);
  assert.deepEqual(named(mirrorless.record), { profiles: ids, harnesses: ['claude', 'codex'], gates: ['claude', 'codex'], builds: ['claude', 'codex'],
    bounds: [], homes: ['openai'], recovery: [...ids].sort(), qualified: ids, excepted: ids.map(id => PROFILES.find(p => p.id === id).model) });
  assert.equal(mirrorless.warnings.length, 1);
  for (const text of ['reflection: left out', 'bounds.reflection', 'beam-low']) assert.ok(mirrorless.warnings[0].includes(text), mirrorless.warnings[0]);
  // A mirror boundary row is no grant while Mirror is out.
  assert.deepEqual(noReflection.preview({ settings: { boundaries: [...noReflection.settings.boundaries, { harness: 'mirror', mechanism: 'native', status: 'qualified', reference: 'fixture-only' }] } })
    .record.grants.boundaryQualifications.map(b => b.harness), ['claude', 'codex']);
  assert.deepEqual(noReflection.preview({ settings: { verification: without(noReflection.settings.verification, 'paid-budget') } }).blockers, ['paid-budget: policy-specific compatibility evidence required']);
  assert.deepEqual(noReflection.preview({ gates: { ...noReflection.gates, codex: {} } }).blockers, ['codex: G1 control evidence missing or expired']);

  // Settings written before the retirement still name homes.deepseek, bounds.deepseek and deepseek-tools, with no
  // DeepSeek key or home on the machine: the rest activates, the record holds no DeepSeek part, and the warning says
  // what to remove. Either key alone warns the same way.
  const legacy = variant('legacy', { legacyDeepseek: true }), kept = legacy.preview();
  const retired = 'deepseek: retired; remove homes.deepseek and bounds.deepseek';
  assert.equal(kept.ready, true, kept.blockers.join('; '));
  assert.deepEqual(kept.warnings, [retired]);
  assert.deepEqual(named(kept.record), named(full.record));
  assert.doesNotMatch(JSON.stringify(kept.record), /deepseek|flash-none|flash-low|pro-high/);
  assert.deepEqual(legacy.preview({ settings: { homes: without(legacy.settings.homes, 'deepseek') } }).warnings, [retired]);
  assert.deepEqual(legacy.preview({ settings: { bounds: without(legacy.settings.bounds, 'deepseek') } }).warnings, [retired]);

  // Through the command, on what each HOME and gate store really hold: --check previews and writes nothing.
  const command = (f, settings, args = []) => {
    const file = join(f.home, 'settings.json');
    writeFileSync(file, JSON.stringify(settings));
    let out = '', err = '';
    const code = routerCommand(['activate', ...args, '--policy', POLICY_VERSION, '--settings', file, '--days', '7'], { env: f.env, cwd: f.main, out: s => { out += s; }, err: s => { err += s; } });
    return { code, out, err };
  };
  for (const [f, profiles, leftOut] of [[all, full.record.profiles, undefined], [noReflection, ids, ['reflection', 'google']], [legacy, full.record.profiles, undefined]]) {
    const checked = command(f, f.settings, ['--check']);
    assert.equal(checked.code, 0, checked.err);
    const printed = JSON.parse(checked.out);
    assert.deepEqual([printed.ready, printed.blockers, printed.record.profiles, printed.record.left_out], [true, [], profiles, leftOut]);
    assert.equal(readActivation(f.main, { env: f.env }), null, '--check writes nothing');
  }
  // The legacy settings activate for real, warning on stderr, and nothing of DeepSeek is written.
  const legacyActivated = command(legacy, legacy.settings);
  assert.equal(legacyActivated.code, 0, legacyActivated.err);
  assert.match(legacyActivated.err, /warning: deepseek: retired; remove homes\.deepseek and bounds\.deepseek/);
  assert.deepEqual(readActivation(legacy.main, { env: legacy.env }).profiles, full.record.profiles);
  assert.equal(existsSync(join(legacy.home, '.orbit', 'router', 'workers', 'deepseek')), false);
  // An opted-in provider with a part missing still refuses the whole activation, by name.
  const unverified = { ...all.settings, verification: without(all.settings.verification, 'mirror-profile') };
  assert.deepEqual(JSON.parse(command(all, unverified, ['--check']).out).blockers, ['mirror-profile: policy-specific compatibility evidence required']);
  const refused = command(all, unverified);
  assert.equal(refused.code, 1);
  assert.match(refused.err, /activation incomplete: mirror-profile: policy-specific compatibility evidence required/);
  assert.equal(readActivation(all.main, { env: all.env }), null);
  // Removing the provider's key instead activates without it, and says so.
  const activated = command(all, { ...unverified, bounds: without(all.settings.bounds, 'reflection') });
  assert.equal(activated.code, 0, activated.err);
  assert.match(activated.err, /warning: reflection: left out of this activation \(the settings name no bounds\.reflection\); beam-low is not activated/);
  assert.deepEqual(readActivation(all.main, { env: all.env }).profiles, mirrorless.record.profiles);
  // DeepSeek's guard check and worker home refuse as retired, with an activation current, and write nothing.
  for (const args of [['guard-check', '--provider', 'deepseek', '--dir', all.main], ['provider-home', '--provider', 'deepseek'], ['provider-home', '--provider', 'deepseek', '--check']]) {
    let said = '';
    assert.equal(routerCommand(args, { env: all.env, cwd: all.main, out() {}, err: s => { said += s; } }), 1, args.join(' '));
    assert.match(said, /DeepSeek is retired from Orbit/, args.join(' '));
  }
  assert.equal(existsSync(join(all.home, '.orbit', 'router', 'workers', 'deepseek')), false, 'no DeepSeek worker home is written');
});

// ── The bugbash exception (T-MXAB59JRSQSG; docs/BUGBASH.md, "Bash"): a scoped operator exception, excepted, never pass ──

test('bugbash exception expires', (t) => {
  const f = empty(t);
  const r = granted(f, 'bugbash', ...bugbashFlags());
  assert.match(r.stdout, /^router: granted bugbash bugbash-1, excepted, not passed: expires /);
  const text = f.orbit(['router', 'grant', 'show']);
  assert.match(text.stdout, /^bugbash bugbash-1 EN-BUGBASHINIT1: G5 excepted, not passed \(bugbash ladder\): up to 3 attempts on sonnet-high > opus-high > astra-high; authorized by operator \(seedling 2026-12-05\); expires /m);
  const [record] = JSON.parse(f.orbit(['router', 'grant', 'show', '--json']).stdout).kinds.find((k) => k.kind === 'bugbash').records;
  assert.deepEqual([record.record.verdict, record.record.surface, record.record.gate, record.current], ['excepted', 'bugbash', 'G5', true]);
  assert.ok(isException('G5', record.record), 'the record is a G5 exception, so gateGaps checks its expiry');
  // Its expiry ends it: past it, the ladder is closed and the shared two attempts are what remain.
  const g = ladderProject(t);
  const now = Date.now();
  const ex = g.except({ expires: new Date(now + 3_600_000).toISOString() }, now);
  assert.equal(bugbashException(g.main, 'EN-BUGBASHINIT1', { now }).in_force, true);
  const later = now + 2 * 3_600_000;
  const lapsed = bugbashException(g.main, 'EN-BUGBASHINIT1', { now: later });
  assert.deepEqual([lapsed.in_force, lapsed.reason], [false, `bugbash exception ${ex.id} expired at ${ex.expires_at}`]);
  const ctx = bugbashContext({ main: g.main, task: 'BF-BUGBASHBUG01', env: g.env, now: later });
  assert.deepEqual([ctx.in_force, ctx.cap], [false, 2]);
  // Scoped and short: more than 30 days, more attempts than rungs, or a retired or unknown profile are refused.
  for (const [over, why] of [[{ expires: new Date(Date.now() + 40 * 86_400_000).toISOString() }, /more than 30 days away/], [{ max: '4' }, /more than the ladder's 3 rungs/],
    [{ max: '1' }, /--max-attempts takes a whole number from 2 to 8/], [{ ladder: ['opus-high', 'pro-high'] }, /pro-high is not a current Router profile/], [{ initiative: 'not an id' }, /is not a task id/]]) {
    const refused = grant(empty(t), 'bugbash', ...bugbashFlags(over));
    assert.equal(refused.status, 1, JSON.stringify(over));
    assert.match(refused.stderr, why);
  }
});

test('withdrawn bugbash exception stops the next rung', (t) => {
  // From the operator's terminal: a later record replaces the earlier at once, withdraw ends it; both keep their history.
  const f = empty(t);
  granted(f, 'bugbash', ...bugbashFlags());
  granted(f, 'bugbash', ...bugbashFlags({ max: '2', reference: 'operator: fewer attempts' }));
  assert.deepEqual(JSON.parse(readFileSync(join(f.stores, 'bugbash-exceptions.json'), 'utf8')).map((r) => [r.id, r.maxAttempts]), [['bugbash-2', 2]]);
  granted(f, 'withdraw', 'bugbash', 'bugbash-2', '--reference', 'operator: stop the ladder');
  assert.deepEqual(JSON.parse(readFileSync(join(f.stores, 'bugbash-exceptions.json'), 'utf8')), []);
  assert.deepEqual(historyLines(f).map((l) => [l.action, l.id]), [['grant', 'bugbash-1'], ['grant', 'bugbash-2'], ['withdraw', 'bugbash-2']]);
  // A drain climbing the ladder: two rungs failed, the exception is withdrawn, and the third rung does not start.
  const g = ladderProject(t);
  const ex = g.except();
  const route = () => recoveryRoute({ main: g.main, task: 'BF-BUGBASHBUG01', artifact: g.artifact(), dir: g.wt, decision: g.decision, activation: g.activation, env: g.env, gatesFor: g.gatesFor });
  for (const n of [1, 2]) {
    const { decision } = route();
    beginRouted({ main: g.main, task: 'BF-BUGBASHBUG01', artifact: g.artifact(), id: `r${n}`, choice: decision.choice, acceptance: g.acceptance, branch: 'fix', grant: 'grant', recovery: decision.recovery, rung: decision.bugbash?.rung ?? null, env: g.env });
    completeAttempt({ main: g.main, artifact: g.artifact(), id: `r${n}`, failure: { verified: true, class: 'local-code-error' }, pending_ci: false, usage: { cost_usd: 1 } });
  }
  const allowed = route().decision;
  assert.equal(allowed.recovery.rung, 3, 'rung 3 was allowed until the withdrawal');
  g.withdraw(ex.id);
  const after = route().decision;
  assert.deepEqual([after.outcome, after.reasons[0].detail], ['held', 'two worker attempts used; operator report required']);
  // The decision made before the withdrawal cannot start its rung either: the launch re-reads the exception.
  assert.throws(() => beginRouted({ main: g.main, task: 'BF-BUGBASHBUG01', artifact: g.artifact(), id: 'r3', choice: allowed.choice, acceptance: g.acceptance, branch: 'fix', grant: 'grant', recovery: allowed.recovery, env: g.env }),
    /two worker attempts used/);
});
