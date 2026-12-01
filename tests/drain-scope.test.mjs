// orbit drain's scope and outcomes (T-MW1M7LR0RHTS, docs/DRAIN.md): which tasks a drain may start (the initiative's
// members plus the tasks its own agents minted), and where each ends up in the report. Each test runs ops/drain.mjs
// as a child process over the scratch project of tests/helpers/drain-fixture.mjs. A stub agent mints with the
// project's real backlog CLI, under the environment the loop gave its dispatch, so the origin it stamps is the
// one a real agent's mint would carry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ledger, lint, parseTask } from '../ops/backlog_cli.mjs';
import { classify, scopeOf } from '../ops/drain.mjs';
import { drainProject, outcomes } from './helpers/drain-fixture.mjs';

const report = (r) => JSON.parse(r.stdout);
const titled = (p, title) => ledger(p.b).all.find((x) => x.title === title);

test('a mint under ORBIT_DRAIN_ID is stamped with the drain, and joins its scope once it is on the base', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ mint: 'A prerequisite the agent found', body: '## Found work\n- A prerequisite the agent found: minted\n\n## Lesson\nLesson: none\n' }] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  const out = report(r);

  // The task the agent minted, as the base branch now holds it: closed by the dispatch that folded it in.
  const minted = titled(p, 'A prerequisite the agent found');
  assert.deepEqual(minted.origin, { by: 'agent', via: 'drain', drain: p.en.toLowerCase() });
  assert.match(readFileSync(join(p.main, minted.file), 'utf8'), new RegExp(`^origin: \\{ by: agent, via: drain, drain: ${p.en.toLowerCase()} \\}$`, 'm'), 'one line');
  assert.deepEqual(lint(p.b).filter((e) => e.includes('origin')), [], 'lint accepts the drain origin');
  assert.equal(minted.status, 'DONE');

  assert.deepEqual(out.counts, { members: 1, folded_in: 1, landed: 2, blocked: 0, failed: 0, pending: 0 });
  assert.deepEqual(out.landed.map((x) => [x.id, x.scope]), [[p.ids.a, 'member'], [minted.id, 'folded-in']]);
  assert.deepEqual(p.attempts().map((a) => a.task), [p.ids.a, minted.id], 'the folded-in task was dispatched after the member landed');
  assert.equal(out.complete, true);
  // Found work, as the agent listed it in its pull request.
  assert.deepEqual(out.found, [{ task: p.ids.a, source: 'pull request', lines: ['A prerequisite the agent found: minted'] }]);
});

test('an out-of-scope dependency that is not DONE blocks its member, with the dependency named', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'elsewhere', outside: true }, { key: 'm', deps: ['elsewhere'] }, { key: 'free' }] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 1, 'the drain ends, and says it is not complete');
  const out = report(r);
  assert.deepEqual(outcomes(p, out), { landed: ['free'], blocked: ['m'], failed: [], pending: [] });
  assert.deepEqual(p.attempts().map((a) => p.key(a.task)), ['free'], 'neither the member nor the task outside the scope is launched');
  const [reason] = out.blocked[0].reasons;
  assert.equal(reason.code, 'unmet_dependencies');
  assert.deepEqual(reason.dependencies, [p.ids.elsewhere]);
  assert.equal(reason.detail, `${p.ids.elsewhere} TODO: outside this drain's scope`);
  assert.match(readFileSync(join(p.dir, 'REPORT.md'), 'utf8'), new RegExp(`unmet_dependencies: ${p.ids.elsewhere} TODO: outside this drain's scope`));
});

test('a DONE dependency archived one folder down archive/ is met: its member launches and lands', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'old', outside: true }, { key: 'm', deps: ['old'] }] });
  const file = ledger(p.b).all.find((x) => x.id === p.ids.old).file;
  const from = join(p.main, file), name = basename(file);
  writeFileSync(from, readFileSync(from, 'utf8').replace(/^status: TODO$/m, 'status: DONE'));
  mkdirSync(join(p.b.dir, 'archive', '2026-10'), { recursive: true });
  renameSync(from, join(p.b.dir, 'archive', '2026-10', name));
  p.git('-C', p.main, 'add', '-A'); p.git('-C', p.main, 'commit', '-q', '-m', 'archive old by month');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  const out = report(r);
  assert.deepEqual(outcomes(p, out), { landed: ['m'], blocked: [], failed: [], pending: [] });
  assert.ok(!(out.blocked ?? []).some((b) => b.reasons?.some((x) => x.code === 'unmet_dependencies')));
});

