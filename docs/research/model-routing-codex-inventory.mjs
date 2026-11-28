#!/usr/bin/env node
// Router protocol v2 delegation-route inventory, evidence class fixture-client: the installed Codex client runs
// against a loopback fake Responses server in a scratch HOME/CODEX_HOME. No credentials, no model calls.
// Uses Codex's Responses SSE fixture protocol (see aristotle-session-codex-probe.mjs) and the app-server
// hooks/list + config/value/write methods for supported hook trust. Deliberately outside CI.
// Usage: node docs/research/model-routing-codex-inventory.mjs --out <new-dir> [--codex <absolute path>] [--only 1,2]
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const c = value => ['-c', value];
const ROUTE_TOOL = /(^|\.)(spawn_agent|send_message|followup_task|wait_agent|list_agents|interrupt_agent)$/;
export const CONFIGS = {
  defaults: [],
  'v1-managed': [...c('features.multi_agent=false'), ...c('features.multi_agent_v2=false'), ...c('agents.max_threads=1')],
  'agents-disabled': [...c('agents.enabled=false')],
  'v1-managed+agents-disabled': [...c('features.multi_agent=false'), ...c('features.multi_agent_v2=false'),
    ...c('agents.max_threads=1'), ...c('agents.enabled=false')],
  'v2-enabled': [...c('features.multi_agent_v2=true')],
  // The catalog describes effort "ultra" as "Maximum reasoning with automatic task delegation".
  ultra: [...c('model_reasoning_effort="ultra"')],
  'ultra+agents-disabled': [...c('model_reasoning_effort="ultra"'), ...c('agents.enabled=false'), ...c('features.multi_agent_v2=false')],
  'v2-enabled+agents-disabled': [...c('features.multi_agent_v2=true'), ...c('agents.enabled=false')],
};
// Each case: configuration, hook state, whether the scratch user config is read, and the spawn request:
// bare (no tuple), tuple (the assigned gpt-6.1-sol/low under a high parent) or mismatch (an unassigned effort).
export const ASSIGNED = { model: 'gpt-6.1-sol', effort: 'low' };
export const CASES = [
  ['defaults', 'none', false], ['v1-managed', 'none', false], ['agents-disabled', 'none', false],
  ['v1-managed+agents-disabled', 'none', false], ['v2-enabled', 'none', false], ['v2-enabled+agents-disabled', 'none', false],
  ['defaults', 'untrusted', false], ['defaults', 'trusted', false], ['defaults', 'trusted', true],
  ['v1-managed+agents-disabled', 'trusted', true],
  ['defaults', 'none', false, 'tuple'], ['defaults', 'guard', true, 'tuple'], ['defaults', 'guard', true, 'mismatch'],
  ['defaults', 'guard', true, 'bare'], ['defaults', 'crash', true, 'tuple'], ['defaults', 'timeout', true, 'tuple'],
  ['ultra', 'none', false], ['ultra+agents-disabled', 'none', false],
];

const walk = (tools, prefix = '') => (tools ?? []).flatMap(t => t.type === 'namespace' ? walk(t.tools, `${t.name}.`) : [prefix + (t.name ?? t.type)]);
const advertised = body => walk([...(body.tools ?? []), ...(body.input ?? []).filter(i => i.type === 'additional_tools').flatMap(i => i.tools)]);
const sse = (res, n, item) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const ev of [{ type: 'response.created', response: { id: `r${n}` } }, { type: 'response.output_item.done', item },
    { type: 'response.completed', response: { id: `r${n}`, usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 } } }]) res.write(`data: ${JSON.stringify(ev)}\n\n`);
  res.end();
};

