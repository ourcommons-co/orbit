// Read-only loading of the prerequisite's allowlisted corpus manifest (tests/fixtures/jev/manifest.json shape).
// Only the snapshots the manifest names are read; each must be a regular file under <dir>/corpus/ whose
// SHA-256 matches. A failure is recorded per document, never skipped silently.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');

const SNAPSHOT = /^corpus\/[a-z0-9-]+\.txt$/;
const SOURCE_PATH = /^[a-zA-Z0-9_./-]+$/;
const safeSourcePath = (p) => typeof p === 'string' && SOURCE_PATH.test(p) && !p.startsWith('/') && !p.split('/').some((s) => !s || s === '.' || s === '..');

/** An open or archived task record, read from its frozen source path; null for documentation. */
const taskState = (d) => (d.kind !== 'task' ? null : d.source?.path?.startsWith('backlog/archive/') ? 'archived' : 'open');

export class CorpusError extends Error {}

/** Parse and check the manifest's shape. Throws CorpusError when the manifest itself is unusable. */
export function readManifest(dir) {
  let raw;
  try { raw = readFileSync(join(dir, 'manifest.json'), 'utf8'); } catch (e) { throw new CorpusError(`cannot read corpus manifest: ${e.code ?? e.message}`); }
  let manifest;
  try { manifest = JSON.parse(raw); } catch { throw new CorpusError('corpus manifest is not JSON'); }
  if (manifest?.version !== 1 || !Array.isArray(manifest.documents) || !Array.isArray(manifest.sections)) throw new CorpusError('unsupported corpus manifest');
  return { manifest, manifestSha256: sha256(raw) };
}

/**
 * Load every allowlisted section. Returns { manifest, manifestSha256, sections, errors, complete }.
 * sections: [{ id, document_id, task_id, kind, path, snapshot, start_line, end_line, sha256, text }] with
 * original one-based inclusive line numbers. errors: [{ document_id, snapshot, error }].
 */
export function loadCorpus(dir) {
  const { manifest, manifestSha256 } = readManifest(dir);
  const texts = new Map();
  const errors = [];
  for (const d of manifest.documents) {
    const fail = (error) => errors.push({ document_id: String(d?.id), snapshot: typeof d?.snapshot === 'string' ? d.snapshot : null, error });
    if (typeof d?.snapshot !== 'string' || !SNAPSHOT.test(d.snapshot)) { fail('unsafe snapshot path'); continue; }
    if (d.source !== null && !safeSourcePath(d.source?.path)) { fail('unsafe source path'); continue; }
    const file = join(dir, d.snapshot);
    let text;
    try {
      if (lstatSync(join(dir, 'corpus')).isSymbolicLink()) { fail('corpus directory is a symbolic link'); continue; }
      if (!lstatSync(file).isFile()) { fail('not a regular file'); continue; }
      text = readFileSync(file, 'utf8');
    } catch (e) { fail(`unreadable: ${e.code ?? e.message}`); continue; }
    if (sha256(text) !== d.sha256) { fail('changed source hash'); continue; }
    texts.set(d.id, text);
  }
  const sections = [];
  for (const s of manifest.sections) {
    const d = manifest.documents.find((x) => x.id === s.document_id);
    if (!d) { errors.push({ document_id: String(s.document_id), snapshot: null, error: `section ${s.id} names no document` }); continue; }
    if (!texts.has(d.id)) continue; // its document's failure is already recorded
    const first = d.source?.start_line ?? 1;
    const text = texts.get(d.id).split('\n').slice(s.start_line - first, s.end_line - first + 1).join('\n') + '\n';
    if (sha256(text) !== s.sha256) { errors.push({ document_id: d.id, snapshot: d.snapshot, error: `changed section hash: ${s.id}` }); continue; }
    sections.push({
      id: s.id, document_id: d.id, task_id: d.task_id ?? null, kind: d.kind, path: d.source?.path ?? null, task_state: taskState(d),
      snapshot: d.snapshot, start_line: s.start_line, end_line: s.end_line, sha256: s.sha256, text,
    });
  }
  return { manifest, manifestSha256, sections, errors, complete: errors.length === 0 };
}

/** Sections a query may retrieve: never the manifest's excluded tasks or the query's own originating task. */
export function eligibleSections(corpus, excludeTaskIds = []) {
  const excluded = new Set([...(corpus.manifest.excluded_task_ids ?? []), ...excludeTaskIds]);
  return corpus.sections.filter((s) => !s.task_id || !excluded.has(s.task_id));
}

/** The evaluator-only gold file, accepted only when its hash matches the manifest's frozen retrieval_sha256. */
export function loadGold(dir, manifest) {
  let raw;
  try { raw = readFileSync(join(dir, 'retrieval.json'), 'utf8'); } catch (e) { throw new CorpusError(`cannot read gold cases: ${e.code ?? e.message}`); }
  if (sha256(raw) !== manifest.retrieval_sha256) throw new CorpusError('changed retrieval hash');
  return { gold: JSON.parse(raw), goldSha256: sha256(raw) };
}
