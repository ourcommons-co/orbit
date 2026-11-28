// Operator-owned activation; repository config is never rewritten by Start Morse.
import { MORSE_LAUNCH_PROVIDERS, readConfig } from '../../plugin/lib/config.mjs';
import { BrokerRefusal } from './broker.mjs';
import { load, morseDir, transact } from './store.mjs';
import { grantProblem, projectLeadGrant } from './grant.mjs';

const stages = ['observe', 'answer', 'coordinate', 'transfer'];
export const DEFAULT_PROVIDER = 'claude';

function stageProblem(stage, ceiling) {
  if (!stages.includes(stage)) return `--stage is one of ${stages.join(', ')}`;
  if (ceiling != null && stages.indexOf(stage) > stages.indexOf(ceiling)) {
    return `The requested stage exceeds the repository configuration ceiling (morse.stage: ${ceiling})`;
  }
  return null;
}

/** An operator's one-command override may exceed the saved local stage up to the repository ceiling. */
export function stageFor(main, flag, env = process.env) {
  if (flag === undefined) return effectiveSettings(main, env).stage ?? 'observe';
  const problem = stageProblem(flag, readConfig(main)?.morse?.stage);
  if (problem) throw new BrokerRefusal('invalid', problem);
  return flag;
}

export function effectiveSettings(main, env = process.env) {
  const configured = readConfig(main)?.morse ?? {};
  const saved = load(morseDir(main, env)).state.settings;
  const ceiling = configured.stage ?? 'transfer';
  return { ...configured, ...(saved ? { enabled: saved.enabled, stage: stages[Math.min(stages.indexOf(saved.stage), stages.indexOf(ceiling))] } : {}),
    provider: saved?.provider ?? configured.provider ?? DEFAULT_PROVIDER,
    providerSource: saved?.provider != null ? 'saved' : configured.provider != null ? 'config' : 'default',
    ...(configured.enabled === false ? { enabled: false } : {}) };
}

export function setupMorse(main, { dir = morseDir(main), stage = 'observe', provider, now = new Date() } = {}) {
  if (provider !== undefined && !MORSE_LAUNCH_PROVIDERS.includes(provider)) {
    throw new BrokerRefusal('invalid', `--provider is one of ${MORSE_LAUNCH_PROVIDERS.join(', ')}`);
  }
  const configured = readConfig(main)?.morse ?? {};
  if (configured.enabled === false) throw new Error('Repository configuration disables Morse. Change that policy through the repository workflow before starting.');
  const stageError = stageProblem(stage, configured.stage);
  if (stageError) throw new Error(stageError);
  return transact(dir, (state, emit) => {
    const problem = state.grant && grantProblem(state, { now: +now });
    if (problem) throw new Error(`${problem}; explicitly review and replace the grant before restarting`);
    const savedProvider = provider ?? state.settings?.provider;
    emit('settings.saved', { enabled: true, stage, by: 'operator', ...(savedProvider === undefined ? {} : { provider: savedProvider }) });
    if (!state.grant) emit('grant.set', { grant: projectLeadGrant({ project: main, now }) });
    return { configured: true, grant: state.grant.id, revision: state.grant.revision, stage };
  }, { now });
}
