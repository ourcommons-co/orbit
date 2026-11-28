// orbit aristotle (ops/aristotle.mjs) run as a child process on a scratch adopted project with a temporary HOME,
// a fake provider at the process boundary (tests/fixtures/aristotle-provider.mjs) and the real session host.
// Fixture pattern: tests/ops-einstein.test.mjs; tree assertions compare per-path listings, not one digest.
import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { exited } from './helpers/probe.mjs';
import { projectSlug } from '../plugin/lib/claude-paths.mjs';
import { brakeManifest } from '../ops/aristotle_brake.mjs';
import { aristotleHome, voiceReadiness, planSession, chatDigest, CONVERSATION_BYTES } from '../ops/aristotle.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const CLI = resolve('ops/aristotle.mjs'), ORBIT = resolve('bin/orbit');
const PROVIDER = resolve('tests/fixtures/aristotle-provider.mjs');
const WORKER = resolve('tests/fixtures/aristotle-worker.mjs'), PLAYER = resolve('tests/fixtures/aristotle-player.mjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Per-path listing of a tree: size, mtime and content hash, so a failure names the path that changed. */
function listing(dir, skip = []) {
  const out = {};
  const walk = d => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); const rel = relative(dir, p); if (skip.some(s => rel === s || rel.startsWith(`${s}/`))) continue; if (e.isDirectory()) walk(p); else if (e.isFile()) { const st = statSync(p); out[rel] = `${st.size}:${st.mtimeMs}:${createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 16)}`; } } };
  if (existsSync(dir)) walk(dir);
  return out;
}

function fixture(t, { backlog = true } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-aristotle-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'main'), wt = join(root, 'wt'), ideas = join(root, 'ideas'), home = join(root, 'home'), ahome = join(root, 'ahome'), bin = join(root, 'bin');
  for (const p of [join(main, 'docs'), join(main, 'bin'), wt, ideas, home, bin]) mkdirSync(p, { recursive: true });
  writeFileSync(join(main, 'docs', 'OPS.md'), '# Ops\n\n## tabs\nThe watcher pins the terminal id.\n');
  writeFileSync(join(main, 'README.md'), '# Fixture project\n');
  writeFileSync(join(main, '.gitignore'), '.orbit/\n');
  const extra = { paths: { worktrees: wt, ideas } };
  if (backlog) {
    mkdirSync(join(main, 'backlog', 'archive'), { recursive: true });
    writeFileSync(join(main, 'backlog', 'README.md'), 'Backlog\n');
    writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\nexec node '${resolve('ops/backlog_cli.mjs')}' "$@"\n`, { mode: 0o755 });
    extra.backlog = { dir: 'backlog', cli: 'bin/backlog' };
  }
  adoptFixture(main, { adapter: false, chain: false, backlog: false, extra });
  const env = { ...withoutOrbitEnv(), PATH: `${bin}:${process.env.PATH}`, HOME: home, ORBIT_ARISTOTLE_HOME: ahome, ORBIT_IDEAS: ideas, ORBIT_MAIN: main, ORBIT_ARISTOTLE_VOICE: 'off', ORBIT_ARISTOTLE_TURN_MS: '20000', GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' }; // path-allow: git and node run the scratch backlog and worktree commands
  delete env.NO_COLOR; delete env.FORCE_COLOR;
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\nname = Fixture\nemail = fixture@example.invalid\n[commit]\ngpgsign = false\n[init]\ndefaultBranch = staging\n');
  const git = (...args) => { const r = spawnExited('git', args, { cwd: main, env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'staging'); hermeticGit(main, { env }); git('add', '.'); git('commit', '-qm', 'fixture');
  const origin = join(root, 'origin.git'); spawnSync('git', ['init', '--bare', '-q', origin], { env }); hermeticGit(origin, { env }); git('remote', 'add', 'origin', origin); git('push', '-q', 'origin', 'staging');
  for (const tool of ['claude', 'codex']) writeFileSync(join(bin, tool), `#!/bin/sh\nexec '${process.execPath}' '${PROVIDER}' "$@"\n`, { mode: 0o755 });
  const memory = join(home, '.claude', 'projects', projectSlug(main), 'memory'); mkdirSync(memory, { recursive: true }); writeFileSync(join(memory, 'MEMORY.md'), '# Existing index\n');
  const neutral = join(ahome, 'neutral');
  const script = body => { mkdirSync(neutral, { recursive: true }); writeFileSync(join(neutral, 'fake-script.json'), JSON.stringify(body)); };
  const log = () => existsSync(join(neutral, 'provider-log.jsonl')) ? readFileSync(join(neutral, 'provider-log.jsonl'), 'utf8').trim().split('\n').map(JSON.parse) : []; // safety-allow: the provider stand-in ran under spawnSync, so it has exited before the read
  return { root, main, wt, ideas, home, ahome, bin, env, git, memory, neutral, script, log, aristotle: join(ideas, 'aristotle') };
}
const run = (f, args, { input = '', env = f.env, cwd = f.main, bin = process.execPath, argv = [CLI] } = {}) => spawnExited(bin, [...argv, ...args], { cwd, env, input, encoding: 'utf8', timeout: 90000 });
function qualify(f, provider = 'claude') {
  const r = run(f, ['qualify', ...(provider === 'codex' ? ['--codex'] : [])]);
  assert.equal(r.status, 0, r.stderr);
  const file = join(f.ahome, `qualification-${provider}.json`), receipt = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(receipt.verdict, 'review-required'); assert.equal(receipt.version, 'fixture 1'); assert.equal(receipt.sentinelUnchanged, true);
  writeFileSync(file, JSON.stringify({ ...receipt, verdict: 'qualified' }));
  rmSync(join(f.neutral, 'provider-log.jsonl'), { force: true });
  return receipt;
}
const report = stdout => JSON.parse(stdout.slice(stdout.indexOf('{\n')));

