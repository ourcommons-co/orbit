// The real loop (ops/drain.mjs), killed the moment it reaches the phase DRAIN_KILL_AT names for the task DRAIN_KILL_TASK
// (any task when unset): the test that a restart launches nothing twice, whichever phase the kill found (DRAIN.md).
import { main } from '../../../ops/drain.mjs';

const atPhase = (phase, task) => {
  if (phase !== process.env.DRAIN_KILL_AT || (process.env.DRAIN_KILL_TASK && process.env.DRAIN_KILL_TASK !== task)) return;
  process.kill(process.pid, 'SIGKILL');
};

main(process.argv.slice(2), process.env, { atPhase }).then((code) => { process.exitCode = code; });
