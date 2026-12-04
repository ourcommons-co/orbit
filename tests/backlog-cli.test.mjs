// Orbit's built-in backlog (ops/backlog_cli.mjs), its mint command and brief (backlog_mint.mjs,
// backlog_mint_brief.mjs), and the close step task_brief.mjs adds for it. Each test runs on a temporary
// git repository; the end-to-end one points a project's backlog.cli at the CLI through a shim, the way a
// project with no backlog system of its own adopts it, and reads it through the real BACKLOG view.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { spawnExited } from './helpers/child-status.mjs';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { actionable, actualsErrors, actualsOf, blockers, create, ledger, lint, newId, parseTask, setKind, setStatus, setType, TASK_FILE, TASK_ID, taskIdsIn, TYPES, unblockers } from '../ops/backlog_cli.mjs';
import { mintBrief } from '../ops/backlog_mint_brief.mjs';
import { section, TEMPLATES } from '../ops/templates.mjs';
import { stringify as stringifyYaml } from 'yaml';
import { sessionActuals } from '../ops/task_actuals.mjs';
import { sandbox, project, checkMapPerformance } from './helpers/backlog-fixture.mjs';
import { backgroundClaudePs, DAEMON, SPARE } from './helpers/claude-bg-ps.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPS = join(ROOT, 'ops');

test('backlog CLI ignores another project’s exported facts in a checkout and its worktree', (t) => {
  // Trusting ORBIT_BACKLOG_DIR without checking ORBIT_MAIN makes lint read an empty foreign directory.
  const p = project(t);
  const other = join(p.base, 'other');
  mkdirSync(other);
  p.git('init', '-q', other); hermeticGit(other);
  Object.assign(p.env, {
    ORBIT_MAIN: other, ORBIT_PROJECT: 'other', ORBIT_BACKLOG_DIR: 'docs/backlog',
    ORBIT_BACKLOG_CLI: 'bin/foreign-backlog', ORBIT_BACKLOG_OPERATOR: 'foreign-operator', ORBIT_BASE: 'staging',
  });
  const wt = join(p.base, 'outside-worktree');
  p.git('-C', p.main, 'worktree', 'add', '-q', '-b', 'task', wt);
  const config = { ...p.config, backlog: { dir: 'backlog', cli: 'bin/worktree-backlog', operator: 'worktree-operator' } };
  writeFileSync(join(wt, 'bin', 'worktree-backlog'), readFileSync(join(wt, 'bin', 'backlog')));
  chmodSync(join(wt, 'bin', 'worktree-backlog'), 0o755);
  writeFileSync(join(wt, '.orbit', 'config.json'), `${JSON.stringify(config)}\n`);
  for (const { cwd, cli, operator } of [
    { cwd: p.main, cli: 'bin/backlog', operator: 'operator' },
    { cwd: wt, cli: 'bin/worktree-backlog', operator: 'worktree-operator' },
  ]) {
    const b = { ...p.b, root: cwd, dir: join(cwd, 'backlog') };
    const task = create(b, { title: 'Local task' });
    const bad = join(b.dir, 't-000000000bad.md');
    writeFileSync(bad, '---\nid: T-000000000BAD\nstatus: TODO\n---\n');
    const invalid = p.cli(['lint'], cwd);
    assert.equal(invalid.status, 1, invalid.stdout);
    assert.match(invalid.stdout, /t-000000000bad\.md: title: required/);
    rmSync(bad);
    const clean = p.cli(['lint'], cwd);
    assert.equal(clean.status, 0, clean.stderr);
    assert.equal(clean.stdout.trim(), 'ok: 1 task file(s) under backlog');
    const shown = p.cli(['show', task.id, '--json'], cwd);
    assert.equal(shown.status, 0, shown.stderr);
    const row = JSON.parse(shown.stdout).data;
    assert.equal(row.title, 'Local task');
    assert.equal(row.close_with, `${cli} done ${task.id}`);
    const routed = p.cli(['route', task.id, 'ops', '--detail', 'Fixture access problem', '--json'], cwd);
    assert.equal(routed.status, 0, routed.stderr);
    assert.equal(JSON.parse(routed.stdout).data.owner, operator);
    const missing = p.cli(['show', 'T-000000000000'], cwd);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /no task T-000000000000 under backlog/);
  }
});

test('backlog CLI preserves same-repository and unscoped exports in an external worktree', (t) => {
  const p = project(t);
  const wt = join(p.base, 'outside-worktree');
  p.git('-C', p.main, 'worktree', 'add', '-q', '-b', 'task', wt);
  const dir = join(wt, 'docs', 'backlog');
  mkdirSync(dir, { recursive: true });
  const task = create({ ...p.b, root: wt, dir, rel: 'docs/backlog' }, { title: 'Override task' });
  Object.assign(p.env, { ORBIT_BACKLOG_DIR: 'docs/backlog', ORBIT_BACKLOG_CLI: 'bin/override', ORBIT_BACKLOG_OPERATOR: 'reviewer' });
  for (const main of [p.main, wt, undefined]) {
    if (main) p.env.ORBIT_MAIN = main;
    else delete p.env.ORBIT_MAIN;
    const shown = p.cli(['show', task.id, '--json'], wt);
    assert.equal(shown.status, 0, shown.stderr);
    assert.equal(JSON.parse(shown.stdout).data.close_with, `bin/override done ${task.id}`);
    const routed = p.cli(['route', task.id, 'ops', '--detail', 'Fixture access problem', '--json'], wt);
    assert.equal(routed.status, 0, routed.stderr);
    assert.equal(JSON.parse(routed.stdout).data.owner, 'reviewer');
  }
});

test('foreign backlog exports cannot hide a missing or malformed checkout config', (t) => {
  const p = project(t);
  Object.assign(p.env, { ORBIT_MAIN: join(p.base, 'missing-project'), ORBIT_BACKLOG_DIR: 'docs/backlog' });
  const file = join(p.main, '.orbit', 'config.json');
  rmSync(file);
  const missing = p.cli(['lint']);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /has not adopted Orbit/);
  writeFileSync(file, '{broken');
  const malformed = p.cli(['lint']);
  assert.equal(malformed.status, 1);
  assert.match(malformed.stderr, /not valid JSON/);
});

test('ids are T- and 12 upper-case letters or digits, and sort by time', () => {
  const a = newId(1_700_000_000_000), b = newId(1_800_000_000_000);
  assert.match(a, /^T-[0-9A-Z]{12}$/);
  assert.ok(a < b, `${a} sorts before ${b}`);
});

