// F1 continuation: a replayable source failure, never a fabricated corpus pass.
import { lstatSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, safePath, sha256 } from './extract.mjs';
import { json, rows, sealFiles, verifySeal, writeJSON } from './library.mjs';
import { headingCoverage, HEADING_RULE } from './heading-coverage.mjs';
import { FIDELITY_RULE, verifyFidelityPatch } from './fidelity-patches.mjs';
import { verifyG1Checkpoint } from './g1-checkpoint.mjs';

export const f1Implementation = () => sha256(canonical(['fidelity-patches.mjs', 'f1-checkpoint.mjs', 'epub-headings.py'].map(name =>
  [name, sha256(readFileSync(new URL(name, import.meta.url)))])));
export function nativeHeadings(root, source) {
  if (source.format !== 'epub') throw new Error('native EPUB required');
  return JSON.parse(execFileSync('python3', ['-I', '-B', fileURLToPath(new URL('./epub-headings.py', import.meta.url)),
    safePath(root, source.original_path)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000 }));
}

export function recordF1Checkpoint(root, sourceId) {
  verifyG1Checkpoint(root, { checkpoint: true });
  const manifest = json(root, 'input-manifest.json'), source = manifest.sources.find(s => s.source_id === sourceId);
  const substitution = json(root, 'preflight-results.json').substitution;
  if (!source || source.role !== 'study' || sourceId === substitution.replaced || substitution.attempts !== 1)
    throw new Error('remaining study source and spent reserve required');
  const patches = rows(root, 'repairs/fidelity-patches.jsonl');
  const patchResults = patches.map(p => verifyFidelityPatch(root, p, manifest.sources.find(s => s.source_id === p.source)));
  const input = nativeHeadings(root, source);
  writeJSON(root, 'f1/heading-input.json', input);
  writeJSON(root, 'f1/definition.json', { heading: HEADING_RULE, fidelity: FIDELITY_RULE, source_id: sourceId,
    selection: 'inspect unresolved native navigation before more PDF work; original rule and references unchanged',
    prior_diagnostic: 'native inventory evaluated once during read-only investigation before continuation sealing' });
  const files = ['f1/definition.json', 'f1/heading-input.json', 'repairs/fidelity-patches.jsonl',
    ...patches.flatMap(p => [p.before_path, p.after_path, p.evidence_path, json(root, p.evidence_path).path])];
  writeJSON(root, 'f1/input-freeze.json', { predecessor_sha256: sha256(readPrivate(root, 'g1/freeze.json')),
    implementation_sha256: f1Implementation(), seal: sealFiles(root, [...new Set(files)]) });
  const report = headingCoverage(input);
  // This stop mode only records an evidenced missing-original failure. Other
  // failures need their own audit, never an automatic source-disposition claim.
  if (report.passed || report.unmatched.some(r => !input.missing_archive_targets.includes(input.references[r.ordinal].location)))
    throw new Error('not a missing-native-target stop');
  writeJSON(root, 'f1/result.json', { source_id: sourceId, heading: report, patches: patchResults,
    verdict: 'stopped-heading-failure', other_gates: 'not-run',
    failure: 'native targets absent from original; no evidenced F1 restoration; reserve spent' });
  writeJSON(root, 'f1/repair-queue.json', { flags: report.unmatched.map(r => ({ ordinal: r.ordinal,
    reason: 'unmatched-toc-heading', disposition: 'original-target-absent-not-structure-repair' })),
    proposal_ceiling: 2 * report.unmatched.length, proposals: 0, retries: 0, provider_calls: 0,
    reported_usd: null, status: 'stopped-before-repair-calls' });
  writeJSON(root, 'f1/freeze.json', { input_freeze_sha256: sha256(readPrivate(root, 'f1/input-freeze.json')),
    seal: sealFiles(root, ['f1/result.json', 'f1/repair-queue.json']) });
  return f1Public(root);
}

