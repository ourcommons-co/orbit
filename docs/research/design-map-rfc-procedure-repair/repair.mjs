// Task-specific, offline corpus repair. Inputs are read-only; prepare writes a fresh external folder.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMap, mapHash } from '../../../ops/design_map.mjs';
import { sourceChecker } from '../../../ops/design_map_sources.mjs';
import { snapshot } from '../design-map-rfc-value/freeze.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const frozen = JSON.parse(readFileSync(new URL('../design-map-rfc-value/questions.json', import.meta.url)));
const edits = JSON.parse(readFileSync(new URL('edits.json', import.meta.url)));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hashJSON = value => sha(JSON.stringify(value));
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const encode = value => JSON.stringify(value, null, 2) + '\n';

export function rewrite(bytes, directive, edit) {
  assert.ok(directive.startsWith(edit.from), `${edit.code}: unexpected directive prefix`);
  const after = edit.to + directive.slice(edit.from.length);
  const front = /^---\n[\s\S]*?\n---\n/.exec(bytes)?.[0]; // safety-allow: regular-expression match; no process execution
  assert.ok(front, 'LF front matter required');
  const field = /(^|\n)directive: [\s\S]*?(?=\nrationale:)/;
  assert.ok(field.test(front), 'expected directive field layout');
  const body = bytes.slice(front.length), rendered = `**directive.** ${directive}\n`;
  assert.equal(body.split(rendered).length, 2, 'expected one matching rendered directive');
  return front.replace(field, (_, lead) => `${lead}directive: ${JSON.stringify(after)}`)
    + body.replace(rendered, `**directive.** ${after}\n`);
}

function summary(map, changed) {
  const normative = map.entries.filter(e => e.citations.some(c => c.class === 'rfc') && e.requirement !== 'PROCEDURE');
  const normativePaths = new Set(normative.map(e => e.path));
  return { count: map.entries.length, hash: mapHash(map.files), faults: map.faults,
    normative_count: normative.length, normative_hash: mapHash(map.files.filter(f => normativePaths.has(f.path))),
    normative_clauses_sha256: hashJSON(normative.map(e => [e.code, e.requirement, e.directive])),
    citations_sha256: hashJSON(map.entries.map(e => [e.code, e.citations])),
    untouched_hash: mapHash(map.files.filter(f => !changed.has(f.path))) };
}

// Re-read both complete maps: this is the independent check behind the committed hash receipts.
export function inspect(live, sources, original, candidate) {
  const inputs_before = snapshot({ live, original }, sources);
  assert.deepEqual(inputs_before, frozen.inputs_before, 'frozen corpus/source fingerprints changed');
  const before = readMap(live), after = readMap(candidate);
  assert.deepEqual(before.faults, frozen.map_faults);
  assert.deepEqual(after.faults, []);
  const byCode = new Map(before.entries.map(e => [e.code, e]));
  const beforeFiles = new Map(before.files.map(f => [f.path, f.bytes]));
  const afterFiles = new Map(after.files.map(f => [f.path, f.bytes]));
  assert.deepEqual([...afterFiles.keys()], [...beforeFiles.keys()], 'entry membership changed');
  const changes = edits.map(edit => {
    const e = byCode.get(edit.code); assert.ok(e, edit.code);
    assert.equal(e.requirement, 'PROCEDURE');
    const from = beforeFiles.get(e.path).toString(), to = afterFiles.get(e.path).toString();
    assert.equal(to, rewrite(from, e.directive, edit), `${e.code}: unexpected bytes`);
    const audited = e.citations.map(c => {
      const bytes = readFileSync(join(sources, c.file)), lines = edit.context ?? c.lines;
      const excerpt = bytes.toString().split(/\r?\n/).slice(lines[0] - 1, lines[1]).join('\n');
      return { file: c.file, file_sha256: sha(bytes), lines, excerpt, excerpt_sha256: sha(excerpt) };
    });
    return { code: e.code, path: e.path, before: from, after: to, before_sha256: sha(from), after_sha256: sha(to),
      citations_sha256: hashJSON(e.citations), audit: { note: edit.note, sources: audited } };
  }).sort((a, b) => order(a.path, b.path));
  assert.deepEqual(changes.map(c => `${c.path}: RFC directive for PROCEDURE must not have a label`), before.faults);
  const changed = new Set(changes.map(c => c.path));
  for (const [path, bytes] of beforeFiles) if (!changed.has(path))
    assert.ok(bytes.equals(afterFiles.get(path)), `${path}: unrelated entry changed`);
  const revised = after.entries.filter(e => changed.has(e.path));
  const source_check = sourceChecker(sources)(revised);
  assert.deepEqual(source_check, { faults: [], quotations: [] });
  const b = summary(before, changed), a = summary(after, changed);
  for (const key of ['normative_hash', 'normative_clauses_sha256', 'citations_sha256', 'untouched_hash'])
    assert.equal(b[key], a[key], key);
  const requirements = new Map(before.entries.map(e => [e.path, e.requirement ?? null]));
  const inventory = before.files.map(f => [f.path, requirements.get(f.path), sha(f.bytes), sha(afterFiles.get(f.path))]);
  const artifacts = { 'changes.json': encode(changes), 'inventory.json': '[\n' + inventory.map(r => JSON.stringify(r)).join(',\n') + '\n]\n' };
  const inputs_after = snapshot({ live, original }, sources);
  assert.deepEqual(inputs_after, inputs_before, 'inputs changed during inspection');
  const evidence = { before: b, after: a, changed: Object.fromEntries(['before', 'after'].map(side =>
    [side, mapHash(changes.map(c => ({ path: c.path, bytes: Buffer.from(c[side]) })))])),
  source_check, inputs_before, inputs_after, artifacts: Object.fromEntries(Object.entries(artifacts).map(([p, bytes]) => [p, sha(bytes)])) };
  return { ...artifacts, 'evidence.json': encode(evidence) };
}

