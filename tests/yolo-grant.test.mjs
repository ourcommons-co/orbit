import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(`../chain/${file}`, import.meta.url), 'utf8');

test('one yolo grant rule: the three callers import it and never repeat its grant or limit checks', () => {
  assert.match(read('ready.mjs'), /export function yoloVerdict\(/);
  for (const file of ['start.mjs', 'program-start.mjs', 'program-ready.mjs']) {
    const source = read(file);
    assert.match(source, /import \{[^}]*\byoloVerdict\b[^}]*\} from ['"]\.\/ready\.mjs['"];/, file);
    assert.match(source, /yoloVerdict\(/, file);
    assert.doesNotMatch(source, /\.code\s*[!=]==?\s*['"]authorisation-missing['"]/, file);
    assert.doesNotMatch(source, /authorisation\.limits/, file);
  }
});

test('yolo verdict preserves unrelated blocks, drops and warnings without changing its input', async () => {
  const { yoloVerdict } = await import('../chain/ready.mjs');
  const verdict = {
    block: [{ code: 'authorisation-missing', detail: 'no grant' }, { code: 'base-red', detail: 'CI failed' }],
    drop: [{ task: 'T-AAAAAAAAAAAA' }], warn: [{ code: 'base-pending', detail: 'CI running' }],
  };
  const before = structuredClone(verdict);
  for (const [yolo, limits, codes, limit] of [
    [false, ['unit cap too high'], ['authorisation-missing', 'base-red'], null],
    [true, undefined, ['base-red'], null],
    [true, [], ['base-red'], null],
    [true, ['unit cap too high', 'wall clock too high'], ['base-red'],
      { code: 'yolo-limits', detail: 'unit cap too high; wall clock too high' }],
  ]) {
    const result = yoloVerdict(verdict, { authorisation: { limits } }, { yolo });
    assert.deepEqual(result.block.map(b => b.code), codes);
    assert.deepEqual(result.limit, limit);
    assert.deepEqual(result.drop, before.drop);
    assert.deepEqual(result.warn, before.warn);
    assert.deepEqual(verdict, before);
  }
});
