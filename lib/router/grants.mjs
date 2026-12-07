// grants.mjs: the operator's grants, the records the Router decides from (docs/ROUTER.md, "Operator grants"; the design
// baseline's 2026-11-05 amendment, items 3 and 4; R12, R15, R22). Each kind of grant is one list in its own STORES file
// under .orbit/router/ in the main checkout, and every grant or withdrawal first appends a line to the private history
// (grants.jsonl), which is never rewritten. Every record is checked field by field on write and on read: a store holding
// a malformed record is unknown, never read as empty. Who may write is the command's rule (ops/router.mjs).
import { chmodSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HARNESSES, MODELS, acceptsModel, isHarness } from '../../chain/harnesses.mjs';
import { writeAtomic, withLock } from '../../plugin/lib/state.mjs';
import { CONSEQUENCES } from './eligibility.mjs';
import { appendPrivateLine, instant, privateRouterDir, routerDir } from './gates.mjs';
import { STORES } from './request.mjs';
import { POLICY_VERSION, RETIRED_PROFILES, nativeEfforts, profileById } from './profiles.mjs';
import { BUGBASH_MAX_ATTEMPTS, gateGaps } from './modes.mjs';
import { plainData } from '../durable-plan.mjs';

/** Each kind of grant and the STORES entry that holds it. */
export const KINDS = Object.freeze({ qualification: 'qualifications', incumbent: 'incumbents', exception: 'exceptions', bound: 'approvedBounds', fallback: 'fallbacks', boundary: 'boundaryQualifications', bugbash: 'bugbashExceptions' });
/**
 * The stores: the Router's request inputs (request.mjs STORES), and the bugbash exceptions, which no route request reads:
 * attempts.mjs reads them at each rung of a bugbash ladder (docs/BUGBASH.md, "Bash").
 */
const STORE_FILES = Object.freeze({ ...STORES, bugbashExceptions: Object.freeze({ file: 'bugbash-exceptions.json', type: 'object', writer: 'orbit router grant bugbash' }) });
/** The longest a bugbash exception may run, from when it is recorded: the plan format's cap on exceptionExpires. */
export const BUGBASH_EXCEPTION_DAYS = 30;
/** On whose word a configuration is qualified. A gate or an incumbency is not one: admission says those. */
export const AUTHORITIES = Object.freeze(['evidence', 'operator-exception']);
export const MECHANISMS = Object.freeze(['native', 'managed']);
/** The v2 and v2.1 sections of the probes a child-boundary record may cite (the amendment's item 3). */
export const BOUNDARY_EVIDENCE = Object.freeze([
  'docs/research/model-routing-probes.md#recorded-v2-native-result--2026-11-03',
  'docs/research/model-routing-probes.md#recorded-v21-result--2026-11-03',
]);

export const grantHistory = (main) => join(routerDir(main), 'grants.jsonl');
const storeFile = (main, name) => join(routerDir(main), STORE_FILES[name].file);
const relative = (name) => join('.orbit', 'router', STORE_FILES[name].file);

const text = (v) => typeof v === 'string' && v.trim() !== '';
const texts = (v) => Array.isArray(v) && v.length > 0 && v.every(text);
const date = (v) => !Number.isNaN(instant(v));
const oneOf = (values) => (v) => values.includes(v);
const effort = (v) => v === null || text(v);
const optional = (check) => (v) => v === undefined || v === null || check(v);
const taskId = (v) => typeof v === 'string' && /^[A-Z]{1,4}-[0-9A-Z]{4,}$/.test(v);
const profileIds = (v) => texts(v) && new Set(v).size === v.length && v.every((id) => profileById(id) && !RETIRED_PROFILES.includes(id));
const PINS = { build: text, alias_target: text, effort_semantics: text, permissions: texts };
const pins = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0
  && Object.entries(v).every(([k, x]) => Object.hasOwn(PINS, k) && PINS[k](x));

/**
 * What the Router's readers take of each record: eligibility and driftCheck the qualification, admission the incumbent
 * and exception, validFallback the fallback, boundaryCheck the boundary. `id` is what `withdraw` names. A bound stays
 * the harness name eligibility looks up, and its reference is in the history.
 */
