import { PROJECT } from './helpers/chain-project.mjs';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { join, dirname, resolve, posix } from 'node:path';
import { tmpdir } from 'node:os';
import { makeProject } from './helpers/project.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { CONFIG_FILE } from '../plugin/lib/config.mjs';
import { readingList, renderHandover, validateEvent, EVENTS, appendEvent, readLog } from '../chain/run.mjs';
import { codexStatus } from '../ops/tab_status.mjs';
import { yoloRules } from '../plugin/lib/autonomy.mjs';
import { REQUIRED_JOBS, judgeProof } from '../chain/base-verdict.mjs';
import { coverage } from '../ops/acceptance_evidence.mjs';
import { main as loadMain, checkLoad, parseLoadRun } from '../ops/load.mjs';
import { appendSample, historyFile } from '../ops/load_forecast.mjs';
import { operatorHelp } from '../lib/operator-help.mjs';
import { selectAffected, PRESCREEN_FLOOR, PRESCREEN_BUDGET_MS } from '../ops/test_affected.mjs';
import { glossary, keyEntries, termForAction, backlogKeys } from '../ops/help_view.mjs';
import { sections as menuSections } from '../ops/menu_sections.mjs';
import { characterize } from '../lib/router/eligibility.mjs';
import { launchTotals, modelMetrics, episodeMetrics } from '../lib/router/report.mjs';

test('Router comparison replays its frozen window, cohort denominators and unknown outcomes', () => {
  const doc = readFileSync('docs/research/router-routed-vs-default.md', 'utf8');
  const data = JSON.parse(readFileSync('docs/research/router-routed-vs-default.json', 'utf8'));
  const { launches, ledger_rows: ledger, window } = data;
  assert.equal(Date.parse(window.end) - Date.parse(window.start), window.days * 86400000);
  assert.ok(Date.parse(window.last_launch) - Date.parse(window.first_launch) >= 7 * 86400000);
  assert.ok(launches.every(r => r.at >= window.start && r.at <= window.end && r.mode === 'automatic'));
  for (const timestamp of [window.start, window.end, window.first_launch, window.last_launch, data.provenance.ledger_as_of])
    assert.ok(doc.includes(timestamp), timestamp);
  assert.deepEqual(launchTotals(launches, ledger), data.totals);
  const table = (label, values) => assert.ok(doc.includes(`| ${label} | ${values.join(' | ')} |`), label);
  const cohorts = [data.cohorts.routed, data.cohorts['kept-default']];
  for (const [label, key] of [['Launches', 'launches'], ['Distinct task IDs', 'tasks'],
    ['Joined ledger tasks', 'ledger_tasks'], ['Landed tasks (completion proxy)', 'landed_tasks'],
    ['Known-cost landed tasks', 'known_cost_tasks'], ['Explicit Router recovery attempts', 'recovery_attempts']])
    table(label, cohorts.map(c => c[key]));
  table('Known-cost sum (USD)', cohorts.map(c => c.known_cost_sum_usd.toFixed(6)));
  const routed = data.cohorts.routed.launches, both = routed + data.cohorts['kept-default'].launches;
  assert.ok(doc.includes(`${routed}/${both} = ${(routed / both * 100).toFixed(2)}%`));
  const models = modelMetrics(launches, ledger);
  for (const reported of data.report.models) {
    const model = models.find(m => m.harness === reported.harness && m.model === reported.model);
    for (const [key, value] of Object.entries(reported)) assert.deepEqual(model[key], value, `${model.model}.${key}`);
  }
  const taskSets = [];
  for (const outcome of ['routed', 'kept-default']) {
    const rows = launches.filter(r => r.outcome === outcome), tasks = new Set(rows.map(r => r.task).filter(Boolean));
    taskSets.push(tasks);
    const joined = ledger.filter(r => tasks.has(r.id)), c = data.cohorts[outcome];
    assert.equal(c.launches, rows.length);
    assert.equal(c.tasks, tasks.size);
    assert.equal(c.ledger_tasks, joined.length);
    assert.equal(new Set(joined.map(r => r.id)).size, joined.length, 'costs counted once per task');
    const landed = joined.filter(r => r.outcome_source === 'landed' && r.pr > 0);
    assert.equal(c.landed_tasks, landed.length);
    const costs = landed.map(r => r.cost_usd).filter(Number.isFinite);
    assert.equal(c.known_cost_tasks, costs.length);
    assert.equal(c.known_cost_sum_usd, costs.reduce((a, b) => a + b, 0));
    assert.equal(c.known_cost_per_landed_task_usd, c.known_cost_sum_usd / costs.length);
    assert.ok(doc.includes(c.known_cost_per_landed_task_usd.toFixed(6)));
    assert.equal(joined.filter(r => r.objective_outcome?.status === 'accepted').length, c.accepted_tasks);
    assert.equal(c.accepted_tasks, 0);
    assert.equal(joined.filter(r => typeof r.first_pass === 'boolean').length, c.first_pass_n);
    assert.equal(c.first_pass_n, 0);
    assert.equal(c.first_pass, null);
    const episodes = episodeMetrics(rows, ledger).episodes;
    assert.equal(c.recovery_attempts, episodes.filter(e => !e.first_attempt).length);
    assert.equal(c.recovery_attempts, 0);
    for (const [key, value] of [['exited-successfully', c.process_exited_successfully], ['failed', c.process_failed], [null, c.process_end_unknown]])
      assert.equal(episodes.filter(e => e.outcome === key).length, value);
    assert.ok(doc.includes(`${c.process_exited_successfully} / ${c.process_failed} / ${c.process_end_unknown}`));
    const share = (rows.length / launches.length * 100).toFixed(2);
    assert.ok(doc.includes(`${share}%`));
  }
  assert.ok([...taskSets[0]].every(id => !taskSets[1].has(id)), 'no shared task costs across cohorts');
  assert.ok(doc.includes('Cost per independently accepted completed task | unknown | unknown'));
  assert.match(doc, /First-pass check rate.*unknown \(0\).*unknown \(0\)/);
  assert.match(doc, /gates nothing/);
  assert.match(doc, /scheduling only/);
  assert.equal(launches.filter(r => r.site === 'child').length, 0);
  assert.ok(readFileSync('docs/README.md', 'utf8').includes('(research/router-routed-vs-default.md)'));
});

test('Router comparison pairs report window and missing-evidence claims with their implementations', () => {
  const doc = readFileSync('docs/research/router-routed-vs-default.md', 'utf8');
  const report = readFileSync('lib/router/report.mjs', 'utf8');
  const cache = readFileSync('lib/router/report-cache.mjs', 'utf8');
  const ledger = readFileSync('ops/backlog_ledger.mjs', 'utf8');
  assert.match(doc, /`episodes` is all-time/);
  assert.ok(report.includes('episodeMetrics(readLaunches(main).rows, ledgerRows, reservations)'));
  assert.ok(report.includes('selected = since === null ? rows : recent(rows, since, now)'));
  assert.ok(report.includes('group.tasks.set(task.id, task)'));
  assert.ok(report.includes('r.recovery == null'));
  assert.ok(cache.includes("['ledger', '--json']"));
  assert.match(doc, /read did not collect those histories/);
  assert.ok(ledger.includes("first_pass: typeof a.first_pass === 'boolean' ? a.first_pass : null"));
  assert.ok(ledger.includes('return firstGreen < 0 ? unknown'));
  assert.match(doc, /No policy, mode, qualification or activation changes/);
  assert.ok(!report.includes('router-routed-vs-default'), 'this research is not a runtime prerequisite');
});

test('Router guide gives the configured mode and the unset default', async () => {
  const { routerMode } = await import('../lib/router/modes.mjs');
  const config = JSON.parse(readFileSync('.orbit/config.json', 'utf8'));
  const doc = readFileSync('docs/ROUTER.md', 'utf8');
  assert.doesNotMatch(doc, /Status:\s*fixed|no qualified adapter|recovery stays manual/i);
  assert.ok(doc.includes(`Orbit's own repository selects \`${routerMode(config)}\` with \`${config.router.policy}\``));
  assert.ok(doc.includes(`Other projects default to \`${routerMode()}\``));
});

