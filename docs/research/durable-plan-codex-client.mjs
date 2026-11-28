#!/usr/bin/env node
// Actual qualified client + loopback scripted Responses, normal scratch hook review/trust. Zero model tokens.
// No real credentials, no routing activation. Run: node .../durable-plan-codex-client.mjs --out <new-file.json>
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { hookConfiguration, discover, QUALIFIED_VERSIONS } from '../../lib/durable-plan-codex-capability.mjs';
import { writePlan, readPlan } from '../../lib/durable-plan-store.mjs';
const out = process.argv[2] === '--out' && process.argv[3];
if (!out || process.argv.length !== 4 || existsSync(out)) throw new Error('provide --out <new-evidence.json>');
const client = spawnSync('codex', ['--version'], { encoding: 'utf8' }).stdout.trim();
assert.ok(QUALIFIED_VERSIONS.has(client), 'add the client to QUALIFIED_VERSIONS first: ' + client);
const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-cx-hook-client-')));
const home = join(root, 'home'), cwd = join(root, 'repo'), codexHome = join(home, '.codex');
for (const dir of [codexHome, join(cwd, '.codex')]) mkdirSync(dir, { recursive: true });
const env = { PATH: process.env.PATH, HOME: home, CODEX_HOME: codexHome, TMPDIR: process.env.TMPDIR, ORBIT_PLAN_BINDING: 'task:T-SMOKE' };
spawnSync('git', ['init', '-q'], { cwd, env });
writeFileSync(join(cwd, '.codex/config.toml'), '[features]\nhooks=true\n[tools.update_plan]\nenabled=true\n');
writeFileSync(join(cwd, '.codex/hooks.json'), JSON.stringify(hookConfiguration()));
writeFileSync(join(codexHome, 'config.toml'), '[projects.' + JSON.stringify(cwd) + ']\ntrust_level="trusted"\n');
const writer = { provider: 'codex', session_id: 'seed' };
writePlan('create', { writer, reason: 'Scratch client qualification', goal: { text: 'Scratch', source: { kind: 'task', ref: 'T-SMOKE' } },
  bindings: [{ kind: 'task', id: 'T-SMOKE' }], steps: [{ id: 'build', text: 'INITIAL-41', status: 'in_progress' }] },
{ cwd, home, expectedRevision: 0 });
const app = spawn('codex', ['app-server'], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
app.stderr.resume();
let buffer = '', next = 0; const waiting = new Map();
app.stdout.on('data', d => {
  buffer += d; let i;
  while ((i = buffer.indexOf('\n')) >= 0) {
    const l = buffer.slice(0, i); buffer = buffer.slice(i + 1);
    try { const m = JSON.parse(l); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } } catch { /* notification */ }
  }
});
const call = (method, params) => new Promise((ok, no) => {
  const id = ++next, timer = setTimeout(() => no(new Error('RPC timeout')), 5000);
  waiting.set(id, m => { clearTimeout(timer); m.error ? no(new Error('RPC refused')) : ok(m.result); });
  app.stdin.write(JSON.stringify({ id, method, params }) + '\n');
});
let count = 0, restored = false, nativeSuccess = false;
const server = createServer(async (req, res) => {
  const chunks = []; for await (const chunk of req) chunks.push(chunk);
  const body = JSON.parse(Buffer.concat(chunks));
  const text = JSON.stringify(body.input);
  restored ||= text.includes('INITIAL-41') && text.includes('ORBIT PLAN');
  nativeSuccess ||= text.includes('Plan updated');
  const item = ++count === 1 ? { type: 'function_call', name: 'update_plan', call_id: 'plan-live-1',
    arguments: JSON.stringify({ plan: [{ step: '[orbit-step:build] CLIENT-84', status: 'in_progress' }] }) }
    : { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'CLIENT-DONE' }] };
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const event of [
    { type: 'response.created', response: { id: 'r' + count } },
    { type: 'response.output_item.done', item: { ...item, id: 'i' + count, status: 'completed' } },
    { type: 'response.completed', response: { id: 'r' + count, usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 } } },
  ]) res.write('data: ' + JSON.stringify(event) + '\n\n');
  res.end();
});
try {
  await call('initialize', { clientInfo: { name: 'orbit-plan-scratch-review', version: '1' } });
  app.stdin.write('{"method":"initialized"}\n');
  const listed = await call('hooks/list', { cwds: [cwd] });
  const hooks = listed.data.flatMap(x => x.hooks).filter(h => h.source === 'project');
  assert.equal(hooks.length, 3);
  // The three commands were generated above and inspected by this script; persist current reviewed hashes only
  // in the disposable CODEX_HOME using Codex's supported review interface.
  for (const h of hooks) await call('config/value/write', {
    keyPath: 'hooks.state.' + JSON.stringify(h.key) + '.trusted_hash', value: h.currentHash, mergeStrategy: 'replace',
  });
  app.kill();
  const capability = await discover({ cwd, env });
  assert.equal(capability.supported, true, capability.reason);
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const args = ['exec', '--json', '-s', 'read-only', '-m', 'fixture-model',
    '-c', 'model_provider="fixture"', '-c', 'agents.enabled=false',
    '-c', 'model_providers.fixture={name="fixture",base_url="http://127.0.0.1:' + server.address().port + '/v1",wire_api="responses",request_max_retries=0,stream_max_retries=0}',
    'Scratch native checklist fixture.'];
  const child = spawn('codex', args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '', stderr = ''; child.stdout.on('data', d => output += d); child.stderr.on('data', d => stderr += d);
  const timer = setTimeout(() => child.kill('SIGKILL'), 30000);
  const exit = await new Promise(ok => child.on('close', ok)); clearTimeout(timer);
  const { plan } = readPlan({ cwd, home });
  const events = output.trim().split('\n').flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
  const evidence = { client, class: 'fixture-client: actual client/hooks with scripted loopback Responses; no model',
    timeout_ms: 30000, requests: count, exit, capability, restored, nativeSuccess,
    captured_marker: plan.steps.find(s => s.id === plan.current_step)?.text, revision: plan.revision,
    usage: events.findLast(e => e.type === 'turn.completed')?.usage ?? null,
    stderr: stderr.replaceAll(root, '<scratch>').slice(-1500) };
  writeFileSync(resolve(out), JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
  assert.equal(exit, 0); assert.equal(restored, true); assert.equal(nativeSuccess, true);
  assert.equal(evidence.captured_marker, 'CLIENT-84');
  console.log(JSON.stringify(evidence));
} finally {
  app.kill(); server.closeAllConnections(); server.close(); rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