/** Real task revisions, including archive moves, with hand-chosen commit times. */
function actualsHistory(t) {
  const p = project(t);
  const task = create(p.b, { title: 'Changed scope', points: 2, origin: { by: 'agent', program: 'program-a', run: 'r-a', unit: 3 } });
  let fm = parseTask(readFileSync(join(p.main, task.file), 'utf8')).fm;
  const put = () => {
    const archived = ['DONE', 'WONTFIX'].includes(fm.status);
    const path = join(p.b.dir, archived ? 'archive' : '', `${task.id.toLowerCase()}.md`);
    mkdirSync(join(p.b.dir, 'archive'), { recursive: true });
    rmSync(join(p.b.dir, archived ? '' : 'archive', `${task.id.toLowerCase()}.md`), { force: true });
    writeFileSync(path, `---\n${JSON.stringify(fm)}\n---\n\nChanged scope\n`);
  };
  const commit = (date, message) => {
    p.git('-C', p.main, 'add', '-A');
    const r = spawnExited('git', ['-C', p.main, 'commit', '-q', '-m', message], {
      env: { ...p.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }, encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    return p.git('-C', p.main, 'rev-parse', 'HEAD');
  };
  fm = { ...fm, kind: 'feature', depends_on: ['T-AAAAAAAAAAAA', 'T-CCCCCCCCCCCC'], acceptance_criteria: [
    { id: 'AC1', text: 'Keep this criterion' }, { id: 'AC2', text: 'Original wording' }, { id: 'AC3', text: 'Removed criterion' },
  ] };
  put();
  const mint = commit('2026-01-01T00:00:00Z', 'mint');
  fm = { ...fm, points: 5, depends_on: ['T-CCCCCCCCCCCC', 'T-BBBBBBBBBBBB'], acceptance_criteria: [
    { id: 'AC1', text: 'Keep this criterion', done: true }, { id: 'AC2', text: 'Final wording' }, { id: 'AC4', text: 'Added criterion' },
  ] };
  put(); commit('2026-01-02T00:00:00Z', 'edit scope');
  fm.status = 'DONE'; put(); commit('2026-01-03T00:00:00Z', 'close');
  fm.status = 'TODO'; put(); commit('2026-01-04T00:00:00Z', 'reopen');
  fm.status = 'DONE'; fm.points = 8; put();
  const close = commit('2026-01-06T12:00:00Z', 'close again');
  fm.actuals = { run: 'r-a', unit: 3, model: 'test-model', harness: 'codex', reason: 'quota: claude at 92%', cost_usd: 0, cycle_minutes: 30, ci_attempts: 2, first_pass: false, pr: 9, outcome: 'accepted', refusals: 0 };
  put(); commit('2026-01-08T00:00:00Z', 'fill actuals after closing');
  return { ...p, task, fm, mint, close, commit };
}

test('actuals report compares mint with the final committed task across archive moves and reopenings', (t) => {
  // Losing the open-path history, counting done marks as wording, or dating a later actuals update as close breaks this.
  const p = actualsHistory(t);
  const before = p.git('-C', p.main, 'status', '--porcelain');
  const r = p.cli(['actuals', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { ok: true, data: [{
    id: p.task.id, title: 'Changed scope', status: 'DONE', kind: 'feature', origin: p.fm.origin, actuals: p.fm.actuals,
    history_complete: true, mint_commit: p.mint, close_commit: p.close,
    minted_at: '2026-01-01T00:00:00.000Z', closed_at: '2026-01-06T12:00:00.000Z',
    points_mint: 2, points_close: 8,
    criteria: {
      added: [{ id: 'AC4', text: 'Added criterion' }], removed: [{ id: 'AC3', text: 'Removed criterion' }],
      reworded: [{ id: 'AC2', before: 'Original wording', after: 'Final wording' }],
    },
    depends_on: { added: ['T-BBBBBBBBBBBB'], removed: ['T-AAAAAAAAAAAA'] }, days_open: 5.5, reopen_count: 1,
  }] });
  const table = p.cli(['actuals']);
  assert.equal(table.status, 0, table.stderr);
  for (const value of [p.task.id, '2 → 8', 'AC4', 'AC3', 'AC2', 'T-BBBBBBBBBBBB', 'T-AAAAAAAAAAAA', '5.5', 'test-model', 'harness=codex', 'reason=quota: claude at 92%', 'cost_usd=0', 'first_pass=false', 'outcome=accepted', 'refusals=0']) assert.ok(table.stdout.includes(value), value);
  assert.equal(p.git('-C', p.main, 'status', '--porcelain'), before, 'the report writes nothing');
});

for (const nestedMint of [false, true]) test(`actuals report reads nested archive revisions (nested mint: ${nestedMint})`, (t) => {
  const p = project(t);
  const task = create(p.b, { title: 'Nested history', points: 2 });
  const live = join(p.main, task.file), folder = join(p.b.dir, 'archive', 'completed work');
  mkdirSync(folder, { recursive: true });
  const nested = join(folder, `${task.id.toLowerCase()}.md`);
  if (nestedMint) renameSync(live, nested);
  const commit = (message) => {
    p.git('-C', p.main, 'add', '-A');
    p.git('-C', p.main, 'commit', '-qm', message);
    return p.git('-C', p.main, 'rev-parse', 'HEAD');
  };
  const mint = commit('mint');
  if (!nestedMint) renameSync(live, nested);
  const fm = parseTask(readFileSync(nested, 'utf8')).fm;
  writeFileSync(nested, `---\n${JSON.stringify({ ...fm, status: 'DONE', points: 5,
    acceptance_criteria: [{ id: 'AC1', text: 'Final scope' }], actuals: { run: 'r-a', unit: 1 },
  })}\n---\n`);
  const close = commit('close nested');
  const result = p.cli(['actuals', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const row = JSON.parse(result.stdout).data[0];
  assert.equal(row.mint_commit, mint);
  assert.equal(row.close_commit, close);
  assert.equal(row.points_mint, 2);
  assert.equal(row.points_close, 5);
  assert.deepEqual(row.criteria.added, [{ id: 'AC1', text: 'Final scope' }]);
  const report = p.cli(['ledger', '--json']);
  assert.equal(report.status, 0, report.stderr);
  assert.equal(JSON.parse(report.stdout).data[0].points_mint, 2);
});

test('actuals report leaves an uncommitted nested archive task history unknown', (t) => {
  const p = project(t);
  const task = create(p.b, { title: 'Uncommitted nested close', points: 2 });
  setStatus(p.b, task.id, 'DONE');
  const folder = join(p.b.dir, 'archive', 'pending');
  mkdirSync(folder, { recursive: true });
  renameSync(join(p.main, task.file), join(folder, `${task.id.toLowerCase()}.md`));
  const result = p.cli(['actuals', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const row = JSON.parse(result.stdout).data[0];
  assert.equal(row.id, task.id);
  assert.equal(row.history_complete, false);
  for (const key of ['mint_commit', 'close_commit', 'points_mint', 'points_close', 'criteria', 'depends_on']) {
    assert.equal(row[key], null, key);
  }
});

test('actuals report filters closed tasks by kind and origin, preserving old tasks without metadata', (t) => {
  const p = actualsHistory(t);
  const operator = create(p.b, { title: 'Operator task', points: 0 });
  setStatus(p.b, operator.id, 'WONTFIX');
  const legacy = create(p.b, { title: 'Before origin', origin: null });
  setStatus(p.b, legacy.id, 'DONE');
  create(p.b, { title: 'Still open' });
  p.commit('2026-01-09T00:00:00Z', 'other tasks');
  const ids = (...args) => {
    const r = p.cli(['actuals', '--json', ...args]); assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).data.map((row) => row.id).sort();
  };
  assert.deepEqual(ids(), [p.task.id, operator.id, legacy.id].sort());
  assert.deepEqual(ids('--kind', 'feature'), [p.task.id]);
  assert.deepEqual(ids('--origin', 'agent'), [p.task.id]);
  assert.deepEqual(ids('--origin', 'operator'), [operator.id]);
  assert.deepEqual(ids('--origin', 'program:program-a'), [p.task.id]);
  assert.deepEqual(ids('--origin', 'run:r-a'), [p.task.id]);
  assert.deepEqual(ids('--origin', 'unit:3'), [p.task.id]);
  assert.deepEqual(ids('--kind', 'bugfix', '--origin', 'agent'), []);
  assert.equal(p.cli(['actuals', '--kind', 'bugfix']).stdout.trim(), '(no closed tasks)');
  const old = JSON.parse(p.cli(['actuals', '--json']).stdout).data.find((row) => row.id === legacy.id);
  assert.equal(old.actuals, null); assert.equal(old.origin, null); assert.equal(old.points_mint, null);
  assert.equal(old.days_open, 0); assert.equal(old.reopen_count, 0);
});

test('actuals report leaves absent or shallow history unknown and ignores uncommitted scope edits', (t) => {
  const p = actualsHistory(t);
  const closed = join(p.b.dir, 'archive', `${p.task.id.toLowerCase()}.md`);
  writeFileSync(closed, readFileSync(closed, 'utf8').replace('"points":8', '"points":13'));
  const fresh = create(p.b, { title: 'Uncommitted close' }); setStatus(p.b, fresh.id, 'DONE');
  const r = p.cli(['actuals', '--json']); assert.equal(r.status, 0, r.stderr);
  const rows = JSON.parse(r.stdout).data;
  assert.equal(rows.find((row) => row.id === p.task.id).points_close, 8);
  const missing = rows.find((row) => row.id === fresh.id);
  for (const key of ['mint_commit', 'close_commit', 'points_mint', 'points_close', 'criteria', 'depends_on', 'days_open', 'reopen_count']) assert.equal(missing[key], null, key);
  assert.equal(missing.history_complete, false);
  const shallow = join(p.base, 'shallow');
  p.git('clone', '-q', '--no-hardlinks', '--depth', '1', `file://${p.main}`, shallow); hermeticGit(shallow);
  const result = p.cli(['actuals', '--json'], shallow); assert.equal(result.status, 0, result.stderr);
  const partial = JSON.parse(result.stdout).data[0];
  assert.equal(partial.history_complete, false);
  for (const key of ['mint_commit', 'points_mint', 'criteria', 'depends_on', 'days_open', 'reopen_count']) assert.equal(partial[key], null, key);
});

test('actuals report works before the first commit and rejects an invalid origin filter', (t) => {
  const p = project(t);
  rmSync(join(p.main, '.git'), { recursive: true, force: true });
  p.git('init', '-q', p.main); hermeticGit(p.main);
  const task = create(p.b, { title: 'Closed before any commit' }); setStatus(p.b, task.id, 'DONE');
  const r = p.cli(['actuals', '--json']); assert.equal(r.status, 0, r.stderr);
  const row = JSON.parse(r.stdout).data[0];
  assert.equal(row.id, task.id); assert.equal(row.history_complete, false); assert.equal(row.points_mint, null);
  const bad = p.cli(['actuals', '--origin', 'session:unknown', '--json']);
  assert.equal(bad.status, 1); assert.equal(JSON.parse(bad.stdout).ok, false);
});

test('actuals report does not count a sibling branch scope edit as reopening a closed task', (t) => {
  const p = actualsHistory(t);
  const branch = p.git('-C', p.main, 'branch', '--show-current');
  p.git('-C', p.main, 'switch', '-q', '-c', 'scope-edit', p.mint);
  const open = join(p.b.dir, `${p.task.id.toLowerCase()}.md`);
  const original = parseTask(readFileSync(open, 'utf8')).fm;
  writeFileSync(open, `---\n${JSON.stringify({ ...original, title: 'Independent scope edit' })}\n---\n`);
  p.commit('2026-01-09T00:00:00Z', 'independent TODO edit');
  p.git('-C', p.main, 'switch', '-q', branch);
  const merge = spawnExited('git', ['-C', p.main, 'merge', '--no-ff', '--no-commit', 'scope-edit'], { env: p.env, encoding: 'utf8' });
  assert.ok([0, 1].includes(merge.status), merge.stderr);
  rmSync(open, { force: true });
  writeFileSync(join(p.b.dir, 'archive', `${p.task.id.toLowerCase()}.md`), `---\n${JSON.stringify({ ...p.fm, title: 'Independent scope edit' })}\n---\n`);
  p.commit('2026-01-10T00:00:00Z', 'combine scope with closed task');
  const r = p.cli(['actuals', '--json']); assert.equal(r.status, 0, r.stderr);
  const row = JSON.parse(r.stdout).data[0];
  assert.equal(row.reopen_count, 1, 'only the true close/reopen on the first-parent lineage counts');
  assert.equal(row.close_commit, p.close, 'merging TODO scope into an already closed task is not a fresh close');
  assert.equal(row.days_open, 5.5);
});

test('actuals report shares Git reads across 100 tasks without changing scope, lifecycle or unknown history', (t) => {
  // Per-task log/blob readers break the process bound; sharing a walk must still prune sibling-only history.
  const p = project(t);
  const ids = Array.from({ length: 100 }, (_, i) => `T-${String(i + 1).padStart(12, '0')}`);
  mkdirSync(join(p.b.dir, 'archive'));
  const put = (status, points, text, dependency) => {
    for (const id of ids) {
      const name = `${id.toLowerCase()}.md`, closed = status === 'DONE';
      rmSync(join(p.b.dir, closed ? '' : 'archive', name), { force: true });
      writeFileSync(join(p.b.dir, closed ? 'archive' : '', name), `---\n${JSON.stringify({
        id, title: 'Shared history', status, points, kind: 'feature', depends_on: [dependency],
        acceptance_criteria: [{ id: 'AC1', text }],
      })}\n---\n`);
    }
  };
  const commit = (date, message) => {
    p.git('-C', p.main, 'add', '-A');
    const r = spawnExited('git', ['-C', p.main, 'commit', '-q', '-m', message], {
      env: { ...p.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }, encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    return p.git('-C', p.main, 'rev-parse', 'HEAD');
  };
  put('TODO', 2, 'Original wording', 'T-AAAAAAAAAAAA');
  const mint = commit('2026-01-01T00:00:00Z', 'mint 100 tasks');
  put('DONE', 5, 'Final wording', 'T-BBBBBBBBBBBB');
  commit('2026-01-02T00:00:00Z', 'close with scope changes');
  put('TODO', 5, 'Final wording', 'T-BBBBBBBBBBBB');
  commit('2026-01-03T00:00:00Z', 'reopen');
  put('DONE', 8, 'Final wording', 'T-BBBBBBBBBBBB');
  const close = commit('2026-01-06T12:00:00Z', 'close again');
  const base = p.git('-C', p.main, 'branch', '--show-current');
  p.git('-C', p.main, 'switch', '-q', '-c', 'sibling', mint);
  put('TODO', 13, 'Sibling wording', 'T-CCCCCCCCCCCC');
  commit('2026-01-07T00:00:00Z', 'sibling-only open scope');
  p.git('-C', p.main, 'switch', '-q', base);
  p.git('-C', p.main, 'merge', '-q', '--no-ff', '-s', 'ours', 'sibling', '-m', 'keep closed tasks');
  const fresh = create(p.b, { title: 'Uncommitted close' });
  setStatus(p.b, fresh.id, 'DONE');
  const trace = join(p.base, 'git-trace.jsonl');
  p.env.GIT_TRACE2_EVENT = trace;
  const result = p.cli(['actuals', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const rows = JSON.parse(result.stdout).data;
  assert.equal(rows.length, 101);
  for (const id of ids) {
    assert.deepEqual(rows.find((r) => r.id === id), {
      id, title: 'Shared history', status: 'DONE', kind: 'feature', origin: null, actuals: null,
      history_complete: true, mint_commit: mint, close_commit: close,
      minted_at: '2026-01-01T00:00:00.000Z', closed_at: '2026-01-06T12:00:00.000Z',
      points_mint: 2, points_close: 8,
      criteria: { added: [], removed: [], reworded: [{ id: 'AC1', before: 'Original wording', after: 'Final wording' }] },
      depends_on: { added: ['T-BBBBBBBBBBBB'], removed: ['T-AAAAAAAAAAAA'] }, days_open: 5.5, reopen_count: 1,
    });
  }
  const unknown = rows.find((r) => r.id === fresh.id);
  assert.equal(unknown.history_complete, false);
  for (const key of ['mint_commit', 'close_commit', 'points_mint', 'points_close', 'criteria', 'depends_on', 'days_open', 'reopen_count']) assert.equal(unknown[key], null, key);
  const calls = readFileSync(trace, 'utf8').trim().split('\n').map(JSON.parse).filter((e) => e.event === 'start');
  assert.ok(calls.length < 20, `expected fewer than 20 Git calls, got ${calls.length}`);
  t.diagnostic(`${calls.length} Git subprocesses for ${rows.length} report rows`);
});

test('actuals report reads a backlog configured at the repository root', (t) => {
  const p = project(t);
  p.config.backlog.dir = '.';
  writeFileSync(join(p.main, '.orbit', 'config.json'), JSON.stringify(p.config));
  const b = { ...p.b, dir: p.main, rel: '.' };
  const task = create(b, { title: 'Root task', points: 2 });
  p.git('-C', p.main, 'add', '-A');
  p.git('-C', p.main, 'commit', '-q', '-m', 'mint at root');
  const mint = p.git('-C', p.main, 'rev-parse', 'HEAD');
  setStatus(b, task.id, 'DONE');
  p.git('-C', p.main, 'add', '-A');
  p.git('-C', p.main, 'commit', '-q', '-m', 'close at root');
  const result = p.cli(['actuals', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const rows = JSON.parse(result.stdout).data;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, task.id);
  assert.equal(rows[0].history_complete, true);
  assert.equal(rows[0].mint_commit, mint);
  assert.equal(rows[0].points_mint, 2);
  assert.equal(rows[0].points_close, 2);
  assert.equal(rows[0].reopen_count, 0);
});

test('actuals report orders mint history after pruning a merge to its second parent', (t) => {
  // An excluded branch can delay another task revision in the full DAG's topo order.
  const p = project(t), id = 'T-000000000001';
  const path = join(p.b.dir, 'archive', `${id.toLowerCase()}.md`);
  mkdirSync(join(p.b.dir, 'archive'));
  const commits = {};
  const nodes = [
    ['R', [], 0], ['A', ['R'], 1], ['B', ['R'], 3], ['C', ['A'], 3], ['D', ['C'], 1],
    ['F', ['C'], 1], ['G', ['B', 'D'], 0], ['H', ['F', 'G'], 0], ['I', ['H'], 1],
  ];
  for (const [i, [name, parents, points]] of nodes.entries()) {
    if (points) writeFileSync(path, `---\n${JSON.stringify({ id, title: 'Merged task', status: 'DONE', points })}\n---\n`);
    else rmSync(path, { force: true });
    p.git('-C', p.main, 'add', '-A');
    const tree = p.git('-C', p.main, 'write-tree');
    const date = `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00Z`;
    const result = spawnExited('git', ['-C', p.main, 'commit-tree', tree, ...parents.flatMap((parent) => ['-p', commits[parent]]), '-m', name], {
      env: { ...p.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }, encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    commits[name] = result.stdout.trim();
  }
  p.git('-C', p.main, 'update-ref', 'HEAD', commits.I);
  const result = p.cli(['actuals', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const [row] = JSON.parse(result.stdout).data;
  assert.equal(row.mint_commit, commits.B);
  assert.equal(row.minted_at, '2026-01-03T00:00:00.000Z');
  assert.equal(row.points_mint, 3);
  assert.equal(row.points_close, 1);
});

test('one TYPES table and one id pattern: each code prefixes a new id, T by default, and an existing T- id still parses', () => {
  assert.deepEqual(Object.keys(TYPES), ['AR', 'DB', 'BF', 'NF', 'EN', 'CH', 'DO', 'RS', 'T']);
  assert.equal(TYPES.T, 'untyped');
  assert.equal(TASK_ID.source, '^[A-Z]{1,3}-[0-9A-Z]{12}$');
  assert.equal(TASK_FILE.source, '^[a-z]{1,3}-[0-9a-z]{12}\\.md$');
  for (const code of Object.keys(TYPES)) {
    const id = newId(1_700_000_000_000, undefined, code);
    assert.match(id, new RegExp(`^${code}-[0-9A-Z]{12}$`), code);
    assert.ok(TASK_ID.test(id) && TASK_FILE.test(`${id.toLowerCase()}.md`), code);
  }
  assert.match(newId(1_700_000_000_000), /^T-[0-9A-Z]{12}$/, 'untyped by default');
  for (const old of ['T-MUV5SC56O328', 'T-16XNWQF5DKMR']) assert.ok(TASK_ID.test(old), old);
  assert.ok(!TASK_ID.test('ABCD-MUV5SC56O328') && !TASK_ID.test('BF-MUV5SC56O32'));
  // in a branch, folder or commit message: a known code only, either case, never inside a longer word
  assert.deepEqual(taskIdsIn('feat/bf-muv5sc56o328-x t-16xnwqf5dkmr redo-installation1 docs/the-installation BF-AAAAAAAAAAAA'),
    ['BF-MUV5SC56O328', 'T-16XNWQF5DKMR', 'BF-AAAAAAAAAAAA']);
});

test('the ledger: list, actionable, blockers and unblockers follow status and dependencies', (t) => {
  const { b } = project(t);
  const dep = create(b, { title: 'Land the base' }).id;
  const waits = create(b, { title: 'Build on it', dependsOn: [dep] }).id;
  const after = create(b, { title: 'Build on that', dependsOn: [waits] }).id;
  const stuck = create(b, { title: 'Stuck', owner: 'operator', stream: 'needs_operator' }).id;
  setStatus(b, stuck, 'BLOCKED', 'waiting on a decision');
  const lost = create(b, { title: 'Waits on nothing real', dependsOn: ['T-000000000000'] }).id;

  const l = ledger(b);
  assert.deepEqual(l.rows.map((r) => r.id).sort(), [dep, waits, after, stuck, lost].sort());
  assert.deepEqual(actionable(l).map((r) => r.id), [dep], 'only the task with no unmet dependency is actionable');
  const bl = Object.fromEntries(blockers(l).map((x) => [x.id, x.reasons]));
  assert.deepEqual(bl[stuck], [{ kind: 'status', detail: 'waiting on a decision' }]);
  assert.deepEqual(bl[waits], [{ kind: 'dependency', edges: [{ id: dep, state: 'unsatisfied' }] }]);
  assert.deepEqual(bl[lost], [{ kind: 'dependency', edges: [{ id: 'T-000000000000', state: 'unknown' }] }]);
  const ub = Object.fromEntries(unblockers(l).map((x) => [x.id, x]));
  assert.deepEqual(ub[dep].direct, [{ id: waits }]);
  assert.deepEqual(ub[dep].transitive, [{ id: after }]);

  setStatus(b, dep, 'DONE');
  const l2 = ledger(b);
  assert.ok(existsSync(join(b.dir, `${dep.toLowerCase()}.md`)), 'a closed task stays where it is');
  assert.equal(existsSync(join(b.dir, 'archive', `${dep.toLowerCase()}.md`)), false, 'nothing is added to the frozen archive');
  assert.ok(!l2.rows.some((r) => r.id === dep), 'but it leaves the open list');
  assert.equal(l2.statusOf(dep), 'DONE', 'but still answers for its dependants');
  assert.deepEqual(actionable(l2).map((r) => r.id), [waits]);
  assert.equal(l2.rows.find((r) => r.id === waits).close_with, `bin/backlog done ${waits}`);
});

test('a status change edits the front matter in place and keeps the rest', (t) => {
  const { b } = project(t);
  const id = create(b, { title: 'Keep my notes', summary: 'Line one.\n\nLine two.' }).id;
  const path = join(b.dir, `${id.toLowerCase()}.md`);
  writeFileSync(path, readFileSync(path, 'utf8').replace('acceptance_criteria: []', 'acceptance_criteria:\n  # hand-written comment\n  - id: AC1\n    text: It works'));
  setStatus(b, id, 'BLOCKED', 'needs "quotes"');
  let text = readFileSync(path, 'utf8');
  assert.match(text, /^status: BLOCKED$/m);
  assert.match(text, /^blocked_reason: "needs \\"quotes\\""$/m);
  assert.match(text, /# hand-written comment/);
  assert.match(text, /Line one\.\n\nLine two\./);
  setStatus(b, id, 'TODO');
  text = readFileSync(path, 'utf8');
  assert.match(text, /^blocked_reason: null$/m, 'leaving BLOCKED clears the reason');
  assert.throws(() => setStatus(b, id, 'BLOCKED'), /needs --reason/);
  assert.throws(() => setStatus(b, id, 'NOPE'), /status must be one of/);
});

test('folded blocked reasons refuse unsafe status edits without changing bytes or paths', async (t) => {
  // Replacing only the scalar header can leave a parseable "null Waiting on input" reason.
  for (const status of ['TODO', 'DONE', 'BLOCKED']) await t.test(status, (t) => {
    const p = project(t);
    const task = create(p.b, { title: 'Folded blocked reason', summary: 'Keep these notes.\n\nAnd this paragraph.' });
    const file = join(p.main, task.file);
    const original = readFileSync(file, 'utf8')
      .replace('status: TODO', 'status: BLOCKED')
      .replace('blocked_reason: null', 'blocked_reason: >-\n  Waiting on input')
      .replace('acceptance_criteria: []', 'custom: { keep: true }\n# Keep this comment\nacceptance_criteria: []');
    writeFileSync(file, original);
    assert.equal(parseTask(original).fm.blocked_reason, 'Waiting on input', 'valid folded reason input');
    const args = status === 'DONE' ? ['done', task.id] : ['status', task.id, status];
    if (status === 'BLOCKED') args.push('--reason', 'Waiting on review');
    const result = p.cli([...args, '--json']);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(JSON.parse(result.stdout).ok, false);
    assert.match(result.stderr, /front matter.*cannot edit safely/i);
    assert.match(result.stderr, /single-line.*blocked_reason.*by hand.*retry/i);
    assert.equal(existsSync(file), true, 'the task stays at its original path');
    assert.equal(readFileSync(file, 'utf8'), original, 'all original bytes are untouched');
    assert.equal(existsSync(join(p.b.dir, 'archive', `${task.id.toLowerCase()}.md`)), false);
  });
});

test('status preserves ordinary blocked reasons and retains a folded reason when no replacement is requested', (t) => {
  const p = project(t);
  const task = create(p.b, { title: 'Keep blocked notes', summary: 'Keep the body.' });
  const file = join(p.main, task.file);
  const original = readFileSync(file, 'utf8').replace('acceptance_criteria: []', 'custom: { keep: true }\n# Keep this comment\nacceptance_criteria: []');
  writeFileSync(file, original);
  const { fm, body } = parseTask(original);
  for (const [status, reason] of [['BLOCKED', 'Waiting on input'], ['BLOCKED', 'Needs "review"'], ['TODO', null], ['BLOCKED', 'Wait again'], ['DONE', null]]) {
    const args = status === 'DONE' ? ['done', task.id] : ['status', task.id, status];
    if (reason) args.push('--reason', reason);
    const result = p.cli([...args, '--json']);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const text = readFileSync(join(p.main, JSON.parse(result.stdout).data.file), 'utf8');
    const updated = parseTask(text);
    assert.deepEqual(updated.fm, { ...fm, status, blocked_reason: reason });
    assert.equal(updated.body, body);
    assert.match(text, /custom: \{ keep: true \}\n# Keep this comment/);
  }

  const folded = create(p.b, { title: 'Keep folded reason' });
  const foldedFile = join(p.main, folded.file);
  const unchanged = readFileSync(foldedFile, 'utf8').replace('status: TODO', 'status: BLOCKED')
    .replace('blocked_reason: null', 'blocked_reason: >-\n  Waiting on input');
  writeFileSync(foldedFile, unchanged);
  const result = p.cli(['status', folded.id, 'BLOCKED', '--json']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(readFileSync(foldedFile, 'utf8'), unchanged);
});

test('status preserves flow-mapping front matter or refuses before writing', async (t) => {
  // An unchecked line edit appends a block key to the flow mapping, then archives invalid YAML as a success.
  for (const status of ['DONE', 'WONTFIX']) await t.test(status, (t) => {
    const p = project(t);
    const task = create(p.b, { title: 'Flow-mapping close', type: 'BF', points: 2 });
    setKind(p.b, task.id, 'bugfix');
    const file = join(p.main, task.file);
    const { fm, body } = parseTask(readFileSync(file, 'utf8'));
    fm.acceptance_criteria[0].check.command = 'node --test tests/backlog-cli.test.mjs';
    assert.equal(fm.actuals, undefined);
    const original = `---\n${JSON.stringify(fm)}\n---\n\n${body}\n`;
    writeFileSync(file, original);
    assert.deepEqual(parseTask(original).fm, fm, 'valid flow-mapping input');
    const ready = p.cli(['ready', task.id, '--json']);
    assert.equal(ready.status, 0, ready.stdout + ready.stderr);
    const archive = join(p.b.dir, 'archive', `${task.id.toLowerCase()}.md`);
    const result = p.cli(status === 'DONE' ? ['done', task.id, '--json'] : ['status', task.id, status, '--json']);
    if (result.status === 0) {
      assert.equal(JSON.parse(result.stdout).ok, true);
      assert.equal(existsSync(file), false);
      const updated = parseTask(readFileSync(archive, 'utf8'));
      assert.ok(updated.fm, updated.error);
      assert.deepEqual(updated.fm, { ...fm, status });
      assert.equal(updated.body, body);
    } else {
      assert.equal(result.status, 1, result.stderr);
      assert.equal(JSON.parse(result.stdout).ok, false);
      assert.match(result.stderr, /front matter.*cannot edit safely/i);
      assert.match(result.stderr, /by hand/i);
      assert.equal(existsSync(file), true);
      assert.equal(readFileSync(file, 'utf8'), original);
      assert.equal(existsSync(archive), false);
    }
  });
});

test('unsafe status edits leave task bytes and paths unchanged', async (t) => {
  // A folded status can stay parseable after a line edit while silently becoming "DONE TODO".
  for (const layout of ['flow mapping', 'folded status']) for (const status of ['DONE', 'WONTFIX']) {
    await t.test(`${layout}: ${status}`, (t) => {
      const p = project(t);
      const task = create(p.b, { title: 'Unsafe close', type: 'BF', points: 2 });
      setKind(p.b, task.id, 'bugfix');
      const file = join(p.main, task.file);
      const text = readFileSync(file, 'utf8').replace('tests/<area>.test.mjs', 'tests/backlog-cli.test.mjs');
      const { fm, body } = parseTask(text);
      const original = layout === 'flow mapping'
        ? `---\n${JSON.stringify(fm)}\n---\n\n${body}\n`
        : text.replace('status: TODO', 'status: >-\n  TODO');
      assert.deepEqual(parseTask(original).fm, fm, 'valid input before the unsupported edit');
      writeFileSync(file, original);
      const ready = p.cli(['ready', task.id, '--json']);
      assert.equal(ready.status, 0, ready.stdout + ready.stderr);
      const result = p.cli(status === 'DONE' ? ['done', task.id, '--json'] : ['status', task.id, status, '--json']);
      assert.equal(result.status, 1, result.stdout + result.stderr);
      assert.equal(JSON.parse(result.stdout).ok, false);
      assert.match(result.stderr, /front matter.*cannot edit safely/i);
      assert.match(result.stderr, /by hand/i);
      assert.equal(existsSync(file), true, 'the task stays at its original path');
      assert.equal(readFileSync(file, 'utf8'), original, 'the original bytes are untouched');
      assert.equal(existsSync(join(p.b.dir, 'archive', `${task.id.toLowerCase()}.md`)), false);
    });
  }
});

test('lint finds what would break the views: bad ids, misplaced files, missing dependencies, cycles', (t) => {
  const { b } = project(t);
  const a = create(b, { title: 'A' }).id;
  const c = create(b, { title: 'C', dependsOn: [a] }).id;
  assert.deepEqual(lint(b), []);
  const pa = join(b.dir, `${a.toLowerCase()}.md`);
  writeFileSync(pa, readFileSync(pa, 'utf8').replace('depends_on: []', `depends_on: [${c}, T-ZZZZZZZZZZZZ]`).replace('status: TODO', 'status: DONE'));
  writeFileSync(join(b.dir, 't-000000000bad.md'), '---\nid: T-000000000BAD\nstatus: TODO\n---\n');
  writeFileSync(join(b.dir, 't-000000000yml.md'), '---\nid: [\n---\n');
  mkdirSync(join(b.dir, 'archive'), { recursive: true });
  writeFileSync(join(b.dir, 'archive', 't-00000000open.md'), '---\nid: T-00000000OPEN\ntitle: Reopened in the frozen archive\nstatus: TODO\n---\n');
  const errs = lint(b).join('\n');
  assert.doesNotMatch(errs, /status DONE/, 'a closed task outside archive/ is where it belongs');
  assert.match(errs, /archive\/t-00000000open\.md: status TODO is open: archive\/ is frozen history and holds only closed tasks; move it out \(backlog_cli\.mjs status T-00000000OPEN TODO does\)/);
  assert.match(errs, /depends_on T-ZZZZZZZZZZZZ, which no task file has/);
  assert.match(errs, /dependency cycle/);
  assert.match(errs, /t-000000000bad\.md: title: required/);
  assert.match(errs, /t-000000000yml\.md: front matter is not valid YAML/);
  assert.doesNotMatch(errs, /README/, 'files that are not t-<id>.md are not tasks');
});

test('the type field: new --type mints <CODE>-..., type <id> changes only the field, rowOf defaults it, lint checks it', (t) => {
  const p = project(t);
  const { b } = p;
  const made = JSON.parse(p.cli(['new', 'Fix the parser', '--type', 'BF', '--json']).stdout).data;
  assert.match(made.id, /^BF-[0-9A-Z]{12}$/);
  assert.equal(made.file, `backlog/${made.id.toLowerCase()}.md`);
  assert.match(readFileSync(join(p.main, made.file), 'utf8'), /^type: BF$/m);
  const plain = create(b, { title: 'Untyped' }).id;
  assert.match(plain, /^T-/);
  let rows = Object.fromEntries(ledger(b).rows.map((r) => [r.id, r]));
  assert.equal(rows[made.id].type, 'BF');
  assert.equal(rows[plain].type, 'T', 'no field: the id prefix');
  assert.equal(p.cli(['new', 'Nope', '--type', 'ZZ']).status, 1, 'an unknown code is refused');

  const retyped = p.cli(['type', plain, 'nf']);
  assert.equal(retyped.status, 0, retyped.stderr);
  rows = Object.fromEntries(ledger(b).rows.map((r) => [r.id, r]));
  assert.equal(rows[plain].type, 'NF', 'the field wins');
  assert.ok(rows[plain].id.startsWith('T-'), 'the id never changes');
  assert.deepEqual(setType(b, plain, 'DO'), { id: plain, type: 'DO', file: `backlog/${plain.toLowerCase()}.md` });
  assert.deepEqual(lint(b), []);

  // list: the code as a column, --type filters on it
  const text = p.cli(['list']).stdout;
  assert.match(text, new RegExp(`^${made.id}  BF  TODO`, 'm'));
  assert.match(text, new RegExp(`^${plain}  DO  TODO`, 'm'));
  const only = (arg) => JSON.parse(p.cli(['list', '--type', arg, '--json']).stdout).data.map((r) => r.id);
  assert.deepEqual(only('BF'), [made.id]);
  assert.deepEqual(only('bf,DO').sort(), [made.id, plain].sort());

  const badField = create(b, { title: 'Bad field' }).id;
  front(b, badField, 'type: XX');
  writeFileSync(join(b.dir, 'zz-000000000001.md'), '---\nid: ZZ-000000000001\ntitle: Odd prefix\nstatus: TODO\n---\n');
  const errs = lint(b);
  assert.ok(errs.some((e) => e.includes(badField.toLowerCase()) && /type: one of AR, DB, BF, NF, EN, CH, DO, RS, T/.test(e)), errs.join('\n'));
  assert.ok(errs.some((e) => e.includes('zz-000000000001.md') && /id prefix ZZ is not a type code/.test(e)), errs.join('\n'));
  assert.equal(errs.length, 2, errs.join('\n'));
});

test('type CLI validates a JSON flow-mapping edit against the stored task', (t) => {
  const p = project(t);
  const task = create(p.b, { title: 'Flow type edit', type: 'BF', points: 2 });
  const file = join(p.main, task.file);
  const { fm, body } = parseTask(readFileSync(file, 'utf8'));
  const original = `---\n${JSON.stringify(fm)}\n---\n\n${body}\n`;
  assert.deepEqual(parseTask(original).fm, fm);
  writeFileSync(file, original);

  const result = p.cli(['type', task.id, 'EN', '--json']);
  if (result.status === 0) {
    assert.deepEqual(JSON.parse(result.stdout).data, { id: task.id, type: 'EN', file: task.file });
    assert.deepEqual(parseTask(readFileSync(file, 'utf8')), { fm: { ...fm, type: 'EN' }, body });
  } else {
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(JSON.parse(result.stdout).ok, false);
    assert.match(result.stderr, /front matter.*cannot edit safely/i);
    assert.match(result.stderr, /by hand.*retry/i);
    assert.equal(readFileSync(file, 'utf8'), original);
  }
  assert.equal(existsSync(join(p.b.dir, 'archive', `${task.id.toLowerCase()}.md`)), false);
});

test('unsafe type edits refuse without changing task bytes or paths', async (t) => {
  for (const archived of [false, true]) for (const layout of ['folded type', 'nested type in flow mapping']) {
    await t.test(`${archived ? 'archived' : 'open'}: ${layout}`, (t) => {
      const p = project(t);
      const task = create(p.b, { title: 'Keep title', type: layout === 'folded type' ? 'BF' : 'EN', points: 2 });
      const rel = archived ? setStatus(p.b, task.id, 'DONE').file : task.file;
      const file = join(p.main, rel);
      const text = readFileSync(file, 'utf8');
      const { fm, body } = parseTask(text);
      const original = layout === 'folded type'
        ? text.replace('type: BF', 'type: >-\n  BF')
        : `---\n${JSON.stringify({ ...fm, metadata: { type: 'BF' } }).replace('"metadata":{"type":"BF"}', '"metadata":{\ntype: BF\n}')}\n---\n\n${body}\n`;
      const parsed = parseTask(original);
      assert.ok(parsed.fm, 'valid front matter before editing');
      assert.equal(parsed.fm.type, layout === 'folded type' ? 'BF' : 'EN');
      writeFileSync(file, original);

      const result = p.cli(['type', task.id, 'EN', '--json']);
      assert.equal(result.status, 1, result.stdout + result.stderr);
      assert.equal(JSON.parse(result.stdout).ok, false);
      assert.match(result.stderr, /front matter.*cannot edit safely/i);
      assert.match(result.stderr, /by hand.*retry/i);
      assert.equal(existsSync(file), true, 'the task stays at its original path');
      assert.equal(readFileSync(file, 'utf8'), original, 'the original bytes are untouched');
      assert.equal(rel, task.file, 'a close leaves the file where it is');
      assert.equal(existsSync(join(p.b.dir, 'archive', `${task.id.toLowerCase()}.md`)), false, 'nothing moves into the archive');
    });
  }
});

test('type CLI preserves other fields and ids in open and closed block mappings', async (t) => {
  for (const archived of [false, true]) for (const type of [null, 'BF']) {
    await t.test(`${archived ? 'closed' : 'open'}: ${type ?? 'missing type'}`, (t) => {
      const p = project(t);
      const task = create(p.b, { title: 'Keep fields', type, points: 2 });
      const rel = archived ? setStatus(p.b, task.id, 'DONE').file : task.file;
      const file = join(p.main, rel);
      const before = parseTask(readFileSync(file, 'utf8'));
      const result = p.cli(['type', task.id, 'EN', '--json']);
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout).data, { id: task.id, type: 'EN', file: rel });
      assert.deepEqual(parseTask(readFileSync(file, 'utf8')), { ...before, fm: { ...before.fm, type: 'EN' } });
      assert.equal(rel, task.file, 'a close leaves the file where it is');
      assert.equal(existsSync(join(p.b.dir, 'archive', `${task.id.toLowerCase()}.md`)), false);
    });
  }
});

test('lint enforces the kind templates: kind, every required tag covered by a criterion with a check, no foreign tag', (t) => {
  const { b } = project(t);
  const fresh = create(b, { title: 'Freshly minted' }).id;
  assert.deepEqual(lint(b), [], 'a task with no criteria yet lints clean');

  const crit = (covers, check = 'npm test') => `  - { id: AC${Math.random().toString(36).slice(2, 6)}, text: it holds, ${covers ? `covers: ${covers}, ` : ''}${check ? `check: { command: ${check} }` : ''} }`;
  const withCriteria = (id, kind, ...lines) => {
    const file = join(b.dir, `${id.toLowerCase()}.md`);
    writeFileSync(file, readFileSync(file, 'utf8').replace('acceptance_criteria: []\n', `${kind ? `kind: ${kind}\n` : ''}acceptance_criteria:\n${lines.join('\n')}\n`));
  };
  const good = create(b, { title: 'A good bugfix' }).id;
  withCriteria(good, 'bugfix', crit('regression-test', 'node --test tests/x.test.mjs'), crit('suite-green'));
  const both = create(b, { title: 'One criterion, two tags' }).id;
  withCriteria(both, 'docs', crit('[docs-accurate, suite-green]'));
  assert.deepEqual(lint(b), [], 'covers may name one tag or a list');
  const rows = Object.fromEntries(ledger(b).rows.map((r) => [r.id, r]));
  assert.equal(rows[good].kind, 'bugfix');
  assert.equal(rows[good].acceptance_criteria[0].covers, 'regression-test', 'covers passes through on each criterion');
  assert.equal(rows[fresh].kind, null);

  const noKind = create(b, { title: 'No kind' }).id;
  withCriteria(noKind, null, crit(null));
  const badKind = create(b, { title: 'Unknown kind' }).id;
  withCriteria(badKind, 'chore-ish', crit('suite-green'));
  const missing = create(b, { title: 'Missing a tag' }).id;
  withCriteria(missing, 'bugfix', crit('suite-green'));
  const unchecked = create(b, { title: 'Covered without a check' }).id;
  withCriteria(unchecked, 'bugfix', crit('regression-test', null), crit('suite-green'));
  const foreign = create(b, { title: 'A tag the kind lacks' }).id;
  withCriteria(foreign, 'bugfix', crit('regression-test'), crit('[suite-green, view-test]'));
  const errs = lint(b);
  const of = (id, re) => assert.ok(errs.some((e) => e.startsWith(`backlog/${id.toLowerCase()}.md: `) && re.test(e)), `${id} ${re}\n${errs.join('\n')}`);
  of(noKind, /kind: required once the task has acceptance criteria \(one of bugfix, docs, feature, hook, ops-view, refactor\)/);
  of(badKind, /kind: chore-ish is not a kind \(one of bugfix, docs, feature, hook, ops-view, refactor\)/);
  of(missing, /no criterion with a check covers regression-test \(bugfix requires it: templates\/kinds\/bugfix\.md\)/);
  of(unchecked, /no criterion with a check covers regression-test/);
  of(foreign, /acceptance_criteria\[1\]\.covers: view-test is not a tag of kind bugfix \(regression-test, suite-green\)/);
  assert.equal(errs.length, 5, errs.join('\n'));

  // archived tasks are not checked
  setStatus(b, noKind, 'WONTFIX');
  setStatus(b, missing, 'DONE');
  assert.equal(lint(b).length, 3);
});

test('kind <id> <kind> retrofits an open task: sets the kind, appends the missing required criteria, and it lints clean', (t) => {
  const { b, cli } = project(t);
  const pathOf = (id) => join(b.dir, `${id.toLowerCase()}.md`);
  const edit = (id, from, to) => writeFileSync(pathOf(id), readFileSync(pathOf(id), 'utf8').replace(from, to));
  const kindErrs = (id) => lint(b).filter((e) => e.startsWith(`backlog/${id.toLowerCase()}.md: `));

  // written before the kind templates: block criteria, a hand comment, one tag already covered, numbering with a gap
  const old = create(b, { title: 'Written before kinds' }).id;
  edit(old, 'acceptance_criteria: []\n', [
    'acceptance_criteria:',
    '  # hand-written comment',
    '  - id: AC1',
    '    covers: behaviour-test',
    '    text: The command does the thing.',
    '    check: { command: node --test tests/thing.test.mjs, expected_exit: 0 }',
    '  - id: AC4',
    '    text: Something untagged.',
    '',
  ].join('\n'));
  assert.match(kindErrs(old).join('\n'), /kind: required/);
  let r = cli(['kind', old, 'feature']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, new RegExp(`${old} kind feature .*added AC5 \\(docs-updated\\), AC6 \\(suite-green\\).*sharpen`));
  let text = readFileSync(pathOf(old), 'utf8');
  assert.match(text, /^kind: feature$/m);
  assert.match(text, /# hand-written comment\n  - id: AC1\n    covers: behaviour-test\n    text: The command does the thing\.\n    check: \{ command: node --test tests\/thing\.test\.mjs, expected_exit: 0 \}\n/, 'a criterion already covering its tag is left as it is');
  const acs = parseTask(text).fm.acceptance_criteria;
  assert.deepEqual(acs.map((a) => [a.id, a.covers ?? null]), [['AC1', 'behaviour-test'], ['AC4', null], ['AC5', 'docs-updated'], ['AC6', 'suite-green']]);
  const tpl = Object.fromEntries(TEMPLATES.feature.required.map((x) => [x.tag, x]));
  assert.deepEqual(acs[2], { id: 'AC5', covers: 'docs-updated', text: tpl['docs-updated'].text, check: { command: tpl['docs-updated'].check_hint, expected_exit: 0 } }, "the template's text and check_hint");
  assert.deepEqual(acs[3].check, { command: 'npm test', expected_exit: 0 });
  assert.deepEqual(kindErrs(old), [], 'the task lints clean at once');
  assert.match(text, /\(What is wrong or wanted/, 'the body is kept');

  // run again: nothing left to add, the file as it was
  r = cli(['kind', old, 'feature', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).data.added, []);
  assert.equal(readFileSync(pathOf(old), 'utf8'), text);

  // a fresh task, criteria [] and no kind line: every required tag, from AC1
  const fresh = create(b, { title: 'Freshly minted' }).id;
  assert.equal(cli(['kind', fresh.toLowerCase(), 'bugfix']).status, 0, 'the id in either case');
  assert.deepEqual(parseTask(readFileSync(pathOf(fresh), 'utf8')).fm.acceptance_criteria.map((a) => [a.id, a.covers]), [['AC1', 'regression-test'], ['AC2', 'suite-green']]);
  assert.deepEqual(kindErrs(fresh), []);

  // a criterion covering a tag without a check does not count, as in lint; a one-line flow list becomes a block list
  const flow = create(b, { title: 'Flow list' }).id;
  edit(flow, 'acceptance_criteria: []', 'acceptance_criteria: [{ id: AC2, covers: docs-accurate, text: says so }]');
  assert.equal(cli(['kind', flow, 'docs']).status, 0);
  assert.deepEqual(parseTask(readFileSync(pathOf(flow), 'utf8')).fm.acceptance_criteria.map((a) => [a.id, a.covers]),
    [['AC2', 'docs-accurate'], ['AC3', 'docs-accurate'], ['AC4', 'suite-green']]);
  assert.deepEqual(kindErrs(flow), []);

  // refused, the file unchanged: an unknown kind, a closed task, no such task
  const before = readFileSync(pathOf(fresh), 'utf8');
  r = cli(['kind', fresh, 'chore-ish']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /kind must be one of bugfix, docs, feature, hook, ops-view, refactor/);
  assert.equal(readFileSync(pathOf(fresh), 'utf8'), before);
  setStatus(b, fresh, 'DONE');
  const closed = readFileSync(pathOf(fresh), 'utf8');
  r = cli(['kind', fresh, 'feature']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /is DONE: only an open task takes a kind/);
  assert.equal(readFileSync(pathOf(fresh), 'utf8'), closed);
  assert.notEqual(cli(['kind', 'T-ZZZZZZZZZZZZ', 'feature']).status, 0);
});

test('backlog.specBlock: starter gives a new spec-kind task a starter block lint refuses until filled; optional adds none', (t) => {
  const p = project(t), { b, cli } = p;
  const pathOf = (id) => join(b.dir, `${id.toLowerCase()}.md`);
  const errsOf = (id) => lint(b).filter((e) => e.startsWith(`backlog/${id.toLowerCase()}.md: `));

  // the default (no key) adds nothing, as before
  const plain = create(b, { title: 'No starter by default' }).id;
  assert.equal(cli(['kind', plain, 'feature']).status, 0);
  assert.equal(parseTask(readFileSync(pathOf(plain), 'utf8')).fm.spec, undefined);

  const file = join(p.main, '.orbit', 'config.json'), config = JSON.parse(readFileSync(file, 'utf8'));
  config.backlog.specBlock = 'starter';
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);

  const fresh = create(b, { title: 'Starts with a spec' }).id;
  const r = cli(['kind', fresh, 'bugfix']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /added a starter spec block: fill effects\.writes, consequence and complexity/);
  assert.deepEqual(parseTask(readFileSync(pathOf(fresh), 'utf8')).fm.spec, { effects: { writes: [] }, consequence: 'unfilled', complexity: 'unfilled' });
  const errs = errsOf(fresh).join('\n');
  assert.match(errs, /spec\.consequence: the starter is unfilled/);
  assert.match(errs, /spec\.complexity: the starter is unfilled/);
  assert.match(errs, /spec\.effects\.writes: required for kind bugfix/);

  // filled, it lints clean of spec errors
  writeFileSync(pathOf(fresh), readFileSync(pathOf(fresh), 'utf8').replace('    writes: []', '    writes: [ops/x.mjs]')
    .replace('consequence: unfilled', 'consequence: low').replace('complexity: unfilled', 'complexity: small'));
  assert.deepEqual(errsOf(fresh).filter((e) => /spec\./.test(e)), []);

  // a docs task, and a task that already has a block, are left alone
  const docs = create(b, { title: 'A docs change' }).id;
  assert.equal(cli(['kind', docs, 'docs']).status, 0);
  assert.equal(parseTask(readFileSync(pathOf(docs), 'utf8')).fm.spec, undefined);
  const had = create(b, { title: 'Already specified' }).id;
  writeFileSync(pathOf(had), readFileSync(pathOf(had), 'utf8').replace('acceptance_criteria: []\n', 'acceptance_criteria: []\nspec:\n  consequence: high\n'));
  assert.equal(cli(['kind', had, 'feature']).status, 0);
  assert.deepEqual(parseTask(readFileSync(pathOf(had), 'utf8')).fm.spec, { consequence: 'high' });
});

test('kind --untagged lists the open tasks that fail the kind lint, with what each misses, and exits 0', (t) => {
  const { b, cli } = project(t);
  const pathOf = (id) => join(b.dir, `${id.toLowerCase()}.md`);
  const crits = (id, lines) => writeFileSync(pathOf(id), readFileSync(pathOf(id), 'utf8').replace('acceptance_criteria: []\n', `acceptance_criteria:\n${lines.join('\n')}\n`));

  assert.equal(cli(['kind', '--untagged']).status, 0);
  assert.equal(cli(['kind', '--untagged']).stdout.trim(), '(every open task covers its kind)');
  const tagged = create(b, { title: 'Tagged' }).id;
  setKind(b, tagged, 'bugfix');
  const noKind = create(b, { title: 'No kind' }).id;
  crits(noKind, ['  - { id: AC1, text: it holds, check: { command: npm test } }']);
  const short = create(b, { title: 'A tag uncovered' }).id;
  crits(short, ['  - { id: AC1, text: it holds, covers: suite-green, check: { command: npm test } }']);
  writeFileSync(pathOf(short), readFileSync(pathOf(short), 'utf8').replace('acceptance_criteria:', 'kind: bugfix\nacceptance_criteria:'));
  create(b, { title: 'No criteria yet' });

  let r = cli(['kind', '--untagged', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).data.sort((x, y) => x.id.localeCompare(y.id)), [
    { id: noKind, file: `backlog/${noKind.toLowerCase()}.md`, kind: null, missing: ['kind'] },
    { id: short, file: `backlog/${short.toLowerCase()}.md`, kind: 'bugfix', missing: ['regression-test'] },
  ].sort((x, y) => x.id.localeCompare(y.id)));
  r = cli(['kind', '--untagged']);
  assert.equal(r.status, 0);
  assert.match(r.stdout, new RegExp(`^${noKind}  no kind$`, 'm'));
  assert.match(r.stdout, new RegExp(`^${short}  bugfix: uncovered regression-test$`, 'm'));
  assert.doesNotMatch(r.stdout, new RegExp(tagged));
});

test("lint's two kind refusals name the command that fixes them", (t) => {
  const { b, cli } = project(t);
  const pathOf = (id) => join(b.dir, `${id.toLowerCase()}.md`);
  const noKind = create(b, { title: 'No kind' }).id;
  writeFileSync(pathOf(noKind), readFileSync(pathOf(noKind), 'utf8').replace('acceptance_criteria: []', 'acceptance_criteria: [{ id: AC1, text: it holds }]'));
  const short = create(b, { title: 'A tag uncovered' }).id;
  writeFileSync(pathOf(short), readFileSync(pathOf(short), 'utf8').replace('acceptance_criteria: []', 'kind: docs\nacceptance_criteria: [{ id: AC1, text: it holds, covers: suite-green, check: { command: npm test } }]'));
  const r = cli(['lint']);
  assert.equal(r.status, 1);
  assert.match(r.stdout, new RegExp(`kind: required once the task has acceptance criteria \\(.*\\); fix: backlog_cli\\.mjs kind ${noKind} <kind>$`, 'm'));
  assert.match(r.stdout, new RegExp(`no criterion with a check covers docs-accurate \\(.*\\); fix: backlog_cli\\.mjs kind ${short} docs$`, 'm'));
  // the fix it names works
  for (const [id, kind] of [[noKind, 'refactor'], [short, 'docs']]) assert.equal(cli(['kind', id, kind]).status, 0);
  assert.equal(cli(['lint']).status, 0, cli(['lint']).stdout);
});

/** Add lines to a task file's front matter. */
function front(b, id, lines) {
  const file = join(b.dir, `${id.toLowerCase()}.md`);
  writeFileSync(file, readFileSync(file, 'utf8').replace(/\n---\n/, `\n${lines}\n---\n`));
}

test('the optional unblock field: rowOf passes it through, lint rejects an unknown kind or effort', (t) => {
  const { b } = project(t);
  const set = create(b, { title: 'Pick a queue' }).id;
  front(b, set, 'unblock: { kind: pick_option, effort: easy }');
  const half = create(b, { title: 'Half set' }).id;
  front(b, half, 'unblock: { effort: hard }');
  const none = create(b, { title: 'Not set' }).id;
  const rows = Object.fromEntries(ledger(b).rows.map((r) => [r.id, r]));
  assert.deepEqual(rows[set].unblock, { kind: 'pick_option', effort: 'easy' });
  assert.deepEqual(rows[half].unblock, { effort: 'hard' });
  assert.equal(rows[none].unblock, null);
  assert.deepEqual(lint(b), []);

  const badKind = create(b, { title: 'Bad kind' }).id;
  front(b, badKind, 'unblock: { kind: vibes, effort: easy }');
  const badEffort = create(b, { title: 'Bad effort' }).id;
  front(b, badEffort, 'unblock: { kind: build, effort: medium }');
  const notMap = create(b, { title: 'Not a mapping' }).id;
  front(b, notMap, 'unblock: decision');
  const errs = lint(b);
  assert.ok(errs.some((e) => e.includes(badKind.toLowerCase()) && /unblock\.kind: one of decision, signoff, pick_option, build, external/.test(e)), errs.join('\n'));
  assert.ok(errs.some((e) => e.includes(badEffort.toLowerCase()) && /unblock\.effort: easy or hard/.test(e)), errs.join('\n'));
  assert.ok(errs.some((e) => e.includes(notMap.toLowerCase()) && /unblock: \{ kind\?, effort\? \}/.test(e)), errs.join('\n'));
  assert.equal(errs.length, 3, errs.join('\n'));
});

test('CI premise routing sequence restores a proposed closure to the open backlog before routing', (t) => {
  const p = project(t);
  const id = create(p.b, { title: 'Proposed CI closure' }).id;
  const file = join(p.b.dir, `${id.toLowerCase()}.md`);
  setStatus(p.b, id, 'DONE');
  assert.equal(parseTask(readFileSync(file, 'utf8')).fm.status, 'DONE', 'the proposed closure is a status, in place');
  for (const args of [['status', id, 'TODO'], ['route', id, 'product', '--detail', 'premise: check contradicts task']]) {
    const result = p.cli(args);
    assert.equal(result.status, 0, result.stderr);
  }
  assert.equal(existsSync(join(p.b.dir, 'archive', `${id.toLowerCase()}.md`)), false);
  const row = ledger(p.b).rows.find(task => task.id === id);
  assert.equal(row.status, 'TODO');
  assert.equal(row.owner, 'operator');
  assert.equal(row.stream, 'needs_operator');
  assert.deepEqual(row.route, { class: 'product', detail: 'premise: check contradicts task' });
});

test('route <id> <class> --detail sets the route with owner and stream in one write, --undo clears it; lint checks it; an older row has none', (t) => {
  const { b, cli } = project(t);
  const pathOf = (id) => join(b.dir, `${id.toLowerCase()}.md`);
  const id = create(b, { title: 'Needs the operator' }).id;
  const before = readFileSync(pathOf(id), 'utf8');
  let r = cli(['route', id, 'ops', '--detail', 'access: CI billing is off']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), `${id} routed ops to operator (backlog/${id.toLowerCase()}.md)`);
  let row = ledger(b).rows.find((x) => x.id === id);
  assert.deepEqual([row.route, row.owner, row.stream], [{ class: 'ops', detail: 'access: CI billing is off' }, 'operator', 'needs_operator']);
  const text = readFileSync(pathOf(id), 'utf8');
  assert.equal(text.replace(/^(owner|stream|route): .*\n/gm, ''), before.replace(/^(owner|stream): .*\n/gm, ''), 'only the three lines change');
  r = cli(['route', id.toLowerCase(), 'product', '--detail', 'premise: two behaviours contradict', '--json']);
  assert.deepEqual(JSON.parse(r.stdout).data, { id, route: { class: 'product', detail: 'premise: two behaviours contradict' }, owner: 'operator', stream: 'needs_operator', file: `backlog/${id.toLowerCase()}.md` });
  assert.deepEqual(ledger(b).rows.find((x) => x.id === id).route.class, 'product', 'a second route replaces the first');
  assert.deepEqual(lint(b), []);

  // --undo clears the field and leaves owner and stream as they are
  r = cli(['route', id, '--undo']);
  assert.equal(r.status, 0, r.stderr);
  row = ledger(b).rows.find((x) => x.id === id);
  assert.deepEqual([row.route, row.owner, row.stream], [null, 'operator', 'needs_operator']);
  assert.doesNotMatch(readFileSync(pathOf(id), 'utf8'), /^route:/m);

  // refusals: a class outside the three, no detail, no task
  for (const [args, msg] of [[['route', id, 'urgent', '--detail', 'x'], /class must be one of product, ops, irreversible/], [['route', id, 'ops'], /--detail/],
    [['route', id, 'ops', '--detail', '  '], /--detail/], [['route', 'T-NOSUCHTASK00', 'ops', '--detail', 'x'], /no task T-NOSUCHTASK00/]]) {
    r = cli(args);
    assert.equal(r.status, 1, args.join(' '));
    assert.match(r.stderr, msg);
  }

  // an older needs_operator row with no route lints clean and reads route null; lint rejects a bad class and an empty detail
  const older = create(b, { title: 'Routed before the field', owner: 'operator', stream: 'needs_operator' }).id;
  assert.equal(ledger(b).rows.find((x) => x.id === older).route, null);
  assert.deepEqual(lint(b), []);
  const badClass = create(b, { title: 'Bad class' }).id;
  front(b, badClass, 'route: { class: someday, detail: why }');
  const empty = create(b, { title: 'Empty detail' }).id;
  front(b, empty, 'route: { class: ops, detail: "" }');
  const notMap = create(b, { title: 'Not a mapping' }).id;
  front(b, notMap, 'route: ops');
  const errs = lint(b);
  assert.ok(errs.some((e) => e.includes(badClass.toLowerCase()) && /route\.class: one of product, ops, irreversible/.test(e)), errs.join('\n'));
  assert.ok(errs.some((e) => e.includes(empty.toLowerCase()) && /route\.detail: why it needs the operator/.test(e)), errs.join('\n'));
  assert.ok(errs.some((e) => e.includes(notMap.toLowerCase()) && /route: \{ class, detail \}/.test(e)), errs.join('\n'));
  assert.equal(errs.length, 3, errs.join('\n'));
});

test('D5 criterion marks support column-zero lists', (t) => {
  const { b, cli } = project(t);
  const id = create(b, { title: 'Column-zero criteria' }).id;
  const file = join(b.dir, `${id.toLowerCase()}.md`);
  const before = readFileSync(file, 'utf8').replace('acceptance_criteria: []\n', [
    'kind: bugfix',
    'acceptance_criteria:',
    '# comment before the first item',
    '- id: AC1',
    '  text: First criterion',
    '  covers: regression-test',
    '  check: { command: node --test tests/x.test.mjs }',
    '# comment between items',
    '- id: AC2',
    '# column-zero comment within the last item',
    '  text: Last criterion',
    '  covers: suite-green',
    '  check: { command: npm test }',
    'extra: Preserve this top-level field',
    '',
  ].join('\n')) + '\nBody with - id: AC1 and done: false stays verbatim.\n';
  writeFileSync(file, before);
  assert.deepEqual(lint(b), [], 'column-zero lists are valid task YAML');
  for (const ac of ['AC1', 'AC2']) {
    const marked = cli(['ac', id, ac]);
    assert.equal(marked.status, 0, marked.stderr);
    assert.equal(readFileSync(file, 'utf8'), before.replace(`- id: ${ac}\n`, `- id: ${ac}\n  done: true\n`));
    assert.deepEqual(lint(b), []);
    const undone = cli(['ac', id, ac, '--undo']);
    assert.equal(undone.status, 0, undone.stderr);
    assert.equal(readFileSync(file, 'utf8'), before, 'undo preserves every original byte');
  }
  const unknown = cli(['ac', id, 'AC9']);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /has no criterion AC9/);
  assert.equal(readFileSync(file, 'utf8'), before);
});

test('ac <id> <AC-id> marks one criterion done in place, --undo clears it, unknown ids are errors, lint wants a boolean', (t) => {
  const { b, cli } = project(t);
  const pathOf = (id) => join(b.dir, `${id.toLowerCase()}.md`);
  const id = create(b, { title: 'Mark my progress' }).id;
  // the shapes a task file has by hand: a comment, a block item with folded text, a flow item
  writeFileSync(pathOf(id), readFileSync(pathOf(id), 'utf8').replace('acceptance_criteria: []\n', [
    'kind: bugfix',
    'acceptance_criteria:',
    '  # hand-written comment',
    '  - id: AC1',
    '    covers: regression-test',
    '    text: >-',
    '      It holds, over',
    '      two lines.',
    '    check: { command: node --test tests/x.test.mjs, expected_exit: 0 }',
    '  - { id: AC2, covers: suite-green, text: The suite passes., check: { command: npm test } }',
    '',
  ].join('\n')));
  const before = readFileSync(pathOf(id), 'utf8');
  const file = `backlog/${id.toLowerCase()}.md`;
  assert.equal(ledger(b).rows.find((r) => r.id === id).mark_with, `bin/backlog ac ${id}`, 'the row says how to mark one, as close_with says how to close');

  let r = cli(['ac', id, 'AC1']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), `${id} AC1 done (${file})`);
  let text = readFileSync(pathOf(id), 'utf8');
  assert.equal(text, before.replace('  - id: AC1\n', '  - id: AC1\n    done: true\n'), 'one line added under the id, nothing else changed');
  let rows = Object.fromEntries(ledger(b).rows.map((x) => [x.id, x]));
  assert.deepEqual(rows[id].acceptance_criteria.map((a) => [a.id, a.done ?? null]), [['AC1', true], ['AC2', null]], 'rowOf passes done through on each criterion');

  r = cli(['ac', id.toLowerCase(), 'ac2', '--json']);   // the ids in either case; a flow item
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { ok: true, data: { id, ac: 'AC2', done: true, file } });
  text = readFileSync(pathOf(id), 'utf8');
  assert.match(text, /^  - \{ id: AC2, covers: suite-green, text: The suite passes\., check: \{ command: npm test \}, done: true \}$/m);
  assert.match(text, /# hand-written comment\n  - id: AC1\n    done: true\n    covers: regression-test\n    text: >-\n      It holds, over\n      two lines\.\n/);
  assert.deepEqual(lint(b), [], 'a marked task lints clean');
  const marked = text;
  assert.equal(cli(['ac', id, 'AC1']).status, 0, 'marking a done criterion again');
  assert.equal(readFileSync(pathOf(id), 'utf8'), marked, 'changes nothing');

  r = cli(['ac', id, 'AC1', '--undo']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), `${id} AC1 not yet (${file})`);
  assert.equal(cli(['ac', id, 'AC2', '--undo']).status, 0);
  assert.equal(readFileSync(pathOf(id), 'utf8'), before, 'undone: the file as it was');
  assert.equal(cli(['ac', id, 'AC2', '--undo']).status, 0, 'undoing an unmarked criterion');
  assert.equal(readFileSync(pathOf(id), 'utf8'), before);

  // a mark written by hand as false, then set: the value changes in place
  writeFileSync(pathOf(id), before.replace('  - id: AC1\n', '  - id: AC1\n    done: false\n'));
  assert.equal(cli(['ac', id, 'AC1']).status, 0);
  assert.equal(readFileSync(pathOf(id), 'utf8'), before.replace('  - id: AC1\n', '  - id: AC1\n    done: true\n'));
  writeFileSync(pathOf(id), before);

  // errors, the file untouched: no such task, no such criterion, no criterion named
  r = cli(['ac', 'T-ZZZZZZZZZZZZ', 'AC1']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no task T-ZZZZZZZZZZZZ under backlog/);
  r = cli(['ac', id, 'AC9']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, new RegExp(`${id} has no criterion AC9 \\(AC1, AC2\\)`));
  r = cli(['ac', id]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /usage: backlog_cli\.mjs ac <id> <AC-id> \[--undo\]/);
  assert.equal(readFileSync(pathOf(id), 'utf8'), before);

  // lint: done is true or false, nothing else
  writeFileSync(pathOf(id), before.replace('  - id: AC1\n', '  - id: AC1\n    done: 1\n'));
  const errs = lint(b);
  assert.ok(errs.some((e) => e.startsWith(`${file}: `) && /acceptance_criteria\[0\]\.done: true or false/.test(e)), errs.join('\n'));
  assert.equal(errs.length, 1, errs.join('\n'));
  writeFileSync(pathOf(id), before.replace('  - id: AC1\n', '  - id: AC1\n    done: false\n'));
  assert.deepEqual(lint(b), []);
});

test('map: each inference on real task files, the field over it, as plaintext quadrants and as JSON', (t) => {
  const p = project(t);
  const { b } = p;
  const mk = (title, o = {}) => create(b, { title, ...o }).id;
  const decide = mk('Decide the wire format');
  const intent = mk('What did we mean', { stream: 'resolve_intent' });
  const signoff = mk('Sign off the release', { owner: 'operator', stream: 'needs_operator' });
  const external = mk('Wait on the vendor');
  setStatus(b, external, 'BLOCKED', 'vendor API not live');
  const small = mk('Small build', { points: 2 });
  const big = mk('Big build', { points: 5 });
  const picked = mk('Pick a queue', { points: 8 });
  front(b, picked, 'unblock: { kind: pick_option, effort: easy }');
  for (const id of [decide, intent, signoff, external, small, big, picked]) mk(`Waits on ${id}`, { points: id === picked ? 5 : 1, dependsOn: [id] });

  const r = p.cli(['map', '--json']);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.ok, true);
  assert.deepEqual(Object.keys(out.data), ['blockers', 'edges', 'cycles'], 'the graph facts');
  assert.equal(out.data.edges.length, 7);
  assert.deepEqual(out.data.cycles, []);
  const by = Object.fromEntries(out.data.blockers.map((m) => [m.id, [m.kind, m.effort, m.source.kind, m.impact]]));
  assert.deepEqual(by, {
    [decide]: ['decision', 'hard', 'inferred', 1], [intent]: ['decision', 'hard', 'inferred', 1],
    [signoff]: ['signoff', 'easy', 'inferred', 1], [external]: ['external', 'hard', 'inferred', 1],
    [small]: ['build', 'easy', 'inferred', 1], [big]: ['build', 'hard', 'inferred', 1],
    [picked]: ['pick_option', 'easy', 'field', 5],
  });
  assert.equal(out.data.blockers[0].id, picked, 'major-easy first');

  // the text: the quadrant table, then the flow, at the width asked for
  const text = p.cli(['map', '--width', '80']).stdout;
  const lines = text.trimEnd().split('\n');
  assert.match(lines[0], /^┌─+┬─+┬─+┐$/);
  assert.match(text, new RegExp(`^│ major +│ ${picked} +│ — +│$`, 'm'), 'the pick, major and easy');
  assert.match(text, /^│ frees ≥ 5 │ pick_option · frees 5 +│ +│$/m);
  assert.ok(lines.findIndex((l) => l.startsWith('top-down flow: the ready tasks at the top')) > 0, 'then the flow');
  assert.ok(text.includes(`┃ ${picked}`), 'a blocker\'s heavy box');
  for (const l of lines) assert.ok([...l].length <= 80, l);

  // a cycle: its banner opens the map, and its tasks leave the quadrants
  const ring = [mk('Ring one')];
  ring.push(mk('Ring two', { dependsOn: [ring[0]] }));
  const first = join(b.dir, `${ring[0].toLowerCase()}.md`);
  writeFileSync(first, readFileSync(first, 'utf8').replace(/^depends_on: \[\]$/m, `depends_on: [${ring[1]}]`));
  const cyc = p.cli(['map', '--width', '100']).stdout;
  const [lo, hi] = [...ring].sort();   // a ring is named from its lowest id
  assert.match(cyc.split('\n')[0], new RegExp(`^⟳ CYCLE {2}${lo} → ${hi} → ${lo}$`));
  assert.match(cyc.split('\n')[1], /one depends_on must be broken/);
  const facts = JSON.parse(p.cli(['map', '--json']).stdout).data;
  assert.deepEqual(facts.cycles, [[lo, hi]]);
  assert.deepEqual(facts.blockers.filter((x) => ring.includes(x.id)).map((x) => [x.quadrant, x.state]), [['cycle', 'cycle'], ['cycle', 'cycle']]);

  // --mermaid: a top-down flowchart, every edge exactly once
  const mm = p.cli(['map', '--mermaid']);
  assert.equal(mm.status, 0, mm.stderr);
  const chart = mm.stdout.trimEnd().split('\n');
  assert.equal(chart[0], 'flowchart TD');
  const drawn = chart.map((l) => l.match(/^ {2}n_(\S+) (?:-->|-\.->) n_(\S+)$/)).filter(Boolean).map((m) => `${m[1]} ${m[2]}`.replace(/_/g, '-')).sort();
  assert.deepEqual(drawn, facts.edges.map(([x, y]) => `${x} ${y}`).sort());
  assert.equal(chart.filter((l) => / -\.-> /.test(l)).length, 2, 'the ring\'s two edges dashed');
});

test('map runs in well under a second on a 200-task backlog', checkMapPerformance);

// Exercise the same 200-task check with a deterministic elapsed time: no CPU contention or sleeps needed.
for (const [mode, elapsed, fails] of [[undefined, 1500, false], ['0', 1500, false], ['1', 999, false], ['1', 1000, true]]) {
  test(`BF-MUZ4F546U445: map check with ORBIT_PERF_CHECK=${mode ?? 'unset'} ${fails ? 'rejects' : 'accepts'} ${elapsed} ms`, (t) => {
    const saved = process.env.ORBIT_PERF_CHECK;
    t.after(() => {
      if (saved === undefined) delete process.env.ORBIT_PERF_CHECK;
      else process.env.ORBIT_PERF_CHECK = saved;
    });
    if (mode === undefined) delete process.env.ORBIT_PERF_CHECK;
    else process.env.ORBIT_PERF_CHECK = mode;
    let tick = 0;
    t.mock.method(performance, 'now', () => tick++ * elapsed);
    if (fails) assert.throws(() => checkMapPerformance(t), /map took 1000 ms, process start included/);
    else checkMapPerformance(t);
  });
}

/** A batch run's folder under runs: run.json (with program when given) and its log, one JSON line per entry. */
function runFixture(runs, runId, { program = null, log = [] } = {}) {
  mkdirSync(join(runs, runId), { recursive: true });
  writeFileSync(join(runs, runId, 'run.json'), `${JSON.stringify({ run_id: runId, ...(program ? { program } : {}) })}\n`);
  writeFileSync(join(runs, runId, 'log.jsonl'), log.map((e) => `${JSON.stringify(e)}\n`).join(''));
}

test('origin: new stamps who minted the task, an agent with its program, run and unit, anyone else the operator', (t) => {
  const p = project(t);
  const runs = join(p.base, 'runs');
  const mint = (title, env = {}) => {
    const r = spawnExited(join(p.main, 'bin', 'backlog'), ['new', title, '--json'], { cwd: p.main, env: { ...p.env, ...env }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const { id, file } = JSON.parse(r.stdout).data;
    return { id, fm: parseTask(readFileSync(join(p.main, file), 'utf8')).fm };
  };
  const agent = (run, unit, session = 'sess-a') => ({ CHAIN_RUN_ID: run, CHAIN_UNIT: String(unit), CHAIN_SESSION_ID: session, CHAIN_RUNS_DIR: runs });
  const start = (unit, session = 'sess-a') => ({ event: 'unit-start', unit, session_id: session, ts: '2026-10-11T00:00:00Z' });

  assert.deepEqual(mint('By hand').fm.origin, { by: 'operator' }, 'no CHAIN_RUN_ID: the operator');
  assert.deepEqual(mint('Half set', { CHAIN_RUN_ID: 'r-solo' }).fm.origin, { by: 'operator' }, 'CHAIN_UNIT unset: the operator');

  runFixture(runs, 'r-member', { program: '2026-10-11-2', log: [start(3)] });
  const member = mint('Found in a member run', agent('r-member', 3));
  assert.deepEqual(member.fm.origin, { by: 'agent', program: '2026-10-11-2', run: 'r-member', unit: 3 });
  assert.match(readFileSync(join(p.main, 'backlog', `${member.id.toLowerCase()}.md`), 'utf8'), /^origin: \{ by: agent, program: 2026-10-11-2, run: r-member, unit: 3 \}$/m, 'one line');

  runFixture(runs, 'r-alone', { log: [start(2)] });
  assert.deepEqual(mint('Found in a lone run', agent('r-alone', 2)).fm.origin, { by: 'agent', run: 'r-alone', unit: 2 }, 'no program: the run is in none');

  // An agent launched for unit 3 that continued to unit 4: the unit its own session last started, not CHAIN_UNIT,
  // and never another session's.
  runFixture(runs, 'r-cont', { log: [start(3), { event: 'unit-end', unit: 3, session_id: 'sess-a' }, start(4), start(5, 'sess-b')] });
  assert.deepEqual(mint('Found after continuing', agent('r-cont', 3)).fm.origin, { by: 'agent', run: 'r-cont', unit: 4 });
  // before its first unit-start, or with no run folder to read, the launch unit
  assert.deepEqual(mint('Found before the first unit-start', agent('r-cont', 3, 'sess-new')).fm.origin, { by: 'agent', run: 'r-cont', unit: 3 });
  assert.deepEqual(mint('No run folder', agent('r-missing', 7)).fm.origin, { by: 'agent', run: 'r-missing', unit: 7 });

  // list --json carries it; a task minted before the field has origin null and lints clean
  const old = create(p.b, { title: 'Before origin', origin: null });
  assert.equal(parseTask(readFileSync(join(p.main, old.file), 'utf8')).fm.origin, undefined, 'origin null writes no field');
  const rows = Object.fromEntries(JSON.parse(p.cli(['list', '--json']).stdout).data.map((r) => [r.id, r]));
  assert.deepEqual(rows[member.id].origin, { by: 'agent', program: '2026-10-11-2', run: 'r-member', unit: 3 });
  assert.equal(rows[old.id].origin, null);
  assert.deepEqual(lint(p.b), []);
});

test('origin: lint accepts { by: operator } and { by: agent, program?, run, unit }, and refuses a malformed one', (t) => {
  const p = project(t);
  const put = (origin) => {
    const { file } = create(p.b, { title: 'Origin case', origin: null });
    const path = join(p.main, file);
    writeFileSync(path, readFileSync(path, 'utf8').replace(/^created:/m, `origin: ${origin}\ncreated:`));
    return file;
  };
  for (const ok of ['{ by: operator }', '{ by: agent, run: r-1, unit: 2 }', '{ by: agent, program: p-1, run: r-1, unit: 2 }']) put(ok);
  assert.deepEqual(lint(p.b), []);
  const bad = {
    agent: /origin: \{ by: agent, program\?, run, unit \} or \{ by: operator \}/,
    '[agent]': /origin: \{ by: agent, program\?, run, unit \} or \{ by: operator \}/,
    '{ by: robot }': /origin\.by: agent or operator/,
    '{ by: agent, unit: 2 }': /origin\.run: the run id, required for an agent/,
    '{ by: agent, run: "../x", unit: 2 }': /origin\.run: the run id, required for an agent/,
    '{ by: agent, run: r-1 }': /origin\.unit: a whole number above 0, required for an agent/,
    '{ by: agent, run: r-1, unit: 0 }': /origin\.unit: a whole number above 0, required for an agent/,
    '{ by: agent, run: r-1, unit: 2, program: "" }': /origin\.program: the program id, when there is one/,
    '{ by: operator, run: r-1 }': /origin: run is not a field of an operator's origin/,
    '{ by: agent, run: r-1, unit: 2, session: s }': /origin: session is not a field of an agent's origin/,
  };
  for (const [text, re] of Object.entries(bad)) {
    const file = put(text);
    assert.match(lint(p.b).filter((e) => e.startsWith(file)).join('\n'), re, text);
    rmSync(join(p.main, file));
  }
});

test('origin: a mint under ORBIT_DRAIN_ID is { by: agent, via: drain, drain }; lint accepts that shape and refuses a malformed one', (t) => {
  const p = project(t);
  const mint = (title, env = {}) => spawnExited(join(p.main, 'bin', 'backlog'), ['new', title, '--json'], { cwd: p.main, env: { ...p.env, ...env }, encoding: 'utf8' });
  const originOfMint = (r) => parseTask(readFileSync(join(p.main, JSON.parse(r.stdout).data.file), 'utf8')).fm.origin;

  // The loop exports ORBIT_DRAIN_ID to the agents it dispatches (ops/drain.mjs): their mints name the drain.
  const folded = mint('Found by a drain agent', { ORBIT_DRAIN_ID: 'en-mvz2gqpwx1p7' });
  assert.equal(folded.status, 0, folded.stderr);
  assert.deepEqual(originOfMint(folded), { by: 'agent', via: 'drain', drain: 'en-mvz2gqpwx1p7' });
  assert.match(readFileSync(join(p.main, JSON.parse(folded.stdout).data.file), 'utf8'), /^origin: \{ by: agent, via: drain, drain: en-mvz2gqpwx1p7 \}$/m, 'one line');
  // A batch run's unit is the nearer fact: inside one, the mint is the unit's, whatever drain variable it inherited.
  const unit = mint('Found in a batch unit', { ORBIT_DRAIN_ID: 'en-mvz2gqpwx1p7', CHAIN_RUN_ID: 'r-1', CHAIN_UNIT: '2', CHAIN_RUNS_DIR: join(p.base, 'runs') });
  assert.deepEqual(originOfMint(unit), { by: 'agent', run: 'r-1', unit: 2 });
  // An id that could not be a state folder is refused, and nothing is minted.
  const bad = mint('Under a bad drain id', { ORBIT_DRAIN_ID: '../elsewhere' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /ORBIT_DRAIN_ID "\.\.\/elsewhere" is not a drain id/);
  assert.deepEqual(lint(p.b), []);

  // The filter the report and a reader use to find a drain's mints.
  const ids = (...args) => JSON.parse(p.cli(['list', '--json', ...args]).stdout).data.map((r) => r.id);
  const foldedId = JSON.parse(folded.stdout).data.id;
  assert.deepEqual(ids('--origin', 'via:drain'), [foldedId]);
  assert.deepEqual(ids('--origin', 'drain:en-mvz2gqpwx1p7'), [foldedId]);
  assert.deepEqual(ids('--origin', 'drain:en-000000000000'), []);

  const put = (origin) => {
    const { file } = create(p.b, { title: 'Origin case', origin: null });
    const path = join(p.main, file);
    writeFileSync(path, readFileSync(path, 'utf8').replace(/^created:/m, `origin: ${origin}\ncreated:`));
    return file;
  };
  const refused = {
    '{ by: agent, via: drain }': /origin\.drain: the drain id, required for a drain/,
    '{ by: agent, via: drain, drain: "../x" }': /origin\.drain: the drain id, required for a drain/,
    '{ by: agent, via: drain, drain: en-a, run: r-1 }': /origin: run is not a field of an agent's origin/,
    '{ by: operator, via: drain, drain: en-a }': /origin\.via: seedling, when present/,
  };
  for (const [text, re] of Object.entries(refused)) {
    const file = put(text);
    assert.match(lint(p.b).filter((e) => e.startsWith(file)).join('\n'), re, text);
    rmSync(join(p.main, file));
  }
});

test('actuals: done writes what the run log knows into the closed task; with no CHAIN_* or no unit-end yet it still closes', (t) => {
  const p = project(t);
  const runs = join(p.base, 'runs');
  const close = (id, args = [], env = {}) => {
    const r = spawnExited(join(p.main, 'bin', 'backlog'), ['done', id, ...args], { cwd: p.main, env: { ...p.env, ...env }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const file = join(p.main, 'backlog', `${id.toLowerCase()}.md`);
    return { text: readFileSync(file, 'utf8'), fm: parseTask(readFileSync(file, 'utf8')).fm };
  };
  const agent = (run, unit, session = 'sess-a') => ({ CHAIN_RUN_ID: run, CHAIN_UNIT: String(unit), CHAIN_SESSION_ID: session, CHAIN_RUNS_DIR: runs });
  const where = { CHAIN_RUNS_DIR: runs };   // the program's boundary session: no CHAIN_RUN_ID or CHAIN_UNIT
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const e = (event, fields, ts = ago(0)) => ({ event, session_id: 'sess-a', ts, ...fields });

  // an operator's close: no run, so no actuals
  const byHand = create(p.b, { title: 'Closed by hand' }).id;
  assert.equal(close(byHand).fm.actuals, undefined);
  assert.equal(close(byHand).fm.status, 'DONE', 'done again on a closed task is a no-op that succeeds');

  // an agent's close, as AGENT.md orders it: before its unit-end, so no cost, pull request or CI yet. The unit is the
  // one its session is on (it continued from 3 to 4), the model the one it was launched with, the cycle so far.
  const start = ago(42);
  runFixture(runs, 'r-a', { log: [
    e('agent-launched', { unit: 3, pid: 1, model: 'claude-opus-5-5[1m]', budget_usd: 50 }, ago(90)),
    e('unit-start', { unit: 3, plan_unit: 'u3' }, ago(80)),
    e('unit-end', { unit: 3, pr: 7, merge_sha: 'abc', closed: [], routed: [], cost_usd: 2.25 }, ago(50)),
    e('unit-start', { unit: 4, plan_unit: 'u4' }, start),
  ] });
  const id = create(p.b, { title: 'Closed in a unit' }).id;
  const early = close(id, [], agent('r-a', 3));
  const { cycle_minutes: sofar, ...known } = early.fm.actuals;
  assert.deepEqual(known, { run: 'r-a', unit: 4, model: 'claude-opus-5-5[1m]' }, 'unknown fields are absent, never zero');
  assert.ok(sofar >= 42 && sofar <= 43, `cycle so far: ${sofar}`);
  assert.match(early.text, /^actuals: \{ run: r-a, unit: 4, model: "claude-opus-5-5\[1m\]", cycle_minutes: 4[23] \}$/m, 'one line');
  assert.deepEqual(lint(p.b), []);

  // the program's unit acceptance, once the unit has ended: --run and --unit, no CHAIN_* needed. The cost is the
  // unit's own (the session's figure less its previous unit-end's), the cycle runs to the unit-end.
  const log = join(runs, 'r-a', 'log.jsonl');
  writeFileSync(log, readFileSync(log, 'utf8') + [
    e('pr-opened', { unit: 4, pr: 9 }, ago(20)),
    e('unit-end', { unit: 4, pr: 9, merge_sha: 'def', closed: [id], routed: [], cost_usd: 5.5, ci_attempts: 2 }, ago(12)),
  ].map((x) => `${JSON.stringify(x)}\n`).join(''));
  const accepted = close(id, ['--run', 'r-a', '--unit', '4'], where);
  assert.deepEqual(accepted.fm.actuals, { run: 'r-a', unit: 4, model: 'claude-opus-5-5[1m]', pr: 9, cost_usd: 3.25, cycle_minutes: 30, ci_attempts: 2, first_pass: false, outcome: 'accepted' }, 'no provider on the launch and no plan snapshot: harness unknown; no program: refusals unknown');
  assert.equal(accepted.text.match(/^actuals:/gm).length, 1, 'the block is replaced, not repeated');

  // a provider with no price (cost_usd null) leaves cost out; a field once known is kept when a later pass cannot see it
  runFixture(runs, 'r-codex', { log: [e('unit-start', { unit: 1, plan_unit: 'u1' }, ago(10)), e('unit-end', { unit: 1, pr: 3, merge_sha: 'x', closed: [], routed: [], cost_usd: null, ci_attempts: 1 }, ago(5))] });
  const codex = create(p.b, { title: 'Closed by a Codex unit' }).id;
  assert.deepEqual(close(codex, ['--run', 'r-codex', '--unit', '1'], where).fm.actuals, { run: 'r-codex', unit: 1, pr: 3, cycle_minutes: 5, ci_attempts: 1, first_pass: true, outcome: 'accepted' });
  rmSync(join(runs, 'r-codex'), { recursive: true });
  assert.deepEqual(close(codex, ['--run', 'r-codex', '--unit', '1'], where).fm.actuals.pr, 3, 'no run folder on this machine: what was known stays');
  // another run's close replaces the block
  assert.deepEqual(close(codex, [], agent('r-other', 2)).fm.actuals, { run: 'r-other', unit: 2 });

  // show and list --json carry it; --run and --unit go together
  assert.deepEqual(JSON.parse(p.cli(['show', id, '--json']).stdout).data.actuals.pr, 9);
  assert.match(p.cli(['done', id, '--run', 'r-a']).stderr, /--run and --unit go together/);
  assert.match(p.cli(['done', id, '--run', '../x', '--unit', '1']).stderr, /not a run id/);
  assert.match(p.cli(['done', id, '--run', 'r-a', '--unit', '4x']).stderr, /--unit "4x" is not a unit number/);
  assert.deepEqual(lint(p.b), []);
});

test('actuals: harness, reason and outcome come from the launch and the plan snapshot, each absent when unknown', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-actuals-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const runs = join(base, 'runs');
  const ts = (minutes) => new Date(Date.UTC(2026, 9, 21, 12, minutes)).toISOString().replace(/\.\d+Z$/, 'Z');
  const e = (event, fields, minute = 0, session_id = 'sess-c') => ({ event, session_id, ts: ts(minute), ...fields });
  const member = (id, { engine = null, log = [] } = {}) => {
    mkdirSync(join(runs, id), { recursive: true });
    writeFileSync(join(runs, id, 'run.json'), JSON.stringify({ run_id: id, ...(engine ? { plan_snapshot: { engine } } : {}) }));
    writeFileSync(join(runs, id, 'log.jsonl'), log.map((x) => JSON.stringify(x) + '\n').join(''));
  };
  const launch = (provider, model = 'gpt-test') => e('agent-launched', { unit: 1, pid: 1, model, budget_usd: null, ...(provider ? { provider } : {}) }, 0);
  const start = e('unit-start', { unit: 1, plan_unit: 'u1' }, 1);
  const end = (fields = {}) => e('unit-end', { unit: 1, pr: 5, merge_sha: null, closed: [], routed: [], cost_usd: null, ...fields }, 20);
  const of = (run) => actualsOf({ runs, run, unit: 1, now: Date.UTC(2026, 9, 21, 12, 40) });
  const engine = { provider: 'claude', model: 'claude-test' };

  // harness from the launch line, reason from the plan snapshot
  member('r-reason', { engine: { ...engine, reason: 'quota: claude at 92%' }, log: [launch('codex'), start, end({ routed: ['T-AAAAAAAAAAAA'] })] });
  assert.deepEqual(of('r-reason'), { run: 'r-reason', unit: 1, model: 'gpt-test', harness: 'codex', reason: 'quota: claude at 92%', pr: 5, cycle_minutes: 19, outcome: 'routed' });

  // no provider, no plan snapshot, no unit-end: none of harness/reason/outcome
  member('r-bare', { log: [launch(null), start] });
  assert.deepEqual(of('r-bare'), { run: 'r-bare', unit: 1, model: 'gpt-test', cycle_minutes: 39 }, 'absent, never a default');

  // harness: the plan snapshot's provider when the launch line names none (a Claude launch logs no provider)
  member('r-plan', { engine, log: [launch(null, 'claude-test'), start, end()] });
  assert.deepEqual([of('r-plan').harness, of('r-plan').outcome, 'reason' in of('r-plan'), 'refusals' in of('r-plan')], ['claude', 'executed', false, false],
    'ended and nothing more is executed; a snapshot without a reason gives none; no refusal count');
  // a blank reason is no reason
  member('r-blank', { engine: { ...engine, reason: '  ' }, log: [start] });
  assert.equal('reason' in of('r-blank'), false);

  // outcome: a standalone run's unit-end naming its merge commit is accepted
  member('r-merged', { engine, log: [launch('codex'), start, end({ merge_sha: 'abc' })] });
  assert.deepEqual([of('r-merged').outcome, 'refusals' in of('r-merged')], ['accepted', false]);

  // outcome routed: the agent handed its task to the operator and nothing landed
  member('r-routed', { engine, log: [launch('codex'), start, end({ routed: ['T-AAAAAAAAAAAA'] })] });
  assert.equal(of('r-routed').outcome, 'routed');
});

test('actuals: lint accepts the block and refuses a malformed one; a task without it stays valid', (t) => {
  const p = project(t);
  const put = (actuals) => {
    const { file } = create(p.b, { title: 'Actuals case' });
    const path = join(p.main, file);
    writeFileSync(path, readFileSync(path, 'utf8').replace(/^created:/m, `actuals: ${actuals}\ncreated:`));
    return file;
  };
  create(p.b, { title: 'No actuals' });
  for (const ok of ['{ run: r-1, unit: 2 }', '{ run: r-1, unit: 2, model: "claude-opus-5-5[1m]", pr: 4, cost_usd: 1.25, cycle_minutes: 0, ci_attempts: 1, first_pass: true }',
    '{ run: r-1, unit: 2, model: gpt-test, harness: codex, reason: "quota: claude at 92%", outcome: skipped, refusals: 0 }']) put(ok);
  assert.deepEqual(lint(p.b), []);
  const bad = {
    '[r-1]': /actuals: \{ run, unit, model\?, harness\?, reason\?, pr\?, cost_usd\?, cycle_minutes\?, ci_attempts\?, first_pass\?, outcome\?, refusals\?, intake_rejections\?, cost_attribution\?, failure_class\? \}/,
    '{ unit: 2 }': /actuals\.run: the run id, required/,
    '{ run: r-1 }': /actuals\.unit: a whole number above 0, required/,
    '{ run: r-1, unit: 2, cost_usd: -1 }': /actuals\.cost_usd: a number of dollars, 0 or more/,
    '{ run: r-1, unit: 2, cost_usd: "3" }': /actuals\.cost_usd: a number of dollars, 0 or more/,
    '{ run: r-1, unit: 2, cycle_minutes: 1.5 }': /actuals\.cycle_minutes: a whole number, 0 or more/,
    '{ run: r-1, unit: 2, ci_attempts: 0 }': /actuals\.ci_attempts: a whole number above 0/,
    '{ run: r-1, unit: 2, first_pass: "yes" }': /actuals\.first_pass: true or false/,
    '{ run: r-1, unit: 2, pr: 0 }': /actuals\.pr: a pull request number/,
    '{ run: r-1, unit: 2, model: "" }': /actuals\.model: the model name/,
    '{ run: r-1, unit: 2, tokens: 5 }': /actuals: tokens is not an actuals field/,
    '{ run: r-1, unit: 2, harness: "" }': /actuals\.harness: the harness name/,
    '{ run: r-1, unit: 2, harness: 1 }': /actuals\.harness: the harness name/,
    '{ run: r-1, unit: 2, reason: "" }': /actuals\.reason: the recorded routing reason/,
    '{ run: r-1, unit: 2, outcome: merged }': /actuals\.outcome: accepted, executed, skipped or routed/,
    '{ run: r-1, unit: 2, refusals: -1 }': /actuals\.refusals: a whole number, 0 or more/,
    '{ run: r-1, unit: 2, refusals: "1" }': /actuals\.refusals: a whole number, 0 or more/,
  };
  for (const [text, re] of Object.entries(bad)) {
    const file = put(text);
    assert.match(lint(p.b).filter((e) => e.startsWith(file)).join('\n'), re, text);
    rmSync(join(p.main, file));
  }
});

test('the CLI answers the backlog CLI contract through a project shim, and the BACKLOG view reads it', async (t) => {
  const p = project(t);
  const id = JSON.parse(p.cli(['new', 'Ready one', '--points', '2', '--json']).stdout).data.id;
  const op = JSON.parse(p.cli(['new', 'Mine', '--owner', 'operator', '--json']).stdout).data.id;
  const list = JSON.parse(p.cli(['list', '--json']).stdout);
  assert.equal(list.ok, true);
  assert.deepEqual(list.data.map((r) => r.id).sort(), [id, op].sort());
  assert.equal(JSON.parse(p.cli(['show', id, '--json']).stdout).data.title, 'Ready one');
  assert.match(p.cli(['show', id.toLowerCase()]).stdout, /Ready one\nstatus TODO · owner agent · stream implement · 2 pt/);
  const missing = p.cli(['show', 'T-000000000000', '--json']);
  assert.equal(missing.status, 1);
  assert.equal(JSON.parse(missing.stdout).ok, false);
  assert.equal(p.cli(['lint']).status, 0);

  // Shared orientation requires tasks landed on the observed base, unlike checkout-scoped CLI reads.
  p.git('-C', p.main, 'add', 'backlog'); p.git('-C', p.main, 'commit', '-qm', 'land fixture tasks');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  const configFile = join(p.main, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.backlog.liveIndex = { enabled: false };
  writeFileSync(configFile, JSON.stringify(config));
  const saved = { ...process.env }; // env-allow: a snapshot of this process's own environment, restored after the test; no child
  t.after(() => { for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]; Object.assign(process.env, saved); });
  Object.assign(process.env, { ORBIT_BACKLOG_CLI: 'bin/backlog', ORBIT_BACKLOG_DIR: 'backlog', ORBIT_BACKLOG_OPERATOR: 'operator', ORBIT_BASE: p.config.branches.base });
  const { loadLedger, lensMembers } = await import('../ops/backlog_view.mjs');
  const cache = join(p.base, 'cache');
  mkdirSync(cache);
  const lenses = lensMembers(await loadLedger(p.main, cache));
  assert.deepEqual(lenses.ready.map((r) => r.id), [id], 'an agent task with nothing in its way is ready to dispatch');
  assert.deepEqual(lenses.me.map((r) => r.id), [op], "the operator's task is in For me");
});

test('mint cuts chore/mint-<slug> from origin/<base> with the task file uncommitted, and the not-landed watch sees it', (t) => {
  const p = project(t);
  const wt = join(p.base, 'wt');
  const run = (title) => spawnExited(process.execPath, [join(OPS, 'backlog_mint.mjs'), '--root', wt, title], { cwd: p.main, env: p.env, encoding: 'utf8' });
  const r = run('Make MINT work: for Orbit!');
  assert.equal(r.status, 0, r.stderr);
  const m = JSON.parse(r.stdout);
  assert.match(m.id, /^T-[0-9A-Z]{12}$/);
  assert.equal(m.branch, 'chore/mint-make-mint-work-for-orbit');
  assert.equal(m.worktree, join(wt, 'chore-mint-make-mint-work-for-orbit'));
  const file = join(m.worktree, 'backlog', `${m.id.toLowerCase()}.md`);
  assert.match(readFileSync(file, 'utf8'), /^title: "Make MINT work: for Orbit!"$/m);
  assert.match(readFileSync(file, 'utf8'), /^origin: \{ by: operator \}$/m, 'Ops → MINT is the operator minting');
  assert.equal(p.git('-C', m.worktree, 'status', '--porcelain'), `?? backlog/${m.id.toLowerCase()}.md`, 'written, not committed: the minting session commits it');
  assert.equal(p.git('-C', m.worktree, 'rev-parse', 'HEAD'), p.git('-C', p.main, 'rev-parse', `origin/${p.config.branches.base}`));
  assert.ok(!existsSync(join(p.main, 'backlog', `${m.id.toLowerCase()}.md`)), 'nothing is written to the main checkout');

  const again = JSON.parse(run('Make MINT work: for Orbit!').stdout);
  assert.equal(again.branch, 'chore/mint-make-mint-work-for-orbit-2', 'a second mint of the same title gets its own branch');

  const landing = spawnExited(process.execPath, ['--input-type=module', '-e',
    `const { mintLanding } = await import(${JSON.stringify(join(OPS, 'stranded_tasks.mjs'))}); console.log(JSON.stringify(mintLanding(${JSON.stringify(m.worktree)})));`],
  { env: { ...p.env, ORBIT_BACKLOG_DIR: 'backlog', ORBIT_BASE: p.config.branches.base }, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(landing.stdout), { branch: m.branch, tasks: [m.id] }, "the mint tab reads not landed until the task reaches origin/<base>");
});

test('the mint brief: the file to fill, isolation, one blocking question with landing consent, never the work itself', () => {
  const env = { ORBIT_BASE: 'main', ORBIT_PROJECT: 'demo', ORBIT_BACKLOG_CLI: 'bin/backlog', ORBIT_BACKLOG_DIR: 'backlog' };
  const brief = mintBrief({ id: 'T-ABCDEFGHIJKL', branch: 'chore/mint-x', worktree: '/w/chore-mint-x', title: 'X' }, env);
  assert.match(brief, /backlog\/t-abcdefghijkl\.md/);
  assert.match(brief, /orbit yolo rules/);
  assert.match(brief, /do not call EnterWorktree/);
  assert.match(brief, /ONE blocking question with AskUserQuestion/);
  assert.match(brief, /landing consent/);
  assert.match(brief, /orbit backlog lint/);
  assert.match(brief, /you write the task, you do not do it/);
  assert.match(brief, /When other tasks will wait on this one, set `unblock: \{ kind, effort \}` \(kind decision, signoff, pick_option, build or external; effort easy or hard\)/);
  assert.match(brief, /T-ABCDEFGHIJKL is committed but not landed/);
  assert.doesNotMatch(brief, /as the operator typed it/, 'no description, no quote');
  // the kind templates, as rules: pick a kind, read its template, cover every required tag; never edit a template
  assert.match(brief, /Pick the task's kind, one of bugfix, docs, feature, hook, ops-view, refactor.*run `<backlog cli> kind <id> <kind>`/);
  assert.match(brief, /templates\/kinds\/<kind>\.md/);
  assert.match(brief, /as rules, not suggestions: every tag its `required` lists is covered by a criterion that carries `covers: <tag>` and a check command/);
  assert.match(brief, /Never change a template in a mint/);
  const withDesc = mintBrief({ id: 'T-ABCDEFGHIJKL', branch: 'b', worktree: '/w', title: 'X', description: 'It breaks.\nFix it.' }, env);
  assert.match(withDesc, /> It breaks\.\n> Fix it\./);
  assert.doesNotMatch(brief, /mid-word/, 'no description, nothing that could be cut');
});

// BF-MV3FHHWZD479: on 2026-10-11 MINT's one-line box cut a 1 KB paste at "tell th", and the minting session built a
// criterion from the fragment, read backwards. Whatever cuts a description next, the brief has the session stop on it.
test('BF-MV3FHHWZD479: a description cut mid-word has the minting session stop and ask, not build criteria from the fragment', () => {
  const cut = mintBrief({ id: 'BF-ABCDEFGHIJKL', branch: 'b', worktree: '/w', title: 'X', description: 'When the merge lands, tell th' }, { ORBIT_BACKLOG_DIR: 'backlog' });
  assert.match(cut, /> When the merge lands, tell th\n/);
  assert.match(cut, /If it ends mid-word or mid-sentence, it may have been cut short: stop and ask the operator for the rest instead of building criteria from the fragment\./);
  assert.ok(cut.indexOf('mid-word') > cut.indexOf('tell th'), 'the warning follows the quoted description');
});

test('the dispatch brief closes the task in the same pull request when the row says how', () => {
  const row = { id: 'T-ABCDEFGHIJKL', title: 'Do it', status: 'TODO', acceptance_criteria: [] };
  const brief = (r) => spawnSync(process.execPath, [join(OPS, 'task_brief.mjs'), r.id, 'claude', '/repo'], { input: JSON.stringify({ data: [r] }), encoding: 'utf8' }).stdout;
  assert.match(brief({ ...row, close_with: 'bin/backlog done T-ABCDEFGHIJKL' }), /Close the task in the same pull request: run `bin\/backlog done T-ABCDEFGHIJKL`/);
  assert.doesNotMatch(brief(row), /Close the task/, 'a backlog CLI that gives no close_with gets the brief as before');
});

test('the dispatch brief marks progress on the branch: mark each local criterion in the worktree as it holds, commit it with the work, never push for a mark', () => {
  const row = { id: 'T-ABCDEFGHIJKL', title: 'Do it', status: 'TODO', acceptance_criteria: [{ id: 'AC1', text: 'It holds.' }], close_with: 'bin/backlog done T-ABCDEFGHIJKL' };
  const brief = (r) => spawnSync(process.execPath, [join(OPS, 'task_brief.mjs'), r.id, 'claude', '/repo'], { input: JSON.stringify({ data: [r] }), encoding: 'utf8' }).stdout;
  const marks = brief({ ...row, mark_with: 'bin/backlog ac T-ABCDEFGHIJKL' });
  assert.match(marks, /^- Mark each local criterion in your worktree as soon as it holds \(its check passes, or you have verified it another way\): `bin\/backlog ac T-ABCDEFGHIJKL <AC-id>` sets `done: true` on it in the task file\. Commit the mark with the work that met it, so BACKLOG shows your progress from this worktree\. Never push or open a pull request just to record a mark: the marks land in the pull request that closes the task\. For CI evidence, leave the local suite-green mark unset/m);
  assert.ok(marks.indexOf('Mark each local criterion') < marks.indexOf('Close the task in the same pull request'), 'marks come before the close step');
  // a backlog CLI that closes a task but has no ac command (another project's): the brief as before, no word of marks
  const without = brief(row);
  // The kind-template source path can itself contain "mark" (for example, this task's worktree).
  assert.doesNotMatch(without.replaceAll(ROOT, '/orbit-source'), /mark|done: true/i);
  assert.match(without, /Close the task in the same pull request: run `bin\/backlog done T-ABCDEFGHIJKL`/);
  assert.equal(marks.replace(/^- Mark each local criterion[^\n]*\n/m, ''), without, 'the one bullet is all that changes');
});

test('the unit brief tells a chain agent the same, additively: mark in the worktree as each criterion holds, commit with the work, never push for a mark, close as before', () => {
  const unit = readFileSync(join(ROOT, 'chain', 'briefs', 'BACKLOG-UNIT.md'), 'utf8').replace(/\s+/g, ' ');   // its hard wrap undone
  assert.match(unit, /\*\*Mark each local criterion as it holds\.\*\*/);
  assert.ok(unit.includes('run `<backlog cli> ac <id> <AC-id>` in your worktree'));
  assert.ok(unit.includes('Commit the mark with the work that met it'));
  assert.ok(unit.includes('Never push or open a pull request just to record a mark'));
  assert.ok(unit.includes('leave the local suite-green mark unset'));
  assert.ok(unit.includes('record the result in the pull request body'));
  assert.ok(unit.includes('A backlog CLI without an `ac` command has no marks'));
  assert.match(unit, /A task file is changed only by closing it, routing it, marking a criterion done, or minting found work/);
});

test("the dispatch brief adds only the assigned kind's method and tests, with found-work guidance for every row", () => {
  const row = { id: 'T-ABCDEFGHIJKL', title: 'Do it', status: 'TODO', acceptance_criteria: [] };
  const brief = (r) => spawnSync(process.execPath, [join(OPS, 'task_brief.mjs'), r.id, 'claude', '/repo'], { input: JSON.stringify({ data: [r] }), encoding: 'utf8' }).stdout;
  const before = brief(row);
  assert.doesNotMatch(before, /^## (?:Tests that prove it|How \(a )/m, 'an untyped assigned task gets no kind-specific method or test section');
  assert.match(before, /^## Found work\n/m, 'even an untyped assigned task receives the discovery step');
  assert.ok(before.includes('$ORBIT_HOME/plugin/skills/orbit-mint/SKILL.md'));
  const typed = brief({ ...row, kind: 'bugfix' });
  const m = typed.match(/\n\n## Tests that prove it \(a bugfix\)\n[\s\S]*?\n\n(?=## Where to work)/);
  assert.ok(m, typed);
  assert.ok(m[0].includes(section('bugfix', 'Tests that prove it')), "the kind's own section, whole");
  assert.match(m[0], /templates\/kinds\/bugfix\.md/);
  assert.match(m[0], /Do not edit the kind templates \(templates\/kinds\/\) unless this task is about them/);
  const withoutMethod = typed.replace(/\n\n## How \(a bugfix\)\n[\s\S]*?(?=\n\n## Tests that prove it)/, '');
  assert.equal(withoutMethod.replace(m[0], '\n\n'), before, 'only the kind tests and bugfix method are added');
  assert.equal(brief({ ...row, kind: 'no-such-kind' }), before, 'a kind with no template: as before');
});

// The lint of Orbit's own backlog is tests/backlog-lint.test.mjs, which orbit test affected selects for a backlog change.
test("Orbit's own config adopts its built-in backlog", () => {
  const check = spawnExited(process.execPath, [join(ROOT, 'plugin', 'lib', 'config.mjs'), 'check', ROOT], { encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr);
  const config = JSON.parse(readFileSync(join(ROOT, '.orbit', 'config.json'), 'utf8'));
  assert.equal(config.backlog.cli, 'ops/backlog_cli.mjs');
  assert.ok(config.commands.mint && config.commands.mintBrief, 'MINT works on Orbit itself');
});

test('ready distinguishes drafts, template defaults and runnable criteria without tightening lint', t => {
  const p = project(t);
  const task = create(p.b, { title: 'Readiness fixture' });
  const ready = (...flags) => p.cli(['ready', task.id, ...flags]);
  assert.equal(p.cli(['lint']).status, 0, 'a fresh mint still lints clean');
  let r = ready('--json');
  assert.equal(r.status, 1);
  assert.deepEqual(JSON.parse(r.stdout).data.reasons.map(r => r.code), ['no_criteria']);
  assert.match(ready().stdout, /no_criteria/);
  assert.equal(p.cli(['kind', task.id, 'feature']).status, 0);
  assert.equal(p.cli(['lint']).status, 0, 'a retrofit still lints clean');
  r = ready('--json');
  assert.equal(r.status, 1);
  assert.deepEqual(JSON.parse(r.stdout).data.reasons.map(r => r.code), ['template_default', 'template_default']);
  const file = join(p.main, task.file), fm = parseTask(readFileSync(file, 'utf8')).fm;
  fm.acceptance_criteria.forEach(a => a.check.command = 'npm test');
  writeFileSync(file, `---\n${JSON.stringify(fm)}\n---\n\nReady fixture\n`);
  r = ready('--json');
  assert.equal(r.status, 0, r.stderr);
  const verdict = JSON.parse(r.stdout).data;
  assert.deepEqual(verdict.warnings.map(w => w.code), ['spec_missing'], 'a warning, and the verdict stays ready');
  assert.deepEqual({ ...verdict, warnings: [] }, { ready: true, unknown: false, reasons: [], warnings: [] });
  assert.match(ready().stdout, /ready to dispatch/);
  assert.equal(p.cli(['ready', 'T-NOTFOUND0000', '--json']).status, 1);
});

test('ready refuses a closed task', async t => {
  for (const status of ['DONE', 'WONTFIX']) {
    await t.test(status, t => {
      const p = project(t);
      const task = create(p.b, { title: 'Closed readiness fixture' });
      const file = join(p.main, task.file);
      writeFileSync(file, readFileSync(file, 'utf8').replace('acceptance_criteria: []', [
        'kind: bugfix', 'acceptance_criteria:',
        '  - { id: AC1, covers: regression-test, text: The regression passes., check: { command: npm test } }',
        '  - { id: AC2, covers: suite-green, text: The suite passes., check: { command: npm test } }',
      ].join('\n')));
      const ready = (...flags) => p.cli(['ready', task.id, ...flags]);
      const todo = ready();
      assert.equal(todo.status, 0, todo.stderr);
      assert.equal(todo.stdout.trim(), `${task.id}: ready to dispatch`);
      assert.deepEqual({ ...JSON.parse(ready('--json').stdout).data, warnings: [] }, { ready: true, unknown: false, reasons: [], warnings: [] });

      const closed = p.cli(status === 'DONE' ? ['done', task.id, '--json'] : ['status', task.id, status, '--json']);
      assert.equal(closed.status, 0, closed.stderr);
      assert.equal(JSON.parse(closed.stdout).data.file, task.file, 'the CLI closed the task where it is');
      assert.equal(parseTask(readFileSync(file, 'utf8')).fm.status, status);
      assert.equal(existsSync(join(p.b.dir, 'archive', `${task.id.toLowerCase()}.md`)), false);

      const text = ready();
      assert.equal(text.status, 1, text.stdout);
      assert.match(text.stdout, /not ready to dispatch/);
      assert.match(text.stdout, new RegExp(`closed:.*${status}`));
      const json = ready('--json');
      assert.equal(json.status, 1, json.stdout);
      assert.deepEqual(JSON.parse(json.stdout).data, {
        ready: false, unknown: false, reasons: [{ code: 'closed', detail: `status ${status}` }],
      });
      assert.equal(p.cli(['lint']).status, 0, 'closed tasks still lint clean');
    });
  }
});


test('lint requires two distinct reasoned alternatives from the rollout date, including closed and archived tasks', t => {
  const p = project(t);
  const row = create(p.b, { title: 'Decision format' });
  const path = join(p.main, row.file), original = readFileSync(path, 'utf8');
  const cases = [
    ['2026-10-12', 'one option', 0],
    ['2026-10-13', '', 1],
    ['2026-10-14', 'one (rejected: effort)', 1],
    ['2026-10-13', 'one; two', 1],
    ['2026-10-13', 'one (rejected: effort); two (rejected: )', 1],
    ['2026-10-13', '(rejected: effort); two (rejected: scope)', 1],
    ['2026-10-13', 'one (rejected: effort); one (rejected: scope)', 1],
    ['2026-10-13', 'one  path (rejected: effort); one path (rejected: scope)', 1],
    ['2026-10-13', 'one (rejected: effort) junk (rejected: ); two (rejected: scope)', 1],
    ['2026-10-13', 'one (rejected: effort (extra)); two (rejected: scope; cost)', 0],
    ['2026-10-13', 'one (rejected: effort); two (rejected: scope)', 0],
    ['2026-10-14', 'one (rejected: effort); two (rejected: scope); three (rejected: risk)', 0],
  ];
  for (const [date, alternatives, want] of cases) {
    writeFileSync(path, `${original}\nAgent decision (${date}, yolo): reuse it. Why: existing pattern. Alternatives: ${alternatives}\n`);
    const r = p.cli(['lint']);
    assert.equal(r.status, want, `${date}: ${alternatives}: ${r.stdout} ${r.stderr}`);
    if (want) assert.match(r.stdout, /Agent decision.*at least two.*rejected:/);
  }
  writeFileSync(path, `${original}\nAgent decision (2026-10-13, yolo): reuse it. Why: pattern. Alternatives: one\n`);
  setStatus(p.b, row.id, 'DONE');
  const closed = p.cli(['lint']);
  assert.equal(closed.status, 1, closed.stdout);
  assert.match(closed.stdout, new RegExp(`${row.file}.*Agent decision`));
  // The frozen archive's files are checked the same way.
  mkdirSync(join(p.b.dir, 'archive'), { recursive: true });
  renameSync(path, join(p.b.dir, 'archive', row.file.split('/').at(-1)));
  const archived = p.cli(['lint']);
  assert.equal(archived.status, 1, archived.stdout);
  assert.match(archived.stdout, /backlog\/archive\/.*Agent decision/);
});

test('lint exempts exact pre-rollout committed lines, even when dated on the rollout day, but refuses new ones', t => {
  const p = project(t);
  const row = create(p.b, { title: 'Historical decisions' });
  const path = join(p.main, row.file), original = readFileSync(path, 'utf8');
  const old = 'Agent decision (2026-10-13, yolo): keep it. Why: pattern. Alternatives: one';
  writeFileSync(path, `${original}\n${old}\n`);
  Object.assign(p.env, { GIT_AUTHOR_DATE: '2026-10-12T16:00:00Z', GIT_COMMITTER_DATE: '2026-10-12T16:00:00Z' });
  p.git('-C', p.main, 'add', row.file);
  p.git('-C', p.main, 'commit', '-qm', 'pre-rollout decision');
  delete p.env.GIT_AUTHOR_DATE;
  delete p.env.GIT_COMMITTER_DATE;
  assert.equal(p.cli(['lint']).status, 0, 'already committed before rollout');
  setStatus(p.b, row.id, 'DONE');
  assert.equal(p.cli(['lint']).status, 0, 'closing preserves the exemption');
  mkdirSync(join(p.b.dir, 'archive'), { recursive: true });
  const archived = join(p.b.dir, 'archive', row.file.split('/').at(-1));
  renameSync(path, archived);
  assert.equal(p.cli(['lint']).status, 0, 'so does an older move into the archive: the exemption follows the file name');
  writeFileSync(archived, `${readFileSync(archived, 'utf8')}\n${old.replace('keep it', 'change it')}\n`);
  const r = p.cli(['lint']);
  assert.equal(r.status, 1, r.stdout);
  assert.equal((r.stdout.match(/Agent decision.*at least two/g) ?? []).length, 1, r.stdout);
});


test('lint binds historical exemptions to the same task and the number of old line occurrences', t => {
  const p = project(t);
  const first = create(p.b, { title: 'Existing record' }), second = create(p.b, { title: 'New record' });
  const path = join(p.main, first.file), other = join(p.main, second.file);
  const old = 'Agent decision (2026-10-13, yolo): keep it. Why: pattern. Alternatives: one';
  writeFileSync(path, `${readFileSync(path, 'utf8')}\n${old}\n`);
  Object.assign(p.env, { GIT_AUTHOR_DATE: '2026-10-12T16:00:00Z', GIT_COMMITTER_DATE: '2026-10-12T16:00:00Z' });
  p.git('-C', p.main, 'add', 'backlog');
  p.git('-C', p.main, 'commit', '-qm', 'historical record');
  delete p.env.GIT_AUTHOR_DATE;
  delete p.env.GIT_COMMITTER_DATE;
  writeFileSync(path, `${readFileSync(path, 'utf8')}\n${old}\n`);
  writeFileSync(other, `${readFileSync(other, 'utf8')}\n${old}\n`);
  const r = p.cli(['lint']);
  assert.equal(r.status, 1, r.stdout);
  assert.equal((r.stdout.match(/Agent decision.*at least two/g) ?? []).length, 2, r.stdout);
});


test('seedling mint provenance and copied decisions survive task creation, show, list and lint', t => {
  const p = project(t);
  const operator = 'Operator decision (2026-10-13): reminders are opt-in.';
  const agent = 'Agent decision (2026-10-13, yolo): reuse the queue. Why: existing pattern. Alternatives: a second queue (rejected: duplicates delivery); synchronous sends (rejected: blocks the request)';
  // A minting agent selects these two lines from the note for this task; other decisions stay in the note.
  const summary = `Add opt-in reminders.\n\n${operator}\n${agent}`;
  for (const note of ['~/orbit-ideas/reminders.md', '/external/ideas/reminders.md']) for (const session of [undefined, '01a00000-1111-2222-3333-444444444444']) {
    const origin = { by: 'operator', via: 'seedling', note, ...(session ? { session } : {}) };
    const made = create(p.b, { title: 'Mint from seedling', summary, origin });
    const shown = p.cli(['show', made.id, '--json']);
    assert.equal(shown.status, 0, shown.stderr);
    assert.deepEqual(JSON.parse(shown.stdout).data.origin, origin);
    assert.equal(JSON.parse(shown.stdout).data.summary, summary);
    const listed = p.cli(['list', '--json']);
    assert.equal(listed.status, 0, listed.stderr);
    assert.deepEqual(JSON.parse(listed.stdout).data.find(r => r.id === made.id).origin, origin);
    const checked = p.cli(['lint']);
    assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  }
});

test('lint refuses malformed seedling origins without changing legacy operator or agent origins', t => {
  const p = project(t);
  const cases = [
    ['{ by: operator, via: other, note: /ideas/a.md }', /origin.via: seedling/],
    ['{ by: operator, via: seedling }', /origin.note:.*required/],
    ['{ by: operator, via: seedling, note: "" }', /origin.note:/],
    ['{ by: operator, via: seedling, note: "  " }', /origin.note:/],
    ['{ by: operator, via: seedling, note: 12 }', /origin.note:/],
    ['{ by: operator, via: seedling, note: /ideas/a.md, session: "" }', /origin.session:/],
    ['{ by: operator, via: seedling, note: /ideas/a.md, session: "  " }', /origin.session:/],
    ['{ by: operator, via: seedling, note: /ideas/a.md, session: pending }', /origin.session:/],
    ['{ by: operator, via: seedling, note: /ideas/a.md, session: 12 }', /origin.session:/],
    ['{ by: operator, note: /ideas/a.md }', /note is not a field/],
    ['{ by: operator, session: s }', /session is not a field/],
    ['{ by: agent, run: r-1, unit: 1, via: seedling, note: /ideas/a.md }', /via is not a field/],
    ['{ by: operator, via: seedling, note: /ideas/a.md, extra: nope }', /extra is not a field/],
  ];
  const made = create(p.b, { title: 'Origin validation' });
  const path = join(p.main, made.file), initial = readFileSync(path, 'utf8');
  for (const [origin, error] of cases) {
    writeFileSync(path, initial.replace(/^origin:.*$/m, `origin: ${origin}`));
    const checked = p.cli(['lint']);
    assert.equal(checked.status, 1, origin);
    assert.match(checked.stdout, error, origin);
  }
  for (const origin of ['{ by: operator }', '{ by: agent, run: r-1, unit: 1 }']) {
    writeFileSync(path, initial.replace(/^origin:.*$/m, `origin: ${origin}`));
    assert.equal(p.cli(['lint']).status, 0, origin);
  }
});

test('standalone MINT carries relevant seedling decisions and current note provenance into its task', () => {
  const b = mintBrief({ id: 'T-ABCDEFGHIJKL', branch: 'chore/mint-x', worktree: '/w', title: 'X', description: 'Mint from /ideas/x.md' }, { ORBIT_BACKLOG_DIR: 'backlog' });
  assert.match(b, /seedling.*idea note/);
  assert.match(b, /copy verbatim.*decision lines.*bear on.*task.*body/i);
  assert.match(b, /criteria and specs.*Decisions/);
  assert.match(b, /origin: \{ by: operator, via: seedling, note: <path>, session: <id> \}/);
  assert.match(b, /current note.*Session.*header/);
  assert.match(b, /missing, blank or pending.*omit.*session/);
});


test('blocking claims carry through show/list and lint requires a known AC, evidence and reverse dependency', t => {
  const p = project(t);
  const target = create(p.b, { title: 'Planned work' });
  const found = create(p.b, { title: 'Found blocker' });
  const targetPath = join(p.main, target.file), foundPath = join(p.main, found.file);
  const targetFm = parseTask(readFileSync(targetPath, 'utf8')).fm;
  Object.assign(targetFm, { depends_on: [found.id], kind: 'feature', acceptance_criteria: [{ id: 'AC1', text: 'Runnable check', covers: ['behaviour-test', 'docs-updated', 'suite-green'], check: { command: 'node --test tests/check.test.mjs' } }] });
  writeFileSync(targetPath, `---\n${JSON.stringify(targetFm)}\n---\n`);
  const fm = parseTask(readFileSync(foundPath, 'utf8')).fm;
  const valid = [{ task: target.id, ac: 'AC1', evidence: 'node --test tests/check.test.mjs' }];
  const put = (blocks, critical = false) => writeFileSync(foundPath, `---\n${JSON.stringify({ ...fm, blocks, critical })}\n---\n`);
  put(valid);
  assert.equal(p.cli(['lint']).status, 0);
  assert.deepEqual(JSON.parse(p.cli(['show', found.id, '--json']).stdout).data.blocks, valid);
  assert.equal(JSON.parse(p.cli(['list', '--json']).stdout).data.find(r => r.id === found.id).critical, false);
  put([{ ...valid[0], evidence: 'src/check.mjs:12' }], true);
  assert.equal(p.cli(['lint']).status, 0);
  for (const [blocks, critical, error] of [
    [[{ ...valid[0], task: 'T-ZZZZZZZZZZZZ' }], false, /unknown task/],
    [[{ ...valid[0], ac: 'AC99' }], false, /unknown criterion/],
    [[{ ...valid[0], evidence: '  ' }], false, /evidence/],
    [[{ task: target.id, ac: 'AC1' }], false, /evidence/],
    ['bad', false, /blocks:.*list/],
    [[null], false, /blocks\[0\]/],
    [valid, 'yes', /critical:.*boolean/],
  ]) {
    put(blocks, critical);
    const result = p.cli(['lint']);
    assert.equal(result.status, 1, JSON.stringify(blocks));
    assert.match(result.stdout, error);
  }
  put(valid);
  writeFileSync(targetPath, `---\n${JSON.stringify({ ...targetFm, depends_on: [] })}\n---\n`);
  assert.match(p.cli(['lint']).stdout, /depends_on.*found blocker|depends_on.*claim/i);
});

test('Einstein origins lint and list --origin via:einstein filters minted research separately', t => {
  const p=project(t), origin={by:'agent',via:'einstein',note:'/ideas/einstein/run/PROPOSALS.md',run:'2026-10-13-signal-scan-aaaaaaaa'};
  const task=create(p.b,{title:'Investigate proposal',type:'RS',origin});
  create(p.b,{title:'Operator task',origin:{by:'operator'}});
  const checked=p.cli(['lint']); assert.equal(checked.status,0,checked.stdout+checked.stderr);
  const listed=p.cli(['list','--json','--origin','via:einstein']); assert.equal(listed.status,0,listed.stderr);
  assert.deepEqual(JSON.parse(listed.stdout).data.map(r=>r.id),[task.id]);
  const invalid=p.cli(['list','--json','--origin','via:bogus']); assert.equal(invalid.status,1);
});

// The routing ledger and the evaluation gate (NF-MVHPYZ7FAHYF; docs/research/routing-evidence.md, "Routing ledger" and
// "Evaluation gate"): a derived view over committed actuals and the run logs on this machine, never a file.
function ledgerProject(t) {
  const p = project(t);
  const commit = (message) => { p.git('-C', p.main, 'add', '-A'); p.git('-C', p.main, 'commit', '-q', '-m', message); };
  const made = [];
  // Mint every task first (points at mint), then close them with their actuals in a second commit.
  const mint = ({ title, points = 2, type = null, origin = { by: 'agent' } }) => {
    const task = create(p.b, { title, points, type, origin });
    made.push(task); return task;
  };
  // A close is a status edit in place, in the block layout the CLI writes: the landing reading (statusLandings) is the
  // status line's history, so a hand-written flow mapping would hide it, as it hides from the CLI's own close.
  const write = (task, fm) => writeFileSync(join(p.main, task.file), `---\n${stringifyYaml(fm, { lineWidth: 0 }).trimEnd()}\n---\n\n${task.title}\n`);
  const close = (task, { kind = 'docs', points = null, actuals }) => {
    const fm = parseTask(readFileSync(join(p.main, task.file), 'utf8')).fm;
    write(task, { ...fm, status: 'DONE', kind, ...(points == null ? {} : { points }), ...(actuals ? { actuals } : {}) });
  };
  const reopen = (task) => write(task, { ...parseTask(readFileSync(join(p.main, task.file), 'utf8')).fm, status: 'TODO' });
  const runLog = (run, lines) => {
    const dir = join(p.main, '.orbit', 'chain', run); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'log.jsonl'), lines.map((l) => JSON.stringify({ ts: '2026-10-20T10:00:00Z', session_id: 's', ...l })).join('\n') + '\n');
  };
  return { ...p, mint, close, reopen, commit, runLog };
}

const dispatched = { session: 'aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb', harness: 'codex', model: 'ledger-test' };
function ledgerGh(p, fixtures) {
  const file = join(p.base, 'github.json'), touched = join(p.base, 'github-called');
  writeFileSync(file, JSON.stringify(fixtures));
  const bin = join(p.base, 'github-bin'); mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}
const fs = require('node:fs');
fs.writeFileSync(${JSON.stringify(touched)}, 'called');
const fixtures = JSON.parse(fs.readFileSync(${JSON.stringify(file)}));
const key = process.argv.slice(2).join(' ');
if (!(key in fixtures)) { console.error('unexpected gh request: ' + key); process.exit(1); }
const value = fixtures[key];
if (value === 'fail') process.exit(1);
process.stdout.write(typeof value === 'string' ? value : JSON.stringify(value));
`, { mode: 0o755 });
  p.env.PATH = `${bin}:${p.env.PATH}`;
  return { touched, file };
}

for (const mode of ['merge', 'squash', 'plain', 'uncommitted', 'reopened', 'batch']) {
  test(`ledger derives pr and outcome for a dispatched task: ${mode} landing`, t => {
    const p = ledgerProject(t), task = p.mint({ title: `${mode} close` }); p.commit('mint');
    const gh = ledgerGh(p, {});
    if (mode === 'reopened') {
      p.close(task, { actuals: dispatched }); p.commit('Previous close (#11)');
      p.reopen(task);
      p.commit('Reopen task');
    }
    if (mode === 'merge') p.git('-C', p.main, 'switch', '-q', '-c', 'feat/close');
    p.close(task, { actuals: mode === 'batch' ? { run: 'r-batch', unit: 1, pr: 9, outcome: 'routed' } : dispatched });
    if (!['uncommitted', 'reopened'].includes(mode)) p.commit(mode === 'squash' || mode === 'batch' ? 'Close task (#13)' : 'Close task');
    if (mode === 'merge') {
      p.git('-C', p.main, 'switch', '-q', p.config.branches.base);
      p.git('-C', p.main, 'merge', '-q', '--no-ff', '-m', 'Merge pull request #12 from fixture/feat/close', 'feat/close');
    }
    const expected = mode === 'merge' ? [12, null, 'landed'] : mode === 'squash' ? [13, null, 'landed']
      : mode === 'batch' ? [9, 'routed', 'unit'] : [null, null, null];
    const before = p.git('-C', p.main, 'diff', 'HEAD');
    const result = p.cli(['ledger', '--json']); assert.equal(result.status, 0, result.stderr);
    const [row] = JSON.parse(result.stdout).data;
    assert.deepEqual([row.pr, row.outcome, row.outcome_source], expected);
    const table = p.cli(['ledger']); assert.equal(table.status, 0, table.stderr);
    const header = table.stdout.split('\n').find(l => l.startsWith('ID ')).split(/ {2,}/);
    const cells = table.stdout.split('\n').find(l => l.startsWith(task.id)).split(/ {2,}/);
    assert.deepEqual([cells[header.indexOf('PR')], cells[header.indexOf('OUTCOME')]], expected.slice(0, 2).map(x => x === null ? '?' : String(x)));
    assert.equal(existsSync(gh.touched), false, 'the default ledger makes no GitHub call');
    assert.equal(p.git('-C', p.main, 'diff', 'HEAD'), before, 'no actuals are backfilled');
  });
}

function ciLedgerProject(t) {
  const p = ledgerProject(t), fixtures = {}, tasks = [];
  const api = path => `api repos/{owner}/{repo}/${path}`;
  const job = (attempt, conclusion, minute = attempt, extra = {}) => ({ name: 'ci-ok', run_attempt: attempt, status: 'completed', conclusion,
    started_at: `2026-10-01T10:${String(minute).padStart(2, '0')}:00Z`, steps: [{ started_at: `2026-10-01T10:${String(minute).padStart(2, '0')}:00Z`, conclusion }], ...extra });
  const run = (id, jobs, extra = {}) => ({ id, jobs, name: 'test', event: 'pull_request', status: 'completed', conclusion: 'success', run_attempt: Math.max(...jobs.map(j => j.run_attempt), 1), created_at: '2026-10-01T10:00:00Z', ...extra });
  const scenarios = [
    [run(101, [job(1, 'success')])],
    [run(102, [job(1, 'failure'), job(2, 'success')])],
    [run(103, [job(1, 'failure', 1, { steps: [], annotations: [{ message: 'The job was not started because your spending limit needs to be increased.' }] }), job(2, 'success')])],
    [run(104, [job(1, 'failure')], { conclusion: 'failure' }), run(105, [job(1, 'success', 4)], { created_at: '2026-10-01T10:03:00Z' })],
    [run(106, [job(1, 'cancelled')], { conclusion: 'cancelled' }), run(107, [job(1, 'success', 4)], { created_at: '2026-10-01T10:03:00Z' })],
  ];
  for (let i = 0; i < scenarios.length; i++) tasks.push(p.mint({ title: `CI scenario ${i}` }));
  const sibling = p.mint({ title: 'Same PR, same evidence' });
  const batch = p.mint({ title: 'Recorded BATCH CI' });
  p.commit('mint');
  scenarios.forEach((history, i) => {
    const pr = 20 + i, branch = `feat/close-${i}`;
    p.close(tasks[i], { actuals: dispatched });
    if (i === 0) p.close(sibling, { actuals: dispatched });
    if (i === 1) p.close(batch, { actuals: { run: 'r', unit: 1, pr, outcome: 'accepted', ci_attempts: 7, first_pass: false } });
    p.commit(`Close CI scenario (#${pr})`);
    fixtures[api(`pulls/${pr}`)] = { number: pr, head: { ref: branch, repo: { id: 1 } }, created_at: '2026-10-01T09:00:00Z', merged_at: '2026-10-01T11:00:00Z' };
    fixtures[api(`actions/workflows/test.yml/runs?event=pull_request&branch=${encodeURIComponent(branch)}&per_page=100&page=1`)] = {
      total_count: history.length, workflow_runs: history.map(({ jobs, ...r }) => ({ ...r, head_branch: branch, head_repository: { id: 1 }, pull_requests: [] })).reverse(),
    };
    for (const r of history) fixtures[api(`actions/runs/${r.id}/jobs?filter=all&per_page=100&page=1`)] = { total_count: r.jobs.length, jobs: r.jobs };
  });
  return { ...p, tasks, sibling, batch, fixtures, gh: ledgerGh(p, fixtures) };
}

test('ledger --ci counts executed CI attempts through the first green ci-ok, excluding billing blocks and cancelled pushes', t => {
  const p = ciLedgerProject(t);
  const offline = p.cli(['ledger', '--json']); assert.equal(offline.status, 0, offline.stderr);
  assert.ok(JSON.parse(offline.stdout).data.filter(r => r.outcome_source === 'landed').every(r => r.ci_attempts === null && r.first_pass === null));
  assert.equal(existsSync(p.gh.touched), false);
  const result = p.cli(['ledger', '--ci', '--json']); assert.equal(result.status, 0, result.stderr); assert.equal(result.stderr, '');
  const rows = new Map(JSON.parse(result.stdout).data.map(r => [r.id, r]));
  assert.deepEqual([...p.tasks, p.sibling, p.batch].map(t => [rows.get(t.id).ci_attempts, rows.get(t.id).first_pass]),
    [[1, true], [2, false], [1, true], [2, false], [1, true], [1, true], [7, false]]);
  const gate = p.cli(['ledger', '--gate', 'codex/ledger-test', '--ci', '--json']); assert.equal(gate.status, 0, gate.stderr);
  const metrics = JSON.parse(gate.stdout).data.candidate_metrics;
  assert.deepEqual(metrics.ci_attempts, { median: 1, n: 6 });
  assert.equal(metrics.accepted, 0, 'green CI alone is not objective acceptance');
});

for (const failure of ['fail', '{broken', { total_count: 1, workflow_runs: [] }]) {
  test(`ledger --ci reports unavailable evidence once and exits successfully: ${JSON.stringify(failure)}`, t => {
    const p = ciLedgerProject(t);
    const first = 'api repos/{owner}/{repo}/pulls/24';
    p.fixtures[first] = failure;
    writeFileSync(p.gh.file, JSON.stringify(p.fixtures));
    const result = p.cli(['ledger', '--ci', '--json']); assert.equal(result.status, 0, result.stderr);
    const rows = JSON.parse(result.stdout).data;
    assert.ok(rows.filter(r => r.outcome_source === 'landed').every(r => r.ci_attempts === null && r.first_pass === null));
    assert.equal(rows.find(r => r.id === p.batch.id).ci_attempts, 7);
    assert.equal(result.stderr.trim().split('\n').length, 1);
    assert.match(result.stderr, /^warning: ledger --ci: .*unknown/);
  });
}

test('ledger --ci refuses to infer first pass from truncated workflow history', t => {
  const p = ciLedgerProject(t);
  const key = 'api repos/{owner}/{repo}/actions/workflows/test.yml/runs?event=pull_request&branch=feat%2Fclose-4&per_page=100&page=1';
  const listed = p.fixtures[key];
  // A complete first page alone would claim first pass. Ten incomplete pages must leave it unknown.
  for (let page = 1; page <= 10; page++) p.fixtures[key.replace('&page=1', `&page=${page}`)] = { total_count: 1001, workflow_runs: Array(100).fill(listed.workflow_runs[0]) };
  writeFileSync(p.gh.file, JSON.stringify(p.fixtures));
  const result = p.cli(['ledger', '--ci', '--json']); assert.equal(result.status, 0, result.stderr);
  assert.ok(JSON.parse(result.stdout).data.filter(r => r.outcome_source === 'landed').every(r => r.ci_attempts === null && r.first_pass === null));
  assert.match(result.stderr, /incomplete workflow_runs within the 10-page limit/);
  assert.equal(result.stderr.trim().split('\n').length, 1);
});

/** Eight incumbent rows (gpt-6.1-sol, six without a recorded harness as the 2026-10 archive has) and the candidates of each verdict. */
function gateFixture(t) {
  const p = ledgerProject(t);
  const rows = [];
  const unit = (model, i, actuals, kind = i % 2 ? 'docs' : 'bugfix', harness = 'codex') => rows.push({ title: `${model} ${i}`, kind, actuals: { run: `2026-10-${String(10 + i).padStart(2, '0')}-1-fixture-0-1`, unit: i, model, ...(harness ? { harness } : {}), pr: 100 + i, cycle_minutes: 30, ci_attempts: 1, first_pass: true, outcome: 'accepted', refusals: 0, ...actuals } });
  for (let i = 1; i <= 8; i++) unit('gpt-6.1-sol', i, i === 5 ? { first_pass: false, ci_attempts: 2 } : {}, undefined, i <= 2 ? 'codex' : null);
  for (let i = 1; i <= 5; i++) unit('beam-pass', i, { cycle_minutes: 40 });
  for (let i = 1; i <= 5; i++) unit('beam-fail', i, i <= 3 ? { first_pass: false, ci_attempts: 2 } : {});
  for (let i = 1; i <= 5; i++) unit('beam-refused', i, i === 1 ? { refusals: 1 } : {});
  for (let i = 1; i <= 5; i++) unit('beam-slow', i, { cycle_minutes: 50 });
  for (let i = 1; i <= 3; i++) unit('beam-few', i, {});
  const tasks = rows.map((r) => p.mint({ title: r.title }));
  p.commit('mint');
  rows.forEach((r, i) => p.close(tasks[i], { kind: r.kind, actuals: r.actuals }));
  p.commit('close');
  return p;
}

test('ledger joins each closed task with actuals to its mint points, origin and the local run log, and groups the table by harness and model', (t) => {
  const p = ledgerProject(t);
  const a = p.mint({ title: 'Landed on Codex', points: 2, type: 'BF' });
  const b = p.mint({ title: 'Landed on Claude', points: 3, origin: { by: 'operator' } });
  const c = p.mint({ title: 'Legacy row without harness', points: 1 });
  const open = p.mint({ title: 'Still open' });
  const noActuals = p.mint({ title: 'Closed by hand' });
  p.commit('mint');
  p.close(a, { kind: 'bugfix', points: 5, actuals: { run: '2026-10-20-1-fixture-0-1', unit: 2, model: 'gpt-6.1-sol', harness: 'codex', reason: 'quota: claude at 92%', pr: 12, cycle_minutes: 30, ci_attempts: 1, first_pass: true, outcome: 'accepted', refusals: 0 } });
  p.close(b, { kind: 'feature', actuals: { run: '2026-10-21-2-fixture-0-1', unit: 1, model: 'claude-opus-5-5[1m]', harness: 'claude', pr: 13, cost_usd: 4.5, cycle_minutes: 45, ci_attempts: 2, first_pass: false, outcome: 'accepted' } });
  p.close(c, { kind: 'docs', actuals: { run: '2026-10-11-3-fixture-0-2', unit: 4, model: 'gpt-6.1-sol', pr: 9, cycle_minutes: 20, first_pass: true } });
  p.close(noActuals, { kind: 'docs', actuals: null });
  p.commit('close');
  // Unit 2's own usage is the session's cumulative figure less unit 1's; unit 1 of the other run has no earlier unit-end.
  p.runLog('2026-10-20-1-fixture-0-1', [
    { event: 'unit-end', unit: 1, pr: 11, merge_sha: 'a', closed: [], routed: [], usage: { input: 10, cache_creation: 100, cache_read: 1000, output: 5 }, throttled: 1 },
    { event: 'unit-end', unit: 2, pr: 12, merge_sha: 'b', closed: [a.id], routed: [], usage: { input: 15, cache_creation: 160, cache_read: 1900, output: 9 }, throttled: 3 },
  ]);
  const before = p.git('-C', p.main, 'status', '--porcelain');
  const r = p.cli(['ledger', '--json']); assert.equal(r.status, 0, r.stderr);
  const data = JSON.parse(r.stdout).data;
  assert.deepEqual(data.map((x) => x.id).sort(), [a.id, b.id, c.id].sort(), 'one row per closed task with an actuals block');
  const ra = data.find((x) => x.id === a.id);
  assert.deepEqual(ra, { id: a.id, title: 'Landed on Codex', type: 'BF', kind: 'bugfix', points_mint: 2, origin_by: 'agent',
    run: '2026-10-20-1-fixture-0-1', run_date: '2026-10-20', unit: 2, pr: 12, harness: 'codex', harness_inferred: false, model: 'gpt-6.1-sol', reason: 'quota: claude at 92%',
    outcome: 'accepted', outcome_source: 'unit', first_pass: true, ci_attempts: 1, refusals: 0, intake_rejections: null, cycle_minutes: 30, cycle_source: 'unit', cost_usd: null,
    usage: { input: 5, cache_creation: 60, cache_read: 900, output: 4 }, throttled: 2, refusal_source: 'program', operator_review: null });
  const rb = data.find((x) => x.id === b.id);
  assert.equal(rb.usage, null, 'no run folder on this machine: unknown, not zero'); assert.equal(rb.throttled, null);
  assert.equal(rb.origin_by, 'operator'); assert.equal(rb.cost_usd, 4.5); assert.equal(rb.refusals, null); assert.equal(rb.type, 'T');
  const rc = data.find((x) => x.id === c.id);
  assert.equal(rc.harness, 'codex'); assert.equal(rc.harness_inferred, true, 'an old row without a harness reads its model\'s registry row');
  assert.equal(rc.outcome, null); assert.equal(rc.ci_attempts, null);
  const table = p.cli(['ledger']); assert.equal(table.status, 0, table.stderr);
  const lines = table.stdout.split('\n');
  const groups = lines.filter((l) => /^## /.test(l));
  assert.deepEqual(groups, ['## claude/claude-opus-5-5[1m] (1 row)', '## codex/gpt-6.1-sol (2 rows; harness inferred from the registry for 1)']);
  assert.ok(lines.indexOf(groups[1]) < lines.findIndex((l) => l.startsWith(a.id)) && lines.indexOf(groups[0]) < lines.findIndex((l) => l.startsWith(b.id)));
  assert.match(table.stdout, /^LEDGER 3 rows \(1 with usage\)/);
  assert.match(lines.find((l) => l.startsWith(a.id)), /5\/60\/900\/4/);
  assert.match(lines.find((l) => l.startsWith(b.id)), /\?/);
  const since = JSON.parse(p.cli(['ledger', '--json', '--since', '2026-10-21']).stdout).data;
  assert.deepEqual(since.map((x) => x.id), [b.id], '--since keeps runs dated on or after the day');
  assert.equal(p.cli(['ledger', '--since', 'yesterday']).status, 1, 'a date is YYYY-MM-DD');
  assert.equal(p.git('-C', p.main, 'status', '--porcelain'), before, 'the ledger writes nothing');
});

test('ledger before any closed task, and with a torn run log, stays empty or unknown rather than failing', (t) => {
  const p = ledgerProject(t);
  const empty = p.cli(['ledger']); assert.equal(empty.status, 0, empty.stderr); assert.equal(empty.stdout.trim(), '(no closed tasks with actuals)');
  const a = p.mint({ title: 'Torn log' }); p.commit('mint');
  p.close(a, { actuals: { run: '2026-10-20-1-fixture-0-1', unit: 1, model: 'gpt-6.1-sol', harness: 'codex' } }); p.commit('close');
  const dir = join(p.main, '.orbit', 'chain', '2026-10-20-1-fixture-0-1'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'log.jsonl'), '{"event":"unit-end","unit":1,"usage":{"input":1');
  const r = JSON.parse(p.cli(['ledger', '--json']).stdout).data;
  assert.equal(r.length, 1); assert.equal(r[0].usage, null); assert.equal(r[0].run_date, '2026-10-20');
});

// An Ops or headless dispatch closes with its session and no cycle: the ledger measures it from the session's first
// transcript timestamp to the first-parent commit that landed its close (EN-MVT21WOHRO0F).
test('ledger fills cycle_minutes for an Ops dispatch', (t) => {
  const p = ledgerProject(t), base = p.config.branches.base;
  const session = (n) => `${String(n).repeat(8)}-1111-2222-3333-444444444444`;
  const claude = p.mint({ title: 'Ops Claude dispatch' }), codex = p.mint({ title: 'Ops Codex dispatch' });
  const batch = p.mint({ title: 'Batch unit' }), lost = p.mint({ title: 'Transcript gone' });
  const late = p.mint({ title: 'Transcript after landing' }), pending = p.mint({ title: 'Close uncommitted' });
  p.commit('mint');
  // The task's pull request: the close on its branch at 10:30, merged into the base at 10:40.
  p.git('-C', p.main, 'switch', '-q', '-c', 'feat/close');
  p.close(claude, { kind: 'feature', actuals: { session: session(1), harness: 'claude', model: 'claude-opus-5-5' } });
  p.close(codex, { kind: 'bugfix', actuals: { session: session(2), harness: 'codex', model: 'test-codex' } });
  p.close(batch, { kind: 'docs', actuals: { run: '2026-10-29-1-fixture-0-1', unit: 1, model: 'gpt-6.1-sol', harness: 'codex', cycle_minutes: 48 } });
  p.close(lost, { kind: 'docs', actuals: { session: session(3), harness: 'claude' } });
  p.close(late, { kind: 'docs', actuals: { session: session(4), harness: 'codex' } });
  p.env.GIT_COMMITTER_DATE = '2026-10-29T10:30:00Z'; p.commit('close');
  p.git('-C', p.main, 'switch', '-q', base);
  p.env.GIT_COMMITTER_DATE = '2026-10-29T10:40:00Z'; p.git('-C', p.main, 'merge', '-q', '--no-ff', '-m', 'Merge pull request', 'feat/close');
  delete p.env.GIT_COMMITTER_DATE;
  p.close(pending, { kind: 'docs', actuals: { session: session(5), harness: 'codex' } });
  // Claude keeps the transcript in the projects folder of the session's directory: the task's worktree, whose branch
  // names the task. Its first lines carry no timestamp; the first one that does is when the session began.
  const worktree = join(p.main, '.claude', 'worktrees', `feat-${claude.id.toLowerCase()}-ops-claude-dispatch`);
  const projects = join(p.env.HOME, '.claude', 'projects', worktree.replace(/[^a-zA-Z0-9]/g, '-'));
  mkdirSync(projects, { recursive: true });
  writeFileSync(join(projects, `${session(1)}.jsonl`), jsonl([{ type: 'custom-title', customTitle: 'x', sessionId: session(1) },
    { type: 'user', timestamp: '2026-10-29T10:15:00.000Z', sessionId: session(1) }, { type: 'assistant', timestamp: '2026-10-29T10:16:00.000Z' }]));
  // A Codex rollout opens with session_meta, whose instructions can outrun the first read of the file's head.
  const rollouts = join(p.env.HOME, '.codex', 'sessions', '2026', '10', '29'); mkdirSync(rollouts, { recursive: true });
  const rollout = (n, at) => writeFileSync(join(rollouts, `rollout-2026-10-29T00-00-00-${session(n)}.jsonl`),
    jsonl([{ timestamp: at, type: 'session_meta', payload: { id: session(n), instructions: 'é'.repeat(100_000) } }, { timestamp: '2026-10-29T12:00:00.000Z', type: 'event_msg', payload: {} }]));
  rollout(2, '2026-10-29T10:09:00.000Z'); rollout(4, '2026-10-29T10:41:00.000Z'); rollout(5, '2026-10-29T10:00:00.000Z');

  const r = p.cli(['ledger', '--json']); assert.equal(r.status, 0, r.stderr);
  const cycle = Object.fromEntries(JSON.parse(r.stdout).data.map((x) => [x.id, [x.cycle_minutes, x.cycle_source]]));
  assert.deepEqual(cycle, {
    [claude.id]: [25, 'landed'], [codex.id]: [31, 'landed'], [batch.id]: [48, 'unit'],
    [lost.id]: [null, null], [late.id]: [null, null], [pending.id]: [null, null],
  }, 'merge time less the first transcript timestamp; a BATCH unit keeps its own; no transcript, a start after the landing or an uncommitted move is unknown, never 0');

  const table = p.cli(['ledger']); assert.equal(table.status, 0, table.stderr);
  const lines = table.stdout.split('\n'), cells = (l) => l.split(/ {2,}/);
  const min = (id) => { const at = lines.findIndex((l) => l.startsWith(id)); const head = lines.slice(0, at).findLast((l) => l.startsWith('ID ')); return cells(lines[at])[cells(head).indexOf('MIN')]; };
  assert.deepEqual([claude, codex, batch, lost].map((x) => min(x.id)), ['25', '31', '48', '?']);
  const gate = JSON.parse(p.cli(['ledger', '--gate', 'codex/test-codex', '--json']).stdout).data;
  assert.deepEqual(gate.candidate_metrics.cycle_minutes, { median: 31, n: 1 }, 'without unit cycles the gate selects landed cycles on both sides');
});

test('ledger --gate reports the evaluation gate against the incumbent on the same kinds, with the sample beside every rate, at each verdict', (t) => {
  const p = gateFixture(t);
  const before = p.git('-C', p.main, 'status', '--porcelain');
  const gate = (candidate, ...extra) => { const r = p.cli(['ledger', '--gate', candidate, '--json', ...extra]); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).data; };
  const pass = gate('codex/beam-pass');
  assert.deepEqual(pass.candidate, { harness: 'codex', model: 'beam-pass' });
  assert.deepEqual(pass.incumbent, { harness: 'codex', model: 'gpt-6.1-sol' }, 'the incumbent is the other model with the most rows on the same kinds');
  assert.deepEqual(pass.kinds, ['bugfix', 'docs']);
  assert.deepEqual(pass.thresholds, { min_units: 5, roster_units: 20, share_tolerance: 0.2, cycle_factor: 1.5 });
  assert.deepEqual(pass.candidate_metrics, { units: 5, accepted: 5, first_pass: { share: 1, n: 5 }, objective: { accepted: 0, refused: 0, unknown: 0 }, operator_review: { accepted: 0, refused: 0 }, refusals: { total: 0, rate: 0, n: 5, accepted_observed: 5, intake_rejections: 0 }, cycle_minutes: { median: 40, n: 5 }, ci_attempts: { median: 1, n: 5 } });
  assert.deepEqual(pass.incumbent_metrics, { units: 8, accepted: 8, first_pass: { share: 0.875, n: 8 }, objective: { accepted: 0, refused: 0, unknown: 0 }, operator_review: { accepted: 0, refused: 0 }, refusals: { total: 0, rate: 0, n: 8, accepted_observed: 8, intake_rejections: 0 }, cycle_minutes: { median: 30, n: 8 }, ci_attempts: { median: 1, n: 8 } });
  assert.deepEqual(pass.checks.map((c) => [c.name, c.pass]), [['refusals', true], ['first_pass', true], ['ci_attempts', true], ['cycle_minutes', true]]);
  assert.equal(pass.verdict, 'pass'); assert.equal(pass.roster_ready, false);
  assert.deepEqual(pass.by_kind, [
    { kind: 'bugfix', candidate: { first_pass: { share: 1, n: 2 }, units: 2 }, incumbent: { first_pass: { share: 1, n: 4 }, units: 4 } },
    { kind: 'docs', candidate: { first_pass: { share: 1, n: 3 }, units: 3 }, incumbent: { first_pass: { share: 0.75, n: 4 }, units: 4 } },
  ]);
  const fail = gate('codex/beam-fail');
  assert.equal(fail.verdict, 'fail'); assert.deepEqual(fail.checks.filter((c) => !c.pass).map((c) => c.name), ['first_pass', 'ci_attempts']);
  assert.equal(fail.candidate_metrics.first_pass.share, 0.4); assert.equal(fail.candidate_metrics.ci_attempts.median, 2);
  const refused = gate('codex/beam-refused');
  assert.equal(refused.verdict, 'fail'); assert.deepEqual(refused.checks.filter((c) => !c.pass).map((c) => c.name), ['refusals']);
  assert.deepEqual(refused.candidate_metrics.refusals, { total: 1, rate: 0.2, n: 5, accepted_observed: 5, intake_rejections: 0 });
  const slow = gate('codex/beam-slow');
  assert.equal(slow.verdict, 'fail'); assert.deepEqual(slow.checks.filter((c) => !c.pass).map((c) => c.name), ['cycle_minutes']);
  const few = gate('codex/beam-few');
  assert.equal(few.verdict, 'insufficient'); assert.match(few.reason, /3 accepted units? of the 5 the note asks/);
  assert.equal(few.candidate_metrics.units, 3);
  const none = gate('codex/beam-unknown');
  assert.equal(none.verdict, 'insufficient'); assert.match(none.reason, /no ledger row/); assert.equal(none.incumbent, null);
  const slug = gate('codex/reflection/beam-unknown');
  assert.deepEqual(slug.candidate, { harness: 'codex', model: 'reflection/beam-unknown' }, 'a host slug with one "/" is a model id (CH-MVHREO6SD9QN)');
  assert.equal(slug.verdict, 'insufficient');
  const explicit = gate('codex/beam-pass', '--incumbent', 'codex/beam-fail');
  assert.deepEqual(explicit.incumbent, { harness: 'codex', model: 'beam-fail' }); assert.equal(explicit.verdict, 'pass');
  const text = p.cli(['ledger', '--gate', 'codex/beam-fail']); assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /^GATE codex\/beam-fail vs codex\/gpt-6\.1-sol on bugfix, docs: fail/m);
  assert.match(text.stdout, /first-pass 2\/5 \(40%\) vs 7\/8 \(88%\)/);
  assert.match(text.stdout, /refusals 0 in 5 units \(0%\)/);
  assert.match(text.stdout, /cycle minutes \(unit\) median 30 \(n 5\) vs 30 \(n 8\), within 1\.5×/);
  assert.match(text.stdout, /thresholds: docs\/research\/routing-evidence\.md/);
  for (const bad of ['beam-pass', 'codex/', 'other/beam-pass', 'codex/beam pass', 'codex/vendor/beam/extra', 'codex/vendor/']) assert.equal(p.cli(['ledger', '--gate', bad]).status, 1, bad);
  assert.equal(p.git('-C', p.main, 'status', '--porcelain'), before, 'the gate writes nothing');
});

// Dispatch closure reads the harness's live session, not a Stop-hook roll-up or a neighbouring session.
const DISPATCH_SESSION = 'aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb';
const OTHER_SESSION = 'cccccccc-1111-2222-3333-dddddddddddd';
const jsonl = (rows) => rows.map(r => JSON.stringify(r)).join('\n') + '\n';
const claudeMessage = (id, usage, model = 'claude-opus-5-5') => ({
  type: 'assistant', message: { id, model, usage, content: [{ type: 'text', text: 'working' }] },
});
const claudeRecord = () => jsonl([
  claudeMessage('one', { input_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 30, output_tokens: 40 }),
  claudeMessage('one', { input_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 30, output_tokens: 40 }),
]);
const codexRecord = (cwd) => jsonl([
  { type: 'session_meta', payload: { id: DISPATCH_SESSION, cwd } },
  { type: 'turn_context', payload: { model: 'test-codex' } },
  { type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 100, cached_input_tokens: 30, output_tokens: 10 } } } },
  { type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 200, cached_input_tokens: 80, output_tokens: 20 } } } },
]);

function dispatchActualsFixture(t, provider, headless = false) {
  const p = project(t), task = create(p.b, { title: 'Dispatched work' });
  // ps is the process boundary: the ancestor is a Claude process with a harness-owned session record.
  const ps = join(p.main, 'bin', 'ps');
  writeFileSync(ps, '#!/bin/sh\nprintf "1 claude\\n"\n'); chmodSync(ps, 0o755);
  const sessions = join(p.env.HOME, '.claude', 'sessions'); mkdirSync(sessions, { recursive: true });
  // The child CLI's parent is this test process, exactly the PID it first probes.
  if (provider === 'claude') writeFileSync(join(sessions, `${process.pid}.json`), JSON.stringify({ sessionId: DISPATCH_SESSION, cwd: p.main }));
  p.env.PATH = `${join(p.main, 'bin')}:${p.env.PATH}`;
  if (provider === 'codex') p.env.CODEX_THREAD_ID = DISPATCH_SESSION;
  const dir = provider === 'claude'
    ? join(p.env.HOME, '.claude', 'projects', p.main.replace(/[^a-zA-Z0-9]/g, '-'))
    : join(p.env.HOME, '.codex', 'sessions', '2026', '10', '25');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, provider === 'claude' ? `${DISPATCH_SESSION}.jsonl` : `rollout-2026-10-25-${DISPATCH_SESSION}.jsonl`);
  writeFileSync(file, provider === 'claude' ? claudeRecord() : codexRecord(p.main));
  writeFileSync(join(dir, provider === 'claude' ? `${OTHER_SESSION}.jsonl` : `rollout-2026-10-25-${OTHER_SESSION}.jsonl`), claudeRecord());
  let runFile;
  if (headless) {
    p.env.ORBIT_DISPATCH_RUN = 'task-fixture-1';
    p.env.ORBIT_STATE_DIR = join(p.base, 'state');
    const runDir = join(p.env.ORBIT_STATE_DIR, 'dispatch', p.env.ORBIT_DISPATCH_RUN); mkdirSync(runDir, { recursive: true });
    runFile = join(runDir, 'run.json');
    writeFileSync(runFile, JSON.stringify({ id: p.env.ORBIT_DISPATCH_RUN, task: task.id, worktree: p.main, provider, session: provider === 'claude' ? DISPATCH_SESSION : null }));
    writeFileSync(join(runDir, 'events.jsonl'), jsonl([{ type: 'thread.started', thread_id: DISPATCH_SESSION }]));
    // Headless attribution comes from the launch, not the calling operator's thread.
    p.env.CODEX_THREAD_ID = OTHER_SESSION;
  }
  const close = () => {
    const result = p.cli(['done', task.id, '--json']);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).data.status, 'DONE');
    return { actuals: parseTask(readFileSync(join(p.main, task.file), 'utf8')).fm.actuals, result };
  };
  return { ...p, task, file, runFile, close };
}

for (const headless of [false, true]) for (const provider of ['claude', 'codex']) {
  test(`actuals: ${headless ? 'headless' : 'Ops'} ${provider} closure records only its session's cost and tokens`, (t) => {
    const p = dispatchActualsFixture(t, provider, headless);
    const expected = provider === 'claude'
      ? { session: DISPATCH_SESSION, harness: 'claude', model: 'claude-opus-5-5', cost_usd: 0.000946, usage: { input: 10, cache_creation: 20, cache_read: 30, output: 40 }, context_pct: 0 }
      : { session: DISPATCH_SESSION, harness: 'codex', model: 'test-codex', usage: { input: 120, cache_read: 80, output: 20 } };
    assert.deepEqual(p.close().actuals, expected);
    assert.deepEqual(p.close().actuals, expected, 'closing twice never sums cumulative usage twice');
    const report = p.cli(['ledger', '--json']); assert.equal(report.status, 0, report.stderr);
    assert.deepEqual(JSON.parse(report.stdout).data[0].usage, expected.usage, 'the routing ledger exposes the captured tokens without a BATCH log');
    const valid = p.cli(['lint']); assert.equal(valid.status, 0, valid.stdout + valid.stderr);
  });
}

test('actuals: a session that closes several tasks never records one total twice', (t) => {
  const p = dispatchActualsFixture(t, 'claude');
  const first = p.close().actuals;
  writeFileSync(p.file, claudeRecord() + jsonl([
    claudeMessage('two', { input_tokens: 5, cache_creation_input_tokens: 6, cache_read_input_tokens: 7, output_tokens: 8 }),
  ]));
  const second = create(p.b, { title: 'Second task' });
  assert.equal(p.cli(['done', second.id]).status, 0);
  const actuals = parseTask(readFileSync(join(p.main, second.file), 'utf8')).fm.actuals;
  assert.deepEqual(actuals.usage, { input: 5, cache_creation: 6, cache_read: 7, output: 8 });
  const totals = sessionActuals('claude', DISPATCH_SESSION, readFileSync(p.file, 'utf8'));
  assert.ok(Math.abs(actuals.cost_usd + first.cost_usd - totals.cost_usd) < 1e-12);
  assert.deepEqual(p.close().actuals, first, 'refresh excludes its own block from subtraction');
  for (const key of Object.keys(totals.usage)) assert.equal(first.usage[key] + actuals.usage[key], totals.usage[key]);
});

test('actuals: missing or regressed counters stay unknown across task allocations', (t) => {
  const p = dispatchActualsFixture(t, 'claude');
  const prior = create(p.b, { title: 'Earlier allocation' });
  setStatus(p.b, prior.id, 'DONE', null, { actuals: {
    session: DISPATCH_SESSION, harness: 'claude', cost_usd: 1,
    usage: { input: 100, cache_read: 3 },
  } });
  // Archive allocations also count, including missing fields. Never assume missing means zero.
  const archive = join(p.b.dir, 'archive', '2026-11'); mkdirSync(archive, { recursive: true });
  renameSync(join(p.main, prior.file), join(archive, prior.file.split('/').at(-1)));
  const a = p.close().actuals;
  assert.equal(a.cost_usd, undefined, 'negative cost is unknown');
  assert.deepEqual(a.usage, { cache_read: 27 }, 'negative input and missing prior buckets are unknown');
  writeFileSync(p.file, jsonl([claudeMessage('partial', { input_tokens: 120, output_tokens: 50 })]));
  const partial = p.close().actuals;
  assert.equal(partial.cost_usd, undefined);
  assert.deepEqual(partial.usage, { input: 20 }, 'a missing current bucket stays absent');
});

test('actuals: closing a task another session did does not borrow the closer figures', (t) => {
  for (const session of [OTHER_SESSION, null]) {
    const p = dispatchActualsFixture(t, 'claude');
    p.env.ORBIT_STATE_DIR = join(p.base, 'state');
    const dir = join(p.env.ORBIT_STATE_DIR, 'dispatch', 'task-other-1');
    mkdirSync(dir, { recursive: true });
    const codexDir = join(p.env.HOME, '.codex', 'sessions'); mkdirSync(codexDir, { recursive: true });
    writeFileSync(join(codexDir, `rollout-2026-10-25-${OTHER_SESSION}.jsonl`), codexRecord(p.main).replaceAll(DISPATCH_SESSION, OTHER_SESSION));
    // The dispatch can have worked in another worktree, since removed, and have lost its transcript.
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ task: p.task.id, provider: 'codex', session, worktree: join(p.base, 'old-worktree') }));
    assert.equal(p.close().actuals, undefined, 'other or unreadable worker identity means unknown, never the closer');
  }
});

test("actuals: done records a background Claude session's actuals", (t) => {
  // A background session retitles its processes: the record is the `claude bg-spare` pid's, above the CLI's shell
  // and below `claude bg-pty-host` and the daemon, which hold none.
  const background = (record) => {
    const p = dispatchActualsFixture(t, 'claude');
    backgroundClaudePs(join(p.main, 'bin'), process.pid);
    const sessions = join(p.env.HOME, '.claude', 'sessions');
    rmSync(join(sessions, `${process.pid}.json`));
    writeFileSync(join(sessions, `${record ? SPARE : DAEMON}.json`), JSON.stringify({ sessionId: record ? DISPATCH_SESSION : OTHER_SESSION, cwd: p.main, kind: 'bg' }));
    return p;
  };
  const p = background(true);
  const { actuals, result } = p.close();
  assert.deepEqual(actuals, { session: DISPATCH_SESSION, harness: 'claude', model: 'claude-opus-5-5', cost_usd: 0.000946, usage: { input: 10, cache_creation: 20, cache_read: 30, output: 40 }, context_pct: 0 });
  const archived = readFileSync(join(p.main, p.task.file), 'utf8');
  assert.ok(archived.includes(`\nactuals: { model: claude-opus-5-5, harness: claude, cost_usd: 0.000946, session: ${DISPATCH_SESSION}, usage: { input: 10, cache_creation: 20, cache_read: 30, output: 40 }, context_pct: 0 }\n`), archived);
  assert.equal(result.stderr, '');

  const lost = background(true); rmSync(lost.file);
  const unread = lost.close();
  assert.deepEqual(unread.actuals, { session: DISPATCH_SESSION, harness: 'claude' }, 'the session is known, its usage is not');
  assert.match(unread.result.stderr, /session usage unavailable for claude/);

  const none = background(false).close();
  assert.equal(none.actuals, undefined, "no record of its own: it closes without borrowing the daemon's");
  assert.equal(none.result.stderr, '');
});

test('actuals: missing dispatched transcript reports unknown usage and still closes', (t) => {
  const p = dispatchActualsFixture(t, 'claude', true); rmSync(p.file);
  const { actuals, result } = p.close();
  assert.deepEqual(actuals, { session: DISPATCH_SESSION, harness: 'claude' });
  assert.match(result.stderr, /session usage unavailable/i);
});

test('actuals: malformed dispatched transcript reports unknown usage instead of zero', (t) => {
  const p = dispatchActualsFixture(t, 'codex', true); writeFileSync(p.file, 'null\n{"broken":');
  const { actuals, result } = p.close();
  assert.deepEqual(actuals, { session: DISPATCH_SESSION, harness: 'codex' });
  assert.match(result.stderr, /session usage unavailable/i);
});

test('actuals: a headless launch for another task cannot attribute its session to the closed task', (t) => {
  const p = dispatchActualsFixture(t, 'claude', true);
  const run = JSON.parse(readFileSync(p.runFile, 'utf8')); run.task = 'T-OTHER0000000'; writeFileSync(p.runFile, JSON.stringify(run));
  const { actuals, result } = p.close();
  assert.equal(actuals, undefined); assert.match(result.stderr, /dispatch.*match/i);
});

test('actuals: incomplete Claude counters remain absent and cannot produce a cost estimate', (t) => {
  const p = dispatchActualsFixture(t, 'claude');
  writeFileSync(p.file, jsonl([claudeMessage('partial', { input_tokens: 10, output_tokens: 5 })]) + '{"torn":');
  assert.deepEqual(p.close().actuals, { session: DISPATCH_SESSION, harness: 'claude', model: 'claude-opus-5-5', usage: { input: 10, output: 5 }, context_pct: 0 });
});

test('actuals: an unpriced Claude model records tokens with cost absent', (t) => {
  const p = dispatchActualsFixture(t, 'claude');
  writeFileSync(p.file, claudeRecord().replaceAll('claude-opus-5-5', 'unknown-model'));
  assert.deepEqual(p.close().actuals, { session: DISPATCH_SESSION, harness: 'claude', model: 'unknown-model', usage: { input: 10, cache_creation: 20, cache_read: 30, output: 40 }, context_pct: 0 });
});

test('actuals: session schema allows partial usage but rejects unknown identity and invalid counts', () => {
  assert.deepEqual(actualsErrors({ session: DISPATCH_SESSION, harness: 'codex', usage: { input: 0, output: 2 } }), []);
  for (const [extra, pattern] of [
    [{ session: '../foreign' }, /actuals.session/],
    [{ harness: 'unknown' }, /actuals.harness/],
    [{ run: 'r-one', unit: 1 }, /session.*run|run.*session/],
    [{ usage: { input: -1 } }, /actuals.usage.input/],
    [{ usage: { output: null } }, /actuals.usage.output/],
    [{ usage: { total: 10 } }, /actuals.usage.*total/],
    [{ usage: [] }, /actuals.usage/],
  ]) assert.match(actualsErrors({ session: DISPATCH_SESSION, harness: 'claude', ...extra }).join('\n'), pattern);
});

test('lint refuses BATCH seat-only fields on a session actuals block while allowing post-exit outcome fields', () => {
  // BATCH seat-only fields stay rejected on session actuals blocks.
  for (const [key, value] of [['refusals', 0], ['intake_rejections', 0], ['reason', 'gate-trial']]) {
    const errs = actualsErrors({ session: DISPATCH_SESSION, harness: 'codex', [key]: value });
    assert.equal(errs.length, 1, `${key}: ${errs.join('; ')}`);
    assert.match(errs[0], new RegExp(`actuals: ${key} .*session`));
  }
  // Post-exit reconciled outcome and attribution fields are allowed on session blocks and type-checked.
  assert.deepEqual(actualsErrors({
    session: DISPATCH_SESSION, harness: 'codex', pr: 12, outcome: 'accepted', ci_attempts: 1,
    first_pass: true, cycle_minutes: 30, cost_attribution: 'subscription', failure_class: 'none',
  }), []);
  assert.match(actualsErrors({ session: DISPATCH_SESSION, harness: 'codex', cost_attribution: 'bogus' }).join('\n'), /actuals\.cost_attribution/);
  assert.match(actualsErrors({ session: DISPATCH_SESSION, harness: 'codex', failure_class: 'bogus' }).join('\n'), /actuals\.failure_class/);
  assert.deepEqual(actualsErrors({ session: DISPATCH_SESSION, harness: 'claude', model: 'claude-opus-5-5', cost_usd: 0.5, usage: { input: 1 } }), []);
  assert.deepEqual(actualsErrors({ run: '2026-10-23-1-project-map-0-1', unit: 5, refusals: 0, pr: 12, outcome: 'accepted', ci_attempts: 1, first_pass: true, cycle_minutes: 30, reason: 'gate-trial' }), []);
});

test('actuals: Codex without cached counts leaves uncached input unknown', () => {
  const record = jsonl([{ type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 100, output_tokens: 20 } } } }]);
  assert.deepEqual(sessionActuals('codex', DISPATCH_SESSION, record), { session: DISPATCH_SESSION, harness: 'codex', usage: { output: 20 } });
});

test('actuals: an invalid Claude message cannot silently undercount the session', () => {
  const record = claudeRecord() + jsonl([claudeMessage('bad', { input_tokens: -1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 10 })]);
  assert.deepEqual(sessionActuals('claude', DISPATCH_SESSION, record), { session: DISPATCH_SESSION, harness: 'claude', model: 'claude-opus-5-5' });
});

test('actuals: changing session identity replaces old measurements instead of retaining another session cost', (t) => {
  const p = dispatchActualsFixture(t, 'claude'); p.close();
  rmSync(join(p.env.HOME, '.claude', 'sessions', `${process.pid}.json`));
  p.env.CODEX_THREAD_ID = OTHER_SESSION;
  const dir = join(p.env.HOME, '.codex', 'sessions'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `rollout-2026-10-25-${OTHER_SESSION}.jsonl`), codexRecord(p.main).replaceAll(DISPATCH_SESSION, OTHER_SESSION));
  assert.deepEqual(p.close().actuals, { session: OTHER_SESSION, harness: 'codex', model: 'test-codex', usage: { input: 120, cache_read: 80, output: 20 } });
});

test('actuals: a later unpriced message clears a previously known session cost', (t) => {
  const p = dispatchActualsFixture(t, 'claude'); p.close();
  writeFileSync(p.file, claudeRecord() + jsonl([claudeMessage('new-model', { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 1 }, 'unknown-model')]));
  const a = p.close().actuals;
  assert.equal(a.cost_usd, undefined);
  assert.deepEqual(a.usage, { input: 11, cache_creation: 20, cache_read: 30, output: 41 });
});

test('actuals: Codex missing output still records available input and cache reads', () => {
  const record = jsonl([{ type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 100, cached_input_tokens: 30 } } } }]);
  assert.deepEqual(sessionActuals('codex', DISPATCH_SESSION, record), { session: DISPATCH_SESSION, harness: 'codex', usage: { input: 70, cache_read: 30 } });
});

