// Bounded offline audit: inputs stay read-only; prepare creates one fresh external scratch folder.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync, lstatSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMap, mapHash } from '../../../ops/design_map.mjs';
import { sourceChecker } from '../../../ops/design_map_sources.mjs';
import { snapshot } from '../design-map-rfc-value/freeze.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const priorRoot = new URL('../design-map-rfc-procedure-repair/', import.meta.url);
const prior = JSON.parse(readFileSync(new URL('changes.json', priorRoot)));
const baseline = JSON.parse(readFileSync(new URL('evidence.json', priorRoot)));
const inventory = JSON.parse(readFileSync(new URL('inventory.json', priorRoot)));
const edits = [
  { code: 'RFC8288-B.2-PARSE_LINK_FIELD_VALUE', old: [1134, 1171], next: [1134, 1215], context: [1092, 1103] },
  { code: 'RFC9110-8.8.2.2-LAST_MODIFIED_IMPLICITLY_WEAK', old: [3530, 3532], next: [3530, 3564], context: [3528, 3569] },
];
const sha = value => createHash('sha256').update(value).digest('hex');
const encode = value => JSON.stringify(value, null, 2) + '\n';
const labelFault = 'RFC directive for PROCEDURE must not have a label';
const record = map => ({ count: map.entries.length, hash: mapHash(map.files), faults: map.faults });

export function rewrite(bytes, from, to) {
  assert.equal(from[0], to[0]);
  assert.ok(to[1] > from[1]);
  for (const indent of ['', '    ']) {
    const old = `${indent}lines:\n${indent}  - ${from[0]}\n${indent}  - ${from[1]}\n`;
    assert.equal(bytes.split('\n' + old).length, 2, 'expected one YAML range');
    bytes = bytes.replace('\n' + old, '\n' + old.replace(String(from[1]), String(to[1])));
  }
  const footer = `, lines ${from[0]}–${from[1]})\n`;
  assert.equal(bytes.split(footer).length, 2, 'expected one rendered source range');
  return bytes.replace(footer, `, lines ${to[0]}–${to[1]})\n`);
}

function checkInputs(live, sources, original) {
  const inputs = snapshot({ live, original }, sources);
  assert.deepEqual(inputs, baseline.inputs_before, 'inspected live/source/original baseline has changed; re-audit required');
  return inputs;
}

function tables(dir) {
  const path = join(dir, 'trade-offs');
  if (!existsSync(path)) return [];
  assert.ok(lstatSync(path).isDirectory() && !lstatSync(path).isSymbolicLink(), 'regular trade-offs directory required');
  return readdirSync(path).sort().map(name => {
    const file = join(path, name), stat = lstatSync(file);
    assert.ok(stat.isFile() && !stat.isSymbolicLink(), 'regular trade-off file required');
    return { path: `trade-offs/${name}`, bytes: readFileSync(file) };
  });
}

