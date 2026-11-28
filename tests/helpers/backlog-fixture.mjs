// Real scratch repositories shared by the backlog CLI and its isolated map check.
import assert from 'node:assert/strict';
import { spawnExited } from './child-status.mjs';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { create } from '../../ops/backlog_cli.mjs';
import { adoptFixture, withoutOrbitEnv } from './ops-fixture.mjs';
import { hermeticGit } from './hermetic-git.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OPS = join(ROOT, 'ops');

export function sandbox(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-backlog-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  mkdirSync(home);
  // no CHAIN_*: a suite run inside a batch agent must not stamp its run on the fixtures' tasks (origin)
  const outside = Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE|CODEX_|OPS_CLAUDE|OPS_CODEX)/.test(k)));
  const env = { ...outside, HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Backlog Test\n\temail = backlog@example.invalid\n[commit]\n\tgpgsign = false\n');
  const git = (...a) => { const r = spawnExited('git', a, { env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  return { base, env, git };
}

/** A project on main with a pushed origin, whose backlog.cli is a shim onto Orbit's CLI. */
export function project(t) {
  const s = sandbox(t);
  const main = join(s.base, 'main'), origin = join(s.base, 'origin.git');
  mkdirSync(join(main, 'bin'), { recursive: true });
  adoptFixture(main);
  const file = join(main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.backlog = { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' };
  config.commands = { mint: `node ${JSON.stringify(join(OPS, 'backlog_mint.mjs'))}`, mintBrief: `node ${JSON.stringify(join(OPS, 'backlog_mint_brief.mjs'))}` };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(OPS, 'backlog_cli.mjs'))} "$@"\n`);
  chmodSync(join(main, 'bin', 'backlog'), 0o755);
  mkdirSync(join(main, 'backlog'), { recursive: true });
  writeFileSync(join(main, 'backlog', 'README.md'), 'not a task\n');
  s.git('init', '-q', '-b', config.branches.base, main); hermeticGit(main);
  s.git('-C', main, 'add', '-A'); s.git('-C', main, 'commit', '-q', '-m', 'project');
  s.git('init', '-q', '--bare', '-b', config.branches.base, origin); hermeticGit(origin);
  s.git('-C', main, 'remote', 'add', 'origin', origin);
  s.git('-C', main, 'push', '-q', 'origin', config.branches.base);
  const cli = (args, cwd = main) => spawnExited(join(main, 'bin', 'backlog'), args, { cwd, env: s.env, encoding: 'utf8' });
  return { ...s, main, config, cli, b: { root: main, dir: join(main, 'backlog'), rel: 'backlog', cli: 'bin/backlog' } };
}

export function mapProject(t) {
  const p = project(t), ids = [];
  let prev = null;
  for (let i = 0; i < 200; i++) {
    prev = create(p.b, { title: `Task ${i}`, points: (i % 5) + 1, dependsOn: prev && i % 4 ? [prev] : [] }).id;
    ids.push(prev);
  }
  return { ...p, ids };
}

export function checkMapPerformance(t, p = mapProject(t)) {
  const t0 = performance.now();
  const r = p.cli(['map', '--json']);
  const ms = performance.now() - t0;
  assert.equal(r.status, 0, r.stderr);
  const result = JSON.parse(r.stdout);
  assert.ok(result.data.blockers.length > 50);
  // CI measures the budget separately, without concurrent suite processes competing for the runner.
  t.diagnostic(`backlog map: ${Math.round(ms)} ms, process start included`);
  if (process.env.ORBIT_PERF_CHECK === '1') assert.ok(ms < 1000, `map took ${Math.round(ms)} ms, process start included`);
  return { ms, result };
}