test('Router guide says Orbit runs automatic by operator exception, and how to turn it off (S17)', async () => {
  const { MODES, routerMode } = await import('../lib/router/modes.mjs');
  const config = JSON.parse(readFileSync('.orbit/config.json', 'utf8'));
  const doc = readFileSync('docs/ROUTER.md', 'utf8');
  const modes = readFileSync('lib/router/modes.mjs', 'utf8');
  assert.equal(routerMode(config), 'automatic');
  assert.match(doc, /This repository runs automatic by operator exception/);
  assert.match(doc, /To\s+turn it off, set `router\.mode` to `fixed` \(or `shadow`\) in the main checkout's `\.orbit\/config\.json`/);
  assert.ok(MODES.includes('fixed') && MODES.includes('shadow'));
  assert.match(doc, /prints why \(`no-decision` or `automatic-unavailable`\)/);
  assert.ok(modes.includes("reason('automatic-unavailable'"));
});

test('adopter runbook settings cover the complete activation contract in order', async t => {
  const { activationPreview, activationFile, writeActivation, effectiveActivationGates } = await import('../lib/router/activation.mjs');
  const { deepseekCatalogue } = await import('../lib/router/provider-home.mjs');
  const { effectiveMode } = await import('../lib/router/modes.mjs');
  const doc = readFileSync('docs/ROUTER-ADOPTING.md', 'utf8');
  const [config, settings] = [...doc.matchAll(/```json\n([\s\S]*?)\n```/g)].map(m => JSON.parse(m[1]));
  assert.deepEqual(config.router, { mode: 'automatic', policy: 'orbit-best-guess-v1' });
  assert.equal(effectiveMode({}, config).mode, 'fixed', 'a worktree cannot raise main');
  assert.match(doc, /automatic runs fixed until activation exists/);
  assert.match(readFileSync('lib/router/unattended.mjs', 'utf8'), /if \(!activation\) return \{ decision: null, activation: null \}/);
  const steps = [...doc.matchAll(/^## (\d)\. (.+)$/gm)].map(m => m[2]);
  assert.deepEqual(steps, ['Land the project configuration', "Prepare this machine's workers and provider bounds",
    'Build the settings and collect compatibility evidence', "Record this project's G1 controls and qualifications",
    'Preview, resolve every blocker, then activate', 'Repeat on each machine and renew', 'Roll back']);
  assert.match(doc, /exits zero even when readiness is false/);
  // T-MWX86ROYAX6G: each paid provider is in or out by its settings keys; what every activation shares stays required.
  assert.doesNotMatch(doc, /Partial activation is refused/);
  assert.match(doc, /Each paid provider is then in\nor out by the keys your settings name/);
  assert.match(doc, /remove its keys from the settings file and activate again/);
  assert.match(doc, /G1 cannot be excepted/);
  assert.match(doc, /empty grant store does not mean activation failed/);
  assert.match(doc, /does not extend the G1 or\nprovider-bound evidence's own expiry/);

  // Substitute test-only accounts and evidence for the runbook's explicit placeholders.
  // No clients or provider requests run; the production preview checks the example's shape.
  const home = mkdtempSync(join(tmpdir(), 'orbit-adopter-doc-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = { HOME: home, DEEPSEEK_API_KEY: 'fixture', REFLECTION_API_KEY: 'fixture', TYPESAFE_API_KEY: 'fixture' };
  const now = Date.parse('2026-11-21T00:00:00Z'), expires_at = '2026-12-21T00:00:00Z';
  const builds = { claude: 'fixture claude', codex: 'fixture codex', mirror: 'fixture mirror' };
  for (const provider of Object.keys(settings.homes)) {
    settings.homes[provider] = join(home, provider);
    mkdirSync(settings.homes[provider]);
  }
  writeFileSync(join(settings.homes.openai, 'auth.json'), JSON.stringify({ tokens: { fixture: 'test-only' } }));
  writeFileSync(join(settings.homes.deepseek, 'models.json'), JSON.stringify(deepseekCatalogue()));
  for (const bound of Object.values(settings.bounds)) bound.expires_at = expires_at;
  const main = join(home, 'project');
  const preview = () => activationPreview(main, { env, now, settings, builds, gates });
  const gates = Object.fromEntries(Object.keys(builds).map(h => [h, {}]));
  assert.equal(preview().ready, false, 'the empty boundaries example is not ready');
  assert.throws(() => writeActivation(main, preview(), { env }), /activation incomplete/);
  settings.boundaries = [['claude', 'native'], ['codex', 'managed']].map(([harness, mechanism]) => ({
    harness, mechanism, build: builds[harness], status: 'qualified', reference: 'fixture:probe',
  }));
  for (const harness of Object.keys(builds)) gates[harness].G1 = { verdict: 'pass', surface: harness, expires_at };
  const ready = preview();
  assert.deepEqual(ready.blockers, []);
  assert.equal(ready.ready, true, 'the fully populated documented shape is accepted');
  for (const surface of Object.keys(settings.verification)) {
    const evidence = settings.verification[surface];
    delete settings.verification[surface];
    assert.ok(preview().blockers.includes(`${surface}: policy-specific compatibility evidence required`), surface);
    settings.verification[surface] = evidence;
  }
  assert.equal(ready.record.grants.qualifications.length, ready.profiles.length, 'activation supplies model qualifications');
  assert.deepEqual(Object.keys(ready.record.gates.codex), ['G1', 'G2', 'G3', 'G4', 'G5']);
  const guide = readFileSync('docs/ROUTER.md', 'utf8');
  const mirror = ready.record.grants.qualifications.find(q => q.harness === 'mirror');
  assert.deepEqual(mirror.permissions, ['unrestricted-write']);
  assert.match(guide, /For unrestricted Beam, `mirrorLaunch` supplies the Reflection provider, model\s+and native effort to BATCH and headless dispatch/);
  const recovery = ready.record.gates.codex.G5;
  assert.equal(recovery.verdict, 'excepted');
  assert.equal(recovery.scope, 'verified-implementation-recovery');
  assert.equal(recovery.max_attempts, 2);
  assert.match(guide, /Practical activation grants one stronger successor after a verified implementation failure/);
  const failed = { verdict: 'fail', expires_at, recorded_at: new Date(now + 1000).toISOString() };
  assert.equal(effectiveActivationGates({ G2: failed }, 'codex', ready.record, now + 2000).G2.verdict, 'fail');
  assert.notEqual(activationFile(main, env), activationFile(join(home, 'other-project'), env));
  assert.notEqual(activationFile(main, env), activationFile(main, { HOME: join(home, 'other-account') }));
});

test('Codex app-server research claims and copied messages agree with the installed-client record', () => {
  const doc = readFileSync('docs/research/morse-codex-app-server.md', 'utf8');
  const rows = readFileSync('docs/research/morse-codex-app-server.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
  const messages = new Set(rows.map(r => JSON.stringify(r.message)));
  for (const block of doc.matchAll(/```jsonl\n([\s\S]*?)\n```/g)) {
    for (const line of block[1].split('\n')) assert.ok(messages.has(JSON.stringify(JSON.parse(line))), 'copied raw message changed');
  }
  assert.match(readFileSync('docs/README.md', 'utf8'), /research\/morse-codex-app-server\.md/);
  for (const claim of ['codex-cli 0.169.0', 'thread/start.config.model_reasoning_effort', 'isBlocking:false',
    '90-second', 'status:"interrupted"', 'thread/resume', 'MSG-COMPLETED-002', 'MSG-WAKE-003'])
    assert.ok(doc.includes(claim), claim);
  for (const capability of ['capture', 'answer', 'pause', 'notice', 'wake'])
    assert.ok(doc.includes(`| ${capability} | provable with a change |`));
  const start = rows.find(r => r.connection === 1 && r.message.method === 'thread/start').message;
  const started = rows.find(r => r.connection === 1 && r.direction === 'server' && r.message.id === start.id).message.result;
  assert.equal(started.thread.cliVersion, '0.169.0');
  assert.equal(started.model, start.params.model);
  assert.equal(started.reasoningEffort, start.params.config.model_reasoning_effort);
  assert.equal(started.thread.ephemeral, false);
  assert.equal(rows.filter(r => r.direction === 'server' && r.message.result?.turn).length, 8);
  const completed = rows.filter(r => r.message.method === 'turn/completed');
  assert.equal(completed.filter(r => r.message.params.turn.status === 'completed').length, 6);
  assert.equal(completed.filter(r => r.message.params.turn.status === 'interrupted').length, 1);
  const exits = rows.filter(r => r.direction === 'lifecycle');
  assert.equal(exits.length, 6);
  assert.ok(exits.every(r => r.message.code === 0 && r.message.signal === null));
  const resume = rows.find(r => r.connection === 4 && r.message.result?.thread).message.result.thread;
  assert.equal(resume.id, started.thread.id);
  assert.equal(resume.turns.length, 5);
  assert.equal(resume.turns.at(-1).status, 'interrupted');
  const notice = rows.find(r => r.connection === 3 && r.direction === 'client' && r.message.id === 4).message;
  const wake = rows.find(r => r.connection === 4 && r.message.method === 'turn/start').message;
  for (const call of [notice, wake]) assert.equal(call.params.threadId, started.thread.id);
  assert.ok(completed.some(r => r.message.params.turn.items.some(i => i.text === 'NOTICE=MSG-COMPLETED-002 PARSER=json')));
  assert.ok(completed.some(r => r.message.params.turn.items.some(i => i.text === 'WAKE=MSG-WAKE-003 PARSER=json')));
});

after(() => {
  delete process.env.CHAIN_REPO_ROOT;
  rmSync(PROJECT, { recursive: true, force: true });
});

test('clean-up and BATCH docs pair TypeScript memory protection with the installed user setting', () => {
  const ops = readFileSync('docs/OPS-MENU.md', 'utf8');
  const cleanup = ops.split('**Nothing runs the clean-up for you**.')[1]?.split('**File events:')[0];
  const batch = readFileSync('docs/BATCH.md', 'utf8').split('**What an agent runs with.**')[1]?.split('\nA run dir')[0];
  const settings = JSON.parse(readFileSync('claude/settings.json', 'utf8'));
  assert.equal(settings.enabledPlugins['typescript-lsp@claude-plugins-official'], false);
  const install = readFileSync('install.sh', 'utf8');
  assert.match(install, /local file="\$CLAUDE_HOME\/settings\.json"/);
  assert.match(install, /node "\$LIB" settings "\$ORBIT\/claude\/settings\.json" "\$file"\)/);
  for (const section of [cleanup, batch]) {
    assert.ok(section);
    for (const claim of ['install.sh', 'claude-settings', 'claude/settings.json', 'typescript-lsp@claude-plugins-official', 'user scope'])
      assert.ok(section.includes(claim), claim);
  }
  assert.match(cleanup, /pending or failed step\s+leaves that default unapplied/);
  assert.match(cleanup, /operator can turn the plugin back on/);
  assert.match(batch, /documents no memory\s+ceiling[\s\S]*none is set/);
  assert.match(batch, /After that step succeeds,[\s\S]*only where an operator re-enables[\s\S]*several gigabytes/);
  assert.doesNotMatch(cleanup, /13 worktrees on merged|2026-10-04|activity\.log|but not memory/);
  assert.doesNotMatch(ops, /\(a stale launch checkout\)/);
});

test('clean-up docs explain the project watchman gap against the real worktree paths', () => {
  const cleanup = readFileSync('docs/OPS-MENU.md', 'utf8').split('**Nothing runs the clean-up for you**.')[1]?.split('**File events:')[0];
  assert.ok(cleanup);
  assert.match(readFileSync('plugin/lib/config.mjs', 'utf8'), /p\.worktrees \? expandHome\(p\.worktrees, home\) : `\$\{main\}-wt`/);
  assert.match(readFileSync('ops/agents.zsh', 'utf8'), /_task_cut_mark "\$ebr" "\$ORBIT_MAIN\/\.claude\/worktrees\//);
  assert.equal(existsSync('.watchmanconfig'), false, 'Orbit ships no root watchman ignore');
  for (const claim of ['<main checkout>-wt', '<main>/.claude/worktrees/<branch>', 'Orbit ships no watchman ignore',
    'Only projects running a', 'watchman client from the main checkout', '`.claude/worktrees`', '`paths.worktrees`',
    'inside the checkout', 'root `.watchmanconfig`', '`ignore_dirs`', 'Turn watchman off', 'from a nested worktree',
    'see no files', 'remove and re-add the watch', 'only when a watch starts'])
    assert.ok(cleanup.includes(claim), claim);
  assert.match(cleanup, /supervisor, once, at the run's end/);
  for (const command of ['orbit wt clean -n', 'orbit wt clean']) {
    assert.ok(cleanup.includes(command));
    assert.ok(readFileSync('chain/briefs/SUPERVISOR.md', 'utf8').includes(command));
  }
});

test('Router handoff amendment distinguishes hidden review from holding and worker characterization', () => {
  const baseline = readFileSync('docs/superpowers/specs/2026-11-02-model-routing-design.md', 'utf8');
  const amendment = baseline.split('### 2026-11-05: when a parent hands work to a child\n')[1]?.split('\n### ')[0];
  assert.ok(amendment, 'the settled policy has its own amendment');
  // These pin the recorded decision, not implementation or reviewer effectiveness.
  assert.match(amendment, /planned implementation/);
  assert.match(amendment, /No mid-session delegation is\s+compelled/);
  assert.match(amendment, /High: control surfaces/);
  assert.match(amendment, /Medium: hard to undo or wide reach/);
  assert.match(amendment, /Routine \| Everything else, any model \| CI and contract checks only/);
  assert.match(amendment, /3\+ direct dependents/);
  assert.match(amendment, /3\+ `depends_on` prerequisites is logged only/);
  assert.match(amendment, /every seat report stays hidden[\s\S]*no exception/);
  assert.match(amendment, /gathers evidence and prevents no defect/);
  assert.match(amendment, /later-repair rates between PRs the seat rejected\s+and PRs it accepted \*\*within the same tier/);
  assert.match(amendment, /rejects everything has no accepted comparison group and cannot qualify/);
  assert.match(amendment, /High first, through a later operator record/);
  assert.match(amendment, /One guidance text, delivered per harness/);
  for (const code of ['PH3C9DB0AD033D275CDCB2-S1-INDEPENDENT_REVIEW_GATED_BOUNDED',
    'PH8E7DF347F89236ADEA99-S1-FIX_REVIEW_FINDINGS_BEFORE_LANDING']) assert.ok(amendment.includes(code));
  assert.match(amendment, /separate from\s+Router characterization/);
  // Pair the unchanged characterization claim with the real boundary: review severity cannot change it.
  for (const declared of [
    { consequence: 'high', ambiguity: 'high', reversibility: 'irreversible', verifiability: 'worker-only' },
    { consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent' },
  ]) {
    const request = { role: 'implement', declared };
    const expected = characterize(request);
    assert.equal(expected.required_consequence, declared.consequence);
    for (const severity of ['High', 'Medium', 'Routine'])
      assert.deepEqual(characterize({ ...request, severity }), expected);
  }
});

test('Router delivery plan replaces the open delegation question with the amendment and all five sibling tasks', () => {
  const plan = readFileSync('docs/plans/model-routing.md', 'utf8');
  const baseline = readFileSync('docs/superpowers/specs/2026-11-02-model-routing-design.md', 'utf8');
  const anchor = '#2026-11-05-when-a-parent-hands-work-to-a-child';
  assert.doesNotMatch(plan, /^## Open design: when a parent should delegate/m);
  assert.match(baseline, /7\. \*\*When a parent should delegate\*\* is settled by/);
  assert.ok(plan.includes(`2026-11-02-model-routing-design.md${anchor}`));
  assert.ok(baseline.includes(`](${anchor})`));
  const section = plan.split('## Parent handoff and independent review\n')[1]?.split('\n## ')[0];
  assert.ok(section);
  assert.match(section, /planned implementation, not shipped commands/);
  const siblings = ['T-MW30UA9DTRKH', 'T-MW30UAD8KCRF', 'T-MW30UAH95DFY', 'T-MW30UALEB0FT', 'T-MW30UAPFFGWB'];
  for (const id of siblings) {
    const path = `backlog/${id.toLowerCase()}.md`;
    assert.ok(section.includes(`[${id}](../../${path})`), id);
    const task = readFileSync(existsSync(path) ? path : path.replace('backlog/', 'backlog/archive/'), 'utf8');
    assert.ok(task.includes(`id: ${id}`), `${id} resolves to its backlog contract`);
  }
});

test('durable plan operator guide publishes the canonical store and routes through read-only help', () => {
  const doc = readFileSync('docs/DURABLE-PLAN.md', 'utf8');
  assert.match(doc, /observer is a disposable projection/);
  assert.match(doc, /one active plan per canonical Git worktree/);
  assert.match(doc, /The next `orbit update` makes the CLI/);
  assert.match(doc, /No automatic capture or background work starts/);
  assert.match(operatorHelp('plan'), /--expected-revision/);
  assert.match(readFileSync('bin/orbit', 'utf8'), /plan\) exec node "\$ORBIT_HOME\/ops\/plan.mjs"/);
});

test('durable-plan research pairs current handoff, status line and shared observer claims with code', () => {
  const doc = readFileSync('docs/research/durable-plan.md', 'utf8');
  assert.match(readFileSync('docs/README.md', 'utf8'), /research\/durable-plan\.md/);
  const hooks = JSON.parse(readFileSync('plugin/hooks/hooks.json', 'utf8')).hooks;
  assert.match(doc, /SessionStart, matcher `clear`/);
  assert.ok(hooks.SessionStart.some(entry => entry.matcher === 'clear' &&
    entry.hooks.some(hook => hook.command.includes('handoff-load.mjs'))));
  assert.match(doc, /does not register\s+compaction or native checklist capture/);
  // That claim is pinned to the research base; the Claude adapter (T-MVYYJSE8WK8D) since registers capture.
  assert.match(doc, /Build status \(T-MVYYJSE8WK8D\)/);
  assert.ok(!Object.keys(hooks).some(event => /PostCompact|TaskCreated|TaskCompleted/.test(event)));
  // The one compaction hook since is pack delivery's (T-MW4MLKS2QLZX), which records no checklist.
  assert.match(doc, /Build status \(T-MW4MLKS2QLZX\)/);
  assert.deepEqual(hooks.PreCompact.flatMap(g => g.hooks.map(h => h.command)), ['"${CLAUDE_PLUGIN_ROOT}/hooks/pack-delivery.mjs"']);
  const capture = Object.entries(hooks).flatMap(([event, groups]) => groups.filter(g => /TaskCreate|TaskUpdate|update_plan/.test(g.matcher)).map(g => `${event}:${g.matcher}:${g.hooks.map(h => h.command).join()}`));
  assert.deepEqual(capture, ['PostToolUse:TaskCreate|TaskUpdate:"${CLAUDE_PLUGIN_ROOT}/hooks/durable-plan.mjs"']);
  const consume = readFileSync('plugin/lib/handoff.mjs', 'utf8').split('export function consumeHandoff')[1];
  assert.match(doc, /rename \*\*before\*\* emitting context/);
  assert.ok(consume.indexOf('renameSync(state.file,') > 0 && consume.indexOf('renameSync(state.file,') < consume.indexOf('outcome: "delivered"'));
  assert.match(doc, /Clipboard failure|clipboard failure/);
  assert.match(readFileSync('plugin/scripts/handoff-save.mjs', 'utf8'), /CLIPBOARD_TIMEOUT_MS = 3000;[\s\S]*timeout: CLIPBOARD_TIMEOUT_MS/);
  assert.match(doc, /Repair status \(T-MVYYJTA9GABW\)/);
  assert.match(doc, /300 seconds/);
  const status = readFileSync('claude/statusline-throttled.sh', 'utf8');
  assert.match(status, /^TTL=300$/m);
  assert.match(status, /ccusage statusline/);
  assert.match(doc, /PR #1015/);
  assert.match(doc, /observer is disposable and has no current-plan\s+reducer/);
  const observations = readFileSync('lib/harness-observations.mjs', 'utf8');
  assert.match(observations, /class TranscriptObservations/);
  assert.doesNotMatch(observations, /update_plan|TaskCreate|TaskUpdate/);
  for (const file of ['lib/backlog-state.mjs', 'ops/backlog_observer.mjs']) {
    assert.ok(existsSync(file));
    assert.ok(doc.includes(file));
  }
  assert.match(doc, /orbit backlog-state snapshot --json --harness/);
  assert.match(readFileSync('docs/CONFIG.md', 'utf8'), /orbit backlog-state snapshot --json --harness/);
  assert.match(doc, /\*\*Proposed artifact:\*\*/);
  assert.match(doc, /\*\*proposed\*\*/);
});

test('docs/MEMORY.md: the topic body cites its source, the hook never does, and inbox-add warns when none is named', () => {
  const doc = readFileSync('docs/MEMORY.md', 'utf8');
  assert.match(doc, /Its body names the task, pull request, run or repository path\s+that produced the lesson/);
  assert.match(doc, /The citation belongs in the body and never in the hook/);
  assert.match(doc, /inbox-add warns \(one line on stderr, exit 0\)/);
  assert.match(doc, /warns\s+rather than refuses/);
});

test('reviewed glossary schema, uniqueness and complete shipped action coverage', () => {
  assert.equal(glossary.version, 1);
  assert.equal(glossary.terms.length, 33);
  const names = glossary.terms.map(entry => entry.term);
  assert.equal(new Set(names).size, 33);
  for (const entry of glossary.terms) {
    assert.deepEqual(Object.keys(entry).sort(), ['short', 'term', 'text', 'where']);
    for (const value of Object.values(entry)) assert.ok(typeof value === 'string' && value.trim());
    assert.doesNotMatch(entry.term, /^__|placeholder/i);
    assert.doesNotMatch(entry.where, /Ops\s*[·:]\s*\d/);
  }
  for (const id of menuSections.flatMap(section => section[2])) assert.ok(names.includes(termForAction(id)), id);
  for (const row of keyEntries()) assert.ok(names.includes(row.term), row.term);
  assert.match(glossary.terms.find(entry => entry.term === 'ARISTOTLE').text, /choose Claude or Codex/);
  assert.ok(keyEntries().some(entry => entry.term === 'ARISTOTLE'));
  assert.equal(termForAction('__aristotle__'), 'ARISTOTLE');
  assert.equal(termForAction('__update__'), 'UPDATE');
  assert.equal(termForAction('__stranded__'), 'NOT LANDED');
});

test('keys and glossary docs agree with BACKLOG Enter-open then d-dispatch bindings', () => {
  const docs = readFileSync('docs/OPS-MENU.md', 'utf8'), source = readFileSync('ops/backlog.zsh', 'utf8');
  assert.match(docs, /## Keys and glossary/);
  assert.match(docs.split('## Keys and glossary')[1].split('\n## ')[0], /KEYS[\s\S]*GLOSSARY/);
  assert.match(docs, /tests\/ops-help.test.mjs/);
  assert.match(source, /enter:execute\([^\n]*_backlog_open/);
  assert.match(source, /--bind=d:accept/);
  assert.deepEqual(backlogKeys.find(row => row[0] === 'enter'), ['enter', 'open', 'BACKLOG']);
  assert.ok(keyEntries().some(row => row.key === 'd (full view)' && /Dispatch/.test(row.action)));
  assert.match(glossary.terms.find(entry => entry.term === 'BACKLOG').text, /Enter opens.*d there/);
});

const files = ['README.md', ...readdirSync('docs', { recursive: true }).filter(f => f.endsWith('.md')).map(f => `docs/${f}`)];
const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replaceAll(' ', '-');

test('registered re-test preserves prior stops and gates the final verdict on independent review', () => {
  const doc = readFileSync('docs/research/design-map-retest.md', 'utf8');
  const earlier = readFileSync('docs/research/design-map-retest/stage0-report.md', 'utf8');
  const checkpoint = readFileSync('docs/research/design-map-retest/continuation-report.md', 'utf8');
  const source = readFileSync('lib/design-map-brief.mjs', 'utf8');
  const registration = readFileSync('docs/research/design-map-test-validity.md', 'utf8');
  const verifier = readFileSync('docs/research/design-map-retest/verify-continuation.mjs', 'utf8');
  assert.match(earlier, /returns only\s+the pointer when both the required route and `task.kind` are absent/);
  assert.match(source, /if \(!required.length && !task.kind\) return head;/);
  assert.match(doc, /Stage 0 now passes/);
  assert.match(doc, /exactly two disagreements/);
  assert.match(registration, /operator re-judges a seeded sample of 10/);
  assert.match(registration, /disagreement on more than two of them makes the stage inconclusive/);
  assert.match(verifier, /review.disagreements > 2 \? 'inconclusive' : 'passed'/);
  assert.match(verifier, /review.machine_counts.correct < 7/);
  assert.match(checkpoint, /provider-headroom stop prevents its first pair/);
  assert.match(checkpoint, /Conversion does not establish that a cited passage was located/);
  assert.match(doc, /7 correct and 3 partly/);
  assert.match(doc, /independent operator review/);
  const original = readFileSync('docs/research/design-map-retest/advance-report.md', 'utf8');
  assert.match(original, /Four pairs \(eight answers\) are retained as exposed, nonconforming observations/);
  assert.match(doc, /not relabelled as transport or schema failures/);
  assert.match(doc, /one disagreement/);
  assert.match(doc, /Only the ten sampled target judgments determine the registered disagreement count/);
  assert.match(doc, /Design map: null, no headroom. Project map: passed, eligible for Stage 3/);
  assert.match(doc, /Project primary answers: 60 \/ 60; judgments: 60 \/ 60; independent reviews: 10 \/ 10/);
  assert.match(doc, /Project review: 10 \/ 10; disagreements: 2; adjudication: \*\*passed\*\*/);
  assert.match(doc, /does not replace selected\s+machine verdicts/);
  assert.match(doc, /Eight questions made a second project query/);
  const recovery = readFileSync('docs/research/design-map-retest/verify-recovery.mjs', 'utf8');
  assert.match(recovery, /p.net_correct >= 6 && p.additional_wrong <= 2/);
  assert.match(recovery, /d.review.disagreements > 2 \? 'inconclusive' : 'passed'/);
  assert.match(recovery, /p.review.disagreements > 2 \? 'inconclusive' : 'passed'/);
  assert.match(recovery, /p.stage3_eligible, complete && p.review.adjudication === 'passed' && p.machine_rule_pass/);
  assert.match(recovery, /assert.deepEqual\(q.closed, old.closed/);
  assert.match(recovery, /mcp_servers.study.env.ORBIT_DESIGN_MAP_RUNTIME=/);
  const mcp = readFileSync('ops/design_map_mcp.mjs', 'utf8');
  assert.match(mcp, /providerPolicy:'confined'/);
  assert.match(readFileSync('ops/design_map_confined.mjs', 'utf8'), /no confined runtime manifest \(ORBIT_DESIGN_MAP_RUNTIME\)/);
  assert.match(readFileSync('docs/research/design-map-retest/verify-advance.mjs', 'utf8'), /p.net_correct >= 6 && p.additional_wrong <= 2/);
  const output = execFileSync(process.execPath, ['docs/research/design-map-retest/verify.mjs'], { encoding: 'utf8' });
  assert.match(output, /PASS: committed aggregate counts, hashes and report agree/);
  assert.match(output, /PASS: resumed counts, hashes, machine judgments and pending gates agree/);
  assert.match(output, /PASS: supplied review, disagreement gate, source counts, hashes and provider stop agree/);
  assert.match(output, /PASS: fresh gates, freezes, pilot, paired records, missing results and costs agree/);
  assert.match(output, /PASS: authorized recovery, retained answers, review gate, primary counts, sensitivity and hashes agree/);
});

test('re-test verifier refuses a pass after a third independent-review disagreement', t => {
  const dir = mkdtempSync(join(tmpdir(), 'retest-review-gate-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const source = 'docs/research/design-map-retest';
  for (const file of ['verify-recovery.mjs', 'advance.json'])
    writeFileSync(join(dir, file), readFileSync(join(source, file)));
  const record = JSON.parse(readFileSync(join(source, 'recovery.json'), 'utf8'));
  const run = () => {
    writeFileSync(join(dir, 'recovery.json'), JSON.stringify(record));
    return spawnExited(process.execPath, [join(dir, 'verify-recovery.mjs'), '--markdown'], { encoding: 'utf8' });
  };
  assert.equal(run().status, 0, 'two disagreements permit the recorded pass');
  const p = record.project, item = p.review_sample.find(x => !x.disagrees && x.operator_verdict === 'partly');
  item.operator_verdict = 'wrong';
  item.disagrees = true;
  p.review.counts.partly--;
  p.review.counts.wrong++;
  p.review.disagreements++;
  assert.notEqual(run().status, 0, 'three disagreements must refuse the unchanged pass');
  p.review.adjudication = 'inconclusive';
  p.verdict = 'inconclusive';
  p.stage3_eligible = false;
  const inconclusive = run();
  assert.equal(inconclusive.status, 0, inconclusive.stderr);
  assert.match(inconclusive.stdout, /disagreements: 3; adjudication: \*\*inconclusive\*\*; verdict: \*\*inconclusive\*\*/);
});

test('consultation A/B record names the tooling seed, the size refusal and a verdict script that applies the re-test rule in order', async t => {
  const doc = readFileSync('docs/research/design-map-consultation-ab.md', 'utf8');
  const study = readFileSync('ops/design_map_study.mjs', 'utf8');
  const power = readFileSync('docs/research/design-map-test-validity/power.mjs', 'utf8');
  assert.match(readFileSync('docs/README.md', 'utf8'), /\(research\/design-map-consultation-ab\.md\)/);
  // The seed: registered 20261025, but assign has no seed option and orders by the map's split seed.
  assert.match(doc, /registered seed 20261025/);
  assert.match(doc, /`study.manifest.source.seed`/);
  assert.match(study, /seed: study\.manifest\.source\.seed/);
  assert.doesNotMatch(study, /--seed/);
  assert.doesNotMatch(study, /'report'/);
  // The size refusal: a roster smaller than --size is refused, so 60 needs 60 eligible units.
  assert.match(doc, /`assignUnits` refuses a\s+smaller roster/);
  assert.match(study, /if \(units\.length < size\) fail\(`roster has \$\{units\.length\} eligible units; the study needs \$\{size\}`\)/);
  assert.match(doc, /decision rule/);
  // The interval is the one power.mjs registered for stage 3.
  assert.match(power, /a - b - 1\.2816 \* se > 0/);
  const { RULE, recount, lowerBound } = await import('../docs/research/design-map-consultation-ab/verdict.mjs');
  assert.equal(RULE.z, 1.2816);
  assert.equal(RULE.seed_registered, 20261025);
  assert.equal(RULE.min_merged_per_arm, 25);
  assert.equal(RULE.cost_ratio, 1.15);
  assert.equal(lowerBound(0.5, 30, 0.2, 30), 0.3 - 1.2816 * Math.sqrt((0.25 + 0.16) / 30));
  const mk = (arm, n, defects, applied, tokens, exposureFailures = 0) => Array.from({ length: n }, (_, i) => ({
    id: `p#${arm}${i}`, arm, kind: 'bugfix', pair: i, merged: true, exposure_ok: i >= exposureFailures, defect: i < defects,
    applied: arm === 'B' ? { project: i < applied, design: false } : undefined, findings: 1, ci_attempts: 1, first_pass: true, tokens, cost_usd: 1 }));
  const record = (a, b) => ({ status: 'test', program: 'p', seed: { registered: 20261025, tooling: 20261014 }, halves: { design: { eligible: false, reason: 'stopped at stage 1' } }, units: [...a, ...b] });
  const verdict = r => [r.step.verdict, r.halves.project.verdict, r.halves.design.verdict];
  assert.deepEqual(verdict(recount(record(mk('A', 30, 14, 0, 100), mk('B', 30, 5, 20, 110)))), ['required', 'required', 'not enrolled']);
  assert.deepEqual(verdict(recount(record(mk('A', 30, 5, 0, 100), mk('B', 30, 14, 20, 110)))), ['remove', 'remove', 'not enrolled']);
  assert.deepEqual(verdict(recount(record(mk('A', 30, 10, 0, 100), mk('B', 30, 10, 20, 120)))), ['remove', 'remove', 'not enrolled'], 'cost above 1.15 with no defect gain');
  assert.deepEqual(verdict(recount(record(mk('A', 30, 10, 0, 100), mk('B', 30, 9, 20, 110)))), ['optional', 'optional', 'not enrolled'], 'used, no harm, no shown benefit');
  assert.deepEqual(verdict(recount(record(mk('A', 30, 14, 0, 100), mk('B', 30, 5, 3, 110)))), ['required', 'remove', 'not enrolled'], 'a half applied by under one in five is not applicable whatever the step verdict');
  assert.deepEqual(verdict(recount(record(mk('A', 24, 14, 0, 100), mk('B', 30, 5, 20, 110)))), ['inconclusive', 'inconclusive', 'not enrolled'], 'under 25 complete merged units in an arm');
  assert.deepEqual(verdict(recount(record(mk('A', 30, 14, 0, 100, 7), mk('B', 30, 5, 20, 110)))), ['inconclusive', 'inconclusive', 'not enrolled'], 'exposure failures above one in five');
  // The committed record is unlaunched, and the report's Decision block is its recount.
  const committed = JSON.parse(readFileSync('docs/research/design-map-consultation-ab/outcomes.json', 'utf8'));
  assert.equal(committed.status, 'not launched');
  assert.deepEqual(committed.units, []);
  assert.equal(committed.seed.registered, 20261025);
  const output = execFileSync(process.execPath, ['docs/research/design-map-consultation-ab/verdict.mjs'], { encoding: 'utf8' });
  assert.match(output, /\| project map \| 0 \/ 0 \| \*\*inconclusive\*\*/);
  assert.match(output, /PASS: the committed outcomes record, its recount and the report agree/);
  const dir = mkdtempSync(join(tmpdir(), 'consultation-ab-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'drift.json'), JSON.stringify({ ...committed, program: 'drift' }));
  const drift = spawnExited(process.execPath, ['docs/research/design-map-consultation-ab/verdict.mjs', '--outcomes', join(dir, 'drift.json'), '--markdown'], { encoding: 'utf8' });
  assert.equal(drift.status, 0, drift.stderr);
  assert.doesNotMatch(drift.stdout, /PASS/);
  assert.ok(!doc.includes(drift.stdout.trim()), 'a record that differs from the committed one renders a block the report does not carry');
  // The observational use section: project codes by shape, applied and none-found per half, and the committed recount.
  const { record: useRecord, PROJECT_CODE, count } = await import('../docs/research/design-map-consultation-ab/use.mjs');
  assert.ok(PROJECT_CODE.test('PH23850B75CF5A382E3DA2-S1-MAP_RENDER_SPEED_TEST_CI_FLAKE'));
  assert.ok(!PROJECT_CODE.test('SDAE-18-BUSINESS_RULE_TEST_SET'));
  const body = '## Summary\n\nx\n\n## Design map\nDomains: testing-and-verification\nQueries: project: "q"; testing-and-verification: "q"\n- PH23850B75CF5A382E3DA2-S1-X: applied: here\n- SDAE-18-Y: not applicable: why\n- none found (project map): "q"\n\n## CI attempts\n- run 1\n';
  assert.deepEqual(useRecord(body).project, { applied: 1, not_applicable: 0, none_found: 1 });
  assert.deepEqual(useRecord(body).design, { applied: 0, not_applicable: 1, none_found: 0 });
  assert.equal(useRecord('no section'), null);
  const use = count({ merged: [{ number: 1, mergedAt: '2026-10-27T00:00:00Z', body, headRefName: 'feat/x-1' }, { number: 2, mergedAt: '2026-10-20T00:00:00Z', body }], log: [{ ts: '2026-10-27T00:00:00Z', session_id: 's', tool: 'cli-search', parameters: { map: 'project' } }] });
  assert.equal(use.pull_requests.merged, 1, 'since 2026-10-26 only');
  assert.equal(use.pull_requests.by_half.project.prs_applied, 1);
  assert.equal(use.query_log.by_half.project, 1);
  const useOutput = execFileSync(process.execPath, ['docs/research/design-map-consultation-ab/use.mjs'], { encoding: 'utf8' });
  assert.match(useOutput, /PASS: the committed use record and the report agree/);
  assert.match(doc, /Not the verdict: this section has no arms/);
});

test('live-run wake research distinguishes re-entry, deferred discoveries and observed cost', () => {
  const doc = readFileSync('docs/research/program-wake-live-run.md', 'utf8');
  const runtime = readFileSync('chain/program-runtime.mjs', 'utf8');
  const wake = runtime.slice(runtime.indexOf('export async function wakeProgram'));
  assert.match(doc, /calls `boundaryProgram` with `recheck: false`/);
  assert.match(wake, /fire = null/);
  assert.match(wake, /boundaryProgram\(id, \{ \.\.\.options, recheck: fire !== null \}\)/);
  assert.match(doc, /Found-only discoveries are recorded as `discovery-deferred` for stage-end review/);
  assert.match(runtime, /foundOnly\(end\)[\s\S]*appendProgramEvent\(ctx, 'discovery-deferred', \{ run_id: r.run_id, unit, review: 'stage-end' \}/);
  const review = runtime.slice(runtime.indexOf('export function needsSession'), runtime.indexOf('function stopIfDrained'));
  assert.match(review, /decision.pending\?\.length/);
  assert.match(review, /!discoveryDeferred\(ctx.entries, e.run_id, e.unit\)/);
  assert.match(doc, /records the observed transcript cost minus its baseline, or null when unavailable/);
  assert.match(runtime, /observed.cost_usd === null \? null : Math.max\(0, observed.cost_usd - \(lease.cost_before \?\? 0\)\)/);
});

test('RFC citation audit distinguishes expected refusals from separately approved adoption', () => {
  const doc = readFileSync('docs/research/design-map-rfc-citation-ranges.md', 'utf8');
  const cli = readFileSync('ops/design_map.mjs', 'utf8');
  const assembly = readFileSync('ops/design_map_assemble.mjs', 'utf8');
  const helper = readFileSync('docs/research/design-map-rfc-citation-ranges/audit.mjs', 'utf8');
  assert.match(doc, /Live writes require separate explicit operator approval/);
  assert.match(doc, /current CLI checks are expected to exit 1/);
  assert.match(doc, /32 label faults remain/);
  assert.match(doc, /lint --dir "\$SCRATCH\/source-audit" --sources "\$RFC_SOURCES"/);
  assert.match(cli, /lint:\['--sources','--segments'\]/);
  assert.match(doc, /assemble.*refuses faulty inputs before creating output/);
  const readInput = assembly.slice(assembly.indexOf('function readInput'), assembly.indexOf('function tradeOffs'));
  assert.match(readInput, /if\(map.faults.length\)throw new Error/);
  assert.ok(assembly.indexOf('maps=inputs.map(readInput)') < assembly.indexOf('mkdirSync(dirname(out)'));
  assert.match(doc, /--no-embed.*only skips embedding after split/);
  assert.match(assembly, /'--no-embed':'boolean'/);
  assert.match(doc, /hash` writes\s+indexes\/metadata/);
  assert.match(cli, /if\(cmd==='hash'\)console.log\(saveIndex\(dir,map\)\)/);
  assert.match(doc, /Do not swap this candidate/);
  assert.match(doc, /two positional directories and no force flag/);
  assert.match(assembly, /parseBuildArgs\(argv.slice\(1\),\{\}\)/);
  assert.match(assembly, /if\(pos.length!==2\)throw new Error/);
  assert.match(assembly, /if\(!currentEmbeddings\(next,map,embedSettings\(\)\)\)/);
  assert.match(doc, /two renames are not one atomic transaction/);
  assert.match(assembly, /catch\(error\) \{\n    if\(previous\) \{ [^\n]*renameSync\(previous,live\); \}\n    throw error;/);
  assert.match(doc, /baseline check deliberately refuses/);
  assert.match(helper, /assert.deepEqual\(inputs, baseline.inputs_before/);
  assert.match(doc, /verify` re-reads the external inputs and full candidate/);
  assert.match(helper, /inspect\(live, sources, original, join\(out, 'candidate'\)\)/);
});

test('RFC procedure adoption report matches current lint, assemble and swap boundaries', () => {
  const doc = readFileSync('docs/research/design-map-rfc-procedure-repair.md', 'utf8');
  const assemble = readFileSync('ops/design_map_assemble.mjs', 'utf8');
  const cli = readFileSync('ops/design_map.mjs', 'utf8');
  assert.match(doc, /Live writes require separate explicit operator approval/);
  assert.match(doc, /assemble --out "\$SCRATCH\/assembled-check" "\$SCRATCH\/candidate" --no-embed/);
  assert.match(assemble, /'--no-embed':'boolean'/);
  assert.match(assemble, /if\(present\(out\)\)throw new Error\(`output exists/);
  assert.match(doc, /assemble.*refuses faulty\s+inputs/);
  assert.match(assemble, /if\(map.faults.length\)throw new Error/);
  assert.match(doc, /lint --dir "\$SCRATCH\/source-audit" --sources "\$RFC_SOURCES"/);
  assert.match(cli, /lint:\['--sources','--segments'\]/);
  assert.match(doc, /hash` writes indexes\/metadata/);
  assert.match(cli, /if\(cmd==='hash'\)console.log\(saveIndex\(dir,map\)\)/);
  assert.match(doc, /swap "\$NEXT" "\$LIVE_MAP"/);
  assert.match(assemble, /if\(pos.length!==2\)throw new Error\('swap needs <new map> <live map>'\)/);
  assert.match(doc, /old map cannot be swapped back through the current validator/);
  assert.ok(assemble.indexOf('if(map.faults.length)', assemble.indexOf('export function swap'))
    < assemble.indexOf('renameSync(live,previous)'));
  assert.match(assemble, /if\(!currentEmbeddings\(next,map,embedSettings\(\)\)\)/);
  assert.match(assemble, /catch\(error\) \{\n    if\(previous\) \{ [^\n]*renameSync\(previous,live\); \}\n    throw error;/);
  assert.match(doc, /operator-approved offline recovery procedure/);
});

// EN-MVIXIGITTPRC: sentence-presence checks only; agent behaviour is not exercised here.
const featureTestRules = () => readFileSync('templates/kinds/feature.md', 'utf8')
  .split('## Tests that prove it')[1].replace(/\s+/g, ' ');

test('feature tests cover a failure at the feature boundary (presence-only)', () => {
  const rules = featureTestRules();
  assert.ok(rules.includes("A failure mode, not only the happy path, naming the feature's own boundary: the malformed input, missing file or failed subprocess it will meet, asserting it refuses or reports rather than carrying on."));
});

test('feature assertions observe the outcome named by the criterion (presence-only)', () => {
  const rules = featureTestRules();
  assert.ok(rules.includes("Assert the outcome the criterion states (printed JSON, exit code, the file written), never a private field, a stub's call count or that a row merely exists."));
});

test('feature stubs replace a process boundary while the module under test stays real (presence-only)', () => {
  const rules = featureTestRules();
  assert.ok(rules.includes('A stub stands in for a process boundary, never for the module under test.'));
});

test('feature criteria map each rule to one named test (presence-only)', () => {
  assert.ok(featureTestRules().includes('one named test per criterion rule'));
});

test('feature cases must prove something beyond the other named cases (presence-only)', () => {
  assert.ok(featureTestRules().includes('no case that proves nothing a named case already proves'));
});

// docs/UI-DESIGN.md advertises only what exists: Claude Code's documented built-in commands (code.claude.com/docs/en/commands,
// 2026-10-26), Refero's official endpoint and documentation, the shipped orbit ui-design verbs, no token and the checked versions.
test('UI-DESIGN names only documented commands, the official Refero endpoint, the shipped verbs and no token', async () => {
  const doc = readFileSync('docs/UI-DESIGN.md', 'utf8');
  const builtins = new Set(['/design', '/design-sync', '/mcp', '/plugin']);
  const slashes = [...new Set([...doc.matchAll(/`(\/[a-z][a-z-]*)/g)].map(m => m[1]))];
  assert.deepEqual(slashes.filter(s => !builtins.has(s)), [], 'every slash command named is a documented Claude Code built-in');
  assert.ok(!/Codex[^.\n]*runs? `\/design/.test(doc), 'Codex is never told to run a Claude Code slash command');
  const hosts = [...new Set([...doc.matchAll(/https?:\/\/([a-z0-9.-]+)/g)].map(m => m[1]))].sort();
  assert.deepEqual(hosts, ['api.refero.design', 'code.claude.com', 'doc.refero.design', 'github.com', 'learn.chatgpt.com'], 'no undocumented vendor endpoint');
  assert.deepEqual([...new Set([...doc.matchAll(/https?:\/\/[^\s)`,]+\/mcp(?![/\w-])/g)].map(m => m[0]))], ['https://api.refero.design/mcp'], 'the one MCP endpoint is Refero\'s official one (its documentation page is not an endpoint)');
  const { looksLikeSecret, REFERO, CLAUDE_DESIGN } = await import('../lib/ui-design.mjs');
  assert.ok(!looksLikeSecret(doc), 'no token');
  assert.ok(doc.includes(REFERO.url) && doc.includes(CLAUDE_DESIGN.minVersion) && doc.includes(CLAUDE_DESIGN.standaloneCloses), 'the doc states the code\'s constants');
  const verbs = [...doc.matchAll(/orbit ui-design ([a-z]+)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(verbs)].filter(v => !['preflight', 'scope', 'handoff', 'brief', 'smoke'].includes(v)), [], 'only shipped verbs');
  assert.match(doc, /Claude Code `2\.1\.\d+ \(Claude Code\)`/);
  assert.match(doc, /`codex-cli \d+\.\d+\.\d+`/);
  for (const state of ['`ready`', '`installed`', '`auth-required`', '`unavailable`', '`error`']) assert.ok(doc.includes(state), state);
  assert.match(doc, /Status on \d{4}-\d{2}-\d{2}: pending/, 'the smoke result is pending until the operator authenticates');
  assert.ok(readFileSync('docs/README.md', 'utf8').includes('](UI-DESIGN.md)'));
  for (const key of ['uiDesign.enabled', 'uiDesign.refero', 'uiDesign.claudeDesign', 'uiDesign.tags', 'uiDesign.handoffs']) assert.ok(readFileSync('docs/CONFIG.md', 'utf8').includes(`\`${key}\``), key);
});

test('the Ops guide offers shipped slash commands and skills', () => {
  const doc = readFileSync('docs/OPS-MENU.md', 'utf8');
  // clear and resume are provider built-ins; Orbit supplies the remaining commands.
  const commands = new Set(['clear', 'resume', ...readdirSync('plugin/commands').filter(f => f.endsWith('.md')).map(f => f.slice(0, -3))]);
  const skills = new Set(readdirSync('plugin/skills').filter(name => existsSync(`plugin/skills/${name}/SKILL.md`)));
  const missing = [
    ...[...doc.matchAll(/`\/([a-z][a-z-]*)`/g)].filter(([, name]) => !commands.has(name)).map(([, name]) => `/${name}`),
    ...[...doc.matchAll(/`([a-z][a-z-]*)` skill/g)].filter(([, name]) => !skills.has(name)).map(([, name]) => `${name} skill`),
  ];
  assert.deepEqual([...new Set(missing)], [], 'every offered Orbit command and skill must exist');
});

test('Aristotle research separates proposed live handback from existing next-session handovers', () => {
  const doc = readFileSync('docs/research/aristotle-voice-and-brake-launch.md', 'utf8');
  assert.match(readFileSync('docs/README.md', 'utf8'), /research\/aristotle-voice-and-brake-launch.md/);
  assert.match(doc, /not a shipped Aristotle interface/);
  assert.match(doc, /consumes it at clear, once, with a 24-hour limit/);
  const handoff = readFileSync('plugin/lib/handoff.mjs', 'utf8');
  assert.match(handoff, /MAX_AGE_MS = 24 \* 3600 \* 1000/);
  assert.match(handoff, /renameSync\(state\.file, containedPath\(dir, "handoff\.consumed\.md"\)\)/);
  assert.match(doc, /supplies fallback context when exact-session resume is unavailable/);
  assert.match(readFileSync('ops/seedling.mjs', 'utf8'), /handoff: saved.text/);
  assert.match(doc, /Existing deck \(at the time of this experiment\): select its saved Ops tab and return/);
  assert.match(doc, /OPS-MENU.md#agent-deck-recovery/);
  assert.match(doc, /It adds no Aristotle bar/);
  assert.match(readFileSync('docs/OPS-MENU.md', 'utf8'), /## Agent Deck recovery/);
  const trigger = JSON.parse(readFileSync('docs/research/aristotle-voice-and-brake-launch/trigger.json', 'utf8'));
  assert.equal(trigger.bottomRowsAfterResize, 3);
  assert.equal(Buffer.from(trigger.mousePressHex, 'hex').toString(), '\x1b[<0;2;1M');
  assert.match(doc, /\*\*3 rows\*\*/);
  assert.match(doc, /No verified automatic answer route exists for an already open dialog/);
  assert.match(doc, /\*\*Proposed files\/config:\*\*/);
  assert.match(doc, /separate, GPL-compliant optional worker/);
});

test('Aristotle teaching guide pairs its commands, method sections, shipped digest route and manual handback with code', () => {
  const doc = readFileSync('docs/ARISTOTLE.md', 'utf8'), help = operatorHelp('aristotle');
  for (const example of ['orbit aristotle --dry-run', 'orbit aristotle qualify', 'orbit aristotle --codex', 'orbit aristotle --brake <manifest.json>', 'orbit aristotle finish --session <id>', 'orbit aristotle stop']) assert.ok(doc.includes(example), example);
  for (const flag of ['--dry-run', '--brake', '--codex', 'qualify', 'finish --session', 'stop', 'open', 'brake-manifest', '--drop-answer', '--voice off']) assert.ok(help.includes(flag), `help lacks ${flag}`);
  const practices = readFileSync('templates/aristotle/practices.md', 'utf8');
  for (const section of ['Baseline', 'Depth levels', 'Chat', 'Rebaseline', 'Sources', 'Citations', 'When the record is silent', 'Profile', 'Session notes', 'Voice', 'Brake recap', 'Unlanded sources', 'Memory and handback']) assert.match(practices, new RegExp(`^## ${section}$`, 'm'));
  assert.match(readFileSync('ops/aristotle_brief.mjs', 'utf8'), /templates\/aristotle\/practices\.md/);
  assert.match(doc, /the fork remains a proposal: no `--resume`, `--fork-session` or\nCodex fork path exists/);
  const launcher = readFileSync('ops/aristotle.mjs', 'utf8');
  assert.match(launcher, /launch: \{ bin: provider, argv, cwd: neutral, fresh: true, resume: null, fork: null \}/);
  assert.doesNotMatch(launcher, /--resume|--fork-session/);
  assert.match(doc, /answer-ready for manual transfer/); assert.match(launcher, /delivery: 'manual transfer'|nothing was typed into it/);
  assert.match(doc, /three rows in the research window/);
  assert.equal(JSON.parse(readFileSync('docs/research/aristotle-voice-and-brake-launch/trigger.json', 'utf8')).bottomRowsAfterResize, 3);
  assert.match(doc, /older\nthan 90 days, rebaselined and free of unresolved critiques/); assert.match(readFileSync('ops/aristotle_store.mjs', 'utf8'), /90\*86400000 && e\.rebaselined && !e\.critiques\.length/);
  assert.match(doc, /orbit memory inbox-add/); assert.match(readFileSync('ops/aristotle_session.mjs', 'utf8'), /'memory','inbox-add','--topic-file'/);
  assert.match(doc, /Fn\/Globe twice/); assert.match(doc, /node ops\/socrates\.mjs --reviewer codex --file/);
  assert.match(doc, /ORBIT_ARISTOTLE_MODEL/); assert.match(launcher, /ORBIT_ARISTOTLE_MODEL/);
  const glossary = JSON.parse(readFileSync('docs/GLOSSARY.json', 'utf8')).terms.find(entry => entry.term === 'ARISTOTLE');
  assert.equal(glossary.where, 'Ops · WORK'); assert.match(glossary.text, /orbit aristotle/);
  assert.match(readFileSync('docs/AGENT-REFERENCE.md', 'utf8'), /\| ARISTOTLE \| `orbit aristotle`/);
});

test('Aristotle live qualification preserves failed Ghostty routes and separates the manually staged click', () => {
  const doc = readFileSync('docs/ARISTOTLE.md', 'utf8').split('### Live qualification\n')[1]?.split('\n## ')[0];
  assert.ok(doc, 'the inline control has a live qualification record');
  const evidence = JSON.parse(readFileSync('docs/research/aristotle-inline-bar-qualification.json', 'utf8'));
  assert.ok(doc.includes(`not qualified on Ghostty ${evidence.ghosttyVersion}`));
  assert.ok(doc.includes(evidence.sourceCommit));
  assert.ok(doc.includes(evidence.versionCommand));
  assert.ok(doc.includes(evidence.open.command));
  assert.ok(doc.includes(evidence.open.stderr.trim()));
  assert.ok(doc.includes(JSON.stringify(evidence.independentClick.refusal)));
  assert.match(doc, /started manually/);
  assert.match(doc, /API-generated click, not a physical mouse check/);
  assert.match(doc, /fixture tests remain the only passing evidence/);
  assert.equal(evidence.open.exitCode, 1);
  assert.equal(evidence.open.barStarted, false);
  assert.deepEqual(evidence.open.splitSize, { rows: 3, columns: 186 });
  assert.equal(evidence.independentClick.newTabOpened, true);
  assert.equal(evidence.independentClick.teachingSessionStarted, false);
  const source = readFileSync('ops/aristotle_bar.mjs', 'utf8');
  for (const step of ['new_split:down', 'resize_split:down,10000', 'new tab in front window',
    'tell terminal id (contents of candidate) to input text (item 2 of argv)',
    'tell focused terminal of t to input text (item 3 of argv)']) assert.ok(source.includes(step), step);
  assert.match(source, /reason: `launch failed: \$\{error\.message\}`/);
  const fake = readFileSync('tests/fixtures/aristotle-ghostty.mjs', 'utf8');
  for (const step of ['new_split:down', 'new tab in front window']) assert.ok(fake.includes(`script.includes('${step}')`));
});

test('local-suite overlap study preserves its snapshot and points to the released affected-test loop', () => {
  const doc = readFileSync('docs/research/overlap-local-suite.md', 'utf8');
  for (const section of ['Current order', 'Proposed order', 'What must still hold', 'Merge hold',
    'Cost and saving', 'Critique', 'Recommendation']) assert.ok(doc.includes(`## ${section}`), section);
  const sources = Object.fromEntries(['chain/briefs/AGENT.md', 'chain/briefs/BACKLOG-UNIT.md',
    'ops/task_brief.mjs', 'plugin/lib/autonomy.mjs', 'ops/load.mjs', 'ops/acceptance_evidence.mjs',
    '.github/workflows/test.yml', 'docs/BATCH.md'].map(path => {
    assert.ok(doc.includes(`\`${path}\``), `study names ${path}`);
    return [path, readFileSync(path, 'utf8')];
  }));
  for (const path of ['chain/briefs/AGENT.md', 'chain/briefs/BACKLOG-UNIT.md']) {
    assert.match(sources[path], /orbit test affected/);
    assert.match(sources[path], /suite-green/);
  }
  assert.match(sources['ops/task_brief.mjs'], /orbit test affected/);
  assert.match(doc, /2026-10-19 snapshot, not today's execution brief/);
  assert.match(doc, /program requests rank before side requests, with FIFO within priority/);
  assert.ok(sources['ops/load.mjs'].includes("(a.priority === 'program' ? 0 : 1) - (b.priority === 'program' ? 0 : 1) || a.enqueued - b.enqueued"));
  assert.ok(sources['ops/load.mjs'].includes("if (holder || waiters[0]?.id !== owner.id) return false"));
  assert.ok(sources['ops/load.mjs'].includes("['nice', '-n', '10', ...command]"));
  assert.match(doc, /queue auto-merge at once/);
  assert.match(yoloRules({ migrations: 'none', since: '2026-10-19' }), /queue the merge at once/);
  const ending = sources['chain/briefs/AGENT.md'].split('## 3. Ending a unit')[1];
  assert.ok(ending.indexOf('suite-green') < ending.indexOf('2. **Close**'));
  assert.ok(ending.indexOf('2. **Close**') < ending.indexOf('git push -u origin'));
  assert.match(doc, /EN-MV9GSKJYWB8L remains BLOCKED/);
  const removal = readFileSync(existsSync('backlog/en-mv9gskjywb8l.md') ? 'backlog/en-mv9gskjywb8l.md' : 'backlog/archive/en-mv9gskjywb8l.md', 'utf8');
  // Released by the operator on the restated gate (2026-10-20); the reversal rule below stays its guard.
  assert.doesNotMatch(removal, /status: BLOCKED/);
  assert.match(removal, /Operator decision \(2026-10-20\): released\./);
  assert.match(removal, /more than 1\.35 attempts per PR over ten accepted units/);
  assert.match(doc, /more than 1\.35 CI attempts per PR over ten accepted units/);
  assert.match(doc, /Recommendation: defer a briefs-only rollout/);
});

// EN-MW1S8FDF8MPS: the CI recovery section's claims, each paired with the code or instruction it describes. The
// worked examples and the audit are presence pins here; their substance is reviewed in the pull request.
test('CI recovery allowance docs agree with the briefs, the attempt parsers and the unchanged playbook', async () => {
  const batch = readFileSync('docs/BATCH.md', 'utf8');
  const section = batch.split('\n### CI recovery allowance\n')[1].split('\n### ')[0];
  const flat = section.replace(/\s+/g, ' ');
  assert.match(section, /^#### CI recovery evidence$/m);
  const agent = readFileSync('chain/briefs/AGENT.md', 'utf8').replace(/\s+/g, ' ');
  const rule4 = yoloRules({ migrations: 'none', since: '2026-10-06' });
  const task = readFileSync('ops/task_brief.mjs', 'utf8');
  for (const claim of ['never a third', 'replacement pull requests', 'recovery history is unknown', '`CI recovery: declined`']) {
    assert.ok(flat.includes(claim), `docs: ${claim}`);
    assert.ok(agent.includes(claim), `agent brief: ${claim}`);
    assert.ok(rule4.includes(claim), `yolo rule 4: ${claim}`);
  }
  assert.match(task, /recovery history is unknown/);
  for (const text of [flat, agent]) {
    assert.ok(text.includes('`flaky retry (infrastructure: <evidence>)`'));
    assert.ok(text.includes('`flaky retry (uncertain: <evidence>)`'));
    assert.ok(text.includes('gh run view <run> --json attempt,status,conclusion,headSha'));
    assert.ok(text.includes('ops/backlog_cli.mjs route <id> ops --detail "recovery history is unknown: <what is missing>"'));
  }
  assert.match(readFileSync('ops/backlog_cli.mjs', 'utf8'), /route/);
  for (const example of ['Runner outage, then a defect', 'Same failure, nothing new', 'Changed signature alone',
    'New infrastructure evidence', 'Recovery, then repairs', 'Successor after two recoveries', 'Replaced pull request',
    'Interrupted request', 'Missing history']) assert.ok(section.includes(`| ${example} |`), example);

  // The cause prefixes are the seven they were, and the documented request and attempt lines read as the docs say.
  const { CAUSES, parseCiAttempts } = await import('../ops/einstein_scan.mjs');
  const { CAUSES: collectorCauses, attemptCauses } = await import('./helpers/ci-evidence.mjs');
  const seven = ['first', 'fix round', 'flaky retry', 'flaky republication', 'main integration', 'conflict', 'evidence'];
  assert.deepEqual([...CAUSES], seven);
  assert.deepEqual([...collectorCauses], seven);
  const request = section.match(/^Recovery request 1 of 2: run (\d+) attempt 2, head [0-9a-f]+, .*$/m);
  assert.ok(request, 'the docs show a request line');
  const bullet = flat.match(/`(- run \d+ attempt 2, head [0-9a-f]+, failure, flaky retry \(infrastructure: [^`]*\))`/);
  assert.ok(bullet, 'the docs show the attempt bullet');
  const body = ['## CI attempts', `- run ${request[1]}, head 1a2b3c4d, failure, first`, request[0], bullet[1], '', '## Next'].join('\n');
  const parsed = parseCiAttempts(body);
  assert.deepEqual(parsed.malformed, [], 'a request line is prose, not a malformed run');
  assert.deepEqual(parsed.rows.map((r) => r.cause), ['first', 'flaky retry']);
  assert.equal(attemptCauses(body)[request[1]], 'first', 'the request line does not replace the cause already stated for its run');

  // The aggregate is not redefined: the section points at the shared reader and says a rerun still counts.
  assert.ok(flat.includes('`ci_attempts` and `first_pass` keep their definitions (`orbit chain ci-rounds --pr <pr> --json`)'));
  assert.match(readFileSync('bin/orbit', 'utf8'), /\|ci-rounds\)/);

  // docs/PROGRAM.md: the fresh-agent retry is what the playbook still does, and it refills nothing.
  const program = readFileSync('docs/PROGRAM.md', 'utf8').replace(/\s+/g, ' ');
  assert.ok(program.includes('follows the CI recovery allowance (docs/BATCH.md, "CI recovery allowance")'));
  assert.ok(program.includes('it does not refill the recovery allowance'));
  assert.ok(program.includes('The playbook counts none of this'));
  const { respond } = await import('../chain/playbook.mjs');
  const until = '2026-10-07T10:00:00.000Z';
  const stop = { code: 'test-failure', detail: '', until, run_id: 'r2', stage: 's', lane: 0, first_unit: 2 };
  assert.equal(respond(stop).action, 'retry');
  assert.equal(respond(stop).cap, 1);
  const spent = respond(stop, [{ event: 'health', ts: until, stage: 's', lane: 0, first_unit: 2, code: 'test-failure', run_id: 'r1', response: 'retry', count: 1 }]);
  assert.equal(spent.action, 'route');
  assert.equal(spent.skip, true);
});

test('CI attempt guidance records fix-round layers without changing the aggregate reversal threshold', () => {
  const doc = readFileSync('docs/BATCH.md', 'utf8').replace(/\s+/g, ' ');
  const attempts = doc.split('Each unit and dispatch brief makes the pull request body carry')[1]
    .split('The original research collectors')[0];
  assert.ok(attempts.includes('`fix round (code|test|env|premise)`'));
  assert.ok(attempts.includes('the first two words, `fix round`'));
  assert.ok(attempts.includes('`flaky retry (environment: <evidence>)`'));
  const reversal = doc.split('**Reversal rule:**')[1].split('The operator released this rollout')[0];
  assert.ok(reversal.includes('1.35 over ten accepted units'));
  assert.ok(reversal.includes('split fix rounds by layer (`code`, `test`, `env`, `premise`)'));
  assert.ok(reversal.includes('Keep the aggregate attempts-per-PR series and its threshold unchanged'));
});

test('local-suite overlap study pins the closure audit and whole-PR scope counterexample', () => {
  const doc = readFileSync('docs/research/overlap-local-suite.md', 'utf8');
  const workflow = readFileSync('.github/workflows/test.yml', 'utf8');
  const audit = readFileSync('ops/acceptance_evidence.mjs', 'utf8');
  assert.ok(doc.includes('git diff --name-only "$BASE...$HEAD"'));
  assert.ok(workflow.includes('files=$(git diff --name-only --no-renames "$BASE...$HEAD")'));
  assert.ok(workflow.includes(`if [ -n "$files" ]; then only=$(printf '%s\\n' "$files" | node chain/base-verdict.mjs backlog-only --tip HEAD)`));
  assert.ok(workflow.includes('if [ "$only" = false ] && [ "$EVENT" = push ]'));
  assert.match(doc, /Verified tested-tree reuse is selected for main\npushes/);
  assert.match(workflow, /cancel-in-progress:.*github\.event_name == 'pull_request'/);
  assert.match(doc, /newly archived DONE tasks/);
  assert.ok(audit.includes("'--diff-filter=AM', '-z', `${base}...${head}`"));
  assert.ok(audit.includes("if (task.status !== 'DONE') continue"));
  assert.match(workflow, /--suite-command 'npm test'.*--suite-aggregate ci-ok/);
  assert.match(doc, /audit currently gates nothing/);
  assert.match(readFileSync('docs/BATCH.md', 'utf8'), /\*\*It gates nothing\.\*\*/);
  assert.match(doc, /No suite-green mark, DONE closure/);
  assert.match(doc, /A known flake remains a failed local run/);
  assert.match(doc, /Proposed control: draft until local green, final-head CI green and acceptance checks complete/);
  for (const file of ['overlap-local-suite.socrates-claude.md', 'overlap-local-suite.dispositions.md']) {
    assert.ok(doc.includes(`](${file})`));
    assert.ok(statSync(`docs/research/${file}`).isFile());
  }
});

test('local-suite overlap arithmetic uses the recorded green unit pairs and labels the failed A1 run', () => {
  const doc = readFileSync('docs/research/overlap-local-suite.md', 'utf8');
  const data = JSON.parse(readFileSync('docs/research/validation-after-optimisation.json', 'utf8'));
  for (const pr of [405, 407]) {
    const local = data.local_markdown_supplement.find(r => r.pr === pr && r.exit === 0);
    const hosted = data.pr_runs.find(r => r.pr === pr && r.final_head && r.conclusion === 'success');
    const l = local.wall_s, c = hosted.run_to_ci_ok_s;
    assert.ok(doc.includes(`| PR #${pr} / ${hosted.run} | ${l} | ${c} | ${(l + c).toFixed(3)} | ${Math.max(l, c)} | ${Math.min(l, c)} |`));
  }
  const a1 = readFileSync('backlog/archive/ch-mvemuce0j54r.md', 'utf8');
  for (const value of ['661.8 s', '22 min', '39196077979', '704 s']) {
    assert.ok(a1.includes(value), value);
    assert.ok(doc.includes(value), value);
  }
  assert.match(a1, /704 s \(failure:/);
  assert.match(doc, /704 s and \*\*failed\*\*/);
  assert.match(doc, /assume `Q = 0` for illustration, not as an observation/);
  assert.match(doc, /No benchmark or measurement suite was run/);
  const quality = data.closeout_supplement.quality;
  assert.equal(quality.latest_ten_prs.length, 10);
  assert.equal(quality.latest_ten_publications, 17);
  assert.equal(quality.latest_ten_ratio, 1.7);
  assert.equal(data.quality.github_reruns, 0);
  assert.ok(doc.includes('closeout_supplement.quality.latest_ten_publications: 17'));
  assert.match(doc, /The 1\.35 reversal has not fired for overlap or local removal/);
  assert.match(doc, /Earlier failure feedback is a real possible benefit/);
});

test('local-suite overlap refresh pairs three-shard proof and timing claims with current sources and recorded runs', () => {
  const doc = readFileSync('docs/research/overlap-local-suite.md', 'utf8');
  const workflow = readFileSync('.github/workflows/test.yml', 'utf8');
  const matrix = workflow.split('matrix:')[1].split('runs-on:')[0];
  assert.deepEqual([...matrix.matchAll(/shard: (\d+)\s+total: (\d+)/g)].map(m => [+m[1], +m[2]]), [[1, 3], [2, 3], [3, 3]]);
  assert.deepEqual(REQUIRED_JOBS, ['test (ubuntu-latest, 1)', 'test (ubuntu-latest, 2)', 'test (ubuntu-latest, 3)', 'test-macos']);
  for (const file of ['AGENTS.md', 'docs/BATCH.md']) assert.match(readFileSync(file, 'utf8'), /three Ubuntu shards/);
  assert.match(doc, /three Ubuntu shards and macOS/);
  assert.match(doc, /`chain\/base-verdict.mjs` requires all three Ubuntu executions plus macOS/);
  assert.match(workflow, /name: acceptance evidence\s+if: matrix.shard == 1/);
  assert.match(doc, /acceptance audit still runs on Ubuntu shard 1 only/);

  const data = JSON.parse(readFileSync('docs/research/overlap-local-suite-ci-refresh.json', 'utf8'));
  const seconds = (a, b) => (Date.parse(b) - Date.parse(a)) / 1000;
  const [before, current] = data.runs;
  assert.deepEqual(data.runs.map(r => r.run_id), [39210119207, 39217699345]);
  for (const run of data.runs) {
    assert.equal(run.conclusion, 'success');
    assert.equal(run.macos_conclusion, 'success');
    assert.equal(seconds(run.created_at, run.ci_ok_completed_at), run.run_to_ci_ok_s);
    assert.equal(run.jobs.length, run.ubuntu_shards);
    const functional = run.jobs.map(job => {
      assert.equal(job.conclusion, 'success');
      const step = job.steps.find(s => s.name === 'Ubuntu functional shard');
      assert.equal(step.conclusion, 'success');
      return seconds(step.startedAt, step.completedAt);
    });
    assert.ok(doc.includes(`${run.run_id} | ${functional.join(' / ')}${functional.length === 2 ? ' / —' : ''} | ${run.run_to_ci_ok_s} | success |`));
  }
  const audit = current.jobs.map(j => j.steps.find(s => s.name === 'acceptance evidence'));
  assert.deepEqual(audit.map(s => s.conclusion), ['success', 'skipped', 'skipped']);
  assert.equal(seconds(audit[0].startedAt, audit[0].completedAt), 26);
  assert.match(doc, /acceptance audit took 26 s/);
  assert.equal(before.run_to_ci_ok_s - current.run_to_ci_ok_s, 205);
  assert.equal(((1 - current.run_to_ci_ok_s / before.run_to_ci_ok_s) * 100).toFixed(1), '30.1');
  assert.match(doc, /one three-shard observation/);
  assert.match(doc, /### Historical two-shard examples/);
  assert.match(doc, /Deferral is unchanged after #429/);
  assert.ok(doc.includes(`${(703.466 + current.run_to_ci_ok_s).toFixed(3)} s`));
  const row = readFileSync('docs/plans/validation-delivery/next-steps/PLAN.md', 'utf8').split('\n').find(l => l.startsWith('| 4. Study overlapping'));
  assert.ok(row.includes('](../../../research/overlap-local-suite.md)'));
  assert.ok(row.includes('defer the briefs-only rollout'));
  assert.ok(row.includes('476 s from 681 s'));
});

// The studies whose "Repository claim checks" block this file runs. Their commands read live files, so each such file
// must select this test through a row in tests/fixtures/review-coverage-extra/ (or its one row in review-coverage.json),
// or `orbit test affected` misses it.
const EXECUTED_CLAIM_CHECKS = ['docs/research/gate-reachability.md'];
const EXTRA_DIR = 'tests/fixtures/review-coverage-extra';
/** The main map and each map in the extra-map directory. */
const coverageMaps = () => ['tests/fixtures/review-coverage.json',
  ...readdirSync(EXTRA_DIR).filter(name => name.endsWith('.json')).sort().map(name => `${EXTRA_DIR}/${name}`)]
  .map(file => JSON.parse(readFileSync(file, 'utf8')));
const claimBlock = doc => doc.split('## Repository claim checks')[1].split('```sh\n')[1].split('```')[0];

/** Tracked files a claim block names that a change would not route to this test. A `<rev>:<path>` read is pinned. */
function unattributedClaimPaths(block, maps, tracked, self = 'tests/operator-docs.test.mjs') {
  const named = [...block.matchAll(/(?<![\w.\/:-])(?:\.\/)?([\w.-]+(?:\/[\w.-]+)*)/g)].map(m => m[1]);
  return [...new Set(named)].filter(file => tracked.has(file)
    && !maps.some(map => [map[file] ?? []].flat().includes(self))).sort();
}

test('executed claim checks hold, and every live file they read selects this test', () => {
  const maps = coverageMaps();
  const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean));
  for (const study of EXECUTED_CLAIM_CHECKS) {
    const block = claimBlock(readFileSync(study, 'utf8'));
    for (const line of block.split('\n').filter(Boolean)) {
      const command = line.replace(/\s+#.*$/, '');
      assert.equal(spawnExited('sh', ['-c', command], { encoding: 'utf8' }).status, 0, `${study}: ${command}`);
    }
    assert.deepEqual(unattributedClaimPaths(block, maps, tracked), [],
      `${study}: map these to tests/operator-docs.test.mjs in a file in tests/fixtures/review-coverage-extra/`);
  }
});

test('a claim block naming a file whose row lacks this test is reported; a pinned revision read is not', () => {
  const tracked = new Set(['ops/a.mjs', 'ops/b.mjs', 'package.json', 'tests/c.test.mjs', 'tests/fixtures/d.json']);
  const map = { 'ops/a.mjs': 'tests/a.test.mjs', 'ops/b.mjs': 'tests/b.test.mjs' };
  const extra = { 'ops/a.mjs': ['tests/x.test.mjs', 'tests/operator-docs.test.mjs'] };
  const block = [
    "grep -n 'x' ops/a.mjs ./ops/b.mjs                 # b's row names another test only",
    "! grep -n 'y' package.json                         # no row at all",
    "node --test --test-name-pattern='z' tests/c.test.mjs",
    "git show 0123abc:tests/fixtures/d.json | grep -q w  # pinned, so a live edit cannot break it",
    "grep -q 'v' ops/missing.mjs                        # untracked: the command itself fails",
  ].join('\n');
  assert.deepEqual(unattributedClaimPaths(block, [map, extra], tracked), ['ops/b.mjs', 'package.json', 'tests/c.test.mjs']);
  assert.deepEqual(unattributedClaimPaths(block, [map, {
    ...extra, 'ops/b.mjs': 'tests/operator-docs.test.mjs', 'package.json': ['tests/operator-docs.test.mjs'],
    'tests/c.test.mjs': 'tests/operator-docs.test.mjs',
  }], tracked), []);
  // a one-test row in the main map attributes its file too; without the extra map, ops/a.mjs is unattributed again
  assert.deepEqual(unattributedClaimPaths(block, [{ ...map, 'ops/b.mjs': 'tests/operator-docs.test.mjs' }], tracked),
    ['ops/a.mjs', 'package.json', 'tests/c.test.mjs']);
});

// This test also reads, runs and imports runtime files by literal path (T-MVHB6MHIH3OW), so each must select it
// too. Doc text (docs/**, top-level *.md: BF-MVHPZWXCYKXP's), task files (backlog/**), test code (tests/**) and
// manual prototypes (experiments/**, which tests/jev-retrieval.test.mjs keeps out of every other file) are not
// runtime files. A path built at run time (a readdirSync walk, a template) is not seen.
const notRuntime = /^(?:docs|backlog|tests|experiments)\/|^[^/]+\.md$/;

/** Tracked runtime files a test's source quotes as a whole path or imports relatively, that select it from neither map. */
function unattributedSourcePaths(source, maps, tracked, self = 'tests/operator-docs.test.mjs') {
  const quoted = [...source.matchAll(/(['"`])([\w.\/-]+)\1/g)].map(m => m[2]);
  const imported = [...source.matchAll(/\b(?:from|import)\s*\(?\s*(['"])(\.\.?\/[^'"]+)\1/g)]
    .map(m => posix.join(posix.dirname(self), m[2]));
  return [...new Set([...quoted, ...imported])].filter(file => tracked.has(file) && !notRuntime.test(file)
    && !maps.some(map => [map[file] ?? []].flat().includes(self))).sort();
}

test('every runtime file this test reads or imports by a literal path selects it', () => {
  const maps = coverageMaps();
  const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean));
  assert.deepEqual(unattributedSourcePaths(readFileSync('tests/operator-docs.test.mjs', 'utf8'), maps, tracked), [],
    'map these to tests/operator-docs.test.mjs in a file in tests/fixtures/review-coverage-extra/');
});

test('a new literal read or relative import of an unattributed runtime file is reported; doc text, tests and prototypes are not', () => {
  const tracked = new Set(['ops/a.mjs', 'ops/b.mjs', 'ops/c.mjs', 'install.sh', 'docs/X.md', 'AGENTS.md',
    'backlog/t-1.md', 'tests/d.test.mjs', 'tests/helpers/e.mjs', 'experiments/x/cli.mjs']);
  const map = { 'ops/a.mjs': 'tests/a.test.mjs', 'ops/b.mjs': 'tests/b.test.mjs', 'ops/c.mjs': 'tests/operator-docs.test.mjs' };
  const extra = { 'ops/a.mjs': ['tests/a2.test.mjs', 'tests/operator-docs.test.mjs'] };
  const source = [
    "import './helpers/e.mjs';",
    "import { x } from '../ops/a.mjs';               // attributed by its extra row",
    "import { y } from '../ops/b.mjs';               // b's row names another test only",
    "const c = readFileSync('ops/c.mjs', 'utf8');     // its one main row is this test",
    "assert.match(readFileSync(\"install.sh\", 'utf8'), /z/);",
    "for (const f of ['docs/X.md', 'AGENTS.md', 'backlog/t-1.md', 'tests/d.test.mjs']) readFileSync(f, 'utf8');",
    "const cli = readFileSync('experiments/x/cli.mjs', 'utf8'); // a manual prototype, not a runtime file",
    "readFileSync('ops/missing.mjs', 'utf8');         // untracked: the read itself fails",
  ].join('\n');
  assert.deepEqual(unattributedSourcePaths(source, [map, extra], tracked), ['install.sh', 'ops/b.mjs']);
  assert.deepEqual(unattributedSourcePaths(source, [map, { ...extra, 'install.sh': 'tests/operator-docs.test.mjs',
    'ops/b.mjs': ['tests/b.test.mjs', 'tests/operator-docs.test.mjs'] }], tracked), []);
  // without the extra map, the imported ops/a.mjs is unattributed again
  assert.deepEqual(unattributedSourcePaths(source, [map], tracked), ['install.sh', 'ops/a.mjs', 'ops/b.mjs']);
});

/** Tracked test files quoted in source whose edits would not select the reading test (T-MVHZZVVCI9F5). */
function unattributedTestPaths(source, maps, tracked, self = 'tests/operator-docs.test.mjs') {
  const quoted = [...source.matchAll(/(['"`])((?:\.\/)?tests\/[\w.\/-]+\.test\.mjs)\1/g)].map(m => posix.normalize(m[2]));
  return [...new Set(quoted)].filter(file => tracked.has(file)
    && !selectAffected([file], maps[0], null, maps.slice(1)).tests.includes(self)).sort();
}

test('every tracked test file this test reads by a literal path selects it', () => {
  const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean));
  assert.deepEqual(unattributedTestPaths(readFileSync('tests/operator-docs.test.mjs', 'utf8'), coverageMaps(), tracked), [],
    'map these to tests/operator-docs.test.mjs in a file in tests/fixtures/review-coverage-extra/');
});

test('a literal read of an unselected tracked test is reported; mapped tests and the reader itself are selected', () => {
  const tracked = new Set(['tests/a.test.mjs', 'tests/b.test.mjs', 'tests/c.test.mjs', 'tests/d.test.mjs',
    'tests/operator-docs.test.mjs', 'tests/helpers/source.mjs']);
  const source = [
    "readFileSync('tests/a.test.mjs', 'utf8');",
    'readFileSync("tests/b.test.mjs", "utf8");',
    'for (const file of [`tests/c.test.mjs`, "tests/b.test.mjs"]) readFileSync(file);',
    "readFileSync('./tests/d.test.mjs', 'utf8');",
    "readFileSync('tests/operator-docs.test.mjs', 'utf8');",
    "readFileSync('tests/untracked.test.mjs', 'utf8');",
    "readFileSync('tests/helpers/source.mjs', 'utf8');",
  ].join('\n');
  const maps = [{}, { 'tests/a.test.mjs': 'tests/operator-docs.test.mjs',
    'tests/b.test.mjs': 'tests/other.test.mjs', 'tests/c.test.mjs': ['tests/operator-docs.test.mjs'] }];
  assert.deepEqual(unattributedTestPaths(source, maps, tracked), ['tests/b.test.mjs', 'tests/d.test.mjs']);
  assert.deepEqual(unattributedTestPaths(source, [maps[0], { ...maps[1],
    'tests/b.test.mjs': ['tests/other.test.mjs', 'tests/operator-docs.test.mjs'],
    'tests/d.test.mjs': 'tests/operator-docs.test.mjs' }], tracked), []);
});

test('gate-reachability study: its claim checks hold and its figures come from its recorded runs', () => {
  const doc = readFileSync('docs/research/gate-reachability.md', 'utf8');
  const runs = JSON.parse(readFileSync('docs/research/gate-reachability.json', 'utf8'));
  for (const h of ['Measured floor', 'What bounds ci-ok', 'Projections', 'Decisions for the operator', 'Repository claim checks']) assert.match(doc, new RegExp(`^## ${h}`, 'm'));
  assert.ok(EXECUTED_CLAIM_CHECKS.includes('docs/research/gate-reachability.md'), 'its claim checks run above');
  // the three qualifying runs and the four after them that the review added, recorded in full, and the figures the
  // answer rests on: each run's first-attempt ci-ok and last test job, as the After review table states them
  assert.deepEqual(runs.map((r) => r.id), [39268647848, 39272705714, 39275670375, 39280507122, 39287904042, 39290696206, 39334954226]);
  for (const r of runs) assert.ok(doc.includes(String(r.id)), `${r.id} cited`);
  assert.deepEqual(runs.map((r) => r.run_to_ci_ok_s), [897, 444, 430, 656, 417, 453, 410]);
  const since = (r, t) => Math.round((Date.parse(t) - Date.parse(r.created_at)) / 1000);
  for (const r of runs) {
    const first = r.detail[0].jobs, tests = first.filter((j) => /^test/.test(j.name)).sort((x, y) => Date.parse(y.completed_at) - Date.parse(x.completed_at));
    const last = tests[0].name === 'test-macos' ? 'macOS' : tests[0].name.replace('test (ubuntu-latest, ', 'Ubuntu ').replace(')', '');
    const row = doc.split('\n').find((l) => l.startsWith(`  | ${r.id} |`));
    assert.ok(row, `${r.id} has a row in the After review table`);
    assert.ok(row.includes(` ${since(r, first.find((j) => j.name === 'ci-ok').completed_at)} `), `${r.id}: first-attempt ci-ok`);
    assert.ok(row.includes(`| ${last} |`), `${r.id}: last test job ${last}`);
  }
  const macos = runs.slice(0, 3).map((r) => r.detail[0].jobs.find((j) => j.name === 'test-macos').functional_s);
  assert.deepEqual(macos, [352, 377, 357]);
  assert.match(doc, /macOS functional \/ whole/);
  assert.match(doc, /\| 352 \/ 396 \|/); assert.match(doc, /\| 377 \/ 418 \|/); assert.match(doc, /\| 357 \/ 402 \|/);
  assert.match(doc, /proof exceeds transport limit/);
});

test('PR closure evidence-reuse study pairs its current-proof claims with the workflow, tested-tree judge and audit', () => {
  const doc = readFileSync('docs/research/pr-closure-evidence-reuse.md', 'utf8');
  for (const section of ['Current proof', 'Candidate boundary', 'Failure cases', 'Cost and attempts', 'Authority',
    'Critique', 'Recommendation']) assert.match(doc, new RegExp(`^## ${section}`, 'm'), section);
  assert.match(doc, /\*\*Recommendation: keep the current serial order\./);
  assert.match(doc, /bounded deferral/);
  const workflow = readFileSync('.github/workflows/test.yml', 'utf8');
  const verdict = readFileSync('chain/base-verdict.mjs', 'utf8');
  const auditSource = readFileSync('ops/acceptance_evidence.mjs', 'utf8');
  const batch = readFileSync('docs/BATCH.md', 'utf8');
  // Scope classifies the whole PR, asks for proof only on a push, and ci-ok accepts a proof only on a push.
  assert.ok(doc.includes('git diff --name-only "$BASE...$HEAD"') && workflow.includes('files=$(git diff --name-only --no-renames "$BASE...$HEAD")'));
  assert.ok(doc.includes('[ "$EVENT" = push ]'));
  assert.ok(workflow.includes('if [ "$only" = false ] && [ "$EVENT" = push ]'));
  assert.match(workflow, /elif \[ "\$BACKLOG_ONLY" = false \] && \[ "\$PROVEN" = true \]; then\n\s+\[ "\$EVENT" = push \]/);
  for (const field of ['run_id', 'writer_attempt', 'head_sha', 'base_sha', 'merge_sha', 'tested_tree', 'workflow_blob']) {
    assert.ok(doc.includes(`\`${field}\``), field);
    assert.match(workflow.split('name: record tested tree')[1].split('name: upload tested tree')[0], new RegExp(`${field}:`), field);
  }
  assert.match(workflow, /name: tested-tree\n\s+path: tested-tree.json\n\s+overwrite: true/);
  // Scope's proof call allows no backlog difference; only the reader's gather does.
  assert.ok(doc.includes('node chain/base-verdict.mjs proof --tip HEAD') && workflow.includes('node chain/base-verdict.mjs proof --tip HEAD'));
  assert.ok(verdict.includes("if (argv[0] === 'proof') return { exit: 0, out: JSON.stringify(judgeProof(gatherProof({ main, tip: opt('--tip', 'HEAD'), sh }))) }"));
  assert.ok(verdict.includes('allowBacklog = false } = {})'));
  assert.ok(verdict.includes('gatherProof({ main, tip, source: sha, sh, allowBacklog: true })'));
  assert.match(doc, /a parent's own matrix is not transitive proof of the final tip/);
  assert.match(batch, /a parent's matrix proves the final tip only through that direct comparison, never transitively/);
  assert.ok(verdict.includes("need(r.event === 'pull_request' && r.path === '.github/workflows/test.yml' && r.head_sha === f.target.head, 'wrong event, workflow or head')"));
  const run = { id: 1, created_at: '2026-10-19T00:00:00Z', event: 'pull_request', path: '.github/workflows/test.yml', head_sha: 'b'.repeat(40) };
  const other = judgeProof({ reuse: { enabled: true, state: 'enabled' }, target: { tree: 'c'.repeat(40), head: 'a'.repeat(40) }, runs: [run] });
  assert.equal(other.proven, false);
  assert.equal(other.fallback, 'matrix');
  assert.equal(other.reason, 'wrong event, workflow or head');
  // The audit covers suite-green only on the same revision, exits 0 whatever the checks say, and gates nothing.
  assert.ok(doc.includes('`--diff-filter=AM`') && auditSource.includes("'--diff-filter=AM', '-z', `${base}...${head}`"));
  assert.match(doc, /`suite\.rev === testedRev`/);
  const elsewhere = coverage({ unset: [] }, { job: 'test', shard: '1/3', aggregate: 'ci-ok', rev: 'x1' }, {}, 'x2');
  assert.equal(elsewhere.covered_by, undefined);
  assert.equal(elsewhere.reason, 'full-suite evidence is for x1; the checkout is x2');
  assert.match(doc, /"full-suite evidence is for … the checkout is …"/);
  assert.match(auditSource, /The\n\/\/ script exits 0 whatever the checks say/);
  assert.match(doc, /the script exits\s+0 whatever the checks say/);
  assert.match(batch, /\*\*It gates nothing\.\*\*/);
  assert.match(doc, /\(docs\/BATCH\.md, "\*\*It gates nothing\.\*\*"\)/);
  // The closure fields the narrow rule allows are the ones the backlog CLI writes.
  const cli = readFileSync('ops/backlog_cli.mjs', 'utf8');
  for (const write of ["put('status', status)", "put('blocked_reason', 'null')", '{ ...a, done: true }', "if (dest !== t.path) renameSync(t.path, dest)"]) assert.ok(cli.includes(write), write);
  assert.match(doc, /`status: DONE`,\s+`blocked_reason: null`, one `actuals:` line, and `done: true` on criteria/);
  // Suite tests read repository task files, so a backlog path is not harmless.
  assert.ok(readFileSync('tests/operator-docs.test.mjs', 'utf8').includes("readFileSync(existsSync('backlog/en-mv9gskjywb8l.md') ? 'backlog/en-mv9gskjywb8l.md' : 'backlog/archive/en-mv9gskjywb8l.md', 'utf8')"));
  assert.match(doc, /`tests\/operator-docs\.test\.mjs` asserts `status: BLOCKED` in the open\s+`backlog\/en-mv9gskjywb8l\.md`/);
  assert.match(doc, /BF-MVF5W26G1LBN's fix, and it is a \*\*prerequisite\*\*/);
  for (const file of ['pr-closure-evidence-reuse.socrates-codex.md', 'pr-closure-evidence-reuse.dispositions.md', 'pr-closure-evidence-reuse.json']) {
    assert.ok(doc.includes(`](${file})`), file);
    assert.ok(statSync(`docs/research/${file}`).isFile(), file);
  }
  assert.match(readFileSync('docs/research/pr-closure-evidence-reuse.socrates-codex.md', 'utf8'), /^Author: Claude\. Reviewer: Codex\.$/m);
  // Every current repository path the study names in code spans exists.
  for (const [, path] of doc.matchAll(/`((?:\.github|backlog|chain|docs|ops|tests|plugin|lib)\/[\w./-]*)`/g)) {
    if (path.includes('<')) continue;
    // A named task may be closed later: its file then sits under backlog/archive/, which is not drift.
    const archived = path.replace(/^backlog\/([a-z]+-[a-z0-9]{12}\.md)$/, 'backlog/archive/$1');
    assert.ok(existsSync(path.replace(/\/$/, '')) || existsSync(archived), `study names a missing path: ${path}`);
  }
});

test('PR closure evidence-reuse counts and costs come from recorded runs, and proposed interfaces are marked', () => {
  const doc = readFileSync('docs/research/pr-closure-evidence-reuse.md', 'utf8');
  const data = JSON.parse(readFileSync('docs/research/pr-closure-evidence-reuse.json', 'utf8'));
  assert.equal(data.schema, 'pr-closure-evidence-reuse/1');
  assert.deepEqual(data.pr_range, [389, 430]);
  assert.equal(data.prs, 42);
  assert.equal(data.publications, 59);
  assert.equal(data.follow_ups.length, 17);
  assert.match(doc, /42 PRs, 59 pull_request publications and 17 follow-up publications/);
  const of = cls => data.follow_ups.filter(f => f.class === cls);
  const nonBacklog = of('non-backlog'), backlogOther = of('backlog-other'), closing = of('closing-task-file-only');
  assert.equal(nonBacklog.length + backlogOther.length + closing.length, 17);
  const green = list => list.filter(f => f.from_conclusion === 'success').length;
  assert.ok(doc.includes(`| ${nonBacklog.length} | ${green(nonBacklog)} green, ${nonBacklog.length - green(nonBacklog)} red |`));
  assert.deepEqual([nonBacklog.length, green(nonBacklog)], [14, 10]);
  assert.deepEqual(backlogOther.map(f => [f.pr, f.from_conclusion]), [[418, 'failure'], [420, 'failure']]);
  assert.ok(backlogOther.every(f => f.paths.every(p => p.startsWith('backlog/'))));
  assert.deepEqual(closing.map(f => [f.pr, f.to_run, f.from_conclusion, f.body_changed]), [[412, 39095087890, 'success', true]]);
  assert.ok(data.follow_ups.some(f => f.pr === 412 && f.from_run === 39095087890 && f.class === 'non-backlog'), '#412 closing head was not final');
  assert.match(doc, /#412's intermediate publication \(run 39095087890\)/);
  assert.match(doc, /no follow-up qualifies, and no hosted matrix would have been saved/);
  const seconds = (a, b) => (Date.parse(b) - Date.parse(a)) / 1000;
  const backlogRuns = data.backlog_only_runs.map(r => {
    assert.equal(r.conclusion, 'success');
    assert.equal(seconds(r.created_at, r.ci_ok_completed_at), r.run_to_ci_ok_s);
    return r.run_to_ci_ok_s;
  });
  assert.deepEqual([Math.min(...backlogRuns), Math.max(...backlogRuns), backlogRuns.length], [46, 60, 4]);
  assert.match(doc, /Four recorded backlog-only PR runs \(lint and scan, no audit\) took \*\*46–60 s\*\*/);
  const report = JSON.parse(readFileSync('docs/research/validation-after-optimisation.json', 'utf8'));
  assert.equal(report.pr_runs.find(r => r.pr === 410).run_to_ci_ok_s, 57);
  const auditSeconds = run => report.pr_runs.find(r => r.run === run).jobs.flatMap(j => j.steps ?? []).find(s => s.name === 'acceptance evidence' && s.result === 'success').s;
  assert.deepEqual([auditSeconds(39008470260), auditSeconds(39022647769)], [80, 77]);
  const audits = report.pr_runs.flatMap(r => r.jobs.flatMap(j => (j.steps ?? []).filter(s => s.name === 'acceptance evidence' && s.result === 'success').map(s => s.s)));
  assert.deepEqual([Math.min(...audits), Math.max(...audits)], [0, 80]);
  assert.match(doc, /\*\*0–80 s\*\* on Ubuntu shard 1/);
  assert.match(doc, /80 s on #400's closing run 39008470260, 77 s on #404's/);
  const reuse = report.statistics.merge_reuse_since_C2_s;
  assert.deepEqual([reuse.min, reuse.median, reuse.max, reuse.n], [25, 29, 34, 11]);
  assert.match(doc, /25–34 s\s+\(median 29 s, n = 11, `statistics\.merge_reuse_since_C2_s`\)/);
  const refresh = JSON.parse(readFileSync('docs/research/overlap-local-suite-ci-refresh.json', 'utf8'));
  const c = refresh.runs.find(r => r.run_id === 39217699345).run_to_ci_ok_s;
  assert.equal(c, 476);
  assert.ok(doc.includes(`roughly ${c - 150}–${c - 60} s sooner`));
  assert.ok(doc.includes(`about ${Math.floor(703.466 + 60)}–${Math.floor(703.466 + 150)} s against\n${(703.466 + c).toFixed(3)} s`));
  // The 1.35 rule's series is the brief's count: now ciRounds, which stops at the first green ci-ok (T-MW1G3UHXXI25).
  assert.ok(readFileSync('chain/briefs/AGENT.md', 'utf8').includes('orbit chain ci-rounds --pr'));
  assert.match(doc, /records `orbit chain ci-rounds` instead: the `test` workflow's executed\s+attempts through the first green `ci-ok`/);
  assert.match(doc, /\*\*20\/10 = 2\.00\*\*/);
  assert.match(doc, /more than 1\.35 attempts\s+per PR over ten accepted units/);
  // Proposed names are labelled proposed and do not exist in the source.
  const sources = ['.github/workflows/test.yml', 'chain/base-verdict.mjs', 'ops/acceptance_evidence.mjs', 'ops/backlog_cli.mjs', 'docs/BATCH.md'].map(p => readFileSync(p, 'utf8'));
  for (const name of ['--suite-proof', "proof: 'reuse'", 'closure_reuse', 'reuse-closure', 'pending-closure']) {
    const span = `\`${name}\``;
    assert.ok(doc.includes(span), name);
    for (const source of sources) assert.ok(!source.includes(name), `${name} is proposed, not shipped`);
    let at = doc.indexOf(span);
    while (at >= 0) {
      const paragraph = doc.slice(doc.lastIndexOf('\n\n', at), doc.indexOf('\n\n', at));
      assert.match(paragraph, /proposed/i, `${name} is labelled proposed where it appears`);
      at = doc.indexOf(span, at + 1);
    }
  }
});

test('the audience index links every top-level guide and appendix, and guides link back', () => {
  const index = readFileSync('docs/README.md', 'utf8');
  assert.deepEqual([...index.matchAll(/^## (.+)$/gm)].map(m => m[1]), ['Try Orbit', 'Run it', 'Adopt it', 'Change it']);
  for (const entry of readdirSync('docs', { withFileTypes: true })) {
    if (entry.name === 'README.md' || (!entry.isDirectory() && !entry.name.endsWith('.md'))) continue;
    const target = entry.name + (entry.isDirectory() ? '/' : '');
    assert.ok(index.split('\n').some(line => line.includes(`](${target})`) && /\) — \S/.test(line)), `${target}: link and reading purpose`);
    if (entry.isFile()) assert.match(readFileSync(`docs/${entry.name}`, 'utf8'), /\[Documentation index\]\(README\.md\)/, `${target}: backlink`);
  }
  const front = readFileSync('README.md', 'utf8');
  assert.match(front.split('\n').slice(0, 20).join('\n'), /\]\(docs\/README\.md\)/);
  for (const command of readdirSync('plugin/commands').filter(f => f.endsWith('.md'))) {
    const name = command.slice(0, -3);
    assert.ok(front.split('\n').some(line => line.includes(`/${name}`) && line.includes('(docs/README.md#run-it)')), `${name}: one-line index pointer`);
  }
});

test('the first-hour guide pairs installation and dispatch instructions with shipped sources', () => {
  const guide = readFileSync('docs/README.md', 'utf8').split('## Try Orbit')[1].split('## Run it')[0];
  assert.equal([...guide.matchAll(/^[1-5]\. /gm)].length, 5);
  assert.ok(guide.includes('Node 22 or newer'));
  assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).engines.node, '>=22');
  const install = readFileSync('install.sh', 'utf8');
  for (const command of ['claude auth login', 'codex login', 'gh auth login', 'gh auth setup-git']) {
    assert.ok(guide.includes(command), command);
    assert.ok(install.includes(command), `${command}: installer manual step`);
  }
  assert.ok(guide.includes('orbit adopt --default'));
  assert.ok(guide.includes('open "$HOME/Applications/Agent Deck.app"'));
  assert.match(readFileSync('lib/adopt.mjs', 'utf8'), /Applications.*Agent Deck\.app/);
  assert.ok(guide.includes('press `2` for WORK, then Enter for BACKLOG'));
  const rows = spawnExited('sh', ['ops/ops_view.sh', 'rows', '0', '0', 'on'], { encoding: 'utf8' });
  assert.equal(rows.status, 0, rows.stderr);
  assert.match(rows.stdout, /^__sep_work__\t[^\n]*\n__backlog__\t/m);
  const backlog = readFileSync('ops/backlog.zsh', 'utf8');
  assert.ok(guide.includes('press Enter to read its full'));
  assert.match(backlog, /--bind="enter:execute\(\$src; _backlog_open/);
  assert.ok(guide.includes('Press `d`'));
  assert.match(backlog, /--bind=d:accept/);
  assert.ok(guide.includes('press `a` for activity'));
  assert.ok(guide.includes('output in the preview'));
  const menu = readFileSync('ops/ops_menu.zsh', 'utf8');
  const activity = menu.slice(menu.indexOf('_ops_activity() {'), menu.indexOf('\n# ── The actions'));
  assert.match(activity, /--preview="\$draw detail/);
  assert.match(activity, /--bind='enter:abort,q:abort,left:abort'/);
  assert.ok(guide.includes('⌘2 tab (`claude agents`)'));
  assert.match(readFileSync('ops/agent-deck.applescript', 'utf8'), /\{"ops", "claude agents", "wt"\}/);
  assert.ok(guide.includes('live agent\'s recorded tab'));
  assert.match(readFileSync('ops/agents.zsh', 'utf8'), /\$kind != bg && \$tool != chain/);
});

test('yolo design header marks the shipped implementation and its later differences', () => {
  const doc = readFileSync('docs/superpowers/specs/2026-10-06-yolo-mode-design.md', 'utf8');
  const header = doc.split('## Goal')[0];
  assert.match(header, /Status: built/);
  assert.doesNotMatch(header, /Nothing here is built yet|awaiting the operator's review/);
  for (const path of ['plugin/lib/autonomy.mjs', 'plugin/lib/rule-guard.mjs',
    'plugin/hooks/rule-bypass-guard.mjs', 'plugin/hooks/stop-guard.mjs', 'lib/yolo.mjs', 'lib/yolo-report.mjs']) {
    assert.ok(header.includes(path), `header names ${path}`);
    assert.ok(statSync(path).isFile(), `${path} exists`);
  }
  const hooks = readFileSync('plugin/hooks/hooks.json', 'utf8');
  for (const hook of ['rule-bypass-guard.mjs', 'stop-guard.mjs']) assert.ok(hooks.includes(`/hooks/${hook}`));
  assert.match(header, /`orbit yolo`/);
  assert.match(readFileSync('bin/orbit', 'utf8'), /yolo\) exec node "\$ORBIT_HOME\/lib\/yolo\.mjs"/);
  assert.match(header, /Amendments made while planning/);
  assert.match(header, /Known limits/);
  const rules = yoloRules({ migrations: 'none', since: '2026-10-06' });
  for (const claim of ['two rounds', 'merge origin/<base>', 'MERGED']) {
    assert.ok(header.includes(claim), `header records ${claim}`);
    assert.ok(rules.includes(claim), `shipped rules say ${claim}`);
  }
  for (const claim of ['queued pull request', 'required checks', 'queued_files', 'overlapping or dependent', 'supervisor observes landing or ejection']) assert.ok(rules.includes(claim), claim);
});

test('BRAINSTORM documents the shipped one-shot Socrates without promising an absent debate tool', () => {
  const doc = readFileSync('docs/OPS-MENU.md', 'utf8');
  assert.doesNotMatch(doc, /tools\/plan-debate|The full multi-round debate/);
  assert.match(doc, /ops\/socrates\.mjs/);
  assert.match(doc, /It runs one critique turn, read-only/);
  assert.ok(statSync('ops/socrates.mjs').isFile());
});

test('BRAINSTORM names the GitHub door, what it reads and that it writes nothing', () => {
  const doc = readFileSync('docs/OPS-MENU.md', 'utf8').split('## SEEDLING (brainstorm)')[1].split('\n## ')[0];
  const door = doc.split('**The GitHub door.**')[1].split('\n\n')[0];
  assert.match(door, /`ops\/github_read_mcp\.mjs`/);
  assert.match(door, /It writes nothing/);
  for (const tool of ['pull_request', 'open_pull_requests', 'workflow_runs']) assert.ok(door.includes(`\`${tool}\``), tool);
  for (const read of [/title, state, body and checks/, /open pull requests/, /recent runs/, /project's own repository/]) assert.match(door.replace(/\s+/g, ' '), read);
  assert.ok(statSync('ops/github_read_mcp.mjs').isFile());
});

test('citation report pairs its live metrics, advisory reading and bounded command with the bundle and code', () => {
  const doc = readFileSync('docs/research/jev-citations.md', 'utf8');
  const b = JSON.parse(readFileSync('experiments/jev/results/citations-live.json', 'utf8'));
  const held = b.metrics['held-out'], arm = held.arms.jev;
  assert.match(doc, /citations --replay experiments\/jev\/results\/citations-live.json --json/);
  assert.equal(b.run.jev, 'live');
  assert.ok(doc.includes(`**supported = ${b.thresholds.supported}, contradicted = ${b.thresholds.contradicted}**`));
  assert.ok(doc.includes(b.run.freeze.at));
  assert.ok(doc.includes(`**${arm.certified} of ${arm.supported_recall.total} supported\nclaims, with ${arm.false_supported.count} false-supported certifications**`));
  assert.ok(doc.includes(`${arm.review.count} / ${held.claims} = ${arm.review.share.value}`));
  for (const [label, c] of Object.entries(arm.classes)) {
    const ratio = (r) => `${r.hits} / ${r.total} = ${r.value.toFixed(6)}`;
    const line = doc.split('\n').find((s) => s.startsWith(`| ${label} |`));
    assert.ok(line.includes(`| ${ratio(c.precision)} | ${ratio(c.recall)} |`), label);
  }
  const cases = b.cases.filter((c) => c.expected.split === 'held-out');
  const flags = cases.filter((c) => c.decisions.jev.decision === 'flagged-contradicted');
  const trueFlags = flags.filter((c) => c.expected.support === 'contradicted').length;
  const families = new Set(cases.filter((c) => c.decisions.jev.decision === 'certified').map((c) => c.expected.family));
  assert.equal(arm.false_supported.count, 0);
  assert.ok(arm.certified >= 10 && families.size > 1 && trueFlags > held.expected_support.contradicted / 2);
  assert.ok(held.jev.uncertain / held.jev.asked <= 0.1);
  assert.match(doc, /\*\*A separate advisory integration may be scoped\.\*\*/);
  assert.ok(doc.includes(`${trueFlags}/21 contradictions flagged`));
  assert.ok(doc.includes(`0/${held.jev.asked} invalid or missing held-out answers`));
  assert.ok(doc.includes(`**${b.run.usage.requests_attempted}; ${b.run.usage.retries} retries; ${b.records.length} valid responses recorded**`));
  assert.ok(doc.includes((b.run.usage.input_tokens_measured * b.run.price.input_usd_per_mtok / 1e6).toFixed(9)));
  assert.ok(doc.includes(b.run.usage.budget.usd.toFixed(9)));
  for (const split of ['development', 'held-out']) assert.equal(b.metrics[split].jev.cash_charged_usd, null);
  for (const limit of ['One author', 'not a base rate', 'Zero is not a guarantee', 'claim and source extraction',
    'cash_charged_usd: null', 'fresh confirmation set', 'Never as an approval or a gate']) assert.ok(doc.includes(limit), limit);
  assert.match(doc, /--max-requests 160 --max-input-tokens 500000 --max-usd 0\.10/);
  const cli = readFileSync('experiments/jev/citations-cli.mjs', 'utf8');
  assert.match(cli, /if \(existsSync\(out\)\) throw new CitationsError/);
  assert.match(cli, /before_held_out: true/);
});

test('Voyager packaging research pairs its Orbit catalog and question fallback claims with code', () => {
  const note = readFileSync('docs/voyager/research/codex-packaging.md', 'utf8');
  const catalog = JSON.parse(readFileSync('.claude-plugin/marketplace.json', 'utf8'));
  assert.match(note, /names `orbit` and uses `source: "\.\/plugin"`/);
  assert.equal(catalog.name, 'orbit');
  assert.equal(catalog.plugins.find(p => p.name === 'orbit').source, './plugin');
  assert.equal(JSON.parse(readFileSync('plugin/.claude-plugin/plugin.json', 'utf8')).name, 'orbit');
  assert.match(note, /registers the checkout with `claude plugin marketplace add`/);
  assert.match(readFileSync('install.sh', 'utf8'), /claude plugin marketplace add "\$ORBIT"/);
  assert.match(note, /last message ends in a question becomes `waiting`/);
  const event = payload => JSON.stringify({ type: 'event_msg', payload });
  assert.equal(codexStatus(event({ type: 'task_complete', last_agent_message: 'Which layout?' }), { whole: true }), 'waiting');
  assert.equal(codexStatus(event({ type: 'task_complete', last_agent_message: 'The layout is ready.' }), { whole: true }), 'done');
  assert.match(note, /outstanding `request_user_input` also becomes\n`waiting`/);
  const call = JSON.stringify({ type: 'response_item', payload: { type: 'function_call', name: 'request_user_input', call_id: 'question' } });
  assert.equal(codexStatus(`${event({ type: 'task_started' })}\n${call}`, { whole: true }), 'waiting');
});

test('transport research pairs the shipped log contract and wait semantics with code', t => {
  const doc = readFileSync('docs/research/program-transports.md', 'utf8');
  const driver = readFileSync('chain/run.mjs', 'utf8');
  for (const heading of ['Requirements', 'Candidates', 'Measurement', 'Recommendation'])
    assert.match(doc, new RegExp(`^## ${heading}$`, 'm'));
  assert.match(doc, /unknown extension events validate only those\s+common fields/);
  const extension = { ts: '2026-10-06T00:00:00Z', event: 'research-probe', session_id: 'probe', arbitrary: true };
  assert.deepEqual(validateEvent(extension), []);
  assert.ok(validateEvent({ ...extension, ts: 'invalid' }).length);
  assert.ok(validateEvent({ ...extension, event: 'agent-launched' }).length, 'known events enforce their payload');
  const dir = mkdtempSync(join(tmpdir(), 'orbit-transport-doc-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ctx = { dir, entries: [] };
  assert.match(doc, /appends `log.jsonl` through `appendEvent` after\s+`validateEvent`/);
  appendEvent(ctx, 'research-probe', { arbitrary: true }, 'probe');
  appendEvent(ctx, 'research-probe', { arbitrary: false }, 'probe');
  assert.deepEqual(readLog(dir).map(e => e.arbitrary), [true, false]);
  const before = readFileSync(join(dir, 'log.jsonl'), 'utf8');
  assert.throws(() => appendEvent(ctx, 'agent-launched', {}, 'probe'), /contract/);
  assert.equal(readFileSync(join(dir, 'log.jsonl'), 'utf8'), before, 'rejected append leaves the log intact');
  assert.match(doc, /\*\*two minutes\*\*/);
  assert.match(driver, /\(flags\.wait \?\? 0\) \* 60_000/);
  assert.match(doc, /\*\*5,000 ms\*\*/);
  assert.match(driver, /WAIT_POLL_MS = Number\(process\.env\.CHAIN_WAIT_POLL_MS\) \|\| 5_000/);
  assert.match(driver, /ctx = await refresh\(\);\s+d = decide\(ctx\)/);
  assert.match(driver, /queuedUnits\(ctx\)\.length && !memberStop\(ctx\)\) ctx.records = await programRecords/);
  assert.match(readFileSync('chain/briefs/SUPERVISOR.md', 'utf8'), /orbit chain run next \$RUN --wait 9/);
  assert.match(doc, /four schemas are now enforced/);
  for (const name of ['question', 'answer', 'freeze', 'decision'])
    assert.ok(EVENTS[name], 'the implementation update names the shipped protocol');
  assert.match(doc, /`appendEvent` now takes a per-run `withLock`/);
  assert.match(appendEvent.toString(), /withLock/);
  assert.match(readFileSync('plugin/lib/state.mjs', 'utf8'), /export function withLock/);
});

test('transport measurement numbers and response costs are reproducible from the sanitized record', () => {
  const doc = readFileSync('docs/research/program-transports.md', 'utf8');
  const data = JSON.parse(readFileSync('docs/research/program-transports-measurement.json', 'utf8'));
  const prices = JSON.parse(readFileSync('chain/prices.json', 'utf8')).models[data.model];
  const seconds = (a, b) => ((Date.parse(a) - Date.parse(b)) / 1000).toFixed(3);
  assert.match(doc, /scratch prototype/);
  assert.match(doc, /one paired trial/);
  assert.equal(data.samples_per_lane, 1);
  assert.equal(data.poll_ms, 5000);
  assert.equal(data.wait_minutes, 2);
  for (const lane of data.lanes) {
    const t = lane.timestamps;
    for (const interval of [seconds(t['wait-return'], t['wait-start']),
      seconds(t['wait-return'], t['question-committed']), seconds(t.acted, t['question-committed']),
      seconds(t.acted, t['wait-return'])]) assert.ok(doc.includes(`${interval} s`), interval);
    if (lane.send_call) {
      assert.ok(doc.includes(`${seconds(t.acted, lane.send_call)} s`));
      assert.ok(doc.includes(`${seconds(lane.send_ack, lane.send_call)} s`));
      assert.ok(doc.includes(`${seconds(lane.peer_queue[1].timestamp, lane.peer_queue[0].timestamp)} s`));
    }
    assert.equal(lane.response_requests.length, 2);
    let cost = 0;
    for (const r of lane.response_requests) {
      assert.ok(Date.parse(r.timestamp) > Date.parse(t['wait-return']));
      cost += (r.input * prices.input + r.cache_write_1h * prices.cache_write_1h
        + r.cache_write_5m * prices.cache_write_5m + r.cache_read * prices.cache_read + r.output * prices.output) / 1e6;
    }
    assert.equal(Number(cost.toFixed(7)), lane.response_cost_usd);
    assert.ok(doc.includes(cost.toFixed(6)));
  }
  assert.match(doc, /forks recalled transcript-only information/);
  assert.match(readFileSync('docs/research/resume-finished-session.md', 'utf8'), /original|byte-identical/);
  assert.match(readFileSync('chain/launch-agent.sh', 'utf8'), /-p --session-id/);
  assert.match(readFileSync('chain/claude-agent.mjs', 'utf8'), /spawn\('claude', args,/);
});

test('Beam replay verdict matches the captured ablations, settings and spend bound', () => {
  const doc = readFileSync('docs/research/model-intake-harnesses.md', 'utf8')
    .split('### Second-request probe (2026-10-30)')[1].split('\n### ')[0].split('\n## Flags')[0];
  const data = JSON.parse(readFileSync('docs/research/model-intake-second-request.json', 'utf8'));
  const request = number => data.requests.find(row => row.number === number);
  const baseline = request(2).request;
  for (const [number, removed, event] of [
    [3, ['reasoning'], 'response.failed'],
    [4, ['function_call_output'], 'response.completed'],
    [5, ['reasoning', 'function_call_output'], 'response.completed'],
    [8, [], 'response.failed'],
  ]) {
    const row = request(number);
    assert.deepEqual(row.request.only_change_from_request_2.remove_input_types, removed);
    assert.equal(row.request.non_input_sha256, baseline.non_input_sha256, 'same envelope');
    assert.equal(row.request.message_prefix_sha256, baseline.message_prefix_sha256, 'same prompt');
    if (number === 8) assert.equal(row.request.sha256, baseline.sha256, 'unchanged repeat');
    else assert.deepEqual(row.request.replayed_items,
      baseline.replayed_items.filter(item => !removed.includes(item.type)));
    assert.equal(row.response.http_status, 200, 'streamed error is not an HTTP 400');
    assert.equal(row.response.event, event);
    if (event === 'response.failed') assert.equal(row.response.error.code, 'invalid_prompt');
    else assert.equal(row.response.function_calls[0].name, 'exec_command', 'ablation loses tool result');
  }
  for (const number of [10, 12, 20]) {
    assert.ok(request(number).request.input_types.includes('function_call_output'));
    assert.equal(request(number).response.error.code, 'invalid_prompt');
  }
  assert.deepEqual(request(10).request.reasoning, {});
  assert.deepEqual(request(20).request.reasoning, { summary: 'detailed' });
  assert.match(data.cli_observations['metadata-off'], /is ignored/);
  assert.equal(request(13).response.http_status, 400);
  assert.equal(data.local_only[0].inference_requests, 0);
  assert.match(data.local_only[0].error, /no longer supported/);
  const budget = data.budget;
  assert.equal(data.requests.length, budget.actual_request_count);
  assert.deepEqual(data.requests.map(row => row.number), Array.from({ length: 20 }, (_, i) => i + 1));
  let cost = 0, input = 0, output = 0;
  for (const row of data.requests) {
    assert.ok(row.request.bytes <= budget.max_request_bytes);
    assert.equal(row.request.max_output_tokens, budget.max_output_tokens);
    const usage = row.response.usage;
    if (usage) { cost += usage.cost; input += usage.input_tokens; output += usage.output_tokens; }
  }
  const perRequest = (budget.max_request_bytes * budget.max_input_usd_per_million
    + budget.max_output_tokens * budget.max_output_usd_per_million) / 1e6;
  assert.equal(Number(cost.toFixed(8)), budget.reported_cost_usd);
  assert.equal(input, budget.reported_input_tokens);
  assert.equal(output, budget.reported_output_tokens);
  assert.equal(Number((perRequest * budget.max_requests).toFixed(8)), budget.reserved_ceiling_usd);
  assert.equal(Number((perRequest * data.requests.length).toFixed(8)), budget.actual_count_ceiling_usd);
  assert.ok(budget.reserved_ceiling_usd < budget.limit_usd);
  assert.match(doc, /The `function_call_output` replay triggers the failure/);
  assert.match(doc, /no fix in Codex 0\.165\.0's tested configuration/);
  for (const value of [cost.toFixed(8), budget.actual_count_ceiling_usd.toString(), '47,332', '330'])
    assert.ok(doc.includes(value), value);
  assert.match(doc, /already forwards `model_provider` per invocation/);
  assert.ok(readFileSync('chain/codex-agent.mjs', 'utf8')
    .includes('if (modelProvider) args.push(\'-c\', `model_provider="${modelProvider}"`);'));
});

test('native Mirror probe verdict matches the single tool exchange and keeps adapter host qualification separate', async () => {
  const doc = readFileSync('docs/research/model-intake-harnesses.md', 'utf8')
    .split('### Native Mirror probe (2026-10-30)')[1].split('\n## ')[0];
  const data = JSON.parse(readFileSync('docs/research/model-intake-native-mirror.json', 'utf8'));
  const { HOSTED_PROVIDERS, MIRROR_CHECKED } = await import('../lib/mirror-adapter.mjs');
  assert.equal(data.mirror_version, MIRROR_CHECKED.version);
  assert.equal(HOSTED_PROVIDERS.reflection.endpoint, data.endpoint);
  assert.match(doc, /qualifies \*\*only OpenRouter\*\*/);
  assert.match(doc, /CH-MVHREO6SD9QN stays parked/);
  assert.match(doc, /wire body was not intercepted/);
  assert.match(doc, /the native route runs a tool-using Beam turn/);
  assert.equal(data.exit_code, 0);
  assert.equal(data.stdout, 'READY\n');
  assert.equal(data.config_unchanged, true);
  const chat = data.records.filter(row => row.type === 'chat');
  const [user, first, tool, final] = chat;
  assert.equal(chat.length, 4);
  assert.equal(new Set(chat.map(row => row.turn_id)).size, 1);
  assert.ok(chat.every(row => row.chat.success));
  assert.equal(user.chat.user.content, data.invocation.at(-1));
  assert.ok(doc.includes(data.invocation.at(-1)));
  assert.equal(first.chat.assistant.tool_calls.length, 1);
  const call = first.chat.assistant.tool_calls[0];
  assert.equal(call.function.name, 'bash');
  assert.deepEqual(JSON.parse(call.function.arguments), { command: 'printf READY' });
  assert.equal(tool.chat.tool.tool_call_id, call.id);
  assert.equal(tool.chat.tool.content, 'READY\n[Completed in 0.0s]');
  assert.equal(final.chat.assistant.content, 'READY');
  assert.equal(final.chat.assistant.tool_calls, undefined);
  for (const row of [first, final]) {
    assert.ok(row.chat.assistant.reasoning_content.trim());
    assert.equal(row.inference.api, 'reflection');
    assert.equal(row.inference.model, 'Beam-1.0-501B-A23B');
  }
  for (const field of ['prompt_tokens', 'cached_tokens', 'completion_tokens'])
    assert.equal(Number(first.chat.usage[field]) + Number(final.chat.usage[field]), data.usage[field]);
  assert.equal(data.usage.completed_model_requests, 2);
  assert.equal(data.usage.reported_cost_usd, null, 'Mirror did not report a bill');
  assert.equal(data.usage.http_attempt_count, null, 'session counts are not wire captures');
  assert.ok(data.usage.turns <= data.budget.turn_limit);
  assert.equal(data.budget.spend_usd, 0);
  assert.ok(data.budget.spend_usd < data.budget.limit_usd);
  assert.ok(doc.includes(data.budget.source));
});

test('headless isolated executor qualification matches the native guest controls and Beam continuation', async () => {
  const doc = readFileSync('docs/PROVIDERS.md', 'utf8');
  const task = readFileSync('backlog/rs-mwn3d3dx7o4o.md', 'utf8');
  const receiptPath = 'research/mirror-isolated-executor-receipt.json';
  const receipt = JSON.parse(readFileSync(join('docs', receiptPath), 'utf8'));
  const { observedMirror } = await import('../lib/router/launch.mjs');
  assert.ok(doc.includes(`[Source receipt](${receiptPath})`));
  assert.match(task, /^Native qualification: pass$/m);
  assert.ok(task.includes(`Authenticated session: ${receipt.session}`));

  const controls = receipt.dummy_controls;
  assert.notEqual(controls.session, receipt.session);
  assert.equal(controls.gate, receipt.gate);
  assert.ok(task.includes(receipt.gate));
  assert.ok(controls.fixture_read && controls.worker_held_dummy_key);
  assert.match(controls.host_only_error, /No such file/);
  assert.equal(controls.guest.os, 'Linux');
  assert.ok(controls.guest.readable_processes > 0);
  assert.equal(controls.guest.credential_visible, false);
  assert.equal(controls.guest.tcp, 'error:111');
  assert.equal(controls.guest.reflection, 'dns:-2');

  const rows = receipt.records;
  const [user, first, tool, final] = rows;
  assert.deepEqual(rows.map(r => r.role), ['user', 'assistant', 'tool', 'assistant']);
  assert.ok(rows.every((r, i) => r.success && r.turn_id === user.turn_id && (!i || r.sequence > rows[i - 1].sequence)));
  assert.deepEqual(first.calls, [{ id: tool.call_id, name: 'read', arguments: { file_path: 'fixture.txt' } }]);
  assert.equal(tool.name, 'read');
  assert.equal(createHash('sha256').update(tool.content).digest('hex'), receipt.fixture_sha256);
  assert.equal(final.content, tool.content.trimEnd());
  assert.ok(!user.content.includes(final.content));
  assert.deepEqual(final.calls, []);
  const expected = { provider: 'reflection', model: 'Beam-1.0-501B-A23B', effort: 'low' };
  for (const assistant of [first, final]) assert.deepEqual(observedMirror([assistant]), expected);
  assert.equal(receipt.exit_code, 0);

  const { accounting } = receipt;
  const total = field => first.usage[field] + final.usage[field];
  assert.deepEqual(accounting.tokens, { input: total('prompt_tokens') - total('cached_tokens'),
    cache_read: total('cached_tokens'), cache_creation: total('cache_write_tokens'), output: total('completion_tokens') });
  assert.equal(accounting.reserved_usd, 0);
  assert.equal(accounting.reported_usd, null);
  assert.equal(accounting.state, 'pending-usage');
});

test('native Mirror trial preserves observed CI, unknown ledger fields and the insufficient gate verdict', async () => {
  const doc = readFileSync('docs/research/model-intake-harnesses.md', 'utf8')
    .split('\n## Native Mirror trial record\n')[1]?.split('\n## ')[0];
  assert.ok(doc, 'the native trial has its own record');
  const data = JSON.parse(readFileSync('docs/research/model-intake-native-mirror-trial.json', 'utf8'));
  const { HOSTED_PROVIDERS, MIRROR_CHECKED, CAPABILITIES } = await import('../lib/mirror-adapter.mjs');
  const { GATE, gateReport } = await import('../ops/backlog_ledger.mjs');
  assert.equal(data.grant.provider_cap_usd, 10);
  assert.equal(data.grant.max_units, GATE.min_units);
  assert.equal(data.grant.concurrent_units, 1);
  assert.equal(data.units.length, data.grant.max_units);
  assert.equal(new Set(data.units.map(u => u.task)).size, data.units.length);
  assert.equal(new Set(data.units.map(u => u.session)).size, data.units.length);
  assert.equal(CAPABILITIES.resume.supported, 'interactive');
  assert.equal(CAPABILITIES.cost_usd.supported, false);
  const totals = { input: 0, cache_creation: 0, cache_read: 0, output: 0 };
  for (const [i, unit] of data.units.entries()) {
    assert.ok(data.grant.allowed_kinds.includes(unit.kind));
    assert.ok(unit.points <= data.grant.max_points);
    assert.equal(unit.mirror_version, MIRROR_CHECKED.version);
    assert.equal(unit.api, HOSTED_PROVIDERS.reflection.api);
    assert.equal(unit.host, HOSTED_PROVIDERS.reflection.endpoint);
    assert.equal(unit.model, data.grant.model);
    assert.equal(unit.approval_mode, 'auto');
    assert.equal(unit.exit_code, 0);
    assert.equal(unit.state, 'answered');
    assert.equal(unit.failure, null);
    assert.equal(unit.cost_usd, null);
    assert.match(unit.session, /^[0-9a-f]{32}$/);
    assert.match(unit.pr.head, /^[0-9a-f]{40}$/);
    assert.equal(Math.round((Date.parse(unit.ended) - Date.parse(unit.started)) / 60_000), unit.minutes);
    if (i) assert.ok(Date.parse(unit.started) > Date.parse(data.units[i - 1].ended), 'one unit at a time');
    for (const [key, value] of Object.entries(unit.usage)) totals[key] += value;
    for (const value of [unit.task, `#${unit.pr.number}`, String(unit.pr.run_id),
      ...['input', 'cache_read', 'output'].map(k => unit.usage[k].toLocaleString('en-US'))])
      assert.ok(doc.includes(value), `record names ${value}`);
    if (i < 4) {
      assert.equal(unit.pr.state, 'merged');
      assert.equal(unit.pr.ci_outcome, 'green-first-run');
      assert.equal(unit.pr.github_conclusion, 'success');
      assert.equal(unit.pr.executed_ci_rounds, 1);
      assert.equal(unit.ledger_row.id, unit.task);
      assert.equal(unit.ledger_row.harness, data.grant.harness);
      assert.equal(unit.ledger_row.model, unit.model);
      assert.equal(unit.ledger_row.kind, unit.kind);
      assert.equal(unit.ledger_row.points_mint, unit.points);
      for (const key of ['pr', 'reason', 'outcome', 'first_pass', 'ci_attempts', 'refusals', 'cost_usd'])
        assert.equal(unit.ledger_row[key], null, `${key} is unknown in the recorded ledger`);
      assert.equal(unit.ledger_row.cycle_source, 'landed');
      assert.ok(unit.ledger_row.cycle_minutes > 0);
      for (const key of ['input', 'cache_read', 'output']) {
        assert.ok(unit.ledger_row.usage[key] <= unit.usage[key], 'closure precedes final exit usage');
        assert.ok(doc.includes(unit.ledger_row.usage[key].toLocaleString('en-US')));
      }
    } else {
      assert.equal(unit.pr.state, 'open-auto-merge-queued');
      assert.equal(unit.pr.ci_outcome, 'not-started-billing');
      assert.equal(unit.pr.github_conclusion, 'failure');
      assert.equal(unit.pr.executed_ci_rounds, 0, 'a billing refusal is no executed CI round');
      assert.equal(unit.ledger_row, null, 'unmerged closure is absent from the recorded ledger');
    }
  }
  assert.deepEqual(totals, data.totals);
  for (const key of ['input', 'cache_read', 'output']) assert.ok(doc.includes(totals[key].toLocaleString('en-US')));
  const gate = gateReport(data.units.flatMap(u => u.ledger_row ? [u.ledger_row] : []),
    `${data.grant.harness}/${data.grant.model}`);
  // Keep the historical snapshot intact; the current gate can now measure its four landed cycles.
  assert.deepEqual(data.gate.candidate_metrics.cycle_minutes, { median: null, n: 0 });
  // Since EN-MVZW9HCUX6J7 the refusal metrics also report observed accepted units and rejected intakes.
  assert.deepEqual(gate.candidate_metrics, { ...data.gate.candidate_metrics,
    objective: { accepted: 0, refused: 0, unknown: 0 }, operator_review: { accepted: 0, refused: 0 }, cycle_minutes: { median: 34, n: 4 },
    refusals: { ...data.gate.candidate_metrics.refusals, accepted_observed: 0, intake_rejections: 0 } });
  assert.deepEqual(GATE, data.gate.thresholds);
  assert.equal(gate.verdict, 'insufficient');
  assert.equal(gate.verdict, data.gate.verdict);
  assert.equal(gate.reason, data.gate.reason);
  assert.ok(data.gate.checks.every(check => check.pass === null));
  assert.equal(data.gate.roster_ready, false);
  assert.ok(doc.includes(data.gate.reason));
  assert.match(doc, /not a computed\nstage-2 pass or roster promotion/);
  assert.match(doc, /cached reads count toward that input allowance is \*\*unconfirmed\*\*/);
  assert.match(doc, /Agent decision \(2026-10-30, yolo\): keep Mirror as one standing lane/);
});

test('dispatched refusal evidence documents objective admission while retaining historical policy', async () => {
  const doc = readFileSync('docs/research/dispatched-refusal-evidence.md', 'utf8');
  const section = name => doc.split(`\n## ${name}\n`)[1]?.split('\n## ')[0] ?? '';
  assert.match(readFileSync('docs/README.md', 'utf8'), /research\/dispatched-refusal-evidence\.md/);
  for (const name of ['Behaviour observed 2026-11-03', 'Sources compared', 'Evidence contract (2026-11-04: objective outcomes)', 'Historical recommendation (superseded 2026-11-04)', 'Historical approval boundary (superseded 2026-11-04)'])
    assert.ok(section(name), `the note has its ${name} section`);
  // Historical source references still name the implementation; check symbols rather than moving line numbers.
  const cites = [
    ['ops/backlog_ledger.mjs', 'refusals: count(a.refusals) ? a.refusals : null'],
    ['ops/backlog_ledger.mjs', "c.accepted && c.refusals.accepted_observed === c.accepted ? c.refusals.total === 0 : null"],
    ['ops/backlog_ledger.mjs', "checks.some((x) => x.pass === null)) [verdict, reason] = ['insufficient'"],
    ['ops/backlog_cli.mjs', 'export function actualsOf('],
    ['ops/backlog_cli.mjs', 'if (programKnown) {'],
    ['ops/backlog_cli.mjs', "'coordinator-refused'"],
    ['ops/backlog_cli.mjs', 'export function closeActuals('],
    ['ops/task_actuals.mjs', 'export function dispatchedActuals('],
  ];
  for (const [file, needle] of cites) {
    assert.ok(readFileSync(file, 'utf8').includes(needle), `${file} holds ${needle}`);
    assert.ok(doc.includes(file), `the note cites ${file}`);
  }
  assert.ok(doc.includes('`c.accepted && c.refusals.accepted_observed === c.accepted ? c.refusals.total === 0 : null`'));
  assert.ok(doc.includes('`refusals: count(a.refusals) ? a.refusals : null`'));
  // The dispatched shape the note states is the one the lint states and the one closure writes: no refusals.
  const { actualsErrors } = await import('../ops/backlog_cli.mjs');
  const shape = actualsErrors(null)[0];
  assert.ok(shape.endsWith('or { session, harness, model?, cost_usd?, usage?, context_pct? }'));
  assert.ok(doc.includes('`{ session, harness, model?, cost_usd?, usage?, context_pct? }`'));
  const { sessionActuals } = await import('../ops/task_actuals.mjs');
  const rollout = [{ type: 'turn_context', payload: { model: 'gpt-6-astra' } },
    { type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 10, cached_input_tokens: 4, output_tokens: 3 } } } }]
    .map(e => JSON.stringify(e)).join('\n');
  const dispatched = sessionActuals('codex', '01a19bf8-8926-72f2-8109-3afa015829d7', rollout);
  assert.deepEqual(Object.keys(dispatched).sort(), ['harness', 'model', 'session', 'usage']);
  assert.equal('refusals' in sessionActuals('claude', '01a19bf8-8926-72f2-8109-3afa015829d7', ''), false);
  // No committed dispatched block carries a refusal count; the note's zero is live, not a snapshot.
  const blocks = ['backlog', 'backlog/archive'].flatMap(dir => readdirSync(dir).filter(f => f.endsWith('.md'))
    .map(f => readFileSync(join(dir, f), 'utf8').match(/^actuals: .*$/m)?.[0]).filter(Boolean));
  assert.ok(blocks.some(b => /\bsession: /.test(b)));
  assert.equal(blocks.filter(b => /\bsession: /.test(b) && /\brefusals: /.test(b)).length, 0);
  // The gate: unknown refusals are insufficient, never zero; every accepted row must be observed (the probe table).
  const { gateReport } = await import('../ops/backlog_ledger.mjs');
  const row = (id, harness, model, refusals) => ({ id, kind: 'docs', harness, model, outcome: 'accepted', first_pass: true,
    ci_attempts: 1, refusals, cycle_minutes: 30, cycle_source: 'landed' });
  const incumbent = [0, 1, 2, 3, 4].map(i => row(`I${i}`, 'codex', 'gpt-6-astra', null));
  const unknown = gateReport([...[0, 1, 2, 3, 4].map(i => row(`C${i}`, 'mirror', 'beam', null)), ...incumbent], 'mirror/beam');
  assert.equal(unknown.checks.find(c => c.name === 'refusals').pass, null);
  assert.equal(unknown.verdict, 'insufficient');
  assert.equal(unknown.reason, 'refusals unknown on one side (observed on 0 of 5 accepted)');
  assert.ok(doc.includes(`"${unknown.reason}"`));
  const one = gateReport([...[0, 1, 2, 3, 4].map(i => row(`C${i}`, 'mirror', 'beam', i ? null : 0)), ...incumbent], 'mirror/beam');
  assert.equal(one.checks.find(c => c.name === 'refusals').pass, null);
  assert.equal(one.verdict, 'insufficient');
  assert.ok(doc.includes('(observed on 1 of 5 accepted)') && one.reason.endsWith('(observed on 1 of 5 accepted)'));
  const all = gateReport([...[0, 1, 2, 3, 4].map(i => row(`C${i}`, 'mirror', 'beam', 0)), ...[0, 1, 2, 3, 4].map(i => row(`I${i}`, 'codex', 'gpt-6-astra', 0))], 'mirror/beam');
  assert.equal(all.checks.find(c => c.name === 'refusals').pass, true);
  // Current policy replaces operator judgment with objective outcomes without rewriting historical trials.
  const contract = section('Evidence contract (2026-11-04: objective outcomes)');
  assert.match(contract, /objective outcomes/);
  assert.match(contract, /operator.*optional feedback/s);
  assert.match(contract, /final PR head/);
  assert.match(contract, /session other than the author/);
  assert.match(contract, /14-day observation window/);
  assert.match(contract, /Unknown/);
  assert.match(contract, /solves the right problem/);
  assert.match(section('Historical approval boundary (superseded 2026-11-04)'), /relabelled as a gate pass/);
  const code = ['ops', 'chain', 'lib', 'plugin/lib'].flatMap(dir => readdirSync(dir).filter(f => f.endsWith('.mjs'))
    .map(f => readFileSync(join(dir, f), 'utf8')));
  for (const shipped of ['refusal_source', 'reviews.jsonl', 'outcomes.jsonl', 'observed_through', 'acceptance_checks']) {
    assert.ok(contract.includes(shipped));
    assert.ok(code.some(text => text.includes(shipped)), `${shipped} is implemented`);
  }
  // The found-work task the note names exists.
  assert.ok(doc.includes('BF-MVZTJ9DSYON3'));
  assert.ok(['backlog/bf-mvztj9dsyon3.md', 'backlog/archive/bf-mvztj9dsyon3.md'].some(existsSync));
});

test('operator docs have valid local Markdown targets and anchors', () => {
  for (const file of files) {
    const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
    for (const m of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(m[1])) continue;
      const [path, anchor] = m[1].split('#');
      let target = path ? resolve(dirname(file), path) : resolve(file);
      // Older closes moved tasks to backlog/archive/ (frozen history); a link to backlog/<id>.md follows one there,
      // so a document that cites an archived task still resolves (backlog-only changes do not run this check).
      const archived = target.replace(/([/\\]backlog)([/\\][a-z]+-[a-z0-9]{12}\.md)$/, '$1/archive$2');
      if (!existsSync(target) && archived !== target && existsSync(archived)) target = archived;
      if (statSync(target).isDirectory()) {
        assert.ok(!anchor, `${file}: a directory cannot supply an anchor: ${m[1]}`);
        continue;
      }
      const content = readFileSync(target, 'utf8');
      if (anchor) assert.ok([...content.matchAll(/^#+ (.+)$/gm)].some(h => slug(h[1]) === anchor), `${file}: missing ${m[1]}`);
    }
  }
});

test('the agent reference names only paths, commands and anchors that exist', () => {
  const doc = readFileSync('docs/AGENT-REFERENCE.md', 'utf8');
  const spans = [...doc.replace(/```[\s\S]*?```/g, '').matchAll(/`([^`]+)`/g)].map(m => m[1].trim());
  const words = topic => new Set(operatorHelp(topic).split(/[^a-z0-9-]+/));
  const bin = readFileSync('bin/orbit', 'utf8');
  const bare = t => /^[a-z][a-z-]*$/.test(t ?? '');
  let paths = 0, commands = 0;
  for (const span of spans) {
    const tokens = span.split(/\s+/);
    // Repository paths: any token with a slash or a file extension, skipping placeholders, home and env paths.
    for (const t of tokens.map(t => t.replace(/^"|"$/g, ''))) {
      if (/[<>~$*()[\]]|:\/\//.test(t) || !(t.includes('/') || /^[\w.-]+\.(md|mjs|js|json|sh|zsh|yml)$/.test(t))) continue;
      assert.ok(existsSync(t), `AGENT-REFERENCE names ${t}, which does not exist`);
      paths++;
    }
    // orbit <family> <sub>...: the family is a bin/orbit command with help, each bare word after it is in that help.
    if (tokens[0] === 'orbit' && tokens.length > 1) {
      const [family, ...rest] = tokens[1] === 'help' ? tokens.slice(2) : tokens.slice(1);
      assert.ok(tokens[1] === 'help' || bin.includes(`\n  ${family})`), `bin/orbit has no ${family} command: ${span}`);
      const help = words(family);
      for (const sub of rest) { if (!bare(sub)) break; assert.ok(help.has(sub), `orbit help ${family} lacks ${sub}: ${span}`); }
      commands++;
    }
    // wt and task are the shell's; their verbs are in their help, as the backlog CLI's are in `orbit help backlog`.
    if (tokens[0] === 'wt' || tokens[0] === 'task') {
      if (bare(tokens[1])) assert.ok(words(tokens[0]).has(tokens[1]), `${tokens[0]} help lacks ${tokens[1]}: ${span}`);
      commands++;
    }
    if (tokens[0] === 'ops/backlog_cli.mjs' && bare(tokens[1])) {
      assert.ok(words('backlog').has(tokens[1]), `backlog CLI help lacks ${tokens[1]}: ${span}`);
      commands++;
    }
  }
  assert.ok(paths >= 15 && commands >= 15, `extracted ${paths} paths and ${commands} commands`);
  let anchors = 0;
  for (const m of doc.matchAll(/\]\(([^)#]*\.md)#([^)]+)\)/g)) {
    const headings = [...readFileSync(resolve('docs', m[1]), 'utf8').matchAll(/^#+ (.+)$/gm)].map(h => slug(h[1]));
    assert.ok(headings.includes(m[2]), `AGENT-REFERENCE links ${m[1]}#${m[2]}, which is no heading`);
    anchors++;
  }
  assert.ok(anchors >= 8, `resolved ${anchors} anchors`);
});

test('the agent reference covers each flow, and its index entries and claims match the code', () => {
  const doc = readFileSync('docs/AGENT-REFERENCE.md', 'utf8');
  assert.deepEqual([...doc.matchAll(/^## (.+)$/gm)].map(m => m[1]),
    ['How Orbit works', 'Operations', 'Building Orbit', 'Where to look next']);
  const how = doc.split('## How Orbit works')[1].split('\n## ')[0];
  for (const step of ['Dispatch', 'Worktree', 'Brief', 'Pull request', 'ci-ok', 'Close']) assert.match(how, new RegExp(`\\*\\*${step}\\.\\*\\*`), step);
  for (const [flow, guide] of [['BRAINSTORM', 'OPS-MENU.md#seedling'], ['Socrates', 'SOCRATES.md'], ['MINT', 'TEMPLATES.md'],
    ['EINSTEIN', 'EINSTEIN.md'], ['BATCH', 'BATCH.md'], ['PROGRAM', 'PROGRAM.md']]) {
    const row = how.split('\n').find(line => line.startsWith(`| ${flow} |`));
    assert.ok(row?.includes(`](${guide}`), `${flow}: a row linking ${guide}`);
  }
  // Each section of the index points at the hub, and AGENTS.md does in one line while staying short.
  const index = readFileSync('docs/README.md', 'utf8');
  for (const section of ['Run it', 'Change it']) {
    const body = index.split(`## ${section}`)[1].split('\n## ')[0];
    assert.ok(body.includes('](AGENT-REFERENCE.md) — '), `docs/README.md ${section} indexes the hub`);
  }
  const agents = readFileSync('AGENTS.md', 'utf8');
  assert.ok(agents.includes('docs/AGENT-REFERENCE.md'));
  assert.ok(agents.split('\n').length < 200);
  // Claims paired with the code they describe.
  assert.match(how, /required `ci-ok` check in `.github\/workflows\/test.yml`/);
  assert.match(readFileSync('.github/workflows/test.yml', 'utf8'), /^  ci-ok:\n    needs: \[[^\]]*\btest\b/m);
  assert.match(how, /`ops\/backlog_cli.mjs done`, which sets `status: DONE` and leaves the file where it is/);
  assert.match(readFileSync('ops/backlog_cli.mjs', 'utf8'), /done <id>.*status DONE, the file where it is/);
  const build = doc.split('## Building Orbit')[1].split('\n## ')[0];
  assert.match(build, /known keys in `plugin\/lib\/config.mjs`/);
  assert.match(readFileSync('plugin/lib/config.mjs', 'utf8'), /const KNOWN_KEYS = new Set\(/);
  assert.match(readFileSync('tests/config.test.mjs', 'utf8'), /the docs list every key the validator knows/);
  assert.match(build, /The map is `tests\/fixtures\/review-coverage.json`/);
  assert.match(readFileSync('ops/test_affected.mjs', 'utf8'), /const MAP = 'tests\/fixtures\/review-coverage.json'/);
  assert.match(build, /denylisted\s+names \(kept as hashes\), `\/Users\/<name>` paths and secret shapes/);
  const scan = readFileSync('plugin/lib/generality.mjs', 'utf8');
  for (const kind of ['a denylisted name', 'a home folder that names someone', 'SECRETS']) assert.ok(scan.includes(kind), kind);
  assert.match(how, /`plugin\/hooks\/yolo-session.mjs` adds the rules/);
  assert.match(readFileSync('plugin/hooks/hooks.json', 'utf8'), /hooks\/yolo-session\.mjs/);
});

const cachingHandoverContext = () => ({
  runId: 'cache-fixture', dir: 'fixture-run', run: { plan: 'fixture-plan.md' },
  plan: {
    batch: 'fixture', briefs: { read_first: ['rules.md', 'rules.md'], unit: 'unit.md', agent: 'agent.md' },
    cursor: { path: 'cursor.md' }, handover: { max_lines: 20 },
    units: [{ id: 'first', title: 'First' }, { id: 'second', title: 'Second' }],
  },
});

test('caching handover ignores invalid caller checkout config', t => {
  const caller = makeProject({ patch: config => {
    config.designMap = { rerank: { jev: 'invalid' } };
  } });
  t.after(() => rmSync(caller, { recursive: true, force: true }));
  // Run the real documentation assertions from a controlled caller checkout. Module
  // imports still use this test's source tree; only its relative doc reads need a link.
  symlinkSync(resolve('docs'), join(caller, 'docs'), 'dir');
  const configFile = join(caller, CONFIG_FILE);
  const before = readFileSync(configFile, 'utf8');
  const result = spawnExited(process.execPath, ['--test', '--test-reporter=tap',
    '--test-name-pattern=^caching research describes the actual handover prefix and reading order$',
    import.meta.filename], {
    cwd: caller, encoding: 'utf8', env: hermeticEnv({ CHAIN_REPO_ROOT: caller }),
  });
  assert.equal(readFileSync(configFile, 'utf8'), before, 'the caller config is unchanged');
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /ok \d+ - caching research describes the actual handover prefix and reading order\n/);
});

test('handover rejects malformed selected fixture config', t => {
  const selected = makeProject({ patch: config => {
    config.designMap = { rerank: { jev: 'invalid' } };
  } });
  t.after(() => rmSync(selected, { recursive: true, force: true }));
  const configFile = join(selected, CONFIG_FILE);
  const oldRoot = process.env.CHAIN_REPO_ROOT;
  try {
    process.env.CHAIN_REPO_ROOT = selected;
    const rejects = expected => assert.throws(() => renderHandover(cachingHandoverContext(), 1), error => {
      assert.ok(error.message.startsWith(`${configFile}:`), error.message);
      assert.match(error.message, expected);
      return true;
    });
    rejects(/designMap\.rerank\.jev: true or false/);
    writeFileSync(configFile, '{');
    rejects(/not valid JSON/);
  } finally {
    if (oldRoot === undefined) delete process.env.CHAIN_REPO_ROOT;
    else process.env.CHAIN_REPO_ROOT = oldRoot;
  }
});

test('caching research describes the actual handover prefix and reading order', () => {
  const doc = readFileSync('docs/research/program-caching.md', 'utf8');
  const ctx = cachingHandoverContext();
  assert.match(doc, /read_first → plan → unit brief → cursor → agent brief → authorisation/);
  assert.deepEqual(readingList(ctx), ['rules.md', 'fixture-plan.md', 'unit.md', 'cursor.md', 'agent.md', 'fixture-run/authorisation.md']);
  assert.match(doc, /omitting a separate unit brief when it is the plan/);
  assert.deepEqual(readingList({ ...ctx, plan: { ...ctx.plan, briefs: { ...ctx.plan.briefs, unit: ctx.run.plan } } }),
    ['rules.md', 'fixture-plan.md', 'cursor.md', 'agent.md', 'fixture-run/authorisation.md']);
  assert.match(doc, /# Handover: run <run-id>, unit <unit>/);
  const first = renderHandover(ctx, 1), second = renderHandover(ctx, 2);
  assert.equal(first.split('\n')[0], '# Handover: run cache-fixture, unit 1');
  assert.equal(second.split('\n')[0], '# Handover: run cache-fixture, unit 2');
  assert.equal(first, renderHandover(ctx, 1), 'the renderer itself adds no current timestamp');
  assert.ok(first.indexOf('unit 1') < first.indexOf('Read, in order:'));
  assert.match(doc, /No current timestamp is\s+inserted by `renderHandover` itself/);
  assert.match(doc, /A fixed reading order does \*\*not\*\* establish an identical prefix/);
});

test('caching research pairs launch, grant and brief claims with their sources', () => {
  const doc = readFileSync('docs/research/program-caching.md', 'utf8');
  const launch = readFileSync('chain/launch-agent.sh', 'utf8');
  assert.match(doc, /generates a fresh session UUID/);
  assert.match(launch, /crypto\.randomUUID\(\)/);
  assert.match(launch, /CMD=\(node --import "\$HERE\/\.\.\/lib\/activation-entry\.mjs" "\$HERE\/claude-agent\.mjs" "\$RUN_ID" "\$UNIT" "\$SESSION"\s+-p --session-id "\$SESSION" --model "\$MODEL"/);
  assert.match(launch, /"\$\(cat "\$BRIEF"\)"/);
  assert.doesNotMatch(launch, /--resume/);
  const start = readFileSync('chain/start.mjs', 'utf8');
  assert.match(doc, /yolo `since` timestamp before otherwise stable grant terms/);
  assert.match(start, /since \$\{since\}/);
  assert.match(start, /# Run authorisation: \$\{runId\}/);
  assert.match(doc, /says to read it after the agent brief/);
  assert.match(readFileSync('chain/briefs/BACKLOG-UNIT.md', 'utf8'), /Read it after the agent brief/);
  assert.match(doc, /several units in the same live session/);
  assert.match(readFileSync('chain/briefs/AGENT.md', 'utf8'), /carry on with unit `n\+1`/);
  assert.match(doc, /deduplicates assistant message\s+usage by message ID/);
  assert.match(readFileSync('ops/tokens.mjs', 'utf8'), /const key = m\.id \|\|/);
  for (const match of doc.matchAll(/`((?:chain|ops|tests|backlog)\/[\w./-]+)`/g))
    assert.ok(statSync(match[1]).isFile(), `research names a missing source: ${match[1]}`);
});

const snapshot = root => Object.fromEntries(readdirSync(root, { recursive: true }).filter(p => statSync(join(root, p)).isFile()).map(p => [p, readFileSync(join(root, p)).toString('base64')]));
test('documented diagnostics run against a fixture and leave it and the temporary home unchanged', t => {
  const repo = makeProject(), home = mkdtempSync(join(tmpdir(), 'orbit-docs-'));
  t.after(() => { rmSync(repo, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true }); });
  const env = { PATH: process.env.PATH, HOME: home, GIT_OPTIONAL_LOCKS: '0' };
  mkdirSync(join(home, '.claude', 'logs'), { recursive: true });
  writeFileSync(join(home, '.claude', 'logs', 'orbit-sessions.jsonl'), '');
  const before = snapshot(repo), beforeHome = snapshot(home);
  const commands = [
    ['git', ['status', '-sb']], ['git', ['worktree', 'list']],
    [resolve('bin/orbit'), ['config', 'get', 'base']], [resolve('bin/orbit'), ['memory', 'dir']],
    [resolve('bin/orbit'), ['sessions', '--since', '7d']],
    [process.execPath, [resolve('plugin/lib/installed.mjs'), 'where', '.']],
  ];
  for (const [cmd, args] of commands) {
    const r = spawnExited(cmd, args, { cwd: repo, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `${cmd}: ${r.stderr}`);
  }
  assert.deepEqual(snapshot(repo), before); assert.deepEqual(snapshot(home), beforeHome);
});

test('program retirement directs new initiatives to the drain while retaining commands and record readers', () => {
  const program = readFileSync('docs/PROGRAM.md', 'utf8');
  const notice = program.split('[Documentation index]')[0];
  assert.match(notice, /Retired \(2026-11-05\)/);
  for (const claim of ['research/drain-vs-program.md#decision', '](DRAIN.md)',
    'Existing records stay readable', 'commands still run']) assert.ok(notice.includes(claim), claim);
  const drain = readFileSync('docs/DRAIN.md', 'utf8');
  assert.match(drain, /Programs are retired for new work/);
  assert.doesNotMatch(drain, /stay available while the drain|T-MW1M7LVN3VRQ|while both are trialled/);
  const reference = readFileSync('docs/AGENT-REFERENCE.md', 'utf8');
  assert.match(reference, /For new initiative work use `orbit drain`/);
  assert.match(reference, /\| Drain an initiative \| `orbit drain`/);
  assert.doesNotMatch(reference, /while both are trialled/);
  // Retirement changes the recommendation, while the CLI routes and persisted-record reader remain.
  const cli = readFileSync('bin/orbit', 'utf8');
  assert.match(cli, /drain\) exec node --import "\$ORBIT_HOME\/lib\/activation-entry.mjs" "\$ORBIT_HOME\/ops\/drain.mjs"/);
  assert.match(cli, /\|program\|.*\) exec node --import "\$ORBIT_HOME\/lib\/activation-entry.mjs" "\$ORBIT_HOME\/chain\/\$sub.mjs"/);
  const reader = readFileSync('chain/program.mjs', 'utf8').split('export function loadProgram(')[1].split('\nexport ')[0];
  assert.match(reader, /JSON.parse\(readFileSync\(path.join\(dir, 'program.json'\)/);
});

test('DRAIN load refusal starts at warn memory pressure, paired with checkLoad', () => {
  const doc = readFileSync('docs/DRAIN.md', 'utf8');
  assert.match(doc, /memory pressure at `warn` or above refuses/);
  assert.doesNotMatch(doc, /memory pressure at critical refuses/);
  for (const [level, name, verdict] of [[1, 'normal', 'fit'], [2, 'warn', 'refuse'], [4, 'critical', 'refuse']]) {
    const result = checkLoad({ memory: { level, name, reclaimable_pages: 524288, page_size: 16384 },
      cpu_idle_pct: 50, cpu_cores: 8, gpu: { utilization_pct: 20 }, processes: { count: 10, limit: 1000 } });
    assert.equal(result.verdict, verdict, name);
    assert.equal(result.refusals.some(r => r.reason === `memory pressure is ${name}`), level >= 2, name);
  }
});

test('PROGRAM names the supervisor-exited reason written by reconciliation', () => {
  const doc = readFileSync('docs/PROGRAM.md', 'utf8');
  const runtime = readFileSync('chain/program-runtime.mjs', 'utf8');
  assert.ok(runtime.includes("reason: `${ending}${ending.includes(': ') ? ';' : ':'} supervisor-exited`"));
  const row = doc.split('\n').find(line => line.startsWith('| `run-ended` |'));
  const section = doc.slice(doc.indexOf('### 8.1'), doc.indexOf('**`program boundary'));
  for (const text of [row, section]) {
    for (const reason of ['<ending>: supervisor-exited', '<ending>; supervisor-exited', 'launch-failed: supervisor-exited'])
      assert.ok(text.includes(reason), reason);
  }
  for (const file of ['docs/PROGRAM.md', 'docs/research/program-calibration.md', 'tests/ready.test.mjs', 'tests/ops-chain-watch.test.mjs'])
    assert.doesNotMatch(readFileSync(file, 'utf8'), /launch-failed:\s+supervisor gone/, file);
  for (const file of ['tests/ready.test.mjs', 'tests/ops-chain-watch.test.mjs'])
    assert.ok(readFileSync(file, 'utf8').includes("reason: 'launch-failed: supervisor-exited'"), file);
});

test('PROGRAM section 13 claims plain program output, and nothing under chain/ styles it', () => {
  const text = readFileSync('docs/PROGRAM.md', 'utf8'), section = text.slice(text.indexOf('## 13. Command surface'), text.indexOf('## Decisions'));
  for (const claim of ['no ANSI escapes', '`NO_COLOR`', '`status --json`', '`waiter.pid`', '`worktree_wait.pid`', 'with or without `--json`', 'every program subcommand writes plain stdout']) assert.ok(section.includes(claim), claim);
  assert.ok(readFileSync('tests/program.test.mjs', 'utf8').includes("test('every program subcommand writes plain stdout'"), 'the pinning test exists under its documented name');
  const sources = readdirSync('chain', { recursive: true }).filter(f => f.endsWith('.mjs')).map(f => `chain/${f}`);
  for (const file of ['bin/orbit', ...sources]) {
    const code = readFileSync(file, 'utf8');
    assert.ok(!/\\x1b|\\u001b|\\033|style\.mjs|FORCE_COLOR|NO_COLOR/.test(code), `${file} writes or styles an escape`);
  }
});

test('BATCH and PROGRAM document provider selection and bounded token-only workers, and link the provider facts', () => {
  const batch = readFileSync('docs/BATCH.md', 'utf8'), program = readFileSync('docs/PROGRAM.md', 'utf8');
  for (const word of ['engine.provider', 'gpt-6.1-sol', 'limits.agent_minutes', 'Claude-only', 'unavailable', '](PROVIDERS.md)']) assert.ok(batch.includes(word), `BATCH: ${word}`);
  const section = program.split('### Unit execution provider\n')[1].split('\n### ')[0];
  for (const word of ['engine.provider', 'Claude-only', 'unavailable', '](PROVIDERS.md)', '](BATCH.md#unit-providers)']) assert.ok(section.includes(word), `PROGRAM: ${word}`);
  // PROGRAM no longer repeats BATCH's unit-provider text or the launch command: it links them.
  for (const text of ['Before shaping candidates, planning reads', 'codex exec --json', 'A Codex plan without `engine.model`'])
    assert.ok(!section.includes(text), `PROGRAM repeats: ${text}`);
});

test('headless operator documentation agrees with the provider adapter and same-shell dispatch source', async () => {
  const doc = readFileSync('docs/OPS-MENU.md', 'utf8').split('\n## Headless dispatch: orbit dispatch --headless\n')[1].split('\n## ')[0];
  const { PROVIDERS, providerArgs, sessionEnv } = await import('../ops/dispatch_headless.mjs');
  assert.deepEqual(PROVIDERS, ['claude', 'codex', 'mirror', 'antigravity']);
  assert.ok(doc.includes(`--provider ${PROVIDERS.slice(0, 3).join('|')}|auto`));
  assert.ok(doc.includes('--provider antigravity --profile hydrogen-low|hydrogen-xhigh|carbon-medium|neon-high|neon-xhigh'));
  assert.doesNotMatch(doc, /mirror.*is refused by name/);
  assert.match(doc, /one unattended turn, with no interactive phase or unattended resume/);
  assert.match(doc, /Mirror emits no provider JSON event stream/);
  assert.match(doc, /run\.json\.session` remains null for Codex/);
  assert.match(readFileSync('docs/README.md', 'utf8'), /Mirror workers for BACKLOG, resume, headless dispatch and BATCH/);
  const source = readFileSync('ops/dispatch_headless.mjs', 'utf8');
  assert.match(source, /if \(run\.provider === 'mirror'\) return monitorMirror\(runDir, run, brief, release\)/);
  assert.match(source, /session: provider === 'claude' \? randomUUID\(\) : null/);
  assert.match(source, /handle\.session\.then\(id => \{ if \(id\) \{ patchRun\(\{ session: id \}\); patchRecord\(\{ session: id \}\)/);
  assert.throws(() => providerArgs('mirror', { brief: '', runDir: '/tmp/fixture' }), /adapter/);
  assert.deepEqual(providerArgs('codex', { brief: 'task', runDir: '/tmp/fixture' }),
    ['exec', '--json', '--output-last-message', '/tmp/fixture/last-message.txt', 'task']);
  const env = sessionEnv({ CHAIN_RUN_ID: 'parent', ORBIT_SESSION_ROLE: 'scoping', TERM_PROGRAM: 'ghostty' }, 'child');
  assert.equal(env.ORBIT_HEADLESS, '1');
  assert.equal(env.ORBIT_DISPATCH_RUN, 'child');
  assert.equal(env.CHAIN_RUN_ID, undefined);
  assert.equal(env.ORBIT_SESSION_ROLE, undefined);
  const providers = readFileSync('docs/PROVIDERS.md', 'utf8');
  const shell = readFileSync('ops/agents.zsh', 'utf8');
  assert.match(providers, /task codex` pretypes/);
  assert.match(providers, /task codex-tab` runs it in the new tab through `AGENT_RUN`/);
  assert.match(shell, /print -rz -- "codex/);
  assert.match(shell, /_codex_tab "\$dir"[^\n]*"codex/);
  assert.match(shell, /AGENT_RUN=/);
});

test('PROVIDERS says which browser and computer-use tools a headless dispatch has, in the words providerArgs passes', async () => {
  const doc = readFileSync('docs/PROVIDERS.md', 'utf8').split('\n## Browser and computer use in a headless dispatch\n')[1]?.split('\n## ')[0];
  assert.ok(doc, 'PROVIDERS has the section');
  const flat = doc.replace(/\s+/g, ' ');
  const { PROVIDERS, providerArgs } = await import('../ops/dispatch_headless.mjs');
  for (const p of PROVIDERS) assert.match(doc, new RegExp(`^- \\*\\*${p}\\*\\*: `, 'm'), `a statement for ${p}`);
  for (const line of doc.split('\n- ').slice(1)) assert.match(line, /\*\*(observed|not verified)\*\*/i, `marked: ${line.slice(0, 40)}`);
  // The claude flags the passage cites are the ones providerArgs passes, and no Chrome flag is among them.
  const claude = providerArgs('claude', { brief: 'task', runDir: '/tmp/fixture', session: 's' });
  assert.deepEqual(claude.filter((a) => a.startsWith('-')), ['-p', '--output-format', '--verbose', '--session-id']);
  assert.ok(flat.includes('`-p` `--output-format` `stream-json` `--verbose` `--session-id`, and neither `--chrome` nor `--no-chrome`'));
  // Codex: the dispatch disables none of the features the isolated launches disable.
  const codex = providerArgs('codex', { brief: 'task', runDir: '/tmp/fixture' });
  assert.ok(!codex.includes('--disable'));
  assert.ok(flat.includes('`exec` `--json` `--output-last-message` and no `--disable`'));
  const { CODEX_DISABLE } = await import('../ops/brainstorm.mjs');
  for (const f of ['computer_use', 'browser_use']) assert.ok(CODEX_DISABLE.includes(f) && flat.includes(`\`${f}\``), f);
  // Nothing that launches reads spec.capabilities.required (the drain's compiled order sits beside its launch order).
  assert.match(flat, /Nothing that launches reads `spec\.capabilities\.required`, so `required: \[browser\]` keeps no worker off a task/);
  assert.match(readFileSync('tests/fixtures/antigravity/success.ndjson', 'utf8'), /"tools":\[[^\]]*"browser_click_element"/);
});

test('PROVIDERS pairs each launch-site flag with its file and line, and every fact row with a version', () => {
  const doc = readFileSync('docs/PROVIDERS.md', 'utf8');
  const sectionOf = name => doc.split(`## ${name}\n`)[1].split('\n## ')[0];
  const rows = name => sectionOf(name).split('\n').filter(l => l.startsWith('| ') && !l.startsWith('|---') && !/^\| (Site|Fact) \|/.test(l))
    .map(l => l.slice(1, -1).split(' | ').map(c => c.trim()));
  const versions = { 'Claude Code': /Claude Code \d+\.\d+\.\d+/, Codex: /codex-cli \d+\.\d+\.\d+/, Mirror: /mirror \d+\.\d+\.\d+/, Antigravity: /agy \d+\.\d+\.\d+/ };
  // The checked versions and the live indexes, linked rather than copied.
  assert.match(doc, /\| Claude Code \| `\d+\.\d+\.\d+ \(Claude Code\)`, \d{4}-\d{2}-\d{2} \| https:\/\/code\.claude\.com\/docs\/llms\.txt \|/);
  assert.match(doc, /\| Codex \| `codex-cli \d+\.\d+\.\d+`, \d{4}-\d{2}-\d{2} \| https:\/\/learn\.chatgpt\.com\/docs\/llms\.txt \|/);
  const launches = rows('Launch sites');
  assert.ok(launches.length >= 15, `${launches.length} launch sites`);
  for (const [site, flow, provider, flags, checked] of launches) {
    const [, path, line] = site.match(/^`([^`:]+):(\d+)`$/) ?? [];
    assert.ok(path && existsSync(path), `${site}: a file and line that exist`);
    const lines = readFileSync(path, 'utf8').split('\n'), n = Number(line);
    assert.ok(n >= 1 && n <= lines.length, `${site}: line within the file`);
    const named = [...flags.matchAll(/`([^`]+)`/g)].map(m => m[1]);
    assert.ok(named.length, `${site}: names its flags`);
    for (const flag of named) assert.ok(lines.join('\n').includes(flag), `${site} (${flow}): ${flag} is not in ${path}`);
    const near = lines.slice(Math.max(0, n - 21), n + 20).join('\n');
    const anchor = named.reduce((a, b) => (b.length > a.length ? b : a));   // the most distinctive flag: `-p` is everywhere
    assert.ok(near.includes(anchor), `${site}: ${anchor} is not within 20 lines of line ${n}; move the line number`);
    assert.ok(['Claude Code', 'Codex', 'Mirror', 'Antigravity', 'both'].includes(provider), `${site}: provider ${provider}`);
    for (const [name, version] of Object.entries(versions))   // `both` is Claude Code and Codex, the two every flow has
      if (provider === name || (provider === 'both' && !['Mirror', 'Antigravity'].includes(name))) assert.match(checked, version, `${site}: checked against a ${name} version`);
  }
  // Every fact row carries the version (or dated vendor page) it was checked against.
  const facts = rows('Side by side');
  assert.ok(facts.length >= 12, `${facts.length} fact rows`);
  for (const [fact, , , checked] of facts) assert.match(checked ?? '', /\d+\.\d+|\d{4}-\d{2}-\d{2}/, `${fact}: checked against`);
  assert.match(doc, /checked against/);
  // Fact claims paired with the code they describe.
  const read = f => readFileSync(f, 'utf8');
  assert.ok(read('CLAUDE.md').includes('@AGENTS.md'));
  // The BATCH supervisor's mode outside yolo, as PROVIDERS names it: a listed choice, never the unlisted `default`.
  const mode = read('chain/start.mjs').match(/export const SUPERVISOR_PERMISSION_MODE = "([^"]+)";/)?.[1];
  assert.ok(doc.includes(`supervisor passes \`--permission-mode ${mode}\``), 'PROVIDERS names the supervisor\'s mode');
  assert.doesNotMatch(doc, /supervisor passes `--permission-mode default`/);
  assert.ok(read('claude/settings.json').includes('"defaultMode": "auto"'));
  assert.ok(read('codex/config.toml').includes('sandbox_mode = "danger-full-access"') && read('codex/config.toml').includes('approval_policy = "on-request"'));
  for (const command of ['handoff', 'unblock', 'memory-consolidate']) {
    assert.ok(existsSync(`plugin/commands/${command}.md`), command);
    assert.ok(sectionOf('Side by side').includes(`\`/${command}\``), `names /${command}`);
  }
  // Orbit's one Codex skill is the plugin's shared orbit-mint, linked into ~/.agents/skills by install.sh.
  assert.ok(existsSync('plugin/skills/orbit-mint/SKILL.md'));
  assert.match(read('install.sh'), /dst="\$HOME\/\.agents\/skills\/orbit-mint"/);
  assert.deepEqual(readdirSync('plugin/skills'), ['orbit-mint'], 'a new shared skill: update the Skills row in PROVIDERS.md');
  assert.ok(read('install.sh').includes('orbit-notify.sh') && read('codex/config.toml').includes('notify = '));
  assert.match(read('plugin/lib/autonomy.mjs'), /If `orbit yolo rules` prints rules, follow them/);
  assert.match(read('plugin/hooks/hooks.json'), /hooks\/yolo-session\.mjs/);
  assert.match(read('plugin/hooks/hooks.json'), /"matcher": "AskUserQuestion"[\s\S]*?ask-guard\.mjs/);
  assert.match(read('chain/codex-agent.mjs'), /e\.type !== 'thread\.started'/);
  assert.match(read('chain/codex-agent.mjs'), /budget_usd: null, agent_minutes/);
  assert.match(read('ops/einstein.mjs'), /provider === 'claude' && Number\.isFinite\(r\?\.total_cost_usd\)/);
  assert.match(read('ops/einstein.mjs'), /timeoutMs: provider === 'codex' \? agentMinutes \* 60000/);
  assert.match(read('plugin/lib/worktree-owner.mjs'), /codex:\$\{now\}/);
  assert.match(read('chain/start.mjs'), /SUPERVISOR_PERMISSION_MODE = "manual"/);
  // The guard kinds: plugin hooks are Claude-only, git hooks and command refusals hold for Codex too.
  const guards = sectionOf('Which guards cover a session');
  for (const hook of ['installed-copy-guard.mjs', 'rule-bypass-guard.mjs', 'worktree-claim.mjs', 'worktree-isolation-guard.sh', 'memory-index-guard.sh', 'ask-guard.mjs', 'stop-guard.mjs'])
    assert.ok(read('plugin/hooks/hooks.json').includes(`hooks/${hook}`), hook);
  for (const hook of ['.githooks/pre-commit', '.githooks/pre-push']) { assert.ok(existsSync(hook)); assert.ok(guards.includes(`\`${hook}\``), hook); }
  assert.match(read('package.json'), /git config core\.hooksPath \.githooks/);
  const agents = read('AGENTS.md'), table = agents.split('## What stops a mistake\n')[1].split('\n\n')[0].trim().split('\n');
  assert.equal(table[0], '| Mistake | What stops it | In a Codex or Mirror session |');
  for (const row of table.slice(2)) assert.match(row, /\| (yes|no): [^|]+ \|$/, row);
  assert.match(table.find(r => r.includes('installed-copy guard')), /\| no: a Claude plugin hook/);
  for (const row of table.filter(r => r.includes('.githooks/'))) assert.match(row, /\| yes: a git hook \|$/);
  assert.ok(agents.includes('(docs/PROVIDERS.md)'));
  // Adding a provider lists what a new one must state.
  const adding = sectionOf('Adding a provider');
  for (const word of ['version', 'launch site', 'sandbox', 'budget cap', 'hooks', 'plugin commands', 'guard', 'AGENTS.md', 'skills', 'yolo'])
    assert.ok(adding.includes(word), `Adding a provider: ${word}`);
  assert.ok(read('docs/AGENT-REFERENCE.md').includes('[PROVIDERS.md](PROVIDERS.md)'));
});

test('outside-map sharing recipe pairs local rebuild commands with the shipped CLI', () => {
  const doc = readFileSync('docs/DESIGN-MAP.md', 'utf8');
  const folder = doc.split('## Folder and configuration\n')[1].split('\n## ')[0];
  const recipe = folder.split('### Sharing an outside map between machines\n')[1];
  assert.ok(recipe, 'the folder section contains the multi-machine recipe');
  assert.match(recipe, /its own git repository/);
  assert.match(recipe, /\]\(MEMORY\.md\)/);
  assert.match(recipe, /git clone "<map-repository-url>" "\$HOME\/design-map"/); // hermetic-allow: a claim about the recipe's text
  assert.match(recipe, /"designMap": \{ "dir": "~\/design-map" \}/);
  assert.match(recipe, /absolute path/);
  assert.match(recipe, /\]\(#optional-local-embeddings-and-hybrid-search\)/);
  assert.match(recipe, /never map content/);
  const cli = readFileSync('ops/design_map.mjs', 'utf8');
  for (const command of ['lint', 'hash', 'embed']) {
    assert.ok(recipe.includes(`orbit design-map ${command}`), command);
    assert.ok(cli.includes(`if(cmd==='${command}')`), `${command} is shipped`);
  }
  for (const file of ['index.json', 'index-terms.json']) {
    assert.ok(recipe.includes(`\`${file}\``), file);
    assert.ok(cli.includes(`writeAtomic(join(dir,'${file}')`), `${file} is rebuilt`);
  }
  assert.match(recipe, /index-embeddings\.json.*index-vectors\.f32/);
  assert.match(recipe, /rebuild.*each machine/);
  assert.match(recipe, /\.gitignore/);
  assert.match(recipe, /built-in adapter.*location-independent/);
  // NF-MVPWU8SQ5NVB: the hygiene of a map repository and the order for Orbit's own maps on another machine.
  assert.match(recipe, /\*\*Repository hygiene\.\*\*/);
  assert.match(recipe, /`\* -text`/);
  assert.match(recipe, /git config core\.hooksPath \.githooks/);
  assert.match(recipe, /one\s+writing machine/);
  assert.match(recipe, /never runs `hash`/);
  for (const command of ['lint', 'embed']) {
    assert.ok(recipe.includes(`orbit design-map ${command} --dir "$map"`), `the post-merge hook runs ${command}`);
    assert.ok(cli.includes(`if(cmd==='${command}')`), `${command} is shipped`);
  }
  const own = recipe.split("**Orbit's own maps on another machine.**")[1];
  assert.ok(own, "the recipe has the paragraph on Orbit's own maps");
  const order = ['orbit design-map lint', 'orbit design-map hash', 'orbit design-map setup --install',
    'orbit design-map embed --dir ~/orbit-project-map-live', 'orbit design-map setup --check'].map(step => own.indexOf(step));
  assert.ok(order.every(i => i >= 0), 'every step is named');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'the steps appear in order');
  assert.match(own, /seven ok rows/);
  assert.match(own, /never shares Orbit's project map/);
  assert.match(readFileSync('ops/design_map_assemble.mjs', 'utf8'), /\.gitattributes/, 'swap carries the clone, as the recipe says');
});

test('design-map guide links the completed evaluation and reports its held-out gate', () => {
  const doc = readFileSync('docs/DESIGN-MAP.md', 'utf8');
  const result = JSON.parse(readFileSync('docs/research/design-map-retrieval/results.json', 'utf8'));
  assert.ok(doc.includes(`recall at 10 is ${result.overall.r10.toFixed(4)}`));
  assert.match(doc, /research\/design-map-retrieval\.md/);
  assert.match(doc, /backlog\/archive\/rs-mv7qzunagbtt\.md/);
  assert.match(doc, /held-out candidate corpus/);
});

test('project-knowledge report miss rates agree with the committed retrieval records', () => {
  const doc = readFileSync('docs/research/project-knowledge-value.md', 'utf8');
  const { questions } = JSON.parse(readFileSync('docs/research/project-knowledge-value/questions.json', 'utf8'));
  const { answers } = JSON.parse(readFileSync('docs/research/project-knowledge-value/search.json', 'utf8'));
  // Project entry codes begin with the source hash and segment key (PH…-S…).
  const segment = code => code.match(/^(PH[0-9A-F]+-S\d+)-/)[1];
  assert.deepEqual(answers.map(a => a.id).sort(), questions.map(q => q.id).sort());
  const misses = questions.filter(q => !answers.find(a => a.id === q.id).retrieved.some(code => segment(code) === segment(q.code))).length;
  const claim = `${misses} of ${questions.length} questions (${100 * misses / questions.length} percent)`;
  for (const heading of ['Results', 'Decision']) {
    const section = doc.split(`\n## ${heading}\n`)[1].split('\n## ')[0];
    assert.ok(section.includes(claim), `${heading} must report the recorded miss rate: ${claim}`);
  }
  assert.doesNotMatch(doc, /three (times|misses) in four/);
});

test('design-map pilot acknowledges the missing pair judgments in its manifest', () => {
  const doc = readFileSync('docs/research/design-map-pilot.md', 'utf8');
  const manifest = JSON.parse(readFileSync('docs/research/design-map-pilot/eval-manifest.json', 'utf8'));
  assert.ok(manifest.notes.length > 0);
  for (const note of manifest.notes) {
    assert.ok(!Object.hasOwn(note, 'reason') && !Object.hasOwn(note, 'causal'));
  }
  assert.match(doc, /one-sentence reasons and the flaws log are not committed/);
  assert.match(doc, /`design-map-pilot\/eval-manifest\.json` has no reason or causal field/);
  assert.doesNotMatch(doc, /reason recorded for each in `design-map-pilot\/eval-manifest\.json`/);
});

test('batch-4 retrieval report acknowledges that its spot-check artifacts are not committed', () => {
  const doc = readFileSync('docs/research/design-map-build-batch4.md', 'utf8')
    .split('\n## Retrieval spot check across the swap\n')[1].split('\n## ')[0];
  const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');
  for (const file of ['spot_queries.json', 'spot_pre.json', 'spot_post.json']) {
    assert.ok(!tracked.some(path => path === file || path.endsWith(`/${file}`)), file);
    assert.ok(doc.includes(`\`${file}\``), file);
  }
  assert.match(doc, /are not committed/);
  assert.match(doc, /cannot be\s+re-run from the repository/);
});

test('faithfulness research pairs its reproducible commands and claims with the shipped audit utility', () => {
  const doc = readFileSync('docs/research/design-map-faithfulness.md', 'utf8');
  const source = readFileSync('docs/research/design-map-faithfulness/audit.mjs', 'utf8');
  const sample = JSON.parse(readFileSync('docs/research/design-map-faithfulness/sample.json', 'utf8'));
  assert.ok(doc.includes(sample.seed));
  assert.ok(doc.includes(sample.map_hash));
  assert.match(doc, /Wilson 95 percent interval/);
  assert.match(source, /const z=1\.959963984540054/);
  for (const command of ['sample', 'read', 'stats', 'tables']) {
    assert.ok(doc.includes(`audit.mjs ${command} --`));
    assert.ok(source.includes(`cmd==='${command}'`));
  }
  const run = spawnExited(process.execPath, ['docs/research/design-map-faithfulness/audit.mjs', 'stats', '--sample', 'docs/research/design-map-faithfulness/sample.json', '--grades', 'docs/research/design-map-faithfulness/grades.json'], {encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
  const overall = JSON.parse(run.stdout)[0];
  assert.ok(doc.includes(`${overall.severe.k}/${overall.n} = ${(100*overall.severe.rate).toFixed(1)}%`));
});

test('design-map development guide links the full-corpus evaluator and explicit map command', () => {
  const guide = readFileSync('docs/DESIGN-MAP.md', 'utf8');
  const report = readFileSync('docs/research/design-map-dev.md', 'utf8');
  const evaluator = readFileSync('docs/research/design-map-dev/evaluate.mjs', 'utf8');
  const command = 'node docs/research/design-map-dev/evaluate.mjs "$MAP_DIR" > results-bm25.json';
  assert.ok(guide.includes(command)); assert.ok(report.includes(command));
  assert.match(guide, /research\/design-map-dev\.md/);
  assert.match(guide, /not general recall/);
  assert.match(evaluator, /validate\(map, meta, set\)/);
  assert.match(evaluator, /evaluate\(map.entries, set.queries, ranker\)/);
});

test('design-map study guide pairs its documented interface with the study module and launch path', () => {
  const guide = readFileSync('docs/DESIGN-MAP.md', 'utf8');
  const study = readFileSync('ops/design_map_study.mjs', 'utf8');
  const launcher = readFileSync('chain/launch-agent.sh', 'utf8');
  const run = readFileSync('chain/run.mjs', 'utf8');
  const orbit = readFileSync('bin/orbit', 'utf8');
  assert.match(guide, /\n## Design-map study\n/);
  for (const cmd of ['prepare', 'assign', 'enrol', 'verify', 'teardown']) {
    assert.ok(guide.includes(`orbit design-map study ${cmd} `), cmd);
    assert.ok(study.includes(`cmd === '${cmd}'`), cmd);
  }
  for (const flag of ['--expect-hash', '--reviewer', '--review-model', '--roster', '--size', '--program']) {
    assert.ok(guide.includes(flag) && study.includes(`'${flag}'`), flag);
  }
  assert.ok(readFileSync('ops/design_map.mjs', 'utf8').includes("if(argv[0]==='study')return import('./design_map_study.mjs')"));
  assert.ok(guide.includes('orbit chain review <run> <unit> --file') && orbit.includes('review) exec node "$ORBIT_HOME/ops/design_map_study.mjs" review'));
  assert.ok(guide.includes('`study=<folder>`') && run.includes('`study=${study}`') && launcher.includes('STUDY=$(kv study)'));
  assert.ok(launcher.includes('design_map_study.mjs" launch') && guide.includes('the study exposure was refused; not launching') && launcher.includes('the study exposure was refused; not launching'));
  for (const part of ['study.json', 'training/', 'profiles/default', 'profiles/map', 'records/', 'private/', 'held-out.json', 'assignment.json', 'exposures.jsonl']) {
    assert.ok(guide.includes(part), part);
  }
  for (const words of ['altered frozen input', 'full-map corpus refused', 'answer-key leak', 'stale', 'incomplete held-out split', 'missing treatment domains', 'empty snippet', 'seatbelt sandbox cannot nest']) {
    assert.ok(study.includes(words), words);
  }
  for (const words of ['altered frozen input', 'full-map corpus refused', 'answer-key leak', '--strict-mcp-config', 'orbit_study', 'orbit_review', '--study', 'recovery', 'dry_run: true']) {
    assert.ok(guide.includes(words), words);
  }
  assert.ok(study.includes("const CODEX_STUDY = 'orbit_study'") && readFileSync('ops/socrates.mjs', 'utf8').includes("codexDenyProfile('orbit_review', denyRead)"));
  assert.ok(readFileSync('ops/socrates_eval.mjs', 'utf8').includes("'--study'"));
});

test('prospective map protocol pairs exposure and evaluator claims with shipped tooling', () => {
  const doc = readFileSync('docs/research/design-map-measurement.md', 'utf8');
  const guide = readFileSync('docs/DESIGN-MAP.md', 'utf8');
  const inputs = JSON.parse(readFileSync('docs/research/design-map-measurement-inputs.json', 'utf8'));
  assert.ok(doc.includes(inputs.tooling_commit));
  for (const key of ['study_source', 'configured_live_map']) {
    const input = inputs[key];
    assert.ok(doc.includes(input.map_hash));
    assert.equal(input.map_hash, input.split_hash);
    assert.equal(input.entries, input.held_out_entries + input.eligible_training_entries);
    assert.equal(input.held_out_entries, Math.floor(input.entries * input.held_out_pct / 100));
    assert.equal(input.seed, 20261014);
  }
  assert.ok(doc.includes(inputs.study_source.held_out_codes_sha256));
  assert.ok(doc.includes(inputs.study_source.expected_training_entry_hash));
  assert.match(guide, /research\/design-map-measurement\.md/);
  for (const heading of ['Pre-registered', 'Results', 'Decision']) {
    assert.ok(doc.includes(`\n## ${heading}\n`), heading);
  }
  const renderer = readFileSync('ops/design_map.mjs', 'utf8');
  assert.ok(doc.includes('does not exclude `held_out`'));
  assert.ok(renderer.includes('const selected=map.entries.filter(e=>domain===undefined||e.domain===domain);'));
  assert.ok(renderer.includes('renderProfile(out,rankDirectives(selected).slice(0,limit),dir)'));
  assert.ok(renderer.includes('JSON.stringify({maxExampleChars:12000,corpusDir}'));
  assert.ok(doc.includes('1,200-code-point budget'));
  const brief = readFileSync('lib/design-map-brief.mjs', 'utf8');
  assert.ok(brief.includes('budget: 1200 - chars(result)'));
  assert.ok(brief.includes('renderDirectives(map.entries'));
  assert.ok(doc.includes('`eval-manifest.json` maps each note filename'));
  assert.ok(readFileSync('ops/socrates_eval.mjs', 'utf8').includes('eval-manifest.json'));
  assert.ok(doc.includes('successful `unit-accepted` CI record'));
  const metrics = readFileSync('chain/program-model.mjs', 'utf8');
  assert.match(metrics, /e\.event === 'unit-accepted'.*e\.ci === 'success'\)\) firstPass\+\+/);
  assert.ok(doc.includes('source-manifest.json'));
  assert.ok(doc.includes('outside every repository'));
  assert.ok(doc.includes('five-percentage-point delivery increments'));
  const decision = doc.split('\n## Decision\n')[1].split('\n## ')[0];
  assert.ok(decision.includes('**Operator sign-off (2026-10-28): closed inconclusive.**'));
  assert.ok(decision.includes('**inconclusive, no adoption claim**') && decision.includes('delivery arms were never enrolled'));
  assert.ok(decision.includes('[design-map-test-validity.md](design-map-test-validity.md)') && existsSync('docs/research/design-map-test-validity.md'));
  assert.ok(readFileSync('docs/research/design-map-test-validity.md', 'utf8').includes('the task can close as inconclusive'));
  assert.doesNotMatch(decision, /stays open/);
});

test('LOAD documents the history-recording status and abandoned-lock recovery beside the CLI output', async t => {
  const doc = readFileSync('docs/OPS-MENU.md', 'utf8').split('## LOAD: machine load')[1].split('\n## ')[0];
  const dir = mkdtempSync(join(tmpdir(), 'load-doc-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'load-history.jsonl'), reading = { at: 1, memory: { level: 1, name: 'normal', total_bytes: 8, available_bytes: 6 },
    cpu_idle_pct: 50, cpu_cores: 8, gpu: { value: null, reason: 'none' }, processes: { count: 1, limit: 100 } };
  const check = async () => {
    let out = '', err = '';
    const code = await loadMain(['check', '--json'], { state: () => ({ programs: [], units: [], errors: [] }), read: async () => reading,
      now: () => 1, processLoads: () => [], maintenance: () => null, fseventsd: () => null, record: s => appendSample(s, { file }),
      out: s => { out += s; }, err: s => { err += s; } });
    return { code, history: JSON.parse(out).history, err };
  };
  const prose = doc.replace(/\s+/g, ' ');
  mkdirSync(`${file}.lock`);
  const busy = await check();
  assert.equal(busy.code, 0);
  assert.equal(busy.history.status, 'failed'); assert.ok(doc.includes('| `{"status": "failed", "error": "<reason>"}` |'));
  assert.ok(prose.includes(busy.history.error.replace(dir, '<cache>')), 'the documented diagnostic is the one the CLI reports');
  assert.equal(busy.err, `load history: ${busy.history.error}\n`); assert.ok(doc.includes('`load history: <reason>`'));
  rmSync(`${file}.lock`, { recursive: true });
  const ok = await check();
  assert.ok(doc.includes(`| \`${JSON.stringify(ok.history).replace(':', ': ')}\` |`), 'the documented success status is the CLI\'s');
  const lock = `${historyFile('~')}.lock`;
  for (const claim of [`ls -ld ${lock}`, 'pgrep -fl \'ops/load.mjs\'', `rmdir ${lock}`, "Removing it is the operator's decision",
    'unless the operator authorises', 'reads `history.status`', '128 + n']) assert.ok(doc.includes(claim), claim);
  assert.match(doc, /an empty or old directory alone is\s+not proof that no writer is live/);
  assert.match(doc, /Orbit never removes it/);
});

test('voice guide example uses the shipped listening adapter and missing-worker setup state', async () => {
  const doc = readFileSync('docs/ARISTOTLE-VOICE.md', 'utf8');
  const { listeningText } = await import('../ops/aristotle_listening.mjs');
  const { SpeechClient } = await import('../ops/aristotle_speech.mjs');
  assert.ok(doc.includes('`1. **Local** (recommended)`'));
  assert.equal(listeningText('1. **Local** (recommended)'), 'Option 1: Local (recommended)');
  const client = new SpeechClient();
  try { await assert.rejects(client.speak('Hello.'), /setup.*ARISTOTLE-VOICE/); }
  finally { await client.close(); }
  assert.match(doc, /speech\.pronunciationFile/);
  assert.match(doc, /green fixture tests and CI cannot replace/);
});

test('Aristotle session guide pairs fresh digest and bounded tool claims with exports', async () => {
  const doc = readFileSync('docs/ARISTOTLE-SESSION.md', 'utf8');
  const { buildDigest, TOOLS, audioPlayerProfile } = await import('../ops/aristotle_session.mjs');
  const digest = buildDigest({ parent: {provider:'codex',session:'parent',brake:'brake'}, brake:{text:'Choose',options:['A','B']}, task:{title:'Fixture',decisions:[]}, baseSha:'a'.repeat(40), diffStat:'No changes' });
  assert.ok(digest.bytes <= 65536);
  assert.deepEqual(TOOLS.map(t => t.name), ['read','query','propose']);
  assert.match(audioPlayerProfile('/private/cache'), /com\.apple\.audio\.audiohald/);
  for (const claim of ['64 KiB', 'memory inbox-add', 'manual transfer', 'review-required', 'SIGABRT', 'ARISTOTLE-SESSION.md']) {
    assert.ok((doc + readFileSync('docs/README.md','utf8')).includes(claim), claim);
  }
});

test('Codex project refresh documentation pairs provider, budget, quota and resume claims with implementation', async () => {
  const doc=readFileSync('docs/DESIGN-MAP.md','utf8'),providers=readFileSync('docs/PROVIDERS.md','utf8');
  const refresh=readFileSync('ops/design_map_refresh.mjs','utf8'),distill=readFileSync('ops/design_map_distill.mjs','utf8');
  const { executionPolicy, CODEX_REFRESH_LIMITS, CODEX_QUOTA_MAX_AGE_MS }=await import('../ops/design_map_execution.mjs');
  assert.equal(executionPolicy().provider,'claude');assert.equal(executionPolicy().model,'haiku');
  assert.match(doc,/`--provider claude` is the default/);assert.match(doc,/`--provider codex` explicitly selects isolated `codex exec`/);
  for(const [flag,key] of [['--max-turns','maxTurns'],['--timeout-ms','timeout'],['--budget-ms','budgetMs']]) {
    assert.ok(refresh.includes(`'${flag}': 'value'`));assert.match(doc,new RegExp('`'+flag+'` \\| '+CODEX_REFRESH_LIMITS[key]+' \\|'));
  }
  assert.equal(CODEX_QUOTA_MAX_AGE_MS,900000);assert.match(doc,/no older than 15 minutes/);
  assert.match(doc,/`cost_usd: null`/);assert.match(doc,/`--cap-usd` and `--merge-cap` are refused for Codex/);
  assert.match(refresh,/does not report dollars/);assert.match(doc,/same provider and model/);assert.match(distill,/d\.provider\?\?'claude'/);assert.match(distill,/d\.model===options\.model/);
  assert.ok(refresh.indexOf('embedIncrementally(published')<refresh.indexOf('promoteGeneration(mapDir, work, published)'));
  assert.match(doc,/not one filesystem-atomic transaction/);assert.match(refresh,/publication\.json/);
  for(const word of ['--output-schema','--ignore-user-config','--ignore-rules','project_doc_max_bytes=0','approval_policy="never"']) {
    assert.ok(distill.includes(word),word);assert.ok(providers.includes(word),word);
  }
  assert.match(distill,/processGroup:true/);assert.match(providers,/process-group timeout/);assert.match(providers,/does not use `--ephemeral`/);
});

test('PROVIDERS: the Mirror native adapter section names only what lib/mirror-adapter.mjs does, checked against the pinned release, with the wired consumers named and the rest marked proposed', async () => {
  const doc = readFileSync('docs/PROVIDERS.md', 'utf8');
  const section = doc.split('\n## Mirror native adapter\n')[1]?.split('\n## ')[0];
  assert.ok(section, 'PROVIDERS has a Mirror native adapter section');
  const { CAPABILITIES, HOSTED_PROVIDERS, MIRROR_CHECKED } = await import('../lib/mirror-adapter.mjs');
  // The pinned release, its date and the sources the task named, as the module records them.
  assert.ok(section.includes(`\`mirror ${MIRROR_CHECKED.version}\``) && section.includes(MIRROR_CHECKED.date), 'version and date');
  assert.ok(section.includes(MIRROR_CHECKED.pin) && section.includes(MIRROR_CHECKED.keep), 'how the release is kept');
  for (const url of MIRROR_CHECKED.sources) assert.ok(section.includes(url), url);
  // Both hosted routes, their keys and endpoints; only actual environment overrides are documented.
  for (const [, p] of Object.entries(HOSTED_PROVIDERS)) for (const word of [`--api ${p.api}`, p.key_env, p.endpoint, ...(p.base_url_env ? [p.base_url_env] : [])]) assert.ok(section.includes(word), word);
  assert.match(section, /default to `--api reflection --model Beam-1.0-501B-A23B`/);
  assert.match(section, /unqualified for tool-using Mirror turns/);
  assert.match(section, /Reflection has no base-URL environment override/);
  // Each command line the section attributes to the module: the flags exist there, the longest within 20 lines of the cited line.
  const rows = section.split('\n').filter(l => l.startsWith('| `lib/mirror-adapter.mjs:')).map(l => l.slice(1, -1).split(' | ').map(c => c.trim()));
  assert.equal(rows.length, 2, 'an unattended launch row and an interactive resume row');
  const source = readFileSync('lib/mirror-adapter.mjs', 'utf8').split('\n');
  for (const [site, flow, flags, checked] of rows) {
    const n = Number(site.match(/:(\d+)`$/)[1]);
    const named = [...flags.matchAll(/`([^`]+)`/g)].map(m => m[1]);
    for (const flag of named) assert.ok(source.join('\n').includes(flag), `${site}: ${flag} is in the module`);
    const anchor = named.reduce((a, b) => (b.length > a.length ? b : a));
    assert.ok(source.slice(Math.max(0, n - 21), n + 20).join('\n').includes(anchor), `${site}: ${anchor} within 20 lines of line ${n}; move the line number`);
    assert.match(checked, /mirror \d+\.\d+\.\d+/, `${site}: checked against a Mirror version`);
    // The unattended launch names each consumer that drives it (EN-MVOJ0ANQA7FO, EN-MVOJ0ATHSDVY), no unwired one.
    if (flow.includes('Unattended')) for (const consumer of ['ops/mirror_dispatch.mjs', 'ops/dispatch_headless.mjs', 'chain/mirror-agent.mjs']) assert.ok(flow.includes(consumer), `the unattended launch names ${consumer}`);
  }
  // The capability table is the module's CAPABILITIES, value for value; nothing unverified reads as supported.
  const shown = Object.fromEntries(section.split('\n').filter(l => /^\| `[a-z_]+` \| /.test(l)).map(l => l.slice(1, -1).split(' | ').map(c => c.trim())).map(([key, value]) => [key.slice(1, -1), value]));
  const words = { true: 'yes', false: 'no' };
  for (const [key, c] of Object.entries(CAPABILITIES)) assert.equal(shown[key], words[String(c.supported)] ?? c.supported, `capability ${key}`);
  for (const key of Object.keys(shown)) assert.ok(Object.hasOwn(CAPABILITIES, key), `${key}: a documented capability the module does not export`);
  // The three worker consumers are wired (EN-MVOJ0ANQA7FO, EN-MVOJ0ATHSDVY) and named in the launch table with the
  // registry row; the unqualified seats stay proposed.
  for (const task of ['EN-MVOJ0ANQA7FO', 'EN-MVOJ0ATHSDVY']) assert.ok(section.includes(task), task);
  assert.ok((section.match(/\*\*proposed\*\*/g) ?? []).length >= 2, 'the read-only, supervisor, resume, study, acp and structured-output seats are marked proposed');
  assert.doesNotMatch(section, /headless[^.]*\*\*proposed\*\*|BATCH workers[^.]*\*\*proposed\*\*|registry row[^.]*\*\*proposed\*\*/, 'the wired consumers are no longer proposed');
  const launches = doc.split('## Launch sites\n')[1].split('\n## ')[0].split('\n').filter(l => l.includes('| Mirror |'));
  assert.equal(launches.length, 5, 'the dispatch exec turn, the interactive view, yolo\'s approval flag, the BATCH unit and the headless dispatch are launch sites');
  const consumers = ['ops/mirror_dispatch.mjs', 'plugin/lib/autonomy.mjs', 'chain/mirror-agent.mjs', 'ops/dispatch_headless.mjs'];
  assert.ok(launches.every(l => consumers.some(c => l.includes(c))), 'each Mirror launch site names its consumer');
  for (const c of ['chain/mirror-agent.mjs', 'ops/dispatch_headless.mjs']) assert.ok(launches.some(l => l.startsWith(`| \`${c}:`)), `${c} is a launch site`);
  for (const word of ['ops/mirror_dispatch.mjs', 'ops/dispatch_headless.mjs', 'chain/mirror-agent.mjs', 'chain/harnesses.mjs', '`mirror` row', 'metered-dollars', 'ORBIT_MIRROR_RECORD', 'orbit:session=mirror:', 'trusted_directories', 'agent-exited']) assert.ok(section.includes(word), word);
  assert.ok(doc.includes('[tests/mirror-workers.test.mjs](../tests/mirror-workers.test.mjs)'), 'the workers test is paired');
  assert.ok(section.includes('never task success') && section.includes('real-model qualification'), 'the limits of the evidence are stated');
  assert.ok(doc.includes('[tests/mirror-adapter.test.mjs](../tests/mirror-adapter.test.mjs)'), 'the fixture test is paired');
  assert.ok(doc.includes('[tests/mirror-dispatch.test.mjs](../tests/mirror-dispatch.test.mjs)'), 'the dispatch test is paired');
});

test('Ops documents retired programs, retained inspection and DRAIN with a project grant', () => {
  const doc = readFileSync('docs/OPS-MENU.md', 'utf8');
  const section = doc.split('## PROGRAMS: status and run history\n')[1]?.split('\n## ')[0];
  assert.ok(section);
  for (const text of ['Programs are retired', '**DRAIN**', 'orbit drain <EN-id>', 'its own `drain.grant`',
    '**Program status**', '**Run history**', 'live batch tiles', '`orbit chain program`', 'BATCH keep working'])
    assert.ok(section.includes(text), text);
  assert.doesNotMatch(section, /New program/);
  const row = doc.split('\n').find(line => line.startsWith('| Inspect programs and batch runs |'));
  assert.match(row, /Programs are retired.*DRAIN.*orbit drain.*drain\.grant/);
});

test('orbit-ci-reduction research pairs its replay totals and gate claims with the JSON record and the workflows', () => {
  const doc = readFileSync('docs/research/orbit-ci-reduction.md', 'utf8');
  assert.match(readFileSync('docs/README.md', 'utf8'), /\(research\/orbit-ci-reduction\.md\)/);
  for (const heading of ['Measured baseline', 'Options', 'Comparison', 'Risks to the product', 'Recommendation', 'Claim checks']) {
    assert.match(doc, new RegExp(`^## ${heading}$`, 'm'), heading);
  }
  const record = JSON.parse(readFileSync('docs/research/orbit-ci-reduction.json', 'utf8'));
  assert.ok(Array.isArray(record.replay) && record.replay.length > 0);
  // Every replayed run carries a verdict and an answer for each candidate reduced check.
  for (const row of record.replay) {
    assert.ok(['flake', 'interaction', 'real', 'environment', 'cancelled'].includes(row.verdict), `${row.run} ${row.verdict}`);
    for (const key of ['required_check_reduced', 'change_lanes', 'test_selection_map', 'test_selection_recorded', 'macos_placement']) {
      assert.equal(typeof row.candidates[key], 'string', `${row.run} ${key}`);
    }
  }
  // The report's totals are the record's, so the two cannot drift apart.
  const s = record.summary;
  assert.equal(s.window.red_runs, record.replay.length);
  const totals = `Replay totals: ${s.window.red_runs} red runs; ${s.verdicts.flake} flake; ${s.verdicts.interaction} interaction; `
    + `${s.verdicts.real} real; ${s.verdicts.environment} environment; ${s.verdicts.cancelled} cancelled; `
    + `${s.failing_file_in_merge_diff} with the failing test in the merge's own diff.`;
  assert.ok(doc.includes(totals), totals);
  const r = s.real_or_interaction;
  const misses = `Real or interaction: ${r.runs} runs; the pre-screen with today's map caught ${r.caught_by_prescreen_on_pull_request_map_today} `
    + `and missed ${r.missed_by_prescreen_map_today}; recorded coverage caught ${r.caught_by_recorded_coverage}; `
    + `${r.in_prescreen_floor} failed only in the floor; ${r.macos_only} failed on macOS alone.`;
  assert.ok(doc.includes(misses), misses);
  // Gate facts the options rest on.
  assert.equal(PRESCREEN_FLOOR.length, 10);
  assert.match(doc, /ten-file floor/);
  assert.equal(PRESCREEN_BUDGET_MS, 1_200_000);
  assert.match(doc, /20-minute budget/);
  const darwin = Object.keys(JSON.parse(readFileSync('tests/fixtures/darwin-tests.json', 'utf8')));
  assert.match(doc, new RegExp(`Darwin subset \\(${darwin.length} files`));
  const workflow = readFileSync('.github/workflows/test.yml', 'utf8');
  assert.equal((workflow.match(/^\s+- cron: /gm) ?? []).length, 2);
  assert.match(doc, /full macOS suite twice a day/);
  assert.match(workflow, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/);
  assert.match(doc, /push to `main` is never cancelled by a later push/);
  const version = readFileSync('.github/workflows/version.yml', 'utf8');
  assert.match(version, /workflow_run\.event == 'schedule' \|\| github\.event\.workflow_run\.event == 'workflow_dispatch'/);
  assert.match(doc, /tags a version only after a scheduled or\s+requested full run/);
  assert.equal(JSON.parse(readFileSync('.orbit/config.json', 'utf8')).landing.authority, 'agents');
  assert.match(doc, /`landing\.authority: agents`/);
  // The record names repositories by run and commit only: no owner, product or home folder (tests/scan.test.mjs holds the rule).
  assert.ok(record.replay.every(r => !('repository' in r) && !('owner' in r)));
});

test('ci-push-retest research pairs its class totals and proof claims with the JSON record and the workflow', () => {
  const doc = readFileSync('docs/research/ci-push-retest.md', 'utf8');
  assert.match(readFileSync('docs/README.md', 'utf8'), /\(research\/ci-push-retest\.md\)/);
  for (const heading of ['Findings', 'Commands', 'Recommendation', 'Claim checks']) assert.match(doc, new RegExp(`^## ${heading}$`, 'm'), heading);
  const record = JSON.parse(readFileSync('docs/research/ci-push-retest.json', 'utf8'));
  // Every run has its tree and a class, and the class table is the record's, so the two cannot drift apart.
  assert.ok(record.runs.length > 0 && record.runs.every(r => /^[0-9a-f]{40}$/.test(r.tree) && [1, 2, 3, 4, 5].includes(r.class) && Number.isFinite(r.linux_minutes)));
  const total = record.runs.reduce((s, r) => s + r.linux_minutes, 0), n = s => s.toLocaleString('en-US');
  assert.equal(total, record.linux_minutes);
  assert.ok(doc.includes(`| All push runs | ${record.runs.length} | 100% | ${n(total)} | 100% |`));
  for (const c of [1, 2, 3, 4, 5]) {
    const rs = record.runs.filter(r => r.class === c), m = rs.reduce((s, r) => s + r.linux_minutes, 0);
    const pct = x => `${(100 * x).toFixed(1)}%`;
    assert.match(doc, new RegExp(`^\\| ${c}\\. [^|]+ \\| ${rs.length} \\| ${pct(rs.length / record.runs.length).replace('.', '\\.')} \\| ${n(m)} \\| ${pct(m / total).replace('.', '\\.')} \\|$`, 'm'), `class ${c}`);
  }
  const share = record.runs.filter(r => r.class === 3 || r.class === 4).reduce((s, r) => s + r.linux_minutes, 0) / total;
  assert.equal(/\*\*A second step is warranted\.\*\*/.test(doc), share > 0.25, 'the recommendation follows the quarter threshold');
  // The decision task the recommendation names in bold was minted beside it.
  const minted = doc.split(/^## Recommendation$/m)[1].match(/\*\*([A-Z]{1,2}-[A-Z0-9]{12})\*\*/);
  assert.equal(Boolean(minted), share > 0.25, 'a task is named exactly when the step is warranted');
  if (minted) assert.ok(existsSync(`backlog/${minted[1].toLowerCase()}.md`), minted[1]);
  // Code claims: the tree path asked for test-macos in the measured week (until 2026-11-26, BF-MWTVSZRV9P0Q, and since
  // then only where the tip places macOS), push runs place no macOS, scope logs its path, PRs record tested_tree.
  assert.ok(REQUIRED_JOBS.includes('test-macos') && doc.includes('`test-macos: missing execution`'));
  assert.match(doc, /Since\n  2026-11-26 \(BF-MWTVSZRV9P0Q\) it asks for `test-macos` only where/);
  assert.ok(readFileSync('chain/base-verdict.mjs', 'utf8').includes('treeMacosRequired(f) ? REQUIRED_JOBS : MAIN_UBUNTU_JOBS'));
  assert.equal(record.runs.filter(r => r.class === 3).every(r => r.proof_reason === 'test-macos: missing execution'), true);
  const workflow = readFileSync('.github/workflows/test.yml', 'utf8');
  assert.match(workflow, /MACOS_ON_LANDING: 'false'/);
  assert.ok(workflow.includes('echo "backlog-only: $only; proven: $proven via $via; ci.reuse: $reuse"'));
  assert.ok(workflow.includes("tested_tree: git('rev-parse', 'HEAD^{tree}')"));
  const testJob = workflow.slice(workflow.indexOf('\n  test:\n'), workflow.indexOf('\n  test-macos-subset:'));
  assert.doesNotMatch(testJob.match(/^ {4}if: .*$/m)[0], /schedule|workflow_dispatch/);
  assert.match(doc, /one week only/);
});

test('ci-push-skip decision pairs its platform and matrix claims with current code', () => {
  const doc = readFileSync('docs/research/ci-push-skip-decision.md', 'utf8');
  const code = readFileSync('chain/base-verdict.mjs', 'utf8');
  const workflow = readFileSync('.github/workflows/test.yml', 'utf8');
  assert.match(readFileSync('docs/README.md', 'utf8'), /\(research\/ci-push-skip-decision\.md\)/);
  for (const heading of ['Evidence', 'Options', 'Decision', 'Current code and reproduction']) {
    assert.match(doc, new RegExp(`^## ${heading}$`, 'm'), heading);
  }
  // The tree branch's macOS refusal is dated history (until 2026-11-26); BF-MWTVSZRV9P0Q made it follow the placement.
  assert.match(doc, /Until 2026-11-26, `REQUIRED_JOBS` included the three Ubuntu shards and `test-macos`/);
  assert.deepEqual(REQUIRED_JOBS, ['test (ubuntu-latest, 1)', 'test (ubuntu-latest, 2)', 'test (ubuntu-latest, 3)', 'test-macos']);
  assert.ok(doc.includes('`settledExecutions(r, f, REQUIRED_JOBS)`') && doc.includes('`test-macos: missing execution`'));
  assert.doesNotMatch(code, /settledExecutions\(r, f, REQUIRED_JOBS\)/);
  assert.ok(doc.includes('`treeMacosRequired(f)`'));
  assert.match(code, /const executions = settledExecutions\(r, f, treeMacosRequired\(f\) \? REQUIRED_JOBS : MAIN_UBUNTU_JOBS\)/);
  assert.match(code, /const treeMacosRequired = f => macosRequired\(f\) \|\| f\?\.macos\?\.onPr !== false/);
  assert.match(doc, /a missing, unreadable or malformed flag\n  keeps `test-macos` required/);
  assert.ok(doc.includes('`macosRequired(f)`') && doc.includes('`MAIN_MACOS_JOBS`'));
  assert.match(code, /const macosRequired = f => f\?\.macos\?\.onLanding !== false/);
  assert.match(code, /const macos = macosRequired\(f\)/);
  assert.match(code, /exactProof\(c, f.target\?\.sha, macos\)/);
  assert.match(code, /macos \? \[\.\.\.MAIN_UBUNTU_JOBS, MAIN_MACOS_JOBS\.find/);
  assert.match(doc, /`MACOS_ON_PR` and `MACOS_ON_LANDING` are both `'false'`/);
  for (const flag of ['MACOS_ON_PR', 'MACOS_ON_LANDING']) assert.match(workflow, new RegExp(`${flag}: 'false'`));
  assert.match(workflow, /test-macos-subset:\n[^]*?\n    if: false &&/);
  assert.match(doc, /`test` job's condition admits `push`, `merge_group`, and a `pull_request`/);
  const condition = workflow.split('\n  test:\n')[1].match(/^    if: (.*)$/m)[1];
  assert.equal(condition, "(github.event_name == 'push' || github.event_name == 'merge_group' || (github.event_name == 'pull_request' && needs.scope.outputs.fall_open != 'false')) && needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.proven != 'true'");
  assert.match(doc, /It excludes `schedule` and `workflow_dispatch`; `test-macos-full`/);
  assert.doesNotMatch(condition, /schedule|workflow_dispatch/);
  assert.match(workflow.split('\n  test-macos-full:\n')[1].match(/^    if: (.*)$/m)[1], /schedule.*workflow_dispatch/);
  assert.match(doc, /newest-main red precedence and waits while that run's matrix is executing before considering proof/);
  const judge = code.slice(code.indexOf('export function judge('), code.indexOf('export function runsFrom('));
  const proofAt = judge.indexOf('const p = judgeProof(c.proof)');
  assert.ok(proofAt >= 0);
  for (const check of ['RED.has(r.conclusion)', "r.status !== 'completed' && r.executing) return pending()"]) {
    assert.ok(judge.indexOf(check) >= 0 && judge.indexOf(check) < proofAt, check);
  }
  const task = doc.match(/\*\*(BF-[A-Z0-9]{12})\*\*/)[1];
  assert.ok(existsSync(`backlog/${task.toLowerCase()}.md`));
  assert.match(doc, /Implementation is \*\*implemented\*\* \(2026-11-26\), in \[BF-MWTVSZRV9P0Q\]/);
  assert.match(doc, /keep class 4's full three-shard push matrix/);
  assert.match(doc, /backstop stays on Linux for every unproven main push/);
  assert.match(doc, /no merge groups ran/);
  assert.match(doc, /macOS only/);
});

test('ci-push-skip decision replays saved minutes and red-file coverage from its evidence', () => {
  const doc = readFileSync('docs/research/ci-push-skip-decision.md', 'utf8');
  const data = JSON.parse(readFileSync('docs/research/ci-push-skip-decision.json', 'utf8'));
  const original = JSON.parse(readFileSync('docs/research/ci-push-retest.json', 'utf8'));
  const timing = JSON.parse(readFileSync('tests/fixtures/ci-timings.json', 'utf8'));
  assert.deepEqual(data.timing_source, timing.source);
  assert.deepEqual(data.runs.map(r => r.push_run), original.runs.filter(r => [3, 4].includes(r.class)).map(r => r.id));
  const sum = (rs, key) => rs.reduce((s, r) => s + r[key], 0);
  const classes = c => data.runs.filter(r => r.class === c);
  for (const row of data.runs) {
    const source = original.runs.find(r => r.id === row.push_run);
    assert.equal(row.sha, source.sha);
    assert.equal(row.class, source.class);
    assert.equal(row.conclusion, source.conclusion);
    assert.equal(row.linux_minutes, source.linux_minutes);
    assert.equal(row.matrix_minutes, row.matrix_jobs.reduce((s, j) => s + Math.ceil((Date.parse(j.completed_at) - Date.parse(j.started_at)) / 60000), 0));
    if (row.class !== 4) continue;
    const pr = source.green_pr_runs_on_tree.find(r => r.id === row.pr_run);
    assert.ok(pr);
    assert.equal(row.selected_files.length, pr.prescreen_files);
    const knownSelected = row.selected_files.reduce((s, f) => s + (timing.duration_ms[f] ?? 0) / 60000, 0);
    assert.ok(Math.abs(knownSelected - row.selected_snapshot_minutes) < 0.000001);
    for (const file of row.missing_timing_files) assert.equal(timing.duration_ms[file], undefined);
    for (const fail of row.failed_files) {
      assert.equal(fail.snapshot_minutes, timing.duration_ms[fail.file] / 60000);
      assert.equal(row.selected_files.includes(fail.file), false, `${row.push_run}: failing file omitted on PR`);
    }
    assert.deepEqual(row.complement_missed, []);
    const sampled = file => row.selected_files.includes(file) || BigInt(`0x${createHash('sha256').update(file).digest('hex')}`) % 4n === 0n;
    assert.deepEqual(row.sample_missed, row.failed_files.filter(f => !sampled(f.file)).map(f => f.file));
  }
  assert.ok(doc.includes(`**${sum(classes(3), 'matrix_minutes')} of class 3's 954 billed minutes**`));
  assert.ok(doc.includes(`**${sum(classes(4), 'matrix_minutes').toLocaleString('en-US')} of class 4's 4,104**`));
  const red = classes(4).filter(r => r.failed_files.length);
  assert.ok(classes(3).every(r => r.conclusion === 'success'));
  assert.equal(red.length, 4);
  for (const row of red) assert.ok(doc.includes(String(row.push_run)));
  assert.equal(red.filter(r => r.sample_missed.length === r.failed_files.length).length, 1);
  assert.match(doc, /1 of 4: 44248058471/);
  assert.ok(doc.includes(sum(classes(4), 'selected_snapshot_minutes').toFixed(1)));
  assert.ok(doc.includes(sum(classes(4), 'sample_saved_snapshot_minutes').toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })));
  const projection = key => Math.round(classes(4).reduce((s, r) => s + r.matrix_minutes * r[key] / r.suite_snapshot_minutes, 0));
  assert.ok(doc.includes(`about ${projection('selected_snapshot_minutes')}`));
  assert.ok(doc.includes(projection('sample_saved_snapshot_minutes').toLocaleString('en-US')));
  assert.equal(new Set(classes(4).flatMap(r => r.missing_timing_files)).size, 32);
  for (const item of data.unavailable) assert.ok(doc.includes(String(item.job)));
  assert.match(doc, /unmeasured/);
});


test('briefs-report documents local trace columns, portable citations and BATCH CI medians', () => {
  const doc = readFileSync('docs/BATCH.md', 'utf8');
  const section = doc.slice(doc.indexOf('`orbit chain briefs-report --since'));
  for (const text of ['--units', 'run_dir', 'handover', 'agent_log', 'absolute', 'per machine',
    'never written into a committed file', 'run id and unit', 'unit-end', 'non-cancelled workflow run', '2026-11-04', 'docs/CONFIG.md']) assert.ok(section.includes(text), text);
});

test('Capped TypeScript language server research agrees with its probe results and the shipped default', () => {
  const doc = readFileSync('docs/research/capped-typescript-lsp.md', 'utf8');
  assert.match(readFileSync('docs/README.md', 'utf8'), /\(research\/capped-typescript-lsp\.md\)/);
  assert.equal(JSON.parse(readFileSync('claude/settings.json', 'utf8')).enabledPlugins['typescript-lsp@claude-plugins-official'], false,
    'the note says the official plugin stays off at user scope');
  assert.ok(doc.includes('off stays the default') || doc.includes('Off stays the default'));
  const dir = 'docs/research/capped-typescript-lsp';
  assert.ok(existsSync(`${dir}/lsp-probe.mjs`) && doc.includes('(capped-typescript-lsp/lsp-probe.mjs)'));
  const result = (name) => JSON.parse(readFileSync(`${dir}/result-${name}.json`, 'utf8'));
  const mb = (n) => n.toLocaleString('en-US');
  for (const [name, row] of [['unset', '`maxTsServerMemory` unset'], ['3072', '`maxTsServerMemory` 3072'], ['2048', '`maxTsServerMemory` 2048'], ['1536', '`maxTsServerMemory` 1536']]) {
    const r = result(`ts6-${name}`);
    const line = doc.split('\n').find(l => l.startsWith(`| TS 6.0.3, ${row} |`));
    assert.ok(line, row);
    assert.ok(line.includes(`| ${mb(r.peakTreeMb)} MB at ${r.peakAtSeconds} s |`), `${row}: peak ${r.peakTreeMb}`);
    const tsservers = r.processes.filter(p => p.role.startsWith('tsserver'));
    assert.equal(tsservers.length, 2);
    for (const p of tsservers) assert.equal(p.maxOldSpace, name === 'unset' ? null : name, `${row}: ${p.role} heap flag`);
    const semantic = tsservers.find(p => p.role === 'tsserver (semantic)');
    assert.ok(line.includes(`| ${mb(semantic.rssMb)} MB`), `${row}: semantic ${semantic.rssMb}`);
    if (name === '1536') {
      assert.equal(r.references.error.message, 'server exited');
      assert.ok(r.events.some(e => e.kind === 'stderr' && /signal: SIGABRT/.test(e.detail)));
      assert.ok(r.events.some(e => e.kind === 'server-exit' && e.detail.code === 1));
    } else {
      assert.equal(r.references.count, 700);
    }
    assert.deepEqual(r.survivors, []);
  }
  const native = result('ts7-native');
  assert.equal(native.initialize.serverInfo.name, 'typescript-go');
  assert.equal(native.initialize.serverInfo.version, '7.0.2');
  assert.equal(native.references.count, 700);
  assert.ok(doc.includes(`| ${mb(native.peakTreeMb)} MB at ${native.peakAtSeconds} s |`));
  assert.ok(doc.includes(`700 in ${native.references.ms} ms`));
  for (const heading of ['## Extension conflict', '## Per-project opt-in', '## Decision rule', '## Measurements', '## Verdict'])
    assert.ok(doc.split('\n').includes(heading), heading);
  assert.ok(doc.indexOf('\n## Decision rule') < doc.indexOf('\n## Measurements'), 'the rule is stated before the readings');
  assert.match(doc, /\*\*Reject\*\* the memory-capped typescript-language-server/);
  assert.ok(existsSync('backlog/t-mwljzgudcmsb.md'), 'the follow-up the verdict names exists');
});


test('DeepSeek dispatch documentation names the pinned profiles, retained checks and accounting views', () => {
  for (const file of ['docs/OPS-MENU.md', 'docs/ROUTER.md']) {
    const doc = readFileSync(file, 'utf8');
    assert.match(doc, /DeepSeek \(via Codex\), headless/);
    assert.match(doc, /--headless --provider codex --profile pro-high/);
    assert.match(doc, /--profile flash-low/);
    assert.match(doc, /bypasses Router selection/);
    assert.match(doc, /paid-ledger checks/);
    assert.match(doc, /profile-pinned/);
    assert.match(doc, /TOKENS shows DeepSeek account credit and the Router paid budget/);
  }
  assert.match(operatorHelp('dispatch'), /--profile flash-low\|pro-high/);
});


test('adapter hook guidance matches load help, wait parsing and expiry status', () => {
  const doc = readFileSync('docs/ADAPTER.md', 'utf8');
  const passage = doc.split('The slot is opt-in:')[1]?.split('\nThe [validation measurement]')[0];
  assert.ok(passage, 'adapter explains opt-in hook steps');
  for (const claim of ["git hooks or scripts", 'holds gigabytes', 'type-check of the whole project',
    'orbit load run --priority side -- <command>', 'same user on the machine',
    '--wait <minutes>', '30 minutes', 'exits 3', 'load run: wait expired', 'command never ran',
    'Leave targeted checks outside', '12 to 15 minutes', 'detached daemons'])
    assert.ok(passage.includes(claim), claim);
  const help = operatorHelp('load');
  for (const claim of ['--wait <minutes>', '30 minutes', 'Exit 3', 'load run: wait expired',
    'command never ran', 'Targeted test files stay outside the slot', '12 to 15 minutes'])
    assert.ok(help.includes(claim), claim);
  assert.ok(passage.includes('orbit load run --priority side --wait 60 -- npm test'));
  assert.deepEqual(parseLoadRun(['--priority', 'side', '--wait', '60', '--', 'npm', 'test']),
    { priority: 'side', wait: 60, command: ['npm', 'test'] });
  assert.equal(parseLoadRun(['--priority', 'side', '--', 'npm', 'test']).wait, 30);
  const source = readFileSync('ops/load.mjs', 'utf8');
  assert.match(source, /load run: wait expired[^\n]+return 3/);
  assert.match(source, /wait \* 60000/);
});
