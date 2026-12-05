import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { project } from './helpers/backlog-fixture.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { critiquePath } from '../ops/socrates.mjs';
import { checkPanel } from '../ops/socrates_panel.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';

const cliPath = new URL('../ops/socrates.mjs', import.meta.url).pathname;
function fixture(t, { carbon = false, missing = [], failed = '', loggedOut = '' } = {}) {
  const p = project(t), bin = join(p.env.HOME, 'bin'), log = join(p.env.HOME, 'turns');
  mkdirSync(bin);
  let env = withoutOrbitEnv(p.env), homes;
  if (carbon) ({ env, homes } = fixtureActivation(p.main, p.env.HOME, { googleSub: true }));
  env = { ...withoutOrbitEnv(env), HOME: p.env.HOME, CODEX_HOME: p.env.HOME, PATH: `${bin}:/usr/bin:/bin`, LOG: log }; // path-allow: fixture CLIs only; git comes from the system
  env.PANEL_LOCK = carbon ? join(homes['google-sub'], '.gemini/antigravity-cli/panel-active') : join(p.env.HOME, 'panel-active');
  for (const reviewer of ['codex', 'claude', 'antigravity']) {
    const name = reviewer === 'antigravity' ? 'agy' : reviewer;
    if (missing.includes(reviewer)) { rmSync(join(bin, name), { force: true }); continue; }
    writeFileSync(join(bin, name), `#!${process.execPath}
const fs = require('fs'), path = require('path'), args = process.argv.slice(2);
if (args.includes('--version')) { console.log('1.5.24'); process.exit(0); }
if (args.includes('mcp')) { console.log('[]'); process.exit(0); }
${reviewer === 'codex' ? POLICY_STUB : ''}
if (args[0] === 'login' || args[0] === 'auth') process.exit(${reviewer === loggedOut ? 1 : 0});
const log = ${reviewer === 'antigravity' ? "path.join(process.env.HOME, '.gemini/antigravity-cli/panel-turns')" : 'process.env.LOG'};
fs.openSync(process.env.PANEL_LOCK, 'wx');
fs.appendFileSync(log, '${reviewer}\\n');
setTimeout(() => {
fs.unlinkSync(process.env.PANEL_LOCK);
if (${reviewer === failed}) { console.error('fixture turn failed'); process.exit(1); }
if ('${reviewer}' === 'antigravity') {
 const id = 'c13f1ece-6947-486b-ba5d-60607d34b230';
 console.log(JSON.stringify({event:'init', conversation_id:id, init:{model:'gemini-4-carbon-high',cwd:process.cwd(),permission_mode:'always-proceed'}}));
 console.log(JSON.stringify({event:'result', result:{conversation_id:id,status:'SUCCESS',response:'Carbon critique.'}}));
} else console.log(JSON.stringify(${reviewer === 'codex' ? "{type:'item.completed',item:{type:'agent_message',text:'Codex critique.'}}" : "{subtype:'success',result:'Claude critique.'}"}));
}, 50);
`, { mode: 0o755 });
  }
  const file = join(p.main, 'findings.md'); writeFileSync(file, '# Findings\nInitial finding.\n');
  const recordPath = critiquePath(file, 'panel', { main: p.main });
  const cli = (...args) => spawnExited(process.execPath, [cliPath, 'panel', ...(args[0] === 'check' ? [args.shift()] : []), '--file', file, '--context', p.main, ...args], { env, cwd: p.main, encoding: 'utf8' });
  const turns = () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
  return { ...p, file, recordPath, cli, turns, homes, record: () => readFileSync(recordPath, 'utf8') };
}

