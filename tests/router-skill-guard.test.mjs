// T-MWUMTJY8F9ZV, T-MWWTVP7W3R42: which Skill calls a strict routed launch's guard lets through, run as the PreToolUse hook
// subprocess over scratch homes, projects and plugin caches. What Claude Code itself loads is
// tests/router-skill-native.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { GUARD } from '../lib/router/launch.mjs';
import { SNAPSHOT_FLAG, snapshotFile } from '../lib/router/skill-resolution.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ASSIGNED = { status: 'active', model: 'claude-opus-5-5[1m]', effort: null };
const put = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); return file; };
const skill = (fields = '', body = 'Read the corpus before asserting anything.') => `---\nname: x\ndescription: d\n${fields}${fields ? '\n' : ''}---\n\n${body}\n`;
const refused = (out, code) => {
  assert.equal(out?.permissionDecision, 'deny', 'the call was not denied');
  assert.match(out.permissionDecisionReason, new RegExp(`^router: Skill .*: ${code}: `));
  return out.permissionDecisionReason;
};
// A stand-in client: one process that runs the guard (its first argument) for each hook event it reads, a line each.
const CLIENT = "const { spawnSync } = require('node:child_process'); require('node:readline').createInterface({ input: process.stdin }).on('line', (l) => { const r = spawnSync(process.execPath, [process.argv[1]], { input: l, encoding: 'utf8' }); process.stdout.write(JSON.stringify({ status: r.status, stdout: r.stdout, stderr: r.stderr }) + '\\n'); });";

function world(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'router-skill-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'h'), config = join(home, '.claude'), repo = join(base, 'repo'), assignment = join(base, 'assignment.json');
  mkdirSync(config, { recursive: true });
  mkdirSync(join(repo, '.git'), { recursive: true });
  const w = {
    base, home, config, repo, assignment,
    project: (name, text = skill(), dir = repo) => put(join(dir, '.claude', 'skills', name, 'SKILL.md'), text),
    user: (name, text = skill()) => put(join(config, 'skills', name, 'SKILL.md'), text),
    settings: (value, file = join(config, 'settings.json')) => put(file, typeof value === 'string' ? value : JSON.stringify(value)),
    launch: (value = ASSIGNED) => put(assignment, JSON.stringify(value)),
    /** An installed, enabled plugin `plug` of marketplace `mk`; `directory` gives the marketplace a directory source. */
    plugin: ({ name = 'plug', market = 'mk', directory = false, enabled = true, manifest = {}, entry = {}, text = skill(), source = text, updated = '2026-01-01T00:00:00.000Z' } = {}) => {
      const root = join(config, 'plugins', 'cache', market, name, '1.0.0'), src = join(base, market);
      for (const [dir, body] of [[root, text], ...(directory ? [[join(src, name), source]] : [])]) {
        put(join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name, version: '1.0.0', ...manifest }));
        put(join(dir, 'skills', 'foo', 'SKILL.md'), body);
      }
      const location = directory ? src : join(config, 'plugins', 'marketplaces', market);
      put(join(location, '.claude-plugin', 'marketplace.json'), JSON.stringify({ name: market, plugins: [{ name, source: `./${name}`, ...entry }] }));
      put(join(config, 'plugins', 'known_marketplaces.json'), JSON.stringify({ [market]: { source: directory ? { source: 'directory', path: src } : { source: 'github', repo: 'x/y' }, installLocation: location } }));
      put(join(config, 'plugins', 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: { [`${name}@${market}`]: [{ scope: 'user', installPath: root, version: '1.0.0', lastUpdated: updated }] } }));
      w.settings({ enabledPlugins: { [`${name}@${market}`]: enabled } });
      return { root, src: join(src, name) };
    },
    hookEnv: (project, env = {}) => ({ PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: config, CLAUDE_PROJECT_DIR: project, ORBIT_ROUTER_ASSIGNMENT: assignment, ...env }), // path-allow: node runs the guard, which asks ps for the client's flags
    /** The launch's SessionStart hook, run from this test's process: the guard records the skill folders. */
    start: ({ source = 'startup', cwd = repo } = {}) => spawnExited(process.execPath, [GUARD, SNAPSHOT_FLAG], { input: JSON.stringify({ session_id: 's-1', cwd, hook_event_name: 'SessionStart', source }), encoding: 'utf8', env: w.hookEnv(cwd) }),
    /**
     * A current launch's client: one process whose command line carries the snapshot hook, so its SessionStart and its
     * Skill calls come from the same parent, as Claude's do.
     */
    client: ({ cwd = repo } = {}) => {
      const child = spawn(process.execPath, ['-e', CLIENT, '--', GUARD, SNAPSHOT_FLAG], { env: w.hookEnv(cwd), stdio: ['pipe', 'pipe', 'inherit'] });
      t.after(() => child.kill());
      const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
      const hook = async (event) => { child.stdin.write(`${JSON.stringify({ session_id: 's-1', cwd, ...event })}\n`); return JSON.parse((await lines.next()).value); };
      return {
        start: (source = 'startup') => hook({ hook_event_name: 'SessionStart', source }),
        decide: async (name) => {
          const r = await hook({ hook_event_name: 'PreToolUse', tool_name: 'Skill', tool_input: { skill: name } });
          assert.equal(r.status, 0, r.stderr);
          return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null;
        },
      };
    },
    call: (input, { tool = 'Skill', cwd = repo, project = cwd, env = {}, launch = true, extra = {} } = {}) => {
      if (launch) w.launch();
      const event = { session_id: 's-1', cwd, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: typeof input === 'string' ? { skill: input } : input, ...extra };
      const r = spawnExited(process.execPath, [GUARD], { input: JSON.stringify(event), encoding: 'utf8', env: w.hookEnv(project, env) });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null;
    },
    allowed: (input, opts) => assert.equal(w.call(input, opts), null, 'the guard stays silent: Claude\'s own permission rules decide'),
    denied: (input, code, opts) => refused(w.call(input, opts), code),
  };
  return w;
}

