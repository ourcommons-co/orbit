// BF-MVZTXGHN877Y: Codex 0.166.0 persists `trust_level = "trusted"` for its working directory in $CODEX_HOME/config.toml
// whenever it starts with a writable sandbox. Orbit's Codex launches (BATCH units, headless dispatch) snapshot the
// entry and reverse only it on exit. A stub `codex` reproduces the persist exactly; the last case runs the
// installed client against a loopback provider when one is present, and is skipped otherwise. Newer clients
// (observed on 0.171.0 and 0.172.0) leave trust unchanged; the guard must then be a no-op.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnExited } from './helpers/child-status.mjs';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { restoreText, restoreTrust, trustSnapshot } from '../lib/codex-trust.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const OPERATOR = 'model = "gpt-6.1-sol"\n\n[features]\nprevent_idle_sleep = true\n\n[mcp_servers.playwright]\ncommand = "npx"\n';
const persisted = (dir) => `\n[projects.${JSON.stringify(dir)}]\ntrust_level = "trusted"\n`;

function scratch(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'codex-trust-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), repo = join(base, 'repo'), bin = join(base, 'bin');
  for (const d of [join(home, '.codex'), repo, bin]) mkdirSync(d, { recursive: true });
  // The stub persists trust the way 0.166.0 does: one table inserted after the existing text.
  writeFileSync(join(bin, 'codex'), `#!${process.execPath}\nconst fs = require('fs'), path = require('path');\n` +
    "const file = path.join(process.env.CODEX_HOME || path.join(process.env.HOME, '.codex'), 'config.toml');\n" +
    "const key = JSON.stringify(fs.realpathSync(process.cwd()));\nconst text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';\n" +
    "const at = text.indexOf(`[projects.${key}]`);\n" +
    "if (at === -1) fs.writeFileSync(file, text + `\\n[projects.${key}]\\ntrust_level = \"trusted\"\\n`);\n" +
    "else fs.writeFileSync(file, text.replace(/trust_level = \"untrusted\"/, 'trust_level = \"trusted\"'));\n" +
    "console.log(JSON.stringify({ type: 'thread.started', thread_id: '01a19e00-0000-7000-8000-000000000001' }));\n" +
    "console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 0, output_tokens: 0 } }));\n");
  chmodSync(join(bin, 'codex'), 0o755);
  const config = join(home, '.codex', 'config.toml');
  const env = { PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, HOME: home, TMPDIR: join(base) };
  return { base, home, repo, bin, config, env };
}

test('restore removes only the table this launch added and keeps every other byte', () => {
  for (const before of [OPERATOR, OPERATOR + '\n[projects."/elsewhere"]\ntrust_level = "untrusted"\n']) {
    const after = before + persisted('/w/repo');
    const { text, changed } = restoreText(after, [{ key: '/w/repo', before: null }]);
    assert.equal(text, before);
    assert.deepEqual(changed, [{ key: '/w/repo', action: 'removed' }]);
  }
  // Codex inserts the table before later tables too: the blank line that separates the next table stays.
  const middle = 'a = 1\n\n[projects."/w/repo"]\ntrust_level = "trusted"\n\n[mcp_servers.x]\ncommand = "y"\n';
  assert.equal(restoreText(middle, [{ key: '/w/repo', before: null }]).text, 'a = 1\n\n[mcp_servers.x]\ncommand = "y"\n');
});

test('restore puts back an explicit untrusted entry and leaves pre-existing trust and foreign tables alone', () => {
  const untrusted = OPERATOR + '\n[projects."/w/repo"]\ntrust_level = "untrusted"\n';
  const flipped = untrusted.replace('"untrusted"', '"trusted"');
  assert.equal(restoreText(flipped, [{ key: '/w/repo', before: '[projects."/w/repo"]\ntrust_level = "untrusted"' }]).text, untrusted);
  const trusted = OPERATOR + persisted('/w/repo');
  assert.deepEqual(restoreText(trusted, [{ key: '/w/repo', before: persisted('/w/repo').trim() }]), { text: trusted, changed: [] });
  // A new table carrying other keys was not the trust persist alone: it is left for the operator.
  const other = OPERATOR + '\n[projects."/w/repo"]\ntrust_level = "trusted"\nnotes = "kept"\n';
  assert.deepEqual(restoreText(other, [{ key: '/w/repo', before: null }]).changed, []);
});

test('restore keeps a concurrent writer\'s edit and never fails when the config is missing', (t) => {
  const s = scratch(t);
  writeFileSync(s.config, OPERATOR);
  const snap = trustSnapshot(s.repo, { env: s.env });
  writeFileSync(s.config, OPERATOR + persisted(s.repo) + '\n[tui]\nnotice = true\n');   // Codex, then another writer
  assert.deepEqual(restoreTrust(snap).changed, [{ key: s.repo, action: 'removed' }]);
  assert.equal(readFileSync(s.config, 'utf8'), OPERATOR + '\n[tui]\nnotice = true\n');
  rmSync(s.config);
  assert.deepEqual(restoreTrust(snap), { changed: [] });
});

