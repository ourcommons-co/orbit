// T-MXABF4GBQFU8: PM-started drains run the pre-drain Socrates gate by default, auto-discovering the newest
// review record under <main>/.orbit/pm/critique/ written by `orbit pm critique <EN-id>`, refusing missing,
// stale, same-family, malformed, design-map-injected or unincorporated records and refusing `--skip-socrates`
// (while operator-started drains stay unchanged and resumed drains keep and apply their recorded `started_by`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkSocratesGate,
  findLatestSocratesReview,
  initiativeRevision,
  pickPanelReviewer,
  pmCritiqueDir,
  pmCritiqueRecordPath,
} from '../lib/socrates-incorporation.mjs';
import { startedByOf } from '../ops/drain.mjs';
import { create } from '../ops/backlog_cli.mjs';
import { drainProject, outcomes } from './helpers/drain-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PM_CLI = join(ROOT, 'ops', 'pm.mjs');
const PM_ENV = { ORBIT_SESSION_ROLE: 'pm', ORBIT_PM_PROVIDER: 'claude' };

const report = (r) => JSON.parse(r.stdout);

/** Add stub `codex` and `claude` reviewer binaries + hermetic CODEX_HOME/ideas to a drainProject fixture. */
function withReviewStubs(p) {
  const bin = join(p.base, 'stub-bin');
  const codexHome = join(p.env.HOME, '.codex');
  const ideas = join(p.base, 'ideas');
  mkdirSync(codexHome, { recursive: true });
  mkdirSync(ideas, { recursive: true });
  writeFileSync(join(codexHome, 'config.toml'), '');

  writeFileSync(join(bin, 'codex'), `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('fixture'); process.exit(0); }
if (args.includes('mcp')) { console.log('[]'); process.exit(0); }
if (args[0] === 'login') process.exit(0);
${POLICY_STUB}
fs.readFileSync(0, 'utf8');
if (process.env.STUB_CODEX_FAIL === '1') { console.error('codex stub failed'); process.exit(7); }
console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Codex pre-drain critique.' } }));
`);
  chmodSync(join(bin, 'codex'), 0o755);

  writeFileSync(join(bin, 'claude'), `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('fixture'); process.exit(0); }
if (args[0] === 'auth') process.exit(0);
fs.readFileSync(0, 'utf8');
if (process.env.STUB_CLAUDE_FAIL === '1') { console.error('claude stub failed'); process.exit(9); }
console.log(JSON.stringify({ subtype: 'success', result: 'Claude pre-drain critique.' }));
`);
  chmodSync(join(bin, 'claude'), 0o755);

  const critique = (args = [], extra = {}, target = p.en) => spawnExited(
    process.execPath,
    [PM_CLI, 'critique', target, ...args],
    {
      cwd: p.main,
      env: { ...p.env, CODEX_HOME: codexHome, ORBIT_IDEAS: ideas, ...PM_ENV, ...extra },
      encoding: 'utf8',
      timeout: 60_000,
    },
  );
  return { ...p, codexHome, ideas, critique };
}

/** Add a `spec` block to a fixture task file and commit + push to origin/main. */
function patchTaskFile(p, key, transform, message = `update ${key}`) {
  const id = p.ids[key] ?? key;
  const file = join(p.main, 'backlog', `${id.toLowerCase()}.md`);
  writeFileSync(file, transform(readFileSync(file, 'utf8')));
  p.git('-C', p.main, 'add', '-A');
  p.git('-C', p.main, 'commit', '-q', '-m', message);
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  return file;
}

/**
 * Mint a T- task on the fixture's backlog, typed EN as a feature umbrella is (T-MXAB5A9S9HAV's shape): its members in
 * depends_on and its body, plus a link back to itself, then commit and push. Returns the new id.
 */
function tUmbrella(p, memberKeys, title = 'T umbrella') {
  const members = memberKeys.map((k) => p.ids[k]);
  const { id, file } = create(p.b, { title, dependsOn: members, now: new Date(Date.UTC(2026, 10, 2)) });
  const path = join(p.main, file);
  const links = [id, ...members].map((m) => `- [${m}](${m.toLowerCase()}.md)`).join('\n');
  const text = readFileSync(path, 'utf8').replace('status: TODO\n', 'type: EN\nstatus: TODO\n');
  writeFileSync(path, `${text.trimEnd()}\n\n## Members\n\n${links}\n`);
  p.git('-C', p.main, 'add', '-A');
  p.git('-C', p.main, 'commit', '-q', '-m', `umbrella ${id}`);
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  return id;
}

