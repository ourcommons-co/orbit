import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const OPS = new URL('../ops/', import.meta.url);
const DIM = '\x1b[38;2;115;122;162m', RESET = '\x1b[0m', UNDIM = '\x1b[22;39m';
const plain = text => text.replace(/\x1b\[[0-9;]*m/g, '');
const moduleUrl = name => JSON.stringify(new URL(`${name}.mjs`, OPS).href);

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ops-contrast-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home'), cwd = join(dir, 'project');
  mkdirSync(home); mkdirSync(cwd);
  const env = { ...withoutOrbitEnv(), HOME: home, OPS_DIR: OPS.pathname, OPS_PROGRESS_TTY: join(dir, 'tty') };
  delete env.NO_COLOR; delete env.FORCE_COLOR;
  const run = (command, args, preferences = {}, input) => spawnExited(command, args, {
    cwd, env: { ...env, ...preferences }, input, encoding: 'utf8', timeout: 15000,
  });
  assert.equal(run('git', ['init', '-q', '-b', 'staging']).status, 0); hermeticGit(cwd);
  adoptFixture(cwd);
  const js = (code, preferences = { FORCE_COLOR: '1' }) => {
    const r = run(process.execPath, ['--input-type=module', '-e', code], preferences);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  return { dir, cwd, run, js };
}

test('AC1: semantic dim and foreground closing resets agree across JavaScript and shell', t => {
  const fx = fixture(t);
  const data = JSON.parse(fx.js(`
    import { palette, roles, reset, undim, paint, sgr } from ${moduleUrl('style')};
    process.stdout.write(JSON.stringify({ hex: palette.dim, dim: roles.dim, reset, undim,
      text: paint('dim', '✓ secondary') + ' ordinary', faint: paint('2', 'literal'),
      faintEnd: sgr('22'), fail: paint('2;38;2;255;158;100', '✗ failed') }));
  `));
  assert.deepEqual(data, { hex: '#737aa2', dim: DIM, reset: RESET, undim: UNDIM,
    text: `${DIM}✓ secondary${RESET} ordinary`, faint: `\x1b[2mliteral${RESET}`,
    faintEnd: '\x1b[22m', fail: `\x1b[2;38;2;255;158;100m✗ failed${RESET}` });
  for (const shell of ['sh', 'bash', 'zsh']) {
    const r = fx.run(shell, ['-c', `. "$OPS_DIR/style.sh"; printf '%s\\0' "$OPS_HEX_DIM" "$OPS_DIM" "$OPS_RESET" "$OPS_UNDIM" "$OPS_SGR_2" "$OPS_SGR_22" "$OPS_DIM_FAIL"; printf '%s' "$OPS_DIM" '✓ secondary' "$OPS_UNDIM" ' ordinary'`], { FORCE_COLOR: '1' });   // a pipe, styled as js() is
    if (r.error?.code === 'ENOENT' && shell === 'zsh') continue;
    assert.equal(r.status, 0, `${shell}: ${r.stderr}`);
    assert.deepEqual(r.stdout.split('\0'), ['#737aa2', DIM, RESET, UNDIM, '\x1b[2m', '\x1b[22m', '\x1b[2;38;2;255;158;100m', `${DIM}✓ secondary${UNDIM} ordinary`]);
  }
});

test('AC1: fzf receives the shared dim colour and unchanged frame colours', t => {
  const fx = fixture(t);
  for (const noColor of ['', '1']) {
    const r = fx.run('bash', ['-c', '. "$OPS_DIR/fzf_style.sh"; fzf() { printf "%s\\n" "$@"; }; ops_fzf --keys "esc back" -- --ghost=find'], { NO_COLOR: noColor });
    assert.equal(r.status, 0, r.stderr);
    const value = r.stdout.split('\n').find(line => line.startsWith('--color=')).slice(8);
    if (noColor) { assert.equal(value, 'bw'); continue; }
    const colors = Object.fromEntries(value.split(',').map(field => field.split(':')));
    for (const role of ['info', 'footer', 'ghost']) assert.equal(colors[role], '#737aa2', role);
    for (const role of ['border', 'separator', 'scrollbar', 'preview-border', 'footer-border']) assert.equal(colors[role], '#3b4261', role);
  }
});

test('AC2: gutters close dim foreground before styled child lines and partial prompts', t => {
  const fx = fixture(t);
  const input = `plain\n\x1b[31m✗ failed${RESET}\nprompt? `;
  const output = fx.js(`
    import { gutter } from ${moduleUrl('activity')};
    process.stdout.write(gutter(${JSON.stringify(input)}, {}, new Date(2026, 9, 26, 12, 4, 1)).out);
  `);
  assert.equal(output, `${DIM}12:04:01${UNDIM} ${DIM}plain${UNDIM}\n         \x1b[31m✗ failed${RESET}\n         prompt? `);
  assert.ok(!output.includes('\x1b[2m'), 'no extra faint effect');
});

test('AC3: styled, plain and piped JavaScript retain the existing colour preference contract', t => {
  const fx = fixture(t);
  for (const [preferences, tty, enabled] of [
    [{}, false, false], [{}, true, true], [{ FORCE_COLOR: '1' }, false, true],
    [{ FORCE_COLOR: '0' }, true, false], [{ FORCE_COLOR: '' }, false, true],
    [{ FORCE_COLOR: '2' }, false, true], [{ NO_COLOR: '', FORCE_COLOR: '1' }, false, true],
    [{ NO_COLOR: '0', FORCE_COLOR: '1' }, true, false],
  ]) {
    const output = fx.js(`
      ${tty ? "Object.defineProperty(process.stdout, 'isTTY', { value: true });" : ''}
      const { roles, undim, reset, glyphs, paint } = await import(${moduleUrl('style')});
      process.stdout.write(roles.bold + roles.dim + glyphs.idle + ' secondary' + undim + ' ordinary' + reset + paint('dim', ' hint'));
    `, preferences);
    assert.equal(output, enabled ? `\x1b[1m${DIM}○ secondary${UNDIM} ordinary${RESET}${DIM} hint${RESET}` : '○ secondary ordinary hint', JSON.stringify({ preferences, tty }));
  }
  const r = fx.run('sh', ['-c', '. "$OPS_DIR/style.sh"; printf "%s" "$OPS_BOLD$OPS_DIM$OPS_GLYPH_IDLE secondary$OPS_UNDIM ordinary$OPS_RESET$OPS_REVERSE"'], { NO_COLOR: '1', FORCE_COLOR: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '○ secondary ordinary');
  const shell = fx.run('sh', ['-c', '. "$OPS_DIR/style.sh"; printf "%s" "$OPS_DIM"'], { FORCE_COLOR: '0' });
  assert.equal(shell.status, 0, shell.stderr);
  assert.equal(shell.stdout, '', 'shell follows FORCE_COLOR=0 as JavaScript does (T-MVKBJ48KMOHE)');
});

test('AC2: markdown file command closes dim URLs, fences and rules before ordinary text', t => {
  const fx = fixture(t), file = join(fx.cwd, 'note.md');
  writeFileSync(file, 'see [link](https://example.invalid) after\n\n```\ncode\n```\n\n---\nafter\n');
  const run = preferences => fx.run(process.execPath, [new URL('markdown_view.mjs', OPS).pathname, file, '--width', '60'], preferences);
  const styled = run({ FORCE_COLOR: '1' });
  assert.equal(styled.status, 0, styled.stderr);
  assert.equal(styled.stdout, `see link ${DIM}(https://example.invalid)${RESET} after\n\n${DIM}\`\`\`${RESET}\n${DIM}code${RESET}\n${DIM}\`\`\`${RESET}\n\n${DIM}${'─'.repeat(60)}${RESET}\nafter\n`);
  for (const preferences of [{}, { NO_COLOR: '1', FORCE_COLOR: '1' }]) {
    const bare = run(preferences);
    assert.equal(bare.status, 0, bare.stderr);
    assert.equal(bare.stdout, plain(styled.stdout));
  }
});

test('AC2: failed child progress keeps failure colour, secondary elapsed time and exit status', t => {
  const fx = fixture(t);
  const command = '. "$OPS_DIR/progress.sh"; ops_spin checking sh -c \'echo child-error; exit 7\'';
  for (const noColor of ['', '1']) {
    const r = fx.run('bash', ['-c', command], { NO_COLOR: noColor, FORCE_COLOR: '1' });   // NO_COLOR still wins
    assert.equal(r.status, 7, r.stderr);
    assert.match(plain(r.stdout), /^  ✗ checking  exit 7 · \d+s\nchild-error\n$/);
    if (noColor) assert.equal(r.stdout, plain(r.stdout));
    else {
      assert.ok(r.stdout.includes(`\x1b[38;2;255;158;100mexit 7${RESET} ${DIM}· `), r.stdout);
      assert.ok(!r.stdout.includes('\x1b[2m'));
      assert.ok(r.stdout.includes(`${RESET}\nchild-error\n`));
    }
  }
});

for (const [name, code, fact] of [
  ['backlog', `const m = await import(${moduleUrl('backlog_view')}); output = m.header('ready', {ready:1,me:0,flight:0,blocked:0,map:0,all:1}, null);`, 'for me 0'],
  ['cleanup', `const m = await import(${moduleUrl('clean_view')}); output = m.band({trunk:{sha:'abc123',subject:'fixture'},main:null,branches:[]}).map(row => row.line).join('\\n');`, 'now'],
  ['chain bar', `const m = await import(${moduleUrl('chain_watch')}); output = m.bar(50, 4);`, '░░'],
  ['program list', `const m = await import(${moduleUrl('program_watch')}); output = m.browserRows([{id:'recorded-one', state:{role:'dim',name:'recorded'}}]);`, 'recorded'],
  ['Einstein', `const m = await import(${moduleUrl('einstein_view')}); output = m.previewText(m.buildEinsteinView({runs:[],pool:[],qualified:[],verdicts:[]}));`, '○ Not running'],
  ['load hint', `const m = await import(${moduleUrl('load')}); output = m.loadPane({}, undefined, {hint:'view'});`, 'Salvage CPU: s lists processes you can end'],
  ['tokens', `const m = await import(${moduleUrl('tokens')}); output = m.renderPane({providers:[]});`, ' from 80%, '],
  ['scroll', `const m = await import(${moduleUrl('preview_scroll')}); output = await m.renderViewport(${JSON.stringify('one\ntwo\nthree\n')}, 'viewport.json', 'fixture', {height:3,width:40});`, '1–2 / 3'],
]) test(`AC2: ${name} renders secondary facts through the semantic dim role`, t => {
  const fx = fixture(t);
  const script = `let output; ${code} process.stdout.write(output);`;
  const styled = fx.js(script);
  assert.ok(styled.includes(`${DIM}${fact}${RESET}`), JSON.stringify(styled));
  assert.ok(!styled.includes('\x1b[2m'), 'no literal faint in secondary facts');
  assert.equal(fx.js(script, {}), plain(styled), 'piped output retains text and glyphs');
});
