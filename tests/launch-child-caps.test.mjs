import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { readParsed } from './helpers/probe.mjs';
import { waitExit } from './helpers/provider-launch.mjs';
import { childCaps } from '../lib/launch-caps.mjs';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';

const ROOT = join(import.meta.dirname, '..');
const KEYS = ['CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS', 'CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH'];
const expected = (count = 5, depth = 1) => Object.fromEntries(KEYS.map((k, i) => [k, String([count, depth][i])]));
const NO_ZSH = spawnExited('zsh', ['-fc', 'true']).status !== 0;

function fixture(t, launch = undefined) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'launch-child-caps-')));
  const dir = join(base, 'repo'), home = join(base, 'home'), bin = join(base, 'bin'), call = join(base, 'call.json');
  for (const d of [dir, home, bin]) mkdirSync(d);
  const env = { ...withoutOrbitEnv(), HOME: home, CODEX_HOME: join(home, '.codex'), CLAUDE_CONFIG_DIR: join(home, '.claude'),
    PATH: `${bin}${delimiter}${process.env.PATH}`, TMPDIR: base, ORBIT_HOME: ROOT }; // path-allow: real node, git and zsh with stub harnesses first
  const git = spawnExited('git', ['init', '-q', '-b', 'fixture', dir], { env, encoding: 'utf8' }); hermeticGit(dir, { env });
  assert.equal(git.status, 0, git.stderr);
  const config = adoptFixture(dir, { backlog: false, adapter: false });
  if (launch !== undefined) config.chain.launch = launch;
  writeFileSync(join(dir, '.orbit/config.json'), JSON.stringify(config));
  for (const tool of ['claude', 'codex', 'mirror']) writeFileSync(join(bin, tool), `#!${process.execPath}
require('node:fs').writeFileSync(${JSON.stringify(call)}, JSON.stringify({ args: process.argv.slice(2), env: Object.fromEntries(${JSON.stringify(KEYS)}.filter(k => process.env[k] !== undefined).map(k => [k, process.env[k]])) }));
`, { mode: 0o755 });
  const monitors = [];
  t.after(async () => { for (const pid of monitors) await waitExit(pid); rmSync(base, { recursive: true, force: true }); });
  return { base, dir, env, config, call,
    async run(kind, tool, args = ['hello']) {
      rmSync(call, { force: true });
      const options = { cwd: dir, env, encoding: 'utf8', timeout: 30_000 };
      let r;
      if (kind === 'interactive') {
        // The real wrapper and guard/reservation code run; --bg avoids terminal UI work.
        r = spawnExited('zsh', ['-fc', 'source "$ORBIT_HOME/ops/agents.zsh"; _agent_launch "$@"', 'fixture', tool, dir, ...args], options);
      } else if (kind === 'headless') {
        r = spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', 'T-FIXTURE', '--provider', tool,
          '--dir', dir, '--state', join(base, 'state'), '--', ...args], { ...options, input: 'fixture brief' });
        if (r.status === 0) { const pid = Number(/pid=(\d+)/.exec(r.stdout)[1]); monitors.push(pid); await waitExit(pid); }
      } else {
        const input = { dir, fixed: { harness: tool, model: null, effort: null }, role: 'investigate', summary: 'fixture', args };
        r = spawnExited(process.execPath, [join(ROOT, 'lib/router/unattended.mjs'), 'launch', JSON.stringify(input)], options);
      }
      return { r, call: readParsed(call) };
    },
  };
}

test('pure adapter: Claude defaults and overrides use validated chain.launch values', () => {
  assert.deepEqual(childCaps('claude'), { args: [], env: expected() });
  assert.deepEqual(childCaps('claude', { chain: { launch: { subagents: 3, subagentDepth: 0 } } }), { args: [], env: expected(3, 0) });
});

test('pure adapter: Codex removes delegation because its V2 backend cannot enforce a depth cap', () => {
  assert.deepEqual(childCaps('codex'), { args: CODEX_CONTRACT, env: {} });
});

test('pure adapter: routed contracts, opt-out and a harness without native children add nothing', () => {
  for (const tool of ['claude', 'codex', 'mirror']) {
    assert.deepEqual(childCaps(tool, {}, { routed: true }), { args: [], env: {} });
    assert.deepEqual(childCaps(tool, { chain: { launch: { childCaps: false } } }), { args: [], env: {} });
  }
  assert.deepEqual(childCaps('mirror'), { args: [], env: {} });
});

