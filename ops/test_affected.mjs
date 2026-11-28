// Read-only local test selection. The runtime roots match tests/review-inventory.test.mjs;
// a project's coverage map can additionally name files outside those roots.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, mainCheckout, validBranch } from '../plugin/lib/config.mjs';

const MAP = 'tests/fixtures/review-coverage.json';
// Further tests that also read a file, one test or a list per row: a second map, so an older `orbit test affected`
// that reads only MAP, and requires one test per row there, keeps working on a checkout that has it.
// The extra rows' own form: a directory of small maps, unioned, so pull requests that each add a file never conflict
// and two that name one path both select.
const EXTRA_DIR = 'tests/fixtures/review-coverage-extra';
const runtime = /^(?:install\.sh$|(?:bin|ops|chain|lib|plugin|claude|codex|zsh|\.githooks)\/)/;
const testFile = /^tests\/.+\.test\.[cm]?[jt]sx?$/;
// Every unit edits task files (it closes its task, mints found work), and the map's keys are runtime files, so a
// rule, not a row, selects the lint for a change under backlog.dir; a project without this test selects nothing.
const BACKLOG_LINT = 'tests/backlog-lint.test.mjs';
// Static safety discovers sources independently of the maps, so mapped edits need it as well as new files.
const STATIC_SAFETY = 'tests/static-safety.test.mjs';
const TEST_SCANNERS = Object.freeze(['tests/review-inventory.test.mjs', 'tests/child-status.test.mjs', STATIC_SAFETY, 'tests/no-clock-coordination.test.mjs',
  'tests/env-isolation.test.mjs', 'tests/chain-env-isolation.test.mjs']);
// The pull-request pre-screen (.github/workflows/test.yml) always runs these: the repository-wide rules a selection
// from changed paths cannot reach, and the two CLIs most changes pass through.
export const PRESCREEN_FLOOR = Object.freeze(['tests/review-inventory.test.mjs', 'tests/child-status.test.mjs', STATIC_SAFETY,
  'tests/no-clock-coordination.test.mjs', BACKLOG_LINT, 'tests/scan.test.mjs', 'tests/env-isolation.test.mjs',
  'tests/operator-docs.test.mjs', 'tests/backlog-cli.test.mjs', 'tests/harnesses.test.mjs']);
// A change to the workflow that defines the pre-screen is not judged by the pre-screen alone.
const PRESCREEN_WORKFLOW = '.github/workflows/test.yml';
// The job's bound is 25 minutes, with about a minute of setup. The runner has two CPUs, so node runs one file at a time
// and the selection takes the sum of its files' times. The three shards finish in about 22 minutes, so past this budget
// one runner is no faster than the matrix; a selection it cannot finish would time out on every push, which no fix could clear.
export const PRESCREEN_BUDGET_MS = 1_200_000;
const TIMINGS = 'tests/fixtures/ci-timings.json';

/** Shared with the manual-only guard: a reference outside its experiment, tests and research allowlist. */
export function referencesJev(file, text) {
  return !/^experiments\/jev\//.test(file) && !/^tests\/(jev-|helpers\/jev-|fixtures\/review-coverage-extra\/jev-)/.test(file)
    && !file.startsWith('backlog/') && !/^docs\/research\/(?:design-map-jev-rerank-(?:fresh|larger)|morse-impact|morse-sentences)/.test(file)
    && !['docs/research/jev-results.md', 'docs/research/jev-citations.md', 'docs/research/design-map-jev-rerank.md',
      'docs/research/design-map-brief-gate.md', 'docs/superpowers/plans/2026-10-28-brief-gate.md', 'docs/superpowers/plans/2026-11-24-morse-alignment-checks.md', 'docs/superpowers/plans/2026-11-24-morse-sentences-check.md',
      'tests/operator-docs.test.mjs', 'tests/operator-help.test.mjs'].includes(file)
    && /experiments\/jev|jev\/cli\.mjs/.test(text);
}

