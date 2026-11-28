#!/usr/bin/env node
// Probe for docs/research/harness-memory.md (F1): start this checkout's design-map MCP server as a session does, run
// one cold `source: all` search and three warm ones, then sample every process of its tree with footprint(1) and
// top's MEM column while it idles. Read-only on the maps; the query log goes to a scratch folder; the Jev key is
// withheld, so no query leaves the machine. macOS only (footprint, top -stats).
//   node docs/research/harness-memory/design-map-server.mjs [--hold 5,60,300,900] [--heap]
// --heap adds process.memoryUsage() before and after a forced collection (the server then runs with --expose-gc).
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { loadProject } from '../../../plugin/lib/config.mjs';

const repo = resolve(import.meta.dirname, '../../..');
const { values } = parseArgs({ options: { hold: { type: 'string', default: '5,60,300,900' }, heap: { type: 'boolean', default: false } } });
const project = loadProject(repo), out = mkdtempSync(join(tmpdir(), 'harness-memory-'));
const env = { ...process.env, PROBE_DIR: out };
delete env.OPENROUTER_API_KEY;
const nodeArgs = values.heap ? ['--expose-gc', '--import', join(import.meta.dirname, 'probe-preload.mjs')] : [];
const child = spawn(process.execPath, [...nodeArgs, join(repo, 'ops/design_map_maps.mjs'), 'mcp', '--dir', project.designMap.dir, '--log', join(out, 'queries.jsonl')],
  { cwd: repo, env, stdio: ['pipe', 'pipe', 'inherit'] });
const say = row => console.log(JSON.stringify(row));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waiting = new Map();
let buffer = '', id = 0;
child.stdout.setEncoding('utf8');
child.stdout.on('data', data => {
  buffer += data;
  for (let end; (end = buffer.indexOf('\n')) >= 0;) {
    const message = JSON.parse(buffer.slice(0, end)); buffer = buffer.slice(end + 1);
    waiting.get(message.id)?.(message); waiting.delete(message.id);
  }
});
const rpc = (method, params) => new Promise(done => { waiting.set(++id, done); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });

function tree(root) {
  const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,etime=,command='], { encoding: 'utf8' }).split('\n').map(l => l.trim().split(/\s+/)).filter(p => p.length > 3);
  const found = rows.filter(p => p[0] === String(root));
  for (let i = 0; i < found.length; i++) found.push(...rows.filter(p => p[1] === found[i][0]));
  return found;
}
function sample(label) {
  say({ label, processes: tree(child.pid).map(p => {
    const command = p.slice(3).join(' ');
    const what = command.includes('design_map_embed.py') ? 'embed.py' : command.includes('design_map_rerank.py') ? 'rerank.py' : 'node server';
    let footprint = null, mem = null, compressed = null;
    try { footprint = execFileSync('footprint', ['-p', p[0]], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).match(/Footprint: ([\d.]+ [KMG]B)/)?.[1] ?? null; } catch { /* gone */ }
    try { [, mem, compressed] = execFileSync('top', ['-l', '1', '-pid', p[0], '-stats', 'pid,mem,cmprs'], { encoding: 'utf8' }).trim().split('\n').pop().split(/\s+/); } catch { /* gone */ }
    return { what, pid: Number(p[0]), age: p[2], footprint, top_mem: mem, top_cmprs: compressed };
  }) });
}
async function heap(cmd) {
  if (!values.heap) return;
  writeFileSync(join(out, 'cmd'), cmd); process.kill(child.pid, 'SIGUSR2'); await sleep(1500);
  const row = JSON.parse(readFileSync(join(out, 'out.jsonl'), 'utf8').trim().split('\n').pop());
  say({ label: cmd === 'gc' ? 'memoryUsage after a forced collection' : 'memoryUsage', ...Object.fromEntries(Object.entries(row.mem).map(([k, v]) => [k, `${Math.round(v / 1048576)} MB`])) });
}
async function search(label, args) {
  const started = performance.now(), reply = await rpc('tools/call', { name: 'search', arguments: args });
  say({ label, seconds: Number(((performance.now() - started) / 1000).toFixed(1)), error: reply.result?.isError === true });
}

await rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'harness-memory-probe', version: '0' } });
await sleep(3000); sample('idle, before any search'); await heap('mem');
await search('search 1: cold, source all', { query: 'Prefer a bounded cache over a resident worker when memory is scarce', source: 'all' });
await sleep(2000); sample('2 s after search 1'); await heap('mem'); await heap('gc');
await search('search 2: warm, source all', { query: 'why was a resident embedder chosen over a one-shot command', source: 'all' });
await search('search 3: warm, source design', { query: 'when to stop an idle worker process', source: 'design' });
await search('search 4: warm, source project', { query: 'what broke when the embedder restarted', source: 'project' });
const last = Date.now();
for (const seconds of values.hold.split(',').map(Number).filter(Boolean)) {
  await sleep(Math.max(0, last + seconds * 1000 - Date.now())); sample(`${seconds} s after the last search`);
}
await heap('gc');
const before = tree(child.pid).map(p => Number(p[0])), closed = performance.now();
child.stdin.end();
await new Promise(done => child.once('exit', done)); await sleep(500);
say({ label: 'stdin closed', seconds_to_exit: Number(((performance.now() - closed) / 1000).toFixed(1)),
  still_alive: before.filter(pid => { try { process.kill(pid, 0); return true; } catch { return false; } }) });
appendFileSync(join(out, 'done'), '');