const FIELDS = Object.freeze({
  qualifications: { id: text, harness: text, model: text, effort, roles: texts, consequence: oneOf(CONSEQUENCES), tools: texts, permissions: texts,
    policy_version: optional(text), authority: oneOf(AUTHORITIES), reference: text, expires_at: date, pinned: optional(pins) },
  incumbents: { id: text, harness: text, model: text, reference: text },
  exceptions: { id: text, harness: text, model: text, roles: texts, authorized_by: text, reference: text },
  fallbacks: { id: text, harness: text, model: text, effort, roles: texts, consequence: oneOf(CONSEQUENCES), valid_until: date, authority: (v) => text(v) && v.startsWith('operator:') },
  boundaryQualifications: { id: text, harness: text, mechanism: oneOf(MECHANISMS), build: text, status: oneOf(['qualified']), reference: oneOf(BOUNDARY_EVIDENCE) },
  // A G5-shaped record (modes.mjs isException), so gateGaps enforces its shape and expiry like any gate exception.
  bugbashExceptions: { id: text, gate: oneOf(['G5']), surface: oneOf(['bugbash']), scope: oneOf(['bugbash-ladder']), policy: text, verdict: oneOf(['excepted']),
    seat: oneOf(['operator']), initiative: (v) => taskId(v), maxAttempts: (v) => Number.isInteger(v) && v >= 2 && v <= BUGBASH_MAX_ATTEMPTS,
    ladder: (v) => profileIds(v), authorized_by: oneOf(['operator']), reference: text, expires_at: date },
});

/** What is wrong with one record of a store, field by field; empty when nothing is. */
export function recordProblems(name, r) {
  try { plainData(r); } catch (error) { return [error.message]; }
  if (name === 'approvedBounds') return text(r) ? [] : ['not a harness name'];
  if (r === null || typeof r !== 'object' || Array.isArray(r)) return ['not a record'];
  const fields = FIELDS[name];
  return [
    ...Object.keys(r).filter((k) => !Object.hasOwn(fields, k)).map((k) => `${k} is not a field`),
    ...Object.keys(fields).filter((k) => !fields[k](r[k])).map((k) => `${k} is missing or malformed`),
  ];
}

const idOf = (name, r) => (name === 'approvedBounds' ? r : r?.id);

