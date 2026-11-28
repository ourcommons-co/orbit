#!/usr/bin/env node
// Drive typescript-language-server over stdio the way an LSP client would, and sample the RSS of its process tree.
// Research tool for docs/research/capped-typescript-lsp.md; not part of Orbit's runtime.
//
//   node lsp-probe.mjs --server <typescript-language-server> --root <repo> --open <file> [--open <file>]...
//     [--init '<initializationOptions JSON>'] [--hover <file>:<line>:<col>] [--refs <file>:<line>:<col>]
//     [--hold <seconds>] [--interval <ms>] [--diag-timeout <seconds>] [--out <result.json>]
//
// Lines and columns are 1-based. The tree is the server and every descendant (its tsservers), sampled with
// `ps -axo pid=,ppid=,rss=,command=`, the method of docs/research/machine-throttle.md (M1). The server is shut down
// and its tree killed at the end; the result says whether any process outlived that.
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

function parseArgs(argv) {
  const opts = { open: [], init: {}, hold: 20, interval: 500, diagTimeout: 240 };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === '--server') opts.server = value;
    else if (key === '--root') opts.root = resolve(value);
    else if (key === '--open') opts.open.push(value);
    else if (key === '--init') opts.init = JSON.parse(value);
    else if (key === '--hover') opts.hover = value;
    else if (key === '--refs') opts.refs = value;
    else if (key === '--hold') opts.hold = Number(value);
    else if (key === '--interval') opts.interval = Number(value);
    else if (key === '--out') opts.out = value;
    else if (key === '--diag-timeout') opts.diagTimeout = Number(value);
    else throw new Error(`unknown argument ${key}`);
    i += 1;
  }
  if (!opts.server || !opts.root || opts.open.length === 0) throw new Error('need --server, --root and --open');
  return opts;
}

const LANGUAGE = { '.ts': 'typescript', '.tsx': 'typescriptreact', '.js': 'javascript', '.jsx': 'javascriptreact', '.mts': 'typescript', '.cts': 'typescript', '.mjs': 'javascript', '.cjs': 'javascript' };

function processTable() {
  const out = execFileSync('ps', ['-axo', 'pid=,ppid=,rss=,command='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return out.split('\n').filter(Boolean).map((line) => {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/);
    return m ? { pid: Number(m[1]), ppid: Number(m[2]), rssKb: Number(m[3]), command: m[4] } : null;
  }).filter(Boolean);
}

function tree(table, rootPid) {
  const children = new Map();
  for (const p of table) {
    if (!children.has(p.ppid)) children.set(p.ppid, []);
    children.get(p.ppid).push(p);
  }
  const found = [];
  const stack = table.filter((p) => p.pid === rootPid);
  while (stack.length) {
    const p = stack.pop();
    found.push(p);
    for (const c of children.get(p.pid) || []) stack.push(c);
  }
  return found;
}

function role(command) {
  if (/tsserver\.js/.test(command)) {
    if (/--serverMode partialSemantic|--syntaxOnly/.test(command)) return 'tsserver (syntax)';
    return 'tsserver (semantic)';
  }
  if (/typingsInstaller/.test(command)) return 'typingsInstaller';
  if (/typescript-language-server/.test(command)) return 'typescript-language-server';
  return 'other';
}

const opts = parseArgs(process.argv.slice(2));
const started = Date.now();
const elapsed = () => Math.round((Date.now() - started) / 100) / 10;
const events = [];
const note = (kind, detail) => events.push({ t: elapsed(), kind, detail });

const child = spawn(opts.server, ['--stdio'], { cwd: opts.root, stdio: ['pipe', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => note('stderr', String(d).slice(0, 500)));
let nextId = 1;
const pending = new Map();
child.on('exit', (code, signal) => {
  note('server-exit', { code, signal });
  // Answer every request still waiting, so a server that died does not hold the probe for its timeouts.
  for (const settle of pending.values()) settle({ error: { message: 'server exited' } });
  pending.clear();
});
const diagnostics = new Map();
let buffer = Buffer.alloc(0);

child.stdin.on('error', (err) => note('stdin-error', err.code || String(err)));
function send(message) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }));
  child.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
  child.stdin.write(body);
}

function request(method, params, timeoutMs = 120000) {
  const id = nextId++;
  const t0 = Date.now();
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve({ error: { message: 'server exited' }, ms: 0 });
  return new Promise((resolveRequest) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolveRequest({ timedOut: true, ms: Date.now() - t0 });
    }, timeoutMs);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      resolveRequest({ result: msg.result, error: msg.error, ms: Date.now() - t0 });
    });
    send({ id, method, params });
  });
}

function onMessage(msg) {
  if (msg.id !== undefined && pending.has(msg.id) && msg.method === undefined) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
    return;
  }
  if (msg.method && msg.id !== undefined) {
    // A request from the server: answer what a minimal client would.
    let result = null;
    if (msg.method === 'workspace/configuration') result = (msg.params.items || []).map(() => ({}));
    send({ id: msg.id, result });
    return;
  }
  if (msg.method === 'textDocument/publishDiagnostics') {
    diagnostics.set(msg.params.uri, { t: elapsed(), count: msg.params.diagnostics.length, first: msg.params.diagnostics.slice(0, 3).map((d) => d.message.slice(0, 160)) });
  } else if (msg.method === 'window/logMessage' || msg.method === 'window/showMessage') {
    const text = String(msg.params.message);
    if (msg.method === 'window/showMessage' || /exit|crash|restart|memory|error|heap|Using Typescript|version/i.test(text)) note(msg.method, text.slice(0, 400));
  }
}

