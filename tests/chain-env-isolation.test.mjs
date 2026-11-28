import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

// A test run inside a program member session inherited its CHAIN_PROGRAM_SESSION_ID and CHAIN_PROGRAM_LEASE, and
// chain/program-runtime.mjs took them as defaults: lease and settlement tests failed and the suite ran ~38 min.
const TESTS = path.dirname(fileURLToPath(import.meta.url));
const HELPER = path.join(TESTS, 'helpers', 'no-chain-env.mjs');
const LEAK = {
  CHAIN_PROGRAM_SESSION_ID: '00000000-0000-4000-8000-000000000000', CHAIN_PROGRAM_LEASE: '7',
  CHAIN_SESSION_ID: '00000000-0000-4000-8000-000000000001', CHAIN_RUN_ID: 'leak-0-1',
};
const CHAIN_MODULE = /^import\b.*['"]\.\.\/chain\/(run|program[\w-]*)\.mjs['"]/m;
const ISOLATING = /^import\b.*['"]\.\/helpers\/(no-chain-env|chain-project)\.mjs['"]/m;

/** Why a test file's source would let a session's CHAIN_* reach a chain module, or null when it cannot. */
function leaks(source) {
  const chain = source.search(CHAIN_MODULE);
  if (chain < 0) return null;
  const clear = source.search(ISOLATING);
  return clear >= 0 && clear < chain ? null : 'imports a chain module without first importing helpers/no-chain-env.mjs or helpers/chain-project.mjs';
}

test('R1: a session\'s CHAIN_PROGRAM_SESSION_ID, CHAIN_PROGRAM_LEASE, CHAIN_SESSION_ID and CHAIN_RUN_ID do not reach the test', () => {
  const r = spawnExited(process.execPath, ['--import', HELPER, '-e',
    'process.stdout.write(JSON.stringify(Object.keys(process.env).filter(k => k.startsWith("CHAIN_"))))'],
  { env: hermeticEnv({ ...LEAK }), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), []);
});

test('every test file that loads chain/run.mjs or chain/program*.mjs clears CHAIN_* before it does', () => {
  const bad = readdirSync(TESTS).filter(f => f.endsWith('.test.mjs'))
    .map(f => [f, leaks(readFileSync(path.join(TESTS, f), 'utf8'))]).filter(([, why]) => why);
  assert.deepEqual(bad, []);
});

test('a test file that loads a chain module before clearing CHAIN_* is reported', () => {
  assert.match(leaks("import { test } from 'node:test';\nimport { readLog } from '../chain/run.mjs';\n"), /without first importing/);
  assert.match(leaks("import { settleProgram } from '../chain/program-runtime.mjs';\nimport './helpers/no-chain-env.mjs';\n"), /without first importing/);
  assert.equal(leaks("import './helpers/no-chain-env.mjs';\nimport { readLog } from '../chain/run.mjs';\n"), null);
  assert.equal(leaks('import { chainEnv } from "./helpers/chain-project.mjs";\nimport { readLog } from "../chain/run.mjs";\n'), null);
  assert.equal(leaks("import { test } from 'node:test';\n"), null);
});
