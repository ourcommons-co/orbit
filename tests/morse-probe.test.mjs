// `orbit morse probe` (lib/morse/probe.mjs, ops/morse.mjs; docs/MORSE.md, "Harness capabilities"): each Claude probe
// runs against a fixture `claude` on PATH that replays the probe's scratch session through the settings' real hook
// commands, matching or not; only a match records the qualification. The pure comparison and the pause check are
// driven over hand-built events and a real scratch repository. No model call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { qualificationsFile, readQualifications } from '../lib/morse/capabilities.mjs';
import { compare, compareCodex, pauseCheck, probeHook, readEvents, runProbe, scratchEnv } from '../lib/morse/probe.mjs';
import { snapshotOf } from '../lib/morse/transfer.mjs';
import { main as morseMain } from '../ops/morse.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const VERSION = '2.1.400 (Claude Code)';

// The fixture client: `--version` prints FAKE_VERSION; a session replays FAKE_PROBE (<capability>:<match|mismatch|update|idle>)
// through the hooks its --settings names, as the real client would fire them.
const FAKE = `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const next = path.join(path.dirname(process.argv[1]), 'version-next');
if (process.argv[2] === '--version') { if (!process.env.FAKE_VERSION) process.exit(1); console.log(fs.existsSync(next) ? fs.readFileSync(next, 'utf8').trim() : process.env.FAKE_VERSION); process.exit(0); }
const args = process.argv.slice(2), settingsFile = args[args.indexOf('--settings') + 1], dir = path.dirname(settingsFile);
const settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
const [capability, outcome] = String(process.env.FAKE_PROBE).split(':');
const base = { session_id: 'scratch-1', cwd: process.cwd() };
function fire(event, payload) {
  let out = null;
  for (const group of settings.hooks[event] ?? []) {
    if (group.matcher && group.matcher !== payload.tool_name) continue;
    for (const h of group.hooks) {
      const r = spawnSync('sh', ['-c', h.command], { input: JSON.stringify({ ...base, hook_event_name: event, ...payload }), encoding: 'utf8' });
      if (r.stdout.trim()) out = JSON.parse(r.stdout);
    }
  }
  return out;
}
if (outcome === 'idle') process.exit(0);
if (capability === 'answer') {
  const tool_input = { questions: [{ question: 'Which label does the probe choose?', header: 'Probe', options: [{ label: 'alpha' }, { label: 'bravo' }], multiSelect: false }] };
  const pre = fire('PreToolUse', { tool_name: 'AskUserQuestion', tool_input });
  let answers = pre.hookSpecificOutput.updatedInput.answers;
  if (outcome === 'update') { fs.writeFileSync(next, '2.1.401 (Claude Code)'); fs.utimesSync(process.argv[1], new Date(), new Date(Date.now() + 5000)); }
  if (outcome === 'mismatch') answers = Object.fromEntries(Object.entries(answers).map(([q, a]) => [q, a === 'alpha' ? 'bravo' : 'alpha']));
  fire('PostToolUse', { tool_name: 'AskUserQuestion', tool_input, tool_response: { questions: tool_input.questions, answers } });
  fire('Stop', { last_assistant_message: 'Received the answer.' });
} else if (capability === 'wake') {
  fire('Stop', { last_assistant_message: 'READY' });
  const { id } = JSON.parse(fs.readFileSync(path.join(dir, 'sent.json'), 'utf8'));
  fire('Stop', { last_assistant_message: outcome === 'match' ? 'Received ' + id : 'Nothing arrived.' });
} else if (capability === 'pause') {
  const snap = { head: 'a'.repeat(40), branch: 'main', status: 'e3b0c44298fc1c149afbf4c8996fb924', dirty: 0, untracked: 1, plan_revision: null };
  const check = outcome === 'match' ? { writers: [], snapshots: [snap, snap] } : { writers: [{ pid: 4321, cwd: process.cwd() }], snapshots: [snap, snap] };
  fs.appendFileSync(path.join(dir, 'events.jsonl'), JSON.stringify({ at: new Date().toISOString(), event: 'probe.pause-check', worktree: process.cwd(), ...check }) + '\\n');
  fire('Stop', { last_assistant_message: 'pause check: 0 other writer(s); snapshots equal' });
}
`;

