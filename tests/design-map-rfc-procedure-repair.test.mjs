import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { rfcUnitFaults } from '../ops/design_map_rfc.mjs';
import { readMap, mapHash, main } from '../ops/design_map.mjs';
import { assemble, swap } from '../ops/design_map_assemble.mjs';
import { prepare, rewrite } from '../docs/research/design-map-rfc-procedure-repair/repair.mjs';

const root = new URL('../docs/research/design-map-rfc-procedure-repair/', import.meta.url);
const sha = value => createHash('sha256').update(value).digest('hex');
const json = name => JSON.parse(readFileSync(new URL(name, root)));
const entry = bytes => parse(bytes.match(/^---\n([\s\S]*?)\n---\n/)[1]);
const frozen = JSON.parse(readFileSync(new URL('../docs/research/design-map-rfc-value/questions.json', import.meta.url)));
const labelFault = 'RFC directive for PROCEDURE must not have a label';

test('repair artifacts bind exactly the 32 original refusals to valid candidate directives', () => {
  assert.ok(existsSync(new URL('changes.json', root)), 'source-checked repair artifact must exist');
  const changes = json('changes.json'), evidence = json('evidence.json');
  assert.equal(changes.length, 32);
  assert.deepEqual(changes.map(c => `${c.path}: ${labelFault}`).sort(), [...frozen.map_faults].sort());
  for (const change of changes) {
    const before = entry(change.before), after = entry(change.after);
    assert.equal(before.code, change.code);
    assert.equal(before.requirement, 'PROCEDURE');
    assert.deepEqual(rfcUnitFaults(before), [labelFault]);
    assert.deepEqual(rfcUnitFaults(after), [], change.code);
    assert.ok(after.directive.trim().split(/\s+/).length <= 40, change.code);
    assert.equal(sha(change.before), change.before_sha256);
    assert.equal(sha(change.after), change.after_sha256);
    assert.deepEqual({ ...before, directive: after.directive }, after, 'only directive changes in YAML');
    assert.equal(change.before.replace(/directive: [\s\S]*?(?=\nrationale:)/, 'directive: <redacted>')
      .replace(`**directive.** ${before.directive}`, '**directive.** <redacted>'),
    change.after.replace(/directive: [\s\S]*?(?=\nrationale:)/, 'directive: <redacted>')
      .replace(`**directive.** ${after.directive}`, '**directive.** <redacted>'), 'all other bytes preserved');
    assert.ok(change.after.includes(`**directive.** ${after.directive}\n`));
    assert.equal(sha(JSON.stringify(before.citations)), change.citations_sha256);
    assert.equal(sha(JSON.stringify(after.citations)), change.citations_sha256);
    assert.ok(change.audit.note.length > 30);
    for (const source of change.audit.sources) {
      assert.equal(sha(source.excerpt), source.excerpt_sha256);
      assert.equal(source.file_sha256, frozen.inputs_before.sources[source.file]);
      assert.ok(before.citations.some(c => c.file === source.file && c.lines[0] >= source.lines[0]
        && c.lines[1] <= source.lines[1]));
    }
  }
  for (const side of ['before', 'after']) assert.equal(
    mapHash(changes.map(c => ({ path: c.path, bytes: Buffer.from(c[side]) })).sort((a,b) => a.path < b.path ? -1 : 1)),
    evidence.changed[side]);
});

test('reviewed prefix edits reproduce candidate bytes and refuse unexpected source text', () => {
  const changes = json('changes.json'), edits = json('edits.json');
  assert.equal(edits.length, 32);
  for (const change of changes) {
    const before = entry(change.before), after = entry(change.after);
    const edit = edits.find(e => e.code === change.code);
    assert.equal(rewrite(change.before, before.directive, edit), change.after);
    assert.equal(before.directive.slice(edit.from.length), after.directive.slice(edit.to.length), 'procedure suffix is identical');
    assert.throws(() => rewrite(change.before, 'unexpected input', edit), /unexpected directive prefix/);
  }
});

