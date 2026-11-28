import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = path.resolve(import.meta.dirname, '..');
const script = path.join(root, 'chain/turnaround.mjs');
const baseline = path.join(root, 'tests/fixtures/turnaround-baseline-2026-10-20-2.json');
const ts = time => `2026-10-20T${time}Z`;

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'orbit-turnaround-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const runs = path.join(dir, '.orbit/chain'), programs = path.join(dir, '.orbit/programs');
  mkdirSync(path.join(runs, 'sample'), { recursive: true });
  mkdirSync(path.join(programs, 'demo'), { recursive: true });
  mkdirSync(path.join(dir, 'bin'));
  mkdirSync(path.join(dir, 'home'));
  const events = [];
  const add = (unit, event, time, extra = {}) => events.push({ unit, event, ts: ts(time), session_id: `agent-${unit}`, ...extra });
  add(1, 'unit-end', '11:43:24', { pr: 477 });
  add(1, 'handover-ready', '11:43:34');
  add(1, 'agent-usage', '11:43:41');
  add(2, 'agent-launched', '11:44:07');
  add(2, 'agent-start', '11:44:38');
  // The ack is logged by the supervisor, naming the agent in agent_session_id.
  add(2, 'handover-complete', '11:44:40', { session_id: 'supervisor', agent_session_id: 'agent-2' });
  add(2, 'backlog-refreshed', '11:45:30');
  add(2, 'unit-start', '11:45:31');
  add(2, 'unit-end', '12:02:21', { pr: 478 });
  add(2, 'handover-ready', '12:02:51');
  add(2, 'agent-usage', '12:03:03');
  add(3, 'agent-launched', '12:03:22');
  add(3, 'agent-start', '12:03:49');
  add(3, 'handover-complete', '12:03:53');
  add(3, 'backlog-refreshed', '12:05:08');
  add(3, 'unit-start', '12:05:08');
  add(3, 'unit-end', '12:22:09', { pr: null });
  add(3, 'pr-landed', '12:22:10', { pr: 479 });
  const programEvents = [
    { event: 'unit-accepted', run_id: 'unrelated', unit: 1, pr: 477, ts: ts('11:43:50') },
    { event: 'unit-accepted', run_id: 'sample', unit: 1, pr: 477, ts: ts('11:43:52.331') },
    { event: 'unit-accepted', run_id: 'sample', unit: 2, pr: 478, ts: ts('12:03:10.695') },
    { event: 'run-ended', run_id: 'sample', ts: ts('12:23:06.762') },
    { event: 'run-ended', run_id: 'unrelated', ts: ts('13:00:00') },
  ];
  const json = (file, value) => writeFileSync(file, JSON.stringify(value));
  json(path.join(runs, 'sample/run.json'), { run_id: 'sample', program: 'demo', plan_snapshot: {
    workspace: { branch: 'feat/sample-{unit}' }, units: [{ id: 'one' }, { id: 'two' }, { id: 'three' }],
  } });
  const save = () => {
    writeFileSync(path.join(runs, 'sample/log.jsonl'), events.map(e => JSON.stringify(e)).join('\n') + '\n');
    writeFileSync(path.join(programs, 'demo/log.jsonl'), programEvents.map(e => JSON.stringify(e)).join('\n') + '\n');
  };
  save();
  const ci = path.join(dir, 'ci.json');
  json(ci, { 1: ts('11:42:19'), 2: ts('11:59:44'), 3: ts('12:20:19') });
  // Any unintended network call fails, including offline mode's repository lookup.
  writeFileSync(path.join(dir, 'bin/gh'), '#!/bin/sh\nexit 91\n', { mode: 0o755 });
  const env = { ...withoutOrbitEnv(), HOME: path.join(dir, 'home'), CHAIN_RUNS_DIR: runs, CHAIN_PROGRAMS_DIR: programs,
    PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}` }; // path-allow: git reads the scratch repository while gh returns fixture CI responses
  const run = (args = [], offline = true) => {
    const r = spawnExited(process.execPath, [script, 'sample', ...(offline ? ['--ci-ok-file', ci] : []), ...args], {
      cwd: dir, env, encoding: 'utf8', timeout: 15_000,
    });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    return args.includes('--json') ? JSON.parse(r.stdout) : r.stdout;
  };
  return { dir, events, programEvents, save, run, env, json, ci };
}

test('offline command reads phase and sub-mark seconds, rounds means and separates the final row', t => {
  const p = fixture(t), result = p.run(['--json']);
  assert.deepEqual(result.units.map(r => [r.unit, r.next_unit, r.pr]), [[1, 2, 477], [2, 3, 478], [3, null, 479]]);
  assert.deepEqual(result.units[0].seconds, {
    A: 65, B: 43, C: 31, D: 53, total: 192, end_to_handover: 10, handover_to_usage: 7,
    usage_to_accepted: 11, accepted_to_launch: 15, start_to_ack: 2, ack_to_backlog: 50, backlog_to_unit: 1,
    end_to_run_ended: 'unknown',
  });
  assert.equal(result.units[1].seconds.usage_to_accepted, 7, 'use whole-second marks, as the baseline table does');
  assert.equal(result.units[1].seconds.accepted_to_launch, 12);
  assert.equal(result.units[0].marks.unit_accepted, ts('11:43:52.331'), 'preserve source timestamp precision');
  assert.equal(result.units[0].marks.handover_complete, ts('11:44:40'));
  assert.equal(result.units[2].seconds.A, 110);
  assert.equal(result.units[2].seconds.B, 'unknown');
  assert.equal(result.units[2].seconds.end_to_run_ended, 57);
  assert.equal(result.means.A, 111, 'last row does not enter transition means');
  assert.equal(result.means.B, 52);
  assert.equal(result.means.C, 29);
  assert.equal(result.means.D, 66);
  assert.equal(result.means.total, 258);
  const table = p.run();
  assert.match(table, /\| 1 to 2 \| #477 \|[^\n]*65 \| 43 \| 31 \| 53 \| 192/);
  assert.match(table, /\| 3, last \| #479 \|[^\n]*110 \| unknown/);
  assert.match(table, /end_to_run_ended/);
  assert.match(table, /Mean of 2 transitions/);
  assert.match(table, /usage_to_accepted/);
});

test('missing, invalid and reversed marks stay unknown without losing independent phases', t => {
  const p = fixture(t);
  p.events.splice(p.events.findIndex(e => e.unit === 2 && e.event === 'agent-launched'), 1);
  p.events.find(e => e.unit === 2 && e.event === 'handover-complete').ts = 'invalid';
  p.events.find(e => e.unit === 2 && e.event === 'backlog-refreshed').ts = ts('11:46:00');
  p.save();
  p.json(p.ci, { 2: ts('11:59:44') });
  const result = p.run(['--json']), row = result.units[0];
  assert.equal(row.seconds.A, 'unknown');
  assert.equal(row.seconds.B, 'unknown');
  assert.equal(row.seconds.C, 'unknown');
  assert.equal(row.seconds.D, 53);
  assert.equal(row.seconds.start_to_ack, 'unknown');
  assert.equal(row.seconds.backlog_to_unit, 'unknown');
  assert.equal(row.marks.ci_ok, 'unknown');
  assert.match(row.reasons.join(' '), /ci-ok.*missing/i);
  assert.equal(result.means.A, 157);
});

test('baseline comparisons use the committed five-transition means in every numeric column', t => {
  const p = fixture(t), result = p.run(['--json', '--baseline', baseline]);
  assert.deepEqual(result.units[0].comparison.A, { baseline: 107, difference: -42 });
  assert.deepEqual(result.units[0].comparison.total, { baseline: 246, difference: -54 });
  assert.deepEqual(result.units[0].comparison.end_to_handover, { baseline: 23, difference: -13 });
  assert.equal(result.units[2].comparison.B.difference, 'unknown');
  assert.match(p.run(['--baseline', baseline]), /A baseline \| A difference/);
  const stored = JSON.parse(readFileSync(baseline, 'utf8'));
  assert.deepEqual(stored.units.map(r => [r.pr, r.seconds.A, r.seconds.B, r.seconds.C, r.seconds.D, r.seconds.total]), [
    [477, 65, 43, 31, 53, 192], [478, 157, 61, 27, 79, 324], [479, 110, 48, 21, 53, 232],
    [480, 93, 50, 25, 45, 213], [481, 109, 78, 23, 59, 269], [482, 116, 'unknown', 'unknown', 'unknown', 'unknown'],
  ]);
  assert.equal(stored.units[5].seconds.end_to_run_ended, 57);
  assert.deepEqual([stored.means.A, stored.means.B, stored.means.C, stored.means.D, stored.means.total], [107, 56, 25, 58, 246]);
});

test('GitHub selection takes the final head successful attempt and rejects other heads, events and failed jobs', t => {
  const p = fixture(t);
  const gh = `#!${process.execPath}
