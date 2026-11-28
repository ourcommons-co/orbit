#!/usr/bin/env node
// T-MVSRHPC595QM. Pure and offline: freezes the larger fresh set from a snapshot of the configured query log. It
// applies RS-MVROX0P4GQBJ's buildSet unchanged to the rows logged after 2026-10-26, drops every query of that
// study's set, keeps the design-scoped ones and cuts at the registered size. Each query keeps a salted hash of its
// session, never the identifier, for the session-clustered sensitivity.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSet, normalize, sha, MAP_WORK } from '../design-map-retrieval-fresh/metrics.mjs';
import { scanText } from '../../../plugin/lib/generality.mjs';

export const TASK = 'T-MVSRHPC595QM';
/** Rows logged after 2026-10-26: RS-MVROX0P4GQBJ's snapshot ended on that day. */
export const SINCE = '2026-10-27T00:00:00.000Z';
/** The registered size (82% power at alpha 0.05) and floor (the smallest size with 80%). */
export const SIZE = 160;
export const FLOOR = 153;
/** Past this instant the set freezes with what the log holds; below FLOOR the study stops. */
export const DEADLINE = '2026-11-05T00:00:00.000Z';
// Session identifiers are random UUIDs, so the hash cannot be inverted; the salt keeps it from matching any other
// hash of the same identifiers.
export const SESSION_SALT = 'T-MVSRHPC595QM/session/1';
export const PRIOR_SET = 'docs/research/design-map-retrieval-fresh/queries.json';
export const sessionHash = id => sha(`${SESSION_SALT}\0${id}`).slice(0, 16);

const root = new URL('../../../', import.meta.url);
const searchTools = new Set(['cli-search', 'search']);
const priorKeys = () => new Set(JSON.parse(readFileSync(new URL(PRIOR_SET, root), 'utf8')).queries.map(q => normalize(q.query)));
export const parseLog = bytes => bytes.toString('utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));

/**
 * The session of each query buildSet keeps: its first row in a kept session. buildSet alone decides the set; this
 * repeats its session rules only to find each query's row, and must agree with it query for query.
 */
function sessionsOf(rows, queries) {
  const ok = rows.filter(r => searchTools.has(r.tool) && !r.error && typeof r.query === 'string' && r.query.trim());
  const bySession = new Map();
  for (const r of ok) { if (!bySession.has(r.session_id)) bySession.set(r.session_id, []); bySession.get(r.session_id).push(r); }
  const excluded = new Set(), seen = new Set();
  for (const [id, list] of bySession) {
    const keys = list.map(r => normalize(r.query));
    if (list.some(r => MAP_WORK.test(r.query)) || keys.every(k => seen.has(k))) excluded.add(id);
    keys.forEach(k => seen.add(k));
  }
  const first = new Map();
  for (const r of ok) if (!excluded.has(r.session_id) && !first.has(normalize(r.query))) first.set(normalize(r.query), r);
  assert.deepEqual([...first.keys()], queries.map(q => normalize(q.query)), 'session rows disagree with buildSet');
  return queries.map(q => first.get(normalize(q.query)));
}

/** Eligible queries in log order, and the frozen set's state at `now`. */
export function freeze(rows, { now = new Date().toISOString(), prior = priorKeys() } = {}) {
  const since = rows.filter(r => typeof r.ts === 'string' && r.ts >= SINCE);
  const built = buildSet(since), found = sessionsOf(since, built.queries);
  const drop = { other_scope: 0, in_prior_set: 0, generality: 0 };
  const eligible = [];
  built.queries.forEach((q, i) => {
    if (q.scope !== 'design') drop.other_scope++;
    else if (prior.has(normalize(q.query))) drop.in_prior_set++;
    else if (scanText(q.query).length) drop.generality++;
    else eligible.push({ q, row: found[i] });
  });
  const pastDeadline = now >= DEADLINE;
  const state = eligible.length >= SIZE ? 'full' : !pastDeadline ? 'waiting' : eligible.length >= FLOOR ? 'deadline' : 'below-floor';
  const queries = eligible.slice(0, SIZE).map(({ q, row }, i) => ({ id: `L${String(i + 1).padStart(3, '0')}`, query: q.query, scope: q.scope,
    ...(q.domain ? { domain: q.domain } : {}), tool: q.tool, logged_hybrid: q.logged_hybrid, session: sessionHash(row.session_id) }));
  return { counts: { ...built.counts, rows_before_since: rows.length - since.length, dropped: drop, eligible: eligible.length,
    set_sessions: new Set(queries.map(q => q.session)).size }, state, runs: state === 'full' || state === 'deadline', queries };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, log, out] = process.argv.slice(2);
  const bytes = log && readFileSync(log), rows = bytes && parseLog(bytes);
  if (cmd === 'count' && log) {
    const r = freeze(rows);
    console.log(JSON.stringify({ eligible: r.counts.eligible, size: SIZE, floor: FLOOR, state: r.state, last: rows.at(-1)?.ts }));
  } else if (cmd === 'freeze' && log && out) {
    const frozen_at = new Date().toISOString(), r = freeze(rows, { now: frozen_at });
    if (r.state === 'waiting') { console.error(`waiting: ${r.counts.eligible} of ${SIZE} eligible design queries`); process.exitCode = 3; }
    else {
      const set = { version: 1, task: TASK, log_snapshot_sha256: sha(bytes), since: SINCE, frozen_at, size: SIZE, floor: FLOOR, deadline: DEADLINE,
        session_salt: SESSION_SALT, prior_set_sha256: sha(readFileSync(new URL(PRIOR_SET, root))), log_span: { first: rows[0]?.ts?.slice(0, 10), last: rows.at(-1)?.ts?.slice(0, 10) }, ...r };
      writeFileSync(out, JSON.stringify(set, null, 2) + '\n');
      console.log(JSON.stringify({ ...set.counts, state: set.state, runs: set.runs, set_sha256: sha(readFileSync(out)) }, null, 2));
    }
  } else {
    console.error('usage: set.mjs count LOG_SNAPSHOT | freeze LOG_SNAPSHOT QUERIES_JSON');
    process.exitCode = 2;
  }
}
