// Router S3 (T09, T10, T31): the Claude launch adapter, its headless dispatch wiring and the applied-settings receipt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GUARD, claudeLaunch, launchReceipt, observedClaude } from '../lib/router/launch.mjs';
import { providerArgs, routeEnv } from '../ops/dispatch_headless.mjs';
import { validatePlan, transition } from '../lib/durable-plan.mjs';
import { createInput, assignmentInput, actor } from './helpers/durable-plan-fixture.mjs';
import { practicalFixture } from './helpers/practical-router.mjs';

const ASSIGNMENT = { model: 'claude-opus-5-5[1m]', effort: null };

test('native Claude OAuth context identifies the provider only for the correlated qualified build', () => {
  const context = { type: 'attachment', version: '2.1.309', sessionId: 'native-root', agentId: 'native-child',
    attachment: { type: 'credential_org', organizationUuid: '11111111-2222-3333-4444-555555555555' } };
  const request = { type: 'api-request', version: '2.1.309', sessionId: 'native-root', agentId: 'native-child',
    params: { model: 'claude-fable-5-1', output_config: { effort: 'low' }, betas: ['oauth-2025-04-20'] } };
  const requested = { provider: 'anthropic', model: 'claude-fable-5-1[1m]', effort: 'low' };
  const receipt = rows => launchReceipt({ harness: 'claude', requested, observed: observedClaude(rows) });
  assert.equal(receipt([context, request]).observation, 'confirmed');
  const at311 = row => ({ ...row, version: '2.1.311' });
  assert.equal(receipt([at311(context), at311(request)]).observation, 'confirmed');
  assert.equal(receipt([context, at311(request)]).observation, 'unknown', 'the attachment must come from the same build');
  for (const rows of [[request], [request, context], [{ ...context, sessionId: 'other' }, request],
    [{ ...context, agentId: 'other' }, request], [context, { ...request, version: '2.1.310' }], [{ ...context, version: '2.1.312' }, { ...request, version: '2.1.312' }],
    [context, { ...request, params: { ...request.params, betas: [] } }],
    [{ ...context, attachment: { type: 'credential_org', organizationUuid: 'invalid' } }, request]]) {
    assert.equal(receipt(rows).observation, 'unknown');
  }
  assert.equal(receipt([context, { ...request, provider: 'bedrock' }]).observation, 'mismatch');
  assert.equal(receipt([context, { ...request, params: { ...request.params, output_config: { effort: 'high' } } }]).observation, 'mismatch');
});

for (const version of ['2.1.328', '2.1.330']) test(`${version} native child receipt uses the first API request after its correlated OAuth context`, () => {
  // Minimal fields from the native read-only marker probe. Session, agent and org identifiers are synthetic.
  const child = { version, sessionId: 'root-session', agentId: 'marker-child' };
  const context = { ...child, type: 'attachment', attachment: { type: 'credential_org',
    organizationUuid: '11111111-2222-3333-4444-555555555555' } };
  const shape = { ...child, type: 'api-request-shape' };
  const blob = { type: 'api-request-blob', sessionId: child.sessionId, agentId: child.agentId };
  const request = { ...child, type: 'api-request', params: { model: 'claude-fable-5-1',
    betas: ['oauth-2025-04-20'], output_config: { effort: 'low' } } };
  const receipt = rows => launchReceipt({ harness: 'claude', observed: observedClaude(rows),
    requested: { provider: 'anthropic', model: 'claude-fable-5-1[1m]', effort: 'low' } }).observation;
  assert.equal(receipt([context, shape, blob, blob, request]), 'confirmed');
  assert.equal(receipt([context, shape, blob]), 'unknown');
  assert.equal(receipt([context, { ...request, agentId: 'sibling' }]), 'unknown');
  assert.equal(receipt([context, { ...request, sessionId: 'another-root' }]), 'unknown');
  assert.equal(receipt([request, context]), 'unknown');
  assert.equal(receipt([context, { ...request, params: { ...request.params, betas: [] } }]), 'unknown');
  assert.equal(receipt([context, { ...request, provider: 'bedrock' }]), 'mismatch');
  assert.equal(receipt([context, request].map(row => ({ ...row, version: '2.1.329' }))), 'unknown');
});

