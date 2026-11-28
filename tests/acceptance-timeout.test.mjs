// Real audit/lint entry points, isolated task files and controlled check subprocesses.
// Only the slow criterion command is a fixture; validation, execution and evidence are production code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { readPidFile } from './helpers/pid-file.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { endPids } from './helpers/owned-processes.mjs';
import { exited } from './helpers/probe.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = join(ROOT, 'ops/backlog_cli.mjs');
const AUDIT = join(ROOT, 'ops/acceptance_evidence.mjs');
const ID = 'T-000000000001';
// Leave room for Node startup under load; five seconds is still below lint's ten-second default.
const TIMEOUT_S = 5;
const WORK_MS = 60_000;
const quote = value => `'${String(value).replaceAll("'", "'\\''")}'`;
const criterion = (id, check, covers) => ({ id, text: `Criterion ${id}`, ...(check ? { check } : {}), ...(covers ? { covers } : {}) });
const task = criteria => ({ id: ID, title: 'Bounded checks', status: 'TODO', kind: 'feature', acceptance_criteria: criteria });
const diagnostic = 'acceptance_criteria[0].check.timeout_s: an integer from 1 through 900';

// Dynamic import keeps the CLI regressions runnable on the parent, where this new policy module is absent.
for (const [name, check] of [
  ['omitted budget', { command: 'true', expected_exit: 0 }],
  ['missing check', undefined],
  ['minimum budget', { command: 'true', timeout_s: 1 }],
  ['maximum budget', { command: 'true', timeout_s: 900 }],
]) test(`budget validation accepts ${name} in a real task shape`, async () => {
  const { checkTimeoutErrors } = await import('../lib/check-timeout.mjs');
  assert.deepEqual(checkTimeoutErrors(task([criterion('AC1', check)])), []);
});