const args = process.argv.slice(2), emit = v => console.log(JSON.stringify(v));
if (args.join(' ') === 'repo view --json nameWithOwner --jq .nameWithOwner') console.log('fixture/repo');
else if (args[0] === 'pr' && args[1] === 'view' && args.slice(3).join(' ') === '--json headRefOid,mergeCommit')
  emit({headRefOid:'final-'+args[2],mergeCommit:{oid:'merged-'+args[2]}});
else if (args.slice(0,3).join(' ') === 'run list --branch' && args.slice(4).join(' ') === '--json databaseId,headSha,conclusion,event,attempt --limit 100') {
  const unit = Number(args[3].split('-').at(-1)), pr = 476+unit;
  emit([
    {databaseId:999,headSha:'other-head',conclusion:'success',event:'pull_request',attempt:1},
    {databaseId:998,headSha:'final-'+pr,conclusion:'success',event:'push',attempt:1},
    {databaseId:997,headSha:'final-'+pr,conclusion:'failure',event:'pull_request',attempt:1},
    ...(unit === 3 ? [] : [{databaseId:100+unit,headSha:'final-'+pr,conclusion:'success',event:'pull_request',attempt:2}])
  ]);
} else if (args[0] === 'api' && args[1] === 'repos/fixture/repo/actions/runs/101/attempts/2/jobs?per_page=100&page=1')
  emit({jobs:[{name:'ci-ok',conclusion:'failure',completed_at:'2026-10-20T11:40:00Z'},
    {name:'ci-ok',conclusion:'success',completed_at:'2026-10-20T11:42:19Z'}]});