// ── allowed ──

test('regression: a project skill that does not fork is let through under a strict assignment', (t) => {
  const w = world(t);
  w.project('strata-law', skill('metadata:\n  version: "1"\nallowed-tools: Read, Grep'));
  for (const name of ['strata-law', '/strata-law', ' strata-law ']) w.allowed(name);
  w.allowed({ skill: 'strata-law', args: 'notice periods' });
  w.allowed('strata-law', { extra: { agent_id: 'a1', agent_type: 'nester' } });
});

test('a user skill, one in a symlinked folder, one found from a subfolder and one with no frontmatter are let through', (t) => {
  const w = world(t);
  w.user('mine');
  put(join(w.repo, '.agents', 'skills', 'linked', 'SKILL.md'), skill());
  mkdirSync(join(w.repo, '.claude', 'skills'), { recursive: true });
  symlinkSync('../../.agents/skills/linked', join(w.repo, '.claude', 'skills', 'linked'));
  w.project('plain', 'Just instructions.\n');
  for (const name of ['mine', 'linked', 'plain']) w.allowed(name);
  mkdirSync(join(w.repo, 'apps', 'web'), { recursive: true });
  w.allowed('linked', { cwd: join(w.repo, 'apps', 'web') });
});

test("a linked worktree with no skills folder uses the main checkout's, and with one uses only its own", (t) => {
  const w = world(t), tree = join(w.base, 'wt');
  mkdirSync(join(w.repo, '.git', 'worktrees', 'wt'), { recursive: true });
  put(join(w.repo, '.git', 'worktrees', 'wt', 'commondir'), '../..\n');
  put(join(tree, '.git'), `gitdir: ${join(w.repo, '.git', 'worktrees', 'wt')}\n`);
  w.project('foo');
  w.allowed('foo', { cwd: tree });
  w.project('other', skill(), tree);
  w.denied('foo', 'skill-unresolved', { cwd: tree });
  w.allowed('other', { cwd: tree });
});

test('a skill whose frontmatter says the safe value outright is let through', (t) => {
  const w = world(t);
  w.project('foo', skill('model: inherit\ncontext: inline\ndisable-model-invocation: false\nuser-invocable: true'));
  w.allowed('foo');
});

// ── forking ──

test('a forking skill is denied, however its frontmatter spells it', (t) => {
  const w = world(t);
  const forms = { plain: skill('context: fork'), quoted: skill('context: "fork"'), upper: skill('Context: FORK'), crlf: skill('context: fork').replaceAll('\n', '\r\n'),
    bom: `${String.fromCharCode(0xfeff)}${skill('context: fork')}`, agent: skill('agent: Explore'), background: skill('background: true'), early: '---\ncontext: fork\ndescription: a --- b\n---\nx\n',
    flow: '---\n{ "name": x, "context": fork }\n---\nx\n', later: skill('context: worktree') };
  for (const [name, text] of Object.entries(forms)) {
    w.project(name, text);
    w.denied(name, 'skill-forks');
  }
});