test('the four outcomes: every member and folded-in task is under exactly one, with its evidence', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'elsewhere', outside: true }, { key: 'lands' }, { key: 'waits', deps: ['elsewhere'] }, { key: 'fails' }] });
  p.plan({
    lands: [{ cost: 2.25, final: 'done\n\n## Found work\n- the report could name the slowest task\n' }],
    // Its mint stays on a branch that never lands.
    fails: [{ land: false, mint: 'Found on a branch that did not land', exit: 1, cost: 4 }, { land: false, exit: 1, cost: 1 }],
  });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 1);
  const out = report(r);
  assert.deepEqual(outcomes(p, out), { landed: ['lands'], blocked: ['waits'], failed: ['fails'], pending: [out.pending[0].id] });
  const all = [...out.landed, ...out.blocked, ...out.failed].map((x) => x.id).sort();
  assert.deepEqual(all, [p.ids.lands, p.ids.waits, p.ids.fails].sort(), 'each member once');

  // landed: DONE on the base and merged by gh, with what its run recorded.
  const [landed] = out.landed;
  assert.equal(landed.status, 'DONE');
  assert.equal(landed.merged, true);
  assert.deepEqual(landed.evidence.map((e) => [e.attempt, e.outcome, e.provider, e.model, e.cost_usd, e.context_pct]), [[1, 'landed', 'claude', 'stub-model', 2.25, 12]]);
  // failed: routed after two attempts, with both run folders and their evidence.
  const [failed] = out.failed;
  assert.equal(failed.attempts, 2);
  assert.equal(failed.run_folders.length, 2);
  assert.deepEqual(failed.evidence.map((e) => [e.exit_code, e.cost_usd]), [[1, 4], [1, 1]]);
  assert.equal(failed.route.class, 'ops');
  // pending: minted by a drain agent, on a branch that has not landed.
  assert.deepEqual(out.pending.map((x) => [x.title, x.minted_by, x.branch]), [['Found on a branch that did not land', p.ids.fails, `feat/${p.ids.fails.toLowerCase()}`]]);
  assert.equal(titled(p, 'Found on a branch that did not land'), undefined, 'the base does not have it, so it is not in scope');
  // found work from a final message, where no pull request body lists any
  assert.deepEqual(out.found, [{ task: p.ids.lands, source: 'final message', lines: ['the report could name the slowest task'] }]);
  assert.equal(out.spend_usd, 7.25);
  assert.deepEqual([out.limit_warnings, out.holds], [[], []]);

  const text = readFileSync(join(p.dir, 'REPORT.md'), 'utf8');
  for (const heading of ['## Landed (1)', '## Blocked (1)', '## Failed (1)', '## Pending (1)', '## Found work (1)', '## Limit warnings (0)', '## Holds (0)']) assert.ok(text.includes(heading), heading);
  assert.match(text, /grant_sha256 [0-9a-f]{64}/);
});

test('fold-in is bounded by the stamp: another drain\'s mint and the operator\'s own task stay out of scope', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' },
    { key: 'other', outside: true, origin: { by: 'agent', via: 'drain', drain: 'en-000000000000' } }, { key: 'byhand', outside: true }] });
  const check = await p.drain(['--check', '--json']);
  assert.deepEqual(report(check).scope, { members: [p.ids.a], folded_in: [], missing: [] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(p.attempts().map((a) => p.key(a.task)), ['a']);
  assert.deepEqual(report(r).counts, { members: 1, folded_in: 0, landed: 1, blocked: 0, failed: 0, pending: 0 });
});