/** A git repository to run `orbit morse` in, a HOME for the qualifications, and the fixture client first on PATH. */
function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-probe-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repo = join(base, 'repo'), home = join(base, 'home'), bin = join(base, 'bin');
  for (const d of [repo, home, bin]) mkdirSync(d, { recursive: true });
  execFileSync('git', ['init', '-q', repo]); hermeticGit(repo);
  writeFileSync(join(bin, 'claude'), FAKE, { mode: 0o755 });
  const inherited = withoutOrbitEnv();
  const env = { ...inherited, HOME: home, PATH: [bin, inherited.PATH].join(delimiter), FAKE_VERSION: VERSION };
  delete env.ORBIT_CLAUDE_VERSION;
  return { repo, home, env };
}

/** The operator at a terminal: the command in this process, with a terminal on stdin. */
async function operator(p, args, env = {}) {
  let stdout = '';
  const status = await morseMain(args, { ...p.env, ...env }, { cwd: p.repo, tty: true, write: (s) => { stdout += s; } });
  return { status, stdout };
}

test('a probe records a qualification only when the observation matches', async (t) => {
  for (const [capability, mode] of [['answer', 'interactive'], ['wake', 'interactive'], ['pause', 'interactive'], ['pause', 'headless']]) {
    const p = project(t);
    const modeArgs = mode === 'interactive' ? [] : ['--mode', mode];
    const missed = await operator(p, ['probe', 'claude', capability, ...modeArgs, '--wait', '20', '--json'], { FAKE_PROBE: `${capability}:mismatch` });
    assert.equal(missed.status, 1, `${capability} ${mode} mismatch: ${missed.stdout}`);
    const no = JSON.parse(missed.stdout);
    assert.equal(no.ok, false);
    assert.equal(no.recorded, null);
    assert.ok(no.reason, `${capability}: the mismatch says why`);
    assert.equal(existsSync(qualificationsFile(p.home)), false, `${capability} ${mode}: a mismatch records nothing`);

    const hit = await operator(p, ['probe', 'claude', capability, ...modeArgs, '--wait', '20'], { FAKE_PROBE: `${capability}:match` });
    assert.equal(hit.status, 0, `${capability} ${mode} match: ${hit.stdout}`);
    assert.match(hit.stdout, new RegExp(`qualified claude ${mode} ${capability} for ${VERSION.replace(/[()]/g, '\\$&')}`));
    const rows = readQualifications(p.home);
    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.deepEqual([row.harness, row.mode, row.capability, row.version, row.source], ['claude', mode, capability, VERSION, 'probe']);
    assert.match(row.evidence, { answer: /PostToolUse tool_response\.answers equal/, wake: /quoted probe-msg-[0-9a-f]{8}/, pause: /no other writer.*two snapshots a second apart equal/ }[capability]);
  }
});

test('a probe refuses when there is nothing to qualify, and a session that does nothing qualifies nothing', async (t) => {
  const blind = project(t);
  const unread = await operator(blind, ['probe', 'claude', 'answer'], { FAKE_VERSION: '', FAKE_PROBE: 'answer:match' });
  assert.equal(unread.status, 2, 'a client whose version cannot be read has no version to qualify');
  assert.equal(existsSync(qualificationsFile(blind.home)), false);
  const p = project(t);
  assert.equal((await operator(p, ['probe', 'claude', 'answer', '--mode', 'headless'])).status, 2, 'headless answering is qualified already: no probe');
  assert.equal((await operator(p, ['probe', 'codex', 'continue'])).status, 2, 'no probe drives Codex continue');
  assert.equal((await operator(p, ['probe', 'codex', 'answer', '--mode', 'exec'])).status, 2, 'exec answering is qualified already: no probe');
  assert.equal((await operator(p, ['probe', 'claude', 'wake', '--wait', 'soon'])).status, 2);
  const idle = await operator(p, ['probe', 'claude', 'answer', '--wait', '20'], { FAKE_PROBE: 'answer:idle' });
  assert.equal(idle.status, 1);
  assert.match(idle.stdout, /asked no AskUserQuestion.*Nothing was recorded/);
  const updated = await operator(p, ['probe', 'claude', 'answer', '--wait', '20'], { FAKE_PROBE: 'answer:update' });
  assert.equal(updated.status, 1, 'a client updated during the probe qualifies neither build');
  assert.match(updated.stdout, /the client changed during the probe/);
  assert.equal(existsSync(qualificationsFile(p.home)), false);
  const shell = spawnExited(process.execPath, [join(ROOT, 'ops', 'morse.mjs'), 'probe', 'claude', 'answer'], { cwd: p.repo, env: { ...p.env, FAKE_PROBE: 'answer:match' }, encoding: 'utf8' });
  assert.equal(shell.status, 2, 'the probe is the operator\'s: an agent\'s shell has no terminal');
  assert.match(shell.stderr, /runs in a terminal/);
});