test('actuals: Codex missing input still records available output', () => {
  const record = jsonl([{ type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { output_tokens: 20 } } } }]);
  assert.deepEqual(sessionActuals('codex', DISPATCH_SESSION, record), { session: DISPATCH_SESSION, harness: 'codex', usage: { output: 20 } });
});

test('ledger command joins recorded objective outcomes and later defect tasks, keeping operator review separate', t => {
  const p = ledgerProject(t), task = p.mint({ title: 'Objective trial' });
  p.commit('mint');
  p.close(task, { actuals: dispatched });
  const file = join(p.main, task.file), fm = parseTask(readFileSync(file, 'utf8')).fm;
  fm.acceptance_criteria = [{ id: 'AC1', text: 'Works', check: { command: 'node --test acceptance.mjs', expected_exit: 0 } }];
  writeFileSync(file, `---\n${stringifyYaml(fm)}---\n`);
  p.commit('Objective trial (#12)');
  const dir = join(p.main, '.orbit', 'dispatch'); mkdirSync(dir, { recursive: true });
  const head = 'a'.repeat(40);
  const record = { version: 1, task: task.id, pr: 12, head, session: 'independent-collector', source: 'trial/pr.json',
    landed_at: '2026-01-01T00:00:00Z', observed_through: '2026-01-15T00:00:00Z',
    required_check: { name: 'ci-ok', head, conclusion: 'success', evidence: 'actions/runs/1' },
    acceptance_checks: [{ id: 'AC1', command: fm.acceptance_criteria[0].check.command, head, session: 'verifier', exit_code: 0, evidence: 'trial/rerun.log' }] };
  writeFileSync(join(dir, 'outcomes.jsonl'), JSON.stringify(record) + '\n');
  writeFileSync(join(dir, 'reviews.jsonl'), JSON.stringify({ pr: 12, head, seat: 'operator', session: null, decision: 'refused' }) + '\n');
  const read = () => {
    const result = p.cli(['ledger', '--json']); assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout).data.find(r => r.id === task.id);
  };
  assert.deepEqual([read().outcome, read().refusals, read().operator_review], ['accepted', 0, { accepted: 0, refused: 1 }]);
  const defect = p.mint({ title: 'Regression from trial' }), defectFile = join(p.main, defect.file);
  const defectFm = parseTask(readFileSync(defectFile, 'utf8')).fm;
  defectFm.created = '2026-01-02';
  defectFm.defects = [{ task: task.id, pr: 12, head, observed_at: '2026-01-02T00:00:00Z', evidence: 'regression reproduction' }];
  writeFileSync(defectFile, `---\n${stringifyYaml(defectFm)}---\n`);
  assert.deepEqual([read().outcome, read().refusals, read().objective_outcome.defects], ['refused', 1, [defect.id]]);
  const report = p.cli(['ledger', '--gate', 'codex/ledger-test']); assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /fail .*objective outcomes/);
  assert.match(report.stdout, /right problem/);
  rmSync(join(dir, 'outcomes.jsonl'));
  assert.deepEqual([read().outcome, read().refusals], [null, null]);
});

