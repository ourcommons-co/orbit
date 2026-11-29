import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, cpSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parse } from 'yaml';
import * as verdict from '../chain/base-verdict.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { proofFacts, ambiguous, SHA, TREE, BASE, BLOB, required } from './helpers/proof-fixture.mjs';
import { fileURLToPath } from 'node:url';
import { spawnExited } from './helpers/child-status.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const proof = f => { assert.equal(typeof verdict.judgeProof, 'function', 'one exported pure proof judge'); return verdict.judgeProof(f); };
const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/base-verdict/${name}`, import.meta.url), 'utf8'));

test('partial rerun deduplicates carried listings, deriving executing attempts from timestamps', () => {
  const f = proofFacts(), p = proof(f);
  assert.equal(p.proven, true, p.reason);
  assert.deepEqual(p.executions.map(j => j.attempt), [1, 1, 1, 2]);
  assert.deepEqual(p.executions[0].job_ids, [2, 12]);
  assert.equal(p.tested_tree, TREE); assert.equal(p.workflow_blob, BLOB);
  assert.equal(p.switch, 'enabled'); assert.deepEqual(p.raw.jobPages, f.jobPages);
});

test('observed run 38704568701 lists (URL identity redacted) classify carried jobs as attempt 1 and repaired macOS as attempt 2', () => {
  assert.equal(typeof verdict.executionsFrom, 'function');
  const pages = [fixture('38704568701-all-jobs.json'), fixture('38704568701-attempt-1-jobs.json'), fixture('38704568701-attempt-2-jobs.json')];
  const attempts = [
    { run_attempt: 1, run_started_at: '2026-10-15T08:17:09Z', updated_at: '2026-10-15T08:28:53Z' },
    { run_attempt: 2, run_started_at: '2026-10-15T08:30:09Z', updated_at: '2026-10-15T08:37:53Z' },
  ];
  const e = verdict.executionsFrom(attempts, pages, [...required.slice(0, 2), 'test (macos-latest, all)']);
  assert.deepEqual(e.map(j => j.attempt), [1, 1, 2]);
  assert.deepEqual(e[0].job_ids, [116320705720, 116325813126]);
  assert.deepEqual(e[2].job_ids, [116325811287]);
});
for (const [name, mutate] of Object.entries(ambiguous)) test(`ambiguous proof refuses reuse: ${name}`, () => {
  const f = proofFacts(); mutate(f); const p = proof(f);
  assert.equal(p.proven, false, p.reason); assert.equal(p.fallback, 'matrix');
});
const invalid = {
  'switch off': f => { f.reuse = { enabled: false, state: 'disabled' }; },
  'switch unreadable': f => { f.reuse = { enabled: false, state: 'unreadable' }; },
  'switch malformed': f => { f.reuse = { enabled: false, state: 'malformed' }; },
  'newer failed run': f => { f.runs.push({ ...f.runs[0], id: 43, conclusion: 'failure', created_at: '2026-10-15T09:00:00Z' }); },
  'newer cancelled run': f => { f.runs.push({ ...f.runs[0], id: 43, conclusion: 'cancelled', created_at: '2026-10-15T09:00:00Z' }); },
  'newer running run': f => { f.runs.push({ ...f.runs[0], id: 43, status: 'in_progress', created_at: '2026-10-15T09:00:00Z' }); },
  'wrong event merge_group': f => { f.runs[0].event = 'merge_group'; },
  'wrong workflow': f => { f.runs[0].path = '.github/workflows/other.yml'; },
  'missing jobs': f => { f.jobPages[0].jobs = f.jobPages[0].jobs.filter(j => j.name !== required[0]); },
  'cancelled effective job': f => { f.jobPages[0].jobs[7].conclusion = 'cancelled'; },
  'missing artifact': f => { f.artifacts = []; },
  'expired artifact': f => { f.artifacts[0].expired = true; },
  'ambiguous artifact': f => { f.artifacts.push({ ...f.artifacts[0], id: 100 }); },
  'another run artifact': f => { f.record.run_id = 41; },
  'another head artifact': f => { f.record.head_sha = BASE; },
  'another schema artifact': f => { f.record.schema = 'tested-tree/2'; },
  'malformed merge sha': f => { f.record.merge_sha = 'bogus'; },
  'writer not executing scope': f => { f.record.writer_attempt = 2; },
  'merge-tree mismatch or moved base': f => { f.reconstruction.tree = BASE; },
  'workflow blob mismatch': f => { f.reconstruction.workflowBlob = BASE; },
  'different target tree': f => { f.target.tree = BASE; },
  'API error': f => { f.error = 'HTTP 500'; },
  'permission error': f => { f.error = 'HTTP 403'; },
};
for (const field of ['status', 'conclusion', 'run_attempt', 'updated_at']) invalid[`run changed ${field}`] = f => { f.runAfter[field] = field === 'run_attempt' ? 3 : 'changed'; };
for (const [name, mutate] of Object.entries(invalid)) test(`proof refuses reuse: ${name}`, () => { const f = proofFacts(); mutate(f); assert.equal(proof(f).proven, false); });

// BF-MWTVSZRV9P0Q: a tip workflow placing macOS on neither pull requests nor landings, as Orbit's does since 2026-11-11.
const NO_MACOS = { onLanding: false, state: 'false', onPr: false, prState: 'false' };
/** A green pull-request run whose three Ubuntu shards executed and whose tested tree rebuilds the landing tree, with no macOS job. */
const ubuntuOnly = (macos = NO_MACOS) => {
  const f = proofFacts(), [page] = f.jobPages; page.jobs = page.jobs.filter(j => j.name !== 'test-macos'); page.total_count = page.jobs.length;
  if (macos) f.macos = macos;
  return f;
};
test('R-BF-MWTVSZRV9P0Q: full-Ubuntu PR evidence on the identical tree proves it when the tip places no macOS on PRs or landings', () => {
  const p = proof(ubuntuOnly());
  assert.equal(p.proven, true, p.reason);
  assert.equal(p.via, 'tree');
  assert.deepEqual(p.executions.map(j => j.name), required.slice(0, 3));
  assert.equal(p.tested_tree, TREE); assert.equal(p.workflow_blob, BLOB);
  const f = ubuntuOnly(); f.target.tree = BASE; f.allowBacklog = true; f.paths = ['backlog/task.md']; f.suiteReads = [];
  f.tipValidation = { sha: f.target.sha, lint: 'success', scan: 'success' };
  assert.equal(proof(f).via, 'tree-backlog', 'the reader\'s backlog exception still applies over full-Ubuntu evidence');
  assert.equal(proof(proofFacts()).proven, true, 'a run that also executed test-macos still proves it');
});
const ubuntuRefusals = {
  'pre-screen-only evidence': [f => { const [page] = f.jobPages; page.jobs = page.jobs.filter(j => !j.name.startsWith('test (')).concat({ ...page.jobs[0], id: 77, name: 'prescreen' }); }, /test \(ubuntu-latest, 1\): missing execution/],
  'a missing Ubuntu shard': [f => { f.jobPages[0].jobs = f.jobPages[0].jobs.filter(j => j.name !== required[2]); }, /test \(ubuntu-latest, 3\): missing execution/],
  'a skipped Ubuntu shard': [f => { for (const j of f.jobPages[0].jobs.filter(j => j.name === required[1])) j.conclusion = 'skipped'; }, /test \(ubuntu-latest, 2\): latest execution skipped/],
  'a changed landing tree': [f => { f.target.tree = BASE; }, /tested tree differs outside permitted backlog exception/],
  'a tree the merge does not rebuild': [f => { f.reconstruction.tree = BASE; }, /merge-tree mismatch/],
  'a changed workflow blob': [f => { f.reconstruction.workflowBlob = BASE; }, /workflow-blob mismatch/],
  'fewer attempts than run_attempt': [f => { f.attempts.pop(); }, /incomplete attempts/],
  'an attempt of another run': [f => { f.attempts[1].id = 41; }, /attempt identity mismatch/],
  'a shard of another run': [f => { f.jobPages[0].jobs[1].run_id = 41; }, /job identity mismatch/],
  'a run that changed while read': [f => { f.runAfter.run_attempt = 3; }, /run changed run_attempt/],
  'ci.reuse false': [f => { f.reuse = { enabled: false, state: 'disabled' }; }, /ci\.reuse disabled/],
  'no placement read': [f => { delete f.macos; }, /test-macos: missing execution/],
  'an unreadable workflow': [f => { f.macos = { onLanding: true, state: 'unreadable', onPr: true, prState: 'unreadable' }; }, /test-macos: missing execution/],
  'a workflow with no flags': [f => { f.macos = verdict.macosPlacementOf('name: test\n'); }, /test-macos: missing execution/],
  'a malformed landing flag': [f => { f.macos = verdict.macosPlacementOf("MACOS_ON_LANDING: 'off'\nMACOS_ON_PR: 'false'\n"); }, /test-macos: missing execution/],
  'a malformed PR flag': [f => { f.macos = verdict.macosPlacementOf("MACOS_ON_LANDING: 'false'\nMACOS_ON_PR: maybe\n"); }, /test-macos: missing execution/],
  'a landing flag alone, the PR flag unread': [f => { f.macos = { onLanding: false, state: 'false' }; }, /test-macos: missing execution/],
  'macOS on landings': [f => { f.macos = { ...NO_MACOS, onLanding: true, state: 'true' }; }, /test-macos: missing execution/],
  'macOS on pull requests': [f => { f.macos = { ...NO_MACOS, onPr: true, prState: 'true' }; }, /test-macos: missing execution/],
};
for (const [name, [mutate, reason]] of Object.entries(ubuntuRefusals)) test(`full-Ubuntu tree proof refuses ${name}`, () => {
  const f = ubuntuOnly(); mutate(f); const p = proof(f);
  assert.equal(p.proven, false, name); assert.equal(p.fallback, 'matrix'); assert.match(p.reason, reason);
});
test('with ci.reuse false, the reader falls open to main\'s own full matrix over full-Ubuntu PR evidence', () => {
  const p = ubuntuOnly(); p.reuse = { enabled: false, state: 'disabled' };
  const f = { reuse: p.reuse, macos: NO_MACOS, chain: [{ sha: p.target.sha, tree: p.target.tree, runs: [], proof: p }], now: '2026-10-15T09:10:00Z' };
  assert.equal(verdict.judge(f).status, 'unknown');
  f.chain[0].runs = [{ id: 56, status: 'completed', conclusion: 'success', createdAt: '2026-10-15T09:00:00Z', event: 'push', jobs: ['ci-ok', ...required.slice(0, 3)] }];
  assert.equal(verdict.judge(f).via, 'run', 'main\'s own three shards decide');
});

test('full rerun chooses latest completed execution, including a new failure', () => {
  const f = proofFacts();
  for (const j of f.jobPages[0].jobs.filter(j => j.run_attempt === 2)) Object.assign(j, { started_at: '2026-10-15T08:31:00Z', completed_at: '2026-10-15T08:39:00Z' });
  f.record.writer_attempt = 2;
  assert.deepEqual(proof(f).executions.map(j => j.attempt), [2, 2, 2, 2]);
  f.jobPages[0].jobs[5].conclusion = 'failure'; assert.equal(proof(f).proven, false);
});

test('backlog exception is reader-only and requires nonempty exact paths plus pinned lint and scan', () => {
  const f = proofFacts(); f.target.tree = BASE; f.paths = ['backlog/task.md']; f.suiteReads = [];
  f.tipValidation = { sha: f.target.sha, lint: 'success', scan: 'success' };
  assert.equal(proof(f).proven, false);
  f.allowBacklog = true; assert.equal(proof(f).via, 'tree-backlog');
  // BF-MVF5W26G1LBN: a task file a suite test names is suite input, which lint and scan do not cover; unknown refuses too
  for (const reads of [['backlog/task.md'], undefined]) {
    f.suiteReads = reads; const p = proof(f); assert.equal(p.proven, false); assert.match(p.reason, /suite test names a changed task|suite readers unknown/);
  }
  f.suiteReads = [];
  for (const paths of [[], ['backlog/task.md', 'src/code.mjs'], ['backlog-other/x']]) { f.paths = paths; assert.equal(proof(f).proven, false); }
  f.paths = ['backlog/task.md'];
  for (const field of ['lint', 'scan']) for (const status of ['failure', 'unknown']) {
    f.tipValidation = { sha: f.target.sha, lint: 'success', scan: 'success', [field]: status };
    const p = proof(f); assert.equal(p.proven, false); assert.equal(p.status, status === 'failure' ? 'red' : 'unknown');
  }
  f.tipValidation = { sha: SHA, lint: 'success', scan: 'success' }; assert.equal(proof(f).proven, false);
});
const run = (over = {}) => ({ id: 55, name: 'test', status: 'completed', conclusion: 'success', createdAt: '2026-10-15T09:00:00Z', jobs: ['ci-ok', ...required], ...over });
const facts = (runs = [], p = proofFacts()) => ({ reuse: p.reuse, chain: [{ sha: p.target.sha, tree: p.target.tree, runs, proof: p }], now: '2026-10-15T09:10:00Z' });
test('reader shares judge: green via proof only, never head-tree equality', () => {
  for (const runs of [[], [run({ jobs: ['ci-ok', 'reuse-verified'] })], [run({ status: 'queued', jobs: [] })]]) {
    const v = verdict.judge(facts(runs)); assert.equal(v.status, 'green'); assert.equal(v.via, 'tree'); assert.match(v.detail, /42.*attempt.*tested tree.*workflow.*enabled/);
  }
  for (const status of ['queued', 'completed']) {
    const f = facts([run({ status, jobs: ['ci-ok', 'tree-equal'] })]); delete f.chain[0].proof;
    f.chain[0].merged = { tree: f.chain[0].tree, runs: [run()] };
    assert.equal(verdict.judge(f).status, status === 'queued' ? 'pending' : 'unknown');
  }
});
test('reader own matrix, failures, cancellation and active fallback outrank PR reuse', () => {
  assert.equal(verdict.judge(facts([run()])).via, 'run');
  for (const [over, status] of [[{ conclusion: 'failure' }, 'red'], [{ conclusion: 'cancelled' }, 'unknown'], [{ status: 'in_progress', jobs: [], executing: true }, 'pending']]) assert.equal(verdict.judge(facts([run(over)])).status, status);
  const f = facts([run({ jobs: ['ci-ok', 'reuse-verified'] })]); f.reuse.enabled = false;
  assert.equal(verdict.judge(f).status, 'unknown'); f.chain[0].runs = [run()]; assert.equal(verdict.judge(f).via, 'run');
});
const OFF = { onLanding: false, state: 'false' }, ON = { onLanding: true, state: 'true' };
/** Main's own run alone, with no proof to lean on and reuse off, under one placement reading (none: facts with no flag). */
const ownRun = (r, macos) => { const f = facts([r]); delete f.chain[0].proof; f.reuse = { enabled: false, state: 'disabled' }; if (macos) f.macos = macos; return f; };
test('a main run without macOS is full evidence only when landing runs no macOS', () => {
  const shards = run({ event: 'push', jobs: ['ci-ok', ...required.slice(0, 3)] });
  const off = verdict.judge(ownRun(shards, OFF));
  assert.equal(off.status, 'green', off.detail);
  assert.match(off.detail, /landing runs no macOS/);
  assert.equal(verdict.judge(ownRun(shards, ON)).status, 'unknown', 'with the subset on landing, a run without it is no evidence');
  for (const macos of [undefined, { onLanding: true, state: 'absent' }, { onLanding: true, state: 'unreadable' }, { onLanding: true, state: 'malformed' }]) {
    assert.equal(verdict.judge(ownRun(shards, macos)).status, 'unknown', `no clear flag keeps macOS required: ${JSON.stringify(macos)}`);
  }
  const missing = run({ event: 'push', jobs: ['ci-ok', ...required.slice(0, 2)] });
  for (const macos of [OFF, ON]) assert.equal(verdict.judge(ownRun(missing, macos)).status, 'unknown', `a missing shard is refused under ${macos.state}`);
  assert.equal(verdict.judge(ownRun(run({ event: 'push' }), OFF)).status, 'green', 'a macOS job that ran anyway is not held against the run');
  assert.equal(verdict.judge(ownRun(run({ event: 'push', conclusion: 'failure', jobs: required.slice(0, 3) }), OFF)).status, 'red', 'a red run is red under either');
});
test('the placement is read from the judged tip\'s workflow, by the module and its command, and anything unclear keeps macOS required', t => {
  const s = scratch(t);
  const flag = value => `name: test\njobs:\n  ci-ok:\n    steps:\n      - env:\n          MACOS_ON_LANDING: ${value}\n`;
  const commit = text => { writeFileSync(join(s.dir, '.github/workflows/test.yml'), text); s.git('add', '.'); s.git('commit', '-qm', 'placement'); return s.git('rev-parse', 'HEAD'); };
  const cli = sha => { const r = spawnExited(process.execPath, [join(ROOT, 'chain/base-verdict.mjs'), 'macos-placement', '--main', s.dir, '--tip', sha], { encoding: 'utf8', env: s.env }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  // A text with the landing flag alone reads the PR flag absent, so a PR run still owes test-macos (BF-MWTVSZRV9P0Q).
  const landing = (onLanding, state) => ({ onLanding, state, onPr: true, prState: 'absent' });
  const cases = [
    [flag("'false'"), landing(false, 'false')],
    [flag("'true'"), landing(true, 'true')],
    [flag("'false' # a trailing comment"), landing(false, 'false')],
    [flag('false'), landing(false, 'false')],
    [flag("'maybe'"), landing(true, 'malformed')],
    [flag("''"), landing(true, 'malformed')],
    [`${flag("'false'")}          MACOS_ON_LANDING: 'true'\n`, landing(true, 'malformed')],
    ['name: test\n', landing(true, 'absent')],
    ["name: test\n# set MACOS_ON_LANDING: 'false' to turn the subset off\n", landing(true, 'absent')],
    [`${flag("'false'")}          MACOS_ON_PR: 'false' # rollback flag\n`, { onLanding: false, state: 'false', onPr: false, prState: 'false' }],
    [`${flag("'false'")}          MACOS_ON_PR: 'true'\n`, { onLanding: false, state: 'false', onPr: true, prState: 'true' }],
    [`${flag("'false'")}          MACOS_ON_PR: 'no'\n`, { onLanding: false, state: 'false', onPr: true, prState: 'malformed' }],
    [`${flag("'false'")}          MACOS_ON_PR: 'false'\n          MACOS_ON_PR: 'false'\n`, { onLanding: false, state: 'false', onPr: true, prState: 'malformed' }],
  ];
  for (const [text, expected] of cases) {
    const sha = commit(text);
    assert.deepEqual(verdict.readMacosPlacement(s.dir, sha), expected, text);
    assert.deepEqual(cli(sha), expected, `the command on ${text}`);
  }
  const unreadable = { onLanding: true, state: 'unreadable', onPr: true, prState: 'unreadable' };
  assert.deepEqual(verdict.readMacosPlacement(s.dir, 'f'.repeat(40)), unreadable, 'a commit git cannot show');
  assert.deepEqual(verdict.macosPlacementOf(null), { onLanding: true, state: 'malformed', onPr: true, prState: 'malformed' });
  assert.deepEqual(verdict.readMacosPlacement(join(ROOT, 'chain/base-verdict.mjs'), 'HEAD'), unreadable, 'the real module, read from a path that is no repository');
  assert.deepEqual(verdict.macosPlacementOf(readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8')),
    { onLanding: true, state: 'true', onPr: false, prState: 'false' }, 'Orbit\'s own workflow places macOS on landing trees only');
});
test('gather carries the tip\'s placement to the judge', () => {
  for (const [workflow, status] of [["  MACOS_ON_LANDING: 'false'\n", 'green'], ["  MACOS_ON_LANDING: 'true'\n", 'unknown'], ['name: test\n', 'unknown']]) {
    const shards = [...required.slice(0, 3), 'ci-ok'].map(name => ({ name, status: 'completed', conclusion: 'success' }));
    const own = { id: 55, head_sha: SHA, event: 'push', status: 'completed', conclusion: 'success', run_attempt: 1, updated_at: '2026-10-15T09:02:00Z' };
    const sh = (cmd, args) => {
      const ok = value => ({ code: 0, stdout: typeof value === 'string' ? value : JSON.stringify(value), stderr: '' });
      if (cmd === 'git' && args.includes('show')) return args.at(-1).endsWith('.orbit/config.json') ? ok({ ci: { reuse: false } }) : ok(workflow);
      if (cmd === 'git' && args.includes('rev-parse')) return ok(args.at(-1).endsWith('^{tree}') ? TREE : SHA);
      if (cmd === 'gh' && args[0] === 'run') return ok([{ databaseId: 55, status: 'completed', conclusion: 'success', createdAt: '2026-10-15T09:00:00Z', event: 'push' }]);
      if (cmd === 'gh' && args[0] === 'repo') return ok('example/project');
      if (cmd === 'gh' && args[0] === 'api') return args[1].includes('/jobs?') ? ok({ total_count: shards.length, jobs: shards }) : ok(own);
      assert.fail(`unexpected command: ${cmd} ${args.join(' ')}`);
    };
    const f = verdict.gather({ base: 'main', sh, fetch: false, now: '2026-10-15T09:10:00Z' });
    assert.equal(f.error, undefined);
    assert.equal(f.macos.onLanding, workflow.includes("'false'") ? false : true);
    assert.equal(verdict.judge(f).status, status, JSON.stringify(workflow));
  }
});
function neverAcquiredRun() {
  const jobs = [
    ...required.slice(0, 3).map(name => ({ name, status: 'completed', conclusion: 'success' })),
    { id: 123, name: 'test-macos', status: 'completed', conclusion: 'cancelled', runner_id: 0, steps: [], check_run_url: 'https://api.github.com/repos/example/project/check-runs/456' },
    { name: 'ci-ok', status: 'completed', conclusion: 'failure' },
  ];
  return run({ event: 'push', conclusion: 'failure', jobs: required.slice(0, 3), raw: {
    jobPages: [{ total_count: jobs.length, jobs }],
    macosAnnotations: { jobId: 123, annotations: [{ annotation_level: 'failure', message: 'The job was not acquired by Runner of type hosted even after multiple attempts' }] },
  } });
}
test('a never-acquired macOS job on a main push is not base-red', () => {
  const r = neverAcquiredRun(), v = verdict.judge(facts([r]));
  assert.equal(v.status, 'unknown'); assert.match(v.detail, /macOS.*runner/); assert.match(v.detail, /re-run.*failed jobs/);
  const started = structuredClone(r);
  Object.assign(started.raw.jobPages[0].jobs[3], { conclusion: 'failure', runner_id: 789, steps: [{ name: 'test', conclusion: 'failure' }] });
  assert.equal(verdict.judge(facts([started])).status, 'red');
  delete r.raw.macosAnnotations;
  assert.equal(verdict.judge(facts([r])).status, 'red', 'missing annotation reading preserves failure');
});
test('runner shortage requires unambiguous evidence and never masks another failure', () => {
  const cases = {
    'Ubuntu failure': r => { r.raw.jobPages[0].jobs[0].conclusion = 'failure'; },
    'another failed job': r => { r.raw.jobPages[0].jobs.push({ name: 'lint', status: 'completed', conclusion: 'failure' }); },
    'assigned runner': r => { r.raw.jobPages[0].jobs[3].runner_id = 789; },
    'executed step': r => { r.raw.jobPages[0].jobs[3].steps = [{ name: 'setup', conclusion: 'success' }]; },
    'missing steps': r => { delete r.raw.jobPages[0].jobs[3].steps; },
    'ambiguous macOS jobs': r => { r.raw.jobPages[0].jobs.push({ ...r.raw.jobPages[0].jobs[3] }); },
    'another check annotation': r => { r.raw.macosAnnotations.jobId++; },
    'unrelated annotation': r => { r.raw.macosAnnotations.annotations[0].message = 'A test failed'; },
    'warning annotation': r => { r.raw.macosAnnotations.annotations[0].annotation_level = 'warning'; },
    'malformed annotations': r => { r.raw.macosAnnotations.annotations = {}; },
    'merge group': r => { r.event = 'merge_group'; },
  };
  for (const [name, mutate] of Object.entries(cases)) {
    const r = neverAcquiredRun(); mutate(r);
    assert.equal(verdict.judge(facts([r])).status, 'red', name);
  }
});
test('gather carries macOS annotations to judge and keeps failed annotation reads red', () => {
  for (const failure of [null, 'HTTP 403', 'malformed']) {
    const r = neverAcquiredRun(), calls = [];
    const snapshot = { ...r, head_sha: SHA, run_attempt: 1, updated_at: '2026-10-15T09:02:00Z' };
    const sh = (cmd, args) => {
      const ok = value => ({ code: 0, stdout: typeof value === 'string' ? value : JSON.stringify(value), stderr: '' });
      if (cmd === 'git' && args.includes('show')) return ok({ ci: { reuse: false } });
      if (cmd === 'git' && args.includes('rev-parse')) return ok(args.at(-1).endsWith('^{tree}') ? TREE : SHA);
      if (cmd === 'gh' && args[0] === 'run') return ok([{ ...r, databaseId: r.id }]);
      if (cmd === 'gh' && args[0] === 'repo') return ok('example/project');
      if (cmd === 'gh' && args[0] === 'api') {
        const path = args[1]; calls.push(path);
        if (path === 'repos/example/project/actions/runs/55') return ok(snapshot);
        if (path.includes('/jobs?')) return ok(r.raw.jobPages[0]);
        if (path === 'repos/example/project/check-runs/456/annotations?per_page=100') {
          if (failure === 'HTTP 403') return { code: 1, stdout: '', stderr: failure };
          return ok(failure === 'malformed' ? {} : r.raw.macosAnnotations.annotations);
        }
      }
      assert.fail(`unexpected command: ${cmd} ${args.join(' ')}`);
    };
    const f = verdict.gather({ base: 'main', sh, fetch: false });
    assert.equal(f.error, undefined);
    assert.equal(verdict.judge(f).status, failure ? 'red' : 'unknown', failure ?? 'annotation reaches judge');
    if (failure) assert.match(f.chain[0].runs[0].raw.macosAnnotations.error, /403|invalid macOS annotations/);
    assert.equal(calls.filter(p => p.includes('/annotations')).length, 1);
    assert.equal(calls.at(-1), 'repos/example/project/actions/runs/55', 'snapshot is checked after annotation reading');
  }
});
test('reader missing evidence is unknown; pending bound and API failures remain observable', () => {
  const f = facts(); delete f.chain[0].proof; assert.equal(verdict.judge(f).status, 'unknown');
  f.chain[0].runs = [run({ status: 'queued', jobs: [] })]; f.now = '2026-10-15T10:00:00Z'; assert.equal(verdict.judge(f).past_bound, true);
  f.error = 'HTTP 403'; assert.equal(verdict.judge(f).status, 'unknown'); assert.equal(verdict.judge({}).status, 'unknown');
});
test('walk compares every proof with the final tip directly; matrix ancestry cannot silently inherit', () => {
  const p = proofFacts(); p.target.tree = BASE; p.allowBacklog = true; p.paths = ['backlog/task.md']; p.suiteReads = []; p.tipValidation = { sha: p.target.sha, lint: 'success', scan: 'success' };
  const f = facts([run({ jobs: ['backlog', 'ci-ok'] })], p); delete f.chain[0].proof;
  f.chain.push({ sha: SHA, runs: [run({ jobs: ['reuse-verified', 'ci-ok'] })], proof: p });
  assert.equal(verdict.judge(f).via, 'tree-backlog');
  p.paths.push('code.mjs'); assert.notEqual(verdict.judge(f).status, 'green');
  delete f.chain[1].proof; f.chain[1].runs = [run()]; assert.notEqual(verdict.judge(f).status, 'green');
});

