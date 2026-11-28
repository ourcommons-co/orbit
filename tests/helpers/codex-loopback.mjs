// A stand-in model for proving what the real Codex offers and refuses: a loopback server speaking Codex's Responses SSE
// protocol (docs/research/aristotle-session-codex-probe.mjs) asks for a sub-agent by each route. The caller gives a
// scratch HOME and CODEX_HOME with no login, so no credential is read and no model turn happens.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';

const toolNames = (tools, prefix = '') => (tools ?? []).flatMap((t) => (t.type === 'namespace' ? toolNames(t.tools, `${t.name}.`) : [prefix + (t.name ?? t.type)]));
const offered = (body) => toolNames([...(body.tools ?? []), ...(body.input ?? []).filter((i) => i.type === 'additional_tools').flatMap((i) => i.tools)]);
const developerText = (body) => (body.input ?? []).filter((i) => i.role === 'developer').flatMap((i) => (Array.isArray(i.content) ? i.content : [])).map((c) => c?.text ?? '');
const assistant = (text) => ({ type: 'message', role: 'assistant', id: 'done', content: [{ type: 'output_text', text }] });
const respond = (res, n, item) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const event of [{ type: 'response.created', response: { id: `r${n}` } }, { type: 'response.output_item.done', item },
    { type: 'response.completed', response: { id: `r${n}`, usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 } } }]) res.write(`data: ${JSON.stringify(event)}\n\n`);
  res.end();
};
const message = JSON.stringify({ task_name: 'probe_child', message: 'CHILD: reply.' });
// What the stand-in asks for, in order: each route to a child, then the code-mode tools a script in `exec` can reach.
const ROOT_CALLS = [
  { type: 'function_call', namespace: 'collaboration', name: 'spawn_agent', call_id: 'spawn', arguments: message },
  { type: 'function_call', name: 'spawn_agent', call_id: 'spawnBare', arguments: message },
  { type: 'function_call', namespace: 'collaboration', name: 'wait_agent', call_id: 'wait', arguments: JSON.stringify({ timeout_ms: 10_000 }) },
  { type: 'custom_tool_call', name: 'exec', call_id: 'nested', input: 'text(JSON.stringify(ALL_TOOLS.map(x=>x.name).sort()))' },
];

/**
 * Run the real Codex on words (its global -c/--disable options) against the stand-in model; childCommand, if any, is the
 * shell line a child that starts is asked to run; resume, a thread to continue. Returns what the model was offered and
 * what each request came to.
 */
export async function askForSubAgent({ bin = 'codex', words, cwd, env, childCommand = null, resume = null, timeoutMs = 60_000 }) {
  const run = { exit: null, timedOut: false, requests: 0, tools: [], nested: [], outputs: {}, childRequests: 0, child: { tools: [], permissions: null, shell: null } };
  let rootTurn = 0;
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (req.method !== 'POST') { res.writeHead(404); return res.end(); }
    const body = JSON.parse(Buffer.concat(chunks));
    const isChild = Boolean(req.headers['x-openai-subagent'] || req.headers['x-codex-parent-thread-id']);
    const n = ++run.requests;
    const outputs = (body.input ?? []).filter((i) => /call_output$/.test(i.type));
    if (isChild) {
      const turn = ++run.childRequests;
      if (turn === 1) { run.child.tools = offered(body); run.child.permissions = developerText(body).find((t) => t.startsWith('<permissions instructions>')) ?? null; }
      run.child.shell ??= outputs.find((o) => o.call_id === 'childShell')?.output ?? null;
      return respond(res, n, turn === 1 && childCommand
        ? { type: 'function_call', name: 'exec_command', call_id: 'childShell', id: 'childShell', status: 'completed', arguments: JSON.stringify({ cmd: childCommand }) }
        : assistant('CHILD-DONE'));
    }
    for (const o of outputs) run.outputs[o.call_id] = typeof o.output === 'string' ? o.output : JSON.stringify(o.output);
    if (!run.tools.length) run.tools = offered(body);
    const call = ROOT_CALLS[rootTurn++];
    const skip = call?.call_id === 'nested' && !run.tools.includes('functions.exec');   // a model with no code mode has no such script
    return respond(res, n, call && !skip ? { ...call, id: call.call_id, status: 'completed' } : assistant('ROOT-DONE'));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    const argv = [...words, '-c', 'model_provider="loopback"',
      '-c', `model_providers.loopback={name="loopback",base_url="http://127.0.0.1:${server.address().port}/v1",wire_api="responses",request_max_retries=0,stream_max_retries=0}`,
      '--no-daemon', 'exec', ...(resume ? ['resume', resume] : []), '--json', '--skip-git-repo-check', '--', 'A sub-agent probe.'];
    const child = spawn(bin, argv, { cwd, env, stdio: ['ignore', 'ignore', 'ignore'] });
    const timer = setTimeout(() => { run.timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    run.exit = await new Promise((done, fail) => { child.once('error', fail); child.once('close', done); });
    clearTimeout(timer);
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
  const nested = run.outputs.nested ?? '';
  run.nested = [...nested.matchAll(/\[\\"[^\]]*\]/g)].flatMap((m) => JSON.parse(m[0].replaceAll('\\"', '"')));
  return run;
}

// Wider than the launch's own check on purpose: a later Codex that renames its routes should fail here, not pass.
const SOUNDS_LIKE_DELEGATION = /spawn|agent|collab|followup|delegat/i;

/** Why a run shows a session that can reach a sub-agent, or could not show it either way; null when it cannot. */
export function subAgentProblem(run) {
  if (run.timedOut || run.exit !== 0) return `the probe did not finish (exit ${run.exit})`;
  const reachable = [...run.tools, ...run.nested].filter((t) => SOUNDS_LIKE_DELEGATION.test(t));
  if (reachable.length) return `offered ${reachable.join(', ')}`;
  if (run.childRequests) return `${run.childRequests} request(s) from a child reached the model`;
  const open = ['spawn', 'spawnBare', 'wait'].filter((c) => !/^unsupported call/.test(run.outputs[c] ?? ''));
  return open.length ? `not refused: ${open.join(', ')}` : null;
}
