// The bugbash hunt's runtime sources (docs/BUGBASH.md, "Runtime sources"; ops/bugbash_runtime.mjs), driven as the
// operator runs them: bin/orbit bugbash hunt on an adopted fixture project (the notes app and CLI in
// tests/fixtures/bugbash-runtime-app) with a temporary HOME, stub claude, codex, gh and orbit executables on PATH and
// no inherited ORBIT_* facts; the containment proxy over real sockets; the browser and probe MCP servers as the child
// processes the hunter's harness starts. Seatbelt (the probes) and real Chrome run where they exist (macOS).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { endPids, ownedProcesses } from './helpers/owned-processes.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { exited, jsonLines, readParsed } from './helpers/probe.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';
import { validate } from '../plugin/lib/config.mjs';
import { findBrowser, startProxy } from '../ops/bugbash_runtime.mjs';
import { containment } from '../ops/einstein_replay.mjs';

const orbit = resolve('bin/orbit');
const RUNTIME = resolve('ops/bugbash_runtime.mjs');
const APP = resolve('tests/fixtures/bugbash-runtime-app');
const CONTAINED = Boolean(containment().executable);
const CHROME = process.platform === 'darwin' && typeof WebSocket === 'function' ? findBrowser(withoutOrbitEnv()) : null;

/** A port nothing listens on now, on 127.0.0.1. */
async function freePort() {
  const s = net.createServer().listen(0, '127.0.0.1');
  await once(s, 'listening');
  const { port } = s.address();
  await new Promise((done) => s.close(done));
  return port;
}

