#!/usr/bin/env node
// The runtime sources of a bugbash hunt (docs/BUGBASH.md, "Runtime sources"): a browser on a local app Orbit starts or
// a staging URL the main checkout's config declares (`browser`), and contained CLI/API probes (`cli-api`).
//
// The host (ops/bugbash.mjs) resolves the run's one target (resolveTarget), starts the app in a run-owned worktree and
// stops its process group whatever ends the run (startApp, stopApp), and runs one containment proxy per source for the
// run's life (startProxy): a request whose origin is not the target's is refused and logged there, whoever made it, so
// redirects and page requests are held as well as the start URL. The hunter reaches the sources through two MCP
// servers the hunt launch adds for that launch only (runtimeServers); Claude and Codex start MCP servers on the host
// side, outside the hunter's shell sandbox, so they can write the run's evidence:
//
//   node bugbash_runtime.mjs browser-mcp --run <runDir> --target <url> --proxy <port> --chrome <path>
//       headless Chrome behind the browser proxy, driven over the DevTools protocol; screenshots, console and network
//       logs under <runDir>/evidence/
//   node bugbash_runtime.mjs probe-mcp --run <runDir> --cwd <dir> --target <url> --proxy <port> [--timeout <s>] [--output-bytes <n>]
//       one tool, probe: a shell command under Seatbelt (runProbe), its network only to the probe proxy and a loopback
//       target, its writes only in its own folder under <runDir>/evidence/probes/, a scratch HOME and no inherited
//       ORBIT_* or credential variable; the exact command and output are recorded in <runDir>/evidence/probes.jsonl
//
// stdout of both servers is JSON-RPC only.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, openSync, closeSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { tmpdir, userInfo } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { isLoopbackHost } from '../plugin/lib/config.mjs';
import { CREDENTIAL_VARS, credentialFiles } from './brainstorm.mjs';
import { REPLAY_DEFAULTS, containment, replayProfile } from './einstein_replay.mjs';

const OPS = dirname(fileURLToPath(import.meta.url));
export const BROWSER_SERVER = 'bugbash-browser', PROBE_SERVER = 'bugbash-probe';
const VERSION = '2025-06-18', VERSIONS = ['2024-11-05', VERSION, '2025-11-25'], FRAME_LIMIT = 262144;
const TEXT_LIMIT = 20000;
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const line = (file, entry) => appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, { mode: 0o600 });

/** A refusal of the hunt's target: exit 2, before the lock, with no ledger row. */
export class TargetRefused extends Error { constructor(message) { super(message); this.exitCode = 2; } }

/**
 * The run's one runtime target, or null: { kind: 'app'|'staging', url, origin }. `app` and `staging` come from the main
 * checkout's config only (bugbashRuntime). Without --target the app is the target when one is configured; a staging URL
 * is never a default, since its writes hit a shared environment. --target must be on the app's origin or a listed
 * staging origin (config.mjs keeps staging entries to bare origins, the unit the proxies admit); anything else throws
 * TargetRefused.
 */
export function resolveTarget({ app = null, staging = [], target = undefined }) {
  if (target === undefined) return app ? { kind: 'app', url: new URL(app.baseUrl).href, origin: new URL(app.baseUrl).origin } : null;
  let url;
  try { url = new URL(target); } catch { throw new TargetRefused(`--target ${target} is not a URL`); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new TargetRefused(`--target ${target} is not an http or https URL without credentials`);
  if (app && url.origin === new URL(app.baseUrl).origin) return { kind: 'app', url: url.href, origin: url.origin };
  if (staging.some((declared) => new URL(declared).origin === url.origin)) return { kind: 'staging', url: url.href, origin: url.origin };
  throw new TargetRefused(`--target ${target} is neither bugbash.app's origin nor a bugbash.staging origin the main checkout's .orbit/config.json lists: a bugbash hunt drives nothing else`);
}

/** The Chrome or Chromium executable the browser source drives, or null: ORBIT_BUGBASH_BROWSER, then the usual places. */
export function findBrowser(env = process.env, platform = process.platform) {
  if (env.ORBIT_BUGBASH_BROWSER) return existsSync(env.ORBIT_BUGBASH_BROWSER) ? env.ORBIT_BUGBASH_BROWSER : null;
  const apps = platform === 'darwin' ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium'] : [];
  const onPath = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].flatMap((name) => (env.PATH ?? '').split(delimiter).filter(Boolean).map((d) => join(d, name)));
  return [...apps, ...onPath].find((p) => existsSync(p)) ?? null;
}

/**
 * Which runtime sources this run hunts, each { on, reason }: a source that is off says why, and the hunt lists it as
 * skipped with that reason. Both need a target; the browser needs Chrome, the probes need process containment.
 */
export function runtimeSources({ target, env = process.env, platform = process.platform }) {
  const none = 'no runtime target: set bugbash.app in the main checkout\'s .orbit/config.json, or pass --target with a bugbash.staging URL it lists';
  if (!target) return { browser: { on: false, reason: none }, 'cli-api': { on: false, reason: none } };
  const chrome = findBrowser(env, platform);
  const { executable, why } = containment(platform);
  return {
    browser: typeof WebSocket !== 'function' ? { on: false, reason: `the browser server needs Node's built-in WebSocket (Node ${process.versions.node} has none)` }
      : chrome ? { on: true, chrome } : { on: false, reason: `no Chrome or Chromium found${env.ORBIT_BUGBASH_BROWSER ? ` at ORBIT_BUGBASH_BROWSER (${env.ORBIT_BUGBASH_BROWSER})` : ' (set ORBIT_BUGBASH_BROWSER to one)'}` },
    'cli-api': executable ? { on: true } : { on: false, reason: `probes need process-level containment: ${why}` },
  };
}

