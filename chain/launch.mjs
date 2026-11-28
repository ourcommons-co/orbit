#!/usr/bin/env node
// Member notification precedes the shared launch lock; publication releases that lock.
// Reuse the existing wrapper process so standalone launches add no run subprocess.
import { releaseStartup } from '../lib/activation-entry.mjs';
import { loadRun, launchBoundary, runsDir } from './run.mjs';
import { lockedCommand } from '../plugin/lib/launch-lock.mjs';

try {
  const [runId, unit, dry, script] = process.argv.slice(2);
  if (!runId || !/^\d+$/.test(unit ?? '') || !['', '--dry-run'].includes(dry) || !script) {
    throw new Error('usage: launch.mjs <run> <unit> <dry-flag> <launcher-script>');
  }
  // A boundary may dispatch another lane and acquire this same lock itself.
  const boundary = await launchBoundary(loadRun(runId), Number(unit), { dryRun: dry === '--dry-run' });
  process.exitCode = await lockedCommand(runsDir(), 'bash', [script, '--locked', boundary, runId, unit, ...(dry ? [dry] : [])], { published: releaseStartup });
} catch (error) {
  console.error(error.message);
  process.exitCode = error.exitCode ?? 1;
}