const invalid = [
  ['fractional', 1.5], ['numeric string', '2'], ['nonnumeric', 'soon'], ['zero', 0],
  ['negative', -1], ['above cap', 901], ['null', null], ['boolean', true],
  ['array', [1]], ['object', {}], ['infinite', Infinity], ['NaN', NaN],
];
for (const [name, timeout_s] of invalid) test(`budget validation rejects ${name} values in a real task shape`, async () => {
  const { checkTimeoutErrors } = await import('../lib/check-timeout.mjs');
  assert.deepEqual(checkTimeoutErrors(task([criterion('AC1', { command: 'true', timeout_s })])), [diagnostic]);
});

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-check-timeout-')));
  const root = join(base, 'repo'), home = join(base, 'home');
  mkdirSync(root); mkdirSync(home);
  const pids = [];
  t.after(async () => {
    // The pids are grandchildren read from their files, published by rename, not children whose exit can be awaited:
    // endPids ends them and waits until they are gone before the folder goes.
    await endPids(pids.map((file) => readPidFile(file)).filter((pid) => pid !== null));
    rmSync(base, { recursive: true, force: true });
  });
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_') && k !== 'GITHUB_ACTIONS')),
    HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Timeout Test\n email = timeout@example.invalid\n[commit]\n gpgsign = false\n');
  const git = (...args) => {
    const r = spawnExited('git', args, { cwd: root, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'main'); hermeticGit(root);
  mkdirSync(join(root, 'bin'));
  writeFileSync(join(root, 'bin/backlog'), `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(CLI)} "$@"\n`, { mode: 0o755 });
  writeFileSync(join(root, 'bin/npm'), '#!/bin/sh\ntouch suite-ran\n', { mode: 0o755 });
  env.PATH = `${join(root, 'bin')}:${env.PATH}`;
  adoptFixture(root, { chain: false, adapter: false, extra: { commands: {},
    backlog: { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' } } });
  git('add', '-A'); git('commit', '-qm', 'fixture');
  const baseRev = git('rev-parse', 'HEAD');
  const writeTask = (criteria, closed = false) => {
    rmSync(join(root, 'backlog', closed ? '' : 'archive', 't-000000000001.md'), { force: true });
    const dir = join(root, 'backlog', closed ? 'archive' : '');
    mkdirSync(dir, { recursive: true });
    const fm = { ...task(criteria), status: closed ? 'DONE' : 'TODO' };
    writeFileSync(join(dir, 't-000000000001.md'), `---\n${JSON.stringify(fm)}\n---\nTimeout fixture.\n`);
  };
  const run = (script, args) => spawnExited(process.execPath, [script, ...args], { cwd: root, env, encoding: 'utf8', timeout: 30_000 });
  const ready = () => {
    const missing = pids.map(file => file.replace(/\.pid$/, '.ready')).filter(file => !existsSync(file));
    assert.equal(missing.length, 0, `criterion fixture descendants not ready before the budget: ${missing.map(file => basename(file)).join(', ')} missing`);
  };
  let serial = 0;
  const audit = (criteria, args = []) => {
    writeTask(criteria, true);
    git('add', '-A'); git('commit', '-qm', `checks ${++serial}`);
    const head = git('rev-parse', 'HEAD'), out = join(base, `evidence-${serial}.json`);
    const result = run(AUDIT, ['--base', baseRev, '--head', head, '--out', out, ...args]);
    const report = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null; // safety-allow: the audit ran under spawnSync, so it had exited before the read
    if (report?.records.some(record => record.criteria.some(c => c.outcome === 'timeout'))) ready();
    return { result, report, record: report?.records[0], head, baseRev };
  };
  const lint = (criteria, args = []) => {
    writeTask([
      criterion('BEHAVIOUR', { command: 'exit 1' }, 'behaviour-test'),
      criterion('DOCS', { command: 'exit 1' }, 'docs-updated'),
      criterion('SUITE', { command: 'npm test', timeout_s: 1 }, 'suite-green'),
      ...criteria,
    ]);
    const result = run(CLI, ['lint', '--run-checks', '--json', ...args]);
    if (/check timed out:/.test(result.stdout)) ready();
    return result;
  };
  // Regression delays model runtime startup and the pid-to-activity gap; Infinity never becomes ready.
  const worker = (name, delay, { pause = 0, startup = 0 } = {}) => {
    pids.push(join(root, `${name}.pid`));
    writeFileSync(join(root, `${name}.cjs`), `const fs = require('node:fs');
${startup ? `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${startup});\n` : ''}
fs.writeFileSync('${name}.pid.next', String(process.pid));
fs.renameSync('${name}.pid.next', '${name}.pid');
${pause ? `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${pause});\n` : ''}
fs.writeFileSync('${name}.activity', 'x');
const tick = setInterval(() => fs.appendFileSync('${name}.activity', 'x'), 20);
setTimeout(() => { clearInterval(tick); fs.writeFileSync('${name}.finished', 'yes'); }, ${delay});
fs.writeFileSync('${name}.ready', '');
`);
    // Keep sh and its owned child alive so killing only sh would leave a visible survivor.
    return `${quote(process.execPath)} ${quote(`${name}.cjs`)} & wait`;
  };
  const exists = file => existsSync(join(root, file));
  const read = file => readFileSync(join(root, file), 'utf8');
  const stopped = async name => {
    assert.equal(exists(`${name}.activity`), true, 'the owned child started');
    const before = read(`${name}.activity`);
    await new Promise(resolve => setTimeout(resolve, 200));
    assert.equal(read(`${name}.activity`), before, 'the owned child stopped writing');
    assert.ok(exited(read(`${name}.pid`).trim(), { env }), 'owned child still live');
    assert.equal(exists(`${name}.finished`), false, 'the timed-out command did not complete');
  };
  return { root, audit, lint, worker, exists, read, stopped };
}

test('audit honors a declared budget beyond a shortened default and writes revision and suite provenance', t => {
  const p = project(t);
  const command = p.worker('focused', 600);
  const { result, report, record, head, baseRev } = p.audit([
    criterion('FOCUSED', { command, timeout_s: 3 }),
    criterion('SUITE', { command: 'npm test', timeout_s: 1 }, 'suite-green'),
  ], ['--timeout', '0.2', '--suite-job', 'test', '--suite-shard', '1/3', '--suite-aggregate', 'ci-ok']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(report.timeout_s, 0.2);
  assert.equal(record.criteria[0].outcome, 'pass');
  assert.equal(record.criteria[0].timeout_s, 3);
  assert.equal(record.criteria[0].exit, 0);
  assert.equal(record.criteria[0].timed_out, false);
  assert.ok(record.criteria[0].duration_ms >= 600);
  assert.equal(p.read('focused.finished'), 'yes');
  assert.equal(record.disposition, 'accepted');
  assert.equal(record.tested_rev, head);
  assert.equal(record.base_rev, baseRev);
  assert.deepEqual(record.requested, { base: baseRev, head });
  assert.deepEqual(record.criteria[1].covered_by, { job: 'test', shard: '1/3', aggregate: 'ci-ok', rev: head, env: {}, proof: 'dependency' });
  assert.equal(p.exists('suite-ran'), false);
});

test('audit omission keeps its default and budgets never execute missing or uncovered suite checks', t => {
  const p = project(t);
  const { result, report, record } = p.audit([
    criterion('DEFAULT', { command: 'true' }),
    criterion('MISSING'),
    criterion('EMPTY', { command: '', timeout_s: 900 }),
    criterion('SUITE', { command: 'npm test', timeout_s: 900 }),
    criterion('NEAR', { command: 'npm test && touch near-ran', timeout_s: 900 }),
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(report.timeout_s, 120);
  assert.equal(record.criteria[0].timeout_s, 120);
  assert.deepEqual(record.criteria.map(c => c.outcome), ['pass', 'no-check', 'no-check', 'uncovered', 'uncovered']);
  assert.ok(record.criteria.slice(1).every(c => c.timeout_s === undefined));
  assert.equal(record.disposition, 'not-accepted');
  assert.equal(p.exists('suite-ran'), false);
  assert.equal(p.exists('near-ran'), false);
});

test('audit omission honors the caller timeout, records failure and stops owned children', async t => {
  const p = project(t);
  const { result, report, record } = p.audit([criterion('DEFAULT', { command: p.worker('default', WORK_MS) })], ['--timeout', String(TIMEOUT_S)]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(report.timeout_s, TIMEOUT_S);
  assert.equal(record.criteria[0].timeout_s, TIMEOUT_S);
  assert.equal(record.criteria[0].outcome, 'timeout');
  assert.equal(record.disposition, 'not-accepted');
  await p.stopped('default');
});

test('audit exceeding an explicit budget records timeout, never pass, and stops owned children', async t => {
  const p = project(t);
  const { result, record } = p.audit([criterion('SLOW', { command: p.worker('slow', WORK_MS), timeout_s: TIMEOUT_S })]);
  assert.equal(result.status, 0, result.stdout + result.stderr, 'criterion failure retains the advisory audit exit policy');
  assert.equal(record.criteria[0].timeout_s, TIMEOUT_S);
  assert.equal(record.criteria[0].outcome, 'timeout');
  assert.equal(record.criteria[0].timed_out, true);
  assert.equal(record.criteria[0].exit, null);
  assert.equal(record.disposition, 'not-accepted');
  assert.match(result.stdout, new RegExp(`timed out after ${TIMEOUT_S} s`));
  await p.stopped('slow');
});

test('a timed-out check tolerates delayed descendant startup', async t => {
  const p = project(t);
  const { result, record } = p.audit([criterion('SLOW', {
    // Model runtime startup as well as the required pid-to-activity gap, even on an idle host.
    command: p.worker('slow', WORK_MS, { startup: 750, pause: 500 }), timeout_s: TIMEOUT_S,
  })]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(record.criteria[0].outcome, 'timeout');
  await p.stopped('slow');
});

test('a timed-out check reports a descendant not ready before the budget', t => {
  const p = project(t);
  assert.throws(() => p.audit([criterion('SLOW', {
    command: p.worker('slow', WORK_MS, { pause: Infinity }), timeout_s: TIMEOUT_S,
  })]), /criterion fixture descendants not ready before the budget: slow\.ready missing/);
  assert.equal(p.exists('slow.activity'), false, 'the child never published its activity');
  assert.ok(exited(p.read('slow.pid').trim()), 'owned child still live');
  assert.equal(p.exists('slow.finished'), false, 'the timed-out command did not complete');
});

for (const [name, timeout_s] of invalid.filter(([, value]) => typeof value !== 'number' || Number.isFinite(value))) {
  test(`audit and lint reject ${name} budgets before any task command runs`, t => {
    const p = project(t);
    const checks = [criterion('EARLIER', { command: 'touch earlier-ran' }), criterion('INVALID', { command: 'touch invalid-ran', timeout_s })];
    const { result, report } = p.audit(checks);
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stderr, /check\.timeout_s: an integer from 1 through 900/);
    assert.equal(report, null, 'an invalid audit does not publish passing evidence');
    const lint = p.lint(checks);
    assert.equal(lint.status, 1, lint.stdout + lint.stderr);
    const errors = JSON.parse(lint.stdout);
    assert.equal(errors.ok, false);
    assert.match(errors.errors.join('\n'), /check\.timeout_s: an integer from 1 through 900/);
    assert.equal(p.exists('earlier-ran'), false);
    assert.equal(p.exists('invalid-ran'), false);
  });
}

test('lint accepts a focused check beyond its unchanged ten-second default inside its override', { timeout: 30_000 }, t => {
  const p = project(t);
  const result = p.lint([criterion('FOCUSED', { command: p.worker('lint-long', 11_000), timeout_s: 15 })], ['--strict']);
  assert.equal(result.status, 1, result.stdout + result.stderr, 'strict reports an already-passing check');
  assert.deepEqual(JSON.parse(result.stdout), { ok: false, data: [`check already passes: ${ID} FOCUSED`] });
  assert.equal(p.read('lint-long.finished'), 'yes');
  assert.equal(p.exists('suite-ran'), false);
});

test('lint applies a shorter budget, stops owned children and continues with unchanged default and skip rules', async t => {
  const p = project(t);
  const result = p.lint([
    criterion('SLOW', { command: p.worker('lint-slow', WORK_MS), timeout_s: TIMEOUT_S }),
    criterion('DEFAULT', { command: p.worker('lint-default', 1200) }),
    criterion('MISSING'),
    criterion('EMPTY', { command: '', timeout_s: 1 }),
    criterion('TAGGED', { command: 'touch tagged-ran', timeout_s: 900 }, 'suite-green'),
    criterion('NEAR', { command: 'npm test && touch near-ran', timeout_s: 900 }),
  ]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { ok: true, data: [`check timed out: ${ID} SLOW`, `check already passes: ${ID} DEFAULT`] });
  assert.equal(p.read('lint-default.finished'), 'yes');
  for (const name of ['suite-ran', 'tagged-ran', 'near-ran']) assert.equal(p.exists(name), false);
  await p.stopped('lint-slow');
});
