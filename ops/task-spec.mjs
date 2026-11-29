// task-spec.mjs: the typed spec block of a task (docs/TEMPLATES.md, "The typed spec block") and the capability
// catalogue it draws on (templates/capabilities.yaml). Lint (backlog_cli.mjs) asks specErrors whether the block is well
// formed and specVerdict for required missing blocks; readiness (readiness.mjs) asks specVerdict what it means for dispatch. Both judge an output's criteria and a
// capability through the same two functions, so they cannot disagree. Pure, past loading the catalogue.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { CONSEQUENCES } from '../lib/router/eligibility.mjs';
import { SPEC_COMPLEXITIES } from '../lib/router/characterization.mjs';
import { coversOf } from './kind-gaps.mjs';

export const CATALOGUE_FILE = fileURLToPath(new URL('../templates/capabilities.yaml', import.meta.url));
export const REF_KINDS = Object.freeze(['path', 'interface', 'fixture', 'doc']);
export const TIER_HINTS = Object.freeze(['cheap', 'standard', 'frontier']);
export const AUTONOMY_MODES = Object.freeze(['strict-execute', 'bounded-adapt', 'challenge-first']);
const PROVIDED_BY = ['machine', 'route'];
const FIELDS = ['inputs', 'outputs', 'effects', 'capabilities', 'consequence', 'complexity', 'autonomy', 'constraints', 'verified_at'];
// Missing blocks become lint errors only for tasks minted from this date; readiness has no date exemption.
export const SPEC_LINT_ROLLOUT = '2026-11-27';

/** The kinds whose open tasks require a block under backlog.requireSpec, and whose spec names what it writes. */
export const SPEC_KINDS = Object.freeze(['feature', 'bugfix', 'refactor', 'hook']);
/** A starter block's placeholder, which lint names until the planner replaces it. */
export const UNFILLED = 'unfilled';
/** What `backlog kind` writes for a spec kind under backlog.specBlock: starter, one line per entry. */
export const STARTER_LINES = Object.freeze(['spec:', '  effects:', '    writes: []', `  consequence: ${UNFILLED}`, `  complexity: ${UNFILLED}`]);
export const STARTER = Object.freeze({ effects: { writes: [] }, consequence: UNFILLED, complexity: UNFILLED });

const isMap = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';
const listOf = (v) => (Array.isArray(v) ? v : []);

/** The catalogue from its text: { capabilities, surfaces, routes }. Throws "capabilities.yaml: <what is wrong>". */
export function parseCatalogue(text) {
  const fail = (m) => { throw new Error(`capabilities.yaml: ${m}`); };
  const c = parseYaml(String(text));
  if (!isMap(c) || !isMap(c.capabilities) || !isMap(c.surfaces) || !Array.isArray(c.routes)) fail('{ capabilities, surfaces, routes }');
  for (const [id, row] of Object.entries(c.capabilities)) {
    if (!PROVIDED_BY.includes(row?.provided_by) || !nonEmpty(row?.text)) fail(`capabilities.${id}: { provided_by: ${PROVIDED_BY.join(' or ')}, text }`);
  }
  for (const [id, about] of Object.entries(c.surfaces)) if (!nonEmpty(about)) fail(`surfaces.${id}: what the surface is`);
  c.routes.forEach((r, i) => {
    if (!nonEmpty(r?.harness) || !nonEmpty(r?.model) || !Array.isArray(r?.efforts) || typeof r?.hooks !== 'boolean' || !nonEmpty(r?.metering) || typeof r?.resume !== 'boolean' || !Array.isArray(r?.tools)) {
      fail(`routes[${i}]: { harness, model, efforts, hooks, metering, resume, max_context, tools }`);
    }
    if (r.max_context !== null && !(Number.isInteger(r.max_context) && r.max_context > 0)) fail(`routes[${i}].max_context: a whole number of tokens, or null`);
    for (const tool of r.tools) if (c.capabilities[tool]?.provided_by !== 'route') fail(`routes[${i}].tools: ${tool} is not a capability with provided_by: route`);
  });
  return { capabilities: c.capabilities, surfaces: c.surfaces, routes: c.routes };
}

