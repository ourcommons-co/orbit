import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INTEGRATION_FINDING_ID_RE,
  majorityAuthor,
  parseIntegrationAnswer,
  rangeKey,
  resolveRangeCommits,
  selectRangeReviewer,
  stableIntegrationFindingId,
} from '../lib/router/seat.mjs';
import {
  INTEGRATION_REVIEW_FILE,
  INTEGRATION_REVIEW_LOG_FILE,
  INTEGRATION_REVIEW_MD_FILE,
  inspectIntegrationReview,
  landedMembersByDrain,
  planIntegrationReviewTrigger,
} from '../ops/drain_integration_review.mjs';
import { collectPmSnapshot, renderPmStatus } from '../lib/pm-snapshot.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { drainProject } from './helpers/drain-fixture.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const REVIEW_SCRIPT = join(ROOT, 'ops', 'drain_integration_review.mjs');
const ROUTER_SCRIPT = join(ROOT, 'ops', 'router.mjs');
const PM_SCRIPT = join(ROOT, 'ops', 'pm.mjs');

const report = (r) => JSON.parse(r.stdout);

function writeExecutable(path, content) {
  writeFileSync(path, content);
  chmodSync(path, 0o755);
}

function readJsonl(file) {
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8').trim();
  return text ? text.split('\n').map((l) => JSON.parse(l)) : [];
}

function enableSeat(main, seat = { enabled: true, useLoadSlot: false }) {
  const file = join(main, '.orbit', 'config.json');
  const cfg = JSON.parse(readFileSync(file, 'utf8'));
  cfg.router = { ...(cfg.router ?? {}), seat };
  writeFileSync(file, `${JSON.stringify(cfg, null, 2)}\n`);
}

function createCodexStub(binDir) {
  writeExecutable(join(binDir, 'codex'), `#!${process.execPath}
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2);
if (args.includes('mcp')) { console.log('[]'); process.exit(0); }
${POLICY_STUB}
const prompt = fs.readFileSync(0, 'utf8');
const cwd = process.cwd();
let canWriteSnapshot = false;
try {
  const probe = path.join(cwd, '.integration-write-probe');
  fs.writeFileSync(probe, 'x');
  fs.unlinkSync(probe);
  canWriteSnapshot = true;
} catch { canWriteSnapshot = false; }
if (process.env.CODEX_LOG) {
  fs.appendFileSync(process.env.CODEX_LOG, JSON.stringify({ args, cwd, prompt, canWriteSnapshot }) + '\\n');
}
const mode = process.env.CODEX_MODE || 'findings';
if (mode === 'fail') {
  console.error('codex reviewer crashed intentionally');
  process.exit(1);
}
if (mode === 'invalid') {
  console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'not valid json' } }));
  console.log(JSON.stringify({ type: 'turn.completed', cost_usd: 0.04 }));
  process.exit(0);
}
const prsFromPrompt = [...new Set([...prompt.matchAll(/PR #(\\d+)/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);
const answer = mode === 'clean' ? {
  verdict: 'clean',
  summary: 'No cross-PR integration issues found.',
  findings: [],
} : {
  verdict: 'findings',
  summary: 'Two landed members duplicate helper logic across PRs.',
  findings: [{
    severity: 'medium',
    category: 'duplication',
    file: 'src/caller.mjs',
    line: 2,
    member_prs: prsFromPrompt.slice(0, 2),
    title: 'Inconsistent contract between landed members',
    detail: 'Member PRs introduced incompatible assumptions across shared interfaces.',
    evidence: 'Combined diff inspection',
  }],
};
const cost = process.env.CODEX_COST !== undefined ? Number(process.env.CODEX_COST) : 0.05;
console.log(JSON.stringify({ type: 'turn.started' }));
console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: JSON.stringify(answer) } }));
console.log(JSON.stringify({ type: 'turn.completed', cost_usd: cost }));
`);
}

function createClaudeStub(binDir) {
  writeExecutable(join(binDir, 'claude'), `#!${process.execPath}
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2);
const prompt = fs.readFileSync(0, 'utf8');
const cwd = process.cwd();
let canWriteSnapshot = false;
try {
  const probe = path.join(cwd, '.integration-write-probe');
  fs.writeFileSync(probe, 'x');
  fs.unlinkSync(probe);
  canWriteSnapshot = true;
} catch { canWriteSnapshot = false; }
if (process.env.CLAUDE_LOG) {
  fs.appendFileSync(process.env.CLAUDE_LOG, JSON.stringify({ args, cwd, prompt, canWriteSnapshot }) + '\\n');
}
const mode = process.env.CLAUDE_MODE || 'findings';
if (mode === 'fail') {
  console.error('claude reviewer crashed intentionally');
  process.exit(1);
}
if (mode === 'invalid') {
  console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, structured_output: { verdict: 'unknown', findings: [] }, total_cost_usd: 0.04 }));
  process.exit(0);
}
const prsFromPrompt = [...new Set([...prompt.matchAll(/PR #(\\d+)/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);
const answer = mode === 'clean' ? {
  verdict: 'clean',
  summary: 'Combined changes are consistent.',
  findings: [],
} : {
  verdict: 'findings',
  summary: 'Cross-PR contract mismatch between landed members.',
  findings: [{
    severity: 'high',
    category: 'contract',
    file: 'src/caller.mjs',
    line: 1,
    member_prs: prsFromPrompt.slice(0, 2),
    title: 'Caller still expects old contract field',
    detail: 'PR 1 renamed the exported field while PR 2 still reads the old name.',
    evidence: 'src/caller.mjs:1',
  }],
};
const cost = process.env.CLAUDE_COST !== undefined ? Number(process.env.CLAUDE_COST) : 0.05;
console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, structured_output: answer, total_cost_usd: cost }));
`);
}

function createMirrorStub(binDir) {
  writeExecutable(join(binDir, 'mirror'), `#!${process.execPath}
console.error('mirror must never be invoked as an integration reviewer');
process.exit(1);
`);
}

