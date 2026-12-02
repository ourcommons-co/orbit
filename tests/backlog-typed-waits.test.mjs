import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { guard, lensMembers, parseLive } from '../ops/backlog_view.mjs';
import { project } from './helpers/backlog-fixture.mjs';
import { handOut } from '../ops/hand_out.mjs';

const id = n => `T-${String(n).padStart(12, '0')}`;
const row = (waits_for, extra = {}) => ({ status: 'BLOCKED', waits_for, ...extra });
const context = { statusOf: key => key === id(1) ? 'DONE' : null, today: '2026-12-03',
  waitFacts: { 'pr example/project#17': true, 'ci-run 11': true } };
const cases = [
  ['merged PR', [{ kind: 'pr', ref: 17, repo: 'example/project' }], true],
  ['open PR', [{ kind: 'pr', ref: 18 }], false],
  ['unreadable PR', [{ kind: 'pr', ref: 19 }], false],
  ['successful CI', [{ kind: 'ci-run', ref: 11 }], true],
  ['running CI', [{ kind: 'ci-run', ref: 12 }], false],
  ['failed CI', [{ kind: 'ci-run', ref: 13 }], false],
  ['unreadable CI', [{ kind: 'ci-run', ref: 14 }], false],
  ['completed task', [{ kind: 'task', ref: id(1) }], true],
  ['open task', [{ kind: 'task', ref: id(2) }], false],
  ['missing task', [{ kind: 'task', ref: id(3) }], false],
  ['past date', [{ kind: 'date', ref: '2000-01-01' }], true],
  ['future date', [{ kind: 'date', ref: '2999-01-01' }], false],
  ['invalid calendar date', [{ kind: 'date', ref: '2001-02-30' }], false],
  ['operator action', [{ kind: 'operator', ref: 'supply credential' }], false],
  ['missing operator action', [{ kind: 'operator' }], false],
  ['last operator wait removed', [], true],
  ['all waits resolved', [{ kind: 'task', ref: id(1) }, { kind: 'ci-run', ref: 11 }], true],
  ['one of two pending', [{ kind: 'task', ref: id(1) }, { kind: 'pr', ref: 19 }], false],
  ['malformed list', null, false],
];

test('hand-out releases every wait kind only on its required evidence', () => {
  for (const [name, waits, free] of cases) assert.equal(handOut(row(waits), context).free, free, name);
  assert.equal(handOut(row([{ kind: 'date', ref: context.today }]), context).free, true);
  assert.equal(handOut(row([{ kind: 'date', ref: context.today }]), { today: '' }).free, false);
  assert.equal(handOut(row([], { depends_on: [id(3)] }), context).free, false);
  assert.equal(handOut(row([], { status: 'DEFERRED' }), context).free, false);
  assert.equal(handOut(row([]), { holds: ['another agent'] }).free, false);
  assert.equal(handOut({ status: 'BLOCKED' }).free, false);
});

function task(p, key, fields) {
  const fm = { id: key, title: key, status: 'TODO', ...fields };
  const yaml = Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
  writeFileSync(join(p.b.dir, key.toLowerCase() + '.md'), `---\n${yaml}\n---\n\nFixture task.\n`);
}

function data(p, ...args) {
  const r = p.cli([...args, '--json']);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return JSON.parse(r.stdout).data;
}

test('map and actionable reads follow fresh wait facts and preserve the task files', t => {
  const p = project(t);
  const bin = join(p.base, 'fake-bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), `#!/bin/sh
case "$*" in
  "pr view 17 --json state --repo example/project") echo "$PR_ANSWER";;
  "pr view 18 --json state") echo '{"state":"OPEN"}';;
  "run view 11 --json status,conclusion") echo '{"status":"completed","conclusion":"success"}';;
  "run view 12 --json status,conclusion") echo '{"status":"in_progress","conclusion":""}';;
  "run view 13 --json status,conclusion") echo '{"status":"completed","conclusion":"failure"}';;
  "run view 14 --json status,conclusion") echo 'truncated JSON';;
  *) exit 1;;
