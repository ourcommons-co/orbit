import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const reader = new URL('../chain/run.mjs', import.meta.url).href;
const row = (minute, event, fields) => ({ ts: `2026-11-01T10:${minute}:00Z`, event, session_id: 'historic-session', ...fields });
const unitEnds = [
  row('05', 'unit-end', { unit: 1, pr: 12, merge_sha: 'abc123', closed: ['EN-EXAMPLE'], routed: [], cost_usd: 1.25, usage: { input: 120, cache_creation: 0, cache_read: 0, output: 40 } }),
  row('10', 'unit-end', { unit: 2, pr: null, merge_sha: null, closed: [], routed: ['EN-UNKNOWN'], cost_usd: null }),
];
const runLog = [row('01', 'unit-start', { unit: 1, plan_unit: 'first' }), unitEnds[0], row('06', 'unit-start', { unit: 2, plan_unit: 'second' }), unitEnds[1]];
const programLog = [
  row('00', 'stage-start', { stage: 'delivery' }),
  row('01', 'run-started', { stage: 'delivery', lane: 0, run_id: 'historic-run', attempt: '11111111-1111-4111-8111-111111111111', plan: 'plans/removed/PLAN.md', first_unit: 1, supervisor_pid: 123, supervisor_session_id: 'historic-session' }),
  row('11', 'run-ended', { stage: 'delivery', lane: 0, run_id: 'historic-run', reason: 'operator', units_done: [1, 2], cost_usd: 1.25, cost_unknown: true, uncovered_launches: 1, throttled: 0 }),
  row('12', 'program-stop', { reason: 'operator' }),
];
const program = { program_version: 1, program: 'retired-program', file: 'programs/removed.yaml', created_at: programLog[0].ts, terminal: { reason: 'operator', at: programLog.at(-1).ts } };

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-program-records-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), main = join(root, 'repo');
  for (const dir of [home, main]) mkdirSync(dir);
  const env = { ...withoutOrbitEnv(), HOME: home, CHAIN_REPO_ROOT: main };
  const git = spawnExited('git', ['init', '-q', main], { env, encoding: 'utf8' }); hermeticGit(main, { env });
  assert.equal(git.status, 0, git.stderr);
  adoptFixture(main, { backlog: false, chain: false, adapter: false });
  const runDir = join(main, '.orbit', 'chain', 'historic-run');
  const programDir = join(main, '.orbit', 'programs', 'retired-program');
  for (const [dir, log] of [[runDir, runLog], [programDir, programLog]]) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'log.jsonl'), log.map(e => JSON.stringify(e)).join('\n') + '\n');
  }
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({ run_id: 'historic-run', program: 'retired-program', plan: 'plans/removed/PLAN.md' }));
  writeFileSync(join(programDir, 'program.json'), JSON.stringify(program));
  // No program initialiser, launcher, plan or grant: historical readers must stand alone after retirement.
  const read = () => spawnExited(process.execPath, ['--input-type=module', '-e', `
    import { runsDir, readLog } from ${JSON.stringify(reader)};
    import { readFileSync, readdirSync } from 'node:fs';
    import { join } from 'node:path';
    const root = runsDir();
    const programDir = join(root, '..', 'programs', 'retired-program');
    console.log(JSON.stringify({ root,
      runs: readdirSync(root).map(id => ({ id, entries: readLog(join(root, id)) })),
      program: JSON.parse(readFileSync(join(programDir, 'program.json'), 'utf8')),
      programLog: readLog(programDir) }));
  `], { cwd: main, env, encoding: 'utf8' });
  return { main, runDir, programDir, read };
}

test('retired program history retains unit costs, cycle timestamps and unit-end rows through the investigator readers', t => {
  const f = fixture(t), result = f.read();
  assert.equal(result.status, 0, result.stderr);
  const actual = JSON.parse(result.stdout);
  assert.equal(actual.root, join(f.main, '.orbit', 'chain'));
  assert.deepEqual(actual.program, program);
  assert.deepEqual(actual.programLog, programLog);
  assert.deepEqual(actual.runs, [{ id: 'historic-run', entries: runLog }]);
});

for (const family of ['runDir', 'programDir']) {
  test(`corrupt retired ${family === 'runDir' ? 'run' : 'program'} log reports failure instead of losing history silently`, t => {
    const f = fixture(t);
    writeFileSync(join(f[family], 'log.jsonl'), '{broken}\n' + JSON.stringify(programLog[0]) + '\n');
    const result = f.read();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /invalid run log JSON at line 1/);
    assert.equal(result.stdout, '');
  });
}

test('an interrupted final append preserves all completed historical unit-end rows', t => {
  const f = fixture(t);
  writeFileSync(join(f.runDir, 'log.jsonl'), '{"event":', { flag: 'a' });
  const result = f.read();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).runs, [{ id: 'historic-run', entries: runLog }]);
});