/** The MCP servers a hunt launch adds for its runtime sources: { name: { command, args } }, only for a source that is on. */
export function runtimeServers({ runDir, target, sources, cwd, ports = {}, limits = REPLAY_DEFAULTS, ops = OPS }) {
  const servers = {};
  const script = join(ops, 'bugbash_runtime.mjs');
  // Codex stops waiting on a tool call after 60 s by default: a navigation may wait 15 s for its load, a probe its whole limit.
  if (sources.browser?.on) servers[BROWSER_SERVER] = { command: process.execPath, args: [script, 'browser-mcp', '--run', runDir, '--target', target.url, '--proxy', String(ports.browser ?? 0), '--chrome', sources.browser.chrome], codexToolTimeoutSec: 120 };
  if (sources['cli-api']?.on) {
    servers[PROBE_SERVER] = { command: process.execPath, args: [script, 'probe-mcp', '--run', runDir, '--cwd', cwd, '--target', target.url, '--proxy', String(ports.probe ?? 0),
      '--timeout', String(limits.timeoutSeconds), '--output-bytes', String(limits.outputBytes)], codexToolTimeoutSec: limits.timeoutSeconds + 30 };
  }
  return servers;
}

// ── the containment proxy ────────────────────────────────────────────────────────────────────────────────────────────

const HOP = ['connection', 'keep-alive', 'proxy-connection', 'proxy-authorization', 'proxy-authenticate', 'te', 'trailer', 'upgrade'];
const hostOf = (hostname) => hostname.replace(/^\[(.*)\]$/, '$1');

/**
 * A forward proxy on 127.0.0.1 that forwards only to `allow` (origins) and refuses everything else with 403, logging
 * every request to `log` (JSON lines: at, method, url, decision, and status or reason). Plain requests come in absolute
 * form, https as CONNECT host:port (origin https://host[:port]), WebSocket as an upgrade. Resolves { port, close }.
 */
export async function startProxy({ allow, log }) {
  const allowed = new Set(allow.map((o) => new URL(o).origin));
  // A tunnel names only host:port; Chrome tunnels a ws:// connection through CONNECT too, so a tunnel is admitted to
  // exactly the target's host and port, whatever its scheme.
  const endpoint = (u) => `${u.hostname}:${u.port || (u.protocol === 'https:' ? '443' : '80')}`;
  const tunnels = new Set(allow.map((o) => endpoint(new URL(o))));
  const refuse = (entry) => line(log, { ...entry, decision: 'blocked', reason: entry.reason ?? 'not the declared target' });
  const absolute = (raw) => { try { const u = new URL(raw); return ['http:', 'https:'].includes(u.protocol) ? u : null; } catch { return null; } };
  const server = http.createServer((req, res) => {
    const url = absolute(req.url);
    if (!url || !allowed.has(url.origin)) {
      refuse({ method: req.method, url: req.url, ...(url ? {} : { reason: 'not an absolute http URL' }) });
      res.writeHead(403, { 'content-type': 'text/plain' });
      res.end(`blocked by the bugbash containment: ${url?.origin ?? req.url} is not the declared target\n`);
      return;
    }
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !HOP.includes(k)));
    const upstream = http.request({ host: hostOf(url.hostname), port: url.port || 80, method: req.method, path: `${url.pathname}${url.search}`, headers }, (r) => {
      line(log, { method: req.method, url: url.href, decision: 'allowed', status: r.statusCode });
      res.writeHead(r.statusCode, Object.fromEntries(Object.entries(r.headers).filter(([k]) => !HOP.includes(k))));
      r.pipe(res);
    });
    upstream.on('error', (e) => { line(log, { method: req.method, url: url.href, decision: 'allowed', error: e.message }); if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(upstream);
  });
  server.on('connect', (req, socket, head) => {
    const at = req.url.lastIndexOf(':');
    const host = req.url.slice(0, at), port = req.url.slice(at + 1);
    const named = (() => { try { return endpoint(new URL(`https://${host}:${port}`)); } catch { return null; } })();
    socket.on('error', () => {});
    if (at < 1 || !named || !/^\d+$/.test(port) || !tunnels.has(named)) {
      refuse({ method: 'CONNECT', url: req.url });
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    const upstream = net.connect(Number(port), hostOf(host), () => {
      line(log, { method: 'CONNECT', url: req.url, decision: 'allowed' });
      socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) upstream.write(head);
      upstream.pipe(socket); socket.pipe(upstream);
    });
    upstream.on('error', (e) => { line(log, { method: 'CONNECT', url: req.url, decision: 'allowed', error: e.message }); socket.destroy(); });
  });
  server.on('upgrade', (req, socket, head) => {
    const url = absolute(req.url);
    socket.on('error', () => {});
    if (!url || url.protocol !== 'http:' || !allowed.has(url.origin)) {
      refuse({ method: 'UPGRADE', url: req.url });
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    const upstream = net.connect(Number(url.port || 80), hostOf(url.hostname), () => {
      line(log, { method: 'UPGRADE', url: url.href, decision: 'allowed' });
      const headers = Object.entries(req.headers).filter(([k]) => !['proxy-connection', 'proxy-authorization'].includes(k)).map(([k, v]) => `${k}: ${v}`);
      upstream.write(`${req.method} ${url.pathname}${url.search} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`);
      if (head.length) upstream.write(head);
      upstream.pipe(socket); socket.pipe(upstream);
    });
    upstream.on('error', () => socket.destroy());
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    port: server.address().port,
    close: () => new Promise((done) => { server.closeAllConnections?.(); server.close(() => done()); }),
  };
}

// ── the app lifecycle ────────────────────────────────────────────────────────────────────────────────────────────────

/** The app's environment: the operator's, without ORBIT_*, CHAIN_* or credential variables, plus PORT and BUGBASH_BASE_URL. */
export function appEnv(env, baseUrl) {
  const out = Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('ORBIT_') && !k.startsWith('CHAIN_') && !CREDENTIAL_VARS.includes(k)));
  const url = new URL(baseUrl);
  return { ...out, PORT: url.port || (url.protocol === 'https:' ? '443' : '80'), BUGBASH_BASE_URL: baseUrl };
}

