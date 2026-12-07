import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { project } from './helpers/backlog-fixture.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { critiquePath } from '../ops/socrates.mjs';
import { checkPanel, extractHeadingDigests, normalizedBodyDigest, platformRequiredReviewers, tallyWriteup } from '../ops/socrates_panel.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';

const cliPath = new URL('../ops/socrates.mjs', import.meta.url).pathname;
const panelModuleUrl = new URL('../ops/socrates_panel.mjs', import.meta.url).href;
const profileModuleUrl = new URL('../ops/socrates_profile.mjs', import.meta.url).href;

function fixture(t, { carbon = false, google = false, missing = [], failed = '', failTurns = '', loggedOut = '', delayMs = 80, waitPeers = 1, doc = '# Findings\nInitial finding.\n', failQuotaModels = '', stanceSentinels = false } = {}) {
  const p = project(t), bin = join(p.env.HOME, 'bin'), log = join(p.env.HOME, 'turns'), callsLog = join(p.env.HOME, 'calls.jsonl');
  const activeDir = join(p.env.HOME, 'in-flight');
  mkdirSync(bin);
  mkdirSync(activeDir);
  let env = withoutOrbitEnv(p.env), homes;
  if (carbon || google) ({ env, homes } = fixtureActivation(p.main, p.env.HOME, { google, googleSub: carbon }));
  env = {
    ...withoutOrbitEnv(env),
    HOME: p.env.HOME,
    CODEX_HOME: p.env.HOME,
    PATH: `${bin}:/usr/bin:/bin`, // path-allow: fixture CLIs only; git comes from the system
    LOG: log,
    CALLS_LOG: callsLog,
    ACTIVE_DIR: activeDir,
    WAIT_PEERS: String(waitPeers),
    FAIL_QUOTA_MODELS: failQuotaModels,
    FAIL_TURNS: failTurns,
    ...(google ? { GEMINI_API_KEY: 'fixture-only' } : {}),
  };
  for (const reviewer of ['codex', 'claude', 'antigravity']) {
    const name = reviewer === 'antigravity' ? 'agy' : reviewer;
    if (missing.includes(reviewer)) { rmSync(join(bin, name), { force: true }); continue; }
    writeFileSync(join(bin, name), `#!${process.execPath}
const fs = require('fs'), path = require('path'), args = process.argv.slice(2);
if (args.includes('--version')) { console.log('1.5.24'); process.exit(0); }
if (args.includes('mcp')) { console.log('[]'); process.exit(0); }
${reviewer === 'codex' ? POLICY_STUB : ''}
if (args[0] === 'login' || args[0] === 'auth') process.exit(${reviewer === loggedOut ? 1 : 0});
const modelFlag = args.indexOf('${reviewer === 'codex' ? '-m' : '--model'}');
const model = modelFlag >= 0 ? args[modelFlag + 1] : null;
const input = '${reviewer}' === 'antigravity' ? '' : fs.readFileSync(0, 'utf8');
const promptText = '${reviewer}' === 'antigravity' ? (args[args.indexOf('-p') + 1] || '') : input;
const sysIdx = args.indexOf('--append-system-prompt-file');
const sysFile = sysIdx >= 0 ? args[sysIdx + 1] : null;
const sysText = sysFile && fs.existsSync(sysFile) ? fs.readFileSync(sysFile, 'utf8') : '';
const detectedStance = (promptText.includes('constructive review') || (sysFile && path.basename(path.dirname(sysFile)) === 'constructive')) ? 'constructive' : 'adversarial';
const turnKey = '${reviewer}/' + detectedStance;
const log = ${reviewer === 'antigravity' ? "path.join(process.env.HOME, '.gemini/antigravity-cli/panel-turns')" : 'process.env.LOG'};
const marker = path.join(process.env.ACTIVE_DIR, '${reviewer}-' + process.pid);
const targetPeers = Number(process.env.WAIT_PEERS || '1');
let concurrent = 1;
if ('${reviewer}' !== 'antigravity') {
  fs.writeFileSync(marker, String(Date.now()));
  concurrent = fs.readdirSync(process.env.ACTIVE_DIR).length;
}
fs.appendFileSync(log, '${reviewer}\\n');
const finish = () => {
  if ('${reviewer}' !== 'antigravity') {
    concurrent = Math.max(concurrent, fs.readdirSync(process.env.ACTIVE_DIR).length);
    fs.appendFileSync(process.env.CALLS_LOG, JSON.stringify({ reviewer: '${reviewer}', stance: detectedStance, model, args, input, sysFile, sysText, concurrent }) + '\\n');
    try { fs.unlinkSync(marker); } catch {}
  } else {
    fs.appendFileSync(path.join(process.env.HOME, '.gemini/antigravity-cli/panel-calls.jsonl'), JSON.stringify({ reviewer: 'antigravity', stance: detectedStance, model, prompt: promptText }) + '\\n');
  }
  const failQuota = (process.env.FAIL_QUOTA_MODELS || '').split(',').filter(Boolean);
  if (failQuota.includes(model)) {
    if ('${reviewer}' === 'claude') {
      console.log(JSON.stringify({ is_error: true, subtype: 'error', result: 'HTTP 429 rate_limit_error: period usage tokens exhausted' }));
    } else {
      console.error('HTTP 429 insufficient_quota: period token limit reached');
    }
    process.exit(1);
  }
  const failTurnList = (process.env.FAIL_TURNS || '').split(',').filter(Boolean);
  if (${reviewer === failed} || failTurnList.includes(turnKey)) { console.error('fixture turn failed: ' + turnKey); process.exit(1); }
  const sentinel = ${stanceSentinels} ? (' SENTINEL_' + '${reviewer}'.toUpperCase() + '_' + detectedStance.toUpperCase()) : '';
  if ('${reviewer}' === 'antigravity') {
    const id = 'c13f1ece-6947-486b-ba5d-60607d34b230';
    console.log(JSON.stringify({event:'init', conversation_id:id, init:{model:'gemini-4-carbon-high',cwd:process.cwd(),permission_mode:'always-proceed'}}));
    console.log(JSON.stringify({event:'result', result:{conversation_id:id,status:'SUCCESS',response:'Carbon critique.' + sentinel}}));
  } else console.log(JSON.stringify(${reviewer === 'codex'
    ? "{type:'item.completed',item:{type:'agent_message',text:'Codex critique from ' + model + '.' + sentinel}}"
    : "{subtype:'success',result:'Claude critique from ' + model + '.' + sentinel}"}));
};
const deadline = Date.now() + Math.max(${delayMs}, targetPeers > 1 ? 2500 : 0);
const poll = () => {
  if ('${reviewer}' !== 'antigravity') {
    concurrent = Math.max(concurrent, fs.readdirSync(process.env.ACTIVE_DIR).length);
    if (concurrent >= targetPeers && Date.now() >= deadline - (targetPeers > 1 ? 2400 : 0)) { setTimeout(finish, 40); return; }
  }
  if (Date.now() >= deadline) { finish(); return; }
  setTimeout(poll, 25);
};
setTimeout(poll, ${delayMs});
`, { mode: 0o755 });
  }
  const file = join(p.main, 'findings.md');
  writeFileSync(file, doc);
  const recordPath = critiquePath(file, 'panel', { main: p.main });
  const cli = (...args) => spawnExited(process.execPath, [cliPath, 'panel', ...(args[0] === 'check' ? [args.shift()] : []), '--file', file, '--context', p.main, ...args], { env, cwd: p.main, encoding: 'utf8' });
  const tallyCli = (...args) => spawnExited(process.execPath, [cliPath, 'panel', 'tally', ...args], { env, cwd: p.main, encoding: 'utf8' });
  const turns = () => { try { return readFileSync(log, 'utf8').trim().split('\n').filter(Boolean); } catch { return []; } };
  const calls = () => {
    let text;
    try { text = readFileSync(callsLog, 'utf8'); } catch { return []; }
    return text.split('\n').flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
  };
  return { ...p, env, file, recordPath, cli, tallyCli, turns, calls, homes, record: () => readFileSync(recordPath, 'utf8') };
}

