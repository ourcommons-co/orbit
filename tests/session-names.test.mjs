import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { operatorHelp } from '../lib/operator-help.mjs';
import {
  allocateName,
  bindSession,
  identifySelf,
  listSessions,
  nativeKeyOf,
  readStore,
  reserveSession,
  resolveProjectState,
  resumeSession,
  SESSION_NAME_RE,
  SessionStoreError,
  showSession,
  withdrawReservation,
} from '../lib/session-names.mjs';
import { fragmentProblems } from '../ops/changelog.mjs';
import { projectDir } from '../plugin/lib/claude-paths.mjs';
import { acquireHeldLock } from '../plugin/lib/state.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const ORBIT_BIN = resolve('bin/orbit');
const UUID_A = '11111111-2222-4333-8444-555555555551';
const UUID_B = '11111111-2222-4333-8444-555555555552';
const UUID_C = '11111111-2222-4333-8444-555555555553';
const THREAD_A = '01a0f000-0000-7000-8000-000000000011';
const THREAD_B = '01a0f000-0000-7000-8000-000000000012';
const SMALL_VOCAB = { adjectives: ['quiet', 'warm'], nouns: ['fern', 'moss'] };

function makeAdoptedProject(t, { name = 'alpha', worktrees = ['wt-a', 'wt-b'], home = null } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), `orbit-session-${name}-`)));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scratchHome = home ?? join(root, 'home');
  mkdirSync(scratchHome, { recursive: true });
  const env = withoutOrbitEnv(hermeticEnv({
    HOME: scratchHome,
    CLAUDE_CONFIG_DIR: join(scratchHome, '.claude'),
    CODEX_HOME: join(scratchHome, '.codex'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(scratchHome, '.gitconfig'),
    GIT_AUTHOR_NAME: 'Fixture',
    GIT_AUTHOR_EMAIL: 'fixture@localhost.invalid',
    GIT_COMMITTER_NAME: 'Fixture',
    GIT_COMMITTER_EMAIL: 'fixture@localhost.invalid',
  }));
  const main = join(root, name);
  mkdirSync(main, { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main', main], { env }); hermeticGit(main, { env });
  writeFileSync(join(main, 'README.md'), `# ${name}\n`);
  adoptFixture(main, { base: 'main', backlog: false, chain: false, adapter: false, extra: { name } });
  execFileSync('git', ['add', 'README.md', '.orbit/config.json'], { cwd: main, env });
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: main, env });

  const trees = {};
  for (const wt of worktrees) {
    const wtPath = join(root, `${name}-${wt}`);
    execFileSync('git', ['worktree', 'add', '-q', '-b', `feat/${wt}`, wtPath, 'main'], { cwd: main, env });
    trees[wt] = realpathSync(wtPath);
  }
  return { root, home: scratchHome, main: realpathSync(main), trees, env };
}

function writeJsonl(file, ...rows) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
}

function writeClaudeTranscript(store, cwd, nativeId, { sessionId = nativeId, turnCwd = cwd, rows = null } = {}) {
  const file = join(projectDir(cwd, { CLAUDE_CONFIG_DIR: store }), `${nativeId}.jsonl`);
  writeJsonl(file, ...(rows ?? [{ type: 'user', sessionId, cwd: turnCwd, isSidechain: false }]));
  return file;
}

function writeCodexRollout(store, cwd, nativeId, fields = {}) {
  const file = join(store, 'sessions', '2026', '12', '08', `rollout-stamp-${nativeId}.jsonl`);
  writeJsonl(file, { type: 'session_meta', payload: { id: nativeId, cwd, source: 'exec', ...fields } });
  return file;
}

function runOrbit(args, { cwd, env }) {
  return spawnExited(ORBIT_BIN, args, { cwd, env, encoding: 'utf8' });
}

function spawnNodeAsync(script, { cwd, env }) {
  return new Promise((resolveDone, rejectDone) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '', stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', rejectDone);
    child.on('close', (code, signal) => resolveDone({ status: code, signal, stdout, stderr }));
  });
}

test('allocateName resolves two-word collisions and overflows with spoken positive integers on exhaustion', () => {
  const used = new Set();
  const allocated = [];
  for (let i = 0; i < 9; i++) {
    // pickIndex => 0 forces every call to collide on the first base pair before probing/overflowing.
    const name = allocateName(used, { vocabulary: SMALL_VOCAB, pickIndex: () => 0 });
    assert.match(name, SESSION_NAME_RE);
    assert.equal(used.has(name), false);
    used.add(name);
    allocated.push(name);
  }
  assert.deepEqual(allocated, [
    'quiet-fern',
    'quiet-moss',
    'warm-fern',
    'warm-moss',
    'quiet-fern-2',
    'quiet-moss-2',
    'warm-fern-2',
    'warm-moss-2',
    'quiet-fern-3',
  ]);
  assert.throws(() => allocateName(used, { vocabulary: { adjectives: [], nouns: ['fern'] } }), /must not be empty/);
  assert.throws(() => allocateName(used, { vocabulary: { adjectives: ['Bad'], nouns: ['fern'] } }), /lowercase ASCII/);
});

