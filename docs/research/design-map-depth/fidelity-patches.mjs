// F1 restores original characters; it is not an editorial repair permission.
import { canonical, readPrivate, sha256 } from './extract.mjs';

export const FIDELITY_RULE = Object.freeze({
  version: 'canonical-fidelity/F1', types: ['code', 'table', 'list'],
  methods: ['second-extractor', 'epub-xhtml', 'rendered-page'],
  changes: 'insert characters or replace block whitespace only',
  evidence: 'original-bound complete block; rendering requires described agent review',
  coverage: 'restored characters earn no credit against the frozen extraction denominator',
});
const nonspace = text => text.replace(/\s/gu, '');

// Offsets are code points in the unmodified block, not UTF-16 code units.
export function applyFidelityEdits(before, edits) {
  if (typeof before !== 'string' || !Array.isArray(edits) || !edits.length) throw new Error('missing fidelity edits');
  const chars = [...before]; let cursor = 0, result = '';
  for (const edit of edits) {
    if (!Number.isSafeInteger(edit.offset) || edit.offset < cursor || edit.offset > chars.length ||
        typeof edit.remove !== 'string' || typeof edit.insert !== 'string' ||
        (!edit.remove && !edit.insert) || nonspace(edit.remove) ||
        (edit.remove && nonspace(edit.insert))) throw new Error('rewording or invalid fidelity edit');
    const end = edit.offset + [...edit.remove].length;
    if (chars.slice(edit.offset, end).join('') !== edit.remove) throw new Error('fidelity edit location mismatch');
    result += chars.slice(cursor, edit.offset).join('') + edit.insert; cursor = end;
  }
  return result + chars.slice(cursor).join('');
}

export function verifyFidelityContent(before, after, patch, evidence) {
  if (!FIDELITY_RULE.types.includes(patch.type) || !patch.source || !patch.section || !patch.block ||
      patch.before_sha256 !== sha256(before) || patch.after_sha256 !== sha256(after)) throw new Error('invalid fidelity patch identity');
  if (applyFidelityEdits(before, patch.characters) !== after) throw new Error('unrecorded fidelity changes');
  if (!evidence || !FIDELITY_RULE.methods.includes(evidence.method) || typeof evidence.text !== 'string' ||
      !evidence.locator || nonspace(evidence.text) !== nonspace(after)) throw new Error('restore lacks original evidence');
  if (evidence.text !== after) throw new Error('whitespace repair lacks exact evidence');
  if (evidence.method === 'rendered-page' && (!evidence.review?.actor || !evidence.review?.description ||
      evidence.review.status !== 'agent-evidence-not-supervisor-signoff')) throw new Error('rendered restore lacks described review');
  return { verdict: 'evidenced-fidelity-patch', before_sha256: sha256(before), after_sha256: sha256(after),
    inserted_non_whitespace: [...nonspace(after)].length - [...nonspace(before)].length,
    evidence_method: evidence.method, visual_transcription_mechanically_proven: false };
}

export function verifyFidelityPatch(root, patch, source) {
  if (patch.source !== source.source_id || patch.original_sha256 !== source.original_sha256 ||
      sha256(readPrivate(root, source.original_path)) !== source.original_sha256) throw new Error('fidelity original drift');
  const before = readPrivate(root, patch.before_path).toString();
  if (patch.extraction_path !== source.layout_path || !Number.isSafeInteger(patch.start) || !Number.isSafeInteger(patch.end) ||
      patch.start < 0 || patch.end < patch.start ||
      [...readPrivate(root, patch.extraction_path).toString()].slice(patch.start, patch.end).join('') !== before)
    throw new Error('fidelity extraction span mismatch');
  const evidence = JSON.parse(readPrivate(root, patch.evidence_path));
  if (sha256(canonical(evidence)) !== patch.evidence_sha256 || evidence.original_sha256 !== source.original_sha256)
    throw new Error('fidelity evidence drift');
  const bytes = readPrivate(root, evidence.path);
  if (sha256(bytes) !== evidence.sha256) throw new Error('fidelity evidence bytes drift');
  if (evidence.method !== 'rendered-page') {
    if (!Number.isSafeInteger(evidence.start) || !Number.isSafeInteger(evidence.end) || evidence.start < 0 ||
        evidence.end < evidence.start || evidence.end > [...bytes.toString()].length ||
        [...bytes.toString()].slice(evidence.start, evidence.end).join('') !== evidence.text)
      throw new Error('fidelity evidence span mismatch');
    if (evidence.method === 'second-extractor' && (!evidence.extractor || evidence.extractor === evidence.primary_extractor))
      throw new Error('independent extractor required');
  }
  return verifyFidelityContent(before, readPrivate(root, patch.after_path).toString(), patch, evidence);
}
