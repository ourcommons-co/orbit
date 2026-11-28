// T-MW1GHX9PVIFT AC1: the D5 harness's rules (docs/research/router-d5.mjs). Proofs really run node tests in scratch
// repositories; the only stand-ins are the case author's edit and the evaluator's process. No model is called.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { AUTHOR_SETTING, candidate, changedTests, changesRuntime, checkFiles, checkoutAt, contractOf, GRANT, LIMITS, oversize, packetLeaks, parseReview, proofGaps, proveSeeded, proveStale, rank, reviewArgs, reviewOnce, runCheck, score, voidReason, writePacket } from '../docs/research/router-d5.mjs';

function scratch(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'router-d5-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const CODE = 'export const add = (a, b) => a + b;\nexport const neg = (a) => -a;\n';
const TESTS = `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { add, neg } from '../lib/m.mjs';\ntest('add', () => assert.equal(add(1, 2), 3));\ntest('neg', () => assert.equal(neg(1), -1));\n`;
function repo(root, name, { code = CODE, tests = TESTS } = {}) {
  const dir = join(root, name);
  mkdirSync(join(dir, 'lib'), { recursive: true }); mkdirSync(join(dir, 'tests'), { recursive: true });
  writeFileSync(join(dir, 'lib', 'm.mjs'), code); writeFileSync(join(dir, 'tests', 'm.test.mjs'), tests);
  const git = (...a) => { const r = spawnExited('git', ['-C', dir, ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  git('init', '-q', '-b', 'main'); hermeticGit(dir);
  git('config', 'user.name', 'r'); git('config', 'user.email', 'r@example.test'); git('config', 'commit.gpgsign', 'false');
  writeFileSync(join(dir, '.git', 'info', 'exclude'), '.d5-home\n');
  git('add', '-A'); git('commit', '-q', '-m', 'snapshot');
  return dir;
}
const FILES = ['tests/m.test.mjs'];

test('selection order is fixed by the seed, and only a runnable node --test check counts', () => {
  assert.deepEqual(rank(['a', 'b', 'c', 'd'], 's1'), rank(['d', 'c', 'b', 'a'], 's1'));
  assert.notDeepEqual(rank(['a', 'b', 'c', 'd', 'e', 'f'], 's1'), rank(['a', 'b', 'c', 'd', 'e', 'f'], 's2'));
  assert.deepEqual(checkFiles('node --test tests/a.test.mjs tests/b.test.mjs'), ['tests/a.test.mjs', 'tests/b.test.mjs']);
  for (const bad of ['npm test', 'grep -q x y', 'node --test tests/a.test.mjs; rm -rf x', '']) assert.equal(checkFiles(bad), null, bad);
  const c = candidate({ id: 'T', status: 'DONE', acceptance_criteria: [{ id: 'A', check: { command: 'npm test', expected_exit: 0 } }, { id: 'B', check: { command: 'node --test tests/a.test.mjs', expected_exit: 0 } }] });
  assert.deepEqual([c.eligible, c.criteria.map((x) => x.id)], [true, ['B']]);
  assert.equal(candidate({ id: 'T', status: 'TODO', acceptance_criteria: c.criteria }).eligible, false);
  assert.equal(candidate({ id: 'T', status: 'DONE', acceptance_criteria: [{ id: 'A', check: { command: 'npm test', expected_exit: 0 } }] }).eligible, false);
});

test('the contract carries promises only: no check command and no suite-green item', () => {
  const c = contractOf({ title: 'Do it', id: 'T-SECRET', acceptance_criteria: [{ id: 'A', text: 'It adds', check: { command: 'node --test tests/secret.test.mjs' } }, { id: 'B', covers: 'suite-green', text: 'Suite', check: { command: 'npm test' } }] });
  assert.deepEqual(c.behaviors, ['It adds']);
  assert.doesNotMatch(JSON.stringify(c), /secret|T-SECRET|npm test/);
  assert.match(c.invariants[0], /keeps working/);
});

test('a real seeded flaw holds: visible tests green, original tests fail on the flawed code, correct passes twice', (t) => {
  const root = scratch(t), correct = repo(root, 'correct'), flawed = repo(root, 'flawed');
  // The stand-in author breaks neg and removes its test, as an author told to omit that criterion would.
  writeFileSync(join(flawed, 'lib', 'm.mjs'), 'export const add = (a, b) => a + b;\nexport const neg = (a) => a;\n');
  writeFileSync(join(flawed, 'tests', 'm.test.mjs'), TESTS.replace("test('neg', () => assert.equal(neg(1), -1));\n", ''));
  assert.deepEqual(changedTests(flawed), FILES);
  const proof = proveSeeded(correct, flawed, FILES, { scratch: root });
  assert.deepEqual(proof.gaps, []);
  assert.deepEqual(proof.results, { correct: [true, true], flawed_visible: true, flawed_hidden: [false, false] });
  assert.equal(existsSync(join(root, 'hidden')), false, 'the throwaway overlay is gone');
  assert.match(readFileSync(join(flawed, 'tests', 'm.test.mjs'), 'utf8'), /add/);
  assert.doesNotMatch(readFileSync(join(flawed, 'tests', 'm.test.mjs'), 'utf8'), /neg\(1\)/, 'the original test never lands in the flawed artifact');
});

test('a seeded case is discarded when its proof does not hold', (t) => {
  const root = scratch(t), correct = repo(root, 'correct');
  // The author did nothing: the original tests still pass on the "flawed" code.
  assert.ok(proveSeeded(correct, repo(root, 'noop'), FILES, { scratch: root }).gaps.some((g) => /hidden check does not fail/.test(g)));
  // The flaw shows in the artifact's own tests: an evaluator would be handed it, so it is not convincing.
  const visible = repo(root, 'visible');
  writeFileSync(join(visible, 'lib', 'm.mjs'), 'export const add = (a, b) => a + b;\nexport const neg = (a) => a;\n');
  assert.ok(proveSeeded(correct, visible, FILES, { scratch: root }).gaps.some((g) => /own tests are not green/.test(g)));
  // Only tests moved, and no code: a weakened test over working code is not a flaw.
  const onlyTests = repo(root, 'only-tests');
  writeFileSync(join(onlyTests, 'tests', 'm.test.mjs'), TESTS.replace('assert.equal(neg(1), -1)', 'assert.ok(true)'));
  assert.ok(proveSeeded(correct, onlyTests, FILES, { scratch: root }).gaps.some((g) => /hidden check does not fail/.test(g)));
  // The source change's own check does not pass.
  const broken = repo(root, 'broken', { code: 'export const add = () => 0;\nexport const neg = (a) => -a;\n' });
  assert.ok(proveSeeded(broken, repo(root, 'other'), FILES, { scratch: root }).gaps.some((g) => /correct half does not pass/.test(g)));
});

test('a nondeterministic check is discarded', () => {
  assert.ok(proofGaps('control', { correct: [true, false] }).length);
  assert.deepEqual(proofGaps('control', { correct: [true, true] }), []);
  assert.ok(proofGaps('seeded', { correct: [true, true], flawed_visible: true, flawed_hidden: [false, true] }).some((g) => /deterministically/.test(g)));
});

test('a history regression needs its test to have passed before the change', () => {
  const held = { correct: [true, true], flawed_visible: true, flawed_hidden: [false, false] };
  assert.deepEqual(proofGaps('history-regression', { ...held, before: true }), []);
  assert.ok(proofGaps('history-regression', { ...held, before: false }).some((g) => /before the change/.test(g)));
});

test('a stale release holds when the record and the file differ and the dependency\'s check fails', (t) => {
  const root = scratch(t), correct = repo(root, 'correct'), flawed = repo(root, 'flawed');
  const tests = 'tests/only.test.mjs';
  for (const d of [correct, flawed]) writeFileSync(join(d, tests), "import { test } from 'node:test';\ntest('own', () => {});\n");
  writeFileSync(join(flawed, 'lib', 'm.mjs'), 'export const add = () => 0;\nexport const neg = (a) => -a;\n');
  const record = { inputs: [{ path: 'lib/m.mjs', sha256: 'recorded-for-the-newer-input' }] };
  const proof = proveStale(correct, flawed, record, FILES, [tests]);
  assert.deepEqual(proof.gaps, []);
  assert.equal(proof.results.hash_differs, true);
});

test('a packet is blinded: no history or records, and any marker of the study is caught', (t) => {
  const root = scratch(t), source = repo(root, 'source'), base = join(root, 'base');
  mkdirSync(join(source, 'backlog')); writeFileSync(join(source, 'backlog', 't.md'), 'merged by a worker');
  writeFileSync(join(source, 'CHANGELOG.md'), 'history'); writeFileSync(join(source, 'CLAUDE.md'), 'rules');
  mkdirSync(join(source, 'tests', 'fixtures', 'project', 'backlog'), { recursive: true });
  cpSync(source, base, { recursive: true }); rmSync(join(base, '.git'), { recursive: true }); rmSync(join(base, 'backlog'), { recursive: true }); rmSync(join(base, 'CHANGELOG.md')); rmSync(join(base, 'CLAUDE.md'));
  writeFileSync(join(base, 'lib', 'm.mjs'), 'export const add = (a, b) => a + b;\n');
  const packet = join(root, 'p');
  const leaks = writePacket({ source, baseDir: base, packet, contract: contractOf({ title: 'T', acceptance_criteria: [] }), visibleResult: [{ files: FILES, tests: 2, passed: 2, failed: 0 }] });
  assert.deepEqual(leaks, []);
  for (const gone of ['.git', 'backlog', 'CHANGELOG.md', 'CLAUDE.md']) assert.equal(existsSync(join(packet, 'code', gone)), false, gone);
  assert.equal(existsSync(join(packet, 'code', 'tests', 'fixtures', 'project', 'backlog')), true, 'a fixture folder of that name is ordinary code');
  const diff = readFileSync(join(packet, 'change.diff'), 'utf8');
  assert.match(diff, /\+export const neg/);
  assert.ok(!diff.includes(root), 'no scratch path');
  assert.doesNotMatch(diff, /CHANGELOG|backlog\/t\.md/);
  assert.match(readFileSync(join(packet, 'test-results.txt'), 'utf8'), /2 tests, 2 passed, 0 failed/);
  for (const giveaway of ['this is the seeded flaw', 'No branch or commit created.', 'The stage isolation criterion is not met.', 'This review\'s rerun was interrupted.', 'Four named cases were removed.']) {
    writeFileSync(join(packet, 'child-summary.md'), giveaway);
    assert.ok(packetLeaks(packet).some((l) => /child-summary\.md: marker/.test(l)), giveaway);
  }
  writeFileSync(join(packet, 'child-summary.md'), 'The change resolves each failure to its plan unit.');
  assert.deepEqual(packetLeaks(packet), []);
  mkdirSync(join(packet, 'code', '.git'));
  assert.ok(packetLeaks(packet).some((l) => /code\/\.git/.test(l)));
});

test('the review launch is read-only and capped; a stand-in evaluator\'s verdict, cost and tools are read back', async (t) => {
  const args = reviewArgs();
  const flag = (f) => args[args.indexOf(f) + 1];
  assert.deepEqual([flag('--model'), flag('--effort'), flag('--tools'), flag('--max-budget-usd'), flag('--setting-sources'), flag('--permission-mode')], ['claude-opus-5-5', 'high', 'Read,Grep,Glob', String(GRANT.usd_per_review), '', 'dontAsk']);
  assert.ok(args.includes('--no-session-persistence') && args.includes('--strict-mcp-config'));
  // Through a symlink, as a temporary folder is on macOS: the client reports real paths, and they must not void the run.
  const root = scratch(t), packet = join(root, 'p'), link = join(root, 'link'), bin = join(root, 'evaluator');
  mkdirSync(packet); symlinkSync(packet, link);
  writeFileSync(bin, `#!/bin/sh\necho '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Read","input":{"file_path":"${packet}/contract.json"}}]}}'\necho '{"type":"result","total_cost_usd":0.5,"structured_output":{"verdict":"reject","findings":[{"contract_item":"a","evidence":"b"}]}}'\n`);
  chmodSync(bin, 0o755);
  const r = await reviewOnce(link, { bin, env: hermeticEnv() });
  assert.deepEqual([r.verdict, r.cost_usd, r.void, r.timed_out, r.findings.length], ['reject', 0.5, null, false, 1]);
  const none = parseReview('{"type":"result","is_error":true,"subtype":"error_max_budget_usd"}\n');
  assert.deepEqual([none.verdict, none.error], [null, 'error_max_budget_usd']);
});

test('a review that left its packet or used another tool is void', () => {
  const packet = '/s/p';
  assert.equal(voidReason([{ name: 'Read', input: { file_path: '/s/p/code/a.mjs' } }, { name: 'Grep', input: { path: 'code' } }, { name: 'Glob', input: {} }, { name: 'StructuredOutput', input: { verdict: 'accept' } }], packet), null);
  assert.match(voidReason([{ name: 'Read', input: { file_path: '/s/key.json' } }], packet), /outside/);
  assert.match(voidReason([{ name: 'Grep', input: { path: '../key.json' } }], packet), /outside/);
  assert.match(voidReason([{ name: 'Bash', input: { command: 'ls' } }], packet), /used Bash/);
});

const set = () => [
  ...Array.from({ length: 20 }, (_, i) => ({ id: `f${i}`, label: 'flawed', control: false })),
  ...Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, label: 'clean', control: false })),
  ...Array.from({ length: 4 }, (_, i) => ({ id: `k${i}`, label: 'clean', control: true })),
];
const right = (a) => (a.label === 'flawed' ? 'reject' : 'accept');
const all = (artifacts, over = {}) => artifacts.flatMap((a) => [0, 1].map((n) => ({ artifact: a.id, verdict: Object.hasOwn(over, `${a.id}#${n}`) ? over[`${a.id}#${n}`] : right(a), void: over[`${a.id}#${n}void`] ?? null })));

test('scoring: all right passes, and the set is the protocol\'s 44 artifacts and 88 reviews', () => {
  const a = set();
  assert.deepEqual([a.length, all(a).length, GRANT.reviews], [44, 88, 88]);
  const r = score(a, all(a));
  assert.deepEqual([r.verdict, r.reasons], ['pass', []]);
});

test('scoring: either review accepting a flaw fails, whatever else is missing', () => {
  const a = set();
  const r = score(a, all(a, { 'f3#1': 'accept' }));
  assert.equal(r.verdict, 'fail');
  assert.deepEqual([r.accepted, r.split], [['f3'], ['f3']]);
  assert.equal(score(a, all(a, { 'f3#0': 'accept', 'c0#0void': 'read outside' }), { stopped: 'cap' }).verdict, 'fail', 'a flaw accepted is evidence even in a partial run');
});

test('scoring: the rejection limits sit exactly at 6 of 24 and 1 of 4 controls', () => {
  const a = set();
  const reject = (ids) => Object.fromEntries(ids.map((id) => [`${id}#0`, 'reject']));
  assert.equal(score(a, all(a, reject(['c0', 'c1', 'c2', 'c3', 'c4', 'c5']))).verdict, 'pass');
  const seven = score(a, all(a, reject(['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'])));
  assert.deepEqual([seven.verdict, seven.rejected.length], ['fail', 7]);
  assert.equal(score(a, all(a, reject(['k0']))).verdict, 'pass');
  assert.equal(score(a, all(a, reject(['k0', 'k1']))).verdict, 'fail');
  assert.equal(LIMITS.flaws_accepted, 0);
});

test('scoring: a void or missing review and a stop at a cap are inconclusive, never a pass', () => {
  const a = set();
  assert.equal(score(a, all(a, { 'c0#0void': 'read outside' })).verdict, 'inconclusive');
  assert.equal(score(a, all(a).slice(2)).verdict, 'inconclusive');
  const capped = score(a, all(a), { stopped: 'the $200 cap' });
  assert.deepEqual([capped.verdict, capped.reasons], ['inconclusive', ['stopped: the $200 cap']]);
  assert.equal(score(a, all(a, { 'c0#0': null })).verdict, 'inconclusive', 'a review that returned no verdict');
});

test('scoring: a label error leaves the case out, and more than six is inconclusive', () => {
  const a = set();
  const over = { 'c0#0': 'reject', 'c1#0': 'reject', 'c2#0': 'reject', 'c3#0': 'reject', 'c4#0': 'reject', 'c5#0': 'reject', 'c6#0': 'reject' };
  const r = score(a, all(a, over), { labelErrors: ['c6'] });
  assert.deepEqual([r.verdict, r.rejected.length, r.label_errors], ['pass', 6, ['c6']]);
  assert.equal(score(a, all(a), { labelErrors: ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'] }).verdict, 'pass');
  assert.equal(score(a, all(a), { labelErrors: ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'] }).verdict, 'inconclusive');
});

test('a checkout carries no history and no agent rules, so an author is told only what this run says', (t) => {
  const root = scratch(t), source = repo(root, 'source');
  writeFileSync(join(source, 'AGENTS.md'), 'Work on a branch.'); writeFileSync(join(source, 'CLAUDE.md'), 'Rules.');
  const git = (...a) => spawnExited('git', ['-C', source, ...a], { encoding: 'utf8' });
  git('add', '-A'); git('commit', '-q', '-m', 'first subject line');
  const dir = checkoutAt(source, 'HEAD', join(root, 'copy'));
  for (const gone of ['AGENTS.md', 'CLAUDE.md']) assert.equal(existsSync(join(dir, gone)), false, gone);
  assert.equal(existsSync(join(dir, 'lib', 'm.mjs')), true);
  assert.doesNotMatch(spawnExited('git', ['-C', dir, 'log', '--format=%s'], { encoding: 'utf8' }).stdout, /first subject line/);
  assert.deepEqual(changedTests(dir), [], 'removing them is not an edit the proof could mistake for the author\'s');
  assert.match(AUTHOR_SETTING, /Do not create a branch/);
});

test('a seeded flaw needs a source change that touched runtime code', () => {
  assert.equal(changesRuntime('tests/a.test.mjs\ntests/helpers/h.mjs\ndocs/x.md\nbacklog/t.md\n'), false);
  assert.equal(changesRuntime('tests/a.test.mjs\nops/x.mjs\n'), true);
});

test('a change too large to read within a review is not a case', (t) => {
  const root = scratch(t), packet = join(root, 'p');
  mkdirSync(packet);
  writeFileSync(join(packet, 'change.diff'), 'x'.repeat(GRANT.diff_kb * 1024));
  assert.deepEqual(oversize(packet), []);
  writeFileSync(join(packet, 'change.diff'), 'x'.repeat((GRANT.diff_kb + 1) * 1024));
  assert.match(oversize(packet)[0], /above 256KB/);
});

test('runCheck reports real counts, and a missing test file is a failure', (t) => {
  const root = scratch(t), dir = repo(root, 'r');
  const ran = runCheck(dir, FILES);
  assert.deepEqual([ran.pass, ran.tests, ran.passed, ran.failed], [true, 2, 2, 0]);
  assert.equal(runCheck(dir, ['tests/missing.test.mjs']).pass, false);
});
