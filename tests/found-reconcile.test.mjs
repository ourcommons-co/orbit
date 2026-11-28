// Reconciliation through the real queue and Ops entry points, using committed fixture discoveries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { create, setStatus } from '../ops/backlog_cli.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const OPS = fileURLToPath(new URL('../ops/', import.meta.url));
function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-found-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), home = join(base, 'home');
  mkdirSync(home);
  const clean = Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_')));
  const env = { ...clean, CHAIN_PROGRAMS_DIR: join(main, '.orbit', 'programs'), HOME: home, NO_COLOR: '1',
    GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Found Test\n\temail = found@example.invalid\n[commit]\n\tgpgsign = false\n');
  const git = (...args) => {
    const r = spawnExited('git', ['-C', main, ...args], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const config = adoptFixture(main, { extra: { backlog: { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' } } });
  config.chain.plans = 'batches';
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify(config));
  mkdirSync(join(main, 'bin'));
  writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(OPS, 'backlog_cli.mjs'))} "$@"\n`);
  chmodSync(join(main, 'bin', 'backlog'), 0o755);
  git('init', '-q', '-b', config.branches.base); hermeticGit(main);
  const commit = () => { git('add', '.orbit/config.json', 'bin', 'backlog', 'batches'); git('commit', '-qm', 'fixture discoveries'); };
  const cursor = (name, texts) => {
    const dir = join(main, 'batches', name);
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'CURSOR.md');
    writeFileSync(file, texts.map(text => `- Found: ${text}\n`).join(''));
    return file;
  };
  const held = texts => {
    const dir = join(env.CHAIN_PROGRAMS_DIR, 'held');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'log.jsonl');
    writeFileSync(file, JSON.stringify({ event: 'found-held', items: texts }) + '\n');
    return file;
  };
  const run = (entry, ...args) => spawnExited(process.execPath, [join(OPS, entry), '--repo', main, ...args],
    { cwd: base, env, encoding: 'utf8' });
  const output = (entry, ...args) => {
    const r = run(entry, ...args); assert.equal(r.status, 0, r.stderr); return r.stdout;
  };
  const queue = () => JSON.parse(output('unblock_queue.mjs', '--json')).data;
  const pending = () => queue().filter(c => c.kind === 'found').flatMap(c => c.items);
  const b = { root: main, dir: join(main, 'backlog'), rel: 'backlog', cli: 'bin/backlog' };
  const decisions = rows => writeFileSync(join(b.dir, 'found-decisions.json'), JSON.stringify(rows));
  cursor('one', []);
  return { base, main, b, config, git, commit, cursor, held, run, output, queue, pending, decisions };
}

const empty = ['none', 'none.', 'none else.', 'none in unit 2.', 'none (unit 5).',
  'none. Routed: none. Minted: none (plan `mint: none`).', 'nothing', 'no discoveries', 'n/a'];
const discoveries = ['none of the fixtures clear ORBIT_MAIN', 'None in unit 2, but tests/ops-ui.test.mjs times out',
  'nothing reads found-decisions.json from the archive', 'Minted: none; the brief misses the claim path',
  'none. Routed: none. Minted: none (plan `mint: none`). Another follow-up remains.'];

for (const source of ['cursor', 'held event']) test(`whole-text no-discovery statements are empty in a ${source}`, t => {
  const p = project(t);
  const texts = [...empty, ...empty.map(text => `  ${text.toUpperCase()}!?;  `), ...discoveries];
  if (source === 'cursor') p.cursor('one', texts);
  else p.held(texts);
  p.commit();
  assert.deepEqual(p.pending().map(i => i.title), discoveries);
});

for (const status of ['TODO', 'DONE']) test(`covered reconciles every source to an existing ${status} task without editing evidence`, t => {
  const p = project(t);
  const task = create(p.b, { title: 'An existing scoped fix' }).id;
  if (status === 'DONE') setStatus(p.b, task, status);
  const text = `Affected test loop; minted ${task} under program slot 8.`;
  const first = p.cursor('one', [text]);
  const second = p.cursor('two', [`  ${text.toUpperCase().replaceAll(' ', '   ')} `]);
  const log = p.held([text.toLowerCase()]);
  p.commit();
  const before = [first, second, log].map(file => readFileSync(file, 'utf8'));
  const items = p.pending();
  assert.equal(items.length, 1, 'a cited existing task alone does not hide a discovery');
  assert.deepEqual(items[0].sources, ['batches/one/CURSOR.md:1', 'batches/two/CURSOR.md:1', `${log}:1`]);
  p.decisions([{ found: ` ${text.toLowerCase()} `, decision: 'covered', task, date: '2026-10-27',
    reason: 'The existing task handles this discovery', sources: items[0].sources }]);
  p.commit();
  assert.deepEqual(p.pending(), []);
  assert.deepEqual([first, second, log].map(file => readFileSync(file, 'utf8')), before);
  assert.equal(p.git('status', '--porcelain', '--', 'batches', 'backlog'), '');
});

for (const [name, change, field, value] of [
  ['missing task', row => { delete row.task; }, 'task', 'undefined'],
  ['blank task', row => { row.task = ' '; }, 'task', '" "'],
  ['unknown task', row => { row.task = 'T-UNKNOWN00001'; }, 'task', 'T-UNKNOWN00001'],
  ['missing sources', row => { delete row.sources; }, 'sources', 'undefined'],
  ['empty sources', row => { row.sources = []; }, 'sources', '[]'],
  ['non-list sources', row => { row.sources = 'batches/one/CURSOR.md:1'; }, 'sources', 'batches/one/CURSOR.md:1'],
  ['blank source', row => { row.sources = [' ']; }, 'sources', '" "'],
]) test(`covered refuses ${name} with the file, field and offending value`, t => {
  const p = project(t);
  const task = create(p.b, { title: 'An existing task' }).id;
  const row = { found: 'Repair importer', decision: 'covered', task, sources: ['batches/one/CURSOR.md:1'],
    date: '2026-10-27', reason: 'already handled' };
  change(row); p.decisions([row]); p.commit();
  const r = p.run('unblock_queue.mjs', '--json');
  assert.notEqual(r.status, 0);
  const answer = JSON.parse(r.stdout);
  assert.equal(answer.ok, false);
  for (const expected of [join(p.b.dir, 'found-decisions.json'), field, value]) {
    assert.ok(answer.error.includes(expected), `${expected}: ${answer.error}`);
    assert.ok(r.stderr.includes(expected), `${expected}: ${r.stderr}`);
  }
});

test('cited tasks remain pending with open, archived and unknown statuses in JSON, CLI and Ops', t => {
  const p = project(t);
  const open = create(p.b, { title: 'An open fix' }).id;
  const done = create(p.b, { title: 'Completed fixture repair' }).id;
  const dropped = create(p.b, { title: 'Dropped fixture repair' }).id;
  setStatus(p.b, done, 'DONE'); setStatus(p.b, dropped, 'WONTFIX');
  const texts = [`Known ${open} reproduced during review`, `Minted ${done} (slot 2): isolate the environment too`,
    `Test gap; minted ${done} under program slot 8, independent follow-up.`,
    `Compare ${dropped}, ${done}, ${done} and T-UNKNOWN00001 before retrying`];
  p.cursor('one', texts); p.commit();
  const items = p.pending();
  assert.deepEqual(items.map(i => i.title), texts);
  assert.deepEqual(items.map(i => i.refs), [
    [{ id: open, status: 'TODO' }], [{ id: done, status: 'DONE' }], [{ id: done, status: 'DONE' }],
    [{ id: dropped, status: 'WONTFIX' }, { id: done, status: 'DONE' }, { id: 'T-UNKNOWN00001', status: 'unknown' }],
  ]);
  for (const entry of ['unblock_queue.mjs', 'unblock_view.mjs']) {
    const output = p.output(entry);
    for (const refs of items.map(i => i.refs)) assert.ok(output.includes(`refs: ${refs.map(r => `${r.id} (${r.status})`).join(', ')}`), output);
  }
});

test('custom backlog refs use ledger status and covered does not require a local task file', t => {
  const p = project(t);
  const task = 'T-EXTERNAL0001', missing = 'T-EXTERNAL0002';
  const script = `#!${process.execPath}\nconst rows = [{ id: '${task}', title: 'External fix', status: 'IN_PROGRESS', owner: 'agent' }];\nconsole.log(JSON.stringify({ ok: true, data: process.argv[2] === 'list' ? rows : [] }));\n`;
  writeFileSync(join(p.main, 'bin', 'backlog'), script);
  const text = `Known ${task}, with follow-up ${missing}`;
  p.cursor('one', [text]); p.commit();
  assert.deepEqual(p.pending()[0].refs, [{ id: task, status: 'IN_PROGRESS' }, { id: missing, status: 'unknown' }]);
  p.decisions([{ found: text, decision: 'covered', task: missing, date: '2026-10-27', reason: 'tracked externally',
    sources: ['batches/one/CURSOR.md:1'] }]);
  assert.deepEqual(p.pending(), []);
});

test('queue header, Ops row and pane count only reconciled pending discoveries', t => {
  const p = project(t);
  const task = create(p.b, { title: 'Existing work' }).id;
  const blocked = create(p.b, { title: 'Blocked work' }).id;
  setStatus(p.b, blocked, 'BLOCKED', 'vendor');
  p.cursor('one', [...empty, 'Already tracked discovery', 'Obsolete discovery', 'New follow-up', 'Separate follow-up']);
  p.cursor('two', [' already   TRACKED discovery ', ' NEW follow-up ']);
  p.decisions([
    { found: 'Already tracked discovery', decision: 'covered', task, date: '2026-10-27', reason: 'already handled', sources: ['batches/one/CURSOR.md:10', 'batches/two/CURSOR.md:1'] },
    { found: 'Obsolete discovery', decision: 'decline', date: '2026-10-27', reason: 'obsolete' },
  ]);
  p.commit();
  const q = p.queue(), items = q.find(c => c.kind === 'found').items;
  assert.deepEqual(items.map(i => i.title), ['New follow-up', 'Separate follow-up']);
  const count = items.length, header = `1 holds · 1 to answer · frees 0 · ${count} found`;
  assert.equal(p.output('unblock_queue.mjs').split('\n')[0], header);
  const row = join(p.base, 'row.txt');
  const pane = p.output('unblock_view.mjs', '--row-file', row);
  assert.equal(readFileSync(row, 'utf8'), `UNBLOCK · ${header}\n`);
  assert.ok(pane.includes(`UNBLOCK · ${header}`), pane);
  assert.ok(pane.includes(`· ${count} discoveries · ${count} to answer`), pane);
});