test('AC2 dry-run for both providers prints the launch, mode, context bounds and voice readiness, starts nothing and leaves the trees unchanged', t => {
  const f = fixture(t);
  const before = listing(f.root);
  for (const provider of ['claude', 'codex']) {
    const r = run(f, ['--dry-run', '--provider', provider]);
    assert.equal(r.status, 0, r.stderr);
    const plan = JSON.parse(r.stdout);
    assert.equal(plan.dryRun, true); assert.equal(plan.provider, provider); assert.equal(plan.mode, 'baseline');
    assert.equal(plan.launch.cwd, join(f.ahome, 'neutral')); assert.equal(plan.launch.fresh, true); assert.equal(plan.launch.resume, null); assert.equal(plan.launch.fork, null);
    assert.ok(!plan.launch.argv.some(a => /--resume|--fork-session|^fork$|dangerously/.test(a)));
    if (provider === 'claude') { assert.ok(plan.launch.argv.includes('--strict-mcp-config')); assert.equal(plan.launch.argv[plan.launch.argv.indexOf('--permission-mode') + 1], 'dontAsk'); assert.equal(plan.launch.argv[plan.launch.argv.indexOf('--tools') + 1], ''); assert.ok(plan.launch.argv.includes('stream-json')); }
    else { assert.equal(plan.launch.argv[0], 'exec'); assert.ok(plan.launch.argv.includes('--ignore-user-config')); assert.ok(plan.launch.argv.includes('approval_policy="never"')); assert.ok(plan.launch.argv.includes('--json')); }
    assert.ok(plan.contextBounds.digestBytes > 0 && plan.contextBounds.digestBytes <= 65536);
    assert.equal(plan.contextBounds.conversationBytes, CONVERSATION_BYTES); assert.equal(plan.contextBounds.sourceReadBytes, 65536);
    assert.ok(plan.contextBounds.sources >= plan.contextBounds.recordFiles + 5);
    assert.deepEqual(plan.voice, { state: 'off', detail: 'ORBIT_ARISTOTLE_VOICE=off' });
    assert.equal(plan.qualification.present, false); assert.match(plan.session.id, /^\d{4}-\d{2}-\d{2}-baseline-[a-f0-9]{4}$/);
  }
  assert.deepEqual(listing(f.root), before);
  assert.deepEqual(f.log(), []);
  assert.equal(existsSync(f.aristotle), false);
});

