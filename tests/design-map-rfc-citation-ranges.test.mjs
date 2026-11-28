import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { readMap, mapHash, main } from '../ops/design_map.mjs';
import { assemble } from '../ops/design_map_assemble.mjs';
import { rfcUnitFaults } from '../ops/design_map_rfc.mjs';

const root = new URL('../docs/research/design-map-rfc-citation-ranges/', import.meta.url);
const prior = new URL('../docs/research/design-map-rfc-procedure-repair/', import.meta.url);
const sha = value => createHash('sha256').update(value).digest('hex');
const json = (name, base = root) => JSON.parse(readFileSync(new URL(name, base)));
const entry = bytes => parse(bytes.match(/^---\n([\s\S]*?)\n---\n/)[1]);
const expected = [
  ['RFC8288-B.2-PARSE_LINK_FIELD_VALUE', [1134, 1171], [1134, 1215]],
  ['RFC9110-8.8.2.2-LAST_MODIFIED_IMPLICITLY_WEAK', [3530, 3532], [3530, 3564]],
];
const labelFault = 'RFC directive for PROCEDURE must not have a label';

test('exactly two citation corrections preserve all meaning and requirement strength', async () => {
  assert.ok(existsSync(new URL('changes.json', root)), 'source-checked citation artifacts must exist');
  const { rewrite } = await import('../docs/research/design-map-rfc-citation-ranges/audit.mjs');
  const changes = json('changes.json'), previous = json('changes.json', prior);
  assert.deepEqual(changes.map(c => [c.code, c.old_lines, c.new_lines]), expected);
  for (const c of changes) {
    const before = entry(c.before), after = entry(c.after);
    assert.equal(c.before, previous.find(p => p.code === c.code).before, 'current live label repair was not adopted');
    assert.equal(sha(c.before), c.before_sha256);
    assert.equal(sha(c.after), c.after_sha256);
    assert.equal(rewrite(c.before, c.old_lines, c.new_lines), c.after);
    assert.throws(() => rewrite(c.after, c.old_lines, c.new_lines), /expected.*range/);
    assert.deepEqual(before.lines, c.old_lines);
    assert.deepEqual(after.lines, c.new_lines);
    assert.deepEqual(after.citations[0].lines, c.new_lines);
    const normalized = structuredClone(after);
    normalized.lines = before.lines;
    normalized.citations[0].lines = before.citations[0].lines;
    assert.deepEqual(normalized, before, 'all semantic and non-range metadata identical');
    assert.equal(c.after.replaceAll(String(c.new_lines[1]), String(c.old_lines[1])), c.before,
      'only three range endpoints differ, including rendered footer');
    assert.equal(before.requirement, 'PROCEDURE');
    assert.deepEqual(rfcUnitFaults(after), [labelFault], 'no validation relaxation or incidental label repair');
  }
});

test('source windows independently hash exact old, widened and adjacent passages', () => {
  const pinned = [
    ['aacae43ac8fa413f8b6d16056cd5336e1110e6e606c50f2e56bb6e1a8a39e10d', 'bdffc3259fb7a16eb7286ee1ace5f89c3b340efd3f6643300d08a3c286f565ee'],
    ['8f39cf0ac33b56faeabd06f81471751e1134c7b7e38b25f728ee8d7d4fbc239a', 'beda6dc9cbe1e7457fe63d73057f8d67d497fa273ed630e80fa3feb4c946964f'],
  ];
  assert.deepEqual(json('changes.json').map(c => [sha(c.source.cited.excerpt), sha(c.source.widened.excerpt)]), pinned);
  for (const c of json('changes.json')) {
    const previous = json('changes.json', prior).find(p => p.code === c.code).audit.sources[0];
    assert.equal(c.source.file_sha256, previous.file_sha256);
    assert.deepEqual(c.source.widened.lines, previous.lines);
    assert.equal(c.source.widened.excerpt, previous.excerpt);
    assert.equal(sha(c.source.widened.excerpt), previous.excerpt_sha256);
    for (const key of ['cited', 'widened', 'context']) {
      const w = c.source[key];
      assert.equal(sha(w.excerpt), w.sha256, `${c.code} ${key}`);
      assert.equal(w.excerpt.split('\n').length, w.lines[1] - w.lines[0] + 1);
    }
    const window = c.source.widened;
    assert.equal(window.excerpt.split('\n').slice(0, c.old_lines[1] - c.old_lines[0] + 1).join('\n'), c.source.cited.excerpt);
    assert.deepEqual(c.source.cited.lines, c.old_lines);
    assert.deepEqual(window.lines, c.new_lines);
  }
  const [link, modified] = json('changes.json');
  assert.match(link.source.context.excerpt, /non-normative algorithms/);
  assert.match(link.source.widened.excerpt, /For each relation_type in relation_types/);
  for (const actor of ['origin server', 'client', 'intermediate cache']) assert.ok(modified.source.widened.excerpt.includes(actor));
  assert.match(modified.source.context.excerpt, /same Last-Modified time/);
});

