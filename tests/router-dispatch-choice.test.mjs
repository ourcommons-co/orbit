import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { fixtureActivation, practicalFixture } from './helpers/practical-router.mjs';
import { routerProject } from './helpers/router-site.mjs';
import { zshFixture } from './helpers/backlog-zsh-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import * as choiceModule from '../ops/router_dispatch_choice.mjs';
import { geminiResumePlan, geminiResumePreview, recommendation, routingAvailable } from '../ops/router_dispatch_choice.mjs';
import { activationFile } from '../lib/router/activation.mjs';
import { appendGateRecord, gateRecord, gateStore } from '../lib/router/gates.mjs';
import { POLICY_VERSION, PROFILES } from '../lib/router/profiles.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { FILE_STORE } from '../lib/antigravity-adapter.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const ID = 'T-FIXTURE00001';
function setup(t, overrides = {}) {
  const f = practicalFixture(t);
  const row = { id: ID, status: 'TODO', owner: 'agent', depends_on: [], kind: 'feature', points: 3,
    title: 'Implement a bounded feature', acceptance_criteria: [{ id: 'AC1', text: 'Pass acceptance', check: { command: 'node --test', expected_exit: 0 } }], ...overrides };
  writeFileSync(join(f.root, 'bin/backlog'), `#!/usr/bin/env node\nconsole.log(JSON.stringify({ok:true,data:process.argv[2]==='show'?${JSON.stringify(row)}:[]}));\n`, { mode: 0o755 });
  const procs = join(f.root, 'procs.json'); writeFileSync(procs, '[]');
  Object.assign(f.env, { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(f.root, 'sessions'), OPS_CLAUDE_PROJECTS: join(f.root, 'projects') });
  const cache = join(f.env.HOME, '.cache/orbit'); mkdirSync(cache, { recursive: true });
  writeFileSync(join(cache, 'claude-rate-limits.json'), JSON.stringify({ at: Date.now(), rate_limits: { five_hour: { used_percentage: 10 } } }));
  return f;
}

test('chooser recommendation reads the real task and policy without launching or reserving paid work', t => {
  const f = setup(t), budget = join(f.env.HOME, '.orbit/router/paid-usage.json');
  const before = existsSync(budget) ? readFileSync(budget, 'utf8') : null;
  assert.match(recommendation(f.root, ID, { env: f.env }), /(?:gpt-|claude-|Beam).+ · (?:none|low|medium|high)/);
  assert.equal(existsSync(budget) ? readFileSync(budget, 'utf8') : null, before);
  assert.equal(existsSync(join(f.root, '.orbit/dispatch')), false);
  assert.equal(existsSync(join(f.root, '.orbit/router/ledger-request.json')), false);
});

function previewChoice(f) {
  const [model, effort] = recommendation(f.root, ID, { env: f.env }).split(' · ');
  const { harness } = PROFILES.find(p => p.model === model && p.effort === effort);
  const label = { codex: 'Codex', claude: 'Claude', mirror: 'Beam (Mirror)', antigravity: 'Gemini (via Antigravity)' }[harness];
  return { harness, label, model, effort };
}

const guardEvidence = 'project guard not proven; waiting on live denial test';

test('chooser names the blocking gate, its verdict and recorded evidence', t => {
  const f = setup(t), { harness, label, model, effort } = previewChoice(f);
  appendGateRecord(f.root, gateRecord({ gate: 'G1', verdict: 'inconclusive', evidence: guardEvidence,
    surface: harness, expires: '2099-01-01' }));
  assert.throws(() => recommendation(f.root, ID, { env: f.env }), ({ message }) => {
    for (const part of [label, model, effort, 'G1 inconclusive', guardEvidence]) assert.ok(message.includes(part), message);
    assert.doesNotMatch(message, /G[234]/);
    return true;
  });
});

