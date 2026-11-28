// T-MW01MM8NMOZQ: an initiative's delivery map is rendered on demand from the backlog, never committed to a doc.
// AC1: `delivery-map <EN-id> [--json]` prints the members (the EN- file's depends_on and task links) with id, title,
// status, points and depends_on from each member's own file in backlog/ or backlog/archive/; an unknown initiative
// exits 2; a member in neither folder is named. AC2: closing two siblings on two branches cut from one base merges
// without conflict (git merge-tree) and touches neither the EN- file nor any docs/ file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { create } from '../ops/backlog_cli.mjs';
import { deliveryMap, deliveryMapText, memberIds } from '../ops/delivery_map.mjs';
import { project } from './helpers/backlog-fixture.mjs';

/** A task row in rowOf's shape, as the CLI hands the renderer. */
const row = (id, over = {}) => ({ id, title: `Task ${id}`, status: 'TODO', points: 2, depends_on: [], summary: '', archived: false, file: `backlog/${id.toLowerCase()}.md`, ...over });

test('memberIds: every depends_on id and every linked task file, in reference order, each once with how it is a member', () => {
  const body = [
    'Own delivery of the [initiative](../docs/plans/x.md); see [T-AAAAAAAAAAA1](t-aaaaaaaaaaa1.md) and',
    '[RS-BBBBBBBBBBB2](archive/rs-bbbbbbbbbbb2.md), also [the store](../../backlog/archive/t-ccccccccccc3.md).',
    'A bare mention of T-DDDDDDDDDDD4 in prose is a reference, not membership; [a doc](../docs/DURABLE-PLAN.md) neither.',
  ].join('\n');
  assert.deepEqual(memberIds({ depends_on: ['T-CCCCCCCCCCC3', 'EN-EEEEEEEEEEE5'] }, body), [
    { id: 'T-CCCCCCCCCCC3', via: ['depends_on', 'link'] },
    { id: 'EN-EEEEEEEEEEE5', via: ['depends_on'] },
    { id: 'T-AAAAAAAAAAA1', via: ['link'] },
    { id: 'RS-BBBBBBBBBBB2', via: ['link'] },
  ]);
  assert.deepEqual(memberIds({}, ''), []);
});

test('deliveryMap: each member carries its own file\'s id, title, status, points and depends_on, from backlog/ or archive/', () => {
  const en = row('EN-MMMMMMMMMMM0', { title: 'The initiative', status: 'IN_PROGRESS', points: 5, depends_on: ['T-AAAAAAAAAAA1', 'T-BBBBBBBBBBB2'], summary: 'Links [T-CCCCCCCCCCC3](archive/t-ccccccccccc3.md).' });
  const tasks = [
    en,
    row('T-AAAAAAAAAAA1', { title: 'Store', status: 'DONE', points: 5, archived: true, file: 'backlog/archive/t-aaaaaaaaaaa1.md' }),
    row('T-BBBBBBBBBBB2', { title: 'Adapter', status: 'TODO', points: 3, depends_on: ['T-AAAAAAAAAAA1'] }),
    row('T-CCCCCCCCCCC3', { title: 'View', status: 'DONE', points: null }),
    row('T-ZZZZZZZZZZZ9', { title: 'Unrelated' }),
  ];
  const map = deliveryMap('en-mmmmmmmmmmm0', tasks);
  assert.deepEqual(map, {
    id: 'EN-MMMMMMMMMMM0', title: 'The initiative', status: 'IN_PROGRESS',
    members: [
      { id: 'T-AAAAAAAAAAA1', title: 'Store', status: 'DONE', points: 5, depends_on: [], archived: true, file: 'backlog/archive/t-aaaaaaaaaaa1.md', via: ['depends_on'] },
      { id: 'T-BBBBBBBBBBB2', title: 'Adapter', status: 'TODO', points: 3, depends_on: ['T-AAAAAAAAAAA1'], archived: false, file: 'backlog/t-bbbbbbbbbbb2.md', via: ['depends_on'] },
      { id: 'T-CCCCCCCCCCC3', title: 'View', status: 'DONE', points: null, depends_on: [], archived: false, file: 'backlog/t-ccccccccccc3.md', via: ['link'] },
    ],
    missing: [], counts: { DONE: 2, TODO: 1 },
  });
  const text = deliveryMapText(map);
  assert.match(text, /^EN-MMMMMMMMMMM0  IN_PROGRESS  The initiative$/m);
  assert.match(text, /^  T-AAAAAAAAAAA1  DONE  5  Store$/m);
  assert.match(text, /^  T-BBBBBBBBBBB2  TODO  3  Adapter  \(after T-AAAAAAAAAAA1\)$/m);
  assert.match(text, /^  T-CCCCCCCCCCC3  DONE  -  View$/m);
  assert.match(text, /^3 members: 2 DONE, 1 TODO$/m);
  assert.doesNotMatch(text, /missing/);
});

