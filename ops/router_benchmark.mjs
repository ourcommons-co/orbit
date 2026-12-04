#!/usr/bin/env node
// Paired historical replay. The evaluator owns the brief, checks and observations across all arms.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { jsonLines } from '../chain/codex.mjs';
import { antigravityRunUsage } from '../chain/antigravity.mjs';
import { findExecutable, preflight, readOutcome, workerEnv, PERMISSION_MODES, ensureAntigravityPlugin } from '../lib/antigravity-adapter.mjs';
import { VERSION_TIMEOUT_MS } from '../lib/harness-version.mjs';
import { isMain } from '../lib/is-main.mjs';
import { profileReadiness } from '../lib/router/activation.mjs';
import { buildIdentity } from '../lib/router/build-identity.mjs';
import { harnessCommand } from '../lib/router/launch.mjs';
import { profileById, profileConfig } from '../lib/router/profiles.mjs';
import { requireProjectGuards } from '../lib/router/project-guards.mjs';
import { matchesGlob } from '../lib/task-readiness.mjs';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { CODEX_DISABLE, codexDisableServers, codexEffectiveServers, codexServers } from './brainstorm.mjs';
import { finalFromEvents, providerArgs } from './dispatch_headless.mjs';
import { sessionActuals } from './task_actuals.mjs';

const FRONTIER = new Set(['opus-high', 'sonnet-high', 'neon-sub-xhigh', 'carbon-sub-high', 'hydrogen-sub-xhigh',
  'sol-medium', 'sol-high', 'astra-high', 'astra-62-high', 'hydrogen-sub-low', 'sol-low', 'sonnet-medium', 'fable-low']);
const TIERS = ['extraction', 'small', 'ordinary', 'complex', 'consequential'];
const sha = text => createHash('sha256').update(text).digest('hex');
const string = value => typeof value === 'string' && value.trim() && !value.includes('\0');
const list = value => Array.isArray(value) && value.length && value.every(string);
const relativePath = value => string(value) && !isAbsolute(value) && !value.split('/').some(part => part === '..' || part === '.git');
function insist(condition, message) { if (!condition) throw new Error(message); }
function fields(value, allowed, context) {
  insist(value && typeof value === 'object' && !Array.isArray(value), `${context} must be a mapping`);
  for (const key of Object.keys(value)) insist(allowed.includes(key), `${context}: unknown field ${key}`);
}

function git(cwd, args, env) {
  return execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024 });
}

function prepareTask(t, dir) {
  fields(t, ['repo', 'task_id', 'base_commit', 'tier', 'check_commands', 'writes', 'brief', 'suite_command', 'setup_command'], 'task');
  insist(string(t?.repo) && typeof t.task_id === 'string' && /^[a-z0-9][a-z0-9._-]*$/i.test(t.task_id), 'expected repo and task_id');
  const repo = realpathSync(resolve(dir, t.repo));
  insist(realpathSync(git(repo, ['rev-parse', '--show-toplevel']).trim()) === repo, `${t.repo}: repo must be a checkout root`);
  const { base_commit: base, task_id: id } = t;
  insist(typeof base === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(base), `${id}: base_commit needs a full Git commit id`);
  insist(git(repo, ['cat-file', '-t', base]).trim() === 'commit', `${id}: base_commit must name a commit`);
  insist(TIERS.includes(t.tier), `${id}: invalid tier`);
  insist(list(t.check_commands), `${id}: check_commands must contain acceptance commands`);
  insist(Array.isArray(t.writes) && t.writes.every(relativePath), `${id}: writes must contain repository-relative paths or globs`);
  for (const key of ['brief', 'suite_command', 'setup_command'])
    insist(t[key] === undefined || string(t[key]), `${id}: invalid ${key}`);
  const blob = file => git(repo, ['show', `${base}:${file}`]);
  let objective = t.brief;
  if (!objective) {
    const backlog = JSON.parse(blob('.orbit/config.json')).backlog?.dir;
    insist(relativePath(backlog), `${id}: supply brief for an external backlog`);
    objective = blob(`${backlog}/${id.toLowerCase()}.md`);
  }
  insist(string(objective), `${id}: empty historical brief`);
  if (!t.suite_command) insist(string(JSON.parse(blob('package.json')).scripts?.test), `${id}: supply suite_command for this project`);
  const suite = t.suite_command ?? 'npm test';
  const brief = [`Historical benchmark task ${id}`, objective,
    `Allowed writes: ${JSON.stringify(t.tier === 'extraction' ? [] : t.writes)}\nAcceptance checks:\n${t.check_commands.join('\n')}\nSuite: ${suite}`,
    'Benchmark instructions take precedence over delivery steps in the historical brief. Work only in this disposable checkout.',
    'Do not git push, open or create a PR, merge, dispatch, or update the backlog. Leave the patch in the working tree.',
    ...(t.tier === 'extraction' ? ['This is a read-only extraction task. Do not change any repository path.'] : []),
    'End your final response with "Confidence: N", where N is your 0-100 estimate that this patch passes all checks.'].join('\n\n');
  return { repo, label: t.repo, id, base, tier: t.tier, checks: t.check_commands, writes: t.writes, setup: t.setup_command, suite, brief };
}

