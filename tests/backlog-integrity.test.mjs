// A new doc-to-task reader must either run on the fast path or name its task in tests/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';

const root = new URL('..', import.meta.url);
for (const mode of ['unlisted', 'named', 'registered', 'promise', 'directory', 'child', 'native', 'child-script', 'named-script', 'sanitized-child']) test(`suite audits doc-derived task reads: ${mode}`, t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-reader-audit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const script = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).scripts.test;
  const id = `BF-${'Y7'.repeat(6)}`;
  const files = {
    'package.json': JSON.stringify({ type: 'module', scripts: { test: script } }),
    'docs/tasks.md': id,
    'bad-package/package.json': '{',
    'noop.mjs': 'export const ok = true;',
    'commonjs/package.json': JSON.stringify({ type: 'commonjs' }),
    'commonjs/reader.sh': "require('fs').readFileSync(process.argv[2]);",
    [`backlog/${id.toLowerCase()}.md`]: 'task',
    // The guard has to follow the read, even when the test neither spells backlog/ nor parses ids with a regex.
    [mode === 'registered' ? 'tests/operator-docs.test.mjs' : 'tests/new-reader.test.mjs']:
      `import {test} from 'node:test'; import {readFileSync,readdirSync,realpathSync,mkdirSync,symlinkSync} from 'node:fs'; import {readFile} from 'node:fs/promises'; import {spawnSync} from 'node:child_process'; import assert from 'node:assert/strict';
       test('new doc reader',async()=>{ const id=readFileSync('docs/tasks.md','utf8').trim();
       const p=['back'+'log',id.toLowerCase()+'.md'].join('/');
       ${mode === 'sanitized-child' ? "const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('ORBIT_'))); const child=spawnSync(process.execPath,[process.cwd()+'/noop.mjs'],{cwd:'bad-package',env,encoding:'utf8'}); assert.equal(child.status,0,child.stderr)" : mode.endsWith('-script') ? "const child=spawnSync(process.execPath,['commonjs/reader.sh',p],{encoding:'utf8'}); assert.equal(child.status,0,child.stderr)" : mode === 'native' ? "mkdirSync('physical/deep',{recursive:true}); symlinkSync('physical/deep','link'); assert.equal(realpathSync.native('link/..'),realpathSync('physical'))" : mode === 'promise' ? 'await readFile(p)' : mode === 'directory' ? "assert.ok(readdirSync('back'+'log').includes(id.toLowerCase()+'.md'))" : mode === 'child' ? "const child=spawnSync(process.execPath,['-e',\"require('fs').readFileSync(process.argv[1])\",p],{encoding:'utf8'}); assert.equal(child.status,0,child.stderr)" : 'readFileSync(p)'}; });`, // env-allow: the sanitized child builds its own environment
  };
  if (mode === 'named' || mode === 'named-script') files['tests/named.txt'] = id.toLowerCase(); // suiteNamedTasks searches all of tests/
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true }); writeFileSync(join(dir, path), text);
  }
  for (const file of ['tests/helpers/ci-timings.mjs', 'tests/helpers/backlog-read-audit.mjs', 'chain/base-verdict.mjs',
    ...['config.mjs', 'builtin-backlog.mjs', 'pronunciation.mjs', 'state.mjs', 'paths.mjs', 'installed.mjs', 'design-map-domains.mjs'].map(f => `plugin/lib/${f}`)]) {
    const source = new URL(file, root);
    if (existsSync(source)) { mkdirSync(join(dir, file, '..'), { recursive: true }); cpSync(source, join(dir, file)); }
  }
  const r = spawnExited('npm', ['test'], { cwd: dir, env: { PATH: process.env.PATH, HOME: dir }, encoding: 'utf8', timeout: 30000 });
  const denied = ['unlisted', 'promise', 'directory', 'child', 'child-script'].includes(mode);
  assert.equal(r.status, denied ? 1 : 0, r.stdout + r.stderr);
  if (denied) assert.match(r.stdout + r.stderr, /unnamed task.*BACKLOG_INTEGRITY_TESTS/s);
});
