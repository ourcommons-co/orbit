// T-MW07I8PZ6KTR AC2: a close leaves the task file where it is. `status` is the lifecycle and backlog/archive/ is
// frozen history (docs/superpowers/specs/2026-11-lifecycle-as-a-field.md). The CLI runs as a child process on a
// scratch repository with branches: two closes on two branches merge without touching a shared file, a branch that
// edits a task the base has closed meets a content conflict at worst (never modify/delete), the lint refuses an open
// status inside archive/ and accepts a closed one outside it, and reopening an archived task is the one move left.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { create, parseTask } from '../ops/backlog_cli.mjs';
import { project } from './helpers/backlog-fixture.mjs';

/** A project whose git runs in its main checkout, with a commit helper and an archive path for an id. */
function repo(t) {
  const p = project(t);
  const g = (...a) => p.git('-C', p.main, ...a);
  const commit = (m) => { g('add', '-A'); g('commit', '-q', '-m', m); };
  const archived = (id) => join(p.main, 'backlog', 'archive', `${id.toLowerCase()}.md`);
  /** An older close moved this task under archive/: write it there as the frozen history holds it. */
  const freeze = (id, status = 'DONE') => {
    const open = join(p.main, 'backlog', `${id.toLowerCase()}.md`);
    mkdirSync(join(p.main, 'backlog', 'archive'), { recursive: true });
    writeFileSync(archived(id), readFileSync(open, 'utf8').replace('status: TODO', `status: ${status}`));
    rmSync(open);
  };
  const statusOf = (file) => parseTask(readFileSync(file, 'utf8')).fm.status;
  return { ...p, g, commit, archived, freeze, statusOf, base: p.config.branches.base };
}

