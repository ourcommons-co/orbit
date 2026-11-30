#!/usr/bin/env node
// `orbit version`: the Orbit checkout's version and commit, whether a version is eligible, and revoking one. CI's
// .github/workflows/version.yml runs `cut`, which tags a commit. The facts live in git and travel through the remote:
// <version> is an annotated tag holding CI's evidence, revoked/<version> an annotated tag recording the revocation
// (docs/OPS-MENU.md, "Orbit's versions"). The decisions are the pure ones in lib/versions.mjs.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checksFromJobs, compareVersions, eligibility, isMacosFullSkipped, newestVersion, nextVersion, parseVersion, revertedCommits, whyNoVersion } from '../lib/versions.mjs';

const MAIN = 'refs/remotes/origin/main';
const EVIDENCE = 'orbit-version/1';
const usage = 'usage: orbit version | orbit version target [--no-fetch] [--json] | orbit version eligible <version> [--json] | orbit version revoke <version> [--reason <text>]';

/** Read complete latest-attempt jobs, refusing truncated or malformed evidence. */
export function readRunJobs(read, id) {
  const response = read(`repos/{owner}/{repo}/actions/runs/${id}/jobs?filter=latest&per_page=100`);
  if (!Array.isArray(response?.jobs) || response.total_count > response.jobs.length
    || response.jobs.some(j => typeof j?.name !== 'string')) throw new Error(`run ${id}: unreadable or incomplete job list`);
  return response.jobs;
}

/** Gather the full run that actually passed macOS, by exact commit. The pure judge still decides both gates. */
export function readPassingFullRun(read, commit, candidates) {
  const runs = candidates ?? read(`repos/{owner}/{repo}/actions/workflows/test.yml/runs?branch=main&head_sha=${commit}&per_page=100`).workflow_runs;
  if (!Array.isArray(runs)) throw new Error('the test workflow\'s runs are unreadable');
  for (const run of runs.filter(r => r.head_sha === commit && r.head_branch === 'main'
    && ['schedule', 'workflow_dispatch'].includes(r.event) && r.status === 'completed' && r.conclusion === 'success')) {
    const jobs = readRunJobs(read, run.id);
    if (checksFromJobs(jobs, [{ name: 'ci-ok', conclusion: 'success' }]).green) return { run, jobs };
  }
  return null;
}

function readGitHub(path) {
  // safety-allow: argument-array runner; no shell, only reading CI evidence
  const r = spawnSync('gh', ['api', path], { encoding: 'utf8', timeout: 60_000 });
  if (r.status !== 0) throw new Error(`gh api ${path}: ${r.stderr?.trim() || r.error?.message || r.status}`);
  return JSON.parse(r.stdout);
}

function git(repo, ...args) {
  // safety-allow: local argument-array runner; spawnSync never uses a shell
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', timeout: 60_000, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  return { ok: r.status === 0, status: r.status, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() || (r.error?.message ?? '') };
}

/** Bring main and every tag here from origin. A tag that moved on the remote is refused, so the fetch fails closed. */
const fetchFacts = repo => git(repo, 'fetch', '--quiet', 'origin', `+refs/heads/main:${MAIN}`, 'refs/tags/*:refs/tags/*');
const isAncestor = (repo, a, b) => git(repo, 'merge-base', '--is-ancestor', a, b).status;
const versionNames = repo => git(repo, 'tag', '--list').out.split('\n').filter(parseVersion);

/** Read every version and revocation tag in one git for-each-ref call. */
export function readAllTags(repo) {
  const r = git(repo, 'for-each-ref', 'refs/tags',
    '--format=%(refname:short)%1f%(objecttype)%1f%(*objecttype)%1f%(*objectname)%1f%(objectname)%1f%(contents)%1e');
  const versions = new Map();
  const revoked = new Set();
  if (!r.ok || !r.out) return { versions, revoked };
  for (const raw of r.out.split('\x1e')) {
    const entry = raw.startsWith('\n') ? raw.slice(1) : raw;
    if (!entry) continue;
    const parts = entry.split('\x1f');
    if (parts.length < 6) continue;
    const [name, type, peeledType, peeled, obj, ...rest] = parts;
    if (name.startsWith('revoked/')) {
      revoked.add(name.slice('revoked/'.length));
    } else if (parseVersion(name)) {
      const commit = type === 'tag' ? (peeledType === 'commit' ? peeled : null) : (type === 'commit' ? obj : null);
      versions.set(name, { type, commit: commit || null, contents: rest.join('\x1f') });
    }
  }
  return { versions, revoked };
}

/** Whether a commit on main after this one reverts this commit or one it contains; null when that cannot be told. */
function isReverted(repo, commit) {
  const log = git(repo, 'log', '--format=%B%x00', `${commit}..${MAIN}`);
  if (!log.ok) return null;
  let answer = false;
  for (const sha of revertedCommits(log.out.split('\0'))) {
    const status = isAncestor(repo, sha, commit);
    if (status === 0) return true;
    if (status !== 1) answer = null;   // a commit this repository cannot judge
  }
  return answer;
}