test('T31: a routed Claude launch carries the model, the fail-closed guard and the depth cap', () => {
  const l = claudeLaunch(ASSIGNMENT, { assignmentFile: '/run/assignment.json' });
  assert.deepEqual(l.refused, []);
  assert.deepEqual(l.args.slice(0, 2), ['--model', 'claude-opus-5-5[1m]']);
  const settings = JSON.parse(l.args[l.args.indexOf('--settings') + 1]);
  const hook = settings.hooks.PreToolUse[0];
  assert.equal(hook.matcher, 'Agent|Task|SendMessage|Workflow|Skill');
  assert.deepEqual([hook.hooks[0].args, hook.hooks[0].onFailure], [[GUARD], 'block']);
  // As the session starts, the guard records the skill folders; a launch without that record loads no skill.
  assert.deepEqual(settings.hooks.SessionStart, [{ matcher: 'startup|resume', hooks: [{ type: 'command', command: process.execPath, args: [GUARD, '--skill-snapshot'], timeout: 5 }] }]);
  assert.equal(JSON.parse(claudeLaunch({}, { assignmentFile: '/run/a.json', passthrough: true }).args[1]).hooks.SessionStart, undefined, 'a passthrough parent routes no skill');
  assert.deepEqual(l.env, { ORBIT_ROUTER_ASSIGNMENT: '/run/assignment.json', CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: '2', CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS: '1' });
  assert.ok(!l.args.includes('--effort'), 'no effort is passed when the assignment names none');
  assert.deepEqual(claudeLaunch(ASSIGNMENT, {}).refused.map(r => r.code), ['assignment-file-missing']);
});

test('headless dispatch applies a route only when one is given; an unrouted launch is unchanged', () => {
  const plain = providerArgs('claude', { brief: 'B', runDir: '/r', session: 'S' });
  assert.deepEqual(plain, ['-p', '--output-format', 'stream-json', '--verbose', '--session-id', 'S', 'B']);
  assert.deepEqual(routeEnv('claude', null), {});
  const route = { harness: 'claude', assignment: ASSIGNMENT, assignmentFile: '/r/assignment.json' };
  const routed = providerArgs('claude', { brief: 'B', runDir: '/r', session: 'S', route });
  assert.deepEqual(routed.slice(0, 6), plain.slice(0, 6));
  assert.equal(routed.at(-1), 'B');
  assert.ok(routed.includes('--settings') && routed.includes('claude-opus-5-5[1m]'));
  assert.equal(routeEnv('claude', route).ORBIT_ROUTER_ASSIGNMENT, '/r/assignment.json');
  assert.throws(() => providerArgs('claude', { brief: 'B', runDir: '/r', route: { harness: 'claude', assignment: ASSIGNMENT } }), /assignment-file-missing/);
});

test('T09/T10: the receipt confirms an applied tuple, surfaces a mismatch and leaves an unobserved one unknown', () => {
  const transcript = [{ type: 'user' }, { type: 'api-request', params: { model: 'claude-opus-5-5', output_config: { effort: 'medium' } } }];
  const seen = observedClaude(transcript);
  assert.deepEqual(seen, { model: 'claude-opus-5-5', effort: 'medium' });
  const base = { attempt_id: 'a1', dispatch_key: 'k1', step_id: 'build', decision_revision: 1, receipt_ref: 'receipt:a1', harness: 'claude' };
  const ok = launchReceipt({ ...base, requested: ASSIGNMENT, observed: seen });
  assert.equal(ok.observation, 'confirmed', 'no requested effort: the default applied is observed, never claimed as requested');
  assert.deepEqual(ok.actual, { provider: 'claude', model: 'claude-opus-5-5', effort: 'medium' });
  assert.equal(launchReceipt({ ...base, requested: { ...ASSIGNMENT, effort: 'low' }, observed: seen }).observation, 'mismatch');
  assert.equal(launchReceipt({ ...base, requested: ASSIGNMENT, observed: { model: 'claude-fable-5-1', effort: null } }).observation, 'mismatch');
  const unknown = launchReceipt({ ...base, requested: ASSIGNMENT, observed: observedClaude([]) });
  assert.deepEqual([unknown.observation, unknown.actual], ['unknown', null]);
  // The receipt is the store's own shape: it validates against a plan holding the assignment.
  const identity = { repository: '/f/.git', worktree: '/f/w', git_dir: '/f/.git/worktrees/w' };
  let p = transition(null, 'create', createInput(), { identity, revision: 1, branch: 'f', planId: 'plan-f' });
  p = transition(p, 'revise', { writer: actor, reason: 'r', assignments: [assignmentInput()] }, { identity, revision: 2 });
  p = transition(p, 'receipt', { writer: actor, reason: 'r', receipt: ok }, { identity, revision: 3 });
  assert.equal(validatePlan(p, identity).extensions.routing.receipts[0].observation, 'confirmed');
});

