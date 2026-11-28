// EN-MVOFH50MV0LE: role presentation through the public formatter and real CLI/watcher.
// Only process boundaries are doubled; no real Ghostty, agent session, HOME or network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { titleFor } from '../ops/tab_status.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CLI = join(ROOT, 'ops/tab_status.mjs');
const LABEL = 'EN-123456789ABC fixture';
const read = path => existsSync(path) ? readFileSync(path, 'utf8') : '';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

for (const [state, suffix] of [[null, ''], ['idle', ''], ['working', ' ⏳'], ['waiting', ' 🔴 ✋'], ['exited', ' ↩'], ['failed', ' ✗'], ['interrupted', ' ⏸ interrupted']]) {
  test(`role formatter: ${state ?? 'fresh'} has the reviewed suffix and preserves failure/interrupt meaning`, () => {
    for (const [role, title] of [['claude', '🟠 Claude'], ['codex', '🟣 Codex']]) {
      assert.equal(titleFor({ role, badge: '⚪', label: LABEL, state }), title + suffix);
    }
  });
}

test('role formatter: Ops remains fixed in every state', () => {
  for (const state of [null, 'idle', 'working', 'waiting', 'exited', 'failed', 'interrupted', 'done', 'notlanded']) {
    assert.equal(titleFor({ role: 'ops', state, note: 'not landed', label: LABEL }), '🟢 Ops');
  }
});

test('task formatter: omitting role retains task identity and every outcome', () => {
  for (const [state, glyph] of [['working', '⏳'], ['waiting', '🔴 ✋'], ['idle', '○ idle'], ['exited', '○ exited'], ['interrupted', '⏸ interrupted'], ['failed', '✗'], ['done', '✅'], ['notlanded', '📤']]) {
    const note = state === 'notlanded' ? 'not landed · PR #7' : undefined;
    assert.equal(titleFor({ badge: '🟣', label: LABEL, state, note }), ['🟣', glyph, note, LABEL].filter(Boolean).join(' '));
  }
});

test('Ghostty: additional agent tabs still open at the end', () => {
  const settings = read(join(ROOT, 'ghostty/config.ghostty')).split('\n').filter(line => /^\s*window-new-tab-position\s*=/.test(line));
  assert.deepEqual(settings, ['window-new-tab-position = end']);
});

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'agent-glyphs-')));
  const main = join(base, 'main'), home = join(base, 'home'), bin = join(base, 'bin'), sessions = join(base, 'sessions');
  for (const dir of [main, home, bin, sessions]) mkdirSync(dir);
  const focus = join(base, 'focus'), titles = join(base, 'titles'), tty = join(base, 'tty');
  writeFileSync(focus, 'TERM-1');
  writeFileSync(tty, '');
  const env = {
    ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([key]) => !/^(OPS_|AGENT_)/.test(key))),
    HOME: home, PATH: `${bin}:${process.env.PATH}`, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', // path-allow: git reads the scratch checkout for the tab status command
    OPS_CLAUDE_SESSIONS: sessions, OPS_CODEX_SESSIONS: sessions, OPS_TAB_POLL_MS: '30', OPS_TAB_SPEAK: 'off',
    GLYPH_FOCUS: focus, GLYPH_TITLES: titles,
  };
  assert.equal(spawnExited('git', ['init', '-q', '-b', 'staging', main], { env }).status, 0); hermeticGit(main);
  adoptFixture(main);
  const binFile = (name, body) => { const path = join(bin, name); writeFileSync(path, `#!${process.execPath}\n${body}\n`); chmodSync(path, 0o755); };
  binFile('osascript', `const fs = require('fs'); const args = process.argv.slice(2); const script = args.join(' ');
if (script.includes('get id of focused terminal')) { process.stdout.write(fs.readFileSync(process.env.GLYPH_FOCUS, 'utf8')); }
else {
  if (!script.includes('set_tab_title:') || !script.includes('terminal id')) process.exit(2);
  const [term, title] = args.slice(-2);
  if (!['TERM-1', 'TERM-OTHER'].includes(term)) process.exit(1); // vanished/stale id: Ghostty rejects it
  fs.appendFileSync(process.env.GLYPH_TITLES, JSON.stringify({term, title}) + '\\n');
}`);
  binFile('lsof', 'process.exit(0);');
  binFile('ps', 'process.exit(0);');
  binFile('gh', 'process.exit(9);');
  const children = [];
  t.after(async () => {
    for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await Promise.all(children.map(child => child.exitCode === null && child.signalCode === null ? once(child, 'exit') : null));
    rmSync(base, { recursive: true, force: true });
  });
  const applied = () => read(titles).trim().split('\n').filter(Boolean).map(JSON.parse);
  async function waitFor(title) {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      if (applied().some(row => row.title === title)) return applied().findLast(row => row.title === title);
      await sleep(30);
    }
    assert.fail(`missing ${title}: ${read(titles)}`);
  }
  const command = args => spawnExited(process.execPath, [CLI, ...args], { cwd: main, env, encoding: 'utf8' });
  function watch({ role = 'claude', term = 'TERM-1', tool = role, dead = false } = {}) {
    const agent = spawn('sleep', ['60'], { cwd: main, env, stdio: 'ignore' }); children.push(agent);
    const exitFile = join(base, `exit-${agent.pid}`);
    const source = tool === 'claude' ? join(sessions, `${agent.pid}.json`) : (() => {
      const now = new Date();
      const dir = join(sessions, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0'));
      mkdirSync(dir, { recursive: true }); return join(dir, 'rollout-fixture.jsonl');
    })();
    const status = state => {
      if (tool === 'claude') writeFileSync(source, JSON.stringify({ pid: agent.pid, kind: 'interactive', status: { working: 'busy' }[state] ?? state }));
      else {
        const event = type => JSON.stringify({ type: 'event_msg', payload: { type } });
        const lines = [JSON.stringify({ type: 'session_meta', payload: { cwd: main, source: 'cli' } })];
        if (state !== 'fresh') lines.push(event('task_started'));
        if (state === 'idle') lines.push(event('task_complete'));
        if (state === 'waiting') lines.push(JSON.stringify({ type: 'response_item', payload: { type: 'function_call', name: 'request_user_input', call_id: 'one' } }));
        writeFileSync(source, lines.join('\n') + '\n');
      }
    };
    status('working');
    const args = ['watch', `--tool=${tool}`, `--role=${role}`, `--shell=${process.pid}`, `--pid=${dead ? 2147483647 : agent.pid}`, `--cwd=${main}`, `--exit-file=${exitFile}`, `--tty=${tty}`];
    if (term !== undefined && term !== null) args.push(`--term=${term}`);
    const child = spawn(process.execPath, [CLI, ...args], { cwd: main, env, stdio: ['ignore', 'ignore', 'pipe'] }); children.push(child);
    let stderr = ''; child.stderr.on('data', chunk => { stderr += chunk; });
    const exited = once(child, 'exit').then(([code]) => { assert.equal(code, 0, stderr); });
    exited.catch(() => {});
    return { agent, status, source, exitFile, exited };
  }
  return { base, main, env, binFile, focus, applied, waitFor, command, watch, tty };
}

