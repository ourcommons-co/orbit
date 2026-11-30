// Orbit holds nothing project-specific or secret. By default every repository file (tracked, or new and not
// ignored) is scanned. Backlog-only CI can supply a JSON file list through ORBIT_SCAN_FILES. Both paths check for:
//   - the names of the projects and people Orbit was built for: their project refs, organisation and product
//     names and usernames. The list is kept as SHA-256 hashes, so the scan itself names nobody: every
//     alphanumeric word is hashed and looked up, and the long names are also looked for inside longer words;
//   - home folders: /Users/<name> or /home/<name> other than the placeholder names tests use;
//   - secrets: API keys and private keys in the shapes their providers issue them.
// A hit fails the test with the file, the line and the kind of hit, never the word itself.
//
// To add a name: node -e 'console.log(require("crypto").createHash("sha256").update("<name in lower case>").digest("hex"))'
// and add the hash with the name's length below (a long name, 8 or more characters, is also found inside words).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

import { scanText, createTextScanner, DENYLIST } from "../plugin/lib/generality.mjs";
export { scanText, DENYLIST };
const sha = s => createHash("sha256").update(s).digest("hex");

/** Optional changed files, carried as a JSON array from scope. Any unusable list means a full scan. */
function files() {
  if (process.env.ORBIT_SCAN_FILES) {
    try {
      const changed = JSON.parse(readFileSync(process.env.ORBIT_SCAN_FILES, 'utf8'));
      if (Array.isArray(changed) && changed.length && changed.every(f =>
        typeof f === 'string' && f.length && !isAbsolute(f) && !f.split('/').includes('..') && !/[\0\r\n]/.test(f))) {
        return [...new Set(changed)];
      }
    } catch { /* Missing, unreadable or malformed: scan all tracked and unignored files below. */ }
  }
  const list = (args) => execFileSync("git", ["-C", ROOT, "ls-files", "-z", ...args], { encoding: "utf8" }).split("\0").filter(Boolean);
  return [...new Set([...list([]), ...list(["--others", "--exclude-standard"])])];
}

test("the scanner finds a denylisted word whole, inside a longer word, a home folder and a secret, and reports no word", () => {
  const probe = [[8, sha("zzprobez")], [4, sha("zzpz")]];
  assert.deepEqual(scanText("nothing to see here", probe), []);
  assert.deepEqual(scanText("a line\nthe zzprobez project", probe), [{ line: 2, kind: "a denylisted name" }]);
  assert.deepEqual(scanText("const ZzProbeZClient = 1;", probe).map((h) => h.kind), ["a denylisted name"], "inside a CamelCase word");
  assert.deepEqual(scanText("~/x-zzprobez-wt", probe).length, 1, "inside a slug");
  assert.deepEqual(scanText("zzpz", probe).length, 1, "a short name, whole");
  assert.deepEqual(scanText("zzpzq", probe), [], "a short name is only ever whole: no false hits inside other words");
  assert.deepEqual(scanText("/home/someone/project and /Users/someone", probe), [], "placeholder homes");
  assert.deepEqual(scanText(`cd /${"Users"}/kim/project`, probe).map((h) => h.kind), ["a home folder that names someone"]);
  assert.deepEqual(scanText(`key = "sbp_${"0123456789abcdef".repeat(2)}01234567"`, probe).map((h) => h.kind), ["a Supabase access token"]);
  assert.deepEqual(scanText(`-----BEGIN OPENSSH ${"PRIVATE"} KEY-----`, probe).map((h) => h.kind), ["a private key"]);
  assert.ok(DENYLIST.every(([n, h]) => Number.isInteger(n) && /^[0-9a-f]{64}$/.test(h)), "the denylist is hashes only");
});

