// chain/launch-agent.sh: the launcher's pull of the main checkout survives the ref-lock race (BF-MV3X4U6U59H7),
// and a plan's `engine.model_provider` reaches the Codex command line and the launch event (EN-MVHRENGU7JFE).
import { chainEnv } from './helpers/chain-project.mjs'; // first: clears a session's CHAIN_* before chain modules load
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { makeProject } from './helpers/project.mjs';
import { FIXTURE, providerLaunch, waitExit } from './helpers/provider-launch.mjs';
import { parsePlan } from '../chain/plan-check.mjs';
import { readLog, validateEvent } from '../chain/run.mjs';
import { VERSION_TIMEOUT_MS } from '../lib/harness-version.mjs';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = readFileSync(path.join(ROOT, 'chain', 'launch-agent.sh'), 'utf8');

const NO_SHELLCHECK = spawnExited('sh', ['-c', 'command -v shellcheck']).status === 0 ? false : 'shellcheck unavailable';

test('T-MX87Z69GDCJB: launcher and installer avoid pipefail grep early-exit races', { skip: NO_SHELLCHECK }, () => {
  const result = spawnExited('shellcheck', ['-S', 'warning', 'chain/launch-agent.sh', 'install.sh'], {
    cwd: ROOT, encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('T-MX87Z69GDCJB: installer login check rejects failed auth even with matching output', () => {
  const installer = readFileSync(path.join(ROOT, 'install.sh'), 'utf8');
  const condition = installer.match(/if (have claude && .*); then/)[1];
  for (const [output, status, expected] of [
    ['{"loggedIn": true}', 0, 0],
    ['{"loggedIn": false}', 0, 1],
    ['{"loggedIn": true}', 1, 1],
  ]) {
    const result = spawnExited('bash', ['-c', `set -o pipefail
have() { return 0; }
claude() { printf '%s\\n' '${output}'; return ${status}; }
if ${condition}; then exit 0; else exit 1; fi`], { encoding: 'utf8' });
    assert.equal(result.status, expected, result.stderr);
  }
});

test('BF-MV3X4U6U59H7: the launcher retries its fetch on a ref-lock race, three tries, and fails closed otherwise', () => {
  const fetch = script.indexOf('until out=$(git -C "$MAIN" fetch -q origin "$BASE" 2>&1); do');
  assert.ok(fetch > 0, 'the fetch is the loop condition, so its output is read on failure');
  const loop = script.slice(fetch, script.indexOf('done', fetch) + 4);
  assert.ok(loop.includes('[ "$attempt" -ge 3 ]'), 'three tries at most');
  assert.ok(loop.includes("grep -E 'cannot lock ref|unable to update local ref|\\.lock.: File exists'"), 'only the lock race is retried');
  assert.ok(loop.includes('printf \'%s\\n\' "$out" >&2; exit 1'), 'anything else, or the third failure, exits 1 with the error');
  assert.ok(loop.includes('attempt=$((attempt + 1)); sleep 1'), 'a second between tries');   // clock-allow: a claim about the launcher's source, not a pause
});

test('BF-MV4GO3T2EXRR: the launcher fast-forwards to the remote-tracking ref, never through git pull and FETCH_HEAD', () => {
  const fetch = script.indexOf('until out=$(git -C "$MAIN" fetch -q origin "$BASE" 2>&1); do');
  const merge = script.indexOf('git -C "$MAIN" merge -q --ff-only "origin/$BASE"');
  assert.ok(merge > fetch, 'the merge of origin/<base> follows the fetch');
  assert.ok(!/git -C "\$MAIN" pull\b/.test(script), 'no git pull in the launcher: another fetch between its two steps rewrites FETCH_HEAD');
});

const CODEX_ARGS = ['exec', '--json', '-s', 'danger-full-access', '-c', 'approval_policy="never"', '--model', 'gpt-6.1-sol'];

test('EN-MVHRENGU7JFE: a plan naming engine.model_provider launches Codex with -c model_provider="<id>" and logs the id', async t => {
  const f = providerLaunch(t, 'codex', 'complete', { engine: { provider: 'codex', model: 'gpt-6.1-sol', model_provider: 'openai' } });
  await waitExit(f.pid); await waitExit(f.argv.pid);
  assert.deepEqual(f.argv.args.slice(0, -1), [...CODEX_ARGS, '-c', 'model_provider="openai"', ...CODEX_CONTRACT]);
  assert.equal(f.argv.args.at(-1), readFileSync(path.join(f.dir, 'handover-1.md'), 'utf8'));
  const log = readLog(f.dir);
  const launch = log.find(e => e.event === 'agent-launched'), usage = log.find(e => e.event === 'agent-usage');
  assert.equal(launch.model_provider, 'openai'); assert.equal(launch.provider, 'codex'); assert.equal(launch.model, 'gpt-6.1-sol');
  assert.equal(usage.model_provider, 'openai'); assert.equal(usage.cost_usd, null, 'metered at the provider: unknown here, never priced');
  for (const e of [launch, usage]) assert.deepEqual(validateEvent(e), [], JSON.stringify(e));
  assert.equal(JSON.parse(readFileSync(path.join(f.dir, 'run.json'), 'utf8')).plan_snapshot.engine.model_provider, 'openai');
});

test('EN-MVHRENGU7JFE: without the field the Codex command line and events are as before, and the machine\'s model_provider is never read', async t => {
  const f = providerLaunch(t, 'codex', 'complete', { engine: { provider: 'codex', model: 'gpt-6.1-sol' } });
  await waitExit(f.pid); await waitExit(f.argv.pid);
  assert.deepEqual(f.argv.args.slice(0, -1), [...CODEX_ARGS, ...CODEX_CONTRACT]);
  const log = readLog(f.dir);
  for (const name of ['agent-launched', 'agent-usage']) assert.equal('model_provider' in log.find(e => e.event === name), false, name);
  const monitor = readFileSync(path.join(ROOT, 'chain', 'codex-agent.mjs'), 'utf8');
  assert.doesNotMatch(monitor, /config\.toml|CODEX_HOME/, 'the monitor passes the plan\'s id on; it reads no Codex config');
  assert.match(monitor, /model_provider="\$\{modelProvider\}"/);
});

test('EN-MVHRENGU7JFE: a dry launch of a plan naming engine.model_provider reaches agent-launched with the id on the event', t => {
  const root = makeProject(), runsDir = mkdtempSync(path.join(tmpdir(), 'chain-door-runs-'));
  t.after(() => { rmSync(root, { recursive: true, force: true }); rmSync(runsDir, { recursive: true, force: true }); });
  const file = path.join(root, FIXTURE), parsed = parsePlan(readFileSync(file, 'utf8'));
  parsed.frontMatter.engine = { provider: 'codex', model: 'gpt-6.1-sol', model_provider: 'openai' };
  writeFileSync(file, `---\n${stringify(parsed.frontMatter)}---\n${parsed.body}`);
  const env = chainEnv({ CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: runsDir });
  const init = spawnExited(process.execPath, [path.join(ROOT, 'chain', 'run.mjs'), 'init', FIXTURE, 'door-dry'], { cwd: root, env, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  writeFileSync(path.join(runsDir, 'door-dry', 'authorisation.md'), 'test grant\n');
  const preflight = spawnExited(process.execPath, [path.join(ROOT, 'chain', 'run.mjs'), 'preflight', 'door-dry', '1'], { cwd: root, env, encoding: 'utf8' });
  assert.equal(preflight.status, 0, preflight.stderr);
  assert.match(preflight.stdout, /^model_provider=openai$/m);
  const launched = spawnExited('bash', [path.join(ROOT, 'chain', 'launch-agent.sh'), 'door-dry', '1', '--dry-run'], { cwd: root, env, encoding: 'utf8', timeout: 60_000 });
  assert.equal(launched.status, 0, launched.stderr);
  const launch = readLog(path.join(runsDir, 'door-dry')).find(e => e.event === 'agent-launched');
  assert.equal(launch.model_provider, 'openai'); assert.equal(launch.dry_run, true);
  assert.deepEqual(validateEvent(launch), []);
});

test('EN-MVHRENGU7JFE: the launcher reads model_provider from preflight and passes it to the Codex monitor and the dry stub', () => {
  assert.match(script, /MODEL_PROVIDER=\$\(kv model_provider\)/);
  assert.match(script, /"\$EFFORT" "\$MODEL_PROVIDER"/, 'the Codex monitor takes it after the effort, before any study words');
  assert.match(script, /--launch "\$MODEL" "\$BUDGET" "\$AGENT_LOG" "\$MODEL_PROVIDER"/, 'the dry stub publishes it');
});

// Execute the launcher's real heredoc without launching an agent or fetching a repository.
function versionProbe(executable, prefix = '') {
  const body = script.split("<<'NODE'\n").find(part => part.includes("process.argv[2] === 'antigravity'"))?.split('\nNODE\n')[0];
  assert.ok(body, 'the CLI-version heredoc exists');
  return spawnExited(process.execPath, ['-', executable, path.join(ROOT, 'lib/harness-version.mjs')], {
    input: prefix + body, encoding: 'utf8', timeout: 20000,
  });
}

test('R1: launch-agent records a client whose first --version takes 7 s', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'launch-version-')), executable = path.join(dir, 'codex');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(executable, `#!${process.execPath}
// clock-allow: reproduce first-launch verification exceeding the former 2 s bound
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 7000);
console.log('codex-cli 0.171.0');
`, { mode: 0o755 });
  const result = versionProbe(executable);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, JSON.stringify('codex-cli 0.171.0'));
});

test('R2: launch-agent reports a version timeout and continues without a version record', () => {
  const result = versionProbe('codex', `require('node:child_process').spawnSync = (bin, args, options) => {
    if (options.timeout !== ${VERSION_TIMEOUT_MS}) throw new Error('wrong version bound');
    return { status: null, stdout: null, error: { code: 'ETIMEDOUT' } };
  };\n`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /codex --version did not answer within 15 s/);
});

// Run only the lint subtest in a fresh process so its dependency probe sees this PATH.
test('BF-MX9SL90HRYQ0: shellcheck absence skips lint and an installed shellcheck runs', t => {
  const bin = mkdtempSync(path.join(tmpdir(), 'launch-shellcheck-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  symlinkSync('/bin/sh', path.join(bin, 'sh'));
  const git = spawnExited('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  symlinkSync(git, path.join(bin, 'git'));
  const lint = () => spawnExited(process.execPath, ['--test', '--test-reporter=tap', '--test-name-pattern=^T-MX87Z69GDCJB: launcher and installer avoid', fileURLToPath(import.meta.url)], {
    cwd: ROOT, env: chainEnv({ PATH: bin, NODE_TEST_CONTEXT: undefined }), encoding: 'utf8',
  });
  const missing = lint();
  assert.equal(missing.status, 0, missing.stdout + missing.stderr);
  assert.match(missing.stdout, /# SKIP shellcheck unavailable/);
  const marker = path.join(bin, 'called');
  writeFileSync(path.join(bin, 'shellcheck'), `#!/bin/sh\nprintf '%s\\n' "$@" > '${marker}'\n`, { mode: 0o755 });
  const installed = lint();
  assert.equal(installed.status, 0, installed.stdout + installed.stderr);
  assert.match(installed.stdout, /^ok \d+ - T-MX87Z69GDCJB: launcher and installer avoid pipefail grep early-exit races\s*$/m);
  assert.match(readFileSync(marker, 'utf8'), /chain\/launch-agent\.sh/);
});
