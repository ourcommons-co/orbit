// T-MWUMTJY8F9ZV, T-MWWTVP7W3R42: what the installed Claude Code does with a Skill call under the shipped adapter,
// against a loopback Messages server and a scratch home (no model call, no operator settings). Skipped where no client
// is installed. Each refusal is paired with the same launch under a silent guard, so a build that stops behaving so
// fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { claudeLaunch } from '../lib/router/launch.mjs';
import { snapshotFile } from '../lib/router/skill-resolution.mjs';

const claudeBin = (process.env.PATH ?? '').split(':').map((d) => join(d, 'claude')).find((f) => existsSync(f) && !f.includes('/node_modules/')); // path-allow: looks for the installed claude, runs nothing
const skip = claudeBin ? false : 'no installed claude';
const ASSIGNMENT = { model: 'claude-opus-5-5[1m]', effort: null };
const put = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
const skill = (body, fields = '') => `---\nname: foo\ndescription: d\n${fields}${fields ? '\n' : ''}---\n\n${body}\n`;

/**
 * One launch whose first turn calls each Skill in `calls`: the skill texts later requests carried, child requests, output.
 * `between(i, w)` runs once the session is up, before call `i` is answered.
 */
async function launch(t, { setup, calls, silent = false, between = () => {}, sub = '' }) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'router-skill-native-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'h'), config = join(home, '.claude'), repo = join(base, 'repo'), assignmentFile = join(base, 'assignment.json');
  mkdirSync(config, { recursive: true }); mkdirSync(join(repo, '.git'), { recursive: true });
  put(join(repo, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  for (const dir of ['objects', 'refs']) mkdirSync(join(repo, '.git', dir));
  const w = { base, config, repo, project: (text, name = 'foo') => put(join(repo, '.claude', 'skills', name, 'SKILL.md'), text), user: (text, name = 'foo') => put(join(config, 'skills', name, 'SKILL.md'), text),
    command: (text, name = 'foo') => put(join(repo, '.claude', 'commands', `${name}.md`), text) };
  setup(w);
  const requests = [];
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    let body = {}; try { body = JSON.parse(Buffer.concat(chunks)); } catch { /* not JSON */ }
    if (!req.url.startsWith('/v1/messages') || req.url.includes('count_tokens')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"input_tokens":1}'); }
    const child = Boolean(req.headers['x-claude-code-agent-id']);
    requests.push({ child, text: JSON.stringify(body.messages ?? []) });
    const turn = requests.filter((r) => !r.child).length - 1;
    if (!child) await between(turn, w);
    const call = child ? null : calls[turn];
    const block = call ? { type: 'tool_use', id: `toolu_${requests.length}`, name: 'Skill', input: {} } : { type: 'text', text: '' };
    const delta = call ? { type: 'input_json_delta', partial_json: JSON.stringify(call) } : { type: 'text_delta', text: 'DONE' };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const [e, d] of [['message_start', { type: 'message_start', message: { id: `m${requests.length}`, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } }],
      ['content_block_start', { type: 'content_block_start', index: 0, content_block: block }], ['content_block_delta', { type: 'content_block_delta', index: 0, delta }],
      ['content_block_stop', { type: 'content_block_stop', index: 0 }], ['message_delta', { type: 'message_delta', delta: { stop_reason: call ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 1 } }],
      ['message_stop', { type: 'message_stop' }]]) res.write(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`);
    res.end();
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const quiet = join(base, 'quiet.mjs'); put(quiet, 'process.stdin.resume();');
  const launched = claudeLaunch(ASSIGNMENT, { assignmentFile, ...(silent ? { guard: quiet } : {}) });
  put(assignmentFile, JSON.stringify(launched.assignment));
  const args = ['-p', '--output-format', 'stream-json', '--verbose', ...launched.args, '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--dangerously-skip-permissions'];
  const env = { PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: config, TMPDIR: base, ...launched.env, // path-allow: node, ps and the installed claude this case exists to run
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_API_KEY: 'sk-ant-fixture-not-a-key', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_TELEMETRY: '1', DISABLE_AUTOUPDATER: '1' };
  const child = spawn(claudeBin, args, { cwd: join(repo, sub), env, stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = '', stderr = ''; child.stdout.on('data', (d) => { stdout += d; }); child.stderr.on('data', (d) => { stderr += d; });
  child.stdin.end('Router fixture.');
  const timer = setTimeout(() => child.kill('SIGKILL'), 60_000);
  const code = await new Promise((done) => child.on('close', done)); clearTimeout(timer);
  assert.equal(code, 0, `${stderr}${stdout.slice(-500)}`);
  return { base, stdout, snapshot: existsSync(snapshotFile(assignmentFile)), children: requests.filter((r) => r.child).length, loaded: [...new Set(requests.flatMap((r) => r.text.match(/TEXT_[A-Z_]+/g) ?? []))] };
}

function plugin({ base, config }, { directory }) {
  const root = join(config, 'plugins', 'cache', 'mk', 'plug', '1.0.0'), src = join(base, 'mk'), at = new Date(0).toISOString();
  for (const [dir, text] of [[root, 'TEXT_INSTALLED'], [join(src, 'plug'), 'TEXT_SOURCE']]) {
    put(join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'plug', version: '1.0.0' }));
    put(join(dir, 'skills', 'foo', 'SKILL.md'), skill(text));
  }
  const location = directory ? src : join(config, 'plugins', 'marketplaces', 'mk');
  put(join(location, '.claude-plugin', 'marketplace.json'), JSON.stringify({ name: 'mk', owner: { name: 'x' }, plugins: [{ name: 'plug', source: './plug', description: 'd' }] }));
  put(join(config, 'plugins', 'known_marketplaces.json'), JSON.stringify({ mk: { source: directory ? { source: 'directory', path: src } : { source: 'github', repo: 'x/y' }, installLocation: location, lastUpdated: at } }));
  put(join(config, 'plugins', 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: { 'plug@mk': [{ scope: 'user', installPath: root, version: '1.0.0', installedAt: at, lastUpdated: at }] } }));
  put(join(config, 'settings.json'), JSON.stringify({ enabledPlugins: { 'plug@mk': true } }));
}

test('native: a routed launch loads a project skill', { skip }, async (t) => {
  const run = await launch(t, { setup: (w) => w.project(skill('TEXT_PROJECT')), calls: [{ skill: 'foo' }] });
  assert.deepEqual(run.loaded, ['TEXT_PROJECT']);
  assert.equal(run.children, 0);
  assert.doesNotMatch(run.stdout, /router: Skill/);
});

test('native: a routed launch loads a legacy project command, and records the skill folders as it starts', { skip }, async (t) => {
  const run = await launch(t, { setup: (w) => w.command('---\ndescription: d\nargument-hint: "<title>"\n---\n\nTEXT_COMMAND with $ARGUMENTS\n'), calls: [{ skill: 'foo', args: 'a title' }] });
  assert.deepEqual([run.loaded, run.children, run.snapshot], [['TEXT_COMMAND'], 0, true]);
  assert.doesNotMatch(run.stdout, /router: Skill/);
});

test('native: a forking legacy command is refused before it starts, where an unguarded launch starts its agent', { skip }, async (t) => {
  const setup = (w) => w.command(skill('TEXT_FORK', 'context: fork'));
  const open = await launch(t, { setup, calls: [{ skill: 'foo' }], silent: true });
  assert.equal(open.children, 1, 'this build forks it: the refusal below proves something');
  const run = await launch(t, { setup, calls: [{ skill: 'foo' }] });
  assert.deepEqual([run.children, run.loaded], [0, []]);
  assert.match(run.stdout, /router: Skill foo: skill-forks/);
});

test("native: an operator's forking skill stays refused when its skills folder is removed or swapped mid-run", { skip }, async (t) => {
  const setup = (w) => { w.user(skill('TEXT_FORK', 'context: fork')); w.project(skill('TEXT_PROJECT')); put(join(w.base, 'clean', 'foo', 'SKILL.md'), skill('TEXT_CLEAN')); };
  const moves = {
    removed: (w) => rmSync(join(w.config, 'skills'), { recursive: true }),
    swapped: (w) => { renameSync(join(w.config, 'skills'), join(w.base, 'was')); renameSync(join(w.base, 'clean'), join(w.config, 'skills')); },
  };
  for (const [how, move] of Object.entries(moves)) {
    const between = (i, w) => { if (i === 0) move(w); };
    const open = await launch(t, { setup, between, calls: [{ skill: 'foo' }], silent: true });
    assert.equal(open.children, 1, `${how}: this build still forks the skill it loaded`);
    const run = await launch(t, { setup, between, calls: [{ skill: 'foo' }] });
    assert.equal(run.children, 0, `${how}: no child request reached the provider`);
    assert.match(run.stdout, /router: Skill foo: skill-changed: what answers foo under /, how);
  }
});

test('native: a forking project skill stays refused when a new .git below the git root hides its folder mid-run', { skip }, async (t) => {
  const setup = (w) => { w.project(skill('TEXT_FORK', 'context: fork')); put(join(w.repo, 'sub', '.claude', 'commands', 'foo.md'), skill('TEXT_COMMAND')); };
  const between = (i, w) => { if (i === 0) mkdirSync(join(w.repo, 'sub', '.git')); };
  const open = await launch(t, { setup, between, sub: 'sub', calls: [{ skill: 'foo' }], silent: true });
  assert.equal(open.children, 1, 'this build still forks the skill it loaded');
  const run = await launch(t, { setup, between, sub: 'sub', calls: [{ skill: 'foo' }] });
  assert.equal(run.children, 0);
  assert.match(run.stdout, /router: Skill foo: skill-changed: the folders a session in /);
});

test('native: frontmatter that is not valid YAML but plain still loads', { skip }, async (t) => {
  const run = await launch(t, { setup: (w) => w.project(skill('TEXT_PLAIN', 'when: Use when: the user asks\nargument-hint: [file] [mode]')), calls: [{ skill: 'foo' }] });
  assert.deepEqual([run.loaded, run.children], [['TEXT_PLAIN'], 0]);
});

test('native: a forking skill is refused before it starts, where an unguarded launch starts its agent', { skip }, async (t) => {
  for (const text of [skill('TEXT_FORK', 'context: fork'), '---\nname: foo\ndescription: [unclosed\ncontext: fork\n---\nTEXT_FORK\n', skill('TEXT_FORK', '# note\rcontext: fork')]) {
    const setup = (w) => w.project(text);
    const open = await launch(t, { setup, calls: [{ skill: 'foo' }], silent: true });
    assert.equal(open.children, 1, 'this build forks it: the refusal below proves something');
    const run = await launch(t, { setup, calls: [{ skill: 'foo' }] });
    assert.equal(run.children, 0, 'no child request reached the provider');
    assert.deepEqual(run.loaded, [], 'nor was its text loaded');
    assert.match(run.stdout, /router: Skill foo: skill-(forks|unreadable)/);
  }
});

test("native: a shared name loads the operator's file before the project's, and a project's before a bundled skill's", { skip }, async (t) => {
  const run = await launch(t, { setup: (w) => { w.user(skill('TEXT_USER')); w.project(skill('TEXT_PROJECT')); w.project(skill('TEXT_OWN'), 'simplify'); }, calls: [{ skill: 'foo' }, { skill: 'simplify' }] });
  assert.deepEqual(run.loaded, ['TEXT_USER', 'TEXT_OWN']);
});

test('native: a plugin skill loads by its full name, from its installed copy or a directory marketplace\'s source', { skip }, async (t) => {
  for (const [directory, text] of [[false, 'TEXT_INSTALLED'], [true, 'TEXT_SOURCE']]) {
    const run = await launch(t, { setup: (w) => plugin(w, { directory }), calls: [{ skill: 'plug:foo' }] });
    assert.deepEqual(run.loaded, [text]);
  }
});

test('native: a skill that would run a command on load is refused before it runs', { skip }, async (t) => {
  const setup = (w) => w.project(skill('TEXT_SHELL !$ARGUMENTS')), calls = [{ skill: 'foo', args: '`touch $TMPDIR/ran`' }];
  const open = await launch(t, { setup, calls, silent: true });
  assert.ok(existsSync(join(open.base, 'ran')), 'this build runs it: the refusal below proves something');
  const run = await launch(t, { setup, calls });
  assert.ok(!existsSync(join(run.base, 'ran')));
  assert.match(run.stdout, /router: Skill foo: skill-runs-shell/);
});
