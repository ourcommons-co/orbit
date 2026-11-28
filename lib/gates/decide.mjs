// decide() (docs/GATES.md): a gate's answer from the registry, its mode from config and one row in the machine's ledger.
// A caller acts on a verdict only when its `mode` is `enforce`; in `audit`, the default, the verdict is evidence for the
// ledger. A ledger fault never takes a decision away: it comes back as `ledger_error`, so the lost row is not silent.
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { orbitStateDir } from '../../plugin/lib/autonomy.mjs';
import { evaluate, inputsHash } from './registry.mjs';

export const decisionsFile = (env = process.env) => join(orbitStateDir(env), 'gates', 'decisions.jsonl');

/** `gates.modes.<gate>` from the resolved project config; anything but `enforce` is `audit`. */
export const gateMode = (project, gateId) => (project?.gates?.modes?.[gateId] === 'enforce' ? 'enforce' : 'audit');

/**
 * { verdict, q, layer, rule, policy_version, canonical_order, abstained, mode, ledger_error }, and one ledger row. `truth`
 * is for a caller that already knows the outcome, such as a replay.
 */
export function decide(gateId, state, { project = null, env = process.env, now = new Date(), truth } = {}) {
  const decision = evaluate(gateId, state);
  const mode = gateMode(project, gateId);
  const { verdict, q, layer, rule, policy_version, abstained } = decision;
  const row = { at: now.toISOString(), gate: gateId, mode, layer, rule, verdict, q, abstained, policy_version, inputs_hash: inputsHash(state), ...(truth === undefined ? {} : { truth }) };
  let ledger_error = null;
  try {
    const file = decisionsFile(env);
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, `${JSON.stringify(row)}\n`);
  } catch (error) { ledger_error = error.message; }
  return { ...decision, mode, ledger_error };
}
