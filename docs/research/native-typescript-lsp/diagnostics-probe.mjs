#!/usr/bin/env node
// Research-only control: inject and repair an in-memory error, explicitly pulling diagnostics.
// node diagnostics-probe.mjs <tsc> <fixture-root> <output.json>
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [server, root, output] = process.argv.slice(2);
if (!server || !root || !output) throw new Error('need <tsc> <fixture-root> <output.json>');
const child = spawn(resolve(server), ['--lsp', '--stdio'], { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] });
let buffer = Buffer.alloc(0), nextId = 1;
const pending = new Map(), notifications = [], stderr = [];
const exited = new Promise(resolveExit => child.on('exit', (code, signal) => {
  for (const settle of pending.values()) settle({ error: { message: `server exited: ${code}; ${stderr.join('')}` } });
  pending.clear();
  resolveExit({ code, signal });
}));
const deadline = setTimeout(() => { child.kill('SIGKILL'); throw new Error('probe timed out'); }, 60000);
child.stderr.on('data', data => stderr.push(String(data)));
function send(message) {
  const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }));
  child.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
  child.stdin.write(body);
}
function request(method, params) {
  const id = nextId++;
  return new Promise((resolveRequest, reject) => {
    pending.set(id, msg => msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolveRequest(msg.result));
    send({ id, method, params });
  });
}
child.stdout.on('data', chunk => {
  buffer = Buffer.concat([buffer, chunk]);
  for (;;) {
    const at = buffer.indexOf('\r\n\r\n');
    if (at < 0) return;
    const n = Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0, at).toString())[1]); // safety-allow: regular-expression match of LSP header, no shell execution
    if (buffer.length < at + 4 + n) return;
    const msg = JSON.parse(buffer.subarray(at + 4, at + 4 + n));
    buffer = buffer.subarray(at + 4 + n);
    if (msg.method && msg.id !== undefined) send({ id: msg.id, result: msg.method === 'workspace/configuration' ? msg.params.items.map(() => ({})) : null });
    else if (pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method === 'textDocument/publishDiagnostics') notifications.push(msg.params);
  }
});
const rootUri = pathToFileURL(resolve(root)).href;
const uri = pathToFileURL(resolve(root, 'index.ts')).href;
const clean = readFileSync(resolve(root, 'index.ts'), 'utf8');
const broken = clean.replace('= 1', '= "native-error"');
if (broken === clean) throw new Error('fixture must contain = 1');
const initialize = await request('initialize', {
  processId: process.pid, rootUri, workspaceFolders: [{ uri: rootUri, name: 'fixture' }],
  capabilities: { workspace: { configuration: true, workspaceFolders: true }, textDocument: { diagnostic: {}, synchronization: { didSave: true } } },
});
send({ method: 'initialized', params: {} });
send({ method: 'textDocument/didOpen', params: { textDocument: { uri, languageId: 'typescript', version: 1, text: clean } } });
const pull = () => request('textDocument/diagnostic', { textDocument: { uri } });
const before = await pull();
send({ method: 'textDocument/didChange', params: { textDocument: { uri, version: 2 }, contentChanges: [{ text: broken }] } });
const afterEdit = await pull();
send({ method: 'textDocument/didChange', params: { textDocument: { uri, version: 3 }, contentChanges: [{ text: clean }] } });
const afterRepair = await pull();
await request('shutdown');
send({ method: 'exit' });
const exit = await exited;
clearTimeout(deadline);
writeFileSync(output, JSON.stringify({ command: 'tsc --lsp --stdio', initialize, before, afterEdit, afterRepair, notifications, stderr, exit }, null, 2) + '\n');