export function prepare(live, sources, original, out) {
  // Resolve the existing parent to close symlink aliases before checking overlap; never overwrite.
  out = join(realpathSync(dirname(resolve(out))), basename(out));
  const inputs = [live, sources, original].map(p => realpathSync(p));
  const repo = realpathSync(join(root, '../../..'));
  for (const input of [...inputs, repo]) assert.ok(out !== input && !out.startsWith(input + sep)
    && !input.startsWith(out + sep), 'scratch output overlaps an input or Orbit');
  assert.ok(!existsSync(out), 'scratch output already exists');
  assert.deepEqual(snapshot({ live, original }, sources), frozen.inputs_before, 'frozen inputs changed');
  const map = readMap(live);
  assert.deepEqual(map.faults, frozen.map_faults);
  const replacements = edits.map(edit => {
    const e = map.entries.find(e => e.code === edit.code); assert.ok(e, edit.code);
    return { path: e.path, bytes: rewrite(readFileSync(join(live, e.path), 'utf8'), e.directive, edit) };
  });
  assert.deepEqual(replacements.map(e => `${e.path}: RFC directive for PROCEDURE must not have a label`).sort(), map.faults);
  mkdirSync(out);
  const candidate = join(out, 'candidate'); mkdirSync(candidate);
  cpSync(join(live, 'entries'), join(candidate, 'entries'), { recursive: true });
  if (existsSync(join(live, 'trade-offs'))) cpSync(join(live, 'trade-offs'), join(candidate, 'trade-offs'), { recursive: true });
  for (const { path, bytes } of replacements) writeFileSync(join(candidate, path), bytes);
  const artifacts = inspect(live, sources, original, candidate);
  for (const [name, bytes] of Object.entries(artifacts)) writeFileSync(join(out, name), bytes);
  // A small, RFC-only map allows the actual lint --sources interface to check the changed units.
  for (const change of JSON.parse(artifacts['changes.json'])) {
    const file = join(out, 'source-audit', change.path);
    mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, change.after);
  }
  return JSON.parse(artifacts['evidence.json']).after;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, live, sources, original, out, ...extra] = process.argv.slice(2);
  assert.ok(['prepare', 'verify'].includes(mode) && out && !extra.length,
    'usage: repair.mjs prepare|verify LIVE_MAP RFC_SOURCES ORIGINAL_MAP SCRATCH');
  if (mode === 'prepare') console.log(JSON.stringify(prepare(live, sources, original, out)));
  else {
    const artifacts = inspect(live, sources, original, join(out, 'candidate'));
    for (const [name, bytes] of Object.entries(artifacts)) {
      assert.equal(bytes, readFileSync(join(out, name), 'utf8'), `scratch ${name} differs`);
      assert.equal(bytes, readFileSync(join(root, name), 'utf8'), `committed ${name} differs`);
    }
    console.log('Verified full external corpus bytes, source audit and committed artifacts; no writes.');
  }
}