/** A local server that counts what reaches it: the undeclared endpoint. */
async function counter(t) {
  const hits = [];
  const server = http.createServer((req, res) => { hits.push(req.url); res.end('undeclared'); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((done) => { server.closeAllConnections(); server.close(done); }));
  return { hits, origin: `http://127.0.0.1:${server.address().port}` };
}

/**
 * An adopted fixture project holding the notes app and CLI, committed. `bugbash` is its config's bugbash block (in the
 * main checkout); the hunter is a stub that leaves a valid plan (MODE none), fails (failed) or hangs (hang).
 */
function project(t, { bugbash = {}, provider = 'claude' } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bugbash-runtime-')));
  const track = ownedProcesses(t, root);
  const main = join(root, 'repo'), home = join(root, 'home'), bin = join(root, 'bin'), ideas = join(root, 'ideas'), state = join(main, '.orbit');
  for (const d of [main, home, bin]) mkdirSync(d);
  spawnExited('git', ['init', '-q', '-b', 'main', main]); hermeticGit(main);
  for (const f of ['server.mjs', 'cli.mjs', 'README.md']) copyFileSync(join(APP, f), join(main, f));
  writeFileSync(join(main, '.gitignore'), '.orbit/\n');
  const config = (block) => adoptFixture(main, { backlog: false, chain: false, adapter: false, extra: { paths: { ideas, worktrees: join(root, 'wt') }, einstein: { provider, budgetUsd: 3, agentMinutes: 1 }, bugbash: block } });
  config(bugbash);
  const git = (...args) => spawnExited('git', ['-C', main, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8' });
  git('add', '-A'); git('commit', '-q', '-m', 'first');
  const env = { ...withoutOrbitEnv(), HOME: home, CODEX_HOME: join(home, '.codex'), CLAUDE_CONFIG_DIR: join(home, '.claude'), PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, ORBIT_IDEAS: ideas, ORBIT_STATE_DIR: state, ORBIT_BUGBASH_BROWSER: process.execPath }; // path-allow: git, sh and node run the scratch orbit command with stubbed providers
  for (const key of Object.keys(env)) if (key.startsWith('CHAIN_')) delete env[key];
  const script = (name, body) => writeFileSync(join(bin, name), `#!${process.execPath}\n${body}`, { mode: 0o755 });
  script('orbit', 'console.log(JSON.stringify({ block: [], warn: [] }));');
  script('gh', "console.log('[]');");
  const agent = `const fs=require('fs'), path=require('path'), args=process.argv.slice(2);
${POLICY_STUB}
if(args.includes('mcp')) { console.log('[]'); process.exit(0); }
const brief=args.at(-1), dir=brief.match(/^Run folder: (.+)$/m)[1], id=brief.match(/^Run: (.+)$/m)[1], hunter=brief.match(/^Hunter: (.+)$/m)[1];
const sources=brief.match(/This run hunts the sources ([^.]+)\\./)[1].split(', ');
const mode=process.env.MODE||'none';
if(mode==='failed') { console.error('agent failed'); process.exit(7); }
if(mode==='hang') { fs.writeFileSync(process.env.HANGING, 'hunting'); setInterval(()=>{}, 1000); }
else {
const records=sources.includes('records') ? '\\nrecordsSnapshot:\\n  path: '+dir+'/evidence/candidates.json\\n  scanned_at: 2026-12-08T00:00:00.000Z' : '\\nrecordsSnapshot: null';
fs.writeFileSync(path.join(dir,'PLAN.md'), '---\\nrun: '+id+'\\nfocus: null\\nsources:\\n'+sources.map(s=>'  - '+s).join('\\n')+'\\nhunter: '+hunter+records+'\\npolicy:\\n  maxAttempts: 2\\n  ladder:\\n    - opus-high\\n    - astra-high\\n  rungReserveUsd:\\n    opus-high: 10\\n    astra-high: 10\\n  budgetUsdPerBug: 20\\n  budgetUsdPerBash: 40\\n  exceptionExpires: 2099-01-01T00:00:00.000Z\\n---\\n# Bugbash plan\\n\\n## Coverage\\n\\nScanned at HEAD.\\n\\n## Findings\\n\\nNo findings\\n\\n## Excluded\\n\\nNone.\\n');
console.log(JSON.stringify(path.basename(process.argv[1])==='claude' ? {subtype:'success',result:'done',total_cost_usd:0.1} : {type:'item.completed',item:{type:'agent_message',text:'done'}}));
}`;
  script('claude', agent); script('codex', agent);
  const run = (args = [], extra = {}, cwd = main) => spawnExited(orbit, ['bugbash', 'hunt', ...args], { cwd, env: { ...env, ...extra }, encoding: 'utf8', timeout: 40000 });
  const ledger = join(state, 'bugbash', 'runs.jsonl');
  const rows = () => (existsSync(ledger) ? jsonLines(readFileSync(ledger, 'utf8')) : []);
  return { root, main, home, ideas, state, env, run, rows, git, config, track, wt: join(root, 'wt') };
}

/** The --mcp-config and --settings of a dry-run's Claude argv. */
const claudeLaunch = (launch) => {
  const at = (flag) => JSON.parse(launch.argv[launch.argv.indexOf(flag) + 1]);
  return { mcp: at('--mcp-config').mcpServers, settings: at('--settings') };
};

/** A JSON-RPC client over a spawned MCP server's stdio (the hunter's harness, here). */
async function mcpServer(t, args, env) {
  const child = spawn(process.execPath, [RUNTIME, ...args], { env, stdio: ['pipe', 'pipe', 'pipe'], detached: true });
  // End of input first, as the harness ends a session: the server closes Chrome and exits; the group goes after that.
  const ended = () => child.exitCode !== null || child.signalCode !== null;
  t.after(async () => { child.stdin.end(); if (!ended()) await Promise.race([once(child, 'exit'), sleep(10000, null, { ref: false })]); });
  ownedProcesses(t, mkdtempSync(join(tmpdir(), 'bugbash-mcp-')))(child.pid);
  let buffer = '', next = 0, stderr = '';
  const waiting = new Map();
  child.stderr.on('data', (d) => { stderr += d; });
  child.stdout.setEncoding('utf8').on('data', (d) => {
    buffer += d;
    for (let i; (i = buffer.indexOf('\n')) !== -1;) { const m = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1); waiting.get(m.id)?.(m); }
  });
  const request = (method, params = {}) => new Promise((done, fail) => {
    const id = ++next;
    const timer = setTimeout(() => fail(new Error(`${method} timed out; stderr: ${stderr}`)), 60000);
    waiting.set(id, (m) => { clearTimeout(timer); done(m); });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  });
  await request('initialize', { protocolVersion: '2025-06-18' });
  const call = async (name, args = {}) => {
    const { result } = await request('tools/call', { name, arguments: args });
    return { error: result.isError, text: result.content[0].text };
  };
  return { call, request, exited: ended };
}

/** The notes app, started directly (not through a hunt), its partner site at `off`. */
async function notesApp(t, root, off) {
  const port = await freePort();
  const app = spawn(process.execPath, [join(APP, 'server.mjs')], { env: { ...withoutOrbitEnv(), PORT: String(port), OFF_ORIGIN: off }, stdio: 'ignore', detached: true });
  ownedProcesses(t, root)(app.pid);
  const url = `http://127.0.0.1:${port}/`;
  for (const until = Date.now() + 10000; ;) {
    try { if ((await fetch(`${url}health`)).ok) break; } catch { /* not up yet */ }
    if (Date.now() > until) throw new Error('the notes app did not start');
    await sleep(100);
  }
  return url;
}

/** One request through a forward proxy in absolute form; CONNECT for a tunnel. Resolves { status, location }. */
function viaProxy(port, url, method = 'GET') {
  return new Promise((done, fail) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: url, ...(method === 'CONNECT' ? {} : { headers: { host: new URL(url).host } }) });
    req.on('connect', (res, socket) => { socket.destroy(); done({ status: res.statusCode }); });
    req.on('response', (res) => { res.resume(); done({ status: res.statusCode, location: res.headers.location }); });
    req.on('error', fail);
    req.end();
  });
}

