// What Morse may rely on a session for, per client version (lib/morse/capabilities.mjs; `orbit morse capabilities` in
// ops/morse.mjs; docs/MORSE.md, "Harness capabilities"): a qualification recorded for one client version does not count
// for another, and an unprobed row names the probe that qualifies it. The command runs as a child process against a
// fixture `claude` on PATH. No model call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { capability, probeCommand, readQualifications, recordQualification, supported } from '../lib/morse/capabilities.mjs';

const CLI = join(fileURLToPath(new URL('..', import.meta.url)), 'ops', 'morse.mjs');
const OLD = '2.1.300 (Claude Code)', NEW = '2.1.400 (Claude Code)';

function project(t, version) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-caps-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repo = join(base, 'repo'), home = join(base, 'home'), bin = join(base, 'bin');
  for (const d of [repo, home, bin]) mkdirSync(d, { recursive: true });
  execFileSync('git', ['init', '-q', repo]); hermeticGit(repo);
  writeFileSync(join(bin, 'claude'), `#!${process.execPath}\nif (process.argv[2] !== '--version') process.exit(2);\nconsole.log(${JSON.stringify(version)});\n`, { mode: 0o755 });
  const inherited = withoutOrbitEnv();
  const env = { ...inherited, HOME: home, PATH: [bin, inherited.PATH].join(delimiter) };
  delete env.ORBIT_CLAUDE_VERSION;
  return { repo, home, env };
}

const caps = (p, args = []) => {
  const r = spawnExited(process.execPath, [CLI, 'capabilities', '--harness', 'claude', ...args], { cwd: p.repo, env: p.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};
const cell = (rows, mode, name) => rows.find((r) => r.mode === mode).capabilities.find((c) => c.capability === name);

test('a qualification is for one client version', (t) => {
  const p = project(t, NEW);
  recordQualification({ harness: 'claude', mode: 'interactive', capability: 'answer', version: OLD, evidence: 'observed on the old client', source: 'probe', home: p.home });
  const { rows } = JSON.parse(caps(p, ['--json']));
  assert.equal(rows.find((r) => r.mode === 'interactive').version, NEW, 'the standing is the installed client\'s');
  const answer = cell(rows, 'interactive', 'answer');
  assert.deepEqual([answer.status, answer.supported, answer.probe], ['unprobed', false, 'orbit morse probe claude answer'], 'the old version\'s probe does not count');
  assert.match(answer.fallback, /qualify it for claude 2\.1\.400 \(Claude Code\) with `orbit morse probe claude answer`/);
  assert.equal(cell(rows, 'headless', 'pause').probe, 'orbit morse probe claude pause --mode headless');
  assert.equal(cell(rows, 'headless', 'continue').probe, null, 'no probe drives a continue: it says so');
  const text = caps(p);
  assert.match(text, /^claude interactive \(2\.1\.400 \(Claude Code\)\): .*answer=unprobed/m);
  assert.match(text, /^ {2}answer: unprobed for 2\.1\.400 \(Claude Code\); run `orbit morse probe claude answer`$/m);
  assert.match(text, /^ {2}continue: unprobed for .*; no probe runs it; `orbit morse qualify` records one by hand$/m);
  assert.equal(cell(JSON.parse(caps(p, ['--json', '--version', OLD])).rows, 'interactive', 'answer').status, 'probed', '--version reads another version\'s standing');

  const same = project(t, OLD);
  recordQualification({ harness: 'claude', mode: 'interactive', capability: 'answer', version: OLD, evidence: 'observed', source: 'probe', home: same.home });
  const probed = cell(JSON.parse(caps(same, ['--json'])).rows, 'interactive', 'answer');
  assert.deepEqual([probed.status, probed.supported, probed.evidence], ['probed', true, 'observed']);
  assert.doesNotMatch(caps(same), /answer: unprobed/);
});

test('an unreadable client version leaves every documented capability unprobed', (t) => {
  const p = project(t, OLD);
  writeFileSync(join(p.env.PATH.split(delimiter)[0], 'claude'), `#!${process.execPath}\nprocess.exit(1);\n`, { mode: 0o755 });
  recordQualification({ harness: 'claude', mode: 'interactive', capability: 'answer', version: OLD, evidence: 'observed', home: p.home });
  const { rows } = JSON.parse(caps(p, ['--json']));
  assert.equal(rows[0].version, null);
  assert.equal(cell(rows, 'interactive', 'answer').status, 'unprobed', 'an unknown version matches no recorded probe');
  assert.match(caps(p), /^claude interactive \(version unknown\)/m);
});

test('probeCommand names a probe only for a documented capability a probe drives', (t) => {
  assert.equal(probeCommand('claude', 'interactive', 'wake'), 'orbit morse probe claude wake');
  assert.equal(probeCommand('claude', 'headless', 'answer'), null, 'qualified already');
  assert.equal(probeCommand('codex', 'app-server', 'answer'), 'orbit morse probe codex answer', 'app-server is the mode a Codex probe runs in by default');
  assert.equal(probeCommand('codex', 'app-server', 'continue'), null, 'documented, but no probe drives it');
  assert.equal(probeCommand('claude', 'app-server', 'answer'), null);
  assert.equal(capability('claude', 'interactive', 'notice').probe, null);
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'morse-caps-home-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  recordQualification({ harness: 'claude', mode: 'interactive', capability: 'wake', version: NEW, evidence: 'typed', home });
  const [row] = readQualifications(home);
  assert.equal(row.source, 'operator', '`orbit morse qualify` records typed evidence as the operator\'s');
  assert.ok(supported('claude', 'interactive', { version: NEW, probes: [row] }).includes('wake'));
  assert.ok(!supported('claude', 'interactive', { version: OLD, probes: [row] }).includes('wake'));
});
