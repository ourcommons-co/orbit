// G2 is additive: never reinterpret or modify sealed G1/F1 attempts.
import { canonical, sha256 } from './extract.mjs';
import { headingCoverage, HEADING_RULE } from './heading-coverage.mjs';

export const G2_RULE = Object.freeze({ version: 'canonical-heading-coverage/G2', predecessor: HEADING_RULE,
  dangling: 'target file or ID absent from original; archive listing and member IDs required',
  present_unmatched: 'retained', sampling: 'present content only' });

export function headingCoverageG2(input, original) {
  if (!original || !/^[a-f0-9]{64}$/.test(original.original_sha256) ||
      !['epub', 'pdf', 'markdown'].includes(original.format) || !Array.isArray(original.files) ||
      original.listing_sha256 !== sha256(canonical(original.files))) throw new Error('invalid original listing evidence');
  const files = new Map();
  for (const f of original.files) {
    if (!f.location || files.has(f.location) || !Array.isArray(f.ids) || new Set(f.ids).size !== f.ids.length ||
        !/^[a-f0-9]{64}$/.test(f.sha256)) throw new Error('invalid original member evidence');
    files.set(f.location, f);
  }
  if (original.format === 'epub' && (!Array.isArray(original.manifest) || !Array.isArray(original.spine)))
    throw new Error('missing package evidence');
  const dangling = [], retained = [], ordinals = [];
  input.references.forEach((ref, ordinal) => {
    if (typeof ref.location !== 'string') throw new Error('missing original target');
    const file = files.get(ref.location);
    const reason = !file ? 'original-file-absent' : ref.fragment && !file.ids.includes(ref.fragment) ? 'original-id-absent' : null;
    if (reason) dangling.push({ ordinal, title: ref.title, location: ref.location, fragment: ref.fragment ?? null, reason,
      original_sha256: original.original_sha256, listing_sha256: original.listing_sha256,
      member_sha256: file?.sha256 ?? null, member_ids: file?.ids ?? null });
    else { retained.push(ref); ordinals.push(ordinal); }
  });
  const report = headingCoverage({ ...input, references: retained });
  for (const field of ['exclusions', 'mappings', 'unmatched'])
    report[field] = report[field].map(row => ({ ...row, ordinal: ordinals[row.ordinal] }));
  return { ...report, version: G2_RULE.version, rule_sha256: sha256(canonical(G2_RULE)),
    inventory_sha256: sha256(canonical(input)), original_reference_count: input.references.length,
    dangling, source_completeness: dangling.length ? 'original has absent navigation targets; sample present content only' : 'no absent navigation targets' };
}
