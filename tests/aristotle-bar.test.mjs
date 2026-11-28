// The inline 🧠 Aristotle control (ops/aristotle_bar.mjs) and the brake adapters (ops/aristotle_brake.mjs): the real
// bar and input decoder run as a child process against a fake Ghostty (tests/fixtures/aristotle-ghostty.mjs on
// PATH as osascript) over recorded Claude and Codex brake fixtures. No real terminal, Ghostty or provider.
import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { claudeBrake, codexBrake, currentBrake, currentIdentity, decisionsOf, brakeManifest, parseRows, taskIdOf, transcriptIdentity } from '../ops/aristotle_brake.mjs';
import { decodeInput, onButton, render, LABEL, LABEL_CELLS, barCommand, launchCommand } from '../ops/aristotle_bar.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const BAR = resolve('ops/aristotle_bar.mjs'), CLI = resolve('ops/aristotle.mjs'), GHOSTTY = resolve('tests/fixtures/aristotle-ghostty.mjs');
const fixtureRows = (name, wt = '/fixture/wt') => parseRows(readFileSync(resolve(`tests/fixtures/aristotle-brake-${name}.jsonl`), 'utf8').replaceAll('__WT__', wt));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const press = (x, y) => `\x1b[<0;${x};${y}M`, release = (x, y) => `\x1b[<0;${x};${y}m`;

test('AC4 Claude adapter: a pending AskUserQuestion is the brake, an answered one is not, idle prose is never a question', () => {
  const brake = claudeBrake(fixtureRows('claude'));
  assert.equal(brake.id, 'toolu_01'); assert.equal(brake.kind, 'ask');
  assert.equal(brake.text, 'Storage: Which storage should the cache use?');
  assert.deepEqual(brake.options, ['A: retain the file cache', 'B: replace with SQLite']);
  assert.equal(claudeBrake([...fixtureRows('claude'), ...fixtureRows('claude-answered')]), null);
  const prose = rows => [...fixtureRows('claude-answered'), { type: 'assistant', sessionId: 'parent-1', uuid: 'a-3', message: { id: 'msg_03', role: 'assistant', content: [{ type: 'text', text: rows }] } }];
  assert.equal(claudeBrake(prose('Landed. Nothing else to do.')), null);
  assert.deepEqual(claudeBrake(prose('Shall I land it now?')), { id: 'msg_03', kind: 'question', text: 'Shall I land it now?', options: [] });
  assert.deepEqual(transcriptIdentity('claude', fixtureRows('claude', '/wt/x')), { session: 'parent-1', cwd: '/wt/x' });
});

test('AC4 Codex adapter: request_user_input, a turn completed on a question, and idle completion', () => {
  const ask = codexBrake(fixtureRows('codex'));
  assert.equal(ask.id, 'call-ask-1'); assert.deepEqual(ask.options, ['A: retain the file cache', 'B: replace with SQLite']);
  const question = codexBrake(fixtureRows('codex-question'));
  assert.equal(question.id, 'turn-turn-1'); assert.equal(question.kind, 'question'); assert.match(question.text, /Shall I land it\?$/);
  assert.equal(codexBrake(fixtureRows('codex-idle')), null);
  assert.equal(currentBrake('codex', [...fixtureRows('codex'), { type: 'response_item', payload: { type: 'function_call_output', call_id: 'call-ask-1', output: '{}' } }]), null);
  assert.deepEqual(transcriptIdentity('codex', fixtureRows('codex', '/wt/c')), { session: '01a0f000-0000-7000-8000-00000000c0de', cwd: '/wt/c' });
  assert.throws(() => currentBrake('other', []), /provider/);
  assert.deepEqual(decisionsOf('Operator decision (2026-10-20): keep it.\nnot a decision\nAgent decision (2026-10-21, yolo): split it. Why: size.'), [{ date: '2026-10-20', text: 'keep it.' }, { date: '2026-10-21', text: 'split it. Why: size.' }]);
  assert.equal(taskIdOf('feat/nf-mv8rzejaf8x2-aristotle'), 'NF-MV8RZEJAF8X2'); assert.equal(taskIdOf('main'), null);
});

