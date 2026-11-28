// Exact-SHA reuse: a green run on the very commit a push delivers proves it, ahead of the tested-tree path. The judge is
// run over hand-built facts in the API's shape; gatherProof and the workflow's own step scripts run against a scratch
// repository with gh stubbed at the process boundary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { gather, gatherProof, judge, judgeProof } from '../chain/base-verdict.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { proofFacts, required } from './helpers/proof-fixture.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const wf = parse(readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8'));
const TIP = 'e'.repeat(40), TREE = 'b'.repeat(40);
const LANDING_JOBS = [...required.slice(0, 3), 'test-macos-subset'];

function landingRun(sha = TIP, over = {}, names = LANDING_JOBS) {
  const run = { id: 70, event: 'push', path: '.github/workflows/test.yml', head_sha: sha, status: 'completed', conclusion: 'success',
    run_attempt: 1, created_at: '2026-11-06T08:00:00Z', updated_at: '2026-11-06T08:20:00Z', ...over };
  const jobs = ['scope', 'ci-ok', ...names].map((name, i) => ({ id: i + 1, name, run_id: run.id, head_sha: sha, status: 'completed', conclusion: 'success',
    started_at: '2026-11-06T08:01:00Z', completed_at: '2026-11-06T08:10:00Z' }));
  return { run, attempts: [{ id: run.id, head_sha: sha, run_attempt: 1, run_started_at: '2026-11-06T08:00:30Z', updated_at: run.updated_at }],
    jobPages: [{ total_count: jobs.length, jobs }], runAfter: structuredClone(run) };
}
const job = (c, name) => c.jobPages[0].jobs.find(j => j.name === name);
const exactFacts = (...candidates) => ({ reuse: { enabled: true, state: 'enabled' }, target: { sha: TIP, tree: TREE }, exact: { candidates }, error: 'missing second parent' });

test('a green push run on the exact commit proves it, with no second parent and no tree to rebuild', () => {
  const p = judgeProof(exactFacts(landingRun()));
  assert.equal(p.proven, true, p.reason);
  assert.equal(p.via, 'sha');
  assert.equal(p.run, 70);
  assert.deepEqual(p.executions.map(e => e.name), LANDING_JOBS);
  assert.match(p.reason, /run 70 on this exact commit/);
  assert.equal(judgeProof(exactFacts(landingRun(TIP, { event: 'merge_group' }))).via, 'sha', 'a merge group tested its own commit too');
  assert.equal(judgeProof(exactFacts(landingRun(TIP, {}, required))).via, 'sha', 'an older tip still on test-macos');
});

test('exact-SHA proof comes before a tree proof that would also pass', () => {
  const f = proofFacts();
  assert.equal(judgeProof(f).via, 'tree');
  f.exact = { candidates: [landingRun(f.target.sha)] };
  const p = judgeProof(f);
  assert.equal(p.via, 'sha');
  assert.equal(p.run, 70);
});

test('with no exact proof the tree path decides, even when reading the commit\'s runs failed', () => {
  const f = proofFacts();
  f.exact = { candidates: [], error: 'HTTP 502' };
  assert.equal(judgeProof(f).via, 'tree');
  const c = landingRun(f.target.sha); job(c, required[0]).conclusion = 'skipped';
  f.exact = { candidates: [c] };
  assert.equal(judgeProof(f).via, 'tree', 'a run that proved nothing does not stop the tree path');
});