test('chooser names missing and expired gates and leaves excepted gates out', t => {
  const f = setup(t), { harness } = previewChoice(f);
  const preview = () => recommendation(f.root, ID, { env: f.env });
  writeFileSync(gateStore(f.root), '');
  assert.throws(preview, ({ message }) => message.includes('G1 missing') && !/G[234]/.test(message));

  const pass = gateRecord({ gate: 'G1', verdict: 'pass', surface: 'another-harness', evidence: 'other check', expires: '2099-01-01' });
  appendGateRecord(f.root, pass);
  assert.throws(preview, /G1 recorded for another-harness \(pass\).*other check/);

  appendGateRecord(f.root, gateRecord({ gate: 'G1', verdict: 'pass', surface: harness, evidence: 'old check',
    now: Date.parse('2000-01-01'), expires: '2000-01-02' }));
  appendGateRecord(f.root, gateRecord({ gate: 'G2', verdict: 'fail', surface: harness, evidence: 'comparison failed', expires: '2099-01-01' }));
  assert.throws(preview, ({ message }) => {
    assert.match(message, /G1 expired 2000-01-02.*old check/);
    assert.match(message, /G2 fail.*comparison failed/);
    assert.doesNotMatch(message, /G[34]/);
    return true;
  });
});

test('chooser row shows the short gate reason and stderr the full line', t => {
  const f = setup(t), { harness, label, model, effort } = previewChoice(f);
  const evidence = `\x1b[31m${guardEvidence}\x1b[0m\n${'more evidence '.repeat(15).trimEnd()}`;
  appendGateRecord(f.root, gateRecord({ gate: 'G1', surface: harness, verdict: 'inconclusive', evidence, expires: '2099-01-01' }));
  const args = [join(ROOT, 'ops/router_dispatch_choice.mjs'), f.root, ID];
  const r = spawnExited(process.execPath, args, { env: f.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, `unavailable: ${label} G1 inconclusive\n`);
  assert.ok(r.stdout.trimEnd().length <= 160);
  assert.equal(r.stderr, `router: Automatic recommendation unavailable for ${label} / ${model} (${effort}) — G1 inconclusive. ${guardEvidence} ${'more evidence '.repeat(15).trimEnd()}\n`);
  assert.equal(spawnExited(process.execPath, [...args, '--check'], { env: f.env }).status, 0);
});

test('chooser reports unavailable for inactive or expired routing, and check refuses it', t => {
  const f = setup(t), file = activationFile(f.root, f.env), r = JSON.parse(readFileSync(file));
  r.expires_at = '2000-01-01'; writeFileSync(file, JSON.stringify(r));
  assert.throws(() => routingAvailable(f.root, { env: f.env }), /expired/);
  const args = [join(ROOT, 'ops/router_dispatch_choice.mjs'), f.root, ID];
  const preview = spawnExited(process.execPath, args, { env: f.env, encoding: 'utf8' });
  assert.equal(preview.stdout.trim(), 'recommendation unavailable');
  assert.equal(spawnExited(process.execPath, [...args, '--check'], { env: f.env }).status, 1);
});

test('chooser preview refuses what the launch would refuse', t => {
  const f = setup(t, { owner: 'x'.repeat(5000) });
  const input = join(f.root, 'input.json');
  const launch = spawnExited(join(ROOT, 'bin/orbit'), ['router', 'request', ID, '--role', 'implement', '--out', input,
    '--boundary', 'headless', '--ledger-cached', '--tool', 'shell', '--permission', 'workspace-write'],
  { cwd: f.root, env: f.env, encoding: 'utf8', timeout: 30_000 });
  assert.equal(launch.status, 2);
  assert.match(launch.stderr, /request\.task\.owner: text exceeds 4096 characters/);
  assert.equal(existsSync(input), false);
  const preview = spawnExited(process.execPath, [join(ROOT, 'ops/router_dispatch_choice.mjs'), f.root, ID],
    { env: f.env, encoding: 'utf8', timeout: 30_000 });
  assert.equal(preview.stdout.trim(), 'recommendation unavailable');
  assert.match(preview.stderr, /request\.task\.owner: text exceeds 4096 characters/);
});

const NO_ZSH = spawnExited('sh', ['-c', 'command -v zsh']).status !== 0;
test('existing chooser includes Orbit and selecting it uses the headless path; cancellation launches nothing', { skip: NO_ZSH }, t => {
  const f = zshFixture(t);
  // Node is a process boundary: the separate tests above exercise the production preview.
  const script = `
_task_select() { print 'T-FIXTURE00001\\tFixture'; }
_backlog_guard() { print 'dispatch\\t\\t'; }
node() { if [[ $1 == *router_dispatch_choice.mjs ]]; then if [[ $4 == --check ]]; then [[ $UNAVAILABLE != 1 ]]; else print 'gpt-6.1-sol · medium'; fi; else command node "$@"; fi; }
_task_headless() { print -r -- "headless:$1:$2:$3:$4:$5"; }
ops_fzf() { local choices=$(cat); print -r -- "$choices" >&2; [[ $CANCEL == 1 ]] || print 'orbit-auto\\tLet Orbit decide'; }
_task_pick
`;
  const r = f.run(script);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /Let Orbit decide \(gpt-6.1-sol · medium\)/);
  assert.match(r.stderr, /Claude, background/); assert.match(r.stderr, /Codex, new tab/); assert.match(r.stderr, /Beam \(Mirror\)/);
  assert.match(r.stdout, /headless:T-FIXTURE00001:codex:::decide$/m, 'only this row lets the decision choose the harness; Codex is its fallback');
  assert.doesNotMatch(f.run(script, { CANCEL: '1' }).stdout, /headless:/);
  assert.doesNotMatch(f.run(script, { UNAVAILABLE: '1' }).stdout, /headless:/);
  assert.doesNotMatch(f.run(script.replace("print 'dispatch\\t\\t'", "print 'refuse\\tblocked\\t'")).stdout, /headless:/);
});