const groupAlive = (pgid) => { try { process.kill(-pgid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const signalGroup = (pgid, signal) => { try { process.kill(-pgid, signal); } catch { /* the group already ended */ } };

/** End a process group: SIGTERM, up to `graceMs` for it to go, then SIGKILL and up to 2 s more. True when it is gone. */
export async function endGroup(pgid, { graceMs = 5000 } = {}) {
  if (!pgid) return true;
  signalGroup(pgid, 'SIGTERM');
  for (const until = Date.now() + graceMs; groupAlive(pgid) && Date.now() < until;) await sleep(50);
  if (groupAlive(pgid)) signalGroup(pgid, 'SIGKILL');
  for (const until = Date.now() + 2000; groupAlive(pgid) && Date.now() < until;) await sleep(50);
  return !groupAlive(pgid);
}

/** Whether `url` answers with a 2xx or 3xx status now (a 2 s attempt; a refused connection is false). */
async function answers(url, signal = null) {
  try {
    const r = await fetch(url, { redirect: 'manual', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(2000)]) : AbortSignal.timeout(2000) });
    await r.body?.cancel();
    return r.status >= 200 && r.status < 400;
  } catch { return false; }
}

/** Run one shell command in its own process group in `cwd`, output appended to `logFile`, bounded by timeoutMs. */
async function runGroup(command, { cwd, env, timeoutMs, logFile, signal }) {
  const fd = openSync(logFile, 'a', 0o600);
  const child = spawn('/bin/sh', ['-c', command], { cwd, env, detached: true, stdio: ['ignore', fd, fd] });
  closeSync(fd);
  let reason = null;
  const stop = (why) => { reason ??= why; void endGroup(child.pid, { graceMs: 2000 }); };
  const deadline = setTimeout(() => stop(`did not finish within ${timeoutMs / 1000} s`), timeoutMs);
  const interrupt = () => stop(signal.reason?.message ?? 'interrupted');
  signal?.addEventListener('abort', interrupt, { once: true });
  const [code, killed] = await once(child, 'exit').catch((e) => [null, e.message]);
  clearTimeout(deadline); signal?.removeEventListener('abort', interrupt);
  await endGroup(child.pid, { graceMs: 2000 });
  return { code, reason: reason ?? (code === 0 ? null : `exited ${code ?? killed}`) };
}

/**
 * Start the project's app for one run: a detached worktree of the main checkout's HEAD at `worktree` (run-owned), then
 * `reset`, then `start` in its own process group (output in <runDir>/evidence/app.log), then wait until baseUrl +
 * readyPath answers 2xx/3xx, up to startTimeoutSeconds. Refuses when something already answers there (a stale app
 * would be hunted instead of HEAD's). Any failure stops what it started and throws; on success the handle goes to
 * stopApp when the run ends, whatever ends it.
 */
export async function startApp({ app, main, worktree, runDir, env = process.env, signal = null, say = () => {} }) {
  const handle = { main, worktree: null, pgid: null };
  const timeoutMs = app.startTimeoutSeconds * 1000;
  const ready = new URL(app.readyPath, app.baseUrl).href;
  const logFile = join(runDir, 'evidence', 'app.log');
  const childEnv = appEnv(env, app.baseUrl);
  try {
    if (await answers(ready, signal)) throw new Error(`something already answers at ${ready}: stop it first, so the hunt drives this checkout's app`);
    mkdirSync(dirname(worktree), { recursive: true });
    const add = spawnSync('git', ['-C', main, 'worktree', 'add', '--detach', worktree, 'HEAD'], { encoding: 'utf8' });
    if (add.status !== 0) throw new Error(`could not cut the app's worktree: ${add.stderr.trim()}`);
    handle.worktree = worktree;
    if (app.reset) {
      say('▸ resetting the app');
      const r = await runGroup(app.reset, { cwd: worktree, env: childEnv, timeoutMs, logFile, signal });
      if (r.reason) throw new Error(`bugbash.app.reset ${r.reason} (output in ${logFile})`);
    }
    say(`▸ starting the app at ${app.baseUrl}`);
    const fd = openSync(logFile, 'a', 0o600);
    const child = spawn('/bin/sh', ['-c', app.start], { cwd: worktree, env: childEnv, detached: true, stdio: ['ignore', fd, fd] });
    closeSync(fd);
    handle.pgid = child.pid;
    let exited = null;
    child.on('exit', (code, sig) => { exited = `exited ${code ?? sig}`; });
    child.on('error', (e) => { exited = e.message; });
    for (const until = Date.now() + timeoutMs; ;) {
      if (signal?.aborted) throw signal.reason ?? new Error('interrupted');
      if (await answers(ready, signal)) break;
      if (exited) throw new Error(`bugbash.app.start ${exited} before ${ready} answered (output in ${logFile})`);
      if (Date.now() >= until) throw new Error(`the app did not answer ${ready} within ${app.startTimeoutSeconds} s (output in ${logFile})`);
      await sleep(250);
    }
    return handle;
  } catch (e) {
    await stopApp(handle);
    throw e;
  }
}

/** Stop the app's process group and remove its worktree. Returns the problems it met (empty when all went). */
export async function stopApp(handle) {
  const problems = [];
  if (!handle) return problems;
  if (handle.pgid && !(await endGroup(handle.pgid))) problems.push(`the app's process group ${handle.pgid} did not stop`);
  handle.pgid = null;
  if (handle.worktree) {
    const r = spawnSync('git', ['-C', handle.main, 'worktree', 'remove', '--force', handle.worktree], { encoding: 'utf8' });
    if (r.status !== 0) {
      rmSync(handle.worktree, { recursive: true, force: true });
      spawnSync('git', ['-C', handle.main, 'worktree', 'prune'], { encoding: 'utf8' });
    }
    if (existsSync(handle.worktree)) problems.push(`the app's worktree ${handle.worktree} could not be removed`);
    handle.worktree = null;
  }
  return problems;
}

// ── contained probes ─────────────────────────────────────────────────────────────────────────────────────────────────

const regexOf = (glob) => `^${glob.split(/(\*\*\/|\*)/).map((part) => (part === '**/' ? '(.*/)?' : part === '*' ? '[^/]*' : part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`;

/**
 * The read walls of one probe: every credential file the seedling sandbox denies (credentialFiles in ops/brainstorm.mjs,
 * relocated Claude, Codex, gh and git logins included), under each home, as Seatbelt filters: a glob as a regex.
 */
export function probeReadDenies({ homes, env = process.env }) {
  const files = [...new Set(homes.flatMap((home) => credentialFiles({ env, home }).map((f) => (f.startsWith('~/') ? join(home, f.slice(2)) : f))))];
  return files.map((f) => (f.includes('*') ? `(regex ${JSON.stringify(regexOf(f))})` : `(subpath ${JSON.stringify(f)})`));
}

/**
 * The Seatbelt profile of one probe: the replay profile (writes only under `dir`, its credential paths unreadable, no
 * network, no reach into other processes), every seedling credential file unreadable too, and outbound connections
 * allowed only to loopback `ports`.
 */
export function probeProfile({ dir, homes = [], ports = [], env = process.env }) {
  const denies = probeReadDenies({ homes, env });
  return [replayProfile({ runDir: dir, homes }), ...(denies.length ? [`(deny file-read* ${denies.join(' ')})`] : []),
    ...ports.map((p) => `(allow network-outbound (remote ip "localhost:${p}"))`)].join('\n');
}

/**
 * Run one probe command: under Seatbelt (probeProfile), from `cwd`, with a fresh scratch HOME and TMPDIR in its own
 * folder <runDir>/evidence/probes/<n>/, a minimal environment (no inherited ORBIT_*, CHAIN_* or credential variable),
 * the proxy variables pointing at the probe proxy and BUGBASH_TARGET. Its network reaches the probe proxy (which
 * forwards only to the target) and, for a loopback target, the target's port. Records { n, command, cwd, exit,
 * output } in <runDir>/evidence/probes.jsonl and resolves it; without containment the command is not run.
 */
export async function runProbe(command, { runDir, cwd, target, proxyPort, limits = REPLAY_DEFAULTS, env = process.env, platform = process.platform }) {
  const evidence = join(realpathSync(runDir), 'evidence');
  const record = (entry) => { line(join(evidence, 'probes.jsonl'), entry); return entry; };
  const probes = join(evidence, 'probes');
  mkdirSync(probes, { recursive: true });
  const n = (existsSync(join(evidence, 'probes.jsonl')) ? readFileSync(join(evidence, 'probes.jsonl'), 'utf8').split('\n').filter(Boolean).length : 0) + 1;
  const { executable, why } = containment(platform);
  if (!executable) return record({ n, command, cwd, exit: null, output: `not run — ${why}` });
  const dir = mkdtempSync(join(probes, `${n}-`));
  const home = join(dir, 'home'), tmp = join(dir, 'tmp');
  mkdirSync(home); mkdirSync(tmp);
  let account = null;
  try { account = userInfo().homedir; } catch { /* no passwd entry */ }
  const homes = [...new Set([env.HOME, account].filter(Boolean).map((h) => (existsSync(h) ? realpathSync(h) : h)))];
  const url = new URL(target);
  const ports = [proxyPort, ...(isLoopbackHost(url.hostname) ? [Number(url.port || (url.protocol === 'https:' ? 443 : 80))] : [])];
  const proxy = `http://127.0.0.1:${proxyPort}`;
  const childEnv = { PATH: env.PATH ?? '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home, TMPDIR: tmp, LANG: env.LANG ?? 'en_US.UTF-8', TERM: 'dumb',
    HTTP_PROXY: proxy, HTTPS_PROXY: proxy, ALL_PROXY: proxy, http_proxy: proxy, https_proxy: proxy, all_proxy: proxy, NO_PROXY: '', no_proxy: '', NODE_USE_ENV_PROXY: '1', BUGBASH_TARGET: target };
  const child = spawn(executable, ['-p', probeProfile({ dir, homes, ports, env }), '/bin/sh', '-c', command], { cwd, env: childEnv, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const chunks = [];
  let bytes = 0, stopped = null;
  const stop = (why) => { stopped ??= why; signalGroup(child.pid, 'SIGKILL'); };
  const deadline = setTimeout(() => stop(`stopped at the ${limits.timeoutSeconds} s limit`), limits.timeoutSeconds * 1000);
  const take = (chunk) => { bytes += chunk.length; if (bytes > limits.outputBytes) stop(`stopped: output over ${limits.outputBytes} bytes`); else chunks.push(chunk); };
  child.stdout.on('data', take); child.stderr.on('data', take);
  const [code, signal] = await new Promise((done) => { child.on('error', (e) => done([null, e.message])); child.on('close', (c, s) => done([c, s])); });
  clearTimeout(deadline); signalGroup(child.pid, 'SIGKILL');
  const output = Buffer.concat(chunks).toString('utf8');
  if (code === 71 && /^sandbox-exec: /m.test(output)) return record({ n, command, cwd, exit: null, output: `not run — containment unavailable: ${output.trim().split('\n')[0]}` });
  return record({ n, command, cwd, exit: stopped ? null : code ?? `signal ${signal}`, output: stopped ? `${output}\n[${stopped}]` : output });
}

// ── the browser ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** A DevTools protocol connection over Node's WebSocket: send(method, params, sessionId) and an event listener list. */
class Cdp {
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', () => fail(new Error(`could not reach Chrome at ${url}`)), { once: true }); });
    return new Cdp(ws);
  }
  constructor(ws) {
    this.ws = ws; this.next = 0; this.pending = new Map(); this.listeners = new Set();
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data));
      const waiting = m.id && this.pending.get(m.id);
      if (waiting) { this.pending.delete(m.id); if (m.error) waiting.fail(new Error(m.error.message)); else waiting.ok(m.result); }
      else for (const l of this.listeners) l(m);
    });
    ws.addEventListener('close', () => { for (const w of this.pending.values()) w.fail(new Error('Chrome closed the connection')); this.pending.clear(); });
  }
  send(method, params = {}, sessionId = undefined, timeoutMs = 30000) {
    const id = ++this.next;
    this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((ok, fail) => {
      const timer = setTimeout(() => { this.pending.delete(id); fail(new Error(`${method} timed out`)); }, timeoutMs);
      this.pending.set(id, { ok: (r) => { clearTimeout(timer); ok(r); }, fail: (e) => { clearTimeout(timer); fail(e); } });
    });
  }
  close() { try { this.ws.close(); } catch { /* already closed */ } }
}

