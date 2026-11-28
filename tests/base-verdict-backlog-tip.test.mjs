// A backlog-only main tip, proven by the exact-SHA run on an ancestor: that run proves the ancestor's tree, and the diff
// from it directly to the tip must be backlog-only and pass the pinned checks. The judge runs over hand-built facts in the
// API's shape; gather and gatherProof run against a scratch repository with gh and the pinned checks stubbed at the
// process boundary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gather, gatherProof, judge, judgeProof } from '../chain/base-verdict.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { required } from './helpers/proof-fixture.mjs';

const TIP = 'e'.repeat(40), TREE = 'b'.repeat(40), PARENT = 'c'.repeat(40), PARENT_TREE = 'd'.repeat(40);
const SHARDS = required.slice(0, 3), EXECUTED = [...SHARDS, 'test-macos-subset'];
const NOW = '2026-11-06T09:05:00Z';

/** A settled run on `sha` with the named jobs executed; every job and attempt agrees with it, as the API reports them. */
function landingRun(sha, over = {}, names = EXECUTED) {
  const run = { id: 70, event: 'push', path: '.github/workflows/test.yml', head_sha: sha, status: 'completed', conclusion: 'success',
    run_attempt: 1, created_at: '2026-11-06T08:00:00Z', updated_at: '2026-11-06T08:20:00Z', ...over };
  const jobs = ['scope', 'ci-ok', ...names].map((name, i) => ({ id: i + 1, name, run_id: run.id, head_sha: sha, status: 'completed', conclusion: 'success',
    started_at: '2026-11-06T08:01:00Z', completed_at: '2026-11-06T08:10:00Z' }));
  return { run, attempts: [{ id: run.id, head_sha: sha, run_attempt: 1, run_started_at: '2026-11-06T08:00:30Z', updated_at: run.updated_at }],
    jobPages: [{ total_count: jobs.length, jobs }], runAfter: structuredClone(run) };
}
const job = (c, name) => c.jobPages[0].jobs.find(j => j.name === name);
const proofFacts = (over = {}) => ({ reuse: { enabled: true, state: 'enabled' }, allowBacklog: true, target: { sha: TIP, tree: TREE },
  ancestor: { sha: PARENT, tree: PARENT_TREE, candidates: [landingRun(PARENT)] },
  paths: ['backlog/t-new.md'], suiteReads: [], tipValidation: { sha: TIP, lint: 'success', scan: 'success' }, ...over });
const ownRun = (id, createdAt) => ({ id, status: 'completed', conclusion: 'success', createdAt, jobs: ['backlog', 'ci-ok'] });
const chainFacts = proof => ({ now: NOW, reuse: { enabled: true, state: 'enabled' }, chain: [
  { sha: TIP, tree: TREE, runs: [ownRun(90, '2026-11-06T09:00:00Z')] },
  { sha: PARENT, tree: PARENT_TREE, proof, runs: [{ id: 70, status: 'completed', conclusion: 'success', createdAt: '2026-11-06T08:00:00Z', jobs: ['ci-ok', ...EXECUTED] }] },
] });

test('R: a backlog-only tip over a parent green on all four executions is green via sha-backlog', () => {
  const p = judgeProof(proofFacts());
  assert.equal(p.proven, true, p.reason);
  assert.equal(p.via, 'sha-backlog');
  assert.equal(p.run, 70);
  assert.deepEqual(p.executions.map(e => e.name), EXECUTED);
  assert.match(p.reason, new RegExp(`run 70 on ancestor ${PARENT}`));
  const v = judge(chainFacts(proofFacts()));
  assert.equal(v.status, 'green', v.detail);
  assert.equal(v.via, 'sha-backlog');
  assert.equal(v.sha, TIP, 'the verdict is on the tip, not the ancestor');
});