const runDirOf = (f, row) => join(f.ideas, 'bugbash', row.id);

test('non-loopback baseUrl refused', (t) => {
  // The config: only a loopback app, since Orbit starts it on this machine and drives nothing else.
  assert.ok(validate({ orbit: 1, name: 'x', branches: { base: 'main', protected: ['main'] }, bugbash: { app: { start: 'node server.mjs', baseUrl: 'http://app.example.com:4310' } } })
    .includes('bugbash.app.baseUrl: a loopback URL (localhost, 127.0.0.1 or [::1]): Orbit starts the app on this machine and drives nothing else'));
  // The hunt refuses to load such a project at all: no launch, no run folder, no ledger row.
  const f = project(t, { bugbash: { app: { start: 'node server.mjs', baseUrl: 'http://app.example.com:4310' } } });
  const r = f.run(['--dry-run']);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /bugbash\.app\.baseUrl: a loopback URL/);
  assert.equal(r.stdout, '');
  assert.ok(!existsSync(f.ideas) && f.rows().length === 0);
});

test('worktree config cannot add a staging URL', (t) => {
  const f = project(t, { bugbash: { staging: ['https://staging.example.com'] } });
  const linked = join(f.root, 'linked');
  assert.equal(f.git('worktree', 'add', '-q', '--detach', linked).status, 0);
  mkdirSync(join(linked, '.orbit'), { recursive: true });
  const own = JSON.parse(readFileSync(join(f.main, '.orbit', 'config.json'), 'utf8'));
  writeFileSync(join(linked, '.orbit', 'config.json'), JSON.stringify({ ...own, bugbash: { staging: ['https://staging.example.com', 'https://prod.example.com'] } }));
  // The worktree's extra URL is refused with exit 2, from the worktree too: only the main checkout's list counts.
  const refused = f.run(['--target', 'https://prod.example.com/', '--dry-run'], {}, linked);
  assert.equal(refused.status, 2, refused.stderr);
  assert.match(refused.stderr, /--target https:\/\/prod\.example\.com\/ is neither bugbash\.app's origin nor a bugbash\.staging origin the main checkout's \.orbit\/config\.json lists/);
  // The main checkout's staging origin is honoured from the same worktree, any path on it; never as a default.
  const staging = f.run(['--target', 'https://staging.example.com/app/login', '--dry-run'], {}, linked);
  assert.equal(staging.status, 0, staging.stderr);
  assert.deepEqual(JSON.parse(staging.stdout).runtime.target, { kind: 'staging', url: 'https://staging.example.com/app/login' });
  const none = JSON.parse(f.run(['--dry-run'], {}, linked).stdout);
  assert.equal(none.runtime.target, null, 'staging is never a default target');
  // Outside both the app and the list: exit 2, and a real run records nothing.
  for (const target of ['http://127.0.0.1:4310/', 'https://staging.example.com.evil.example/', 'not a url']) {
    const r = f.run(['--target', target]);
    assert.equal(r.status, 2, `${target}: ${r.stderr}`);
  }
  assert.equal(f.rows().length, 0);
});

