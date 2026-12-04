// Read-only local test selection. Runtime roots match tests/review-inventory.test.mjs;
// static ESM import discovery maps test files to their whole transitive runtime and helper closure,
// the suite command's preloads (package.json's test script) route their closure to every test,
// and tests/fixtures/review-coverage.json supplies overrides for shell scripts and non-ESM files.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, mainCheckout, validBranch } from '../plugin/lib/config.mjs';

const MAP = 'tests/fixtures/review-coverage.json';
// Optional directory of small override maps (retained for adopter compatibility; Orbit itself uses static ESM tracing).
const EXTRA_DIR = 'tests/fixtures/review-coverage-extra';
const runtime = /^(?:install\.sh$|(?:bin|ops|chain|lib|plugin|claude|codex|zsh|\.githooks)\/)/;
const testFile = /^tests\/.+\.test\.[cm]?[jt]sx?$/;
const BACKLOG_LINT = 'tests/backlog-lint.test.mjs';
const STATIC_SAFETY = 'tests/static-safety.test.mjs';
const TEST_SCANNERS = Object.freeze(['tests/review-inventory.test.mjs', 'tests/child-status.test.mjs', STATIC_SAFETY, 'tests/no-clock-coordination.test.mjs',
  'tests/env-isolation.test.mjs', 'tests/chain-env-isolation.test.mjs']);
// The pull-request pre-screen (.github/workflows/test.yml) always runs these repository-wide guards and core CLIs.
export const PRESCREEN_FLOOR = Object.freeze(['tests/review-inventory.test.mjs', 'tests/child-status.test.mjs', STATIC_SAFETY,
  'tests/no-clock-coordination.test.mjs', BACKLOG_LINT, 'tests/scan.test.mjs', 'tests/env-isolation.test.mjs',
  'tests/operator-docs.test.mjs', 'tests/backlog-cli.test.mjs', 'tests/harnesses.test.mjs']);
const PRESCREEN_WORKFLOW = '.github/workflows/test.yml';
export const PRESCREEN_BUDGET_MS = 1_200_000;
const TIMINGS = 'tests/fixtures/ci-timings.json';