child.stdout.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  for (;;) {
    const headerEnd = buffer.indexOf('\r\n\r\n');
    if (headerEnd < 0) return;
    const length = Number(/Content-Length: (\d+)/i.exec(buffer.slice(0, headerEnd).toString())[1]); // safety-allow: regular-expression match, no child process
    if (buffer.length < headerEnd + 4 + length) return;
    const body = buffer.slice(headerEnd + 4, headerEnd + 4 + length).toString();
    buffer = buffer.slice(headerEnd + 4 + length);
    onMessage(JSON.parse(body));
  }
});

let peakTreeKb = 0;
let peakAt = 0;
const peakByPid = new Map();
const samples = [];
function sample() {
  if (child.exitCode !== null) return;
  const procs = tree(processTable(), child.pid);
  const total = procs.reduce((sum, p) => sum + p.rssKb, 0);
  samples.push({ t: elapsed(), treeKb: total, n: procs.length });
  if (total > peakTreeKb) { peakTreeKb = total; peakAt = elapsed(); }
  for (const p of procs) {
    const prev = peakByPid.get(p.pid);
    if (!prev || p.rssKb > prev.rssKb) peakByPid.set(p.pid, { pid: p.pid, role: role(p.command), rssKb: p.rssKb, maxOldSpace: (p.command.match(/--max-old-space-size=(\d+)/) || [])[1] || null, firstSeen: prev ? prev.firstSeen : elapsed() });
  }
}
const sampler = setInterval(sample, opts.interval);

const uri = (rel) => pathToFileURL(resolve(opts.root, rel)).href;
function position(spec) {
  const [file, line, col] = spec.split(':');
  return { textDocument: { uri: uri(file) }, position: { line: Number(line) - 1, character: Number(col) - 1 } };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const result = { argv: process.argv.slice(2), initializationOptions: opts.init };
const init = await request('initialize', {
  processId: process.pid,
  rootUri: pathToFileURL(opts.root).href,
  workspaceFolders: [{ uri: pathToFileURL(opts.root).href, name: 'root' }],
  initializationOptions: opts.init,
  capabilities: {
    textDocument: { publishDiagnostics: {}, hover: { contentFormat: ['plaintext'] }, definition: {}, references: {}, synchronization: { didSave: true } },
    workspace: { configuration: true, workspaceFolders: true },
    window: { workDoneProgress: false },
  },
});
result.initialize = { ms: init.ms, error: init.error || null, serverInfo: init.result?.serverInfo || null, pullDiagnostics: !!init.result?.capabilities?.diagnosticProvider };
send({ method: 'initialized', params: {} });
for (const rel of opts.open) {
  send({ method: 'textDocument/didOpen', params: { textDocument: { uri: uri(rel), languageId: LANGUAGE[extname(rel)] || 'typescript', version: 1, text: readFileSync(resolve(opts.root, rel), 'utf8') } } });
}
// Wait for the first file's diagnostics, which need the whole program built: pulled where the server offers
// textDocument/diagnostic, otherwise the first publishDiagnostics it pushes.
if (result.initialize.pullDiagnostics) {
  const r = await request('textDocument/diagnostic', { textDocument: { uri: uri(opts.open[0]) } }, opts.diagTimeout * 1000);
  const items = r.result?.items || [];
  result.firstDiagnostics = r.result ? { t: elapsed(), count: items.length, first: items.slice(0, 3).map((d) => d.message.slice(0, 160)), pulled: true } : { error: r.error || null, timedOut: !!r.timedOut, pulled: true };
} else {
  const diagDeadline = Date.now() + opts.diagTimeout * 1000;
  while (!diagnostics.has(uri(opts.open[0])) && Date.now() < diagDeadline && child.exitCode === null) await wait(250);
  result.firstDiagnostics = diagnostics.get(uri(opts.open[0])) || null;
}
if (opts.hover) {
  const r = await request('textDocument/hover', position(opts.hover));
  const contents = r.result?.contents;
  result.hover = { ms: r.ms, timedOut: !!r.timedOut, error: r.error || null, text: contents ? JSON.stringify(contents).slice(0, 300) : null };
}
if (opts.refs) {
  const r = await request('textDocument/references', { ...position(opts.refs), context: { includeDeclaration: true } }, 240000);
  result.references = { ms: r.ms, timedOut: !!r.timedOut, error: r.error || null, count: Array.isArray(r.result) ? r.result.length : null };
}
await wait(opts.hold * 1000);
clearInterval(sampler);
sample();

result.peakTreeMb = Math.round(peakTreeKb / 1024);
result.peakAtSeconds = peakAt;
result.processes = [...peakByPid.values()].map((p) => ({ ...p, rssMb: Math.round(p.rssKb / 1024) }));
result.tsserverPids = result.processes.filter((p) => p.role.startsWith('tsserver')).map((p) => p.pid);
result.events = events;
result.samples = samples;

const shutdown = await request('shutdown', undefined, 10000);
send({ method: 'exit' });
await wait(1500);
const leftover = tree(processTable(), child.pid);
for (const p of leftover) { try { process.kill(p.pid, 'SIGKILL'); } catch { /* already gone */ } }
const knownPids = new Set(result.processes.map((p) => p.pid));
await wait(500);
result.shutdown = { ms: shutdown.ms, timedOut: !!shutdown.timedOut, killedAfterExit: leftover.length };
result.survivors = processTable().filter((p) => knownPids.has(p.pid)).map((p) => p.pid);

const summary = { ...result, samples: `${samples.length} samples` };
console.log(JSON.stringify(summary, null, 2));
if (opts.out) writeFileSync(opts.out, `${JSON.stringify(result, null, 2)}\n`);
process.exit(0);