test('unrelated-entry ledger and frozen inputs remain pinned to the inspected live baseline', () => {
  const changes = json('changes.json'), evidence = json('evidence.json');
  const inventory = json('inventory.json', prior), oldEvidence = json('evidence.json', prior);
  const targets = new Set(changes.map(c => c.path));
  const untouched = inventory.filter(([path]) => !targets.has(path)).map(([path, , before]) => [path, before]);
  assert.equal(untouched.length, 17070);
  assert.equal(sha(JSON.stringify(untouched)), evidence.untouched_ledger_sha256);
  assert.equal(evidence.untouched.before, evidence.untouched.after);
  assert.equal(evidence.before.count, 17072);
  assert.equal(evidence.after.count, 17072);
  assert.equal(evidence.after.hash, 'f134b362325dce89d13166ffc4e0111c42b3b741abb3229704ab2307c8ee79ff');
  assert.equal(evidence.before.hash, oldEvidence.before.hash);
  assert.deepEqual(evidence.before.faults, oldEvidence.before.faults);
  assert.deepEqual(evidence.after.faults, evidence.before.faults);
  assert.deepEqual(evidence.inputs_before, oldEvidence.inputs_before);
  assert.deepEqual(evidence.inputs_after, evidence.inputs_before);
  for (const side of ['before', 'after']) assert.equal(mapHash(changes.map(c => ({ path: c.path, bytes: Buffer.from(c[side]) }))), evidence.changed[side]);
  for (const [file, hash] of Object.entries(evidence.artifacts)) assert.equal(sha(readFileSync(new URL(file, root))), hash);
});

test('citation-only fixture still fails lint and assemble before output; never invokes swap', async t => {
  const tmp = mkdtempSync(join(tmpdir(), 'rfc-citations-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  for (const c of json('changes.json')) {
    const path = join(tmp, 'candidate', c.path);
    mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, c.after);
  }
  assert.equal(readMap(join(tmp, 'candidate')).faults.length, 2);
  assert.equal(await main(['lint', '--dir', join(tmp, 'candidate')]), 1);
  assert.throws(() => assemble({ out: join(tmp, 'out'), inputs: [join(tmp, 'candidate')], embed: false }), /must not have a label/);
  assert.equal(existsSync(join(tmp, 'out')), false);
});

test('scratch preparation refuses path overlap, existing output and aliases without writes', async t => {
  const { prepare } = await import('../docs/research/design-map-rfc-citation-ranges/audit.mjs');
  const tmp = mkdtempSync(join(tmpdir(), 'rfc-citation-paths-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const input = join(tmp, 'input'); mkdirSync(input);
  const alias = join(tmp, 'alias'); symlinkSync(input, alias, 'dir');
  for (const out of [input, join(input, 'nested'), join(alias, 'nested'), tmp])
    assert.throws(() => prepare(input, input, input, out), /overlaps/);
  const existing = join(tmp, 'existing'); mkdirSync(existing);
  assert.throws(() => prepare(input, input, input, existing), /already exists/);
  assert.throws(() => prepare(input, input, input, join(tmp, 'fresh')), /baseline.*changed/);
  assert.equal(existsSync(join(tmp, 'fresh')), false);
  assert.equal(existsSync(join(input, 'nested')), false);
});
