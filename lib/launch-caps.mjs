// Native child limits at launch, shared by interactive and unattended entry points.
// Routing adapters apply afterwards: their narrower delegation contract owns routed workers.
import { runtimeProblems } from '../plugin/lib/config.mjs';
import { HARNESSES } from '../chain/harnesses.mjs';
import { launchContext } from './router/launch-log.mjs';
import { isMain } from './is-main.mjs';
import { CODEX_CONTRACT } from './router/launch.mjs';

export function childCaps(harness, config = {}, { routed = false, args = [] } = {}) {
  const problems = runtimeProblems(config).filter(p => p.startsWith('chain.launch'));
  if (problems.length) throw new Error(problems.join('; '));
  const launch = config.chain?.launch ?? {};
  if (routed || launch.childCaps === false) return { args: [], env: {} };
  const capability = HARNESSES[harness]?.child_limits;
  if (capability === 'codex-disabled') {
    // Codex 0.170: max_threads aliases the concurrency limit, but V2 ignores max_depth. Model metadata can
    // select V2 despite features.multi_agent_v2=false. Only removal enforces both bounds.
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === '--') break;
      const enabled = arg === '--enable' ? args[i + 1] : arg.startsWith('--enable=') ? arg.slice(9) : '';
      if (enabled?.split(',').some(feature => /^multi_agent(?:_v2)?$/.test(feature.trim())))
        throw new Error('child caps: Codex native delegation is disabled; set chain.launch.childCaps=false to opt out');
      const setting = ['-c', '--config'].includes(arg) ? args[++i] : arg.startsWith('--config=') ? arg.slice(9) : arg.startsWith('-c') ? arg.slice(2) : null;
      if (!setting) continue;
      const key = setting.split('=')[0].replace(/[\s"']/g, '');
      const value = setting.slice(setting.indexOf('=') + 1).trim();
      const restrictive = ['agents.enabled', 'features.multi_agent', 'features.multi_agent_v2'].includes(key) && value === 'false'
        || key === 'agents.max_threads' && value === '1';
      if (!restrictive && /^(agents(?:\.|$)|features(?:$|\.multi_agent))/.test(key))
        throw new Error('child caps: explicit Codex delegation settings conflict with enforcement; set chain.launch.childCaps=false to opt out');
    }
    return { args: [...CODEX_CONTRACT], env: {} };
  }
  if (capability !== 'claude-env') return { args: [], env: {} };
  return { args: [], env: {
    CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS: String(launch.subagents ?? 5),
    CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: String(launch.subagentDepth ?? 1),
  } };
}

if (isMain(import.meta.url)) {
  try {
    const [harness, dir, ...args] = process.argv.slice(2);
    const caps = childCaps(harness, launchContext(dir).config, { args });
    for (const arg of caps.args) console.log(`arg=${arg}`);
    for (const [key, value] of Object.entries(caps.env)) console.log(`env=${key}=${value}`);
  } catch (error) { console.error(`child caps: ${error.message}`); process.exitCode = 1; }
}