test('the Socrates panel runs codex, claude and antigravity in parallel once each and writes one record with frontier seats', { skip: process.platform !== 'darwin' }, t => {
  const f = fixture(t, { carbon: true, delayMs: 50, waitPeers: 2 });
  const result = f.cli();
  assert.equal(result.status, 0, result.stderr);
  const record = f.record();
  for (const r of ['codex', 'claude', 'antigravity']) {
    assert.match(record, new RegExp(`\\| ${r} \\| ran \\|`));
    assert.match(readFileSync(critiquePath(f.file, r, { main: f.main }), 'utf8'), /critique/i);
  }
  assert.deepEqual([...f.turns()].sort(), ['claude', 'codex']);
  assert.ok(f.calls().some(c => c.concurrent >= 2), `expected codex and claude to overlap in parallel: ${JSON.stringify(f.calls().map(c => ({ r: c.reviewer, c: c.concurrent })))}`);
  assert.equal(readFileSync(join(f.homes['google-sub'], '.gemini/antigravity-cli/panel-turns'), 'utf8'), 'antigravity\n');
  const sha = createHash('sha256').update(readFileSync(f.file)).digest('hex');
  assert.ok(record.includes(`Document SHA-256: ${sha}`));
  assert.ok(record.includes(`Normalized body SHA-256: ${normalizedBodyDigest(readFileSync(f.file, 'utf8'))}`));
  assert.match(record, /Profile SHA-256: [a-f0-9]{64}/);
  assert.match(record, /\| codex \| ran \|  \| gpt-6\.2-astra \| codex exec, read-only, one turn, astra-62-high \|/);
  assert.match(record, /\| claude \| ran \|  \| claude-fable-5-1\[1m\] \| claude -p, read-only, one turn, fable-high \|/);
  assert.match(record, /\| antigravity \| ran \|  \| gemini-4-carbon-high \| \/usr\/bin\/sandbox-exec, scratch checkout, high effort, carbon-sub-high \|/);
});

test('panel runs codex and claude in parallel blinded to sibling .socrates-*.md critiques', t => {
  const f = fixture(t, { delayMs: 50, waitPeers: 2 });
  // Seed a sibling critique file in the reviews directory to confirm it is denied too.
  const priorSibling = critiquePath(f.file, 'other', { main: f.main });
  mkdirSync(dirname(priorSibling), { recursive: true });
  writeFileSync(priorSibling, '# Prior sibling critique\nSECRET_SIBLING_CRITIQUE\n');

  const result = f.cli('--reviewers', 'codex,claude');
  assert.equal(result.status, 0, result.stderr);
  const calls = f.calls();
  assert.equal(calls.length, 2);
  assert.ok(calls.some(c => c.concurrent >= 2), 'codex and claude ran concurrently via Promise.all');

  const codexCall = calls.find(c => c.reviewer === 'codex');
  const claudeCall = calls.find(c => c.reviewer === 'claude');
  const codexCritique = critiquePath(f.file, 'codex', { main: f.main });
  const claudeCritique = critiquePath(f.file, 'claude', { main: f.main });
  const panelRecord = f.recordPath;

  // Codex permission profile denies every sibling .socrates-*.md path.
  const fsWord = codexCall.args.find(a => a.startsWith('permissions.orbit_review.filesystem=')) ?? '';
  for (const denied of [codexCritique, claudeCritique, panelRecord, priorSibling]) {
    assert.ok(fsWord.includes(`${JSON.stringify(denied)}="deny"`), `codex must deny sibling ${denied}: ${fsWord}`);
  }
  // Claude --settings denies every sibling .socrates-*.md path.
  const settingsIdx = claudeCall.args.indexOf('--settings');
  assert.ok(settingsIdx >= 0, 'claude must receive --settings with blinding denials');
  const settings = JSON.parse(claudeCall.args[settingsIdx + 1]);
  for (const denied of [codexCritique, claudeCritique, panelRecord, priorSibling]) {
    assert.ok(settings.permissions.deny.includes(`Read(/${denied})`), `claude must deny sibling ${denied}`);
  }
  // Prompts explicitly instruct reviewers not to read sibling critiques.
  assert.match(codexCall.input, /do not read or reference any \.socrates-\*\.md/);
  assert.match(claudeCall.input, /do not read or reference any \.socrates-\*\.md/);
});