// Exercise the real test entry point in a scratch checkout, with a probe policy loaded in the child only.
async function scanFixture(t) {
  const { withoutOrbitEnv } = await import('./helpers/ops-fixture.mjs');
  const { hermeticGit } = await import('./helpers/hermetic-git.mjs');
  const { spawnExited } = await import('./helpers/child-status.mjs');
  const home = mkdtempSync(join(tmpdir(), 'orbit-scan-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const repo = join(home, 'repo'), list = join(home, 'changed.json');
  mkdirSync(repo);
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig') };
  execFileSync('git', ['init', '-q', repo], { env }); hermeticGit(repo, { env });
  for (const file of ['tests/scan.test.mjs', 'plugin/lib/generality.mjs',
    ...['ops-fixture.mjs', 'hermetic-env.mjs', 'hermetic-git.mjs', 'child-status.mjs'].map(f => `tests/helpers/${f}`)]) {
    mkdirSync(join(repo, file, '..'), { recursive: true });
    copyFileSync(join(ROOT, file), join(repo, file));
  }
  const probe = 'zz' + sha(t.name).slice(0, 12);
  const policy = join(home, 'policy.mjs');
  writeFileSync(policy, `import { DENYLIST } from './repo/plugin/lib/generality.mjs'; DENYLIST.push(${JSON.stringify([probe.length, sha(probe)])});`);
  const write = (file, text) => { mkdirSync(join(repo, file, '..'), { recursive: true }); writeFileSync(join(repo, file), text); };
  const run = (changed, { missing = false, unset = false } = {}) => {
    if (!missing) writeFileSync(list, typeof changed === 'string' ? changed : JSON.stringify(changed));
    const r = spawnExited(process.execPath, ['--import', policy, '--test', '--test-name-pattern=^Orbit holds', 'tests/scan.test.mjs'], {
      cwd: repo, env: { ...env, ...(!unset ? { ORBIT_SCAN_FILES: missing ? join(home, 'absent.json') : list } : {}) }, encoding: 'utf8',
    });
    assert.equal(r.error, undefined);
    return { status: r.status, output: r.stdout + r.stderr };
  };
  return { repo, env, probe, write, run };
}

test('changed files report every listed hit with file, line and kind, never the matched text', async t => {
  const f = await scanFixture(t);
  f.write('backlog/name.md', `safe\n${f.probe}\n`);
  f.write('backlog/home.md', `safe\n/${'Users'}/kim/project\n`);
  f.write('backlog/secret.md', `safe\nsbp_${'0123456789abcdef'.repeat(2)}01234567\n`);
  const r = f.run(['backlog/name.md', 'backlog/home.md', 'backlog/secret.md']);
  assert.equal(r.status, 1, r.output);
  for (const [file, kind] of [['name', 'a denylisted name'], ['home', 'a home folder that names someone'], ['secret', 'a Supabase access token']]) {
    assert.ok(r.output.includes(`backlog/${file}.md:2: ${kind}`), r.output);
  }
  assert.ok(!r.output.includes(f.probe), 'diagnostics do not echo the matched word');
});

test('changed files do not report hits in unlisted files', async t => {
  const f = await scanFixture(t);
  f.write('backlog/clean task.md', 'safe\n');
  f.write('unchanged.md', f.probe);
  const r = f.run(['backlog/clean task.md']);
  assert.equal(r.status, 0, r.output);
  assert.ok(!r.output.includes('unchanged.md'));
});

for (const [name, changed, options] of [
  ['unreadable', null, { missing: true }], ['empty', [], {}], ['malformed', '{', {}],
  ['invalid paths', [null], {}], ['unset', null, { unset: true }],
]) test(`${name} changed-file list scans the whole repository`, async t => {
  const f = await scanFixture(t);
  f.write('tracked.md', `safe\n${f.probe}`);
  execFileSync('git', ['add', 'tracked.md'], { cwd: f.repo, env: f.env });
  f.write('untracked.md', f.probe);
  const r = f.run(changed, options);
  assert.equal(r.status, 1, r.output);
  assert.ok(r.output.includes('tracked.md:2: a denylisted name'), r.output);
  assert.ok(r.output.includes('untracked.md:1: a denylisted name'), r.output);
});

test('changed files skip deletions and binaries and scan the new path of a rename', async t => {
  const f = await scanFixture(t);
  f.write('old.md', f.probe);
  execFileSync('git', ['add', 'old.md'], { cwd: f.repo, env: f.env });
  rmSync(join(f.repo, 'old.md'));
  f.write('binary.dat', `\0${f.probe}`);
  const clean = f.run(['old.md', 'binary.dat']);
  assert.equal(clean.status, 0, clean.output);
  f.write('new.md', f.probe);
  const renamed = f.run(['old.md', 'new.md']);
  assert.equal(renamed.status, 1, renamed.output);
  assert.ok(renamed.output.includes('new.md:1: a denylisted name'), renamed.output);
});

test('changed files refuse a file read failure other than deletion', async t => {
  const f = await scanFixture(t);
  mkdirSync(join(f.repo, 'directory'));
  const r = f.run(['directory']);
  assert.equal(r.status, 1, r.output);
  assert.ok(r.output.includes('cannot scan directory: EISDIR'), r.output);
});

test('shared candidate hashes preserve line numbers, cross-word windows and separate denylist policies',()=>{
  const probe=[[8,sha('zzprobez')],[4,sha('zzpz')]],scan=createTextScanner(probe);
  const cases=[
    ['zz pro bez',[{line:1,kind:'a denylisted name'}]],
    ['safe\nZz-Pro_BeZClient\nsafe',[{line:2,kind:'a denylisted name'}]],
    ['zzpro\nbez',[]],
    ['zzpzq\nzzpz',[{line:2,kind:'a denylisted name'}]],
    ['ordinary words',[]],
  ];
  for(let repeat=0;repeat<3;repeat++)for(const [input,want] of cases)assert.deepEqual(scan(input),want);
  assert.deepEqual(createTextScanner([])('zzprobez'),[],'a separate policy cannot inherit a prior verdict');
  assert.deepEqual(createTextScanner([[8,sha('ordinary')]])('ordinary'),[{line:1,kind:'a denylisted name'}]);
});

test('candidate hash memo expires with its scanner and evicts bounded entries without retaining long words',()=>{
  // Count real hashes in an isolated process; no production diagnostics or clock threshold.
  const script=`import assert from 'node:assert/strict';import crypto from 'node:crypto';import {syncBuiltinESMExports} from 'node:module';
const create=crypto.createHash,counts=new Map();
crypto.createHash=(...args)=>{const hash=create(...args),update=hash.update;hash.update=function(value,...rest){counts.set(value,(counts.get(value)??0)+1);return update.call(this,value,...rest);};return hash;};syncBuiltinESMExports();
const {createTextScanner}=await import('./plugin/lib/generality.mjs');
const word='validation',long='x'.repeat(65);
createTextScanner([])(word);assert.equal(counts.size,0,'empty denylist performs zero SHA-256 hashes');
const probe=[[4,'0'.repeat(64)]],scan=createTextScanner(probe);
scan(word);scan(word);assert.equal(counts.get(word),1);
createTextScanner(probe)(word);assert.equal(counts.get(word),2,'new scanner owns a fresh memo');
for(let i=0;i<20000;i++)scan('candidate'+i);
scan(word);assert.equal(counts.get(word),3,'bounded memo evicts old candidates');
scan(long);scan(long);assert.equal(counts.get(long),2,'large input words are never retained');`;
  execFileSync(process.execPath,['--input-type=module','-e',script],{cwd:ROOT,stdio:'pipe'});
});

test("Orbit holds nothing project-specific or secret: no denylisted name, home folder or secret in any file", () => {
  const found = [];
  const scan = createTextScanner();
  for (const f of files()) {
    let text;
    try { text = readFileSync(join(ROOT, f), "utf8"); }
    catch (error) {
      // The Git index can still name a working-tree deletion. Other read failures cannot prove a clean scan.
      if (error.code === "ENOENT") continue;
      throw new Error(`cannot scan ${f}: ${error.code ?? "read failed"}`);
    }
    if (text.includes("\0")) continue;   // binary
    for (const h of scan(text)) found.push(`${f}:${h.line}: ${h.kind}`);
  }
  assert.deepEqual(found, [], `remove these (the scan names the file and line, never the word):\n${found.join("\n")}`);
});