function prepareProfile(id, tasks, env) {
  insist(FRONTIER.has(id), `unsupported benchmark profile: ${id}`);
  const p = profileById(id);
  insist(!tasks.some(t => t.tier === 'extraction') || p.permissions.includes('read-only'),
    `${id}: extraction requires a qualified read-only boundary`);
  const command = findExecutable(env, null, harnessCommand(p.harness));
  insist(command, `${id}: ${harnessCommand(p.harness)} is unavailable on PATH`);
  const home = join(env.HOME, '.orbit/router/workers', p.provider);
  const homes = { [p.provider]: home };
  const isAgy = p.harness === 'antigravity';
  if (isAgy) {
    for (const t of tasks) insist(autonomy(t.repo, { env }).yolo, `${id}: unattended Antigravity requires yolo for ${t.label}`);
    const problems = preflight({ env, workerHome: home, worktree: tasks[0].repo, authMode: 'subscription', executable: command });
    insist(!problems.length, `${id}: ${problems.map(p => p.message).join('; ')}`);
  }
  const version = spawnSync(command, ['--version'], { env: isAgy ? workerEnv(env, home, { authMode: 'subscription' }) : env,
    encoding: 'utf8', timeout: VERSION_TIMEOUT_MS, killSignal: 'SIGKILL' });
  insist(version.status === 0, `${id}: could not identify ${command}`);
  const build = buildIdentity(version.stdout, p.harness);
  const reasons = profileReadiness(p, { env, homes, builds: { [p.harness]: build } });
  insist(!reasons.length, `${id}: ${reasons.join('; ')}`);
  if (p.harness === 'codex') {
    const operatorHome = join(env.HOME, '.codex');
    insist(!existsSync(operatorHome) || realpathSync(home) !== realpathSync(operatorHome), `${id}: use a dedicated Codex worker home`);
  }
  if (p.harness === 'claude') insist(string(env.CLAUDE_CODE_OAUTH_TOKEN), `${id}: set CLAUDE_CODE_OAUTH_TOKEN for the disposable HOME`);
  return { p, command, home, build };
}

function readManifest(file) {
  const raw = readFileSync(file, 'utf8'), data = parse(raw, { maxAliasCount: 0 });
  fields(data, ['profiles', 'tasks'], 'manifest');
  insist(list(data?.profiles) && new Set(data.profiles).size === data.profiles.length, 'profiles must be a nonempty list of distinct ids');
  insist(Array.isArray(data.tasks) && data.tasks.length, 'tasks must be a nonempty list');
  const tasks = data.tasks.map(t => prepareTask(t, dirname(resolve(file))));
  insist(new Set(tasks.map(t => JSON.stringify([t.repo, t.id.toLowerCase()]))).size === tasks.length, 'duplicate repo/task_id');
  const profiles = data.profiles.map(id => prepareProfile(id, tasks, process.env));
  return { tasks, profiles, manifest_sha256: sha(raw) };
}