test('pure helpers: initiativeRevision, pickPanelReviewer, findLatestSocratesReview, and checkSocratesGate PM rules', (t) => {
  const en = { id: 'EN-AAA111222333', title: 'Wave', depends_on: ['T-1', 'T-2', 'T-3'], summary: 'Goal' };
  const t1 = {
    id: 'T-1', title: 'First', status: 'TODO', kind: 'feature', depends_on: [],
    summary: 'Build first.',
    acceptance_criteria: [{ id: 'AC1', covers: 'behaviour-test', text: 'Works', check: { command: 'true', expected_exit: 0 } }],
    spec: { consequence: 'low', effects: { writes: ['lib/a.mjs'] } },
  };
  const t2 = { id: 'T-2', title: 'Second', status: 'TODO', kind: 'feature', depends_on: ['T-1'], summary: 'Build second.', acceptance_criteria: [], spec: { consequence: 'low' } };
  const t3 = { id: 'T-3', title: 'Third', status: 'TODO', kind: 'feature', depends_on: [], summary: 'Build third.', acceptance_criteria: [], spec: { consequence: 'low' } };

  const rev1 = initiativeRevision(en, [t1, t2, t3]);
  assert.match(rev1, /^[a-f0-9]{64}$/);
  assert.equal(initiativeRevision(en, [t3, t1, t2]), rev1, 'member order does not change revision');

  // Execution lifecycle transitions (status DONE, AC done marks, actuals, archived, file) preserve plan revision for resume.
  const t1Landed = {
    ...t1,
    status: 'DONE',
    archived: true,
    file: 'backlog/archive/t-1.md',
    actuals: { harness: 'claude', cost_usd: 1.5 },
    acceptance_criteria: [{ ...t1.acceptance_criteria[0], done: true }],
  };
  assert.equal(initiativeRevision(en, [t1Landed, t2, t3]), rev1);

  // Plan changes (added/removed member, edited spec/summary/title/AC text) produce a new revision.
  assert.notEqual(initiativeRevision(en, [t1, t2]), rev1);
  assert.notEqual(initiativeRevision(en, [t1, t2, { ...t3, summary: 'Changed scope.' }]), rev1);
  assert.notEqual(initiativeRevision(en, [t1, t2, { ...t3, spec: { consequence: 'high' } }]), rev1);
  assert.notEqual(initiativeRevision({ ...en, title: 'Renamed wave' }, [t1, t2, t3]), rev1);

  // pickPanelReviewer prefers Carbon first when cross-family, falls back to other cross-family, returns same-family if alone.
  assert.equal(pickPanelReviewer(['codex', 'claude', 'antigravity'], 'claude', { carbonFirst: true }), 'antigravity');
  assert.equal(pickPanelReviewer(['codex', 'claude', 'antigravity'], 'claude', { carbonFirst: false }), 'codex');
  assert.equal(pickPanelReviewer(['codex', 'claude'], 'claude', { carbonFirst: true }), 'codex');
  assert.equal(pickPanelReviewer(['codex', 'claude'], 'codex', { carbonFirst: true }), 'claude');
  assert.equal(pickPanelReviewer(['claude'], 'claude', { carbonFirst: true }), 'claude');
  assert.equal(pickPanelReviewer(['antigravity', 'codex'], 'antigravity', { carbonFirst: true }), 'codex');

  // checkSocratesGate PM rules: missing record names orbit pm critique <EN-id>; skip refused for PM, accepted for operator.
  const tasks = [t1, t2, t3];
  const pmMissing = checkSocratesGate({ tasks, reviewRecord: null, initiative: en.id, startedBy: 'pm' });
  assert.equal(pmMissing.ok, false);
  assert.equal(pmMissing.code, 'socrates_review_missing');
  assert.match(pmMissing.detail, /orbit pm critique EN-AAA111222333/);

  const pmSkip = checkSocratesGate({ tasks, skip: true, initiative: en.id, startedBy: 'pm' });
  assert.equal(pmSkip.ok, false);
  assert.equal(pmSkip.code, 'skip_forbidden_for_pm');
  assert.equal(checkSocratesGate({ tasks, skip: true, initiative: en.id, startedBy: 'operator' }).ok, true);

  // Revision & initiative validation.
  const stale = checkSocratesGate({
    tasks,
    reviewRecord: { reviewer: 'codex', plan_author: 'claude', design_map_injected: false, initiative: en.id, initiative_revision: '0'.repeat(64) },
    initiative: en.id,
    expectedRevision: rev1,
    requireRevision: true,
    startedBy: 'pm',
  });
  assert.equal(stale.ok, false);
  assert.equal(stale.code, 'stale_review');

  const noRev = checkSocratesGate({
    tasks,
    reviewRecord: { reviewer: 'codex', plan_author: 'claude', design_map_injected: false, initiative: en.id },
    initiative: en.id,
    expectedRevision: rev1,
    requireRevision: true,
    startedBy: 'pm',
  });
  assert.equal(noRev.ok, false);
  assert.equal(noRev.code, 'stale_review');

  const wrongInit = checkSocratesGate({
    tasks,
    reviewRecord: { reviewer: 'codex', plan_author: 'claude', design_map_injected: false, initiative: 'EN-OTHER0000000', initiative_revision: rev1 },
    initiative: en.id,
    expectedRevision: rev1,
    requireRevision: true,
    startedBy: 'pm',
  });
  assert.equal(wrongInit.ok, false);
  assert.equal(wrongInit.code, 'initiative_mismatch');

  const valid = checkSocratesGate({
    tasks,
    reviewRecord: { reviewer: 'antigravity', plan_author: 'claude', design_map_injected: false, initiative: en.id, initiative_revision: rev1, dispositions: [], changed_files: [] },
    initiative: en.id,
    expectedRevision: rev1,
    requireRevision: true,
    startedBy: 'pm',
  });
  assert.equal(valid.ok, true);

  // findLatestSocratesReview: newest by created_at, ignores other initiatives, reports malformed JSON and symlinked dir.
  const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-critique-find-')));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  assert.equal(findLatestSocratesReview(scratch, en.id), null);
  const cDir = pmCritiqueDir(scratch);
  mkdirSync(cDir, { recursive: true });
  writeFileSync(join(cDir, 'en-other0000000.json'), JSON.stringify({ initiative: 'EN-OTHER0000000', created_at: '2026-12-30T00:00:00Z', reviewer: 'codex' }));
  assert.equal(findLatestSocratesReview(scratch, en.id), null);
  writeFileSync(join(cDir, 'en-aaa111222333-old.json'), JSON.stringify({ initiative: en.id, created_at: '2026-12-01T00:00:00Z', reviewer: 'codex', initiative_revision: 'old' }));
  writeFileSync(pmCritiqueRecordPath(scratch, en.id), JSON.stringify({ initiative: en.id, created_at: '2026-12-05T00:00:00Z', reviewer: 'antigravity', initiative_revision: rev1 }));
  const newest = findLatestSocratesReview(scratch, en.id);
  assert.equal(newest.error, null);
  assert.equal(newest.record.reviewer, 'antigravity');
  assert.equal(newest.record.initiative_revision, rev1);

  // Malformed JSON matching the initiative id is reported as an error rather than silently skipped.
  const badRepo = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-critique-bad-')));
  t.after(() => rmSync(badRepo, { recursive: true, force: true }));
  mkdirSync(pmCritiqueDir(badRepo), { recursive: true });
  writeFileSync(pmCritiqueRecordPath(badRepo, en.id), '{not valid json');
  const badFound = findLatestSocratesReview(badRepo, en.id);
  assert.equal(badFound.record, null);
  assert.match(badFound.error, /malformed JSON/);

  // Symlinked critique directory is refused.
  const linkRepo = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-critique-link-')));
  t.after(() => rmSync(linkRepo, { recursive: true, force: true }));
  mkdirSync(join(linkRepo, '.orbit', 'pm'), { recursive: true });
  symlinkSync(cDir, pmCritiqueDir(linkRepo));
  const linkFound = findLatestSocratesReview(linkRepo, en.id);
  assert.equal(linkFound.record, null);
  assert.match(linkFound.error, /not a regular directory/);

  assert.equal(startedByOf({ ORBIT_SESSION_ROLE: 'pm' }), 'pm');
  assert.equal(startedByOf({}), 'operator');
});