test('two linked worktrees share one private binding store, stable name, resume reuse and handover isolation after exit', async (t) => {
  const fx = makeAdoptedProject(t);
  const wtA = fx.trees['wt-a'], wtB = fx.trees['wt-b'];
  const claudeStore = fx.env.CLAUDE_CONFIG_DIR;
  const transcriptA = writeClaudeTranscript(claudeStore, wtA, UUID_A);
  writeClaudeTranscript(claudeStore, wtA, UUID_B);

  const boundA = await bindSession({
    cwd: wtA,
    env: fx.env,
    provider: 'claude',
    store: claudeStore,
    nativeId: UUID_A,
    sessionCwd: wtA,
    task: 'T-001',
    vocabulary: SMALL_VOCAB,
    pickIndex: () => 0,
  });
  assert.equal(boundA.ok, true);
  assert.equal(boundA.binding.name, 'quiet-fern');
  assert.equal(boundA.binding.status, 'bound');

  // Verify private permissions on shared project state dir (0700) and bindings.json (0600).
  const paths = resolveProjectState({ cwd: wtA, env: fx.env });
  assert.equal(paths.file, resolveProjectState({ cwd: wtB, env: fx.env }).file);
  assert.equal(statSync(paths.sessionsDir).mode & 0o777, 0o700);
  assert.equal(statSync(paths.file).mode & 0o777, 0o600);

  // Linked worktree B sees the exact same name via CLI show and list without entering wtA.
  const showFromB = runOrbit(['session', 'show', 'quiet-fern', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(showFromB.status, 0, showFromB.stderr);
  const shown = JSON.parse(showFromB.stdout);
  assert.equal(shown.ok, true);
  assert.equal(shown.status, 'bound');
  assert.equal(shown.session.name, 'quiet-fern');
  assert.equal(shown.session.nativeId, UUID_A);
  assert.equal(shown.session.cwd, wtA);
  assert.equal(shown.session.task, 'T-001');
  assert.equal(shown.session.evidence.state, 'verified');

  // Explicit resume reuses the verified binding without allocating a new name.
  const resumed = await resumeSession({
    cwd: wtB,
    env: fx.env,
    provider: 'claude',
    store: claudeStore,
    nativeId: UUID_A,
    sessionCwd: wtA,
  });
  assert.equal(resumed.ok, true);
  assert.equal(resumed.reused, true);
  assert.equal(resumed.binding.name, 'quiet-fern');
  assert.deepEqual(readStore(paths).usedNames, ['quiet-fern']);

  // Fresh handover in the same worktree gets a distinct name (forced collision advances quiet-fern -> quiet-moss).
  const handover = await bindSession({
    cwd: wtA,
    env: fx.env,
    provider: 'claude',
    store: claudeStore,
    nativeId: UUID_B,
    sessionCwd: wtA,
    task: 'T-001',
    vocabulary: SMALL_VOCAB,
    pickIndex: () => 0,
  });
  assert.equal(handover.ok, true);
  assert.equal(handover.binding.name, 'quiet-moss');

  // Both sessions keep their separate names after exit; deleting A's transcript preserves A's name without selecting B.
  rmSync(transcriptA);
  const afterExit = runOrbit(['session', 'show', 'quiet-fern', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(afterExit.status, 0, afterExit.stderr);
  const afterExitJson = JSON.parse(afterExit.stdout);
  assert.equal(afterExitJson.status, 'bound');
  assert.equal(afterExitJson.session.nativeId, UUID_A);
  assert.equal(afterExitJson.session.evidence.ok, false);
  assert.equal(afterExitJson.session.evidence.state, 'missing');
  assert.equal(afterExitJson.session.evidence.reason, 'missing-evidence');

  const listFromB = runOrbit(['session', 'list', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(listFromB.status, 0, listFromB.stderr);
  const listed = JSON.parse(listFromB.stdout);
  assert.deepEqual(listed.sessions.map((s) => [s.name, s.nativeId, s.status]), [
    ['quiet-fern', UUID_A, 'bound'],
    ['quiet-moss', UUID_B, 'bound'],
  ]);

  // Plain-text list and show render the spoken name, native ID and evidence state.
  const listPlain = runOrbit(['session', 'list'], { cwd: wtB, env: fx.env });
  assert.equal(listPlain.status, 0, listPlain.stderr);
  assert.match(listPlain.stdout, /quiet-fern\s+bound\s+claude/);
  assert.match(listPlain.stdout, /evidence=missing\(missing-evidence\)/);

  const showPlain = runOrbit(['session', 'show', 'quiet-moss'], { cwd: wtB, env: fx.env });
  assert.equal(showPlain.status, 0, showPlain.stderr);
  assert.match(showPlain.stdout, /name: quiet-moss/);
  assert.match(showPlain.stdout, new RegExp(`native_id: ${UUID_B}`));
  assert.match(showPlain.stdout, /evidence: verified/);
});

test('scoped native keys keep Claude children under different parents and Mirror/Antigravity self distinct', async (t) => {
  const fx = makeAdoptedProject(t);
  const wtA = fx.trees['wt-a'], wtB = fx.trees['wt-b'];
  const claudeStore = fx.env.CLAUDE_CONFIG_DIR;

  // Equal Claude child token under two different parent UUIDs binds two distinct names.
  for (const parentId of [UUID_A, UUID_B]) {
    const sub = join(projectDir(wtA, { CLAUDE_CONFIG_DIR: claudeStore }), parentId, 'subagents', 'agent-child1.jsonl');
    writeJsonl(sub, { type: 'user', sessionId: parentId, cwd: wtA, agentId: 'child1', isSidechain: true });
  }
  const childA = await bindSession({ cwd: wtA, env: fx.env, provider: 'claude', store: claudeStore, nativeId: 'child1', parentId: UUID_A, sessionCwd: wtA });
  const childB = await bindSession({ cwd: wtA, env: fx.env, provider: 'claude', store: claudeStore, nativeId: 'child1', parentId: UUID_B, sessionCwd: wtA });
  assert.equal(childA.ok, true);
  assert.equal(childB.ok, true);
  assert.notEqual(childA.binding.name, childB.binding.name);
  assert.equal(childA.binding.parentId, UUID_A);
  assert.equal(childB.binding.parentId, UUID_B);

  // Mirror launch record + SQLite store verifies and resolves self via ORBIT_MIRROR_RECORD.
  const mirrorConv = '9ba4cdf4c42d442189dd0937d0a62c56';
  const mirrorDb = join(fx.home, '.mirror', 'cli.db');
  mkdirSync(dirname(mirrorDb), { recursive: true });
  const db = new DatabaseSync(mirrorDb);
  t.after(() => db.close());
  db.exec('CREATE TABLE cli_user_messages (conversation_id TEXT, cwd TEXT, model TEXT, sequence INTEGER)');
  db.prepare('INSERT INTO cli_user_messages VALUES (?, ?, ?, ?)').run(mirrorConv, wtA, 'beam', 1);
  const mirrorRecord = join(fx.main, '.orbit', 'mirror', 'wt-a', 'record.json');
  mkdirSync(dirname(mirrorRecord), { recursive: true });
  writeFileSync(mirrorRecord, JSON.stringify({ harness: 'mirror', provider: 'reflection', worktree: wtA, session: mirrorConv, model: 'beam' }));

  const boundMirror = await bindSession({
    cwd: wtA,
    env: fx.env,
    provider: 'mirror',
    store: mirrorDb,
    nativeId: mirrorConv,
    sessionCwd: wtA,
    recordFile: mirrorRecord,
    hostedProvider: 'reflection',
  });
  assert.equal(boundMirror.ok, true);
  const selfMirror = runOrbit(['session', 'self', '--json'], {
    cwd: wtA,
    env: { ...fx.env, ORBIT_MIRROR_RECORD: mirrorRecord },
  });
  assert.equal(selfMirror.status, 0, selfMirror.stderr);
  assert.equal(JSON.parse(selfMirror.stdout).session.name, boundMirror.binding.name);

  // Antigravity dispatch resolves self even before run.json.session is populated once stream binds the reservation.
  const workerHome = join(fx.home, '.orbit', 'router', 'workers', 'google');
  mkdirSync(workerHome, { recursive: true });
  const agyRunDir = join(fx.main, '.orbit', 'dispatch', 'run-agy-1');
  mkdirSync(agyRunDir, { recursive: true });
  writeFileSync(join(agyRunDir, 'run.json'), JSON.stringify({
    id: 'run-agy-1',
    provider: 'antigravity',
    worktree: wtB,
    route: { workerHome },
    session: null,
    sessionLaunchRef: 'dispatch:run-agy-1',
  }));
  writeJsonl(join(agyRunDir, 'events.jsonl'), { event: 'init', conversation_id: UUID_C, init: { cwd: wtB } });
  const agyRes = reserveSession({ cwd: wtB, env: fx.env, launchRef: 'dispatch:run-agy-1', provider: 'antigravity', store: workerHome, sessionCwd: wtB, runDir: agyRunDir });
  assert.equal(agyRes.status, 'pending');
  const agyBound = await bindSession({ cwd: wtB, env: fx.env, launchRef: 'dispatch:run-agy-1', provider: 'antigravity', store: workerHome, nativeId: UUID_C, sessionCwd: wtB, runDir: agyRunDir });
  assert.equal(agyBound.ok, true);
  assert.equal(agyBound.binding.name, agyRes.record.name);

  const selfAgy = runOrbit(['session', 'self', '--json'], {
    cwd: wtB,
    env: { ...fx.env, ORBIT_STATE_DIR: join(fx.main, '.orbit'), ORBIT_DISPATCH_RUN: 'run-agy-1' },
  });
  assert.equal(selfAgy.status, 0, selfAgy.stderr);
  assert.equal(JSON.parse(selfAgy.stdout).status, 'bound');
  assert.equal(JSON.parse(selfAgy.stdout).session.name, agyRes.record.name);
});

test('pending pre-transcript reservations remain distinct from verified bindings before <uuid>.jsonl has a turn', async (t) => {
  const fx = makeAdoptedProject(t);
  const wtA = fx.trees['wt-a'], wtB = fx.trees['wt-b'];
  const claudeStore = fx.env.CLAUDE_CONFIG_DIR;

  // Fresh Claude preallocation / SessionStart before <uuid>.jsonl records any turn.
  const reserved = reserveSession({
    cwd: wtA,
    env: fx.env,
    launchRef: 'dispatch:run-pre-1',
    provider: 'claude',
    store: claudeStore,
    nativeId: UUID_A,
    sessionCwd: wtA,
    task: 'T-PRE',
    vocabulary: SMALL_VOCAB,
    pickIndex: () => 0,
  });
  assert.equal(reserved.ok, true);
  assert.equal(reserved.status, 'pending');
  assert.equal(reserved.record.name, 'quiet-fern');
  assert.equal(reserved.record.nativeKey, null);

  // Snapshot-only file (no user/assistant turn yet) still refuses binding and keeps status pending.
  writeClaudeTranscript(claudeStore, wtA, UUID_A, { rows: [{ type: 'file-history-snapshot' }] });
  const preBind = await bindSession({
    cwd: wtA,
    env: fx.env,
    launchRef: 'dispatch:run-pre-1',
    provider: 'claude',
    store: claudeStore,
    nativeId: UUID_A,
    sessionCwd: wtA,
  });
  assert.equal(preBind.ok, false);
  assert.equal(preBind.status, 'pending');
  assert.equal(preBind.reason, 'missing-evidence');

  // Create headless run.json with preallocated UUID before first turn.
  const runDir = join(fx.main, '.orbit', 'dispatch', 'run-pre-1');
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({
    id: 'run-pre-1',
    provider: 'claude',
    worktree: wtA,
    session: UUID_A,
    sessionLaunchRef: 'dispatch:run-pre-1',
  }));

  // list, show, and self all report explicitly pending (distinct from bound).
  const listRes = runOrbit(['session', 'list', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(listRes.status, 0, listRes.stderr);
  assert.equal(JSON.parse(listRes.stdout).sessions[0].status, 'pending');

  const showRes = runOrbit(['session', 'show', 'quiet-fern', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(showRes.status, 0, showRes.stderr);
  const showPending = JSON.parse(showRes.stdout);
  assert.equal(showPending.status, 'pending');
  assert.equal(showPending.session.evidence.state, 'pending');

  const selfViaRun = runOrbit(['session', 'self', '--json'], {
    cwd: wtA,
    env: { ...fx.env, ORBIT_STATE_DIR: join(fx.main, '.orbit'), ORBIT_DISPATCH_RUN: 'run-pre-1' },
  });
  assert.equal(selfViaRun.status, 0, selfViaRun.stderr);
  assert.equal(JSON.parse(selfViaRun.stdout).status, 'pending');
  assert.equal(JSON.parse(selfViaRun.stdout).session.name, 'quiet-fern');

  const selfViaRef = runOrbit(['session', 'self', '--json'], {
    cwd: wtA,
    env: { ...fx.env, ORBIT_SESSION_LAUNCH_REF: 'dispatch:run-pre-1' },
  });
  assert.equal(selfViaRef.status, 0, selfViaRef.stderr);
  assert.equal(JSON.parse(selfViaRef.stdout).status, 'pending');

  // Once <uuid>.jsonl records a valid turn, bindSession promotes the same reserved name to bound.
  writeClaudeTranscript(claudeStore, wtA, UUID_A);
  const promoted = await bindSession({
    cwd: wtA,
    env: fx.env,
    launchRef: 'dispatch:run-pre-1',
    provider: 'claude',
    store: claudeStore,
    nativeId: UUID_A,
    sessionCwd: wtA,
  });
  assert.equal(promoted.ok, true);
  assert.equal(promoted.status, 'bound');
  assert.equal(promoted.binding.name, 'quiet-fern');

  const showBound = runOrbit(['session', 'show', 'quiet-fern', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(showBound.status, 0, showBound.stderr);
  assert.equal(JSON.parse(showBound.stdout).status, 'bound');

  // Once bound, a bare launch ref alone without provider evidence no longer establishes self.
  const bareRefAfterBind = runOrbit(['session', 'self', '--json'], {
    cwd: wtA,
    env: { ...fx.env, ORBIT_SESSION_LAUNCH_REF: 'dispatch:run-pre-1' },
  });
  assert.equal(bareRefAfterBind.status, 1);
  assert.equal(JSON.parse(bareRefAfterBind.stdout).reason, 'insufficient-caller-evidence');

  // Positive provider evidence (dispatch run.json + verified transcript) resolves self as bound.
  const selfBound = runOrbit(['session', 'self', '--json'], {
    cwd: wtA,
    env: { ...fx.env, ORBIT_STATE_DIR: join(fx.main, '.orbit'), ORBIT_DISPATCH_RUN: 'run-pre-1' },
  });
  assert.equal(selfBound.status, 0, selfBound.stderr);
  assert.equal(JSON.parse(selfBound.stdout).status, 'bound');
  assert.equal(JSON.parse(selfBound.stdout).session.name, 'quiet-fern');

  // Withdrawing an unused pending reservation preserves its spoken name permanently (never recycled).
  const extraRes = reserveSession({ cwd: wtA, env: fx.env, launchRef: 'unused-1', vocabulary: SMALL_VOCAB, pickIndex: () => 0 });
  assert.equal(extraRes.record.name, 'quiet-moss');
  const withdrawn = withdrawReservation({ cwd: wtA, env: fx.env, launchRef: 'unused-1' });
  assert.equal(withdrawn.ok, true);
  assert.equal(withdrawn.status, 'withdrawn');
  const nextRes = reserveSession({ cwd: wtA, env: fx.env, launchRef: 'next-1', vocabulary: SMALL_VOCAB, pickIndex: () => 0 });
  assert.equal(nextRes.record.name, 'warm-fern');
  assert.ok(readStore(resolveProjectState({ cwd: wtA, env: fx.env })).usedNames.includes('quiet-moss'));
});

test('simultaneous binds to one native key converge on one canonical binding without recycling losing names', async (t) => {
  const fx = makeAdoptedProject(t);
  const wtA = fx.trees['wt-a'];
  const codexStore = fx.env.CODEX_HOME;
  writeCodexRollout(codexStore, wtA, THREAD_A);

  // Pre-reserve 6 distinct pending launches (each gets its own published spoken name before discovering THREAD_A).
  const refs = ['race-1', 'race-2', 'race-3', 'race-4', 'race-5', 'race-6'];
  const reservedNames = refs.map((launchRef) => {
    const r = reserveSession({ cwd: wtA, env: fx.env, launchRef, provider: 'codex', store: codexStore, sessionCwd: wtA });
    assert.equal(r.ok, true);
    return r.record.name;
  });
  assert.equal(new Set(reservedNames).size, refs.length);

  // Fire 6 concurrent Node processes simultaneously binding the exact same scoped native key.
  const moduleUrl = new URL('../lib/session-names.mjs', import.meta.url).href;
  const results = await Promise.all(refs.map((launchRef) => spawnNodeAsync(
    `import { bindSession } from ${JSON.stringify(moduleUrl)};
     const r = await bindSession({
       cwd: ${JSON.stringify(wtA)},
       launchRef: ${JSON.stringify(launchRef)},
       provider: 'codex',
       store: ${JSON.stringify(codexStore)},
       nativeId: ${JSON.stringify(THREAD_A)},
       sessionCwd: ${JSON.stringify(wtA)},
     });
     process.stdout.write(JSON.stringify(r));`,
    { cwd: wtA, env: fx.env },
  )));

  const winners = new Set();
  for (const r of results) {
    assert.equal(r.status, 0, r.stderr);
    const parsed = JSON.parse(r.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.status, 'bound');
    winners.add(parsed.binding.name);
  }
  assert.equal(winners.size, 1, 'every concurrent binder must converge on one canonical name');
  const [winnerName] = [...winners];

  const paths = resolveProjectState({ cwd: wtA, env: fx.env });
  const store = readStore(paths);
  const boundRecords = Object.values(store.records).filter((r) => r.status === 'bound');
  const supersededRecords = Object.values(store.records).filter((r) => r.status === 'superseded');
  assert.equal(boundRecords.length, 1);
  assert.equal(boundRecords[0].name, winnerName);
  assert.equal(supersededRecords.length, refs.length - 1);
  for (const loser of supersededRecords) {
    assert.equal(loser.supersededBy, winnerName);
    assert.ok(store.usedNames.includes(loser.name), 'losing name stays permanently reserved');
  }

  // Subsequent allocations with a small vocab containing the losing names never recycle any losing name.
  const [adj, noun] = supersededRecords[0].name.split('-');
  const after = reserveSession({
    cwd: wtA,
    env: fx.env,
    launchRef: 'after-race',
    vocabulary: { adjectives: [adj], nouns: [noun] },
    pickIndex: () => 0,
  });
  assert.equal(after.ok, true);
  assert.equal(after.record.name, `${adj}-${noun}-2`);
});

test('interrupted recoverable-lock reservation and competing pending claims settle deterministically after crash/restart', async (t) => {
  const fx = makeAdoptedProject(t);
  const wtA = fx.trees['wt-a'], wtB = fx.trees['wt-b'];
  const claudeStore = fx.env.CLAUDE_CONFIG_DIR;

  // Two pending launches discover/claim the same preallocated Claude UUID before <uuid>.jsonl has a turn.
  const first = reserveSession({
    cwd: wtA,
    env: fx.env,
    launchRef: 'launch-early',
    provider: 'claude',
    store: claudeStore,
    nativeId: UUID_A,
    sessionCwd: wtA,
    now: new Date('2026-12-08T10:00:00.000Z'),
    vocabulary: SMALL_VOCAB,
    pickIndex: () => 0,
  });
  const second = reserveSession({
    cwd: wtA,
    env: fx.env,
    launchRef: 'launch-late',
    provider: 'claude',
    store: claudeStore,
    nativeId: UUID_A,
    sessionCwd: wtA,
    now: new Date('2026-12-08T10:00:01.000Z'),
    vocabulary: SMALL_VOCAB,
    pickIndex: () => 0,
  });
  assert.equal(first.record.name, 'quiet-fern');
  assert.equal(second.record.name, 'quiet-moss');
  assert.equal(second.contended, true);

  // Before transcript turn / settlement, show, list and self report conflicting claims.
  const conflictShow = runOrbit(['session', 'show', 'quiet-fern', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(conflictShow.status, 1);
  assert.equal(JSON.parse(conflictShow.stdout).status, 'conflict');
  assert.equal(JSON.parse(conflictShow.stdout).reason, 'conflicting-claims');

  const conflictList = runOrbit(['session', 'list', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(conflictList.status, 0);
  assert.deepEqual(JSON.parse(conflictList.stdout).sessions.map((s) => [s.name, s.status]), [
    ['quiet-fern', 'conflict'],
    ['quiet-moss', 'conflict'],
  ]);

  const conflictSelf = runOrbit(['session', 'self', '--json'], {
    cwd: wtA,
    env: { ...fx.env, ORBIT_SESSION_LAUNCH_REF: 'launch-late' },
  });
  assert.equal(conflictSelf.status, 1);
  assert.equal(JSON.parse(conflictSelf.stdout).status, 'conflict');

  // Simulate an interrupted reservation/bind crash: a child acquires bindings.lock via acquireHeldLock and exits dead.
  const paths = resolveProjectState({ cwd: wtA, env: fx.env });
  const stateUrl = new URL('../plugin/lib/state.mjs', import.meta.url).href;
  const deadHolder = await spawnNodeAsync(
    `import { acquireHeldLock } from ${JSON.stringify(stateUrl)};
     acquireHeldLock(${JSON.stringify(paths.lock)});
     process.exit(0);`,
    { cwd: wtA, env: fx.env },
  );
  assert.equal(deadHolder.status, 0, deadHolder.stderr);
  assert.equal(statSync(join(paths.lock, 'holder.json')).isFile(), true, 'abandoned lock remains on disk');

  // Transcript turn arrives; even when the LATER launch recovers first after crash/restart,
  // deterministic settlement picks the earlier reservation (quiet-fern) and settles quiet-moss without recycling it.
  writeClaudeTranscript(claudeStore, wtA, UUID_A);
  const settledByLate = await bindSession({
    cwd: wtA,
    env: fx.env,
    launchRef: 'launch-late',
    provider: 'claude',
    store: claudeStore,
    nativeId: UUID_A,
    sessionCwd: wtA,
    now: new Date('2026-12-08T10:00:05.000Z'),
  });
  assert.equal(settledByLate.ok, true);
  assert.equal(settledByLate.status, 'bound');
  assert.equal(settledByLate.settled, true);
  assert.equal(settledByLate.binding.name, 'quiet-fern');
  assert.deepEqual(settledByLate.supersededNames, ['quiet-moss']);

  // Retrying either launchRef after restart converges idempotently on quiet-fern.
  const retryEarly = await bindSession({ cwd: wtA, env: fx.env, launchRef: 'launch-early', provider: 'claude', store: claudeStore, nativeId: UUID_A, sessionCwd: wtA });
  const retryLate = await bindSession({ cwd: wtA, env: fx.env, launchRef: 'launch-late', provider: 'claude', store: claudeStore, nativeId: UUID_A, sessionCwd: wtA });
  assert.equal(retryEarly.binding.name, 'quiet-fern');
  assert.equal(retryLate.binding.name, 'quiet-fern');

  // Verify losing name is settled (superseded) and never recycled on the next allocation.
  const nextAlloc = reserveSession({
    cwd: wtA,
    env: fx.env,
    launchRef: 'launch-third',
    now: new Date('2026-12-08T10:00:10.000Z'),
    vocabulary: SMALL_VOCAB,
    pickIndex: () => 0,
  });
  assert.equal(nextAlloc.record.name, 'warm-fern');

  const showWinner = runOrbit(['session', 'show', 'quiet-fern', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(showWinner.status, 0, showWinner.stderr);
  assert.equal(JSON.parse(showWinner.stdout).status, 'bound');

  const showLoser = runOrbit(['session', 'show', 'quiet-moss', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(showLoser.status, 0, showLoser.stderr);
  assert.equal(JSON.parse(showLoser.stdout).status, 'superseded');
  assert.equal(JSON.parse(showLoser.stdout).session.supersededBy, 'quiet-fern');

  // Default list omits settled reservations; --all and --status superseded expose them.
  const listDefault = JSON.parse(runOrbit(['session', 'list', '--json'], { cwd: wtB, env: fx.env }).stdout);
  assert.deepEqual(listDefault.sessions.map((s) => [s.name, s.status]), [
    ['quiet-fern', 'bound'],
    ['warm-fern', 'pending'],
  ]);
  assert.deepEqual(listDefault.settled.map((s) => [s.name, s.status]), [['quiet-moss', 'superseded']]);

  const listAll = JSON.parse(runOrbit(['session', 'list', '--all', '--json'], { cwd: wtB, env: fx.env }).stdout);
  assert.equal(listAll.sessions.length, 3);
  const listSuperseded = JSON.parse(runOrbit(['session', 'list', '--status', 'superseded', '--json'], { cwd: wtB, env: fx.env }).stdout);
  assert.deepEqual(listSuperseded.sessions.map((s) => s.name), ['quiet-moss']);
});

test('self refuses cwd alone and distinguishes bound, pending, missing and conflicting evidence', async (t) => {
  const fx = makeAdoptedProject(t);
  const wtA = fx.trees['wt-a'], wtB = fx.trees['wt-b'];
  const codexStore = fx.env.CODEX_HOME;
  const rolloutA = writeCodexRollout(codexStore, wtA, THREAD_A);
  writeCodexRollout(codexStore, wtA, THREAD_B);

  const bound = await bindSession({
    cwd: wtA,
    env: fx.env,
    launchRef: 'codex-a',
    provider: 'codex',
    store: codexStore,
    nativeId: THREAD_A,
    sessionCwd: wtA,
    vocabulary: SMALL_VOCAB,
    pickIndex: () => 0,
  });
  assert.equal(bound.binding.name, 'quiet-fern');

  const pendingB = reserveSession({
    cwd: wtA,
    env: fx.env,
    launchRef: 'codex-b',
    provider: 'codex',
    store: codexStore,
    sessionCwd: wtA,
    vocabulary: SMALL_VOCAB,
    pickIndex: () => 0,
  });
  assert.equal(pendingB.record.name, 'quiet-moss');

  // 1. Refusal via cwd alone (even when wtA has a bound session).
  const cwdOnly = runOrbit(['session', 'self', '--json'], { cwd: wtA, env: fx.env });
  assert.equal(cwdOnly.status, 1);
  assert.equal(JSON.parse(cwdOnly.stdout).status, 'missing');
  assert.equal(JSON.parse(cwdOnly.stdout).reason, 'no-caller-evidence');
  assert.equal(JSON.parse(cwdOnly.stdout).session, null);

  // Plain-text refusal writes diagnostic to stderr and exits 1.
  const cwdOnlyPlain = runOrbit(['session', 'self'], { cwd: wtA, env: fx.env });
  assert.equal(cwdOnlyPlain.status, 1);
  assert.match(cwdOnlyPlain.stderr, /no-caller-evidence/);

  // 2. Bound self via positive Codex thread evidence (including from a nested subdirectory of wtA).
  const nested = join(wtA, 'sub', 'dir');
  mkdirSync(nested, { recursive: true });
  const boundSelf = runOrbit(['session', 'self', '--json'], {
    cwd: nested,
    env: { ...fx.env, CODEX_THREAD_ID: THREAD_A },
  });
  assert.equal(boundSelf.status, 0, boundSelf.stderr);
  const boundSelfJson = JSON.parse(boundSelf.stdout);
  assert.equal(boundSelfJson.status, 'bound');
  assert.equal(boundSelfJson.session.name, 'quiet-fern');
  assert.equal(boundSelfJson.session.nativeId, THREAD_A);

  // Plain-text bound output prints name and native_id.
  const boundSelfPlain = runOrbit(['session', 'self'], {
    cwd: wtA,
    env: { ...fx.env, CODEX_THREAD_ID: THREAD_A },
  });
  assert.equal(boundSelfPlain.status, 0, boundSelfPlain.stderr);
  assert.match(boundSelfPlain.stdout, /name: quiet-fern/);
  assert.match(boundSelfPlain.stdout, new RegExp(`native_id: ${THREAD_A}`));

  // 3. Missing self for an unbound thread ID.
  const unboundSelf = runOrbit(['session', 'self', '--json'], {
    cwd: wtA,
    env: { ...fx.env, CODEX_THREAD_ID: THREAD_B },
  });
  assert.equal(unboundSelf.status, 1);
  assert.equal(JSON.parse(unboundSelf.stdout).status, 'missing');
  assert.equal(JSON.parse(unboundSelf.stdout).reason, 'unbound-session');

  // 4. Stale dispatch run locator pointing to wtA refused when caller is in wtB.
  const runDir = join(fx.main, '.orbit', 'dispatch', 'run-stale');
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({ id: 'run-stale', provider: 'codex', worktree: wtA, session: THREAD_A }));
  const staleSelf = runOrbit(['session', 'self', '--json'], {
    cwd: wtB,
    env: { ...fx.env, ORBIT_STATE_DIR: join(fx.main, '.orbit'), ORBIT_DISPATCH_RUN: 'run-stale' },
  });
  assert.equal(staleSelf.status, 1);
  assert.equal(JSON.parse(staleSelf.stdout).status, 'missing');
  assert.equal(JSON.parse(staleSelf.stdout).reason, 'caller-workspace-mismatch');

  // 5. Conflicting caller evidence (disagreeing provider env vs dispatch run).
  const runDirB = join(fx.main, '.orbit', 'dispatch', 'run-conflict');
  mkdirSync(runDirB, { recursive: true });
  writeFileSync(join(runDirB, 'run.json'), JSON.stringify({ id: 'run-conflict', provider: 'codex', worktree: wtA, session: THREAD_B }));
  const callerConflict = runOrbit(['session', 'self', '--json'], {
    cwd: wtA,
    env: { ...fx.env, CODEX_THREAD_ID: THREAD_A, ORBIT_STATE_DIR: join(fx.main, '.orbit'), ORBIT_DISPATCH_RUN: 'run-conflict' },
  });
  assert.equal(callerConflict.status, 1);
  assert.equal(JSON.parse(callerConflict.stdout).status, 'conflict');
  assert.equal(JSON.parse(callerConflict.stdout).reason, 'conflicting-caller-evidence');

  // 6. Claude ancestor PID positive evidence through module API.
  const claudeStore = fx.env.CLAUDE_CONFIG_DIR;
  writeClaudeTranscript(claudeStore, wtA, UUID_C);
  const claudeBound = await bindSession({
    cwd: wtA,
    env: fx.env,
    provider: 'claude',
    store: claudeStore,
    nativeId: UUID_C,
    sessionCwd: wtA,
  });
  const claudeSelf = await identifySelf({ cwd: wtA, env: fx.env, claudeAncestor: { session: UUID_C, pid: 4242 } });
  assert.equal(claudeSelf.ok, true);
  assert.equal(claudeSelf.status, 'bound');
  assert.equal(claudeSelf.session.name, claudeBound.binding.name);

  // 7. Tampering native rollout metadata yields conflict across show, list and self while preserving the name.
  writeJsonl(rolloutA, { type: 'session_meta', payload: { id: THREAD_A, cwd: wtB, source: 'exec' } });
  const tamperedShow = runOrbit(['session', 'show', 'quiet-fern', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(tamperedShow.status, 1);
  assert.equal(JSON.parse(tamperedShow.stdout).status, 'conflict');
  assert.equal(JSON.parse(tamperedShow.stdout).reason, 'record-mismatch');

  const tamperedSelf = runOrbit(['session', 'self', '--json'], {
    cwd: wtA,
    env: { ...fx.env, CODEX_THREAD_ID: THREAD_A },
  });
  assert.equal(tamperedSelf.status, 1);
  assert.equal(JSON.parse(tamperedSelf.stdout).status, 'conflict');
  assert.equal(JSON.parse(tamperedSelf.stdout).reason, 'record-mismatch');

  const tamperedList = runOrbit(['session', 'list', '--json'], { cwd: wtB, env: fx.env });
  assert.equal(tamperedList.status, 0);
  const listRow = JSON.parse(tamperedList.stdout).sessions.find((s) => s.name === 'quiet-fern');
  assert.equal(listRow.status, 'conflict');
  assert.equal(listRow.reason, 'record-mismatch');
});

test('project scope: foreign-only bare name misses, and identical bare name in two projects resolves strictly to the selected project', async (t) => {
  const projA = makeAdoptedProject(t, { name: 'proj-a', worktrees: ['wt-a'] });
  const projB = makeAdoptedProject(t, { name: 'proj-b', worktrees: ['wt-b'] });
  const wtA = projA.trees['wt-a'], wtB = projB.trees['wt-b'];
  const storeA = projA.env.CLAUDE_CONFIG_DIR, storeB = projB.env.CLAUDE_CONFIG_DIR;

  writeClaudeTranscript(storeA, wtA, UUID_A);
  writeClaudeTranscript(storeB, wtB, UUID_B);
  writeClaudeTranscript(storeB, wtB, UUID_C);

  // Allocate identical bare name `quiet-fern` in BOTH projects, plus a foreign-only name `warm-moss` ONLY in projB.
  const bindA = await bindSession({
    cwd: wtA,
    env: projA.env,
    provider: 'claude',
    store: storeA,
    nativeId: UUID_A,
    sessionCwd: wtA,
    vocabulary: { adjectives: ['quiet'], nouns: ['fern'] },
    pickIndex: () => 0,
  });
  const bindB1 = await bindSession({
    cwd: wtB,
    env: projB.env,
    provider: 'claude',
    store: storeB,
    nativeId: UUID_B,
    sessionCwd: wtB,
    vocabulary: { adjectives: ['quiet'], nouns: ['fern'] },
    pickIndex: () => 0,
  });
  const bindB2 = await bindSession({
    cwd: wtB,
    env: projB.env,
    provider: 'claude',
    store: storeB,
    nativeId: UUID_C,
    sessionCwd: wtB,
    vocabulary: { adjectives: ['warm'], nouns: ['moss'] },
    pickIndex: () => 0,
  });
  assert.equal(bindA.binding.name, 'quiet-fern');
  assert.equal(bindB1.binding.name, 'quiet-fern');
  assert.equal(bindB2.binding.name, 'warm-moss');

  // (a) Foreign-only bare name (`warm-moss`, present only in projB) misses in projA.
  const foreignMiss = runOrbit(['session', 'show', 'warm-moss', '--json'], { cwd: wtA, env: projA.env });
  assert.equal(foreignMiss.status, 1);
  const missJson = JSON.parse(foreignMiss.stdout);
  assert.equal(missJson.ok, false);
  assert.equal(missJson.status, 'missing');
  assert.equal(missJson.reason, 'unknown-name');
  assert.equal(missJson.namespace, join(projA.main, '.orbit'));

  // (b) Identical bare name (`quiet-fern`) resolves strictly to the selected project's native key.
  const showInA = runOrbit(['session', 'show', 'quiet-fern', '--json'], { cwd: wtA, env: projA.env });
  assert.equal(showInA.status, 0, showInA.stderr);
  const jsonA = JSON.parse(showInA.stdout);
  assert.equal(jsonA.namespace, join(projA.main, '.orbit'));
  assert.equal(jsonA.session.nativeId, UUID_A);
  assert.equal(jsonA.session.store, realpathSync(storeA));

  const showInB = runOrbit(['session', 'show', 'quiet-fern', '--json'], { cwd: wtB, env: projB.env });
  assert.equal(showInB.status, 0, showInB.stderr);
  const jsonB = JSON.parse(showInB.stdout);
  assert.equal(jsonB.namespace, join(projB.main, '.orbit'));
  assert.equal(jsonB.session.nativeId, UUID_B);
  assert.equal(jsonB.session.store, realpathSync(storeB));

  // Explicit --project selector switches scope cleanly even when run from the other project's cwd.
  const explicitB = runOrbit(['session', 'show', 'quiet-fern', '--project', projB.main, '--json'], { cwd: wtA, env: projA.env });
  assert.equal(explicitB.status, 0, explicitB.stderr);
  assert.equal(JSON.parse(explicitB.stdout).session.nativeId, UUID_B);
  assert.equal(JSON.parse(explicitB.stdout).namespace, join(projB.main, '.orbit'));
});

test('failure modes: malformed names, unadopted repos, corrupt/symlinked stores, and busy locks refuse cleanly', async (t) => {
  const fx = makeAdoptedProject(t);
  const wtA = fx.trees['wt-a'];

  // Invalid CLI usage and malformed spoken names exit 2.
  for (const args of [
    ['session'],
    ['session', 'unknown-verb'],
    ['session', 'show'],
    ['session', 'show', 'bad_name'],
    ['session', 'show', 'quiet-fern-1'],
    ['session', 'show', '../escape'],
    ['session', 'list', 'extra-arg'],
    ['session', 'self', 'extra-arg'],
    ['session', 'list', '--project', wtA, '--state', join(fx.main, '.orbit')],
  ]) {
    const r = runOrbit(args, { cwd: wtA, env: fx.env });
    assert.equal(r.status, 2, `${args.join(' ')} -> ${r.stdout}${r.stderr}`);
  }

  // Unadopted git repository and non-git directory exit 2.
  const nonGit = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-session-nongit-')));
  t.after(() => rmSync(nonGit, { recursive: true, force: true }));
  assert.equal(runOrbit(['session', 'list'], { cwd: nonGit, env: fx.env }).status, 2);

  const unadopted = join(nonGit, 'plain-git');
  mkdirSync(unadopted);
  execFileSync('git', ['init', '-q', unadopted], { env: fx.env }); hermeticGit(unadopted, { env: fx.env });
  assert.equal(runOrbit(['session', 'list'], { cwd: unadopted, env: fx.env }).status, 2);

  // Empty adopted project prints a clear message on plain list and empty array on --json.
  const emptyList = runOrbit(['session', 'list'], { cwd: wtA, env: fx.env });
  assert.equal(emptyList.status, 0, emptyList.stderr);
  assert.match(emptyList.stdout, /No sessions recorded/);
  assert.deepEqual(JSON.parse(runOrbit(['session', 'list', '--json'], { cwd: wtA, env: fx.env }).stdout).sessions, []);

  // Corrupt JSON in bindings.json is refused with exit 2.
  const paths = resolveProjectState({ cwd: wtA, env: fx.env });
  mkdirSync(paths.sessionsDir, { recursive: true, mode: 0o700 });
  writeFileSync(paths.file, '{not-json', { mode: 0o600 });
  const corrupt = runOrbit(['session', 'list'], { cwd: wtA, env: fx.env });
  assert.equal(corrupt.status, 2);
  assert.match(corrupt.stderr, /invalid JSON/);

  // Invariant violation (duplicate bound nativeKey) is refused with exit 2.
  const dupKey = nativeKeyOf({ provider: 'claude', store: fx.env.CLAUDE_CONFIG_DIR, nativeId: UUID_A });
  writeFileSync(paths.file, JSON.stringify({
    version: 1,
    namespace: paths.stateDir,
    usedNames: ['quiet-fern', 'warm-moss'],
    records: {
      'quiet-fern': { name: 'quiet-fern', status: 'bound', launchRef: 'l1', nativeKey: dupKey, provider: 'claude', store: fx.env.CLAUDE_CONFIG_DIR, nativeId: UUID_A, cwd: wtA, boundAt: '2026-12-08T00:00:00.000Z' },
      'warm-moss': { name: 'warm-moss', status: 'bound', launchRef: 'l2', nativeKey: dupKey, provider: 'claude', store: fx.env.CLAUDE_CONFIG_DIR, nativeId: UUID_A, cwd: wtA, boundAt: '2026-12-08T00:00:01.000Z' },
    },
  }), { mode: 0o600 });
  const dup = runOrbit(['session', 'list'], { cwd: wtA, env: fx.env });
  assert.equal(dup.status, 2);
  assert.match(dup.stderr, /duplicate bound nativeKey/);

  // Symlinked bindings.json is refused as untrusted.
  const decoy = join(nonGit, 'decoy.json');
  writeFileSync(decoy, JSON.stringify({ version: 1, namespace: paths.stateDir, usedNames: [], records: {} }), { mode: 0o600 });
  rmSync(paths.file);
  symlinkSync(decoy, paths.file);
  const linked = runOrbit(['session', 'list'], { cwd: wtA, env: fx.env });
  assert.equal(linked.status, 2);
  assert.match(linked.stderr, /symlink/);
  rmSync(paths.file);

  // Live lock held past waitMs refuses without corrupting store.
  const release = acquireHeldLock(paths.lock);
  try {
    assert.throws(
      () => reserveSession({ cwd: wtA, env: fx.env, launchRef: 'blocked', lockOptions: { waitMs: 30, sleepMs: 5 } }),
      /lock busy:/,
    );
  } finally {
    release();
  }

  // Group-writable bindings.json is refused as untrusted.
  const ok = reserveSession({ cwd: wtA, env: fx.env, launchRef: 'perm-test' });
  assert.equal(ok.ok, true);
  chmodSync(paths.file, 0o664);
  assert.throws(() => readStore(paths), (err) => err instanceof SessionStoreError && err.code === 'untrusted-store');
  chmodSync(paths.file, 0o600);
});

test('CLI help, historical orbit sessions roll-up and adopter changelog fragment are intact', (t) => {
  const scratch = mkdtempSync(join(tmpdir(), 'orbit-session-help-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const env = withoutOrbitEnv(hermeticEnv({ HOME: scratch }));

  for (const args of [['help', 'session'], ['session', '--help']]) {
    const r = runOrbit(args, { cwd: scratch, env });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), operatorHelp('session'));
    assert.match(r.stdout, /orbit session list/);
    assert.match(r.stdout, /orbit session show <name>/);
    assert.match(r.stdout, /orbit session self/);
  }
  assert.match(operatorHelp(), /^orbit session list/m);

  // Existing `orbit sessions` roll-up keeps its historical meaning.
  const rollupHelp = runOrbit(['sessions', '--help'], { cwd: scratch, env });
  assert.equal(rollupHelp.status, 0, rollupHelp.stderr);
  assert.equal(rollupHelp.stdout.trim(), operatorHelp('sessions'));
  assert.match(rollupHelp.stdout, /Summarize recorded agent sessions/);

  // Adopter changelog fragment is valid.
  const fragment = readFileSync(resolve('changelog.d/en-mx5g8fbik237.md'), 'utf8');
  assert.deepEqual(fragmentProblems('en-mx5g8fbik237.md', fragment), []);
  assert.match(fragment, /orbit session list/);
});