test('AC4 the input decoder reads SGR press and release, motion and keys; the hit box is row 1 within the label', () => {
  assert.deepEqual(decodeInput(`${press(2, 1)}${release(2, 1)}q`), [{ type: 'press', button: 0, x: 2, y: 1, motion: false }, { type: 'release', button: 0, x: 2, y: 1, motion: false }, { type: 'key', key: 'q' }]);
  assert.deepEqual(decodeInput('\x1b[<32;5;1M')[0].motion, true);
  assert.deepEqual(decodeInput('\x1b[A'), []);
  assert.equal(LABEL, '🧠 Aristotle');
  assert.equal(onButton({ x: 1, y: 1 }), true); assert.equal(onButton({ x: LABEL_CELLS, y: 1 }), true);
  assert.equal(onButton({ x: LABEL_CELLS + 1, y: 1 }), false); assert.equal(onButton({ x: 3, y: 2 }), false);
  assert.deepEqual(render({ brake: null, state: 'none', rows: 1, columns: 80 }), ['🧠 Aristotle · no brake']);
  assert.deepEqual(render({ brake: { kind: 'ask', text: 'Which?\nmore' }, state: 'ready', rows: 3, columns: 20 }), ['🧠 Aristotle · quest', 'Which?']);
  assert.equal(render({ brake: { kind: 'ask', text: 'x' }, state: 'ready', rows: 0, columns: 80 }).length, 1);
});

function fixture(t, provider = 'claude') {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'aristotle-bar-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'main'), home = join(root, 'home'), bin = join(root, 'bin'), wt = join(root, 'parent-wt'), ahome = join(root, 'ahome');
  for (const p of [main, home, bin, wt]) mkdirSync(p, { recursive: true });
  adoptFixture(main, { adapter: false, chain: false, backlog: false });
  writeFileSync(join(main, 'README.md'), '# fixture\n');
  const env = { ...withoutOrbitEnv(), PATH: `${bin}:${process.env.PATH}`, HOME: home, ORBIT_ARISTOTLE_HOME: ahome, ORBIT_MAIN: main, ORBIT_ARISTOTLE_ORBIT: '/opt/orbit/bin/orbit', ARISTOTLE_GHOSTTY_STATE: join(root, 'ghostty.json'), ARISTOTLE_GHOSTTY_LOG: join(root, 'ghostty.jsonl'), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }; // path-allow: git inspects the scratch repository behind the fake osascript
  spawnSync('git', ['init', '-q', '-b', 'staging', main], { env }); hermeticGit(main, { env });
  writeFileSync(join(bin, 'osascript'), `#!/bin/sh\nexec '${process.execPath}' '${GHOSTTY}' "$@"\n`, { mode: 0o755 });
  const terminals = ids => writeFileSync(env.ARISTOTLE_GHOSTTY_STATE, JSON.stringify({ terminals: ids, next: 1 }));
  const live = () => JSON.parse(readFileSync(env.ARISTOTLE_GHOSTTY_STATE, 'utf8')).terminals;
  terminals(['parent-term']);
  const transcript = join(root, `parent-${provider}.jsonl`);
  writeFileSync(transcript, readFileSync(resolve(`tests/fixtures/aristotle-brake-${provider}.jsonl`), 'utf8').replaceAll('__WT__', wt));
  const ghostty = () => existsSync(env.ARISTOTLE_GHOSTTY_LOG) ? readFileSync(env.ARISTOTLE_GHOSTTY_LOG, 'utf8').trim().split('\n').map(JSON.parse) : []; // safety-allow: the bar runs the ghostty stand-in under spawnSync, so it has exited before the event a reader follows
  const session = provider === 'claude' ? 'parent-1' : '01a0f000-0000-7000-8000-00000000c0de';
  return { root, main, home, env, wt, ahome, transcript, terminals, live, ghostty, session, provider };
}
const run = (f, args, env = f.env) => spawnExited(process.execPath, [BAR, ...args], { cwd: f.main, env, encoding: 'utf8', timeout: 30000 });

