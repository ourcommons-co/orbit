// Carbon-first Socrates default and fallback across seedlings (ops/socrates_mcp.mjs + ops/brainstorm.mjs),
// orbit pm critique (ops/pm.mjs), and the pre-drain gate (lib/socrates-incorporation.mjs + ops/drain.mjs),
// plus the socrates.carbonFirst config opt-out (T-MXABC63MR9DY).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnExited } from './helpers/child-status.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import { budgetFile } from '../lib/router/budget.mjs';
import { reviewDenials, reviewLaunchPlan, reviewScratch } from '../lib/antigravity-adapter.mjs';
import { checkSocratesGate, crossFamilyReviewer } from '../lib/socrates-incorporation.mjs';
import { brainstormProject, launch } from '../ops/brainstorm.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { createHandler, serverOptions, socratesTurn } from '../ops/socrates_mcp.mjs';
import { critiquePath } from '../ops/socrates.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPS = join(ROOT, 'ops');
const MCP_CLI = join(OPS, 'socrates_mcp.mjs');
const PM_CLI = join(OPS, 'pm.mjs');
const onMacOS = { skip: process.platform !== 'darwin' && 'Carbon review requires macOS sandbox-exec' };
const offMacOS = { skip: process.platform === 'darwin' && 'child-process non-darwin check runs on non-macOS hosts' };

const INIT = { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'seedling', version: '1' } } };
const callReview = (id, file) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'review', arguments: { file } } });

const AGY_STUB = `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path');
const argv = process.argv.slice(2);
if (argv[0] === '--version') { console.log(process.env.STUB_AGY_VERSION || '1.5.24'); process.exit(0); }
const cwd = process.cwd();
fs.appendFileSync(path.join(process.env.HOME, '.gemini', 'antigravity-cli', 'stub-turns.jsonl'), JSON.stringify({ argv, cwd, home: process.env.HOME }) + '\\n');
const id = 'c13f1ece-6947-486b-ba5d-60607d34b230';
console.log(JSON.stringify({ event: 'init', conversation_id: id, init: { model: 'gemini-4-carbon-high', cwd, permission_mode: 'always-proceed' } }));
if (process.env.STUB_AGY_402 === '1') {
  console.log(JSON.stringify({ event: 'result', result: { conversation_id: id, status: 'ERROR', error: 'HTTP 402 prepayment credits are depleted' } }));
  process.exit(1);
}
console.log(JSON.stringify({ event: 'result', result: { conversation_id: id, status: 'SUCCESS', response: 'Carbon critique: check the boundary.' } }));
`;

const CODEX_STUB = `#!${process.execPath}
const fs = require('node:fs');
const argv = process.argv.slice(2);
if (argv.includes('--version')) { console.log('fixture'); process.exit(0); }
if (argv.includes('mcp')) { console.log('[]'); process.exit(0); }
${POLICY_STUB}
fs.readFileSync(0, 'utf8');
if (process.env.STUB_CALLS) fs.appendFileSync(process.env.STUB_CALLS, JSON.stringify({ reviewer: 'codex', argv }) + '\\n');
if (process.env.STUB_CODEX_FAIL === '1') { console.error('codex fixture failure'); process.exit(7); }
console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Codex fallback critique.' } }));
`;

const CLAUDE_STUB = `#!${process.execPath}
const fs = require('node:fs');
const argv = process.argv.slice(2);
if (argv.includes('--version')) { console.log('fixture'); process.exit(0); }
fs.readFileSync(0, 'utf8');
if (process.env.STUB_CALLS) fs.appendFileSync(process.env.STUB_CALLS, JSON.stringify({ reviewer: 'claude', argv }) + '\\n');
if (process.env.STUB_CLAUDE_FAIL === '1') { console.error('claude fixture failure'); process.exit(9); }
console.log(JSON.stringify({ subtype: 'success', result: 'Claude fallback critique.' }));
`;

