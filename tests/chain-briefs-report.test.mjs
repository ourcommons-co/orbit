import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bugbashOutcomes } from '../chain/briefs-report.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = join(import.meta.dirname, '..');

function fixture(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-briefs-bugbash-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const repo = join(home, 'repo');
  mkdirSync(repo);
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Test\n email = test@example.invalid\n[commit]\n gpgsign = false\n');
  execFileSync('git', ['init', '-q', '-b', 'main', repo], { env }); hermeticGit(repo, { env });
  adoptFixture(repo);
  const state = join(repo, '.orbit');
  const writeDrain = (id, { report, attempts } = {}) => {
    const dir = join(state, 'drain', id);
    mkdirSync(dir, { recursive: true });
    if (report !== undefined) writeFileSync(join(dir, 'report.json'), typeof report === 'string' ? report : JSON.stringify(report));
    if (attempts !== undefined) writeFileSync(join(dir, 'attempts.jsonl'), attempts.map(a => JSON.stringify(a)).join('\n') + '\n');
  };
  const run = (...args) => spawnExited('bash', [join(ROOT, 'bin/orbit'), 'chain', 'briefs-report', ...args], {
    cwd: repo,
    env: { ...env, ORBIT_HOME: ROOT },
    encoding: 'utf8',
    timeout: 10_000,
  });
  return { home, repo, state, writeDrain, run };
}

const rung = (n, profiles, attempts, landed, eligible_failures, escalations, rescues) => (
  { rung: n, profiles, attempts, landed, eligible_failures, escalations, rescues }
);