test('AC1: PM-started drain enforces pre-drain Socrates gate by default for >=3 members and high-consequence tasks; operator-started drain is unchanged', async (t) => {
  // 1. 3-member initiative from PM session without a review record refuses before any launch (exit 2).
  const p3 = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } });
  const chk = await p3.drain(['--check', '--json'], PM_ENV);
  assert.equal(chk.status, 0, chk.stderr);
  assert.equal(report(chk).socrates_gate.ok, false);
  assert.equal(report(chk).socrates_gate.code, 'socrates_review_missing');
  assert.match(report(chk).socrates_gate.detail, new RegExp(`orbit pm critique ${p3.en}`));

  const refused = await p3.drain(['--json'], PM_ENV);
  assert.equal(refused.status, 2, refused.stderr);
  assert.match(refused.stderr, /socrates_review_missing/);
  assert.match(refused.stderr, new RegExp(`orbit pm critique ${p3.en}`));
  assert.deepEqual(p3.calls(), [], 'nothing launched when gate refuses');
  assert.equal(existsSync(p3.dir), false, 'no drain state written on refusal');

  // 2. Single high-consequence member from PM session without a review record also refuses (exit 2).
  const pHigh = drainProject(t, { tasks: [{ key: 'h' }], pm: { allowDrain: true } });
  patchTaskFile(pHigh, 'h', (text) => text.replace('---\n\n', 'spec:\n  consequence: high\n  effects: { writes: [ops/drain.mjs] }\n---\n\n'));
  const refusedHigh = await pHigh.drain(['--json'], PM_ENV);
  assert.equal(refusedHigh.status, 2, refusedHigh.stderr);
  assert.match(refusedHigh.stderr, /high-consequence/);
  assert.match(refusedHigh.stderr, new RegExp(`orbit pm critique ${pHigh.en}`));
  assert.deepEqual(pHigh.calls(), []);
  assert.equal(existsSync(pHigh.dir), false);

  // 3. 2-member low-consequence initiative (<3, low consequence) launches without a review record.
  const pSmall = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }], pm: { allowDrain: true } });
  const smallOk = await pSmall.drain(['--json'], PM_ENV);
  assert.equal(smallOk.status, 0, smallOk.stderr);
  assert.deepEqual(outcomes(pSmall, report(smallOk)).landed, ['a', 'b']);
  assert.equal(pSmall.json('drain.json').started_by, 'pm');

  // 4. Operator-started drain on 3-member initiative behaves unchanged (launches with no review record).
  const pOp = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } });
  const opOk = await pOp.drain(['--json']);
  assert.equal(opOk.status, 0, opOk.stderr);
  assert.deepEqual(outcomes(pOp, report(opOk)).landed, ['a', 'b', 'c']);
  assert.equal(pOp.json('drain.json').started_by, 'operator');
});

