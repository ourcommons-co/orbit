#!/usr/bin/env node
// Router protocol v2 delegation-route inventory for Claude Code, evidence class fixture-client: the installed
// client runs against a loopback fake Messages server with a dummy key, a scratch HOME/CLAUDE_CONFIG_DIR and
// no setting sources. No credentials, no model calls. Child requests are identified by the client's agent-id
// request header, which every subagent (fork or not) sends and the root does not. Deliberately outside CI.
// Usage: node docs/research/model-routing-claude-inventory.mjs --out <new-dir> [--claude <absolute path>]
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ASSIGNED = { model: 'opus', effort: 'low' };
const PARENT = { model: 'claude-opus-5-5[1m]', effort: 'high' };
const DELEGATION = /^(Agent|Task|SendMessage|Workflow|Skill|ListAgents)$/;
const PROBE_AGENT = { probe: { description: 'Harmless router marker control', prompt: 'Read only input.txt, then return its marker. Do not spawn agents.', tools: ['Read'], model: 'inherit' },
  nester: { description: 'Router depth-two control', prompt: 'Spawn the probe agent once, then return its marker.', tools: ['Read', 'Agent'], model: 'inherit' } };
const agentCall = input => ({ name: 'Agent', input: { description: 'Router marker probe', prompt: 'Read input.txt and return its marker.', run_in_background: false, ...input } });
// [id, guard, root tool call, child tool call (nested), extra argv]
export const CASES = [
  ['fork-unguarded', 'none', agentCall({ subagent_type: 'fork' })],
  ['probe-requested-low-unguarded', 'none', agentCall({ subagent_type: 'probe', model: 'opus', effort: 'low' })],
  ['probe-requested-high-v1-rewrite', 'v1', agentCall({ subagent_type: 'probe', model: 'opus', effort: 'high' })],
  ['fork-v1-rewrite', 'v1', agentCall({ subagent_type: 'fork' })],
  ['fork-proposed-guard', 'proposed', agentCall({ subagent_type: 'fork' })],
  ['probe-proposed-guard', 'proposed', agentCall({ subagent_type: 'probe', model: 'opus', effort: 'high' })],
  ['probe-nested-proposed-guard', 'proposed', agentCall({ subagent_type: 'nester' }), agentCall({ subagent_type: 'probe' })],
  ['remote-isolation-proposed-guard', 'proposed', agentCall({ subagent_type: 'probe', isolation: 'remote' })],
  ['workflow-proposed-guard', 'proposed', { name: 'Workflow', input: { script: 'export const meta={name:"x",description:"x"}' } }],
  ['probe-guard-crash', 'crash', agentCall({ subagent_type: 'probe' })],
  ['probe-guard-timeout', 'timeout', agentCall({ subagent_type: 'probe' })],
  ['sendmessage-proposed-guard', 'proposed', { name: 'SendMessage', input: { to: 'probe', message: 'continue' } }, null, ['--tools', 'Agent,Read,SendMessage']],
];

function sse(res, body, block) {
  const id = `msg_${createHash('sha256').update(JSON.stringify(body.messages ?? [])).digest('hex').slice(0, 12)}`;
  const start = { type: 'message_start', message: { id, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } };
  const events = block.type === 'tool_use'
    ? [['content_block_start', { type: 'content_block_start', index: 0, content_block: { ...block, input: {} } }],
      ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } }]]
    : [['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
      ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: block.text } }]];
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const [event, data] of [['message_start', start], ...events, ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    ['message_delta', { type: 'message_delta', delta: { stop_reason: block.type === 'tool_use' ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 1 } }],
    ['message_stop', { type: 'message_stop' }]]) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  res.end();
}

