#!/usr/bin/env node
// github_read_mcp.mjs: a seedling's read-only GitHub lookups (EN-MW2WV8AY6IYA), an MCP server with three tools.
// A seedling's shell and Read tool cannot read gh's login (brainstorm.mjs CREDENTIAL_FILES): that token can write to
// the repository, and the seedling has the open web. Claude and Codex start their MCP servers themselves, on the host
// side and outside the shell sandbox, as they do the read-only Supabase server and the Socrates review, so gh's login
// works here while the shell's wall stays where it is.
//
//   node github_read_mcp.mjs --main <main checkout>
//
// What it can reach is what this file can spell, not what gh can do. There is no passthrough: each tool builds one
// fixed `gh ... view|list` argv from arguments checked against a closed schema (a positive integer, a bounded count, a
// workflow name that cannot start a flag or hold a slash), so creating, merging, commenting and dispatching have no
// spelling, and a pull request URL, which would name its own repository, is not a number. The repository is the main
// checkout's origin, read on the host when the server starts (the sandbox denies writes to that .git) and never an
// argument. It is always passed with its host, and read only on a host gh holds a login for, with that host's own
// token (BF-MW3DJJNCI3M5): gh sends GH_ENTERPRISE_TOKEN to any host but github.com, and reads `owner/repo` on its
// default host. Output is an allow-list of fields per lookup, never gh's whole answer, with anything shaped like a
// GitHub token blanked, gh's error text included. The remote's URL is never echoed: it may carry a credential. An
// answer is kept a minute and gh runs at most once every five seconds, since every session on the account draws on
// one GitHub API pool. stdout is JSON-RPC only.
import { isMain } from '../lib/is-main.mjs';
import { execFile, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const VERSION = '2025-06-18', VERSIONS = ['2024-11-05', VERSION, '2025-11-25'], FRAME_LIMIT = 65536;
const GH_TIMEOUT_MS = 30_000, GH_OUTPUT_LIMIT = 4 * 1024 * 1024, DEFAULT_LIMIT = 20, MAX_LIMIT = 100;
// How long an answer is kept, and the least time between two gh runs: at most 720 lookups an hour from one session.
export const CACHE_MS = 60_000, MIN_INTERVAL_MS = 5_000;
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const result = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

// The variables gh takes a token from. The door may hold them; brainstorm.mjs scrubs them from the shell.
export const GH_TOKEN_VARS = ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN'];
// github.com's login when it lives in a variable. The enterprise pair names no host (gh sends it to every host but
// github.com), so it is never a login here and gh never gets it: an enterprise host reads with its own stored login.
export const GITHUB_TOKEN_VARS = ['GH_TOKEN', 'GITHUB_TOKEN'];
// Variables that would widen what gh prints (debug traffic), colour its JSON (CLICOLOR_FORCE and GH_FORCE_TTY, which
// gh 2.106.1 honours on a pipe, NO_COLOR or not) or say which repository it reads (only --repo does).
const GH_ENV_DROPPED = ['GH_DEBUG', 'DEBUG', 'GH_REPO', 'GH_HOST', 'CLICOLOR_FORCE', 'GH_FORCE_TTY'];
const GITHUB = 'github.com';
// github.com under the other names a remote gives it: SSH over port 443 (ssh.github.com) and the www. form.
const GITHUB_ALIASES = new Set([GITHUB, 'ssh.github.com', 'www.github.com']);
const TOKEN_SHAPE = /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/g;
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
const WORKFLOW = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,99}$/;

const PR_FIELDS = ['number', 'title', 'state', 'body', 'url'];
const OPEN_PR_FIELDS = ['number', 'title', 'state', 'isDraft', 'headRefName', 'url'];
const RUN_FIELDS = ['databaseId', 'workflowName', 'displayTitle', 'status', 'conclusion', 'event', 'headBranch', 'headSha', 'createdAt', 'url'];
const pick = (from, fields) => Object.fromEntries(fields.filter((f) => Object.hasOwn(from, f)).map((f) => [f, from[f]]));
const rows = (json, fields) => { if (!Array.isArray(json)) throw new Error('not a list'); return json.map((row) => pick(object(row) ? row : {}, fields)); };
// A check is a CheckRun (name, status, conclusion) or a commit status (context, state): one shape for both.
const check = (c) => ({ name: c.name ?? c.context, workflow: c.workflowName, status: c.status ?? c.state, conclusion: c.conclusion, url: c.detailsUrl ?? c.targetUrl });
const schema = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const LIMIT = { type: 'integer', minimum: 1, maximum: MAX_LIMIT, description: `How many, newest first (default ${DEFAULT_LIMIT}).` };
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const validNumber = (n) => Number.isSafeInteger(n) && n > 0;
const validLimit = (n) => n === undefined || (Number.isSafeInteger(n) && n >= 1 && n <= MAX_LIMIT);