test('app process group is stopped on every exit', async (t) => {
  const port = await freePort();
  const app = (patch = {}) => ({ app: { start: 'node server.mjs --pids "$PIDS_FILE"', reset: 'node server.mjs --reset', baseUrl: `http://127.0.0.1:${port}`, readyPath: '/health', startTimeoutSeconds: 10, ...patch } });
  const f = project(t, { bugbash: app() });
  let n = 0;
  const leaked = [];
  t.after(() => endPids(leaked.filter((pid) => Number.isInteger(pid) && pid > 0)));
  /** The pids the app wrote, polled until whole (the app writes them once it listens). */
  const pidsOf = async (file) => {
    for (const until = Date.now() + 10000; ;) {
      const pids = readParsed(file);
      if (pids) { leaked.push(pids.server, pids.child); return pids; }
      if (Date.now() > until) throw new Error(`the app never wrote ${file}`);
      await sleep(50);
    }
  };
  const gone = async (pids) => { for (const pid of [pids.server, pids.child]) assert.ok(exited(pid), `pid ${pid} outlived the run`); };
  const noWorktree = () => assert.deepEqual(existsSync(f.wt) ? readdirSync(f.wt) : [], [], 'the run-owned worktree is removed');

  // success: the app ran from a worktree of HEAD (its log), and its whole group (server and child) is gone after
  const okPids = join(f.root, `pids-${++n}.json`);
  const ok = f.run([], { PIDS_FILE: okPids });
  assert.equal(ok.status, 0, ok.stderr);
  const okRow = f.rows().at(-1);
  assert.equal(okRow.outcome, 'none'); assert.equal(okRow.target, `http://127.0.0.1:${port}/`);
  assert.ok(okRow.sources.includes('browser'), 'the app is the browser source\'s target');
  await gone(await pidsOf(okPids));
  assert.match(readFileSync(join(runDirOf(f, okRow), 'evidence', 'app.log'), 'utf8'), /notes listening/);
  noWorktree();

  // the hunter fails
  const failPids = join(f.root, `pids-${++n}.json`);
  const failed = f.run([], { PIDS_FILE: failPids, MODE: 'failed' });
  assert.equal(failed.status, 1);
  assert.equal(f.rows().at(-1).outcome, 'failed'); assert.match(f.rows().at(-1).reason, /agent exited 7/);
  await gone(await pidsOf(failPids));
  noWorktree();

  // SIGTERM while the hunter works
  const termPids = join(f.root, `pids-${++n}.json`), hanging = join(f.root, 'hanging');
  const hunt = spawn(process.execPath, [resolve('ops/bugbash.mjs'), 'hunt'], { cwd: f.main, env: { ...f.env, PIDS_FILE: termPids, MODE: 'hang', HANGING: hanging }, stdio: 'ignore', detached: true });
  f.track(hunt.pid);
  const pids = await pidsOf(termPids);
  for (const until = Date.now() + 20000; !existsSync(hanging); await sleep(50)) if (Date.now() > until) throw new Error('the hunter never started');
  process.kill(hunt.pid, 'SIGTERM');
  const [code] = await once(hunt, 'exit');
  assert.equal(code, 1);
  assert.equal(f.rows().at(-1).outcome, 'capped'); assert.match(f.rows().at(-1).reason, /interrupted by SIGTERM/);
  await gone(pids);
  noWorktree();

  // a start that never becomes ready: failed with the reason, and no process left
  f.config(app({ start: 'node -e "const c=require(\'child_process\').spawn(process.execPath,[\'-e\',\'setInterval(()=>{},1000)\'],{stdio:\'ignore\'}); require(\'fs\').writeFileSync(process.env.PIDS_FILE, JSON.stringify({server:process.pid,child:c.pid})); setInterval(()=>{},1000)"', startTimeoutSeconds: 1 }));
  const slowPids = join(f.root, `pids-${++n}.json`);
  const slow = f.run([], { PIDS_FILE: slowPids });
  assert.equal(slow.status, 1);
  const slowRow = f.rows().at(-1);
  assert.equal(slowRow.outcome, 'failed');
  assert.match(slowRow.reason, new RegExp(`the app did not answer http://127\\.0\\.0\\.1:${port}/health within 1 s`));
  await gone(await pidsOf(slowPids));
  assert.ok(!existsSync(join(runDirOf(f, slowRow), 'AGENT.md')), 'the hunter never started');
  noWorktree();

  // something already answers at baseUrl: refused before anything starts (a stale app is not HEAD's)
  // (a process of its own: the hunt runs synchronously here, so a server in this process could not answer it)
  const squatter = spawn(process.execPath, [join(APP, 'server.mjs')], { env: { ...withoutOrbitEnv(), PORT: String(port) }, stdio: 'ignore', detached: true });
  f.track(squatter.pid);
  for (const until = Date.now() + 10000; ; await sleep(100)) {
    try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break; } catch { /* not up yet */ }
    if (Date.now() > until) throw new Error('the squatter did not start');
  }
  f.config(app());
  const taken = f.run([], { PIDS_FILE: join(f.root, 'unused.json') });
  assert.equal(taken.status, 1);
  assert.match(f.rows().at(-1).reason, /something already answers at/);
  noWorktree();
});