else if (args[0] === 'api' && args[1] === 'repos/fixture/repo/actions/runs/102/attempts/2/jobs?per_page=100&page=1')
  emit({jobs:[{name:'ci-ok',conclusion:'failure',completed_at:'2026-10-20T11:59:44Z'}]});
else if (args[0] === 'api' && args[1] === 'repos/fixture/repo/actions/runs/102/attempts/1')
  emit({id:102,head_sha:'final-478',event:'pull_request',run_attempt:1,status:'completed',conclusion:'failure'});
else { console.error('unexpected gh arguments: '+args.join(' ')); process.exit(92); }
`;
  writeFileSync(path.join(p.dir, 'bin/gh'), gh, { mode: 0o755 });
  const result = p.run(['--json'], false);
  assert.equal(result.units[0].seconds.A, 65);
  assert.equal(result.units[0].ci.run_id, 101);
  assert.equal(result.units[0].ci.attempt, 2);
  assert.equal(result.units[0].ci.head_sha, 'final-477');
  assert.equal(result.units[1].seconds.A, 'unknown');
  assert.match(result.units[1].reasons.join(' '), /successful ci-ok/);
  assert.equal(result.units[2].seconds.A, 'unknown');
  assert.match(result.units[2].reasons.join(' '), /final head/);
});

test('default directories resolve from a linked worktree to its own main checkout', t => {
  const p = fixture(t);
  execFileSync('git', ['init', '-q'], { cwd: p.dir }); hermeticGit(p.dir);
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'fixture', '--allow-empty'], { cwd: p.dir });
  const wt = path.join(p.dir, 'worktree');
  execFileSync('git', ['worktree', 'add', '-qb', 'reading', wt], { cwd: p.dir });
  delete p.env.CHAIN_RUNS_DIR;
  delete p.env.CHAIN_PROGRAMS_DIR;
  p.env.CHAIN_REPO_ROOT = wt;
  assert.equal(p.run(['--json']).units[0].seconds.total, 192);
});

test('malformed offline maps fail explicitly without falling back to GitHub', t => {
  const p = fixture(t);
  for (const value of [null, [], 'not a map']) {
    p.json(p.ci, value);
    const r = spawnExited(process.execPath, [script, 'sample', '--ci-ok-file', p.ci], {
      cwd: p.dir, env: p.env, encoding: 'utf8', timeout: 15_000,
    });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /ci-ok-file must contain a JSON map/);
  }
});

test('a repaired unit contributes only its latest execution to rows and means', t => {
  const p = fixture(t);
  p.events.unshift({ event: 'unit-end', unit: 1, pr: 476, ts: ts('11:43:00'), session_id: 'rejected-agent' });
  p.save();
  const result = p.run(['--json']);
  assert.equal(result.units.length, 3);
  assert.equal(result.units[0].pr, 477);
  assert.equal(result.units[0].seconds.A, 65);
  assert.equal(result.means.A, 111);
  assert.equal(result.transitions, 2);
});

test('usage follows the outgoing session when its monitor names an earlier launch unit', t => {
  const p = fixture(t);
  p.events.find(e => e.unit === 2 && e.event === 'agent-usage').unit = 1;
  p.events.push({ event: 'agent-usage', unit: 2, ts: ts('12:03:01'), session_id: 'other-agent' });
  p.save();
  const result = p.run(['--json']);
  assert.equal(result.units[1].marks.agent_usage, ts('12:03:03'));
  assert.equal(result.units[1].seconds.handover_to_usage, 12);
  assert.equal(result.units[1].seconds.usage_to_accepted, 7);
});

test('a later rerun cannot hide the historical successful attempt before unit-end', t => {
  const p = fixture(t), replies = path.join(p.dir, 'replies.json');
  writeFileSync(path.join(p.dir, 'bin/gh'), `#!${process.execPath}