test('folded-in tasks outnumbering the members warn and carry on; with --hard they stop launches', async (t) => {
  const steps = { a: [{ mint: ['First thing found', 'Second thing found'] }] };
  const warn = drainProject(t, { tasks: [{ key: 'a' }] });
  warn.plan(steps);
  let r = await warn.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  let out = report(r);
  assert.deepEqual(out.counts, { members: 1, folded_in: 2, landed: 3, blocked: 0, failed: 0, pending: 0 }, 'a warning: both are still launched');
  assert.deepEqual(warn.log('limit-warning').map((e) => [e.kind, e.hard]), [['fold-in', false]]);
  assert.match(out.limit_warnings[0].detail, /2 folded-in task\(s\) outnumber the initiative's 1 member\(s\)/);
  assert.match(readFileSync(join(warn.dir, 'REPORT.md'), 'utf8'), /fold-in: 2 folded-in task\(s\) outnumber the initiative's 1 member\(s\)\n/);

  const hard = drainProject(t, { tasks: [{ key: 'a' }] });
  hard.plan(steps);
  r = await hard.drain(['--hard', '--json']);
  assert.equal(r.status, 1);
  out = report(r);
  assert.equal(out.ended_by, 'hard-limit');
  assert.deepEqual(hard.attempts().map((a) => hard.key(a.task)), ['a'], 'neither folded-in task is launched');
  assert.deepEqual(out.blocked.map((b) => [b.scope, b.reasons.map((x) => x.code)]), [['folded-in', ['hard_limit']], ['folded-in', ['hard_limit']]]);
  assert.match(out.blocked[0].reasons[0].detail, /fold-in \(2 folded-in task\(s\) outnumber the initiative's 1 member\(s\)\)/);
});

// ── the scope rule, over rows in the shape the ledger gives ──

test('scopeOf: members come from the delivery map (depends_on and linked task files), folded-in tasks in mint order, the initiative never', () => {
  const row = (id, extra = {}) => ({ id, title: id, status: 'TODO', points: 1, depends_on: [], summary: '', archived: false, file: `backlog/${id.toLowerCase()}.md`, origin: { by: 'operator' }, ...extra });
  const mine = { by: 'agent', via: 'drain', drain: 'en-aaaaaaaaaaaa' };
  const all = [
    row('EN-AAAAAAAAAAAA', { depends_on: ['T-000B00000000'], summary: 'See [the other](t-000a00000000.md) and [itself](en-aaaaaaaaaaaa.md).' }),
    row('T-000A00000000'), row('T-000B00000000'),
    row('T-000D00000000', { origin: mine }), row('BF-000C00000000', { origin: mine, status: 'DONE', archived: true }),
    row('T-000E00000000', { origin: { ...mine, drain: 'en-bbbbbbbbbbbb' } }),
  ];
  const scope = scopeOf(all, 'EN-AAAAAAAAAAAA');
  assert.deepEqual(scope.members, ['T-000B00000000', 'T-000A00000000'], 'reference order: depends_on, then the links');
  assert.deepEqual(scope.folded, ['BF-000C00000000', 'T-000D00000000'], 'this drain\'s mints, archived ones too, in mint order');
  assert.deepEqual(scope.missing, []);
  assert.equal(scopeOf(all, 'EN-ZZZZZZZZZZZZ'), null);
  assert.deepEqual(scopeOf([row('EN-AAAAAAAAAAAA', { depends_on: ['T-ZZZZZZZZZZZZ'] })], 'EN-AAAAAAAAAAAA').missing, ['T-ZZZZZZZZZZZZ']);
});

test('nested closure waits only for its open member, then launches once; ordinary WONTFIX dependency stays blocked', async t => {
  const p = drainProject(t, { workers: 1, tasks: [
    { key: 'terminal', outside: true, status: 'WONTFIX' }, { key: 'open' },
    { key: 'closure', deps: ['terminal', 'open'] }, { key: 'ordinary', deps: ['terminal', 'open'] },
  ] });
  const closure = ledger(p.b).all.find(r => r.id === p.ids.closure);
  const file = join(p.main, closure.file);
  writeFileSync(file, readFileSync(file, 'utf8').replace(/^status: TODO$/m, 'status: TODO\ntags: [initiative-closure]'));
  p.git('-C', p.main, 'add', closure.file); p.git('-C', p.main, 'commit', '-q', '-m', 'opt closure into terminal members');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  const check = await p.drain(['--check', '--json']);
  assert.equal(check.status, 0, check.stderr);
  const planned = report(check);
  assert.deepEqual(Object.fromEntries(planned.tasks.map(s => [p.key(s.id), s.state])), { open: 'free', closure: 'waiting', ordinary: 'blocked' });
  assert.ok(!planned.scope.members.includes(p.ids.terminal));
  assert.equal(planned.compiled.result, 'ORDER', JSON.stringify(planned.compiled));
  assert.deepEqual(planned.compiled.order, [p.ids.open, p.ids.closure]);
  const result = await p.drain(['--workers', '1', '--json']);
  assert.equal(result.status, 1, result.stderr);
  const out = report(result);
  assert.deepEqual(outcomes(p, out), { landed: ['closure', 'open'], blocked: ['ordinary'], failed: [], pending: [] });
  assert.deepEqual(p.calls().map(c => p.key(c.task)), ['open', 'closure']);
  assert.deepEqual(p.attempts().map(a => [p.key(a.task), a.attempt]), [['open', 1], ['closure', 1]]);
  assert.equal(out.blocked[0].attempts, 0);
  assert.deepEqual(out.blocked[0].reasons[0].dependencies, [p.ids.terminal]);
  assert.match(out.blocked[0].reasons[0].detail, /WONTFIX: outside this drain's scope/);
  assert.equal(ledger(p.b).statusOf(p.ids.terminal), 'WONTFIX');
});


test('WONTFIX closure parity: drain retains an adapter dependency refusal when default edges are satisfied', () => {
  const task = { id: 'EN-TEST00000001', status: 'TODO', owner: 'agent', tags: ['initiative-closure'], depends_on: ['BF-TEST00000002'],
    kind: 'docs', acceptance_criteria: ['docs-accurate', 'suite-green'].map(covers => ({ covers, check: { command: 'true' } })) };
  const refusal = { code: 'unmet_dependencies', detail: 'adapter still requires the member DONE' };
  const states = classify({ scope: { members: [task.id], folded: [] }, rows: [task], statusOf: () => 'WONTFIX',
    rule: () => ({ free: false, reasons: [refusal] }) });
  assert.equal(states.get(task.id).state, 'blocked');
  assert.deepEqual(states.get(task.id).reasons, [refusal]);
});