const refused = {
  'a pull request run, whose head_sha is not the tree it tested': c => { c.run.event = c.runAfter.event = 'pull_request'; },
  'a scheduled run': c => { c.run.event = c.runAfter.event = 'schedule'; },
  'a run on another commit': c => { c.run.head_sha = c.runAfter.head_sha = 'f'.repeat(40); },
  'another workflow': c => { c.run.path = c.runAfter.path = '.github/workflows/other.yml'; },
  'a run that did not succeed': c => { c.run.conclusion = c.runAfter.conclusion = 'failure'; },
  'a run still going': c => { c.run.status = c.runAfter.status = 'in_progress'; c.run.conclusion = c.runAfter.conclusion = null; },
  'a run that was itself proven: shards skipped': c => { for (const n of LANDING_JOBS) job(c, n).conclusion = 'skipped'; },
  'a missing shard': c => { c.jobPages[0].jobs = c.jobPages[0].jobs.filter(j => j.name !== required[2]); },
  'no macOS job': c => { c.jobPages[0].jobs = c.jobPages[0].jobs.filter(j => j.name !== 'test-macos-subset'); },
  'a skipped Darwin subset': c => { job(c, 'test-macos-subset').conclusion = 'skipped'; },
  'a failed shard': c => { job(c, required[1]).conclusion = 'failure'; },
  'a job from another run': c => { job(c, required[0]).run_id = 71; },
  'an attempt of another run': c => { c.attempts[0].id = 71; },
  'fewer attempts than the run has': c => { c.run.run_attempt = c.runAfter.run_attempt = 2; },
  'a run rerun while it was read': c => { c.runAfter.run_attempt = 2; },
  'no final read': c => { delete c.runAfter; },
};
for (const [name, mutate] of Object.entries(refused)) test(`exact-SHA proof refuses ${name}`, () => {
  const c = landingRun(); mutate(c);
  const p = judgeProof(exactFacts(c));
  assert.equal(p.proven, false);
  assert.equal(p.fallback, 'matrix');
});

test('the switch turns exact-SHA reuse off too, and a target without a tree proves nothing', () => {
  for (const reuse of [{ enabled: false, state: 'disabled' }, { enabled: false, state: 'malformed' }, undefined]) {
    assert.equal(judgeProof({ ...exactFacts(landingRun()), reuse }).proven, false, JSON.stringify(reuse));
  }
  assert.equal(judgeProof({ ...exactFacts(landingRun()), target: { sha: TIP } }).proven, false);
});

test('a later candidate proves the commit when the newest proves nothing', () => {
  const proven = landingRun(TIP, { id: 80, created_at: '2026-11-06T09:00:00Z' }); for (const n of LANDING_JOBS) job(proven, n).conclusion = 'skipped';
  const p = judgeProof(exactFacts(proven, landingRun()));
  assert.equal(p.run, 70);
});

