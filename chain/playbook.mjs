// Health policy, docs/PROGRAM.md section 10. No I/O, clock, checkout or process operations.
// until is the caller's observation time for retries, or HOLD's reset for usage-limit.
// can_refresh is the caller's observation of commands.refresh (absent means unavailable).
const retry = (minutes, skip = false) => ({ action: 'retry', minutes, skip });
const report = { action: 'report' }, keepGoing = { action: 'continue' };
const hold = { action: 'route', class: 'ops', hold: true };
const skip = { action: 'route', class: 'ops', skip: true };
const replan = { action: 'replan', reason: 'run-fault' };
const TABLE = {
  'plan-invalid': replan,
  'plan-not-landed': retry([5, 5, 5]),
  'fetch-failed': retry([1, 2, 4]),
  'base-red': retry([30]),
  'base-pending': retry([2, 4, 8]),
  'main-dirty': hold,
  'main-not-base': hold,
  'main-diverged': hold,
  'authorisation-missing': hold,
  'yolo-limits': replan,
  'dry-run-failed': hold,
  'open-prs-unknown': retry([2, 2]),
  'open-prs-incomplete': report,
  'in-plan-dependency': report,
  'dirty-worktrees': report,
  'live-run': report,
  'installed-copy-behind': report,
  'stale-rows': { action: 'refresh' },
  'headroom-unknown': report,
  // Admission owns these holds and their deadlines; health never retries admission.
  'headroom-memory': keepGoing,
  'headroom-quota': keepGoing,
  'headroom-processes': keepGoing,
  'headroom-cpu': keepGoing,
  'headroom-github': keepGoing,
  'headroom-ci': keepGoing,
  'headroom-sessions': keepGoing,
  'headroom-actions-budget': keepGoing,
  'stop-file': keepGoing,
  'unit-cap': keepGoing,
  'wall-clock': keepGoing,
  'recovery-complete': keepGoing,
  'plan-complete': keepGoing,
  'smoke-complete': report,
  'launch-failed': retry([2]),
  hang: retry([2]),
  'second-crash': hold,
  'test-failure': retry([2], true),
  'coordinator-refused': { ...skip, class: 'product' },
  oom: hold,
  external: hold,
  budget: skip,
  'no-handover': hold,
  operator: report,
  'usage-limit': { action: 'park' },
  'vendor-capacity': { ...retry([5]), park_minutes: 15 },
  'guard-refused': hold,
};

/** Guard messages outrank ordinary launch failures; a held worktree is not a guard refusal. */
export function guardRefusal(detail = '') {
  return /(?:\bBLOCKED\b[\s\S]*\bguard\b|\bguard\b[\s\S]*\b(?:refus\w*|block\w*|denied|failed)\b|\b(?:refus\w*|blocked|denied)\b[\s\S]*\b(?:rule-bypass|installed-copy|dispatch)[ -]guard\b|\bBLOCKED:[\s\S]*installed copy of Orbit|Do not retry this (?:edit|another way)|pre-(?:commit|push): (?:no commits|no pushes|[^\n]*installed copy))/i.test(detail);
}

/** One bounded response. History is durable health, keyed by episode, never by run id. */
export function respond(situation, history = []) {
  const { code, detail = '', until = null, can_refresh = false } = situation;
  const episode = history.filter(e => e.event === 'health' && e.stage === situation.stage && e.lane === situation.lane
    && e.first_unit === situation.first_unit && (e.source_code ?? e.code) === code);
  if (guardRefusal(detail)) return { ...hold, detail };
  if (code === 'budget' && /^program(?:\b|:)/.test(detail)) return { ...keepGoing };
  let row = Object.hasOwn(TABLE, code) ? TABLE[code] : null;
  if (!row && /^[a-z][a-z0-9-]*-lock$/.test(code)) row = report;
  if (code === 'external' && /\b(?:task\b[^\n]*\b)?landed (?:elsewhere|in parallel|in another (?:lane|run|session))\b/i.test(detail)) row = { action: 'refresh' };
  if (!row) return { ...hold, code: 'playbook-unknown', detail };
  if (row.action === 'refresh') return { action: can_refresh ? 'refresh' : 'report' };
  if (row.action === 'park') return { action: 'park', until };
  if (row.action !== 'retry') return { ...row, ...(row.action === 'route' ? { detail } : {}) };
  const attempts = episode.filter(e => e.response === 'retry').length, cap = row.minutes.length;
  if (attempts >= cap && !row.park_minutes) return { ...(row.skip ? skip : hold), cap, attempts, detail };
  // A timestamp must be supplied by the caller: silently reading Date.now would make this impure.
  const observed = Date.parse(until);
  if (!Number.isFinite(observed)) throw new TypeError('playbook retry needs an observation time in until');
  if (attempts >= cap) return { action: 'park', until: new Date(observed + row.park_minutes * 60_000).toISOString() };
  return { action: 'retry', until: new Date(observed + row.minutes[attempts] * 60_000).toISOString(), cap };
}