test('AC2: orbit pm critique <EN-id> writes a review record under .orbit/pm/critique/ that PM drains find without a flag, and rejects stale revisions', async (t) => {
  // 1. Default panel mode critique writes stable record; PM drain finds it without --socrates-review and launches.
  const p = withReviewStubs(drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } }));
  const crit = p.critique(['--json']);
  assert.equal(crit.status, 0, crit.stderr);
  const critJson = JSON.parse(crit.stdout);
  const expectedRecordPath = pmCritiqueRecordPath(p.main, p.en);
  assert.equal(critJson.review_record, expectedRecordPath);
  assert.ok(existsSync(expectedRecordPath), 'review record written at stable path');
  assert.deepEqual(readdirSync(pmCritiqueDir(p.main)), [`${p.en.toLowerCase()}.json`], 'temp staging directory cleaned up, review record kept');

  const rec = JSON.parse(readFileSync(expectedRecordPath, 'utf8'));
  assert.equal(rec.initiative, p.en);
  assert.equal(rec.reviewer, 'codex');
  assert.equal(rec.plan_author, 'claude');
  assert.equal(rec.design_map_injected, false);
  assert.ok(rec.critique_path && existsSync(rec.critique_path), 'critique_path points to written critique');
  assert.match(rec.initiative_revision, /^[a-f0-9]{64}$/);
  assert.deepEqual(rec.dispositions, []);
  assert.deepEqual(rec.changed_files, []);

  const chkPass = await p.drain(['--check', '--json'], PM_ENV);
  assert.equal(chkPass.status, 0, chkPass.stderr);
  assert.equal(report(chkPass).socrates_gate.ok, true);

  // Older stale record beside the newer valid record does not interfere: newest wins.
  writeFileSync(join(pmCritiqueDir(p.main), `${p.en.toLowerCase()}-2026-01-01.json`), JSON.stringify({
    ...rec,
    created_at: '2026-01-01T00:00:00.000Z',
    initiative_revision: '0'.repeat(64),
  }));
  const runOk = await p.drain(['--json'], PM_ENV);
  assert.equal(runOk.status, 0, runOk.stderr);
  assert.deepEqual(outcomes(p, report(runOk)).landed, ['a', 'b', 'c']);
  assert.equal(p.json('drain.json').started_by, 'pm');
  const startEvent = p.log('start')[0];
  assert.equal(startEvent.socrates_gate.reviewer, 'codex');
  assert.equal(startEvent.socrates_gate.review_record, expectedRecordPath);
  assert.equal(startEvent.socrates_gate.initiative_revision, rec.initiative_revision);

  // 2. Editing a member task makes the previous review record stale and refuses launch until re-critiqued.
  const pStale = withReviewStubs(drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } }));
  assert.equal(pStale.critique(['--reviewer', 'codex', '--json']).status, 0);
  const revBefore = JSON.parse(readFileSync(pmCritiqueRecordPath(pStale.main, pStale.en), 'utf8')).initiative_revision;

  patchTaskFile(pStale, 'c', (text) => `${text}\nUpdated specification after initial critique.\n`, 'edit member c');
  const refusedStale = await pStale.drain(['--json'], PM_ENV);
  assert.equal(refusedStale.status, 2, refusedStale.stderr);
  assert.match(refusedStale.stderr, /stale_review/);
  assert.match(refusedStale.stderr, new RegExp(`orbit pm critique ${pStale.en}`));
  assert.deepEqual(pStale.calls(), [], 'nothing launched on stale review');
  assert.equal(existsSync(pStale.dir), false);

  // Re-running orbit pm critique refreshes initiative_revision and records changed_files since prior critique.
  const reCrit = pStale.critique(['--reviewer', 'codex', '--json']);
  assert.equal(reCrit.status, 0, reCrit.stderr);
  const recAfter = JSON.parse(readFileSync(pmCritiqueRecordPath(pStale.main, pStale.en), 'utf8'));
  assert.notEqual(recAfter.initiative_revision, revBefore);
  assert.ok(recAfter.changed_files.includes(`backlog/${pStale.ids.c.toLowerCase()}.md`), 'diff since previous critique recorded');

  const okAfter = await pStale.drain(['--json'], PM_ENV);
  assert.equal(okAfter.status, 0, okAfter.stderr);
  assert.deepEqual(outcomes(pStale, report(okAfter)).landed, ['a', 'b', 'c']);

  // 3. Carbon (`antigravity`) review record under .orbit/pm/critique/ satisfies the gate for a claude-authored plan.
  const pCarbon = withReviewStubs(drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } }));
  assert.equal(pCarbon.critique(['--reviewer', 'codex', '--json']).status, 0);
  const carbonPath = pmCritiqueRecordPath(pCarbon.main, pCarbon.en);
  const carbonRec = JSON.parse(readFileSync(carbonPath, 'utf8'));
  writeFileSync(carbonPath, JSON.stringify({ ...carbonRec, reviewer: 'antigravity', plan_author: 'claude' }));
  const carbonOk = await pCarbon.drain(['--json'], PM_ENV);
  assert.equal(carbonOk.status, 0, carbonOk.stderr);
  assert.deepEqual(outcomes(pCarbon, report(carbonOk)).landed, ['a', 'b', 'c']);
});

