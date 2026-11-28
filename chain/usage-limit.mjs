// usage-limit.mjs: did a chain agent stop because the account's allowance is spent, and until when is every run
// on the machine held.
//
// A headless `claude -p` agent that hits a session, weekly or model limit, or a spend cap, ends its session: print
// mode does not wait for the reset. Without this the supervisor would read that exit as a crash, recover once into
// the same spent allowance, and end with `second-crash`. So `run.mjs next` reads the crashed agent's log with
// `usageLimitIn` first: a hit ends the run with `usage-limit: resets <until>` and writes <runs>/HOLD, and while
// HOLD's `until` is in the future `next` answers `wait` (with `hold_until`) for every run instead of launching, and
// `run.mjs preflight` refuses with exit 4. The hold lives in the runs dir, not the run dir: the allowance is the
// account's, and every run shares it. A spend cap names no reset, so its HOLD has `until: null` and holds until the
// operator removes the file. A log with no hit recovers as before: a changed CLI message fails open to recovery,
// never to a silent hold, and the fixture lines below make a changed message fail a test.
//
// The messages are the installed Claude Code's (`You've hit your <limit> · resets <time>`), where <time> is the
// CLI's own format: `3pm (Europe/London)` within a day, `Oct 9, 10:30am (Europe/London)` beyond, with the year
// when it differs. A 429 the CLI retries itself (`API error (attempt N/M): 429 ...`) is not a hit.

import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { jsonLines } from './codex.mjs';

/** The installed CLI's spent-allowance messages, each with the fixture line it was taken from. */
export const USAGE_LIMIT_PATTERNS = Object.freeze([
  { kind: "limit", pattern: /You've hit your (session|weekly|Opus|Sonnet|Fable) limit\b/,
    fixtures: ["You've hit your session limit · resets 3pm (Europe/London)", "You've hit your weekly limit · resets Oct 9, 10:30am (America/New_York)",
      "You've hit your Opus limit · progress saved · resets Oct 9, 2027, 9am (UTC)"] },
  { kind: "spend-cap", pattern: /You've hit your (monthly spend limit|channel's monthly spend limit|team's shared budget|usage credit limit)\b/,
    fixtures: ["You've hit your monthly spend limit · resets Nov 1, 12am (UTC)", "You've hit your team's shared budget · ask your admin to raise it at claude.ai/admin-settings/usage"] },
  { kind: "spend-cap", pattern: /You're out of (usage credits|extra usage)\b/, fixtures: ["You're out of usage credits. Switch to another model"] },
]);

/** Lines that look alike but are not a spent allowance: the CLI retries these itself, or they are something else. */
export const NOT_A_HIT = Object.freeze([
  'API error (attempt 2/11): 429 {"type":"error","error":{"type":"rate_limit_error","message":"This request would exceed your account\'s rate limit. Please try again later."}}',
  "You've hit your fast limit",
  "Lower-priority mode is offered again after your weekly limit resets.",
]);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const RESET = /resets (?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (?:(\d{4}), )?)?(\d{1,2})(?::(\d{2}))?(am|pm) \(([^)]+)\)/;

/** The UTC offset in ms of an IANA zone at an instant, or null for a zone the runtime does not know. */
function zoneOffset(zone, instant) {
  let parts;
  try { parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(new Date(instant)); }
  catch { return null; }
  const n = Object.fromEntries(parts.filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]));
  return Date.UTC(n.year, n.month - 1, n.day, n.hour, n.minute, n.second) - Math.floor(instant / 1000) * 1000;
}

/** A wall-clock time in a zone, as a UTC instant (ms). */
function zoned(zone, y, mo, d, h, mi) {
  const guess = Date.UTC(y, mo, d, h, mi);
  const first = zoneOffset(zone, guess);
  if (first === null) return null;
  const second = zoneOffset(zone, guess - first);
  return guess - (second ?? first);
}

/**
 * The reset time a message names, as an ISO UTC string, or null. `ref` (ms) is when the message was written: a time
 * without a date is its next occurrence after `ref`, and a date without a year is the next one on or after it.
 */
