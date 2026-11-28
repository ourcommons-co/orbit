// T-MW07I8PZ6KTR AC1: the landing map read from status changes equals the one read from archive additions, over
// this repository's real history. The acceptance ledger takes a closed task's landing time and PR from that map, so
// the status reading must agree with today's before `done` stops moving files. A shallow clone cannot run the
// comparison and skips with that reason; a fixture repository then proves the one case the real archive cannot
// yet hold, a task closed where it sits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { archiveLandings, statusLandings, backlogOf, ARCHIVE, TASK_FILE } from '../ops/backlog_cli.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = join(import.meta.dirname, '..');
const shallow = spawnExited('git', ['-C', root, 'rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).stdout.trim() !== 'false';

test('over the real archive, the status reading and the archive-addition reading give the same landing for every file', { skip: shallow && 'shallow clone: no first-parent history to compare' }, () => {
  const b = backlogOf(root);
  const byArchive = archiveLandings(b), byStatus = statusLandings(b);
  assert.ok(byArchive.size > 100, `the real archive has ${byArchive.size} entries`);
  const differences = [];
  for (const [file, landing] of byArchive) {
    if (!TASK_FILE.test(file.split('/').at(-1))) continue;   // .gitkeep: never a ledger row
    const other = byStatus.get(file);
    if (JSON.stringify(other ?? null) !== JSON.stringify(landing ?? null)) differences.push({ file, byArchive: landing, byStatus: other ?? null });
  }
  assert.deepEqual(differences, [], `${differences.length} of ${byArchive.size} archived files read differently`);
  // The status reading has no entry the archive reading lacks for files that live under archive/.
  const extra = [...byStatus.keys()].filter((f) => f.startsWith(`${b.rel}/${ARCHIVE}/`) && !byArchive.has(f));
  assert.deepEqual(extra, []);
});

test('a task closed where it sits, then reopened, then closed again, lands at its own path with the newest close', (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-landings-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(), GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => {
    const r = spawnExited('git', ['-C', dir, ...args], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'main'); hermeticGit(dir, { env });
  git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.test');
  mkdirSync(join(dir, 'backlog', ARCHIVE), { recursive: true });
  writeFileSync(join(dir, '.orbit.json'), '{}');
  const task = (status) => `---\nid: T-FIXTURE00001\ntitle: Fixture\nstatus: ${status}\nowner: agent\nstream: implement\npoints: 1\ndepends_on: []\nblocked_reason: null\ncreated: 2026-11-03\norigin: { by: operator }\nacceptance_criteria: []\n---\n\nBody.\n`;
  const file = join(dir, 'backlog', 't-fixture00001.md');
  writeFileSync(file, task('TODO')); git('add', '-A'); git('commit', '-q', '-m', 'mint');
  writeFileSync(file, task('DONE')); git('add', '-A'); git('commit', '-q', '-m', 'Merge pull request #11 from fixture/close');
  writeFileSync(file, task('TODO')); git('add', '-A'); git('commit', '-q', '-m', 'reopen (#12)');
  const b = { root: dir, rel: 'backlog', dir: join(dir, 'backlog') };
  assert.equal(statusLandings(b).get('backlog/t-fixture00001.md'), null, 'a committed reopen clears the landing');
  writeFileSync(file, task('WONTFIX')); git('add', '-A'); git('commit', '-q', '-m', 'close again (#13)');
  const landing = statusLandings(b).get('backlog/t-fixture00001.md');
  assert.equal(landing.pr, 13);
  assert.ok(Number.isFinite(landing.at));
  assert.equal(archiveLandings(b).size, 0, 'the archive reading cannot see a close in place');
  assert.match(readFileSync(file, 'utf8'), /status: WONTFIX/);
});