function makeRangeRepoFixture(t, { seatConfig = { enabled: true, useLoadSlot: false }, binaries = ['codex', 'claude', 'mirror'] } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-intrev-')));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
  const home = join(root, 'home');
  const bin = join(root, 'bin');
  const repo = join(root, 'repo');
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  mkdirSync(repo, { recursive: true });

  if (binaries.includes('codex')) createCodexStub(bin);
  if (binaries.includes('claude')) createClaudeStub(bin);
  if (binaries.includes('mirror')) createMirrorStub(bin);

  const gitEnv = hermeticEnv({
    HOME: home,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  });
  const git = (args) => {
    const r = spawnExited('git', ['-c', 'commit.gpgsign=false', ...args], { cwd: repo, env: gitEnv, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
    return r.stdout.trim();
  };

  git(['init', '-q', '-b', 'main']); hermeticGit(repo, { env: gitEnv });
  adoptFixture(repo, {
    base: 'main',
    backlog: true,
    chain: false,
    adapter: false,
    extra: { router: { seat: seatConfig } },
  });
  writeFileSync(join(repo, '.gitignore'), '.orbit/router/\n.orbit/drain/\n.orbit/dispatch/\n');
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'scripts'), { recursive: true });
  mkdirSync(join(repo, 'docs', 'backlog'), { recursive: true });
  writeExecutable(join(repo, 'scripts', 'backlog.sh'), '#!/bin/sh\nexit 0\n');
  writeFileSync(join(repo, 'src', 'contract.mjs'), 'export const payload = () => ({ oldName: 1 });\n');
  writeFileSync(join(repo, 'src', 'caller.mjs'), 'import { payload } from "./contract.mjs";\nexport const read = () => payload().oldName;\n');
  writeFileSync(join(repo, 'src', 'unrelated.mjs'), 'export const unrelated = 0;\n');
  writeFileSync(join(repo, 'docs', 'backlog', 't-101.md'), `---
id: T-101
title: Rename contract field
status: TODO
owner: agent
stream: implement
kind: feature
points: 2
acceptance_criteria:
  - id: AC1
    text: Rename oldName to newName in contract.
---
Rename payload field.
`);
  writeFileSync(join(repo, 'docs', 'backlog', 't-102.md'), `---
id: T-102
title: Extend caller using payload
status: TODO
owner: agent
stream: implement
kind: feature
points: 2
acceptance_criteria:
  - id: AC1
    text: Read payload in caller.
---
Extend caller.
`);
  writeFileSync(join(repo, 'docs', 'backlog', 't-103.md'), `---
id: T-103
title: Add helper formatter
status: TODO
owner: agent
stream: implement
kind: feature
points: 1
acceptance_criteria:
  - id: AC1
    text: Add formatter helper.
---
Format helper.
`);
  git(['add', '-A']);
  git(['commit', '-q', '-m', 'base commit']);
  const baseSha = git(['rev-parse', 'HEAD']);

  const mergeBranch = (branch, files, commitMsg, mergeMsg) => {
    git(['checkout', '-q', '-b', branch]);
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(dirname(join(repo, rel)), { recursive: true });
      writeFileSync(join(repo, rel), text);
    }
    git(['add', '-A']);
    git(['commit', '-q', '-m', commitMsg]);
    const branchHead = git(['rev-parse', 'HEAD']);
    git(['checkout', '-q', 'main']);
    git(['merge', '-q', '--no-ff', branch, '-m', mergeMsg]);
    const mergeSha = git(['rev-parse', 'HEAD']);
    return { branchHead, mergeSha };
  };

  const codexLog = join(root, 'codex.jsonl');
  const claudeLog = join(root, 'claude.jsonl');
  const env = withoutOrbitEnv({
    ...hermeticEnv({ HOME: home }),
    PATH: `${bin}${delimiter}${dirname(process.execPath)}${delimiter}/usr/bin:/bin`,
    CODEX_LOG: codexLog,
    CLAUDE_LOG: claudeLog,
  });

  return { root, home, bin, repo, baseSha, git, mergeBranch, codexLog, claudeLog, env };
}

// ── Pure rule tests (AC1, AC2) ──

test('AC1 pure rules: planIntegrationReviewTrigger starts only on non-signal end with seat on and 2+ landed members', () => {
  for (const endedBy of ['drained', 'stop', 'hard-limit', 'paid-bound', 'initiative-missing']) {
    assert.deepEqual(
      planIntegrationReviewTrigger({ endedBy, seatEnabled: true, landedCount: 2 }),
      { start: true, reason: 'eligible' },
      `starts for ended_by=${endedBy}`,
    );
  }
  assert.deepEqual(planIntegrationReviewTrigger({ endedBy: 'signal', seatEnabled: true, landedCount: 3 }), { start: false, reason: 'signal' });
  assert.deepEqual(planIntegrationReviewTrigger({ endedBy: 'drained', seatEnabled: false, landedCount: 3 }), { start: false, reason: 'seat-disabled' });
  assert.deepEqual(planIntegrationReviewTrigger({ endedBy: 'drained', seatEnabled: true, landedCount: 1 }), { start: false, reason: 'fewer-than-two-landed' });
  assert.deepEqual(planIntegrationReviewTrigger({ endedBy: 'drained', seatEnabled: true, landedCount: 0 }), { start: false, reason: 'fewer-than-two-landed' });

  // Tasks DONE before the drain started (attempts: 0) do not count as landed by this drain.
  const landed = landedMembersByDrain({
    attempts: [{ task: 'T-1', outcome: 'landed', branch: 'feat/t-1', provider: 'claude' }],
    report: { landed: [{ id: 'T-0', attempts: 0 }, { id: 'T-1', attempts: 1 }] },
  });
  assert.deepEqual(landed.map((m) => m.task), ['T-1']);
});