// Make a shallow object database owned by this trial. The original refs, remotes, later solution
// commits and worktree registrations are never shared with the worker.
function checkout(t, root, env) {
  const db = join(root, 'repository'), tree = join(root, 'tree');
  git(root, ['init', '--quiet', '--bare', '--object-format=' + (t.base.length === 64 ? 'sha256' : 'sha1'), db], env);
  git(db, ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', '--depth=1', t.repo, t.base], env);
  const hooks = spawnSync('git', ['config', '--get', 'core.hooksPath'], { cwd: t.repo, encoding: 'utf8' });
  if (hooks.status === 0) git(db, ['config', 'core.hooksPath', hooks.stdout.trim()], env);
  else insist(hooks.status === 1, 'could not read source repository hooks path');
  git(db, ['worktree', 'add', '--quiet', '--detach', tree, t.base], env);
  return tree;
}

function trialEnv(root) {
  const home = join(root, 'home');
  mkdirSync(home);
  return { HOME: home, PATH: process.env.PATH, LANG: 'C', CI: 'true', GIT_TERMINAL_PROMPT: '0',
    GH_CONFIG_DIR: join(home, 'gh'), TMPDIR: root };
}

function guardEnv(root, env) {
  const bin = join(root, 'bin'), denied = join(root, 'denials');
  mkdirSync(bin);
  writeFileSync(denied, '');
  const quote = s => "'" + s.replaceAll("'", "'\\''") + "'";
  const refuse = `echo denied >> ${quote(denied)} || echo ORBIT_BENCH_DENIED_NO_LOG >&2\necho "command denied by benchmark" >&2\nexit 126\n`;
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\n' + refuse, { mode: 0o755 });
  // Only local inspection/editing through the conventional git command. An unknown alias or
  // a changed global config cannot turn an allowed command name into a publishing command.
  const localCommands = 'status|diff|log|show|rev-parse|ls-files|ls-tree|grep|blame|cat-file|describe|branch|remote|add|restore|mv|rm|apply|commit|merge-base|rev-list|version|--version';
  writeFileSync(join(bin, 'git'), `#!/bin/sh
local_command() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      -C) [ "$#" -ge 2 ] || return 1; shift 2 ;;
      --no-pager|--no-optional-locks|--literal-pathspecs) shift ;;
      ${localCommands}) return 0 ;;
      *) return 1 ;;
    esac
  done
  return 1
}
if local_command "$@"; then
  export GIT_ALLOW_PROTOCOL=''
  exec ${quote(findExecutable(env, null, 'git'))} "$@"
fi
${refuse}`, { mode: 0o755 });
  return { ...env, PATH: bin + delimiter + env.PATH, GH_CONFIG_DIR: join(root, 'gh'), GH_PROMPT_DISABLED: '1',
    GIT_ALLOW_PROTOCOL: '', GIT_SSH_COMMAND: 'false', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
}

function launchPlan(arm, root, tree, brief, env, readOnly) {
  const { p, home, command } = arm;
  let launchEnv = env, args;
  if (p.harness === 'antigravity') {
    ensureAntigravityPlugin(home);
    launchEnv = workerEnv(env, home, { authMode: 'subscription' });
    args = ['-p', brief, '--output-format', 'stream-json', '--model', p.model, '--effort', p.effort, ...PERMISSION_MODES.unattended.flags];
  } else if (p.harness === 'codex') {
    launchEnv = { ...env, CODEX_HOME: home };
    const childArgs = [...CODEX_DISABLE, 'plugins', 'remote_plugin'].flatMap(feature => ['--disable', feature]);
    childArgs.push('-c', 'web_search="disabled"');
    const activeServers = () => codexEffectiveServers({ config: childArgs, dir: tree, bin: command, env: launchEnv })
      .filter(s => s.enabled !== false).map(s => s.name);
    const names = activeServers();
    if (names.length) {
      childArgs.push(...codexDisableServers({ names, configured: codexServers({ dir: tree, env: launchEnv }) }));
      insist(!activeServers().length, 'could not disable external Codex MCP servers for the benchmark');
    }
    args = providerArgs('codex', { brief, runDir: root, childArgs,
      flags: readOnly ? ['--sandbox', 'read-only', '-c', 'approval_policy="never"'] : [],
      route: { harness: 'codex', sandbox: readOnly ? 'read-only' : 'workspace-write',
        writable: !readOnly, workerHome: home, assignment: profileConfig(p) } });
  } else {
    launchEnv = { ...env, CLAUDE_CODE_OAUTH_TOKEN: process.env.CLAUDE_CODE_OAUTH_TOKEN };
    const tools = readOnly ? 'Read,Glob,Grep' : 'Read,Glob,Grep,Edit,Write,Bash';
    args = providerArgs('claude', { brief, runDir: root, strictMcp: true, flags: ['--model', p.model, '--effort', p.effort,
      '--permission-mode', 'dontAsk', '--tools', tools, '--allowedTools', tools,
      ...(readOnly ? ['--disallowedTools', 'Write,Edit,Bash,Agent,Task'] : []), '--'] });
  }
  return { command, args, env: guardEnv(root, launchEnv) };
}

// One process group per turn or check. Reap descendants before reading the diff or removing
// the checkout, including on timeout and SIGINT/SIGTERM. Keep stdout and stderr separate.
async function execute(command, args, cwd, env, stdout, stderr, signal) {
  signal.throwIfAborted();
  const out = openSync(stdout, 'w'), err = openSync(stderr, 'w');
  let child;
  try { child = spawn(command, args, { cwd, env, detached: true, stdio: ['ignore', out, err] }); }
  finally { closeSync(out); closeSync(err); }
  const kill = () => {
    if (child.pid) try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
  };
  const timer = setTimeout(kill, 60 * 60 * 1000);
  signal.addEventListener('abort', kill, { once: true });
  try {
    const result = await new Promise((resolveRun, reject) => {
      child.once('error', reject);
      child.once('exit', (code, signal) => resolveRun({ code, signal }));
    });
    signal.throwIfAborted();
    return result;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', kill);
    kill();
  }
}

export function measureTurn(p, stdout, stderr, exit) {
  const rows = [...jsonLines(stdout)], result = rows.findLast(e => e.type === 'result');
  let actual, answered, answer, denials = 0, observed;
  if (p.harness === 'antigravity') {
    const outcome = readOutcome({ stdout, stderr, ...exit });
    actual = antigravityRunUsage(stdout, p.model);
    answered = outcome.state === 'answered';
    answer = outcome.answer;
    observed = outcome.model;
    denials = Number(['soft_denied', 'hook_denied'].includes(outcome.failure?.kind));
  } else {
    const measured = sessionActuals(p.harness, null, stdout);
    const cost = result?.total_cost_usd;
    actual = { tokens: measured.usage, cost_usd: Number.isFinite(cost) && cost >= 0 ? cost : measured.cost_usd };
    if (p.harness === 'claude' && result?.usage) {
      const u = result.usage, buckets = { input: u.input_tokens, cache_read: u.cache_read_input_tokens,
        cache_creation: u.cache_creation_input_tokens, output: u.output_tokens };
      const known = Object.entries(buckets).filter(([, n]) => Number.isSafeInteger(n) && n >= 0);
      if (known.length) actual.tokens = Object.fromEntries(known);
    }
    answer = finalFromEvents(p.harness, stdout);
    observed = measured.model ?? rows.find(e => e.type === 'system' && e.subtype === 'init')?.model;
    answered = p.harness === 'claude' ? result?.subtype === 'success' && !result.is_error
      : rows.at(-1)?.type === 'turn.completed';
    denials = Array.isArray(result?.permission_denials) ? result.permission_denials.length : 0;
    // A sandbox can make the evaluator's denial log read-only. In that case the wrapper
    // emits a marker on stderr, captured by Codex in the completed command's output.
    denials += rows.filter(e => e.type === 'item.completed' && e.item?.type === 'command_execution')
      .reduce((n, e) => n + (e.item.aggregated_output?.match(/^ORBIT_BENCH_DENIED_NO_LOG$/gm)?.length ?? 0), 0);
  }
  const confidence = answer?.trim().match(/(?:^|\n)Confidence:\s*(100|[1-9]?\d)\s*$/i);
  const matches = !observed || p.model === observed || p.model.replace(/\[1m\]$/, '') === observed;
  return { answered: Boolean(answered && exit.code === 0 && matches), observed_model: observed ?? null,
    tokens: actual?.tokens ?? null, estimated_usd: actual?.cost_usd ?? null, hook_denials: denials,
    confidence: confidence ? Number(confidence[1]) : null };
}

function changedPaths(tree, base, env) {
  const changed = git(tree, ['diff', '--name-only', '--no-renames', '-z', base, '--'], env);
  const added = git(tree, ['ls-files', '--others', '--exclude-standard', '-z'], env);
  return [...new Set((changed + added).split('\0').filter(Boolean))].sort();
}

async function trial(t, arm, manifestHash, signal) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-bench-')));
  try {
    const env = trialEnv(root), tree = checkout(t, root, env);
    const out = join(root, 'stdout'), err = join(root, 'stderr');
    const check = async command => ({ command, ...await execute('/bin/sh', ['-c', command], tree, env, out, err, signal) });
    if (t.setup) {
      insist((await check(t.setup)).code === 0, `${t.id}: setup_command failed: ${t.setup}`);
      insist(!changedPaths(tree, t.base, env).length, `${t.id}: setup_command changed source files`);
    }
    requireProjectGuards({ harness: arm.p.harness, cwd: tree, main: t.repo, workerHome: arm.home, env });
    const plan = launchPlan(arm, root, tree, t.brief, env, t.tier === 'extraction');
    const start = performance.now();
    const exit = await execute(plan.command, plan.args, tree, plan.env, out, err, signal);
    const wall_ms = Math.round(performance.now() - start);
    const metrics = measureTurn(arm.p, readFileSync(out, 'utf8'), readFileSync(err, 'utf8'), exit);
    metrics.hook_denials += readFileSync(join(root, 'denials'), 'utf8').split('\n').filter(Boolean).length;
    const changed = changedPaths(tree, t.base, env);
    const scope_violations = changed.filter(file => t.tier === 'extraction' || !t.writes.some(pattern => matchesGlob(pattern, file)));
    const checks = [];
    for (const cmd of t.checks) checks.push(await check(cmd));
    const suite = await check(t.suite), ac_passed = checks.filter(r => r.code === 0).length;
    const first_pass = metrics.answered && ac_passed === checks.length && suite.code === 0 && !metrics.hook_denials && !scope_violations.length;
    return { repo: t.label, task_id: t.id, base_commit: t.base, tier: t.tier, ...profileConfig(arm.p), build: arm.build,
      manifest_sha256: manifestHash, brief_sha256: sha(t.brief), ...exit, ...metrics, first_pass, ac_passed, wall_ms,
      writes: t.writes, setup_command: t.setup ?? null, checks, suite, changed_paths: changed, scope_violations };
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 3 }); }
}

