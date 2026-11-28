// Failed children must retain diagnostics without exposing data from stdout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv, adoptFixture } from './helpers/ops-fixture.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const realGit = spawnExited('which', ['git'], { encoding: 'utf8' }).stdout.trim();
const marker = 'stdout-reason-marker';

function fixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-child-reason-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'repo'), bin = join(dir, 'bin'), empty = join(dir, 'empty');
  for (const path of [repo, bin, empty]) mkdirSync(path);
  adoptFixture(repo);
  mkdirSync(join(repo, "scripts"));
  writeFileSync(join(repo, "scripts/backlog.sh"), "#!/bin/sh\nexit 0\n");
  // Config discovery has a filesystem fast path; the actual caller still spawns git with an empty PATH.
  const env = { ...withoutOrbitEnv(), HOME: dir, ORBIT_MAIN: repo, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, 'gitconfig') };
  const init = spawnExited(realGit, ['init', '-q', repo], { env, encoding: 'utf8' }); hermeticGit(repo, { env });
  assert.equal(init.status, 0, init.stderr);
  const run = code => spawnExited(process.execPath, ['--input-type=module', '-e', code], { cwd: repo, env, encoding: 'utf8' });
  return { repo, bin, empty, env, run };
}

test('a failed child always gives a reason', async t => {
  await t.test('shared helper: spawn, stderr, stdout, silent exit and signal', async () => {
    const { reason } = await import('../lib/child-reason.mjs');
    assert.equal(reason({ error: new Error('spawn git ENOENT'), stdout: null, stderr: null, status: null }), 'spawn git ENOENT');
    assert.equal(reason({ error: Object.assign(new Error('spawnSync /bin/sh EPIPE'), { code: 'EPIPE' }), stdout: '', stderr: '', status: 3 }), 'exited 3');
    assert.equal(reason({ error: Object.assign(new Error('spawnSync /bin/sh EPIPE'), { code: 'EPIPE' }), stdout: '', stderr: 'bad flag\n', status: 2 }), 'bad flag');
    assert.equal(reason({ error: Object.assign(new Error('spawnSync /bin/sh EPIPE'), { code: 'EPIPE' }), stdout: null, stderr: null, status: null }), 'spawnSync /bin/sh EPIPE');
    assert.equal(reason({ error: new Error('  '), stderr: ' warning ', stdout: marker, status: 3 }), 'warning');
    assert.equal(reason({ stderr: ' \n', stdout: marker, status: 3 }), marker);
    assert.equal(reason({ stdout: '', stderr: '', status: 3 }), 'exited 3');
    assert.equal(reason({ stdout: null, stderr: null, status: null, signal: 'SIGTERM' }), 'exited SIGTERM');
    assert.match(reason({}), /\S/);
    assert.equal(reason({ stderr: Buffer.from(' buffer reason\n'), stdout: null }), 'buffer reason');
    const tail = reason({ stdout: Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n'), status: 3 });
    assert.equal(tail.split('\n').length, 20);
    assert.match(tail, /^line 10\n/);
    const long = reason({ stdout: 'x'.repeat(5000) + marker, status: 3 });
    assert.equal(long.length, 2000);
    assert.ok(long.endsWith(marker));
  });
  const callers = [
    { name: 'actualsReport', file: 'ops/backlog_cli.mjs', call: 'actualsReport({root:process.cwd()})', target: 'rev-parse --is-shallow-repository', prefix: 'cannot read repository history: ' },
    { name: 'foundItems', file: 'ops/found.mjs', call: 'foundItems(process.cwd())', target: 'ls-tree', prefix: 'found sweep: git ls-tree failed: ' },
    { name: 'dayWorktreePlan', file: 'ops/unblock.mjs', call: 'dayWorktreePlan({main:process.cwd(), root:process.cwd(),base:"main",branch:"scratch"})', target: 'worktree list', prefix: 'git worktree list --porcelain: ' },
  ];
  for (const c of callers) for (const mode of ['stdout', 'silent', 'missing']) await t.test(`${c.name}: ${mode}`, t => {
    const p = fixture(t);
    writeFileSync(join(p.bin, 'git'), `#!/bin/sh\ncase "$*" in\n  *"${c.target}"*) ${mode === 'stdout' ? `echo ${marker};` : ''} exit 3;;\nesac\nexec '${realGit}' "$@"\n`);
    chmodSync(join(p.bin, 'git'), 0o755);
    p.env.PATH = mode === 'missing' ? p.empty : `${p.bin}:${p.env.PATH}`;
    const r = p.run(`import { ${c.name} } from ${JSON.stringify(join(ROOT, c.file))}; try { ${c.call}; process.exitCode=9; } catch(e) { console.log(e.message); if(e instanceof TypeError) process.exitCode=8; }`);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.ok(r.stdout.startsWith(c.prefix), r.stdout);
    const why = r.stdout.slice(c.prefix.length).trim();
    assert.match(why, mode === 'stdout' ? new RegExp(marker) : mode === 'silent' ? /exited 3/ : /spawnSync git ENOENT/);
  });
});

test('a data stdout never reaches the message', async t => {
  for (const [file, name, call, prefix] of [
    ['ops/design_map_embeddings.mjs', 'embedTexts', 'embedTexts(["private task"], options)', 'embedding command failed: '],
    ['ops/design_map_rerank.mjs', 'scoreCandidates', 'scoreCandidates({model:"fixture",texts:["private task"]}, options)', 'rerank command failed: '],
  ]) for (const output of ['', 'private-vector-json']) await t.test(`${name}: ${output || 'silent'}`, t => {
    const p = fixture(t);
    const command = `printf '${output}'; exit 3`;
    const r = p.run(`import {${name}} from ${JSON.stringify(join(ROOT, file))}; const options={model:'fixture',command:${JSON.stringify(command)},cwd:process.cwd()}; try { ${call}; process.exitCode=9; } catch(e) { console.log(e.message); }`);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), prefix + 'exited 3');
  });
});
