// Called by real launchers before selection. Status, previews and the settings decoder never run model turns.
import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { acquireHeldLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { VERSION_TIMEOUT_MS, versionTimedOut, versionTimeoutDetail } from '../harness-version.mjs';
import { isMain } from '../is-main.mjs';
import { probeMirrorBuild } from '../mirror-adapter.mjs';
import { readActivationRecord, activationGates } from './activation.mjs';
import { launchContext } from './launch-log.mjs';
import { gateGaps } from './modes.mjs';
import { POLICY_VERSION } from './profiles.mjs';
import { digest, evidenceDir, mechanisms, readEvidence } from './upgrade-evidence.mjs';
import { buildIdentity } from './build-identity.mjs';

const patterns = { claude: /^(\d+)\.(\d+)\.(\d+) \(Claude Code\)$/, codex: /^codex-cli (\d+)\.(\d+)\.(\d+)$/, mirror: /^mirror (\d+)\.(\d+)\.(\d+)$/ };
function newer(harness, after, before) {
  const a = after.match(patterns[harness]), b = before.match(patterns[harness]);
  if (!a || !b) return false;
  for (let i = 1; i <= 3; i++) if (BigInt(a[i]) !== BigInt(b[i])) return BigInt(a[i]) > BigInt(b[i]);
  return false;
}
function version(harness, env, run, say) {
  // Probes exercise the same installer entry point that dispatch will use.
  const directory = join(env.HOME, '.config/orbit/cli-bin');
  if (env.PATH?.split(delimiter)[0] !== directory) return null;
  const observed = run(join(directory, harness), ['--version'], {
    env, encoding: 'utf8', timeout: VERSION_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 8192,
  });
  if (versionTimedOut(observed)) say(versionTimeoutDetail(harness));
  if (observed.error || observed.status !== 0) return null;
  try { return buildIdentity(observed.stdout, harness); }
  catch (error) { say(error.message); return null; }
}
function scratchProbe(input, env) {
  if (input.harness === 'mirror') return probeMirrorBuild(input.build, env);
  const worker = fileURLToPath(new URL('./probes/upgrade-native.mjs', import.meta.url));
  const keep = ['HOME', 'PATH', 'TMPDIR', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'CODEX_HOME', 'CLAUDE_CONFIG_DIR',
    'CODEX_THREAD_ID', 'CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'ORBIT_DISPATCH_RUN', 'ORBIT_MIRROR_RECORD', 'CHAIN_RUN_ID'];
  const workerEnv = Object.fromEntries(keep.filter(k => env[k]).map(k => [k, env[k]]));
  const result = spawnSync(process.execPath, [worker, input.main, input.harness, input.build, input.generation], {
    env: workerEnv, encoding: 'utf8', timeout: 480000, killSignal: 'SIGKILL', maxBuffer: 1048576, stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.status !== 0) throw new Error(result.stderr?.trim().slice(-500) || 'compatibility probe did not finish');
  return JSON.parse(result.stdout);
}

export function checkUpgrades(main, { env = process.env, read = readActivationRecord, probe = scratchProbe,
  gates = activationGates, clock = Date.now, say = s => process.stderr.write(`router: ${s}\n`),
  spawnVersion = spawnSync, observe = (h, e) => version(h, e, spawnVersion, say) } = {}) {
  const activation = read(main, { env });
  if (activation?.autoProbeUpdates !== true || !(Date.parse(activation.expires_at) > clock())) return;
  const allowed = harness => !gateGaps(gates(main, harness, activation, { now: clock() }), { now: clock(), surface: harness }).length;
  const generation = evidenceDir(activation, env);
  for (const [harness, mechanism] of Object.entries(mechanisms)) {
    if (!allowed(harness)) continue;
    const build = observe(harness, env), baseline = activation.builds[harness];
    if (!build || !baseline) continue;
    const folder = join(generation, harness), current = join(folder, 'current.json');
    const effective = readEvidence(current)?.build || baseline;
    if (build === effective) continue;
    if (build !== baseline && !newer(harness, build, baseline)) continue;
    const directory = join(folder, digest(build)), file = join(directory, 'result.json');
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    let release;
    try { release = acquireHeldLock(join(folder, 'probe.lock'), { waitMs: 0, maxHoldMs: 600000 }); }
    catch { continue; } // A concurrent dispatch can use its fixed fallback.
    try {
      const authorized = () => Date.parse(activation.expires_at) > clock() && allowed(harness)
        && JSON.stringify(read(main, { env })) === JSON.stringify(activation);
      if (!authorized() || observe(harness, env) !== build) continue;
      if (build !== baseline) {
        let prior = readEvidence(file);
        if (!prior) {
          // Claim before spawning. A process lost mid-turn must not silently spend another turn on a retry.
          writeAtomic(file, JSON.stringify({ harness, mechanism, build, status: 'started' }));
          say(`checking ${build}; evidence in ${directory}`);
          try {
            const evidence = probe({ main, harness, mechanism, build, generation }, env);
            if (!authorized() || observe(harness, env) !== build) throw new Error('build or authorization changed during the probe');
            prior = { harness, mechanism, build, evidence, status: 'qualified' };
          } catch (e) { prior = { harness, mechanism, build, status: 'failed', reason: e.message }; }
          writeAtomic(file, JSON.stringify(prior, null, 2));
          say(`${build} ${prior.status}; ${file}`);
        }
        if (prior.status !== 'qualified' || prior.build !== build) continue;
      }
      if (authorized() && observe(harness, env) === build) writeAtomic(current, JSON.stringify({ build }));
    } finally { release(); }
  }
}

if (isMain(import.meta.url)) {
  const context = launchContext(process.argv[2]);
  if (context.mode === 'automatic' && context.config.router?.policy === POLICY_VERSION) checkUpgrades(context.main);
}
