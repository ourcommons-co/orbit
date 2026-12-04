// Hermetic tests for tools.json, lib/tools.mjs, ops/tools.mjs, and orbit update's tools phase.
// Zero real network, Homebrew, or npm calls: every external executable is stubbed in a scratch directory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import {
  BREW_UPDATE_TTL_MS,
  checkTools,
  collectPackageManagersAsync,
  compareVersions,
  normalizeVersion,
  queryOutdatedAsync,
  readToolsManifest,
  statusTools,
  toolsPaths,
  toolsStep,
  upgradeTools,
  validateToolsManifest,
} from '../lib/tools.mjs';
import { AGY_CHECKED } from '../lib/antigravity-adapter.mjs';
import { toolsState } from '../ops/systems_state.mjs';
import { toolsLine } from '../lib/status.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const BIN = join(ROOT, 'bin', 'orbit');

function writeExec(file, body) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body, { mode: 0o755 });
  chmodSync(file, 0o755);
}

function makeSandbox(t, { manifest, brewState = {}, npmState = {}, bins = {}, ghosttyApp = null, ghosttyRunning = '0' } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-tools-test-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home');
  const bin = join(dir, 'bin');
  const orbit = join(dir, 'orbit');
  const logFile = join(dir, 'calls.jsonl');
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  mkdirSync(orbit, { recursive: true });

  const stateFile = join(dir, 'pm-state.json');
  writeFileSync(stateFile, JSON.stringify({
    formulae: brewState.formulae || {},
    casks: brewState.casks || {},
    outdatedFormulae: brewState.outdatedFormulae || [],
    outdatedCasks: brewState.outdatedCasks || [],
    failFormulae: brewState.failFormulae || [],
    npmGlobals: npmState.globals || {},
    npmOutdated: npmState.outdated || {},
  }));

  if (manifest) writeFileSync(join(orbit, 'tools.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  // Stub brew
  writeExec(join(bin, 'brew'), `#!${process.execPath}
const fs = require('fs');
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(logFile)}, JSON.stringify({ cmd: 'brew', args }) + '\\n');
const state = JSON.parse(fs.readFileSync(${JSON.stringify(stateFile)}, 'utf8'));
if (args[0] === 'list' && args[1] === '--formula') {
  for (const [k, v] of Object.entries(state.formulae)) console.log(k + ' ' + v);
  process.exit(0);
}
if (args[0] === 'list' && args[1] === '--cask') {
  for (const [k, v] of Object.entries(state.casks)) console.log(k + ' ' + v);
  process.exit(0);
}
if (args[0] === 'outdated') {
  console.log(JSON.stringify({ formulae: state.outdatedFormulae, casks: state.outdatedCasks }));
  process.exit(0);
}
if (args[0] === 'update') process.exit(0);
if (args[0] === 'upgrade' && args[1] === '--cask') {
  const name = args[2];
  const hit = state.outdatedCasks.find(c => c.name === name);
  if (hit) {
    state.casks[name] = hit.current_version;
    state.outdatedCasks = state.outdatedCasks.filter(c => c.name !== name);
    fs.writeFileSync(${JSON.stringify(stateFile)}, JSON.stringify(state));
  }
  process.exit(0);
}
if (args[0] === 'upgrade') {
  const targets = args.slice(1).filter(a => !a.startsWith('--'));
  for (const name of targets) {
    if (state.failFormulae.includes(name)) { console.error('simulated brew failure for ' + name); process.exit(1); }
    const hit = state.outdatedFormulae.find(f => f.name === name || f.name.endsWith('/' + name));
    if (hit) {
      const short = hit.name.includes('/') ? hit.name.split('/').pop() : hit.name;
      if (state.formulae[hit.name]) state.formulae[hit.name] = hit.current_version;
      else state.formulae[short] = hit.current_version;
      state.outdatedFormulae = state.outdatedFormulae.filter(f => f.name !== hit.name);
      if (short === 'node' && process.env.STUB_NODE_VERSION_FILE) {
        fs.writeFileSync(process.env.STUB_NODE_VERSION_FILE, 'v' + hit.current_version + '\\n');
      }
    }
  }
  fs.writeFileSync(${JSON.stringify(stateFile)}, JSON.stringify(state));
  process.exit(0);
}
process.exit(0);
`);

  // Stub npm
  writeExec(join(bin, 'npm'), `#!${process.execPath}
const fs = require('fs');
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(logFile)}, JSON.stringify({ cmd: 'npm', args }) + '\\n');
const state = JSON.parse(fs.readFileSync(${JSON.stringify(stateFile)}, 'utf8'));
if (args[0] === 'list') {
  const deps = {};
  for (const [k, v] of Object.entries(state.npmGlobals)) deps[k] = { version: v };
  console.log(JSON.stringify({ dependencies: deps }));
  process.exit(0);
}
if (args[0] === 'outdated') {
  console.log(JSON.stringify(state.npmOutdated));
  process.exit(Object.keys(state.npmOutdated).length ? 1 : 0);
}
if (args[0] === 'install' && args[1] === '-g') {
  const spec = args[2];
  const pkg = spec.replace(/@latest$/, '');
  if (state.npmOutdated[pkg]) {
    state.npmGlobals[pkg] = state.npmOutdated[pkg].latest;
    delete state.npmOutdated[pkg];
    fs.writeFileSync(${JSON.stringify(stateFile)}, JSON.stringify(state));
  }
  process.exit(0);
}
process.exit(0);
`);

  for (const [name, script] of Object.entries(bins)) {
    writeExec(join(bin, name), script);
  }

  let ghosttyAppPath = join(dir, 'MissingGhostty.app');
  if (ghosttyApp) {
    ghosttyAppPath = join(dir, 'Ghostty.app');
    mkdirSync(join(ghosttyAppPath, 'Contents'), { recursive: true });
    writeFileSync(
      join(ghosttyAppPath, 'Contents', 'Info.plist'),
      `<plist><dict><key>CFBundleShortVersionString</key><string>${ghosttyApp}</string></dict></plist>\n`,
    );
  }

  const env = {
    ...withoutOrbitEnv(),
    HOME: home,
    XDG_CONFIG_HOME: join(home, '.config'),
    XDG_CACHE_HOME: join(home, '.cache'),
    PATH: `${bin}:/usr/bin:/bin`,
    ORBIT_BREW: join(bin, 'brew'),
    ORBIT_NPM: join(bin, 'npm'),
    ORBIT_GHOSTTY_APP: ghosttyAppPath,
    ORBIT_GHOSTTY_RUNNING: ghosttyRunning,
  };
  const calls = () => {
    try { return readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); }
    catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  };
  return { dir, home, bin, orbit, env, calls, stateFile };
}

test('tools.json is valid and covers every Brewfile and npm-globals.txt entry', () => {
  const manifest = readToolsManifest(ROOT);
  assert.ok(manifest);
  assert.deepEqual(validateToolsManifest(manifest), []);

  const brewfile = readFileSync(join(ROOT, 'Brewfile'), 'utf8');
  const brewNames = new Set();
  for (const m of brewfile.matchAll(/^\s*(?:brew|cask)\s+"([^"]+)"/gm)) brewNames.add(m[1]);

  const npmLines = readFileSync(join(ROOT, 'npm-globals.txt'), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(/\s+/)[0]);

  const coveredBrew = new Set();
  const coveredNpm = new Set();
  for (const t of manifest.tools) {
    for (const s of t.sources) {
      if (s.kind === 'brew-formula' || s.kind === 'brew-cask') coveredBrew.add(s.name);
      if (s.kind === 'npm-global') coveredNpm.add(s.name);
    }
  }
  for (const name of brewNames) assert.ok(coveredBrew.has(name), `Brewfile entry missing from tools.json: ${name}`);
  for (const pkg of npmLines) assert.ok(coveredNpm.has(pkg), `npm-globals.txt entry missing from tools.json: ${pkg}`);
  assert.ok(manifest.tools.some((t) => t.id === 'agy'), 'tools.json tracks agy');
});

test('version normalization and numeric comparison handle v-prefixes, brew revisions, cask builds, and 2-segment versions', () => {
  assert.equal(normalizeVersion('v22.14.0'), '22.14.0');
  assert.equal(normalizeVersion('1.4.0,12345'), '1.4.0');
  assert.equal(normalizeVersion('3.15.2_1'), '3.15.2');
  assert.equal(compareVersions('19.0', '19.0.0'), 0);
  assert.equal(compareVersions('0.171.0', '0.172.0'), -1);
  assert.equal(compareVersions('2.1.326', '2.1.325'), 1);
  assert.equal(compareVersions('not-a-version', '1.0.0'), null);
});

test('provenance-matched upgrade: brew-cask never triggers npm, blocked versions skip, harness warms + smoke checks', (t) => {
  const manifest = {
    version: 1,
    updatedAt: '2026-11-30',
    tools: [
      {
        id: 'codex',
        tier: 'harness',
        command: 'codex',
        sources: [
          { kind: 'brew-cask', name: 'codex' },
          { kind: 'npm-global', name: '@openai/codex' },
        ],
        upstream: { kind: 'brew-cask', token: 'codex' },
        latest: '0.172.0',
        blocked: [],
        versionArgs: ['--version'],
        smokeFlags: ['exec', 'resume'],
      },
      {
        id: 'claude',
        tier: 'harness',
        command: 'claude',
        sources: [{ kind: 'brew-cask', name: 'claude-code' }],
        upstream: { kind: 'brew-cask', token: 'claude-code' },
        latest: '2.1.327',
        blocked: [{ version: '2.1.327', reason: 'regression in hooks' }],
        versionArgs: ['--version'],
        smokeFlags: ['-p'],
      },
      {
        id: 'agy',
        tier: 'harness',
        command: 'agy',
        optional: true,
        sources: [{ kind: 'self-update', command: 'agy', args: ['update'] }],
        upstream: { kind: 'local-only' },
        latest: null,
        blocked: [],
        versionArgs: ['--version'],
        smokeFlags: ['--output-format'],
      },
      {
        id: 'supabase',
        tier: 'cli',
        command: 'supabase',
        sources: [{ kind: 'brew-formula', name: 'supabase/tap/supabase', shortName: 'supabase' }],
        upstream: { kind: 'github-release', repo: 'supabase/cli' },
        latest: '2.20.0',
        blocked: [],
      },
      {
        id: 'ccusage',
        tier: 'cli',
        command: 'ccusage',
        sources: [{ kind: 'npm-global', name: 'ccusage' }],
        upstream: { kind: 'npm', pkg: 'ccusage' },
        latest: '20.1.0',
        blocked: [],
      },
    ],
  };

  const agyVerFile = join(tmpdir(), `agy-ver-${process.pid}-${Date.now()}`);
  t.after(() => rmSync(agyVerFile, { force: true }));
  writeFileSync(agyVerFile, '1.0.0\n'); // not AGY_CHECKED.version: an unchecked agy still updates

  const sb = makeSandbox(t, {
    manifest,
    brewState: {
      casks: { codex: '0.171.0', 'claude-code': '2.1.326' },
      formulae: { supabase: '2.19.0', postgresql: '16.4' },
      outdatedCasks: [
        { name: 'codex', installed_versions: ['0.171.0'], current_version: '0.172.0' },
        { name: 'claude-code', installed_versions: ['2.1.326'], current_version: '2.1.327' },
      ],
      outdatedFormulae: [
        { name: 'supabase/tap/supabase', installed_versions: ['2.19.0'], current_version: '2.20.0' },
        { name: 'postgresql', installed_versions: ['16.4'], current_version: '16.5' },
      ],
    },
    npmState: {
      globals: { ccusage: '20.0.26' },
      outdated: { ccusage: { current: '20.0.26', latest: '20.1.0' } },
    },
    bins: {
      codex: `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "codex-cli 0.172.0"; else echo "codex exec resume"; fi\n`,
      claude: `#!/bin/sh\necho "2.1.326 (Claude Code)"\n`,
      agy: `#!${process.execPath}
const fs = require('fs');
const a = process.argv[2];
if (a === 'update') { fs.writeFileSync(${JSON.stringify(agyVerFile)}, '1.5.25\\n'); process.exit(0); }
if (a === '--version') { console.log('agy ' + fs.readFileSync(${JSON.stringify(agyVerFile)}, 'utf8').trim()); process.exit(0); }
console.log('agy --output-format stream-json');
`,
    },
  });

  // First: checkTools refreshes cache without mutating anything.
  const chk = checkTools({ orbit: sb.orbit, env: sb.env, home: sb.home });
  assert.equal(chk.outdatedCount, 4); // codex, claude (blocked-available), supabase, ccusage
  assert.equal(chk.blockedCount, 1);
  assert.deepEqual(chk.nonOrbitOutdatedBrew, ['postgresql']);
  assert.ok(existsSync(toolsPaths(sb.env, sb.home).cache));

  // Verify systems_state + status line read the cached snapshot cleanly.
  const sys = toolsState({ env: sb.env });
  assert.equal(sys.present, true);
  assert.equal(sys.blockedCount, 1);
  assert.equal(sys.nonOrbitOutdatedBrew, 1);
  assert.match(toolsLine(sys), /1 blocked/);
  assert.match(toolsLine(sys), /1 non-Orbit brew outdated/);

  // Upgrade (default targeted brew, NOT --all-brew).
  const res = upgradeTools({ orbit: sb.orbit, env: sb.env, home: sb.home });
  const ids = res.upgraded.map((u) => u.id).sort();
  assert.deepEqual(ids, ['agy', 'ccusage', 'codex', 'supabase']);

  // Verify claude 2.1.327 was blocked and NOT upgraded.
  assert.ok(res.steps.some((s) => s.status === 'warn' && s.detail.includes('skipped claude 2.1.327: blocked')));
  // Verify codex upgraded via brew-cask, NEVER via npm install -g.
  const calls = sb.calls();
  assert.ok(calls.some((c) => c.cmd === 'brew' && c.args.join(' ') === 'upgrade --cask codex'));
  assert.ok(!calls.some((c) => c.cmd === 'npm' && c.args.includes('@openai/codex@latest')));
  assert.ok(!calls.some((c) => c.cmd === 'brew' && c.args.includes('claude-code')));
  // Verify non-Orbit postgresql was NOT upgraded, but reported as a note.
  assert.ok(!calls.some((c) => c.cmd === 'brew' && c.args.includes('postgresql')));
  assert.ok(res.steps.some((s) => s.status === 'note' && s.detail.includes('1 non-Orbit Homebrew formula(e) outdated (postgresql)')));
});

function agySandbox(t, version) {
  const verFile = join(tmpdir(), `agy-held-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const callFile = `${verFile}.calls`;
  t.after(() => { rmSync(verFile, { force: true }); rmSync(callFile, { force: true }); });
  writeFileSync(verFile, `${version}\n`);
  writeFileSync(callFile, '');
  const sb = makeSandbox(t, {
    manifest: {
      version: 1,
      updatedAt: '2026-12-05',
      tools: [{
        id: 'agy',
        tier: 'harness',
        command: 'agy',
        optional: true,
        sources: [{ kind: 'self-update', command: 'agy', args: ['update'] }],
        upstream: { kind: 'local-only' },
        latest: null,
        blocked: [],
        versionArgs: ['--version'],
        smokeFlags: ['--output-format'],
      }],
    },
    bins: {
      agy: `#!${process.execPath}
const fs = require('fs');
const a = process.argv[2];
fs.appendFileSync(${JSON.stringify(callFile)}, JSON.stringify(process.argv.slice(2)) + '\\n');
if (a === 'update') { fs.writeFileSync(${JSON.stringify(verFile)}, '9.9.9\\n'); process.exit(0); }
if (a === '--version') { console.log(fs.readFileSync(${JSON.stringify(verFile)}, 'utf8').trim()); process.exit(0); }
console.log('agy --output-format stream-json');
`,
    },
  });
  const updates = () => readFileSync(callFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    .filter((args) => args[0] === 'update').length;
  return { ...sb, updates, version: () => readFileSync(verFile, 'utf8').trim() };
}

test('R1: orbit update holds agy on the checked release', (t) => {
  const sb = agySandbox(t, AGY_CHECKED.version);
  const held = (steps) => steps.find((s) => s.step === 'tool:agy');

  // orbit update's tools step, automatic (the maintenance tick) and by hand: no `agy update`, one note.
  for (const automatic of [true, false]) {
    const res = toolsStep({ orbit: sb.orbit, env: sb.env, home: sb.home, automatic });
    assert.equal(sb.updates(), 0, `toolsStep (automatic: ${automatic}) must not run agy update`);
    const note = held(res.steps);
    assert.equal(note?.status, 'note');
    assert.ok(note.detail.includes(`agy ${AGY_CHECKED.version}`), note.detail);
    assert.match(note.detail, /held at the checked release/);
    assert.match(note.detail, /run agy update and requalify/);
    assert.match(note.detail, /Holding the release/);
  }

  // `orbit tools upgrade` with no names, and its --check preview: held as well.
  const plain = upgradeTools({ orbit: sb.orbit, env: sb.env, home: sb.home });
  assert.equal(sb.updates(), 0);
  assert.deepEqual(plain.upgraded, []);
  assert.equal(held(plain.steps)?.status, 'note');
  const preview = upgradeTools({ orbit: sb.orbit, env: sb.env, home: sb.home, check: true });
  assert.equal(held(preview.steps)?.status, 'note');
  assert.ok(!preview.steps.some((s) => s.status === 'would'), JSON.stringify(preview.steps));
  assert.equal(sb.version(), AGY_CHECKED.version);

  // `orbit tools upgrade agy`, named on purpose, still updates it.
  const named = upgradeTools({ orbit: sb.orbit, env: sb.env, home: sb.home, filterIds: ['agy'] });
  assert.equal(sb.updates(), 1);
  assert.deepEqual(named.upgraded.map((u) => [u.id, u.from, u.to]), [['agy', AGY_CHECKED.version, '9.9.9']]);
});

test('R1: an agy off the checked release still updates through orbit update', (t) => {
  const sb = agySandbox(t, '1.0.0');
  const res = toolsStep({ orbit: sb.orbit, env: sb.env, home: sb.home, automatic: true });
  assert.equal(sb.updates(), 1);
  assert.ok(res.steps.some((s) => s.step === 'tool:agy' && s.status === 'set' && s.detail.includes('1.0.0 -> 9.9.9')), JSON.stringify(res.steps));
});

test('Ghostty guard skips running Ghostty and manual app, upgrades brew cask when not running', (t) => {
  const manifest = {
    version: 1,
    tools: [
      {
        id: 'ghostty',
        tier: 'gui',
        command: 'ghostty',
        optional: true,
        sources: [
          { kind: 'brew-cask', name: 'ghostty' },
          { kind: 'app', path: '/Applications/Ghostty.app' },
        ],
        upstream: { kind: 'brew-cask', token: 'ghostty' },
        latest: '1.5.0',
        blocked: [],
      },
    ],
  };

  // Running brew-cask Ghostty -> note, no brew upgrade.
  const running = makeSandbox(t, {
    manifest,
    brewState: {
      casks: { ghostty: '1.4.0' },
      outdatedCasks: [{ name: 'ghostty', installed_versions: ['1.4.0'], current_version: '1.5.0' }],
    },
    ghosttyRunning: '1',
  });
  const r1 = upgradeTools({ orbit: running.orbit, env: running.env, home: running.home });
  assert.equal(r1.upgraded.length, 0);
  assert.ok(r1.steps.some((s) => s.status === 'note' && s.detail.includes('Ghostty is running')));

  // Manual Ghostty.app -> note, no brew upgrade.
  const manual = makeSandbox(t, { manifest, ghosttyApp: '1.4.0', ghosttyRunning: '0' });
  const r2 = upgradeTools({ orbit: manual.orbit, env: manual.env, home: manual.home });
  assert.equal(r2.upgraded.length, 0);
  assert.ok(r2.steps.some((s) => s.status === 'note' && s.detail.includes("Ghostty's menu")));

  // Stopped brew-cask Ghostty -> upgraded cleanly.
  const stopped = makeSandbox(t, {
    manifest,
    brewState: {
      casks: { ghostty: '1.4.0' },
      outdatedCasks: [{ name: 'ghostty', installed_versions: ['1.4.0'], current_version: '1.5.0' }],
    },
    ghosttyRunning: '0',
  });
  const r3 = upgradeTools({ orbit: stopped.orbit, env: stopped.env, home: stopped.home });
  assert.deepEqual(r3.upgraded.map((u) => u.id), ['ghostty']);
});

test('Node major-version upgrade flags nodeMajorChanged and --all-brew upgrades non-Orbit formulae', (t) => {
  const manifest = {
    version: 1,
    tools: [
      {
        id: 'node',
        tier: 'runtime',
        command: 'node',
        sources: [{ kind: 'brew-formula', name: 'node' }],
        upstream: { kind: 'brew-formula', token: 'node' },
        latest: '24.0.0',
        blocked: [],
        versionArgs: ['--version'],
      },
    ],
  };

  const nodeVerFile = join(tmpdir(), `node-ver-${process.pid}-${Date.now()}`);
  t.after(() => rmSync(nodeVerFile, { force: true }));
  writeFileSync(nodeVerFile, 'v22.14.0\n');

  const sb = makeSandbox(t, {
    manifest,
    brewState: {
      formulae: { node: '22.14.0', jq: '1.7.0' },
      outdatedFormulae: [
        { name: 'node', installed_versions: ['22.14.0'], current_version: '24.0.0' },
        { name: 'jq', installed_versions: ['1.7.0'], current_version: '1.7.1' },
      ],
    },
    bins: {
      node: `#!/bin/sh\ncat ${JSON.stringify(nodeVerFile)}\n`,
    },
  });
  sb.env.STUB_NODE_VERSION_FILE = nodeVerFile;

  const res = upgradeTools({ orbit: sb.orbit, env: sb.env, home: sb.home, allBrew: true });
  assert.equal(res.nodeMajorChanged, true);
  assert.ok(res.steps.some((s) => s.step === 'tool:node' && s.detail.includes('major version changed (22 -> 24)')));
  assert.ok(sb.calls().some((c) => c.cmd === 'brew' && c.args.join(' ') === 'upgrade --formula jq'));
});

