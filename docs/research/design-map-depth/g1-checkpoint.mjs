// A stop during input inspection is not a completed heading or canonical gate run.
import { lstatSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { canonical, readPrivate, safePath, sha256 } from './extract.mjs';
import { json, verifySeal } from './library.mjs';
import { HEADING_RULE, blockIntegrity } from './heading-coverage.mjs';
import { verifyPreflight } from './outline-preflight.mjs';

export const headingImplementation = () => sha256(readFileSync(new URL('./heading-coverage.mjs', import.meta.url)));
export function g1Public(root) {
  const manifest = json(root, 'input-manifest.json'), failure = json(root, 'g1/block-failure.json');
  return { schema_version: 2, artifact: 'canonical-g1-stop', version: HEADING_RULE.version,
    rule_sha256: sha256(canonical(HEADING_RULE)), freeze_sha256: sha256(readPrivate(root, 'g1/freeze.json')),
    predecessor_sha256: sha256(readPrivate(root, 'preflight-result-freeze.json')),
    verdict: 'stopped-faithfulness-preflight', heading_evaluation: 'not-run',
    rates: manifest.sources.map(s => ({ source_id_hash: sha256(s.source_id), role: s.role,
      heading: 'not-run', character: 'not-run', block: s.source_id === failure.source_id ? 'failed-diagnostic' : 'not-run',
      size: 'not-run', packet: 'not-built' })),
    failure_count: 1, section_index: 'not-built', probe_index: 'not-built' };
}

export function verifyG1Public(record) {
  const exact = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) && canonical(Object.keys(o).sort()) === canonical(keys.sort());
  const hash = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
  if (!exact(record, ['schema_version', 'artifact', 'version', 'rule_sha256', 'freeze_sha256', 'predecessor_sha256', 'verdict',
    'heading_evaluation', 'rates', 'failure_count', 'section_index', 'probe_index']) ||
    record.schema_version !== 2 || record.artifact !== 'canonical-g1-stop' || record.version !== HEADING_RULE.version ||
    record.rule_sha256 !== sha256(canonical(HEADING_RULE)) || !hash(record.freeze_sha256) || !hash(record.predecessor_sha256) ||
    record.verdict !== 'stopped-faithfulness-preflight' || record.heading_evaluation !== 'not-run' ||
    record.failure_count !== 1 || record.section_index !== 'not-built' || record.probe_index !== 'not-built' ||
    !Array.isArray(record.rates)) throw new Error('invalid G1 stop export');
  const seen = new Set();
  for (const r of record.rates) {
    if (!exact(r, ['source_id_hash', 'role', 'heading', 'character', 'block', 'size', 'packet']) || !hash(r.source_id_hash) ||
      seen.has(r.source_id_hash) || !['study', 'probe', 'reserve'].includes(r.role) ||
      r.heading !== 'not-run' || r.character !== 'not-run' || r.size !== 'not-run' || r.packet !== 'not-built' ||
      !['failed-diagnostic', 'not-run'].includes(r.block)) throw new Error('invalid G1 source row');
    seen.add(r.source_id_hash);
  }
  if (record.rates.filter(r => r.role === 'study').length !== 10 || record.rates.filter(r => r.role === 'probe').length !== 3 ||
      record.rates.filter(r => r.role === 'reserve').length !== 1 || record.rates.filter(r => r.block === 'failed-diagnostic').length !== 1 ||
      !record.rates.some(r => r.role === 'study' && r.block === 'failed-diagnostic')) throw new Error('G1 stop arithmetic');
  return { verdict: 'public-verified', private_evidence: 'not checked', completion: 'not established' };
}

export function verifyG1Checkpoint(root, { checkpoint = false, feasibility = false, record = null } = {}) {
  verifyPreflight(root, { checkpoint: true }); // No rewriting or reinterpretation of attempt 1.
  const freeze = json(root, 'g1/freeze.json'); verifySeal(root, freeze.seal);
  for (const path of ['g1/freeze.json', ...freeze.seal.files.map(row => row[0])]) {
    const file = safePath(root, path);
    if ((lstatSync(file).mode & 0o777) !== 0o600) throw new Error('private G1 file mode');
    for (let dir = dirname(file); dir.startsWith(resolve(root)); dir = dirname(dir)) {
      if ((lstatSync(dir).mode & 0o777) !== 0o700) throw new Error('private G1 directory mode');
    }
  }
  if (freeze.predecessor_sha256 !== sha256(readPrivate(root, 'preflight-result-freeze.json')) ||
      freeze.rule_sha256 !== sha256(canonical(HEADING_RULE)) || freeze.implementation_sha256 !== headingImplementation() ||
      canonical(json(root, 'g1/rule.json')) !== canonical(HEADING_RULE)) throw new Error('G1 freeze drift');
  const failure = json(root, 'g1/block-failure.json');
  const source = json(root, 'input-manifest.json').sources.find(s => s.source_id === failure.source_id);
  if (!source || source.role !== 'study' || failure.original_sha256 !== source.original_sha256 ||
      failure.review.actor !== 'process:codex' || failure.review.status !== 'diagnostic-not-supervisor-signoff' ||
      failure.review.raster_sha256 !== sha256(readPrivate(root, failure.review.raster_path))) throw new Error('invalid original review');
  const inventory = json(root, source.inventory_path), page = inventory.locations[failure.location]?.[0];
  if (!page || sha256(page) !== failure.extracted_page_sha256) throw new Error('failure location drift');
  const extracted = [...page].slice(failure.start, failure.end).join('');
  if (extracted !== failure.extracted_payload || !failure.original_payload.endsWith('}') || extracted.includes('}')) throw new Error('closing-boundary evidence drift');
  const input = { id: 'diagnostic-block', type: 'code', complete: true, payload: failure.original_payload };
  const result = blockIntegrity([input], [{ ...input, payload: extracted }]);
  if (result.passed || canonical(result) !== canonical(failure.result)) throw new Error('block diagnostic replay mismatch');
  const exported = g1Public(root); verifyG1Public(exported);
  if (record && canonical(record) !== canonical(exported)) throw new Error('G1 public/private mismatch');
  if (!checkpoint || feasibility) throw new Error('study source failed block fidelity; G1 and canonical gates not completed');
  return { verdict: 'checkpoint-verified-not-complete', failure_count: 1, heading_evaluation: 'not-run',
    original_review: 'agent-visual-diagnostic', supervisor_review: 'pending' };
}
