// capabilities.mjs: what Morse may rely on a session for, from the harness registry's MORSE_CAPABILITIES
// (chain/harnesses.mjs) and the probes recorded on this machine (docs/MORSE.md, "Harness capabilities"). A 'qualified'
// capability holds on every version; a 'documented' one holds only for a client version a probe recorded, since a
// provider's documentation is not proof of what the installed client does. Anything else is an explicit unsupported
// result with the operator's route as its fallback. A documented capability with a probe (`orbit morse probe`,
// lib/morse/probe.mjs) names it, so an unprobed row says what to run. Spec: tests/morse-capabilities.test.mjs.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { MORSE_CAPABILITIES } from '../../chain/harnesses.mjs';
import { writeAtomic } from '../../plugin/lib/state.mjs';

export const CAPABILITIES = Object.freeze(['discover', 'notice', 'wake', 'capture', 'answer', 'continue', 'pause', 'keep-ownership', 'evidence']);
export const FALLBACK = 'the question stays in FOR YOU for the operator to answer in the session';

/**
 * The documented capabilities a probe qualifies from what a scratch session does, per harness, and the launch modes it
 * runs them in, the first being the default (lib/morse/probe.mjs).
 */
export const PROBED = Object.freeze({
  claude: Object.freeze({ modes: Object.freeze(['interactive', 'headless']), capabilities: Object.freeze(['answer', 'wake', 'pause']) }),
  codex: Object.freeze({ modes: Object.freeze(['app-server']), capabilities: Object.freeze(['capture', 'answer', 'pause', 'notice', 'wake']) }),
});

/** The mode `orbit morse probe <harness>` runs without --mode, or null for a harness no probe drives. */
export const defaultProbeMode = (harness) => PROBED[harness]?.modes[0] ?? null;

/** The command that probes one documented capability, or null when none does (`orbit morse qualify` records it by hand). */
export function probeCommand(harness, mode, name) {
  const probed = PROBED[harness];
  if (MORSE_CAPABILITIES[harness]?.[mode]?.[name]?.status !== 'documented' || !probed?.modes.includes(mode) || !probed.capabilities.includes(name)) return null;
  return `orbit morse probe ${harness} ${name}${mode === defaultProbeMode(harness) ? '' : ` --mode ${mode}`}`;
}

export const qualificationsFile = (home = homedir()) => join(home, '.config', 'orbit', 'morse-qualifications.json');

/** The probes recorded on this machine: [{ harness, mode, capability, version, at, evidence, source }]. Unreadable reads as none. */
export function readQualifications(home = homedir()) {
  try {
    const rows = JSON.parse(readFileSync(qualificationsFile(home), 'utf8')).probes;
    return Array.isArray(rows) ? rows.filter((r) => r && typeof r.version === 'string' && CAPABILITIES.includes(r.capability)) : [];
  } catch { return []; }
}

/**
 * Record one probe's result for a documented capability. Only a probe that passed is recorded; `evidence` is what it
 * observed on the wire. `source` is 'probe' when `orbit morse probe` observed it, 'operator' when it was typed
 * (`orbit morse qualify`). Returns the row.
 */
export function recordQualification({ harness, mode, capability, version, evidence, source = 'operator', home = homedir(), now = new Date() }) {
  const row = MORSE_CAPABILITIES[harness]?.[mode]?.[capability];
  if (!row) throw new Error(`${harness} ${mode} has no ${capability} capability to qualify`);
  if (row.status !== 'documented') throw new Error(`${harness} ${mode} ${capability} is ${row.status}: only a documented capability takes a probe`);
  if (!version || !evidence) throw new Error('a probe records the client version and what it observed');
  const probe = { harness, mode, capability, version, at: now.toISOString(), evidence, source };
  const probes = readQualifications(home).filter((p) => !(p.harness === harness && p.mode === mode && p.capability === capability && p.version === version));
  writeAtomic(qualificationsFile(home), `${JSON.stringify({ probes: [...probes, probe] }, null, 2)}\n`);
  return probe;
}

/**
 * One capability's standing for a session: { capability, supported, status, evidence, fallback, probe }. status is
 * 'qualified', 'probed' (documented, with a probe for this version), 'unprobed' (documented, no probe for this version:
 * a probe for another version does not count) or 'unsupported'. `probe` is the command that qualifies it, or null.
 */
export function capability(harness, mode, name, { version = null, probes = [] } = {}) {
  const row = MORSE_CAPABILITIES[harness]?.[mode]?.[name];
  if (!row) return { capability: name, supported: false, status: 'unsupported', evidence: null, fallback: FALLBACK, probe: null };
  if (row.status === 'qualified') return { capability: name, supported: true, status: 'qualified', evidence: row.evidence, fallback: null, probe: null };
  const command = probeCommand(harness, mode, name);
  const found = version && probes.find((p) => p.harness === harness && p.mode === mode && p.capability === name && p.version === version);
  return found ? { capability: name, supported: true, status: 'probed', evidence: found.evidence, fallback: null, probe: command }
    : { capability: name, supported: false, status: 'unprobed', evidence: row.evidence, probe: command,
      fallback: `${FALLBACK}; qualify it for ${harness} ${version ?? '(version unknown)'} with ${command ? `\`${command}\`` : 'a probe (`orbit morse qualify`)'}` };
}

/** The capability names a session may rely on: the list a SessionRef carries. */
export const supported = (harness, mode, options = {}) => CAPABILITIES.filter((c) => capability(harness, mode, c, options).supported);

/** Every capability's standing for one harness and mode, for `orbit morse capabilities`. */
export const report = (harness, mode, options = {}) => CAPABILITIES.map((c) => capability(harness, mode, c, options));

/** The launch modes the registry describes for a harness. */
export const modesOf = (harness) => Object.keys(MORSE_CAPABILITIES[harness] ?? {});