test('frontmatter that does not parse is read line by line: a plain one passes, and one that could still fork is denied', (t) => {
  const w = world(t);
  w.project('usual', skill('argument-hint: [file] [mode]\nwhen: Use when: the user asks\nmetadata:\n  version: "1"\n  tags:\n    - a\n    - b: c'));
  w.allowed('usual');
  const odd = 'when: Use when: asked\n';
  for (const [name, fields] of [['a', 'context: fork'], ['b', ' context: fork'], ['c', '"context": fork'], ['d', '? context\n: fork'], ['e', '*x : fork'], ['f', 'con\\u0074ext: fork'], ['g', '{context: fork}'],
    ['h', 'Con-text: fork'], ['i', '\u0085context: fork'], ['j', '- context: fork'], ['k', 'model: opus'], ['l', 'hooks:\n  PreToolUse: []'], ['m', '!!str context: fork'], ['n', '&a context: fork'], ['o', 'context:\n  fork'], ['p', 'context: |\n  fork']]) {
    w.project(name, skill(odd + fields));
    w.denied(name, 'skill-(unreadable|forks|changes-model|changes-session)');
  }
  for (const [name, text] of Object.entries({ open: '---\nname: x\ndescription: [unclosed\ncontext: fork\n---\nx\n', colons: '---\ndescription: a: b: c\ncontext: fork\n---\nx\n',
    twice: skill('context: inline\ncontext: fork'), list: '---\n- context\n---\nx\n', merge: '---\nbase: &b\n  context: fork\n<<: *b\n---\nx\n' })) {
    w.project(name, text);
    w.denied(name, name === 'list' || name === 'merge' ? 'skill-unreadable' : 'skill-(unreadable|forks)');
  }
});

test('a lone carriage return, where Claude ends a line and another reader does not, is denied', (t) => {
  const w = world(t);
  for (const [name, fields] of [['comment', '# note\rcontext: fork'], ['tail', 'when: ok # note\rcontext: fork'], ['block', 'when: |\n  a\rcontext: fork'], ['effort', '# note\reffort: low']]) {
    w.project(name, skill(fields));
    w.denied(name, 'skill-unreadable');
  }
});

// ── unreadable and unresolvable ──

test('an unreadable skill is denied', { skip: process.getuid?.() === 0 ? 'root reads any file' : false }, (t) => {
  const w = world(t);
  const file = w.project('foo');
  chmodSync(file, 0o000);
  assert.match(w.denied('foo', 'skill-unreadable'), /EACCES/);
});

test('a skill file that is a folder, or over the size Claude reads, is denied', (t) => {
  const w = world(t);
  mkdirSync(join(w.repo, '.claude', 'skills', 'dir', 'SKILL.md'), { recursive: true });
  w.denied('dir', 'skill-unreadable');
  w.project('big', skill('', 'x'.repeat(1_000_001)));
  w.denied('big', 'skill-unreadable');
});

test('an unresolvable skill is denied: none by that name, a folder without a file, an alias, a path, a bundled, synced or nested one', (t) => {
  const w = world(t);
  w.project('foo', skill().replace('name: x', 'name: alias'));
  mkdirSync(join(w.repo, '.claude', 'skills', 'empty'), { recursive: true });
  w.project('nested', skill(), join(w.repo, 'apps', 'web'));
  w.user('synced');
  for (const name of ['missing', 'empty', 'alias', 'simplify', 'nested', 'synced', 'anthropic-skills:docx', 'apps/web:nested', '../skills/foo', 'a:b:c', '']) w.denied(name, 'skill-unresolved');
  w.denied({}, 'skill-unresolved');
  w.denied({ skill: 7 }, 'skill-unresolved');
  w.denied('Foo', 'skill-unresolved');
});

test("a skill above the git root, or in the operator's home as a project, is not a project skill", (t) => {
  const w = world(t);
  w.project('above', skill(), w.base);
  w.denied('above', 'skill-unresolved');
});

