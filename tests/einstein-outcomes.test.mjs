import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const orbit = resolve('bin/orbit');
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'einstein-outcomes-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'repo'), home = join(root, 'home'), state = join(root, 'state'), ideas = join(root, 'ideas');
  for (const dir of [main, home, join(state, 'einstein')]) mkdirSync(dir, { recursive: true });
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@localhost.invalid', GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@localhost.invalid', ORBIT_STATE_DIR: state, ORBIT_IDEAS: ideas };
  spawnSync('git', ['init', '-q', main], { env }); hermeticGit(main);
  spawnSync('git', ['-C', main, 'commit', '--allow-empty', '-qm', 'fixture'], { env });
  adoptFixture(main, { chain: false, adapter: false, extra: { backlog: { dir: 'backlog', cli: 'ops/backlog_cli.mjs', operator: 'operator' }, paths: { ideas, worktrees: join(root, 'wt') } } });
  mkdirSync(join(main, 'ops')); writeFileSync(join(main, 'ops', 'backlog_cli.mjs'), '// fixture CLI boundary\n');
  mkdirSync(join(main, 'backlog', 'archive'), { recursive: true });
  const proposal = id => ({ id, title: id, lens: 'verification-gaps', family: 'checks', statement: 'Observed omission', hypothesis: 'Missing input', test_result: 'raw trace', impact: 'one check', confidence: 'high', rank: 1, solutions: [], verdict: 'solution unknown: investigate' });
  const note = (run, problems) => {
    const dir = join(ideas, 'einstein', run); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'PROPOSALS.md'), `---\nrun: ${run}\nlenses: [verification-gaps]\n---\n## Scan\nRaw sources\n## Problems\n\`\`\`yaml\n${stringify(problems)}\`\`\`\n## Refutations\nRaw refutations\n## Socrates\nFindings\n`);
  };
  const save = (name, value) => writeFileSync(join(state, 'einstein', name + '.json'), JSON.stringify(value));
  const task = (id, status, actuals, archived = false, originRun = 'run-one') => writeFileSync(join(main, 'backlog', ...(archived ? ['archive'] : []), id.toLowerCase() + '.md'), `---\n${stringify({ id, status, origin: { by: 'agent', via: 'einstein', run: originRun, note: 'PROPOSALS.md' }, ...(actuals ? { actuals } : {}) })}---\nTask\n`);
  const run = (...args) => spawnExited(orbit, ['einstein', 'outcomes', ...args], { cwd: main, env, encoding: 'utf8', timeout: 10000 });
  const file = run => join(ideas, 'einstein', run, 'OUTCOMES.md');
  const read = run => parse(readFileSync(file(run), 'utf8').match(/```yaml\n([\s\S]*)```/)[1]);
  return { root, main, state, ideas, proposal, note, save, task, run, file, read };
}