/** Chrome's flags: headless, a throwaway profile, every request (loopback included) through the browser proxy. */
export function chromeArgs({ profile, proxyPort }) {
  return ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    `--proxy-server=http://127.0.0.1:${proxyPort}`, '--proxy-bypass-list=<-loopback>',
    '--force-webrtc-ip-handling-policy=disable_non_proxied_udp', '--disable-background-networking', '--disable-component-update',
    '--disable-sync', '--disable-extensions', '--disable-default-apps', '--no-first-run', '--no-default-browser-check',
    '--disable-features=Translate,OptimizationHints,MediaRouter,AutofillServerCommunication,DialMediaRouteProvider',
    '--metrics-recording-only', '--mute-audio', '--password-store=basic', '--use-mock-keychain', '--window-size=1280,900', 'about:blank'];
}

const SNAPSHOT = `(() => {
  const sel = (el) => { if (el.id) return '#' + CSS.escape(el.id); if (el.name) return el.tagName.toLowerCase() + '[name="' + el.name + '"]';
    const path = []; for (let e = el; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) { let i = 1; for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === e.tagName) i++; path.unshift(e.tagName.toLowerCase() + ':nth-of-type(' + i + ')'); } return path.join(' > '); };
  return { url: location.href, title: document.title, text: (document.body?.innerText ?? '').slice(0, ${TEXT_LIMIT}),
    links: [...document.querySelectorAll('a[href]')].slice(0, 100).map((a) => ({ text: a.innerText.trim().slice(0, 80), href: a.href, selector: sel(a) })),
    controls: [...document.querySelectorAll('input, textarea, select, button')].slice(0, 100).map((el) => ({ tag: el.tagName.toLowerCase(), type: el.type, name: el.name || null, text: (el.innerText || el.value || el.placeholder || '').trim().slice(0, 80), selector: sel(el) })) };
})()`;