function carbonFixture(t, { google = false, googleSub = true, activate = true, carbonFirst = undefined } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'socrates-carbon-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), main = join(base, 'repo'), ideas = join(base, 'ideas'), wt = join(base, 'wt');
  for (const d of [home, main, ideas, wt, join(main, 'scripts'), join(main, 'backlog')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(main, 'scripts', 'backlog.sh'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(OPS, 'backlog_cli.mjs'))} "$@"\n`, { mode: 0o755 });
  const extra = {
    paths: { worktrees: wt, ideas },
    backlog: { dir: 'backlog', cli: 'scripts/backlog.sh', operator: 'operator' },
    router: { mode: 'automatic', policy: POLICY_VERSION },
    ...(carbonFirst !== undefined ? { socrates: { carbonFirst } } : {}),
  };
  adoptFixture(main, { base: 'main', backlog: false, chain: false, adapter: false, extra });
  writeFileSync(join(main, 'backlog', 'en-aaa111222333.md'), `---\nid: EN-AAA111222333\ntitle: Carbon fixture initiative\ntype: EN\nstatus: TODO\nowner: agent\nstream: implement\npoints: 1\ndepends_on: [T-AAA111222333]\ncreated: 2026-12-05\n---\n\nFixture initiative specification.\n`);
  writeFileSync(join(main, 'backlog', 't-aaa111222333.md'), `---\nid: T-AAA111222333\ntitle: Carbon fixture member\nstatus: TODO\nowner: agent\nstream: implement\npoints: 1\ndepends_on: []\ncreated: 2026-12-05\n---\n\nFixture member task.\n`);
  writeFileSync(join(main, '.gitignore'), '.orbit/\n');

  const gitEnv = { ...withoutOrbitEnv(), HOME: home, PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => {
    const r = spawnExited('git', ['-C', main, ...args], { env: gitEnv, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  };
  git('init', '-q', '-b', 'main'); hermeticGit(main);
  git('add', '.');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-q', '-m', 'init');

  const bin = join(home, 'bin');
  mkdirSync(bin, { recursive: true });
  let homes = {};
  let activationEnv = {};
  if (activate) {
    const act = fixtureActivation(main, home, { google, googleSub, reflection: false });
    homes = act.homes;
    activationEnv = act.env;
  }
  writeFileSync(join(bin, 'agy'), AGY_STUB, { mode: 0o755 });
  writeFileSync(join(bin, 'codex'), CODEX_STUB, { mode: 0o755 });
  writeFileSync(join(bin, 'claude'), CLAUDE_STUB, { mode: 0o755 });

  const callsLog = join(base, 'calls.jsonl');
  const note = join(ideas, '2026-12-05-carbon-review.md');
  writeFileSync(note, '# Carbon review idea\n\n## Verdict\nready\n');

  const env = {
    ...withoutOrbitEnv(activationEnv),
    HOME: home,
    CODEX_HOME: join(home, '.codex'),
    PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`,
    ORBIT_IDEAS: ideas,
    STUB_CALLS: callsLog,
    ...(google ? { GEMINI_API_KEY: 'fixture-only' } : {}),
  };
  mkdirSync(env.CODEX_HOME, { recursive: true });
  writeFileSync(join(env.CODEX_HOME, 'config.toml'), '');

  const mcpCall = (args, extraEnv = {}) => {
    const r = spawnExited(process.execPath, [MCP_CLI, '--note', note, '--ideas', ideas, ...args, '--context', main], {
      env: { ...env, ...extraEnv },
      encoding: 'utf8',
      timeout: 60_000,
      input: [INIT, callReview(1, note)].map((m) => JSON.stringify(m)).join('\n') + '\n',
    });
    assert.equal(r.status, 0, r.stderr);
    const msgs = Object.fromEntries(r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((m) => [m.id, m]));
    return msgs[1].result;
  };

  const pmCritique = (target = note, args = [], extraEnv = {}) => spawnExited(
    process.execPath, [PM_CLI, 'critique', target, ...args],
    { cwd: main, env: { ...env, ...extraEnv }, encoding: 'utf8', timeout: 60_000 },
  );

  const calls = () => {
    try { return readFileSync(callsLog, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); }
    catch { return []; }
  };
  const agyTurns = (provider) => {
    const f = homes[provider] ? join(homes[provider], '.gemini', 'antigravity-cli', 'stub-turns.jsonl') : null;
    if (!f) return [];
    try { return readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); }
    catch { return []; }
  };

  return { base, home, main, ideas, wt, note, env, homes, callsLog, mcpCall, pmCritique, calls, agyTurns };
}

