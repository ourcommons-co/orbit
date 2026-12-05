// The seedling's read-only GitHub door (ops/github_read_mcp.mjs, EN-MW2WV8AY6IYA). The door runs as a child process
// on a scratch repository with a temporary HOME, as an agent starts it, against a fake gh on PATH that holds a login
// in that HOME, logs every argv and answers with more than the door may return.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CREDENTIAL_FILES, CREDENTIAL_VARS, GITHUB_READ, brainstormServers, claudeArgs, claudeSettings, codexArgs, codexDisableServers, codexFilesystem, launch, unexpectedServers } from '../ops/brainstorm.mjs';
import { GH_TOKEN_VARS, createHandler, ghRead, githubRepo, scrub } from '../ops/github_read_mcp.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const OPS = join(dirname(fileURLToPath(import.meta.url)), '..', 'ops');
const DOOR = join(OPS, 'github_read_mcp.mjs');
const TOKEN = `gho_${'x1'.repeat(18)}`;
const PR_BODY = 'Fixes the thing.';

// Answers with fields the door must drop (author, token), and reads the login from HOME as the real gh does.
const FAKE_GH = `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path');
const argv = process.argv.slice(2);
const hosts = fs.readFileSync(path.join(process.env.HOME, '.config', 'gh', 'hosts.yml'), 'utf8');
const token = hosts.match(/oauth_token: (\\S+)/)[1];
const passed = Object.fromEntries(['GH_DEBUG', 'DEBUG', 'GH_REPO', 'GH_HOST', 'GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN', 'CLICOLOR_FORCE', 'GH_FORCE_TTY'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
fs.appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify({ argv, passed }) + '\\n');
const mode = process.env.FAKE_GH_MODE;
// gh 2.106.1 colours --json output when CLICOLOR_FORCE or GH_FORCE_TTY is set, NO_COLOR or not.
const forced = ['CLICOLOR_FORCE', 'GH_FORCE_TTY'].some((k) => process.env[k] && process.env[k] !== '0');
const log = console.log;
console.log = (text) => log(forced ? '\x1b[1;37m' + text + '\x1b[m' : text);
if (mode === 'hang') setInterval(() => {}, 1000);
else if (mode === 'fail') { console.error('HTTP 404: Not Found, as ' + token); console.error('a second line'); process.exit(1); }
else if (mode === 'garbage') console.log('<html>a login page</html>');
else if (mode === 'wrong-shape') console.log(argv[0] === 'pr' && argv[1] === 'view' ? '[]' : '{}');
else if (argv[0] === 'pr' && argv[1] === 'view') console.log(JSON.stringify({
  number: Number(argv[2]), title: 'A title', state: 'OPEN', body: mode === 'leak' ? 'pasted ' + token + ' here' : ${JSON.stringify(PR_BODY)}, url: 'https://github.com/acme/widgets/pull/' + argv[2],
  author: { login: 'someone' }, token,
  statusCheckRollup: [
    { __typename: 'CheckRun', name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'SUCCESS', detailsUrl: 'https://ci/1', startedAt: 'x', token },
    { __typename: 'StatusContext', context: 'legacy', state: 'PENDING', targetUrl: 'https://ci/2' },
  ],
}));
else if (argv[0] === 'pr' && argv[1] === 'list') console.log(JSON.stringify([{ number: 7, title: 'Open one', state: 'OPEN', isDraft: false, headRefName: 'feat/x', url: 'https://github.com/acme/widgets/pull/7', token }]));
else if (argv[0] === 'run' && argv[1] === 'list') console.log(JSON.stringify([{ databaseId: 9, workflowName: 'test', displayTitle: 'A run', status: 'completed', conclusion: 'success', event: 'push', headBranch: 'main', headSha: 'abc', createdAt: '2026-11-05T00:00:00Z', url: 'https://github.com/acme/widgets/actions/runs/9', token }]));
else { console.error('the fake gh has no such command'); process.exit(3); }
`;