test('ledger command rejects a damaged outcome log rather than reporting stale acceptance', t => {
  const p = ledgerProject(t), dir = join(p.main, '.orbit', 'dispatch'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'outcomes.jsonl'), '{"task":');
  const result = p.cli(['ledger', '--json']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /outcomes.jsonl line 1: invalid objective outcome record/);
});

test('backlog lint rejects a defect link without a reproducible evidence reference', t => {
  const p = ledgerProject(t), task = p.mint({ title: 'Broken defect link' }), file = join(p.main, task.file);
  const fm = parseTask(readFileSync(file, 'utf8')).fm;
  fm.defects = [{ task: 'T-000000000001', pr: 12, head: 'a'.repeat(40), observed_at: '2026-01-02T00:00:00Z' }];
  writeFileSync(file, `---\n${stringifyYaml(fm)}---\n`);
  const result = p.cli(['lint']); assert.equal(result.status, 1);
  assert.match(result.stdout, /defects: each link needs/);
});

test('a task archived one folder down archive/ is in the ledger as archived, and lint still holds it to a closed status', (t) => {
  const p = project(t);
  const done = create(p.b, { title: 'Closed last month', points: 1 });
  setStatus(p.b, done.id, 'DONE');
  const open = create(p.b, { title: 'Filed in the archive while open', points: 1 });
  mkdirSync(join(p.b.dir, 'archive', '2026-10'), { recursive: true });
  for (const id of [done.id, open.id]) {
    const name = `${id.toLowerCase()}.md`;
    const from = existsSync(join(p.b.dir, 'archive', name)) ? join(p.b.dir, 'archive', name) : join(p.b.dir, name);
    renameSync(from, join(p.b.dir, 'archive', '2026-10', name));
  }
  const l = ledger(p.b);
  assert.equal(l.statusOf(done.id), 'DONE');
  assert.equal(l.all.find((r) => r.id === done.id).archived, true);
  assert.equal(l.all.find((r) => r.id === open.id).archived, true);
  assert.ok(lint(p.b).some((e) => e.includes(`${open.id.toLowerCase()}.md`) && e.includes('archive/ is frozen history')), 'an open task inside an archive subfolder is still an error');
});