test('AC2 the orbit entry point reaches the launcher and a wrong argument is a usage error', t => {
  const f = fixture(t);
  const r = run(f, ['aristotle', '--dry-run'], { bin: ORBIT, argv: [] });
  assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).mode, 'baseline');
  assert.equal(run(f, ['--bogus']).status, 64);
  assert.equal(run(f, ['lecture']).status, 64);
});

test('AC3 voice readiness: a missing worker is a setup state, a configured worker is ready, off is off', t => {
  const f = fixture(t);
  const setup = voiceReadiness({ env: { ...f.env, ORBIT_ARISTOTLE_VOICE: undefined }, ops: join(f.root, 'no-ops') });
  assert.equal(setup.state, 'setup'); assert.match(setup.detail, /docs\/ARISTOTLE-VOICE\.md/); assert.equal(setup.worker, null);
  const ready = voiceReadiness({ env: { ...f.env, ORBIT_ARISTOTLE_VOICE: undefined, ORBIT_ARISTOTLE_WORKER: JSON.stringify([process.execPath, WORKER, 'ok']) } });
  assert.equal(ready.state, 'ready'); assert.deepEqual(ready.worker, [process.execPath, WORKER, 'ok']);
  assert.throws(() => voiceReadiness({ env: { ...f.env, ORBIT_ARISTOTLE_VOICE: undefined, ORBIT_ARISTOTLE_WORKER: '"not an array"' } }), /JSON array/);
  const r = run(f, ['--dry-run'], { env: { ...f.env, ORBIT_ARISTOTLE_VOICE: undefined } });
  assert.equal(JSON.parse(r.stdout).voice.state, 'setup');
});

test('AC2 an unqualified provider is refused before any provider start or session directory', t => {
  const f = fixture(t);
  const r = run(f, [], { input: '/done\n' });
  assert.equal(r.status, 1); assert.match(r.stderr, /qualification required.*orbit aristotle qualify/);
  assert.deepEqual(f.log(), []); assert.equal(existsSync(join(f.ahome, 'neutral')), false);
  qualify(f);
  writeFileSync(join(f.ahome, 'qualification-claude.json'), JSON.stringify({ ...JSON.parse(readFileSync(join(f.ahome, 'qualification-claude.json'), 'utf8')), version: 'fixture 0' }));
  const stale = run(f, [], { input: '/done\n' });
  assert.equal(stale.status, 1); assert.match(stale.stderr, /version changed/);
  assert.equal(f.log().length, 0, 'the version check asks --version only');
});

test('AC2 qualify runs the real probe path, writes a review-required receipt and refuses to replace a reviewed one without --force', t => {
  const f = fixture(t);
  const receipt = qualify(f, 'codex');
  assert.ok(/^[a-f0-9]{64}$/.test(receipt.profileHash)); assert.equal(receipt.provider, 'codex');
  const refused = run(f, ['qualify', '--codex']);
  assert.equal(refused.status, 1); assert.match(refused.stderr, /--force/);
  assert.equal(run(f, ['qualify', '--codex', '--force']).status, 0);
  assert.equal(JSON.parse(readFileSync(join(f.ahome, 'qualification-codex.json'), 'utf8')).verdict, 'review-required');
});