/** A scratch repository whose HEAD is a commit with one parent, the fast-forward a lander pushes, and a gh stub. */
function scratch(t, { reuse = true, workflow = null } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-reuse-sha-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(), HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.gitconfig') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = CI Test\n\temail = ci@example.invalid\n[commit]\n\tgpgsign = false\n');
  const repo = join(dir, 'repo'); mkdirSync(join(repo, '.orbit'), { recursive: true });
  const git = (...a) => { const r = spawnExited('git', ['-C', repo, ...a], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main'); hermeticGit(repo);
  writeFileSync(join(repo, '.orbit/config.json'), JSON.stringify({ ci: { reuse } }));
  // No workflow in the commit means no placement flag, so a macOS job stays required; a workflow text sets the placement.
  if (workflow !== null) { mkdirSync(join(repo, '.github/workflows'), { recursive: true }); writeFileSync(join(repo, '.github/workflows/test.yml'), workflow); }
  git('add', '-A'); git('commit', '-q', '-m', 'base');
  writeFileSync(join(repo, 'code.mjs'), 'export {};\n');
  git('add', '-A'); git('commit', '-q', '-m', 'landed');
  return { dir, env, repo, git, sha: git('rev-parse', 'HEAD'), before: git('rev-parse', 'HEAD^') };
}

/** Answers gh the way the API does, for one list of runs on the commit, and refuses anything it was not asked to expect. */
function ghStub(s, candidates, { listFails = false } = {}) {
  const calls = [];
  const sh = (cmd, args, opts = {}) => {
    if (cmd === 'git') { const r = spawnExited(cmd, args, { ...opts, env: s.env, encoding: 'utf8' }); return { code: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' }; }
    const out = data => ({ code: 0, stdout: JSON.stringify(data), stderr: '' });
    if (args[0] === 'repo') return { code: 0, stdout: 'example/project\n', stderr: '' };
    const url = args[1]; calls.push(url);
    if (url.includes('/workflows/test.yml/runs')) {
      if (listFails || !url.includes(`head_sha=${s.sha}`) || !url.includes('status=success')) return { code: 1, stdout: '', stderr: 'HTTP 502' };
      return out({ total_count: candidates.length, workflow_runs: candidates.map(c => c.run) });
    }
    const c = candidates.find(x => url.includes(`/runs/${x.run.id}`));
    if (!c) return { code: 1, stdout: '', stderr: `unexpected ${url}` };
    if (url.includes('/jobs')) return out(c.jobPages[0]);
    if (url.includes('/attempts/')) return out(c.attempts[Number(url.split('/').pop()) - 1]);
    return out(c.runAfter);
  };
  return { sh, calls };
}

test('gatherProof looks the commit up by head_sha, reads the runs that tested it, and needs no second parent', t => {
  const s = scratch(t);
  const pr = landingRun(s.sha, { id: 60, event: 'pull_request' });
  const { sh, calls } = ghStub(s, [pr, landingRun(s.sha)]);
  const p = judgeProof(gatherProof({ main: s.repo, tip: s.sha, sh }));
  assert.equal(p.proven, true, p.reason);
  assert.equal(p.via, 'sha');
  assert.equal(p.run, 70);
  assert.ok(!calls.some(u => u.includes('/runs/60')), 'a pull request run is not even read');
  assert.ok(!calls.some(u => u.includes('/artifacts')), 'an exact proof needs no tested-tree artifact');
});

test('gatherProof on a fast-forward no run proves falls back to the matrix and says why', t => {
  const s = scratch(t);
  const { sh } = ghStub(s, []);
  const none = judgeProof(gatherProof({ main: s.repo, tip: s.sha, sh }));
  assert.equal(none.proven, false);
  assert.match(none.reason, /no second parent/);
  const failed = judgeProof(gatherProof({ main: s.repo, tip: s.sha, sh: ghStub(s, [], { listFails: true }).sh }));
  assert.equal(failed.proven, false, 'an API failure never proves');
  assert.equal(failed.fallback, 'matrix');
});

test('scope\'s gather reads no exact evidence for an ancestor: a tip that moved after it is not that commit', t => {
  const s = scratch(t);
  const { sh, calls } = ghStub(s, [landingRun(s.sha)]);
  const f = gatherProof({ main: s.repo, tip: s.sha, source: s.before, sh });
  assert.equal(f.exact, undefined);
  assert.equal(f.ancestor, undefined);
  assert.equal(judgeProof(f).proven, false);
  assert.ok(!calls.some(u => u.includes('status=success')));
});

test('the reader is green on an exact proof while main\'s own proven run lists no shards', t => {
  const s = scratch(t);
  const own = { id: 90, head_sha: s.sha, event: 'push', status: 'completed', conclusion: 'success', run_attempt: 1, updated_at: '2026-11-06T09:02:00Z' };
  const ciOk = { name: 'ci-ok', status: 'completed', conclusion: 'success', steps: [{ name: 'require the selected CI path to succeed', conclusion: 'success' }, { name: 'reuse-verified', conclusion: 'success' }] };
  const ownJobs = [{ name: 'scope', status: 'completed', conclusion: 'success' }, ciOk, ...LANDING_JOBS.map(name => ({ name, status: 'completed', conclusion: 'skipped' }))];
  const stub = ghStub(s, [landingRun(s.sha)]);
  const sh = (cmd, args, opts) => {
    if (cmd === 'gh' && args[0] === 'run') return { code: 0, stdout: JSON.stringify([{ databaseId: 90, workflowName: 'test', status: 'completed', conclusion: 'success', createdAt: '2026-11-06T09:00:00Z', event: 'push' }]), stderr: '' };
    if (cmd === 'gh' && args[1]?.endsWith('/runs/90')) return { code: 0, stdout: JSON.stringify(own), stderr: '' };
    if (cmd === 'gh' && args[1]?.includes('/runs/90/jobs')) return { code: 0, stdout: JSON.stringify({ total_count: ownJobs.length, jobs: ownJobs }), stderr: '' };
    return stub.sh(cmd, args, opts);
  };
  s.git('update-ref', 'refs/remotes/origin/main', s.sha);
  const facts = gather({ main: s.repo, base: 'main', sh, fetch: false, now: '2026-11-06T09:05:00Z' });
  assert.ok(facts.chain[0].runs[0].jobs.includes('reuse-verified'), 'ci-ok\'s step reads as the marker');
  const v = judge(facts);
  assert.equal(v.status, 'green', v.detail);
  assert.equal(v.via, 'sha');
  assert.equal(v.run, 70);
  // The proof gone (its run aged out, say), the marker on main's own run still stands; a marker step that did not pass does not.
  delete facts.chain[0].proof;
  assert.equal(judge(facts).status, 'green');
  ciOk.steps[1].conclusion = 'skipped';
  const unmarked = gather({ main: s.repo, base: 'main', sh, fetch: false, now: '2026-11-06T09:05:00Z' });
  delete unmarked.chain[0].proof;
  assert.equal(judge(unmarked).status, 'unknown');
});

/** The workflow's own scope step, on the fast-forward's checkout, with gh answering from `candidates(sha)`. */
function runScope(t, { candidates = () => [], reuse = true, event = 'push' } = {}) {
  const s = scratch(t, { reuse });
  mkdirSync(join(s.repo, 'plugin/lib'), { recursive: true }); mkdirSync(join(s.repo, 'chain'));
  // Beside the commit under test, not part of it: the step's module, as its checkout would hold it.
  cpSync(join(ROOT, 'chain/base-verdict.mjs'), join(s.repo, 'chain/base-verdict.mjs'));
  cpSync(join(ROOT, 'plugin/lib'), join(s.repo, 'plugin/lib'), { recursive: true });
  const bin = join(s.dir, 'bin'); mkdirSync(bin);
  writeFileSync(join(s.dir, 'candidates.json'), JSON.stringify(candidates(s.sha)));
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env node
const fs = require('node:fs'), a = process.argv.slice(2), cs = JSON.parse(fs.readFileSync(process.env.CANDIDATES));
if (a[0] === 'repo') { console.log('example/project'); process.exit(0); }
const u = a[1], out = d => console.log(JSON.stringify(d));
if (u.includes('/workflows/')) { out({ total_count: cs.length, workflow_runs: cs.map(c => c.run) }); process.exit(0); }
const c = cs.find(x => u.includes('/runs/' + x.run.id));
if (!c) process.exit(1);
if (u.includes('/jobs')) out(c.jobPages[0]); else if (u.includes('/attempts/')) out(c.attempts[Number(u.split('/').pop()) - 1]); else out(c.runAfter);
`, { mode: 0o755 });
  const script = join(s.dir, 'step.sh'), output = join(s.dir, 'output');
  writeFileSync(script, wf.jobs.scope.steps.find(x => x.id === 'scope').run); writeFileSync(output, '');
  const r = spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], { cwd: s.repo, encoding: 'utf8', env: { ...s.env, PATH: `${bin}:${s.env.PATH}`, CANDIDATES: join(s.dir, 'candidates.json'),
    GITHUB_OUTPUT: output, EVENT: event, BEFORE: event === 'push' ? s.before : '', SHA: event === 'push' ? s.sha : '', BASE: s.before, HEAD: s.sha } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return Object.fromEntries(readFileSync(output, 'utf8').trim().split('\n').map(line => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1)]; }));
}

test('scope on a fast-forward push marks it proven by the run on its exact commit, and carries that run', t => {
  const o = runScope(t, { candidates: sha => [landingRun(sha)] });
  assert.equal(o.proven, 'true');
  assert.equal(o.proven_via, 'sha');
  const proof = JSON.parse(o.proof);
  assert.equal(proof.run, 70);
  assert.equal(proof.raw, undefined, 'the compact proof, not its raw facts');
});

test('scope stays with the matrix on a push nothing proves, with the switch off, and on a pull request', t => {
  const green = sha => [landingRun(sha)];
  for (const [name, args] of Object.entries({
    'no earlier run': {},
    'a run with skipped shards': { candidates: sha => { const c = landingRun(sha); for (const n of LANDING_JOBS) job(c, n).conclusion = 'skipped'; return [c]; } },
    'a pull request run on the commit': { candidates: sha => [landingRun(sha, { event: 'pull_request' })] },
    'ci.reuse off': { candidates: green, reuse: false },
    'a pull request event': { candidates: green, event: 'pull_request' },
  })) {
    const o = runScope(t, args);
    assert.equal(o.proven, 'false', name);
    assert.equal(o.proven_via, 'none', name);
  }
});

const ciOk = wf.jobs['ci-ok'];
function verdictStep(t, over) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-reuse-verdict-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const script = join(dir, 'verdict.sh');
  writeFileSync(script, ciOk.steps.find(s => s.run).run);
  return spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], { cwd: dir, encoding: 'utf8', env: { ...withoutOrbitEnv(), HOME: dir,
    MACOS_ON_PR: 'false', MACOS_ON_LANDING: 'true', EVENT: 'push', SCOPE_RESULT: 'success', BACKLOG_ONLY: 'false', PROVEN: 'true', PROVEN_VIA: 'sha', FALL_OPEN: '',
    BACKLOG_RESULT: 'skipped', PRESCREEN_RESULT: 'skipped', TEST_RESULT: 'skipped', MACOS_RESULT: 'skipped', MACOS_FULL_RESULT: 'skipped', ...over } }).status;
}

test('ci-ok on an exact-SHA proof wants nothing else run; a tested tree still wants the subset where landing runs it', t => {
  assert.equal(ciOk.steps.find(s => s.run).env.PROVEN_VIA, '${{ needs.scope.outputs.proven_via }}');
  for (const MACOS_ON_LANDING of ['true', 'false']) {
    assert.equal(verdictStep(t, { MACOS_ON_LANDING }), 0, `landing ${MACOS_ON_LANDING}: an exact proof runs no platform job`);
    for (const key of ['TEST_RESULT', 'MACOS_RESULT', 'BACKLOG_RESULT', 'PRESCREEN_RESULT']) assert.equal(verdictStep(t, { MACOS_ON_LANDING, [key]: 'success' }), 1, `${key}: an unexpected job fails`);
    assert.equal(verdictStep(t, { MACOS_ON_LANDING, SCOPE_RESULT: 'failure' }), 1);
    assert.equal(verdictStep(t, { MACOS_ON_LANDING, EVENT: 'merge_group' }), 1, 'only a push reuses');
    for (const via of ['', 'none', 'garbage']) assert.equal(verdictStep(t, { MACOS_ON_LANDING, PROVEN_VIA: via }), 1, `via ${JSON.stringify(via)}`);
  }
  assert.equal(verdictStep(t, { PROVEN_VIA: 'tree', MACOS_RESULT: 'success' }), 0);
  assert.equal(verdictStep(t, { PROVEN_VIA: 'tree' }), 1, 'a tested tree does not excuse the subset where landing runs it');
  assert.equal(verdictStep(t, { MACOS_ON_LANDING: 'false', PROVEN_VIA: 'tree' }), 0, 'and where landing runs none, a tested tree needs none');
  assert.equal(verdictStep(t, { MACOS_ON_LANDING: 'false', PROVEN_VIA: 'tree', MACOS_RESULT: 'success' }), 1, 'a subset that placement never starts is unexpected');
});

test('with landing running no macOS, an exact-SHA run proves the commit on its Ubuntu shards alone', () => {
  const off = { macos: { onLanding: false, state: 'false' } };
  const shardsOnly = landingRun(TIP, {}, required.slice(0, 3));
  assert.equal(judgeProof(exactFacts(shardsOnly)).proven, false, 'facts with no placement still want a macOS job');
  for (const macos of [{ onLanding: true, state: 'absent' }, { onLanding: true, state: 'unreadable' }, { onLanding: true, state: 'malformed' }, { onLanding: true, state: 'true' }]) {
    assert.equal(judgeProof({ ...exactFacts(shardsOnly), macos }).proven, false, JSON.stringify(macos));
  }
  const p = judgeProof({ ...exactFacts(shardsOnly), ...off });
  assert.equal(p.proven, true, p.reason);
  assert.equal(p.via, 'sha');
  assert.deepEqual(p.executions.map(e => e.name), required.slice(0, 3));
  assert.deepEqual(judgeProof({ ...exactFacts(landingRun()), ...off }).executions.map(e => e.name), required.slice(0, 3), 'a subset that ran is not asked for');
  const missing = landingRun(TIP, {}, required.slice(0, 2));
  assert.equal(judgeProof({ ...exactFacts(missing), ...off }).proven, false, 'a missing shard still refuses');
  const failed = landingRun(TIP, {}, required.slice(0, 3)); job(failed, required[1]).conclusion = 'failure';
  assert.equal(judgeProof({ ...exactFacts(failed), ...off }).proven, false, 'a failed shard still refuses');
});

// BF-MWTVSZRV9P0Q: the PR flag decides only what a tested tree's PR run owes; a run on the exact commit was a landing run.
test('the pull-request placement leaves exact-SHA proof as it was, and a pull request run is still no exact proof', () => {
  const shardsOnly = landingRun(TIP, {}, required.slice(0, 3));
  const placement = (onLanding, onPr) => ({ macos: { onLanding, state: String(!onLanding ? false : true), onPr, prState: String(onPr) } });
  assert.equal(judgeProof({ ...exactFacts(shardsOnly), ...placement(false, true) }).via, 'sha', 'macOS on PRs alone asks a landing run for nothing');
  assert.equal(judgeProof({ ...exactFacts(shardsOnly), ...placement(false, false) }).via, 'sha');
  const refused = judgeProof({ ...exactFacts(shardsOnly), ...placement(true, false) });
  assert.equal(refused.proven, false, 'with the subset on landing, its run must carry it, whatever the PR flag says');
  const pr = landingRun(TIP, { event: 'pull_request' }, required.slice(0, 3)); pr.runAfter.event = 'pull_request';
  assert.equal(judgeProof({ ...exactFacts(pr), ...placement(false, false) }).proven, false, 'a pull request run tested its merge ref, not this commit');
  const skipped = landingRun(TIP, {}, required.slice(0, 3)); job(skipped, required[0]).conclusion = 'skipped';
  assert.equal(judgeProof({ ...exactFacts(skipped), ...placement(false, false) }).proven, false, 'a proven run\'s skipped shards prove nothing');
});

test('gatherProof reads the placement from the judged commit\'s workflow: with landing off, a run with no macOS job proves it', t => {
  const flag = value => `name: test\njobs:\n  ci-ok:\n    steps:\n      - env:\n          MACOS_ON_LANDING: '${value}'\n`;
  for (const [workflow, proven] of [[flag('false'), true], [flag('true'), false], [null, false], ['name: test\n', false], [flag('maybe'), false]]) {
    const s = scratch(t, { workflow });
    const { sh } = ghStub(s, [landingRun(s.sha, {}, required.slice(0, 3))]);
    const f = gatherProof({ main: s.repo, tip: s.sha, sh });
    assert.equal(f.macos.onLanding, workflow === flag('false') ? false : true, JSON.stringify(workflow));
    assert.equal(judgeProof(f).proven, proven, `${JSON.stringify(workflow)}: ${judgeProof(f).reason}`);
  }
});

test('no job is left that only prints: ci-ok\'s marker step does it, and its summary names the proving run', t => {
  assert.ok(!wf.jobs['reuse-verified']);
  assert.ok(!ciOk.needs.includes('reuse-verified'));
  assert.ok(!Object.values(wf.jobs).some(j => JSON.stringify(j).includes('needs.reuse-verified')), 'nothing reads the removed job');
  assert.deepEqual(Object.keys(wf.jobs.scope.outputs).filter(k => k.startsWith('proven')), ['proven', 'proven_via']);
  assert.match(wf.jobs.test.if, /needs\.scope\.outputs\.proven != 'true'/);
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-reuse-summary-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const summary = join(dir, 'summary'), step = ciOk.steps.find(s => s.name === 'reuse-verified');
  const proof = { proven: true, via: 'sha', run: 70, reason: 'run 70 on this exact commit' };
  const r = spawnExited('bash', ['-e', '-c', step.run], { encoding: 'utf8', env: { ...withoutOrbitEnv(), GITHUB_STEP_SUMMARY: summary, PROOF: JSON.stringify(proof) } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), proof);
  assert.match(readFileSync(summary, 'utf8'), /Run 70 proves this push \(via sha\)/);
});