// BF-MX3WI4TYVTEF: DeepSeek is retired, so the chooser offers no DeepSeek row and has no DeepSeek preview mode.
test('the chooser has no DeepSeek preview', () => {
  assert.equal(Object.hasOwn(choiceModule, 'deepseekPreview'), false);
  assert.doesNotMatch(readFileSync(new URL('../ops/router_dispatch_choice.mjs', import.meta.url), 'utf8'), /deepseek/i);
});

test('the chooser offers no DeepSeek row', { skip: NO_ZSH }, t => {
  const f = zshFixture(t);
  const r = f.run(`
_task_select() { print 'T-FIXTURE00001\\tFixture'; }
_backlog_guard() { print 'dispatch\\t\\t'; }
node() { if [[ $1 == *router_dispatch_choice.mjs ]]; then print 'unavailable'; else command node "$@"; fi; }
_task_headless() { print -r -- "headless:$1:$2:$3:$4:$5:$6"; }
ops_fzf() { local choices=$(cat); print -r -- "$choices" >&2; }
_task_pick
`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /Gemini \(via Antigravity\), headless/);
  assert.doesNotMatch(r.stderr, /DeepSeek/);
  assert.doesNotMatch(r.stdout, /headless:/, 'nothing chosen, nothing dispatched');
});