test('role CLI: a returned view has an arrow; unknown role is refused', t => {
  const fx = fixture(t);
  const result = fx.command(['title', '--role=codex', '--state=exited']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '🟣 Codex ↩\n');
  const bad = fx.command(['title', '--role=unknown', '--state=exited']);
  assert.equal(bad.status, 2);
  assert.equal(bad.stdout, '');
});

for (const [role, title] of [['claude', '🟠 Claude'], ['codex', '🟣 Codex']]) {
  test(`role watcher: ${role} follows working/waiting/idle/exited and stays pinned after focus changes`, { timeout: 30000 }, async t => {
    const fx = fixture(t), w = fx.watch({ role });
    await fx.waitFor(`${title} ⏳`);
    writeFileSync(fx.focus, 'TERM-OTHER');
    w.status('waiting'); await fx.waitFor(`${title} 🔴 ✋`);
    w.status('idle'); await fx.waitFor(title);
    writeFileSync(w.exitFile, '0'); await w.exited;
    assert.deepEqual(fx.applied(), [' ⏳', ' 🔴 ✋', '', ' ↩'].map(suffix => ({ term: 'TERM-1', title: title + suffix })));
    assert.equal(read(fx.tty), '\x07\x07\x07', 'waiting, idle after work, exit retain bell cues');
  });
}

for (const [code, suffix] of [[1, '✗'], [130, '⏸ interrupted']]) {
  test(`role watcher: exit ${code} is not an ordinary view exit`, { timeout: 20000 }, async t => {
    const fx = fixture(t), w = fx.watch();
    await fx.waitFor('🟠 Claude ⏳');
    writeFileSync(w.exitFile, String(code)); await w.exited;
    assert.equal(fx.applied().at(-1).title, `🟠 Claude ${suffix}`);
  });
}

for (const term of [null, '', 'STALE']) {
  test(`role watcher: ${term === null ? 'missing' : term || 'empty'} terminal ID cannot retitle the focused tab`, { timeout: 10000 }, async t => {
    const fx = fixture(t), w = fx.watch({ term });
    writeFileSync(w.exitFile, '0'); await w.exited;
    assert.deepEqual(fx.applied(), []);
  });
}

test('role watcher: vanished agent without an exit record cannot announce a view exit', { timeout: 10000 }, async t => {
  const fx = fixture(t), w = fx.watch({ dead: true });
  await w.exited;
  assert.deepEqual(fx.applied(), []);
});

test('role watcher: a vanished session source keeps its own title and never borrows another session', { timeout: 20000 }, async t => {
  const fx = fixture(t), w = fx.watch();
  await fx.waitFor('🟠 Claude ⏳');
  rmSync(w.source);
  writeFileSync(join(fx.base, 'sessions', '999.json'), JSON.stringify({ status: 'waiting' }));
  writeFileSync(fx.focus, 'TERM-OTHER');
  await sleep(250);
  assert.deepEqual(fx.applied(), [{ term: 'TERM-1', title: '🟠 Claude ⏳' }]);
  writeFileSync(w.exitFile, '1'); await w.exited;
  assert.deepEqual(fx.applied(), [{ term: 'TERM-1', title: '🟠 Claude ⏳' }, { term: 'TERM-1', title: '🟠 Claude ✗' }]);
});
