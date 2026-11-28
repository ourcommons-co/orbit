import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readPidFile } from './helpers/pid-file.mjs';

test('a pid file reader answers null for an empty or malformed pid', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-pid-file-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'worker.pid');
  for (const text of ['', '0', '-1', 'abc', ' \n\t', '1.5', '12junk', 'Infinity', '9007199254740992', '0x10', '1e2']) {
    writeFileSync(file, text);
    assert.equal(readPidFile(file), null, `invalid pid: ${JSON.stringify(text)}`);
  }
  assert.equal(readPidFile(join(dir, 'missing')), null);
  assert.throws(() => readPidFile(dir), { code: 'EISDIR' }, 'unexpected I/O errors remain visible');
  for (const text of ['123', '123\n', ' 123\t']) {
    writeFileSync(file, text);
    assert.equal(readPidFile(file), 123);
  }
});