esac
`, { mode: 0o755 });
  p.env.PATH = bin + ':' + p.env.PATH;
  p.env.PR_ANSWER = '{"state":"MERGED"}';
  task(p, id(1), { status: 'DONE' });
  task(p, id(2), {});
  const roots = cases.map(([, waits], i) => {
    const key = id(100 + i);
    task(p, key, row(waits, { status: i % 2 ? 'TODO' : 'BLOCKED' }));
    return key;
  });
  task(p, id(90), { status: 'BLOCKED', blocked_reason: 'external approval' });
  task(p, id(91), { depends_on: [...roots, id(90)] });
  p.git('-C', p.main, 'add', 'backlog');
  p.git('-C', p.main, 'commit', '-qm', 'fixture waits');
  const map = () => Object.fromEntries(data(p, 'map').blockers.map(r => [r.id, r]));
  const first = map();
  const actionable = data(p, 'list', '--actionable').map(r => r.id);
  for (const [i, [name, , free]] of cases.entries()) {
    assert.equal(first[roots[i]].state, free ? 'ready' : 'blocked', name);
    assert.equal(actionable.includes(roots[i]), free, name);
  }
  assert.deepEqual(first[roots[17]].pending_waits, ['pr 19']);
  assert.equal(first[id(90)].state, 'blocked');
  assert.equal(Object.hasOwn(first[id(90)], 'pending_waits'), false);
  p.env.PR_ANSWER = '{"state":"CLOSED"}';
  assert.equal(map()[roots[0]].state, 'blocked', 'the next read uses the new PR state');
  // The indexed view reads the landed base. Keep this fixture on the direct snapshot path.
  p.config.backlog.liveIndex = { enabled: false };
  writeFileSync(join(p.main, '.orbit', 'config.json'), JSON.stringify(p.config));
  p.git('-C', p.main, 'commit', '-qam', 'fixture uses on-demand snapshots');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  const indexed = () => {
    const r = spawnExited(process.execPath, [join(import.meta.dirname, '../ops/backlog_state.mjs'), 'snapshot', '--json'], {
      cwd: p.main, env: p.env, encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).ledger;
  };
  const closedPr = indexed();
  assert.equal(guard(roots[0], closedPr, parseLive('')).action, 'refuse');
  p.env.PR_ANSWER = '{"state":"MERGED"}';
  const reopened = indexed();
  assert.equal(guard(roots[0], reopened, parseLive('')).action, 'dispatch');
  assert.equal(lensMembers(reopened).ready.some(r => r.id === roots[0]), true);
  assert.equal(guard(roots[9], reopened, parseLive('')).action, 'refuse', 'missing typed task stays held in the view');
  assert.equal(p.git('-C', p.main, 'status', '--porcelain', '--untracked-files=all'), '');
});

test('lint refuses new dependency-only holds, warns on old ones and preserves mixed reasons', t => {
  const p = project(t);
  task(p, id(1), {});
  const dep = { status: 'BLOCKED', depends_on: [id(1)], blocked_reason: `waiting for ${id(1)} to land` };
  task(p, id(2), { ...dep, created: '2026-12-01' });
  task(p, id(3), { ...dep, created: '2026-12-02', blocked_reason: `${id(1)} and a vendor approval` });
  task(p, id(4), { ...dep, created: '2026-12-02', waits_for: [{ kind: 'operator', ref: 'approve' }] });
  assert.deepEqual(data(p, 'lint'), ['backlog/t-000000000002.md: dependency-only BLOCKED: keep the row TODO and use depends_on']);
  task(p, id(5), { ...dep, created: '2026-12-02' });
  task(p, id(6), { waits_for: [{ kind: 'pr', ref: '--help' }] });
  const r = p.cli(['lint', '--json']);
  assert.equal(r.status, 1);
  const { errors } = JSON.parse(r.stdout);
  assert.match(errors.join('\n'), /t-000000000005.md: dependency-only BLOCKED/);
  assert.match(errors.join('\n'), /t-000000000006.md: waits_for/);
});