// fixture-client: the installed Claude Code against a loopback Messages server, launched with the shipped adapter.
// The parent's one Agent call reaches the guard and is refused before any child request; skipped where no client is installed.
const claudeBin = (process.env.PATH ?? '').split(':').map((d) => join(d, 'claude')).find((f) => existsSync(f) && !f.includes('/node_modules/')); // path-allow: looks for the installed claude, runs nothing
async function fixtureClient(t, { assignment, agentInput, launch = {}, env: extra = {} }) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'router-claude-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), repo = join(base, 'repo');
  mkdirSync(join(home, '.claude'), { recursive: true }); mkdirSync(repo);
  const assignmentFile = join(base, 'assignment.json');
  writeFileSync(assignmentFile, JSON.stringify(assignment));
  const requests = [];
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    let body = {}; try { body = JSON.parse(Buffer.concat(chunks)); } catch { /* not JSON */ }
    if (!req.url.startsWith('/v1/messages') || req.url.includes('count_tokens')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"input_tokens":1}'); }
    requests.push({ child: Boolean(req.headers['x-claude-code-agent-id']) });
    const first = requests.length === 1;
    const block = first ? { type: 'tool_use', id: 'toolu_child', name: 'Agent', input: {} } : { type: 'text', text: '' };
    const delta = first ? { type: 'input_json_delta', partial_json: JSON.stringify({ run_in_background: false, ...agentInput }) } : { type: 'text_delta', text: 'DONE' };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const [e, d] of [['message_start', { type: 'message_start', message: { id: `m${requests.length}`, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } }],
      ['content_block_start', { type: 'content_block_start', index: 0, content_block: block }], ['content_block_delta', { type: 'content_block_delta', index: 0, delta }],
      ['content_block_stop', { type: 'content_block_stop', index: 0 }], ['message_delta', { type: 'message_delta', delta: { stop_reason: first ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 1 } }],
      ['message_stop', { type: 'message_stop' }]]) res.write(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`);
    res.end();
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const launched = claudeLaunch(ASSIGNMENT, { assignmentFile, ...launch });
  const args = ['-p', '--output-format', 'stream-json', '--verbose', ...launched.args, '--setting-sources', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
    '--permission-mode', 'dontAsk', '--allowedTools', 'Agent,Read'];
  const env = { PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), TMPDIR: base, ...extra, ...launched.env, // path-allow: node and the installed claude this case exists to run
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_API_KEY: 'sk-ant-fixture-not-a-key', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_TELEMETRY: '1', DISABLE_AUTOUPDATER: '1' };
  const child = spawn(claudeBin, args, { cwd: repo, env, stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = ''; child.stdout.on('data', (d) => { stdout += d; });
  child.stdin.end('Router fixture.');
  const timer = setTimeout(() => child.kill('SIGKILL'), 60_000);
  const code = await new Promise((done) => child.on('close', done)); clearTimeout(timer);
  return { code, stdout, children: requests.filter((r) => r.child).length };
}

test('fixture-client: the shipped guard refuses a fork in the installed Claude before any child request', { skip: claudeBin ? false : 'no installed claude' }, async (t) => {
  const run = await fixtureClient(t, { assignment: { status: 'active', model: 'claude-opus-5-5[1m]', effort: null },
    agentInput: { description: 'fork', prompt: 'read input.txt', subagent_type: 'fork' } });
  assert.equal(run.code, 0);
  assert.equal(run.children, 0, 'no child request reached the provider');
  assert.match(run.stdout, /a fork inherits the parent tuple/);
});

test('fixture-client: a child-routing launch refuses a child with no recorded decision before any child request', { skip: claudeBin ? false : 'no installed claude' }, async (t) => {
  const f = practicalFixture(t);
  const run = await fixtureClient(t, { assignment: { status: 'active', model: 'claude-opus-5-5[1m]', effort: null, children: { parent: f.parent } },
    agentInput: { description: 'orbit-child:one', prompt: 'Extract the supplied list of identifiers', subagent_type: 'general-purpose' }, launch: { childRouting: true } });
  assert.equal(run.code, 0);
  assert.equal(run.children, 0, 'no child request reached the provider');
  assert.match(run.stdout, /child-decision-missing/);
});

test('fixture-client: a guard that crashes or runs past its timeout blocks the child in the installed Claude', { skip: claudeBin ? false : 'no installed claude' }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'router-guard-fail-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, body] of [['crash', 'process.exit(17);'], ['hang', 'setInterval(() => {}, 1000);']]) {
    const guard = join(dir, `${name}.mjs`); writeFileSync(guard, body);
    const run = await fixtureClient(t, { assignment: { status: 'active', model: 'claude-opus-5-5[1m]', effort: null },
      agentInput: { description: 'probe', prompt: 'read input.txt', subagent_type: 'general-purpose' }, launch: { guard } });
    assert.equal(run.code, 0, name);
    assert.equal(run.children, 0, `${name}: no child request reached the provider`);
  }
});
