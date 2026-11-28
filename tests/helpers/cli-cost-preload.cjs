// Test instrumentation only. A CommonJS preload runs before the ESM entry point is
// loaded, so CPU includes imports, parsing, filesystem calls and output through exit.
// Node bootstrap is separate; time descheduled/blocked is not CPU execution time.
const { writeSync } = require('node:fs');
const bootstrapMs = performance.now();
const cpu = process.cpuUsage();
process.once('exit', () => {
  const used = process.cpuUsage(cpu), wallMs = performance.now() - bootstrapMs;
  writeSync(3, JSON.stringify({ userMicros: used.user, systemMicros: used.system, wallMs, bootstrapMs }));
});
