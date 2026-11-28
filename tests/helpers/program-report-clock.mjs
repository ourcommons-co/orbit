// Replay descheduling after the reporter's readiness without waiting on wall time.
// Advance the named case and its CLI observations, leaving the OS process start
// untouched. A launch timestamp must have been captured before spawn.
import children from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const spawn = children.spawn, spawnSync = children.spawnSync, now = Date.now;
if (process.env.PROGRAM_REPORT_CLOCK_ADVANCED === '1') Date.now = () => now() + 5000;
children.spawn = function (command, args, options) {
  const child = spawn(command, args, options);
  if (args?.includes('reporter-boundary')) {
    child.stdout.prependOnceListener('data', () => {
      Date.now = () => now() + 5000;
      process.stderr.write('report-cost clock advanced after readiness\n');
    });
  }
  return child;
};
children.spawnSync = function (command, args, options) {
  if (args?.includes('fixture-program') && (args.includes('status') || args.includes('report'))) {
    // Keep observation time after the launch event without changing the OS process start.
    args = ['--import', import.meta.url, ...args];
    options = { ...options, env: { ...options.env, PROGRAM_REPORT_CLOCK_ADVANCED: '1' } };
  }
  const result = spawnSync(command, args, options);
  if (args?.includes('status') && args.includes('fixture-program') && result.status === 0) {
    const status = JSON.parse(result.stdout);
    process.stderr.write('report-cost observation: ' + JSON.stringify({
      boundary: status.boundary, boundary_alive: status.boundary_alive,
      launch: status.last_event, budget: status.budget,
      cost_per_accepted_unit: status.metrics.program.cost_per_accepted_unit,
    }) + '\n');
  }
  return result;
};
syncBuiltinESMExports();
