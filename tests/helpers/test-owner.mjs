// Detached test helpers must stop even when SIGKILL prevents t.after from running.
import { readPs } from './probe.mjs';

export function testOwner(pid = process.pid) {
  const reading = readPs([pid], { fields: ['pid', 'stat', 'lstart'] });
  if (reading.state !== 'alive' || !reading.rows[0]?.lstart) throw new Error(`cannot identify test owner: ${reading.detail}`);
  return { pid, started: reading.rows[0].lstart };
}

// The 120 s ceiling also handles an unreadable probe or an owner PID reused within
// ps's one-second start-time resolution. The timer does not keep completed work alive.
export function exitWithTestOwner(owner, { maxMs = 120_000, intervalMs = 500 } = {}) {
  const deadline = performance.now() + maxMs;
  const check = () => {
    if (performance.now() >= deadline) process.exit(0);
    const reading = readPs([owner.pid], { fields: ['pid', 'stat', 'lstart'] });
    if (reading.state === 'dead' || (reading.state === 'alive' && (reading.rows[0]?.stat.startsWith('Z') || reading.rows[0]?.lstart !== owner.started))) process.exit(0);
  };
  check();
  const timer = setInterval(check, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