/** Select from repository-relative paths; filesystem/deletion handling belongs to the caller. */
export function selectAffected(changed, coverage, previous = null, extra = [], { backlogDir = null } = {}) {
  const tests = new Set(), unmapped = new Set();
  const backlog = backlogDir ? `${posix.normalize(backlogDir).replace(/\/+$/, '')}/` : null;
  for (const file of changed) {
    if (testFile.test(file)) {
      tests.add(file);
      // The R16 doc-read guard reads every tracked test, including ones without map rows, and these scanners hold
      // a rule over every test file (raw runners, inherited PATH and fixture repositories, wall-clock pauses, an
      // inherited process.env, CHAIN_* cleared before a chain import).
      for (const scanner of TEST_SCANNERS) tests.add(scanner);
    }
    if (backlog && file.startsWith(backlog)) tests.add(BACKLOG_LINT);
    if (runtime.test(file)) tests.add(STATIC_SAFETY);
    // Every extra map is read by these tests, including new maps without a row naming themselves.
    if (file.startsWith(`${EXTRA_DIR}/`)) {
      for (const reader of ['tests/review-inventory.test.mjs', 'tests/operator-docs.test.mjs',
        'tests/ops-test-affected.test.mjs', 'tests/test-affected.test.mjs']) tests.add(reader);
    }
    // The docs test walks every chain module recursively; exact-path rows cannot cover the next new module.
    // Its filter is the name ending in .mjs alone, so a bare chain/.mjs is read too.
    if (/^chain\/.*\.mjs$/.test(file)) tests.add('tests/operator-docs.test.mjs');
    // Its link check also reads README and every Markdown doc, including new docs without map rows.
    if (file === 'README.md' || /^docs\/.*\.md$/.test(file)) tests.add('tests/operator-docs.test.mjs');
    for (const map of [previous, coverage, ...extra]) {
      if (map && Object.hasOwn(map, file)) for (const covering of [map[file]].flat()) tests.add(covering);
    }
    if (!(coverage && Object.hasOwn(coverage, file))
      && (runtime.test(file) || (previous && Object.hasOwn(previous, file)))) unmapped.add(file);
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

/** A working tree's extra maps, in extraPaths order; an absent file or directory adds none. */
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
    // Inventory requires removing deleted runtime rows. Preserve their old dependents, and both
    // targets of a changed mapping, while a project with no current map still gets changed tests only.
    if (git(root, 'ls-tree', '--name-only', fork, '--', MAP).trim()) {
      previous = parseMap(git(root, 'show', `${fork}:${MAP}`));
    }
  } catch (e) {
    if (e.code !== 'ENOENT') throw new Error(`${MAP}: ${e.message}`);
  }
  const backlogDir = typeof config?.backlog?.dir === 'string' ? config.backlog.dir : null;
  const selected = selectAffected(changed, coverage, previous, readExtra(root, fork), { backlogDir });
  // A text reference can appear at any path. Read only changed working files; deletion and binary data add none.
  for (const file of changed) {
    let text;
    try { text = readFileSync(join(root, file), 'utf8'); } catch { continue; }
    if (!text.includes('\0') && referencesJev(file, text)) {
      selected.tests = [...new Set([...selected.tests, 'tests/jev-retrieval.test.mjs'])].sort();
      break;
    }
  }
  return {
    ...selected,
    // Deleted tests (including a removed map target) cannot be run by node.
    tests: selected.tests.filter(file => existsSync(join(root, file))),
    // Removing an old runtime row is normal only when the file itself was removed.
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

export function main(argv) {
  const command = argv.shift();
  if (command !== 'affected' && command !== 'prescreen') throw new Error('usage: orbit test affected [--base <ref>] [--json]');
  let base, json = false;
  while (argv.length) {
    const arg = argv.shift();
    if (arg === '--json') json = true;
    else if (arg === '--base' && argv[0] && !argv[0].startsWith('-')) base = argv.shift();
    else throw new Error('usage: orbit test affected [--base <ref>] [--json]');
  }
  if (command === 'prescreen') {
    const plan = prescreen({ base });
    for (const reason of plan.reasons) console.error(`test affected: ${reason}`);
    // Key=value lines, for the scope job to append to $GITHUB_OUTPUT.
    console.log(`fall_open=${plan.fallOpen}\ntests=${JSON.stringify(plan.tests)}`);
    return;
  }
  const result = affectedTests({ base });
  if (result.mapAbsent) console.error(`test affected: map absent: ${MAP}; selecting changed test files only`);
  for (const file of result.unmapped) console.error(`test affected: unmapped ${file}`);
  if (json) console.log(JSON.stringify(result.tests));
  else if (result.tests.length) console.log(result.tests.join('\n'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); }
  catch (e) { console.error(`test affected: ${e.message}`); process.exitCode = 2; }
}