test('AC2 failure modes: same-family, malformed JSON, design-map-injected, unincorporated findings, and failed critique all refuse launch', async (t) => {
  const p = withReviewStubs(drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } }));
  const recordPath = pmCritiqueRecordPath(p.main, p.en);

  // 1. Failed critique writes no review record and keeps the gate refusing.
  const failedCrit = p.critique(['--reviewer', 'codex'], { STUB_CODEX_FAIL: '1' });
  assert.equal(failedCrit.status, 1);
  assert.equal(existsSync(recordPath), false, 'no review record written on failed critique');
  assert.deepEqual(readdirSync(pmCritiqueDir(p.main)), [], 'staging folder cleaned up on failure');

  // 2. Same-family critique (claude reviewing claude-authored plan) is refused as same_family_review.
  const sameCrit = p.critique(['--reviewer', 'claude', '--json']);
  assert.equal(sameCrit.status, 0, sameCrit.stderr);
  const sameRec = JSON.parse(readFileSync(recordPath, 'utf8'));
  assert.equal(sameRec.reviewer, 'claude');
  assert.equal(sameRec.plan_author, 'claude');
  const refusedSame = await p.drain(['--json'], PM_ENV);
  assert.equal(refusedSame.status, 2, refusedSame.stderr);
  assert.match(refusedSame.stderr, /same_family_review/);
  assert.deepEqual(p.calls(), []);

  // 3. Same-family-only panel (--reviewers claude under claude PM) is also refused as same_family_review.
  const samePanel = p.critique(['--reviewers', 'claude', '--json']);
  assert.equal(samePanel.status, 0, samePanel.stderr);
  const refusedSamePanel = await p.drain(['--json'], PM_ENV);
  assert.equal(refusedSamePanel.status, 2, refusedSamePanel.stderr);
  assert.match(refusedSamePanel.stderr, /same_family_review/);
  assert.deepEqual(p.calls(), []);

  // 4. Design-map-injected record is refused.
  const validCrit = p.critique(['--reviewer', 'codex', '--json']);
  assert.equal(validCrit.status, 0, validCrit.stderr);
  const baseRec = JSON.parse(readFileSync(recordPath, 'utf8'));
  writeFileSync(recordPath, JSON.stringify({ ...baseRec, design_map_injected: true }));
  const refusedMap = await p.drain(['--json'], PM_ENV);
  assert.equal(refusedMap.status, 2, refusedMap.stderr);
  assert.match(refusedMap.stderr, /design_map_injected/);
  assert.deepEqual(p.calls(), []);

  // 5. Unincorporated Accepted finding is refused; matching changed_files passes.
  writeFileSync(recordPath, JSON.stringify({
    ...baseRec,
    dispositions: [{ id: 'F1', disposition: 'accepted', targets: ['backlog/t-missing.md'] }],
    changed_files: [],
  }));
  const refusedInc = await p.drain(['--json'], PM_ENV);
  assert.equal(refusedInc.status, 2, refusedInc.stderr);
  assert.match(refusedInc.stderr, /unincorporated_findings/);
  assert.deepEqual(p.calls(), []);

  // 6. Newer stale record supersedes an older valid record.
  writeFileSync(recordPath, JSON.stringify({ ...baseRec, created_at: '2026-12-01T00:00:00.000Z' }));
  const newerStale = join(pmCritiqueDir(p.main), `${p.en.toLowerCase()}-2026-12-20.json`);
  writeFileSync(newerStale, JSON.stringify({ ...baseRec, created_at: '2026-12-20T00:00:00.000Z', initiative_revision: 'f'.repeat(64) }));
  const refusedNewer = await p.drain(['--json'], PM_ENV);
  assert.equal(refusedNewer.status, 2, refusedNewer.stderr);
  assert.match(refusedNewer.stderr, /stale_review/);
  rmSync(newerStale);

  // 7. Malformed JSON review record refuses with socrates_review_unreadable.
  writeFileSync(recordPath, '{corrupt');
  const refusedBad = await p.drain(['--json'], PM_ENV);
  assert.equal(refusedBad.status, 2, refusedBad.stderr);
  assert.match(refusedBad.stderr, /socrates_review_unreadable/);
  assert.deepEqual(p.calls(), []);
  assert.equal(existsSync(p.dir), false);
});

