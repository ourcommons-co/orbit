import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { BUGBASH_LADDER } from '../plugin/lib/config.mjs';
import { grantRecord } from '../lib/router/grants.mjs';
import { formatPlan } from '../ops/bugbash_format.mjs';
import { textCols } from '../ops/markdown_view.mjs';
import { buildBugbashView, initiativeRows, isRunner, planRows, previewText, readBugbashSnapshot, readLive, rowText } from '../ops/bugbash_view.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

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

  // 2. Approve waiting plan runs orbit bugbash approve <run>
  r = runZsh(`
ops_fzf() {
  local lines=$(cat)
  if [[ " $* " == *" --prompt run "* ]]; then print -r -- "$lines" | head -n1
  else print -r -- $'approve\\tApprove'; fi
}
_ops_bugbash`);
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