test('scratch preparation refuses overlapping paths, aliases and existing output before writes', t => {
  const tmp = mkdtempSync(join(tmpdir(), 'rfc-scratch-test-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const input = join(tmp, 'input'); mkdirSync(input);
  const alias = join(tmp, 'alias'); symlinkSync(input, alias, 'dir');
  for (const output of [input, join(input, 'nested'), join(alias, 'nested'), tmp])
    assert.throws(() => prepare(input, input, input, output), /overlaps/);
  const output = join(tmp, 'existing'); mkdirSync(output);
  assert.throws(() => prepare(input, input, input, output), /already exists/);
  assert.equal(existsSync(join(input, 'nested')), false);
});

test('inventory accounts for every unchanged entry and every normative clause by content hash', () => {
  const changes = json('changes.json'), inventory = json('inventory.json'), evidence = json('evidence.json');
  assert.equal(inventory.length, frozen.corpus_count);
  assert.equal(new Set(inventory.map(row => row[0])).size, inventory.length);
  const changed = new Map(changes.map(c => [c.path, c]));
  let normative = 0, untouched = 0;
  for (const [path, requirement, before, after] of inventory) {
    assert.match(before, /^[a-f0-9]{64}$/);
    assert.match(after, /^[a-f0-9]{64}$/);
    if (changed.has(path)) {
      assert.equal(requirement, 'PROCEDURE');
      assert.equal(before, changed.get(path).before_sha256);
      assert.equal(after, changed.get(path).after_sha256);
      assert.notEqual(before, after);
    } else { assert.equal(before, after, path); untouched++; }
    if (requirement && requirement !== 'PROCEDURE') { assert.equal(before, after, path); normative++; }
  }
  for (const eligible of frozen.eligible) {
    const row = inventory.find(r => r[0] === eligible.path);
    assert.equal(row[2], eligible.sha256);
    assert.equal(row[3], eligible.sha256);
  }
  assert.equal(normative, evidence.before.normative_count);
  assert.equal(untouched, 17040);
  for (const key of ['normative_hash', 'normative_clauses_sha256', 'citations_sha256', 'untouched_hash'])
    assert.equal(evidence.before[key], evidence.after[key], key);
  assert.equal(evidence.before.hash, frozen.inputs_before.maps.live.entries);
  assert.equal(evidence.after.faults.length, 0);
  assert.deepEqual(evidence.before.faults, frozen.map_faults);
  assert.deepEqual(evidence.inputs_before, frozen.inputs_before);
  assert.deepEqual(evidence.inputs_after, evidence.inputs_before);
  for (const [file, hash] of Object.entries(evidence.artifacts)) assert.equal(sha(readFileSync(new URL(file, root))), hash, file);
});

test('candidate entry bytes lint and assemble; invalid and unembedded maps remain refused', async t => {
  const tmp = mkdtempSync(join(tmpdir(), 'rfc-procedure-test-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const before = join(tmp, 'before'), after = join(tmp, 'after'), out = join(tmp, 'assembled');
  for (const change of json('changes.json')) for (const [dir, side] of [[before, 'before'], [after, 'after']]) {
    const path = join(dir, change.path);
    mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, change[side]);
  }
  assert.equal(readMap(before).faults.length, 32);
  assert.deepEqual(readMap(after).faults, []);
  assert.equal(await main(['lint', '--dir', after]), 0);
  assert.throws(() => assemble({ out, inputs: [before], embed: false }), /must not have a label/);
  assemble({ out, inputs: [after], embed: false });
  assert.equal(mapHash(readMap(out).files), mapHash(readMap(after).files));
  // Refusal occurs before any rename; no live swap is exercised by this test.
  const live = join(tmp, 'never-written');
  assert.throws(() => swap(out, live), /embeddings are missing, stale/);
  assert.equal(existsSync(live), false);
});
