import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnExited } from './helpers/child-status.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { codexAgentsStep } from '../lib/codex-agents.mjs';
import { codexTheme, inputThemeSteps } from '../lib/input-theme.mjs';
import TOML from '@iarna/toml';

const ROOT = join(import.meta.dirname, '..');

test('only the input role is red', () => {
  const tracked = spawnExited('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', env: withoutOrbitEnv() });
  assert.equal(tracked.status, 0, tracked.stderr);
  const violations = [];
  for (const file of tracked.stdout.split('\0').filter(f => /\.(mjs|sh|zsh)$/.test(f) && !f.startsWith('tests/'))) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    // Literal SGR arguments, embedded escapes, and obsolete numeric shell aliases. Semantic FAIL aliases
    // are allowed only when their definitions pass this same scan and the runtime palette parity test.
    const red = /["'](?:\d+;)*(?:31|91)["']|(?:\\(?:033|e|x1b|u001b)|\x1b)\[(?:\d+;)*(?:31|91)(?:;\d+)*m|\bOPS_SGR_(?:\d+_)*(?:31|91)\b/;
    if (red.test(text) || (!/^ops\/style\.(mjs|sh)$/.test(file) && /#f7768e/i.test(text))) violations.push(file);
  }
  assert.deepEqual(violations, [], 'red belongs only to the input role; use fail for failures');
});

const INPUT = '\x1b[38;2;247;118;142m', BOLD_INPUT = '\x1b[1;38;2;247;118;142m';
const FAIL = '\x1b[38;2;255;158;100m';
function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'orbit-colour-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(), HOME: home, FORCE_COLOR: '1', NO_COLOR: '',
    CODEX_HOME: join(home, '.codex'), CLAUDE_CONFIG_DIR: join(home, '.claude'), XDG_CONFIG_HOME: join(home, '.config') };
  return { home, env };
}
function render(t, noColor = false) {
  const { env } = fixture(t);
  const r = spawnExited(process.execPath, ['--input-type=module', '-e', `
    import { spawnExited } from './tests/helpers/child-status.mjs';
    import { renderPanel, runLine } from './ops/chain_watch.mjs';
    import { browserRows, programState, statusDetail } from './ops/program_watch.mjs';
    import { aggregate, renderRows, renderPreview } from './ops/for_you.mjs';
    import { titleFor } from './ops/tab_status.mjs';
    import { drainRows } from './ops/drain_view.mjs';
    import { groupRows } from './ops/menu_sections.mjs';
    import { palette } from './ops/style.mjs';
    const tile = { run: 'fixture', state: 'needs-you', live: true, done: 0, planned: 1, pct: 0, lastAt: 1000 };
    const status = { program: 'fixture', lanes: [], decision: { action: 'wait', hold_until: null },
      budget: { settled: 0, outstanding: 0, remaining: 10 } };
    const source = data => ({ capturedAt: 1000, available: true, data });
    const menu = spawnExited('sh', ['ops/ops_view.sh', 'rows', '0', '0', 'on', '0', '', '2 1', 'stop failure'], { encoding: 'utf8' });
    if (menu.status !== 0) throw new Error(menu.stderr);
    const snapshot = aggregate({ project: '/fixture', agents: source({ agents: [
      { key: 'claude:1', tool: 'claude', cwd: '/fixture', status: 'waiting', started: 1 },
      { key: 'codex:2', tool: 'codex', cwd: '/fixture', status: 'waiting', started: 1 },
      { key: 'codex:3', tool: 'codex', cwd: '/fixture', status: 'failed', started: 1 }
    ] }) }, { now: 1000 });
    console.log(JSON.stringify({
      drains: drainRows([{ d: { id: 'held' }, state: { word: 'needs you' } }, { d: { id: 'failed' }, state: { word: 'unreadable' } }]),
      chain: renderPanel([tile], { at: 1000 }), failedChain: runLine({ ...tile, state: 'stopped', live: false }),
      programs: browserRows([ { id: 'held', state: programState(status) },
        { id: 'failed', state: programState({ error: 'cannot read state' }) } ]),
      programDetail: statusDetail(status),
      attention: renderRows(snapshot),
      overview: renderPreview(snapshot, snapshot.items[0].id, { batchCount: '1 1' }, { now: 1000, height: 24 }),
      home: renderPreview(snapshot, '__home__', { live: { agents: [ { key: 'codex:2', tool: 'codex', cwd: '/fixture', status: 'waiting', started: 1 } ] } }, { now: 1000, height: 40 }),
      waitingTab: titleFor({ role: 'codex', state: 'waiting' }), failedTab: titleFor({ role: 'codex', state: 'failed' }), menu: menu.stdout,
      sections: groupRows(['__home__\thome'], ['__attention__\twaiting'], { palette }).join('\\n'),
    }));
  `], { cwd: ROOT, encoding: 'utf8', env: { ...env, NO_COLOR: noColor ? '1' : '' } });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('needs-you rows and counts use input; failed rows use amber and a cross', t => {
  const out = render(t);
  assert.ok(out.chain.includes(`${BOLD_INPUT}✋ 1 needs you`));
  assert.ok(out.chain.includes(`${BOLD_INPUT}✋ needs you`));
  assert.ok(out.failedChain.includes(`${FAIL}✗ stopped`));
  assert.ok(!out.failedChain.includes(INPUT) && !out.failedChain.includes(BOLD_INPUT));
  const [heldDrain, failedDrain] = out.drains.split('\n');
  assert.ok(heldDrain.includes(INPUT));
  assert.ok(failedDrain.includes(FAIL) && !failedDrain.includes(INPUT));
  const [held, failed] = out.programs.split('\n');
  assert.ok(held.includes(`${INPUT}✋ held`));
  assert.ok(failed.includes(`${FAIL}✗ unreadable`));
  assert.ok(!failed.includes(INPUT));
  assert.match(out.home, /\x1b\[1;38;2;247;118;142m[^\n]*waiting on you/);
  assert.ok(out.programDetail.includes(`${INPUT}✋ needs you`));
  assert.equal(out.attention.split(INPUT).length - 1, 2, 'both waiting providers, never the failed agent');
  assert.ok(out.overview.includes(`${INPUT}✋ 1 needs you`));
  assert.ok(out.menu.split('\n').find(row => row.startsWith('__batch__')).includes(BOLD_INPUT));
  assert.ok(!out.menu.split('\n').find(row => row.startsWith('__mq__')).includes('247;118;142'));
  assert.ok(out.sections.includes(`${BOLD_INPUT}FOR YOU`));
  // Native window titles have no ANSI styling: a red emoji is allowed here only for input.
  assert.equal(out.waitingTab, '🟣 Codex 🔴 ✋');
  assert.equal(out.failedTab, '🟣 Codex ✗');
});

test('NO_COLOR failure mode retains input and failure glyphs without escapes', t => {
  const out = render(t, true);
  for (const value of Object.values(out)) assert.doesNotMatch(value, /\x1b/);
  assert.match(out.chain, /✋ needs you/);
  assert.match(out.failedChain, /✗ stopped/);
  assert.match(out.programs, /✋ held[\s\S]*✗ unreadable/);
});

test('Codex reserves its only red scope for quotes; Ghostty retires both ANSI reds', () => {
  const xml = readFileSync(join(ROOT, 'codex/orbit-input.tmTheme'), 'utf8');
  assert.equal(xml.match(/#f7768e/g)?.length, 1);
  assert.match(xml, /<string>markup.quote.markdown<\/string><key>settings<\/key><dict><key>foreground<\/key><string>#f7768e<\/string>/);
  const config = readFileSync(join(ROOT, 'ghostty/config.ghostty'), 'utf8');
  assert.match(config, /^palette = 1=#ff9e64$/m);
  assert.match(config, /^palette = 9=#e0af68$/m);
});

test('theme writes are idempotent, preserve unrelated settings, and opt-out leaves operator choices alone', t => {
  const { home, env } = fixture(t);
  mkdirSync(env.CLAUDE_CONFIG_DIR); mkdirSync(env.CODEX_HOME);
  const claude = join(env.CLAUDE_CONFIG_DIR, 'settings.json'), codex = join(env.CODEX_HOME, 'config.toml');
  const beforeClaude = '{"theme":"light","model":"chosen","permissions":{"defaultMode":"default"}}\n';
  const beforeCodex = '# keep my comment\nmodel = "chosen"\n[tui]\nnotifications = false\ntheme = "old" # keep this too\n';
  writeFileSync(claude, beforeClaude); writeFileSync(codex, beforeCodex);
  assert.ok(inputThemeSteps({ home, env, check: true }).every(s => s.status === 'would'));
  assert.equal(readFileSync(claude, 'utf8'), beforeClaude); assert.equal(readFileSync(codex, 'utf8'), beforeCodex);
  assert.ok(!existsSync(join(env.CODEX_HOME, 'themes')));
  assert.ok(inputThemeSteps({ home, env }).every(s => s.status === 'set'));
  assert.equal(readFileSync(claude, 'utf8'), beforeClaude);
  assert.ok(!existsSync(join(env.CLAUDE_CONFIG_DIR, 'themes')));
  assert.equal(readFileSync(codex, 'utf8'), beforeCodex.replace('"old"', '"orbit-input"'));
  assert.ok(inputThemeSteps({ home, env }).every(s => s.status === 'ok'));
  assert.equal(readFileSync(`${codex}.orbit-before-input-theme`, 'utf8'), beforeCodex);
  writeFileSync(claude, beforeClaude); writeFileSync(codex, beforeCodex);
  assert.equal(inputThemeSteps({ home, env: { ...env, ORBIT_INPUT_THEME: 'off' } })[0].status, 'ok');
  assert.equal(readFileSync(claude, 'utf8'), beforeClaude); assert.equal(readFileSync(codex, 'utf8'), beforeCodex);
});

test('TOML theme editing handles normal tables and dotted keys and refuses ambiguous or malformed config', () => {
  for (const text of ['', 'model = "chosen"\n[features]\nx = true\n', '[tui]\nnotifications = false\n',
    'tui.theme = "old" # keep\n[tui]\nnotifications = false\n']) {
    const after = codexTheme(text);
    assert.equal(TOML.parse(after).tui.theme, 'orbit-input');
    assert.equal(codexTheme(after), after);
  }
  for (const text of ['[tui\n', 'tui = { theme = "old" }\n', '["tui"]\n"theme" = "old"\n',
    '[tui]\ntheme = "old"\ntheme = "duplicate"\n']) assert.throws(() => codexTheme(text));
});

test('a malformed preference is reported without overwrite or leaking config contents', t => {
  const { home, env } = fixture(t);
  mkdirSync(env.CODEX_HOME);
  const path = join(env.CODEX_HOME, 'config.toml'), malformed = '[tui]\ntheme = "private unfinished value';
  writeFileSync(path, malformed);
  const steps = inputThemeSteps({ home, env });
  assert.ok(steps.some(s => s.step === 'codex-theme' && s.status === 'FAIL'));
  assert.equal(readFileSync(path, 'utf8'), malformed);
  assert.doesNotMatch(JSON.stringify(steps), /private unfinished/);
});

test('Codex receives the qualified decision rule while the Claude hook stays unchanged', t => {
  const { home, env } = fixture(t), project = join(home, 'project');
  mkdirSync(project);
  const init = spawnExited('git', ['init', '-q', project], { env, encoding: 'utf8' }); hermeticGit(project);
  assert.equal(init.status, 0, init.stderr);
  adoptFixture(project);
  const hook = spawnExited(process.execPath, [join(ROOT, 'plugin/hooks/operations-list.mjs')], {
    cwd: project, env, input: JSON.stringify({ cwd: project }), encoding: 'utf8',
  });
  assert.equal(hook.status, 0, hook.stderr);
  const claude = JSON.parse(hook.stdout).hookSpecificOutput.additionalContext;
  assert.equal(codexAgentsStep({ home, orbit: ROOT }).status, 'set');
  const codex = readFileSync(join(home, '.codex/AGENTS.md'), 'utf8');
  for (const text of [codex]) for (const rule of ['background summary', 'options', '(Recommended)',
    'what to reply', 'ONE decision block', 'Use that carrier for nothing else', 'language tag', '```text', '🔴 ❌ 🛑 ⛔ 🚨']) assert.ok(text.includes(rule), rule);
  assert.doesNotMatch(claude, /ONE untagged code fence|no inline backticks anywhere else|Red is for input only/);
  assert.match(codex, /ONE blockquote/);
});