/** The store's checked list, or null when it has no file. Throws what is wrong with anything else. */
function readList(main, name) {
  const rel = relative(name);
  let content;
  try { content = readFileSync(storeFile(main, name), 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw new Error(`${rel}: ${e.message}`);
  }
  let records;
  try { records = JSON.parse(content); } catch (e) { throw new Error(`${rel}: ${e.message}`); }
  if (!Array.isArray(records)) throw new Error(`${rel}: expected a list of ${STORE_FILES[name].type === 'string' ? 'strings' : 'records'}`);
  records.forEach((r, i) => {
    const problems = recordProblems(name, r);
    if (problems.length) throw new Error(`${rel}: record ${i + 1}: ${problems.join(', ')}`);
  });
  const ids = records.map((r) => idOf(name, r));
  const repeated = ids.find((id, i) => ids.indexOf(id) !== i);
  if (repeated !== undefined) throw new Error(`${rel}: ${repeated} is recorded twice`);
  return records;
}

/** The store's checked list for the Router. A missing file is no store, which says nothing about what may be eligible. */
export function readStore(main, name) {
  const records = readList(main, name);
  if (records === null) throw new Error(`no store at ${relative(name)}: nothing recorded yet by ${STORE_FILES[name].writer}`);
  return records;
}

const need = (ok, message) => { if (!ok) throw new Error(message); };
const filled = (v, flag) => { need(text(v), `--${flag} is required`); plainData({ [flag]: v }); return v; };
const filledList = (v, flag) => { need(texts(v), `--${flag} is required: name at least one`); return v; };
const scale = (v) => { need(oneOf(CONSEQUENCES)(filled(v, 'consequence')), `--consequence ${v} is not on the scale: ${CONSEQUENCES.join(', ')}`); return v; };

function harnessOf(v) {
  filled(v.harness, 'harness');
  need(isHarness(v.harness), `--harness ${v.harness} is not a harness: ${Object.keys(HARNESSES).join(', ')}`);
  return v.harness;
}

function modelOf(v) {
  const harness = harnessOf(v);
  need(acceptsModel(harness, filled(v.model, 'model'), MODELS), `${harness} takes no model ${v.model}`);
  return { harness, model: v.model };
}

function configOf(v) {
  const config = modelOf(v);
  const values = nativeEfforts(config.harness, config.model) ?? HARNESSES[config.harness].effort_values;
  need(v.effort === undefined || values.includes(v.effort), `${HARNESSES[config.harness].title} takes no effort ${v.effort}`);
  return { ...config, effort: v.effort ?? null };
}

function future(v, now) {
  const at = instant(filled(v, 'expires'));
  need(!Number.isNaN(at), `--expires takes a date (YYYY-MM-DD) or a zoned ISO time, not ${v}`);
  need(at > now, `--expires ${v} has passed`);
  return new Date(at).toISOString();
}

function pinned(v) {
  const pin = {
    ...(v['pin-build'] !== undefined ? { build: filled(v['pin-build'], 'pin-build') } : {}),
    ...(v['pin-alias-target'] !== undefined ? { alias_target: filled(v['pin-alias-target'], 'pin-alias-target') } : {}),
    ...(v['pin-effort-semantics'] !== undefined ? { effort_semantics: filled(v['pin-effort-semantics'], 'pin-effort-semantics') } : {}),
    ...(v['pin-permission'] !== undefined ? { permissions: filledList(v['pin-permission'], 'pin-permission') } : {}),
  };
  return Object.keys(pin).length ? { pinned: pin } : {};
}

/** The amendment's item 4: without trial evidence, `high` is only for a configuration the operator already runs. */
function qualificationOf(v, { id, now, incumbents }) {
  const config = configOf(v), consequence = scale(v.consequence);
  need(oneOf(AUTHORITIES)(filled(v.authority, 'authority')), `--authority ${v.authority} is not one of ${AUTHORITIES.join(', ')}: admission, not a qualification, says gate or incumbent`);
  if (v.authority === 'operator-exception' && consequence === 'high') {
    need(incumbents.some((i) => i.harness === config.harness && i.model === config.model),
      `an operator-exception qualification covers high consequence only for an incumbent, and ${config.harness}/${config.model} is not one: grant it at low, or for trial evidence use --authority evidence`);
  }
  return { id, ...config, roles: filledList(v.role, 'role'), consequence, tools: filledList(v.tool, 'tool'), permissions: filledList(v.permission, 'permission'),
    ...(v['policy-version'] !== undefined ? { policy_version: filled(v['policy-version'], 'policy-version') } : {}),
    authority: v.authority, reference: filled(v.reference, 'reference'), expires_at: future(v.expires, now), ...pinned(v) };
}

const BUILD = Object.freeze({
  qualification: qualificationOf,
  incumbent: (v, { id }) => ({ id, ...modelOf(v), reference: filled(v.reference, 'reference') }),
  exception: (v, { id }) => ({ id, ...modelOf(v), roles: filledList(v.role, 'role'), authorized_by: 'operator', reference: filled(v.reference, 'reference') }),
  bound: (v) => { filled(v.reference, 'reference'); return harnessOf(v); },
  // validFallback's shape, whose `authority` is who granted it and on what. The dispatch's own `fallbacks` stay its own.
  fallback: (v, { id, now }) => ({ id, ...configOf(v), roles: filledList(v.role, 'role'), consequence: scale(v.consequence), valid_until: future(v.expires, now), authority: `operator:${filled(v.reference, 'reference')}` }),
  bugbash: (v, { id, now }) => {
    const initiative = String(filled(v.initiative, 'initiative')).toUpperCase();
    need(taskId(initiative), `--initiative ${v.initiative} is not a task id`);
    const max = Number(filled(v['max-attempts'], 'max-attempts'));
    need(Number.isInteger(max) && max >= 2 && max <= BUGBASH_MAX_ATTEMPTS, `--max-attempts takes a whole number from 2 to ${BUGBASH_MAX_ATTEMPTS}, not ${v['max-attempts']}`);
    const ladder = filledList(v.ladder, 'ladder');
    const unknown = ladder.filter((p) => !profileById(p) || RETIRED_PROFILES.includes(p));
    need(!unknown.length, `--ladder ${unknown.join(', ')} ${unknown.length === 1 ? 'is not a' : 'are not'} current Router profile${unknown.length === 1 ? '' : 's'} (lib/router/profiles.mjs)`);
    need(new Set(ladder).size === ladder.length, '--ladder names a profile twice: each rung is one profile');
    need(max <= ladder.length, `--max-attempts ${max} is more than the ladder's ${ladder.length} rungs`);
    const expires_at = future(v.expires, now);
    need(Date.parse(expires_at) <= now + BUGBASH_EXCEPTION_DAYS * 86_400_000, `--expires ${v.expires} is more than ${BUGBASH_EXCEPTION_DAYS} days away: a bugbash exception is scoped and short`);
    return { id, gate: 'G5', surface: 'bugbash', scope: 'bugbash-ladder', policy: POLICY_VERSION, verdict: 'excepted', seat: 'operator', initiative,
      maxAttempts: max, ladder: [...ladder], authorized_by: 'operator', reference: filled(v.reference, 'reference'), expires_at };
  },
  boundary: (v, { id }) => {
    need(oneOf(MECHANISMS)(filled(v.mechanism, 'mechanism')), `--mechanism ${v.mechanism} is not one of ${MECHANISMS.join(', ')}`);
    need(BOUNDARY_EVIDENCE.includes(filled(v.reference, 'reference')), `--reference ${v.reference} is not the v2 or v2.1 evidence: ${BOUNDARY_EVIDENCE.join(' or ')}`);
    return { id, harness: harnessOf(v), mechanism: v.mechanism, build: filled(v.build, 'build'), status: 'qualified', reference: v.reference };
  },
});

/**
 * Build a record from the command's flags, or throw with the reason it cannot be recorded. A date means 00:00 UTC on it,
 * as a gate record's does. `incumbents` is the incumbents store, which a qualification's `high` consequence depends on.
 */
export function grantRecord(kind, values, { id, now = Date.now(), incumbents = [] }) {
  const record = BUILD[kind](values, { id, now, incumbents });
  const problems = recordProblems(KINDS[kind], record);
  need(!problems.length, problems.join(', '));
  return record;
}

/** A second record `admission` or `boundaryCheck` could not tell apart, or that a withdrawal would leave standing. */
const CLASHES = Object.freeze({
  incumbent: (a, b) => a.harness === b.harness && a.model === b.model,
  exception: (a, b) => a.harness === b.harness && a.model === b.model,
  bound: (a, b) => a === b,
  boundary: (a, b) => a.harness === b.harness && a.mechanism === b.mechanism && a.build === b.build,
});

/** The next id for a kind: numbers are never reused, so a line of the history names one record for good. */
function nextId(main, kind, records) {
  let history = '';
  try { history = readFileSync(grantHistory(main), 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const seen = [...history.matchAll(new RegExp(`"id":"${kind}-(\\d+)"`, 'g'))].map((m) => Number(m[1]));
  for (const r of records) if (typeof r.id === 'string' && r.id.startsWith(`${kind}-`)) seen.push(Number(r.id.slice(kind.length + 1)) || 0);
  return `${kind}-${Math.max(0, ...seen) + 1}`;
}

/** History first: a crash between the two leaves a line saying what was meant, never a record with no line. */
function commit(main, kind, action, record, reference, records, now) {
  const name = KINDS[kind], file = storeFile(main, name);
  appendPrivateLine(grantHistory(main), { action, kind, id: idOf(name, record), record, reference, at: new Date(now).toISOString(), seat: 'operator' });
  writeAtomic(file, `${JSON.stringify(records, null, 2)}\n`);
  chmodSync(file, 0o600);
}

/** Run `step`, which refuses by throwing, first with no folder made, then again under the lock to write what it returns. */
function locked(main, step, write) {
  step();
  const lock = join(privateRouterDir(main), 'grants.lock');
  return withLock(lock, () => write(step()));
}

/** Record one grant. Refuses, writing nothing, what `grantRecord` refuses, a store it cannot read and a clash. */
export function recordGrant(main, kind, values, { now = Date.now() } = {}) {
  const name = KINDS[kind];
  const step = () => {
    const records = readList(main, name) ?? [];
    const incumbents = kind === 'qualification' ? readList(main, 'incumbents') ?? [] : [];
    const record = grantRecord(kind, values, { id: nextId(main, kind, records), now, incumbents });
    const clash = CLASHES[kind] ? records.find((r) => CLASHES[kind](r, record)) : undefined;
    if (clash !== undefined) throw new Error(`${idOf(name, clash)} already records this ${kind}: withdraw it first`);
    return { records, record };
  };
  return locked(main, step, ({ records, record }) => {
    // A later bugbash exception for the same initiative supersedes the earlier one at once: the history keeps both.
    const kept = kind === 'bugbash' ? records.filter((r) => r.initiative !== record.initiative) : records;
    commit(main, kind, 'grant', record, values.reference, [...kept, record], now);
    return record;
  });
}

/** Remove one record from its store; the history keeps it. The file stays, so an empty store reads as none recorded. */
export function withdrawGrant(main, kind, id, { reference, now = Date.now() } = {}) {
  const name = KINDS[kind];
  const step = () => {
    filled(reference, 'reference');
    const records = readList(main, name) ?? [];
    const record = records.find((r) => idOf(name, r) === id);
    need(record !== undefined, `no ${kind} ${id} in ${relative(name)}`);
    return { records, record };
  };
  return locked(main, step, ({ records, record }) => {
    commit(main, kind, 'withdraw', record, reference, records.filter((r) => r !== record), now);
    return record;
  });
}

const expiry = (r) => r?.expires_at ?? r?.valid_until ?? null;

/** `orbit router grant show`: each kind's current records, or `unknown` and why when its store cannot be read. */
export function grantView(main, { now = Date.now() } = {}) {
  const kinds = Object.entries(KINDS).map(([kind, name]) => {
    const row = { kind, store: relative(name) };
    try {
      const records = readList(main, name) ?? [];
      return { ...row, status: records.length ? 'read' : 'none-recorded', records: records.map((record) => ({ id: idOf(name, record), record, current: !expiry(record) || Date.parse(expiry(record)) > now })) };
    } catch (e) { return { ...row, status: 'unknown', detail: e.message, records: [] }; }
  });
  return { history: grantHistory(main), kinds };
}

/**
 * The bugbash exception for `initiative` as it stands `now`: `{ record, in_force, reason }`. Withdrawn or superseded
 * means no record; expired, malformed or an unreadable store means not in force, with the reason. Never throws: a
 * ladder that cannot read its exception falls back to the two-attempt allowance.
 */
export function bugbashException(main, initiative, { now = Date.now() } = {}) {
  let records;
  try { records = readList(main, 'bugbashExceptions') ?? []; } catch (e) { return { record: null, in_force: false, reason: `the bugbash exception store cannot be read: ${e.message}` }; }
  const id = String(initiative ?? '').toUpperCase();
  const record = records.find((r) => r.initiative === id) ?? null;
  if (!record) return { record: null, in_force: false, reason: `no current bugbash exception for ${id || 'this initiative'} (orbit router grant bugbash)` };
  if (gateGaps({ G5: record }, { now, required: ['G5'], surface: 'bugbash' }).length) return { record, in_force: false, reason: `bugbash exception ${record.id} expired at ${record.expires_at}` };
  return { record, in_force: true, reason: null };
}
