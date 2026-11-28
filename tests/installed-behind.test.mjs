import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { installedBehind, divergence, fresh, MAX_AGE, updateContext } from '../plugin/lib/installed-behind.mjs';
import { installedFixture } from './helpers/installed-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const CLI = new URL('../plugin/lib/installed.mjs', import.meta.url).pathname;
const check = (w, args = []) => spawnExited(process.execPath, [CLI, 'behind', ...args], { env: w.env, cwd: w.other, encoding: 'utf8' });
const cacheFile = (w) => join(w.env.XDG_CACHE_HOME, 'orbit', readdirSync(join(w.env.XDG_CACHE_HOME, 'orbit')).find(f => f.endsWith('.json')));
const expire = (w) => { const f = cacheFile(w), s = JSON.parse(readFileSync(f)); s.checkedAt -= MAX_AGE; writeFileSync(f, JSON.stringify(s)); };

for (const [name, counts, status, expected] of [
  ['current', '0\t0\n', '', { behind: 0, blocked: false }],
  ['behind', '0\t7\n', '', { behind: 7, blocked: false }],
  ['local commits', '2\t7', '', { behind: 7, blocked: true }],
  ['local changes', '0\t7', ' M tool\n', { behind: 7, blocked: true }],
  ['invalid git output', '', '', { behind: null, blocked: null }],
]) test(`divergence: ${name}`, () => assert.deepEqual(divergence(counts, status), expected));

test('fresh stamps expire at fifteen minutes; future and malformed stamps are unknown', () => {
  assert.equal(fresh({ checkedAt: 100 }, 100 + MAX_AGE - 1), true);
  for (const s of [null, {}, { checkedAt: '100' }, { checkedAt: 101 }, { checkedAt: 100 - MAX_AGE }]) assert.equal(fresh(s, 100), false);
  assert.equal(updateContext({ behind: 0 }), '');
  assert.equal(updateContext({ behind: null }), '');
});

test('CLI reports installed copy current, N behind its default branch, local commits and tracked changes', (t) => {
  const w = installedFixture(t);
  let r = check(w); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /^0 0 \d+ -\n$/, "no earlier eligible version: -");
  w.push(3); expire(w);
  r = check(w); assert.equal(r.status, 0); assert.match(r.stdout, /^3 0 /);
  assert.equal(installedBehind({ ...w, cachedOnly: true }).branch, 'trunk');
  writeFileSync(join(w.copy, 'untracked'), 'note'); assert.match(check(w).stdout, /^3 0 /);
  writeFileSync(join(w.copy, 'tool'), 'changed'); assert.match(check(w).stdout, /^3 1 /);
  w.git(w.copy, 'commit', '-qam', 'local'); assert.match(check(w).stdout, /^3 1 /);
  assert.match(check(w, ['--cached', '--pane']).stdout, /update would refuse.*AGENTS.md.*\n[\s\S]*incoming 2/);
});

test('a fresh stamp skips the fetch; a failed fetch replaces stale counts with unknown and is cached', (t) => {
  const w = installedFixture(t); w.push(2); assert.match(check(w).stdout, /^2 0 /);
  // A wrapper fails only fetch, so ls-remote still works and this exercises the fetch error path.
  const bin = join(w.base, 'bin'), calls = join(w.base, 'calls'); mkdirSync(bin);
  const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8', env: w.env }).stdout.trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh\nfor arg do\n if [ "$arg" = fetch ]; then echo fetch >> "$CALLS"; exit 1; fi\ndone\nexec "$REAL_GIT" "$@"\n`);
  chmodSync(join(bin, 'git'), 0o755);
  w.env = { ...w.env, PATH: `${bin}:${w.env.PATH}`, CALLS: calls, REAL_GIT: realGit };
  assert.match(check(w).stdout, /^2 0 /);
  expire(w); const r = check(w); assert.equal(r.status, 0); assert.match(r.stdout, /^unknown unknown /);
  assert.match(check(w).stdout, /^unknown unknown /);
  assert.equal(readFileSync(calls, 'utf8'), 'fetch\n');
});

test('no origin, offline origin, malformed cache and cold cached reads never fail or claim behind', (t) => {
  const w = installedFixture(t);
  assert.match(check(w, ['--cached']).stdout, /^unknown unknown 0/);
  check(w); writeFileSync(cacheFile(w), '{broken'); assert.match(check(w, ['--cached']).stdout, /^unknown unknown /);
  w.git(w.copy, 'remote', 'set-url', 'origin', join(w.base, 'missing.git'));
  assert.match(check(w).stdout, /^unknown unknown /);
  w.git(w.copy, 'remote', 'remove', 'origin'); const r = check(w);
  assert.equal(r.status, 0); assert.match(r.stdout, /^unknown unknown /);
});

test('concurrent refreshers share one fetch lease', async (t) => {
  const w = installedFixture(t), calls = join(w.base, 'trace');
  w.env.GIT_TRACE = calls;
  const run = () => new Promise((resolve) => {
    const p = spawn(process.execPath, [CLI, 'behind'], { env: w.env, stdio: 'ignore' }); p.on('exit', resolve);
  });
  assert.deepEqual(await Promise.all([run(), run(), run()]), [0, 0, 0]);
  assert.equal((readFileSync(calls, 'utf8').match(/built-in: git fetch /g) || []).length, 1);
});

test('a hung fetch times out and returns unknown with exit zero', { timeout: 15000 }, (t) => {
  const w = installedFixture(t), bin = join(w.base, 'bin'); mkdirSync(bin);
  const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8', env: w.env }).stdout.trim();
  writeFileSync(join(bin, 'git'), '#!/bin/sh\nfor arg do\n if [ "$arg" = fetch ]; then exec sleep 30; fi\ndone\nexec "$REAL_GIT" "$@"\n');
  chmodSync(join(bin, 'git'), 0o755);
  const r = spawnExited(process.execPath, [CLI, 'behind'], { env: { ...w.env, PATH: `${bin}:${w.env.PATH}`, REAL_GIT: realGit },
    encoding: 'utf8', timeout: 12000 });
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /^unknown unknown /);
});

test('read-only checks do not change the stamp, including when origin changes or disappears', (t) => {
  const w = installedFixture(t); w.push(1); installedBehind(w);
  const file = cacheFile(w), before = readFileSync(file, 'utf8');
  w.git(w.copy, 'remote', 'set-url', 'origin', join(w.base, 'absent.git'));
  assert.equal(installedBehind({ ...w, readOnly: true }).behind, null);
  assert.equal(readFileSync(file, 'utf8'), before);
  w.git(w.copy, 'remote', 'remove', 'origin');
  assert.equal(installedBehind({ ...w, readOnly: true }).behind, null);
  assert.equal(readFileSync(file, 'utf8'), before);
  installedBehind(w);
  assert.equal(installedBehind({ ...w, cachedOnly: true }).behind, null, 'background refresh clears old success');
});