/** The bar as a child process; events are its stderr JSON lines. */
function startBar(f, extra = [], { bin = BAR, env = f.env } = {}) {
  const sizeFile = join(f.root, 'size.txt'); writeFileSync(sizeFile, '3x80');
  const child = spawn(process.execPath, [bin, 'bar', '--provider', f.provider, '--parent-terminal', 'parent-term', '--parent-session', f.session, '--transcript', f.transcript, '--worktree', f.wt, '--poll-ms', '100', '--size-file', sizeFile, ...extra], { cwd: f.main, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const events = []; let stdout = '', stderr = '';
  child.stdout.on('data', d => { stdout += d; });
  child.stderr.on('data', d => { stderr += d; for (const line of String(d).split('\n').filter(Boolean)) { try { events.push(JSON.parse(line)); } catch { /* a plain message */ } } });
  const until = async (predicate, ms = 10000) => { const end = Date.now() + ms; while (Date.now() < end) { const hit = events.find(predicate); if (hit) return hit; await sleep(20); } throw new Error(`no event matched; events: ${JSON.stringify(events)}\nstderr: ${stderr}`); };
  const exit = new Promise(done => child.on('close', done));
  return { child, events, until, exit, sizeFile, out: () => stdout, err: () => stderr };
}

for (const provider of ['claude', 'codex']) {
  test(`AC4 ${provider}: one press/release on the button launches once per brake; row, emoji, outside and repeated clicks behave`, async t => {
    const f = fixture(t, provider);
    const bar = startBar(f, [], { bin: CLI });
    const first = await bar.until(e => e.event === 'render');
    assert.equal(first.state, 'ready'); assert.deepEqual([first.rows, first.columns], [3, 80]); assert.match(first.lines[0], /^🧠 Aristotle · question waiting/); assert.match(first.lines[1], /Which storage/);
    assert.match(bar.out(), /\x1b\[\?1000h\x1b\[\?1006h/);
    bar.child.stdin.write(press(3, 2) + release(3, 2));
    await bar.until(e => e.event === 'ignored' && e.y === 2);
    bar.child.stdin.write(press(LABEL_CELLS + 1, 1) + release(LABEL_CELLS + 1, 1));
    await bar.until(e => e.event === 'ignored' && e.x === LABEL_CELLS + 1);
    bar.child.stdin.write(release(2, 1));
    await bar.until(e => e.event === 'ignored' && /without a press/.test(e.reason));
    assert.equal(bar.events.filter(e => e.event === 'launch').length, 0);
    bar.child.stdin.write(press(1, 1) + release(1, 1));
    const launch = await bar.until(e => e.event === 'launch');
    assert.equal(launch.parent.session, f.session); assert.match(launch.manifest, new RegExp(`^${f.ahome}/brakes/parent-term-`));
    const manifest = JSON.parse(readFileSync(launch.manifest, 'utf8'));
    assert.deepEqual(manifest.brake.options, ['A: retain the file cache', 'B: replace with SQLite']); assert.equal(manifest.terminal, 'parent-term'); assert.equal(manifest.worktree, f.wt);
    const tabs = f.ghostty().filter(g => g.kind === 'tab');
    assert.equal(tabs.length, 1); assert.equal(tabs[0].cwd, f.main); assert.match(tabs[0].command, new RegExp(`'/opt/orbit/bin/orbit' aristotle --brake '${launch.manifest}'${provider === 'codex' ? ' --codex' : ''}\\n$`));
    assert.ok(!f.ghostty().some(g => g.kind === 'unknown'));
    bar.child.stdin.write(press(2, 1) + release(2, 1) + press(2, 1) + release(2, 1));
    await bar.until(e => e.event === 'refused' && /already launched/.test(e.reason));
    assert.equal(bar.events.filter(e => e.event === 'launch').length, 1, 'a double click launches once');
    assert.equal(f.ghostty().filter(g => g.kind === 'tab').length, 1);
    assert.equal(readFileSync(f.transcript, 'utf8'), readFileSync(resolve(`tests/fixtures/aristotle-brake-${provider}.jsonl`), 'utf8').replaceAll('__WT__', f.wt), 'the parent transcript is read, never written');
    bar.child.stdin.write('q');
    assert.equal(await bar.exit, 0);
    assert.match(bar.out(), /\x1b\[\?1000l\x1b\[\?1006l/);
  });
}

test('AC4 a changed brake launches again with the new identity, a resize re-renders, and a stale session refuses', async t => {
  const f = fixture(t, 'claude');
  const bar = startBar(f);
  await bar.until(e => e.event === 'render' && e.state === 'ready');
  bar.child.stdin.write(press(2, 1) + release(2, 1));
  const first = await bar.until(e => e.event === 'launch');
  assert.equal(first.brake, 'toolu_01');
  writeFileSync(f.transcript, readFileSync(f.transcript, 'utf8') + readFileSync(resolve('tests/fixtures/aristotle-brake-claude-answered.jsonl'), 'utf8').replaceAll('__WT__', f.wt));
  await bar.until(e => e.event === 'render' && e.state === 'none');
  bar.child.stdin.write(press(2, 1) + release(2, 1));
  await bar.until(e => e.event === 'refused' && e.reason === 'no brake');
  const ask = JSON.stringify({ type: 'assistant', sessionId: 'parent-1', cwd: f.wt, uuid: 'a-9', timestamp: '2026-10-20T10:02:00.000Z', message: { id: 'msg_09', role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_09', name: 'AskUserQuestion', input: { questions: [{ question: 'Index now?', header: 'Index', options: [{ label: 'Yes' }, { label: 'Later' }] }] } }] } });
  writeFileSync(f.transcript, readFileSync(f.transcript, 'utf8') + ask + '\n');
  await bar.until(e => e.event === 'render' && e.state === 'ready' && /Index now/.test(e.lines[1] ?? ''));
  writeFileSync(bar.sizeFile, '1x30'); bar.child.kill('SIGWINCH');
  const resized = await bar.until(e => e.event === 'render' && e.rows === 1 && e.columns === 30);
  assert.equal(resized.lines.length, 1);
  bar.child.stdin.write(press(2, 1) + release(2, 1));
  const second = await bar.until(e => e.event === 'launch' && e.brake === 'toolu_09');
  assert.deepEqual(JSON.parse(readFileSync(second.manifest, 'utf8')).brake.options, ['Yes', 'Later']);
  assert.equal(f.ghostty().filter(g => g.kind === 'tab').length, 2);
  bar.child.stdin.write('q'); await bar.exit;
  const stale = startBar(f, ['--parent-session', 'someone-else']);
  const rendered = await stale.until(e => e.event === 'render');
  assert.equal(rendered.state, 'stale');
  stale.child.stdin.write(press(2, 1) + release(2, 1));
  await stale.until(e => e.event === 'refused' && e.reason === 'stale session');
  assert.equal(stale.events.filter(e => e.event === 'launch').length, 0);
  stale.child.stdin.end(); assert.equal(await stale.exit, 0);
});

test('AC4 a destroyed parent tab ends the bar and a click on it cannot launch', async t => {
  const f = fixture(t, 'codex');
  const bar = startBar(f);
  await bar.until(e => e.event === 'render' && e.state === 'ready');
  f.terminals([]);
  bar.child.stdin.write(press(2, 1) + release(2, 1));
  await bar.until(e => e.event === 'refused' && e.reason === 'parent tab gone');
  const end = await bar.until(e => e.event === 'end');
  assert.equal(end.reason, 'parent-gone'); assert.equal(await bar.exit, 2);
  assert.equal(bar.events.filter(e => e.event === 'launch').length, 0);
  assert.equal(f.ghostty().filter(g => g.kind === 'tab').length, 0);
  const polled = startBar(f);
  const gone = await polled.until(e => e.event === 'end');
  assert.equal(gone.reason, 'parent-gone'); assert.equal(await polled.exit, 2);
});

test('AC4 open creates the split once, preserves it when the tab is reused, restores it when the parent tab is recreated, refuses a gone parent', t => {
  const f = fixture(t, 'claude');
  const args = ['open', '--provider', 'claude', '--parent-terminal', 'parent-term', '--transcript', f.transcript, '--worktree', f.wt];
  const opened = run(f, args);
  assert.equal(opened.status, 0, opened.stderr);
  const first = JSON.parse(opened.stdout);
  assert.equal(first.state, 'opened'); assert.equal(first.split, 'split-1'); assert.deepEqual(first.parent, { provider: 'claude', terminal: 'parent-term', session: 'parent-1' });
  const split = f.ghostty().find(g => g.kind === 'split');
  assert.equal(split.parent, 'parent-term');
  assert.equal(split.command, `${barCommand({ orbit: '/opt/orbit/bin/orbit', provider: 'claude', parentTerminal: 'parent-term', parentSession: 'parent-1', transcript: f.transcript, worktree: f.wt, main: f.main })}\n`);
  assert.match(split.command, /aristotle bar --provider claude --parent-terminal 'parent-term' --parent-session 'parent-1'/);
  const preserved = JSON.parse(run(f, args).stdout);
  assert.equal(preserved.state, 'preserved'); assert.equal(preserved.split, 'split-1');
  assert.equal(f.ghostty().filter(g => g.kind === 'split').length, 1);
  f.terminals(['parent-term']);
  const restored = JSON.parse(run(f, args).stdout);
  assert.equal(restored.state, 'restored'); assert.equal(restored.split, 'split-1'); assert.equal(f.ghostty().filter(g => g.kind === 'split').length, 2);
  assert.equal(JSON.parse(readFileSync(join(f.ahome, 'bars', 'parent-term.json'), 'utf8')).split, 'split-1');
  f.terminals([]);
  const gone = run(f, args);
  assert.equal(gone.status, 1); assert.match(gone.stderr, /parent terminal parent-term is gone/);
  const stale = run(f, [...args, '--parent-session', 'other']);
  assert.equal(stale.status, 1); assert.match(stale.stderr, /stale parent session/);
  assert.equal(run(f, ['open', '--provider', 'claude', '--parent-terminal', 'parent-term']).status, 64);
});

test('AC4 brake-manifest prints or writes the frozen manifest and refuses when nothing is asked', t => {
  const f = fixture(t, 'codex');
  const r = run(f, ['brake-manifest', '--provider', 'codex', '--transcript', f.transcript, '--parent-terminal', 'parent-term']);
  assert.equal(r.status, 0, r.stderr);
  const manifest = JSON.parse(r.stdout);
  assert.equal(manifest.parent.brake, 'call-ask-1'); assert.equal(manifest.parent.session, f.session); assert.equal(manifest.task.title, 'no task'); assert.equal(manifest.pointers[0], f.transcript);
  assert.deepEqual(currentIdentity(manifest), { provider: 'codex', session: f.session, brake: 'call-ask-1' });
  const out = join(f.root, 'm.json');
  assert.equal(run(f, ['brake-manifest', '--provider', 'codex', '--transcript', f.transcript, '--out', out]).status, 0);
  assert.equal(JSON.parse(readFileSync(out, 'utf8')).parent.brake, 'call-ask-1');
  writeFileSync(f.transcript, readFileSync(resolve('tests/fixtures/aristotle-brake-codex-idle.jsonl'), 'utf8').replaceAll('__WT__', f.wt));
  const none = run(f, ['brake-manifest', '--provider', 'codex', '--transcript', f.transcript]);
  assert.equal(none.status, 1); assert.match(none.stderr, /no current brake/);
  assert.throws(() => brakeManifest({ provider: 'claude', transcript: join(f.root, 'missing.jsonl'), main: f.main }), /missing/);
  assert.throws(() => brakeManifest({ provider: 'claude', transcript: 'relative.jsonl', main: f.main }), /absolute/);
  assert.equal(launchCommand({ orbit: '/o', provider: 'codex', manifest: '/m.json', main: '/p' }), "cd '/p' && '/o' aristotle --brake '/m.json' --codex");
  assert.equal(run(f, ['bar', '--provider', 'claude', '--parent-terminal', 'x', '--transcript', f.transcript]).status, 64);
});