export const CATALOGUE = parseCatalogue(readFileSync(CATALOGUE_FILE, 'utf8'));

/** The criteria an output names that the task does not have: [{ index, ac }]. */
export function missingCriteria(spec, criteria) {
  const ids = new Set(listOf(criteria).map((a) => a?.id));
  return listOf(spec?.outputs).flatMap((o, index) => listOf(o?.ac).filter((ac) => !ids.has(ac)).map((ac) => ({ index, ac })));
}

/** The required capabilities the catalogue does not have. */
export function unknownCapabilities(spec, catalogue = CATALOGUE) {
  return listOf(spec?.capabilities?.required).filter((id) => typeof id !== 'string' || !Object.hasOwn(catalogue.capabilities, id));
}

const refErrors = (ref, at, err) => {
  if (!isMap(ref)) return err(`${at}: { kind, ref, ... }`);
  if (!REF_KINDS.includes(ref.kind)) err(`${at}.kind: one of ${REF_KINDS.join(', ')}`);
  if (!nonEmpty(ref.ref)) err(`${at}.ref: what it names, required`);
};

/**
 * What is wrong with a task's spec block, as lint words it: [] when it is absent or well formed. A closed task's block
 * is judged for form and criteria only: its capabilities and surfaces stay as they were when it closed, whatever the
 * catalogue has become. An output with no criteria yet is a draft: lint lets it pass and readiness refuses it.
 */
export function specErrors(fm, { catalogue = CATALOGUE, open = true } = {}) {
  const spec = fm.spec, out = [], err = (m) => out.push(m);
  if (spec == null) return out;
  if (!isMap(spec)) return [`spec: { ${FIELDS.join(', ')} }`];
  for (const key of Object.keys(spec)) if (!FIELDS.includes(key)) err(`spec.${key}: not a spec field (${FIELDS.join(', ')})`);

  if (spec.inputs !== undefined && !Array.isArray(spec.inputs)) err('spec.inputs: a list of { kind, ref, from? }');
  listOf(spec.inputs).forEach((input, i) => {
    refErrors(input, `spec.inputs[${i}]`, err);
    if (input?.from !== undefined && !listOf(fm.depends_on).includes(input.from)) err(`spec.inputs[${i}].from: ${input.from} is not in depends_on`);
  });

  if (spec.outputs !== undefined && !Array.isArray(spec.outputs)) err('spec.outputs: a list of { kind, ref, ac, contract? }');
  listOf(spec.outputs).forEach((output, i) => {
    refErrors(output, `spec.outputs[${i}]`, err);
    if (isMap(output) && !(Array.isArray(output.ac) && output.ac.every(nonEmpty))) err(`spec.outputs[${i}].ac: a list of criterion ids`);
    if (output?.contract !== undefined && !nonEmpty(output.contract)) err(`spec.outputs[${i}].contract: where the contract is written`);
  });
  for (const { index, ac } of missingCriteria(spec, fm.acceptance_criteria)) if (nonEmpty(ac)) err(`spec.outputs[${index}].ac: ${ac} is not a criterion of this task`);

  const { effects, capabilities } = spec;
  if (effects !== undefined && !isMap(effects)) err('spec.effects: { writes, changes }');
  if (isMap(effects)) {
    if (effects.writes !== undefined && !(Array.isArray(effects.writes) && effects.writes.every(nonEmpty))) err('spec.effects.writes: a list of paths or globs');
    if (effects.changes !== undefined && !Array.isArray(effects.changes)) err('spec.effects.changes: a list of surface ids');
  }
  if (capabilities !== undefined && !isMap(capabilities)) err('spec.capabilities: { required, tier_hint }');
  if (isMap(capabilities)) {
    if (capabilities.required !== undefined && !Array.isArray(capabilities.required)) err('spec.capabilities.required: a list of capability ids');
    if (capabilities.tier_hint !== undefined && !TIER_HINTS.includes(capabilities.tier_hint)) err(`spec.capabilities.tier_hint: one of ${TIER_HINTS.join(', ')}`);
  }
  const unfilled = (v) => (v === UNFILLED ? 'the starter is unfilled: ' : '');
  if (spec.consequence !== undefined && !CONSEQUENCES.includes(spec.consequence)) err(`spec.consequence: ${unfilled(spec.consequence)}one of ${CONSEQUENCES.join(', ')}`);
  if (spec.complexity !== undefined && !SPEC_COMPLEXITIES.includes(spec.complexity)) err(`spec.complexity: ${unfilled(spec.complexity)}one of ${SPEC_COMPLEXITIES.join(', ')}`);
  if (spec.autonomy !== undefined && !AUTONOMY_MODES.includes(spec.autonomy)) err(`spec.autonomy: one of ${AUTONOMY_MODES.join(', ')}`);
  if (spec.constraints !== undefined && !(Array.isArray(spec.constraints) && spec.constraints.every(nonEmpty))) err('spec.constraints: a list of non-empty strings');
  if (spec.verified_at !== undefined && !(typeof spec.verified_at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(spec.verified_at))) err('spec.verified_at: YYYY-MM-DD date');

  if (open) {
    for (const id of unknownCapabilities(spec, catalogue)) err(`spec.capabilities.required: ${id} is not in templates/capabilities.yaml`);
    for (const id of listOf(effects?.changes)) if (typeof id !== 'string' || !Object.hasOwn(catalogue.surfaces, id)) err(`spec.effects.changes: ${id} is not a surface in templates/capabilities.yaml`);
    if (SPEC_KINDS.includes(fm.kind) && !listOf(effects?.writes).length) err(`spec.effects.writes: required for kind ${fm.kind}, what the task writes`);
  }
  return out;
}

