// Supplemental compatibility evidence is scoped to the exact operator activation. Nothing here extends its lifetime.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildIdentity } from './build-identity.mjs';

export const digest = value => createHash('sha256').update(value).digest('hex');
export const mechanisms = Object.freeze({ claude: 'native', codex: 'managed', mirror: 'isolation' });
export const evidenceDir = (record, env) => join(env.HOME, '.orbit/router/cli-upgrades', digest(JSON.stringify(record)));
export function readEvidence(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

export function effectiveBuilds(record, env) {
  if (record.autoProbeUpdates !== true) return record;
  const builds = { ...record.builds };
  let boundaries = [...(record.grants.boundaryQualifications ?? [])];
  for (const [harness, mechanism] of Object.entries(mechanisms)) {
    const folder = join(evidenceDir(record, env), harness);
    const build = readEvidence(join(folder, 'current.json'))?.build;
    if (typeof build !== 'string' || build === record.builds[harness]) continue;
    try {
      // Stored identity has no stdout framing: validate it without changing the qualified text.
      if (buildIdentity(build, harness) !== build) continue;
    } catch { continue; }
    const reference = join(folder, digest(build), 'result.json'), row = readEvidence(reference);
    if (row?.status !== 'qualified' || row.harness !== harness || row.build !== build || row.mechanism !== mechanism) continue;
    builds[harness] = build;
    if (harness !== 'mirror') {
      boundaries = boundaries.filter(b => b.harness !== harness || b.mechanism !== mechanism);
      boundaries.push({ harness, mechanism, build, reference, status: 'qualified' });
    }
  }
  return { ...record, builds, grants: { ...record.grants, boundaryQualifications: boundaries } };
}