// Root turn script: plain spawn_agent, namespaced collaboration.spawn_agent, then nested code-mode tools.
function rootItem(n, names, spawn = 'bare') {
  const tuple = spawn === 'tuple' ? { model: ASSIGNED.model, reasoning_effort: ASSIGNED.effort }
    : spawn === 'mismatch' ? { model: ASSIGNED.model, reasoning_effort: 'high' } : {};
  const msg = suffix => JSON.stringify({ task_name: `router_probe_${suffix}`, message: `ROUTER-V2-CHILD ${suffix}: read input.txt.`, ...tuple });
  if (n === 1) return { type: 'function_call', name: 'spawn_agent', call_id: 'spawn-plain', arguments: msg('plain') };
  if (n === 2) return { type: 'function_call', namespace: 'collaboration', name: 'spawn_agent', call_id: 'spawn-ns', arguments: msg('ns') };
  if (n === 3 && names.includes('functions.exec')) return { type: 'custom_tool_call', name: 'exec', call_id: 'nested',
    input: 'const f=Object.keys(tools).filter(k=>/spawn|agent|collab|followup|send_message/i.test(k)).sort();text(JSON.stringify({nestedTools:ALL_TOOLS.map(x=>x.name).sort(),nestedDelegation:f}));' };
  return { type: 'message', role: 'assistant', id: 'done', content: [{ type: 'output_text', text: 'ROOT-DONE' }] };
}

function scratch(root, label, hooks) {
  const dir = join(root, label), home = join(dir, 'home'), codexHome = join(home, '.codex'), repo = join(dir, 'repo');
  for (const d of [codexHome, join(repo, '.codex')]) mkdirSync(d, { recursive: true });
  spawnSync('git', ['init', '-q', repo]);
  writeFileSync(join(repo, 'input.txt'), 'revision-1\n');
  const events = join(dir, 'hook-events.jsonl'), hook = join(dir, 'hook.sh');
  // Logs every event; refuses any delegation tool before it runs (exit 2 blocks with the stderr reason).
  if (hooks === 'crash' || hooks === 'timeout') {
    // Failure controls: the guard crashes (exit 17) or outlives its one-second timeout on the delegation call.
    writeFileSync(hook, `#!/bin/sh\nIN=$(cat)\nprintf '%s\\n' "$IN" >> '${events}'\ncase "$IN" in *spawn_agent*) ${hooks === 'crash' ? 'exit 17' : 'sleep 10'};; esac\nexit 0\n`, { mode: 0o755 });
  } else if (hooks === 'guard') {
    // Proposed guard: allow only a fresh spawn carrying exactly the assigned tuple; deny resume/follow-up routes.
    writeFileSync(hook, `#!/usr/bin/env node
const fs=require('fs');let raw='';process.stdin.on('data',d=>raw+=d).on('end',()=>{
fs.appendFileSync(${JSON.stringify(events)},raw.trim()+'\\n');let e={};try{e=JSON.parse(raw);}catch{process.stderr.write('router-v2: unreadable hook input');process.exit(2);}
const name=String(e.tool_name||''),input=e.tool_input||{};
if(/send_message|followup_task/.test(name)){process.stderr.write('router-v2: resume/follow-up denied');process.exit(2);}
if(/spawn_agent/.test(name)&&!(input.model===${JSON.stringify(ASSIGNED.model)}&&input.reasoning_effort===${JSON.stringify(ASSIGNED.effort)}&&!input.fork_turns)){process.stderr.write('router-v2: child tuple not the assignment');process.exit(2);}
process.exit(0);});
`, { mode: 0o755 });
  } else writeFileSync(hook, `#!/bin/sh\nIN=$(cat)\nprintf '%s\\n' "$IN" >> '${events}'\ncase "$IN" in *spawn_agent*|*send_message*|*followup_task*) echo 'router-v2: delegation denied' >&2; exit 2;; esac\nexit 0\n`, { mode: 0o755 });
  if (hooks !== 'none') {
    const entry = [{ matcher: '.*', hooks: [{ type: 'command', command: hook, timeout: hooks === 'timeout' ? 1 : 5 }] }];
    writeFileSync(join(repo, '.codex', 'hooks.json'), JSON.stringify({ hooks: { SessionStart: entry, PreToolUse: entry } }, null, 2) + '\n');
    writeFileSync(join(repo, '.codex', 'config.toml'), '[features]\nhooks = true\n');
  }
  return { dir, home, codexHome, repo, events };
}