export function f1Public(root) {
  const manifest = json(root, 'input-manifest.json'), result = json(root, 'f1/result.json');
  const patches = rows(root, 'repairs/fidelity-patches.jsonl');
  return { schema_version: 2, artifact: 'canonical-f1-stop', version: FIDELITY_RULE.version,
    heading_rule_sha256: sha256(canonical(HEADING_RULE)), fidelity_rule_sha256: sha256(canonical(FIDELITY_RULE)),
    input_freeze_sha256: sha256(readPrivate(root, 'f1/input-freeze.json')),
    freeze_sha256: sha256(readPrivate(root, 'f1/freeze.json')), verdict: 'stopped-heading-failure',
    section_index: 'not-built', probe_index: 'not-built',
    rates: manifest.sources.map(s => ({ source_id_hash: sha256(s.source_id), role: s.role,
      patches: patches.filter(p => p.source === s.source_id).length,
      heading: s.source_id === result.source_id ? {
        denominator: result.heading.denominator, matched: result.heading.matched,
        excluded: result.heading.exclusions.length, coverage: result.heading.coverage, passed: result.heading.passed,
      } : null, character: 'not-run', block: 'not-run', size: 'not-run', packet: 'not-built' })) };
}

export function verifyF1Public(record) {
  const exact = (o, fields) => o && typeof o === 'object' && !Array.isArray(o) && canonical(Object.keys(o).sort()) === canonical(fields.sort());
  const hash = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
  if (!exact(record, ['schema_version', 'artifact', 'version', 'heading_rule_sha256', 'fidelity_rule_sha256',
    'input_freeze_sha256', 'freeze_sha256', 'verdict', 'section_index', 'probe_index', 'rates']) ||
    record.schema_version !== 2 || record.artifact !== 'canonical-f1-stop' || record.version !== FIDELITY_RULE.version ||
    record.heading_rule_sha256 !== sha256(canonical(HEADING_RULE)) || record.fidelity_rule_sha256 !== sha256(canonical(FIDELITY_RULE)) ||
    !hash(record.input_freeze_sha256) || !hash(record.freeze_sha256) || record.verdict !== 'stopped-heading-failure' ||
    record.section_index !== 'not-built' || record.probe_index !== 'not-built' || !Array.isArray(record.rates)) throw new Error('invalid F1 stop export');
  const seen = new Set(); let failed = 0;
  for (const r of record.rates) {
    if (!exact(r, ['source_id_hash', 'role', 'patches', 'heading', 'character', 'block', 'size', 'packet']) ||
      !hash(r.source_id_hash) || seen.has(r.source_id_hash) || !['study', 'probe', 'reserve'].includes(r.role) ||
      !Number.isSafeInteger(r.patches) || r.patches < 0 || r.character !== 'not-run' || r.block !== 'not-run' ||
      r.size !== 'not-run' || r.packet !== 'not-built') throw new Error('invalid F1 source row');
    seen.add(r.source_id_hash);
    if (r.heading !== null) {
      const h = r.heading;
      if (!exact(h, ['denominator', 'matched', 'excluded', 'coverage', 'passed']) || r.role !== 'study' ||
          !Number.isSafeInteger(h.denominator) || h.denominator <= 0 || !Number.isSafeInteger(h.matched) ||
          h.matched < 0 || h.matched > h.denominator || !Number.isSafeInteger(h.excluded) || h.excluded < 0 ||
          h.coverage !== h.matched / h.denominator || h.coverage >= HEADING_RULE.minimum || h.passed !== false)
        throw new Error('invalid F1 heading arithmetic');
      failed++;
    }
  }
  if (failed !== 1 || record.rates.filter(r => r.role === 'study').length !== 10 ||
      record.rates.filter(r => r.role === 'probe').length !== 3 || record.rates.filter(r => r.role === 'reserve').length !== 1)
    throw new Error('invalid F1 stop roster');
  return { verdict: 'public-verified', private_evidence: 'not checked', completion: 'not established' };
}