test('toolsStep opt-out, absent manifest, --check offline contract, and non-fatal failure isolation', (t) => {
  const manifest = {
    version: 1,
    tools: [
      {
        id: 'gh',
        tier: 'cli',
        command: 'gh',
        sources: [{ kind: 'brew-formula', name: 'gh' }],
        upstream: { kind: 'brew-formula', token: 'gh' },
        latest: '2.70.0',
        blocked: [],
      },
    ],
  };
  const sb = makeSandbox(t, {
    manifest,
    brewState: {
      formulae: { gh: '2.69.0' },
      outdatedFormulae: [{ name: 'gh', installed_versions: ['2.69.0'], current_version: '2.70.0' }],
      failFormulae: ['gh'],
    },
  });

  // Skip flag and ORBIT_TOOLS=off
  assert.match(toolsStep({ orbit: sb.orbit, env: sb.env, home: sb.home, skip: true }).steps[0].detail, /--no-tools/);
  assert.match(toolsStep({ orbit: sb.orbit, env: { ...sb.env, ORBIT_TOOLS: 'off' }, home: sb.home }).steps[0].detail, /ORBIT_TOOLS=off/);

  // --check makes zero brew update / brew upgrade calls
  const preview = toolsStep({ orbit: sb.orbit, env: sb.env, home: sb.home, check: true });
  assert.ok(preview.steps.some((s) => s.status === 'would' && s.step === 'tool:gh'));
  assert.ok(!sb.calls().some((c) => c.cmd === 'brew' && (c.args[0] === 'update' || c.args[0] === 'upgrade')));

  // Non-fatal failure inside orbit update emits warn rather than FAIL
  const nonFatal = toolsStep({ orbit: sb.orbit, env: sb.env, home: sb.home, check: false });
  assert.ok(nonFatal.steps.some((s) => s.status === 'warn' && s.step === 'tool:gh'));
  assert.ok(!nonFatal.steps.some((s) => s.status === 'FAIL'));

  // Missing tools in bulk upgrade stay non-manual (exit 0); explicit ID reports manual.
  const absentManifest = {
    version: 1,
    tools: [
      {
        id: 'absent-tool',
        tier: 'cli',
        command: 'orbit-absent-tool-fixture',
        sources: [{ kind: 'brew-formula', name: 'orbit-absent-tool-fixture' }],
        upstream: { kind: 'brew-formula', token: 'orbit-absent-tool-fixture' },
        latest: '1.0.0',
        blocked: [],
      },
    ],
  };
  const partialSb = makeSandbox(t, { manifest: absentManifest });
  const bulkMissing = upgradeTools({ orbit: partialSb.orbit, env: partialSb.env, home: partialSb.home });
  assert.ok(!bulkMissing.steps.some((s) => s.status === 'manual'));
  const explicitMissing = upgradeTools({ orbit: partialSb.orbit, env: partialSb.env, home: partialSb.home, filterIds: ['absent-tool'] });
  assert.ok(explicitMissing.steps.some((s) => s.status === 'manual' && s.step === 'tool:absent-tool'));

  // Missing tools.json returns ok without touching brew
  const emptyDir = join(sb.dir, 'empty-orbit');
  mkdirSync(emptyDir);
  assert.equal(toolsStep({ orbit: emptyDir, env: sb.env, home: sb.home }).steps[0].status, 'ok');
});