test('a research task brief asks for the Socrates panel and its synthesis before the pull request', t => {
  const p = project(t);
  const brief = type => spawnExited(process.execPath, [join(OPS, 'task_brief.mjs'), 'RS-ABCDEFGHIJKL', 'codex', p.main], {
    env: p.env, input: JSON.stringify({ data: [{ id: 'RS-ABCDEFGHIJKL', type, title: 'Investigate' }] }), encoding: 'utf8',
  });
  const result = brief('RS');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /## Adversarial review \(a research task\)/);
  assert.match(result.stdout, /Before opening the pull request/);
  assert.match(result.stdout, /panel check --file <write-up> --require antigravity/);
  assert.match(result.stdout, /Re-test a challenge that would change the verdict/);
  assert.doesNotMatch(brief('EN').stdout, /## Adversarial review \(a research task\)/);
});

test('socrates.researchPanel false leaves the research brief without the panel section', t => {
  const p = project(t);
  writeFileSync(join(p.main, '.orbit/config.json'), JSON.stringify({ ...p.config, socrates: { researchPanel: false } }));
  const result = spawnExited(process.execPath, [join(OPS, 'task_brief.mjs'), 'RS-ABCDEFGHIJKL', 'codex', p.main], {
    env: p.env, input: JSON.stringify({ data: [{ id: 'RS-ABCDEFGHIJKL', type: 'RS', title: 'Investigate' }] }), encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /## Adversarial review \(a research task\)/);
});

test('kind on a research task appends the adversarial-review criterion unless the project opts out', t => {
  const p = project(t);
  for (const { type, enabled } of [{ type: 'RS', enabled: true }, { type: 'RS', enabled: false }, { type: 'EN', enabled: true }]) {
    writeFileSync(join(p.main, '.orbit/config.json'), JSON.stringify({ ...p.config, socrates: { researchPanel: enabled } }));
    const task = create(p.b, { title: 'Research criterion fixture', type });
    assert.equal(p.cli(['kind', task.id, 'docs']).status, 0);
    assert.equal(p.cli(['kind', task.id, 'docs']).status, 0, 'repeating kind does not duplicate the criterion');
    const shown = JSON.parse(p.cli(['show', task.id, '--json']).stdout).data;
    const acs = shown.acceptance_criteria.filter(a => a.check?.command.includes('panel check'));
    assert.equal(acs.length, type === 'RS' && enabled ? 1 : 0);
    if (acs.length) {
      assert.equal(acs[0].covers, 'docs-accurate');
      assert.equal(acs[0].check.command, 'node "$ORBIT_HOME/ops/socrates.mjs" panel check --file <write-up> --require antigravity');
      assert.match(acs[0].text, /Synthesis/);
    }
    const result = p.cli(['lint']);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  }
});