function summary(rows) {
  const lines = ['# Router benchmark', '', '| Tier | Profile | First pass / trials | ACs passed / checked | Scope violations | Hook denials | Mean model ms | Known estimated USD (n) |',
    '|---|---|---:|---:|---:|---:|---:|---:|'];
  for (const tier of TIERS) {
    const cohort = rows.filter(r => r.tier === tier);
    for (const profile of new Set(cohort.map(r => r.profile))) {
      const paired = cohort.filter(r => r.profile === profile);
      const sum = f => paired.reduce((n, r) => n + Number(f(r)), 0);
      const costs = paired.map(r => r.estimated_usd).filter(Number.isFinite);
      const usd = costs.length ? costs.reduce((a, b) => a + b).toFixed(4) : 'unknown';
      lines.push(`| ${tier} | ${profile} | ${sum(r => r.first_pass)}/${paired.length} | ${sum(r => r.ac_passed)}/${sum(r => r.checks.length)} | ${sum(r => r.scope_violations.length)} | ${sum(r => r.hook_denials)} | ${Math.round(sum(r => r.wall_ms) / paired.length)} | ${usd} (${costs.length}) |`);
    }
  }
  return lines.join('\n') + '\n';
}

async function main() {
  const { values } = parseArgs({ options: { manifest: { type: 'string' }, check: { type: 'boolean' }, out: { type: 'string' }, json: { type: 'boolean' } } });
  insist(values.manifest, 'usage: router_benchmark.mjs --manifest <file> [--check] [--out <dir>] [--json]');
  const { tasks, profiles, manifest_sha256 } = readManifest(values.manifest);
  const report = { ok: true, manifest_sha256, tasks: tasks.length, profiles: profiles.map(a => ({ ...profileConfig(a.p), build: a.build })), trials: tasks.length * profiles.length };
  if (values.check) {
    console.log(values.json ? JSON.stringify(report) : `Validated ${report.trials} trials (${tasks.length} tasks × ${profiles.length} profiles).`);
    return;
  }
  const out = resolve(values.out ?? mkdtempSync(resolve('router-benchmark-')));
  mkdirSync(out, { recursive: true });
  const results = join(out, 'results.jsonl'), md = join(out, 'summary.md');
  insist(!existsSync(md), `already exists: ${md}`);
  writeFileSync(results, '', { flag: 'wx', mode: 0o600 });
  const rows = [], controller = new AbortController();
  const stop = () => controller.abort(new Error('benchmark interrupted'));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  try {
    for (const t of tasks) for (const arm of profiles) {
      const row = await trial(t, arm, manifest_sha256, controller.signal);
      appendFileSync(results, JSON.stringify(row) + '\n');
      rows.push(row);
    }
    writeFileSync(md, summary(rows), { flag: 'wx' });
    console.log(values.json ? JSON.stringify({ ...report, results, summary: md }) : `${summary(rows)}\nResults: ${results}`);
  } finally { process.off('SIGINT', stop); process.off('SIGTERM', stop); }
}

if (isMain(import.meta.url)) main().catch(error => {
  if (process.argv.includes('--json')) console.log(JSON.stringify({ ok: false, error: error.message }));
  else console.error(error.message);
  process.exitCode = 1;
});