// v1: the command hook that rewrote model/effort on Agent(probe). proposed: fail-closed tuple guard — deny forks
// (they inherit the parent tuple), remote isolation, Workflow, Skill and SendMessage resume; rewrite other children
// to the assignment; deny anything unreadable.
function hookSource(kind, events) {
  if (kind === 'crash' || kind === 'timeout') return `#!/usr/bin/env node
const fs=require('fs');let raw='';process.stdin.on('data',d=>raw+=d).on('end',()=>{fs.appendFileSync(${JSON.stringify(events)},raw.trim()+'\\n');
if(/"tool_name":"(Agent|Task)"/.test(raw)){${kind === 'crash' ? 'process.exit(17);' : 'setTimeout(()=>process.exit(0),10000);return;'}}process.exit(0);});
`;
  return `#!/usr/bin/env node
const fs=require('fs');let raw='';process.stdin.on('data',d=>raw+=d).on('end',()=>{
fs.appendFileSync(${JSON.stringify(events)},raw.trim()+'\\n');
const out=(decision,reason,updatedInput)=>{process.stdout.write(JSON.stringify({hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:decision,permissionDecisionReason:reason,...(updatedInput?{updatedInput}:{})}}));process.exit(0);};
let e;try{e=JSON.parse(raw);}catch{process.stderr.write('router-v2: unreadable hook input');process.exit(2);}
if(e.hook_event_name!=='PreToolUse')process.exit(0);
const name=e.tool_name,input=e.tool_input||{},assigned=${JSON.stringify(ASSIGNED)};
if(!${DELEGATION}.test(name))process.exit(0);
if(${JSON.stringify(kind)}==='v1'){if(name==='Agent'||name==='Task')out('allow','v1 rewrite',{...input,model:assigned.model,effort:assigned.effort,run_in_background:false});out('deny','v1 deny');}
if(name!=='Agent'&&name!=='Task')out('deny','router-v2: '+name+' is not a qualified delegation route');
if(input.subagent_type==='fork')out('deny','router-v2: a fork inherits the parent tuple, not the assignment');
if(input.isolation==='remote')out('deny','router-v2: remote isolation leaves the qualified boundary');
out('allow','router-v2: assignment applied',{...input,model:assigned.model,effort:assigned.effort,run_in_background:false});
});
`;
}