test('AC1 pure rules: majorityAuthor and selectRangeReviewer exclude majority authoring provider, Mirror, and nested Codex', () => {
  const avail = { claude: true, codex: true, antigravity: false, mirror: true };

  // Majority Claude (2 Claude, 1 Codex) -> Codex reviewer
  const cMaj = selectRangeReviewer({ authors: ['claude', 'claude', 'codex'], available: avail, platform: 'linux' });
  assert.equal(cMaj.ok, true);
  assert.equal(cMaj.harness, 'codex');
  assert.equal(cMaj.provider, 'openai');
  assert.equal(cMaj.authors.majority_provider, 'anthropic');

  // Majority Codex (2 Codex, 1 Claude) -> Claude reviewer
  const oMaj = selectRangeReviewer({ authors: ['codex', 'codex', 'claude'], available: avail, platform: 'linux' });
  assert.equal(oMaj.ok, true);
  assert.equal(oMaj.harness, 'claude');
  assert.equal(oMaj.provider, 'anthropic');
  assert.equal(oMaj.authors.majority_provider, 'openai');

  // Same-provider explicit reviewer refused
  const same = selectRangeReviewer({ authors: ['claude', 'claude'], requestedReviewer: 'claude', available: avail, platform: 'linux' });
  assert.equal(same.ok, false);
  assert.equal(same.code, 'no-eligible-reviewer');

  // Majority Claude with only Claude available -> unavailable (no-eligible-reviewer)
  const none = selectRangeReviewer({ authors: ['claude', 'claude'], available: { claude: true, codex: false, antigravity: false }, platform: 'linux' });
  assert.equal(none.ok, false);
  assert.equal(none.code, 'no-eligible-reviewer');

  // Majority Claude inside Codex sandbox -> Codex refused, falls back to Antigravity on darwin when ready, else unavailable
  const nestedFail = selectRangeReviewer({ authors: ['claude', 'claude'], available: avail, env: { CODEX_SANDBOX: '1' }, platform: 'linux' });
  assert.equal(nestedFail.ok, false);
  assert.equal(nestedFail.code, 'no-eligible-reviewer');
  const nestedAgy = selectRangeReviewer({ authors: ['claude', 'claude'], available: { ...avail, antigravity: true }, env: { CODEX_THREAD_ID: 't-1' }, platform: 'darwin' });
  assert.equal(nestedAgy.ok, true);
  assert.equal(nestedAgy.harness, 'antigravity');

  // Mirror refused as reviewer, Mirror-authored work reviewed by Claude/Codex
  const mirrorRefused = selectRangeReviewer({ authors: ['claude', 'claude'], requestedReviewer: 'mirror', available: avail, platform: 'linux' });
  assert.equal(mirrorRefused.ok, false);
  assert.equal(mirrorRefused.code, 'no-eligible-reviewer');
  const mirrorWork = selectRangeReviewer({ authors: ['mirror', 'mirror'], available: avail, platform: 'linux' });
  assert.equal(mirrorWork.ok, true);
  assert.equal(mirrorWork.harness, 'claude');

  // Exact tie (1 Claude, 1 Codex): prefers third provider when available, else eligible reviewer
  const tieAgy = selectRangeReviewer({ authors: ['claude', 'codex'], available: { claude: true, codex: true, antigravity: true }, platform: 'darwin' });
  assert.equal(tieAgy.ok, true);
  assert.equal(tieAgy.harness, 'antigravity');
  assert.equal(majorityAuthor(['claude', 'codex']).majority_provider, null);

  // Unknown authors fail closed
  const unk = selectRangeReviewer({ authors: [null, undefined], available: avail, platform: 'linux' });
  assert.equal(unk.ok, false);
  assert.equal(unk.code, 'author-unknown');
});

test('AC2 pure rules: stableIntegrationFindingId and parseIntegrationAnswer enforce structured findings and member_prs', () => {
  const baseSha = 'a'.repeat(40);
  const headSha = 'b'.repeat(40);
  const id1 = stableIntegrationFindingId({ baseSha, headSha, category: 'contract', file: 'src/a.mjs', line: 10, memberPrs: [102, 101], title: 'Mismatch' });
  const id2 = stableIntegrationFindingId({ baseSha, headSha, category: 'contract', file: 'src/a.mjs', line: 10, memberPrs: [101, 102], title: '  mismatch ' });
  assert.match(id1, INTEGRATION_FINDING_ID_RE);
  assert.equal(id1, id2, 'member PR order and whitespace do not change stable finding id');

  const knownMemberPrs = new Set([101, 102]);
  const memberTaskByPr = new Map([[101, 'T-101'], [102, 'T-102']]);
  const ok = parseIntegrationAnswer(JSON.stringify({
    verdict: 'findings',
    summary: 'Found contract drift',
    findings: [{
      severity: 'high',
      category: 'contract',
      file: 'src/caller.mjs',
      line: 2,
      member_prs: [102, 101],
      title: 'Contract drift',
      detail: 'PR #101 renamed field used by PR #102.',
      evidence: 'src/caller.mjs:2',
    }],
  }), { baseSha, headSha, knownMemberPrs, memberTaskByPr });
  assert.equal(ok.ok, true);
  assert.equal(ok.verdict, 'findings');
  assert.match(ok.findings[0].id, INTEGRATION_FINDING_ID_RE);
  assert.deepEqual(ok.findings[0].member_prs, [101, 102]);
  assert.deepEqual(ok.findings[0].member_tasks, ['T-101', 'T-102']);

  // Hallucinated PR number outside the drain's landed members is rejected
  const hallucinated = parseIntegrationAnswer(JSON.stringify({
    verdict: 'findings',
    summary: 'Bad PR',
    findings: [{ severity: 'low', category: 'other', file: null, line: null, member_prs: [999], title: 'X', detail: 'Y', evidence: null }],
  }), { baseSha, headSha, knownMemberPrs });
  assert.equal(hallucinated.ok, false);
  assert.equal(hallucinated.code, 'reviewer-output-invalid');

  // Empty findings with verdict 'findings' is rejected
  const emptyFindings = parseIntegrationAnswer(JSON.stringify({ verdict: 'findings', summary: 'none', findings: [] }), { baseSha, headSha, knownMemberPrs });
  assert.equal(emptyFindings.ok, false);
  assert.equal(emptyFindings.code, 'reviewer-output-invalid');

  // Clean with zero findings succeeds
  const clean = parseIntegrationAnswer(JSON.stringify({ verdict: 'clean', summary: 'ok', findings: [] }), { baseSha, headSha, knownMemberPrs });
  assert.equal(clean.ok, true);
  assert.equal(clean.verdict, 'clean');
  assert.deepEqual(clean.findings, []);
});