test('done, wontfix and status set the status and leave the file where it is', (t) => {
  const p = repo(t);
  const done = create(p.b, { title: 'Closed in place' }), wontfix = create(p.b, { title: 'Dropped in place' }), moved = create(p.b, { title: 'Moved along' });
  p.commit('mint');
  for (const [task, args, status] of [[done, ['done', done.id], 'DONE'], [wontfix, ['status', wontfix.id, 'WONTFIX'], 'WONTFIX'], [moved, ['status', moved.id, 'IN_PROGRESS'], 'IN_PROGRESS']]) {
    const r = p.cli([...args, '--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).data, { id: task.id, status, file: task.file }, 'the CLI reports the path it left the file at');
    assert.equal(p.statusOf(join(p.main, task.file)), status);
    assert.equal(existsSync(p.archived(task.id)), false, 'nothing is added to archive/');
  }
  // The views read status, not location: the closed pair leave the open list and still answer for dependants.
  const list = p.cli(['list', '--json']);
  assert.equal(list.status, 0, list.stderr);
  assert.deepEqual(JSON.parse(list.stdout).data.map((r) => r.id), [moved.id]);
  for (const [task, status] of [[done, 'DONE'], [wontfix, 'WONTFIX']]) {
    const shown = p.cli(['show', task.id, '--json']);
    assert.equal(shown.status, 0, shown.stderr);
    assert.equal(JSON.parse(shown.stdout).data.status, status);
  }
  const lint = p.cli(['lint']);
  assert.equal(lint.status, 0, lint.stdout + lint.stderr);
  // git status lists by path; ids minted in one millisecond need not sort in mint order, so compare as sets.
  assert.deepEqual(p.g('status', '--porcelain').split('\n').map((l) => l.trim()).sort(), [`M ${done.file}`, `M ${wontfix.file}`, `M ${moved.file}`].sort(), 'three edits, no rename, no addition');
});

test('two sibling tasks closed on two branches cut from one base merge without conflict and touch no shared file', (t) => {
  const p = repo(t);
  const a = create(p.b, { title: 'Sibling A' }), b = create(p.b, { title: 'Sibling B' });
  p.commit('mint two siblings');
  p.g('switch', '-q', '-c', 'feat/a');
  assert.equal(p.cli(['done', a.id]).status, 0);
  p.commit('close A');
  p.g('switch', '-q', p.base); p.g('switch', '-q', '-c', 'feat/b');
  assert.equal(p.cli(['status', b.id, 'WONTFIX']).status, 0);
  p.commit('close B');
  p.g('switch', '-q', p.base);
  p.g('merge', '-q', '--no-ff', '-m', 'Merge pull request #1 from fixture/feat/a', 'feat/a');
  p.g('merge', '-q', '--no-ff', '-m', 'Merge pull request #2 from fixture/feat/b', 'feat/b');
  assert.deepEqual(p.g('show', '--name-only', '--format=', 'feat/a').split('\n'), [a.file]);
  assert.deepEqual(p.g('show', '--name-only', '--format=', 'feat/b').split('\n'), [b.file]);
  assert.equal(p.statusOf(join(p.main, a.file)), 'DONE');
  assert.equal(p.statusOf(join(p.main, b.file)), 'WONTFIX');
  assert.equal(existsSync(join(p.main, 'backlog', 'archive')), false);
  const lint = p.cli(['lint']);
  assert.equal(lint.status, 0, lint.stdout + lint.stderr);
});

test('a branch that edits a task the base has since closed merges cleanly or with a content conflict, never modify/delete', async (t) => {
  for (const [where, edit] of [
    ['the body, away from the status line', (text) => `${text}\nA paragraph the branch added.\n`],
    ['the title, beside the status line', (text) => text.replace(/^title: .*$/m, 'title: "Edited on the branch"')],
  ]) await t.test(where, (t) => {
    const p = repo(t);
    const task = create(p.b, { title: 'Edited after close', summary: 'Line one.' });
    p.commit('mint');
    const file = join(p.main, task.file);
    p.g('switch', '-q', '-c', 'feat/edit');
    writeFileSync(file, edit(readFileSync(file, 'utf8')));
    p.commit('edit the task');
    p.g('switch', '-q', p.base);
    assert.equal(p.cli(['done', task.id]).status, 0);
    p.commit('close the task on the base');
    const merge = spawnExited('git', ['-C', p.main, 'merge', '-q', '--no-ff', '-m', 'merge the edit', 'feat/edit'], { env: p.env, encoding: 'utf8' });
    const porcelain = p.g('status', '--porcelain');
    assert.equal(/^(UD|DU|AU|UA|DD) /m.test(porcelain), false, `a modify/delete conflict: ${porcelain}`);
    assert.ok(existsSync(file), 'the file is still there for both sides');
    if (merge.status === 0) assert.equal(p.statusOf(file), 'DONE', 'the base’s close survives the clean merge');
    else {
      assert.match(porcelain, new RegExp(`^UU ${task.file}$`, 'm'), 'at worst both sides modified the same lines');
      assert.match(readFileSync(file, 'utf8'), /^<<<<<<< /m);
      p.g('merge', '--abort');
    }
  });
});

test('the lint accepts a closed status outside archive/ and refuses an open one inside it', (t) => {
  const p = repo(t);
  const closed = create(p.b, { title: 'Closed outside' });
  assert.equal(p.cli(['done', closed.id]).status, 0);
  const accepted = p.cli(['lint']);
  assert.equal(accepted.status, 0, accepted.stdout + accepted.stderr);
  assert.equal(accepted.stdout.trim(), 'ok: 1 task file(s) under backlog');
  for (const status of ['TODO', 'BLOCKED']) {
    const open = create(p.b, { title: `Open inside: ${status}` });
    p.freeze(open.id, status);
    if (status === 'BLOCKED') writeFileSync(p.archived(open.id), readFileSync(p.archived(open.id), 'utf8').replace('blocked_reason: null', 'blocked_reason: "waiting"'));
    const refused = p.cli(['lint']);
    assert.equal(refused.status, 1, refused.stdout + refused.stderr);
    assert.match(refused.stdout, new RegExp(`^backlog/archive/${open.id.toLowerCase()}\\.md: status ${status} is open: archive/ is frozen history and holds only closed tasks; move it out \\(backlog_cli\\.mjs status ${open.id} ${status} does\\)$`, 'm'));
    assert.equal(refused.stdout.trim().split('\n').length, 1, 'the one error, so a closed task outside archive/ raises none');
    rmSync(p.archived(open.id));
  }
});

test('reopening an archived task moves it out of archive/ in the same commit, the one move that remains', (t) => {
  const p = repo(t);
  const reopened = create(p.b, { title: 'Reopened from the archive' }), kept = create(p.b, { title: 'Closed again in the archive' });
  p.freeze(reopened.id); p.freeze(kept.id);
  p.commit('an older close moved both');
  const r = p.cli(['status', reopened.id, 'TODO', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).data, { id: reopened.id, status: 'TODO', file: reopened.file });
  assert.equal(existsSync(p.archived(reopened.id)), false);
  assert.equal(p.statusOf(join(p.main, reopened.file)), 'TODO');
  p.commit('reopen');
  assert.match(p.g('show', '--name-status', '--format=', 'HEAD'), new RegExp(`^R\\d+\\tbacklog/archive/${reopened.id.toLowerCase()}\\.md\\tbacklog/${reopened.id.toLowerCase()}\\.md$`, 'm'), 'one commit holds the move and the status');
  // Closing again later leaves it where it now is.
  assert.equal(p.cli(['done', reopened.id]).status, 0);
  assert.equal(existsSync(join(p.main, reopened.file)), true);
  assert.equal(existsSync(p.archived(reopened.id)), false);
  // A close on a task already in the archive keeps it there: nothing leaves the frozen history but a reopen.
  const again = p.cli(['done', kept.id, '--json']);
  assert.equal(again.status, 0, again.stderr);
  assert.equal(JSON.parse(again.stdout).data.file, `backlog/archive/${kept.id.toLowerCase()}.md`);
  assert.equal(p.statusOf(p.archived(kept.id)), 'DONE');
  const lint = p.cli(['lint']);
  assert.equal(lint.status, 0, lint.stdout + lint.stderr);
});

test('a reopen refuses when something already sits at the task’s open path, and changes nothing', (t) => {
  const p = repo(t);
  const task = create(p.b, { title: 'Blocked reopen' });
  p.freeze(task.id);
  p.commit('frozen');
  // A file the CLI cannot read as a task at the open path: the id resolves to the archive copy, whose move is refused.
  writeFileSync(join(p.main, task.file), 'no front matter\n');
  const before = readFileSync(p.archived(task.id), 'utf8');
  const r = p.cli(['status', task.id, 'TODO', '--json']);
  assert.equal(r.status, 1, r.stdout);
  assert.equal(JSON.parse(r.stdout).ok, false);
  assert.match(r.stderr, new RegExp(`cannot reopen ${task.id}: backlog/${task.id.toLowerCase()}\\.md already exists beside its archive/ copy`));
  assert.equal(readFileSync(p.archived(task.id), 'utf8'), before, 'the archive copy is untouched');
  assert.equal(readFileSync(join(p.main, task.file), 'utf8'), 'no front matter\n');
});
