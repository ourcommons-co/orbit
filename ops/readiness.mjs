// Readiness is computed separately from permissive draft lint and from hand-out ownership/dependencies.
import { TEMPLATES } from './templates.mjs';
import { kindGaps } from './kind-gaps.mjs';
import { specVerdict } from './task-spec.mjs';

/** Shared with lint: omission defaults to zero; a declared exit must be an integer in range. */
export function hasValidExpectedExit(check) {
  return !Object.hasOwn(check, 'expected_exit')
    || (Number.isInteger(check.expected_exit) && check.expected_exit >= 0 && check.expected_exit <= 255);
}

/** A pure verdict over a list --json row. Unknown adapter criteria are a warning, never a refusal. `warnings` never holds a task back. */
export function readiness(row, { templates = TEMPLATES, requireSpec = false } = {}) {
  const reasons = [];
  const add = (code, detail, criterion) => reasons.push({ code, ...(criterion == null ? {} : { criterion }), detail });
  if (!row || !Object.hasOwn(row, 'acceptance_criteria')) {
    add('readiness_unknown', 'the row supplies no acceptance_criteria');
    return { ready: false, unknown: true, reasons, warnings: [] };
  }
  const criteria = Array.isArray(row.acceptance_criteria) ? row.acceptance_criteria : [];
  if (!criteria.length) add('no_criteria', 'no acceptance criteria recorded');
  else {
    const gaps = kindGaps(row, row.kind, templates);
    if (gaps.kindMissing) add('kind_missing', 'criteria have no kind template');
    else if (!Object.hasOwn(templates, row.kind)) add('kind_unknown', `no template for kind ${row.kind}`);
    for (const tag of gaps.uncovered) add('uncovered', `required tag ${tag} has no criterion with a non-blank check`);
  }
  // Only verbatim template defaults with placeholders: shell redirections and quoted brackets are valid.
  const defaults = new Set(Object.values(templates).flatMap(t => t.required.map(r => r.check_hint)).filter(h => /<[^>]+>/.test(h)));
  for (const [index, a] of criteria.entries()) {
    if (a?.check && defaults.has(a.check.command)) add('template_default', 'replace the kind template default with the actual check', a.id ?? index);
  }
  for (const [index, a] of criteria.entries()) {
    if (a?.check && (typeof a.check.command !== 'string' || !a.check.command.trim())) add('check_blank', 'check command is blank', a.id ?? index);
  }
  for (const [index, a] of criteria.entries()) {
    if (a?.check && !hasValidExpectedExit(a.check)) {
      add('exit_invalid', 'expected_exit must be an integer from 0 to 255', a.id ?? index);
    }
  }
  const spec = specVerdict(row, { requireSpec });
  reasons.push(...spec.reasons);
  return { ready: reasons.length === 0, unknown: false, reasons, warnings: spec.warnings };
}

/**
 * BACKLOG's Ready lens tag (ops/backlog_view.mjs): "draft (<codes>)", each reason code once in the verdict's order,
 * for a row free to hand out whose criteria are not ready; '' for a ready row or one the verdict cannot judge.
 */
export function draftTag(row, options) {
  const verdict = readiness(row, options);
  return verdict.ready || verdict.unknown ? '' : `draft (${[...new Set(verdict.reasons.map(r => r.code))].join(', ')})`;
}