for (const provider of ['claude', 'codex']) {
  test(`AC2/AC5 a ${provider} chat is fresh, bounded and confined; /done persists the lesson, queues memory and shows the next mode`, t => {
    const f = fixture(t);
    qualify(f, provider);
    f.script({ memory: true, keepPrompt: true });
    const mainBefore = listing(f.main), wtBefore = listing(f.wt), trees = f.git('worktree', 'list', '--porcelain');
    const r = run(f, provider === 'codex' ? ['--codex'] : [], { input: 'What does the watcher pin?\n\n/done\n' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /🧠 Reply 1\./); assert.match(r.stdout, /🧠 Reply 2\./);
    const out = report(r.stdout);
    assert.equal(out.state, 'finished'); assert.equal(out.published, 1); assert.deepEqual(out.profileSections.missing, []); assert.equal(out.answer, null);
    const log = f.log();
    assert.equal(log.length, 3, 'opening turn, the question, the finishing turn');
    for (const row of log) {
      assert.equal(row.cwd, join(f.ahome, 'neutral')); assert.equal(row.home, f.home); assert.equal(row.yolo, null); assert.equal(row.permission, null); assert.deepEqual(row.aristotleEnv, []);
      assert.ok(!row.argv.some(a => /--resume|--fork-session|^fork$/.test(a)));
      if (provider === 'claude') { assert.equal(row.argv[row.argv.indexOf('--permission-mode') + 1], 'dontAsk'); assert.equal(row.argv[row.argv.indexOf('--tools') + 1], ''); assert.ok(row.argv.includes('--strict-mcp-config')); assert.match(row.argv[row.argv.indexOf('--session-id') + 1], /^[0-9a-f-]{36}$/); }
      else { assert.equal(row.argv[0], 'exec'); assert.ok(row.argv.includes('--ignore-user-config')); assert.equal(row.codexHome, join(f.home, '.codex')); }
      assert.ok(row.promptBytes < 65536 + CONVERSATION_BYTES + 32768);
    }
    if (provider === 'claude') assert.notEqual(log[0].argv[log[0].argv.indexOf('--session-id') + 1], log[1].argv[log[1].argv.indexOf('--session-id') + 1]);
    assert.match(log[0].prompt, /You are ARISTOTLE/); assert.match(log[0].prompt, /Named sources: /);
    assert.match(log[1].prompt, /Operator: What does the watcher pin\?/);
    assert.match(log[2].prompt, /The operator is finished/);
    assert.deepEqual(listing(f.main), mainBefore); assert.deepEqual(listing(f.wt), wtBefore); assert.equal(f.git('worktree', 'list', '--porcelain'), trees);
    const profile = readFileSync(join(f.aristotle, 'PROFILE.md'), 'utf8');
    assert.match(profile, /## Quiz history/); assert.match(profile, /\| Watcher \| ops\/tab_status\.mjs \| L2 \|/);
    const notes = readdirSync(join(f.aristotle, 'notes'));
    assert.equal(notes.length, 1); assert.match(notes[0], /^\d{4}-\d{2}-\d{2}-baseline-[a-f0-9]{4}\.md$/);
    assert.match(readFileSync(join(f.memory, 'MEMORY.inbox.md'), 'utf8'), /Aristotle lesson/);
    assert.equal(readFileSync(join(f.memory, 'MEMORY.md'), 'utf8'), '# Existing index\n');
    assert.equal(existsSync(join(f.aristotle, 'snapshots')) && readdirSync(join(f.aristotle, 'snapshots')).length > 0, false, 'snapshots are removed on finish');
    assert.equal(existsSync(join(f.ahome, 'live')) && readdirSync(join(f.ahome, 'live')).length > 0, false);
    const next = run(f, ['--dry-run', '--provider', provider]);
    assert.equal(JSON.parse(next.stdout).mode, 'chat');
    assert.equal(f.log().length, 3, 'the dry-run started no provider');
  });
}

test('AC2 the second session reads the profile, the newest note and a critique beside it, and names stale areas from git', t => {
  const f = fixture(t);
  qualify(f);
  f.script({});
  assert.equal(run(f, [], { input: '/done\n' }).status, 0);
  const note = readdirSync(join(f.aristotle, 'notes'))[0];
  writeFileSync(join(f.aristotle, 'notes', note.replace(/\.md$/, '.socrates-codex.md')), 'Claim 1 cites a line that does not exist.\n');
  const profile = readFileSync(join(f.aristotle, 'PROFILE.md'), 'utf8').replace(/\| L2 \| \d{4}-\d{2}-\d{2} \|/, '| L2 | 2020-01-01 |');
  writeFileSync(join(f.aristotle, 'PROFILE.md'), profile);
  mkdirSync(join(f.main, 'ops'), { recursive: true }); writeFileSync(join(f.main, 'ops', 'tab_status.mjs'), '// changed\n'); f.git('add', 'ops'); f.git('commit', '-qm', 'touch the watcher');
  const plan = JSON.parse(run(f, ['--dry-run']).stdout);
  assert.equal(plan.mode, 'chat'); assert.deepEqual(plan.stale, ['Watcher']); assert.equal(plan.contextBounds.staleAreas, 1);
  rmSync(join(f.neutral, 'provider-log.jsonl'), { force: true });
  f.script({ keepPrompt: true });
  assert.equal(run(f, [], { input: '/done\n' }).status, 0);
  const prompt = f.log()[0].prompt;
  assert.match(prompt, /## Mode: chat/); assert.match(prompt, /Socrates critique beside it \(codex\)/); assert.match(prompt, /- Watcher \(checked 2020-01-01\): 1 commit/);
  assert.match(prompt, /Learner profile:\n# Learner profile/); assert.match(prompt, /critique-codex/);
});

for (const [name, concurrent] of [
  ['AC3 completed prose passes through the listening formatter and the session audio; /stop clears the queued utterance', false],
  ['a concurrent audio session cache does not fail the cleanup check', true],
]) {
  test(name, async t => {
    const f = fixture(t);
    qualify(f);
    f.script({});
    const audioTmp = join(f.root, 'audio-tmp');
    mkdirSync(audioTmp);
    const workerLog = join(f.root, 'worker.jsonl'), playerLog = join(f.root, 'player.jsonl');
    const env = { ...f.env, TMPDIR: audioTmp, ORBIT_ARISTOTLE_VOICE: undefined, ORBIT_ARISTOTLE_WORKER: JSON.stringify([process.execPath, WORKER, 'ok', workerLog]), ORBIT_ARISTOTLE_PLAYER: JSON.stringify([process.execPath, PLAYER, playerLog]) };
    delete env.ORBIT_ARISTOTLE_VOICE;
    writeFileSync(`${playerLog}.hold`, 'hold');
    const child = spawn(process.execPath, [CLI], { cwd: f.main, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', d => { stdout += d; }); child.stderr.on('data', d => { stderr += d; });
    const until = Date.now() + 20000;
    while (!existsSync(playerLog) && Date.now() < until) await sleep(20);
    assert.ok(existsSync(playerLog), stderr);
    assert.match(stderr, /voice ready/);
    assert.equal(readdirSync(audioTmp).filter(n => n.startsWith('orbit-aristotle-audio-')).length, 1, 'the session created its audio cache in its own temporary directory');
    let foreign;
    if (concurrent) {
      foreign = mkdtempSync(join(tmpdir(), 'orbit-aristotle-audio-'));
      t.after(() => rmSync(foreign, { recursive: true, force: true }));
    }
    child.stdin.write('/stop\n');
    // /stop ends the held player: wait for that process (its pid is in its start record) to be gone, not for a pause.
    const player = JSON.parse(readFileSync(playerLog, 'utf8').split('\n')[0]).pid;
    for (let i = 0; i < 250 && !exited(player); i++) await sleep(20);
    assert.ok(exited(player), `/stop ended the held player ${player}`);
    rmSync(`${playerLog}.hold`, { force: true });
    child.stdin.write('/done\n'); child.stdin.end();
    const code = await new Promise(done => child.on('close', done));
    assert.equal(code, 0, stderr);
    const spoken = readFileSync(workerLog, 'utf8').trim().split('\n').map(l => JSON.parse(l).text).join(' ');
    assert.match(spoken, /long identifier omitted/); assert.match(spoken, /unresolved task identifier/); assert.match(spoken, /ops tab status mjs/);
    assert.doesNotMatch(spoken, /1234567890abcdef|NF-AAAAAAAAAAAA|ops\/tab_status\.mjs/);
    const played = readFileSync(playerLog, 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(played[0].event, 'start'); assert.ok(!played.some((p, i) => i === 1 && p.event === 'end'), 'the held first utterance was stopped, not finished');
    assert.match(stdout, /"state": "finished"/);
    assert.deepEqual(readdirSync(audioTmp).filter(n => n.startsWith('orbit-aristotle-audio-')), [], 'the audio cache is removed');
    if (concurrent) assert.ok(existsSync(foreign), 'the concurrent session cache is still present');
  });
}

function parentFixture(f, provider = 'claude') {
  const tree = join(f.root, 'parent-tree');
  const minted = spawnExited(process.execPath, [resolve('ops/backlog_cli.mjs'), 'new', 'Cache storage'], { cwd: f.main, env: f.env, encoding: 'utf8' });
  assert.equal(minted.status, 0, minted.stderr);
  const [taskId, taskFile] = minted.stdout.trim().split('\t');
  writeFileSync(join(f.main, taskFile), readFileSync(join(f.main, taskFile), 'utf8') + '\nOperator decision (2026-10-20): keep the file cache until the index lands.\n');
  f.git('add', 'backlog'); f.git('commit', '-qm', 'mint the cache task');
  const branch = `feat/${taskId.toLowerCase()}-cache`;
  f.git('worktree', 'add', '-q', '-b', branch, tree); f.git('worktree', 'lock', '--reason', 'fixture parent', tree);
  writeFileSync(join(tree, 'cache.md'), 'changed\n'); spawnSync('git', ['-C', tree, 'add', '.'], { env: f.env }); spawnSync('git', ['-C', tree, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'cache'], { env: f.env });
  const transcript = join(f.root, `parent-${provider}.jsonl`);
  writeFileSync(transcript, readFileSync(resolve(`tests/fixtures/aristotle-brake-${provider}.jsonl`), 'utf8').replaceAll('__WT__', tree));
  const handoff = join(f.home, '.claude', 'projects', projectSlug(tree), 'handoff.md'); mkdirSync(join(handoff, '..'), { recursive: true }); writeFileSync(handoff, '# Parent handoff\n');
  const manifest = brakeManifest({ provider, transcript, main: f.main, project: loadProject(f.main, { home: f.home }), env: f.env });
  const file = join(f.root, `brake-${provider}.json`); writeFileSync(file, JSON.stringify(manifest));
  return { tree, transcript, handoff, manifest, file, taskId, branch };
}

for (const provider of ['claude', 'codex']) {
  test(`AC5 a ${provider} brake session is fed the digest, opens with the recap and hands back an addressed answer package without touching the parent`, t => {
    const f = fixture(t);
    qualify(f, provider);
    const p = parentFixture(f, provider);
    assert.deepEqual(p.manifest.brake.options, ['A: retain the file cache', 'B: replace with SQLite']); assert.equal(p.manifest.branch, p.branch);
    assert.equal(p.manifest.task.title, `${p.taskId} Cache storage`); assert.deepEqual(p.manifest.task.decisions, [{ date: '2026-10-20', text: 'keep the file cache until the index lands.' }]);
    assert.match(p.manifest.diffStat, /cache\.md/);
    const before = { transcript: readFileSync(p.transcript, 'utf8'), handoff: readFileSync(p.handoff, 'utf8'), trees: f.git('worktree', 'list', '--porcelain'), tree: listing(p.tree, ['.git']) };
    f.script({ answer: true, decisions: ['A: retain the file cache'], keepPrompt: true });
    const dry = JSON.parse(run(f, ['--dry-run', '--brake', p.file, '--provider', provider]).stdout);
    assert.equal(dry.mode, 'brake'); assert.equal(dry.brake.parent.session, p.manifest.parent.session); assert.equal(dry.brake.options, 2); assert.match(dry.session.id, new RegExp(`-brake-${p.taskId.toLowerCase()}-cache-storage-[a-f0-9]{4}$`));
    const r = run(f, ['--brake', p.file, '--provider', provider], { input: '/done\n' });
    assert.equal(r.status, 0, r.stderr);
    const out = report(r.stdout);
    assert.equal(out.answer.state, 'answer-ready'); assert.equal(out.answer.delivery, 'manual transfer'); assert.deepEqual(out.answer.parent, p.manifest.parent); assert.deepEqual(out.answer.decisions, ['A: retain the file cache']);
    assert.match(r.stderr, /nothing was typed into it/);
    const prompt = f.log()[0].prompt;
    assert.match(prompt, /## Brake recap/); assert.match(prompt, /Open with the brake recap now/); assert.match(prompt, /A: retain the file cache/); assert.match(prompt, /historical evidence/); assert.match(prompt, /keep the file cache until the index lands/);
    assert.match(prompt, provider === 'claude' ? /You are IMPLEMENTER\. Choose the cache storage/ : /Choose the cache storage\./);
    assert.equal(readFileSync(p.transcript, 'utf8'), before.transcript); assert.equal(readFileSync(p.handoff, 'utf8'), before.handoff);
    assert.equal(f.git('worktree', 'list', '--porcelain'), before.trees); assert.deepEqual(listing(p.tree, ['.git']), before.tree);
    assert.ok(!f.log().some(row => row.argv.some(a => /--resume|--fork-session|^fork$/.test(a))));
    assert.notEqual(f.log()[0].argv[f.log()[0].argv.indexOf('--session-id') + 1], p.manifest.parent.session);
  });
}

test('AC5 a changed brake refuses the handback, --drop-answer keeps the lesson, and repeat finish is idempotent', t => {
  const f = fixture(t);
  qualify(f);
  const p = parentFixture(f);
  f.script({ answer: true, proposeAt: 0, memory: true });
  const r = run(f, ['--brake', p.file], { input: '/quit\n' });
  assert.equal(r.status, 1); assert.match(r.stderr, /Proposals left pending.*orbit aristotle finish --session (\S+)/);
  const id = /finish --session (\S+)/.exec(r.stderr)[1];
  writeFileSync(p.transcript, readFileSync(p.transcript, 'utf8') + readFileSync(resolve('tests/fixtures/aristotle-brake-claude-answered.jsonl'), 'utf8').replaceAll('__WT__', p.tree));
  const stale = run(f, ['finish', '--session', id]);
  assert.equal(stale.status, 1); assert.match(stale.stderr, /stale|mismatch/); assert.match(stale.stderr, /--drop-answer/);
  assert.equal(existsSync(join(f.aristotle, 'PROFILE.md')), false);
  const kept = run(f, ['finish', '--session', id, '--drop-answer']);
  assert.equal(kept.status, 0, kept.stderr);
  const out = report(kept.stdout);
  assert.equal(out.state, 'finished'); assert.equal(out.answer, null); assert.equal(out.published, 1);
  assert.ok(existsSync(join(f.aristotle, 'PROFILE.md')));
  const inbox = readFileSync(join(f.memory, 'MEMORY.inbox.md'), 'utf8');
  const again = run(f, ['finish', '--session', id]);
  assert.equal(again.status, 0, again.stderr); assert.equal(report(again.stdout).published, 1);
  assert.equal(readFileSync(join(f.memory, 'MEMORY.inbox.md'), 'utf8'), inbox);
  assert.equal(run(f, ['finish', '--session', 'no-such-session']).status, 1);
  assert.equal(run(f, ['finish']).status, 64);
});

test('AC5 a refused inbox leaves the finish pending and retryable; a profile conflict is refused rather than overwritten', t => {
  const f = fixture(t);
  qualify(f);
  f.script({ memory: true, proposeAt: 0 });
  const refusing = join(f.root, 'refuse'); writeFileSync(refusing, '#!/bin/sh\necho unavailable >&2\nexit 2\n', { mode: 0o755 });
  const r = run(f, [], { input: '/done\n', env: { ...f.env, ORBIT_ARISTOTLE_ORBIT: refusing } });
  assert.equal(r.status, 1); assert.match(r.stderr, /inbox refused/); assert.match(r.stderr, /Retry with: orbit aristotle finish --session/);
  const id = /finish --session (\S+)/.exec(r.stderr)[1];
  assert.equal(JSON.parse(readFileSync(join(f.ahome, 'neutral', id, 'finish.json'), 'utf8')).state, 'pending');
  assert.equal(existsSync(join(f.memory, 'MEMORY.inbox.md')), false);
  assert.equal(run(f, ['finish', '--session', id]).status, 0);
  assert.ok(existsSync(join(f.memory, 'MEMORY.inbox.md')));
  rmSync(join(f.neutral, 'provider-log.jsonl'), { force: true });
  const pending = run(f, [], { input: '/quit\n' });
  assert.equal(pending.status, 1);
  const second = /finish --session (\S+)/.exec(pending.stderr)[1];
  writeFileSync(join(f.aristotle, 'PROFILE.md'), '# Edited by another session\n');
  const conflict = run(f, ['finish', '--session', second]);
  assert.equal(conflict.status, 1); assert.match(conflict.stderr, /profile conflict/);
  assert.equal(readFileSync(join(f.aristotle, 'PROFILE.md'), 'utf8'), '# Edited by another session\n');
});

test('AC2 a provider failure ends the session with its proposals pending and no finish', t => {
  const f = fixture(t);
  qualify(f);
  f.script({ fail: true });
  const r = run(f, [], { input: '/done\n' });
  assert.equal(r.status, 1); assert.match(r.stderr, /provider exited 3/);
  assert.equal(existsSync(join(f.aristotle, 'PROFILE.md')), false);
});

test('AC7 a project with no backlog and no design map plans a baseline from docs and git alone', t => {
  const f = fixture(t, { backlog: false });
  const plan = planSession({ provider: 'claude', main: f.main, project: loadProject(f.main, { home: f.home }), ideas: f.ideas, home: f.home, env: f.env });
  assert.equal(plan.mode, 'baseline');
  assert.match(plan.brief, /no backlog folder is configured, so the record is the docs and the git log alone/);
  assert.doesNotMatch(plan.brief, /Design map:/);
  assert.deepEqual([...new Set(plan.record.files.map(r => r.kind))], ['docs']);
  assert.match(plan.record.snapshots.unlanded, /no backlog is configured/);
  assert.match(plan.record.snapshots['git-log'], /fixture/);
  assert.equal(plan.digest.parent.session, 'none');
  assert.equal(chatDigest({ provider: 'codex', mode: 'chat', landed: 'not-a-sha' }).bytes > 0, true);
  assert.equal(aristotleHome({ env: { HOME: '/h' } }), '/h/.orbit/aristotle');
  assert.throws(() => planSession({ provider: 'other', main: f.main, project: {}, ideas: f.ideas, home: f.home }), /provider/);
});

test('AC5 stop signals the live session and reports when none is live', t => {
  const f = fixture(t);
  assert.equal(run(f, ['stop']).status, 1);
  mkdirSync(join(f.ahome, 'live'), { recursive: true }); writeFileSync(join(f.ahome, 'live', 'x.json'), JSON.stringify({ pid: 999999999, session: 'x' }));
  const r = run(f, ['stop']);
  assert.equal(r.status, 0); assert.match(r.stderr, /is gone/);
});