function world(t, origin = 'git@github.com:acme/widgets.git', { hosts = ['github.com'] } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'gh-door-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), bin = join(base, 'bin'), main = join(base, 'main'), log = join(base, 'gh.log');
  for (const d of [join(home, '.config', 'gh'), bin, main]) mkdirSync(d, { recursive: true });
  writeFileSync(join(home, '.config', 'gh', 'hosts.yml'), hosts.map((h) => `${h}:\n    oauth_token: ${TOKEN}\n    user: someone\n`).join(''));
  writeFileSync(join(bin, 'gh'), FAKE_GH);
  chmodSync(join(bin, 'gh'), 0o755);
  spawnExited('git', ['init', '-q', main]); hermeticGit(main);
  if (origin) spawnExited('git', ['-C', main, 'remote', 'add', 'origin', origin]);
  const env = { ...withoutOrbitEnv(), HOME: home, PATH: `${bin}:${process.env.PATH}`, FAKE_GH_LOG: log }; // path-allow: node and git run the door against the fake gh
  // gh's login is the fixture's hosts file alone: no token variable or relocated config from the machine running the test.
  for (const name of [...GH_TOKEN_VARS, 'GH_CONFIG_DIR', 'XDG_CONFIG_HOME', 'CLICOLOR_FORCE', 'GH_FORCE_TTY']) delete env[name];
  return { base, home, bin, main, log, env };
}

const INIT = { jsonrpc: '2.0', id: 'init', method: 'initialize', params: { protocolVersion: '2025-06-18' } };

