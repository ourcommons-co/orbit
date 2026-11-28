import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname, posix } from 'node:path';
import { tmpdir } from 'node:os';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
const root = join(import.meta.dirname, '..');
const inventory = JSON.parse(readFileSync(join(root, 'tests/fixtures/review-coverage.json')));
const testFile = /^tests\/.+\.test\.[cm]?[jt]sx?$/;
// Discovery includes files a future commit can add; row validation below still requires index membership.
function discoveredFiles() {
  return new Set(execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean));
}

test('R16: every tracked runtime file is reviewed and mapped to an existing test', () => {
  const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean));
  const files = [...discoveredFiles()].filter(file => /^(?:install\.sh$|(?:bin|ops|chain|lib|plugin|claude|codex|zsh|\.githooks)\/)/.test(file)).sort();
  const report = readFileSync(join(root, 'docs/REVIEW.md'), 'utf8');
  for (const file of files) {
    assert.ok(Object.hasOwn(inventory, file), `${file}: new runtime files need a review and execution test`);
    assert.ok(report.includes('`' + file + '`'), file);
  }
  for (const [file, coveringTest] of Object.entries(inventory)) {
    assert.ok(tracked.has(file) && existsSync(join(root, file)), `${file}: mapped file must exist and be tracked`);
    assert.match(coveringTest, /^tests\/.+\.test\.[cm]?[jt]sx?$/, `${file}: expected a test path`);
    assert.ok(existsSync(join(root, coveringTest)), `${file}: missing test ${coveringTest}`);
  }
  assert.doesNotMatch(report, /^Status:\s*(open|todo)/im);
});

// orbit test affected also selects these tests; rows hold one test or a list, so the maps are separate from the one above.
// The rows live in a directory of small maps that a change adds its own file to (a path in two files selects both
// files' tests), so concurrent pull requests do not conflict (CH-MVHVEQ9A9D2D).
const EXTRA_DIR = 'tests/fixtures/review-coverage-extra';

/** The extra map files present: the directory's *.json by name. */
function extraFiles() {
  const names = existsSync(join(root, EXTRA_DIR)) ? readdirSync(join(root, EXTRA_DIR)).filter(n => n.endsWith('.json')).sort() : [];
  return names.map(n => `${EXTRA_DIR}/${n}`);
}

/** Keys a JSON object's text names twice: JSON.parse keeps the last, so a merge that adds one row twice loses a side. */
function repeatedKeys(text) {
  const seen = new Set(), repeated = new Set();
  let depth = 0, key = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      if (depth === 1 && key) {
        const name = JSON.parse(text.slice(i, j + 1));
        (seen.has(name) ? repeated : seen).add(name);
      }
      i = j;
    } else if (c === '{' || c === '[') { depth++; key = c === '{'; }
    else if (c === '}' || c === ']') depth--;
    else if (c === ':') key = false;
    else if (c === ',' && depth === 1) key = true;
  }
  return [...repeated].sort();
}

test('R16: every extra coverage row names a tracked file and one or more distinct existing tests', () => {
  const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean));
  for (const file of extraFiles()) {
    const text = readFileSync(join(root, file), 'utf8');
    let extra;
    try { extra = JSON.parse(text); } catch (e) { assert.fail(`${file}: ${e.message}`); }
    assert.ok(extra && typeof extra === 'object' && !Array.isArray(extra), `${file}: expected an object`);
    assert.deepEqual(repeatedKeys(text), [], `${file}: a row named twice selects only its last tests; join them`);
    for (const [path, covering] of Object.entries(extra)) {
      assert.ok(tracked.has(path) && existsSync(join(root, path)), `${file}: ${path}: mapped file must exist and be tracked`);
      const tests = [covering].flat();
      assert.ok(tests.length && new Set(tests).size === tests.length, `${file}: ${path}: expected one test or distinct tests`);
      for (const t of tests) {
        assert.match(String(t), /^tests\/.+\.test\.[cm]?[jt]sx?$/, `${file}: ${path}: expected a test path`);
        assert.ok(existsSync(join(root, t)), `${file}: ${path}: missing test ${t}`);
      }
    }
  }
});