test('socrates_mcp.mjs accepts --reviewer antigravity with optional --fallback codex|claude and refuses malformed combinations', () => {
  assert.deepEqual(
    serverOptions(['--note', '/i/a.md', '--ideas', '/i', '--reviewer', 'antigravity', '--fallback', 'codex', '--context', '/r']),
    { note: '/i/a.md', ideas: '/i', reviewer: 'antigravity', fallback: 'codex', context: '/r', profile: null },
  );
  assert.deepEqual(
    serverOptions(['--note', '/i/a.md', '--ideas', '/i', '--reviewer', 'antigravity', '--context', '/r']),
    { note: '/i/a.md', ideas: '/i', reviewer: 'antigravity', context: '/r', profile: null },
  );
  for (const bad of [
    ['--note', '/i/a.md', '--ideas', '/i', '--reviewer', 'antigravity', '--fallback', 'antigravity', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--reviewer', 'codex', '--fallback', 'claude', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--reviewer', 'antigravity', '--fallback', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--reviewer', 'gemini', '--context', '/r'],
  ]) {
    const r = spawnExited(process.execPath, [MCP_CLI, ...bad], { encoding: 'utf8', env: withoutOrbitEnv() });
    assert.equal(r.status, 64, `expected exit 64 for ${bad.join(' ')}, got ${r.status}`);
    assert.match(r.stderr, /usage: socrates_mcp\.mjs/);
  }
});

test('AC1+AC4: brainstorm.mjs launches socrates_mcp.mjs Carbon-first by default and restores today\'s choice when socrates.carbonFirst is false', (t) => {
  const def = carbonFixture(t, { activate: false });
  const off = carbonFixture(t, { activate: false, carbonFirst: false });

  for (const [agent, other] of [['claude', 'codex'], ['codex', 'claude']]) {
    const defaultProj = brainstormProject(loadProject(def.main));
    assert.equal(defaultProj.carbonFirst, true);
    const lDef = launch({ agent, topic: 'Carbon test', dir: def.main, main: def.main, wt: def.wt, sha: 'abc1234', ideas: def.ideas, project: defaultProj, yolo: false });
    assert.ok(lDef.command.includes('--reviewer antigravity') || lDef.command.includes('"--reviewer","antigravity"'), `${agent}: launches antigravity first`);
    assert.ok(lDef.command.includes(`--fallback ${other}`) || lDef.command.includes(`"--fallback","${other}"`), `${agent}: sets ${other} as fallback`);

    const offProj = brainstormProject(loadProject(off.main));
    assert.equal(offProj.carbonFirst, false);
    const lOff = launch({ agent, topic: 'Carbon test', dir: off.main, main: off.main, wt: off.wt, sha: 'abc1234', ideas: off.ideas, project: offProj, yolo: false });
    // The command names antigravity elsewhere too: its sandbox denies agy's file-store sign-in (~/**/antigravity-oauth-token).
    assert.ok(!lOff.command.includes('--reviewer antigravity') && !lOff.command.includes('"--reviewer","antigravity"') && !lOff.command.includes('--fallback'), `${agent}: carbonFirst=false omits antigravity and --fallback`);
    assert.ok(lOff.command.includes(`--reviewer ${other}`) || lOff.command.includes(`"--reviewer","${other}"`), `${agent}: carbonFirst=false restores ${other}`);
  }
});

test('AC1+AC2: Carbon runs when a Carbon seat is ready in both socrates_mcp.mjs and orbit pm critique', onMacOS, (t) => {
  const f = carbonFixture(t, { googleSub: true, google: false });
  const mcpRes = f.mcpCall(['--reviewer', 'antigravity', '--fallback', 'codex']);
  assert.equal(mcpRes.isError, false, mcpRes.content[0].text);
  const carbonCritique = join(f.ideas, '2026-12-05-carbon-review.socrates-antigravity.md');
  assert.ok(existsSync(carbonCritique), 'Carbon critique file written');
  assert.ok(!existsSync(join(f.ideas, '2026-12-05-carbon-review.socrates-codex.md')), 'fallback did not write a file');
  const text = readFileSync(carbonCritique, 'utf8');
  assert.ok(text.startsWith('# Socrates (antigravity) on 2026-12-05-carbon-review.md\n'));
  assert.match(text, /Carbon critique: check the boundary\./);
  assert.doesNotMatch(text, /Carbon did not run/);
  assert.deepEqual(f.calls(), [], 'fallback reviewer did not run');
  assert.equal(f.agyTurns('google-sub').length, 1);

  // orbit pm critique --single on a note (Carbon-first fallback path preserved alongside panel default)
  rmSync(carbonCritique, { force: true });
  const pmNote = f.pmCritique(f.note, ['--single', '--json'], { ORBIT_PM_PROVIDER: 'claude' });
  assert.equal(pmNote.status, 0, pmNote.stderr);
  const parsedNote = JSON.parse(pmNote.stdout);
  assert.equal(parsedNote.ok, true);
  assert.equal(parsedNote.reviewer, 'antigravity');
  assert.equal(parsedNote.carbon_refusal, null);
  assert.equal(parsedNote.output, carbonCritique);
  assert.match(readFileSync(carbonCritique, 'utf8'), /Carbon critique: check the boundary\./);

  // orbit pm critique with explicit --reviewer antigravity runs Carbon directly with no fallback
  rmSync(carbonCritique, { force: true });
  const pmExplicit = f.pmCritique(f.note, ['--reviewer', 'antigravity', '--json'], { ORBIT_PM_PROVIDER: 'claude' });
  assert.equal(pmExplicit.status, 0, pmExplicit.stderr);
  const parsedExplicit = JSON.parse(pmExplicit.stdout);
  assert.equal(parsedExplicit.ok, true);
  assert.equal(parsedExplicit.reviewer, 'antigravity');
  assert.equal(parsedExplicit.carbon_refusal, null);
  assert.equal(parsedExplicit.output, carbonCritique);

  // orbit pm critique --single on an EN- initiative bundle
  const pmEn = f.pmCritique('EN-AAA111222333', ['--single', '--json'], { ORBIT_PM_PROVIDER: 'claude' });
  assert.equal(pmEn.status, 0, pmEn.stderr);
  const parsedEn = JSON.parse(pmEn.stdout);
  assert.equal(parsedEn.ok, true);
  assert.equal(parsedEn.reviewer, 'antigravity');
  assert.equal(parsedEn.carbon_refusal, null);
  assert.match(parsedEn.output, /\.socrates-antigravity\.md$/);
  assert.match(readFileSync(parsedEn.output, 'utf8'), /Carbon critique: check the boundary\./);
  assert.deepEqual(readdirSync(join(f.main, '.orbit', 'pm', 'critique')), ['en-aaa111222333.json'], 'staging directory cleaned up and review record persisted');
});

test('AC1+AC2: when no Carbon seat is ready, both socrates_mcp.mjs and orbit pm critique fall back with Carbon did not run', (t) => {
  const f = carbonFixture(t, { google: false, googleSub: false });
  const mcpRes = f.mcpCall(['--reviewer', 'antigravity', '--fallback', 'codex']);
  assert.equal(mcpRes.isError, false, mcpRes.content[0].text);
  const codexCritique = join(f.ideas, '2026-12-05-carbon-review.socrates-codex.md');
  assert.ok(existsSync(codexCritique));
  assert.ok(!existsSync(join(f.ideas, '2026-12-05-carbon-review.socrates-antigravity.md')));
  const lines = readFileSync(codexCritique, 'utf8').split('\n');
  assert.equal(lines[0], '# Socrates (codex) on 2026-12-05-carbon-review.md');
  assert.match(lines[1], /^\*\*Carbon did not run:\*\* .*no Carbon worker home is ready/);
  assert.match(readFileSync(codexCritique, 'utf8'), /Codex fallback critique\./);
  assert.ok(mcpRes.content[0].text.includes(lines[1]), 'MCP result carries the Carbon did not run line');

  // orbit pm critique --single falls back to codex (from claude PM) and claude (from codex PM)
  for (const [pmProvider, expected] of [['claude', 'codex'], ['codex', 'claude']]) {
    const r = f.pmCritique(f.note, ['--single', '--json'], { ORBIT_PM_PROVIDER: pmProvider });
    assert.equal(r.status, 0, r.stderr);
    const payload = JSON.parse(r.stdout);
    assert.equal(payload.ok, true);
    assert.equal(payload.reviewer, expected);
    assert.match(payload.carbon_refusal, /no Carbon worker home is ready/);
    assert.equal(payload.output, critiquePath(f.note, expected, { ideas: f.ideas, main: f.main }));
    const bodyLines = readFileSync(payload.output, 'utf8').split('\n');
    assert.equal(bodyLines[0], `# Socrates (${expected}) on 2026-12-05-carbon-review.md`);
    assert.equal(bodyLines[1], `**Carbon did not run:** ${payload.carbon_refusal}`);
  }
});

test('AC1+AC2: an unchecked agy release falls back with Carbon did not run on both surfaces', (t) => {
  const f = carbonFixture(t, { googleSub: true, google: false });
  const mcpRes = f.mcpCall(['--reviewer', 'antigravity', '--fallback', 'claude'], { STUB_AGY_VERSION: '1.5.23' });
  assert.equal(mcpRes.isError, false, mcpRes.content[0].text);
  const claudeCritique = join(f.ideas, '2026-12-05-carbon-review.socrates-claude.md');
  const lines = readFileSync(claudeCritique, 'utf8').split('\n');
  assert.equal(lines[0], '# Socrates (claude) on 2026-12-05-carbon-review.md');
  assert.match(lines[1], /^\*\*Carbon did not run:\*\* "1\.5\.23" is not the release this adapter was checked against agy 1\.5\.24/);

  const pmRes = f.pmCritique(f.note, ['--single', '--json'], { ORBIT_PM_PROVIDER: 'codex', STUB_AGY_VERSION: '1.5.23' });
  assert.equal(pmRes.status, 0, pmRes.stderr);
  const payload = JSON.parse(pmRes.stdout);
  assert.equal(payload.reviewer, 'claude');
  assert.match(payload.carbon_refusal, /"1\.5\.23" is not the release/);
});

test('AC1+AC2: Carbon HTTP 402 and exhausted paid bound fall back with Carbon did not run', onMacOS, (t) => {
  // HTTP 402 from agy on the paid google seat
  const f402 = carbonFixture(t, { google: true, googleSub: false });
  const mcp402 = f402.mcpCall(['--reviewer', 'antigravity', '--fallback', 'codex'], { STUB_AGY_402: '1' });
  assert.equal(mcp402.isError, false, mcp402.content[0].text);
  const codexOut = join(f402.ideas, '2026-12-05-carbon-review.socrates-codex.md');
  const lines402 = readFileSync(codexOut, 'utf8').split('\n');
  assert.equal(lines402[0], '# Socrates (codex) on 2026-12-05-carbon-review.md');
  assert.match(lines402[1], /^\*\*Carbon did not run:\*\* .*402.*prepayment credits are depleted/);
  assert.equal(f402.agyTurns('google').length, 1);

  const pm402 = f402.pmCritique(f402.note, ['--single', '--json'], { ORBIT_PM_PROVIDER: 'claude', STUB_AGY_402: '1' });
  assert.equal(pm402.status, 0, pm402.stderr);
  const payload402 = JSON.parse(pm402.stdout);
  assert.equal(payload402.reviewer, 'codex');
  assert.match(payload402.carbon_refusal, /402/);

  // Router paid bound ceiling exhausted before agy starts
  const fBound = carbonFixture(t, { google: true, googleSub: false });
  const ledger = budgetFile(fBound.env);
  mkdirSync(dirname(ledger), { recursive: true });
  writeFileSync(ledger, JSON.stringify({
    version: 1, target_usd: 25, ceiling_usd: 75,
    reservations: { exhausted: { amount: 75, state: 'settled', spent: 75, day: '2026-12-05' } },
  }));
  const pmBound = fBound.pmCritique(fBound.note, ['--single', '--json'], { ORBIT_PM_PROVIDER: 'claude' });
  assert.equal(pmBound.status, 0, pmBound.stderr);
  const payloadBound = JSON.parse(pmBound.stdout);
  assert.equal(payloadBound.reviewer, 'codex');
  assert.match(payloadBound.carbon_refusal, /router budget: paid-ceiling/);
  assert.equal(fBound.agyTurns('google').length, 0, 'paid-bound refusal happens before agy runs');
  const boundLines = readFileSync(payloadBound.output, 'utf8').split('\n');
  assert.equal(boundLines[1], `**Carbon did not run:** ${payloadBound.carbon_refusal}`);
});

test('AC1: non-darwin refusal triggers fallback with Carbon did not run (boundary test on every platform)', async (t) => {
  const f = carbonFixture(t, { googleSub: true, google: false });
  // Obtain the real non-darwin refusal message from lib/antigravity-adapter.mjs reviewLaunchPlan.
  const scratch = reviewScratch(f.main, { env: f.env });
  t.after(() => scratch.cleanup());
  let platformMessage = '';
  try {
    reviewLaunchPlan({
      prompt: 'Review this note.',
      scratch,
      model: 'gemini-4-carbon-high',
      workerHome: f.homes['google-sub'],
      authMode: 'subscription',
      env: f.env,
      deny: reviewDenials([], f.home),
      platform: 'linux',
    });
  } catch (e) { platformMessage = e.message; }
  assert.match(platformMessage, /runs only inside macOS \/usr\/bin\/sandbox-exec/);

  const handle = createHandler({
    note: f.note,
    ideas: f.ideas,
    reviewer: 'antigravity',
    fallback: 'codex',
    context: f.main,
    turn: async (opts) => (opts.reviewer === 'antigravity'
      ? { code: 1, out: '', err: `socrates: ${platformMessage}\n` }
      : socratesTurn({ ...opts, env: f.env })),
  });
  await handle(INIT);
  const res = (await handle(callReview(1, f.note))).result;
  assert.equal(res.isError, false, res.content[0].text);
  const codexOut = join(f.ideas, '2026-12-05-carbon-review.socrates-codex.md');
  const lines = readFileSync(codexOut, 'utf8').split('\n');
  assert.equal(lines[0], '# Socrates (codex) on 2026-12-05-carbon-review.md');
  assert.equal(lines[1], `**Carbon did not run:** ${platformMessage}`);
  assert.match(readFileSync(codexOut, 'utf8'), /Codex fallback critique\./);
});

test('AC1+AC2: non-darwin child processes fall back with Carbon did not run', offMacOS, (t) => {
  const f = carbonFixture(t, { googleSub: true, google: false });
  const mcpRes = f.mcpCall(['--reviewer', 'antigravity', '--fallback', 'codex']);
  assert.equal(mcpRes.isError, false, mcpRes.content[0].text);
  const codexOut = join(f.ideas, '2026-12-05-carbon-review.socrates-codex.md');
  assert.match(readFileSync(codexOut, 'utf8').split('\n')[1], /^\*\*Carbon did not run:\*\* .*runs only inside macOS \/usr\/bin\/sandbox-exec/);

  const pmRes = f.pmCritique(f.note, ['--single', '--json'], { ORBIT_PM_PROVIDER: 'claude' });
  assert.equal(pmRes.status, 0, pmRes.stderr);
  const payload = JSON.parse(pmRes.stdout);
  assert.equal(payload.reviewer, 'codex');
  assert.match(payload.carbon_refusal, /runs only inside macOS \/usr\/bin\/sandbox-exec/);
});

test('AC1+AC2: when both Carbon and the fallback fail, both reasons are returned and no critique is written', (t) => {
  const f = carbonFixture(t, { google: false, googleSub: false });
  const mcpRes = f.mcpCall(['--reviewer', 'antigravity', '--fallback', 'codex'], { STUB_CODEX_FAIL: '1' });
  assert.equal(mcpRes.isError, true);
  assert.match(mcpRes.content[0].text, /no Carbon worker home is ready/);
  assert.match(mcpRes.content[0].text, /codex fixture failure/);
  assert.deepEqual(readdirSync(f.ideas), ['2026-12-05-carbon-review.md'], 'no critique written when both fail');

  const pmRes = f.pmCritique(f.note, ['--single', '--json'], { ORBIT_PM_PROVIDER: 'claude', STUB_CODEX_FAIL: '1' });
  assert.equal(pmRes.status, 1);
  assert.match(pmRes.stderr, /no Carbon worker home is ready/);
  assert.match(pmRes.stderr, /codex fixture failure/);
  assert.deepEqual(readdirSync(f.ideas), ['2026-12-05-carbon-review.md']);
});

test('AC4: socrates.carbonFirst: false turns Carbon-first off in orbit pm critique --single and the pre-drain gate', (t) => {
  const f = carbonFixture(t, { googleSub: true, google: false, carbonFirst: false });
  for (const [pmProvider, expected] of [['claude', 'codex'], ['codex', 'claude']]) {
    const r = f.pmCritique(f.note, ['--single', '--json'], { ORBIT_PM_PROVIDER: pmProvider });
    assert.equal(r.status, 0, r.stderr);
    const payload = JSON.parse(r.stdout);
    assert.equal(payload.reviewer, expected);
    assert.equal(payload.carbon_refusal, null);
    assert.doesNotMatch(readFileSync(payload.output, 'utf8'), /Carbon did not run/);
  }
  assert.equal(f.agyTurns('google-sub').length, 0, 'Carbon was never tried when carbonFirst is false');

  // Pre-drain gate respects carbonFirst: false
  const tasks = [
    { id: 'T-1', spec: { consequence: 'low', effects: { writes: ['a.mjs'] } } },
    { id: 'T-2', spec: { consequence: 'low', effects: { writes: ['b.mjs'] } } },
    { id: 'T-3', spec: { consequence: 'low', effects: { writes: ['c.mjs'] } } },
  ];
  assert.equal(crossFamilyReviewer('claude', { carbonFirst: true }), 'antigravity');
  assert.equal(crossFamilyReviewer('claude', { carbonFirst: false }), 'codex');
  assert.equal(crossFamilyReviewer('codex', { carbonFirst: false }), 'claude');
  assert.equal(checkSocratesGate({ tasks, defaultAuthor: 'claude', carbonFirst: true }).recommended_reviewer, 'antigravity');
  assert.equal(checkSocratesGate({ tasks, defaultAuthor: 'claude', carbonFirst: false }).recommended_reviewer, 'codex');
  assert.equal(checkSocratesGate({ tasks, defaultAuthor: 'codex', carbonFirst: false }).recommended_reviewer, 'claude');
});

test('AC1+AC2: explicit --reviewer runs exactly that reviewer with no fallback', (t) => {
  // socrates_mcp.mjs with --reviewer antigravity and no --fallback fails without calling codex/claude
  const fNoSeat = carbonFixture(t, { google: false, googleSub: false });
  const mcpOnly = fNoSeat.mcpCall(['--reviewer', 'antigravity']);
  assert.equal(mcpOnly.isError, true);
  assert.match(mcpOnly.content[0].text, /no Carbon worker home is ready/);
  assert.deepEqual(fNoSeat.calls(), [], 'no fallback attempted without --fallback');
  assert.deepEqual(readdirSync(fNoSeat.ideas), ['2026-12-05-carbon-review.md']);

  // orbit pm critique --reviewer antigravity with no ready seat fails with no fallback
  const pmAgyFail = fNoSeat.pmCritique(fNoSeat.note, ['--reviewer', 'antigravity']);
  assert.equal(pmAgyFail.status, 1);
  assert.match(pmAgyFail.stderr, /no Carbon worker home is ready/);
  assert.deepEqual(fNoSeat.calls(), []);

  // orbit pm critique --reviewer claude runs claude directly even when Carbon is ready
  const fReady = carbonFixture(t, { googleSub: true, google: false });
  const pmClaude = fReady.pmCritique(fReady.note, ['--reviewer', 'claude', '--json'], { ORBIT_PM_PROVIDER: 'claude' });
  assert.equal(pmClaude.status, 0, pmClaude.stderr);
  const claudePayload = JSON.parse(pmClaude.stdout);
  assert.equal(claudePayload.reviewer, 'claude');
  assert.equal(claudePayload.carbon_refusal, null);
  assert.equal(fReady.agyTurns('google-sub').length, 0);
  assert.doesNotMatch(readFileSync(claudePayload.output, 'utf8'), /Carbon did not run/);

  // orbit pm critique --reviewer codex fails with no fallback when codex fails
  const pmCodexFail = fReady.pmCritique(fReady.note, ['--reviewer', 'codex'], { STUB_CODEX_FAIL: '1' });
  assert.equal(pmCodexFail.status, 1);
  assert.match(pmCodexFail.stderr, /codex fixture failure/);
  assert.equal(fReady.agyTurns('google-sub').length, 0);

  // Invalid --reviewer is refused before running any reviewer
  const pmBad = fReady.pmCritique(fReady.note, ['--reviewer', 'gemini']);
  assert.equal(pmBad.status, 1);
  assert.match(pmBad.stderr, /--reviewer must be antigravity, claude or codex/);
});