test('outcomes joins raw verdicts, both actuals shapes, archived and open tasks; reruns replace records', t => {
  const f = fixture(t);
  const falsifier = { command: `touch '${join(f.root, 'must-not-execute')}'`, baseline: '0\nraw: reading', window: 'HEAD abc on 2026-11-01' };
  const problems = Array.from({ length: 7 }, (_, i) => f.proposal('P' + (i + 1)));
  problems[0].falsifier = falsifier; problems[4].falsifier = 'none — requires field evidence';
  f.note('run-one', problems); f.note('no-verdicts', [f.proposal('P1')]);
  f.note('parked-only', [f.proposal('P1')]);
  const ids = ['EN-AAAAAAAAAAAA', 'EN-BBBBBBBBBBBB', 'EN-CCCCCCCCCCCC', 'EN-DDDDDDDDDDDD'];
  const batch = { run: 'batch-one', unit: 2, pr: 123, outcome: 'merged', ci_attempts: 1, cost_usd: 0 };
  const dispatch = { session: '11111111-1111-4111-8111-111111111111', harness: 'codex', cost_usd: 1.2 };
  f.task(ids[0], 'DONE', batch); f.task(ids[1], 'DONE', dispatch);
  f.task(ids[2], 'DONE', { ...batch, pr: 456 }, true); f.task(ids[3], 'TODO');
  f.save('qualified', ids.map((task, i) => ({ run: 'run-one', proposal: 'P' + (i + 1), task })));
  f.save('verdicts', [{ run: 'run-one', proposal: 'P5', verdict: 'parked', reason: 'Need another window\nraw evidence' }, { run: 'run-one', proposal: 'P6', verdict: 'rejected', reason: 'Competing cause confirmed' }, { run: 'parked-only', proposal: 'P1', verdict: 'parked', reason: 'Wait' }]);
  const beforeState = readdirSync(f.state, { recursive: true }).map(p => [p, p.endsWith('.json') ? readFileSync(join(f.state, p), 'utf8') : null]);
  const r = f.run(); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /wrote 2 OUTCOMES.md/);
  const doc = f.read('run-one'), rows = doc.proposals;
  assert.equal(doc.run, 'run-one'); assert.ok(Number.isFinite(Date.parse(doc.date)));
  assert.equal(doc.head, spawnSync('git', ['rev-parse', 'HEAD'], { cwd: f.main, encoding: 'utf8' }).stdout.trim());
  assert.equal(rows.length, 7);
  assert.deepEqual(rows[0], { proposal: 'P1', lens: 'verification-gaps', family: 'checks', verdict: 'graduated', reason: 'unknown', task: ids[0], status: 'DONE', actuals: batch, falsifier, readings: [] });
  assert.deepEqual(rows[1].actuals, { ...dispatch, pr: 'unknown', outcome: 'unknown', ci_attempts: 'unknown', run: 'unknown', unit: 'unknown' });
  assert.equal(rows[2].status, 'DONE'); assert.equal(rows[2].actuals.pr, 456);
  assert.equal(rows[3].status, 'TODO'); assert.ok(Object.values(rows[3].actuals).every(v => v === 'unknown'));
  assert.equal(rows[4].verdict, 'parked'); assert.equal(rows[4].reason, 'Need another window\nraw evidence');
  assert.equal(rows[4].falsifier, 'none — requires field evidence');
  assert.equal(rows[5].verdict, 'rejected'); assert.equal(rows[5].reason, 'Competing cause confirmed');
  assert.equal(rows[6].verdict, 'unqualified'); assert.equal(rows[6].falsifier, 'unknown');
  assert.ok(rows.every(p => p.readings.length === 0));
  assert.equal(existsSync(join(f.root, 'must-not-execute')), false);
  assert.equal(existsSync(f.file('no-verdicts')), false);
  assert.equal(f.read('parked-only').proposals[0].reason, 'Wait');
  assert.doesNotMatch(readFileSync(f.file('run-one'), 'utf8'), /not landed/);
  f.task(ids[3], 'DONE', dispatch, true); rmSync(join(f.main, 'backlog', ids[3].toLowerCase() + '.md'));
  assert.equal(f.run().status, 0);
  assert.equal(f.read('run-one').proposals.length, 7); assert.equal(f.read('run-one').proposals[3].status, 'DONE');
  assert.deepEqual(readdirSync(f.state, { recursive: true }).map(p => [p, p.endsWith('.json') ? readFileSync(join(f.state, p), 'utf8') : null]), beforeState);
});

test('outcomes reports corrupt host state and malformed proposals without replacing an existing join', t => {
  const f = fixture(t); f.note('run-one', [f.proposal('P1')]);
  f.save('verdicts', [{ run: 'run-one', proposal: 'P1', verdict: 'parked', reason: 'Wait' }]);
  assert.equal(f.run().status, 0); const before = readFileSync(f.file('run-one'), 'utf8');
  f.save('verdicts', [{ run: 'run-one', proposal: 'P1', verdict: 'parked' }]);
  const bad = f.run(); assert.equal(bad.status, 1); assert.match(bad.stderr, /invalid Einstein verdict state/);
  assert.equal(readFileSync(f.file('run-one'), 'utf8'), before);
  f.save('verdicts', [{ run: 'run-one', proposal: 'P1', verdict: 'parked', reason: 'Wait' }]);
  f.note('run-one', [{ ...f.proposal('P1'), falsifier: 42 }]);
  const malformed = f.run(); assert.equal(malformed.status, 1); assert.match(malformed.stderr, /invalid proposal run run-one: invalid falsifier/);
  assert.equal(readFileSync(f.file('run-one'), 'utf8'), before);
  assert.equal(f.run('--nope').status, 64);
});

test('outcomes keeps missing tasks unknown and refuses a mismatched Einstein back-link', t => {
  const f = fixture(t); f.note('run-one', [f.proposal('P1')]);
  const task = 'EN-AAAAAAAAAAAA'; f.save('qualified', [{ run: 'run-one', proposal: 'P1', task }]);
  assert.equal(f.run().status, 0); assert.equal(f.read('run-one').proposals[0].status, 'unknown');
  f.task(task, 'DONE', { pr: 42 }, false, 'another-run');
  const r = f.run(); assert.equal(r.status, 1); assert.match(r.stderr, /mismatched Einstein origin/);
  assert.equal(f.read('run-one').proposals[0].actuals.pr, 'unknown');
});
