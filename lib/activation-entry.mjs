// Preloaded with node --import by launch CLIs, BEFORE linking the mutable runtime graph.
// A static import alone is insufficient: ESM links/parses dependencies before evaluating imports.
// Library callers additionally gate their publication functions. Long-lived launchers release at publication.
import { resolve, join } from 'node:path';
import { acquireActivation } from './update-gate.mjs';
const root = resolve(import.meta.dirname, '..');
const script = process.argv[1] && resolve(process.argv[1]), args = process.argv.slice(2);
const is = file => script === join(root, file);
const start = ['chain/dry-agent.mjs', 'chain/claude-agent.mjs', 'chain/codex-agent.mjs', 'chain/mirror-agent.mjs'].some(is)
  || is('lib/run-update-freeze-cli.mjs') || is('chain/start.mjs') || is('chain/launch.mjs')
  || (is('chain/run.mjs') && ['init', 'supervise'].includes(args[0]))
  || (is('chain/program.mjs') && (['init', 'supervise', 'boundary', 'settle', 'wake', 'stop', 'verify-intake', 'ask', 'chain'].includes(args[0])
    || (args[0] === 'queue' && args[1] === 'resume')))
  || (is('ops/dispatch_headless.mjs') && ['launch', 'monitor'].includes(args[0]))
  || (is('ops/drain.mjs') && !args.includes('--check'));
let release;
// Drain links its runtime and may wait for git while holding startup locks. Defer terminal
// signals until main has installed its cooperative stop handler and can unwind those locks.
const drainSignals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
let startupInterrupted = false;
const defer = () => { startupInterrupted = true; };
export const drainStartupInterrupted = () => startupInterrupted;
if (start) {
  if (is('ops/drain.mjs')) for (const sig of drainSignals) process.on(sig, defer);
  try {
    release = acquireActivation();
    if (!is('ops/drain.mjs')) {
      const { holdUpdateFreeze } = await import('./run-update-freeze.mjs');
      // Keep this PID protected after startup publication releases the activation lock.
      holdUpdateFreeze(`live ${script.split('/').at(-1)} ${args[0] ?? ''}`);
    }
    // drain.main publishes its own releasable lifetime hold before releasing startup.
    // A second PID hold here would prevent its boundary hook from yielding UPDATE.
  }
  catch (e) { release?.(); console.error(`orbit start: ${e.message}`); process.exit(1); }
  process.once('exit', () => release?.());
}
export function releaseStartup() {
  release?.(); release = null;
  if (is('ops/drain.mjs')) for (const sig of drainSignals) process.off(sig, defer);
}