test('headless dispatch leaves the operator\'s Codex config byte-identical after a writable launch', (t) => {
  const s = scratch(t);
  writeFileSync(s.config, OPERATOR + '\n[projects.' + JSON.stringify(s.repo) + ']\ntrust_level = "untrusted"\n');
  const original = readFileSync(s.config, 'utf8');
  const runDir = join(s.base, 'run');
  mkdirSync(runDir);
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({ provider: 'codex', worktree: s.repo, flags: ['--dangerously-bypass-approvals-and-sandbox'] }));
  writeFileSync(join(runDir, 'brief.md'), 'Fixture brief.\n');
  const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'monitor', runDir], { cwd: s.repo, env: s.env, encoding: 'utf8', timeout: 30_000 });
  assert.equal(r.status, 0, r.stderr);
  for (let i = 0; i < 100 && !existsSync(join(runDir, 'exit.json')); i++) spawnExited('sleep', ['0.1']);
  assert.ok(existsSync(join(runDir, 'exit.json')), 'the monitor finished');
  assert.equal(readFileSync(s.config, 'utf8'), original);
});

test('a BATCH Codex unit removes the trust entry its launch persisted', (t) => {
  const s = scratch(t);
  writeFileSync(s.config, OPERATOR);
  const runs = join(s.base, 'runs'), runId = '2026-11-03-1-trust-0-1', runDir = join(runs, runId);
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({ plan_snapshot: { stop: { extra: [] } } }));
  writeFileSync(join(runDir, 'log.jsonl'), '');
  const brief = join(s.base, 'brief.md'), initial = join(runDir, 'agent-1.log'), sessionFile = join(s.base, 'session');
  writeFileSync(brief, 'Fixture brief.\n');
  const r = spawnExited(process.execPath, [join(ROOT, 'chain', 'codex-agent.mjs'), runId, '1', 'gpt-6.1-sol', '5', brief, initial, sessionFile, 'low', ''],
    { cwd: s.repo, env: { ...s.env, CHAIN_RUNS_DIR: runs }, encoding: 'utf8', timeout: 30_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(s.config, 'utf8'), OPERATOR);
});

// Found on PATH without spawning it: a missing client skips the case (CI has none).
const installed = (process.env.PATH ?? '').split(':').some((d) => d && existsSync(join(d, 'codex'))); // path-allow: looks for the installed codex, runs nothing
for (const seed of ['missing', 'untrusted']) test(`fixture-client: installed Codex trust is reversed or unchanged (${seed})`, { skip: installed ? false : 'no installed codex' }, (t) => {
  const s = scratch(t);
  const original = OPERATOR + (seed === 'untrusted' ? persisted(s.repo).replace('"trusted"', '"untrusted"') : '');
  writeFileSync(s.config, original);
  assert.equal(spawnExited('git', ['init', '-q', s.repo]).status, 0); hermeticGit(s.repo);   // the client keys trust to a project root
  const snap = trustSnapshot(s.repo, { env: s.env });
  const runner = spawnExited(process.execPath, ['-e', `
    const http = require('http'); const { spawn } = require('child_process');
    let requests = 0;
    const server = http.createServer(async (req, res) => { requests++; for await (const _ of req); res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const ev of [{ type: 'response.created', response: { id: 'r' } }, { type: 'response.output_item.done', item: { type: 'message', role: 'assistant', id: 'm', status: 'completed', content: [{ type: 'output_text', text: 'DONE' }] } },
        { type: 'response.completed', response: { id: 'r', usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 } } }]) res.write('data: ' + JSON.stringify(ev) + '\\n\\n');
      res.end(); });
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      const child = spawn('codex', ['--no-daemon', 'exec', '--json', '--ignore-user-config', '--skip-git-repo-check', '-s', 'workspace-write', '-c', 'approval_policy="never"',
        '-m', 'gpt-6.1-sol', '-c', 'model_provider="fixture"', '-c', 'model_providers.fixture={name="fixture",base_url="http://127.0.0.1:' + port + '/v1",wire_api="responses",request_max_retries=0,stream_max_retries=0}',
        '-C', ${JSON.stringify(s.repo)}, '--', 'Fixture.'], { env: { PATH: process.env.PATH, HOME: ${JSON.stringify(s.home)}, CODEX_HOME: ${JSON.stringify(join(s.home, '.codex'))} }, cwd: ${JSON.stringify(s.repo)}, stdio: ['ignore', 'inherit', 'inherit'] }); // path-allow: the installed codex this fixture-client case exists to run
      const timer = setTimeout(() => child.kill('SIGKILL'), 30000);
      child.on('close', (code) => { clearTimeout(timer); server.closeAllConnections(); server.close(); if (!requests) console.error('no loopback model request'); process.exit(requests ? (code ?? 1) : 1); });
    });`], { encoding: 'utf8', timeout: 60_000, env: { PATH: process.env.PATH } }); // path-allow: node and the installed codex
  assert.equal(runner.status, 0, runner.stderr);
  assert.ok(runner.stdout.split('\n').filter(Boolean).map((line) => JSON.parse(line)).some((event) => event.type === 'turn.completed'),
    'the installed client completed a loopback turn');
  const after = readFileSync(s.config, 'utf8');
  const wroteTrust = after !== original;
  if (wroteTrust) assert.equal(after, OPERATOR + persisted(s.repo), 'only the project trust changed');
  t.diagnostic(wroteTrust ? 'client persisted project trust' : 'client left project trust unchanged');
  assert.deepEqual(restoreTrust(snap), { changed: wroteTrust ? [{ key: s.repo, action: seed === 'missing' ? 'removed' : 'restored' }] : [] });
  assert.equal(readFileSync(s.config, 'utf8'), original);
});
