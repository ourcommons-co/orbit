// The qualifying launch holds the per-harness lock for the entire scratch run.
import { join } from 'node:path';
import { readActivationRecord, activationGates } from '../activation.mjs';
import { gateGaps } from '../modes.mjs';
import { digest, evidenceDir, mechanisms, readEvidence } from '../upgrade-evidence.mjs';
import { nativeProbe } from './native.mjs';

const [main, harness, build, generation] = process.argv.slice(2);
try {
  const env = process.env, activation = readActivationRecord(main, { env });
  if (activation?.autoProbeUpdates !== true || Date.parse(activation.expires_at) <= Date.now()
    || !['claude', 'codex'].includes(harness) || generation !== evidenceDir(activation, env)
    || gateGaps(activationGates(main, harness, activation), { surface: harness }).length) {
    throw new Error('Automatic probe authorization is no longer current');
  }
  const folder = join(generation, harness), directory = join(folder, digest(build));
  const claim = readEvidence(join(directory, 'result.json'));
  if (readEvidence(join(folder, 'probe.lock', 'holder.json'))?.pid !== process.ppid
    || claim?.status !== 'started' || claim.build !== build || claim.harness !== harness) {
    throw new Error('No active probe owns this build');
  }
  const evidence = nativeProbe({ harness, mechanism: mechanisms[harness], build, directory, settings: { homes: activation.homes }, env });
  process.stdout.write(JSON.stringify(evidence));
} catch (error) {
  process.stderr.write(error.message);
  process.exitCode = 1;
}
