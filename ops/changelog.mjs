#!/usr/bin/env node
// Changelog fragments: a pull request adds changelog.d/<task-id>.md, one bullet, so parallel branches do not all edit
// the same lines of CHANGELOG.md. `compile` folds the fragments into [Unreleased] and deletes them; `check` is CI's
// refusal of any other change to [Unreleased]. The folder's README.md keeps the folder, and the rule, across a compile.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FOLDER = 'changelog.d';
const CHANGELOG = 'CHANGELOG.md';
const README = 'README.md';
const UNRELEASED = /^## \[Unreleased\][ \t]*$/m;
const usage = 'usage: orbit changelog compile | orbit changelog check --base <rev> [--head <rev>]';

/** What is wrong with one fragment: a lowercase <task-id>.md holding exactly one bullet. Empty when it is sound. */
export function fragmentProblems(name, text) {
  if (!/^[a-z0-9][a-z0-9-]*\.md$/.test(name)) return [`${FOLDER}/${name}: name it <task-id>.md, lowercase, directly in the folder`];
  const lines = text.trimEnd().split('\n');
  if (!/^- \S/.test(lines[0])) return [`${FOLDER}/${name}: a fragment starts with one "- " bullet`];
  if (lines.slice(1).some(line => !/^\s+\S/.test(line))) return [`${FOLDER}/${name}: a fragment is one bullet; indent its continuation lines, with no blank line and no second bullet`];
  return [];
}

/** The [Unreleased] section's text, heading included, or null when the changelog has none. */
export function unreleasedSection(changelog) {
  const heading = changelog.match(UNRELEASED);
  if (!heading) return null;
  const rest = changelog.slice(heading.index + heading[0].length);
  const next = rest.search(/^## /m);
  return heading[0] + (next < 0 ? rest : rest.slice(0, next));
}

/** The changelog with these { name, text } fragments, by name, after [Unreleased]'s loose bullets and before its first subheading. */
export function foldFragments(changelog, fragments) {
  const heading = changelog.match(UNRELEASED);
  if (!heading) throw new Error(`${CHANGELOG} has no ## [Unreleased] heading`);
  const start = heading.index + heading[0].length;
  const rest = changelog.slice(start);
  const next = rest.search(/^##+ /m);
  const loose = next < 0 ? rest : rest.slice(0, next);
  const tail = next < 0 ? '' : rest.slice(next);
  const bullets = [...fragments].sort((a, b) => (a.name < b.name ? -1 : 1)).map(f => f.text.trimEnd()).join('\n\n');
  return `${changelog.slice(0, start)}${loose.trimEnd()}\n\n${bullets}\n${tail && '\n'}${tail}`;
}

/**
 * Why this change may not land, from the two sides' { changelog, fragments, hasFolder }: changelog text or null,
 * fragments as { name, text } without the README. Empty when it may. [Unreleased] may change only by a compile: the
 * fragments this change deleted, folded into the base's section, must reproduce the head's section exactly.
 */
export function changeProblems(base, head) {
  if (!base.hasFolder && !head.hasFolder) return [];
  const problems = head.fragments.flatMap(f => fragmentProblems(f.name, f.text));
  const baseSection = base.changelog === null ? null : unreleasedSection(base.changelog);
  const headSection = head.changelog === null ? null : unreleasedSection(head.changelog);
  if (baseSection === null || baseSection === headSection) return problems;
  const kept = new Set(head.fragments.map(f => f.name));
  const deleted = base.fragments.filter(f => !kept.has(f.name));
  if (deleted.length && headSection === unreleasedSection(foldFragments(base.changelog, deleted))) return problems;
  return [...problems, `${CHANGELOG} [Unreleased] was edited directly: move the change to ${FOLDER}/<task-id>.md, one bullet (${FOLDER}/${README}); orbit changelog compile is the only other way in`];
}

const gitIn = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** One commit's side of the comparison, read from git so the check needs no checkout of either. */
function sideAt(dir, rev) {
  const paths = gitIn(dir, 'ls-tree', '-r', '--name-only', rev, '--', `${FOLDER}/`).split('\n').filter(Boolean);
  const hasChangelog = gitIn(dir, 'ls-tree', '--name-only', rev, '--', CHANGELOG).trim() !== '';
  return {
    hasFolder: paths.length > 0,
    changelog: hasChangelog ? gitIn(dir, 'show', `${rev}:${CHANGELOG}`) : null,
    fragments: paths.filter(p => p !== `${FOLDER}/${README}`)
      .map(p => ({ name: p.slice(FOLDER.length + 1), text: gitIn(dir, 'show', `${rev}:${p}`) })),
  };
}

function check(dir, baseRev, headRev) {
  // The merge base: in CI's merge checkout that is the base tip itself, and on a branch behind main it leaves out what main added.
  const mergeBase = gitIn(dir, 'merge-base', baseRev, headRev).trim();
  const problems = changeProblems(sideAt(dir, mergeBase), sideAt(dir, headRev));
  for (const problem of problems) console.error(`changelog check: ${problem}`);
  if (!problems.length) console.log('changelog check: ok');
  return problems.length ? 1 : 0;
}

function compile(dir) {
  const path = join(dir, CHANGELOG);
  const folder = join(dir, FOLDER);
  if (!existsSync(path)) { console.error(`changelog compile: no ${CHANGELOG} in ${dir}`); return 1; }
  const names = existsSync(folder) ? readdirSync(folder).filter(n => n !== README && !n.startsWith('.')).sort() : [];
  if (!names.length) { console.log('changelog compile: no fragments, nothing to do'); return 0; }
  const fragments = names.map(name => ({ name, text: readFileSync(join(folder, name), 'utf8') }));
  const problems = fragments.flatMap(f => fragmentProblems(f.name, f.text));
  const changelog = readFileSync(path, 'utf8');
  if (!UNRELEASED.test(changelog)) problems.push(`${CHANGELOG} has no ## [Unreleased] heading`);
  if (problems.length) {
    for (const problem of problems) console.error(`changelog compile: ${problem}`);
    console.error('changelog compile: nothing written');
    return 1;
  }
  const temporary = `${path}.compile-tmp`;
  writeFileSync(temporary, foldFragments(changelog, fragments));
  renameSync(temporary, path);
  for (const name of names) rmSync(join(folder, name));
  console.log(`changelog compile: folded ${names.length} fragment${names.length === 1 ? '' : 's'} into [Unreleased]`);
  return 0;
}

export function changelogMain(argv, cwd = process.cwd()) {
  try {
    const [verb, ...rest] = argv;
    const dir = gitIn(cwd, 'rev-parse', '--show-toplevel').trim();
    if (verb === 'compile' && !rest.length) return compile(dir);
    if (verb === 'check') {
      const flags = { '--head': 'HEAD' };
      for (let i = 0; i < rest.length; i += 2) {
        if (!['--base', '--head'].includes(rest[i]) || !rest[i + 1]) throw new Error(usage);
        flags[rest[i]] = rest[i + 1];
      }
      if (!flags['--base']) throw new Error(usage);
      return check(dir, flags['--base'], flags['--head']);
    }
    throw new Error(usage);
  } catch (error) {
    const said = error.stderr ? String(error.stderr) : error.message;
    console.error(said === usage ? usage : `changelog: ${said.trim().replace(/[\r\n]+/g, ' ')}`);
    return 2;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = changelogMain(process.argv.slice(2));
