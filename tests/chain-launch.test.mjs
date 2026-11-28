import './helpers/chain-project.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { makeProject } from './helpers/project.mjs';
import { chainEnv } from './helpers/chain-project.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { providerLaunch, waitExit, FIXTURE } from './helpers/provider-launch.mjs';
import { readLog, validateEvent } from '../chain/run.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = path.resolve(import.meta.dirname, '..');
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' }).trim();
const blobs = cwd => Object.fromEntries(Object.entries({ agent: 'briefs/AGENT-BRIEF.md', unit: FIXTURE,
  supervisor: 'briefs/SUPERVISOR-BRIEF.md' }).map(([key, file]) => [key, git(cwd, 'rev-parse', `HEAD:${file}`)]));

test('dry launch snapshots selected brief blobs, changes with the next commit, and joins unit-end', t => {
  const project = makeProject(), home = mkdtempSync(path.join(tmpdir(), 'brief-launch-'));
  t.after(() => { rmSync(project, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true }); });
  const runs = path.join(home, 'runs');
  const env = { ...withoutOrbitEnv(chainEnv()), HOME: home, CHAIN_REPO_ROOT: project, CHAIN_RUNS_DIR: runs,
    CHAIN_BRIEFS_JSON: '{"agent":"inherited"}' };
  const run = (...args) => {
    const r = spawnExited(process.execPath, [path.join(root, 'chain/run.mjs'), ...args], { cwd: project, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); return r;
  };
  const launch = id => {
    run('init', FIXTURE, id);
    writeFileSync(path.join(runs, id, 'authorisation.md'), 'fixture grant');
    const r = spawnExited('bash', [path.join(root, 'chain/launch-agent.sh'), id, '1', '--dry-run'], { cwd: project, env, encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 0, r.stderr);
    const events = readLog(path.join(runs, id));
    const launched = events.find(e => e.event === 'agent-launched');
    const end = events.find(e => e.event === 'unit-end');
    assert.equal(end.unit, launched.unit); assert.equal(end.session_id, launched.session_id);
    return launched;
  };
  const before = launch('before');
  assert.deepEqual(before.briefs, blobs(project));
  const file = path.join(project, 'briefs/AGENT-BRIEF.md');
  writeFileSync(file, readFileSync(file, 'utf8') + '\nA changed section.\n');
  git(project, 'add', 'briefs/AGENT-BRIEF.md'); git(project, 'commit', '-qm', 'change brief');
  const after = launch('after');
  assert.deepEqual(after.briefs, blobs(project));
  assert.notEqual(after.briefs.agent, before.briefs.agent);
  assert.equal(after.briefs.unit, before.briefs.unit);
  // A plan-selected file replaces the default; hash the selected unit brief rather
  // than the whole plan when it provides one.
  const plan = path.join(project, FIXTURE);
  writeFileSync(plan, readFileSync(plan, 'utf8').replace('cursor:', 'briefs:\n  agent: briefs/BACKLOG-UNIT-BRIEF.md\n  unit: briefs/BACKLOG-UNIT-BRIEF.md\ncursor:'));
  git(project, 'add', FIXTURE); git(project, 'commit', '-qm', 'select briefs');
  const selected = launch('selected');
  assert.equal(selected.briefs.agent, git(project, 'rev-parse', 'HEAD:briefs/BACKLOG-UNIT-BRIEF.md'));
  assert.equal(selected.briefs.unit, selected.briefs.agent);
});

for (const provider of ['claude', 'codex']) test(`${provider} publisher records the launch checkout's brief blobs`, async t => {
  const f = providerLaunch(t, provider);
  await waitExit(f.pid); await waitExit(f.argv.pid);
  assert.deepEqual(readLog(f.dir).find(e => e.event === 'agent-launched').briefs, blobs(f.root));
});

test('launch contract allows legacy logs and validates the complete brief hash set', () => {
  const event = { event: 'agent-launched', ts: '2026-10-23T00:00:00Z', session_id: 's', unit: 1, pid: 1, model: 'm', budget_usd: 1 };
  assert.deepEqual(validateEvent(event), []);
  assert.deepEqual(validateEvent({ ...event, briefs: { agent: 'a'.repeat(40), unit: 'b'.repeat(40), supervisor: null } }), []);
  for (const briefs of [null, [], {}, { agent: 'bad', unit: null, supervisor: null }, { agent: null, unit: null }]) {
    assert.ok(validateEvent({ ...event, briefs }).some(e => e.startsWith('briefs:')), JSON.stringify(briefs));
  }
});