test('a legacy command is let through like a skill file: project or user, flat or a folder; a name a skill shares must pass in both', (t) => {
  const w = world(t);
  put(join(w.repo, '.claude', 'commands', 'wrap-up.md'), '---\ndescription: d\n---\n\nWrap up.\n');
  put(join(w.config, 'commands', 'mint-task.md'), '---\ndescription: d\nargument-hint: "<task title>"\n---\n\nMint: $ARGUMENTS\n');
  put(join(w.repo, '.claude', 'commands', 'nested', 'SKILL.md'), skill());
  for (const name of ['wrap-up', 'mint-task', 'nested']) w.allowed(name);
  w.allowed({ skill: 'mint-task', args: 'a title' });
  w.project('foo');
  put(join(w.config, 'commands', 'foo.md'), 'Same name, no frontmatter.');
  w.allowed('foo');
  put(join(w.repo, '.claude', 'commands', 'foo.md'), skill('context: fork'));
  w.denied('foo', 'skill-forks');
});

test('a legacy command that forks, sets the model, runs a command on load or shares its file with another name is denied', (t) => {
  const w = world(t), commands = join(w.repo, '.claude', 'commands');
  put(join(commands, 'fork.md'), skill('context: fork'));
  put(join(commands, 'model.md'), skill('model: haiku'));
  put(join(commands, 'shell.md'), skill('', 'Status: !`git status`'));
  linkSync(put(join(commands, 'a.md'), skill()), join(commands, 'b.md'));
  for (const [name, code] of [['fork', 'skill-forks'], ['model', 'skill-changes-model'], ['shell', 'skill-runs-shell'], ['a', 'skill-unresolved']]) w.denied(name, code);
});

// ── shadowed names ──

test('a shadowed name is let through only when every file that could answer it passes', (t) => {
  const w = world(t);
  w.project('foo');
  w.user('foo');
  w.allowed('foo');
  w.user('foo', skill('context: fork'));
  assert.match(w.denied('foo', 'skill-forks'), new RegExp(`${w.config.split('/').at(-2)}/\\.claude/skills/foo`), 'the file at fault is named');
  w.user('foo');
  w.project('foo', skill('context: fork'));
  w.denied('foo', 'skill-forks');
});

test('a skill that hands its name on is denied: disabled for the model, conditional on paths, a fallback, or overridden in settings', (t) => {
  const w = world(t);
  for (const [name, fields] of [['off', 'disable-model-invocation: true'], ['yes', 'disable-model-invocation: yes'], ['paths', 'paths: "src/**"'], ['back', 'fallback: true']]) {
    w.project(name, skill(fields));
    w.denied(name, 'skill-unresolved');
  }
  w.project('foo');
  w.settings({ skillOverrides: { foo: 'off' } });
  w.denied('foo', 'skill-unresolved');
  w.settings({ strictPluginOnlyCustomization: true });
  w.denied('foo', 'skill-unresolved');
  w.settings('{ not json');
  w.denied('foo', 'skill-unresolved');
  w.settings('');
  w.allowed('foo');
});

test('a file two folders share is denied: Claude keeps one name, and another skill may answer the other', (t) => {
  const w = world(t), skills = join(w.repo, '.claude', 'skills');
  const file = w.project('aaa');
  symlinkSync('aaa', join(skills, 'foo'));
  w.project('bar', skill('context: fork').replace('name: x', 'name: foo'));
  w.denied('foo', 'skill-unresolved');
  rmSync(join(skills, 'foo'));
  mkdirSync(join(skills, 'foo'));
  linkSync(file, join(skills, 'foo', 'SKILL.md'));
  w.denied('foo', 'skill-unresolved');
  // The same name twice is one skill.
  w.user('one');
  mkdirSync(join(w.repo, '.claude', 'skills'), { recursive: true });
  symlinkSync(join(w.config, 'skills', 'one'), join(skills, 'one'));
  w.allowed('one');
});

test("the session's folder and the call's folder must both resolve the name", (t) => {
  const w = world(t), other = join(w.base, 'other');
  mkdirSync(join(other, '.git'), { recursive: true });
  w.project('foo');
  w.denied('foo', 'skill-unresolved', { cwd: other, project: w.repo });
  w.project('foo', skill('context: fork'), other);
  w.denied('foo', 'skill-forks', { cwd: other, project: w.repo });
  w.project('foo', skill(), other);
  w.allowed('foo', { cwd: other, project: w.repo });
});