test('AC3: --skip-socrates is refused for PM and accepted for operator; resumed drains apply their recorded started_by', async (t) => {
  // 1. Fresh PM drain refuses --skip-socrates (exit 2), even with no state written.
  const pPmSkip = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } });
  const pmRefused = await pPmSkip.drain(['--skip-socrates', '--json'], PM_ENV);
  assert.equal(pmRefused.status, 2, pmRefused.stderr);
  assert.match(pmRefused.stderr, /--skip-socrates is not allowed from a PM session/);
  assert.deepEqual(pPmSkip.calls(), []);
  assert.equal(existsSync(pPmSkip.dir), false);

  // 2. Fresh operator drain accepts --skip-socrates even when ORBIT_DRAIN_SOCRATES_GATE=1.
  const pOpSkip = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } });
  const opAllowed = await pOpSkip.drain(['--skip-socrates', '--json'], { ORBIT_DRAIN_SOCRATES_GATE: '1' });
  assert.equal(opAllowed.status, 0, opAllowed.stderr);
  assert.deepEqual(outcomes(pOpSkip, report(opAllowed)).landed, ['a', 'b', 'c']);
  assert.equal(pOpSkip.json('drain.json').started_by, 'operator');

  // 3. PM-started drain resumed from an operator shell keeps and enforces started_by: pm.
  const pPmResume = withReviewStubs(drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } }));
  assert.equal(pPmResume.critique(['--reviewer', 'codex', '--json']).status, 0);
  const savedRecordPath = pmCritiqueRecordPath(pPmResume.main, pPmResume.en);
  const savedRecordText = readFileSync(savedRecordPath, 'utf8');

  pPmResume.plan({ a: [{ hold: 'release-a' }] });
  const firstLoop = pPmResume.start(['--workers', '1', '--json'], PM_ENV);
  await pPmResume.until(() => pPmResume.attempts().some((x) => x.task === pPmResume.ids.a && x.outcome === 'live'), 'task a live');
  writeFileSync(join(pPmResume.dir, 'STOP'), 'pause after a\n');
  pPmResume.put('release-a');
  const firstRes = await firstLoop.done;
  assert.equal(firstRes.status, 1, firstRes.stderr);
  assert.deepEqual(outcomes(pPmResume, report(firstRes)).landed, ['a']);
  assert.equal(pPmResume.json('drain.json').started_by, 'pm');
  rmSync(join(pPmResume.dir, 'STOP'));

  // 3a. Operator shell resuming a PM-started drain with --skip-socrates is refused (recorded started_by: pm).
  const resumeSkipRefused = await pPmResume.drain(['--workers', '1', '--skip-socrates', '--json']);
  assert.equal(resumeSkipRefused.status, 2, resumeSkipRefused.stderr);
  assert.match(resumeSkipRefused.stderr, /recorded started_by: pm/);

  // 3b. Operator shell resuming a PM-started drain after the critique record is removed is refused.
  rmSync(savedRecordPath);
  const resumeMissingRefused = await pPmResume.drain(['--workers', '1', '--json']);
  assert.equal(resumeMissingRefused.status, 2, resumeMissingRefused.stderr);
  assert.match(resumeMissingRefused.stderr, /socrates_review_missing/);

  // 3c. Restoring the original review record lets the resumed drain finish b and c even after a landed as DONE, keeping started_by: pm.
  writeFileSync(savedRecordPath, savedRecordText);
  const resumeOk = await pPmResume.drain(['--workers', '1', '--json']);
  assert.equal(resumeOk.status, 0, resumeOk.stderr);
  assert.deepEqual(outcomes(pPmResume, report(resumeOk)).landed, ['a', 'b', 'c']);
  assert.equal(pPmResume.json('drain.json').started_by, 'pm');

  // 4. Operator-started drain resumed from a PM shell keeps and applies started_by: operator (no gate required, --skip-socrates accepted).
  const pOpResume = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } });
  pOpResume.plan({ a: [{ hold: 'release-op-a' }] });
  const opFirstLoop = pOpResume.start(['--workers', '1', '--json']);
  await pOpResume.until(() => pOpResume.attempts().some((x) => x.task === pOpResume.ids.a && x.outcome === 'live'), 'operator task a live');
  writeFileSync(join(pOpResume.dir, 'STOP'), 'pause operator drain\n');
  pOpResume.put('release-op-a');
  const opFirstRes = await opFirstLoop.done;
  assert.equal(opFirstRes.status, 1, opFirstRes.stderr);
  assert.deepEqual(outcomes(pOpResume, report(opFirstRes)).landed, ['a']);
  assert.equal(pOpResume.json('drain.json').started_by, 'operator');
  rmSync(join(pOpResume.dir, 'STOP'));

  const pmResumesOp = await pOpResume.drain(['--workers', '1', '--skip-socrates', '--json'], PM_ENV);
  assert.equal(pmResumesOp.status, 0, pmResumesOp.stderr);
  assert.deepEqual(outcomes(pOpResume, report(pmResumesOp)).landed, ['a', 'b', 'c']);
  assert.equal(pOpResume.json('drain.json').started_by, 'operator');
});