/** One headless Chrome for one hunt, started on first use, every request through the browser proxy. */
export class BrowserSession {
  constructor({ chrome, runDir, proxyPort, target }) {
    this.chrome = chrome; this.proxyPort = proxyPort; this.origin = new URL(target).origin;
    this.evidence = join(runDir, 'evidence');
    this.console = []; this.requests = []; this.child = null; this.cdp = null; this.session = null; this.profile = null; this.loaded = null;
  }

  async ensure() {
    if (this.session) return;
    this.profile = mkdtempSync(join(tmpdir(), 'bugbash-browser-'));
    this.child = spawn(this.chrome, chromeArgs({ profile: this.profile, proxyPort: this.proxyPort }), { stdio: 'ignore' });
    let failed = null;
    this.child.on('error', (e) => { failed = e.message; });
    this.child.on('exit', (code) => { failed ??= `Chrome exited ${code}`; this.session = null; });
    const portFile = join(this.profile, 'DevToolsActivePort');
    for (const until = Date.now() + 20000; !existsSync(portFile) || readFileSync(portFile, 'utf8').split('\n').length < 2;) {
      if (failed) throw new Error(`Chrome did not start: ${failed}`);
      if (Date.now() > until) throw new Error('Chrome did not open its DevTools port within 20 s');
      await sleep(100);
    }
    const [port, path] = readFileSync(portFile, 'utf8').split('\n');
    this.cdp = await Cdp.connect(`ws://127.0.0.1:${port.trim()}${path.trim()}`);
    const { targetInfos } = await this.cdp.send('Target.getTargets');
    const page = targetInfos.find((t) => t.type === 'page') ?? { targetId: (await this.cdp.send('Target.createTarget', { url: 'about:blank' })).targetId };
    this.session = (await this.cdp.send('Target.attachToTarget', { targetId: page.targetId, flatten: true })).sessionId;
    this.cdp.listeners.add((m) => this.event(m));
    for (const domain of ['Page', 'Runtime', 'Network', 'Log']) await this.send(`${domain}.enable`);
  }

