import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = resolve(import.meta.dirname, '..');
const asset = name => join(root, 'assets', name);
const read = path => readFileSync(path, 'utf8');
const plain = text => text.replace(/\x1b\[[0-9;]*m/g, '');
const mark = () => read(asset('wordmark.txt')).trimEnd();
const width = () => Math.max(...mark().split('\n').map(line => [...line].length));

function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'orbit-brand-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), bin = join(base, 'bin'), repo = join(base, 'repo');
  for (const dir of [home, bin, repo]) mkdirSync(dir);
  const env = { ...withoutOrbitEnv(), HOME: home, PATH: `${bin}:/usr/bin:/bin`, NO_COLOR: '', FORCE_COLOR: '1',
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig') };
  symlinkSync(process.execPath, join(bin, 'node'));
  const run = (cmd, args, extra = {}) => spawnExited(cmd, args, { cwd: repo, env: { ...env, ...extra }, encoding: 'utf8' });
  assert.equal(run('git', ['init', '-q', '-b', 'staging']).status, 0); hermeticGit(repo);
  adoptFixture(repo, { backlog: false, chain: false, adapter: false, commands: {} });
  return { base, home, bin, repo, env, run };
}

test('wordmark uses single-cell box/block glyphs within three lines and 32 columns', () => {
  const lines = mark().split('\n');
  assert.ok(lines.length > 0 && lines.length <= 3);
  for (const line of lines) {
    assert.match(line, /^[ \u2500-\u259f]+$/u);
    assert.ok([...line].length <= 32);
  }
});

test('SVG is a text-free ring and dot in the shared accent colour; ICNS is packaged', async () => {
  const { palette } = await import('../ops/style.mjs');
  const svg = read(asset('mark.svg'));
  assert.equal((svg.match(/<circle\b/g) || []).length, 2);
  assert.match(svg, /fill="none"/);
  assert.doesNotMatch(svg, /<text\b|<image\b|<script\b/);
  assert.deepEqual([...new Set(svg.match(/#[\da-f]{6}/gi))], [palette.accent]);
  assert.ok(read(join(root, 'ops/style.sh')).includes(`OPS_HEX_ACCENT='${palette.accent}'`));
  const icon = readFileSync(asset('mark.icns'));
  assert.equal(icon.toString('ascii', 0, 4), 'icns');
  assert.equal(icon.readUInt32BE(4), icon.length);
});

for (const noColor of ['', '1']) test(`shell and JS wordmarks agree with the accent role (NO_COLOR=${noColor})`, t => {
  const fx = fixture(t);
  const code = `import {wordmark, roles, reset} from ${JSON.stringify(new URL('../ops/style.mjs', import.meta.url).href)}; process.stdout.write(JSON.stringify({text:wordmark(),accent:roles.accent,reset}));`;
  const js = fx.run(process.execPath, ['--input-type=module', '-e', code], { NO_COLOR: noColor });
  assert.equal(js.status, 0, js.stderr);
  const value = JSON.parse(js.stdout);
  assert.equal(value.text, `${value.accent}${mark()}${value.reset}`);
  if (noColor) assert.equal(value.text, mark());
  else assert.match(value.text, /^\x1b\[36m/);
  for (const shell of ['sh', 'bash', 'zsh']) {
    const result = fx.run(shell, ['-c', '. "$OPS_DIR/style.sh"; ops_wordmark'], { NO_COLOR: noColor, OPS_DIR: join(root, 'ops') });
    if (result.error?.code === 'ENOENT') continue;
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, value.text, shell);
  }
});

test('top-level help alone starts with the wordmark, from outside the Orbit checkout', t => {
  const fx = fixture(t);
  const top = fx.run(join(root, 'bin/orbit'), ['help'], { NO_COLOR: '1' });
  assert.equal(top.status, 0, top.stderr);
  assert.ok(top.stdout.startsWith(`${mark()}\nOrbit operator commands\n`));
  assert.equal(top.stdout.split(mark()).length - 1, 1);
  const topic = fx.run(join(root, 'bin/orbit'), ['help', 'backlog']);
  assert.equal(topic.status, 0, topic.stderr);
  assert.ok(topic.stdout.startsWith('orbit backlog '));
  assert.ok(!topic.stdout.includes(mark()));
});

test('install check prints the wordmark first and leaves the fixture HOME unchanged', t => {
  const fx = fixture(t);
  for (const name of ['brew', 'npm', 'gh', 'claude', 'codex', 'context7-mcp'])
    writeFileSync(join(fx.bin, name), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const before = readdirSync(fx.home, { recursive: true });
  const result = fx.run('bash', [join(root, 'install.sh'), '--check'], {
    NO_COLOR: '1', ORBIT_BREW_PREFIX: join(fx.base, 'absent'), ORBIT_NODE_MODULES: join(fx.base, 'node_modules'),
    OPS_PROGRESS_TTY: join(fx.base, 'no-tty'),
  });
  assert.equal(result.status, 3, result.stdout + result.stderr);
  assert.ok(result.stdout.startsWith(`${mark()}\nOrbit install (check only, writes nothing) from `));
  assert.equal(result.stdout.split(mark()).length - 1, 1);
  assert.deepEqual(readdirSync(fx.home, { recursive: true }), before);
});

test('Ops header fits by glyph columns, including C locale, while rows and result lines stay unbranded', t => {
  const fx = fixture(t);
  for (const columns of [width() - 1, width(), width() + 1]) {
    const result = fx.run('sh', [join(root, 'ops/ops_view.sh'), 'header'], { OPS_LIST_COLUMNS: String(columns), NO_COLOR: '1', LC_ALL: 'C' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, columns < width() ? '' : `${mark()}\n`);
  }
  for (const args of [['rows', '0', '0', 'off'], ['last', 'MINT', '0', '1', 'minted', '', '12:00']]) {
    const result = fx.run('sh', [join(root, 'ops/ops_view.sh'), ...args]);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(!plain(result.stdout).includes(mark()));
  }
});

test('icon builder skips other platforms and missing tools without touching an existing output', async t => {
  const fx = fixture(t);
  const { buildIcon } = await import('../ops/icon.mjs');
  const output = join(fx.base, 'kept.icns'); writeFileSync(output, 'keep');
  assert.equal(buildIcon({ platform: 'linux', output, env: fx.env }), 'skip:not macOS');
  assert.equal(buildIcon({ platform: 'darwin', output, env: { ...fx.env, PATH: fx.bin } }), 'skip:sips not found');
  assert.equal(read(output), 'keep');
});

test('icon builder reports conversion failures, preserves the prior output and removes temporary files', async t => {
  const fx = fixture(t);
  const { buildIcon } = await import('../ops/icon.mjs');
  for (const tool of ['sips', 'iconutil']) writeFileSync(join(fx.bin, tool), '#!/bin/sh\necho conversion-failed >&2\nexit 9\n', { mode: 0o755 });
  const output = join(fx.base, 'kept.icns'); writeFileSync(output, 'keep');
  const before = readdirSync(fx.base);
  assert.throws(() => buildIcon({ platform: 'darwin', output, env: fx.env }), /sips.*conversion-failed/);
  assert.equal(read(output), 'keep');
  assert.deepEqual(readdirSync(fx.base), before);
});

test('macOS builds the SVG into a readable ICNS with all standard icon sizes', { skip: process.platform !== 'darwin' }, async t => {
  const fx = fixture(t);
  const { buildIcon } = await import('../ops/icon.mjs');
  const output = join(fx.base, 'mark.icns');
  assert.equal(buildIcon({ output, env: fx.env }), 'set');
  const decoded = join(fx.base, 'decoded.iconset');
  const result = fx.run('iconutil', ['--convert', 'iconset', '--output', decoded, output]);
  assert.equal(result.status, 0, result.stderr);
  for (const size of [16, 32, 128, 256, 512]) for (const scale of ['', '@2x'])
    assert.ok(existsSync(join(decoded, `icon_${size}x${size}${scale}.png`)));
});