export function inspect(live, sources, original, candidate) {
  const inputs_before = checkInputs(live, sources, original);
  const before = readMap(live), after = readMap(candidate);
  assert.deepEqual(before.faults, baseline.before.faults);
  assert.deepEqual(after.faults, before.faults, 'citation-only correction must preserve the existing label faults');
  const beforeFiles = new Map(before.files.map(f => [f.path, f.bytes]));
  const afterFiles = new Map(after.files.map(f => [f.path, f.bytes]));
  assert.deepEqual([...afterFiles.keys()], [...beforeFiles.keys()], 'entry membership changed');
  const changes = edits.map(edit => {
    const previous = prior.find(p => p.code === edit.code), path = previous.path;
    const from = beforeFiles.get(path).toString(), to = afterFiles.get(path).toString();
    assert.equal(from, previous.before, 'current entry differs from inspected unadopted baseline');
    assert.equal(to, rewrite(from, edit.old, edit.next), 'unexpected candidate edit');
    const file = previous.audit.sources[0].file, bytes = readFileSync(join(sources, file));
    assert.equal(sha(bytes), previous.audit.sources[0].file_sha256);
    const lines = bytes.toString().split(/\r?\n/);
    const window = bounds => {
      const excerpt = lines.slice(bounds[0] - 1, bounds[1]).join('\n');
      return { lines: bounds, excerpt, sha256: sha(excerpt) };
    };
    return { code: edit.code, path, old_lines: edit.old, new_lines: edit.next,
      before: from, after: to, before_sha256: sha(from), after_sha256: sha(to),
      source: { file, file_sha256: sha(bytes), cited: window(edit.old), widened: window(edit.next), context: window(edit.context) } };
  });
  const changed = new Set(changes.map(c => c.path)), untouched = [];
  assert.deepEqual(before.files.map(f => f.path), inventory.map(row => row[0]));
  for (const [path, , oldHash] of inventory) {
    assert.equal(sha(beforeFiles.get(path)), oldHash, `${path}: baseline file drift`);
    if (!changed.has(path)) {
      assert.ok(beforeFiles.get(path).equals(afterFiles.get(path)), `${path}: unrelated entry changed`);
      untouched.push([path, oldHash]);
    }
  }
  assert.deepEqual(tables(candidate), tables(live), 'trade-offs changed');
  const source_check = sourceChecker(sources)(after.entries.filter(e => changed.has(e.path)));
  assert.deepEqual(source_check, { faults: edits.map(e => `${e.code}: ${labelFault}`), quotations: [] });
  const inputs_after = checkInputs(live, sources, original);
  assert.deepEqual(inputs_after, inputs_before, 'inputs changed during inspection');
  const artifacts = { 'changes.json': encode(changes) };
  const evidence = { before: record(before), after: record(after), source_check,
    changed: Object.fromEntries(['before', 'after'].map(side => [side,
      mapHash(changes.map(c => ({ path: c.path, bytes: Buffer.from(c[side]) })))])),
    untouched: Object.fromEntries([['before', before], ['after', after]].map(([side, map]) =>
      [side, mapHash(map.files.filter(f => !changed.has(f.path)))])),
    untouched_count: untouched.length, untouched_ledger_sha256: sha(JSON.stringify(untouched)),
    trade_offs_sha256: sha(JSON.stringify(tables(live).map(f => [f.path, sha(f.bytes)]))),
    inputs_before, inputs_after,
    artifacts: Object.fromEntries(Object.entries(artifacts).map(([name, bytes]) => [name, sha(bytes)])) };
  return { ...artifacts, 'evidence.json': encode(evidence) };
}

export function prepare(live, sources, original, out) {
  out = join(realpathSync(dirname(resolve(out))), basename(out));
  const inputs = [live, sources, original].map(p => realpathSync(p));
  const repo = realpathSync(join(root, '../../..'));
  for (const input of [...inputs, repo]) assert.ok(out !== input && !out.startsWith(input + sep)
    && !input.startsWith(out + sep), 'scratch output overlaps an input or Orbit');
  assert.ok(!existsSync(out), 'scratch output already exists');
  checkInputs(live, sources, original);
  const map = readMap(live);
  assert.deepEqual(map.faults, baseline.before.faults);
  const replacements = new Map(edits.map(edit => {
    const previous = prior.find(p => p.code === edit.code);
    assert.equal(readFileSync(join(live, previous.path), 'utf8'), previous.before);
    return [previous.path, rewrite(previous.before, edit.old, edit.next)];
  }));
  const copied = [...map.files, ...tables(live)];
  mkdirSync(out);
  for (const { path, bytes } of copied) {
    const target = join(out, 'candidate', path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, replacements.get(path) ?? bytes);
  }
  const artifacts = inspect(live, sources, original, join(out, 'candidate'));
  for (const [name, bytes] of Object.entries(artifacts)) writeFileSync(join(out, name), bytes);
  for (const c of JSON.parse(artifacts['changes.json'])) {
    const target = join(out, 'source-audit', c.path);
    mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, c.after);
  }
  return JSON.parse(artifacts['evidence.json']).after;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, live, sources, original, out, ...extra] = process.argv.slice(2);
  assert.ok(['prepare', 'verify'].includes(mode) && out && !extra.length,
    'usage: audit.mjs prepare|verify LIVE_MAP RFC_SOURCES ORIGINAL_MAP SCRATCH');
  if (mode === 'prepare') console.log(JSON.stringify(prepare(live, sources, original, out)));
  else {
    const artifacts = inspect(live, sources, original, join(out, 'candidate'));
    for (const [name, bytes] of Object.entries(artifacts)) {
      assert.equal(bytes, readFileSync(join(out, name), 'utf8'), `scratch ${name} differs`);
      assert.equal(bytes, readFileSync(join(root, name), 'utf8'), `committed ${name} differs`);
    }
    console.log('Verified external inputs, two citation edits and all unrelated bytes; no writes.');
  }
}