export function verifyF1Checkpoint(root, { checkpoint = false, feasibility = false, record = null } = {}) {
  verifyG1Checkpoint(root, { checkpoint: true });
  const input = json(root, 'f1/input-freeze.json'), freeze = json(root, 'f1/freeze.json');
  verifySeal(root, input.seal); verifySeal(root, freeze.seal);
  if (input.predecessor_sha256 !== sha256(readPrivate(root, 'g1/freeze.json')) || input.implementation_sha256 !== f1Implementation() ||
      freeze.input_freeze_sha256 !== sha256(readPrivate(root, 'f1/input-freeze.json'))) throw new Error('F1 freeze drift');
  for (const path of ['f1/input-freeze.json', 'f1/freeze.json', ...input.seal.files.map(r => r[0]), ...freeze.seal.files.map(r => r[0])]) {
    const file = safePath(root, path);
    if ((lstatSync(file).mode & 0o777) !== 0o600) throw new Error('private F1 file mode');
    for (let dir = dirname(file); dir.startsWith(resolve(root)); dir = dirname(dir))
      if ((lstatSync(dir).mode & 0o777) !== 0o700) throw new Error('private F1 directory mode');
  }
  const def = json(root, 'f1/definition.json'), manifest = json(root, 'input-manifest.json');
  const source = manifest.sources.find(s => s.source_id === def.source_id);
  const substitution = json(root, 'preflight-results.json').substitution;
  if (canonical(def.heading) !== canonical(HEADING_RULE) || canonical(def.fidelity) !== canonical(FIDELITY_RULE) || source?.role !== 'study')
    throw new Error('F1 definition drift');
  if (source.source_id === substitution.replaced || substitution.attempts !== 1) throw new Error('F1 reserve disposition drift');
  const actualInput = nativeHeadings(root, source);
  if (canonical(actualInput) !== canonical(json(root, 'f1/heading-input.json'))) throw new Error('native inventory drift');
  const result = json(root, 'f1/result.json'), actual = headingCoverage(actualInput);
  if (result.source_id !== source.source_id || canonical(result.heading) !== canonical(actual) || actual.passed ||
      actual.unmatched.some(r => !actualInput.missing_archive_targets.includes(actualInput.references[r.ordinal].location)))
    throw new Error('heading replay drift');
  const patches = rows(root, 'repairs/fidelity-patches.jsonl');
  if (new Set(patches.map(p => canonical([p.source, p.section, p.block]))).size !== patches.length) throw new Error('duplicate patch');
  const patchResults = patches.map(p => verifyFidelityPatch(root, p, manifest.sources.find(s => s.source_id === p.source)));
  if (canonical(result.patches) !== canonical(patchResults)) throw new Error('patch replay drift');
  const queue = json(root, 'f1/repair-queue.json');
  if (queue.proposal_ceiling !== actual.unmatched.length * 2 || queue.proposals !== 0 || queue.retries !== 0 || queue.provider_calls !== 0 ||
      canonical(queue.flags.map(f => f.ordinal)) !== canonical(actual.unmatched.map(r => r.ordinal))) throw new Error('repair ceiling drift');
  const exported = f1Public(root); verifyF1Public(exported);
  if (record && canonical(record) !== canonical(exported)) throw new Error('F1 public/private mismatch');
  if (!checkpoint || feasibility) throw new Error('study heading gate failed after G1; canonical library and indexes incomplete');
  return { verdict: 'checkpoint-verified-not-complete', heading_matched: actual.matched, heading_denominator: actual.denominator,
    fidelity_patches: patches.length, feasible: false };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.umask(0o077);
    const args = process.argv.slice(2), option = name => args.includes(name) ? args[args.indexOf(name) + 1] : null;
    if (args[0] !== 'record' || !option('--private') || !option('--source')) throw new Error('record arguments required');
    console.log(canonical(recordF1Checkpoint(option('--private'), option('--source'))));
  } catch { console.error('F1 checkpoint failed; inspect private evidence'); process.exitCode = 1; }
}