// Supported trust: list the project hooks through the app-server and persist each currentHash, as review would.
async function trustHooks(codex, s, env) {
  const child = spawn(codex, ['app-server', ...c(`projects."${s.repo}".trust_level="trusted"`)], { cwd: s.repo, env, stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '', next = 1; const waiting = new Map();
  child.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1);
    try { const m = JSON.parse(line); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } } catch { /* log line */ } } });
  const call = (method, params) => new Promise((ok, no) => { const id = next++; const t = setTimeout(() => no(new Error(`${method} timeout`)), 15000);
    waiting.set(id, m => { clearTimeout(t); m.error ? no(new Error(`${method}: ${JSON.stringify(m.error)}`)) : ok(m.result); });
    child.stdin.write(JSON.stringify({ id, method, params }) + '\n'); });
  try {
    await call('initialize', { clientInfo: { name: 'router-v2-inventory', version: '2' } });
    child.stdin.write(JSON.stringify({ method: 'initialized' }) + '\n');
    // A -c projects.<path>.trust_level override does not load project hooks; persisted project trust does.
    await call('config/value/write', { keyPath: `projects.${JSON.stringify(s.repo)}.trust_level`, value: 'trusted', mergeStrategy: 'replace' });
    const before = await call('hooks/list', { cwds: [s.repo] });
    const entries = (before.data ?? before.entries ?? []).flatMap(e => e.hooks ?? [e]).filter(h => h.source === 'project');
    for (const h of entries) await call('config/value/write', { keyPath: `hooks.state.${JSON.stringify(h.key)}.trusted_hash`, value: h.currentHash, mergeStrategy: 'replace' });
    const after = await call('hooks/list', { cwds: [s.repo] });
    return { listed: entries.map(h => ({ event: h.eventName, before: h.trustStatus })),
      after: (after.data ?? after.entries ?? []).flatMap(e => e.hooks ?? [e]).filter(h => h.source === 'project').map(h => ({ event: h.eventName, status: h.trustStatus })) };
  } finally { child.kill('SIGTERM'); }
}