test('deliveryMap: an unknown initiative is null; a member in neither folder is named as missing', () => {
  assert.equal(deliveryMap('EN-NOSUCHTASK00', [row('T-AAAAAAAAAAA1')]), null);
  const map = deliveryMap('EN-MMMMMMMMMMM0', [row('EN-MMMMMMMMMMM0', { depends_on: ['T-AAAAAAAAAAA1', 'T-GONEGONEGON1'] }), row('T-AAAAAAAAAAA1')]);
  assert.deepEqual(map.missing, ['T-GONEGONEGON1']);
  assert.deepEqual(map.members[1], { id: 'T-GONEGONEGON1', title: null, status: null, points: null, depends_on: [], archived: false, file: null, via: ['depends_on'] });
  assert.deepEqual(map.counts, { TODO: 1 });
  const text = deliveryMapText(map);
  assert.match(text, /^  T-GONEGONEGON1  missing  -  \(in neither backlog\/ nor backlog\/archive\/\)$/m);
  assert.match(text, /^missing: T-GONEGONEGON1 \(in neither backlog\/ nor backlog\/archive\/\)$/m);
  assert.match(deliveryMapText(deliveryMap('EN-MMMMMMMMMMM0', [row('EN-MMMMMMMMMMM0')])), /no member tasks/);
});

/** A fixture project with an EN- initiative over two siblings, one of them frozen in archive/, and a docs/ page. */
function initiative(t) {
  const p = project(t);
  const g = (...a) => p.git('-C', p.main, ...a);
  const commit = (m) => { g('add', '-A'); g('commit', '-q', '-m', m); };
  const a = create(p.b, { title: 'Sibling A', points: 3 });
  const b = create(p.b, { title: 'Sibling B', points: 2, dependsOn: [a.id] });
  const en = create(p.b, { title: 'The initiative', type: 'EN', points: 5, dependsOn: [a.id, b.id], summary: 'Membership is the links and dependencies here.' });
  mkdirSync(join(p.main, 'docs', 'plans'), { recursive: true });
  const doc = join('docs', 'plans', 'initiative.md');
  writeFileSync(join(p.main, doc), `# The initiative\n\nMembers and their state: [${en.id}](../../${en.file}); run \`bin/backlog delivery-map ${en.id}\`.\n`);
  commit('mint the initiative');
  const statusOf = (rel) => /^status: (\S+)/m.exec(readFileSync(join(p.main, rel), 'utf8'))[1];
  return { ...p, g, commit, a, b, en, doc, statusOf, base: p.config.branches.base };
}

test('delivery-map: the command prints the members from backlog/ and archive/ as JSON and text, exit 0', (t) => {
  const p = initiative(t);
  // An older close froze sibling A under archive/: the map still resolves it by id.
  const frozen = join(p.main, 'backlog', 'archive', `${p.a.id.toLowerCase()}.md`);
  mkdirSync(join(p.main, 'backlog', 'archive'), { recursive: true });
  writeFileSync(frozen, readFileSync(join(p.main, p.a.file), 'utf8').replace('status: TODO', 'status: DONE'));
  rmSync(join(p.main, p.a.file));
  const r = p.cli(['delivery-map', p.en.id.toLowerCase(), '--json']);
  assert.equal(r.status, 0, r.stderr);
  const { ok, data } = JSON.parse(r.stdout);
  assert.equal(ok, true);
  assert.deepEqual(data, {
    id: p.en.id, title: 'The initiative', status: 'TODO',
    members: [
      { id: p.a.id, title: 'Sibling A', status: 'DONE', points: 3, depends_on: [], archived: true, file: `backlog/archive/${p.a.id.toLowerCase()}.md`, via: ['depends_on'] },
      { id: p.b.id, title: 'Sibling B', status: 'TODO', points: 2, depends_on: [p.a.id], archived: false, file: p.b.file, via: ['depends_on'] },
    ],
    missing: [], counts: { DONE: 1, TODO: 1 },
  });
  const text = p.cli(['delivery-map', p.en.id]);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, new RegExp(`^  ${p.a.id}  DONE  3  Sibling A$`, 'm'));
  assert.match(text.stdout, new RegExp(`^  ${p.b.id}  TODO  2  Sibling B  \\(after ${p.a.id}\\)$`, 'm'));
  assert.match(text.stdout, /^2 members: 1 DONE, 1 TODO$/m);
});