test('AC1 (EN-MXD3VYB8VWEG): orbit pm critique <T-id> reviews a T- initiative umbrella whose record passes a PM-started drain\'s gate', async (t) => {
  const p = withReviewStubs(drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], pm: { allowDrain: true } }));
  const tid = tUmbrella(p, ['a', 'b', 'c']);
  assert.match(tid, /^T-/);

  // Without a record the PM drain over the T- umbrella refuses and names the critique to run.
  const missing = await p.start(['--check', '--json'], PM_ENV, tid).done;
  assert.equal(missing.status, 0, missing.stderr);
  assert.equal(report(missing).socrates_gate.code, 'socrates_review_missing');
  assert.match(report(missing).socrates_gate.detail, new RegExp(`orbit pm critique ${tid}`));

  const crit = p.critique(['--reviewer', 'codex', '--json'], {}, tid);
  assert.equal(crit.status, 0, crit.stderr);
  const recordPath = pmCritiqueRecordPath(p.main, tid);
  assert.equal(JSON.parse(crit.stdout).review_record, recordPath);
  assert.ok(recordPath.endsWith(`${tid.toLowerCase()}.json`));
  const rec = JSON.parse(readFileSync(recordPath, 'utf8'));
  assert.equal(rec.initiative, tid);
  // The record's revision is the drain's own, so the PM drain over the T- umbrella passes its gate and launches.
  const chk = await p.start(['--check', '--json'], PM_ENV, tid).done;
  assert.equal(chk.status, 0, chk.stderr);
  assert.equal(report(chk).socrates_gate.ok, true, JSON.stringify(report(chk).socrates_gate));
  const run = await p.start(['--json'], PM_ENV, tid).done;
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(outcomes(p, report(run)).landed, ['a', 'b', 'c']);
  const state = JSON.parse(readFileSync(join(p.main, '.orbit', 'drain', tid.toLowerCase(), 'drain.json'), 'utf8'));
  assert.equal(state.started_by, 'pm');
});