/** The replies, by id, of one door process to messages sent after initialize. */
function door(w, messages, { env = {}, init = true } = {}) {
  const input = [...(init ? [INIT] : []), ...messages].map((m) => (typeof m === 'string' ? m : JSON.stringify(m))).join('\n') + '\n';
  const r = spawnExited(process.execPath, [DOOR, '--main', w.main], { input, env: { ...w.env, ...env }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

/** One tools/call: the reply's result ({ text, isError }), or its JSON-RPC error. */
function call(w, name, args, options) {
  const reply = door(w, [{ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }], options).find((m) => m.id === 1);
  return reply.error ? { error: reply.error } : { text: reply.result.content[0].text, isError: reply.result.isError };
}
const ghCalls = (w) => (existsSync(w.log) ? readFileSync(w.log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []); // safety-allow: door() is spawnSync, so the fake gh it waited for has exited

test('AC1: pull_request returns the title, state, body and checks of the project\'s own repository, through one gh view', (t) => {
  const w = world(t);
  const r = call(w, 'pull_request', { number: 12 });
  assert.equal(r.isError, false, r.text);
  assert.deepEqual(JSON.parse(r.text), {
    number: 12, title: 'A title', state: 'OPEN', body: PR_BODY, url: 'https://github.com/acme/widgets/pull/12',
    checks: [
      { name: 'ci-ok', workflow: 'test', status: 'COMPLETED', conclusion: 'SUCCESS', url: 'https://ci/1' },
      { name: 'legacy', status: 'PENDING', url: 'https://ci/2' },
    ],
  });
  assert.deepEqual(ghCalls(w).map((c) => c.argv), [['pr', 'view', '12', '--json', 'number,title,state,body,url,statusCheckRollup', '--repo', 'github.com/acme/widgets']]);
});

test('AC1: open_pull_requests lists only open ones of the project\'s own repository, bounded', (t) => {
  const w = world(t);
  const r = call(w, 'open_pull_requests', {});
  assert.equal(r.isError, false, r.text);
  assert.deepEqual(JSON.parse(r.text), [{ number: 7, title: 'Open one', state: 'OPEN', isDraft: false, headRefName: 'feat/x', url: 'https://github.com/acme/widgets/pull/7' }]);
  assert.deepEqual(ghCalls(w).map((c) => c.argv), [['pr', 'list', '--state', 'open', '--limit', '20', '--json', 'number,title,state,isDraft,headRefName,url', '--repo', 'github.com/acme/widgets']]);
  assert.equal(call(w, 'open_pull_requests', { limit: 100 }).isError, false, 'the bound itself is allowed');
});

test('AC1: workflow_runs lists a workflow\'s recent runs by file name or name', (t) => {
  const w = world(t);
  const r = call(w, 'workflow_runs', { workflow: 'test.yml', limit: 3 });
  assert.equal(r.isError, false, r.text);
  assert.deepEqual(JSON.parse(r.text), [{ databaseId: 9, workflowName: 'test', displayTitle: 'A run', status: 'completed', conclusion: 'success', event: 'push', headBranch: 'main', headSha: 'abc', createdAt: '2026-11-05T00:00:00Z', url: 'https://github.com/acme/widgets/actions/runs/9' }]);
  assert.equal(call(w, 'workflow_runs', { workflow: 'design-map PR record' }).isError, false, 'a name with spaces is one argument');
  assert.deepEqual(ghCalls(w).map((c) => c.argv.slice(0, 6)), [
    ['run', 'list', '--workflow', 'test.yml', '--limit', '3'],
    ['run', 'list', '--workflow', 'design-map PR record', '--limit', '20'],
  ]);
});

test('AC1: the door lists exactly its three lookups, each with a closed schema that has no repository', (t) => {
  const w = world(t);
  const tools = door(w, [{ jsonrpc: '2.0', id: 1, method: 'tools/list' }]).find((m) => m.id === 1).result.tools;
  assert.deepEqual(tools.map((tool) => tool.name), ['pull_request', 'open_pull_requests', 'workflow_runs']);
  for (const tool of tools) {
    assert.equal(tool.inputSchema.additionalProperties, false, `${tool.name} takes no other argument`);
    assert.equal(tool.annotations.readOnlyHint, true, tool.name);
    assert.ok(Object.keys(tool.inputSchema.properties).every((k) => ['number', 'limit', 'workflow'].includes(k)), `${tool.name}: ${Object.keys(tool.inputSchema.properties)}`);
  }
});

test('AC1: creating, merging, commenting and dispatching are not tools, and asking for one runs no gh', (t) => {
  const w = world(t);
  for (const name of ['create_pull_request', 'merge_pull_request', 'comment', 'dispatch_workflow', 'workflow_dispatch', 'gh', 'api', 'pr', 'run', '__proto__', 'constructor']) {
    const r = call(w, name, { number: 1, body: 'x', workflow: 'test.yml' });
    assert.equal(r.error?.code, -32602, `${name}: ${JSON.stringify(r)}`);
  }
  assert.deepEqual(ghCalls(w), []);
});

test('AC1: no argument can name another repository or add a verb or a flag, and each refusal runs no gh', (t) => {
  const w = world(t);
  const attempts = [
    ['pull_request', { number: 1, repo: 'other/repo' }],
    ['pull_request', { number: 1, '--repo': 'other/repo' }],
    ['pull_request', { number: 'https://github.com/other/repo/pull/1' }],
    ['pull_request', { number: '1' }],
    ['pull_request', { number: '1 --repo other/repo' }],
    ['pull_request', { number: '--web' }],
    ['pull_request', { number: -1 }],
    ['pull_request', { number: 0 }],
    ['pull_request', { number: 1.5 }],
    ['pull_request', { number: 1, comment: 'hello' }],
    ['pull_request', {}],
    ['pull_request', 'merge'],
    ['open_pull_requests', { limit: 101 }],
    ['open_pull_requests', { limit: '--repo=other/repo' }],
    ['open_pull_requests', { state: 'all' }],
    ['open_pull_requests', { repo: 'other/repo' }],
    ['workflow_runs', {}],
    ['workflow_runs', { workflow: '--repo=other/repo' }],
    ['workflow_runs', { workflow: '-R' }],
    ['workflow_runs', { workflow: 'test.yml --repo other/repo' }],
    ['workflow_runs', { workflow: '../../other/repo/actions/workflows/x.yml' }],
    ['workflow_runs', { workflow: 'other/repo' }],
    ['workflow_runs', { workflow: 'test.yml\n--repo' }],
    ['workflow_runs', { workflow: 'test.yml%2f' }],
    ['workflow_runs', { workflow: 'test.yml', ref: 'main' }],
    ['workflow_runs', { workflow: 'test.yml', repo: 'other/repo' }],
    ['workflow_runs', { workflow: 'test.yml', limit: 0 }],
  ];
  for (const [name, args] of attempts) {
    const r = call(w, name, args);
    assert.equal(r.isError, true, `${name} ${JSON.stringify(args)} must be refused: ${JSON.stringify(r)}`);
  }
  assert.deepEqual(ghCalls(w), [], 'no refused request reached gh');
});

test('AC1: every gh the door runs is a read on the project\'s repository, whatever the environment asks', (t) => {
  const w = world(t);
  const env = { GH_REPO: 'other/repo', GH_HOST: 'evil.example', GH_DEBUG: 'api', DEBUG: '1' };
  for (const [name, args] of [['pull_request', { number: 1 }], ['open_pull_requests', {}], ['workflow_runs', { workflow: 'test.yml' }]]) call(w, name, args, { env });
  const calls = ghCalls(w);
  assert.equal(calls.length, 3);
  for (const { argv, passed } of calls) {
    assert.ok(['pr view', 'pr list', 'run list'].includes(argv.slice(0, 2).join(' ')), argv.join(' '));
    assert.deepEqual(argv.slice(-2), ['--repo', 'github.com/acme/widgets']);
    assert.deepEqual(passed, {}, 'gh gets neither a repository nor debug traffic from the environment');
  }
});

test('AC1: the repository comes from origin: every remote form reads its host, owner and repository, anything else none', () => {
  for (const [url, repo] of [
    ['git@github.com:acme/widgets.git', 'github.com/acme/widgets'],
    ['https://github.com/acme/widgets.git', 'github.com/acme/widgets'],
    ['https://github.com/acme/widgets', 'github.com/acme/widgets'],
    ['ssh://git@github.com/acme/widgets.git', 'github.com/acme/widgets'],
    ['https://x-access-token:secret@github.com/acme/widgets.git\n', 'github.com/acme/widgets'],
    ['https://GitHub.com/acme/widgets.git', 'github.com/acme/widgets'],
    ['https://www.github.com/acme/widgets.git', 'github.com/acme/widgets'],
    ['git@ssh.github.com:acme/widgets.git', 'github.com/acme/widgets'],
    ['ssh://git@ssh.github.com:443/acme/widgets.git', 'github.com/acme/widgets'],
    ['git@ghe.example.com:acme/widgets.git', 'ghe.example.com/acme/widgets'],
    ['git@gitlab.com:acme/widgets.git', 'gitlab.com/acme/widgets'],
    ['/srv/git/widgets.git', null],
    ['file:///srv/git/widgets.git', null],
    ['https://github.com/acme', null],
    ['https://github.com/acme/widgets/extra', null],
    ['git@github.com:-acme/widgets.git', null],
    ['', null],
  ]) assert.equal(githubRepo(url), repo, url);
});

test('AC1: a project with no GitHub origin reads nothing, says so, and runs no gh', (t) => {
  for (const origin of [null, '/srv/git/widgets.git']) {
    const w = world(t, origin);
    const r = call(w, 'open_pull_requests', {});
    assert.equal(r.isError, true);
    assert.match(r.text, /no GitHub origin/);
    assert.deepEqual(ghCalls(w), []);
  }
});

// BF-MW3DJJNCI3M5: gh sends GH_ENTERPRISE_TOKEN to any host other than github.com, and `--repo owner/repo` reads gh's
// default host, which is not github.com when gh holds only another host's login.
test('AC1: door reads only a host gh is logged in to: a gitlab.com origin runs no gh', (t) => {
  for (const origin of ['git@gitlab.com:acme/widgets.git', 'https://gitlab.com/acme/widgets.git']) {
    const w = world(t, origin);
    const r = call(w, 'open_pull_requests', {}, { env: { GH_ENTERPRISE_TOKEN: 'enterprise-secret-value' } });
    assert.equal(r.isError, true, r.text);
    assert.match(r.text, /gh has no login for gitlab\.com/);
    assert.ok(!r.text.includes('enterprise-secret-value'));
    assert.deepEqual(ghCalls(w), [], `${origin}: the enterprise token never leaves for a host gh is not logged in to`);
  }
});

test('AC1: door reads only a host gh is logged in to: an SSH alias reads github.com/owner/repo', (t) => {
  for (const origin of ['git@ssh.github.com:acme/widgets.git', 'ssh://git@ssh.github.com:443/acme/widgets.git', 'https://www.github.com/acme/widgets']) {
    const w = world(t, origin);
    const r = call(w, 'open_pull_requests', {});
    assert.equal(r.isError, false, `${origin}: ${r.text}`);
    assert.deepEqual(ghCalls(w).map((c) => c.argv.slice(-2)), [['--repo', 'github.com/acme/widgets']], origin);
  }
});

test('AC1: door reads only a host gh is logged in to: a login to another host only gets no github.com lookup', (t) => {
  const w = world(t, 'git@github.com:acme/widgets.git', { hosts: ['ghe.example.com'] });
  const r = call(w, 'pull_request', { number: 1 });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /gh has no login for github\.com/);
  assert.deepEqual(ghCalls(w), [], 'the other host is never asked for the project\'s repository');
  assert.equal(call(w, 'pull_request', { number: 1 }, { env: { GH_ENTERPRISE_TOKEN: 'x' } }).isError, true, 'an enterprise token names no host');
  assert.deepEqual(ghCalls(w), []);
  // GH_TOKEN is gh's github.com login, kept in a variable rather than the hosts file.
  assert.equal(call(w, 'pull_request', { number: 1 }, { env: { GH_TOKEN: 'github-secret-value' } }).isError, false);
  assert.deepEqual(ghCalls(w).map((c) => c.argv.slice(-2)), [['--repo', 'github.com/acme/widgets']]);
});

test('AC1: door reads only a host gh is logged in to: an enterprise host reads with its own stored login, never a token variable', (t) => {
  const tokens = { GH_TOKEN: 'a', GITHUB_TOKEN: 'b', GH_ENTERPRISE_TOKEN: 'c', GITHUB_ENTERPRISE_TOKEN: 'd' };
  const ghe = world(t, 'git@ghe.example.com:acme/widgets.git', { hosts: ['github.com', 'ghe.example.com'] });
  assert.equal(call(ghe, 'open_pull_requests', {}, { env: tokens }).isError, false);
  assert.deepEqual(ghCalls(ghe).map((c) => [c.argv.slice(-2), c.passed]), [[['--repo', 'ghe.example.com/acme/widgets'], {}]]);
  const github = world(t);
  assert.equal(call(github, 'open_pull_requests', {}, { env: tokens }).isError, false);
  assert.deepEqual(ghCalls(github).map((c) => c.passed), [{ GH_TOKEN: 'a', GITHUB_TOKEN: 'b' }], 'github.com gets its own variables and no enterprise token');
});

test('AC2: door survives forced colour: CLICOLOR_FORCE and GH_FORCE_TTY leave its JSON readable', (t) => {
  const w = world(t);
  for (const env of [{ CLICOLOR_FORCE: '1' }, { GH_FORCE_TTY: '1' }, { CLICOLOR_FORCE: '1', GH_FORCE_TTY: '100%', NO_COLOR: '' }]) {
    const r = call(w, 'pull_request', { number: 3 }, { env });
    assert.equal(r.isError, false, `${JSON.stringify(env)}: ${r.text}`);
    assert.equal(JSON.parse(r.text).number, 3);
  }
  assert.ok(ghCalls(w).every((c) => !('CLICOLOR_FORCE' in c.passed) && !('GH_FORCE_TTY' in c.passed)), 'gh is given neither');
});

test('AC2: door paces repeated lookups: the same lookup within a minute runs gh once', (t) => {
  const w = world(t);
  const ask = (id, number) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'pull_request', arguments: { number } } });
  const replies = door(w, [ask(1, 5), ask(2, 5)]);
  const text = (id) => replies.find((m) => m.id === id).result.content[0].text;
  assert.equal(JSON.parse(text(1)).number, 5);
  assert.equal(text(2), text(1));
  assert.equal(ghCalls(w).length, 1, 'the second answer came from the door\'s cache');
});