// ── AC1 end-to-end trigger tests through `orbit drain` child process ──

test('AC1: drain end trigger starts detached integration review only when seat is on, 2+ members landed, and ended_by !== signal', async (t) => {
  await t.test('seat on + 2 landed members + drained: starts detached integration review without changing exit code or report', async (t) => {
    const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }] });
    enableSeat(p.main, { enabled: true, useLoadSlot: false });
    p.git('-C', p.main, 'add', '.orbit/config.json');
    p.git('-C', p.main, 'commit', '-q', '-m', 'enable seat');
    p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
    const startBase = p.git('-C', p.main, 'rev-parse', 'HEAD');

    const r = await p.recording(['--json']).done;
    assert.equal(r.status, 0, r.stderr);
    const rep = report(r);
    assert.equal(rep.complete, true);
    assert.equal(rep.ended_by, 'drained');
    const meta = p.json('drain.json');
    assert.equal(meta.base_sha, startBase);
    assert.ok(meta.ended_base_sha && meta.ended_base_sha !== startBase);

    const spawned = p.spawned();
    assert.equal(spawned.length, 1);
    assert.equal(spawned[0].bin, process.execPath);
    assert.equal(spawned[0].cwd, p.main);
    assert.equal(spawned[0].detached, true);
    assert.equal(spawned[0].args[0], REVIEW_SCRIPT);
    assert.ok(spawned[0].args.includes('--drain'));
    assert.ok(spawned[0].args.includes(p.en.toLowerCase()));
    assert.ok(spawned[0].args.includes(startBase));
    assert.ok(spawned[0].args.includes(meta.ended_base_sha));
    assert.match(readFileSync(join(p.dir, INTEGRATION_REVIEW_LOG_FILE), 'utf8'), /ended \(drained\): starting integration review \(2 landed member\(s\)\)/);
  });

  await t.test('seat on + 2 landed members + ended_by stop: still starts detached integration review', async (t) => {
    const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c', deps: ['a', 'b'] }] });
    enableSeat(p.main, { enabled: true, useLoadSlot: false });
    p.git('-C', p.main, 'add', '.orbit/config.json');
    p.git('-C', p.main, 'commit', '-q', '-m', 'enable seat');
    p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
    // Hold b slightly so we can drop STOP once a and b are live, then release b so a and b land and c is stopped.
    p.plan({ b: [{ hold: 'release-b' }] });
    const run = p.recording(['--json']);
    await p.reported('a', 'landed');
    writeFileSync(join(p.dir, 'STOP'), '');
    p.put('release-b');
    const r = await run.done;
    assert.equal(r.status, 1, r.stderr);
    const rep = report(r);
    assert.equal(rep.ended_by, 'stop');
    assert.equal(rep.counts.landed, 2);
    const spawned = p.spawned();
    assert.equal(spawned.length, 1);
    assert.equal(spawned[0].args[0], REVIEW_SCRIPT);
    assert.ok(spawned[0].args.includes('stop'));
  });

  await t.test('seat off + 2 landed members: starts nothing', async (t) => {
    const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }] });
    const r = await p.recording(['--json']).done;
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(p.spawned(), []);
    assert.equal(existsSync(join(p.dir, INTEGRATION_REVIEW_LOG_FILE)), false);
  });

  await t.test('seat on + fewer than 2 members landed by this drain (1 pre-existing DONE + 1 landed): starts nothing', async (t) => {
    const p = drainProject(t, { tasks: [{ key: 'done0', status: 'DONE' }, { key: 'a' }] });
    enableSeat(p.main, { enabled: true, useLoadSlot: false });
    p.git('-C', p.main, 'add', '.orbit/config.json');
    p.git('-C', p.main, 'commit', '-q', '-m', 'enable seat');
    p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
    const r = await p.recording(['--json']).done;
    assert.equal(r.status, 0, r.stderr);
    assert.equal(report(r).counts.landed, 2, 'total landed includes pre-existing DONE member');
    assert.deepEqual(p.spawned(), [], 'only 1 member was landed by this drain, so nothing starts');
    assert.equal(existsSync(join(p.dir, INTEGRATION_REVIEW_LOG_FILE)), false);
  });

  await t.test('seat on + 2 landed members + ended_by signal: starts nothing', async (t) => {
    const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c', deps: ['a', 'b'] }] });
    enableSeat(p.main, { enabled: true, useLoadSlot: false });
    p.git('-C', p.main, 'add', '.orbit/config.json');
    p.git('-C', p.main, 'commit', '-q', '-m', 'enable seat');
    p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
    p.plan({ c: [{ hold: 'never-released' }] });
    const run = p.recording(['--json']);
    await p.until(() => p.attempts().some((a) => a.task === p.ids.c && a.outcome === 'live'), 'c live after a and b landed');
    run.child.kill('SIGTERM');
    const r = await run.done;
    assert.equal(report(r).ended_by, 'signal');
    assert.deepEqual(p.spawned(), []);
    assert.equal(existsSync(join(p.dir, INTEGRATION_REVIEW_LOG_FILE)), false);
  });

  await t.test('spawn failure never holds the end up or changes the exit code or report', async (t) => {
    const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }] });
    enableSeat(p.main, { enabled: true, useLoadSlot: false });
    p.git('-C', p.main, 'add', '.orbit/config.json');
    p.git('-C', p.main, 'commit', '-q', '-m', 'enable seat');
    p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
    const r = await p.recording(['--json'], { DRAIN_SPAWN_FAILS: 'spawn boom' }).done;
    assert.equal(r.status, 0, r.stderr);
    assert.equal(report(r).complete, true);
    assert.match(r.stderr, /integration-review not started: spawn boom/);
  });
});