// The door's whole surface: each lookup's tool, its check of the arguments, its one gh argv, and what it returns.
const LOOKUPS = [
  {
    tool: { name: 'pull_request', description: 'One pull request of this project\'s own repository: its title, state, body and checks. Reads only.',
      inputSchema: schema({ number: { type: 'integer', minimum: 1, description: 'The pull request\'s number.' } }, ['number']), annotations: READ_ONLY },
    keys: ['number'],
    refuse: ({ number }) => (validNumber(number) ? null : 'number must be a pull request\'s number, a positive integer: no URL, branch or other repository.'),
    argv: ({ number }) => ['pr', 'view', String(number), '--json', [...PR_FIELDS, 'statusCheckRollup'].join(',')],
    view: (json) => { if (!object(json)) throw new Error('not an object'); return { ...pick(json, PR_FIELDS), checks: (json.statusCheckRollup ?? []).map(check) }; },
  },
  {
    tool: { name: 'open_pull_requests', description: 'The open pull requests of this project\'s own repository. Reads only.',
      inputSchema: schema({ limit: LIMIT }), annotations: READ_ONLY },
    keys: ['limit'],
    refuse: ({ limit }) => (validLimit(limit) ? null : `limit must be an integer from 1 to ${MAX_LIMIT}.`),
    argv: ({ limit = DEFAULT_LIMIT }) => ['pr', 'list', '--state', 'open', '--limit', String(limit), '--json', OPEN_PR_FIELDS.join(',')],
    view: (json) => rows(json, OPEN_PR_FIELDS),
  },
  {
    tool: { name: 'workflow_runs', description: 'A workflow\'s recent runs in this project\'s own repository. Reads only.',
      inputSchema: schema({ workflow: { type: 'string', pattern: WORKFLOW.source, description: 'The workflow\'s file name (test.yml) or its name, as gh run list --workflow takes it.' }, limit: LIMIT }, ['workflow']), annotations: READ_ONLY },
    keys: ['workflow', 'limit'],
    refuse: ({ workflow, limit }) => {
      if (typeof workflow !== 'string' || !WORKFLOW.test(workflow)) return 'workflow must be a workflow\'s file name or name: letters, digits, spaces, dots, dashes and underscores, starting with a letter or digit.';
      return validLimit(limit) ? null : `limit must be an integer from 1 to ${MAX_LIMIT}.`;
    },
    argv: ({ workflow, limit = DEFAULT_LIMIT }) => ['run', 'list', '--workflow', workflow, '--limit', String(limit), '--json', RUN_FIELDS.join(',')],
    view: (json) => rows(json, RUN_FIELDS),
  },
];
export const TOOLS = LOOKUPS.map((l) => l.tool);

/**
 * gh's -R value for a remote's URL, always host/owner/repo with github.com's aliases read as github.com; null when it
 * names no owner and repository. Whether gh may read that host is loggedInHosts' question, asked at each lookup.
 */
export function githubRepo(url) {
  const text = String(url ?? '').trim();
  let host, path;
  if (text.includes('://')) {
    let u;
    try { u = new URL(text); } catch { return null; }
    if (!['https:', 'http:', 'ssh:', 'git:'].includes(u.protocol)) return null;
    host = u.hostname.toLowerCase();
    path = u.pathname;
  } else {
    const scp = /^(?:[^/@:]+@)?([^/:]+):(.+)$/.exec(text); // safety-allow: regular-expression match, no child process
    if (!scp) return null;
    host = scp[1].toLowerCase();
    path = scp[2];
  }
  const parts = path.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '').split('/');
  if (parts.length !== 2 || !parts.every((p) => NAME.test(p)) || !/^[a-z0-9][a-z0-9.-]*$/.test(host)) return null;
  return [GITHUB_ALIASES.has(host) ? GITHUB : host, ...parts].join('/');
}