test('AC2: door paces repeated lookups: an answer is kept a minute, a failure is not kept, and gh runs at most once every five seconds', async () => {
  let clock = 1_000_000;
  const reads = [], waits = [];
  let fail = false;
  const read = async (argv) => { reads.push({ argv, at: clock }); return fail ? { ok: false, why: 'HTTP 502' } : { ok: true, stdout: JSON.stringify([{ number: reads.length }]) }; };
  const handle = createHandler({ repo: 'github.com/acme/widgets', env: {}, read, hosts: () => new Set(['github.com']),
    now: () => clock, sleep: async (ms) => { waits.push(ms); clock += ms; } });
  await handle({ jsonrpc: '2.0', id: 0, method: 'initialize', params: {} });
  const list = async (limit) => (await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open_pull_requests', arguments: { limit } } })).result;
  const first = await list(5);
  clock += 1_000;
  assert.deepEqual(await list(5), first, 'within the minute: the kept answer');
  assert.equal(reads.length, 1);
  await list(6);
  assert.deepEqual(waits, [4_000], 'a different lookup a second later waits out the five seconds');
  assert.equal(reads[1].at - reads[0].at, 5_000);
  clock += 60_000;
  assert.notDeepEqual(await list(5), first, 'after a minute the answer is read again');
  assert.equal(reads.length, 3);
  fail = true;
  clock += 60_000;
  assert.equal((await list(7)).isError, true);
  assert.equal((await list(7)).isError, true);
  assert.equal(reads.length, 5, 'a failed lookup is asked again, paced, not kept');
  assert.deepEqual(waits, [4_000, 5_000]);
});

test('AC1: a failed lookup reports gh\'s first line and returns no data', (t) => {
  const w = world(t);
  const r = call(w, 'pull_request', { number: 404 }, { env: { FAKE_GH_MODE: 'fail' } });
  assert.equal(r.isError, true);
  assert.match(r.text, /The lookup failed: HTTP 404: Not Found/);
  assert.doesNotMatch(r.text, /second line/);
});

test('AC1: an answer that is not what the door reads is refused, not passed on', (t) => {
  const w = world(t);
  for (const [mode, name, args] of [['garbage', 'pull_request', { number: 1 }], ['wrong-shape', 'pull_request', { number: 1 }], ['wrong-shape', 'open_pull_requests', {}], ['wrong-shape', 'workflow_runs', { workflow: 'test.yml' }]]) {
    const r = call(w, name, args, { env: { FAKE_GH_MODE: mode } });
    assert.equal(r.isError, true, `${mode} ${name}: ${r.text}`);
    assert.match(r.text, /not the JSON this door reads/);
    assert.doesNotMatch(r.text, /login page/);
  }
});

test('AC1: a gh that is missing or does not answer is reported, not waited on', async (t) => {
  const w = world(t);
  const missing = await ghRead(['pr', 'list'], { env: { PATH: join(w.base, 'nowhere') } });
  assert.deepEqual(missing, { ok: false, why: 'gh is not installed on the host' });
  const hung = await ghRead(['pr', 'list'], { env: { ...w.env, FAKE_GH_MODE: 'hang' }, timeoutMs: 300 });
  assert.deepEqual(hung, { ok: false, why: 'gh did not answer in 300 ms' });
});

test('AC1: the door speaks only to an initialized client, and a notification or a broken frame runs nothing', (t) => {
  const w = world(t);
  const call1 = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open_pull_requests', arguments: {} } };
  assert.equal(door(w, [call1], { init: false }).find((m) => m.id === 1).error.code, -32000);
  const replies = door(w, [{ jsonrpc: '2.0', method: 'tools/call', params: { name: 'open_pull_requests', arguments: {} } }, 'not json', { jsonrpc: '2.0', id: 2, method: 'resources/list' }]);
  assert.equal(replies.find((m) => m.id === null).error.code, -32700);
  assert.equal(replies.find((m) => m.id === 2).error.code, -32601);
  assert.deepEqual(ghCalls(w), []);
});

test('AC1: a seedling of either agent gets the door, started by the agent outside the shell sandbox, on the project\'s main', () => {
  const place = { main: '/h/project', ideas: '/h/ideas', ops: '/h/orbit/ops', brief: 'B' };
  const door = { command: 'node', args: ['/h/orbit/ops/github_read_mcp.mjs', '--main', '/h/project'] };

  const a = claudeArgs({ ...place, topic: 'x', dir: '/h/wt/brainstorm', wt: '/h/wt' });
  assert.deepEqual(JSON.parse(a[a.indexOf('--mcp-config') + 1]).mcpServers[GITHUB_READ], { type: 'stdio', ...door });
  assert.ok(JSON.parse(a[a.indexOf('--settings') + 1]).permissions.allow.includes(`mcp__${GITHUB_READ}`), 'no prompt');

  const c = codexArgs({ ...place, names: [GITHUB_READ, 'stray'], configured: [] });
  assert.ok(c.includes(`mcp_servers.${GITHUB_READ}={command="node",args=["/h/orbit/ops/github_read_mcp.mjs","--main","/h/project"],default_tools_approval_mode="approve"}`), 'approved, since approvals are off');
  assert.ok(c.includes('mcp_servers.stray.enabled=false') && !c.includes(`mcp_servers.${GITHUB_READ}.enabled=false`), 'kept on while other names go off');
  assert.deepEqual(codexDisableServers({ names: [GITHUB_READ], keep: [GITHUB_READ] }), []);

  for (const agent of ['claude', 'codex']) {
    const { command } = launch({ agent, topic: 'x', dir: '/h/wt/brainstorm', wt: '/h/wt', sha: 'abc', yolo: false, env: { CODEX_HOME: '/h/none' }, date: '2026-11-05', ...place });
    for (const tool of ['pull_request', 'open_pull_requests', 'workflow_runs']) assert.ok(command.includes(`\`${tool}\``), `${agent}'s brief names ${tool}`);
    assert.match(command, /github_read/);
  }
});

test('AC1: Codex\'s inventory check holds the door to this main checkout: another repository\'s door refuses the launch', () => {
  const allowed = brainstormServers({ main: '/h/project', ops: '/h/orbit/ops' });
  const entry = (args, transport = { type: 'stdio', command: 'node', args }) => [{ name: GITHUB_READ, enabled: true, transport }];
  assert.deepEqual(unexpectedServers(entry(['/h/orbit/ops/github_read_mcp.mjs', '--main', '/h/project']), allowed), []);
  assert.deepEqual(unexpectedServers(entry(['/h/orbit/ops/github_read_mcp.mjs', '--main', '/h/other']), allowed), [GITHUB_READ]);
  assert.deepEqual(unexpectedServers(entry(['/elsewhere/github_read_mcp.mjs', '--main', '/h/project']), allowed), [GITHUB_READ]);
  assert.deepEqual(unexpectedServers(entry([], { type: 'streamable_http', url: 'https://example.com/mcp' }), allowed), [GITHUB_READ]);
});

test('AC2: gh\'s configuration stays denied to the shell, the Read tool and Codex, and its token variables are scrubbed', () => {
  assert.ok(CREDENTIAL_FILES.includes('~/.config/gh'), 'the list keeps the gh configuration folder');
  const settings = claudeSettings({ dir: '/h/wt/brainstorm', main: '/h/project', wt: '/h/wt', ideas: '/h/ideas', ops: '/h/orbit/ops' });
  assert.ok(settings.sandbox.filesystem.denyRead.includes('~/.config/gh'), 'the sandboxed shell');
  assert.ok(settings.permissions.deny.includes('Read(~/.config/gh)'), 'the Read tool');
  assert.ok(codexFilesystem({ ideas: '/h/ideas', home: '/h' }).includes('"/h/.config/gh"="deny"'), 'Codex\'s profile');
  for (const name of ['GH_TOKEN', 'GITHUB_TOKEN']) {
    assert.ok(CREDENTIAL_VARS.includes(name), name);
    assert.ok(settings.sandbox.credentials.envVars.some((v) => v.name === name && v.mode === 'deny'), `${name} is scrubbed from sandboxed commands`);
    assert.ok(GH_TOKEN_VARS.includes(name), name);
  }
  assert.ok(settings.permissions.allow.every((rule) => !/gh\b/.test(rule) || rule.startsWith('mcp__')), 'and no rule pre-approves gh from the shell');
  assert.deepEqual(settings.sandbox.excludedCommands, [], 'nor runs it outside the sandbox');
});

test('AC2: a lookup never returns the login: only the allow-listed fields, and gh\'s token shapes blanked', (t) => {
  const w = world(t);
  const lookups = [['pull_request', { number: 1 }], ['open_pull_requests', {}], ['workflow_runs', { workflow: 'test.yml' }]];
  for (const [name, args] of lookups) {
    const r = call(w, name, args);
    assert.equal(r.isError, false, r.text);
    assert.ok(!r.text.includes(TOKEN), `${name} carries gh's extra fields no further than the door`);
    assert.doesNotMatch(r.text, /"token"|"author"/);
  }
  const leak = call(w, 'pull_request', { number: 1 }, { env: { FAKE_GH_MODE: 'leak' } });
  assert.equal(JSON.parse(leak.text).body, 'pasted [redacted] here', 'a token in a body is blanked too');
  const failed = call(w, 'pull_request', { number: 1 }, { env: { FAKE_GH_MODE: 'fail' } });
  assert.ok(!failed.text.includes(TOKEN) && failed.text.includes('[redacted]'), failed.text);
});

test('AC2: a token given through the environment, of any shape, is blanked from what the door returns', (t) => {
  const w = world(t);
  assert.equal(scrub('value s3cret-value end', { GH_TOKEN: 's3cret-value' }), 'value [redacted] end');
  const r = call(w, 'pull_request', { number: 1 }, { env: { GH_TOKEN: PR_BODY } });
  assert.equal(JSON.parse(r.text).body, '[redacted]');
});

test('AC2: a credential in the origin URL is never echoed, whether origin parses or not', (t) => {
  const secret = 'origin-secret-value';
  const good = world(t, `https://x-access-token:${secret}@github.com/acme/widgets.git`);
  assert.ok(!JSON.stringify(call(good, 'open_pull_requests', {})).includes(secret));
  assert.deepEqual(ghCalls(good)[0].argv.slice(-2), ['--repo', 'github.com/acme/widgets']);
  const bad = world(t, `https://x-access-token:${secret}@github.com/not-a-repository`);
  const r = call(bad, 'open_pull_requests', {});
  assert.equal(r.isError, true);
  assert.ok(!r.text.includes(secret), r.text);
});

test('the door refuses to start without its main checkout', () => {
  const r = spawnExited(process.execPath, [DOOR], { input: '', encoding: 'utf8' });
  assert.equal(r.status, 64);
  assert.match(r.stderr, /usage: github_read_mcp\.mjs --main/);
});