// ── AC1 + AC2 end-to-end real detached execution through `orbit drain` ──

test('AC1 + AC2: real orbit drain end runs detached integration review on cross-provider reviewer and writes .json/.md idempotently', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }] });
  enableSeat(p.main, { enabled: true, useLoadSlot: false });
  p.git('-C', p.main, 'add', '.orbit/config.json');
  p.git('-C', p.main, 'commit', '-q', '-m', 'enable seat');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);

  const reviewerBin = join(p.base, 'reviewer-bin');
  mkdirSync(reviewerBin, { recursive: true });
  createCodexStub(reviewerBin);
  createClaudeStub(reviewerBin);
  const codexLog = join(p.base, 'codex.jsonl');
  const claudeLog = join(p.base, 'claude.jsonl');

  const extraEnv = {
    PATH: `${join(p.base, 'stub-bin')}${delimiter}${reviewerBin}${delimiter}${p.env.PATH}`,
    CODEX_LOG: codexLog,
    CLAUDE_LOG: claudeLog,
    CODEX_MODE: 'findings',
  };

  // Both members are authored by claude (drain default), so the integration review must pick codex (openai).
  const r = await p.drain(['--json', '--provider', 'claude'], extraEnv);
  assert.equal(r.status, 0, r.stderr);
  const rep = report(r);
  assert.equal(rep.complete, true);

  const jsonPath = join(p.dir, INTEGRATION_REVIEW_FILE);
  const mdPath = join(p.dir, INTEGRATION_REVIEW_MD_FILE);
  const lockDir = join(p.dir, '.integration-review.lock');
  await p.until(() => existsSync(jsonPath) && existsSync(mdPath) && !existsSync(lockDir), 'detached integration review to finish');

  const rec = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const md = readFileSync(mdPath, 'utf8');
  assert.equal(rec.version, 1);
  assert.equal(rec.drain, p.en.toLowerCase());
  assert.equal(rec.verdict, 'findings');
  assert.equal(rec.hidden, false);
  assert.equal(rec.holds_nothing, true);
  assert.equal(rec.reviewer.harness, 'codex');
  assert.equal(rec.reviewer.provider, 'openai');
  assert.equal(rec.authors.majority_provider, 'anthropic');
  assert.equal(rec.members.length, 2);
  assert.equal(rec.findings.length, 1);
  assert.match(rec.findings[0].id, INTEGRATION_FINDING_ID_RE);
  assert.equal(rec.findings[0].member_prs.length, 2);
  assert.match(md, new RegExp(rec.findings[0].id));
  assert.match(md, new RegExp(`#${rec.findings[0].member_prs[0]}`));

  // Verify codex ran read-only on a frozen snapshot and claude was never called.
  const codexCalls = readJsonl(codexLog);
  assert.equal(codexCalls.length, 1);
  assert.equal(codexCalls[0].canWriteSnapshot, false, 'reviewer snapshot must be read-only');
  assert.equal(readJsonl(claudeLog).length, 0, 'majority authoring provider (claude) must not review');

  // Repeat rule (AC2): asking again for the exact same range returns the first record without invoking a reviewer.
  const again = spawnExited(process.execPath, [REVIEW_SCRIPT, '--drain', p.en.toLowerCase(), '--dir', p.dir, '--json'], {
    cwd: p.main,
    env: { ...p.env, ...extraEnv },
    encoding: 'utf8',
    timeout: 30_000,
  });
  assert.equal(again.status, 0, again.stderr);
  const againJson = JSON.parse(again.stdout);
  assert.equal(againJson.cached, true);
  assert.equal(againJson.recorded_at, rec.recorded_at);
  assert.deepEqual(againJson.findings, rec.findings);
  assert.equal(readJsonl(codexLog).length, 1, 'repeat ask for same range must not invoke reviewer again');
});

// ── AC1 + AC2 range restriction to landed members' merge commits & majority-Codex pairing via `orbit router seat run --range` ──