/** gh's hosts file under this environment: GH_CONFIG_DIR, else XDG_CONFIG_HOME/gh, else ~/.config/gh. */
export function ghHostsFile(env = process.env) {
  const dir = env.GH_CONFIG_DIR || (env.XDG_CONFIG_HOME ? join(env.XDG_CONFIG_HOME, 'gh') : join(env.HOME || homedir(), '.config', 'gh'));
  return join(dir, 'hosts.yml');
}

/**
 * The hosts gh holds a login for: each top-level key of its hosts file (a keychain login is listed there too), and
 * github.com when GH_TOKEN or GITHUB_TOKEN is set. An unreadable file lists none.
 */
export function loggedInHosts(env = process.env) {
  const hosts = new Set();
  let text = '';
  try { text = readFileSync(ghHostsFile(env), 'utf8'); } catch { /* no login on file */ }
  for (const line of text.split('\n')) {
    const key = /^(["']?)([A-Za-z0-9][A-Za-z0-9.-]*)\1:\s*$/.exec(line); // safety-allow: regular-expression match, no child process
    if (key) hosts.add(key[2].toLowerCase());
  }
  if (GITHUB_TOKEN_VARS.some((name) => env[name])) hosts.add(GITHUB);
  return hosts;
}

/** env with only the token variables gh would send to host: github.com's own pair there, none anywhere else. */
export function hostEnv(env, host) {
  const out = { ...env };
  for (const name of GH_TOKEN_VARS) if (host !== GITHUB || !GITHUB_TOKEN_VARS.includes(name)) delete out[name];
  return out;
}

/** The main checkout's own repository, from its origin on the host; null when it has no GitHub-shaped origin. */
export function projectRepo(main, env = process.env) {
  const r = spawnSync('git', ['-C', main, 'remote', 'get-url', 'origin'], { encoding: 'utf8', env });
  return r.status === 0 ? githubRepo(r.stdout) : null;
}

/** text with anything shaped like a GitHub token, and the value of any token variable gh was given, blanked. */
export function scrub(text, env = process.env) {
  let out = String(text).replace(TOKEN_SHAPE, '[redacted]');
  for (const name of GH_TOKEN_VARS) if (env[name]) out = out.replaceAll(env[name], '[redacted]');
  return out;
}

/** One gh read with this process's own login, as { ok, stdout } or { ok: false, why }; never throws. */
export function ghRead(argv, { env = process.env, cwd, timeoutMs = GH_TIMEOUT_MS } = {}) {
  const childEnv = { ...env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' };
  for (const name of GH_ENV_DROPPED) delete childEnv[name];
  return new Promise((done) => {
    execFile('gh', argv, { env: childEnv, cwd, encoding: 'utf8', timeout: timeoutMs, maxBuffer: GH_OUTPUT_LIMIT }, (e, stdout, stderr) => {
      if (!e) return done({ ok: true, stdout });
      if (e.code === 'ENOENT') return done({ ok: false, why: 'gh is not installed on the host' });
      if (e.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return done({ ok: false, why: `gh's answer exceeded ${GH_OUTPUT_LIMIT} bytes` });
      if (e.killed) return done({ ok: false, why: `gh did not answer in ${timeoutMs} ms` });
      done({ ok: false, why: String(stderr).trim().split('\n')[0].slice(0, 400) || `gh exited ${e.code}` });
    });
  });
}

export function createHandler({ repo, cwd, env = process.env, read = ghRead, hosts = loggedInHosts, now = Date.now, sleep = delay, cacheMs = CACHE_MS, intervalMs = MIN_INTERVAL_MS }) {
  let initialized = false, lastRun = -Infinity;
  const kept = new Map(); // gh argv → { at, answer }: answers the door returned as data, each for cacheMs
  /** One gh read, at least intervalMs after the last one. */
  const paced = async (argv, host) => {
    const wait = lastRun + intervalMs - now();
    if (wait > 0) await sleep(wait);
    lastRun = now();
    return read(argv, { env: hostEnv(env, host), cwd });
  };
  const call = async (lookup, args = {}) => {
    const keys = object(args) ? Object.keys(args) : null;
    const extra = keys ? keys.filter((k) => !lookup.keys.includes(k)) : ['(not an arguments object)'];
    if (extra.length) return result(`${lookup.tool.name} takes only ${lookup.keys.join(', ')}: no repository, command or other argument (got ${extra.map((k) => k.slice(0, 40)).join(', ')}).`, true);
    const refused = lookup.refuse(args);
    if (refused) return result(refused, true);
    if (!repo) return result('This project\'s main checkout has no GitHub origin, so this door reads nothing.', true);
    const host = repo.split('/')[0];
    if (!hosts(env).has(host)) return result(`gh has no login for ${host}, the host of this project's origin, so this door reads nothing there: it reads only a host gh is logged in to.`, true);
    const argv = [...lookup.argv(args), '--repo', repo], key = JSON.stringify(argv);
    for (const [k, v] of kept) if (now() - v.at >= cacheMs) kept.delete(k);
    if (kept.has(key)) return kept.get(key).answer;
    const r = await paced(argv, host);
    if (!r.ok) return result(scrub(`The lookup failed: ${r.why}`, env), true);
    let answer;
    try { answer = result(scrub(JSON.stringify(lookup.view(JSON.parse(r.stdout)), null, 2), env)); }
    catch { return result(`gh's answer to ${lookup.tool.name} was not the JSON this door reads, so it returns nothing.`, true); }
    kept.set(key, { at: now(), answer });
    return answer;
  };
  return async (message) => {
    const validId = typeof message?.id === 'string' || Number.isSafeInteger(message?.id);
    const id = validId ? message.id : null;
    if (!object(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string' ||
      (Object.hasOwn(message, 'id') && !validId) || (message.params !== undefined && !object(message.params))) return rpcError(id, -32600, 'Invalid Request');
    if (!Object.hasOwn(message, 'id')) return null;   // a notification never runs a tool
    const { method, params = {} } = message;
    if (method === 'initialize') {
      initialized = true;
      return { jsonrpc: '2.0', id, result: { protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSION,
        capabilities: { tools: {} }, serverInfo: { name: 'orbit-github-read', version: '1.0.0' } } };
    }
    if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
    if (!initialized) return rpcError(id, -32000, 'Initialize first');
    if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
    if (method === 'tools/call') {
      const lookup = LOOKUPS.find((l) => l.tool.name === params.name);
      if (!lookup) return rpcError(id, -32602, `Unknown tool: this server has only ${TOOLS.map((t) => t.name).join(', ')}`);
      return { jsonrpc: '2.0', id, result: await call(lookup, params.arguments) };
    }
    return rpcError(id, -32601, 'Method not found');
  };
}

/** Newline-framed JSON-RPC on stdin and stdout, one message at a time, oversized lines refused. */
export async function serve(options, { input = process.stdin, output = process.stdout } = {}) {
  const handle = createHandler(options);
  const send = async (m) => { if (m && !output.write(`${JSON.stringify(m)}\n`)) await once(output, 'drain'); };
  let pending = '';
  const line = async (text) => {
    if (!text.trim()) return;
    if (Buffer.byteLength(text) > FRAME_LIMIT) return send(rpcError(null, -32600, `Request exceeds ${FRAME_LIMIT} bytes`));
    let m;
    try { m = JSON.parse(text); } catch { return send(rpcError(null, -32700, 'Parse error')); }
    return send(await handle(m));
  };
  for await (const chunk of input) {
    pending += chunk;
    let i;
    while ((i = pending.indexOf('\n')) !== -1) { const text = pending.slice(0, i); pending = pending.slice(i + 1); await line(text); }
  }
  await line(pending);
}

if (isMain(import.meta.url)) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--main');
  const main = i === -1 ? undefined : argv[i + 1];
  if (!main) {
    console.error('usage: github_read_mcp.mjs --main <main checkout>');
    process.exit(64);
  }
  process.stdin.setEncoding('utf8');
  await serve({ repo: projectRepo(main), cwd: main });
}