test('compare: each probe matches only what it sent, in the turn and session it names', () => {
  const answered = { event: 'probe.answered', session: 's', answers: { Q: 'bravo' } };
  assert.equal(compare('answer', [answered, { event: 'PostToolUse', session: 's', tool_response: { answers: { Q: 'bravo' } } }], { label: 'bravo' }).ok, true);
  assert.match(compare('answer', [answered], { label: 'bravo' }).reason, /no PostToolUse/);
  assert.match(compare('answer', [answered, { event: 'PostToolUse', session: 'other', tool_response: { answers: { Q: 'bravo' } } }], { label: 'bravo' }).reason, /no PostToolUse/, 'another session\'s result is not this question\'s');
  assert.match(compare('answer', [answered, { event: 'PostToolUse', session: 's', tool_response: { answers: { Q: 'bravo', R: 'x' } } }], { label: 'bravo' }).reason, /not the/);
  assert.match(compare('answer', [{ ...answered, answers: { Q: 'alpha' } }], { label: 'bravo' }).reason, /not the probe's decision/);
  const idle = { event: 'Stop', session: 's', text: 'READY' };
  assert.equal(compare('wake', [idle, { event: 'Stop', session: 's', text: 'probe-msg-1234abcd' }], { id: 'probe-msg-1234abcd' }).ok, true);
  assert.match(compare('wake', [{ ...idle, text: 'probe-msg-1234abcd' }], { id: 'probe-msg-1234abcd' }).reason, /before the session was idle/);
  assert.match(compare('wake', [idle, { event: 'Stop', session: 't', text: 'probe-msg-1234abcd' }], { id: 'probe-msg-1234abcd' }).reason, /no turn after the session went idle/, 'another session quoting it did not wake this one');
  assert.match(compare('wake', [], { id: 'probe-msg-1234abcd' }).reason, /never finished its first turn/);
  const snap = { head: 'h', status: 'x' };
  assert.equal(compare('pause', [{ event: 'probe.pause-check', writers: [], snapshots: [snap, snap] }]).ok, true);
  assert.match(compare('pause', [{ event: 'probe.pause-check', writers: [], snapshots: [snap, { ...snap, status: 'y' }] }]).reason, /snapshots differ/);
  assert.match(compare('pause', [{ event: 'probe.pause-check', error: 'lsof missing' }]).reason, /pause check failed: lsof missing/);
  assert.match(compare('pause', []).reason, /did not run the pause check/);
});

function pauseRepo(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-pause-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repo = join(base, 'repo'), dir = join(base, 'probe');
  mkdirSync(dir);
  execFileSync('git', ['init', '-q', repo]); hermeticGit(repo);
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  execFileSync('git', ['-C', repo, 'add', 'a.txt']); execFileSync('git', ['-C', repo, '-c', 'user.name=Probe test', '-c', 'user.email=probe@localhost.invalid', 'commit', '-q', '-m', 'a']);
  return { base, repo, dir };
}

test('a refused pause check names each process by command', (t) => {
  const { base, repo, dir } = pauseRepo(t);
  const bin = join(base, 'bin');
  mkdirSync(bin);
  // lsof observes a writer started after the process table, one live holder with no ps row,
  // and one gone by the targeted ps. It even reports its own pid in the worktree.
  writeFileSync(join(bin, 'ps'), `#!/bin/sh
[ "$PWD" = / ] && [ "$LC_ALL" = C ] && [ "$SCENARIO" != broken ] || exit 2
case " $* " in
  *" -p "*) echo "51 30 30 /bin/node /app/server.mjs private-marker";;
  *) printf '%s\\n' "20 1 20 /bin/claude --resume" "30 20 30 zsh -c" "$PPID 30 30 node check" "40 20 20 node /srv/mcp.mjs private-marker";;
esac
`, { mode: 0o755 });
  writeFileSync(join(bin, 'lsof'), `#!/bin/sh
[ "$PWD" = / ] || exit 2
for pid in "$$" 40; do printf 'p%s\\nn%s\\n' "$pid" "$REPO"; done
if [ "$SCENARIO" = busy ]; then
  for pid in 51 "$LIVE_PID" 2147483647; do printf 'p%s\\nn%s\\n' "$pid" "$REPO"; done
fi
`, { mode: 0o755 });
  const path = bin + delimiter + process.env.PATH; // path-allow: the real git takes both worktree snapshots
  const check = scenario => execFileSync(process.execPath, [join(ROOT, 'lib/morse/probe.mjs'), 'pause-check', dir, repo],
    { cwd: repo, encoding: 'utf8', env: { ...withoutOrbitEnv(), PATH: path, SCENARIO: scenario, REPO: repo, LIVE_PID: String(process.pid) } });
  const printed = check('busy');
  const events = readEvents(dir), { writers, helpers } = events.at(-1);
  assert.deepEqual(writers, [{ pid: 51, cwd: repo, command: 'node server.mjs' }, { pid: process.pid, cwd: repo }]);
  assert.deepEqual(helpers, [{ pid: 40, cwd: repo, command: 'node mcp.mjs' }]);
  const { reason } = compare('pause', events);
  for (const line of [printed, reason]) {
    assert.match(line, /51 node server\.mjs/);
    assert.match(line, /40 node mcp\.mjs/);
    assert.doesNotMatch(line, /private-marker/);
  }
  assert.doesNotMatch(readFileSync(join(dir, 'events.jsonl'), 'utf8'), /private-marker/);

  assert.match(check('quiet'), /0 other writer.*40 node mcp\.mjs.*snapshots equal/);
  assert.match(compare('pause', readEvents(dir)).evidence, /no other writer.*40 node mcp\.mjs.*two snapshots a second apart equal/);
  assert.match(check('broken'), /cannot read the process table/);
  assert.match(compare('pause', readEvents(dir)).reason, /pause check failed: cannot read the process table/);
  assert.match(compare('pause', [{ event: 'probe.pause-check', writers: [{ pid: 123, cwd: repo }] }]).reason, /\(123\)/);
});

test('the pause check reads other writers and two snapshots of the real worktree; the hook records only the session\'s own events', (t) => {
  const { repo, dir, base } = pauseRepo(t);
  const quiet = pauseCheck(dir, repo, { writers: () => [], gapMs: 10 });
  assert.equal(compare('pause', readEvents(dir)).ok, true, JSON.stringify(quiet));
  pauseCheck(dir, repo, { writers: () => [{ pid: 4321, cwd: repo }], gapMs: 10 });
  assert.match(compare('pause', readEvents(dir)).reason, /1 other process/);
  let n = 0;
  pauseCheck(dir, repo, { writers: () => [], gapMs: 10, snapshot: (w) => { if (n++) writeFileSync(join(repo, 'b.txt'), 'b\n'); return snapshotOf(w); } });
  assert.match(compare('pause', readEvents(dir)).reason, /snapshots differ/, 'a write between the snapshots is a writer still active');
  pauseCheck(dir, join(base, 'missing'), { writers: () => [], gapMs: 10 });
  assert.match(compare('pause', readEvents(dir)).reason, /pause check failed/);
  const before = readEvents(dir).length;
  assert.equal(probeHook({ hook_event_name: 'Stop', agent_id: 'sub-1', session_id: 's', last_assistant_message: 'x' }, dir), null);
  assert.equal(probeHook({ hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: 's' }, dir), null);
  assert.equal(readEvents(dir).length, before, 'a subagent\'s turn and another tool\'s result are not recorded');
  assert.deepEqual(Object.keys(scratchEnv({ ORBIT_MORSE_TOKEN: 'x', ORBIT_HEADLESS: '1', CI: 'true', CLAUDECODE: '1', HOME: '/h', PATH: '/p' })).sort(), ['HOME', 'PATH'],
    'the scratch session carries none of this session\'s Morse or headless markers, so the ask guard stays out of it');
});

const CODEX_VERSION = 'codex-cli 0.171.0';

// The fixture Codex client: `--version` prints FAKE_VERSION; `app-server` speaks the protocol codex-cli 0.169.0 was
// recorded speaking (docs/research/morse-codex-app-server.md), and FAKE_PROBE (<capability>:<outcome>) bends it:
// capture:mismatch answers the asking turn in prose with no request; answer:mismatch's final message carries the
// other label; pause:mismatch completes the interrupted turn as completed; pause:stubborn outlives stdin and SIGTERM;
// notice:mismatch's message turn quotes nothing; wake:mismatch resumes a different thread. FAKE_PID gets each pid.
const FAKE_CODEX = `#!${process.execPath}
const fs = require('node:fs'), readline = require('node:readline');
if (process.argv[2] === '--version') { if (!process.env.FAKE_VERSION) process.exit(1); console.log(process.env.FAKE_VERSION); process.exit(0); }
const [capability, outcome] = String(process.env.FAKE_PROBE).split(':'), stubborn = outcome === 'stubborn';
if (process.env.FAKE_PID) fs.appendFileSync(process.env.FAKE_PID, process.pid + '\\n');
let thread = '01a1e7f0-4eed-73b1-a0d8-95f2058b1876', turn = null, turns = 0, labels = [];
const out = (...m) => process.stdout.write(m.map((x) => JSON.stringify(x) + '\\n').join(''));
const said = (text) => ({ type: 'agentMessage', id: 'msg_' + turns, text, phase: 'final_answer' });
const complete = (status, items) => out({ method: 'turn/completed', params: { threadId: thread, turn: { id: turn, items, status, error: null } } });
process.on('SIGTERM', () => { if (!stubborn) process.exit(0); });
const rl = readline.createInterface({ input: process.stdin });
rl.on('close', () => { if (stubborn) setInterval(() => {}, 1000); else process.exit(0); });
rl.on('line', (line) => {
  const m = JSON.parse(line);
  if (m.method === 'initialize') out({ id: m.id, result: { userAgent: 'fixture' } });
  else if (m.method === 'thread/start') out({ id: m.id, result: { thread: { id: thread }, model: 'gpt-6.1-sol', modelProvider: 'openai' } });
  else if (m.method === 'thread/resume') out({ id: m.id, result: { thread: { id: outcome === 'mismatch' ? '01a1e7f0-0000-0000-0000-000000000000' : m.params.threadId } } });
  else if (m.method === 'turn/start') {
    turn = 'turn_' + (++turns);
    out({ id: m.id, result: { turn: { id: turn, status: 'inProgress', items: [], error: null } } });
    const text = m.params.input[0].text;
    if (/request_user_input/.test(text)) {
      if (capability === 'capture' && outcome === 'mismatch') { complete('completed', [said('Which label: alpha or bravo?')]); return; }
      labels = ['alpha', 'bravo'];
      out({ method: 'item/tool/requestUserInput', id: 0, params: { threadId: thread, turnId: turn, itemId: 'call_0', questions: [{ id: 'probe', header: 'Probe', question: 'Which label does the probe choose?', isOther: true, isSecret: false, options: labels.map((label) => ({ label })) }], isBlocking: false, autoResolutionMs: null } });
    } else if (/probe-msg-[0-9a-f]{8}/.test(text)) complete('completed', [said(outcome === 'mismatch' && capability === 'notice' ? 'Nothing to quote.' : text.match(/probe-msg-[0-9a-f]{8}/)[0])]);
    else complete('completed', [said('READY')]);
  } else if (m.id === 0 && !m.method) {
    out({ method: 'serverRequest/resolved', params: { threadId: thread, requestId: 0 } });
    const chosen = m.result.answers.probe.answers[0], label = outcome === 'mismatch' ? labels.find((l) => l !== chosen) : chosen;
    const item = said('PROBE=' + label);
    out({ method: 'item/completed', params: { threadId: thread, turnId: turn, item } });
    complete('completed', [item]);
  } else if (m.method === 'turn/interrupt') {
    out({ id: m.id, result: {} });
    complete(outcome === 'mismatch' ? 'completed' : 'interrupted', []);
    out({ method: 'serverRequest/resolved', params: { threadId: thread, requestId: 0 } });
  }
});
`;

/** A project with the fixture Codex client first on PATH (and nothing named claude). */
function codexProject(t) {
  const p = project(t);
  const bin = p.env.PATH.split(delimiter)[0];
  rmSync(join(bin, 'claude'));
  writeFileSync(join(bin, 'codex'), FAKE_CODEX, { mode: 0o755 });
  return { ...p, bin, env: { ...p.env, FAKE_VERSION: CODEX_VERSION } };
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

test('the codex probes record only what they observed', async (t) => {
  const evidence = { capture: /item\/tool\/requestUserInput 0 arrived on thread .*features\.default_mode_request_user_input/, answer: /answered request 0 with (alpha|bravo).*serverRequest\/resolved after it.*final message "PROBE=\1"/,
    notice: /a new turn on the same thread .* carrying Morse message probe-msg-[0-9a-f]{8} quoted it/, wake: /a replacement child resumed thread \S+ \(thread\/resume\) after the first exited.*quoted it/ };
  const reasons = { capture: /no user-input request arrived .*the turn ended completed saying "Which label: alpha or bravo\?"/, answer: /does not carry the chosen label (alpha|bravo) alone/,
    notice: /the message turn ended completed without quoting probe-msg-[0-9a-f]{8}/, wake: /thread\/resume answered thread 01a1e7f0-0000.*a fresh thread is not a wake/ };
  for (const capability of ['capture', 'answer', 'notice', 'wake']) {
    const p = codexProject(t);
    const missed = await operator(p, ['probe', 'codex', capability, '--wait', '20', '--json'], { FAKE_PROBE: `${capability}:mismatch` });
    assert.equal(missed.status, 1, `${capability} mismatch: ${missed.stdout}`);
    const no = JSON.parse(missed.stdout);
    assert.deepEqual([no.ok, no.mode, no.recorded], [false, 'app-server', null]);
    assert.match(no.reason, reasons[capability]);
    assert.equal(existsSync(qualificationsFile(p.home)), false, `${capability}: a mismatch records nothing`);
    assert.ok(existsSync(join(no.scratch, 'probe', 'events.jsonl')), `${capability}: the mismatch leaves the wire log for a look`);

    const hit = await operator(p, ['probe', 'codex', capability, '--wait', '20'], { FAKE_PROBE: `${capability}:match` });
    assert.equal(hit.status, 0, `${capability} match: ${hit.stdout}`);
    assert.match(hit.stdout, new RegExp(`qualified codex app-server ${capability} for ${CODEX_VERSION}`));
    const rows = readQualifications(p.home);
    assert.deepEqual(rows.map((r) => [r.harness, r.mode, r.capability, r.version, r.source]), [['codex', 'app-server', capability, CODEX_VERSION, 'probe']]);
    assert.match(rows[0].evidence, evidence[capability]);
  }

  // Pause, through the probe's entry point: `writers` stands in for lsof at the process boundary, reporting each fixture
  // app-server by its real pid while it lives, so a check made before the child exited would see it.
  const pausing = async (p, outcome, others = () => []) => {
    const pids = join(p.bin, '..', 'pids');
    const writers = (wt) => [...(existsSync(pids) ? readFileSync(pids, 'utf8').trim().split('\n').map(Number).filter(alive).map((pid) => ({ pid, cwd: wt })) : []), ...others(wt)];
    return runProbe({ harness: 'codex', capability: 'pause', env: { ...p.env, FAKE_PROBE: `pause:${outcome}`, FAKE_PID: pids }, home: p.home, wait: 20, grace: 500, writers });
  };
  const p = codexProject(t);
  for (const [outcome, reason, others] of [['mismatch', /turn turn_1 ended completed, not interrupted/], ['stubborn', /did not exit on stdin closing and SIGTERM: it was killed/],
    ['match', /1 process\(es\) still held the repository as cwd after the child exited \(4321\)/, (wt) => [{ pid: 4321, cwd: wt }]]]) {
    const r = await pausing(p, outcome, others);
    assert.deepEqual([r.ok, r.recorded], [false, null], `pause ${outcome}: ${r.reason}`);
    assert.match(r.reason, reason);
  }
  assert.equal(existsSync(qualificationsFile(p.home)), false, 'no pause mismatch records anything');
  const paused = await pausing(p, 'match');
  assert.equal(paused.ok, true, paused.reason);
  assert.match(paused.evidence, /turn\/interrupt acknowledged; turn turn_1 then completed interrupted; the child exited \(0\) on stdin closing and SIGTERM, no SIGKILL; no process held the repository as cwd/);
  assert.deepEqual(readQualifications(p.home).map((r) => [r.harness, r.mode, r.capability, r.version]), [['codex', 'app-server', 'pause', CODEX_VERSION]]);
});

test('compareCodex: each Codex probe matches only the order it names', () => {
  const ev = (event, message, incarnation = 1) => ({ event, incarnation, message });
  const ask = [{ event: 'probe.thread', thread: 'th' }, { event: 'probe.turn', kind: 'ask', thread: 'th', turn: 't1', incarnation: 1 },
    ev('codex.in', { method: 'item/tool/requestUserInput', id: 0, params: { threadId: 'th', turnId: 't1', questions: [{ id: 'probe', question: 'Which?' }] } })];
  const answered = ev('codex.out', { id: 0, result: { answers: { probe: { answers: ['bravo'] } } } }), resolved = ev('codex.in', { method: 'serverRequest/resolved', params: { requestId: 0 } });
  const done = (status, text) => ev('codex.in', { method: 'turn/completed', params: { turn: { id: 't1', status, items: text ? [{ type: 'agentMessage', text }] : [] } } });
  const sent = { label: 'bravo', others: ['alpha'] };
  assert.equal(compareCodex('answer', [...ask, answered, resolved, done('completed', 'PROBE=bravo')], sent).ok, true);
  assert.match(compareCodex('answer', [...ask, resolved, answered, done('completed', 'PROBE=bravo')], sent).reason, /cleared request 0 before the answer/);
  assert.match(compareCodex('answer', [...ask, answered, resolved, done('completed', 'PROBE=alpha or bravo')], sent).reason, /chosen label bravo alone/);
  assert.match(compareCodex('capture', [{ event: 'probe.error', error: 'no response to initialize' }]).reason, /no thread started.*the probe stopped: no response to initialize/);
  const interrupt = ev('codex.out', { method: 'turn/interrupt', id: 9, params: { turnId: 't1' } }), ack = ev('codex.in', { id: 9, result: {} });
  assert.match(compareCodex('pause', [...ask, done('interrupted'), interrupt, ack]).reason, /had already ended before turn\/interrupt/);
  assert.match(compareCodex('pause', [...ask, interrupt, ev('codex.in', { id: 9, error: { message: 'no such turn' } })]).reason, /not acknowledged: no such turn/);
  const quiet = [{ event: 'codex.exit', incarnation: 1, code: 0, signal: null }, { event: 'probe.writers', writers: [] }];
  assert.equal(compareCodex('pause', [...ask, interrupt, ack, done('interrupted'), ...quiet]).ok, true);
  assert.match(compareCodex('pause', [...ask, interrupt, ack, done('interrupted'), quiet[0]]).reason, /no cwd check ran/);
  const ready = [{ event: 'probe.thread', thread: 'th' }, { event: 'probe.turn', kind: 'ready', thread: 'th', turn: 't1', incarnation: 1 }, done('completed', 'READY')];
  const message = (incarnation) => [{ event: 'probe.turn', kind: 'message', thread: 'th', turn: 't2', incarnation }, ev('codex.in', { method: 'turn/completed', params: { turn: { id: 't2', status: 'completed', items: [{ type: 'agentMessage', text: 'probe-msg-1234abcd' }] } } }, incarnation)];
  const id = { id: 'probe-msg-1234abcd' };
  assert.equal(compareCodex('notice', [...ready, ...message(1)], id).ok, true);
  const resume = [ev('codex.out', { method: 'thread/resume', id: 2, params: { threadId: 'th' } }, 2), { event: 'probe.resumed', thread: 'th' }];
  assert.match(compareCodex('wake', [...ready, ...resume, ...message(2)], id).reason, /first child had not exited when the thread was resumed/, 'a live child answering is a notice, not a wake');
  assert.equal(compareCodex('wake', [...ready, quiet[0], ...resume, ...message(2)], id).ok, true);
  assert.match(compareCodex('notice', [...ready.slice(0, 2), done('completed', 'probe-msg-1234abcd'), ...message(1)], id).reason, /already quoted/);
});