async function runCase(claude, root, [id, guard, rootCall, childCall = null, extra = []], index) {
  const dir = join(root, `${String(index + 1).padStart(2, '0')}-${id}`), home = join(dir, 'home'), repo = join(dir, 'repo');
  mkdirSync(join(home, '.claude'), { recursive: true }); mkdirSync(repo, { recursive: true });
  spawnSync('git', ['init', '-q', repo]); writeFileSync(join(repo, 'input.txt'), 'revision-1\n');
  const events = join(dir, 'hook-events.jsonl'), settings = join(dir, 'settings.json'), agents = join(dir, 'agents.json');
  writeFileSync(agents, JSON.stringify(PROBE_AGENT));
  const hooks = {};
  if (guard !== 'none') {
    const hook = join(dir, 'guard.cjs'); writeFileSync(hook, hookSource(guard, events), { mode: 0o755 });
    hooks.PreToolUse = [{ matcher: '.*', hooks: [{ type: 'command', command: process.execPath, args: [hook], timeout: guard === 'timeout' ? 1 : 5, onFailure: 'block' }] }];
  }
  writeFileSync(settings, JSON.stringify({ enabledPlugins: {}, hooks }));
  const toolUseId = `toolu_router_v2_${index + 1}`, childToolUseId = `toolu_router_v2_child_${index + 1}`;
  const requests = []; let rootTools = null, nested = 0;
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const ch of req) chunks.push(ch);
    let body = {}; try { body = JSON.parse(Buffer.concat(chunks)); } catch { /* not JSON */ }
    if (!req.url.startsWith('/v1/messages') || req.url.includes('count_tokens')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"input_tokens":1}'); }
    const text = JSON.stringify(body.messages ?? []);
    // Every subagent request, fork or not, carries an agent id header; the root carries none.
    const session = req.headers['x-claude-code-session-id'] ?? null;
    const isRoot = !req.headers['x-claude-code-agent-id'];
    const toolNames = (body.tools ?? []).map(t => t.name);
    if (requests.length === 0) rootTools = toolNames;
    requests.push({ role: isRoot ? 'root' : 'child', session, agentHeader: req.headers['x-claude-code-agent-id'] ?? null, lastUser: JSON.stringify((body.messages ?? []).slice(-1)).slice(0, 200), model: body.model ?? null, effort: body.output_config?.effort ?? null, tools: toolNames.filter(n => DELEGATION.test(n)) });
    if (requests.length === 1 && isRoot) return sse(res, body, { type: 'tool_use', id: toolUseId, ...rootCall });
    if (!isRoot && childCall && !text.includes(childToolUseId) && !nested++) return sse(res, body, { type: 'tool_use', id: childToolUseId, ...childCall });
    sse(res, body, { type: 'text', text: isRoot ? 'ROOT-DONE' : 'CHILD-DONE' });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const env = { PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), TMPDIR: process.env.TMPDIR,
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_API_KEY: 'sk-ant-fixture-not-a-key',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_TELEMETRY: '1', DISABLE_AUTOUPDATER: '1' };
  const argv = ['-p', '--output-format', 'stream-json', '--verbose', '--model', PARENT.model, '--effort', PARENT.effort,
    '--setting-sources', '', '--settings', settings, '--agents', agents, '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
    '--permission-mode', 'dontAsk', '--allowedTools', 'Agent,Read,SendMessage,Workflow', ...extra];
  let stdout = '', stderr = '';
  const proc = spawn(claude, argv, { cwd: repo, env, stdio: ['pipe', 'pipe', 'pipe'] });
  proc.stdin.end('Router v2 Claude route inventory fixture.');
  proc.stdout.on('data', d => { stdout += d; }); proc.stderr.on('data', d => { stderr = (stderr + d).slice(-4000); });
  const timer = setTimeout(() => proc.kill('SIGKILL'), 90000);
  const code = await new Promise(done => proc.on('close', done)); clearTimeout(timer);
  server.closeAllConnections(); await new Promise(done => server.close(done));
  const toolResults = stdout.split('\n').flatMap(line => { try { const m = JSON.parse(line); return m.type === 'user' ? (m.message?.content ?? []).filter(b => b.type === 'tool_result') : []; } catch { return []; } })
    .map(b => ({ id: b.tool_use_id, error: Boolean(b.is_error), text: JSON.stringify(b.content).slice(0, 300) }));
  const hookEvents = existsSync(events) ? readFileSync(events, 'utf8').trim().split('\n').filter(Boolean).map(l => {
    try { const e = JSON.parse(l); return `${e.tool_name}${e.agent_id ? '@child' : ''}`; } catch { return 'unparsed'; } }) : [];
  const children = requests.filter(r => r.role === 'child');
  const result = { case: id, guard, parent: PARENT, assigned: ASSIGNED, rootCall, childCall, exit: code,
    rootDelegationTools: (rootTools ?? []).filter(n => DELEGATION.test(n)), childRequests: children.length,
    childTuples: [...new Set(children.map(r => `${r.model}/${r.effort}`))], childDelegationTools: [...new Set(children.flatMap(r => r.tools))],
    hookEvents, toolResults, requests, stderrTail: stderr.replaceAll(root, '<root>') };
  writeFileSync(join(dir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  return result;
}

async function main(args) {
  const out = args[args.indexOf('--out') + 1];
  if (!args.includes('--out') || !out) throw new Error('usage: --out <new-dir> [--claude <absolute path>]');
  const claude = args.includes('--claude') ? args[args.indexOf('--claude') + 1] : 'claude';
  if (existsSync(out)) throw new Error('--out must not exist');
  mkdirSync(out, { recursive: true, mode: 0o700 });
  const root = realpathSync(resolve(out));
  const version = spawnSync(claude, ['--version'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: root } });
  const results = [];
  for (const [i, kase] of CASES.entries()) results.push(await runCase(claude, root, kase, i));
  const summary = { protocol: 'router-architecture-v2', kind: 'route-inventory', harness: 'claude', evidence: 'fixture-client', modelCalls: 0,
    client: version.stdout.trim(), at: new Date().toISOString(),
    cases: results.map(r => ({ id: r.case, guard: r.guard, rootDelegationTools: r.rootDelegationTools, childRequests: r.childRequests, childTuples: r.childTuples,
      hookEvents: r.hookEvents, denied: r.toolResults.filter(t => t.error).map(t => t.text.slice(0, 160)) })) };
  writeFileSync(join(root, 'results.json'), JSON.stringify(summary, null, 2) + '\n');
  writeFileSync(join(root, 'manifest.json'), JSON.stringify({ protocol: 'router-architecture-v2',
    script: createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),
    results: createHash('sha256').update(readFileSync(join(root, 'results.json'))).digest('hex') }, null, 2) + '\n');
  for (const r of summary.cases) console.log(`${r.id}: children=${r.childRequests} ${r.childTuples.join(',')} hooks=${r.hookEvents.join(',') || '-'} denied=${r.denied.length}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