test('the chooser offers Gemini with its readiness', t => {
  const { root, dir } = routerProject(t, { mode: 'automatic', policy: POLICY_VERSION });
  const { env, record } = fixtureActivation(root, dir, { google: true });
  const config = join(root, '.orbit/config.json');
  writeFileSync(config, JSON.stringify({ ...JSON.parse(readFileSync(config)), yolo: { migrations: 'none' } }));
  const preview = () => {
    const r = spawnExited(process.execPath, [join(ROOT, 'ops/router_dispatch_choice.mjs'), root, ID, '--gemini-preview'],
      { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const text = stripVTControlCharacters(r.stdout);
    assert.match(text, /^Gemini \(via Antigravity\), headless\nPinned profile carbon-medium: gemini-4-carbon-medium · medium\n/);
    return text;
  };
  assert.match(preview(), /Unavailable: Gemini runs only unattended.*orbit yolo on/);
  const yolo = switchFile(env);
  mkdirSync(dirname(yolo), { recursive: true });
  writeFileSync(yolo, JSON.stringify({ [root]: { since: '2026-11-26' } }));
  assert.match(preview(), /Ready to run/);
  assert.equal(existsSync(join(dir, '.orbit/router/paid-usage.json')), false);

  const activation = activationFile(root, env);
  writeFileSync(activation, JSON.stringify({ ...record, profiles: record.profiles.filter(id => id !== 'carbon-medium') }));
  assert.match(preview(), /Unavailable: Gemini profile carbon-medium is not activated.*orbit router activate/);
  delete record.homes.google;
  delete record.bounds.google;
  writeFileSync(activation, JSON.stringify(record));
  assert.match(preview(), /dedicated google worker home missing; google requires an enforced paid allowance; .*router provider-home --provider google/);
});

test('choosing Gemini dispatches the pinned Antigravity profile', { skip: NO_ZSH }, t => {
  const f = zshFixture(t);
  const r = f.run(`
_task_select() { print 'T-FIXTURE00001\\tFixture'; }
_backlog_guard() { print 'dispatch\\t\\t'; }
node() { if [[ $1 == *router_dispatch_choice.mjs && $4 == --gemini-profiles ]]; then print 'carbon-medium\\tcarbon-medium (default)'; elif [[ $1 == *router_dispatch_choice.mjs ]]; then print 'unavailable'; else command node "$@"; fi; }
_task_headless() { print -r -- "headless:$1:$2:$3:$4:$5:$6"; }
ops_fzf() { local in=$(cat); print -r -- "$in" | head -n1 | grep -q 'carbon-medium' && print 'carbon-medium\\tcarbon-medium' || print -r -- "$in" | command grep 'Gemini (via Antigravity), headless'; }
_task_pick
`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^headless:T-FIXTURE00001:antigravity::::carbon-medium$/m);
});

test('the Gemini preview names the chosen profile and its readiness', t => {
  const { root, dir } = routerProject(t, { mode: 'automatic', policy: POLICY_VERSION });
  const { env, record } = fixtureActivation(root, dir, { google: true });
  const config = join(root, '.orbit/config.json');
  writeFileSync(config, JSON.stringify({ ...JSON.parse(readFileSync(config)), yolo: { migrations: 'none' } }));
  const yolo = switchFile(env);
  mkdirSync(dirname(yolo), { recursive: true });
  writeFileSync(yolo, JSON.stringify({ [root]: { since: '2026-11-26' } }));
  const preview = profile => {
    const r = spawnExited(process.execPath, [join(ROOT, 'ops/router_dispatch_choice.mjs'), root, ID, '--gemini-preview', profile], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return stripVTControlCharacters(r.stdout);
  };
  assert.match(preview('neon-xhigh'), /Pinned profile neon-xhigh: gemini-4-neon-xhigh · xhigh\nReady to run/);
  const activation = activationFile(root, env);
  writeFileSync(activation, JSON.stringify({ ...record, profiles: record.profiles.filter(id => id !== 'neon-xhigh') }));
  assert.match(preview('neon-xhigh'), /Unavailable: Gemini profile neon-xhigh is not activated.*orbit router activate/);
});

test('choosing a Gemini profile dispatches that pinned profile', { skip: NO_ZSH }, t => {
  const f = zshFixture(t);
  const runPick = pickProfile => f.run(`
_task_select() { print 'T-FIXTURE00001\\tFixture'; }
_backlog_guard() { print 'dispatch\\t\\t'; }
node() {
  if [[ $1 == *router_dispatch_choice.mjs && $4 == --gemini-profiles ]]; then
    printf 'carbon-medium\\tcarbon-medium\\nneon-xhigh\\tneon-xhigh\\n'
  elif [[ $1 == *router_dispatch_choice.mjs ]]; then
    print 'unavailable'
  else command node "$@"; fi
}
_task_headless() { print -r -- "headless:$1:$2:$3:$4:$5:$6"; }
ops_fzf() {
  local in=$(cat)
  if print -r -- "$in" | grep -q '^carbon-medium'; then
    [[ -n ${JSON.stringify(pickProfile)} ]] && printf '%s\\t%s\\n' ${JSON.stringify(pickProfile)} ${JSON.stringify(pickProfile)} || return 130
  else
    print -r -- "$in" | command grep 'Gemini (via Antigravity), headless'
  fi
}
_task_pick
`);
  assert.match(runPick('neon-xhigh').stdout, /^headless:T-FIXTURE00001:antigravity::::neon-xhigh$/m);
  assert.match(runPick('carbon-medium').stdout, /^headless:T-FIXTURE00001:antigravity::::carbon-medium$/m);
  assert.doesNotMatch(runPick('').stdout, /headless:/);
});

test('Gemini resume preview identifies the conversation and home', t => {
  const { root, dir } = routerProject(t, { mode: 'automatic', policy: POLICY_VERSION });
  const { env, homes } = fixtureActivation(root, dir, { google: true });
  const session = '7fb910de-2a7a-4fa9-b31b-c6a114a267fd';
  const worktree = join(dir, 'wt-resume');
  mkdirSync(worktree, { recursive: true });
  const run = { id: 'run-1', task: ID, provider: 'antigravity', worktree, session,
    launched: { harness: 'antigravity', model: 'gemini-4-neon-xhigh', effort: 'xhigh', model_provider: 'google' },
    route: { workerHome: homes.google, authMode: 'api-key' } };
  const ready = geminiResumePlan(root, run, { env });
  assert.equal(ready.ok, true);
  assert.deepEqual(ready.command, ['agy', '--resume', session]);
  assert.ok(!ready.command.includes('--dangerously-skip-permissions'));
  const text = geminiResumePreview(ready);
  assert.match(text, new RegExp(session));
  assert.match(text, new RegExp(worktree.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(text, /Google API-key worker home/);
  // Missing conversation explains refusal
  const noSession = geminiResumePlan(root, { ...run, session: null }, { env });
  assert.equal(noSession.ok, false);
  assert.match(geminiResumePreview(noSession), /Unavailable:.*no conversation id/);
  // Operator HOME refused as worker home
  const opHome = geminiResumePlan(root, { ...run, route: { workerHome: env.HOME, authMode: 'api-key' } }, { env });
  assert.equal(opHome.ok, false);
  assert.match(geminiResumePreview(opHome), /Unavailable:.*operator's own/);
});

test('an interactive agy tab resumes the recorded conversation', { skip: NO_ZSH }, t => {
  const f = zshFixture(t);
  const { root, dir } = routerProject(t, { mode: 'automatic', policy: POLICY_VERSION });
  const { env, homes } = fixtureActivation(root, dir, { google: true });
  const session = '7fb910de-2a7a-4fa9-b31b-c6a114a267fd';
  const worktree = join(dir, 'wt-agy-tab');
  mkdirSync(worktree, { recursive: true });
  const runDir = join(root, '.orbit', 'dispatch', 'run-agy-1');
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({
    id: 'run-agy-1', task: ID, provider: 'antigravity', worktree, session, started: '2026-11-28T00:00:00Z',
    launched: { harness: 'antigravity', model: 'gemini-4-neon-xhigh', effort: 'xhigh', model_provider: 'google' },
    route: { workerHome: homes.google, authMode: 'api-key' },
  }));
  const runResume = (extra = '') => f.run(`
ORBIT_MAIN=${JSON.stringify(root)}
_agent_holds() { ${extra || 'true'}; }
_agent_guard() { return 0; }
_agent_tab() { print -r -- "TAB:$1|$2|$3|$4"; }
_gemini_resume ${JSON.stringify(worktree)} "Resume Gemini" "run-agy-1"
`, { HOME: env.HOME, GEMINI_API_KEY: env.GEMINI_API_KEY, PATH: env.PATH });
  const ok = runResume();
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, new RegExp(`^TAB:antigravity\\|${worktree.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\|Resume Gemini\\|.*agy --resume ${session}$`, 'm'));
  assert.match(ok.stdout, new RegExp(`HOME=${homes.google.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  assert.doesNotMatch(ok.stdout, /--dangerously-skip-permissions/, 'interactive resume omits unattended permission flag');
  // Live holder opens no tab
  const held = runResume(`printf 'AGENT\\tagy:1\\t\\t\\t\\t\\trunning\\nHOLD\\t%s\\tagy:1\\tcwd\\n' ${JSON.stringify(worktree)}`);
  assert.notEqual(held.status, 0);
  assert.doesNotMatch(held.stdout, /^TAB:/m);
});

test('a resumed agy tab keeps a file-store subscription home refreshing in the file store, and only that home', { skip: NO_ZSH }, t => {
  const f = zshFixture(t);
  const { root, dir } = routerProject(t, { mode: 'automatic', policy: POLICY_VERSION });
  const { env, homes } = fixtureActivation(root, dir, { google: true, googleSub: true });
  const session = '7fb910de-2a7a-4fa9-b31b-c6a114a267fd';
  const worktree = join(dir, 'wt-agy-file-store');
  mkdirSync(worktree, { recursive: true });
  const record = (id, provider, workerHome, authMode) => {
    const runDir = join(root, '.orbit', 'dispatch', id);
    mkdirSync(runDir, { recursive: true });
    const run = { id, task: ID, provider: 'antigravity', worktree, session, started: '2026-12-07T00:00:00Z',
      launched: { harness: 'antigravity', model: 'gemini-4-neon-xhigh', effort: 'xhigh', model_provider: provider },
      route: { workerHome, authMode } };
    writeFileSync(join(runDir, 'run.json'), JSON.stringify(run));
    return run;
  };
  const sub = record('run-agy-sub', 'google-sub', homes['google-sub'], 'subscription');
  const key = record('run-agy-key', 'google', homes.google, 'api-key');
  const resume = id => f.run(`
ORBIT_MAIN=${JSON.stringify(root)}
_agent_holds() { true; }
_agent_guard() { return 0; }
_agent_tab() { print -r -- "TAB:$1|$2|$3|$4"; }
_gemini_resume ${JSON.stringify(worktree)} "Resume Gemini" ${JSON.stringify(id)}
`, { HOME: env.HOME, GEMINI_API_KEY: env.GEMINI_API_KEY, PATH: env.PATH });
  const tab = id => {
    const r = resume(id);
    assert.equal(r.status, 0, r.stderr);
    const line = r.stdout.split('\n').find(l => l.startsWith('TAB:'));
    assert.ok(line, r.stdout);
    assert.match(line, new RegExp(`agy --resume ${session}$`));
    return line;
  };

  // A subscription home signed in through agy's file store: the plan says so and the tab carries the switch.
  assert.equal(geminiResumePlan(root, sub, { env }).forceFileTokenStorage, true);
  assert.match(tab('run-agy-sub'), / AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1 /);

  // An API-key home never gets it.
  assert.equal(geminiResumePlan(root, key, { env }).forceFileTokenStorage, false);
  assert.doesNotMatch(tab('run-agy-key'), /AGY_CLI_FORCE_FILE_TOKEN_STORAGE/);

  // A subscription home without a file-store refresh token (signed in to the keychain, or not yet) gets no switch.
  rmSync(join(homes['google-sub'], FILE_STORE.token));
  assert.equal(geminiResumePlan(root, sub, { env }).forceFileTokenStorage, false);
  assert.doesNotMatch(tab('run-agy-sub'), /AGY_CLI_FORCE_FILE_TOKEN_STORAGE/);
});