test('panel records runtime quota/429 fallback provenance in How it ran', t => {
  const f = fixture(t, { failQuotaModels: 'claude-fable-5-1[1m],gpt-6.2-astra', delayMs: 20 });
  const result = f.cli('--reviewers', 'codex,claude');
  assert.equal(result.status, 0, result.stderr);
  const record = f.record();
  assert.match(record, /\| claude \| ran \|  \| claude-opus-5-5\[1m\] \| claude -p, read-only, one turn, opus-high \(fallback from fable-high: .*429.*period usage tokens exhausted\)/);
  assert.match(record, /\| codex \| ran \|  \| gpt-6-astra \| codex exec, read-only, one turn, astra-high \(fallback from astra-62-high: .*429.*insufficient_quota/);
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

test('panel --require-all enforces platform-aware seats (3 on Darwin, codex+claude off Darwin) unless --allow-degraded is passed', async t => {
  assert.deepEqual(platformRequiredReviewers('darwin'), ['codex', 'claude', 'antigravity']);
  assert.deepEqual(platformRequiredReviewers('linux'), ['codex', 'claude']);

  // On Darwin without antigravity: --require-all exits 1 (still writes record), --allow-degraded exits 0 and records Degraded.
  const fFail = fixture(t, { missing: ['antigravity'], delayMs: 20 });
  if (process.platform === 'darwin') {
    const strict = fFail.cli('--require-all');
    assert.equal(strict.status, 1);
    assert.match(strict.stderr, /--require-all failed on darwin.*antigravity/);
    assert.ok(existsSync(fFail.recordPath), 'panel record is written even when --require-all fails');

    // Blank --allow-degraded refuses with 64.
    const blank = fFail.cli('--require-all', '--allow-degraded', '   ');
    assert.equal(blank.status, 64);

    // Explicit --allow-degraded succeeds after fresh file (or with --again after rewrite).
    const fDeg = fixture(t, { missing: ['antigravity'], delayMs: 20 });
    const degraded = fDeg.cli('--require-all', '--allow-degraded', 'Carbon billing depleted');
    assert.equal(degraded.status, 0, degraded.stderr);
    assert.match(fDeg.record(), /^Degraded: Carbon billing depleted$/m);

    // Full 3-seat panel passes --require-all on Darwin.
    const fAll = fixture(t, { carbon: true, delayMs: 20 });
    const okAll = fAll.cli('--require-all');
    assert.equal(okAll.status, 0, okAll.stderr);
  }

  // Off Darwin (platform: 'linux'): codex + claude satisfy --require-all while antigravity is recorded unavailable (non-darwin).
  const fLinux = fixture(t, { delayMs: 20 });
  const linuxRun = spawnExited(process.execPath, [
    '--input-type=module',
    '-e',
    `import { panelMain } from ${JSON.stringify(panelModuleUrl)};
     import { loadProfile } from ${JSON.stringify(profileModuleUrl)};
     const main = ${JSON.stringify(fLinux.main)}, file = ${JSON.stringify(fLinux.file)};
     const profile = loadProfile({ main });
     const project = { name: 'fixture', description: '', backlog: null, servers: {}, model: 'opus', reviewerServers: [] };
     process.exitCode = await panelMain(['--file', file, '--context', main, '--require-all'], {
       context: main, project, profile, socrates: {}, platform: 'linux',
     });`,
  ], { env: hermeticEnv(fLinux.env), cwd: fLinux.main, encoding: 'utf8' });
  assert.equal(linuxRun.status, 0, linuxRun.stderr);
  assert.match(fLinux.record(), /\| antigravity \| unavailable \| non-darwin: Carbon needs macOS sandbox-exec/);
  assert.match(fLinux.record(), /\| codex \| ran \|/);
  assert.match(fLinux.record(), /\| claude \| ran \|/);

  // checkPanel --require-all checks platform seats cleanly for darwin vs linux and honors allowDegraded.
  const twoSeatRecord = [
    '# Socrates panel',
    '',
    '| Reviewer | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- |',
    '| codex | ran |  | gpt-6.2-astra | codex exec, read-only, one turn, astra-62-high | c.md |',
    '| claude | ran |  | claude-fable-5-1[1m] | claude -p, read-only, one turn, fable-high | l.md |',
    '| antigravity | unavailable | non-darwin: Carbon needs macOS sandbox-exec | gemini-4-carbon-high | not run | a.md |',
  ].join('\n');
  const writeup = '# Spec\n\n## Adversarial review\n\n' + twoSeatRecord.split('\n\n')[1] + '\n\nNo challenges.\n\n**Synthesis:** Verified.\n';
  assert.deepEqual(checkPanel(writeup, twoSeatRecord, { requireAll: true, platform: 'linux' }), []);
  assert.ok(checkPanel(writeup, twoSeatRecord, { requireAll: true, platform: 'darwin' }).some(g => /antigravity must have run/.test(g)));
  assert.deepEqual(checkPanel(writeup, twoSeatRecord, { requireAll: true, allowDegraded: 'Carbon billing depleted', platform: 'darwin' }), []);
});

test('a second panel pass on the same file needs --again with a reason and rejects whitespace-only edits', t => {
  const f = fixture(t);
  assert.equal(f.cli('--reviewers', 'claude').status, 0);
  const previous = f.record();
  assert.equal(f.cli('--reviewers', 'claude').status, 64);
  assert.equal(f.cli('--reviewers', 'claude', '--again', '   ').status, 64);
  assert.equal(f.cli('--reviewers', 'claude', '--again', 'no rewrite').status, 64);
  // A 1-whitespace edit must also be refused by --again.
  writeFileSync(f.file, '# Findings\nInitial finding.   \n\n');
  assert.equal(f.cli('--reviewers', 'claude', '--again', 'added space').status, 64);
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

function completed(f, challenge = '| F1 | Accepted | findings.md | Re-tested the limit | codex | Claude saw no defect | The boundary needed a test |', body = '# Findings\n\n') {
  return body + f.record().split('## Adversarial review')[1].replace(/^/, '## Adversarial review')
    .replace('| --- | --- | --- | --- | --- | --- | --- |', `| --- | --- | --- | --- | --- | --- | --- |\n${challenge}`)
    .replace('**Synthesis:**', `**Synthesis:** We accepted the tested boundary correction and rejected the unsupported alternatives; reviewers disagreed on scope.`);
}

test('panel records normalized per-Heading SHA-256 digests and panel check defeats 1-whitespace edits on targeted headings', t => {
  const v1 = [
    '# Feature Spec',
    '',
    '## Architecture',
    'Uses serial polling over HTTP.',
    '',
    '```md',
    '## Not A Real Heading Inside Fence',
    '```',
    '',
    '## Risks',
    'No retry cap yet.',
    '',
  ].join('\n');
  const digests = extractHeadingDigests(v1);
  assert.deepEqual(digests.map(d => d.heading), ['Architecture', 'Risks']);

  const f = fixture(t, { doc: v1, delayMs: 20 });
  assert.equal(f.cli('--reviewers', 'codex').status, 0);
  const record = f.record();
  assert.match(record, /### Pre-review section digests/);
  for (const d of digests) {
    assert.ok(record.includes(`| ${d.heading} | ${d.sha256} |`), `record must include digest for ${d.heading}`);
  }

  // 1-whitespace edit on ## Architecture + pasting ## Adversarial review MUST FAIL both default check and --require-rewrite.
  const whitespaceOnly = v1.replace('Uses serial polling over HTTP.', 'Uses  serial   polling over HTTP.  \n\n');
  const pasted = completed(f, '| F1 | Accepted | ## Architecture | Switched to parallel wakeups | codex | None | Serial polling stalls |', `${whitespaceOnly}\n`);
  writeFileSync(f.file, pasted);
  const wsDefault = f.cli('check');
  assert.equal(wsDefault.status, 1, 'default check must reject unchanged targeted ## Heading');
  assert.match(wsDefault.stderr, /F1 targets ## Architecture whose normalized content digest is unchanged/);
  const wsStrict = f.cli('check', '--require-rewrite');
  assert.equal(wsStrict.status, 1, '--require-rewrite must reject 1-whitespace edit');
  assert.match(wsStrict.stderr, /F1 targets ## Architecture whose normalized content digest is unchanged/);

  // Rewriting Architecture alone while leaving Risks unchanged MUST FAIL when both are targeted.
  const partialRewrite = v1.replace('Uses serial polling over HTTP.', 'Runs reviewers in parallel with Promise.all.');
  writeFileSync(f.file, completed(f, '| F1 | Accepted | ## Architecture, Risks | Updated both | codex | None | Needed parallel + cap |', `${partialRewrite}\n`));
  const partialRes = f.cli('check', '--require-rewrite');
  assert.equal(partialRes.status, 1);
  assert.match(partialRes.stderr, /F1 targets ## Risks whose normalized content digest is unchanged/);

  // Accepted finding with `none` target MUST FAIL --require-rewrite.
  writeFileSync(f.file, completed(f, '| F1 | Accepted | none | Vague | codex | None | Missing target |', `${partialRewrite}\n`));
  const noTarget = f.cli('check', '--require-rewrite');
  assert.equal(noTarget.status, 1);
  assert.match(noTarget.stderr, /F1 is Accepted and must name concrete target/);

  // Accepted finding targeting a non-existent heading MUST FAIL.
  writeFileSync(f.file, completed(f, '| F1 | Accepted | ## Nonexistent Section | Made up | codex | None | Bad heading |', `${partialRewrite}\n`));
  const missingHeading = f.cli('check', '--require-rewrite');
  assert.equal(missingHeading.status, 1);
  assert.match(missingHeading.stderr, /does not exist in the document/);

  // Substantively rewriting ALL targeted headings PASSES both check and check --require-rewrite.
  const fullRewrite = partialRewrite.replace('No retry cap yet.', 'Caps retries at 2 attempts with quota fallback.');
  writeFileSync(f.file, completed(f, '| F1 | Accepted | ## Architecture, Risks | Rewrote architecture and added retry cap | codex | None | Needed parallel + cap |', `${fullRewrite}\n`));
  assert.equal(f.cli('check').status, 0);
  const okStrict = f.cli('check', '--require-rewrite');
  assert.equal(okStrict.status, 0, okStrict.stderr);
  assert.match(okStrict.stdout, /panel synthesis complete/);

  // Rejected finding targeting an unchanged heading PASSES --require-rewrite.
  writeFileSync(f.file, completed(f, '| F1 | Rejected | ## Risks | Verified safe | codex | None | Disagreed on risk |', `${v1}\n`));
  assert.equal(f.cli('check', '--require-rewrite').status, 0);
});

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

test('without --stances the panel record bytes are unchanged', async t => {
  const { loadProfile } = await import(profileModuleUrl);
  const doc = '# Findings\n\n## Scope\nInitial finding.\n';
  const f = fixture(t, { doc, delayMs: 20 });
  const result = f.cli('--reviewers', 'codex,claude');
  assert.equal(result.status, 0, result.stderr);
  const rawBytes = readFileSync(f.file);
  const docSha = createHash('sha256').update(rawBytes).digest('hex');
  const bodySha = normalizedBodyDigest(doc);
  const digests = extractHeadingDigests(doc);
  const prof = loadProfile({ main: f.main });
  const table = [
    '| Reviewer | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- |',
    `| codex | ran |  | gpt-6.2-astra | codex exec, read-only, one turn, astra-62-high | ${critiquePath(f.file, 'codex', { main: f.main })} |`,
    `| claude | ran |  | claude-fable-5-1[1m] | claude -p, read-only, one turn, fable-high | ${critiquePath(f.file, 'claude', { main: f.main })} |`,
  ].join('\n');
  const expected = [
    '# Socrates panel',
    '',
    `Document: ${f.file}`,
    `Document SHA-256: ${docSha}`,
    `Normalized body SHA-256: ${bodySha}`,
    `Profile: ${prof.name}`,
    `Profile SHA-256: ${prof.hash}`,
    'Pass: 1',
    '',
    table,
    '',
    '### Pre-review section digests',
    '',
    '| Heading | SHA-256 |',
    '| --- | --- |',
    ...digests.map(d => `| ${d.heading} | ${d.sha256} |`),
    '',
    'Paste the following section into the write-up and fill the challenge table and synthesis. Use No challenges. only when none were raised.',
    '',
    '## Adversarial review',
    '',
    table,
    '',
    '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '',
    '**Synthesis:**',
    '',
  ].join('\n');
  assert.equal(f.record(), expected);
});

test('panel --stances adversarial,constructive runs isolated turns per reviewer per stance with per-stance paths, profiles and blinding', t => {
  const f = fixture(t, { delayMs: 40, waitPeers: 4, stanceSentinels: true });
  // Seed a prior sibling critique to verify blinding covers existing and per-stance sibling paths.
  const priorSibling = critiquePath(f.file, 'prior', { main: f.main });
  mkdirSync(dirname(priorSibling), { recursive: true });
  writeFileSync(priorSibling, '# Prior\nSENTINEL_PRIOR_SIBLING\n');

  const result = f.cli('--reviewers', 'codex,claude', '--stances', 'adversarial,constructive');
  assert.equal(result.status, 0, result.stderr);

  const calls = f.calls();
  assert.equal(calls.length, 4, 'one turn per reviewer per stance (2 reviewers x 2 stances)');
  assert.ok(calls.some(c => c.concurrent >= 2), 'dual-stance turns run concurrently in parallel');

  const record = f.record();
  assert.match(record, /^Stances: adversarial, constructive$/m);
  assert.match(record, /^Profile \(adversarial\): default$/m);
  assert.match(record, /^Profile SHA-256 \(adversarial\): [a-f0-9]{64}$/m);
  assert.match(record, /^Profile \(constructive\): constructive$/m);
  assert.match(record, /^Profile SHA-256 \(constructive\): [a-f0-9]{64}$/m);
  assert.match(record, /^\| Reviewer \| Stance \| Status \| Reason \| Model \| How it ran \| Critique \|$/m);

  const sentinels = [
    'SENTINEL_CODEX_ADVERSARIAL',
    'SENTINEL_CODEX_CONSTRUCTIVE',
    'SENTINEL_CLAUDE_ADVERSARIAL',
    'SENTINEL_CLAUDE_CONSTRUCTIVE',
    'SENTINEL_PRIOR_SIBLING',
  ];
  const expectedStancePaths = ['codex', 'claude', 'antigravity'].flatMap(r =>
    ['adversarial', 'constructive'].map(stance => critiquePath(f.file, r, { main: f.main, stance })),
  );

  for (const reviewer of ['codex', 'claude']) {
    for (const stance of ['adversarial', 'constructive']) {
      const path = critiquePath(f.file, reviewer, { main: f.main, stance });
      assert.ok(existsSync(path), `expected critique written to ${path}`);
      const text = readFileSync(path, 'utf8');
      assert.ok(text.startsWith(`# Socrates (${reviewer}/${stance}) on findings.md\n`));
      assert.ok(text.includes(`SENTINEL_${reviewer.toUpperCase()}_${stance.toUpperCase()}`));
      assert.ok(record.includes(`| ${reviewer} | ${stance} | ran |`));
      assert.ok(record.includes(path));
    }
  }

  for (const call of calls) {
    // Isolation: no turn's prompt may contain any other turn's critique text or prior sibling.
    for (const s of sentinels) {
      assert.ok(!call.input.includes(s), `${call.reviewer}/${call.stance} prompt must not contain ${s}`);
    }
    assert.match(call.input, /do not read or reference any \.socrates-\*\.md/);
    if (call.reviewer === 'codex') {
      if (call.stance === 'adversarial') assert.match(call.input, /Is the problem real/);
      else assert.match(call.input, /What would make this work better/);
      const fsWord = call.args.find(a => a.startsWith('permissions.orbit_review.filesystem=')) ?? '';
      for (const denied of [...expectedStancePaths, f.recordPath, priorSibling]) {
        assert.ok(fsWord.includes(`${JSON.stringify(denied)}="deny"`), `codex/${call.stance} must deny ${denied}`);
      }
    } else {
      if (call.stance === 'adversarial') assert.match(call.sysText, /Is the problem real/);
      else assert.match(call.sysText, /What would make this work better/);
      const settings = JSON.parse(call.args[call.args.indexOf('--settings') + 1]);
      for (const denied of [...expectedStancePaths, f.recordPath, priorSibling]) {
        assert.ok(settings.permissions.deny.includes(`Read(/${denied})`), `claude/${call.stance} must deny ${denied}`);
      }
    }
  }

  // Repeat-pass rule (--again) still applies per document, not per stance.
  assert.equal(f.cli('--reviewers', 'codex', '--stances', 'constructive').status, 64);
  assert.equal(f.calls().length, 4, 'repeat pass without --again ran no turns');
});

test('panel --stances respects --profile for adversarial and project override for constructive', t => {
  const f = fixture(t, { delayMs: 20 });
  const advDir = join(f.main, '.orbit', 'socrates', 'strict');
  const conDir = join(f.main, '.orbit', 'socrates', 'constructive');
  mkdirSync(advDir, { recursive: true });
  mkdirSync(conDir, { recursive: true });
  writeFileSync(join(advDir, 'practices.md'), 'CUSTOM_ADVERSARIAL_METHOD: demand proof for every claim.');
  writeFileSync(join(conDir, 'practices.md'), 'CUSTOM_CONSTRUCTIVE_METHOD: propose a smaller first milestone.');

  const result = f.cli('--reviewers', 'codex,claude', '--profile', 'strict', '--stances', 'adversarial,constructive');
  assert.equal(result.status, 0, result.stderr);
  const record = f.record();
  assert.match(record, /^Profile \(adversarial\): strict$/m);
  assert.match(record, /^Profile \(constructive\): constructive$/m);
  const calls = f.calls();
  assert.match(calls.find(c => c.reviewer === 'codex' && c.stance === 'adversarial').input, /CUSTOM_ADVERSARIAL_METHOD/);
  assert.match(calls.find(c => c.reviewer === 'codex' && c.stance === 'constructive').input, /CUSTOM_CONSTRUCTIVE_METHOD/);
  assert.match(calls.find(c => c.reviewer === 'claude' && c.stance === 'adversarial').sysText, /CUSTOM_ADVERSARIAL_METHOD/);
  assert.match(calls.find(c => c.reviewer === 'claude' && c.stance === 'constructive').sysText, /CUSTOM_CONSTRUCTIVE_METHOD/);
});

test('panel --stances runs all 3 frontier reviewers per stance on darwin', { skip: process.platform !== 'darwin' }, t => {
  const f = fixture(t, { carbon: true, delayMs: 30, stanceSentinels: true });
  const result = f.cli('--stances', 'adversarial,constructive', '--require-all');
  assert.equal(result.status, 0, result.stderr);
  const record = f.record();
  for (const r of ['codex', 'claude', 'antigravity']) {
    for (const s of ['adversarial', 'constructive']) {
      assert.ok(record.includes(`| ${r} | ${s} | ran |`), `missing ran row for ${r}/${s}`);
      const p = critiquePath(f.file, r, { main: f.main, stance: s });
      assert.ok(readFileSync(p, 'utf8').includes(`SENTINEL_${r.toUpperCase()}_${s.toUpperCase()}`));
    }
  }
  const agyCalls = readFileSync(join(f.homes['google-sub'], '.gemini/antigravity-cli/panel-calls.jsonl'), 'utf8')
    .trim().split('\n').map(JSON.parse);
  assert.equal(agyCalls.length, 2);
  for (const call of agyCalls) {
    assert.ok(!call.prompt.includes('SENTINEL_'));
  }
});

test('panel rejects invalid, duplicate or check-time --stances before any turn', t => {
  const f = fixture(t, { delayMs: 20 });
  for (const bad of ['bogus', 'adversarial,adversarial', 'adversarial,unknown', 'adversarial,']) {
    const r = f.cli('--reviewers', 'codex', '--stances', bad);
    assert.equal(r.status, 64, bad);
    assert.match(r.stderr, /--stances must name distinct/);
  }
  assert.equal(f.cli('--reviewers', 'codex', '--stances').status, 64);
  assert.deepEqual(f.turns(), []);
  assert.equal(f.cli('check', '--stances', 'adversarial').status, 1);
});

test('dual-stance skeleton names <reviewer>/<stance> raisers and panel check accepts ran turns while refusing stances that did not run', t => {
  const doc = '# Design\n\n## Scope\nOriginal scope.\n';
  const f = fixture(t, { doc, delayMs: 20, failTurns: 'claude/constructive' });
  const run = f.cli('--reviewers', 'codex,claude', '--stances', 'adversarial,constructive');
  assert.equal(run.status, 0, run.stderr);
  const record = f.record();
  const skeleton = record.split('## Adversarial review')[1];
  assert.match(skeleton, /<reviewer>\/<stance>/);
  assert.match(skeleton, /codex\/adversarial/);
  assert.match(skeleton, /codex\/constructive/);
  assert.match(skeleton, /claude\/adversarial/);
  assert.doesNotMatch(skeleton.split('| ID |')[0].split('Name raisers')[1], /claude\/constructive/);

  const rewritten = doc.replace('Original scope.', 'Tightened scope with smaller first slice.');
  const challengeHeader = '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |\n| --- | --- | --- | --- | --- | --- | --- |';
  const withChallenges = (rows) => `${rewritten}\n## Adversarial review${skeleton}`
    .replace(challengeHeader, `${challengeHeader}\n${rows}`)
    .replace('**Synthesis:**', '**Synthesis:** Adopted constructive slice and adversarial check.');

  // Accepts <reviewer>/<stance> raisers for turns that ran.
  writeFileSync(f.file, withChallenges([
    '| F1 | Accepted | ## Scope | Tightened scope | codex/adversarial, codex/constructive | None | Scope too broad |',
    '| F2 | Rejected | none | Checked repository | claude/adversarial | None | Claim already verified |',
  ].join('\n')));
  const ok = f.cli('check', '--require-rewrite');
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /panel synthesis complete/);

  // Refuses a turn that failed (claude/constructive did not run).
  writeFileSync(f.file, withChallenges('| F1 | Accepted | ## Scope | Tightened scope | claude/constructive | None | Smaller slice |'));
  const failedStance = f.cli('check');
  assert.equal(failedStance.status, 1);
  assert.match(failedStance.stderr, /F1 Raised by must name only <reviewer>\/<stance> turns that ran/);

  // Refuses a bare reviewer name without /<stance> when stances were used.
  writeFileSync(f.file, withChallenges('| F1 | Accepted | ## Scope | Tightened scope | codex | None | Missing stance |'));
  const bareRaiser = f.cli('check');
  assert.equal(bareRaiser.status, 1);
  assert.match(bareRaiser.stderr, /F1 Raised by must name only <reviewer>\/<stance> turns that ran/);

  // Single-stance panel (--stances adversarial) refuses constructive raiser because that stance did not run.
  const fSingle = fixture(t, { doc, delayMs: 20 });
  assert.equal(fSingle.cli('--reviewers', 'codex', '--stances', 'adversarial').status, 0);
  const singleSkel = fSingle.record().split('## Adversarial review')[1];
  writeFileSync(fSingle.file, `${rewritten}\n## Adversarial review${singleSkel}`
    .replace(challengeHeader, `${challengeHeader}\n| F1 | Accepted | ## Scope | Adopted | codex/constructive | None | Unrun stance |`)
    .replace('**Synthesis:**', '**Synthesis:** Done.'));
  const unrunStance = fSingle.cli('check');
  assert.equal(unrunStance.status, 1);
  assert.match(unrunStance.stderr, /F1 Raised by must name only <reviewer>\/<stance> turns that ran/);

  // --require antigravity enforces every recorded stance for antigravity.
  const partialCarbonRecord = [
    '# Socrates panel',
    '',
    'Stances: adversarial, constructive',
    '',
    '| Reviewer | Stance | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| antigravity | adversarial | ran |  | gemini-4-carbon-high | sandbox-exec | a-adv.md |',
    '| antigravity | constructive | failed | fixture fail | gemini-4-carbon-high | not run | a-con.md |',
  ].join('\n');
  const partialCarbonDoc = `# Design\n\n## Adversarial review\n\n${partialCarbonRecord.split('\n\n')[2]}\n\nNo challenges.\n\n**Synthesis:** Checked.\n`;
  assert.ok(checkPanel(partialCarbonDoc, partialCarbonRecord, ['antigravity']).some(g => /antigravity\/constructive must have run on gemini-4-carbon-high/.test(g)));
});

test('tallyWriteup counts per-stance dispositions, deduplicates same-stance reviewers, counts both-stance overlap, and skips unsynthesised write-ups', () => {
  const dualRecord = [
    '# Socrates panel',
    '',
    'Stances: adversarial, constructive',
    '',
    '| Reviewer | Stance | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| codex | adversarial | ran |  | gpt-6.2-astra | one turn | a.md |',
    '| codex | constructive | ran |  | gpt-6.2-astra | one turn | b.md |',
    '| claude | adversarial | ran |  | claude-fable-5-1[1m] | one turn | c.md |',
    '| claude | constructive | ran |  | claude-fable-5-1[1m] | one turn | d.md |',
  ].join('\n');
  const legacyRecord = [
    '# Socrates panel',
    '',
    '| Reviewer | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- |',
    '| codex | ran |  | gpt-6.2-astra | one turn | a.md |',
  ].join('\n');

  const doc = [
    '# Note',
    '',
    '## Adversarial review',
    '',
    '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| F1 | Accepted | ## Scope | Fixed | codex/adversarial | None | Boundary bug |',
    '| F2 | Accepted | ## Scope | Smaller v1 | claude/constructive | None | Trim first slice |',
    '| F3 | Accepted | ## API | Reused helper | codex/adversarial, claude/constructive | None | Existing helper under-used |',
    '| F4 | Rejected | none | Checked code | codex/adversarial, claude/adversarial | None | Not a defect |',
    '| F5 | Deferred | none | Later | codex/constructive | None | Optional metric |',
    '',
    '**Synthesis:** Accepted F1-F3, rejected F4, deferred F5.',
  ].join('\n');

  const tallied = tallyWriteup(doc, dualRecord);
  assert.equal(tallied.kind, 'counted');
  assert.equal(tallied.challenges, 5);
  assert.deepEqual(tallied.stances.adversarial, { accepted: 2, rejected: 1, deferred: 0, total: 3 });
  assert.deepEqual(tallied.stances.constructive, { accepted: 2, rejected: 0, deferred: 1, total: 3 });
  assert.deepEqual(tallied.both, { accepted: 1, rejected: 0, deferred: 0, total: 1 });

  assert.equal(tallyWriteup(doc, legacyRecord).kind, 'ignored');
  assert.equal(tallyWriteup('# Note\nNo review section yet.\n', dualRecord).kind, 'skipped');
  assert.equal(tallyWriteup('# Note\n\n## Adversarial review\n\nNo challenges.\n\n**Synthesis:**\n', dualRecord).kind, 'skipped');
  const zeroClean = tallyWriteup('# Note\n\n## Adversarial review\n\nNo challenges.\n\n**Synthesis:** Verified clean.\n', dualRecord);
  assert.equal(zeroClean.kind, 'counted');
  assert.equal(zeroClean.challenges, 0);
});

test('socrates panel tally --dir aggregates dual-stance write-ups, lists unsynthesised write-ups as skipped, and refuses bad dirs', t => {
  const f = fixture(t, { delayMs: 20 });
  const dir = join(f.main, 'notes');
  mkdirSync(join(dir, 'nested'), { recursive: true });

  const dualRecord = (docPath) => [
    '# Socrates panel',
    '',
    `Document: ${docPath}`,
    'Stances: adversarial, constructive',
    '',
    '| Reviewer | Stance | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| codex | adversarial | ran |  | gpt-6.2-astra | one turn | c-adv.md |',
    '| codex | constructive | ran |  | gpt-6.2-astra | one turn | c-con.md |',
    '| claude | adversarial | ran |  | claude-fable-5-1[1m] | one turn | l-adv.md |',
    '| claude | constructive | ran |  | claude-fable-5-1[1m] | one turn | l-con.md |',
  ].join('\n');

  const legacyRecord = (docPath) => [
    '# Socrates panel',
    '',
    `Document: ${docPath}`,
    '',
    '| Reviewer | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- |',
    '| codex | ran |  | gpt-6.2-astra | one turn | c.md |',
  ].join('\n');

  // 1. Synthesised dual-stance write-up A
  const noteA = join(dir, 'a.md');
  writeFileSync(noteA, [
    '# Note A',
    '',
    '## Adversarial review',
    '',
    '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| F1 | Accepted | ## Scope | Fixed | codex/adversarial | None | Defect |',
    '| F2 | Rejected | none | Checked | claude/constructive | None | Alternative |',
    '| F3 | Deferred | none | Later | codex/adversarial, claude/constructive | None | Overlap |',
    '',
    '**Synthesis:** Weighted both stances.',
  ].join('\n'));
  writeFileSync(join(dir, 'a.socrates-panel.md'), dualRecord(noteA));
  writeFileSync(join(dir, 'a.socrates-codex-adversarial.md'), '# Critique\n');

  // 2. Synthesised dual-stance write-up B in nested folder (constructive-only accepted + both accepted)
  const noteB = join(dir, 'nested', 'b.md');
  writeFileSync(noteB, [
    '# Note B',
    '',
    '## Adversarial review',
    '',
    '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| F1 | Accepted | ## API | Simpler | codex/constructive | None | Smaller v1 |',
    '| F2 | Accepted | ## API | Reused | claude/adversarial, codex/constructive | None | Reuse existing |',
    '',
    '**Synthesis:** Adopted both improvements.',
  ].join('\n'));
  writeFileSync(join(dir, 'nested', 'b.socrates-panel.md'), dualRecord(noteB));

  // 3. Unsynthesised dual-stance write-up C (no ## Adversarial review) -> must be listed as skipped, never counted as zero
  const noteC = join(dir, 'c-unsynthesised.md');
  writeFileSync(noteC, '# Note C\nDraft only.\n');
  writeFileSync(join(dir, 'c-unsynthesised.socrates-panel.md'), dualRecord(noteC));

  // 4. Unsynthesised dual-stance write-up D (empty **Synthesis:**) -> must be listed as skipped
  const noteD = join(dir, 'd-empty-synth.md');
  writeFileSync(noteD, '# Note D\n\n## Adversarial review\n\n| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |\n| --- | --- | --- | --- | --- | --- | --- |\n\n**Synthesis:**\n');
  writeFileSync(join(dir, 'd-empty-synth.socrates-panel.md'), dualRecord(noteD));

  // 5. Legacy single-stance write-up E -> must be ignored (neither counted nor skipped)
  const noteE = join(dir, 'e-legacy.md');
  writeFileSync(noteE, '# Note E\nLegacy draft.\n');
  writeFileSync(join(dir, 'e-legacy.socrates-panel.md'), legacyRecord(noteE));

  // 6. Plain note with no panel record -> ignored
  writeFileSync(join(dir, 'f-plain.md'), '# Plain\n');

  const jsonRun = f.tallyCli('--dir', dir, '--json');
  assert.equal(jsonRun.status, 0, jsonRun.stderr);
  const data = JSON.parse(jsonRun.stdout);
  assert.deepEqual(data.writeups, [noteA, noteB]);
  assert.deepEqual(data.skipped.map(s => s.path), [noteC, noteD]);
  assert.equal(data.challenges, 5);
  assert.deepEqual(data.stances.adversarial, { accepted: 2, rejected: 0, deferred: 1, total: 3 });
  assert.deepEqual(data.stances.constructive, { accepted: 2, rejected: 1, deferred: 1, total: 4 });
  assert.deepEqual(data.both, { accepted: 1, rejected: 0, deferred: 1, total: 2 });

  // Human-readable output prints per-stance table, both-stances overlap, skipped paths, and quality caveat.
  const textRun = f.tallyCli('--dir', dir);
  assert.equal(textRun.status, 0, textRun.stderr);
  assert.match(textRun.stdout, /\| adversarial \| 2 \| 0 \| 1 \| 3 \|/);
  assert.match(textRun.stdout, /\| constructive \| 2 \| 1 \| 1 \| 4 \|/);
  assert.match(textRun.stdout, /Both stances: 2 \(Accepted: 1, Rejected: 0, Deferred: 1\)/);
  assert.ok(textRun.stdout.includes(noteC));
  assert.ok(textRun.stdout.includes(noteD));
  assert.match(textRun.stdout, /not a measure of quality/i);

  // Checkout-based .orbit/reviews discovery works end-to-end with a real panel --stances run.
  assert.equal(f.cli('--reviewers', 'codex', '--stances', 'adversarial,constructive').status, 0);
  const checkoutTally = f.tallyCli('--dir', f.main, '--json');
  assert.equal(checkoutTally.status, 0, checkoutTally.stderr);
  const checkoutData = JSON.parse(checkoutTally.stdout);
  assert.ok(checkoutData.skipped.some(s => s.path === f.file), 'unsynthesised checkout doc found via .orbit/reviews and listed as skipped');

  // Failure modes: missing --dir, nonexistent dir, file path instead of dir, unknown flag.
  assert.equal(f.tallyCli().status, 64);
  assert.equal(f.tallyCli('--dir', join(f.main, 'does-not-exist')).status, 64);
  assert.equal(f.tallyCli('--dir', noteA).status, 64);
  assert.equal(f.tallyCli('--dir', dir, '--bogus').status, 64);
});