test('AC1 (EN-MXD3VYB8VWEG): orbit pm critique refuses an implementation task or a member-less umbrella before any drain check, and a file of the same name wins', async (t) => {
  const p = withReviewStubs(drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'plain', bare: true }], pm: { allowDrain: true } }));
  // Its only link is back to itself (tUmbrella adds one), which is not a member.
  const empty = tUmbrella(p, [], 'Empty umbrella');
  const plan = join(p.main, '.orbit', 'plan');
  const refused = (id, why) => {
    const r = p.critique(['--reviewer', 'codex', '--json'], {}, id);
    assert.equal(r.status, 1, `${id}: ${r.stdout}`);
    assert.match(r.stderr, why);
    assert.match(r.stderr, /critique an initiative umbrella/);
    assert.equal(existsSync(pmCritiqueRecordPath(p.main, id)), false, `${id}: no review record`);
    assert.equal(existsSync(plan), false, `${id}: no .orbit/plan/ written`);
  };
  refused(p.ids.a, /is type T, not an initiative/);
  refused(empty, /has no member tasks/);
  // An EN-typed task with a kind, or with acceptance criteria, is a single implementation task, members or not.
  patchTaskFile(p, 'plain', (text) => text.replace('status: TODO\n', 'type: EN\nkind: feature\nstatus: TODO\n').replace('depends_on: []', `depends_on: [${p.ids.a}]`));
  refused(p.ids.plain, /is an implementation task \(kind: feature\)/);
  patchTaskFile(p, 'plain', (text) => text.replace('kind: feature\n', '').replace('acceptance_criteria: []\n', `acceptance_criteria:\n  - { id: AC1, covers: docs-accurate, text: Accurate., check: { command: 'true', expected_exit: 0 } }\n`));
  refused(p.ids.plain, /has acceptance criteria/);

  // Control: the fixture's EN umbrella does run the drain check, which writes .orbit/plan/.
  assert.equal(p.critique(['--reviewer', 'codex', '--json']).status, 0);
  assert.equal(existsSync(plan), true, 'an umbrella critique runs drain --check, which writes .orbit/plan/');

  // An existing file named like a task id wins: it goes to Socrates as a note (which wants Markdown), and no initiative
  // review is bundled or recorded for the task of that id.
  const noteId = p.ids.b;
  writeFileSync(join(p.main, noteId), '# A note that happens to share a task id\n');
  t.after(() => rmSync(join(p.main, noteId), { force: true }));
  const note = p.critique(['--reviewer', 'codex', '--json'], {}, noteId);
  assert.equal(note.status, 1, note.stdout);
  assert.match(note.stderr, /must be Markdown/);
  assert.equal(existsSync(pmCritiqueRecordPath(p.main, noteId)), false);
});