  send(method, params = {}, timeoutMs = 30000) { return this.cdp.send(method, params, this.session, timeoutMs); }

  event({ method, params, sessionId }) {
    if (sessionId !== this.session) return;
    const keep = (entry) => { this.console.push(entry); line(join(this.evidence, 'console.jsonl'), entry); };
    const seen = (entry) => { this.requests.push(entry); line(join(this.evidence, 'browser-requests.jsonl'), entry); };
    if (method === 'Runtime.consoleAPICalled') keep({ type: params.type, text: params.args.map((a) => a.value ?? a.description ?? a.type).join(' ').slice(0, 2000) });
    else if (method === 'Runtime.exceptionThrown') keep({ type: 'exception', text: (params.exceptionDetails.exception?.description ?? params.exceptionDetails.text).slice(0, 2000) });
    else if (method === 'Log.entryAdded') keep({ type: `log.${params.entry.level}`, text: params.entry.text.slice(0, 2000), url: params.entry.url ?? null });
    else if (method === 'Network.requestWillBeSent') seen({ event: 'request', id: params.requestId, method: params.request.method, url: params.request.url, ...(params.redirectResponse ? { redirectedFrom: params.redirectResponse.url, redirectStatus: params.redirectResponse.status } : {}) });
    else if (method === 'Network.responseReceived') seen({ event: 'response', id: params.requestId, url: params.response.url, status: params.response.status });
    else if (method === 'Network.loadingFailed') seen({ event: 'failed', id: params.requestId, error: params.errorText, ...(params.blockedReason ? { blockedReason: params.blockedReason } : {}) });
    else if (method === 'Page.loadEventFired') this.loaded?.();
    else if (method === 'Page.frameNavigated' && !params.frame.parentId && params.frame.url !== 'about:blank' && !this.onTarget(params.frame.url)) {
      line(join(this.evidence, 'browser-network.jsonl'), { method: 'PAGE', url: params.frame.url, decision: 'blocked', reason: 'the page left the declared target' });
      this.send('Page.navigate', { url: 'about:blank' }).catch(() => {});
    }
  }

  /** Wait for the page's load event, at most `ms`. */
  async load(start, ms = 15000) {
    const done = new Promise((ok) => { this.loaded = ok; });
    const result = await start();
    await Promise.race([done, sleep(ms)]);
    this.loaded = null;
    await sleep(300); // late subresource requests and console lines
    return result;
  }

  /**
   * Refuse to act on a page off the target. A page script or an evaluate can move the tab to a file:, data: or chrome:
   * URL, which never reaches the proxy (Chrome reads file: itself, outside the hunter's credential walls): any tool
   * that reads or acts on the page first checks the main frame's URL and, off target, blanks the tab and refuses.
   */
  async guard() {
    const { frameTree } = await this.send('Page.getFrameTree');
    const url = frameTree.frame.url;
    if (url === 'about:blank' || this.onTarget(url)) return;
    line(join(this.evidence, 'browser-network.jsonl'), { method: 'PAGE', url, decision: 'blocked', reason: 'the page left the declared target' });
    await this.send('Page.navigate', { url: 'about:blank' });
    throw new Error(`refused: the page moved to ${url.slice(0, 200)}, off the declared target ${this.origin}; it is blank again`);
  }