for (const kind of ['interactive', 'headless', 'unattended']) {
  for (const override of [false, true]) test(`${kind}: Claude receives ${override ? 'project overrides, including depth zero' : 'default child caps'}`, { skip: kind === 'interactive' && NO_ZSH }, async t => {
    const f = fixture(t, override ? { subagents: 2, subagentDepth: 0 } : undefined);
    const { r, call } = await f.run(kind, 'claude', kind === 'interactive' ? ['--bg', 'hello'] : []);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(call.env, override ? expected(2, 0) : expected());
  });
  test(`${kind}: Codex receives native delegation removal without changing model selection`, { skip: kind === 'interactive' && NO_ZSH }, async t => {
    const f = fixture(t, { subagents: 2, subagentDepth: 1 });
    const { r, call } = await f.run(kind, 'codex', ['-m', 'fixture-model']);
    assert.equal(r.status, 0, r.stderr);
    for (const value of CODEX_CONTRACT.filter(v => v !== '-c')) assert.ok(call.args.includes(value), value);
    assert.equal(call.args[call.args.indexOf('-m') + 1], 'fixture-model');
    assert.deepEqual(call.env, {});
  });
  test(`${kind}: malformed caps refuse before the harness starts`, { skip: kind === 'interactive' && NO_ZSH }, async t => {
    const f = fixture(t, { subagents: 0 });
    const { r, call } = await f.run(kind, 'claude', []);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /chain.launch.subagents: a whole number from 1/);
    assert.equal(call, null);
  });
  test(`${kind}: explicit Codex delegation cannot bypass enforcement`, { skip: kind === 'interactive' && NO_ZSH }, async t => {
    const f = fixture(t);
    const { r, call } = await f.run(kind, 'codex', ['--enable', 'multi_agent_v2']);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /chain.launch.childCaps=false/);
    assert.equal(call, null);
  });
  test(`${kind}: project opt-out preserves caller settings`, { skip: kind === 'interactive' && NO_ZSH }, async t => {
    const f = fixture(t, { childCaps: false });
    f.env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS = '9';
    const { r, call } = await f.run(kind, 'claude', kind === 'interactive' ? ['--bg', 'hello'] : []);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(call.env, { CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS: '9' });
    const codex = await f.run(kind, 'codex', ['-c', 'agents.enabled=true']);
    assert.equal(codex.r.status, 0, codex.r.stderr);
    assert.equal(codex.call.args.includes('agents.enabled=false'), false);
    assert.ok(codex.call.args.includes('agents.enabled=true'));
  });
}

test('interactive help and version pass through byte-identical even with malformed config', { skip: NO_ZSH }, async t => {
  const f = fixture(t, { subagents: -1 });
  for (const tool of ['claude', 'codex', 'mirror']) for (const flag of ['--version', '--help']) {
    const { r, call } = await f.run('interactive', tool, [flag, 'space and $literal']);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(call, { args: [flag, 'space and $literal'], env: {} });
  }
});

test('Mirror without a native child route keeps argv and environment', async t => {
  const f = fixture(t);
  const { r, call } = await f.run('unattended', 'mirror', ['exec', 'space and $literal']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(call, { args: ['exec', 'space and $literal'], env: {} });
});

for (const args of [
  ['-c', 'agents.enabled=true'], ['--config=features.multi_agent_v2=true'],
  ['-cfeatures.multi_agent_v2.enabled=true'], ['-c', 'features={multi_agent_v2=true}'],
  ['--config', '"features" . "multi_agent_v2"=true'], ['--enable=multi_agent_v2,other'],
]) test(`pure adapter: refuses a conflicting Codex override ${JSON.stringify(args)}`, () => {
  assert.throws(() => childCaps('codex', {}, { args }), /chain.launch.childCaps=false/);
});

for (const launch of [null, [], 3, { subagentDepth: -1 }, { subagents: 1.5 }, { childCaps: 'false' }]) {
  test(`pure adapter: malformed chain.launch refuses even for routed launches: ${JSON.stringify(launch)}`, () => {
    assert.throws(() => childCaps('claude', { chain: { launch } }, { routed: true }), /chain.launch/);
  });
}

// BATCH already exports Claude's limits. Codex's monitor must enforce the same boundary too.
import { providerLaunch } from './helpers/provider-launch.mjs';
for (const disabled of [false, true]) test(`BATCH Codex: child caps ${disabled ? 'opt out' : 'remove native delegation'}`, async t => {
  const config = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/project/.orbit/config.json'), 'utf8'));
  config.chain.launch = { childCaps: !disabled };
  const f = providerLaunch(t, 'codex', 'complete', { config });
  await waitExit(f.pid);
  for (const value of CODEX_CONTRACT.filter(v => v !== '-c')) assert.equal(f.argv.args.includes(value), !disabled, value);
});

for (const kind of ['interactive', 'headless']) for (const tool of ['claude', 'codex']) {
  test(`${kind}: routed ${tool} keeps its own stricter delegation contract`, { skip: kind === 'interactive' && NO_ZSH }, async t => {
    const f = fixture(t, { subagents: 9, subagentDepth: 4 });
    const worker = join(f.base, 'worker'); mkdirSync(worker);
    f.config.router = { mode: 'automatic', workerHome: worker };
    writeFileSync(join(f.dir, '.orbit/config.json'), JSON.stringify(f.config));
    const model = tool === 'claude' ? 'claude-fable-5-1[1m]' : 'gpt-6.1-sol';
    f.env.ORBIT_ROUTER_DECISION = join(f.base, 'decision.json');
    f.env.ORBIT_ROUTER_GATES = join(f.base, 'gates.json');
    writeFileSync(f.env.ORBIT_ROUTER_DECISION, JSON.stringify({ outcome: 'selected', choice: { harness: tool, model, effort: null }, reasons: [] }));
    writeFileSync(f.env.ORBIT_ROUTER_GATES, JSON.stringify(Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map(g => [g, { verdict: 'pass', expires_at: '2099-01-01T00:00:00Z' }]))));
    const { r, call } = await f.run(kind, tool, kind === 'interactive' ? ['--bg', 'hello'] : []);
    assert.equal(r.status, 0, r.stderr);
    if (tool === 'claude') assert.deepEqual(call.env, expected(1, 2));
    else assert.equal(call.args.filter(a => a === 'agents.enabled=false').length, 1);
    assert.ok(call.args.includes(model));
  });
}

test('pure adapter: pre-existing read-only delegation removal is accepted without weakening it', () => {
  assert.deepEqual(childCaps('codex', {}, { args: ['exec', ...CODEX_CONTRACT, '-c', 'default_permissions="brainstorm"'] }), { args: CODEX_CONTRACT, env: {} });
});