test('AC1 + AC2: range review restricts diff strictly to landed member merge commits, excludes unrelated commits, and pairs against majority Codex', (t) => {
  const f = makeRangeRepoFixture(t);
  const m1 = f.mergeBranch(
    'feat/t-101',
    { 'src/contract.mjs': 'export const payload = () => ({ newName: 1 });\n' },
    'rename contract field',
    'Merge pull request #101 from org/feat/t-101',
  );
  const unrelated = f.mergeBranch(
    'chore/unrelated-999',
    { 'src/unrelated.mjs': 'export const UNRELATED_NOISE_MARKER_999 = true;\n' },
    'unrelated change in middle of drain',
    'Merge pull request #999 from org/chore/unrelated-999',
  );
  const m2 = f.mergeBranch(
    'feat/t-102',
    { 'src/caller.mjs': 'import { payload } from "./contract.mjs";\nexport const read = () => payload().oldName + 1;\n' },
    'extend caller using oldName',
    'Merge pull request #102 from org/feat/t-102',
  );
  const m3 = f.mergeBranch(
    'feat/t-103',
    { 'src/format.mjs': 'export const fmt = (v) => String(v);\n' },
    'add helper formatter',
    'Merge pull request #103 from org/feat/t-103',
  );

  // Verify pure commit restriction excludes the unrelated PR #999 merge commit.
  const members = [
    { task: 'T-101', pr: 101, branch: 'feat/t-101', author: 'codex', merge_commit: m1.mergeSha, head_sha: m1.branchHead },
    { task: 'T-102', pr: 102, branch: 'feat/t-102', author: 'codex', merge_commit: m2.mergeSha, head_sha: m2.branchHead },
    { task: 'T-103', pr: 103, branch: 'feat/t-103', author: 'claude', merge_commit: m3.mergeSha, head_sha: m3.branchHead },
  ];
  const resolved = resolveRangeCommits({ gitRepoDir: f.repo, baseSha: f.baseSha, headSha: m3.mergeSha, members, env: f.env });
  assert.equal(resolved.ok, true);
  assert.deepEqual(resolved.commits.map((c) => c.sha), [m1.mergeSha, m2.mergeSha, m3.mergeSha]);
  assert.equal(resolved.commits.some((c) => c.sha === unrelated.mergeSha), false, 'unrelated merge commit excluded');

  // Drive through `orbit router seat run --range` CLI: 2 Codex + 1 Claude -> majority Codex -> Claude reviews.
  const outFile = join(f.repo, '.orbit', 'drain', 'en-test00000001', INTEGRATION_REVIEW_FILE);
  const cliArgs = [
    ROUTER_SCRIPT, 'seat', 'run',
    '--range', `${f.baseSha}..${m3.mergeSha}`,
    '--drain', 'en-test00000001',
    '--initiative', 'EN-TEST00000001',
    '--out', outFile,
    '--no-load-slot',
    '--json',
    ...members.flatMap((m) => ['--member', JSON.stringify(m)]),
  ];
  const r1 = spawnExited(process.execPath, cliArgs, { cwd: f.repo, env: f.env, encoding: 'utf8', timeout: 30_000 });
  assert.equal(r1.status, 0, r1.stderr);
  const rec1 = JSON.parse(r1.stdout);
  assert.equal(rec1.cached, false);
  assert.equal(rec1.verdict, 'findings');
  assert.equal(rec1.reviewer.harness, 'claude');
  assert.equal(rec1.reviewer.provider, 'anthropic');
  assert.equal(rec1.authors.majority_provider, 'openai');
  assert.deepEqual(rec1.range.commits, [m1.mergeSha, m2.mergeSha, m3.mergeSha]);
  assert.equal(rec1.findings.length, 1);
  assert.match(rec1.findings[0].id, INTEGRATION_FINDING_ID_RE);
  assert.deepEqual(rec1.findings[0].member_prs, [101, 102]);
  assert.equal(existsSync(join(dirname(outFile), INTEGRATION_REVIEW_MD_FILE)), true);

  // Reviewer prompt must include landed members' diffs and completely exclude the unrelated commit's diff.
  const claudeCalls = readJsonl(f.claudeLog);
  assert.equal(claudeCalls.length, 1);
  assert.equal(readJsonl(f.codexLog).length, 0);
  assert.match(claudeCalls[0].prompt, /newName/);
  assert.match(claudeCalls[0].prompt, /oldName \+ 1/);
  assert.doesNotMatch(claudeCalls[0].prompt, /UNRELATED_NOISE_MARKER_999/);
  assert.doesNotMatch(claudeCalls[0].prompt, /src\/unrelated\.mjs/);

  // Calling again for the same range returns the first record without calling claude again.
  const r2 = spawnExited(process.execPath, cliArgs, { cwd: f.repo, env: f.env, encoding: 'utf8', timeout: 30_000 });
  assert.equal(r2.status, 0, r2.stderr);
  const rec2 = JSON.parse(r2.stdout);
  assert.equal(rec2.cached, true);
  assert.equal(rec2.recorded_at, rec1.recorded_at);
  assert.equal(readJsonl(f.claudeLog).length, 1);

  // When a new member lands (moving the range), a fresh review runs and replaces the record.
  const m4 = f.mergeBranch(
    'feat/t-104',
    { 'src/extra.mjs': 'export const extra = 4;\n' },
    'add extra helper',
    'Merge pull request #104 from org/feat/t-104',
  );
  const expandedMembers = [
    ...members,
    { task: 'T-104', pr: 104, branch: 'feat/t-104', author: 'codex', merge_commit: m4.mergeSha, head_sha: m4.branchHead },
  ];
  const r3 = spawnExited(process.execPath, [
    ROUTER_SCRIPT, 'seat', 'run',
    '--range', `${f.baseSha}..${m4.mergeSha}`,
    '--drain', 'en-test00000001',
    '--initiative', 'EN-TEST00000001',
    '--out', outFile,
    '--no-load-slot',
    '--json',
    ...expandedMembers.flatMap((m) => ['--member', JSON.stringify(m)]),
  ], { cwd: f.repo, env: { ...f.env, CLAUDE_MODE: 'clean' }, encoding: 'utf8', timeout: 30_000 });
  assert.equal(r3.status, 0, r3.stderr);
  const rec3 = JSON.parse(r3.stdout);
  assert.equal(rec3.cached, false);
  assert.equal(rec3.verdict, 'clean');
  assert.equal(rec3.range.commits.length, 4);
  assert.equal(readJsonl(f.claudeLog).length, 2, 'new range triggers a fresh review');
});

// ── AC2 failure modes: failed reviewer, missing base commit, unreadable record ──