const refused = {
  'a diff outside backlog/': { facts: { paths: ['backlog/t-new.md', 'chain/run.mjs'] }, reason: /outside/ },
  'an empty diff': { facts: { paths: [] }, reason: /outside/ },
  'a diff never read': { facts: { paths: undefined }, reason: /outside/ },
  'a failed pinned lint': { facts: { tipValidation: { sha: TIP, lint: 'failure', scan: 'success' } }, reason: /pinned tip/, status: 'red' },
  'a failed pinned scan': { facts: { tipValidation: { sha: TIP, lint: 'success', scan: 'failure' } }, reason: /pinned tip/, status: 'red' },
  'an unreadable pinned check': { facts: { tipValidation: { sha: TIP, lint: 'unknown', scan: 'success' } }, reason: /pinned tip/, status: 'unknown' },
  'a pinned check on another commit': { facts: { tipValidation: { sha: PARENT, lint: 'success', scan: 'success' } }, reason: /pinned tip/, status: 'unknown' },
  'a suite test naming a changed task': { facts: { suiteReads: ['backlog/t-new.md'] }, reason: /suite test names/ },
  'suite readers unknown': { facts: { suiteReads: undefined }, reason: /suite readers unknown/ },
  'a failed read of the diff facts': { facts: { error: 'git diff: bad object' }, reason: /bad object/ },
  'the exception not allowed, as in scope': { facts: { allowBacklog: false }, reason: /outside/ },
  'the switch off': { facts: { reuse: { enabled: false, state: 'disabled' } }, reason: /ci\.reuse disabled/ },
};
for (const [name, { facts, reason, status }] of Object.entries(refused)) test(`backlog tip proof refuses ${name}`, () => {
  const p = judgeProof(proofFacts(facts));
  assert.equal(p.proven, false);
  assert.equal(p.fallback, 'matrix');
  assert.match(p.reason, reason);
  assert.equal(p.status, status);
  assert.equal(judge(chainFacts(proofFacts(facts))).status, status ?? 'unknown');
});

const noExecutions = {
  'a pull request run': c => { c.run.event = c.runAfter.event = 'pull_request'; },
  'a run that was itself proven: shards skipped': c => { for (const n of EXECUTED) job(c, n).conclusion = 'skipped'; },
  'a missing shard': c => { c.jobPages[0].jobs = c.jobPages[0].jobs.filter(j => j.name !== SHARDS[2]); },
  'no macOS job': c => { c.jobPages[0].jobs = c.jobPages[0].jobs.filter(j => j.name !== 'test-macos-subset'); },
  'a skipped Darwin subset': c => { job(c, 'test-macos-subset').conclusion = 'skipped'; },
  'a run on the tip, not the ancestor': c => { c.run.head_sha = c.runAfter.head_sha = TIP; },
  'a run rerun while it was read': c => { c.runAfter.run_attempt = 2; },
};
for (const [name, mutate] of Object.entries(noExecutions)) test(`backlog tip proof refuses a parent with ${name}`, () => {
  const c = landingRun(PARENT); mutate(c);
  const facts = proofFacts({ ancestor: { sha: PARENT, tree: PARENT_TREE, candidates: [c] } });
  assert.equal(judgeProof(facts).proven, false);
  assert.equal(judge(chainFacts(facts)).status, 'unknown');
});

// BF-MWTVSZRV9P0Q: the no-macOS placement lets the ancestor's Ubuntu shards stand alone; the backlog checks stay as they were.
const NO_MACOS = { onLanding: false, state: 'false', onPr: false, prState: 'false' };
test('with macOS on neither PRs nor landings, an ancestor\'s three Ubuntu shards prove a backlog tip, and the backlog checks still hold', () => {
  const shardsOnly = () => ({ ancestor: { sha: PARENT, tree: PARENT_TREE, candidates: [landingRun(PARENT, {}, SHARDS)] }, macos: NO_MACOS });
  const p = judgeProof(proofFacts(shardsOnly()));
  assert.equal(p.via, 'sha-backlog', p.reason);
  assert.deepEqual(p.executions.map(e => e.name), SHARDS);
  assert.equal(judgeProof(proofFacts({ ...shardsOnly(), macos: { ...NO_MACOS, onLanding: true, state: 'true' } })).proven, false, 'the subset on landing is still owed');
  for (const [name, { facts, reason }] of Object.entries(refused)) {
    const q = judgeProof(proofFacts({ ...shardsOnly(), ...facts }));
    assert.equal(q.proven, false, name); assert.match(q.reason, reason, name);
  }
  const skipShards = c => { for (const n of SHARDS) job(c, n).conclusion = 'skipped'; };
  for (const [name, mutate] of [['a pull request run', noExecutions['a pull request run']], ['skipped shards', skipShards], ...['a missing shard', 'a run rerun while it was read'].map(n => [n, noExecutions[n]])]) {
    const c = landingRun(PARENT, {}, SHARDS); mutate(c);
    assert.equal(judgeProof(proofFacts({ ancestor: { sha: PARENT, tree: PARENT_TREE, candidates: [c] }, macos: NO_MACOS })).proven, false, name);
  }
});

test('a parent whose own newest run is red stays red, whatever an older run proved', () => {
  const facts = chainFacts(proofFacts());
  facts.chain[1].runs.unshift({ id: 71, status: 'completed', conclusion: 'failure', createdAt: '2026-11-06T08:30:00Z', jobs: [] });
  assert.equal(judge(facts).status, 'red');
});

