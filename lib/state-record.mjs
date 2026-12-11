// A headless run's state record: the typed report an agent writes to final.json beside its final message
// (docs/DRAIN.md#the-state-record, docs/plans/target-architecture.md §5). The drain reads it when the run ends and
// replaces the bound plan's status block with it. Confidence is recorded only: nothing routes on it yet.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { plainData } from './durable-plan.mjs';

export const STATE_RECORD_FILE = 'final.json';
const LIMIT = 64 * 1024;   // well under the plan snapshot's limit, so a valid record always fits its status block
const AC_RESULTS = ['pass', 'fail', 'skip'];

const object = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = (x) => typeof x === 'string' && x.trim().length > 0;
const texts = (x) => Array.isArray(x) && x.every(text);

// What each key holds: its test, and what a refusal says it should be.
const FIELDS = {
  facts: [texts, 'an array of nonempty strings'],
  numbers: [(x) => object(x) && Object.values(x).every(Number.isFinite), 'an object of name to finite number'],
  uncertainty: [texts, 'an array of nonempty strings'],
  conclusion: [text, 'a nonempty string'],
  next_action: [(x) => x === null || text(x), 'a nonempty string, or null when nothing is left'],
  changed_paths: [texts, 'an array of nonempty strings'],
  ac_results: [(x) => object(x) && Object.values(x).every((r) => AC_RESULTS.includes(r)), `an object of criterion id to ${AC_RESULTS.join(', ')}`],
  pr: [(x) => x === null || text(x) || (Number.isSafeInteger(x) && x > 0), 'a pull request number or URL, or null'],
  decisions: [texts, 'an array of nonempty strings'],
  left_undone: [texts, 'an array of nonempty strings'],
  confidence: [(x) => object(x) && Number.isFinite(x.value) && x.value >= 0 && x.value <= 100 && text(x.reason), 'an object { value: 0 to 100, reason: a nonempty string }'],
};

// Optional keys: absent is fine, present must be valid. A failed or partial run names which kind of fault it was, so
// Einstein can route the fix to the right artifact (EN-MXIY5YNNGCD5, docs/DRAIN.md#the-state-record): `context` (the
// wrong or missing memory, pack, rules or brief was loaded), `procedure` (the steps were wrong: order, a skipped step,
// stopping early), `interface` (a tool, command or system behaved other than the agent expected), or `none`.
export const FAILURE_ATTRIBUTIONS = ['context', 'procedure', 'interface', 'none'];
const CAUSE_LIMIT = 300;
const OPTIONAL = {
  failure_attribution: [(x) => FAILURE_ATTRIBUTIONS.includes(x), `one of ${FAILURE_ATTRIBUTIONS.join(', ')}`],
  failure_cause: [(x) => text(x) && x.length <= CAUSE_LIMIT, `a nonempty string of at most ${CAUSE_LIMIT} characters`],
};

/** The brief's instruction, kept here so what it asks for and what the drain accepts are one list. */
export const STATE_RECORD_BRIEF = "Just before that message, record the same report as JSON on standard input to `orbit dispatch record`, for example `orbit dispatch record <<'EOF'` followed by the JSON and an `EOF` line. The command validates it and writes it atomically into the current headless run's folder; it refuses outside a headless run. " +
  `Every key is required: ${Object.entries(FIELDS).map(([k, [, want]]) => `\`${k}\`: ${want}`).join('; ')}. ` +
  `Optional: ${Object.entries(OPTIONAL).map(([k, [, want]]) => `\`${k}\`: ${want}`).join('; ')}; set them when the task did not fully succeed, naming the root cause, not the symptom. ` +
  'State what holds now, not how you got there; `confidence` is how likely you judge this task to be accepted as it stands, with the one main reason. Strings are plain text with no tabs or control characters, at most 4096 characters. The drain reads this file when the run ends and replaces the plan\'s status with it; a missing or invalid file is reported, not fatal.';

/**
 * Validate a parsed record over every key, so one report names every fault. Unknown keys do not reject the record: they
 * are dropped from it and named in `ignored`. Returns { ok: true, record, ignored } or { ok: false, errors }.
 */
export function validateStateRecord(value) {
  if (!object(value)) return { ok: false, errors: ['expected a JSON object'] };
  try { plainData(value, LIMIT); } catch (e) { return { ok: false, errors: [e.message] }; }
  const errors = Object.entries(FIELDS).flatMap(([key, [valid, want]]) => {
    if (!Object.hasOwn(value, key)) return [`${key} is missing`];
    return valid(value[key]) ? [] : [`${key} must be ${want}`];
  });
  for (const [key, [valid, want]] of Object.entries(OPTIONAL)) {
    if (Object.hasOwn(value, key) && !valid(value[key])) errors.push(`${key} must be ${want}`);
  }
  if (errors.length) return { ok: false, errors };
  const { value: score, reason } = value.confidence;
  const record = Object.fromEntries(Object.keys(FIELDS).map((key) => [key, key === 'confidence' ? { value: score, reason } : value[key]]));
  for (const key of Object.keys(OPTIONAL)) if (Object.hasOwn(value, key)) record[key] = value[key];
  return { ok: true, record, ignored: Object.keys(value).filter((key) => !Object.hasOwn(FIELDS, key) && !Object.hasOwn(OPTIONAL, key)) };
}

/** A run folder's record: { state: 'valid', record, ignored }, { state: 'missing' } or { state: 'invalid', errors }. Never throws. */
export function readStateRecord(runDir) {
  if (!runDir) return { state: 'missing' };
  const file = join(runDir, STATE_RECORD_FILE);
  let parsed;
  try {
    const stat = statSync(file);
    if (!stat.isFile()) return { state: 'invalid', errors: ['not a regular file'] };
    if (stat.size > LIMIT) return { state: 'invalid', errors: [`larger than ${LIMIT} bytes`] };
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    return e.code === 'ENOENT' ? { state: 'missing' } : { state: 'invalid', errors: [e.message] };
  }
  const checked = validateStateRecord(parsed);
  return checked.ok ? { state: 'valid', record: checked.record, ignored: checked.ignored } : { state: 'invalid', errors: checked.errors };
}