test('AC2 failure modes: reviewer failure, missing base commit, and unreadable record', (t) => {
  const f = makeRangeRepoFixture(t);
  const m1 = f.mergeBranch('feat/t-101', { 'src/contract.mjs': 'export const payload = () => ({ a: 1 });\n' }, 't101', 'Merge pull request #101 from org/feat/t-101');
  const m2 = f.mergeBranch('feat/t-102', { 'src/caller.mjs': 'export const read = () => 2;\n' }, 't102', 'Merge pull request #102 from org/feat/t-102');
  const members = [
    { task: 'T-101', pr: 101, author: 'claude', merge_commit: m1.mergeSha },
    { task: 'T-102', pr: 102, author: 'claude', merge_commit: m2.mergeSha },
  ];

  // 1. Reviewer fails (subprocess exits 1) -> recorded unavailable with reason in both .json and .md
  const failOut = join(f.root, 'fail-drain', INTEGRATION_REVIEW_FILE);
  const rFail = spawnExited(process.execPath, [
    ROUTER_SCRIPT, 'seat', 'run',
    '--range', `${f.baseSha}..${m2.mergeSha}`,
    '--drain', 'en-fail',
    '--out', failOut,
    '--no-load-slot',
    '--json',
    ...members.flatMap((m) => ['--member', JSON.stringify(m)]),
  ], { cwd: f.repo, env: { ...f.env, CODEX_MODE: 'fail' }, encoding: 'utf8', timeout: 30_000 });
  assert.equal(rFail.status, 0, rFail.stderr);
  const failRec = JSON.parse(rFail.stdout);
  assert.equal(failRec.verdict, 'unavailable');
  assert.equal(failRec.unavailable_reason.code, 'reviewer-failed');
  assert.match(failRec.unavailable_reason.detail, /crashed intentionally|exited 1/i);
  assert.match(readFileSync(join(dirname(failOut), INTEGRATION_REVIEW_MD_FILE), 'utf8'), /unavailable/i);

  // 1b. Reviewer outputs invalid JSON / exceeds spend cap -> recorded unavailable with exact reason code
  const invalidOut = join(f.root, 'invalid-drain', INTEGRATION_REVIEW_FILE);
  const rInvalid = spawnExited(process.execPath, [
    ROUTER_SCRIPT, 'seat', 'run',
    '--range', `${f.baseSha}..${m2.mergeSha}`,
    '--drain', 'en-invalid',
    '--out', invalidOut,
    '--no-load-slot',
    '--json',
    ...members.flatMap((m) => ['--member', JSON.stringify(m)]),
  ], { cwd: f.repo, env: { ...f.env, CODEX_MODE: 'invalid' }, encoding: 'utf8', timeout: 30_000 });
  assert.equal(rInvalid.status, 0, rInvalid.stderr);
  assert.equal(JSON.parse(rInvalid.stdout).verdict, 'unavailable');
  assert.equal(JSON.parse(rInvalid.stdout).unavailable_reason.code, 'reviewer-output-invalid');

  const spendOut = join(f.root, 'spend-drain', INTEGRATION_REVIEW_FILE);
  const rSpend = spawnExited(process.execPath, [
    ROUTER_SCRIPT, 'seat', 'run',
    '--range', `${f.baseSha}..${m2.mergeSha}`,
    '--drain', 'en-spend',
    '--out', spendOut,
    '--no-load-slot',
    '--json',
    ...members.flatMap((m) => ['--member', JSON.stringify(m)]),
  ], { cwd: f.repo, env: { ...f.env, CODEX_COST: '2.50' }, encoding: 'utf8', timeout: 30_000 });
  assert.equal(rSpend.status, 0, rSpend.stderr);
  assert.equal(JSON.parse(rSpend.stdout).verdict, 'unavailable');
  assert.equal(JSON.parse(rSpend.stdout).unavailable_reason.code, 'spend-cap');

  // 2. Range whose base commit is gone -> recorded unavailable (range-unreadable) without calling reviewer
  const beforeCalls = readJsonl(f.codexLog).length;
  const missingOut = join(f.root, 'missing-base', INTEGRATION_REVIEW_FILE);
  const missingBase = 'deadbeef'.repeat(5);
  const rMissing = spawnExited(process.execPath, [
    ROUTER_SCRIPT, 'seat', 'run',
    '--range', `${missingBase}..${m2.mergeSha}`,
    '--drain', 'en-missing',
    '--out', missingOut,
    '--no-load-slot',
    '--json',
    ...members.flatMap((m) => ['--member', JSON.stringify(m)]),
  ], { cwd: f.repo, env: f.env, encoding: 'utf8', timeout: 30_000 });
  assert.equal(rMissing.status, 0, rMissing.stderr);
  const missingRec = JSON.parse(rMissing.stdout);
  assert.equal(missingRec.verdict, 'unavailable');
  assert.equal(missingRec.unavailable_reason.code, 'range-unreadable');
  assert.match(missingRec.unavailable_reason.detail, /deadbeef/);
  assert.equal(readJsonl(f.codexLog).length, beforeCalls, 'no reviewer invoked when base commit is gone');
  assert.equal(existsSync(join(dirname(missingOut), INTEGRATION_REVIEW_MD_FILE)), true);

  // Repeat ask for the same missing-base range returns the first unavailable record
  const rMissingAgain = spawnExited(process.execPath, [
    ROUTER_SCRIPT, 'seat', 'run',
    '--range', `${missingBase}..${m2.mergeSha}`,
    '--drain', 'en-missing',
    '--out', missingOut,
    '--no-load-slot',
    '--json',
    ...members.flatMap((m) => ['--member', JSON.stringify(m)]),
  ], { cwd: f.repo, env: f.env, encoding: 'utf8', timeout: 30_000 });
  assert.equal(rMissingAgain.status, 0, rMissingAgain.stderr);
  assert.equal(JSON.parse(rMissingAgain.stdout).cached, true);

  // 3. Unreadable / corrupt record on disk -> refused (exit 2) without clobbering corrupt file
  const corruptDir = join(f.root, 'corrupt-drain');
  mkdirSync(corruptDir, { recursive: true });
  const corruptFile = join(corruptDir, INTEGRATION_REVIEW_FILE);
  writeFileSync(corruptFile, '{not valid json');
  assert.equal(inspectIntegrationReview(corruptDir).status, 'unreadable');
  const rCorrupt = spawnExited(process.execPath, [
    ROUTER_SCRIPT, 'seat', 'run',
    '--range', `${f.baseSha}..${m2.mergeSha}`,
    '--drain', 'en-corrupt',
    '--out', corruptFile,
    '--no-load-slot',
    '--json',
    ...members.flatMap((m) => ['--member', JSON.stringify(m)]),
  ], { cwd: f.repo, env: f.env, encoding: 'utf8', timeout: 30_000 });
  assert.equal(rCorrupt.status, 2);
  assert.match(rCorrupt.stderr, /corrupt integration-review record/);
  assert.equal(readFileSync(corruptFile, 'utf8'), '{not valid json', 'corrupt file preserved');
});

// ── AC3: `orbit pm status --json` Needs you items from fixture records ──

