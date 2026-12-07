// Severity tiers (docs/ROUTER.md, "Severity tiers"): which changes get an independent seat. The tier is read from what
// a change did, its diff and the task graph, never from a working agent's rating of its own work and never from
// which model or harness did it. It is a review signal, kept apart from Router characterization and worker
// eligibility: nothing under lib/router/ that decides a route reads it. Pure: the caller supplies the facts
// (ops/router_severity.mjs reads them from git), so the same facts always give the same answer.
import { isDeepStrictEqual } from 'node:util';
import { unblockers } from '../backlog-source.mjs';

export const DEPENDENTS_MEDIUM = 3;      // direct dependents from which a task's change is Medium
export const PREREQUISITES_LOGGED = 3;   // depends_on entries from which a task is logged, and no more
export const SEAT_TIERS = Object.freeze(['high', 'medium']);
export const requiresSeat = (tier) => SEAT_TIERS.includes(tier);
export const NO_LISTS = 'no router.severity lists are configured: only the built-in change types apply (docs/CONFIG.md)';
const RANK = { high: 0, medium: 1 };
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// A path pattern as a test: `*` and `?` stay inside one path segment, `**` crosses segments (a leading or middle
// `**` followed by a slash may match nothing), and a trailing slash means everything under that folder. Paths are
// relative to the repository.
export function pathMatcher(pattern) {
  const text = String(pattern).replace(/^\.\//, '').replace(/\/$/, '/**');
  let source = '';
  for (let i = 0; i < text.length; i++) {
    if (text.startsWith('**/', i)) { source += '(?:.*/)?'; i += 2; }
    else if (text.startsWith('**', i)) { source += '.*'; i += 1; }
    else if (text[i] === '*') source += '[^/]*';
    else if (text[i] === '?') source += '[^/]';
    else source += text[i].replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  }
  const re = new RegExp(`^${source}$`);
  return (path) => re.test(path);
}

/** What is wrong with one `router.severity` list entry, or null: a non-empty repository-relative pattern. */
export function patternProblem(pattern) {
  if (typeof pattern !== 'string' || !pattern.trim()) return 'a non-empty path pattern';
  if (pattern.startsWith('/') || pattern.startsWith('~') || pattern.split('/').includes('..')) return 'a path pattern relative to the repository, with no ..';
  return null;
}

/**
 * The High and Medium lists of every config given, joined: the caller passes the base's and the head's, so a change
 * can add a path to a list but cannot take one off for itself. Throws on a `router.severity` that is not two lists.
 */
export function severityLists(...configs) {
  const lists = { high: [], medium: [] };
  for (const config of configs) {
    const severity = config?.router?.severity;
    if (severity === undefined) continue;
    if (!isObject(severity)) throw new Error('router.severity is not an object: { high, medium }');
    for (const tier of Object.keys(lists)) {
      const list = severity[tier] ?? [];
      const bad = Array.isArray(list) ? list.find((p) => patternProblem(p)) : list;
      if (bad !== undefined) throw new Error(`router.severity.${tier} is not a list of path patterns`);
      for (const pattern of list) if (!lists[tier].includes(pattern)) lists[tier].push(pattern);
    }
  }
  return lists;
}

const TEST_FOLDERS = new Set(['test', 'tests', '__tests__', 'spec', 'specs']);
const TEST_NAME = /[._-](?:test|spec)\.[^.]+$|^test_.*\.[^.]+$|(?:Test|Tests|Spec)\.[^.]+$/;
/** A test file: one under a test folder, or named as one (`x.test.mjs`, `x_test.go`, `test_x.py`, `XTest.java`). */
export function isTestFile(path) {
  const parts = String(path).split('/'), name = parts.pop();
  return parts.some((p) => TEST_FOLDERS.has(p.toLowerCase())) || TEST_NAME.test(name);
}

const MIGRATION_FOLDERS = new Set(['migrations', 'migration', 'migrate']);
/** A migration: a file under a folder named for them (`migrations/`, `db/migrate/`). */
export const isMigration = (path) => String(path).split('/').slice(0, -1).some((p) => MIGRATION_FOLDERS.has(p.toLowerCase()));

/** A task's acceptance checks by criterion id (its position when it has none). */
function checksOf(fm) {
  const criteria = Array.isArray(fm?.acceptance_criteria) ? fm.acceptance_criteria : [];
  return new Map(criteria.flatMap((c, i) => (isObject(c) && c.check !== undefined && c.check !== null ? [[String(c.id ?? `#${i + 1}`), c.check]] : [])));
}

const DEPENDENCY_SECTIONS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const packagesOf = (manifest) => new Set(DEPENDENCY_SECTIONS.flatMap((s) => (isObject(manifest?.[s]) ? Object.keys(manifest[s]) : [])));

/**
 * The tier of one change, with every reason.
 *
 *   changes    [{ status, path, from? }]: the diff, one entry per file (`from` is a rename's old path)
 *   lists      { high, medium } from severityLists
 *   tasks      [{ id, base, head }]: each changed task file's front matter on either side (null where it is absent)
 *   rows       the open backlog rows at the base, or null when there is no backlog or it could not be read
 *   scope      [{ id, depends_on }]: the tasks this change belongs to
 *   manifests  [{ path, added, base, head }]: each changed package.json, parsed (null where it is absent)
 *   unknown    [{ code, detail }]: every input that could not be read
 *
 * High wins over everything, since nothing an unread input holds could raise it. Otherwise one unread input makes
 * the tier `unknown`, never Routine, and never Medium either: what was not read might have been High.
 */
export function classify({ changes = [], lists = { high: [], medium: [] }, tasks = [], rows = null, scope = [], manifests = [], unknown = [] } = {}) {
  const reasons = [], logged = [];
  const add = (tier, code, detail, at = {}) => reasons.push({ tier, code, ...at, detail });
  const matchers = Object.fromEntries(['high', 'medium'].map((tier) => [tier, lists[tier].map((pattern) => ({ pattern, matches: pathMatcher(pattern) }))]));

  for (const { status, path, from } of changes) {
    const paths = [path, from].filter(Boolean);
    for (const tier of ['high', 'medium']) {
      const hit = matchers[tier].find((m) => paths.some(m.matches));
      if (hit) add(tier, `${tier}-path`, `${path} is a configured ${tier === 'high' ? 'High' : 'Medium'} path (${hit.pattern})`, { path });
    }
    if (status === 'D' && isTestFile(path)) add('high', 'test-deleted', `${path}: a test file was deleted`, { path });
    if (status === 'R' && isTestFile(from) && !isTestFile(path)) add('high', 'test-deleted', `${from}: a test file was moved to ${path}, which is not one`, { path: from });
    if (isMigration(path)) add('medium', 'migration', `${path}: a migration`, { path });
  }

  for (const { id, base, head } of tasks) {
    if (!base) continue;
    const before = checksOf(base), after = checksOf(head);
    if (!head) {
      if (before.size) add('high', 'acceptance-check-changed', `${id}: the task file was deleted with its ${before.size} acceptance check${before.size === 1 ? '' : 's'}`, { task: id });
      continue;
    }
    for (const [criterion, check] of before) {
      if (!after.has(criterion)) add('high', 'acceptance-check-changed', `${id} ${criterion}: the acceptance check was removed`, { task: id });
      else if (!isDeepStrictEqual(check, after.get(criterion))) add('high', 'acceptance-check-changed', `${id} ${criterion}: the acceptance check was changed`, { task: id });
    }
  }

  for (const { path, added, base, head } of manifests) {
    if (added) { add('medium', 'new-package', `${path}: a new package manifest`, { path }); continue; }
    if (!base || !head) continue;   // deleted, or a side that could not be read (reported as unknown)
    const had = packagesOf(base);
    for (const name of [...packagesOf(head)].sort()) if (!had.has(name)) add('medium', 'new-package', `${path} adds the package ${name}`, { path });
  }

  const waiting = new Map(rows ? unblockers({ rows }).map((u) => [u.id, u.direct.length]) : []);
  for (const { id, depends_on: prerequisites = [] } of scope) {
    const dependents = waiting.get(id) ?? 0;
    if (dependents >= DEPENDENTS_MEDIUM) add('medium', 'task-dependents', `${id} has ${dependents} direct dependents`, { task: id });
    if (prerequisites.length >= PREREQUISITES_LOGGED) logged.push({ code: 'task-prerequisites', task: id, count: prerequisites.length, detail: `${id} has ${prerequisites.length} depends_on prerequisites: logged, and it does not raise the tier` });
  }

  const text = (v) => v ?? '';
  reasons.sort((a, b) => RANK[a.tier] - RANK[b.tier] || a.code.localeCompare(b.code) || text(a.path ?? a.task).localeCompare(text(b.path ?? b.task)) || a.detail.localeCompare(b.detail));
  const has = (tier) => reasons.some((r) => r.tier === tier);
  const configured = lists.high.length + lists.medium.length > 0;
  return {
    tier: has('high') ? 'high' : unknown.length ? 'unknown' : has('medium') ? 'medium' : 'routine',
    reasons, logged, unknown,
    lists: { configured, high: lists.high.length, medium: lists.medium.length, ...(configured ? {} : { detail: NO_LISTS }) },
  };
}

const TIER_TEXT = { high: 'High', medium: 'Medium', routine: 'Routine', unknown: 'unknown' };
/** The answer in words: the tier, then every reason, logged signal and unread input, one per line. */
export function severityText(answer) {
  const lines = [`severity: ${TIER_TEXT[answer.tier]}`];
  for (const r of answer.reasons) lines.push(`  ${TIER_TEXT[r.tier]}  ${r.code}  ${r.detail}`);
  for (const u of answer.unknown) lines.push(`  unknown  ${u.code}  ${u.detail}`);
  for (const l of answer.logged) lines.push(`  logged  ${l.code}  ${l.detail}`);
  if (answer.lists.detail) lines.push(`  ${answer.lists.detail}`);
  return `${lines.join('\n')}\n`;
}