test('browser server only for a declared target', async (t) => {
  // No target: the launch carries no runtime server, and the ledger says why each runtime source was skipped.
  const f = project(t);
  const bare = JSON.parse(f.run(['--dry-run']).stdout);
  assert.deepEqual(bare.runtime, { target: null, servers: [], appWorktree: null });
  assert.ok(!Object.hasOwn(claudeLaunch(bare).mcp, 'bugbash-browser'));
  assert.ok(!claudeLaunch(bare).settings.permissions.allow.includes('mcp__bugbash-browser'));
  assert.deepEqual(bare.skipped.map((s) => s.source), ['open-bf', 'browser', 'cli-api']);
  const r = f.run();
  assert.equal(r.status, 0, r.stderr);
  const row = f.rows().at(-1);
  assert.deepEqual(row.skipped.map((s) => s.source), ['open-bf', 'browser', 'cli-api']);
  for (const s of row.skipped.slice(1)) assert.match(s.reason, /no runtime target: set bugbash\.app/);
  assert.match(readFileSync(join(runDirOf(f, row), 'BRIEF.md'), 'utf8'), /Record the skipped sources below in ## Coverage with their reasons/);

  // An app target: the browser server is in the MCP config and the allow list, aimed at the target, and dry-run lists it.
  const port = await freePort();
  f.config({ app: { start: 'node server.mjs', baseUrl: `http://127.0.0.1:${port}` } });
  const launch = JSON.parse(f.run(['--dry-run']).stdout);
  assert.ok(launch.runtime.servers.includes('bugbash-browser'));
  assert.equal(launch.runtime.target.kind, 'app');
  const { mcp, settings } = claudeLaunch(launch);
  const server = mcp['bugbash-browser'];
  assert.equal(server.command, process.execPath);
  assert.deepEqual(server.args.slice(1, 6), ['browser-mcp', '--run', launch.runDir, '--target', `http://127.0.0.1:${port}/`]);
  assert.ok(settings.permissions.allow.includes('mcp__bugbash-browser'));
  assert.ok(launch.sources.includes('browser'));
  assert.equal(launch.runtime.appWorktree, join(f.wt, `bugbash-${launch.runDir.split('/').at(-1)}`));
  // Codex gets the same server, approved, with a tool timeout past Codex's 60 s default.
  f.config({ app: { start: 'node server.mjs', baseUrl: `http://127.0.0.1:${port}` } });
  const codex = JSON.parse(f.run(['--dry-run', '--provider', 'codex']).stdout);
  const definition = codex.argv.find((a) => a.startsWith('mcp_servers.bugbash-browser='));
  assert.match(definition, /default_tools_approval_mode="approve"/); assert.match(definition, /tool_timeout_sec=120/);
  // A target without a browser to drive: skipped with the reason, never silently dropped.
  const blind = JSON.parse(f.run(['--dry-run'], { ORBIT_BUGBASH_BROWSER: join(f.root, 'no-chrome') }).stdout);
  assert.ok(!blind.runtime.servers.includes('bugbash-browser'));
  assert.match(blind.skipped.find((s) => s.source === 'browser').reason, /no Chrome or Chromium found at ORBIT_BUGBASH_BROWSER/);
});

test('off-target navigation is blocked', async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bugbash-proxy-')));
  const off = await counter(t);
  const target = await notesApp(t, root, off.origin);
  mkdirSync(join(root, 'evidence'));
  const log = join(root, 'evidence', 'browser-network.jsonl');
  const proxy = await startProxy({ allow: [target], log });
  t.after(() => proxy.close());
  // The proxy: the start URL and the redirect it answers pass; where the redirect points, a page's own requests to
  // another origin, a tunnel to it and a tunnel to the target's port (a ws:// connection) are decided by origin.
  const away = await viaProxy(proxy.port, `${target}away`);
  assert.equal(away.status, 302); assert.equal(away.location, `${off.origin}/landed`);
  assert.equal((await viaProxy(proxy.port, away.location)).status, 403);
  assert.equal((await viaProxy(proxy.port, `${off.origin}/track`)).status, 403);
  assert.equal((await viaProxy(proxy.port, new URL(off.origin).host, 'CONNECT')).status, 403);
  assert.equal((await viaProxy(proxy.port, new URL(target).host, 'CONNECT')).status, 200);
  assert.deepEqual(off.hits, [], 'nothing reached the undeclared origin');
  const decisions = jsonLines(readFileSync(log, 'utf8')).map((e) => `${e.decision} ${e.method} ${e.url}`);
  assert.ok(decisions.includes(`allowed GET ${target}away`));
  assert.ok(decisions.includes(`blocked GET ${off.origin}/landed`) && decisions.includes(`blocked GET ${off.origin}/track`));
  assert.ok(decisions.includes(`blocked CONNECT ${new URL(off.origin).host}`));

  // The real browser server, as the hunter's harness starts it: the same through Chrome, with the evidence written.
  if (!CHROME) { t.diagnostic('no Chrome on this machine (macOS only): the browser half did not run'); return; }
  const runDir = join(root, 'run');
  mkdirSync(join(runDir, 'evidence'), { recursive: true });
  const browserLog = join(runDir, 'evidence', 'browser-network.jsonl');
  const browserProxy = await startProxy({ allow: [target], log: browserLog });
  t.after(() => browserProxy.close());
  const browser = await mcpServer(t, ['browser-mcp', '--run', runDir, '--target', target, '--proxy', String(browserProxy.port), '--chrome', CHROME], withoutOrbitEnv());
  const refused = await browser.call('navigate', { url: `${off.origin}/` });
  assert.ok(refused.error); assert.match(refused.text, /is not the declared target/);
  const redirected = JSON.parse((await browser.call('navigate', { url: '/away' })).text);
  assert.ok(redirected.blocked.includes(`GET ${off.origin}/landed`), JSON.stringify(redirected));
  const widget = JSON.parse((await browser.call('navigate', { url: '/widget' })).text);
  assert.equal(widget.title, 'Widget');
  for (const path of ['/pixel.png', '/track']) assert.ok(widget.blocked.includes(`GET ${off.origin}${path}`), JSON.stringify(widget));
  const shot = JSON.parse((await browser.call('screenshot', { name: 'widget' })).text);
  assert.equal(shot.path, join(runDir, 'evidence', 'screenshots', 'widget.png'));
  assert.ok(readFileSync(shot.path).subarray(1, 4).toString() === 'PNG');
  assert.match((await browser.call('console')).text, /track failed/);
  assert.match(readFileSync(join(runDir, 'evidence', 'console.jsonl'), 'utf8'), /track failed/);
  assert.match(readFileSync(join(runDir, 'evidence', 'browser-requests.jsonl'), 'utf8'), /\/widget/);
  assert.deepEqual(off.hits, [], 'nothing reached the undeclared origin through the browser either');
});

