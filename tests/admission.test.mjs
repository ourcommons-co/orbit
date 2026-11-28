import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { admissionProblem, admit, liveRuns } from '../lib/admission.mjs';

test('admission enforces one live headless run per task and respects ORBIT_ADMISSION_CEILING', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'orbit-admission-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const runDir = join(root, 't-alpha-run1');
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({ id: 't-alpha-run1', task: 'T-ALPHA', pid: 4242, started: '2026-11-28T00:00:00Z' }));
  const probe = (pid) => (pid === 4242 ? `node monitor ${runDir}` : null);

  assert.equal(liveRuns(root, { probe }).length, 1);
  assert.match(admissionProblem({ task: 'T-ALPHA', root, probe }), /already has a live headless run/);
  assert.equal(admissionProblem({ task: 'T-BETA', root, ceiling: 2, probe }), null);
  assert.match(admissionProblem({ task: 'T-BETA', root, ceiling: 1, probe }), /ceiling is 1/);

  const unchecked = admit({ task: 'T-ALPHA', root, env: {}, probe });
  assert.equal(unchecked.checked, false);
  unchecked.release();

  assert.throws(() => admit({ task: 'T-ALPHA', root, env: { ORBIT_ADMISSION_BY: 'drain' }, probe }), /admission refused for drain/);
  const ok = admit({ task: 'T-BETA', root, env: { ORBIT_ADMISSION_BY: 'drain', ORBIT_ADMISSION_CEILING: '2' }, probe });
  assert.equal(ok.checked, true);
  ok.release();

  // Once exit.json exists, the run is no longer live.
  writeFileSync(join(runDir, 'exit.json'), JSON.stringify({ code: 0 }));
  assert.equal(liveRuns(root, { probe }).length, 0);
  assert.equal(admissionProblem({ task: 'T-ALPHA', root, ceiling: 1, probe }), null);
});