/** The facts eligibility() judges for a version. With fetched false, what only the remote can answer is unreadable. */
export function readRecord(repo, version, { fetched, tags = null }) {
  const record = { version, checks: null, revoked: null, reverted: null };
  let type, commit, body;
  if (tags) {
    const tag = tags.versions.get(version);
    type = tag?.type ?? '';
    commit = tag?.commit ?? '';
    body = tag?.contents ?? '';
  } else {
    const [t, c, ...message] = git(repo, 'for-each-ref', `refs/tags/${version}`,
      '--format=%(objecttype)%00%(*objectname)%00%(contents)').out.split('\0');
    type = t; commit = c; body = message.join('');
  }
  if (type !== 'tag' || !fetched) return record;   // no such tag, or one CI did not make: CI's tags are annotated
  let evidence = null;
  try { evidence = JSON.parse(body.trim().split('\n').at(-1)); } catch { /* stays unreadable */ }
  if (evidence?.schema === EVIDENCE && evidence.commit === commit && isAncestor(repo, commit, MAIN) === 0) record.checks = evidence.checks ?? null;
  record.revoked = tags ? tags.revoked.has(version) : git(repo, 'rev-parse', '--verify', '-q', `refs/tags/revoked/${version}`).ok;
  record.reverted = isReverted(repo, commit);
  return record;
}

const commitOf = (repo, version) => git(repo, 'rev-parse', '--verify', '-q', `refs/tags/${version}^{commit}`).out || null;

/** The newest version eligible now, and those newer than it that are not, newest first. */
export function newestEligible(repo, { fetched, tags = readAllTags(repo) }) {
  const rejected = [];
  for (const version of [...tags.versions.keys()].sort(compareVersions).reverse()) {
    const verdict = eligibility(readRecord(repo, version, { fetched, tags }));
    if (verdict.eligible) return { version, commit: tags.versions.get(version)?.commit ?? null, rejected };
    rejected.push({ version, reasons: verdict.reasons });
  }
  return { version: null, commit: null, rejected };
}

/** The newest eligible version older than this checkout's HEAD, which the Ops menu's ROLL BACK moves to; null when none is. */
export function previousEligible(repo, { fetched, tags = readAllTags(repo) }) {
  const head = git(repo, 'rev-parse', 'HEAD').out;
  for (const version of [...tags.versions.keys()].sort(compareVersions).reverse()) {
    const commit = tags.versions.get(version)?.commit ?? null;
    if (!commit || commit === head || isAncestor(repo, commit, head) !== 0) continue;
    if (eligibility(readRecord(repo, version, { fetched, tags })).eligible) return version;
  }
  return null;
}

/** What `orbit update` moves to and the green-base gates read. Only a fresh fetch can answer, so no fetch means no version. */
function target(repo, json, { noFetch = false } = {}) {
  const fetched = noFetch ? { ok: true, err: '' } : fetchFacts(repo);
  const tags = fetched.ok ? readAllTags(repo) : null;
  const found = fetched.ok ? newestEligible(repo, { fetched: true, tags }) : { version: null, commit: null, rejected: [] };
  const why = !fetched.ok ? `cannot read origin: ${fetched.err}` : found.version ? null : whyNoVersion(found.rejected);
  if (json) console.log(JSON.stringify({ fetched: fetched.ok, ...found, why, previous: fetched.ok ? previousEligible(repo, { fetched: true, tags }) : null }));
  else console.log(found.version ? `${found.version} ${found.commit}` : `no eligible version: ${why}`);
  return json || found.version ? 0 : 1;
}

function show(repo) {
  const commit = git(repo, 'log', '-1', '--format=%h %cs %s');
  if (!commit.ok) { console.error(`orbit version: ${repo} has no readable commit: ${commit.err}`); return 1; }
  const version = newestVersion(git(repo, 'tag', '--points-at', 'HEAD').out.split('\n'));
  console.log(`${version ?? 'untagged'} ${commit.out}`);
  return 0;
}

/** Whether a machine may move to this version; `orbit update --to` reads the --json form. */
function eligible(repo, version, json) {
  const fetched = fetchFacts(repo);
  if (!fetched.ok) console.error(`orbit version: cannot read origin, so revocations and reverts are unreadable: ${fetched.err}`);
  const commit = commitOf(repo, version);
  const verdict = commit || !fetched.ok ? eligibility(readRecord(repo, version, { fetched: fetched.ok }))
    : { eligible: false, reasons: ['no such version on origin'] };
  if (json) console.log(JSON.stringify({ fetched: fetched.ok, version, commit, ...verdict }));
  else console.log(verdict.eligible ? `${version} eligible` : `${version} not eligible: ${verdict.reasons.join('; ')}`);
  return verdict.eligible ? 0 : 1;
}

