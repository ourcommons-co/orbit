import { TEMPLATES } from './templates.mjs';

export const coversOf = (a) => (a?.covers == null ? [] : [a.covers].flat().map(String));
export const checked = (a) => typeof a?.check?.command === 'string' && a.check.command.trim() !== '';

/**
 * Where a task's front matter falls short of its kind template, as lint judges an open task: { kindMissing (it has
 * criteria and no kind), uncovered (required tags no criterion with a check covers), foreign ([{ index, tag }]: a
 * covers the kind lacks) }. A kind with no template is lint's own error, and gives no gaps here.
 */
export function kindGaps(fm, kind = fm?.kind ?? null, templates = TEMPLATES) {
  const acs = Array.isArray(fm?.acceptance_criteria) ? fm.acceptance_criteria : [];
  const none = { kindMissing: false, uncovered: [], foreign: [] };
  if (kind == null) return { ...none, kindMissing: acs.length > 0 };
  if (!Object.hasOwn(templates, kind) || !acs.length) return none;
  const tags = templates[kind].required.map((r) => r.tag);
  return {
    kindMissing: false,
    uncovered: tags.filter((tag) => !acs.some((a) => coversOf(a).includes(tag) && checked(a))),
    foreign: acs.flatMap((a, index) => coversOf(a).filter((c) => !tags.includes(c)).map((tag) => ({ index, tag }))),
  };
}