// Mask comments and regexps while keeping string literals intact so import specifiers are never blanked.
function stripNonImportNoise(source) {
  return source.replace(
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|(['"`])(?:\\[\s\S]|(?!\1)[^\\])*\1|\/(?:\\[^\r\n]|\[(?:\\.|[^\]\\\r\n])*\]|[^/\\[\r\n])+\/[dgimsuvy]*/g,
    (m, quote) => (quote ? m : ' '.repeat(m.length)),
  );
}

const RELATIVE_IMPORT = /(?<![\w$.])(?:(?:import|export)\s+(?:[\w$*{},\s]+\s+from\s+)?['"](\.\.?\/[^'"]+)['"]|import\s*\(\s*['"](\.\.?\/[^'"]+)['"]\s*[,)])/g;
const OPS_SPAWN = /\bops\/[\w.-]+\.mjs\b/g;
const OPS_JOIN_SPAWN = /\bjoin\(\s*OPS\s*,\s*['"]([\w.-]+\.mjs)['"]\s*\)/g;

/** Direct relative ESM specifiers resolved to repo-relative POSIX paths for one JS/MJS file. */
export function extractRelativeImports(source, selfPath) {
  const clean = stripNonImportNoise(source);
  const out = [];
  for (const m of clean.matchAll(RELATIVE_IMPORT)) {
    const spec = m[1] || m[2];
    if (!spec || spec.includes('..') && !spec.startsWith('.')) continue;
    const resolved = posix.normalize(posix.join(posix.dirname(selfPath), spec));
    if (!resolved.startsWith('..')) out.push(resolved);
  }
  return out;
}

/** Collect test files under `tests/` recursively (skipping fixtures and node_modules). */
function walkTestFiles(root, dir = 'tests', out = []) {
  const full = join(root, dir);
  if (!existsSync(full)) return out;
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'fixtures' || entry.name === '.git') continue;
    const rel = posix.join(dir, entry.name);
    if (entry.isDirectory()) walkTestFiles(root, rel, out);
    else if (testFile.test(rel)) out.push(rel);
  }
  return out;
}

/** A memoised reader of one file's existing relative static imports. */
function importReader(root) {
  const importCache = new Map();
  return (rel) => {
    if (importCache.has(rel)) return importCache.get(rel);
    const full = join(root, rel);
    let list = [];
    if (existsSync(full) && /\.[cm]?[jt]sx?$/.test(rel)) {
      try { list = extractRelativeImports(readFileSync(full, 'utf8'), rel).filter(p => existsSync(join(root, p))); }
      catch { list = []; }
    }
    importCache.set(rel, list);
    return list;
  };
}

/**
 * Discover static ESM import coverage: returns `{ [repoRelPath]: string[] }` mapping every imported
 * runtime/helper/script module (the whole transitive closure unless `maxDepth` caps it) to the tests that import it.
 * A test that breaks when a module several edges away is broken still executes it (BF-MX4DKULVG5DN).
 */
export function staticImportCoverage(root, { maxDepth = Infinity } = {}) {
  const tests = walkTestFiles(root).sort();
  const importsOf = importReader(root);
  const coverage = new Map();
  const add = (target, t) => {
    let set = coverage.get(target);
    if (!set) { set = new Set(); coverage.set(target, set); }
    set.add(t);
  };
  for (const t of tests) {
    // Also detect direct ops/*.mjs script spawns in tests so CLI spawn tests auto-select without JSON maps.
    try {
      const src = stripNonImportNoise(readFileSync(join(root, t), 'utf8'));
      for (const m of src.matchAll(OPS_SPAWN)) {
        if (existsSync(join(root, m[0]))) add(m[0], t);
      }
      for (const m of src.matchAll(OPS_JOIN_SPAWN)) {
        const rel = `ops/${m[1]}`;
        if (existsSync(join(root, rel))) add(rel, t);
      }
    } catch { /* unreadable test skipped */ }
    const seen = new Set([t]);
    let frontier = importsOf(t);
    for (let depth = 1; depth <= maxDepth && frontier.length; depth++) {
      const next = [];
      for (const dep of frontier) {
        if (seen.has(dep)) continue;
        seen.add(dep);
        add(dep, t);
        if (depth < maxDepth) next.push(...importsOf(dep));
      }
      frontier = next;
    }
  }
  return Object.fromEntries([...coverage.entries()].map(([k, v]) => [k, [...v].sort()]));
}

const PRELOAD_FLAG = /^(?:--import|--require|-r)(?:=(.*))?$/;

/** Repository files the suite command (package.json's `scripts.test`) preloads into every test process. */
export function suitePreloads(root) {
  let script;
  try { script = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))?.scripts?.test; }
  catch (e) { if (e.code === 'ENOENT') return []; throw new Error(`package.json: ${e.message}`); }
  if (typeof script !== 'string') return [];
  const unquote = word => word?.replace(/^(['"])(.*)\1$/, '$2');
  const words = script.split(/\s+/).map(unquote);
  const out = new Set();
  words.forEach((word, i) => {
    const flag = word.match(PRELOAD_FLAG);
    if (!flag) return;
    const spec = unquote(flag[1]) ?? words[i + 1];
    if (!spec || !/^\.\.?\//.test(spec)) return;
    const rel = posix.normalize(spec);
    if (!rel.startsWith('..') && existsSync(join(root, rel))) out.add(rel);
  });
  return [...out].sort();
}

/**
 * Suite bootstrap coverage, kept apart from test imports: under the suite command every test process loads each
 * preload, so the preload and its static closure map to every test, including tests that import none of it.
 */
export function suitePreloadCoverage(root) {
  const preloads = suitePreloads(root);
  if (!preloads.length) return {};
  const tests = walkTestFiles(root).sort(), importsOf = importReader(root);
  const closure = new Set();
  for (const queue = [...preloads]; queue.length;) {
    const file = queue.pop();
    if (closure.has(file)) continue;
    closure.add(file);
    queue.push(...importsOf(file));
  }
  return Object.fromEntries([...closure].sort().map(file => [file, tests]));
}

/** Select from repository-relative paths; filesystem/deletion handling belongs to the caller. */
export function selectAffected(changed, coverage, previous = null, extra = [],
  { backlogDir = null, staticCoverage = null, bootstrapCoverage = null } = {}) {
  const tests = new Set(), unmapped = new Set();
  const backlog = backlogDir ? `${posix.normalize(backlogDir).replace(/\/+$/, '')}/` : null;
  const allMaps = [previous, coverage, staticCoverage, bootstrapCoverage, ...extra];
  for (const file of changed) {
    if (testFile.test(file)) {
      tests.add(file);
      for (const scanner of TEST_SCANNERS) tests.add(scanner);
    }
    if (backlog && file.startsWith(backlog)) tests.add(BACKLOG_LINT);
    if (runtime.test(file)) tests.add(STATIC_SAFETY);
    if (file.startsWith(`${EXTRA_DIR}/`)) {
      for (const reader of ['tests/review-inventory.test.mjs', 'tests/ops-test-affected.test.mjs', 'tests/test-affected.test.mjs']) {
        tests.add(reader);
      }
    }
    // Structural doc checks cover README, top-level docs/*.md (excluding docs/research/** & docs/superpowers/**), bin/orbit and .orbit/config.json.
    if (file === 'README.md' || /^docs\/[^/]+\.md$/.test(file) || file === 'bin/orbit' || file === '.orbit/config.json') {
      tests.add('tests/operator-docs.test.mjs');
    }
    for (const map of allMaps) {
      if (map && Object.hasOwn(map, file)) for (const covering of [map[file]].flat()) tests.add(covering);
    }
    const mappedNow = [coverage, staticCoverage, bootstrapCoverage].some(map => map && Object.hasOwn(map, file));
    if (!mappedNow && (runtime.test(file) || (previous && Object.hasOwn(previous, file)))) unmapped.add(file);
  }
  return { tests: [...tests].sort(), unmapped: [...unmapped].sort() };
}

const testPath = file => typeof file === 'string' && testFile.test(file)
  && !file.split('/').some(part => part === '..' || part === '.');

function parseMap(text, { lists = false } = {}) {
  const coverage = JSON.parse(text);
  if (!coverage || typeof coverage !== 'object' || Array.isArray(coverage)
    || Object.values(coverage).some(tests => !(lists && Array.isArray(tests)
      ? tests.length && tests.every(testPath) : testPath(tests)))) {
    throw new Error(lists ? 'expected an object mapping paths to a tests/*.test.* path or a non-empty list of them'
      : 'expected an object mapping runtime paths to tests/*.test.* paths');
  }
  return coverage;
}

/** Each *.json file a listing of EXTRA_DIR names, by name. */
const extraPaths = names => names.filter(name => name.endsWith('.json')).sort().map(name => `${EXTRA_DIR}/${name}`);

/** A working tree's optional extra maps, in extraPaths order; an absent file or directory adds none. */
export function extraMaps(root) {
  let names = [];
  try { names = readdirSync(join(root, EXTRA_DIR)); }
  catch (e) { if (e.code !== 'ENOENT') throw new Error(`${EXTRA_DIR}: ${e.message}`); }
  const maps = [];
  for (const file of extraPaths(names)) {
    try { maps.push(parseMap(readFileSync(join(root, file), 'utf8'), { lists: true })); }
    catch (e) { if (e.code !== 'ENOENT') throw new Error(`${file}: ${e.message}`); }
  }
  return maps;
}

/** The current and fork-point extra maps; any may be absent, and none changes what counts as unmapped. */
function readExtra(root, fork) {
  const maps = extraMaps(root);
  const listed = new Set(git(root, 'ls-tree', '--name-only', fork, '--', `${EXTRA_DIR}/`).split('\n'));
  const names = [...listed].filter(file => file.startsWith(`${EXTRA_DIR}/`)).map(file => file.slice(EXTRA_DIR.length + 1));
  for (const file of extraPaths(names).filter(file => listed.has(file))) {
    try { maps.push(parseMap(git(root, 'show', `${fork}:${file}`), { lists: true })); }
    catch (e) { throw new Error(`${file} at ${fork.slice(0, 12)}: ${e.message}`); }
  }
  return maps;
}

function git(cwd, ...args) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    throw new Error(`git ${args[0]}: ${e.stderr?.trim() || e.message}`);
  }
}

/** Compare the branch and working tree to their fork point; never fetch or change repository state. */
export function affectedTests({ cwd = process.cwd(), base } = {}) {
  const root = git(cwd, 'rev-parse', '--show-toplevel').trim();
  const config = readConfig(root) ?? readConfig(mainCheckout(root));
  base ||= config?.branches?.base ?? 'main';
  const branch = base.replace(/^origin\//, '');
  if (!validBranch(branch)) throw new Error(`invalid base ${base}`);
  const ref = `origin/${branch}`;
  const fork = git(root, 'merge-base', ref, 'HEAD').trim();
  const changed = new Set([
    // --no-renames keeps both paths, so removing/renaming a runtime file still selects its old test.
    ...git(root, 'diff', '--name-only', '--no-renames', '-z', fork, '--').split('\0'),
    ...git(root, 'diff', '--cached', '--name-only', '--no-renames', '-z', fork, '--').split('\0'),
    ...git(root, 'ls-files', '--others', '--exclude-standard', '-z').split('\0'),
  ].filter(Boolean));
  let coverage = null, previous = null;
  try {
    coverage = parseMap(readFileSync(join(root, MAP), 'utf8'));
    if (git(root, 'ls-tree', '--name-only', fork, '--', MAP).trim()) {
      previous = parseMap(git(root, 'show', `${fork}:${MAP}`));
    }
  } catch (e) {
    if (e.code !== 'ENOENT') throw new Error(`${MAP}: ${e.message}`);
  }
  const backlogDir = typeof config?.backlog?.dir === 'string' ? config.backlog.dir : null;
  const staticCoverage = staticImportCoverage(root), bootstrapCoverage = suitePreloadCoverage(root);
  const selected = selectAffected(changed, coverage, previous, readExtra(root, fork), { backlogDir, staticCoverage, bootstrapCoverage });
  return {
    ...selected,
    tests: selected.tests.filter(file => existsSync(join(root, file))),
    unmapped: selected.unmapped.filter(file => existsSync(join(root, file))
      || !(previous && Object.hasOwn(previous, file))),
    mapAbsent: coverage === null,
    changed: [...changed].sort(),
  };
}

/** The serial time of these files on recorded durations; a file not yet measured counts as the mean of those that are. */
export function predictedMs(files, durations) {
  const measured = Object.values(durations);
  const mean = measured.reduce((a, b) => a + b, 0) / measured.length;
  return files.reduce((total, file) => total + (Object.hasOwn(durations, file) ? durations[file] : mean), 0);
}

/** What a pull request runs: its selection and the floor on one runner, or why it falls open to the full Linux matrix. */
export function prescreen({ cwd = process.cwd(), base } = {}) {
  const { tests, unmapped, mapAbsent, changed } = affectedTests({ cwd, base });
  const root = git(cwd, 'rev-parse', '--show-toplevel').trim();
  const selected = [...new Set([...tests, ...PRESCREEN_FLOOR.filter(file => existsSync(join(root, file)))])].sort();
  const reasons = unmapped.map(file => `unmapped ${file}`);
  if (mapAbsent) reasons.push(`map absent: ${MAP}`);
  if (changed.includes(PRESCREEN_WORKFLOW)) reasons.push(`changed ${PRESCREEN_WORKFLOW}`);
  const timings = join(root, TIMINGS);
  if (!existsSync(timings)) reasons.push(`timings absent: ${TIMINGS}`);
  else {
    const predicted = predictedMs(selected, JSON.parse(readFileSync(timings, 'utf8')).duration_ms);
    if (predicted > PRESCREEN_BUDGET_MS) reasons.push(`selected ${selected.length} files, predicted ${Math.round(predicted / 1000)}s, over ${PRESCREEN_BUDGET_MS / 1000}s`);
  }
  return { fallOpen: reasons.length > 0, reasons, tests: selected };
}

export async function main(argv) {
  const command = argv.shift();
  if (command !== 'affected' && command !== 'prescreen') throw new Error('usage: orbit test affected [--base <ref>] [--json] [--measure]');
  let base, json = false, measure = false;
  while (argv.length) {
    const arg = argv.shift();
    if (arg === '--json') json = true;
    else if (arg === '--measure' && command === 'affected') measure = true;
    else if (arg === '--base' && argv[0] && !argv[0].startsWith('-')) base = argv.shift();
    else throw new Error('usage: orbit test affected [--base <ref>] [--json] [--measure]');
  }
  if (command === 'prescreen') {
    const plan = prescreen({ base });
    for (const reason of plan.reasons) console.error(`test affected: ${reason}`);
    console.log(`fall_open=${plan.fallOpen}\ntests=${JSON.stringify(plan.tests)}`);
    return;
  }
  if (measure) {
    // Validate exactly the maps/base used by ordinary selection before running a costly suite.
    affectedTests({ base });
    const root = git(process.cwd(), 'rev-parse', '--show-toplevel').trim();
    const config = readConfig(root) ?? readConfig(mainCheckout(root));
    const branch = (base || config?.branches?.base || 'main').replace(/^origin\//, '');
    const fork = git(root, 'merge-base', `origin/${branch}`, 'HEAD').trim();
    const coverage = existsSync(join(root, MAP)) ? parseMap(readFileSync(join(root, MAP), 'utf8')) : null;
    const previous = git(root, 'ls-tree', '--name-only', fork, '--', MAP).trim()
      ? parseMap(git(root, 'show', `${fork}:${MAP}`)) : null;
    const extra = readExtra(root, fork), staticCoverage = staticImportCoverage(root), bootstrapCoverage = suitePreloadCoverage(root);
    const { measureSelection } = await import('./test_affected_trace.mjs');
    const result = measureSelection({ root, expectedTests: walkTestFiles(root).sort(), runtime,
      select: file => selectAffected([file], coverage, previous, extra,
        { backlogDir: config?.backlog?.dir, staticCoverage, bootstrapCoverage }).tests });
    if (json) console.log(JSON.stringify(result));
    else {
      console.log(`Measurement ${result.complete ? 'complete' : 'incomplete'}: ${result.unselected.length} unselected pairs`);
      for (const pair of result.unselected) console.log(`${pair.module} -> ${pair.test} (${pair.observed.join(', ')})`);
      console.log(`By runtime root: ${JSON.stringify(result.byRoot)}`);
      console.log(`Experimental pairs (outside selection): ${result.experimental.length}`);
      for (const issue of result.issues) console.log(`Incomplete: ${issue}`);
      for (const spot of result.blindSpots) console.log(`Blind spot: ${spot}`);
      console.log(`Trace and report: ${result.traceDirectory}`);
    }
    if (!result.complete) process.exitCode = 1;
    return;
  }
  const result = affectedTests({ base });
  if (result.mapAbsent) console.error(`test affected: map absent: ${MAP}; selecting changed test files only`);
  for (const file of result.unmapped) console.error(`test affected: unmapped ${file}`);
  if (json) console.log(JSON.stringify(result.tests));
  else if (result.tests.length) console.log(result.tests.join('\n'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(process.argv.slice(2)); }
  catch (e) { console.error(`test affected: ${e.message}`); process.exitCode = 2; }
}
