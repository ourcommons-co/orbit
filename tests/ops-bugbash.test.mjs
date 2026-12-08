import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { BUGBASH_LADDER } from '../plugin/lib/config.mjs';
import { grantRecord } from '../lib/router/grants.mjs';
import { formatPlan } from '../ops/bugbash_format.mjs';
import { textCols } from '../ops/markdown_view.mjs';
import { applyReviewEdit, buildBugbashView, editsToArgs, initiativeRows, isRunner, planRows, previewText, readBugbashSnapshot, readLive, reviewDetail, reviewRows, reviewState, rowText } from '../ops/bugbash_view.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { ptyRunFixture } from './helpers/pty-run.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPS = join(ROOT, 'ops');
const NO_ZSH = spawnExited('zsh', ['--version'], { encoding: 'utf8' }).status !== 0;
const plain = s => stripVTControlCharacters(s);
const sha = buf => createHash('sha256').update(buf).digest('hex');

function digest(dir) {
  const out = [];
  const walk = cur => {
    for (const entry of readdirSync(cur, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(cur, entry.name), rel = full.slice(dir.length + 1);
      if (entry.isSymbolicLink()) out.push([rel, 'link', readlinkSync(full)]);
      else if (entry.isDirectory()) { out.push([rel, 'dir']); walk(full); }
      else out.push([rel, 'file', sha(readFileSync(full))]);
    }
  };
  walk(dir);
  return out;
}

function samplePolicy() {
  const ladder = BUGBASH_LADDER.slice(0, 4);
  return {
    maxAttempts: ladder.length,
    ladder,
    rungReserveUsd: Object.fromEntries(ladder.map(id => [id, 10])),
    budgetUsdPerBug: 30,
    budgetUsdPerBash: 60,
    exceptionExpires: '2030-01-01T00:00:00.000Z',
  };
}

function samplePlan({ run = '2026-12-08-static-1a2b3c4d', focus = 'ops/drain.mjs', hunter = 'claude', crossChecked = true } = {}) {
  const checker = hunter === 'claude' ? 'codex' : 'claude';
  const findings = [
    {
      id: 'F1',
      title: 'Null config crashes reader',
      source: 'static',
      task: null,
      kind: 'bugfix',
      expected: 'Explicit missing-config error',
      actual: 'Throws TypeError',
      expectationSource: 'docs/CONFIG.md',
      reproducer: { path: 'reproducers/f1.test.mjs', command: 'node --test reproducers/f1.test.mjs', sha256: 'a'.repeat(64) },
      crossCheck: crossChecked ? { provider: checker, verdict: 'confirm', expectation: 'supported', reason: 'Confirmed against docs/CONFIG.md' } : null,
      severity: 'high',
      confidence: 'high',
      points: 2,
      cluster: 'config-null',
      dedupe: { matches: [], verdict: 'new' },
    },
    {
      id: 'F2',
      title: 'Stale lock warning unclear',
      source: 'static',
      task: null,
      kind: 'investigation',
      expected: 'Actionable warning',
      actual: 'Generic failure',
      expectationSource: 'ambiguous — operator wording',
      reproducer: null,
      crossCheck: crossChecked ? { provider: checker, verdict: 'unclear', expectation: 'unclear', reason: 'Needs operator wording' } : null,
      severity: 'medium',
      confidence: 'medium',
      points: 1,
      cluster: 'lock-msg',
      dedupe: { matches: [], verdict: 'new' },
    },
  ];
  return {
    run,
    focus,
    sources: ['static', 'records'],
    hunter,
    recordsSnapshot: { path: '.orbit/einstein/candidates.json', scanned_at: '2026-12-08T01:00:00.000Z' },
    policy: samplePolicy(),
    coverage: 'Scanned static and records at HEAD.',
    findings,
    excluded: 'None.',
  };
}

function fixture(t, { withRouter = true, withBacklog = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'orbit-bugbash-view-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'main'), ideas = join(root, 'ideas'), stateRoot = join(root, 'state');
  const home = join(root, 'home'), wt = join(root, 'wt');
  for (const d of [main, ideas, stateRoot, home, wt]) mkdirSync(d, { recursive: true });
  spawnExited('git', ['init', '-q', '-b', 'main', main], { encoding: 'utf8' }); hermeticGit(main);
  mkdirSync(join(main, '.orbit'), { recursive: true });
  if (withBacklog) {
    mkdirSync(join(main, 'bin'), { recursive: true });
    writeFileSync(join(main, 'bin/backlog'), `#!/bin/sh\nexec '${process.execPath}' '${join(OPS, 'backlog_cli.mjs')}' "$@"\n`);
    chmodSync(join(main, 'bin/backlog'), 0o755);
  }
  const config = {
    orbit: 1,
    name: 'fixture-repo',
    branches: { base: 'main', protected: ['main'] },
    paths: { ideas, worktrees: wt },
    ...(withBacklog ? { backlog: { dir: 'backlog', cli: 'bin/backlog' } } : {}),
  };
  writeFileSync(join(main, '.orbit/config.json'), JSON.stringify(config, null, 2));
  if (withBacklog) mkdirSync(join(main, 'backlog'), { recursive: true });
  writeFileSync(join(main, 'README.md'), '# Fixture\n');
  spawnExited('git', ['-C', main, 'add', '.orbit/config.json', 'README.md', ...(withBacklog ? ['bin/backlog'] : [])], { encoding: 'utf8' });
  spawnExited('git', ['-C', main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-qm', 'init'], { encoding: 'utf8' });

  const env = hermeticEnv({ ORBIT_MAIN: main, ORBIT_IDEAS: ideas, ORBIT_STATE_DIR: stateRoot, ORBIT_BASE: 'main', HOME: home });
  const pool = join(ideas, 'bugbash');
  const bbState = join(stateRoot, 'bugbash');
  mkdirSync(pool, { recursive: true });
  mkdirSync(bbState, { recursive: true });
  const putPlan = (run, opts = {}) => {
    const plan = samplePlan({ run, ...opts });
    const dir = join(pool, run);
    mkdirSync(dir, { recursive: true });
    const text = formatPlan(plan);
    writeFileSync(join(dir, 'PLAN.md'), text);
    return { dir, text, plan };
  };
  if (withRouter) mkdirSync(join(main, '.orbit/router/attempts'), { recursive: true });
  return { root, main, ideas, pool, stateRoot, bbState, home, wt, env, putPlan };
}

test('pure fixture projection shows hunts, waiting plans, and live bash rungs/attempts/budget with ANSI stripped', () => {
  const policy = samplePolicy();
  const ladder = policy.ladder;
  const checkedPlan = samplePlan({ run: '2026-12-08-static-check11', crossChecked: true });
  const rawPlan = samplePlan({ run: '2026-12-08-static-raw2222', crossChecked: false });
  const donePlan = samplePlan({ run: '2026-12-08-static-done333', crossChecked: true });

  const view = buildBugbashView({
    runs: [
      { id: '2026-12-08-static-old000', started: '2026-12-08T01:00:00Z', sources: ['static'], outcome: 'none', findings: 0, cost_usd: null },
      { id: '2026-12-08-static-check11', started: '2026-12-08T03:00:00Z', sources: ['static', 'records', 'open-bf'], focus: '\x1b[31mops/drain\x1b[0m', provider: 'claude', outcome: 'plan', findings: 2, cost_usd: 1.38 },
    ],
    plans: [
      { run: checkedPlan.run, plan: checkedPlan, crossChecked: true, replays: { F1: { exit: 1, reading: 'failed' } }, approved: false },
      { run: rawPlan.run, plan: rawPlan, crossChecked: false, approved: false },
      { run: donePlan.run, plan: donePlan, crossChecked: true, approved: true },
    ],
    invalidPlans: [{ run: '2026-12-08-bad', reason: 'missing Coverage section', note: '/tmp/bad/PLAN.md' }],
    initiatives: [
      {
        id: 'EN-BB001',
        title: 'Bugbash \x1b[33mops\x1b[0m\x07',
        run: donePlan.run,
        status: 'IN_PROGRESS',
        drain: { id: 'en-bb001' },
        drainState: { word: 'live', detail: '1 running' },
        exception: { in_force: true, record: { id: 'EX-1', maxAttempts: 4, ladder } },
        policy,
        members: [
          {
            id: 'BF-101',
            title: 'Null config guard',
            type: 'BF',
            status: 'IN_PROGRESS',
            drainState: { state: 'running', reasons: [] },
            routerAttempts: [
              { id: 'a1', rung: 1, profile: ladder[0], state: 'stopped', usage: { cost_usd: 1.25 } },
              { id: 'a2', rung: 2, profile: ladder[1], state: 'running', usage: { paid_usd: 2.95, cost_usd: 4.00 } },
            ],
          },
          {
            id: 'BF-102',
            title: 'Retry cap check',
            type: 'BF',
            status: 'BLOCKED',
            drainState: { state: 'blocked', reasons: [] },
            routerAttempts: [
              { id: 'b1', rung: 1, profile: ladder[0], state: 'stopped', usage: { cost_usd: 2.10 }, failure: { class: 'reproducer-challenged', evidence: 'README contradicts test' } },
            ],
          },
          {
            id: 'RS-103',
            title: 'Live-only race',
            type: 'RS',
            status: 'IN_PROGRESS',
            drainState: { state: 'retry', reasons: [] },
            routerAttempts: [
              { id: 'c1', rung: 1, profile: ladder[2], state: 'stopped', usage: {} },
            ],
          },
        ],
      },
    ],
  });

  assert.equal(view.hunts[0].run, '2026-12-08-static-check11', 'newest hunt first');
  assert.equal(view.awaitingApproval.length, 2, 'approved plan excluded from waiting plans');
  assert.equal(view.awaitingApproval[0].defaultIncluded, 1);
  assert.equal(view.awaitingApproval[0].defaultExcluded, 1);
  assert.equal(view.liveBashes.length, 1);
  assert.equal(rowText(view), 'live\tBUGBASH · live bash EN-BB001 (3 open)');
  assert.deepEqual(planRows(view).split('\n').map(l => l.split('\t')[0]), ['2026-12-08-static-check11', '2026-12-08-static-raw2222']);
  assert.deepEqual(initiativeRows(view).split('\n').map(l => l.split('\t')[0]), ['EN-BB001']);

  for (const width of [40, 60, 80]) {
    const rendered = previewText(view, { width });
    const text = plain(rendered);
    assert.doesNotMatch(text, /[\x00-\x09\x0b-\x1f\x7f-\x9f]/, 'control chars are stripped');
    for (const line of text.split('\n')) assert.ok(textCols(line) <= width, `width ${width}: ${line}`);

    const flat = text.replace(/\s+/g, ' ');
    assert.match(flat, /2026-12-08-static-check11 .* plan .* 2 findings .* sources: static, records, open-bf .* \$1\.38/);
    assert.match(flat, /2026-12-08-static-old000 .* none .* 0 findings .* sources: static .* cost unknown/);
    assert.match(flat, /Plans awaiting approval \(2\)/);
    assert.match(flat, /2026-12-08-static-check11 .* 2 findings .* cross-checked \(codex\)/);
    assert.match(flat, /1 included, 1 excluded/);
    assert.match(flat, /2026-12-08-static-raw2222 .* needs cross-check/);
    assert.match(flat, /INVALID plans \(1\)/);
    assert.match(flat, /2026-12-08-bad: missing Coverage section/);
    assert.match(flat, /BF-101\s+running\s+rung 2 of 4 .* 2 attempts .* budget \$4\.20\+\$10\.00 held \/ \$30\.00/);
    assert.match(flat, /BF-102\s+blocked\s+rung 1 of 4 .* 1 attempt .* budget \$2\.10 \/ \$30\.00/);
    assert.match(flat, /stop reproducer-challenged: README contradicts test/);
    assert.match(flat, /RS-103\s+retry\s+rung 1 of 2 .* 1 attempt .* budget \$0\.00\+unknown \/ \$30\.00/);
  }
});

test('view writes nothing: disk snapshot isolates escapes, reads backlog/drain/router, and leaves fixture tree digest unchanged', t => {
  const f = fixture(t, { withRouter: false });
  const { text: checkedText } = f.putPlan('2026-12-08-static-check11', { crossChecked: true });
  f.putPlan('2026-12-08-static-raw2222', { crossChecked: false });
  f.putPlan('2026-12-08-static-done333', { crossChecked: true });

  // Symlink escape stays isolated in invalidPlans instead of reading outside files.
  const outside = join(f.root, 'outside.md');
  writeFileSync(outside, formatPlan(samplePlan({ run: '2026-12-08-static-escape9' })));
  mkdirSync(join(f.pool, '2026-12-08-static-escape9'), { recursive: true });
  symlinkSync(outside, join(f.pool, '2026-12-08-static-escape9/PLAN.md'));

  // Host approval + cross-check records.
  const appCheckDir = join(f.bbState, 'approve/2026-12-08-static-check11');
  mkdirSync(appCheckDir, { recursive: true });
  writeFileSync(join(appCheckDir, 'crosscheck.json'), JSON.stringify({
    planSha256: sha(checkedText),
    checker: 'codex',
    replays: { F1: { exit: 1, reading: 'reproducer exited 1' } },
  }));
  const appDoneDir = join(f.bbState, 'approve/2026-12-08-static-done333');
  mkdirSync(appDoneDir, { recursive: true });
  writeFileSync(join(appDoneDir, 'approval.json'), JSON.stringify({ approved: true, initiative: 'EN-BB9000000001' }));

  // Ledger runs.
  writeFileSync(join(f.bbState, 'runs.jsonl'), [
    JSON.stringify({ id: '2026-12-08-static-done333', started: '2026-12-08T01:00:00Z', sources: ['static'], outcome: 'plan', findings: 2, cost_usd: 0.95 }),
    JSON.stringify({ id: '2026-12-08-static-check11', started: '2026-12-08T02:00:00Z', sources: ['static', 'records'], outcome: 'plan', findings: 2, cost_usd: 1.42 }),
  ].join('\n') + '\n');

  // Approved EN initiative + BF member with pending reproducer check, but deliberately no .orbit/router/ dir yet!
  const policy = samplePolicy();
  const enFront = [
    '---',
    'id: EN-BB9000000001',
    'type: EN',
    'title: Bugbash initiative on disk',
    'status: IN_PROGRESS',
    'depends_on:',
    '  - BF-BB9000000002',
    'bugbash:',
    '  run: 2026-12-08-static-done333',
    '  policy:',
    `    maxAttempts: ${policy.maxAttempts}`,
    '    ladder:',
    ...policy.ladder.map(id => `      - ${id}`),
    '    rungReserveUsd:',
    ...policy.ladder.map(id => `      ${id}: 10`),
    '    budgetUsdPerBug: 30',
    '    budgetUsdPerBash: 60',
    `    exceptionExpires: ${policy.exceptionExpires}`,
    '---',
    '# EN-BB9000000001',
  ].join('\n');
  const bfFront = [
    '---',
    'id: BF-BB9000000002',
    'type: BF',
    'title: On-disk pending reproducer bug',
    'status: IN_PROGRESS',
    'acceptance_criteria:',
    '  - id: AC1',
    '    check:',
    '      command: node --test tests/bugbash/f1.test.mjs && ! grep -q bugbash-pending tests/bugbash/f1.test.mjs',
    '---',
    '# BF-BB9000000002',
  ].join('\n');
  writeFileSync(join(f.main, 'backlog/en-bb9000000001.md'), `${enFront}\n`);
  writeFileSync(join(f.main, 'backlog/bf-bb9000000002.md'), `${bfFront}\n`);

  const drainDir = join(f.stateRoot, 'drain/en-bb9000000001');
  mkdirSync(drainDir, { recursive: true });
  writeFileSync(join(drainDir, 'drain.json'), JSON.stringify({ initiative: 'EN-BB9000000001', started: '2026-12-08T02:10:00Z', pid: 9999999 }));
  writeFileSync(join(drainDir, 'states.json'), JSON.stringify({ states: [{ id: 'BF-BB9000000002', state: 'retry', reasons: [] }] }));
  writeFileSync(join(drainDir, 'attempts.jsonl'), `${JSON.stringify({ task: 'BF-BB9000000002', attempt: 1, outcome: 'failed', cost_usd: 0.75, profile: policy.ladder[0] })}\n`);

  const before = digest(f.root);
  assert.equal(existsSync(join(f.main, '.orbit/router')), false, 'fixture intentionally omits .orbit/router/');

  const snapshot = readBugbashSnapshot({ main: f.main, env: f.env });
  const view = buildBugbashView(snapshot);
  assert.equal(view.awaitingApproval.length, 2);
  assert.equal(view.invalidPlans.length, 1);
  assert.equal(view.invalidPlans[0].run, '2026-12-08-static-escape9');
  assert.equal(view.bashes[0].members[0].attempts, 1);
  assert.equal(view.bashes[0].members[0].budgetUsedUsd, 0.75);
  assert.match(plain(previewText(view, { width: 80 })).replace(/\s+/g, ' '), /BF-BB9000000002\s+retry\s+rung 1 of 2 .* 1 attempt .* budget \$0\.75 \/ \$30\.00/);

  const rowOutDir = mkdtempSync(join(tmpdir(), 'orbit-bugbash-outside-'));
  t.after(() => rmSync(rowOutDir, { recursive: true, force: true }));
  for (const args of [
    ['preview', '--main', f.main, '--width', '60'],
    ['pane', '--main', f.main, '--width', '60', '--row', join(rowOutDir, 'bugbash.row')],
    ['plans', '--main', f.main],
    ['initiatives', '--main', f.main],
  ]) {
    const r = spawnExited(process.execPath, [join(OPS, 'bugbash_view.mjs'), ...args], { cwd: f.main, env: f.env, encoding: 'utf8' });
    assert.equal(r.status, 0, `${args.join(' ')}: ${r.stderr}`);
  }
  const liveRes = spawnExited(process.execPath, [join(OPS, 'bugbash_view.mjs'), 'live', '--main', f.main], { cwd: f.main, env: f.env, encoding: 'utf8' });
  assert.equal(liveRes.status, 1, 'not live without live.lock or live.json');

  assert.equal(existsSync(join(f.main, '.orbit/router')), false, 'must never create .orbit/router/ or .gitignore on read');
  assert.deepEqual(digest(f.root), before, 'view writes nothing');

  // Also prove reading on-disk router exception + attempts store writes nothing.
  const routerDir = join(f.main, '.orbit/router');
  mkdirSync(join(routerDir, 'attempts'), { recursive: true });
  const expires = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  writeFileSync(join(routerDir, 'bugbash-exceptions.json'), JSON.stringify([grantRecord('bugbash', {
    initiative: 'EN-BB9000000001',
    'max-attempts': String(policy.maxAttempts),
    ladder: policy.ladder,
    reference: 'docs/BUGBASH.md',
    expires,
  }, { id: 'bugbash-1' })]));
  const artifact = `${f.main}:BF-BB9000000002`;
  writeFileSync(join(drainDir, 'attempts.jsonl'), `${JSON.stringify({ task: 'BF-BB9000000002', worktree: f.main, attempt: 2, outcome: 'live', profile: policy.ladder[1] })}\n`);
  writeFileSync(join(routerDir, 'attempts', `${sha(artifact)}.json`), JSON.stringify({
    version: 1,
    artifact,
    attempts: [
      { id: '1', rung: 1, profile: policy.ladder[0], state: 'stopped', bugbash: { initiative: 'EN-BB9000000001' }, usage: { cost_usd: 1.50 } },
      { id: '2', rung: 2, profile: policy.ladder[1], state: 'running', bugbash: { initiative: 'EN-BB9000000001' }, usage: {} },
    ],
  }));
  const beforeWithRouter = digest(f.root);
  const viewWithRouter = buildBugbashView(readBugbashSnapshot({ main: f.main, env: f.env }));
  assert.match(plain(previewText(viewWithRouter, { width: 80 })).replace(/\s+/g, ' '), /rung 2 of 4 .* 2 attempts .* budget \$1\.50\+\$10\.00 held \/ \$30\.00/);
  assert.deepEqual(digest(f.root), beforeWithRouter, 'reading router store writes nothing');
});

test('handles projects without backlog and detects live.lock or stale live.json', t => {
  const f = fixture(t, { withBacklog: false });
  mkdirSync(join(f.bbState, 'live.lock'));
  let snap = readBugbashSnapshot({ main: f.main, env: f.env });
  let view = buildBugbashView(snap);
  assert.equal(view.hasBacklog, false);
  assert.match(rowText(view), /^live\tBUGBASH · hunt live/);
  assert.match(plain(previewText(view)), /HUNT LIVE/);
  assert.equal(spawnExited(process.execPath, [join(OPS, 'bugbash_view.mjs'), 'live', '--main', f.main], { env: f.env, encoding: 'utf8' }).status, 0);

  rmSync(join(f.bbState, 'live.lock'), { recursive: true });
  writeFileSync(join(f.bbState, 'live.json'), JSON.stringify({ id: '2026-12-08-dead', pid: 9999999, started: '2026-12-08T00:00:00Z', sources: ['static'] }));
  const live = readLive(f.bbState, { isAlive: pid => pid === 42 });
  assert.equal(live.stale, true);
  assert.equal(isRunner(-1), false);
  view = buildBugbashView({ live });
  assert.equal(rowText(view), 'idle\tBUGBASH · stale hunt record: inspect');
  assert.match(plain(previewText(view)), /stale live hunt record/);
});

test('BUGBASH source wiring: WORK placement after ARISTOTLE, menu publisher integration, and zsh actions', () => {
  const sectionsSrc = readFileSync(join(OPS, 'menu_sections.mjs'), 'utf8');
  const viewSh = readFileSync(join(OPS, 'ops_view.sh'), 'utf8');
  const agents = readFileSync(join(OPS, 'agents.zsh'), 'utf8');
  const menu = readFileSync(join(OPS, 'ops_menu.zsh'), 'utf8');
  const stateJs = readFileSync(join(OPS, 'menu_state.mjs'), 'utf8');
  const bbZsh = readFileSync(join(OPS, 'bugbash.zsh'), 'utf8');

  assert.match(sectionsSrc, /'__einstein__', '__aristotle__', '__bugbash__', '__drain__', '__unblock__'/);
  assert.match(viewSh, /BUGBASH: hunt, cross-check, approve and bash/);
  assert.match(viewSh, /__bugbash__\)\s+echo BUGBASH/);
  assert.match(agents, /source "\$OPS_DIR\/einstein\.zsh"\nsource "\$OPS_DIR\/bugbash\.zsh"/);
  assert.match(menu, /__bugbash__\)\s+node "\$OPS_DIR\/bugbash_view\.mjs" preview --main "\$main"/);
  assert.match(menu, /for f in [^\n]*bugbash\.row/);
  assert.match(menu, /_ops_bugbash_put "\$c"; _ops_menu_state "\$c"/);
  assert.match(menu, /__bugbash__\) _ops_bugbash ;;/);
  assert.match(stateJs, /else if \(command === 'bugbash'\)/);
  assert.match(stateJs, /bugbash_view\.mjs/);

  assert.match(bbZsh, /bugbash_view\.mjs" live --main "\$ORBIT_MAIN"/);
  assert.match(bbZsh, /bin\/orbit bugbash hunt|bin\/orbit" bugbash hunt/);
  assert.match(bbZsh, /--focus/);
  assert.match(bbZsh, /bin\/orbit" bugbash approve "\$run"/);
  assert.match(bbZsh, /bin\/orbit" drain "\$id" --provider auto|_ops_drain_launch "\$id" --provider auto/);

  const r = spawnExited('sh', [join(OPS, 'ops_view.sh'), 'rows', '0', '0', 'off', '0'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const ids = plain(r.stdout).trim().split('\n').map(l => l.split('\t')[0]);
  assert.equal(ids.indexOf('__bugbash__'), ids.indexOf('__aristotle__') + 1);
  assert.equal(ids.indexOf('__drain__'), ids.indexOf('__bugbash__') + 1);
});

test('real zsh builds cached pane and row once via menu_state; focusing uses cache without node or writes', { skip: NO_ZSH }, t => {
  const f = fixture(t);
  f.putPlan('2026-12-08-static-wait1', { focus: 'ops/menu.zsh', crossChecked: true });
  const cache = join(f.root, 'cache'); mkdirSync(cache);
  const failBin = join(f.root, 'fail-bin'); mkdirSync(failBin);
  writeFileSync(join(failBin, 'node'), '#!/bin/sh\necho "unexpected node on focus" >&2\nexit 99\n');
  chmodSync(join(failBin, 'node'), 0o755);

  const before = digest(f.root);
  const r = spawnExited('zsh', ['-f', '-c', `
COLUMNS=160
source "$OPS_DIR/ops_menu.zsh"
_ops_capabilities() { return 0; }
_ops_bugbash_put "$CACHE"
_ops_menu_state "$CACHE" >/dev/null
print -r -- "ROW<<$(<"$CACHE/bugbash.row")>>"
print -r -- "MENU<<$(grep '__bugbash__' "$CACHE/menu.on")>>"
export PATH="$FAIL_BIN:$PATH" # path-allow: prove focus reads pane.__bugbash__ without invoking node
sh "$OPS_DIR/ops_view.sh" pane "$CACHE" __bugbash__`], { env: { ...f.env, OPS_DIR: OPS, CACHE: cache, FAIL_BIN: failBin }, encoding: 'utf8' });

  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ROW<<idle\tBUGBASH · 1 plan waiting>>/);
  assert.match(plain(r.stdout), /MENU<<__bugbash__\t  🐛  BUGBASH · 1 plan waiting>>/);
  assert.match(plain(r.stdout), /2026-12-08-static-wait1 · 2 findings/);
  const cacheOutside = cache;
  assert.ok(lstatSync(join(cacheOutside, 'pane.__bugbash__')).isFile());
  assert.deepEqual([digest(f.main), digest(f.ideas)], [
    before.filter(([p]) => p.startsWith('main/')).map(([p, ...rest]) => [p.slice(5), ...rest]),
    before.filter(([p]) => p.startsWith('ideas/')).map(([p, ...rest]) => [p.slice(6), ...rest]),
  ]);
});

test('real zsh _ops_bugbash Enter offers hunt (optional focus, live guard), approve, and drain', { skip: NO_ZSH }, t => {
  const f = fixture(t), orbitHome = join(f.root, "orbit's home"), calls = join(f.root, 'orbit-calls');
  mkdirSync(join(orbitHome, 'bin'), { recursive: true });
  const orbitBin = join(orbitHome, 'bin/orbit');
  writeFileSync(orbitBin, '#!/bin/sh\nprintf "%s\\n" "$PWD" "$@" >> "$ORBIT_CALLS"\n');
  chmodSync(orbitBin, 0o755);

  f.putPlan('2026-12-08-static-wait1', { crossChecked: false });
  writeFileSync(join(f.main, 'backlog/en-bb1000000001.md'), '---\nid: EN-BB1000000001\ntype: EN\ntitle: Bugbash bash\nstatus: TODO\ndepends_on:\n  - BF-BB1000000002\nbugbash:\n  run: 2026-12-08-static-done0\n  policy:\n    maxAttempts: 2\n---\n# EN-BB1000000001\n');
  writeFileSync(join(f.main, 'backlog/bf-bb1000000002.md'), '---\nid: BF-BB1000000002\ntype: BF\ntitle: Item\nstatus: TODO\n---\n# BF-BB1000000002\n');

  const runZsh = (script, extraEnv = {}) => {
    rmSync(calls, { force: true });
    return spawnExited('zsh', ['-f', '-c', `
source "$OPS_DIR/bugbash.zsh"
_ops_run() { shift; "$@"; }
ops_result() { print -r -- "RESULT:$*"; }
${script}`], {
      env: { ...f.env, OPS_DIR: OPS, ORBIT_HOME: orbitHome, ORBIT_BACKLOG_CLI: 'node ops/backlog_cli.mjs', ORBIT_CALLS: calls, ...extraEnv },
      encoding: 'utf8',
    });
  };

  // 1a. Hunt with focus (Ghostty tab path)
  let r = runZsh(`
_in_ghostty() { return 0; }
_agent_tab() { print -r -- "TAB:$1|$2|$3"; (cd "$2" && eval "$4"); }
ops_fzf() {
  cat >/dev/null
  if [[ " $* " == *" --prompt action "* ]]; then print -r -- $'hunt\\tHunt';
  elif [[ " $* " == *" --prompt focus "* ]]; then print -r -- "ops/drain.mjs"; fi
}
_ops_bugbash`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /TAB:bugbash\|.*\|🐛 Bugbash hunt · ops\/drain\.mjs/);
  assert.equal(readFileSync(calls, 'utf8'), `${f.main}\nbugbash\nhunt\n--focus\nops/drain.mjs\n`);

  // 1b. Hunt with blank focus (foreground path)
  r = runZsh(`
_in_ghostty() { return 1; }
ops_fzf() {
  cat >/dev/null
  if [[ " $* " == *" --prompt focus "* ]]; then print -r -- ""; else print -r -- $'hunt\\tHunt'; fi
}
_ops_bugbash`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(calls, 'utf8'), `${f.main}\nbugbash\nhunt\n`);

  // 1c. Live hunt lock refuses a second concurrent hunt
  mkdirSync(join(f.bbState, 'live.lock'));
  r = runZsh(`
_in_ghostty() { return 1; }
ops_fzf() {
  cat >/dev/null
  if [[ " $* " == *" --prompt focus "* ]]; then print -r -- ""; else print -r -- $'hunt\\tHunt'; fi
}
_ops_bugbash`);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /already live/);
  assert.equal(existsSync(calls), false);
  rmSync(join(f.bbState, 'live.lock'), { recursive: true });

  // 2. Approve waiting plan falls back cleanly to orbit bugbash approve <run> when fzf is absent
  r = runZsh(`
ops_fzf() {
  local lines=$(cat)
  if [[ " $* " == *" --prompt run "* ]]; then print -r -- "$lines" | head -n1
  else print -r -- $'approve\\tApprove'; fi
}
_ops_bugbash`, { PATH: [dirname(process.execPath), '/usr/bin', '/bin'].join(':') });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(calls, 'utf8'), `${f.main}\nbugbash\napprove\n2026-12-08-static-wait1\n`);
  assert.match(r.stdout, /RESULT:approved 2026-12-08-static-wait1/);

  // 3. Drain approved bugbash initiative runs orbit drain <EN> --provider auto
  r = runZsh(`
_in_ghostty() { return 0; }
_ops_drain_launch() { local id=\${1:u}; shift; print -r -- "LAUNCH:$id:$*"; (cd "$ORBIT_MAIN" && "$ORBIT_HOME/bin/orbit" drain "$id" "$@"); }
ops_fzf() {
  local lines=$(cat)
  if [[ " $* " == *" --prompt initiative "* ]]; then print -r -- "$lines" | head -n1
  else print -r -- $'drain\\tDrain'; fi
}
_ops_bugbash`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /LAUNCH:EN-BB1000000001:--provider auto/);
  assert.equal(readFileSync(calls, 'utf8'), `${f.main}\ndrain\nEN-BB1000000001\n--provider\nauto\n`);

  // 4. Esc cancels cleanly
  r = runZsh(`ops_fzf() { cat >/dev/null; return 130; }; _ops_bugbash`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /RESULT:cancelled/);
  assert.equal(existsSync(calls), false);
});

test('unminted approval.json stays in awaitingApproval badged resume pending mint; review subcommands wrap, sanitize, and confine scratch edits to $TMPDIR', t => {
  const f = fixture(t);
  const run = '2026-12-08-static-resumable1';
  const planObj = samplePlan({ run, crossChecked: true });
  planObj.findings[0].title = '\x1b[31mRed\x1b[0m title\x07\twith\x1b[2J control bytes and very long words that must wrap cleanly to narrow preview widths';
  planObj.findings[1] = {
    ...planObj.findings[1],
    source: 'open-bf',
    task: 'T-MXEXISTING01',
    kind: 'investigation',
    dedupe: { matches: ['T-MXEXISTING01'], verdict: 'existing-open-bf' },
  };
  const dir = join(f.pool, run);
  mkdirSync(dir, { recursive: true });
  const planText = formatPlan(planObj);
  writeFileSync(join(dir, 'PLAN.md'), planText);
  const inv = { run, openBf: { status: 'read', candidates: [{ id: 'T-MXEXISTING01', title: 'Existing BF' }], excluded: [{ id: 'BF-MXLISTED001', title: 'Listed excluded', status: 'BLOCKED', owner: 'agent', reason: 'BLOCKED: waiting' }], closed: [] } };
  writeFileSync(join(dir, 'INVENTORY.md'), `# Inventory\n\n\`\`\`json\n${JSON.stringify(inv, null, 2)}\n\`\`\`\n`);

  const appDir = join(f.bbState, 'approve', run);
  mkdirSync(appDir, { recursive: true });
  const planSha = sha(Buffer.from(planText));
  writeFileSync(join(appDir, 'crosscheck.json'), JSON.stringify({ planSha256: planSha, checker: 'codex', replays: { F1: { exit: 1, reading: '\x1b[33mfailed\x1b[0m cleanly' } } }));
  // Unminted approval.json (no minted.initiative and no EN initiative on disk).
  writeFileSync(join(appDir, 'approval.json'), JSON.stringify({ run, at: '2026-12-08T02:00:00.000Z', edits: { drop: ['F2'], include: ['F1'], points: { F1: 5 }, policy: { maxAttempts: 2 } }, planSha256: planSha }));

  const before = digest(f.root);
  const snap = readBugbashSnapshot({ main: f.main, env: f.env });
  const view = buildBugbashView(snap);
  assert.equal(view.awaitingApproval.length, 1);
  assert.equal(view.awaitingApproval[0].resumePending, true);
  assert.match(planRows(view), /2026-12-08-static-resumable1 .*resume pending mint/);
  assert.match(plain(previewText(view, { width: 80 })).replace(/\s+/g, ' '), /resume pending mint/);

  const state = reviewState(snap, run);
  assert.equal(state.resumePending, true);
  assert.equal(state.planSha256, planSha);
  assert.deepEqual(state.existingIds.sort(), ['BF-MXLISTED001', 'F2', 'T-MXEXISTING01']);
  assert.deepEqual(state.editArgs, ['--drop', 'F2', '--include', 'F1', '--points', 'F1=5', '--policy', 'maxAttempts=2']);

  // Pure reviewRows + reviewDetail: ANSI stripped from plan text and wrapped to <= width columns.
  const rows = reviewRows(snap, run, { drop: [], include: [], points: {}, policy: {} });
  for (const line of rows.split('\n')) {
    assert.equal(line.split('\t').length, 2, `each row has id<TAB>label: ${line}`);
  }
  assert.doesNotMatch(plain(rows), /[\x00-\x08\x0b-\x1f\x7f-\x9f]/);
  assert.match(rows, /^__policy__\t/m);
  assert.match(rows, /^__approve__\t/m);

  for (const width of [30, 55, 80]) {
    for (const rowId of ['F1', 'F2', 'BF-MXLISTED001', '__policy__', '__approve__']) {
      const detail = reviewDetail(snap, run, rowId, { width });
      const cleaned = plain(detail);
      assert.doesNotMatch(cleaned, /[\x00-\x09\x0b-\x1f\x7f-\x9f]/);
      assert.doesNotMatch(detail, /\x1b\[31m|\x1b\[2J/, 'untrusted plan ANSI escapes are stripped');
      for (const line of cleaned.split('\n')) {
        assert.ok(textCols(line) <= width, `${rowId} width ${width}: ${JSON.stringify(line)}`);
      }
    }
  }

  // Read-only CLI subcommands leave fixture tree digest untouched.
  for (const args of [
    ['review-state', '--main', f.main, '--run', run],
    ['review-rows', '--main', f.main, '--run', run],
    ['review-detail', 'F1', '--main', f.main, '--run', run, '--width', '40'],
  ]) {
    const cliRes = spawnExited(process.execPath, [join(OPS, 'bugbash_view.mjs'), ...args], { env: f.env, encoding: 'utf8' });
    assert.equal(cliRes.status, 0, cliRes.stderr);
  }
  assert.deepEqual(digest(f.root), before, 'read-only review subcommands write nothing');

  // Pure edits + CLI $TMPDIR-only review-edit with failure modes.
  const tmpScratch = mkdtempSync(join(tmpdir(), 'orbit-review-edits-'));
  t.after(() => rmSync(tmpScratch, { recursive: true, force: true }));
  const editsFile = join(tmpScratch, 'edits.json');
  const cliEnv = { ...f.env, TMPDIR: tmpScratch };

  const editCli = (...args) => spawnExited(process.execPath, [join(OPS, 'bugbash_view.mjs'), 'review-edit', ...args, '--main', f.main, '--run', run, '--edits', editsFile], { env: cliEnv, encoding: 'utf8' });
  assert.equal(editCli('toggle', 'F1').status, 0); // drops F1 (default included)
  assert.equal(editCli('can-approve').status, 1, 'nothing to mint once only default-included finding is dropped');
  assert.equal(editCli('toggle', 'F1').status, 0); // restores F1
  assert.equal(editCli('points', 'F1', '8').status, 0);
  assert.equal(editCli('policy', 'ladder', '["opus-high","astra-high"]').status, 0);
  assert.equal(editCli('policy', 'maxAttempts', '2').status, 0);
  const argsOut = editCli('args');
  assert.equal(argsOut.status, 0, argsOut.stderr);
  assert.deepEqual(argsOut.stdout.trim().split('\n'), ['--points', 'F1=8', '--policy', 'ladder=["opus-high","astra-high"]', '--policy', 'maxAttempts=2']);
  assert.equal(editCli('points', 'F1', 'default').status, 0);
  assert.equal(editCli('reset-policy').status, 0);
  assert.equal(editCli('args').stdout.trim(), '');
  assert.equal(editCli('can-approve').status, 0);

  // Failure modes: outside-$TMPDIR edits path refused, existing BF points refused, bad policy refused, unknown row refused.
  const outsideEdits = join(f.main, 'outside-edits.json');
  const outsideRes = spawnExited(process.execPath, [join(OPS, 'bugbash_view.mjs'), 'review-edit', 'toggle', 'F1', '--main', f.main, '--run', run, '--edits', outsideEdits], { env: cliEnv, encoding: 'utf8' });
  assert.equal(outsideRes.status, 1);
  assert.match(outsideRes.stderr, /must stay inside \$TMPDIR/);
  assert.equal(existsSync(outsideEdits), false);

  const existingPts = editCli('points', 'F2', '3');
  assert.equal(existingPts.status, 1);
  assert.match(existingPts.stderr, /existing task/);

  const badPolicyKey = editCli('policy', 'unknownKey', '1');
  assert.equal(badPolicyKey.status, 1);
  assert.match(badPolicyKey.stderr, /unknown policy key/);

  const badDetail = spawnExited(process.execPath, [join(OPS, 'bugbash_view.mjs'), 'review-detail', 'NO_SUCH_ROW', '--main', f.main, '--run', run], { env: cliEnv, encoding: 'utf8' });
  assert.equal(badDetail.status, 1);
  assert.match(badDetail.stderr, /unknown review row/);

  assert.deepEqual(editsToArgs({ drop: ['F3'], include: ['F2'], points: { F1: 3 }, policy: { ladder: ['opus-high'] } }),
    ['--drop', 'F3', '--include', 'F2', '--points', 'F1=3', '--policy', 'ladder=["opus-high"]']);
  assert.throws(() => applyReviewEdit(snap, run, {}, 'points', ['BF-MXLISTED001', '2']), /existing task/);
});

test('real zsh _ops_bugbash_approve exercises PATH fzf stub review TUI, cross-check, sub-pickers, --plan-sha256, and unminted resume', { skip: NO_ZSH }, t => {
  const f = fixture(t);
  const orbitHome = join(f.root, 'orbit-home');
  const bin = join(f.root, 'fake-bin');
  const calls = join(f.root, 'orbit-calls');
  const fzfLog = join(f.root, 'fzf-calls.jsonl');
  const fzfQueue = join(f.root, 'fzf-queue.json');
  mkdirSync(join(orbitHome, 'bin'), { recursive: true });
  mkdirSync(bin, { recursive: true });

  const runUnchecked = '2026-12-08-static-tui1';
  const uncheckedPlan = samplePlan({ run: runUnchecked, crossChecked: false });
  uncheckedPlan.findings[1] = {
    ...uncheckedPlan.findings[1],
    source: 'open-bf',
    task: 'T-MXEXISTING01',
    kind: 'investigation',
    dedupe: { matches: ['T-MXEXISTING01'], verdict: 'existing-open-bf' },
  };
  mkdirSync(join(f.pool, runUnchecked), { recursive: true });
  writeFileSync(join(f.pool, runUnchecked, 'PLAN.md'), formatPlan(uncheckedPlan));

  // Orbit stub: logs every call; when --cross-check runs, records crosscheck.json + crossCheck fields in PLAN.md.
  const orbitBin = join(orbitHome, 'bin/orbit');
  writeFileSync(orbitBin, `#!${process.execPath}
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.ORBIT_CALLS, JSON.stringify({ pwd: process.cwd(), args }) + '\\n');
if (args[0] === 'bugbash' && args[1] === 'approve' && args.includes('--cross-check')) {
  const run = args[2];
  const planFile = path.join(process.env.ORBIT_IDEAS, 'bugbash', run, 'PLAN.md');
  let text = fs.readFileSync(planFile, 'utf8');
  text = text.replace(/crossCheck: null/g, 'crossCheck: { provider: codex, verdict: confirm, expectation: supported, citation: docs/CONFIG.md, reason: ok }');
  fs.writeFileSync(planFile, text);
  const appDir = path.join(process.env.ORBIT_STATE_DIR, 'bugbash', 'approve', run);
  fs.mkdirSync(appDir, { recursive: true });
  const sha = crypto.createHash('sha256').update(text).digest('hex');
  fs.writeFileSync(path.join(appDir, 'crosscheck.json'), JSON.stringify({ planSha256: sha, checker: 'codex', replays: { F1: { exit: 1, reading: 'failed' } } }));
}
`, { mode: 0o755 });

  // Fake PATH fzf executable: records argv + stdin + header, and returns the next scripted response from FZF_QUEUE.
  writeFileSync(join(bin, 'fzf'), `#!${process.execPath}
const fs = require('fs');
const argv = process.argv.slice(2);
if (argv[0] === '--version') { console.log('0.75.0'); process.exit(0); }
const stdin = fs.readFileSync(0, 'utf8');
const queue = JSON.parse(fs.readFileSync(process.env.FZF_QUEUE, 'utf8'));
const step = queue.shift() ?? { rc: 130, out: '' };
fs.writeFileSync(process.env.FZF_QUEUE, JSON.stringify(queue));
fs.appendFileSync(process.env.FZF_LOG, JSON.stringify({ argv, stdin }) + '\\n');
if (step.out) process.stdout.write(step.out);
process.exit(step.rc ?? 0);
`, { mode: 0o755 });

  // Scripted TUI steps:
  // 1) main _ops_bugbash action -> approve
  // 2) plan picker -> runUnchecked
  // 3) review picker -> press p on F2 (existing BF) -> flashes header notice
  // 4) review picker -> press p on F1 -> points sub-picker -> 5
  // 5) review picker -> press e -> policy field picker -> maxAttempts -> input -> 9 (invalid!) -> flashes header notice
  // 6) review picker -> press ctrl-y -> can-approve fails (maxAttempts=9 > ladder.length) -> flashes error notice
  // 7) review picker -> press e -> policy field picker -> maxAttempts -> input -> 1
  // 8) review picker -> press ctrl-y -> approves with --plan-sha256 + --points F1=5 --policy maxAttempts=1!
  writeFileSync(fzfQueue, JSON.stringify([
    { rc: 0, out: 'approve\tApprove a waiting plan\n' },
    { rc: 0, out: `${runUnchecked}\t${runUnchecked}\n` },
    { rc: 0, out: 'p\nF2\tF2\n' },
    { rc: 0, out: 'p\nF1\tF1\n' },
    { rc: 0, out: '5\t5 points\n' },
    { rc: 0, out: 'e\n__policy__\tPolicy\n' },
    { rc: 0, out: 'maxAttempts\tmaxAttempts\n' },
    { rc: 0, out: '9\n' },
    { rc: 0, out: 'ctrl-y\n__approve__\tApprove\n' },
    { rc: 0, out: 'e\n__policy__\tPolicy\n' },
    { rc: 0, out: 'maxAttempts\tmaxAttempts\n' },
    { rc: 0, out: '1\n' },
    { rc: 0, out: 'ctrl-y\n__approve__\tApprove\n' },
  ]));

  const tuiEnv = {
    ...f.env,
    PATH: [bin, dirname(process.execPath), '/usr/bin', '/bin'].join(':'),
    OPS_DIR: OPS,
    ORBIT_HOME: orbitHome,
    ORBIT_CALLS: calls,
    FZF_LOG: fzfLog,
    FZF_QUEUE: fzfQueue,
  };
  const r = spawnExited('zsh', ['-f', '-c', `
source "$OPS_DIR/fzf_style.sh"
source "$OPS_DIR/bugbash.zsh"
_ops_run() { shift; "$@"; }
ops_result() { print -r -- "RESULT:$*"; }
_ops_bugbash`], { env: tuiEnv, encoding: 'utf8' });
  assert.equal(r.status, 0, `${r.stderr}\n${r.stdout}`);
  assert.match(r.stdout, new RegExp(`RESULT:approved ${runUnchecked}`));

  const orbitCalls = readFileSync(calls, 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(orbitCalls.length, 2);
  assert.deepEqual(orbitCalls[0].args, ['bugbash', 'approve', runUnchecked, '--cross-check']);
  const postCrossSha = sha(readFileSync(join(f.pool, runUnchecked, 'PLAN.md')));
  assert.deepEqual(orbitCalls[1].args, [
    'bugbash', 'approve', runUnchecked, '--approve', '--plan-sha256', postCrossSha,
    '--points', 'F1=5', '--policy', 'maxAttempts=1',
  ]);

  const fzfCalls = readFileSync(fzfLog, 'utf8').trim().split('\n').map(JSON.parse);
  const reviewCalls = fzfCalls.filter(c => c.argv.includes(`--border-label= bugbash approve · ${runUnchecked} `));
  assert.equal(reviewCalls.length, 6);
  const firstReview = reviewCalls[0];
  assert.ok(firstReview.argv.includes('--no-input'));
  assert.ok(firstReview.argv.some(a => a.startsWith('--preview-window=right,62%,nowrap,')));
  assert.ok(firstReview.argv.includes('--track') && firstReview.argv.includes('--id-nth=1'));
  assert.ok(firstReview.argv.some(a => a.startsWith('--bind=space:execute-silent(') && a.includes('</dev/null)+reload-sync(') && a.includes('+refresh-preview')));
  assert.match(firstReview.stdin, /^F1\t/m);
  assert.match(firstReview.stdin, /^__policy__\t/m);
  assert.match(firstReview.stdin, /^__approve__\t/m);
  assert.ok(reviewCalls[1].argv.some(a => a.startsWith('--header=') && a.includes('existing BF task')), 'p on existing BF flashes header notice');
  assert.ok(reviewCalls[4].argv.some(a => a.startsWith('--header=') && a.includes('policy.maxAttempts')), 'invalid ctrl-y flashes error header notice');

  // Unminted approval resume path: skips review picker and resumes directly with recorded edits.
  const runResume = '2026-12-08-static-resume2';
  const resPlan = samplePlan({ run: runResume, crossChecked: true });
  mkdirSync(join(f.pool, runResume), { recursive: true });
  const resText = formatPlan(resPlan);
  writeFileSync(join(f.pool, runResume, 'PLAN.md'), resText);
  const resAppDir = join(f.bbState, 'approve', runResume);
  mkdirSync(resAppDir, { recursive: true });
  writeFileSync(join(resAppDir, 'crosscheck.json'), JSON.stringify({ planSha256: sha(Buffer.from(resText)), checker: 'codex', replays: { F1: { exit: 1, reading: 'failed' } } }));
  writeFileSync(join(resAppDir, 'approval.json'), JSON.stringify({
    run: runResume, at: '2026-12-08T03:00:00.000Z',
    edits: { drop: ['F2'], include: ['F1'], points: { F1: 3 }, policy: { maxAttempts: 2 } },
    planSha256: sha(Buffer.from(resText)),
  }));
  writeFileSync(calls, '');
  writeFileSync(fzfLog, '');
  writeFileSync(fzfQueue, JSON.stringify([
    { rc: 0, out: 'approve\tApprove a waiting plan\n' },
    { rc: 0, out: `${runResume}\t${runResume}\n` },
  ]));
  const resOut = spawnExited('zsh', ['-f', '-c', `
source "$OPS_DIR/fzf_style.sh"
source "$OPS_DIR/bugbash.zsh"
_ops_run() { shift; "$@"; }
ops_result() { print -r -- "RESULT:$*"; }
_ops_bugbash`], { env: tuiEnv, encoding: 'utf8' });
  assert.equal(resOut.status, 0, `${resOut.stderr}\n${resOut.stdout}`);
  assert.match(resOut.stdout, new RegExp(`RESULT:approved ${runResume}`));
  const resumeOrbit = readFileSync(calls, 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(resumeOrbit.map(c => c.args), [[
    'bugbash', 'approve', runResume, '--approve',
    '--drop', 'F2', '--include', 'F1', '--points', 'F1=3', '--policy', 'maxAttempts=2',
  ]]);
  const resumeFzf = readFileSync(fzfLog, 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(resumeFzf.length, 2, 'only action and plan pickers opened; review picker skipped on resume');
});

test('AC1: _ops_tty_sane heals corrupted termios across ops() loops while preserving caller control chars, and leaves piped non-TTY sessions untouched', { skip: NO_ZSH }, t => {
  const f = fixture(t);
  const pty = ptyRunFixture(mkdtempSync(join(tmpdir(), 'ops-tty-sane-')));
  t.after(() => pty.cleanup());
  const owned = ownedProcesses(t, f.root);
  const stubs = join(f.root, 'tty-stubs.zsh');
  const orbitHome = join(f.root, 'tty-orbit-home');
  const binDir = join(f.root, 'tty-bin');
  mkdirSync(join(orbitHome, 'bin'), { recursive: true });
  mkdirSync(binDir, { recursive: true });
  const ttyRun = '2026-12-08-static-tty1';
  f.putPlan(ttyRun, { crossChecked: true });
  const ttyStepFile = join(f.root, 'tty-step');
  writeFileSync(ttyStepFile, '0');

  // Fake orbit binary checks tty inside real _ops_bugbash_approve fallback and corrupts tty on exit.
  writeFileSync(join(orbitHome, 'bin/orbit'), `#!/bin/sh
echo "ORBIT_TTY=$(stty -a </dev/tty | tr '\\n' ' ')"
stty werase ^X -icrnl -isig -opost -onlcr -icanon -echo </dev/tty
`, { mode: 0o755 });

  // Fake fzf binary used by real ops_fzf inside _ops_menu_step (without fzf on PATH inside _ops_bugbash_approve -> or via stubs).
  writeFileSync(join(binDir, 'fzf'), `#!${process.execPath}
const fs = require('fs');
const argv = process.argv.slice(2);
if (argv[0] === '--version') { console.log('0.75.0'); process.exit(0); }
const step = Number(fs.readFileSync(process.env.TTY_STEP_FILE, 'utf8').trim()) + 1;
fs.writeFileSync(process.env.TTY_STEP_FILE, String(step));
if (step === 1) process.stdout.write('__pull__\\n');
else if (step === 2) process.stdout.write('__bugbash__\\n');
else process.stdout.write('__terminal__\\n');
`, { mode: 0o755 });

  writeFileSync(stubs, `
ORBIT_HOME=${JSON.stringify(orbitHome)}
_orbit_here() { return 0; }
_ops_cache_start() { _OPS_CACHE=$(mktemp -d); : > "$_OPS_CACHE/header"; : > "$_OPS_CACHE/menu.on"; : > "$_OPS_CACHE/unavailable"; : > "$_OPS_CACHE/pretype.tsv"; }
_ops_cache_stop() { rm -rf "$_OPS_CACHE"; }
_ops_toast() { :; }
_ops_menu_bindings() { :; }
_ops_list_width() { echo 80; }
_ops_pull() {
  print -r -- "PULL_TTY=$(stty -a </dev/tty | tr '\\n' ' ')"
  stty werase ^X -icrnl -isig -opost -onlcr -icanon -echo </dev/tty
}
_ops_bugbash() {
  # Simulate an earlier un-isolated producer corrupting /dev/tty right before _ops_bugbash_approve runs.
  stty werase ^X -icrnl -isig -opost -onlcr -icanon -echo </dev/tty
  PATH="${dirname(process.execPath)}:/usr/bin:/bin" _ops_bugbash_approve ${ttyRun}
  stty werase ^X -icrnl -isig -opost -onlcr -icanon -echo </dev/tty
}
`);

  // 1. Real PTY test: start with corrupted flags AND custom erase=^H werase=^W; run real ops() across _ops_menu_step, _ops_run, _ops_bugbash_approve, and _ops_terminal; assert termios AFTER child exit.
  const ptyPy = `
import json, os, select, sys, termios, time
sys.path.insert(0, ${JSON.stringify(resolve('tests/helpers'))})
from open_view_processes import fork
script = sys.argv[1]
pid, fd = fork()
if pid == 0:
    os.execvp('zsh', ['zsh', '-f', '-c', script])
out, deadline = b'', time.monotonic() + 20
while time.monotonic() < deadline:
    if select.select([fd], [], [], 0.05)[0]:
        try: d = os.read(fd, 65536)
        except OSError: d = b''
        if not d: break
        out += d
    done, st = os.waitpid(pid, os.WNOHANG)
    if done == pid:
        while select.select([fd], [], [], 0.05)[0]:
            try: d = os.read(fd, 65536)
            except OSError: d = b''
            if not d: break
            out += d
        break
else:
    os.killpg(pid, 9); os.waitpid(pid, 0); os.close(fd)
    raise SystemExit('PTY deadline exceeded')
attrs = termios.tcgetattr(fd)
os.close(fd)
sys.stdout.write(json.dumps({
    'exit': os.waitstatus_to_exitcode(st),
    'out': out.decode('utf-8', 'replace'),
    'icrnl': bool(attrs[0] & termios.ICRNL),
    'opost': bool(attrs[1] & termios.OPOST),
    'onlcr': bool(attrs[1] & termios.ONLCR),
    'isig': bool(attrs[3] & termios.ISIG),
    'icanon': bool(attrs[3] & termios.ICANON),
    'echo': bool(attrs[3] & termios.ECHO),
    'erase': ord(attrs[6][termios.VERASE]),
    'werase': ord(attrs[6][termios.VWERASE]),
}))
`;

  const zshScript = `
stty erase ^H werase ^W -icrnl -isig -opost -onlcr -icanon -echo
source ${JSON.stringify(join(OPS, 'agents.zsh'))}
ops
`;
  const ptyRes = spawnExited('python3', ['-c', ptyPy, zshScript], {
    cwd: f.main,
    env: pty.env({
      ...f.env,
      PATH: [binDir, dirname(process.execPath), '/usr/bin', '/bin'].join(':'),
      OPS_DIR: OPS,
      ORBIT_HOME: orbitHome,
      OPS_TEST_STUBS: stubs,
      TTY_STEP_FILE: ttyStepFile,
      TERM: 'xterm-256color',
    }),
    encoding: 'utf8',
    timeout: 25_000,
  });
  assert.equal(ptyRes.status, 0, `${ptyRes.stderr}\n${ptyRes.stdout}`);
  const after = JSON.parse(ptyRes.stdout);
  assert.equal(after.exit, 0);
  assert.equal(after.icrnl, true);
  assert.equal(after.opost, true);
  assert.equal(after.onlcr, true);
  assert.equal(after.isig, true);
  assert.equal(after.icanon, true);
  assert.equal(after.echo, true);
  assert.equal(after.erase, 8, 'caller erase (^H) survived _OPS_TTY_BASE');
  assert.equal(after.werase, 23, 'caller werase (^W) survived _OPS_TTY_BASE');
  const plainOut = after.out.replace(/\x1b\[[0-9;]*m/g, '');
  const pullLine = plainOut.split(/\r?\n/).find(l => l.includes('PULL_TTY='));
  const orbitLine = plainOut.split(/\r?\n/).find(l => l.includes('ORBIT_TTY='));
  assert.ok(pullLine, `missing PULL_TTY line in:\n${plainOut}`);
  assert.ok(orbitLine, `missing ORBIT_TTY line in:\n${plainOut}`);
  for (const [label, line] of [['PULL_TTY', pullLine], ['ORBIT_TTY', orbitLine]]) {
    for (const flag of ['icrnl', 'opost', 'onlcr', 'isig', 'icanon', 'echo']) {
      assert.match(line, new RegExp(`(?:^|\\s)${flag}(?:\\s|$)`), `${label} restored ${flag}: ${line}`);
    }
  }

  // 2. Piped non-TTY no-op test (WITHOUT setsid): a piped child calling _ops_tty_sane must never mutate parent controlling terminal.
  const pipedScript = `
stty -icrnl -isig -opost </dev/tty
zsh -f -c 'source ${JSON.stringify(join(OPS, 'agents.zsh'))}; _ops_tty_sane' </dev/null | cat
`;
  const pipedRes = spawnExited('python3', ['-c', ptyPy, pipedScript], {
    cwd: f.main, env: pty.env({ ...f.env, OPS_DIR: OPS, TERM: 'xterm-256color' }), encoding: 'utf8', timeout: 25_000,
  });
  assert.equal(pipedRes.status, 0, `${pipedRes.stderr}\n${pipedRes.stdout}`);
  const pipedAfter = JSON.parse(pipedRes.stdout);
  assert.equal(pipedAfter.exit, 0);
  assert.equal(pipedAfter.icrnl, false, 'piped _ops_tty_sane did not touch parent controlling terminal icrnl');
  assert.equal(pipedAfter.isig, false, 'piped _ops_tty_sane did not touch parent controlling terminal isig');
  assert.equal(pipedAfter.opost, false, 'piped _ops_tty_sane did not touch parent controlling terminal opost');
  void owned;
});