test('cli probing runs in a scratch HOME', async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bugbash-probe-')));
  const off = await counter(t);
  const target = await notesApp(t, root, off.origin);
  const runDir = join(root, 'run');
  mkdirSync(join(runDir, 'evidence'), { recursive: true });
  const proxy = await startProxy({ allow: [target], log: join(runDir, 'evidence', 'probe-network.jsonl') });
  t.after(() => proxy.close());
  // The server's own environment carries Orbit variables and a credential: none of it reaches a probe.
  const env = { ...withoutOrbitEnv(), ORBIT_LEAK: 'leaked', ORBIT_SESSION_ROLE: 'scoping', GH_TOKEN: 'ghp_notreal' };
  const probe = await mcpServer(t, ['probe-mcp', '--run', runDir, '--cwd', APP, '--target', target, '--proxy', String(proxy.port), '--timeout', '30', '--output-bytes', '65536'], env);
  const command = 'echo "home=$HOME"; env | grep -E "^(ORBIT_|GH_TOKEN)" || echo no-inherited-vars; touch "$HOME/.notesrc" && echo home-writable; touch ./escape 2>&1 || echo checkout-read-only; node cli.mjs count';
  const result = await probe.call('probe', { command });
  if (!CONTAINED) {
    // Without process containment nothing runs: the probe says so (and the hunt skips cli-api up front).
    assert.match(JSON.parse(result.text).output, /^not run — containment unavailable/);
    return;
  }
  const record = JSON.parse(result.text);
  assert.equal(record.exit, 0, record.output);
  const home = record.output.match(/^home=(.+)$/m)[1];
  assert.ok(home.startsWith(join(runDir, 'evidence', 'probes', '1-')) && home.endsWith('/home'), home);
  assert.match(record.output, /^no-inherited-vars$/m);
  assert.match(record.output, /^home-writable$/m);
  assert.match(record.output, /^checkout-read-only$/m);
  assert.match(record.output, /^-1$/m, 'the CLI reached the target: its count of an empty list');
  assert.ok(!existsSync(join(APP, 'escape')));
  // The finding's evidence: the exact command and its output, recorded.
  const [logged] = jsonLines(readFileSync(join(runDir, 'evidence', 'probes.jsonl'), 'utf8'));
  assert.equal(logged.command, command); assert.equal(logged.output, record.output); assert.equal(logged.cwd, APP);
});