test('AC3: orbit pm status --json reports integration-review for findings, none for clean, and separate low items for unavailable/unreadable', async (t) => {
  const f = makeRangeRepoFixture(t);
  const stateDir = join(f.root, 'state');
  const makeCompleteDrain = (id, recordContent) => {
    const dir = join(stateDir, 'drain', id);
    mkdirSync(dir, { recursive: true });
    const ended = '2026-12-07T01:00:00.000Z';
    writeFileSync(join(dir, 'drain.json'), JSON.stringify({ id, initiative: id.toUpperCase(), started: '2026-12-07T00:00:00.000Z', ended, ended_by: 'drained', pid: null }));
    writeFileSync(join(dir, 'report.json'), JSON.stringify({
      drain: id, initiative: { id: id.toUpperCase(), title: 'Fixture' }, ended, ended_by: 'drained', complete: true,
      counts: { members: 2, folded_in: 0, landed: 2, blocked: 0, failed: 0, pending: 0 },
      landed: [], blocked: [], failed: [], pending: [],
    }));
    const file = join(dir, INTEGRATION_REVIEW_FILE);
    if (typeof recordContent === 'string') writeFileSync(file, recordContent);
    else writeFileSync(file, JSON.stringify(recordContent, null, 2));
    return file;
  };

  const baseRecord = (drain, overrides) => ({
    version: 1,
    drain,
    initiative: drain.toUpperCase(),
    ended_by: 'drained',
    verdict: 'clean',
    unavailable_reason: null,
    range: { base_sha: 'a'.repeat(40), head_sha: 'b'.repeat(40), commits: ['c'.repeat(40)], key: rangeKey({ baseSha: 'a'.repeat(40), headSha: 'b'.repeat(40), commits: ['c'.repeat(40)] }) },
    members: [],
    authors: { counts_by_provider: { anthropic: 2 }, majority_provider: 'anthropic', majority_harness: 'claude' },
    reviewer: { harness: 'codex', provider: 'openai', model: 'stub', effort: 'high', profile: null },
    summary: '',
    findings: [],
    caps: { max_budget_usd: 1, max_cost_share: 0.1, unit_cost_usd: null, effective_budget_usd: 1, timeout_seconds: 600, observed_cost_usd: 0.05, elapsed_ms: 10 },
    recorded_at: '2026-12-07T01:05:00.000Z',
    hidden: false,
    holds_nothing: true,
    ...overrides,
  });

  const findingsPath = makeCompleteDrain('en-findings01', baseRecord('en-findings01', {
    verdict: 'findings',
    summary: 'Two cross-PR issues found.',
    findings: [
      { id: 'IR-111111111111', severity: 'high', category: 'contract', file: 'src/a.mjs', line: 1, member_prs: [101, 102], title: 'First', detail: 'Detail 1', evidence: null },
      { id: 'IR-222222222222', severity: 'medium', category: 'duplication', file: 'src/b.mjs', line: 2, member_prs: [101, 102], title: 'Second', detail: 'Detail 2', evidence: null },
    ],
  }));
  makeCompleteDrain('en-clean00001', baseRecord('en-clean00001', {
    verdict: 'clean',
    summary: 'All clean.',
    findings: [],
  }));
  const unavailablePath = makeCompleteDrain('en-unavail001', baseRecord('en-unavail001', {
    verdict: 'unavailable',
    reviewer: null,
    unavailable_reason: { code: 'no-eligible-reviewer', detail: 'codex binary missing on PATH' },
  }));
  const unreadablePath = makeCompleteDrain('en-corrupt001', '{corrupt json');

  const env = {
    ...withoutOrbitEnv(hermeticEnv({ HOME: f.home })),
    PATH: f.env.PATH,
    ORBIT_STATE_DIR: stateDir,
    OPS_PROCS: '',
  };

  // Drive through the real `orbit pm status --json --offline` child process.
  const cli = spawnExited(process.execPath, [PM_SCRIPT, 'status', '--offline', '--json'], {
    cwd: f.repo,
    env,
    encoding: 'utf8',
    timeout: 30_000,
  });
  assert.equal(cli.status, 0, cli.stderr);
  const snap = JSON.parse(cli.stdout);

  const findingsItems = snap.needsYou.filter((n) => n.kind === 'integration-review');
  assert.equal(findingsItems.length, 1, 'only the finished review with findings produces an integration-review item');
  assert.equal(findingsItems[0].drain, 'en-findings01');
  assert.equal(findingsItems[0].findings, 2);
  assert.equal(findingsItems[0].record, findingsPath);
  assert.match(findingsItems[0].text, /en-findings01/);
  assert.match(findingsItems[0].text, /2 finding/);
  assert.ok(findingsItems[0].text.includes(findingsPath));

  // Clean drain produces no Needs you item at all.
  assert.equal(snap.needsYou.some((n) => n.text.includes('en-clean00001')), false);

  // Unavailable and unreadable reviews produce separate low items with their reasons.
  const lowItems = snap.needsYou.filter((n) => n.kind === 'integration-review-unavailable');
  assert.equal(lowItems.length, 2);
  const unavailItem = lowItems.find((n) => n.drain === 'en-unavail001');
  assert.ok(unavailItem);
  assert.equal(unavailItem.urgency, 'low');
  assert.equal(unavailItem.record, unavailablePath);
  assert.match(unavailItem.reason, /codex binary missing on PATH/);
  assert.match(unavailItem.text, /codex binary missing on PATH/);

  const corruptItem = lowItems.find((n) => n.drain === 'en-corrupt001');
  assert.ok(corruptItem);
  assert.equal(corruptItem.urgency, 'low');
  assert.equal(corruptItem.code, 'record-unreadable');
  assert.equal(corruptItem.record, unreadablePath);
  assert.match(corruptItem.text, /unreadable/i);

  // Also verify direct collectPmSnapshot + renderPmStatus output matches.
  const direct = await collectPmSnapshot(f.repo, { env, home: f.home, offline: true, skipStatus: true, skipWorktrees: true });
  const rendered = renderPmStatus(direct);
  assert.match(rendered, /\[medium\] drain en-findings01 integration review: 2 finding/);
  assert.match(rendered, /\[low\] drain en-unavail001 integration review unavailable/);
  assert.doesNotMatch(rendered, /en-clean00001/);
});