export function resetTime(line, ref = Date.now()) {
  const m = RESET.exec(line); // safety-allow: regular-expression match, no child process
  if (!m) return null;
  const [, mon, day, year, hour, minute = "0", ampm, zone] = m;
  const h = (Number(hour) % 12) + (ampm === "pm" ? 12 : 0), mi = Number(minute);
  if (Number(hour) < 1 || Number(hour) > 12 || mi > 59) return null;
  const off = zoneOffset(zone, ref);
  if (off === null) return null;
  const local = new Date(ref + off); // ref's wall clock in the zone, read through the UTC getters
  let at;
  if (mon) {
    const y = year ? Number(year) : local.getUTCFullYear();
    at = zoned(zone, y, MONTHS.indexOf(mon), Number(day), h, mi);
    if (!year && at !== null && at < ref - 86_400_000) at = zoned(zone, y + 1, MONTHS.indexOf(mon), Number(day), h, mi);
  } else {
    at = zoned(zone, local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), h, mi);
    if (at !== null && at <= ref) at = zoned(zone, local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1, h, mi);
  }
  return at === null ? null : new Date(at).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/**
 * Whether an agent's log shows a spent allowance: `{ hit, until, line, kind }`, the last such line counting. `until`
 * is the reset time it names (ISO UTC), or null when it names none. `ref` is when the log was written.
 */
export function usageLimitIn(text, { ref = Date.now(), provider = null } = {}) {
  let found = null;
  for (const line of provider === "codex" ? [] : String(text).split("\n")) {
    const p = USAGE_LIMIT_PATTERNS.find((x) => x.pattern.test(line));
    if (p) found = { line: line.trim(), kind: p.kind };
  }
  // Exec errors only: quoted text in a tool result or agent message is not a quota signal.
  for (const e of jsonLines(String(text))) {
    if (!['error', 'turn.failed'].includes(e.type)) continue;
    const message = e.message ?? e.error?.message ?? '';
    if (!/you(?:'|’)ve hit your usage limit|usage_limit_reached|insufficient_quota|exceeded your current quota/i.test(message)) continue;
    const explicit = e.error?.resets_at ?? e.resets_at;
    const epoch = typeof explicit === 'number' ? explicit * 1000 : Date.parse(explicit ?? '');
    const relative = /try again in (?:(\d+) days? ?)?(?:(\d+) hours? ?)?(?:(\d+) minutes? ?)?(?:(\d+) seconds?)?/i.exec(message); // safety-allow: regular-expression match, no child process
    const seconds = relative && relative.slice(1).some(Boolean) ? relative.slice(1).reduce((n, v, i) => n + Number(v ?? 0) * [86400, 3600, 60, 1][i], 0) : null;
    const reset = Number.isFinite(epoch) ? epoch : seconds === null ? null : ref + seconds * 1000;
    found = { line: message, kind: 'limit', until: reset === null ? null : new Date(reset).toISOString().replace(/\.\d{3}Z$/, 'Z') };
  }
  if (!found) return { hit: false, until: null };
  return { hit: true, until: 'until' in found ? found.until : resetTime(found.line, ref), line: found.line, kind: found.kind };
}

/** The machine-wide hold file, in the runs dir every run shares. */
export const holdPath = (runs) => path.join(runs, "HOLD");

/**
 * The active hold, `{ until, reason, run_id }`, or null. An expired one is removed here. A HOLD that cannot be read
 * still holds (its `until` null), so a damaged file never lets a launch into a spent allowance.
 * readOnly observes expiry without taking a lock or removing the file.
 */
export function readHold(runs, at = Date.now(), locked = false, { readOnly = false } = {}) {
  const file = holdPath(runs);
  if (!existsSync(file)) return null;
  let hold;
  try { hold = JSON.parse(readFileSync(file, "utf8")); } catch { return { until: null, reason: `${file} is unreadable`, run_id: null }; }
  if (hold === null || typeof hold !== "object") return { until: null, reason: `${file} is not a hold`, run_id: null };
  const until = typeof hold.until === "string" ? Date.parse(hold.until) : null;
  if (until !== null && !Number.isNaN(until) && until <= at) {
    if (readOnly) return null;
    // Re-read under the writer's lock: an expired read must not unlink a newer, longer reset.
    if (!locked) return withLock(path.join(runs, 'hold.lock'), () => readHold(runs, at, true));
    rmSync(file, { force: true }); return null;
  }
  return { until: hold.until ?? null, reason: hold.reason ?? null, run_id: hold.run_id ?? null };
}

export function writeHold(runs, { until, reason, run_id }) {
  return withLock(path.join(runs, 'hold.lock'), () => {
    const existing = readHold(runs, Date.now(), true);
    if (existing && (until == null || existing.until === null || !(Date.parse(until) > Date.parse(existing.until)))) return existing;
    const hold = { until: until ?? null, reason, run_id };
    writeAtomic(holdPath(runs), `${JSON.stringify(hold)}\n`);
    return hold;
  });
}
