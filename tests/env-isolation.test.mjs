// R1 of docs/research/test-reliability.md: a child's environment is built, never inherited. This file is the static
// rule the report asks for (F1): every source under tests/ builds a child's environment through
// tests/helpers/hermetic-env.mjs (hermeticEnv(extra), an allow-list copy of this process with the test's own
// values on top), never by spreading or copying process.env. It reads one line at a time and refuses:
//
//   `{ ...process.env, X }`, `env: process.env`, `env = process.env` (a default parameter, whatever the name ends in), a copy through
//   Object.entries, Object.values, Object.assign or structuredClone, `hermeticEnv(process.env)`, and the Python
//   forms (`{**os.environ}`, `os.environ.copy()`, `dict(os.environ)`, `env=os.environ`).
//
// A line that must keep its copy (a child's own script inspecting the environment it was given, a wrapper forwarding
// its environment to the real command, a snapshot of this process's environment restored after the test) carries
// `env-allow: <reason>` after `//` or `#`, on the same line or the line above. Object.keys(process.env) is a read of
// names, not a copy, and a single `process.env.NAME` read is how a test passes one named value on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIT_EXCEPTION, BLOCKED, KEEP, hermeticEnv, isBlocked } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const HELPER = 'tests/helpers/hermetic-env.mjs';
const SELF = 'tests/env-isolation.test.mjs';
const SOURCE = /\.(?:mjs|cjs|js|py)$/;
const ALLOW = /(?:\/\/|#)\s*env-allow:\s*\S.+/;
const COMMENT = /^\s*(?:\/\/|#|\*)/;

/** Why a line hands this process's environment to a child, or null when it does not. */
export function inheritedEnvLine(line) {
  if (COMMENT.test(line)) return null;
  if (/\.\.\.\s*process\.env\b/.test(line)) return 'spreads process.env';
  if (/\b\w*[eE]nv\s*[:=]\s*process\.env\b/.test(line)) return 'passes process.env whole';
  if (/\bhermeticEnv\s*\(\s*process\.env\b/.test(line)) return 'passes process.env to hermeticEnv';
  if (/\bObject\.(?:entries|values)\s*\(\s*process\.env\s*\)/.test(line)) return 'copies process.env through Object.entries';
  if (/\bObject\.assign\s*\((?!\s*process\.env\b)[^)]*\bprocess\.env\b/.test(line)) return 'copies process.env through Object.assign';
  if (/\bstructuredClone\s*\(\s*process\.env\s*\)/.test(line)) return 'clones process.env';
  if (/\*\*\s*os\.environ\b|\bos\.environ\.copy\s*\(|\bdict\s*\(\s*os\.environ\s*\)|\benv\s*=\s*os\.environ\b/.test(line)) return 'copies os.environ';
  return null;
}

/** Every refused line of one source, as `file:line: why`; an env-allow with a reason on the line or the line above exempts it. */
export function inheritedEnvHits(file, source) {
  const lines = source.split('\n');
  return lines.flatMap((line, i) => {
    const why = inheritedEnvLine(line);
    if (!why || ALLOW.test(line) || (i > 0 && ALLOW.test(lines[i - 1]))) return [];
    return [`${file}:${i + 1}: ${why}`];
  });
}

/** Every source under tests/ git knows, tracked or untracked, except the helper and this file (both hold the forms). */
function discoverSources() {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'tests'], { cwd: root, encoding: 'utf8' })
    .split('\0').filter((f) => f && SOURCE.test(f) && f !== HELPER && f !== SELF);
  return [...new Set(files)].flatMap((file) => {
    try { return [[file, readFileSync(join(root, file), 'utf8')]]; } catch (error) {
      if (error.code === 'ENOENT') return []; // the index still lists a path moved without staging
      throw error;
    }
  });
}

const LEAK = {
  CHAIN_RUN_ID: 'leak-0-1', CHAIN_PROVIDER: 'codex', CHAIN_RUNS_DIR: '/nowhere/runs',
  ORBIT_MAIN: '/nowhere/main', ORBIT_BASE: 'main', ORBIT_HOME: '/nowhere/orbit',
  NO_COLOR: '1', CI: 'true', CLAUDE_CONFIG_DIR: '/nowhere/.claude', OPS_CLAUDE_SESSIONS: '/nowhere/sessions', SOME_OPERATOR_SETTING: 'x',
};
function leaking(t, fn) {
  const previous = Object.fromEntries(Object.keys(LEAK).map((k) => [k, process.env[k]]));
  t.after(() => { for (const [k, v] of Object.entries(previous)) if (v === undefined) delete process.env[k]; else process.env[k] = v; });
  Object.assign(process.env, LEAK);
  return fn();
}

test('R1: hermeticEnv drops the inherited CHAIN_*, ORBIT_*, NO_COLOR, CHAIN_PROVIDER and CI, and the test\'s own values go on top', (t) => {
  const env = leaking(t, () => hermeticEnv({ NO_COLOR: '1', ORBIT_BASE: 'staging', CHAIN_PROVIDER: 'claude' }));
  assert.deepEqual(Object.keys(env).filter((k) => k in LEAK).sort(), ['CHAIN_PROVIDER', 'NO_COLOR', 'ORBIT_BASE']);
  assert.deepEqual([env.NO_COLOR, env.ORBIT_BASE, env.CHAIN_PROVIDER], ['1', 'staging', 'claude']);
  assert.equal(leaking(t, () => hermeticEnv()).CI, undefined);
});

test('R1: hermeticEnv starts from the allow-list: a parent variable outside it never reaches the child', (t) => {
  const env = leaking(t, () => hermeticEnv());
  assert.deepEqual(Object.keys(env).filter((k) => !KEEP.includes(k)), []);
  assert.equal(env.SOME_OPERATOR_SETTING, undefined);
  assert.equal(env.CLAUDE_CONFIG_DIR, undefined);
  assert.equal(env.PATH, process.env.PATH);
  assert.equal(env.HOME, process.env.HOME);
  // A real child under that environment finds its programs and sees nothing but the allow-list.
  const r = leaking(t, () => spawnExited(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(Object.keys(process.env)))'], { env: hermeticEnv(), encoding: 'utf8' }));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).filter((k) => !KEEP.includes(k) && !k.startsWith('__CF_')), [], 'macOS adds __CF_USER_TEXT_ENCODING to every process');
});

test('the allow-list names no blocked variable but the suite\'s own read audit, and the rule knows every blocked family', () => {
  assert.deepEqual(KEEP.filter((k) => BLOCKED.names.includes(k) || BLOCKED.prefixes.some((p) => k.startsWith(p))), [AUDIT_EXCEPTION]);
  assert.deepEqual(BLOCKED, { prefixes: ['CHAIN_', 'ORBIT_'], names: ['NO_COLOR', 'CHAIN_PROVIDER', 'CI'] });
  for (const name of ['CHAIN_RUN_ID', 'CHAIN_PROVIDER', 'ORBIT_MAIN', 'NO_COLOR', 'CI']) assert.equal(isBlocked(name), true, name);
  for (const name of ['PATH', 'HOME', AUDIT_EXCEPTION, 'CITY']) assert.equal(isBlocked(name), false, name);
});

test('hermeticEnv refuses process.env itself and anything but a plain object as the child\'s values', () => {
  assert.throws(() => hermeticEnv(process.env), /not process\.env/);
  assert.throws(() => hermeticEnv(null), /plain object/);
  assert.throws(() => hermeticEnv(['PATH']), /plain object/);
  assert.equal(hermeticEnv({ GONE: undefined }).GONE, undefined, 'an undefined value leaves the name out');
});

test('an inheriting line is reported, an env-allow with a reason exempts it, an env-allow without one does not', () => {
  assert.equal(inheritedEnvLine("spawnSync('git', a, { env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' } });"), 'spreads process.env');
  assert.equal(inheritedEnvLine('const env = {...process.env};'), 'spreads process.env');
  assert.equal(inheritedEnvLine("spawnSync('zsh', ['-f', '-c', cmd], { cwd, env: process.env, encoding: 'utf8' });"), 'passes process.env whole');
  assert.equal(inheritedEnvLine('export function probe(pattern, { env = process.env } = {}) {'), 'passes process.env whole');
  assert.equal(inheritedEnvLine('function landingFixture(t, { holdRefresh = false, inheritedEnv = process.env } = {}) {'), 'passes process.env whole');
  assert.equal(inheritedEnvLine('const env = hermeticEnv(process.env);'), 'passes process.env to hermeticEnv');
  assert.equal(inheritedEnvLine("const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('ORBIT_')));"), 'copies process.env through Object.entries');
  assert.equal(inheritedEnvLine('const env = Object.assign({}, process.env, { HOME: home });'), 'copies process.env through Object.assign');
  assert.equal(inheritedEnvLine('const env = structuredClone(process.env);'), 'clones process.env');
  assert.equal(inheritedEnvLine("driver = subprocess.Popen(argv, env={**os.environ, 'PID': str(pid)})"), 'copies os.environ');
  assert.equal(inheritedEnvLine('env = os.environ.copy()'), 'copies os.environ');
  assert.equal(inheritedEnvLine('Object.assign(process.env, env);'), null, 'writing this process\'s environment is not a copy');
  assert.equal(inheritedEnvLine("for (const k of Object.keys(process.env)) if (k.startsWith('CHAIN_')) delete process.env[k];"), null, 'names, not values');
  assert.equal(inheritedEnvLine("const env = hermeticEnv({ PATH: `${bin}:${process.env.PATH}` });"), null, 'one named value passed on');
  assert.equal(inheritedEnvLine('// never { ...process.env } here'), null, 'a comment');
  assert.deepEqual(inheritedEnvHits('t.mjs', "const a = 1;\nconst env = { ...process.env }; // env-allow: a snapshot restored after the test\n"), []);
  assert.deepEqual(inheritedEnvHits('t.mjs', "// env-allow: the wrapper forwards the environment it was given\nconst run = argv => spawnSync(git, argv, { env: process.env });\n"), []);
  assert.deepEqual(inheritedEnvHits('t.mjs', 'const env = { ...process.env }; // env-allow:\n'), ['t.mjs:1: spreads process.env'], 'a reason is required');
  assert.deepEqual(inheritedEnvHits('t.mjs', "const a = 1;\n\nconst env = { ...process.env };\n"), ['t.mjs:3: spreads process.env']);
  assert.deepEqual(inheritedEnvHits('t.py', "import os\nproc = subprocess.Popen(cmd, env=os.environ)\n"), ['t.py:2: copies os.environ']);
});

test('R1: every source under tests/ builds a child\'s environment through hermeticEnv, never by inheriting process.env', () => {
  const sources = discoverSources();
  assert.ok(sources.length > 50, `discovered ${sources.length} sources under tests/`);
  assert.deepEqual(sources.flatMap(([file, source]) => inheritedEnvHits(file, source)), []);
});