function revoke(repo, version, reason) {
  const fetched = fetchFacts(repo);
  if (!fetched.ok) { console.error(`orbit version revoke: cannot read origin, so nothing was recorded: ${fetched.err}`); return 1; }
  if (!git(repo, 'rev-parse', '--verify', '-q', `refs/tags/${version}^{commit}`).ok) { console.error(`orbit version revoke: no version ${version} on origin`); return 1; }
  const name = `revoked/${version}`;
  if (git(repo, 'rev-parse', '--verify', '-q', `refs/tags/${name}`).ok) { console.log(`${version} is already revoked`); return 0; }
  const tagged = git(repo, 'tag', '-a', '-m', `Revoked ${version}${reason ? `: ${reason}` : ''}`, name, `refs/tags/${version}^{commit}`);
  if (!tagged.ok) { console.error(`orbit version revoke: ${tagged.err}`); return 1; }
  const pushed = git(repo, 'push', '--quiet', 'origin', `refs/tags/${name}`);
  if (!pushed.ok) {
    git(repo, 'tag', '-d', name);   // unshared, it would read as revoked here and nowhere else
    console.error(`orbit version revoke: the push failed, so nothing was recorded: ${pushed.err}`);
    return 1;
  }
  console.log(`revoked ${version}, shared through origin`);
  return 0;
}

/** CI's step: tag this commit, given its test run's jobs. Not cutting is a normal ending; only a failed step exits 1. */
function cut(repo, argv) {
  if (process.env.GITHUB_ACTIONS !== 'true') { console.error('orbit version cut: only CI cuts a version (.github/workflows/version.yml)'); return 1; }
  const option = name => { const at = argv.indexOf(name); return at < 0 ? null : argv[at + 1] ?? null; };
  const [commit, runId, jobsFile, pushJobsFile] = [option('--commit'), option('--run-id'), option('--jobs'), option('--push-jobs')];
  if (!/^[0-9a-f]{40}$/.test(commit ?? '') || !/^\d+$/.test(runId ?? '') || !jobsFile || !pushJobsFile) { console.error('usage: version cut --commit <sha> --run-id <id> --jobs <file> --push-jobs <file>'); return 2; }
  let jobs, pushJobs, pushStatus, evidenceRun = runId;
  try {
    [jobs, pushJobs] = [jobsFile, pushJobsFile].map(file => JSON.parse(readFileSync(file, 'utf8')).jobs);
    if (option('--push-run')) pushStatus = JSON.parse(readFileSync(option('--push-run'), 'utf8')).status;
    if (jobs?.filter(j => j.name === 'ci-ok').length === 1 && jobs.find(j => j.name === 'ci-ok').conclusion === 'success'
      && isMacosFullSkipped(jobs)) {
      const earlier = readPassingFullRun(readGitHub, commit);
      if (earlier) { jobs = earlier.jobs; evidenceRun = earlier.run.id; }
    }
  } catch (error) { console.error(`version cut: cannot read the job lists: ${error.message}`); return 1; }
  const checks = checksFromJobs(jobs, pushJobs, pushStatus);
  if (!checks.green) { console.log(`no version for ${commit}: ${checks.reason}`); return 0; }
  const fetched = fetchFacts(repo);
  if (!fetched.ok) { console.error(`version cut: ${fetched.err}`); return 1; }
  if (isAncestor(repo, commit, MAIN) !== 0) { console.error(`version cut: ${commit} is not on main`); return 1; }
  // A slow run can end after a later commit's did. Versions follow main, so a newer one must never name an older commit.
  const names = versionNames(repo), newest = newestVersion(names);
  if (newest && isAncestor(repo, commit, `refs/tags/${newest}^{commit}`) === 0) { console.log(`no version for ${commit}: ${newest} already holds it`); return 0; }
  const version = nextVersion(Date.now(), names);
  const evidence = JSON.stringify({ schema: EVIDENCE, commit, checks: 'green', macos: checks.macos, run_id: Number(evidenceRun) });
  const tagged = git(repo, 'tag', '-a', '-m', `Orbit version ${version}`, '-m', evidence, version, commit);
  if (!tagged.ok) { console.error(`version cut: ${tagged.err}`); return 1; }
  const pushed = git(repo, 'push', '--quiet', 'origin', `refs/tags/${version}`);
  if (!pushed.ok) { console.error(`version cut: ${pushed.err}`); return 1; }
  console.log(`cut ${version} on ${commit}`);
  return 0;
}

function main(argv) {
  const repo = process.env.ORBIT_HOME ?? resolve(fileURLToPath(new URL('..', import.meta.url)));
  const [command, ...rest] = argv;
  if (command === undefined) return show(repo);
  if (command === 'cut') return cut(repo, rest);
  if (command === 'target' && rest.every(f => f === '--json' || f === '--no-fetch') && new Set(rest).size === rest.length) {
    return target(repo, rest.includes('--json'), { noFetch: rest.includes('--no-fetch') });
  }
  if ((command === 'eligible' || command === 'revoke') && parseVersion(rest[0])) {
    if (command === 'eligible') return rest.length === 1 || (rest.length === 2 && rest[1] === '--json') ? eligible(repo, rest[0], rest.length === 2) : (console.error(usage), 2);
    const reason = rest[1] === '--reason' && rest[2] && rest.length === 3 ? rest[2] : null;
    if (rest.length > 1 && !reason) { console.error(usage); return 2; }
    return revoke(repo, rest[0], reason);
  }
  console.error(usage);
  return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