const replies=JSON.parse(require('node:fs').readFileSync(${JSON.stringify(replies)},'utf8'));
const key=process.argv.slice(2).join(' ');
if (!Object.hasOwn(replies,key)) {console.error('unexpected gh '+key);process.exit(93);}
console.log(typeof replies[key] === 'string' ? replies[key] : JSON.stringify(replies[key]));
`, { mode: 0o755 });
  for (const conclusion of ['failure', 'success']) {
    const data = {
      'repo view --json nameWithOwner --jq .nameWithOwner': 'fixture/repo',
      'run list --branch feat/sample-1 --json databaseId,headSha,conclusion,event,attempt --limit 100': [
        { databaseId: 101, headSha: 'final-477', conclusion, event: 'pull_request', attempt: 3 },
      ],
      'api repos/fixture/repo/actions/runs/101/attempts/2': {
        id: 101, head_sha: 'final-477', event: 'pull_request', run_attempt: 2, status: 'completed', conclusion: 'success',
      },
      'api repos/fixture/repo/actions/runs/101/attempts/2/jobs?per_page=100&page=1': {
        jobs: [{ name: 'ci-ok', conclusion: 'success', completed_at: ts('11:42:19') }],
      },
      'api repos/fixture/repo/actions/runs/101/attempts/3/jobs?per_page=100&page=1': {
        jobs: [{ name: 'ci-ok', conclusion: 'success', completed_at: ts('14:00:00') }],
      },
    };
    for (const pr of [477, 478, 479]) data[`pr view ${pr} --json headRefOid,mergeCommit`] = { headRefOid: `final-${pr}`, mergeCommit: { oid: `merged-${pr}` } };
    for (const unit of [2, 3]) data[`run list --branch feat/sample-${unit} --json databaseId,headSha,conclusion,event,attempt --limit 100`] = [];
    p.json(replies, data);
    const result = p.run(['--json'], false);
    assert.equal(result.units[0].seconds.A, 65, conclusion);
    assert.equal(result.units[0].ci.attempt, 2);
  }
});