function scratch(t, overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-proof-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(process.env), HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, 'gitconfig') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Test\n email = test@example.invalid\n[commit]\n gpgsign = false\n');
  const git = (...args) => { const r = spawnExited('git', args, { cwd: dir, env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main'); hermeticGit(dir);
  mkdirSync(join(dir, '.orbit')); mkdirSync(join(dir, '.github/workflows'), { recursive: true });
  writeFileSync(join(dir, '.orbit/config.json'), '{}'); writeFileSync(join(dir, '.github/workflows/test.yml'), 'name: test\n');
  mkdirSync(join(dir, 'ops')); mkdirSync(join(dir, 'tests'));
  writeFileSync(join(dir, 'ops/backlog_cli.mjs'), `import {existsSync} from 'node:fs'; const fail=existsSync('backlog/lint-fail'); console.log(JSON.stringify(fail?{ok:false,errors:['bad backlog']}:{ok:true}));process.exit(fail?1:0);`);
  writeFileSync(join(dir, 'tests/scan.test.mjs'), `import {test} from 'node:test'; import {existsSync} from 'node:fs'; test('scan',()=>{if(existsSync('backlog/scan-fail'))throw Error('scan failure');});`);
  for (const file of ['program-spec', 'program-pm-practice', 'operator-docs', 'static-safety', 'design-map-retrieval'])
    writeFileSync(join(dir, `tests/${file}.test.mjs`), `import {test} from 'node:test'; test('integrity',()=>{});`);
  for (const [file, text] of Object.entries(overrides.files ?? {})) {
    mkdirSync(join(dir, file, '..'), { recursive: true }); writeFileSync(join(dir, file), text);
  }
  git('add', '.'); git('commit', '-qm', 'base'); const base = git('rev-parse', 'HEAD');
  git('switch', '-qc', 'topic'); writeFileSync(join(dir, 'code'), 'topic'); git('add', '.'); git('commit', '-qm', 'topic'); const head = git('rev-parse', 'HEAD');
  git('switch', '-q', 'main'); git('merge', '-q', '--no-ff', 'topic', '-m', 'merge'); const tip = git('rev-parse', 'HEAD');
  const f = proofFacts(); f.target = { sha: tip, tree: git('rev-parse', 'HEAD^{tree}'), head };
  f.runs[0].head_sha = head; f.runAfter.head_sha = head; for (const a of f.attempts) a.head_sha = head;
  for (const j of f.jobPages[0].jobs) j.head_sha = head;
  Object.assign(f.record, { head_sha: head, base_sha: base, merge_sha: tip, tested_tree: f.target.tree, workflow_blob: git('rev-parse', 'HEAD:.github/workflows/test.yml') });
  const calls = [];
  const sh = (cmd, args, opts = {}) => {
    calls.push([cmd, ...args]);
    const special = overrides.run?.(cmd, args, opts, f); if (special) return special;
    if (cmd === 'gh') {
      if (args[0] === 'run' && args[1] === 'list') return { code: 0, stdout: JSON.stringify(overrides.mainRuns ?? []) };
      if (args[0] === 'run' && args[1] === 'view') return { code: 0, stdout: JSON.stringify({jobs: overrides.mainJobs ?? []}) };
      if (args[0] === 'repo') return { code: 0, stdout: 'example/project\n' };
      if (args[0] === 'run' && args[1] === 'download') { const dest = args[args.indexOf('--dir') + 1]; writeFileSync(join(dest, 'tested-tree.json'), JSON.stringify(f.record)); return { code: 0, stdout: '' }; }
      const url = args[1]; let data;
      if (/runs\/50(?:\/jobs\?|$)/.test(url)) {
        const row = (overrides.mainRuns ?? []).find(r => r.databaseId === 50);
        return { code: 0, stdout: JSON.stringify(url.includes('/jobs?') ? {total_count: (overrides.mainJobs ?? []).length, jobs: overrides.mainJobs ?? []} : { id: 50, head_sha: git('rev-parse', 'HEAD'), event: row.event, status: row.status, conclusion: row.conclusion, run_attempt: 1, updated_at: '2026-10-15T09:02:00Z' }) };
      }

      if (url.includes('/workflows/test.yml/runs')) data = { total_count: f.runs.length, workflow_runs: f.runs };
      else if (url.includes('/artifacts')) data = { total_count: f.artifacts.length, artifacts: f.artifacts };
      else if (url.includes('/jobs')) data = f.jobPages[0];
      else if (/\/attempts\/\d+$/.test(url)) data = f.attempts[Number(url.split('/').pop()) - 1];
      else if (/\/runs\/42$/.test(url)) data = f.runAfter;
      else return { code: 1, stdout: '', stderr: `unexpected ${url}` };
      return { code: 0, stdout: JSON.stringify(data), stderr: '' };
    }
    const r = spawnExited(cmd, args, { ...opts, env: opts.env ? { ...opts.env, HOME: dir } : env, encoding: 'utf8' });
    return { code: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  };
  return { dir, env, git, f, calls, sh, tip };
}
test('gather proof uses judged config, all attempts, paginated all jobs, artifact download and real merge-tree', t => {
  const s = scratch(t); assert.equal(typeof verdict.gatherProof, 'function');
  const f = verdict.gatherProof({ main: s.dir, tip: s.tip, sh: s.sh });
  assert.equal(proof(f).proven, true, JSON.stringify(f));
  assert.ok(s.calls.some(c => c.join(' ').includes('filter=all&per_page=100')));
  assert.ok(s.calls.some(c => c.includes('download') && c.includes('tested-tree')));
  assert.ok(s.calls.some(c => c.includes('merge-tree') && c.includes('--write-tree')));
  assert.match(s.calls.at(-1).join(' '), /runs\/42$/, 're-read after all evidence gathering');
});
// BF-MWTVSZRV9P0Q: the CI scope (the proof command) and the green-base reader (judge over gather) share gatherProof and
// judgeProof, so they accept full-Ubuntu tree evidence together, and refuse it together where the tip places macOS.
test('scope and the green-base reader agree on full-Ubuntu tree evidence, following the tip workflow\'s placement', t => {
  const workflows = {
    "MACOS_ON_PR: 'false'\nMACOS_ON_LANDING: 'false'\n": true,
    "MACOS_ON_PR: 'false'\nMACOS_ON_LANDING: 'true'\n": false,
    "MACOS_ON_PR: 'true'\nMACOS_ON_LANDING: 'false'\n": false,
    "MACOS_ON_LANDING: 'false'\n": false,
    'name: test\n': false,
  };
  for (const [workflow, proven] of Object.entries(workflows)) {
    const s = scratch(t, { files: { '.github/workflows/test.yml': workflow } });
    const [page] = s.f.jobPages; page.jobs = page.jobs.filter(j => j.name !== 'test-macos'); page.total_count = page.jobs.length;
    const scope = JSON.parse(verdict.cli(['proof', '--main', s.dir, '--tip', s.tip], { sh: s.sh }).out);
    assert.equal(scope.proven, proven, `scope on ${JSON.stringify(workflow)}: ${scope.reason}`);
    if (proven) assert.equal(scope.via, 'tree'); else assert.match(scope.reason, /test-macos: missing execution/);
    s.git('update-ref', 'refs/remotes/origin/main', s.tip);
    const v = verdict.judge(verdict.gather({ main: s.dir, sh: s.sh, fetch: false, now: '2026-10-15T09:10:00Z' }));
    assert.equal(v.status, proven ? 'green' : 'unknown', `reader on ${JSON.stringify(workflow)}: ${v.detail}`);
    if (proven) assert.equal(v.via, 'tree');
  }
});
test('pagination beyond first page is consumed and contradictory second-page listing rejects proof', t => {
  const s = scratch(t, { run(cmd, args, opts, f) {
    if (cmd === 'gh' && args[1]?.includes('/jobs?')) {
      const second = args[1].includes('page=2');
      const jobs = second ? [{ ...f.jobPages[0].jobs[1], id: 200, conclusion: 'failure' }] : [...f.jobPages[0].jobs, ...Array.from({ length: 100 - f.jobPages[0].jobs.length }, (_, i) => ({ id: 1000 + i, name: 'unrelated' }))];
      return { code: 0, stdout: JSON.stringify({ total_count: 101, jobs }) };
    }
  } });
  const f = verdict.gatherProof({ main: s.dir, tip: s.tip, sh: s.sh }); assert.equal(proof(f).proven, false);
  assert.ok(s.calls.some(c => c.join(' ').includes('&page=2')));
});
for (const reason of ['HTTP 403', 'HTTP 500', 'invalid JSON']) test(`gather fails closed: ${reason}`, t => {
  const s = scratch(t, { run: (cmd) => cmd === 'gh' ? { code: reason === 'invalid JSON' ? 0 : 1, stdout: 'invalid', stderr: reason } : null });
  assert.equal(proof(verdict.gatherProof({ main: s.dir, tip: s.tip, sh: s.sh })).proven, false);
});
for (const config of ['{"ci":{"reuse":false}}', 'malformed', '{"ci":{"reuse":"true"}}', '{"ci":{"resue":false}}']) test(`revision-bound config refuses every reuse: ${config}`, t => {
  const s = scratch(t); writeFileSync(join(s.dir, '.orbit/config.json'), config); s.git('add', '.'); s.git('commit', '-qm', 'switch');
  // Even with a different working file, the judged commit supplies the switch.
  const tip = s.git('rev-parse', 'HEAD'); writeFileSync(join(s.dir, '.orbit/config.json'), '{}');
  const f = verdict.gatherProof({ main: s.dir, tip, sh: s.sh }); assert.equal(f.reuse.enabled, false); assert.equal(proof(f).proven, false);
  assert.ok(!s.calls.some(c => c[0] === 'gh'));
});
// Run 39174030707: the event payload still named the base the pull request was opened on, while GitHub's merge ref
// had already been rebuilt on a newer main. The record step runs here as the runner runs it, on a merge ref whose
// first parent is the moved main, and its record goes through the real gather and judge.
const recordStep = parse(readFileSync(new URL('../.github/workflows/test.yml', import.meta.url), 'utf8')).jobs.scope.steps.find(s => s.name === 'record tested tree');
// staleRef: the merge ref merged the head's parent, not the head the run reports and main lands.
function movedBase(t, { staleRef = false } = {}) {
  const s = scratch(t); const opened = s.tip;
  s.git('switch', '-qc', 'feature', opened); writeFileSync(join(s.dir, 'feature'), 'feature'); s.git('add', '.'); s.git('commit', '-qm', 'feature'); const earlier = s.git('rev-parse', 'HEAD');
  writeFileSync(join(s.dir, 'feature'), 'feature, revised'); s.git('add', '.'); s.git('commit', '-qm', 'revised'); const head = s.git('rev-parse', 'HEAD');
  s.git('switch', '-q', 'main'); writeFileSync(join(s.dir, 'moved'), 'main moved'); s.git('add', '.'); s.git('commit', '-qm', 'main moved'); const moved = s.git('rev-parse', 'HEAD');
  s.git('switch', '-q', '--detach', moved); s.git('merge', '-q', '--no-ff', staleRef ? earlier : head, '-m', 'merge ref'); const ref = s.git('rev-parse', 'HEAD');
  // The event payload as run 39174030707 saw it: the base the pull request was opened on, and the run's head.
  const env = { ...s.env, RUN_ID: '42', WRITER_ATTEMPT: '1', HEAD_SHA: head, BASE_SHA: opened, MERGE_SHA: ref };
  const r = spawnExited('bash', ['-eo', 'pipefail', '-c', recordStep.run], { cwd: s.dir, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); s.f.record = JSON.parse(readFileSync(join(s.dir, 'tested-tree.json'), 'utf8')); rmSync(join(s.dir, 'tested-tree.json'));
  s.git('switch', '-q', 'main'); s.git('merge', '-q', '--no-ff', head, '-m', 'land'); const tip = s.git('rev-parse', 'HEAD');
  s.f.target = { sha: tip, tree: s.git('rev-parse', 'HEAD^{tree}'), head };
  for (const o of [s.f.runs[0], s.f.runAfter, ...s.f.attempts, ...s.f.jobPages[0].jobs]) o.head_sha = head;
  return { ...s, tip, opened, moved, earlier, head, ref };
}
test('R39174030707: a merge ref rebuilt on a moved main records its own parents, and the judge verifies its tree', t => {
  const s = movedBase(t);
  assert.equal(s.f.record.tested_tree, s.f.target.tree, 'the merge ref and the landed merge share one tree');
  const p = proof(verdict.gatherProof({ main: s.dir, tip: s.tip, sh: s.sh }));
  assert.equal(p.proven, true, p.reason); assert.equal(p.via, 'tree');
  assert.equal(s.f.record.base_sha, s.moved, 'base is the merge ref\'s first parent, not the stale event base');
  assert.equal(s.f.record.head_sha, s.head);
});
test('R39174030707 failure modes: an unreproducible tree, a merge ref that did not merge the run\'s head, and a missing or ambiguous artifact still reject', t => {
  const stale = movedBase(t); stale.f.record.base_sha = stale.opened;
  assert.equal(proof(verdict.gatherProof({ main: stale.dir, tip: stale.tip, sh: stale.sh })).reason, 'merge-tree mismatch', 'a tree no recorded pair reproduces');
  const other = movedBase(t, { staleRef: true });
  assert.equal(other.f.record.head_sha, other.earlier, 'head is the merge ref\'s second parent, never copied from the event');
  assert.equal(proof(verdict.gatherProof({ main: other.dir, tip: other.tip, sh: other.sh })).reason, 'artifact schema/run/head mismatch');
  for (const [name, mutate] of [['missing', f => { f.artifacts = []; }], ['ambiguous', f => { f.artifacts.push({ ...f.artifacts[0], id: 100 }); }]]) {
    const s = movedBase(t); mutate(s.f);
    assert.equal(proof(verdict.gatherProof({ main: s.dir, tip: s.tip, sh: s.sh })).reason, 'missing, expired or ambiguous artifact', name);
  }
});
test('unsupported merge-tree uses ancestor fallback only; conflicts never use fallback', t => {
  for (const code of [129, 1]) {
    const s = scratch(t, { run(cmd, args) { if (cmd === 'git' && args.includes('merge-tree')) return { code, stdout: '', stderr: code === 129 ? 'unknown option write-tree' : 'conflict' }; } });
    assert.equal(proof(verdict.gatherProof({ main: s.dir, tip: s.tip, sh: s.sh })).proven, code === 129);
  }
});
test('proof CLI executes in a scratch git repository with temporary HOME and injected gh responses', t => {
  const s = scratch(t); const bin = join(s.dir, 'bin'); mkdirSync(bin);
  s.f.runs[0].diagnostic = 'x'.repeat(140000); // CLI must flush large raw proofs before exiting
  writeFileSync(join(s.dir, 'facts.json'), JSON.stringify(s.f));
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env node\nconst fs=require('fs'),p=require('path'),a=process.argv.slice(2),f=JSON.parse(fs.readFileSync(p.join(process.env.HOME,'facts.json')));let d; if(a[0]==='repo'){console.log('example/project');process.exit(0);}if(a[1]==='download'){fs.writeFileSync(p.join(a[a.indexOf('--dir')+1],'tested-tree.json'),JSON.stringify(f.record));process.exit(0);}const u=a[1];if(u.includes('/workflows/'))d={total_count:1,workflow_runs:f.runs};else if(u.includes('/artifacts'))d={total_count:1,artifacts:f.artifacts};else if(u.includes('/jobs'))d=f.jobPages[0];else if(/attempts\\/\\d+$/.test(u))d=f.attempts[Number(u.split('/').pop())-1];else d=f.runAfter;console.log(JSON.stringify(d));\n`, { mode: 0o755 });
  const r = spawnExited(process.execPath, [new URL('../chain/base-verdict.mjs', import.meta.url).pathname, 'proof', '--tip', s.tip, '--main', s.dir], { env: { ...s.env, PATH: `${bin}:${process.env.PATH}` }, encoding: 'utf8' }); // path-allow: git and node run the scratch repository proof with a stubbed gh
  assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).proven, true);
});

function verdictCli(t, status = 'green', diagnosticBytes = 140000) {
  const s = scratch(t), bin = join(s.dir, 'bin'); mkdirSync(bin);
  s.git('update-ref', 'refs/remotes/origin/main', s.tip);
  s.f.runs[0].diagnostic = 'x'.repeat(diagnosticBytes); // exercise the complete raw proof through a pipe
  writeFileSync(join(s.dir, 'facts.json'), JSON.stringify(s.f));
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path'), a = process.argv.slice(2);
const f = JSON.parse(fs.readFileSync(path.join(process.env.HOME, 'facts.json')));
const status = process.env.BASE_VERDICT_STATUS;
const main = { id: 50, head_sha: f.target.sha, event: 'push', status: status === 'pending' ? 'in_progress' : 'completed', conclusion: status === 'red' ? 'failure' : status === 'unknown' ? 'cancelled' : null, run_attempt: 1, updated_at: '2026-10-15T09:02:00Z' };
let data;
if (a[0] === 'repo') { console.log('example/project'); process.exit(0); }
if (a[0] === 'run' && a[1] === 'list') data = status === 'green' ? [] : [{ ...main, databaseId: 50, createdAt: '2026-10-15T09:00:00Z' }];
else if (a[1] === 'download') { fs.writeFileSync(path.join(a[a.indexOf('--dir') + 1], 'tested-tree.json'), JSON.stringify(f.record)); process.exit(0); }
else {
  const url = a[1];
  if (/runs\\/50$/.test(url)) data = main;
  else if (url.includes('/runs/50/jobs')) data = { total_count: 1, jobs: [{ name: 'test-macos', status: 'in_progress', conclusion: null }] };
  else if (url.includes('/workflows/')) data = { total_count: 1, workflow_runs: f.runs };
  else if (url.includes('/artifacts')) data = { total_count: 1, artifacts: f.artifacts };
  else if (url.includes('/jobs')) data = f.jobPages[0];
  else if (/attempts\\/\\d+$/.test(url)) data = f.attempts[Number(url.split('/').pop()) - 1];
  else if (/runs\\/42$/.test(url)) data = f.runAfter;
  else throw new Error('unexpected gh arguments: ' + a.join(' '));
}
console.log(JSON.stringify(data));
`, { mode: 0o755 });
  const realGit = spawnSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' });
  assert.equal(realGit.status, 0, realGit.stderr);
  writeFileSync(join(bin, 'git'), `#!/usr/bin/env node
const { spawnSync } = require('node:child_process'), args = process.argv.slice(2);
if (args.includes('fetch')) process.exit(0);
const r = spawnSync(process.env.BASE_VERDICT_REAL_GIT, args, { stdio: 'inherit' });
process.exit(r.status ?? 1);
`, { mode: 0o755 });
  const cli = new URL('../chain/base-verdict.mjs', import.meta.url).pathname;
  const env = { ...s.env, PATH: `${bin}:${process.env.PATH}`, CHAIN_REPO_ROOT: join(s.dir, 'unrelated'), // path-allow: git and node run the scratch repository proof with a stubbed gh
    BASE_VERDICT_REAL_GIT: realGit.stdout.trim(), BASE_VERDICT_STATUS: status, NODE_OPTIONS: '' };
  return {
    dir: s.dir, env,
    run(entry) {
      const command = entry === 'orbit' ? new URL('../bin/orbit', import.meta.url).pathname : process.execPath;
      const args = entry === 'orbit' ? ['chain', 'base-verdict'] : [cli];
      return spawnExited(command, [...args, '--base', 'main', '--json'], {
        cwd: s.dir, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, timeout: 20000,
        env,
      });
    },
  };
}

test('base-verdict child processes agree on printed status and exit through node and orbit', t => {
  for (const [status, exit] of [['green', 0], ['red', 1], ['pending', 3], ['unknown', 4]]) {
    const cli = verdictCli(t, status);
    for (const entry of ['node', 'orbit']) {
      const r = cli.run(entry);
      assert.equal(JSON.parse(r.stdout).status, status, `${entry}: ${r.stderr}`);
      assert.equal(r.status, exit, `${entry}: ${r.stderr}`);
    }
  }
});

// Run the documented consumer, keeping CLI stdout, jq's result and the shell exit separate.
// openPrs is gh's open-PR answer; tasks fills TASK_IDS, empty for a resumed start whose tasks were all dropped.
function captureStart(t, shell, { openPrs = [], tasks = ['T-FIXTURE00001'] } = {}) {
  const cli = verdictCli(t, 'green', 30000), dir = cli.dir;
  const loop = readFileSync(new URL('../chain/briefs/AGENT.md', import.meta.url), 'utf8')
    .split('## 2. The unit loop')[1].split('## 3. Ending a unit')[0];
  const recipe = loop.match(/```bash\n([\s\S]*?)\n```/)[1];
  const jq = spawnSync('/bin/sh', ['-c', 'command -v jq'], { encoding: 'utf8' });
  assert.equal(jq.status, 0, jq.stderr);
  const prelude = `
printf 'bash=%s zsh=%s\\n' "\${BASH_VERSION:-}" "\${ZSH_VERSION:-}" > "$START_IDENTITY"
orbit() {
  local orbit_rc=0
  case "$*" in
    'chain base-verdict --base main --json')
      "$START_ORBIT" "$@" || orbit_rc=$?
      ;;
    'chain run boundary fixture-run --unit 1') printf '%s\\n' '{"action":"go","directives":[]}' ;;
    'config get backlog.operator') printf '%s\\n' operator ;;
    'chain run log fixture-run '*) printf '%s\\n' "$5" ;;
    *) return 99 ;;
  esac
  printf 'orbit %s rc=%s\\n' "$*" "$orbit_rc" >> "$START_TRACE"
  return "$orbit_rc"
}
jq() {
  local jq_rc=0
  "$START_JQ" "$@" || jq_rc=$?
  printf 'jq %s rc=%s\\n' "$*" "$jq_rc" >> "$START_TRACE"
  return "$jq_rc"
}
gh() {
  [ "$*" = 'pr list --state open --json number,headRefName' ] || return 99
  printf '%s\\n' "$START_OPEN_PRS"
  printf 'gh pr list rc=0\\n' >> "$START_TRACE"
}
git() {
  case "$*" in
    'fetch origin main') ;;
    'worktree add '*) mkdir -p "$3"; printf '%s' '{}' > "$3/package-lock.json" ;;
    *) return 99 ;;
  esac
  printf 'git %s rc=0\\n' "$1" >> "$START_TRACE"
}
npm() { [ "$*" = ci ] || return 99; printf 'npm ci rc=0\\n' >> "$START_TRACE"; }
backlog() {
  case "$1" in
    list) printf '%s\\n' '{"ok":true,"data":[]}' ;;
    show) printf '%s\\n' '{"ok":true,"data":{"status":"TODO","owner":"agent","depends_on":[]}}' ;;
    ready) printf '%s\\n' '{"ok":true,"data":{"ready":true}}' ;;
    *) return 99 ;;
  esac
  printf 'backlog %s rc=0\\n' "$1" >> "$START_TRACE"
}
RUN=fixture-run
n=1
BASE=main
PLAN_UNIT=fixture-unit
MAIN_CHECKOUT="$START_MAIN"
WORKTREE="$START_MAIN/new-worktree"
BRANCH=fixture-branch
RUN_BRANCH_GLOB='fixture-branch-*'
TASK_IDS=(${tasks.join(' ')})
BACKLOG=(backlog)
`;
  // Do not put the recipe in a conditional/function: that would disable its errexit semantics.
  const instrumented = recipe.replace('printf \'%s\\n\' "$verdict"',
    'printf \'base_rc=%s\\n\' "$base_rc" >> "$START_TRACE"\nprintf \'%s\\n\' "$verdict" > "$START_RAW"\nprintf \'%s\\n\' "$verdict"');
  const r = spawnExited(shell, ['-c', prelude + instrumented], {
    cwd: dir, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, timeout: 30000,
    env: { ...cli.env, START_MAIN: dir, START_ORBIT: new URL('../bin/orbit', import.meta.url).pathname,
      START_JQ: jq.stdout.trim(), START_RAW: join(dir, 'raw.json'), START_OPEN_PRS: JSON.stringify(openPrs),
      START_TRACE: join(dir, 'trace'), START_IDENTITY: join(dir, 'identity') },
  });
  return { ...r, raw: readFileSync(join(dir, 'raw.json'), 'utf8'),
    trace: readFileSync(join(dir, 'trace'), 'utf8'), identity: readFileSync(join(dir, 'identity'), 'utf8') };
}

// T-MVIBO5UDCNG2: before the brief's base_status rename, zsh stopped here on `read-only variable: status`
// after a complete green verdict with base_rc=0 and jq 0, which a unit start read as green with a nonzero exit.
for (const shell of ['bash', 'zsh']) test(`T-MVIBO5UDCNG2: the one-shell start reaches unit-start under ${shell} after a 30 KB green verdict`, t => {
  const r = captureStart(t, shell);
  assert.match(r.identity, shell === 'bash' ? /bash=\d/ : /zsh=\d/);
  assert.ok(Buffer.byteLength(r.raw) >= 30000, 'at least the reported payload size');
  assert.equal(JSON.parse(r.raw).status, 'green');
  assert.match(r.trace, /base_rc=0\n/);
  assert.match(r.trace, /jq -er \.status rc=0\n/);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.match(r.stdout, /\nunit-start\n/);
  for (const command of ['gh pr list', 'git fetch', 'git worktree', 'npm ci', 'backlog list', 'backlog show', 'backlog ready'])
    assert.ok(r.trace.includes(`${command} rc=0\n`), command);
  t.diagnostic(JSON.stringify({ identity: r.identity.trim(), shell_exit: r.status,
    raw_stdout_bytes: Buffer.byteLength(r.raw), raw_stderr: r.stderr, exits: r.trace.trim().split('\n') }));
});

// T-MVT2UE4S0JYF: zsh matched an unquoted case pattern literally, so with the run's own PR open it went on to
// git fetch and a new worktree; Bash before 4.4 called the empty TASK_IDS of an all-dropped start unbound under set -u.
const unitStart = trace => JSON.parse(trace.match(/^orbit chain run log fixture-run unit-start --json (.*) rc=0$/m)?.[1] ?? 'null');
const bash32 = spawnSync('/bin/bash', ['-c', 'printf %s "${BASH_VERSINFO[0]}.${BASH_VERSINFO[1]}"'], { encoding: 'utf8' }).stdout === '3.2';
for (const shell of ['bash', 'zsh']) test(`T-MVT2UE4S0JYF: the one-shell start pauses on a run's open PR under ${shell}`, t => {
  const r = captureStart(t, shell, { openPrs: [{ number: 7, headRefName: 'fixture-branch-1' }] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.match(r.trace, /^gh pr list rc=0$/m);
  for (const command of ['git fetch', 'git worktree', 'npm ci', 'backlog list'])
    assert.ok(!r.trace.includes(`${command} rc=`), `${command} after the open PR\n${r.trace}`);
  assert.equal(unitStart(r.trace), null);
});

for (const shell of ['bash', 'zsh']) test(`T-MVT2UE4S0JYF: an open PR on another branch still reaches unit-start under ${shell}`, t => {
  const r = captureStart(t, shell, { openPrs: [{ number: 8, headRefName: 'other-branch-1' }, { number: 9, headRefName: 'feat/fixture-branch-1' }] });
  assert.equal(r.status, 0, r.stderr);
  for (const command of ['gh pr list', 'git fetch', 'git worktree', 'backlog show']) assert.ok(r.trace.includes(`${command} rc=0\n`), command);
  assert.deepEqual(unitStart(r.trace).tasks, ['T-FIXTURE00001']);
});

for (const shell of ['bash', '/bin/bash', 'zsh']) test(`T-MVT2UE4S0JYF: an empty TASK_IDS reaches unit-start under ${shell}`,
  { skip: shell === '/bin/bash' && !bash32 ? '/bin/bash is not Bash 3.2 here' : false }, t => {
    const r = captureStart(t, shell, { tasks: [] });
    if (shell === '/bin/bash') assert.match(r.identity, /^bash=3\.2\./);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.ok(r.trace.includes('orbit chain run log fixture-run backlog-refreshed --json '), r.trace);
    assert.ok(!r.trace.includes('backlog show rc='), 'no task to show');
    assert.deepEqual(unitStart(r.trace), { unit: 1, plan_unit: 'fixture-unit', tasks: [] });
  });

test('T-MVIBO5UDCNG2: the one-shell start names its shell, Bash or zsh, and keeps the green/zero gate', () => {
  const loop = readFileSync(new URL('../chain/briefs/AGENT.md', import.meta.url), 'utf8')
    .split('## 2. The unit loop')[1].split('## 3. Ending a unit')[0];
  const prose = loop.split('```bash')[0].replace(/\s+/g, ' ');
  assert.match(prose, /Run it in your tool shell, Bash or zsh,/, 'the brief names the start shell');
  assert.match(prose, /no zsh read-only parameter such as `status`/, 'the brief says why zsh needs care');
  const recipe = loop.match(/```bash\n([\s\S]*?)\n```/)[1];
  assert.match(recipe, /^ {2}green\) test "\$base_rc" -eq 0 ;;$/m, 'green still needs exit 0');
});

// BF-MVFEMGJCLAEA: what the scope step carries to ci-ok is the proof without its raw facts.
test('transport carries the compact proof, falls back when even that is too large, and never passes an unreadable one', () => {
  const cli = new URL('../chain/base-verdict.mjs', import.meta.url).pathname;
  const transport = (input) => { const r = spawnExited(process.execPath, [cli, 'transport'], { input, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const valid = { ...verdict.judgeProof(proofFacts()), raw: { runs: [{ diagnostic: 'x'.repeat(140000) }] } };
  assert.equal(valid.proven, true, valid.reason);
  const carried = transport(JSON.stringify(valid));
  assert.equal(carried.proven, true); assert.equal(carried.raw, undefined); assert.equal(carried.raw_facts, 'printed in the scope job log');
  assert.equal(carried.reason, valid.reason); assert.deepEqual(carried.executions, valid.executions);
  assert.ok(Buffer.byteLength(JSON.stringify(carried)) < 110000);
  assert.deepEqual(transport(JSON.stringify({ ...valid, reason: 'y'.repeat(120000) })), { proven: false, reason: 'proof exceeds transport limit', fallback: 'matrix' });
  for (const bad of ['', '{"proven":tru', 'null']) assert.deepEqual(transport(bad), { proven: false, reason: 'unreadable proof', fallback: 'matrix' }, JSON.stringify(bad));
});

test('gather reader sees active fallback jobs and keeps newest-run precedence; adapter and CLI agree', async t => {
  for (const status of ['in_progress', 'completed']) {
    const s = scratch(t, { mainRuns: [{ databaseId: 50, workflowName: 'test', status, conclusion: status === 'completed' ? 'failure' : null, createdAt: '2026-10-15T09:00:00Z', event: 'push' }], mainJobs: [{ name: 'test-macos', status: 'in_progress', conclusion: null }] });
    s.git('update-ref', 'refs/remotes/origin/main', s.tip);
    const opts = { main: s.dir, sh: s.sh, fetch: false, now: '2026-10-15T09:10:00Z' };
    const f = verdict.gather(opts); assert.equal(f.error, undefined);
    const expected = status === 'completed' ? 'red' : 'pending';
    assert.equal(verdict.judge(f).status, expected);
    assert.equal((await verdict.baseCiStatus(opts)).status, expected);
    const c = verdict.cli(['--main', s.dir, '--no-fetch', '--json'], { sh: s.sh, now: opts.now });
    assert.equal(c.exit, expected === 'red' ? 1 : 3); assert.equal(JSON.parse(c.out).status, expected);
  }
});
for (const failure of [null, 'lint', 'scan']) test(`backlog validation executes pinned tip's lint AND scan: ${failure ?? 'success'}`, t => {
  const s = scratch(t); const source = s.tip;
  mkdirSync(join(s.dir, 'backlog')); writeFileSync(join(s.dir, 'backlog', failure ? `${failure}-fail` : 'task'), 'task');
  s.git('add', '.'); s.git('commit', '-qm', 'backlog only'); const tip = s.git('rev-parse', 'HEAD');
  // Dirty checkout says the opposite. Only the pinned checkout may decide.
  if (failure) rmSync(join(s.dir, 'backlog', `${failure}-fail`)); else writeFileSync(join(s.dir, 'backlog/scan-fail'), 'dirty');
  const f = verdict.gatherProof({ main: s.dir, source, tip, sh: s.sh, allowBacklog: true });
  const p = proof(f); assert.equal(p.proven, !failure, p.reason);
  if (failure) assert.equal(p.status, 'red'); else assert.equal(p.via, 'tree-backlog');
  const checks = s.calls.filter(c => c[0] === process.execPath);
  assert.ok(checks.some(c => c.includes('ops/backlog_cli.mjs'))); assert.ok(checks.some(c => c.includes('tests/scan.test.mjs')));
});
// T-MVNITPU5EFKZ: validateTip links the main checkout's node_modules into its clone of the pinned tip. The fixture
// carries this repository's own .gitignore and static-safety's own discovery, so an untracked node_modules link
// reaches readFileSync exactly as it did on a machine (EISDIR), while CI, with no link, stayed green.
const realDiscovery = readFileSync(new URL('./static-safety.test.mjs', import.meta.url), 'utf8').match(/function discoverSources\(root\) \{[\s\S]*?\n\}\n/)[0];
function linkedTip(t, { unsafe = false, gitignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8') } = {}) {
  const s = scratch(t, { files: { '.gitignore': gitignore,
    'tests/static-safety.test.mjs': `import {test} from 'node:test'; import assert from 'node:assert/strict'; import {execFileSync} from 'node:child_process';
      import {readFileSync} from 'node:fs'; import {join} from 'node:path';\n${realDiscovery}
      test('static-safety discovery', () => { const marker = 'UNSAFE' + '-MARKER';
        assert.deepEqual(discoverSources(process.cwd()).filter(([, text]) => text.includes(marker)).map(([file]) => file), []); });` } });
  const source = s.tip;
  mkdirSync(join(s.dir, 'backlog')); writeFileSync(join(s.dir, 'backlog/task.md'), unsafe ? 'UNSAFE-MARKER\n' : 'task\n');
  s.git('add', '.'); s.git('commit', '-qm', 'backlog only'); const tip = s.git('rev-parse', 'HEAD');
  mkdirSync(join(s.dir, 'node_modules/dep'), { recursive: true }); writeFileSync(join(s.dir, 'node_modules/dep/index.js'), '');
  const scans = [];
  const sh = (cmd, args, opts) => { const r = s.sh(cmd, args, opts); if (args.includes('tests/scan.test.mjs')) scans.push(r.stdout + r.stderr); return r; };
  const f = verdict.gatherProof({ main: s.dir, source, tip, sh, allowBacklog: true });
  assert.ok(s.calls.some(c => c[0] === process.execPath && c.includes('tests/static-safety.test.mjs')), 'static-safety runs on the pinned tip');
  return { s, f, scans };
}
test('pinned-tip validation ignores its own node_modules link', t => {
  const { f, scans } = linkedTip(t);
  assert.deepEqual({ lint: f.tipValidation?.lint, scan: f.tipValidation?.scan }, { lint: 'success', scan: 'success' }, scans.join('\n'));
  assert.equal(proof(f).via, 'tree-backlog');
  // The .gitignore pattern itself must match a link, so a tip judged by an older base-verdict validates too.
  const dir = mkdtempSync(join(tmpdir(), 'orbit-ignore-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  spawnSync('git', ['init', '-q', dir]); hermeticGit(dir); mkdirSync(join(dir, 'real'));
  cpSync(new URL('../.gitignore', import.meta.url), join(dir, '.gitignore')); symlinkSync(join(dir, 'real'), join(dir, 'node_modules'), 'dir');
  const listed = spawnExited('git', ['ls-files', '--others', '--exclude-standard'], { cwd: dir, encoding: 'utf8' });
  assert.equal(listed.status, 0, listed.stderr); assert.equal(listed.stdout, '.gitignore\n', 'a node_modules link is ignored');
  // A tip whose own .gitignore names only the directory (an older tip, another project) still validates.
  const older = linkedTip(t, { gitignore: 'node_modules/\n' });
  assert.equal(older.f.tipValidation?.scan, 'success', older.scans.join('\n'));
});
test('pinned-tip validation with a node_modules link still reads a real integrity failure as red', t => {
  const { f, scans } = linkedTip(t, { unsafe: true });
  assert.equal(f.tipValidation?.lint, 'success');
  assert.equal(f.tipValidation?.scan, 'failure', scans.join('\n'));
  assert.doesNotMatch(scans.join('\n'), /EISDIR/, 'the failure is the integrity check, not the link');
  const p = proof(f); assert.equal(p.proven, false); assert.equal(p.status, 'red');
});
// The task id lives in the doc alone, never in the suite source searched by suiteNamedTasks.
for (const change of ['delete', 'duplicate', 're-id']) test(`doc-only task references reject pinned backlog ${change}`, t => {
  const id = `BF-${'Z8'.repeat(6)}`, file = `backlog/${id.toLowerCase()}.md`;
  const reader = `import {test} from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync,existsSync} from 'node:fs';
    test('doc task integrity',()=>{ const id=readFileSync('docs/tasks.md','utf8').trim();
      const paths=['backlog/','backlog/archive/'].map(d=>d+id.toLowerCase()+'.md').filter(p=>existsSync(p));
      assert.equal(paths.length,1); assert.equal(readFileSync(paths[0],'utf8').trim(),'id: '+id); });`;
  const s = scratch(t, { files: { 'docs/tasks.md': id, [file]: `id: ${id}`,
    'tests/program-spec.test.mjs': reader, 'tests/program-pm-practice.test.mjs': reader } });
  assert.deepEqual(verdict.suiteNamedTasks(s.dir, [file], { sh: s.sh }), []);
  const source = s.tip;
  if (change === 'delete') rmSync(join(s.dir, file));
  if (change === 'duplicate') { mkdirSync(join(s.dir, 'backlog/archive')); writeFileSync(join(s.dir, 'backlog/archive', file.split('/')[1]), `id: ${id}`); }
  if (change === 're-id') writeFileSync(join(s.dir, file), 'id: wrong');
  s.git('add', '.'); s.git('commit', '-qm', 'backlog only'); const tip = s.git('rev-parse', 'HEAD');
  s.git('restore', '--source', source, '--worktree', '--', 'backlog'); // caller dirt repairs the task; pinned validation must still fail
  const f = verdict.gatherProof({ main: s.dir, source, tip, sh: s.sh, allowBacklog: true });
  const p = proof(f);
  assert.equal(p.proven, false, p.reason); assert.equal(p.status, 'red', p.reason);
  for (const name of ['tests/program-spec.test.mjs', 'tests/program-pm-practice.test.mjs'])
    assert.ok(s.calls.some(c => c[0] === process.execPath && c.includes(name)), `${name} validates the pinned tip`);
});
test('gathered main matrix and merge-group success can be green with reuse disabled', t => {
  for (const event of ['push', 'merge_group']) {
    const s = scratch(t, { mainRuns: [{ databaseId: 50, status: 'completed', conclusion: 'success', event, createdAt: '2026-10-15T09:00:00Z' }], mainJobs: ['ci-ok', ...required].map(name => ({ name, status: 'completed', conclusion: 'success' })) });
    writeFileSync(join(s.dir, '.orbit/config.json'), '{"ci":{"reuse":false}}'); s.git('add', '.'); s.git('commit', '-qm', 'disable'); s.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    const f = verdict.gather({ main: s.dir, sh: s.sh, fetch: false });
    assert.equal(verdict.judge(f).status, 'green'); assert.equal(verdict.judge(f).via, 'run');
  }
});
test('collector changed reread, truncated pages, missing objects and artifact download refusal all reject', t => {
  for (const mode of ['changed', 'truncated', 'object', 'download']) {
    const s = scratch(t, { run(cmd, args, opts, f) {
      if (cmd === 'gh' && args[1]?.includes('/jobs?') && mode === 'truncated') return { code: 0, stdout: '{"total_count":5,"jobs":[]}' };
      if (cmd === 'gh' && args[1] === 'download' && mode === 'download') return { code: 1, stdout: '', stderr: 'permission denied' };
      if (cmd === 'git' && args.includes('merge-tree') && mode === 'object') return { code: 128, stdout: '', stderr: 'missing object' };
    } });
    if (mode === 'changed') s.f.runAfter.run_attempt = 3;
    assert.equal(proof(verdict.gatherProof({ main: s.dir, tip: s.tip, sh: s.sh })).proven, false, mode);
  }
});

test('main rerun between status and job reads cannot be green, even with carried successes and reuse off', t => {
  const s = scratch(t, { mainRuns: [{ databaseId: 50, status: 'completed', conclusion: 'success', event: 'push', createdAt: '2026-10-15T09:00:00Z' }], mainJobs: [...required.map(name => ({ name, status: 'completed', conclusion: 'success' })), { name: 'ci-ok', status: 'queued', conclusion: null }], run(cmd, args, opts, f) {
    if (cmd === 'gh' && args[0] === 'api' && /runs\/50$/.test(args[1])) return { code: 0, stdout: JSON.stringify({ id: 50, head_sha: f.target.sha, event: 'push', status: 'in_progress', conclusion: null, run_attempt: 2, updated_at: '2026-10-15T09:02:00Z' }) };
  } });
  s.git('update-ref', 'refs/remotes/origin/main', s.tip);
  const v = verdict.judge(verdict.gather({ main: s.dir, sh: s.sh, fetch: false }));
  assert.notEqual(v.status, 'green', JSON.stringify(v));
});

test('a distinct newer PR run appearing during collection rejects the old unchanged run', t => {
  let reads = 0;
  const s = scratch(t, { run(cmd, args, opts, f) {
    if (cmd === 'gh' && args[1]?.includes('/workflows/test.yml/runs') && ++reads > 1) return { code: 0, stdout: JSON.stringify({ total_count: 2, workflow_runs: [...f.runs, { ...f.runs[0], id: 43, status: 'in_progress', created_at: '2026-10-15T09:00:00Z' }] }) };
  } });
  assert.equal(proof(verdict.gatherProof({ main: s.dir, tip: s.tip, sh: s.sh })).proven, false);
});
test('the reader uses the configured integration branch when --base is omitted', t => {
  const other = scratch(t);
  writeFileSync(join(other.dir, '.orbit/config.json'), JSON.stringify({ orbit: 1, name: 'other', branches: { base: 'other-base', protected: ['other-base'] } }));
  const inheritedRoot = process.env.CHAIN_REPO_ROOT;
  t.after(() => { if (inheritedRoot === undefined) delete process.env.CHAIN_REPO_ROOT; else process.env.CHAIN_REPO_ROOT = inheritedRoot; });
  process.env.CHAIN_REPO_ROOT = other.dir;
  const s = scratch(t); writeFileSync(join(s.dir, '.orbit/config.json'), JSON.stringify({ orbit: 1, name: 'fixture', branches: { base: 'trunk', protected: ['trunk'] } }));
  s.git('update-ref', 'refs/remotes/origin/trunk', s.tip);
  const f = verdict.gather({ main: s.dir, sh: s.sh, fetch: false }); assert.equal(f.base, 'trunk'); assert.equal(f.chain[0].sha, s.tip);
});

test('base-verdict CLI reads its working repository config and falls back to main when it is unreadable', t => {
  const s = scratch(t), other = scratch(t), config = join(s.dir, '.orbit/config.json');
  const adopted = { orbit: 1, name: 'fixture', branches: { base: 'trunk', protected: ['trunk'] }, ci: { reuse: false } };
  writeFileSync(config, JSON.stringify(adopted));
  writeFileSync(join(other.dir, '.orbit/config.json'), JSON.stringify({ ...adopted, branches: { base: 'other-base', protected: ['other-base'] } }));
  s.git('add', '.'); s.git('commit', '-qm', 'configured base');
  const tip = s.git('rev-parse', 'HEAD');
  for (const base of ['trunk', 'main']) s.git('update-ref', `refs/remotes/origin/${base}`, tip);
  const bin = join(s.dir, 'bin'); mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), '#!/usr/bin/env node\nconsole.log("[]");\n', { mode: 0o755 });
  const cli = new URL('../chain/base-verdict.mjs', import.meta.url).pathname;
  const read = (base, ...args) => {
    const r = spawnExited(process.execPath, [cli, '--no-fetch', '--json', ...args], {
      cwd: join(s.dir, 'tests'), env: { ...s.env, CHAIN_REPO_ROOT: other.dir, PATH: `${bin}:${process.env.PATH}` }, encoding: 'utf8', // path-allow: git and node run the scratch repository proof with a stubbed gh
    });
    assert.equal(r.status, 4, r.stderr); // no CI evidence is supplied by the fixture
    const result = JSON.parse(r.stdout);
    assert.equal(result.base, base); assert.equal(result.status, 'unknown'); assert.equal(result.sha, tip);
  };
  read('trunk');
  read('main', '--base', 'main');
  writeFileSync(config, '{'); read('main');
  rmSync(config); read('main');
});