test('delivery-map: an unknown initiative exits 2 and names it; a member in neither folder is named as missing', (t) => {
  const p = initiative(t);
  for (const args of [['delivery-map', 'EN-NOSUCHTASK00'], ['delivery-map', 'EN-NOSUCHTASK00', '--json']]) {
    const r = p.cli(args);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stderr, /no task EN-NOSUCHTASK00 under backlog or backlog\/archive/);
    if (args.includes('--json')) assert.deepEqual(JSON.parse(r.stdout), { ok: false, error: 'no task EN-NOSUCHTASK00 under backlog or backlog/archive' });
  }
  rmSync(join(p.main, p.b.file));
  const r = p.cli(['delivery-map', p.en.id, '--json']);
  assert.equal(r.status, 0, r.stderr);
  const { data } = JSON.parse(r.stdout);
  assert.deepEqual(data.missing, [p.b.id]);
  assert.deepEqual(data.members.map((m) => [m.id, m.status, m.file]), [[p.a.id, 'TODO', p.a.file], [p.b.id, null, null]]);
  const text = p.cli(['delivery-map', p.en.id]);
  assert.match(text.stdout, new RegExp(`^missing: ${p.b.id} \\(in neither backlog/ nor backlog/archive/\\)$`, 'm'));
});

test('two sibling closes on two branches cut from one base merge without conflict and touch neither the EN- file nor docs/', (t) => {
  const p = initiative(t);
  const base = p.g('rev-parse', 'HEAD');
  p.g('switch', '-q', '-c', 'feat/a');
  assert.equal(p.cli(['done', p.a.id]).status, 0);
  p.commit('close A');
  p.g('switch', '-q', p.base); p.g('switch', '-q', '-c', 'feat/b');
  assert.equal(p.cli(['done', p.b.id]).status, 0);
  p.commit('close B');
  p.g('switch', '-q', p.base);
  // Each close touched its own task file and nothing shared: not the EN- file, not the plan page.
  assert.deepEqual(p.g('diff', '--name-only', base, 'feat/a').split('\n'), [p.a.file]);
  assert.deepEqual(p.g('diff', '--name-only', base, 'feat/b').split('\n'), [p.b.file]);
  // git merge-tree merges the two branches without a conflict (exit 1 and a conflict listing otherwise).
  const merged = spawnExited('git', ['-C', p.main, 'merge-tree', '--write-tree', 'feat/a', 'feat/b'], { env: p.env, encoding: 'utf8' });
  assert.equal(merged.status, 0, `the two closes conflict:\n${merged.stdout}${merged.stderr}`);
  const tree = merged.stdout.trim().split('\n')[0];
  assert.match(tree, /^[0-9a-f]{40,64}$/);
  for (const rel of [p.en.file, p.doc]) assert.equal(p.g('show', `${tree}:${rel}`), p.g('show', `${base}:${rel}`), `${rel} is as the base left it`);
  assert.match(p.g('show', `${tree}:${p.a.file}`), /^status: DONE$/m);
  assert.match(p.g('show', `${tree}:${p.b.file}`), /^status: DONE$/m);
  // The doc never held a status snapshot; the command reads the live state once both land.
  assert.doesNotMatch(readFileSync(join(p.main, p.doc), 'utf8'), /TODO|DONE/);
  p.g('merge', '-q', '--no-ff', '-m', 'Merge pull request #1 from fixture/feat/a', 'feat/a');
  p.g('merge', '-q', '--no-ff', '-m', 'Merge pull request #2 from fixture/feat/b', 'feat/b');
  assert.equal(existsSync(join(p.main, 'backlog', 'archive')), false);
  const r = p.cli(['delivery-map', p.en.id, '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).data.counts, { DONE: 2 });
});