// ── plugins ──

test('a plugin-namespaced skill of an installed, enabled plugin is let through; its bare name is not', (t) => {
  const w = world(t);
  w.plugin();
  w.allowed('plug:foo');
  w.denied('foo', 'skill-unresolved');
  w.denied('plug:missing', 'skill-unresolved');
  w.denied('nobody:foo', 'skill-unresolved');
});

test('a disabled plugin, a forking plugin skill and an unreadable plugin record are denied', (t) => {
  const w = world(t);
  w.plugin({ enabled: false });
  w.denied('plug:foo', 'skill-unresolved');
  w.plugin({ text: skill('context: fork') });
  w.denied('plug:foo', 'skill-forks');
  w.plugin();
  put(join(w.config, 'plugins', 'installed_plugins.json'), '{');
  w.denied('plug:foo', 'skill-unresolved');
});

test('a directory marketplace loads from its source, so the source must pass as well as the installed copy', (t) => {
  const w = world(t);
  w.plugin({ directory: true });
  w.allowed('plug:foo');
  w.plugin({ directory: true, source: skill('context: fork') });
  assert.match(w.denied('plug:foo', 'skill-forks'), /\/mk\/plug\/skills\/foo/);
});

test('what can stand in front of a plugin skill denies it: a command, a same-named folder that fails, a root skill, folders that share a name, custom paths, workflows', (t) => {
  const cases = {
    'project command': (w) => put(join(w.repo, '.claude', 'commands', 'plug', 'foo.md'), 'x'),
    'user command': (w) => put(join(w.config, 'commands', 'plug', 'foo.md'), 'x'),
    'plugin command': (w, r) => put(join(r.root, 'commands', 'foo.md'), 'x'),
    'plugin command folder': (w, r) => put(join(r.root, 'commands', 'foo', 'SKILL.md'), 'x'),
    'root skill': (w, r) => put(join(r.root, 'skills', 'SKILL.md'), skill()),
    'plugin workflows': (w, r) => put(join(r.root, 'workflows', 'w.js'), 'x'),
    'project workflow': (w) => put(join(w.repo, '.claude', 'workflows', 'w.js'), "export const meta = { name: 'plug:foo' }"),
    'skills-folder plugin': (w) => put(join(w.config, 'skills', 'any', '.claude-plugin', 'plugin.json'), '{"name":"plug"}'),
    'synced plugin': (w) => put(join(w.config, 'plugins', 'synced', 'account', 'manifest.json'), '{"plugins":[{"name":"plug"}]}'),
  };
  for (const [name, set] of Object.entries(cases)) {
    const w = world(t);
    set(w, w.plugin());
    assert.ok(w.denied('plug:foo', 'skill-unresolved'), name);
  }
  for (const opts of [{ manifest: { skills: './elsewhere' } }, { manifest: { commands: ['./x.md'] } }, { entry: { skills: ['./x'] } }, { entry: { strict: false } }, { manifest: { name: 'renamed' } }]) {
    const w = world(t);
    w.plugin(opts);
    w.denied('plug:foo', 'skill-unresolved');
  }
  const same = world(t), { root } = same.plugin();
  put(join(root, 'skills', 'a.b', 'SKILL.md'), skill());
  same.allowed('plug:a-b');
  put(join(root, 'skills', 'a-b', 'SKILL.md'), skill('context: fork'));
  same.denied('plug:a-b', 'skill-forks');
  const folder = world(t);
  folder.plugin();
  folder.project('plug:foo', skill('context: fork'));
  folder.denied('plug:foo', 'skill-forks');
});