test('orbit tools CLI status and --help work cleanly outside a project', (t) => {
  const sb = makeSandbox(t, { manifest: readToolsManifest(ROOT) });
  const cliEnv = { ...sb.env, PATH: `${sb.bin}:${dirname(process.execPath)}:/usr/bin:/bin` };
  const help = spawnExited(BIN, ['tools', '--help'], { cwd: sb.home, env: cliEnv, encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /orbit tools status/);

  const st = spawnExited(BIN, ['tools', 'status', '--json'], { cwd: sb.home, env: cliEnv, encoding: 'utf8' });
  assert.equal(st.status, 0, st.stderr);
  const parsed = JSON.parse(st.stdout);
  assert.equal(parsed.manifest, true);
  assert.ok(Array.isArray(parsed.tools) && parsed.tools.length >= 10);
});

test('upgradeTools skips brew update when stamped within 15 minutes and reruns after TTL; async collectors run concurrently', async (t) => {
  const manifest = {
    version: 1,
    tools: [
      {
        id: 'gh',
        tier: 'cli',
        command: 'gh',
        sources: [{ kind: 'brew-formula', name: 'gh' }],
        upstream: { kind: 'brew-formula', token: 'gh' },
        latest: '2.70.0',
        blocked: [],
      },
      {
        id: 'ccusage',
        tier: 'cli',
        command: 'ccusage',
        sources: [{ kind: 'npm-global', name: 'ccusage' }],
        upstream: { kind: 'npm', pkg: 'ccusage' },
        latest: '20.1.0',
        blocked: [],
      },
    ],
  };
  const sb = makeSandbox(t, {
    manifest,
    brewState: { formulae: { gh: '2.70.0' } },
    npmState: { globals: { ccusage: '20.0.26' }, outdated: { ccusage: { current: '20.0.26', latest: '20.1.0' } } },
  });
  let clock = 1_700_000_000_000;
  const now = () => clock;
  const brewUpdates = () => sb.calls().filter((c) => c.cmd === 'brew' && c.args[0] === 'update').length;

  upgradeTools({ orbit: sb.orbit, env: sb.env, home: sb.home, now });
  assert.equal(brewUpdates(), 1, 'first run executes brew update and records stamp');

  clock += BREW_UPDATE_TTL_MS - 1;
  upgradeTools({ orbit: sb.orbit, env: sb.env, home: sb.home, now });
  assert.equal(brewUpdates(), 1, 'second run within 15 minutes skips brew update');

  clock += 1;
  upgradeTools({ orbit: sb.orbit, env: sb.env, home: sb.home, now });
  assert.equal(brewUpdates(), 2, 'run after 15 minutes refreshes brew update');

  // Async collectors return the same inventory and outdated maps.
  const inv = await collectPackageManagersAsync({ env: sb.env, home: sb.home });
  assert.equal(inv.formulae.get('gh'), '2.70.0');
  assert.equal(inv.npmGlobals.get('ccusage'), '20.1.0');
  const out = await queryOutdatedAsync(inv, { env: sb.env });
  assert.equal(out.npmPackages.size, 0);
});