/**
 * What a task's spec means for dispatch: { reasons, warnings }, each row { code, criterion?, detail }. A reason holds
 * the task back; a warning does not. A string spec is a custom backlog's free text, and this does not judge it.
 */
export function specVerdict(row, { catalogue = CATALOGUE, requireSpec = false } = {}) {
  const reasons = [], warnings = [], spec = row?.spec;
  if (spec == null) {
    if (SPEC_KINDS.includes(row?.kind) && !['DONE', 'WONTFIX'].includes(row?.status)) {
      (requireSpec ? reasons : warnings).push({ code: 'spec_missing', detail: `a ${row.kind} task has no spec block; ${requireSpec ? 'required by backlog.requireSpec' : 'optional while backlog.requireSpec is false'} (docs/TEMPLATES.md)` });
    }
    return { reasons, warnings };
  }
  if (!isMap(spec)) return { reasons, warnings };
  const add = (code, detail, criterion) => reasons.push({ code, ...(criterion == null ? {} : { criterion }), detail });
  const criteria = listOf(row.acceptance_criteria);
  listOf(spec.outputs).forEach((o, i) => { if (!listOf(o?.ac).length) add('output_unmapped', `output ${o?.ref ?? i} names no criterion`); });
  for (const { index, ac } of missingCriteria(spec, criteria)) add('output_unmapped', `output ${spec.outputs[index]?.ref ?? index} names ${ac}, which this task does not have`);
  const mapped = new Set(listOf(spec.outputs).flatMap((o) => listOf(o?.ac)));
  for (const [index, a] of criteria.entries()) {
    if (!mapped.has(a?.id) && !coversOf(a).includes('suite-green')) add('output_unmapped', 'no output names this criterion, and it does not cover suite-green', a?.id ?? index);
  }
  for (const id of unknownCapabilities(spec, catalogue)) add('capability_unknown', `${id} is not in templates/capabilities.yaml`);
  return { reasons, warnings };
}
