// T-MW07I8PZ6KTR AC3: the two consumers that read a task's lifecycle from where its file sits now read its status
// (docs/superpowers/specs/2026-11-lifecycle-as-a-field.md). Each runs through its real entry point on a fixture
// repository: the acceptance-evidence audit (ops/acceptance_evidence.mjs) records a task closed in place, one minted
// and closed in the same change, and one an older branch still moves under archive/, and never a task merely edited
// after its close; the project map's intake (ops/design_map_project.mjs, through `orbit design-map segment`) takes a
// closed task outside archive/ as a task source, skips an open one, and refuses a task record without a status.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { sandbox } from './helpers/backlog-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const AUDIT = join(ROOT, 'ops', 'acceptance_evidence.mjs');
const BACKLOG_CLI = join(ROOT, 'ops', 'backlog_cli.mjs');
const ORBIT = join(ROOT, 'bin', 'orbit');

/** A task file in the shape the backlog CLI reads, one criterion whose check is `command`. */
const taskFile = (id, status, command = 'true') => [
  '---', `id: ${id}`, `title: "fixture task ${id}"`, `status: ${status}`, 'owner: agent', 'stream: implement', 'kind: feature', 'points: 1',
  'depends_on: []', 'blocked_reason: null', 'created: 2026-11-03', 'acceptance_criteria:',
  '  - id: AC1', '    covers: behaviour-test', '    text: "the check passes"', '    check:', `      command: ${JSON.stringify(command)}`, '      expected_exit: 0',
  '---', '', 'A fixture task.', '',
].join('\n');

/** A project on main whose backlog.cli is a shim onto Orbit's CLI, with the audit as a child process. */
function auditProject(t) {
  const s = sandbox(t);
  const main = join(s.base, 'main');
  mkdirSync(join(main, 'bin'), { recursive: true });
  adoptFixture(main);
  const file = join(main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.backlog = { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(BACKLOG_CLI)} "$@"\n`);
  chmodSync(join(main, 'bin', 'backlog'), 0o755);
  mkdirSync(join(main, 'backlog', 'archive'), { recursive: true });
  writeFileSync(join(main, 'backlog', 'README.md'), 'not a task\n');
  s.git('init', '-q', '-b', 'main', main); hermeticGit(main);
  s.git('-C', main, 'add', '-A'); s.git('-C', main, 'commit', '-q', '-m', 'project');
  const git = (...a) => s.git('-C', main, ...a);
  const rev = () => git('rev-parse', 'HEAD');
  const commit = (m) => { git('add', '-A'); git('commit', '-q', '-m', m); return rev(); };
  const put = (rel, status, command) => writeFileSync(join(main, rel), taskFile(rel.split('/').at(-1).slice(0, -3).toUpperCase(), status, command));
  let outs = 0;
  const audit = (base, head) => {
    const out = join(s.base, `evidence-${++outs}.json`);
    const r = spawnExited(process.execPath, [AUDIT, '--base', base, '--head', head, '--out', out], { cwd: main, env: s.env, encoding: 'utf8' });
    const report = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null; // safety-allow: the audit ran under spawnSync, so it had exited before the read
    return { r, report, records: report?.records.map((x) => [x.task, x.file, x.disposition]).sort() ?? null };
  };
  return { main, git, rev, commit, put, audit };
}

test('the audit records a task closed in place, one minted and closed in the change, and one an older branch moves under archive/, and skips edits to closed tasks', (t) => {
  const p = auditProject(t);
  p.put('backlog/t-000000000001.md', 'TODO');            // closed in place by this change
  p.put('backlog/t-000000000002.md', 'DONE');            // already closed: an edit to it is not a close
  p.put('backlog/t-000000000003.md', 'TODO');            // stays open
  p.put('backlog/t-000000000004.md', 'IN_PROGRESS');     // moved under archive/ by an older branch's close
  p.put('backlog/archive/t-000000000005.md', 'DONE');    // frozen history, untouched
  const base = p.commit('base');
  p.put('backlog/t-000000000001.md', 'DONE');
  p.put('backlog/t-000000000002.md', 'DONE', 'touch edited-after-close');
  p.put('backlog/t-000000000003.md', 'IN_PROGRESS');
  renameSync(join(p.main, 'backlog', 't-000000000004.md'), join(p.main, 'backlog', 'archive', 't-000000000004.md'));
  p.put('backlog/archive/t-000000000004.md', 'DONE');
  p.put('backlog/t-000000000006.md', 'DONE');            // minted and closed in the same change
  p.put('backlog/t-000000000007.md', 'WONTFIX');          // closed, but not DONE: the audit reads DONE only
  const head = p.commit('close some');
  const { r, records, report } = p.audit(base, head);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(records, [
    ['T-000000000001', 'backlog/t-000000000001.md', 'accepted'],
    ['T-000000000004', 'backlog/archive/t-000000000004.md', 'accepted'],
    ['T-000000000006', 'backlog/t-000000000006.md', 'accepted'],
  ]);
  assert.ok(report.records.every((x) => x.criteria[0].outcome === 'pass'), JSON.stringify(report.records));
  assert.equal(existsSync(join(p.main, 'edited-after-close')), false, 'the edited closed task’s check never ran');
  assert.match(r.stdout, /3 closed task\(s\) audited/);
  // The same change read the other way round closes nothing: a reopen is not a close.
  assert.deepEqual(p.audit(head, base).records, []);
});

test('the audit fails as its own error on a task file the change touched whose front matter has no status', (t) => {
  const p = auditProject(t);
  p.put('backlog/t-000000000001.md', 'TODO');
  const base = p.commit('base');
  writeFileSync(join(p.main, 'backlog', 't-000000000001.md'), taskFile('T-000000000001', 'DONE').replace('status: DONE\n', ''));
  const head = p.commit('lose the status');
  const { r, report } = p.audit(base, head);
  assert.equal(r.status, 2);
  assert.equal(report, null, 'no report is written');
  assert.match(r.stderr, /backlog\/t-000000000001\.md at [0-9a-f]{12}: no status in its front matter, so the audit cannot tell whether the change closed it/);
});