test('the Socrates panel runs codex, claude and antigravity once each and writes one record', { skip: process.platform !== 'darwin' }, t => {
  const f = fixture(t, { carbon: true });
  const result = f.cli();
  assert.equal(result.status, 0, result.stderr);
  for (const r of ['codex', 'claude', 'antigravity']) {
    assert.match(f.record(), new RegExp(`\\| ${r} \\| ran \\|`));
    assert.match(readFileSync(critiquePath(f.file, r, { main: f.main }), 'utf8'), /critique\./i);
  }
  assert.deepEqual(f.turns(), ['codex', 'claude']);
  assert.equal(readFileSync(join(f.homes['google-sub'], '.gemini/antigravity-cli/panel-turns'), 'utf8'), 'antigravity\n');
  const sha = createHash('sha256').update(readFileSync(f.file)).digest('hex');
  assert.ok(f.record().includes(`Document SHA-256: ${sha}`));
  assert.match(f.record(), /Profile SHA-256: [a-f0-9]{64}/);
  assert.match(f.record(), /\| antigravity \| ran \|  \| gemini-4-carbon-high \| \/usr\/bin\/sandbox-exec/);
});

test('a reviewer whose harness is missing is recorded unavailable and the panel still exits 0', t => {
  const f = fixture(t, { missing: ['claude', 'antigravity'] });
  const result = f.cli();
  assert.equal(result.status, 0, result.stderr);
  assert.match(f.record(), /\| claude \| unavailable \| claude executable is not on PATH/);
  assert.match(f.record(), /\| codex \| ran \|/);
  assert.deepEqual(f.turns(), ['codex']);
});

test('the panel record says at the top when Carbon was asked for and did not run', t => {
  const f = fixture(t, { missing: ['antigravity'] });
  assert.equal(f.cli().status, 0);
  assert.match(f.record(), /^# Socrates panel\n\*\*Carbon did not run:\*\* antigravity executable is not on PATH/);
});

test('a second panel pass on the same file needs --again with a reason', t => {
  const f = fixture(t);
  assert.equal(f.cli('--reviewers', 'claude').status, 0);
  const previous = f.record();
  assert.equal(f.cli('--reviewers', 'claude').status, 64);
  assert.equal(f.cli('--reviewers', 'claude', '--again', '   ').status, 64);
  assert.equal(f.cli('--reviewers', 'claude', '--again', 'no rewrite').status, 64);
  assert.deepEqual(f.turns(), ['claude']);
  writeFileSync(f.file, '# Findings\nRe-tested the boundary and changed the verdict.\n');
  const next = f.cli('--reviewers', 'claude', '--again', 'Re-tested boundary');
  assert.equal(next.status, 0, next.stderr);
  assert.match(f.record(), /Pass: 2\nAgain: Re-tested boundary/);
  assert.ok(f.record().includes(`Previous document SHA-256: ${previous.match(/Document SHA-256: (\w+)/)[1]}`));
  assert.deepEqual(f.turns(), ['claude', 'claude']);
});

test('the panel reports unavailable logins, failed turns, and exits 1 when none ran', t => {
  const f = fixture(t, { failed: 'claude', loggedOut: 'codex' });
  const result = f.cli('--reviewers', 'codex,claude');
  assert.equal(result.status, 1, result.stderr);
  assert.match(f.record(), /\| codex \| unavailable \| codex login unavailable/);
  assert.match(f.record(), /\| claude \| failed \| claude exited 1/);
  assert.deepEqual(f.turns(), ['claude']);
});

function completed(f, challenge = '| F1 | Accepted | findings.md | Re-tested the limit | codex | Claude saw no defect | The boundary needed a test |') {
  return '# Findings\n\n' + f.record().split('## Adversarial review')[1].replace(/^/, '## Adversarial review')
    .replace('| --- | --- | --- | --- | --- | --- | --- |', `| --- | --- | --- | --- | --- | --- | --- |\n${challenge}`)
    .replace('**Synthesis:**', `**Synthesis:** We accepted the tested boundary correction and rejected the unsupported alternatives; reviewers disagreed on scope.`);
}

test('panel check refuses a challenge without a disposition and a reason', t => {
  const f = fixture(t);
  assert.equal(f.cli('--reviewers', 'codex').status, 0);
  writeFileSync(f.file, completed(f, '| F1 | | findings.md | | codex | none | Missing boundary |'));
  const result = f.cli('check');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /F1 needs a unique ID, disposition, reason and challenge/);
});

