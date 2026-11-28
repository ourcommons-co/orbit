import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const LIVE_RUN_SENTINEL = 'caller-live-run-sentinel';
export const FIXTURE_RUN = 'isolated-menu-fixture-run';

export function fixtureChainRun(runs, id) {
  const dir = join(runs, id);
  mkdirSync(dir, { recursive: true });
  const ts = new Date().toISOString();
  writeFileSync(join(dir, 'run.json'), JSON.stringify({ run_id: id, first_unit: 1,
    supervisor_pid: process.pid, supervisor_started_at: ts,
    plan_snapshot: { units: [{ id: 'u1' }], limits: { unit_cap: 1, wall_clock_hours: 1 } } }));
  writeFileSync(join(dir, 'log.jsonl'), [
    { ts, event: 'supervisor-start', session_id: 'fixture-supervisor', run_id: id, first_unit: 1 },
    { ts, event: 'unit-start', session_id: 'fixture-agent', unit: 1, plan_unit: 'u1' },
  ].map(event => JSON.stringify(event)).join('\n') + '\n');
  writeFileSync(join(dir, 'authorisation.md'), 'fixture grant\n');
}