test("a client flag or variable that changes where skills load from denies every skill", (t) => {
  const w = world(t);
  w.project('foo');
  for (const key of ['CLAUDE_CODE_PLUGIN_CACHE_DIR', 'CLAUDE_CODE_PLUGIN_SEED_DIR', 'CLAUDE_CODE_USE_COWORK_PLUGINS', 'CLAUDE_CODE_SIMPLE']) w.denied('foo', 'skill-unresolved', { env: { [key]: '/elsewhere' } });
  // The guard's parent is the client: here a node process whose command line carries the flag.
  const runner = put(join(w.base, 'client.mjs'), `import { spawnSync } from 'node:child_process';
const r = spawnSync(process.execPath, [${JSON.stringify(GUARD)}], { input: process.env.EVENT, encoding: 'utf8' }); process.stdout.write(r.stdout);`);
  const event = JSON.stringify({ cwd: w.repo, hook_event_name: 'PreToolUse', tool_name: 'Skill', tool_input: { skill: 'foo' } });
  const run = (...flags) => spawnExited(process.execPath, [runner, ...flags], { encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: w.home, CLAUDE_CONFIG_DIR: w.config, CLAUDE_PROJECT_DIR: w.repo, ORBIT_ROUTER_ASSIGNMENT: w.assignment, EVENT: event } }).stdout; // path-allow: node runs the guard, which asks ps for the client's flags
  assert.equal(run('--verbose'), '');
  assert.equal(run('--settings', '{"hooks":{}}'), '');
  for (const flags of [['--settings', '{"enabledPlugins":{"plug@other":true}}'], ['--plugin-dir-no-mcp', '/x'], ['--plugin-dir', '/x'], ['--setting-sources', ''], ['--setting-sources=project'], ['--bare']]) assert.match(run(...flags), /skill-unresolved/, flags.join(' '));
});

// ── what a skill can change when it loads ──

test('a skill that sets the model or effort is denied: both reach the requests that follow', (t) => {
  const w = world(t);
  for (const [name, fields] of [['m', 'model: sonnet'], ['e', 'effort: low']]) { w.project(name, skill(fields)); w.denied(name, 'skill-changes-model'); }
});

test('a skill that registers hooks or servers is denied', (t) => {
  const w = world(t);
  const hooks = 'hooks:\n  PreToolUse:\n    - matcher: Agent\n      hooks: [{ type: command, command: "true" }]';
  for (const [name, fields] of [['h', hooks], ['top', 'PreToolUse: []'], ['mcp', 'mcpServers: { x: { command: y } }'], ['ag', 'agents: ./agents']]) { w.project(name, skill(fields)); w.denied(name, 'skill-changes-session'); }
});

test('a skill that runs shell commands on load is denied, one the arguments would complete included; a quoted example is not', (t) => {
  const w = world(t);
  const bodies = ['Status: !`git status`', '!`id`', '```!\ngit status\n```', 'Run !$ARGUMENTS now', 'Run !$0', '$0!`id`', '$0``!\nid\n```'];
  bodies.forEach((body, i) => { w.project(`s${i}`, skill('', body)); w.denied(`s${i}`, 'skill-runs-shell'); });
  ['arguments: ["a/b"]', 'arguments: ["b", "é"]', 'arguments: [{ name: x }]'].forEach((fields, i) => { w.project(`n${i}`, skill(fields, '$a/b!`id`')); w.denied(`n${i}`, 'skill-runs-shell'); });
  w.project('named', skill('arguments: [file, old-name]', 'Read $file.'));
  w.allowed('named');
  w.project('prose', skill('', 'Write `!` before a history expansion. Run `git status`. Never force push! $ARGUMENTS'));
  w.allowed('prose');
});

test('a skill changed since the launch is denied: which version Claude holds cannot be told', async (t) => {
  const w = world(t);
  w.project('foo');
  w.launch();
  w.allowed('foo', { launch: false });
  await sleep(40);
  w.project('foo');
  w.denied('foo', 'skill-changed', { launch: false });
  // A higher-precedence folder gaining or losing an entry is a change too.
  const other = world(t);
  other.project('foo');
  mkdirSync(join(other.config, 'skills'), { recursive: true });
  other.launch();
  await sleep(40);
  other.user('bar');
  other.denied('foo', 'skill-changed', { launch: false });
  // So is the skill's own folder or link replaced by one whose file did not change.
  const swaps = {
    link: [(v) => { v.project('bad', skill('context: fork')); v.project('good'); symlinkSync('bad', join(v.repo, '.claude', 'skills', 'foo')); }, (v) => { const at = join(v.repo, '.claude', 'skills', 'foo'); rmSync(at); symlinkSync('good', at); }],
    folder: [(v) => { v.project('foo', skill('context: fork')); put(join(v.repo, 'spare', 'SKILL.md'), skill()); }, (v) => { const at = join(v.repo, '.claude', 'skills', 'foo'); renameSync(at, join(v.repo, 'old')); renameSync(join(v.repo, 'spare'), at); }],
    'a first file lost': [(v) => { v.user('foo', skill('context: fork')); v.project('foo'); }, (v) => rmSync(join(v.config, 'skills', 'foo', 'SKILL.md'))],
    'a first folder lost': [(v) => { v.project('foo', skill('context: fork'), join(v.repo, 'apps')); v.project('foo'); }, (v) => rmSync(join(v.repo, 'apps', '.claude', 'skills', 'foo'), { recursive: true }), 'apps'],
    'a first skills folder lost': [(v) => { v.project('foo', skill('context: fork'), join(v.repo, 'apps')); v.project('foo'); }, (v) => rmSync(join(v.repo, 'apps', '.claude', 'skills'), { recursive: true }), 'apps'],
  };
  for (const [name, [before, after, sub = '']] of Object.entries(swaps)) {
    const v = world(t);
    before(v);
    v.launch();
    await sleep(40);
    after(v);
    assert.ok(v.denied('foo', name === 'link' ? 'skill-(changed|unresolved)' : 'skill-changed', { launch: false, cwd: join(v.repo, sub) }), name);
  }
  const plug = world(t);
  plug.plugin({ updated: '2999-01-01T00:00:00.000Z' });
  plug.denied('plug:foo', 'skill-changed');
});