test('panel check --require antigravity refuses a write-up whose Carbon row did not run', t => {
  const f = fixture(t, { missing: ['antigravity'] });
  assert.equal(f.cli().status, 0);
  writeFileSync(f.file, completed(f));
  const result = f.cli('check', '--require', 'antigravity');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /antigravity must have run on gemini-4-carbon-high/);
});

test('a write-up panel check accepts has the worked example adversarial-review shape', t => {
  const f = fixture(t);
  // The checker itself is platform independent. Model execution is exercised above on macOS.
  const record = '# Socrates panel\n\n| Reviewer | Status | Reason | Model | How it ran | Critique |\n| --- | --- | --- | --- | --- | --- |\n' +
    ['codex', 'claude', 'antigravity'].map(r => `| ${r} | ran | | ${r === 'antigravity' ? 'gemini-4-carbon-high' : 'fixture'} | read-only one turn | critique.md |`).join('\n');
  const writeup = '# Findings\n\n## Adversarial review\n\n' + record.split('\n\n')[1] + '\n\n| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |\n| --- | --- | --- | --- | --- | --- | --- |\n| F1 | Rejected | none | Evidence holds after re-test | antigravity, codex | Claude accepted the premise | Missing evidence |\n\n**Synthesis:** We rejected the claim after re-testing; the verdict holds despite the reviewers disagreeing.\n';
  mkdirSync(dirname(f.recordPath), { recursive: true });
  writeFileSync(f.recordPath, record); writeFileSync(f.file, writeup);
  const result = f.cli('check', '--require', 'antigravity');
  assert.equal(result.status, 0, result.stderr);
  for (const r of ['codex', 'claude', 'antigravity']) assert.match(writeup, new RegExp(`^\\| ${r} \\|`, 'm'));
  assert.match(writeup, /gemini-4-carbon-high/);
  assert.match(writeup, /accepted|rejected/);
  assert.match(writeup, /^\*\*Synthesis:\*\*/m);
});

test('panel check lists status mismatches, invented raisers and an empty synthesis', t => {
  const f = fixture(t, { missing: ['claude'] });
  assert.equal(f.cli('--reviewers', 'codex,claude').status, 0);
  const writeup = completed(f, '| F1 | Deferred | none | Later | claude | none | Missing evidence |')
    .replace('| claude | unavailable |', '| claude | ran |').replace(/\*\*Synthesis:\*\*[^\n]*/, '**Synthesis:**');
  const gaps = checkPanel(writeup, f.record());
  assert.ok(gaps.some(g => g.includes('claude status/model')));
  assert.ok(gaps.some(g => g.includes('Raised by')));
  assert.ok(gaps.some(g => g.includes('Synthesis')));
});

test('panel rejects duplicate reviewers and missing inputs before any turn', t => {
  const f = fixture(t);
  assert.equal(f.cli('--reviewers', 'codex,codex').status, 64);
  rmSync(f.file);
  assert.equal(f.cli().status, 64);
  assert.deepEqual(f.turns(), []);
});

test('panel check accepts No challenges and refuses a missing record', t => {
  const f = fixture(t);
  assert.equal(f.cli('--reviewers', 'codex').status, 0);
  writeFileSync(f.file, completed(f, 'No challenges.'));
  assert.equal(f.cli('check').status, 0);
  rmSync(f.recordPath);
  const result = f.cli('check');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot read panel record/);
});

test('a malformed previous panel record refuses before any model turn', t => {
  const f = fixture(t);
  mkdirSync(dirname(f.recordPath), { recursive: true });
  writeFileSync(f.recordPath, '');
  assert.equal(f.cli('--again', 'Rewrote the finding').status, 64);
  assert.deepEqual(f.turns(), []);
});
