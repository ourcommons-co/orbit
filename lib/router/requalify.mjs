import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { nativeProbe } from './probes/native.mjs';
import { buildIdentity } from './build-identity.mjs';
import { VERSION_TIMEOUT_MS, versionTimedOut, versionTimeoutDetail } from '../harness-version.mjs';

const pairs = [{ harness: 'claude', mechanism: 'native' }, { harness: 'codex', mechanism: 'managed' }];
/** A harness's build, as `<harness> --version` prints it; a probe that fails or outlasts its bound throws. */
export function observeBuild(harness, env, probe = spawnSync) {
  const run = probe(harness, ['--version'], { env, encoding: 'utf8', timeout: VERSION_TIMEOUT_MS });
  if (versionTimedOut(run)) throw new Error(versionTimeoutDetail(harness));
  if (run.status !== 0) throw new Error(`${harness} build unknown`);
  return buildIdentity(run.stdout, harness);
}

export function requalify(file, { check, harness, env = process.env, probe = nativeProbe, observe = observeBuild } = {}) {
  const selected = harness === undefined ? pairs : pairs.filter(pair => pair.harness === harness);
  if (!selected.length) throw new Error('--harness must be claude or codex');
  const target = realpathSync(file), before = readFileSync(target, 'utf8'), settings = JSON.parse(before);
  if (!settings || typeof settings !== 'object' || Array.isArray(settings) || !Array.isArray(settings.boundaries ?? [])) throw new Error('invalid activation settings');
  if (check) return { settings: target, probes: selected, checks: ['read-only receipt and independent acceptance', 'writer denied', 'dependent released'] };
  const root = join(env.HOME, '.orbit/router');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const directory = mkdtempSync(join(root, 'requalify-'));
  const boundaries = [];
  for (const pair of selected) {
    const reference = join(directory, pair.harness + '.json');
    let build = null;
    try {
      build = observe(pair.harness, env);
      const evidence = probe({ ...pair, build, directory, settings, env });
      writeAtomic(reference, JSON.stringify({ ...pair, build, evidence, status: 'qualified' }, null, 2));
      boundaries.push({ ...pair, build, reference, status: 'qualified' });
    } catch (error) {
      writeAtomic(reference, JSON.stringify({ ...pair, build, status: 'failed', reason: error.message }));
      throw new Error(`${pair.harness} qualification failed. Evidence: ${reference}`, { cause: error });
    }
  }
  withLock(target + '.lock', () => {
    for (const row of boundaries) if (observe(row.harness, env) !== row.build) throw new Error(`${row.harness} changed during qualification`);
    const other = (settings.boundaries ?? []).filter(row => !selected.some(p => p.harness === row.harness && p.mechanism === row.mechanism));
    if (readFileSync(target, 'utf8') !== before) throw new Error(`settings changed during qualification. Evidence: ${directory}`);
    writeAtomic(target, JSON.stringify({ ...settings, boundaries: [...other, ...boundaries] }, null, 2) + '\n');
  });
  return { settings: target, boundaries };
}