  onTarget(url) { try { return new URL(url).origin === this.origin; } catch { return false; } }

  /** The proxy's decisions on this browser's requests: the authoritative log of what was blocked. */
  blocked() {
    const file = join(this.evidence, 'browser-network.jsonl');
    return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.decision === 'blocked') : [];
  }

  async navigate(url) {
    let u;
    try { u = new URL(url, this.origin); } catch { throw new Error(`${url} is not a URL`); }
    if (u.origin !== this.origin) {
      line(join(this.evidence, 'browser-network.jsonl'), { method: 'NAVIGATE', url: u.href, decision: 'blocked', reason: 'navigate refused: not the declared target' });
      throw new Error(`refused: ${u.origin} is not the declared target ${this.origin}; the browser reaches nothing else`);
    }
    await this.ensure();
    const before = this.blocked().length;
    const r = await this.load(() => this.send('Page.navigate', { url: u.href }));
    const page = await this.evaluate('({ url: location.href, title: document.title })');
    return { ...page, ...(r.errorText ? { error: r.errorText } : {}), blocked: this.blocked().slice(before).map((e) => `${e.method} ${e.url}`) };
  }

  async evaluate(expression) {
    await this.ensure();
    await this.guard();
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, timeout: 10000 });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }

  async act(expression) {
    await this.ensure();
    const before = this.blocked().length;
    const value = await this.evaluate(expression);
    await sleep(800);
    const page = await this.evaluate('({ url: location.href, title: document.title })');
    return { result: value, ...page, blocked: this.blocked().slice(before).map((e) => `${e.method} ${e.url}`) };
  }

  async screenshot(name) {
    await this.ensure();
    await this.guard();
    const slug = String(name ?? 'page').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'page';
    const dir = join(this.evidence, 'screenshots');
    mkdirSync(dir, { recursive: true });
    let file = join(dir, `${slug}.png`);
    for (let i = 2; existsSync(file); i++) file = join(dir, `${slug}-${i}.png`);
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(file, Buffer.from(data, 'base64'), { mode: 0o600 });
    return file;
  }

  async close() {
    this.cdp?.close();
    if (this.child && this.child.exitCode === null) {
      this.child.kill('SIGTERM');
      await Promise.race([once(this.child, 'exit'), sleep(3000)]);
      if (this.child.exitCode === null) this.child.kill('SIGKILL');
    }
    if (this.profile) rmSync(this.profile, { recursive: true, force: true, maxRetries: 3 });
  }
}

const str = (description) => ({ type: 'string', description });
const schema = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

/** The browser server's tools, each { tool, run(session, args) } returning text. */
export const BROWSER_TOOLS = [
  { tool: { name: 'navigate', description: 'Open a URL of the declared target (a path is taken relative to it). Any other origin is refused; redirects and page requests to another origin are blocked by the containment proxy and listed under blocked.', inputSchema: schema({ url: str('An absolute URL on the target, or a path') }, ['url']) },
    run: (s, a) => s.navigate(a.url) },
  { tool: { name: 'snapshot', description: 'The page now: URL, title, visible text, links and form controls, each with a CSS selector.', inputSchema: schema({}) },
    run: (s) => s.evaluate(SNAPSHOT) },
  { tool: { name: 'click', description: 'Click the element a CSS selector names.', inputSchema: schema({ selector: str('A CSS selector') }, ['selector']) },
    run: (s, a) => s.act(`(() => { const el = document.querySelector(${JSON.stringify(a.selector)}); if (!el) return 'no element matches'; el.scrollIntoView(); el.click(); return 'clicked'; })()`) },
  { tool: { name: 'type', description: 'Set the value of the input a CSS selector names, as a person typing it would, and optionally submit its form.', inputSchema: schema({ selector: str('A CSS selector'), text: str('The text'), submit: { type: 'boolean', description: 'Submit the form afterwards' } }, ['selector', 'text']) },
    run: (s, a) => s.act(`(() => { const el = document.querySelector(${JSON.stringify(a.selector)}); if (!el) return 'no element matches'; el.focus();
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set; if (setter) setter.call(el, ${JSON.stringify(a.text)}); else el.value = ${JSON.stringify(a.text)};
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      if (${a.submit === true}) { if (el.form) el.form.requestSubmit(); else el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } return 'typed'; })()`) },
  { tool: { name: 'evaluate', description: 'Evaluate a JavaScript expression in the page and return its JSON value (promises are awaited).', inputSchema: schema({ expression: str('A JavaScript expression') }, ['expression']) },
    run: (s, a) => s.evaluate(a.expression) },
  { tool: { name: 'screenshot', description: 'Save a PNG of the page under the run folder\'s evidence/screenshots/ and return its path.', inputSchema: schema({ name: str('A short name for the file') }) },
    run: async (s, a) => ({ path: await s.screenshot(a.name) }) },
  { tool: { name: 'console', description: 'Console messages, page errors and browser log entries so far (also in evidence/console.jsonl).', inputSchema: schema({}) },
    run: async (s) => { await s.ensure(); return s.console.slice(-200); } },
  { tool: { name: 'network', description: 'Requests the page made so far (evidence/browser-requests.jsonl) and what the containment proxy blocked (evidence/browser-network.jsonl).', inputSchema: schema({}) },
    run: async (s) => { await s.ensure(); return { requests: s.requests.slice(-200), blocked: s.blocked().slice(-100) }; } },
];

