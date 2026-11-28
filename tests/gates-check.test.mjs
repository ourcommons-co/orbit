// orbit gates check and the one System One client (T-MW4MLK56TW53, docs/GATES.md). The command runs as a child process
// over a scratch project with a temporary HOME, against a local fake of the doors: a real HTTP server, so the door, the
// bearer header, the status codes and the hanging connection all cross a real socket. The assertions read the printed
// rows, the exit code and the files a later reader (TOKENS, the operator) reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { GATE_DOORS, validate } from '../plugin/lib/config.mjs';
import { cooldownLog, readGateStates, runGatesCheck, stateFile } from '../lib/gates/check.mjs';
import { DOORS, STATES, gatesBackends, rerankBackend, resolveBackend } from '../lib/gates/systemone-client.mjs';
import { createJevReranker, jevSettings, QUESTIONS } from '../ops/design_map_jev.mjs';
import { renderPane } from '../ops/tokens.mjs';
import { drainProject } from './helpers/drain-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const REPO = resolve(import.meta.dirname, '..');
const KEY = 'sk-fixture-gates-key-never-printed';
const PIN = DOORS.typesafe.snapshot;
const answer = (model = PIN, noul = 0.97) => ({ model, answers: { relevant: { type: 'noul', noul } } });

/** A local stand-in for a door: respond(request) -> { status, body } or 'hang'; requests holds what arrived. */
async function fakeDoor(t, respond) {
  const requests = [], open = new Set();
  const server = createServer((req, res) => {
    let text = '';
    req.on('data', (d) => { text += d; });
    req.on('end', () => {
      const request = { path: req.url, authorization: req.headers.authorization ?? null, body: JSON.parse(text) };
      requests.push(request);
      const out = respond(request);
      if (out === 'hang') return;
      res.writeHead(out.status ?? 200, { 'content-type': 'application/json' });
      res.end(typeof out.body === 'string' ? out.body : JSON.stringify(out.body ?? {}));
    });
  });
  server.on('connection', (socket) => { open.add(socket); socket.on('close', () => open.delete(socket)); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => { for (const socket of open) socket.destroy(); server.close(); });
  return { base: `http://127.0.0.1:${server.address().port}`, requests };
}

/** A scratch adopted project with a temporary HOME: run() is `orbit gates ...` as a child, never holding this event loop. */
function project(t, gates, { jev = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'orbit-gates-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'main'), home = join(root, 'home');
  mkdirSync(main); mkdirSync(home);
  execFileSync('git', ['init', '-q', '-b', 'staging', main]); hermeticGit(main);
  adoptFixture(main, { backlog: false, chain: false, adapter: false, extra: { ...(gates ? { gates } : {}), ...(jev ? { designMap: { rerank: { jev: true } } } : {}) } });
  const env = { ...withoutOrbitEnv(), HOME: home };
  delete env.OPENROUTER_API_KEY; delete env.TYPESAFE_API_KEY;
  const run = (args = [], extra = {}) => new Promise((done) => {
    const child = spawn(join(REPO, 'bin/orbit'), ['gates', 'check', ...args], { cwd: main, env: { ...env, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (status) => done({ status, stdout, stderr, rows: args.includes('--json') && stdout ? JSON.parse(stdout).backends : null }));
  });
  return { main, home, env, run };
}

const oneBackend = (t, base, extra = {}) => project(t, { backends: { typesafe: { endpoint: `${base}/v1/systemone`, ...extra } } });

test('STATES and the config\'s door list name what the client serves', () => {
  assert.deepEqual(STATES, ['ok', 'auth', 'model-missing', 'model-mismatch', 'schema', 'cooldown', 'timeout']);
  assert.deepEqual(Object.keys(DOORS), GATE_DOORS);
});

test('each door answers ok on its own path with its own key variable, printing the snapshot; exit 0', async (t) => {
  const door = await fakeDoor(t, (r) => ({ body: answer(r.path.startsWith('/api') ? DOORS.openrouter.snapshot : r.body.model) }));
  const p = project(t, { backends: {
    openrouter: { endpoint: `${door.base}/api/alpha/decisions` },
    typesafe: { endpoint: `${door.base}/v1/systemone`, keyEnv: 'MY_TYPESAFE_KEY' },
    local: { door: 'llamacpp', endpoint: `${door.base}/v1/systemone`, model: 'kev-4b-q8' },
  } });
  const r = await p.run([], { OPENROUTER_API_KEY: KEY, MY_TYPESAFE_KEY: 'other-key' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`^openrouter  ok  snapshot ${DOORS.openrouter.snapshot}  openrouter ${door.base}/api/alpha/decisions$`, 'm'));
  assert.match(r.stdout, /^typesafe {2}ok {2}snapshot jev-1\.14\.0/m);
  assert.match(r.stdout, /^local {2}ok {2}snapshot kev-4b-q8/m);
  const by = (model) => door.requests.find((q) => q.body.model === model);
  assert.equal(door.requests.length, 3, 'one request per backend');
  assert.equal(by(DOORS.openrouter.model).authorization, `Bearer ${KEY}`);
  assert.equal(by(DOORS.typesafe.model).authorization, 'Bearer other-key', 'the key variable comes from config');
  assert.equal(by('kev-4b-q8').authorization, null, 'a keyless door sends no bearer header');
  assert.equal(r.stdout.includes(KEY), false);
});

const FAILURES = [
  ['a refused key', { status: 401 }, 'auth', 'unauthorized'],
  ['an account out of credit', { status: 402 }, 'auth', 'rejected-402'],
  ['a door or model that is gone', { status: 404 }, 'model-missing', 'rejected-404'],
  ['a 400 that blames the model', { status: 400, body: { error: { message: 'jev-1.14.0 is not a valid model ID' } } }, 'model-missing', 'rejected-400'],
  ['another model answering than the pin', { body: answer('jev-1.15.0') }, 'model-mismatch', 'unexpected-model'],
  ['a 400 about something else', { status: 400, body: { error: { message: 'state is required' } } }, 'schema', 'rejected-400'],
  ['a body that is not JSON', { body: '<html>' }, 'schema', 'malformed-response'],
  ['a missing answer', { body: { model: PIN, answers: {} } }, 'schema', 'missing-answer'],
  ['a known answer gone wrong', { body: answer(PIN, 0.02) }, 'schema', 'wrong-answer'],
  ['rate limiting', { status: 429 }, 'cooldown', 'rate-limited'],
  ['an upstream fault', { status: 503 }, 'cooldown', 'http-503'],
];
for (const [name, reply, state, cause] of FAILURES) {
  test(`${name} reads as ${state}, exit 1, and the key is never printed`, async (t) => {
    const door = await fakeDoor(t, () => reply);
    const p = oneBackend(t, door.base);
    const r = await p.run(['--json'], { TYPESAFE_API_KEY: KEY });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(r.rows[0].state, state);
    assert.equal(r.rows[0].cause, cause);
    assert.equal(door.requests.length, 1, 'one attempt: no retry inside a check');
    assert.equal((r.stdout + r.stderr).includes(KEY), false);
  });
}

test('a missing key is auth, named by its variable, and sends nothing', async (t) => {
  const door = await fakeDoor(t, () => ({ body: answer() }));
  const r = await oneBackend(t, door.base, { keyEnv: 'GATES_FIXTURE_KEY' }).run();
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^typesafe {2}auth {2}snapshot - .*GATES_FIXTURE_KEY is not set$/m);
  assert.equal(door.requests.length, 0);
});

test('a door that never answers is timeout, within --timeout-ms', async (t) => {
  const door = await fakeDoor(t, () => 'hang');
  const r = await oneBackend(t, door.base).run(['--json', '--timeout-ms', '200'], { TYPESAFE_API_KEY: KEY });
  assert.equal(r.status, 1);
  assert.equal(r.rows[0].state, 'timeout');
  assert.equal(r.rows[0].cause, 'timeout');
});

test('a door nobody listens on is timeout with a network-error cause', async (t) => {
  const r = await oneBackend(t, 'http://127.0.0.1:9').run(['--json'], { TYPESAFE_API_KEY: KEY });
  assert.equal(r.status, 1);
  assert.equal(r.rows[0].state, 'timeout');
  assert.equal(r.rows[0].cause, 'network-error');
});

test('a disabled backend is sent nothing and does not fail the check; one failing enabled backend does', async (t) => {
  const door = await fakeDoor(t, (q) => (q.path === '/bad' ? { status: 401 } : { body: answer(q.body.model) }));
  const off = { door: 'llamacpp', endpoint: `${door.base}/off`, enabled: false };
  const good = { door: 'llamacpp', endpoint: `${door.base}/good` };
  const r = await project(t, { backends: { off, good } }).run(['--json']);
  assert.equal(r.status, 0, r.stdout);
  assert.deepEqual(r.rows.map((row) => row.state), ['disabled', 'ok']);
  assert.deepEqual(door.requests.map((q) => q.path), ['/good']);
  const mixed = await project(t, { backends: { good, bad: { door: 'llamacpp', endpoint: `${door.base}/bad` } } }).run(['--json']);
  assert.equal(mixed.status, 1);
  assert.deepEqual(mixed.rows.map((row) => row.state), ['ok', 'auth']);
});

test('a project with neither gates nor the Jev leg sends nothing, says so and exits 0; the Jev leg alone means TypeSafe direct', async (t) => {
  const none = await project(t).run();
  assert.equal(none.status, 0, none.stderr);
  assert.match(none.stdout, /no System One backend configured/);
  const implied = await project(t, null, { jev: true }).run(['--json']);
  assert.equal(implied.status, 1);
  assert.equal(implied.rows[0].name, 'typesafe');
  assert.equal(implied.rows[0].endpoint, 'https://api.typesafe.ai/v1/systemone');
  assert.equal(implied.rows[0].key_env, 'TYPESAFE_API_KEY');
  assert.equal(implied.rows[0].cause, 'missing-credentials');
  assert.match(implied.stdout, /"expected_snapshot": "jev-1\.14\.0"/);
});

test('outside a project, and on a bad argument, the command refuses with exit 2', async (t) => {
  const p = project(t);
  rmSync(join(p.main, '.orbit', 'config.json'));
  assert.equal((await p.run()).status, 2);
  const q = project(t);
  assert.equal((await q.run(['--timeout-ms', 'soon'])).status, 2);
  assert.equal((await q.run(['extra'])).status, 2);
});

test('config: doors, endpoints, key variables and the rerank name are validated; unset is TypeSafe direct', () => {
  const problems = (gates) => validate({ orbit: 1, name: 'x', branches: { base: 'main', protected: ['main'] }, gates }).join('\n');
  assert.equal(problems({ rerank: 'a', backends: { a: { door: 'typesafe', endpoint: 'https://gateway.example/v1/decisions', keyEnv: 'K', enabled: true }, llamacpp: { snapshot: null, keyEnv: null } } }), '');
  assert.match(problems({ backends: { a: {} } }), /gates\.backends\.a\.door/);
  assert.match(problems({ backends: { openrouter: { endpoint: 'http://gateway.example/v1' } } }), /gates\.backends\.openrouter\.endpoint/, 'a key never crosses plain http off the machine');
  assert.match(problems({ backends: { openrouter: { endpoint: 'https://u:p@gateway.example/v1' } } }), /endpoint/);
  assert.match(problems({ backends: { openrouter: { keyEnv: 'sk-a-real-key!' } } }), /keyEnv/);
  assert.match(problems({ backends: { openrouter: { apiKey: 'sk' } } }), /gates\.backends\.openrouter\.apiKey/);
  assert.match(problems({ rerank: 'nope', backends: { openrouter: {} } }), /gates\.rerank/);
  assert.deepEqual([rerankBackend(null).endpoint, rerankBackend(null).keyEnv], [DOORS.typesafe.endpoint, 'TYPESAFE_API_KEY']);
  assert.equal(rerankBackend({ gates: { backends: { typesafe: { keyEnv: 'TSK' } } } }).keyEnv, 'TSK');
  assert.equal(rerankBackend({ gates: { backends: { openrouter: {} } } }).door, 'typesafe', 'naming another backend does not move the rerank: gates.rerank does');
  assert.deepEqual(gatesBackends({ designMap: { rerank: {} } }), []);
  assert.deepEqual(gatesBackends({ gates: { backends: { openrouter: {} } }, designMap: { rerank: { jev: true } } }).map((b) => b.name), ['openrouter', 'typesafe'], 'the door the rerank really uses is always asked');
  assert.equal(resolveBackend('typesafe', { model: 'jev-9' }).snapshot, null, 'a model of the entry\'s own is not held to the door\'s snapshot');
});

const hits = (n = 3) => Array.from({ length: n }, (_, i) => ({ code: `E${i}`, title: `t${i}`, directive: 'd', problem: 'p', applies_when: 'a', does_not_apply_when: 'n' }));
const scratchHome = (t) => { const home = mkdtempSync(join(tmpdir(), 'orbit-gates-home-')); t.after(() => rmSync(home, { recursive: true, force: true })); return home; };

test('with no gates config, a live rerank goes to TypeSafe direct with TYPESAFE_API_KEY and an OpenRouter key alone is not enough', () => {
  const settings = jevSettings({ designMap: { rerank: { jev: true } } }, { HOME: '/nonexistent', TYPESAFE_API_KEY: KEY, OPENROUTER_API_KEY: 'other' });
  assert.deepEqual([settings.backend.door, settings.backend.endpoint, settings.backend.model, settings.apiKey], ['typesafe', 'https://api.typesafe.ai/v1/systemone', 'jev-1.14.0', KEY]);
  assert.equal(jevSettings(null, { HOME: '/nonexistent', OPENROUTER_API_KEY: 'other' }).apiKey, null);
});

test('OpenRouter stays an optional backend: gates.rerank moves the rerank to its door, its key and its snapshot', async (t) => {
  const door = await fakeDoor(t, () => ({ body: answer(DOORS.openrouter.snapshot) }));
  const env = { HOME: scratchHome(t), OPENROUTER_API_KEY: KEY };
  const settings = jevSettings({ gates: { rerank: 'openrouter', backends: { openrouter: { endpoint: `${door.base}/api/alpha/decisions` } } } }, env);
  assert.ok((await createJevReranker(settings).rank('q', hits())).hits);
  assert.deepEqual([door.requests[0].path, door.requests[0].authorization, door.requests[0].body.model], ['/api/alpha/decisions', `Bearer ${KEY}`, DOORS.openrouter.model]);
});

test('the design-map rerank takes its door, model and key from config, and scores through it', async (t) => {
  const door = await fakeDoor(t, (q) => ({ body: { model: 'jev-1.14.0', answers: { relevant: { type: 'noul', noul: q.body.state.candidate.startsWith('t2') ? 0.9 : 0.1 } } } }));
  const env = { HOME: scratchHome(t), MY_KEY: KEY };
  const settings = jevSettings({ gates: { rerank: 'hosted', backends: { hosted: { door: 'typesafe', endpoint: `${door.base}/v1/systemone`, keyEnv: 'MY_KEY' } } } }, env);
  const { hits: ranked, reason } = await createJevReranker(settings).rank('q', hits());
  assert.equal(reason, null);
  assert.equal(ranked[0].code, 'E2');
  assert.deepEqual([...new Set(door.requests.map((q) => q.path))], ['/v1/systemone']);
  assert.equal(door.requests[0].authorization, `Bearer ${KEY}`);
  assert.equal(door.requests[0].body.model, 'jev-1.14.0');
  assert.deepEqual(door.requests[0].body.questions, QUESTIONS, 'the registered question goes through every door');
  assert.equal(readGateStates(env).hosted.state, 'ok');
  assert.equal(existsSync(cooldownLog(env)), false, 'a success logs no cooldown');
});

test('every cooldown is logged with its cause, its end in the state file, and recovery clears the state', async (t) => {
  let mode = 503;
  const door = await fakeDoor(t, () => (mode === 200 ? { body: answer() } : { status: mode }));
  const env = { HOME: scratchHome(t), TYPESAFE_API_KEY: KEY };
  const settings = jevSettings({ gates: { backends: { typesafe: { endpoint: `${door.base}/d` } } } }, env);
  let clock = 0;
  const jev = createJevReranker({ ...settings, cooldownMs: 1000, now: () => clock, sleep: async () => {} });
  assert.equal((await jev.rank('q', hits())).hits, null);
  assert.equal(readGateStates(env).typesafe.state, 'cooldown');
  assert.equal(readGateStates(env).typesafe.cause, 'http-503');
  assert.ok(Date.parse(readGateStates(env).typesafe.until) > Date.now() - 5000);
  assert.match((await jev.rank('q', hits())).reason, /resting/);
  clock = 2000;
  await jev.rank('q', hits());
  const log = readFileSync(cooldownLog(env), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(log.map((row) => [row.backend, row.kind, row.cause, row.source]), [['typesafe', 'cooldown', 'http-503', 'rerank'], ['typesafe', 'cooldown', 'http-503', 'rerank']], 'the second rest is logged too, one line per cooldown');
  mode = 200; clock = 4000;
  assert.ok((await jev.rank('q', hits())).hits);
  assert.equal(readGateStates(env).typesafe.state, 'ok');
  assert.equal(readFileSync(stateFile(env), 'utf8').includes(KEY), false);
  assert.equal(readFileSync(cooldownLog(env), 'utf8').includes(KEY), false);
});

test('a session stop is recorded as its state: a refused key is auth, a missing key is auth, another model than the pin is model-mismatch', async (t) => {
  const door = await fakeDoor(t, (q) => (q.path === '/refuse' ? { status: 401 } : { body: answer('jev-1.15.0') }));
  const check = async (endpoint, env) => {
    await createJevReranker(jevSettings({ gates: { backends: { typesafe: { endpoint } } } }, env)).rank('q', hits());
    return readGateStates(env).typesafe;
  };
  assert.equal((await check(`${door.base}/refuse`, { HOME: scratchHome(t), TYPESAFE_API_KEY: KEY })).state, 'auth');
  const missing = await check(`${door.base}/refuse`, { HOME: scratchHome(t) });
  assert.deepEqual([missing.state, missing.cause], ['auth', 'missing-credentials']);
  const moved = await check(`${door.base}/new`, { HOME: scratchHome(t), TYPESAFE_API_KEY: KEY });
  assert.deepEqual([moved.state, moved.snapshot], ['model-mismatch', 'jev-1.15.0']);
});

test('a record that cannot be written costs neither a check nor a search', async (t) => {
  const door = await fakeDoor(t, () => ({ body: answer() }));
  const home = scratchHome(t), blocked = join(home, 'file');
  writeFileSync(blocked, 'a file where HOME should be');
  const env = { HOME: blocked, TYPESAFE_API_KEY: KEY };
  const [row] = await runGatesCheck([resolveBackend('typesafe', { endpoint: `${door.base}/d` })], { env });
  assert.equal(row.state, 'ok');
  assert.deepEqual(readGateStates(env), {});
  assert.ok((await createJevReranker(jevSettings({ gates: { backends: { typesafe: { endpoint: `${door.base}/d` } } } }, env)).rank('q', hits())).hits);
});

test('TOKENS shows a jev: line with the last state the check wrote, and none before there is a record', async (t) => {
  const door = await fakeDoor(t, () => ({ status: 401 }));
  const p = oneBackend(t, door.base);
  const pane = (jev, now = Date.now()) => renderPane({ providers: [], jev }, { width: 120, now });
  assert.doesNotMatch(pane(readGateStates(p.env)), /jev:/);
  await p.run([], { TYPESAFE_API_KEY: KEY });
  assert.match(pane(readGateStates(p.env)), /^jev: auth unauthorized {2}0m ago$/m);
  const at = Date.parse('2026-11-07T12:00:00Z');
  const two = { openrouter: { state: 'cooldown', cause: 'timeout', at: new Date(at - 120_000).toISOString(), until: new Date(at + 180_000).toISOString() }, local: { state: 'ok', cause: null, snapshot: 'kev-4b', at: new Date(at - 3_600_000).toISOString() } };
  const line = pane(two, at).split('\n').find((l) => l.startsWith('jev:'));
  assert.match(line, /^jev: openrouter cooldown until \d\d:\d\d  timeout  2m ago · local ok kev-4b  1h ago$/);
});

test('orbit drain warns at its start, logs the check and starts anyway; --check sends nothing', async (t) => {
  const door = await fakeDoor(t, () => ({ status: 401 }));
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const file = join(p.main, '.orbit', 'config.json');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), gates: { backends: { typesafe: { endpoint: `${door.base}/d` } } } }));
  p.git('-C', p.main, 'commit', '-qam', 'gates backend');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  p.plan({ a: [{}] });
  await p.drain(['--check'], { TYPESAFE_API_KEY: KEY });
  assert.equal(door.requests.length, 0, '--check writes nothing and spends nothing');
  const r = await p.drain(['--workers', '1'], { TYPESAFE_API_KEY: KEY });
  assert.equal(door.requests.length, 1);
  assert.match(r.stderr, /warning: gates check: typesafe {2}auth .*was refused/);
  assert.equal(r.stderr.includes(KEY), false);
  const log = readFileSync(join(p.dir, 'log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(log.find((e) => e.event === 'gates-check').backends, [{ name: 'typesafe', state: 'auth', cause: 'unauthorized', snapshot: null }]);
  assert.ok(log.some((e) => e.event === 'launched'), 'the drain launched in spite of the warning');
  assert.equal(r.status, 0, r.stderr);
});
