// Contained brainstorm seedling host-side frontier panel mode for ops/socrates_mcp.mjs (--panel),
// verifying parallel blinded panel execution, --deny-credentials isolation, repeat-pass `again`,
// strict note/argument confinement, and failure modes (EN-MXAA9ZWKRYRM, AC2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnExited } from './helpers/child-status.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';
import { PANEL_TOOL, checkRequest, panelArgs, serverOptions } from '../ops/socrates_mcp.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MCP_CLI = join(ROOT, 'ops', 'socrates_mcp.mjs');
const INIT = { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'seedling', version: '1' } } };
const LIST = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} };
const callReview = (id, args) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'review', arguments: args } });

function panelMcpFixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'socrates-mcp-panel-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const main = join(base, 'repo');
  const ideas = join(base, 'ideas');
  const bin = join(base, 'bin');
  const activeDir = join(base, 'in-flight');
  for (const d of [home, main, ideas, bin, activeDir, join(home, '.codex')]) mkdirSync(d, { recursive: true });
  adoptFixture(main, { base: 'main', backlog: false, chain: false, adapter: false, extra: { paths: { ideas } } });
  const gitEnv = { ...withoutOrbitEnv(), HOME: home, PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => {
    const r = spawnExited('git', ['-C', main, ...args], { env: gitEnv, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  };
  git('init', '-q', '-b', 'main'); hermeticGit(main);
  git('add', '.');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-q', '-m', 'init');

  // Seed dummy login files under fixture HOME so credential denial rules cover real paths without touching operator HOME.
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', '.credentials.json'), '{"secret":"fixture-only"}');
  writeFileSync(join(home, '.codex', 'auth.json'), '{"secret":"fixture-only"}');
  writeFileSync(join(home, '.codex', 'config.toml'), '');

  const callsLog = join(base, 'calls.jsonl');
  for (const reviewer of ['codex', 'claude']) {
    writeFileSync(join(bin, reviewer), `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('fixture'); process.exit(0); }
if (args.includes('mcp')) { console.log('[]'); process.exit(0); }
${reviewer === 'codex' ? POLICY_STUB : ''}
if (args[0] === 'login' || args[0] === 'auth') process.exit(0);
const input = fs.readFileSync(0, 'utf8');
const marker = path.join(process.env.ACTIVE_DIR, '${reviewer}-' + process.pid);
fs.writeFileSync(marker, '1');
let concurrent = fs.readdirSync(process.env.ACTIVE_DIR).length;
const finish = () => {
  concurrent = Math.max(concurrent, fs.readdirSync(process.env.ACTIVE_DIR).length);
  fs.appendFileSync(process.env.CALLS_LOG, JSON.stringify({ reviewer: '${reviewer}', concurrent, args, input }) + '\\n');
  try { fs.unlinkSync(marker); } catch {}
  if (process.env.STUB_FAIL_ALL === '1') { console.error('${reviewer} stub failed'); process.exit(7); }
  console.log(JSON.stringify(${reviewer === 'codex'
    ? "{ type: 'item.completed', item: { type: 'agent_message', text: 'Codex seedling panel catch: verify write-set bounds.' } }"
    : "{ subtype: 'success', result: 'Claude seedling panel catch: check digest normalization.' }"}));
};
const deadline = Date.now() + 1500;
const poll = () => {
  concurrent = Math.max(concurrent, fs.readdirSync(process.env.ACTIVE_DIR).length);
  if (concurrent >= 2 || Date.now() >= deadline) { finish(); return; }
  setTimeout(poll, 20);
};
setTimeout(poll, 25);
`, { mode: 0o755 });
  }

  const note = join(ideas, '2026-12-06-seedling-spec.md');
  writeFileSync(note, '# Seedling Spec\n\n## Architecture\nSerial polling over HTTP.\n');

  const env = {
    ...withoutOrbitEnv(),
    HOME: home,
    CODEX_HOME: join(home, '.codex'),
    PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`,
    ORBIT_IDEAS: ideas,
    ACTIVE_DIR: activeDir,
    CALLS_LOG: callsLog,
  };

  const rpc = (cliArgs, messages, extraEnv = {}) => {
    const r = spawnExited(process.execPath, [MCP_CLI, '--note', note, '--ideas', ideas, ...cliArgs, '--context', main], {
      env: { ...env, ...extraEnv },
      encoding: 'utf8',
      timeout: 60_000,
      input: messages.map((m) => JSON.stringify(m)).join('\n') + '\n',
    });
    assert.equal(r.status, 0, r.stderr);
    return Object.fromEntries(r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((m) => [m.id, m]));
  };

  const calls = () => {
    try { return readFileSync(callsLog, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); }
    catch { return []; }
  };

  return { base, home, main, ideas, note, env, rpc, calls };
}

test('serverOptions and panelArgs accept --panel options, always pass --deny-credentials, and refuse conflicting flags', () => {
  assert.deepEqual(
    serverOptions(['--note', '/i/a.md', '--ideas', '/i', '--panel', '--context', '/r']),
    { note: '/i/a.md', ideas: '/i', panel: true, context: '/r', profile: null },
  );
  assert.deepEqual(
    serverOptions(['--note', '/i/a.md', '--ideas', '/i', '--panel', '--reviewers', 'codex,claude', '--require-all', '--allow-degraded', 'Carbon depleted', '--again', 'V2 rewrite', '--profile', 'careful', '--context', '/r']),
    { note: '/i/a.md', ideas: '/i', panel: true, context: '/r', profile: 'careful', reviewers: ['codex', 'claude'], requireAll: true, allowDegraded: 'Carbon depleted', again: 'V2 rewrite' },
  );

  const argv = panelArgs({ file: '/i/a.md', context: '/r', reviewers: ['codex', 'claude'], requireAll: true, allowDegraded: 'Carbon depleted', again: 'V2 rewrite', profile: 'careful' });
  assert.equal(argv[1], 'panel');
  assert.ok(argv.includes('--deny-credentials'), 'panelArgs must always include --deny-credentials');
  assert.equal(argv[argv.indexOf('--reviewers') + 1], 'codex,claude');
  assert.ok(argv.includes('--require-all'));
  assert.equal(argv[argv.indexOf('--allow-degraded') + 1], 'Carbon depleted');
  assert.equal(argv[argv.indexOf('--again') + 1], 'V2 rewrite');
  assert.equal(argv[argv.indexOf('--profile') + 1], 'careful');

  // Single-reviewer Carbon-first shape stays byte-identical.
  assert.deepEqual(
    serverOptions(['--note', '/i/a.md', '--ideas', '/i', '--reviewer', 'antigravity', '--fallback', 'codex', '--context', '/r']),
    { note: '/i/a.md', ideas: '/i', reviewer: 'antigravity', fallback: 'codex', context: '/r', profile: null },
  );

  // Failure modes: conflicting flags, duplicate/unknown reviewers, blank reasons, unknown options exit 64.
  for (const bad of [
    ['--note', '/i/a.md', '--ideas', '/i', '--panel', '--reviewer', 'codex', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--panel', '--fallback', 'claude', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--reviewer', 'codex', '--require-all', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--reviewer', 'antigravity', '--reviewers', 'codex,claude', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--panel', '--reviewers', 'codex,codex', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--panel', '--reviewers', 'gemini', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--panel', '--allow-degraded', '   ', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--panel', '--again', '   ', '--context', '/r'],
    ['--note', '/i/a.md', '--ideas', '/i', '--panel', '--bogus', '--context', '/r'],
  ]) {
    const r = spawnExited(process.execPath, [MCP_CLI, ...bad], { encoding: 'utf8', env: withoutOrbitEnv() });
    assert.equal(r.status, 64, `expected exit 64 for ${bad.join(' ')}, got ${r.status}`);
    assert.match(r.stderr, /usage: socrates_mcp\.mjs/);
  }
});

test('socrates_mcp.mjs --panel runs parallel blinded frontier panel with --deny-credentials and supports repeat pass with again', (t) => {
  const f = panelMcpFixture(t);

  // Pass 1: tools/list advertises PANEL_TOOL, review runs codex & claude concurrently with credential denials.
  const pass1 = f.rpc(['--panel', '--reviewers', 'codex,claude'], [INIT, LIST, callReview(2, { file: f.note })]);
  assert.deepEqual(pass1[1].result.tools, [PANEL_TOOL]);
  const res1 = pass1[2].result;
  assert.equal(res1.isError, false, res1.content[0].text);
  const text1 = res1.content[0].text;
  const panelPath = join(f.ideas, '2026-12-06-seedling-spec.socrates-panel.md');
  assert.ok(existsSync(panelPath), 'panel record written beside seedling note');
  assert.ok(existsSync(join(f.ideas, '2026-12-06-seedling-spec.socrates-codex.md')));
  assert.ok(existsSync(join(f.ideas, '2026-12-06-seedling-spec.socrates-claude.md')));
  assert.match(text1, /Panel record written to .*\.socrates-panel\.md/);
  assert.match(text1, /Codex seedling panel catch: verify write-set bounds\./);
  assert.match(text1, /Claude seedling panel catch: check digest normalization\./);

  const calls1 = f.calls();
  assert.equal(calls1.length, 2);
  assert.ok(calls1.some((c) => c.concurrent >= 2), 'panel reviewers ran in parallel');
  const codexCall = calls1.find((c) => c.reviewer === 'codex');
  const claudeCall = calls1.find((c) => c.reviewer === 'claude');
  const codexFs = codexCall.args.find((a) => a.startsWith('permissions.orbit_review.filesystem=')) ?? '';
  assert.ok(codexFs.includes(`${JSON.stringify(join(f.home, '.codex', 'auth.json'))}="deny"`), 'codex denies login credentials');
  assert.ok(codexFs.includes(`${JSON.stringify(join(f.home, '.claude', '.credentials.json'))}="deny"`), 'codex denies claude credentials');
  const claudeSettings = JSON.parse(claudeCall.args[claudeCall.args.indexOf('--settings') + 1]);
  assert.ok(claudeSettings.permissions.deny.some((rule) => rule.includes('.credentials.json')), 'claude denies credentials');
  assert.ok(claudeSettings.permissions.deny.some((rule) => rule.includes('.codex/auth.json')), 'claude denies codex auth');

  // Repeat call without `again` refuses cleanly.
  const dup = f.rpc(['--panel', '--reviewers', 'codex,claude'], [INIT, callReview(2, { file: f.note })]);
  assert.equal(dup[2].result.isError, true);
  assert.match(dup[2].result.content[0].text, /material rewrite needs --again/);

  // Substantive V2 rewrite + `again` succeeds with Pass 2.
  writeFileSync(f.note, '# Seedling Spec\n\n## Architecture\nParallel blinded execution with Promise.all.\n');
  const pass2 = f.rpc(['--panel', '--reviewers', 'codex,claude'], [INIT, callReview(2, { file: f.note, again: 'Rewrote Architecture for parallel execution' })]);
  assert.equal(pass2[2].result.isError, false, pass2[2].result.content[0].text);
  assert.match(readFileSync(panelPath, 'utf8'), /^Pass: 2$/m);
  assert.match(readFileSync(panelPath, 'utf8'), /^Again: Rewrote Architecture for parallel execution$/m);
});

test('socrates_mcp.mjs --panel refuses non-designated files, extra args, invalid again, and strict panel failures', (t) => {
  const f = panelMcpFixture(t);
  const otherNote = join(f.ideas, 'other.md');
  writeFileSync(otherNote, '# Other note\n');

  assert.equal(checkRequest({ file: f.note, reviewer: 'codex' }, { note: f.note, ideas: f.ideas, panel: true }).ok, false);
  assert.equal(checkRequest({ file: f.note, allowDegraded: 'bypass' }, { note: f.note, ideas: f.ideas, panel: true }).ok, false);
  assert.equal(checkRequest({ file: f.note, again: '   ' }, { note: f.note, ideas: f.ideas, panel: true }).ok, false);
  assert.equal(checkRequest({ file: f.note, again: 'line1\nline2' }, { note: f.note, ideas: f.ideas, panel: true }).ok, false);

  const refused = f.rpc(['--panel', '--reviewers', 'codex,claude'], [
    INIT,
    callReview(2, { file: otherNote }),
    callReview(3, { file: f.note, reviewers: 'codex' }),
    callReview(4, { file: f.note, again: '' }),
  ]);
  for (const id of [2, 3, 4]) assert.equal(refused[id].result.isError, true, `id ${id} must fail`);
  assert.match(refused[2].result.content[0].text, /reviews only this session's idea note/);
  assert.match(refused[3].result.content[0].text, /takes only file \(and optional again\)/);
  assert.match(refused[4].result.content[0].text, /again must be a non-empty single-line rewrite reason/);
  assert.deepEqual(f.calls(), [], 'no reviewer started on refused arguments');

  // Strict failure when all panel reviewers fail returns isError: true.
  const failed = f.rpc(['--panel', '--reviewers', 'codex,claude'], [INIT, callReview(2, { file: f.note })], { STUB_FAIL_ALL: '1' });
  assert.equal(failed[2].result.isError, true);
  assert.match(failed[2].result.content[0].text, /The panel review failed/);

  // On Darwin, --require-all without antigravity returns isError: true (fails closed rather than reporting success).
  if (process.platform === 'darwin') {
    const fStrict = panelMcpFixture(t);
    const missingSeat = fStrict.rpc(['--panel', '--require-all'], [INIT, callReview(2, { file: fStrict.note })]);
    assert.equal(missingSeat[2].result.isError, true);
    assert.match(missingSeat[2].result.content[0].text, /--require-all failed on darwin/);
  }
});