/** The probe server's one tool. */
export const PROBE_TOOLS = [
  { tool: { name: 'probe', description: 'Run one shell command against the project\'s CLI or API, contained: a scratch HOME, no inherited Orbit or credential variables, network only to the declared target (BUGBASH_TARGET, through the proxy in HTTP_PROXY), writes only in its own folder. Returns and records the exact command, exit and output (evidence/probes.jsonl); quote them in a cli-api finding.', inputSchema: schema({ command: str('A shell command, run with /bin/sh -c') }, ['command']) },
    run: (o, a) => runProbe(a.command, o) },
];

const reply = (value, isError = false) => ({ content: [{ type: 'text', text: (typeof value === 'string' ? value : JSON.stringify(value, null, 2)).slice(0, 100000) }], isError });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

/** A JSON-RPC handler over `tools` ({ tool, run(context, args) }), in the shape of ops/github_read_mcp.mjs's. */
export function createHandler({ name, tools, context }) {
  let initialized = false;
  return async (message) => {
    const validId = typeof message?.id === 'string' || Number.isSafeInteger(message?.id);
    const id = validId ? message.id : null;
    if (!object(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string' || (message.params !== undefined && !object(message.params))) return rpcError(id, -32600, 'Invalid Request');
    if (!Object.hasOwn(message, 'id')) return null;
    const { method, params = {} } = message;
    if (method === 'initialize') {
      initialized = true;
      return { jsonrpc: '2.0', id, result: { protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSION, capabilities: { tools: {} }, serverInfo: { name, version: '1.0.0' } } };
    }
    if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
    if (!initialized) return rpcError(id, -32000, 'Initialize first');
    if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: tools.map((t) => t.tool) } };
    if (method === 'tools/call') {
      const entry = tools.find((t) => t.tool.name === params.name);
      if (!entry) return rpcError(id, -32602, `Unknown tool: this server has only ${tools.map((t) => t.tool.name).join(', ')}`);
      const args = object(params.arguments) ? params.arguments : {};
      const missing = (entry.tool.inputSchema.required ?? []).filter((k) => typeof args[k] !== 'string' || !args[k]);
      if (missing.length) return { jsonrpc: '2.0', id, result: reply(`${entry.tool.name} needs ${missing.join(', ')}`, true) };
      try { return { jsonrpc: '2.0', id, result: reply(await entry.run(context, args)) }; }
      catch (e) { return { jsonrpc: '2.0', id, result: reply(e.message, true) }; }
    }
    return rpcError(id, -32601, 'Method not found');
  };
}

/** Newline-framed JSON-RPC on stdin and stdout; resolves when stdin ends. */
export async function serve(handle, { input = process.stdin, output = process.stdout } = {}) {
  const send = async (m) => { if (m && !output.write(`${JSON.stringify(m)}\n`)) await once(output, 'drain'); };
  const lineOf = async (text) => {
    if (!text.trim()) return;
    if (Buffer.byteLength(text) > FRAME_LIMIT) return send(rpcError(null, -32600, `Request exceeds ${FRAME_LIMIT} bytes`));
    let m;
    try { m = JSON.parse(text); } catch { return send(rpcError(null, -32700, 'Parse error')); }
    return send(await handle(m));
  };
  let pending = '';
  for await (const chunk of input) {
    pending += chunk;
    let i;
    while ((i = pending.indexOf('\n')) !== -1) { const text = pending.slice(0, i); pending = pending.slice(i + 1); await lineOf(text); }
  }
  await lineOf(pending);
}

function flags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith('--') || argv[i + 1] === undefined) throw new Error(`bugbash_runtime: invalid argument ${argv[i]}`);
    out[argv[i].slice(2)] = argv[i + 1];
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [command, ...rest] = process.argv.slice(2);
  const o = flags(rest);
  process.stdin.setEncoding('utf8');
  if (command === 'browser-mcp' && o.run && o.target && o.proxy && o.chrome) {
    const session = new BrowserSession({ chrome: o.chrome, runDir: o.run, proxyPort: Number(o.proxy), target: o.target });
    const end = async () => { await session.close(); process.exit(0); };
    for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, end);
    await serve(createHandler({ name: 'orbit-bugbash-browser', tools: BROWSER_TOOLS, context: session }));
    await end();
  } else if (command === 'probe-mcp' && o.run && o.cwd && o.target && o.proxy) {
    const limits = { timeoutSeconds: Number(o.timeout ?? REPLAY_DEFAULTS.timeoutSeconds), outputBytes: Number(o['output-bytes'] ?? REPLAY_DEFAULTS.outputBytes) };
    await serve(createHandler({ name: 'orbit-bugbash-probe', tools: PROBE_TOOLS, context: { runDir: o.run, cwd: o.cwd, target: o.target, proxyPort: Number(o.proxy), limits } }));
  } else {
    console.error('usage: bugbash_runtime.mjs browser-mcp --run <runDir> --target <url> --proxy <port> --chrome <path>\n       bugbash_runtime.mjs probe-mcp --run <runDir> --cwd <dir> --target <url> --proxy <port> [--timeout <s>] [--output-bytes <n>]');
    process.exitCode = 64;
  }
}