test('cli-api probing permits declared target and blocks undeclared endpoint', { skip: CONTAINED ? false : 'process containment is macOS sandbox-exec only' }, async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bugbash-probe-')));
  const off = await counter(t);
  const target = await notesApp(t, root, off.origin);
  const runDir = join(root, 'run');
  mkdirSync(join(runDir, 'evidence'), { recursive: true });
  const log = join(runDir, 'evidence', 'probe-network.jsonl');
  const proxy = await startProxy({ allow: [target], log });
  t.after(() => proxy.close());
  const probe = await mcpServer(t, ['probe-mcp', '--run', runDir, '--cwd', APP, '--target', target, '--proxy', String(proxy.port), '--timeout', '30', '--output-bytes', '65536'], withoutOrbitEnv());
  const fetchIt = (url, label) => `node -e "fetch('${url}').then(async (r) => console.log('${label}', r.status, await r.text()), (e) => console.log('${label}', 'refused', e.cause?.cause?.message ?? e.cause?.code ?? e.message))"`;
  const offHost = new URL(off.origin).host;
  const targetHost = new URL(target).host;
  const command = [
    'node cli.mjs add hello', 'node cli.mjs list',
    fetchIt(`${off.origin}/via-proxy`, 'undeclared-http-fetch'),
    fetchIt(`https://${offHost}/via-https`, 'undeclared-https-fetch'),
    `curl -s -i -m 5 ${off.origin}/via-curl`,
    `curl -s --noproxy '*' -m 5 ${off.origin}/direct && echo direct-reached || echo direct-refused`,
    `curl -s -m 5 ${target}health`,
  ].join('; ');
  const record = JSON.parse((await probe.call('probe', { command })).text);
  assert.match(record.output, /^added 1$/m); assert.match(record.output, /^1: hello$/m);
  assert.match(
    record.output,
    /^undeclared-http-fetch (?:403 blocked by the bugbash containment|refused Proxy response \(403\) !== 200 when HTTP Tunneling$)/m,
  );
  assert.match(record.output, /^undeclared-https-fetch refused Proxy response \(403\) !== 200 when HTTP Tunneling$/m);
  assert.match(record.output, /403/);
  assert.match(record.output, /blocked by the bugbash containment/);
  assert.match(record.output, /^direct-refused$/m, 'a direct connection past the proxy is refused by the process sandbox');
  assert.match(record.output, /ok$/m);
  assert.deepEqual(off.hits, [], 'nothing reached the undeclared endpoint');
  const decisions = jsonLines(readFileSync(log, 'utf8'));
  assert.ok(decisions.some((e) => e.decision === 'blocked' && e.url === `${off.origin}/via-curl`));
  assert.ok(decisions.some((e) => e.decision === 'blocked' && e.method === 'CONNECT' && e.url === offHost));
  assert.ok(decisions.some((e) => e.decision === 'blocked' && (e.url === `${off.origin}/via-proxy` || (e.method === 'CONNECT' && e.url === offHost))));
  assert.ok(decisions.some((e) => e.decision === 'allowed' && e.url === `${target}health`));
  assert.ok(decisions.some((e) => e.decision === 'allowed' && (e.url === `${target}api/notes` || (e.method === 'CONNECT' && e.url === targetHost))));
});
