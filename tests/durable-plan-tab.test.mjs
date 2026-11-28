// AC2 (T-MVYYJT2CVD48): the view in the agent's own tab. Claude's status line keeps ccusage's cache while the plan
// segment refreshes on its own (claude/statusline-throttled.sh); the Codex companion tab (orbit plan view --watch,
// opened by _plan_tab beside the agent's tab) follows the shared observer, honours a resize and ends cleanly; outside
// Ghostty or on an unsupported terminal the fallback is one bounded frame; native status-line items stay optional
// supplements and no Codex status-line config is invented. The zsh wiring is pinned by source and, where zsh exists,
// against a throwaway checkout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { fixture as planFixture, createInput, firstCreate, mutation, actor } from './helpers/durable-plan-fixture.mjs';
import { zshFixture } from './helpers/backlog-zsh-fixture.mjs';

/** The plan fixture with a minimal adopted config the shared observer validates (no backlog CLI to stub). */
function fixture(t, { liveIndex = true } = {}) {
  const f = planFixture(t);
  writeFileSync(join(f.main, '.orbit/config.json'), JSON.stringify({ orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] }, ...(liveIndex ? {} : { backlog: { liveIndex: { enabled: false } } }) }));
  return f;
}

const ROOT = resolve(import.meta.dirname, '..');
const STATUSLINE = join(ROOT, 'claude/statusline-throttled.sh');
const VIEW = join(ROOT, 'ops/durable_plan_view.mjs');
const AGENTS = readFileSync(join(ROOT, 'ops/agents.zsh'), 'utf8');
const NO_ZSH = spawnExited('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here (the CI runner); the source-level tests pin this contract';
const NO_JQ = spawnExited('sh', ['-c', 'command -v jq']).status === 0 ? false : 'jq unavailable';
const NO_SHELLCHECK = spawnExited('sh', ['-c', 'command -v shellcheck']).status === 0 ? false : 'shellcheck unavailable';
const body = (name) => AGENTS.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(`defines ${name}()`);
const parsed = r => { assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function planned(t, options) {
  const f = fixture(t, options);
  const plan = parsed(f.cli(firstCreate, createInput())).plan;
  const advance = (p, steps) => parsed(f.cli(mutation('update', p), { writer: actor, reason: 'progress', steps })).plan;
  return { f, plan, advance };
}

test('the Claude status line composes the plan segment outside the ccusage cache: a revision shows at the next draw while usage stays cached, and the opt-out leaves it out', { skip: NO_JQ }, async t => {
  const { f, plan, advance } = planned(t);
  const bin = join(f.root, 'bin'); mkdirSync(bin);
  const calls = join(f.root, 'ccusage-calls');
  writeFileSync(join(bin, 'ccusage'), `#!/bin/sh\necho call >> ${JSON.stringify(calls)}\ncat >/dev/null\necho "USAGE $(wc -l < ${JSON.stringify(calls)} | tr -d ' ')"\n`); chmodSync(join(bin, 'ccusage'), 0o755);
  const env = { ...f.env, PATH: `${bin}:${f.env.PATH}`, ORBIT_HOME: ROOT, COLUMNS: '100' };
  const input = JSON.stringify({ session_id: 'tab-one', workspace: { current_dir: f.worktree }, cwd: f.worktree });
  const draw = (extra = {}) => { const r = spawnExited('bash', [STATUSLINE], { input, env: { ...env, ...extra }, encoding: 'utf8', timeout: 30000 }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
  let out = draw();
  assert.match(out, /^ccusage: computing\.\.\.\n/); assert.match(out, /\nGoal: Ship the fixture · plan r1 · new plan\n/); assert.match(out, /▶ Build · left: Verify/);
  for (let i = 0; i < 100 && !readFileSync(calls, { flag: 'a+', encoding: 'utf8' }).trim(); i++) await sleep(50);
  out = draw();
  assert.match(out, /^USAGE 1\n/, 'the background refresh landed in the cache');
  advance(plan, [{ id: 'build', text: 'Build', status: 'completed' }, { id: 'verify', text: 'Verify', status: 'in_progress' }]);
  out = draw();
  assert.match(out, /^USAGE 1\n/, 'usage is still the cached line (ccusage refresh lag)');
  assert.match(out, /plan r2 · r1→ \[build\] in_progress→completed · \[verify\] pending→in_progress/, 'the plan segment moved at once');
  assert.match(out, /✓ Build ▶ Verify · left: none/);
  assert.equal(readFileSync(calls, 'utf8').trim().split('\n').length, 1, 'ccusage ran once');
  assert.ok(out.split('\n').every(l => Buffer.byteLength(l) < 400), 'bounded lines');
  assert.ok(!/\x1b\[2J/.test(out));
  const off = draw({ ORBIT_PLAN_STATUSLINE: '0' });
  assert.equal(off, 'USAGE 1\n', 'ORBIT_PLAN_STATUSLINE=0 leaves the segment out');
  const elsewhere = spawnExited('bash', [STATUSLINE], { input: JSON.stringify({ session_id: 'tab-two', workspace: { current_dir: f.other } }), env, encoding: 'utf8' });
  assert.equal(elsewhere.status, 0); assert.ok(!/Goal:|plan:/.test(elsewhere.stdout), 'a worktree without a plan gets no segment');
  const noOrbit = spawnExited('bash', [STATUSLINE], { input, env: { ...env, ORBIT_HOME: '/nonexistent' }, encoding: 'utf8' });
  assert.equal(noOrbit.status, 0); assert.ok(!/Goal:/.test(noOrbit.stdout), 'no Orbit copy found: the usage line alone');
  const src = readFileSync(STATUSLINE, 'utf8');
  assert.match(src, /TTL=300/); assert.match(src, /--once --compact --no-pr/); assert.match(src, /ORBIT_PLAN_STATUSLINE/); assert.match(src, /known_marketplaces\.json/);
  assert.ok(src.indexOf('plan_segment') > src.indexOf('cat "$CACHE"'), 'the segment follows the cached usage line and never gates it');
});

test('the status line script passes shellcheck', { skip: NO_SHELLCHECK }, () => {
  const r = spawnExited('shellcheck', ['-S', 'warning', STATUSLINE], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

/** A watcher of the view: frames are form-feed separated when stdout is not a terminal. */
function watcher(cwd, env, extra = []) {
  const child = spawn(process.execPath, [VIEW, '--watch', '--no-pr', '--width', '70', '--cwd', cwd, ...extra], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', err = ''; const frames = [];
  child.stdout.on('data', b => { out += b; for (;;) { const i = out.indexOf('\f'); if (i < 0) break; frames.push(out.slice(0, i)); out = out.slice(i + 1); } });
  child.stderr.on('data', b => { err += b; });
  const until = (pred, ms = 20000) => new Promise((res, rej) => {
    const started = Date.now();
    const tick = () => { const hit = frames.find(pred); if (hit) return res(hit); if (Date.now() - started > ms) return rej(new Error(`no frame within ${ms} ms; stderr: ${err}; last: ${frames.at(-1)}`)); setTimeout(tick, 50); };
    tick();
  });
  const exit = new Promise(res => child.on('exit', (code, signal) => res({ code, signal })));
  return { child, frames, until, exit, stderr: () => err };
}

test('the companion follows the shared observer: two watchers see a revision, a resize redraws, a signal ends it cleanly, and nothing is drawn over another screen', async t => {
  const { f, plan, advance } = planned(t);
  const env = hermeticEnv({ HOME: f.home, XDG_CONFIG_HOME: join(f.home, '.config'), GIT_CONFIG_NOSYSTEM: '1' });
  const a = watcher(f.worktree, env), b = watcher(f.worktree, env);
  t.after(() => { a.child.kill('SIGKILL'); b.child.kill('SIGKILL'); });
  const first = await a.until(fr => /plan r1/.test(fr));
  assert.match(first, /^Goal: Ship the fixture/m); assert.match(first, /▶ \[build\] Build/); assert.match(first, /q quit · r refresh PR check \(off\)/);
  assert.ok(!/\x1b\[2J|\x1b\[H/.test(first), 'no screen clear when stdout is not a terminal');
  assert.ok(first.split('\n').every(l => [...l].length <= 70), 'the frame fits the width');
  await b.until(fr => /plan r1/.test(fr));
  advance(plan, [{ id: 'build', text: 'Build', status: 'completed' }, { id: 'verify', text: 'Verify', status: 'in_progress' }]);
  const [fa, fb] = await Promise.all([a.until(fr => /plan r2/.test(fr)), b.until(fr => /plan r2/.test(fr))]);
  assert.match(fa, /✓ \[build\] Build/); assert.match(fb, /▶ \[verify\] Verify/);
  assert.match(fa, /\[build\] in_progress→completed/);
  const owner = JSON.parse(spawnExited(process.execPath, [join(ROOT, 'ops/backlog_state.mjs'), 'plan', '--json', '--repo', f.worktree], { env, encoding: 'utf8' }).stdout).owner;
  t.after(() => { try { process.kill(owner.pid, 'SIGTERM'); } catch { /* ended */ } });
  const n = a.frames.length;
  a.child.kill('SIGWINCH');
  await a.until(fr => a.frames.length > n && /frame \d+/.test(fr));
  assert.ok(a.frames.length > n, 'a resize redraws');
  a.child.kill('SIGTERM'); b.child.kill('SIGHUP');
  const [ea, eb] = await Promise.all([a.exit, b.exit]);
  assert.deepEqual([ea, eb], [{ code: 0, signal: null }, { code: 0, signal: null }], 'signals end the companion cleanly');
  assert.equal(a.stderr(), '', 'quietly');
});

test('an unsupported observer falls back to bounded direct reads and says so; a retired plan is shown as retired', async t => {
  // No shared observer: liveIndex disabled in the fixture project refuses the subscription.
  const { f, plan } = planned(t, { liveIndex: false });
  const env = hermeticEnv({ HOME: f.home, XDG_CONFIG_HOME: join(f.home, '.config'), GIT_CONFIG_NOSYSTEM: '1' });
  const w = watcher(f.worktree, env);
  t.after(() => w.child.kill('SIGKILL'));
  const fr = await w.until(x => /plan r1/.test(x));
  assert.match(fr, /^direct bounded reads every 5 s · shared observer unavailable/m);
  parsed(f.cli(mutation('retire', plan), { writer: actor, reason: 'done elsewhere' }));
  const retired = await w.until(x => /r2 retired/.test(x), 15000);
  assert.match(retired, /⚠ retired/);
  w.child.kill('SIGINT');
  assert.deepEqual(await w.exit, { code: 0, signal: null });
});

test('zsh wiring: the companion opens beside the agent tab and keeps focus; outside Ghostty the fallback prints one frame; launches open it only by opt-in; no Codex status-line config is invented', () => {
  const tab = body('_plan_tab');
  assert.match(tab, /_in_ghostty/); assert.match(tab, /new tab in w with configuration/); assert.match(tab, /set_tab_title/); assert.match(tab, /select tab previous/);
  assert.match(tab, /AGENT_ROLE=plan/); assert.match(tab, /orbit plan view --watch/); assert.match(tab, /plan view --once --full --cwd/);
  assert.match(tab, /no companion tab here/);
  assert.ok(!/printf '\\e|\\x1b\[/.test(tab), 'no escape sequence is written over the agent terminal');
  const companion = body('_plan_companion');
  assert.match(companion, /ORBIT_PLAN_PANE == 1/); assert.match(companion, /plan show --json/); assert.match(companion, /_plan_tab/);
  assert.match(body('_agent_launch'), /_plan_companion "\$target"/); assert.match(body('_mirror_run'), /_plan_companion "\$dir"/);
  assert.match(body('wt'), /\$branch == plan \]\]; then _plan_tab/);
  assert.match(readFileSync(join(ROOT, 'lib/operator-help.mjs'), 'utf8'), /wt plan \[<worktree>\]/);
  for (const file of ['codex/config.toml', 'lib/durable-plan-codex-capability.mjs', 'lib/durable-plan-codex.mjs', 'ops/agents.zsh']) {
    assert.ok(!/status_line|statusline|status-line/i.test(readFileSync(join(ROOT, file), 'utf8')), `${file}: no Codex status-line configuration`);
  }
  const docs = readFileSync(join(ROOT, 'docs/OPS-MENU.md'), 'utf8');
  assert.match(docs, /task-progress/); assert.match(docs, /pull-request-number/);
});

test('zsh: outside Ghostty _plan_tab prints the bounded fallback frame for the checkout and names the live command; wt plan routes to it', { skip: NO_ZSH }, t => {
  const z = zshFixture(t);
  const r = z.run('_plan_tab "$ORBIT_MAIN"');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /plan: none for this worktree \(orbit plan create\)/); assert.match(r.stdout, /worktree: main · branch staging/);
  assert.match(r.stdout, /no companion tab here: live view with  orbit plan view --watch/);
  const w = z.run('wt plan "$ORBIT_MAIN"');
  assert.equal(w.status, 0, w.stderr); assert.match(w.stdout, /plan: none for this worktree/);
  const off = z.run('_plan_companion "$ORBIT_MAIN"; print rc=$?');
  assert.equal(off.status, 0, off.stderr); assert.equal(off.stdout.trim(), 'rc=0'); assert.ok(!/plan:/.test(off.stdout), 'without ORBIT_PLAN_PANE=1 a launch opens nothing');
  const syntax = spawnExited('zsh', ['-n', join(ROOT, 'ops/agents.zsh')], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr);
});
