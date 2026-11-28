// Node startup and fixture subprocesses can be delayed by the loaded suite. Keep this
// budget separate from title/state waits, and never wait out a child that already died.
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

export async function waitForWatcherReady({ child, file, stderr, timeoutMs = 15_000 }) {
  const deadline = performance.now() + timeoutMs;
  while (!existsSync(file)) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`watcher exited before readiness: code=${child.exitCode ?? 'none'} signal=${child.signalCode ?? 'none'}; ${stderr()}`);
    }
    const remaining = deadline - performance.now();
    if (remaining <= 0) throw new Error(`watcher readiness timed out after ${timeoutMs} ms; child still running; ${stderr()}`);
    await sleep(Math.min(30, remaining));
  }
}
