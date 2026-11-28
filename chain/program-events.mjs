// Program log contract, docs/PROGRAM.md 4.1. Unknown events retain the run log's extension rule.
import { validateEvent } from './run.mjs';
const spec = (required, optional = {}, when = []) => ({ required, optional, when });
const lane = { stage: 'string', lane: 'count' };
const attempt = { attempt: 'uuid', ...lane, run_id: 'string' };
export const PROGRAM_EVENTS = Object.freeze({
  'program-init': spec({ program: 'string', file: 'string', program_sha256: 'string', grant_sha256: 'string', stages: 'strings' }),
  'stage-start': spec({ stage: 'string' }),
  'run-starting': spec({ ...attempt, first_unit: 'int' }),
  'run-started': spec({ ...attempt, plan: 'string', first_unit: 'int', supervisor_pid: 'int', supervisor_session_id: 'string' }),
  'start-refused': spec({ ...attempt, code: 'string', detail: 'string' }, { first_unit: 'int' }),
  'run-ended': spec({ ...lane, run_id: 'string', reason: 'string', units_done: 'ints', cost_usd: 'number', cost_unknown: 'bool', uncovered_launches: 'count', throttled: 'count' }, { prs: 'ints', first_unit: 'int|null' }),
  'unit-accepted': spec({ run_id: 'string', unit: 'int', pr: 'int', merge_sha: 'string', ci: 'enum(success|unknown)' }, { ci_attempts: 'positive-int' }),
  'unit-skipped': spec({ ...lane, run_id: 'string', unit: 'int', tasks: 'tasks', reason: 'string' }),
  'unit-superseded': spec({ ...lane, unit: 'int', tasks: 'tasks', by: 'string' }),
  'task-dispatched-outside': spec({ task: 'task', stage: 'string', worktree: 'string' }),
  'task-transferred': spec({ task: 'task', from_stage: 'string', to_stage: 'string' }),
  'stage-end': spec({ stage: 'string', units_done: 'int', cost_usd: 'number', clean: 'bool', report: 'string' }),
  replan: spec({ attempt: 'uuid', reason: 'enum(run-fault|tasks-left|found-work-cap|verified-blocker|cycles-exhausted|question-timeout|rebase)', outcome: 'enum(attempted|landed|failed)', stages: 'strings', cycles: 'map(string→int)' }, { detail: 'string', override: 'enum(fault|no-producer)', supersedes: 'map(string→string)', inputs_sha256: 'string', grant_sha256: 'string', program_sha256: 'string' }, [{ is: { outcome: 'landed' }, required: { supersedes: 'map(string→string)', inputs_sha256: 'string', grant_sha256: 'string', program_sha256: 'string' } }]),
  'boundary-pending': spec({ run_id: 'string', unit: 'int', reason: 'enum(found|routed|minted|sibling-mint)' }),
  'boundary-considered': spec({ run_id: 'string', unit: 'int' }),
  'discovery-deferred': spec({ run_id: 'string', unit: 'int', review: 'enum(stage-end)' }),
  health: spec({ code: 'string', response: 'enum(retry|park|refresh|report|route|replan)', count: 'int', ...lane, first_unit: 'int|null', run_id: 'string|null' }, { detail: 'string', until: 'time|null', source_code: 'string', ending_id: 'string' }),
  held: spec({ id: 'uuid', scope: 'enum(program|lane)', reason: 'enum(route|forecast|headroom|found-work|stopping|workspace|claim)', effective: 'enum(now|after-stage)', detail: 'string' }, { ...lane, task: 'task' }, [{ is: { scope: 'lane' }, required: lane }, { is: { effective: 'after-stage' }, required: { stage: 'string' } }]),
  released: spec({ held_id: 'uuid', detail: 'string' }),
  intervention: spec({ by: 'enum(operator)', detail: 'string' }, { run_id: 'string', unit: 'int' }),
  admission: spec({ decision: 'enum(admit|hold)', ...lane, occupied: 'count', occupied_after: 'count', limit: 'positive-int', codes: 'strings', readings: 'object', observed_at: 'number' }, { recheck: 'count', first_unit: 'int', plan_sha256: 'string|null', admitted_at: 'number|null', valid_until: 'number|null', memory_warn_since: 'number|null' }),
  forecast: spec({ stage: 'string', remaining_usd: 'number', forecast_usd: 'number', open_units: 'count', cost_per_accepted_unit: 'number', held_id: 'uuid' }, { overhead_usd: 'number|null', interval: 'object|null', samples: 'count' }),
  'surface-check': spec({ run_id: 'string', ...lane, outside: 'strings' }, { prs: 'ints', frozen: 'strings', files: 'strings' }),
  'mint-reserved': spec({ slot: 'positive-int', found: 'string', run_id: 'string|null', unit: 'int|null' }),
  minted: spec({ slot: 'positive-int', task: 'task', pr: 'int|null' }),
  'intake-decision': spec({ task: 'task', outcome: 'enum(admitted|rejected|critical)', reason: 'string' }),
  'found-held': spec({ items: 'strings', run_id: 'string|null', unit: 'int|null' }),
  'boundary-launched': spec({ lease: 'positive-int', run_id: 'string|null', boundary_session_id: 'string', pid: 'int', budget_usd: 'number', resumed: 'bool' }),
  'boundary-deferred': spec({ worktree: 'string', holder_session_id: 'string', pid: 'int', held_since: 'time', lock_token: 'string', rechecks: 'count', parked: 'bool', next_wake: 'time|null' }),
  'boundary-ended': spec({ lease: 'positive-int', cost_usd: 'number|null', last_action: 'enum(wait|end)', next_wake: 'time|null' }),
  'program-stop': spec({ reason: 'enum(program-complete|stop-file|budget|wall-clock|operator)' }, { detail: 'string', scope: 'enum(program|total)' }),
});
export function validateProgramEvent(entry) {
  const errors = validateEvent(entry, { events: PROGRAM_EVENTS });
  if (entry?.event === 'intake-decision' && typeof entry.reason === 'string' && !entry.reason.trim()) errors.push('reason: must be non-empty');
  if (entry?.event === 'intervention' && typeof entry.detail === 'string' && !entry.detail.trim()) errors.push('detail: must be non-empty');
  if (entry?.event === 'forecast') {
    if (typeof entry.overhead_usd === 'number' && entry.overhead_usd < 0) errors.push('overhead_usd: must be non-negative');
    if (entry.interval != null && (!Number.isFinite(entry.interval.low) || !Number.isFinite(entry.interval.high)
      || entry.interval.low < 0 || entry.interval.high < entry.interval.low)) errors.push('interval: must have non-negative finite low and high in order');
  }
  return errors;
}