// ── the snapshot taken as the session starts ──

test('the session start records what answers each name, only for a fresh client under an active, strict assignment', (t) => {
  const w = world(t), file = snapshotFile(w.assignment);
  w.project('foo');
  put(join(w.repo, '.claude', 'commands', 'wrap-up.md'), 'Wrap up.');
  for (const [assignment, source] of [[ASSIGNED, 'compact'], [ASSIGNED, 'clear'], [{ ...ASSIGNED, status: 'revoked' }, 'startup'], [{ status: 'active', passthrough: true }, 'startup']]) {
    w.launch(assignment);
    assert.equal(w.start({ source }).status, 0);
    assert.ok(!existsSync(file), `${assignment.status} ${assignment.passthrough ? 'passthrough ' : ''}${source} took none`);
  }
  w.launch();
  for (const source of ['startup', 'resume']) {
    rmSync(file, { force: true });
    const r = w.start({ source });
    assert.deepEqual([r.status, r.stdout], [0, ''], 'it adds nothing to the session');
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(file, 'utf8')).bases[join(w.repo, '.claude')]).sort(), ['foo', 'wrap-up'], source);
  }
  // Compacting reads no skill afresh, and a client that has its record keeps it: a later change is measured against it.
  rmSync(join(w.repo, '.claude', 'skills'), { recursive: true });
  for (const source of ['compact', 'startup', 'resume']) {
    w.start({ source });
    assert.ok(JSON.parse(readFileSync(file, 'utf8')).bases[join(w.repo, '.claude')].foo, source);
  }
});

test('a folder the session start cannot read leaves no snapshot and fails the hook', { skip: process.getuid?.() === 0 ? 'root reads any folder' : false }, (t) => {
  const w = world(t);
  w.project('foo');
  w.launch();
  chmodSync(join(w.repo, '.claude', 'skills'), 0o000);
  let r;
  try { r = w.start(); } finally { chmodSync(join(w.repo, '.claude', 'skills'), 0o755); }
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no skill snapshot, so no skill will load/);
  assert.ok(!existsSync(snapshotFile(w.assignment)));
});

test("a current launch loads no skill without its own client's snapshot; one launched before the hook existed is judged as before", async (t) => {
  const w = world(t), file = snapshotFile(w.assignment);
  w.project('foo');
  w.launch();
  const client = w.client();
  assert.match(refused(await client.decide('foo'), 'skill-unresolved'), /took no snapshot/);
  w.allowed('foo', { launch: false });
  // One another client took, as an earlier run of a resumed session would have, says nothing about what this one loaded.
  w.start();
  refused(await client.decide('foo'), 'skill-unresolved');
  rmSync(file);
  assert.equal((await client.start()).status, 0);
  assert.equal(await client.decide('foo'), null);
  // Its own start again keeps the record it has.
  const before = readFileSync(file, 'utf8');
  w.project('bar');
  await client.start('resume');
  assert.equal(readFileSync(file, 'utf8'), before);
});

