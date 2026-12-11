// guard-log.mjs: every refusal by the rule-bypass guard, yolo or not (EN-MXIY5Y53Q87C), one JSON line per refusal in
// <state>/guard/<repository>.jsonl. Each row names the rule by a stable id, the rule set's version and Orbit's own, so a
// count of how often a rule fires (the still-load-bearing register, RS-MXIY5ZEG4S56) and the text in force when it fired
// can be read back. Writing never throws: a hook must not fail on its log.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { orbitStateDir } from './autonomy.mjs';
import { orbitBuild } from './orbit-build.mjs';

const RULES = resolve(dirname(fileURLToPath(import.meta.url)), 'rule-guard.mjs');
const safe = (name) => String(name || 'unnamed').replace(/[^A-Za-z0-9_-]/g, '_');
const sha12 = (text) => createHash('sha256').update(text).digest('hex').slice(0, 12);

/**
 * The rule a refusal comes from: its reason with every instance-specific part (backticked spans, quoted text, paths,
 * numbers, branch and variable names) replaced, hashed. Two refusals by the same rule share an id whatever they named.
 */
export function ruleTemplate(reason) {
  return String(reason ?? '')
    .replace(/`[^`]*`/g, '`_`')
    .replace(/"[^"]*"|'[^']*'/g, '"_"')
    .replace(/(?:~|\.{0,2})?\/[^\s,;:)]+/g, '/_')
    .replace(/\b[A-Z][A-Z0-9_]{2,}(?:=\S*)?/g, 'VAR')
    .replace(/\b\d+(?:\.\d+)*\b/g, 'N')
    .replace(/#N\b/g, '#N')
    .replace(/\s+/g, ' ')
    .trim();
}
export const ruleId = (reason) => `rg-${sha12(ruleTemplate(reason))}`;

let rulesVersion;
/** The rule set's version: the first 12 hex of rule-guard.mjs's sha256. */
export function rulesVersionOf(file = RULES) {
  if (file === RULES && rulesVersion !== undefined) return rulesVersion;
  let v = null;
  try { v = sha12(readFileSync(file)); } catch { /* unknown */ }
  if (file === RULES) rulesVersion = v;
  return v;
}

export function guardLogFile(name, env = process.env, home = env.HOME || homedir()) {
  return join(orbitStateDir(env, home), 'guard', `${safe(name)}.jsonl`);
}

/** Append one refusal. `fields`: session, tool, reason, command, yolo. */
export function logRefusal(name, fields = {}, { env = process.env, home = env.HOME || homedir(), now = new Date(), build = orbitBuild } = {}) {
  try {
    const f = guardLogFile(name, env, home);
    mkdirSync(dirname(f), { recursive: true });
    const orbit = build();
    const row = { at: now.toISOString(), event: 'refused', rule: ruleId(fields.reason), rules_version: rulesVersionOf(),
      orbit: { version: orbit.version ?? null, sha: orbit.sha ?? null }, ...fields };
    appendFileSync(f, `${JSON.stringify(row)}\n`);
  } catch { /* the log is best effort */ }
}

export function readRefusals(name, { env = process.env, home = env.HOME || homedir() } = {}) {
  const f = guardLogFile(name, env, home);
  if (!existsSync(f)) return [];
  return readFileSync(f, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
}