test('a proof for another tip proves nothing', () => {
  const v = judge(chainFacts(proofFacts({ target: { sha: 'f'.repeat(40), tree: TREE } })));
  assert.equal(v.status, 'unknown');
});

/** A scratch main: base, a code commit that landed, then the given commits on top, each writing `{ path: text }`. */
function scratch(t, landings) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-backlog-tip-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(), HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.gitconfig') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = CI Test\n\temail = ci@example.invalid\n[commit]\n\tgpgsign = false\n');
  const repo = join(dir, 'repo'); mkdirSync(join(repo, '.orbit'), { recursive: true });
  const git = (...a) => { const r = spawnExited('git', ['-C', repo, ...a], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const commit = (files, message) => {
    for (const [path, text] of Object.entries(files)) { mkdirSync(join(repo, path, '..'), { recursive: true }); writeFileSync(join(repo, path), text); }
    git('add', '-A'); git('commit', '-q', '-m', message);
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q', '-b', 'main'); hermeticGit(repo);
  commit({ '.orbit/config.json': JSON.stringify({ ci: { reuse: true } }), 'tests/seed.test.mjs': '// mentions t-named\n' }, 'base');
  const shas = [commit({ 'code.mjs': 'export {};\n' }, 'landed')];
  for (const files of landings) shas.push(commit(files, 'backlog'));
  git('update-ref', 'refs/remotes/origin/main', shas.at(-1));
  return { env, repo, shas };
}

/**
 * Answers gh the way the API does, from `runs` (a commit's listed run, keyed by sha). A run proving its own commit lists
 * for the exact lookup; a backlog-path run does not, having executed nothing. The pinned checks answer from `pinned`.
 */
function stubs(s, runs, { pinned = {}, listFails = false } = {}) {
  const calls = [], all = Object.values(runs);
  const backlogJobs = id => [{ id: 1, name: 'backlog', run_id: id, status: 'completed', conclusion: 'success' }, { id: 2, name: 'ci-ok', run_id: id, status: 'completed', conclusion: 'success' }];
  const sh = (cmd, args, opts = {}) => {
    if (cmd === 'git') { const r = spawnExited(cmd, args, { ...opts, env: opts.env ?? s.env, encoding: 'utf8' }); return { code: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' }; }
    if (cmd === process.execPath) {
      calls.push(args[0]);
      if (args[0] === 'ops/backlog_cli.mjs') return pinned.lint ?? { code: 0, stdout: '{"ok":true}', stderr: '' };
      return pinned.scan ?? { code: 0, stdout: 'ok 1\n', stderr: '' };
    }
    const out = data => ({ code: 0, stdout: JSON.stringify(data), stderr: '' });
    if (args[0] === 'repo') return { code: 0, stdout: 'example/project\n', stderr: '' };
    if (args[0] === 'run') {
      const r = runs[args[args.indexOf('--commit') + 1]];
      return out(r ? [{ databaseId: r.run.id, workflowName: 'test', status: r.run.status, conclusion: r.run.conclusion, createdAt: r.run.created_at, event: r.run.event }] : []);
    }
    const url = args[1]; calls.push(url);
    if (url.includes('/workflows/test.yml/runs')) {
      if (listFails) return { code: 1, stdout: '', stderr: 'HTTP 502' };
      const sha = /head_sha=([0-9a-f]+)/.exec(url)?.[1], r = runs[sha];
      const listed = r && !r.backlogPath && url.includes('status=success') ? [r.run] : [];
      return out({ total_count: listed.length, workflow_runs: listed });
    }
    const c = all.find(x => url.includes(`/runs/${x.run.id}`));
    if (!c) return { code: 1, stdout: '', stderr: `unexpected ${url}` };
    if (url.includes('/jobs')) return out(c.backlogPath ? { total_count: 2, jobs: backlogJobs(c.run.id) } : c.jobPages[0]);
    if (url.includes('/attempts/')) return out(c.attempts[Number(url.split('/').pop()) - 1]);
    return out(c.run);
  };
  return { sh, calls };
}
const backlogPath = (sha, id, created_at = '2026-11-06T09:00:00Z') => ({ backlogPath: true, run: { ...landingRun(sha, { id, created_at, updated_at: '2026-11-06T09:02:00Z' }).run } });
const verdict = (s, stub, depth) => judge(gather({ main: s.repo, base: 'main', sh: stub.sh, fetch: false, now: NOW, ...(depth ? { depth } : {}) }));
const NEW_TASK = { 'backlog/t-new.md': 'a task\n' };

test('R: judge(gather) is green on a backlog tip over a parent whose push run executed all four jobs', t => {
  const s = scratch(t, [NEW_TASK]), [parent, tip] = s.shas;
  const stub = stubs(s, { [tip]: backlogPath(tip, 90), [parent]: landingRun(parent) });
  const v = verdict(s, stub);
  assert.equal(v.status, 'green', v.detail);
  assert.equal(v.via, 'sha-backlog');
  assert.equal(v.run, 70);
  assert.ok(stub.calls.includes('ops/backlog_cli.mjs'), 'the pinned lint ran');
  assert.ok(stub.calls.includes('--test'), 'the pinned tests ran');
});

test('judge(gather) walks to a grandparent and compares it directly with the tip, within the depth', t => {
  const s = scratch(t, [NEW_TASK, { 'backlog/t-other.md': 'another\n' }]), [grand, parent, tip] = s.shas;
  const runs = { [tip]: backlogPath(tip, 90), [parent]: backlogPath(parent, 80, '2026-11-06T08:50:00Z'), [grand]: landingRun(grand) };
  const v = verdict(s, stubs(s, runs));
  assert.equal(v.status, 'green', v.detail);
  assert.equal(v.via, 'sha-backlog');
  const f = gatherProof({ main: s.repo, tip, source: grand, sh: stubs(s, runs).sh, allowBacklog: true });
  assert.deepEqual(f.paths, ['backlog/t-new.md', 'backlog/t-other.md']);
  assert.equal(verdict(s, stubs(s, runs), 2).status, 'unknown', 'the walk stops at the depth, short of the proven commit');
});

test('judge(gather) does not go green on a diff outside backlog/, and runs no pinned check for it', t => {
  const s = scratch(t, [{ 'backlog/t-new.md': 'a task\n', 'code.mjs': 'export const x = 1;\n' }]), [parent, tip] = s.shas;
  const stub = stubs(s, { [tip]: backlogPath(tip, 90), [parent]: landingRun(parent) });
  const v = verdict(s, stub);
  assert.equal(v.status, 'unknown', v.detail);
  assert.ok(!stub.calls.includes('ops/backlog_cli.mjs'));
});

test('judge(gather) is red on a failed pinned lint or scan, and unknown on one it cannot read', t => {
  const s = scratch(t, [NEW_TASK]), [parent, tip] = s.shas;
  const runs = { [tip]: backlogPath(tip, 90), [parent]: landingRun(parent) };
  const lint = { code: 1, stdout: '{"ok":false,"errors":["bad"]}', stderr: '' }, scan = { code: 1, stdout: 'not ok 1\n', stderr: '' };
  assert.equal(verdict(s, stubs(s, runs, { pinned: { lint } })).status, 'red');
  assert.equal(verdict(s, stubs(s, runs, { pinned: { scan } })).status, 'red');
  assert.equal(verdict(s, stubs(s, runs, { pinned: { lint: { code: 2, stdout: 'crash', stderr: '' } } })).status, 'unknown');
});

test('judge(gather) does not go green when a suite test names a changed task', t => {
  const s = scratch(t, [{ 'backlog/t-named.md': 'read by the seed test\n' }]), [parent, tip] = s.shas;
  const v = verdict(s, stubs(s, { [tip]: backlogPath(tip, 90), [parent]: landingRun(parent) }));
  assert.equal(v.status, 'unknown', v.detail);
});

test('judge(gather) does not go green over a parent without all four executions, or when its runs cannot be read', t => {
  const s = scratch(t, [NEW_TASK]), [parent, tip] = s.shas;
  const skipped = landingRun(parent); job(skipped, 'test-macos-subset').conclusion = 'skipped';
  assert.equal(verdict(s, stubs(s, { [tip]: backlogPath(tip, 90), [parent]: skipped })).status, 'unknown');
  const noMac = landingRun(parent, {}, SHARDS);
  assert.equal(verdict(s, stubs(s, { [tip]: backlogPath(tip, 90), [parent]: noMac })).status, 'unknown');
  assert.equal(verdict(s, stubs(s, { [tip]: backlogPath(tip, 90), [parent]: landingRun(parent) }, { listFails: true })).status, 'unknown', 'an API failure never proves');
});

test('scope stays exact-only: without the backlog allowance gatherProof reads no ancestor evidence', t => {
  const s = scratch(t, [NEW_TASK]), [parent, tip] = s.shas;
  const stub = stubs(s, { [tip]: backlogPath(tip, 90), [parent]: landingRun(parent) });
  const f = gatherProof({ main: s.repo, tip, source: parent, sh: stub.sh });
  assert.equal(f.ancestor, undefined);
  assert.equal(judgeProof(f).proven, false);
  assert.ok(!stub.calls.some(u => u.includes('status=success')));
});