// Doc and brief text (docs/**, chain/briefs/**, a top-level *.md) that a suite test reads by path must select that test
// from one of the maps, or a sentence the test matches changes with no test run locally (BF-MVHPZWXCYKXP).
const docText = /^(?:docs\/|chain\/briefs\/|[^/]+\.md$)/;
const literal = /(['"`])([\w.\/-]+)\1/g;

// A name bound to `join(import.meta.dirname, '..')`, `resolve(...)` of the same, or `fileURLToPath(new URL('..', import.meta.url))`.
const rootBinding =
  /\b([\w$]+)\s*=\s*(?:[\w.]+\()*(?:import\.meta\.dirname\s*,\s*(['"`])\.\.\/?\2|new URL\(\s*(['"`])\.\.\/?\3\s*,\s*import\.meta\.url)\s*\)/g;
/** The names a test's source binds to the repository root: `ROOT`, `repo`, `ORBIT` or any other spelling. */
const boundRoots = source => new Set([...source.matchAll(rootBinding)].map(m => m[1]));
// A path joined for a text comparison (`text.includes(join(ROOT, 'docs/X.md'))`) is named, not read.
const comparedJoin = /\.includes\(\s*(?:[\w.]+\.)?(?:join|resolve)\(\s*[\w.]+\s*(?:,\s*(['"`])[\w.\/-]+\1\s*)+\)\s*\)/g;

/**
 * Paths a test's source names: quoted whole (unless `whole` is false), relative to the test, or joined from the test's
 * directory, a base in `roots` (the names the test binds to the repository root), or a repository-relative directory in
 * `bases`.
 */
function namedPaths(source, self, { roots = new Set(), bases = new Map(), whole = true } = {}) {
  const named = [];
  // join(base, 'a', 'b') off any other base (a temporary repository, a copy) names a fixture's file, not this repository's.
  const rest = source.replace(comparedJoin, '').replace(/\b(?:join|resolve)\(\s*([\w.]+)\s*((?:,\s*(['"`])[\w.\/-]+\3\s*)+)\)/g, (_, base, args) => {
    const tail = [...args.matchAll(literal)].map(m => m[2]);
    if (bases.has(base)) named.push(posix.join(bases.get(base), ...tail));
    else if (roots.has(base)) named.push(posix.join(...tail));
    else if (base === 'import.meta.dirname') named.push(posix.join(posix.dirname(self), ...tail));
    return '';
  });
  for (const [, , path] of rest.matchAll(literal)) {
    if (/^\.\.?\//.test(path)) named.push(posix.join(posix.dirname(self), path));
    else if (whole) named.push(path);
  }
  return named;
}

/** `file: test` for each discovered file `reads(source, test)` finds a discovered test reading that no map routes to it. */
function unroutedReads(files, maps, read, reads) {
  const missing = new Set();
  for (const test of [...files].filter(f => testFile.test(f)).sort()) {
    for (const file of reads(read(test), test)) {
      if (files.has(file) && !maps.some(map => [map[file] ?? []].flat().includes(test))) missing.add(`${file}: ${test}`);
    }
  }
  return [...missing].sort();
}

/** `doc: test` for each discovered doc a discovered test names that neither map routes to it. */
function unroutedDocReads(files, maps, read) {
  return unroutedReads(files, maps, read, (source, test) =>
    namedPaths(source, test, { roots: boundRoots(source) }).filter(doc => docText.test(doc)));
}

test('R16: every doc or brief a test reads by path selects that test', () => {
  const files = discoveredFiles();
  const maps = [inventory, ...extraFiles().map(file => JSON.parse(readFileSync(join(root, file), 'utf8')))];
  assert.deepEqual(unroutedDocReads(files, maps, test => readFileSync(join(root, test), 'utf8')), [],
    `add each test to its doc's row in a file in ${EXTRA_DIR}/`);
});

// The repository's config, and each file one of its keys names (`chain.standingGrant.file`), must select a test that
// reads them too (BF-MVR6JA8UFKQ1). Nearly every fixture names its own `.orbit/config.json` (a git argument, a helper's
// file, a join off a temporary `root`), so only these read this repository's: a path relative to the test, a join off
// a name the test binds to the repository root, or a bare read of the path quoted whole (the suite runs from the root).
const CONFIG = '.orbit/config.json';
const bareConfigRead = /(?:\breadFileSync|(?<![\w$.])read)\(\s*(['"`])\.orbit\/config\.json\1/;
/** Files a test reads through this repository's `config`: the config, and the value of each key path it reads there. */
function configReads(source, self, config) {
  const roots = boundRoots(source);
  if (!bareConfigRead.test(source) && !namedPaths(source, self, { roots, whole: false }).includes(CONFIG)) return [];
  const keys = Object.keys(config);
  if (!keys.length) return [CONFIG];
  // A whole key path after a dot, not a longer one's head, nor an assignment's target (that sets a copy's key).
  const keyPath = new RegExp(`\\.((?:${keys.join('|')})(?:\\.\\w+)*)(?![\\w.]|\\s*=[^=])`, 'g');
  const values = [...source.matchAll(keyPath)].map(m => m[1].split('.').reduce((value, k) => value?.[k], config));
  return [CONFIG, ...values.filter(value => typeof value === 'string')];
}

/** `file: test` for the config, and each discovered file its keys name, that a discovered test reads and no map routes to it. */
function unroutedConfigReads(files, maps, read, config) {
  return unroutedReads(files, maps, read, (source, test) => configReads(source, test, config));
}

// Like config reads, whole quoted paths in fixture writes are not reads of this repository. A bare read or
// path.resolve used to locate a spawned script does name this repository's file (the suite runs from its root).
function chainReads(source, self) {
  const roots = boundRoots(source);
  const bare = /(?:\breadFileSync|(?<![\w$.])read|\bpath\.resolve)\(\s*(['"`])(chain\/[\w.\/-]+\.mjs)\1/g;
  return [...namedPaths(source, self, { roots, whole: false }), ...[...source.matchAll(bare)].map(m => m[2])]
    .filter(file => /^chain\/.+\.mjs$/.test(file));
}

test('R16: every chain module a test imports or reads by path selects that test', () => {
  const files = discoveredFiles();
  const maps = [inventory, ...extraFiles().map(file => JSON.parse(readFileSync(join(root, file), 'utf8')))];
  assert.deepEqual(unroutedReads(files, maps, test => readFileSync(join(root, test), 'utf8'), chainReads), [],
    `add each test to its chain module's row in a file in ${EXTRA_DIR}/`);
});

// Keep plain path strings, but mask comments, regexps and other strings (including node -e programs).
// That also keeps quotes in a regexp from swallowing a later call. These are literal-path guards, not dataflow.
function literalPathSource(source) {
  return source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|(['"`])(?:\\[\s\S]|(?!\1)[^\\])*\1|\/(?:\\[^\r\n]|\[(?:\\.|[^\]\\\r\n])*\]|[^/\\[\r\n])+\/[dgimsuvy]*/g,
    token => /^(['"`])[\w.\/-]+\1$/.test(token) ? token : ' '.repeat(token.length));
}

/** Direct literal imports only: path mentions, fixture writes and generated import expressions are not imports. */
function literalImports(source, self) {
  const imports = /(?<![\w$.])import\s*(?:\(\s*(['"])(\.\.?\/[\w.\/-]+)\1\s*(?=[,)])|(?:[\w$*{},\s]+\s+from\s*)?(['"])(\.\.?\/[\w.\/-]+)\3)/g;
  return [...literalPathSource(source).matchAll(imports)]
    .flatMap(match => namedPaths(match[0], self, { whole: false }));
}

const opsPluginImports = (source, self) => literalImports(source, self).filter(file => /^(?:ops|plugin)\/.+\.mjs$/.test(file));
const libImports = (source, self) => literalImports(source, self).filter(file => /^lib\/.+\.mjs$/.test(file));
const testModuleImports = (source, self) => literalImports(source, self).filter(file => /^tests\/.+\.mjs$/.test(file));

test('R16: every ops or plugin module a test imports selects that test', () => {
  const files = discoveredFiles();
  const maps = [inventory, ...extraFiles().map(file => JSON.parse(readFileSync(join(root, file), 'utf8')))];
  assert.deepEqual(unroutedReads(files, maps, test => readFileSync(join(root, test), 'utf8'), opsPluginImports), [],
    `add each test to its imported module's row in a file in ${EXTRA_DIR}/`);
});

test('R16: every lib module a test imports selects that test', () => {
  const files = discoveredFiles();
  const maps = [inventory, ...extraFiles().map(file => JSON.parse(readFileSync(join(root, file), 'utf8')))];
  assert.deepEqual(unroutedReads(files, maps, test => readFileSync(join(root, test), 'utf8'), libImports), [],
    `add each test to its lib module's row in a file in ${EXTRA_DIR}/`);
});

test('R16: every test module a test imports selects that test', () => {
  const files = discoveredFiles();
  const maps = [inventory, ...extraFiles().map(file => JSON.parse(readFileSync(join(root, file), 'utf8')))];
  assert.deepEqual(unroutedReads(files, maps, test => readFileSync(join(root, test), 'utf8'), testModuleImports), [],
    `add each test to its test module's row in a file in ${EXTRA_DIR}/`);
});

// Only inspect spawn/cli calls: a quoted ops path elsewhere may be an import or a fixture write. Track literal
// directory bindings too (OPS, HOOKS), so a join off a temporary repository never becomes a repository path.
function opsSpawns(source, self) {
  const roots = boundRoots(source);
  const bases = new Map();
  const urls = /\b([\w$]+)\s*=\s*fileURLToPath\(new URL\(\s*(['"`])(\.\.?\/[\w.\/-]*|\.\.)\2\s*,\s*import\.meta\.url\s*\)\)/g;
  for (const [, name, , path] of source.matchAll(urls)) bases.set(name, posix.join(posix.dirname(self), path));
  const joins = /\b([\w$]+)\s*=\s*((?:path\.)?(?:join|resolve)\(\s*[\w.]+\s*(?:,\s*(['"`])[\w.\/-]+\3\s*)+\))/g;
  for (const [, name, expr] of source.matchAll(joins)) {
    const paths = namedPaths(expr, self, { roots, bases, whole: false });
    if (paths.length) bases.set(name, paths[0]);
  }
  source = literalPathSource(source);
  // Balance calls across lines; nested path constructors belong to the surrounding spawn/cli call.
  const tokens = /(['"`])[\w.\/-]+\1|\b(?:spawn(?:Sync|Exited)?|cli)\s*\(|[()]/g;
  const calls = [];
  let start = null, depth = 0;
  for (const match of source.matchAll(tokens)) {
    const token = match[0];
    if (/^(?:spawn(?:Sync|Exited)?|cli)\s*\($/.test(token)) {
      if (start === null) start = match.index;
      depth++;
    } else if (start !== null && token === '(') depth++;
    else if (start !== null && token === ')' && --depth === 0) {
      calls.push(source.slice(start, match.index + 1));
      start = null;
    }
  }
  return calls.flatMap(call => namedPaths(call, self, { roots, bases })).filter(file => /^ops\/.+\.mjs$/.test(file));
}

test('R16: every ops script a test spawns by path selects that test', () => {
  const files = discoveredFiles();
  const maps = [inventory, ...extraFiles().map(file => JSON.parse(readFileSync(join(root, file), 'utf8')))];
  assert.deepEqual(unroutedReads(files, maps, test => readFileSync(join(root, test), 'utf8'), opsSpawns), [],
    `add each test to its ops script's row in a file in ${EXTRA_DIR}/`);
});

test('R16: every test that reads the repository config, or a file a config key names, selects that test', () => {
  const files = discoveredFiles();
  const maps = [inventory, ...extraFiles().map(file => JSON.parse(readFileSync(join(root, file), 'utf8')))];
  const config = JSON.parse(readFileSync(join(root, '.orbit/config.json'), 'utf8'));
  assert.deepEqual(unroutedConfigReads(files, maps, test => readFileSync(join(root, test), 'utf8'), config), [],
    `add each test to its file's row in a file in ${EXTRA_DIR}/`);
});

test('a doc read by a quoted, relative or root-joined path is reported until a row routes it; a fixture\'s file is not', () => {
  const tracked = new Set(['docs/A.md', 'docs/B.md', 'docs/sub/C.json', 'RULES.md', 'NOTES.md', 'chain/briefs/X.md',
    'ops/run.mjs', 'tests/a.test.mjs', 'tests/b.test.mjs']);
  const sources = {
    'tests/a.test.mjs': [
      "const ROOT = join(import.meta.dirname, '..');",
      "readFileSync('docs/A.md', 'utf8');                          // quoted whole",
      "readFileSync(new URL('../docs/B.md', import.meta.url));     // relative to the test",
      "readFileSync(join(ROOT, 'docs', 'sub', 'C.json'));          // joined from the root",
      "readFileSync(join(import.meta.dirname, '..', 'RULES.md')); // joined from the test's directory",
      "readFileSync(resolve(ROOT, 'chain/briefs/X.md'));",
      "readFileSync('ops/run.mjs');                                // runtime: the main map's rule",
    ].join('\n'),
    'tests/b.test.mjs': [
      "writeFileSync(join(dir, 'NOTES.md'), 'x');                 // a temporary repository's file",
      "assert.ok(text.includes(join(copy, 'docs/A.md')));          // a path in a copy, not a read",
      "readFileSync('docs/missing.md');                            // untracked: the read itself fails",
    ].join('\n'),
  };
  const read = test => sources[test];
  assert.deepEqual(unroutedDocReads(tracked, [{ 'docs/A.md': 'tests/x.test.mjs' }], read), [
    'RULES.md: tests/a.test.mjs', 'chain/briefs/X.md: tests/a.test.mjs', 'docs/A.md: tests/a.test.mjs',
    'docs/B.md: tests/a.test.mjs', 'docs/sub/C.json: tests/a.test.mjs',
  ]);
  assert.deepEqual(unroutedDocReads(tracked, [{ 'chain/briefs/X.md': 'tests/a.test.mjs' }, {
    'docs/A.md': ['tests/x.test.mjs', 'tests/a.test.mjs'], 'docs/B.md': 'tests/a.test.mjs',
    'docs/sub/C.json': ['tests/a.test.mjs'], 'RULES.md': 'tests/a.test.mjs',
  }], read), []);
});

// T-MVSVQBSI2D3S: the names the doc rule takes as the repository root are the ones the test binds to it, not a fixed
// spelling. `repo`, `ORBIT` and the like are reported; a `root` bound to a fixture is not, nor is a path only compared.
test('R16: a doc joined off a name bound to the repository root is reported; a join off a fixture root is not', () => {
  const tracked = new Set(['docs/X.md', 'docs/Y.md', 'docs/REFERENCE.md',
    'tests/a.test.mjs', 'tests/b.test.mjs', 'tests/c.test.mjs', 'tests/d.test.mjs']);
  const sources = {
    'tests/a.test.mjs': [
      "const repo = join(import.meta.dirname, '..');",
      "readFileSync(join(repo, 'docs', 'X.md'), 'utf8');              // joined from the root the test binds",
    ].join('\n'),
    'tests/b.test.mjs': [
      "const root = makeProject();",
      "readFileSync(join(root, 'docs/X.md'));                          // root is a fixture's here",
    ].join('\n'),
    'tests/c.test.mjs': [
      "const root = mkdtempSync(join(tmpdir(), 'orbit-'));",
      "writeFileSync(join(root, 'docs/X.md'), 'x'); readFileSync(join(root, 'docs/X.md'));",
    ].join('\n'),
    'tests/d.test.mjs': [
      'const ORBIT = fileURLToPath(new URL("..", import.meta.url));',
      'assert.ok(text.includes(join(ORBIT, "docs/REFERENCE.md")));  // a path named in a text, not a read',
      "readFileSync(join(ORBIT, 'docs/Y.md'), 'utf8');",
    ].join('\n'),
  };
  const read = test => sources[test];
  assert.deepEqual(unroutedDocReads(tracked, [], read), ['docs/X.md: tests/a.test.mjs', 'docs/Y.md: tests/d.test.mjs']);
  assert.deepEqual(unroutedDocReads(tracked, [{ 'docs/X.md': 'tests/a.test.mjs', 'docs/Y.md': ['tests/d.test.mjs'] }], read), []);
});

test('a chain module imported, read or spawned by path is reported until a row routes it; a fixture file is not', () => {
  const sources = {
    'tests/import.test.mjs': "import { x } from '../chain/x.mjs'; import('../chain/sub/y.mjs');",
    'tests/read.test.mjs': "read('chain/x.mjs'); readFileSync('chain/sub/y.mjs', 'utf8');",
    'tests/spawn.test.mjs': "spawnSync(process.execPath, [path.resolve('chain/x.mjs')]);",
    'tests/join.test.mjs': "const ROOT = join(import.meta.dirname, '..'); readFileSync(join(ROOT, 'chain', 'x.mjs'));",
    'tests/url.test.mjs': "readFileSync(new URL('../chain/x.mjs', import.meta.url));",
    'tests/dirname.test.mjs': "readFileSync(join(import.meta.dirname, '..', 'chain', 'x.mjs'));",
    'tests/routed.test.mjs': "import { x } from '../chain/x.mjs';",
    'tests/fixture.test.mjs': [
      "const root = makeProject();",
      "readFileSync(join(tmp, 'chain/x.mjs')); readFileSync(join(root, 'chain/x.mjs'));",
      "writeFileSync('chain/x.mjs', '// fixture'); p.write('chain/x.mjs', '// fixture'); p.read('chain/x.mjs');",
      "git('add', 'chain/x.mjs'); const files = ['chain/x.mjs'];",
      "import '../chain/missing.mjs'; read('chain/missing.mjs');", // untracked: the read itself fails
      "import '../ops/x.mjs'; read('chain/briefs/X.md');", // outside this guard's scope
    ].join('\n'),
  };
  const tracked = new Set(['chain/x.mjs', 'chain/sub/y.mjs', 'ops/x.mjs', 'chain/briefs/X.md', ...Object.keys(sources)]);
  const read = test => sources[test];
  const primary = { 'chain/x.mjs': 'tests/routed.test.mjs' };
  const missing = unroutedReads(tracked, [primary], read, chainReads);
  assert.deepEqual(missing, [
    'chain/sub/y.mjs: tests/import.test.mjs', 'chain/sub/y.mjs: tests/read.test.mjs',
    'chain/x.mjs: tests/dirname.test.mjs', 'chain/x.mjs: tests/import.test.mjs', 'chain/x.mjs: tests/join.test.mjs',
    'chain/x.mjs: tests/read.test.mjs', 'chain/x.mjs: tests/spawn.test.mjs', 'chain/x.mjs: tests/url.test.mjs',
  ]);
  const extra = {
    'chain/x.mjs': ['tests/dirname.test.mjs', 'tests/import.test.mjs', 'tests/join.test.mjs', 'tests/read.test.mjs',
      'tests/spawn.test.mjs', 'tests/url.test.mjs'],
    'chain/sub/y.mjs': ['tests/import.test.mjs', 'tests/read.test.mjs'],
  };
  assert.deepEqual(unroutedReads(tracked, [primary, extra], read, chainReads), []);
});

test('an ops or plugin import is reported until routed; fixture paths are not imports', () => {
  const sources = {
    'tests/static.test.mjs': "import value, { x as y } from '../ops/x.mjs'; import * as lib from '../plugin/lib/y.mjs';",
    'tests/side-effect.test.mjs': "import '../ops/x.mjs'; import \"../plugin/lib/y.mjs\";",
    'tests/nested/dynamic.test.mjs': "await import('../../ops/sub/../x.mjs'); import(\n '../../plugin/lib/y.mjs'\n);",
    'tests/routed.test.mjs': "import { x } from '../ops/x.mjs';",
    'tests/extra.test.mjs': "import '../plugin/lib/y.mjs';",
    'tests/fixture.test.mjs': [
      "const root = makeProject(); const files = ['../ops/x.mjs', '../plugin/lib/y.mjs'];",
      "writeFileSync('../ops/x.mjs', '// fixture'); p.write('plugin/lib/y.mjs', '// fixture');",
      "readFileSync(join(root, 'ops/x.mjs')); import(join(root, 'plugin/lib/y.mjs'));",
      "import(new URL('../ops/x.mjs', import.meta.url)); import('../ops/' + name);",
      "import '../ops/missing.mjs'; import '../plugin/lib/missing.mjs';", // untracked
      "import '../chain/x.mjs'; import '../ops/x.json'; import 'ops/x.mjs';", // outside scope
      "// import '../ops/x.mjs';\n/* import '../plugin/lib/y.mjs'; */",
      "const example = \"import '../ops/x.mjs';\"; const program = `import '../plugin/lib/y.mjs';`;",
      "assert.match(text, /import '../ops/x.mjs'/);",
    ].join('\n'),
  };
  const tracked = new Set(['ops/x.mjs', 'plugin/lib/y.mjs', 'chain/x.mjs', 'ops/x.json', ...Object.keys(sources)]);
  const read = test => sources[test];
  const maps = [{ 'ops/x.mjs': 'tests/routed.test.mjs' }, { 'plugin/lib/y.mjs': ['tests/extra.test.mjs'] }];
  const missing = [
    'ops/x.mjs: tests/nested/dynamic.test.mjs', 'ops/x.mjs: tests/side-effect.test.mjs', 'ops/x.mjs: tests/static.test.mjs',
    'plugin/lib/y.mjs: tests/nested/dynamic.test.mjs', 'plugin/lib/y.mjs: tests/side-effect.test.mjs',
    'plugin/lib/y.mjs: tests/static.test.mjs',
  ];
  assert.deepEqual(unroutedReads(tracked, maps, read, opsPluginImports), missing);
  for (const pair of missing) {
    const [file, test] = pair.split(': ');
    maps.push({ [file]: test });
    assert.deepEqual(unroutedReads(tracked, maps, read, opsPluginImports), missing.slice(missing.indexOf(pair) + 1),
      `routing ${pair} clears only that diagnostic`);
  }
});

test('an unrouted lib import is reported; fixture paths are excluded', () => {
  const sources = {
    'tests/static.test.mjs': "import value, { x as y } from '../lib/x.mjs'; import * as lib from '../lib/sub/y.mjs';",
    'tests/side-effect.test.mjs': "import '../lib/x.mjs'; import \"../lib/sub/y.mjs\";",
    'tests/nested/dynamic.test.mjs': "await import('../../lib/sub/../x.mjs'); import(\n '../../lib/sub/y.mjs'\n);",
    'tests/routed.test.mjs': "import { x } from '../lib/x.mjs';",
    'tests/extra.test.mjs': "import '../lib/sub/y.mjs';",
    'tests/untracked.test.mjs': "import '../lib/x.mjs';",
    'tests/fixture.test.mjs': [
      "const root = makeProject(); const files = ['../lib/x.mjs', '../lib/sub/y.mjs'];",
      "writeFileSync('../lib/x.mjs', '// fixture'); p.write('lib/sub/y.mjs', '// fixture');",
      "readFileSync(join(root, 'lib/x.mjs')); import(join(root, 'lib/sub/y.mjs'));",
      "import(new URL('../lib/x.mjs', import.meta.url)); import('../lib/' + name);",
      "import '../lib/missing.mjs';", // untracked module
      "import '../ops/x.mjs'; import '../lib/x.json'; import 'lib/x.mjs';", // outside scope
      "// import '../lib/x.mjs';\n/* import '../lib/sub/y.mjs'; */",
      "const example = \"import '../lib/x.mjs';\"; const program = `import '../lib/sub/y.mjs';`;",
      "assert.match(text, /import '../lib/x.mjs'/);",
    ].join('\n'),
  };
  const tracked = new Set(['lib/x.mjs', 'lib/sub/y.mjs', 'ops/x.mjs', 'lib/x.json', ...Object.keys(sources)]);
  tracked.delete('tests/untracked.test.mjs');
  const read = test => sources[test];
  const maps = [{ 'lib/x.mjs': 'tests/routed.test.mjs' }, { 'lib/sub/y.mjs': ['tests/extra.test.mjs'] }];
  const missing = [
    'lib/sub/y.mjs: tests/nested/dynamic.test.mjs', 'lib/sub/y.mjs: tests/side-effect.test.mjs',
    'lib/sub/y.mjs: tests/static.test.mjs', 'lib/x.mjs: tests/nested/dynamic.test.mjs',
    'lib/x.mjs: tests/side-effect.test.mjs', 'lib/x.mjs: tests/static.test.mjs',
  ];
  assert.deepEqual(unroutedReads(tracked, maps, read, libImports), missing);
  for (const [index, pair] of missing.entries()) {
    const [file, test] = pair.split(': ');
    if (!Object.hasOwn(maps[0], file)) maps[0][file] = test;
    else maps.push({ [file]: test });
    assert.deepEqual(unroutedReads(tracked, maps, read, libImports), missing.slice(index + 1),
      `routing ${pair} clears only that diagnostic`);
  }
});

test('an unrouted test-module import is reported; fixture paths are excluded', () => {
  const sources = {
    'tests/static.test.mjs': "import value, { x as y } from './helpers/x.mjs'; import * as fixture from './fixtures/y.mjs'; import { z } from './shared.test.mjs';",
    'tests/side-effect.test.mjs': "import './helpers/x.mjs'; import './fixtures/y.mjs'; import './shared.test.mjs';",
    'tests/nested/dynamic.test.mjs': "await import('../helpers/sub/../x.mjs'); import(\n '../fixtures/y.mjs'\n); import('../shared.test.mjs');",
    'tests/shared.test.mjs': '',
    'tests/routed.test.mjs': "import './helpers/x.mjs';",
    'tests/extra.test.mjs': "import './fixtures/y.mjs';",
    'tests/untracked.test.mjs': "import './helpers/x.mjs';",
    'tests/fixture.test.mjs': [
      "const root = makeProject(); const files = ['./helpers/x.mjs', './fixtures/y.mjs', './shared.test.mjs'];",
      "writeFileSync('./helpers/x.mjs', '// fixture'); p.write('tests/fixtures/y.mjs', '// fixture');",
      "readFileSync('./helpers/x.mjs'); readFileSync(join(root, 'tests/shared.test.mjs'));",
      "import(join(root, 'tests/fixtures/y.mjs')); import(new URL('./helpers/x.mjs', import.meta.url));",
      "import('./helpers/' + name); import('./helpers/x.mjs' + suffix);",
      "import './helpers/missing.mjs'; import './missing.test.mjs';", // untracked modules
      "import '../lib/x.mjs'; import './helpers/x.json'; import 'tests/helpers/x.mjs';", // outside scope
      "// import './helpers/x.mjs';\n/* import './fixtures/y.mjs'; */",
      "const example = \"import './helpers/x.mjs';\"; const program = `import './shared.test.mjs';`;",
      "assert.match(text, /import './fixtures/y.mjs'/);",
    ].join('\n'),
  };
  const tracked = new Set(['tests/helpers/x.mjs', 'tests/fixtures/y.mjs', 'lib/x.mjs', 'tests/helpers/x.json', ...Object.keys(sources)]);
  tracked.delete('tests/untracked.test.mjs');
  const read = test => sources[test];
  const maps = [{ 'tests/helpers/x.mjs': 'tests/routed.test.mjs' }, { 'tests/fixtures/y.mjs': ['tests/extra.test.mjs'] }];
  const missing = [
    'tests/fixtures/y.mjs: tests/nested/dynamic.test.mjs', 'tests/fixtures/y.mjs: tests/side-effect.test.mjs',
    'tests/fixtures/y.mjs: tests/static.test.mjs', 'tests/helpers/x.mjs: tests/nested/dynamic.test.mjs',
    'tests/helpers/x.mjs: tests/side-effect.test.mjs', 'tests/helpers/x.mjs: tests/static.test.mjs',
    'tests/shared.test.mjs: tests/nested/dynamic.test.mjs', 'tests/shared.test.mjs: tests/side-effect.test.mjs',
    'tests/shared.test.mjs: tests/static.test.mjs',
  ];
  assert.deepEqual(unroutedReads(tracked, maps, read, testModuleImports), missing);
  for (const [index, pair] of missing.entries()) {
    const [file, test] = pair.split(': ');
    if (!Object.hasOwn(maps[0], file)) maps[0][file] = test;
    else maps.push({ [file]: test });
    assert.deepEqual(unroutedReads(tracked, maps, read, testModuleImports), missing.slice(index + 1),
      `routing ${pair} clears only that diagnostic`);
  }
});

test('an ops script spawned by path is reported until a row routes it; a fixture file is not', () => {
  const sources = {
    'tests/spawn.test.mjs': "const OPS = join(import.meta.dirname, '..', 'ops'); spawnSync(process.execPath, [join(OPS, 'x.mjs')]);",
    'tests/cli.test.mjs': "f.cli('ops/x.mjs', []);",
    'tests/root.test.mjs': "const ROOT = join(import.meta.dirname, '..'); spawn(process.execPath, [join(ROOT, 'ops', 'x.mjs')]);",
    'tests/alias.test.mjs': "const repo = fileURLToPath(new URL('..', import.meta.url)); const OPS = join(repo, 'ops'); spawnSync(process.execPath, [join(OPS, 'x.mjs'), join(repo, 'ops/x.mjs')]);",
    'tests/url.test.mjs': "const OPS = fileURLToPath(new URL('../ops/', import.meta.url)); spawn(process.execPath, [join(OPS, 'x.mjs')]);",
    'tests/hooks.test.mjs': "const HOOKS = join(import.meta.dirname, '..', 'plugin', 'hooks'); spawnSync(process.execPath, [join(HOOKS, '..', '..', 'ops', 'x.mjs')]);",
    'tests/resolve.test.mjs': "assert.match(text, /Orbit's icon/); spawnSync(process.execPath, [resolve('ops/x.mjs')]);",
    'tests/dirname.test.mjs': "spawnSync(process.execPath, [resolve(import.meta.dirname, '../ops/x.mjs')]);",
    'tests/multiline.test.mjs': "spawnSync(\n process.execPath, [\n path.resolve('ops/x.mjs')\n ]); f.cli(\n 'ops/x.mjs'\n);",
    'tests/routed.test.mjs': "spawnSync(process.execPath, ['ops/x.mjs']);",
    'tests/extra.test.mjs': "f.cli('ops/x.mjs');",
    'tests/fixture.test.mjs': [
      "const root = makeProject(); const OPS = join(root, 'ops');",
      "spawnSync(process.execPath, [join(tmp, 'ops/x.mjs')]);",
      "spawnSync(process.execPath, [join(root, 'ops/x.mjs'), join(OPS, 'x.mjs')]);",
      "f.cli(join(tmp, 'ops/x.mjs')); writeFileSync('ops/x.mjs', '// fixture');",
      "import '../ops/x.mjs'; readFileSync('ops/x.mjs');", // imports and reads are outside this guard's scope
      "spawnSync(process.execPath, ['--input-type=module', '-e', `import '../ops/x.mjs'`]);",
      "// spawnSync(process.execPath, ['ops/x.mjs']);",
      "/* f.cli('ops/x.mjs'); */ const example = \"f.cli('ops/x.mjs')\";",
      "spawnSync(process.execPath, ['ops/missing.mjs']);", // untracked: the spawn itself fails
    ].join('\n'),
  };
  const tracked = new Set(['ops/x.mjs', ...Object.keys(sources)]);
  const read = test => sources[test];
  const maps = [{ 'ops/x.mjs': 'tests/routed.test.mjs' }, { 'ops/x.mjs': ['tests/extra.test.mjs'] }];
  const spawners = ['alias', 'cli', 'dirname', 'hooks', 'multiline', 'resolve', 'root', 'spawn', 'url']
    .map(name => `tests/${name}.test.mjs`);
  assert.deepEqual(unroutedReads(tracked, maps, read, opsSpawns), spawners.map(test => `ops/x.mjs: ${test}`));
  assert.deepEqual(unroutedReads(tracked, [...maps, { 'ops/x.mjs': spawners }], read, opsSpawns), []);
});

test('R16: a test reading the repository config, or a file a config key names, is reported until a row routes it', () => {
  const key = (...path) => ['config', 'chain', ...path].join('.'); // built, so this file reads no key of Orbit's config
  const config = { chain: { standingGrant: { file: 'grants/RUN.md' }, programGrant: { file: 'grants/PROGRAM.md' },
    plans: 'grants' } };
  const tracked = new Set(['.orbit/config.json', 'grants/RUN.md', 'grants/PROGRAM.md', 'docs/A.md',
    'tests/a.test.mjs', 'tests/b.test.mjs', 'tests/c.test.mjs', 'tests/d.test.mjs']);
  const sources = {
    'tests/a.test.mjs': [
      "const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');",
      "const config = JSON.parse(read('.orbit/config.json'));             // a bare read, quoted whole",
      `assert.match(read(${key('standingGrant', 'file')}), /units/);      // the file a key names`,
    ].join('\n'),
    'tests/b.test.mjs': [
      "const ROOT = fileURLToPath(new URL('..', import.meta.url));",
      "JSON.parse(readFileSync(join(ROOT, '.orbit', 'config.json')));      // joined from the root the test binds",
    ].join('\n'),
    'tests/c.test.mjs': [
      "JSON.parse(readFileSync(new URL('../.orbit/config.json', import.meta.url))); // relative to the test",
      `${key('programGrant', 'file')} = 'missing.md';                     // sets a copy's key, reads no file`,
      `assert.equal(${key('plans')}, 'grants');                           // a directory, not a file`,
    ].join('\n'),
    'tests/d.test.mjs': [
      "const root = makeProject();",
      "writeFileSync(join(dir, '.orbit/config.json'), '{}');               // a temporary repository's config",
      "const c = JSON.parse(readFileSync(join(root, '.orbit/config.json'))); // root is a fixture's here",
      "git('add', '.orbit/config.json'); p.read('.orbit/config.json'); put({ '.orbit/config.json': '{}' });",
      `read(${key('standingGrant', 'file')}); readFileSync('docs/A.md');  // a fixture config's key; a doc is R16's other rule`,
    ].join('\n'),
  };
  const read = test => sources[test];
  assert.deepEqual(unroutedConfigReads(tracked, [], read, config), [
    '.orbit/config.json: tests/a.test.mjs', '.orbit/config.json: tests/b.test.mjs', '.orbit/config.json: tests/c.test.mjs',
    'grants/RUN.md: tests/a.test.mjs',
  ]);
  assert.deepEqual(unroutedConfigReads(tracked, [{ '.orbit/config.json': ['tests/a.test.mjs', 'tests/b.test.mjs'] },
    { '.orbit/config.json': 'tests/c.test.mjs', 'grants/RUN.md': 'tests/a.test.mjs' }], read, config), []);
  const untracked = new Set([...tracked].filter(file => file !== 'grants/RUN.md'));
  assert.deepEqual(unroutedConfigReads(untracked, [{ '.orbit/config.json': ['tests/a.test.mjs', 'tests/b.test.mjs', 'tests/c.test.mjs'] }],
    read, config), [], 'an untracked file: the read itself fails');
});

function inventoryProject(t) {
  const repo = mkdtempSync(join(tmpdir(), 'orbit-inventory-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const write = (file, text = '// fixture\n') => {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), text);
  };
  const map = {
    'ops/runtime.mjs': 'tests/runtime.test.mjs',
    'tests/helpers/ci.mjs': 'tests/runtime.test.mjs',
    'tests/helpers/hermetic-git.mjs': 'tests/review-inventory.test.mjs',
    'tests/helpers/hermetic-env.mjs': 'tests/review-inventory.test.mjs',
    'tests/helpers/child-status.mjs': 'tests/review-inventory.test.mjs',
    'docs/REVIEW.md': 'tests/review-inventory.test.mjs', // the copied test reads it
    '.orbit/config.json': 'tests/review-inventory.test.mjs', // and this
  };
  for (const file of [...Object.keys(map), ...Object.values(map)]) write(file);
  write('docs/REVIEW.md', '`ops/runtime.mjs`\n');
  write('.orbit/config.json', '{}\n');
  write('tests/fixtures/review-coverage.json', JSON.stringify(map));
  write('tests/review-inventory.test.mjs', readFileSync(join(root, 'tests/review-inventory.test.mjs'), 'utf8'));
  write('tests/helpers/hermetic-git.mjs', readFileSync(join(root, 'tests/helpers/hermetic-git.mjs'), 'utf8')); // the copied test imports it
  write('tests/helpers/hermetic-env.mjs', readFileSync(join(root, 'tests/helpers/hermetic-env.mjs'), 'utf8')); // and this
  write('tests/helpers/child-status.mjs', readFileSync(join(root, 'tests/helpers/child-status.mjs'), 'utf8'));
  const git = (...args) => execFileSync('git', args, { cwd: repo, stdio: 'pipe' });
  git('init', '-q'); hermeticGit(repo);
  git('add', '.');
  const env = hermeticEnv();
  const run = () => spawnExited(process.execPath, [
    '--test', '--test-name-pattern=^R16: every', 'tests/review-inventory.test.mjs',
  ], { cwd: repo, env, encoding: 'utf8' });
  return { repo, map, write, git, run };
}

test('inventory accepts an existing tracked non-runtime key with an existing test', t => {
  const p = inventoryProject(t);
  const r = p.run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('inventory rejects a stale non-runtime key after its helper is removed', t => {
  const p = inventoryProject(t);
  p.git('rm', '-qf', 'tests/helpers/ci.mjs');
  const r = p.run();
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /tests\/helpers\/ci\.mjs/);
});

test('inventory still rejects a tracked runtime file without a map entry', t => {
  const p = inventoryProject(t);
  p.write('ops/unmapped.mjs');
  p.git('add', 'ops/unmapped.mjs');
  const r = p.run();
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /ops\/unmapped\.mjs/);
});

test('R16: an untracked runtime file with no row is reported; an ignored one is not', t => {
  const p = inventoryProject(t);
  p.write('ops/unmapped.mjs');
  let r = p.run();
  assert.notEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /ops\/unmapped\.mjs: new runtime files need a review and execution test/);
  p.write('.gitignore', 'ops/unmapped.mjs\n');
  r = p.run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('R16: an untracked lib module or test file is walked by the import cases', async t => {
  for (const untracked of ['module', 'test']) {
    await t.test(`untracked ${untracked}`, t => {
      const p = inventoryProject(t);
      const module = ['lib', 'unmapped.mjs'].join('/');
      const importingTest = untracked === 'module' ? 'tests/runtime.test.mjs' : 'tests/untracked.test.mjs';
      p.write(module);
      if (untracked === 'test') {
        p.map[module] = 'tests/runtime.test.mjs';
        p.write('tests/fixtures/review-coverage.json', JSON.stringify(p.map));
        p.write('docs/REVIEW.md', '`ops/runtime.mjs`\n`' + module + '`\n');
        p.git('add', '.');
      }
      p.write(importingTest, `import '../${module}';\n`);
      let r = p.run();
      assert.notEqual(r.status, 0, r.stdout + r.stderr);
      assert.ok((r.stdout + r.stderr).includes(`${module}: ${importingTest}`), r.stdout + r.stderr);
      p.write('.gitignore', `${untracked === 'module' ? module : importingTest}\n`);
      r = p.run();
      assert.equal(r.status, 0, r.stdout + r.stderr);
    });
  }
});

test('inventory rejects a non-runtime key that exists only as an untracked file', t => {
  const p = inventoryProject(t);
  p.git('rm', '--cached', '-q', 'tests/helpers/ci.mjs');
  const r = p.run();
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /tests\/helpers\/ci\.mjs/);
});

test('inventory rejects a non-runtime key whose covering test is missing', t => {
  const p = inventoryProject(t);
  p.map['tests/helpers/ci.mjs'] = 'tests/missing.test.mjs';
  p.write('tests/fixtures/review-coverage.json', JSON.stringify(p.map));
  const r = p.run();
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /tests\/missing\.test\.mjs/);
});

test('inventory accepts an extra row naming several existing tests and rejects a missing or empty one', t => {
  const p = inventoryProject(t);
  p.write('tests/docs.test.mjs');
  p.write('tests/fixtures/review-coverage-extra/fixture.json', JSON.stringify({ 'ops/runtime.mjs': ['tests/runtime.test.mjs', 'tests/docs.test.mjs'] }));
  p.git('add', '.');
  let r = p.run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const extra of [{ 'ops/runtime.mjs': ['tests/runtime.test.mjs', 'tests/missing.test.mjs'] }, { 'ops/runtime.mjs': [] },
    { 'ops/gone.mjs': 'tests/docs.test.mjs' }]) {
    p.write('tests/fixtures/review-coverage-extra/fixture.json', JSON.stringify(extra));
    r = p.run();
    assert.notEqual(r.status, 0, JSON.stringify(extra));
    assert.match(r.stdout + r.stderr, /ops\/(runtime|gone)\.mjs/);
  }
});

test('inventory reads the extra-map directory and rejects a row named twice, a broken file, and a missing test', t => {
  const p = inventoryProject(t);
  const dir = 'tests/fixtures/review-coverage-extra';
  const a = JSON.stringify({ 'ops/runtime.mjs': ['tests/docs.test.mjs'] });
  const b = '{\n  "tests/helpers/ci.mjs": "tests/docs.test.mjs"\n}\n';
  p.write('tests/docs.test.mjs');
  p.write(`${dir}/a.json`, a);
  p.write(`${dir}/b.json`, b);
  p.git('add', '.');
  let r = p.run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const [file, text, ...named] of [
    ['b.json', '{\n  "tests/helpers/ci.mjs": "tests/docs.test.mjs",\n  "tests/helpers/ci.mjs": "tests/runtime.test.mjs"\n}\n',
      /b\.json: a row named twice/, /tests\/helpers\/ci\.mjs/],
    ['b.json', '{broken', /b\.json/],
    ['b.json', JSON.stringify({ 'tests/helpers/ci.mjs': 'tests/missing.test.mjs' }), /b\.json: tests\/helpers\/ci\.mjs: missing test/],
  ]) {
    p.write(`${dir}/${file}`, text);
    r = p.run();
    assert.notEqual(r.status, 0, text);
    for (const pattern of named) assert.match(r.stdout + r.stderr, pattern, text);
    p.write(`${dir}/a.json`, a);
    p.write(`${dir}/b.json`, b);
  }
});

test('inventory rejects a test that starts reading a doc no row routes to it, and accepts it once a row does', t => {
  const p = inventoryProject(t);
  const doc = ['docs', 'GUIDE.md'].join('/'); // built, so the copy of this file names no doc of the fixture's
  p.write(doc, '# Guide\n');
  p.write('tests/guide.test.mjs', `readFileSync('${doc}', 'utf8');\n`);
  p.git('add', '.');
  let r = p.run();
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /docs\/GUIDE\.md: tests\/guide\.test\.mjs/);
  p.write('tests/fixtures/review-coverage-extra/fixture.json', JSON.stringify({ [doc]: 'tests/guide.test.mjs' }));
  p.git('add', '.');
  r = p.run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