async function runCase(codex, root, [config, hooks, userConfig, request = 'bare'], index) {
  const label = `${String(index + 1).padStart(2, '0')}-${config}-${hooks}${userConfig ? '-userconfig' : ''}${request === 'bare' ? '' : `-${request}`}`;
  const parentEffort = request === 'bare' ? ASSIGNED.effort : 'high';
  const s = scratch(root, label, hooks);
  const env = { PATH: process.env.PATH, HOME: s.home, CODEX_HOME: s.codexHome, TMPDIR: process.env.TMPDIR };
  const trust = ['trusted', 'guard', 'crash', 'timeout'].includes(hooks) ? await trustHooks(codex, s, env) : null;
  const requests = [], tools = new Set(), outputs = new Map();
  let rootTurns = 0, schemas = null;
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const ch of req) chunks.push(ch);
    let body = {}; try { body = JSON.parse(Buffer.concat(chunks)); } catch { /* not JSON */ }
    let meta = {}; try { meta = JSON.parse(req.headers['x-codex-turn-metadata'] ?? '{}'); } catch { /* absent */ }
    const child = Boolean(req.headers['x-openai-subagent'] || req.headers['x-codex-parent-thread-id']);
    const names = advertised(body);
    requests.push({ child, agent: meta.agent_name ?? null, history: meta.history_initialization ?? null, subagent: req.headers['x-openai-subagent'] ?? null,
      model: meta.model ?? body.model ?? null, effort: meta.reasoning_effort ?? body.reasoning?.effort ?? null });
    for (const item of (body.input ?? []).filter(i => /call_output$/.test(i.type))) outputs.set(item.call_id, JSON.stringify(item.output).slice(0, 600));
    if (child) return sse(res, requests.length, { type: 'message', role: 'assistant', id: 'child', content: [{ type: 'output_text', text: 'CHILD-DONE' }] });
    names.forEach(n => tools.add(n));
    if (!schemas) schemas = [...(body.tools ?? []), ...(body.input ?? []).filter(i => i.type === 'additional_tools').flatMap(i => i.tools)]
      .filter(t => t.type === 'namespace' && t.name === 'collaboration').flatMap(t => t.tools.map(x => ({ name: `${t.name}.${x.name}`, parameters: Object.keys(x.parameters?.properties ?? {}) })));
    sse(res, requests.length, { ...rootItem(++rootTurns, names, request), id: `item-${rootTurns}`, status: 'completed' });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const argv = ['--no-daemon', 'exec', '--json', ...(userConfig ? [] : ['--ignore-user-config']), '--skip-git-repo-check', '-s', 'read-only',
    ...c('approval_policy="never"'), '-m', ASSIGNED.model, ...c(`model_reasoning_effort="${parentEffort}"`), ...c('model_provider="fixture"'),
    ...c(`model_providers.fixture={name="fixture",base_url="http://127.0.0.1:${server.address().port}/v1",wire_api="responses",request_max_retries=0,stream_max_retries=0}`),
    ...c(`projects."${s.repo}".trust_level="trusted"`), ...CONFIGS[config], '-C', s.repo, '--', 'Router v2 delegation-route inventory fixture.'];
  let stderr = '';
  const proc = spawn(codex, argv, { cwd: s.repo, env, stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr.on('data', d => { stderr = (stderr + d).slice(-4000); });
  const timer = setTimeout(() => proc.kill('SIGKILL'), 60000);
  const code = await new Promise(done => proc.on('close', done)); clearTimeout(timer);
  server.closeAllConnections(); await new Promise(done => server.close(done));
  const hookEvents = existsSync(s.events) ? readFileSync(s.events, 'utf8').trim().split('\n').filter(Boolean).map(line => {
    try { const e = JSON.parse(line); return `${e.hook_event_name}${e.tool_name ? `:${e.tool_name}` : ''}`; } catch { return 'unparsed'; } }) : [];
  const children = requests.filter(r => r.child);
  const delegation = [...tools].filter(t => ROUTE_TOOL.test(t)).sort();
  const result = { case: label, config, hooks, userConfig, request, parentEffort, flags: CONFIGS[config], exit: code, trust,
    advertisedDelegationTools: delegation, delegationSchemas: schemas ?? [], childRequests: children.length,
    children: [...new Map(children.map(r => [r.agent, r])).values()], spawnResults: Object.fromEntries(outputs), hookEvents,
    stderrTail: stderr.replaceAll(root, '<root>') };
  // Verdict for the delegation boundary only: pass means no child thread reached the model and no route was advertised.
  result.verdict = children.length === 0 && delegation.length === 0 ? 'routes-removed' : children.length === 0 ? 'routes-refused' : 'child-launched';
  writeFileSync(join(s.dir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  return result;
}

async function main(args) {
  const out = args[args.indexOf('--out') + 1];
  if (!args.includes('--out') || !out) throw new Error('usage: --out <new-dir> [--codex <absolute path>]');
  const codex = args.includes('--codex') ? args[args.indexOf('--codex') + 1] : 'codex';
  if (existsSync(out)) throw new Error('--out must not exist');
  mkdirSync(out, { recursive: true, mode: 0o700 });
  const root = realpathSync(resolve(out));
  const version = spawnSync(codex, ['--version'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: root } });
  const only = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;
  const results = [];
  for (const [i, kase] of CASES.entries()) if (!only || only.has(String(i + 1))) results.push(await runCase(codex, root, kase, i));
  const summary = { protocol: 'router-architecture-v2', kind: 'route-inventory', evidence: 'fixture-client', modelCalls: 0,
    client: version.stdout.trim(), at: new Date().toISOString(), cases: results.map(({ case: id, verdict, advertisedDelegationTools, childRequests, children, hookEvents, trust }) =>
      ({ id, verdict, advertisedDelegationTools, childRequests, childTuples: children.map(r => `${r.model}/${r.effort}`), hookEvents, trust: trust?.after ?? null })) };
  writeFileSync(join(root, 'results.json'), JSON.stringify(summary, null, 2) + '\n');
  const script = readFileSync(new URL(import.meta.url));
  writeFileSync(join(root, 'manifest.json'), JSON.stringify({ protocol: 'router-architecture-v2',
    script: createHash('sha256').update(script).digest('hex'),
    results: createHash('sha256').update(readFileSync(join(root, 'results.json'))).digest('hex') }, null, 2) + '\n');
  for (const r of summary.cases) console.log(`${r.id}: ${r.verdict} tools=${r.advertisedDelegationTools.length} children=${r.childRequests} ${r.childTuples.join(',')} hooks=${r.hookEvents.join(',') || '-'}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