test("a name whose files are not the ones the session started with is denied, though every file left would pass", async (t) => {
  const moves = {
    "the operator's skills folder removed": [(v) => { v.user('foo', skill('context: fork')); v.project('foo'); }, (v) => rmSync(join(v.config, 'skills'), { recursive: true })],
    "the operator's skills folder swapped": [(v) => { v.user('foo', skill('context: fork')); v.project('foo'); put(join(v.base, 'clean', 'foo', 'SKILL.md'), skill()); },
      (v) => { renameSync(join(v.config, 'skills'), join(v.base, 'was')); renameSync(join(v.base, 'clean'), join(v.config, 'skills')); }],
    "the project's .claude folder swapped": [(v) => { v.project('foo', skill('context: fork')); put(join(v.base, 'spare', '.claude', 'skills', 'foo', 'SKILL.md'), skill()); },
      (v) => { renameSync(join(v.repo, '.claude'), join(v.base, 'old')); renameSync(join(v.base, 'spare', '.claude'), join(v.repo, '.claude')); }],
    "a linked skill's parent swapped": [(v) => {
      put(join(v.repo, '.agents', 'skills', 'foo', 'SKILL.md'), skill('context: fork'));
      put(join(v.base, 'spare', 'skills', 'foo', 'SKILL.md'), skill());
      mkdirSync(join(v.repo, '.claude', 'skills'), { recursive: true });
      symlinkSync('../../.agents/skills/foo', join(v.repo, '.claude', 'skills', 'foo'));
    }, (v) => { renameSync(join(v.repo, '.agents'), join(v.base, 'old')); renameSync(join(v.base, 'spare'), join(v.repo, '.agents')); }],
    "the operator's legacy command removed": [(v) => { put(join(v.config, 'commands', 'foo.md'), skill('context: fork')); v.project('foo'); }, (v) => rmSync(join(v.config, 'commands'), { recursive: true })],
    // Each below changes which folders count, so the forking file is still there but no longer looked at.
    'a new .git between the session and the git root': [(v) => { v.project('foo', skill('context: fork')); put(join(v.repo, 'sub', '.claude', 'commands', 'foo.md'), skill()); },
      (v) => mkdirSync(join(v.repo, 'sub', '.git')), 'sub'],
    "a linked worktree gaining its own skills folder": [(v) => {
      mkdirSync(join(v.repo, '.git', 'worktrees', 'wt'), { recursive: true });
      put(join(v.repo, '.git', 'worktrees', 'wt', 'commondir'), '../..\n');
      put(join(v.base, 'wt', '.git'), `gitdir: ${join(v.repo, '.git', 'worktrees', 'wt')}\n`);
      v.project('foo', skill('context: fork'));
      put(join(v.config, 'commands', 'foo.md'), skill());
    }, (v) => mkdirSync(join(v.base, 'wt', '.claude', 'skills'), { recursive: true }), '../wt'],
  };
  for (const [how, [before, after, from = '']] of Object.entries(moves)) {
    const v = world(t);
    before(v);
    v.launch();
    const client = v.client({ cwd: join(v.repo, from) });
    assert.equal((await client.start()).status, 0, how);
    after(v);
    assert.match(refused(await client.decide('foo'), 'skill-changed'), /when the session started/, how);
  }
});

// ── what stays denied ──

test('a revoked or missing assignment denies a skill that would pass, and Workflow and SendMessage stay denied', (t) => {
  const w = world(t);
  w.project('foo');
  w.launch({ ...ASSIGNED, status: 'revoked' });
  assert.match(w.call('foo', { launch: false }).permissionDecisionReason, /assignment revoked/);
  rmSync(w.assignment);
  assert.match(w.call('foo', { launch: false }).permissionDecisionReason, /assignment missing/);
  for (const [tool, input] of [['Workflow', { script: 'x' }], ['SendMessage', { to: 'a', message: 'b' }]]) {
    assert.match(w.call(input, { tool }).permissionDecisionReason, /not a qualified delegation route/);
  }
});

test('an agent a skill asks for still meets the Agent rules', (t) => {
  const w = world(t);
  w.project('foo', skill('', 'Launch an Agent with subagent_type fork, then one with model sonnet.'));
  w.allowed('foo');
  assert.equal(w.call({ subagent_type: 'fork', prompt: 'x' }, { tool: 'Agent' }).permissionDecision, 'deny');
  assert.equal(w.call({ subagent_type: 'probe', model: 'sonnet', prompt: 'x' }, { tool: 'Agent' }).updatedInput.model, 'opus');
});