test('briefs-report sums bugbash rescues per rung', (t) => {
  const f = fixture(t);
  f.writeDrain('en-ordinary', {
    attempts: [{ task: 'T-1', attempt: 1, run: 'r1', outcome: 'landed', at: '2026-12-01T00:00:00Z' }],
    report: { drain: 'en-ordinary', ended: '2026-12-01T01:00:00Z', landed: [{ id: 'T-1' }] },
  });
  f.writeDrain('en-no-report', {
    attempts: [{ task: 'T-2', attempt: 1, run: 'r2', outcome: 'ended', at: '2026-12-02T00:00:00Z' }],
  });
  f.writeDrain('en-bugbash-1', {
    report: {
      drain: 'en-bugbash-1',
      ended: '2026-12-03T01:00:00Z',
      bugbash: {
        members: 2,
        rungs: [
          rung(1, ['sonnet-high'], 2, 0, 2, 2, 1),
          rung(2, ['opus-high'], 2, 1, 1, 1, 0),
          rung(3, ['astra-high'], 1, 0, 1, 0, 0),
        ],
      },
    },
  });
  f.writeDrain('en-bugbash-2', {
    report: {
      drain: 'en-bugbash-2',
      ended: '2026-12-04T01:00:00Z',
      bugbash: {
        members: 1,
        rungs: [
          rung(1, ['sonnet-high', 'gemini-flash'], 1, 0, 1, 1, 1),
          rung(2, ['opus-high'], 1, 1, 0, 0, 0),
        ],
      },
    },
  });

  const jsonRun = f.run('--json');
  assert.equal(jsonRun.status, 0, jsonRun.stderr);
  const parsed = JSON.parse(jsonRun.stdout);
  assert.deepEqual(parsed.bugbash, {
    drains: 2,
    rungs: [
      rung(1, ['sonnet-high', 'gemini-flash'], 3, 0, 3, 3, 2),
      rung(2, ['opus-high'], 3, 2, 1, 1, 0),
      rung(3, ['astra-high'], 1, 0, 1, 0, 0),
    ],
  });

  const textRun = f.run();
  assert.equal(textRun.status, 0, textRun.stderr);
  assert.match(textRun.stdout, /Drain outcomes by pack revision/);
  assert.match(textRun.stdout, /Bugbash rungs across drains \(2 bugbash drains;/);
  assert.match(textRun.stdout, /\| rung \| profiles \| attempts \| landed \| eligible_failures \| escalations \| rescues \|/);
  assert.match(textRun.stdout, /\| 1 \| sonnet-high, gemini-flash \| 3 \| 0 \| 3 \| 3 \| 2 \|/);
  assert.match(textRun.stdout, /\| 2 \| opus-high \| 3 \| 2 \| 1 \| 1 \| 0 \|/);
  assert.match(textRun.stdout, /\| 3 \| astra-high \| 1 \| 0 \| 1 \| 0 \| 0 \|/);
});

test('drains without a bugbash key contribute nothing and add no bugbash section in text', (t) => {
  const f = fixture(t);
  f.writeDrain('en-ordinary', {
    attempts: [{ task: 'T-1', attempt: 1, run: 'r1', outcome: 'landed', at: '2026-12-01T00:00:00Z' }],
    report: { drain: 'en-ordinary', ended: '2026-12-01T01:00:00Z', landed: [{ id: 'T-1' }] },
  });
  assert.deepEqual(bugbashOutcomes(f.state), { drains: 0, rungs: [] });

  const jsonRun = f.run('--json');
  assert.equal(jsonRun.status, 0, jsonRun.stderr);
  assert.deepEqual(JSON.parse(jsonRun.stdout).bugbash, { drains: 0, rungs: [] });

  const textRun = f.run();
  assert.equal(textRun.status, 0, textRun.stderr);
  assert.match(textRun.stdout, /Drain outcomes by pack revision/);
  assert.doesNotMatch(textRun.stdout, /Bugbash rungs/);
});

test('--since filters bugbash drain reports by ended date with started fallback', (t) => {
  const f = fixture(t);
  f.writeDrain('en-old', {
    report: { drain: 'en-old', ended: '2026-11-30T23:59:59Z', bugbash: { members: 1, rungs: [rung(1, ['sonnet-high'], 1, 0, 1, 1, 0)] } },
  });
  f.writeDrain('en-no-ts', {
    report: { drain: 'en-no-ts', bugbash: { members: 1, rungs: [rung(1, ['sonnet-high'], 1, 0, 1, 1, 0)] } },
  });
  f.writeDrain('en-new-ended', {
    report: { drain: 'en-new-ended', ended: '2026-12-01T00:00:00Z', bugbash: { members: 1, rungs: [rung(1, ['sonnet-high'], 2, 1, 1, 1, 1)] } },
  });
  f.writeDrain('en-new-started', {
    report: { drain: 'en-new-started', started: '2026-12-02T00:00:00Z', ended: null, bugbash: { members: 1, rungs: [rung(2, [], 1, 1, 0, 0, 0)] } },
  });

  const jsonRun = f.run('--since', '2026-12-01', '--json');
  assert.equal(jsonRun.status, 0, jsonRun.stderr);
  assert.deepEqual(JSON.parse(jsonRun.stdout).bugbash, {
    drains: 2,
    rungs: [
      rung(1, ['sonnet-high'], 2, 1, 1, 1, 1),
      rung(2, [], 1, 1, 0, 0, 0),
    ],
  });
  const textRun = f.run('--since', '2026-12-01');
  assert.equal(textRun.status, 0, textRun.stderr);
  assert.match(textRun.stdout, /\| 2 \| unknown \| 1 \| 1 \| 0 \| 0 \| 0 \|/);
});

for (const [name, content] of [
  ['corrupt JSON', '{broken'],
  ['non-object JSON', '[]'],
  ['non-array bugbash.rungs', { bugbash: { rungs: 'bad' } }],
  ['negative rung count', { bugbash: { rungs: [rung(1, ['sonnet-high'], 1, 0, 0, 0, -1)] } }],
  ['non-string profile', { bugbash: { rungs: [rung(1, [42], 1, 0, 0, 0, 0)] } }],
]) {
  test(`briefs-report refuses ${name} in drain report.json`, (t) => {
    const f = fixture(t);
    f.writeDrain('en-bad', { report: content });
    for (const args of [['--json'], ['--since', '2026-12-01', '--json']]) {
      const r = f.run(...args);
      assert.equal(r.status, 1);
      assert.match(r.stderr, /report\.json/);
    }
  });
}
