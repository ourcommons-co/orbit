// A seedling's real sandboxes, for a test: whether each can run here, and one tool call in the installed Claude Code
// under a seedling's --settings, against a loopback Messages server: no login, no model turn, and the real sandbox and
// deny rules around the tool. tests/router-launch-claude.test.mjs drives a fork the same way. The first request is
// answered with the tool call, the next one, which carries its result, ends the turn.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnExited } from './child-status.mjs';
import { hermeticEnv } from './hermetic-env.mjs';

const CLAUDE_BIN = (process.env.PATH ?? '').split(':').map((d) => join(d, 'claude')).find((f) => existsSync(f) && !f.includes('/node_modules/')); // path-allow: looks for the installed claude, runs nothing
// Seatbelt does not nest, and Claude's Linux sandbox needs bubblewrap: a test already inside a sandbox, or without it, skips.
const CLAUDE_SANDBOX = process.platform === 'darwin' ? "sandbox-exec -p '(version 1)(allow default)' /usr/bin/true" : 'bwrap --version';
const canRun = (line, env) => spawnExited('sh', ['-c', line], { stdio: 'ignore', ...(env ? { env } : {}) }).status === 0;
export const NO_CLAUDE_SANDBOX = !CLAUDE_BIN ? 'no installed claude' : canRun(CLAUDE_SANDBOX) ? false : 'no OS sandbox can start here';

/** Why `codex sandbox` cannot run here (no CLI, no sandbox), or false. Asked of a scratch CODEX_HOME. */
function noCodexSandbox() {
  const home = mkdtempSync(join(tmpdir(), 'bs-codex-sandbox-'));
  try { return canRun('command -v codex >/dev/null && codex sandbox -- /usr/bin/true', hermeticEnv({ CODEX_HOME: home })) ? false : 'no codex CLI, or its sandbox cannot start here'; }
  finally { rmSync(home, { recursive: true, force: true }); }
}
export const NO_CODEX_SANDBOX = noCodexSandbox();

const CALL = 'toolu_seedling_wall';

/** The turn's events for a tool call, or for the closing text once its result has come back. */
function events(model, n, block, delta, stop) {
  return [['message_start', { type: 'message_start', message: { id: `m${n}`, type: 'message', role: 'assistant', model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } }],
    ['content_block_start', { type: 'content_block_start', index: 0, content_block: block }], ['content_block_delta', { type: 'content_block_delta', index: 0, delta }],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }], ['message_delta', { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 1 } }],
    ['message_stop', { type: 'message_stop' }]];
}

/**
 * Runs { tool, input } in Claude with these settings, under this HOME, and returns the tool result's text. A session
 * that ends without one fails here, so a client that never ran the tool cannot read as a refused read. settingSources:
 * Claude's --setting-sources (none by default; 'user' reads HOME's .claude-config/settings.json, userSettings, too).
 * mcpServers: the --mcp-config servers (none by default), which Claude Code starts outside its sandbox.
 */
export async function claudeToolCall({ tool = 'Bash', input, settings, home, cwd, env = {}, settingSources = '', userSettings = null, mcpServers = {}, permissionMode = null, timeoutMs = 180_000 }) {
  const config = join(home, '.claude-config');
  mkdirSync(config, { recursive: true });
  if (userSettings) writeFileSync(join(config, 'settings.json'), JSON.stringify(userSettings));
  let result = null, n = 0;
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    let body = {}; try { body = JSON.parse(Buffer.concat(chunks)); } catch { /* not JSON */ }
    if (!req.url.startsWith('/v1/messages') || req.url.includes('count_tokens')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"input_tokens":1}'); }
    result ??= (body.messages ?? []).flatMap((m) => (Array.isArray(m.content) ? m.content : [])).find((b) => b.type === 'tool_result' && b.tool_use_id === CALL) ?? null;
    n += 1;
    const turn = result ? events(body.model, n, { type: 'text', text: '' }, { type: 'text_delta', text: 'DONE' }, 'end_turn')
      : events(body.model, n, { type: 'tool_use', id: CALL, name: tool, input: {} }, { type: 'input_json_delta', partial_json: JSON.stringify(input) }, 'tool_use');
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const [e, d] of turn) res.write(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`);
    res.end();
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    const modeArgs = permissionMode ? ['--permission-mode', permissionMode] : ['--dangerously-skip-permissions'];
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--model', 'claude-opus-5-5', ...modeArgs, '--setting-sources', settingSources,
      '--settings', JSON.stringify(settings), '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers })];
    const child = spawn(CLAUDE_BIN, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], env: hermeticEnv({ HOME: home, CLAUDE_CONFIG_DIR: config,
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_API_KEY: 'sk-ant-fixture-not-a-key', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_TELEMETRY: '1', DISABLE_AUTOUPDATER: '1', ...env }) });
    let stderr = '';
    child.stdout.resume(); child.stderr.on('data', (d) => { stderr += d; });
    child.stdin.end('Seedling wall fixture.');
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    const code = await new Promise((done) => child.on('close', done));
    clearTimeout(timer);
    if (!result) throw new Error(`claude ended (${code}) with no result for its ${tool} call: ${stderr.slice(-400)}`);
  } finally { server.closeAllConnections(); server.close(); }
  return typeof result.content === 'string' ? result.content : (result.content ?? []).map((b) => b.text ?? '').join('\n');
}
