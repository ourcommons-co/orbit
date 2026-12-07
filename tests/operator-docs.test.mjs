// Structural contract checks for top-level operator documentation and CLI entrypoints.
// Research notes (docs/research/**) and historical plans (docs/superpowers/**) are intentionally
// generally unpinned from CI prose assertions; explicitly required research evidence contracts are checked below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import { taskPath, TASK_FILE } from '../ops/backlog_cli.mjs';
import { localMarkdownErrors } from './helpers/task-links.mjs';

const ROOT = resolve(import.meta.dirname, '..');

test('PR pipeline plan records the operator decision matching the configured landing authority', () => {
  const plan = readFileSync(join(ROOT, 'docs/plans/pr-pipeline.md'), 'utf8');
  const section = plan.split('## Before anything lands\n')[1]?.split('\n## ')[0];
  assert.ok(section, 'missing landing decision section');
  assert.match(section, /Operator decision \(2026-12-04\): keep `landing\.authority: agents` auto-merge without a GitHub Merge Queue/);
  assert.match(section, /45 -> 5 after #1155/);
  assert.match(section, /6-worker drains land cleanly without pinned-PR stalls/);
  const config = JSON.parse(readFileSync(join(ROOT, '.orbit/config.json'), 'utf8'));
  assert.equal(config.landing.authority, 'agents');
});

/** README plus top-level operator guides in docs/*.md (excluding docs/research/** & docs/superpowers/**). */
function topLevelDocs() {
  const docs = readdirSync(join(ROOT, 'docs'), { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith('.md'))
    .map(e => `docs/${e.name}`)
    .sort();
  return ['README.md', ...docs];
}

test('top-level operator docs have valid local Markdown links and anchors', () => {
  const errors = topLevelDocs().flatMap(file => localMarkdownErrors(file, ROOT));
  assert.deepEqual(errors, []);
});

test('task files have valid local Markdown targets and anchors', () => {
  const files = ['backlog', 'backlog/archive'].flatMap(dir =>
    readdirSync(join(ROOT, dir)).filter(name => TASK_FILE.test(name))
      .map(name => join(dir, name)));
  for (const file of files) assert.ok(taskPath(basename(file, '.md'), ROOT), `cannot find task ${file}`);
  const errors = files.flatMap(file => localMarkdownErrors(file, ROOT));
  assert.deepEqual(errors, []);
});

test('bin/orbit subcommand dispatch targets exist on disk', () => {
  const cli = readFileSync(join(ROOT, 'bin/orbit'), 'utf8');
  const targets = [...cli.matchAll(/\$ORBIT_HOME\/([a-zA-Z0-9_./-]+\.(?:mjs|js|sh|zsh))/g)].map(m => m[1]);
  assert.ok(targets.length >= 10, `expected >= 10 bin/orbit dispatch targets, found ${targets.length}`);
  for (const rel of new Set(targets)) {
    assert.ok(existsSync(join(ROOT, rel)), `bin/orbit dispatches to missing file: ${rel}`);
  }
});

test('docs/README.md indexes every top-level docs/*.md guide', () => {
  const index = readFileSync(join(ROOT, 'docs/README.md'), 'utf8');
  const guides = readdirSync(join(ROOT, 'docs'), { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith('.md') && e.name !== 'README.md')
    .map(e => e.name)
    .sort();
  assert.ok(guides.length >= 5, 'expected top-level guides in docs/');
  for (const name of guides) {
    assert.ok(index.includes(`](${name})`), `docs/README.md missing link to ${name}`);
  }
});

test('core .orbit/config.json top-level sections are documented in top-level guides', () => {
  const config = JSON.parse(readFileSync(join(ROOT, '.orbit/config.json'), 'utf8'));
  const corpus = topLevelDocs().map(f => readFileSync(join(ROOT, f), 'utf8')).join('\n');
  for (const key of Object.keys(config)) {
    if (key === 'orbit' || key === 'name' || key === 'description') continue;
    assert.ok(corpus.includes(`\`${key}\``) || corpus.includes(`"${key}"`) || corpus.includes(`## ${key}`),
      `top-level docs do not document config key: ${key}`);
  }
});

test('core architecture hub and operator docs exist', () => {
  for (const required of ['README.md', 'AGENTS.md', 'docs/README.md', 'docs/AGENT-REFERENCE.md', 'docs/CONFIG.md', 'docs/OPS-MENU.md']) {
    assert.ok(existsSync(join(ROOT, required)), `missing core doc: ${required}`);
  }
});

test('Ops testing guidance matches CI zsh installation and preserves portable source checks', () => {
  const workflow = readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8');
  assert.match(workflow, /apt-get install [^\n]*\bzsh\b/);
  const template = readFileSync(join(ROOT, 'templates/kinds/ops-view.md'), 'utf8').replace(/\s+/g, ' ');
  const guide = readFileSync(join(ROOT, 'docs/OPS-MENU.md'), 'utf8').replace(/\s+/g, ' ');
  for (const text of [template, guide]) {
    assert.doesNotMatch(text, /runner has no zsh/);
    assert.match(text, /Ubuntu shards.*install zsh/);
    assert.match(text, /pre-screen may not run that test file/);
    assert.match(text, /source-level (?:assertions|checks).*beside the real/);
  }
  assert.match(template, /\{ skip: NO_ZSH \}.*machines without zsh/);
});


test('the clean-up paragraph names what runs it automatically and the opt-out', () => {
  const text = readFileSync(join(ROOT, 'docs/OPS-MENU.md'), 'utf8');
  const section = text.split('**What runs the clean-up automatically.**')[1]?.split("Orbit's TypeScript")[0];
  assert.ok(section, 'the automatic clean-up section exists');
  for (const pattern of [/Each launch/, /interactive task, headless dispatch, mint and brainstorm/,
    /after reserving its worktree/, /first gather/, /final report/, /STOP and SIGINT\/SIGTERM/,
    /10 minutes/, /drain ends ignore/, /worktrees\.autoClean: false/, /Manual `c`/, /`wt clean`/,
    /only clean-up runs that end idle sessions/, /BATCH supervisor/, /end of a run/]) assert.match(section, pattern);
  assert.match(readFileSync(join(ROOT, 'docs/DRAIN.md'), 'utf8'), /wt clean --unattended/);
  assert.match(readFileSync(join(ROOT, 'ops/task_brief.mjs'), 'utf8'), /leave its worktree in place/);
});

test('mint guidance preserves draft ownership, retry and publication contracts', () => {
  const read = file => readFileSync(join(ROOT, file), 'utf8').replace(/\s+/g, ' ');
  const docs = read('docs/OPS-MENU.md');
  const skill = read('plugin/skills/orbit-mint/SKILL.md');
  const cli = read('ops/mint_land.mjs');
  const landing = read('lib/backlog-land.mjs');
  for (const text of [docs, skill]) {
    for (const claim of [/orbit mint --from <draft>/, /cite (?:its )?evidence/,
      /operator decision/, /Operator decision/, /headless session cannot ask/,
      /own worktree or a scratch folder/, /never in the (?:command's )?mint worktree/,
      /git -C/, /ops\/agent_holds\.mjs/, /same draft path/,
      /origin\/<base>/, /authorisation\.mint/, /retired.*path is not restored/,
      /WORK → SEEDLING for operator intake/]) assert.match(text, claim);
  }
  assert.match(docs, /research\/lean-mint-path\.md/);
  assert.match(read('docs/MORSE.md'), /# Morse \(retired\)/);
  assert.doesNotMatch(read('bin/orbit'), /\n  morse\)/);
  assert.match(read('AGENTS.md'), /An operator-requested mint through `orbit mint --from <draft>` includes its push and pull request; merge still waits for yolo or the operator\./);
  // Pair the operational claims with the actual command: allocation, retries, publication and yolo gate.
  assert.match(cli, /drafts = sources\.map\(s => realpathSync\(resolve\(cwd, s\)\)\)/);
  assert.match(cli, /mintPaths\(p\.main, drafts, target\.stateDir\)/);
  assert.match(cli, /stampDraft\(texts\[i\], task\.stamps, ids\)/);
  assert.match(cli, /'push', '--set-upstream', 'origin', record.branch/);
  assert.match(cli, /publishPullRequest\(/);
  assert.match(cli, /yolo: autonomy\(p\.main, \{ env \}\)\.yolo/);
  assert.match(landing, /if \(!yolo\)/);
  assert.match(read('ops/backlog_mint_brief.mjs'), /orbit-mint/);
});

// This research task explicitly requires evidence checks: claims must follow the committed observations.
test('native TypeScript research measurements and verdict follow the probe evidence', () => {
  const read = name => readFileSync(join(ROOT, 'docs/research', name), 'utf8');
  const result = name => JSON.parse(read(`native-typescript-lsp/${name}.json`));
  const note = read('native-typescript-lsp.md');
  const environment = result('environment');
  const previous = JSON.parse(read('capped-typescript-lsp/result-ts6-unset.json'));
  const oldNative = JSON.parse(read('capped-typescript-lsp/result-ts7-native.json'));
  const bare = result('result-vscode-bare');
  const installed = result('result-vscode-installed');
  assert.equal(environment.commit, '912bb683695358a54ae0c670461738984cbb5b95');
  assert.equal(environment.probeSha256, createHash('sha256').update(readFileSync(join(ROOT, environment.probe))).digest('hex'));
  assert.ok(environment.dependencyInstall.logTail.some(line => line.includes(`added ${environment.dependencyInstall.addedPackages} packages`)));
  assert.ok(note.includes(environment.commit));
  assert.equal(environment.dependencyInstall.exitCode, 0);
  assert.equal(environment.dependencyInstall.command, 'npm ci --ignore-scripts');
  assert.ok(environment.dependencyInstall.typesDirectories > 0);
  assert.ok(note.includes(`${environment.dependencyInstall.addedPackages.toLocaleString('en-US')} packages`));
  assert.ok(note.indexOf('## Decision rule') < note.indexOf('## Measurements'));
  for (const [label, run] of [
    ['Prior TS 6.0.3 uncapped', previous], ['Prior TS 7.0.2 native, bare', oldNative],
    ['Repeat TS 7.0.2 native, bare', bare], ['Repeat TS 7.0.2 native, installed', installed],
  ]) {
    assert.ok(note.includes(`| ${label} | ${run.peakTreeMb} | ${run.hover.ms} | ${run.references.count} | ${run.references.ms} |`), label);
  }
  for (const run of [bare, installed]) {
    assert.deepEqual(run.initialize.serverInfo, { name: 'typescript-go', version: environment.typescriptVersion });
    assert.equal(run.initialize.pullDiagnostics, true);
    assert.equal(run.firstDiagnostics.pulled, true);
    assert.equal(run.references.count, 700);
    assert.ok(run.hover.text.includes('createDecorator'));
    for (const response of [run.initialize, run.hover, run.references]) {
      assert.equal(response.error, null);
      assert.ok(!response.timedOut);
    }
    assert.ok(run.peakTreeMb < previous.peakTreeMb);
    assert.equal(run.processes.length, 1);
    assert.equal(run.peakTreeMb, Math.round(Math.max(...run.samples.map(s => s.treeKb)) / 1024));
    assert.deepEqual(run.survivors, []);
    assert.equal(run.shutdown.killedAfterExit, 0);
    assert.equal(run.shutdown.timedOut, false);
    // The nonzero exit is after shutdown, not evidence of a query-time crash.
    const exit = run.events.find(e => e.kind === 'server-exit');
    assert.equal(exit.detail.code, 1);
    assert.ok(exit.t >= 30);
  }
  assert.deepEqual(bare.argv.slice(0, -1), installed.argv.slice(0, -1), 'identical probe except output file');
  assert.match(note, /Verdict: park/);
  assert.match(note, /not a fully built VS Code/);
  assert.deepEqual(localMarkdownErrors('docs/research/native-typescript-lsp.md', ROOT), []);
  assert.match(readFileSync(join(ROOT, 'docs/README.md'), 'utf8'), /research\/native-typescript-lsp\.md/);
  const settings = JSON.parse(readFileSync(join(ROOT, 'claude/settings.json'), 'utf8'));
  assert.equal(settings.enabledPlugins['typescript-lsp@claude-plugins-official'], false);
});

test('native TypeScript edit-diagnostic claim distinguishes client delivery from server correctness', () => {
  const read = name => JSON.parse(readFileSync(join(ROOT, 'docs/research/native-typescript-lsp', name), 'utf8'));
  const claude = read('result-claude.json');
  const control = read('result-diagnostics-control.json');
  const note = readFileSync(join(ROOT, 'docs/research/native-typescript-lsp.md'), 'utf8');
  assert.match(note, /## Diagnostics after edits/);
  assert.ok(note.includes(`Claude Code ${claude.claudeVersion} with TypeScript ${claude.typescriptVersion}`));
  assert.match(note, /0 → 1 → 0/);
  assert.match(note, /clearing is therefore \*\*unproven in Claude Code\*\*/);
  const config = claude.plugin.lspServers['typescript-native'];
  assert.equal(config.diagnostics, true);
  const client = claude.wire.filter(m => m.direction === 'client');
  const server = claude.wire.filter(m => m.direction === 'server');
  const initialize = client.find(m => m.method === 'initialize');
  assert.equal(initialize.params.clientInfo.version, claude.claudeVersion);
  assert.equal(initialize.params.capabilities.textDocument.diagnostic, undefined);
  assert.ok(server.find(m => m.id === initialize.id && m.result)?.result.capabilities.diagnosticProvider);
  assert.equal(client.filter(m => m.method === 'textDocument/diagnostic').length, 0);
  const pushes = server.filter(m => m.method === 'textDocument/publishDiagnostics');
  assert.equal(pushes.length, 1);
  assert.ok(pushes[0].params.uri.endsWith('/tsconfig.json'));
  assert.deepEqual(pushes[0].params.diagnostics, []);
  assert.ok(claude.debugDiagnostics.some(line => line.includes('0 pending')));
  assert.ok(!claude.debugDiagnostics.some(line => /[1-9]\d* pending/.test(line)));
  const edits = claude.transcript.filter(m => m.type === 'tool_use' && m.name === 'Edit');
  assert.equal(edits.length, 2);
  assert.ok(edits[0].input.new_string.includes('"native-error"'));
  assert.equal(edits[1].input.new_string, edits[0].input.old_string);
  assert.equal(claude.transcript.filter(m => m.type === 'tool_use' && m.name === 'Bash' && m.input.command === 'sleep 10').length, 2); // clock-allow: checks recorded tool text; this test runs no sleep
  assert.match(claude.agentReport, /No diagnostic messages from the system/);
  assert.equal(control.initialize.serverInfo.version, claude.typescriptVersion);
  assert.deepEqual(control.before.items, []);
  assert.equal(control.afterEdit.items.length, 1);
  assert.equal(control.afterEdit.items[0].code, 2322);
  assert.ok(note.includes(control.afterEdit.items[0].message));
  assert.deepEqual(control.afterRepair.items, []);
});

test('PM issue visibility and the four-layer intake lesson are documented', () => {
  const guide = readFileSync(join(ROOT, 'docs/PM.md'), 'utf8');
  for (const pattern of [/`issues`/, /50 open GitHub issues/, /github-issues/, /Offline/, /Closes #<n>/, /operator confirmation/]) assert.match(guide, pattern);
  const playbook = readFileSync(join(ROOT, 'docs/research/pm-session-playbook.md'), 'utf8');
  assert.match(playbook, /Watch GitHub issues alongside the backlog \| 1, 2, 3, 4/);
});

// BF-MW3DJISP8OAW: a Codex seedling writes any file in its own temporary folder, so the descriptions an operator
// audits the walls by no longer call the ideas folder the one write path or say every non-.md file is refused.
test('seedling descriptions name the temporary folder', async () => {
  const { renderBrief } = await import('../ops/brainstorm_brief.mjs');
  const read = (file) => readFileSync(join(ROOT, file), 'utf8');
  const one = (s) => s.replace(/\s+/g, ' ');
  // the Codex brief: Markdown is what it keeps, its temporary folder takes any file, and the refusal says so
  const codex = renderBrief({ agent: 'codex', topic: 'x', sha: 'abc1234', note: '/ideas/x.md', ops: join(ROOT, 'ops'), main: '/main' });
  assert.match(codex, /this session's own temporary folder, \$TMPDIR, the one place a file need not be Markdown/);
  assert.match(codex, /no file that is not a \.md file outside the temporary folder\./);
  assert.doesNotMatch(codex, /no file that is not a \.md file\./, 'the stale refusal is gone');
  // the SEEDLING pane (ops/ops_menu.zsh) and the Codex preview (_bs_engine_preview, ops/agents.zsh)
  const pane = one(read('ops/ops_menu.zsh').match(/^ {4}__brainstorm__\)\n[\s\S]*?;;$/m)[0].replace(/"\n\s*print "/g, ' '));
  assert.match(pane, /keeps only Markdown: its idea note goes in .*scratch files of any kind in a temporary folder \(Codex: one of its own, removed when it exits\)/);
  assert.doesNotMatch(pane, /writes only Markdown/);
  const preview = read('ops/agents.zsh').match(/^_bs_engine_preview\(\) \{\n[\s\S]*?^\}$/m)[0];
  assert.match(preview, /codex\) print "Its shell writes scratch files of any kind in a temporary folder of its own \(TMPDIR\),/);
  // docs/OPS-MENU.md, SEEDLING: the sandbox paragraph and the Codex shell row
  const menu = one(read('docs/OPS-MENU.md'));
  assert.doesNotMatch(menu, /writes Markdown files in one place, the ideas folder/);
  assert.doesNotMatch(menu, /the ideas folder as the one `write` path/);
  assert.match(menu, /Its shell also writes scratch files of any kind in a temporary folder: Codex's own, made for the session and removed when Codex exits/);
  assert.match(menu, /the session's temporary folder, any file type/);
  // docs/PROVIDERS.md: a named Codex permission profile suppresses yolo in the shell wrapper, as _yolo_own_flag reads it
  const wrapper = read('docs/PROVIDERS.md').split('\n').find((l) => l.includes('The `claude`, `codex` and `agy` shell wrappers'));
  assert.match(wrapper, /`-c default_permissions=…` \(a named profile/);
  assert.match(read('ops/agents.zsh'), /\[\[ \$word =~ '\^\[\[:space:\]\]\*default_permissions\[\[:space:\]\]\*=' \]\] && return 0/);
});

test('seedling docs say what the edit guard refusal covers', () => {
  // BF-MW3DJJAYOZQ9: `|| exit 2` turns a non-zero exit into a refusal, not a timeout or hooks switched off; the docs
  // and the code comment said "any edit when the guard itself fails", which a timeout and disabled hooks were not.
  const one = (file) => readFileSync(join(ROOT, file), 'utf8').replace(/\s+/g, ' ');
  const menu = one('docs/OPS-MENU.md');
  assert.doesNotMatch(menu, /any edit when the guard itself fails/, 'the overstated claim is gone');
  const row = read('docs/OPS-MENU.md').split('\n').find((l) => l.startsWith('| Edits | a seedling writes its note with `Edit` and `Write`')) ?? '';
  assert.match(row, /`\\\|\\\| exit 2`, which turns a non-zero exit \(a guard that crashes or cannot load\) into a refusal; `onFailure: 'block'` refuses a timeout too\. Neither holds when hooks are off/);
  assert.match(row, /pin `disableAllHooks: false`/);
  assert.match(row, /an `Edit\(\.\.\.\)` rule for each of the sandbox's `denyWrite` paths/);
  assert.match(row, /Residual: a note swapped for a link inside one tool call/);
  const code = read('ops/brainstorm.mjs').replace(/\n\s*\/\/\s*/g, ' ');
  assert.match(code, /`\|\| exit 2` refuses when the guard exits non-zero .* onFailure: 'block' also refuses when the guard times out or cannot start\. Neither holds when hooks are off/);
  assert.doesNotMatch(read('lib/ui-design.mjs'), /no edit tools/);
  assert.doesNotMatch(one('docs/UI-DESIGN.md'), /SEEDLING \(brainstorm\) stays read-only/);
  function read(file) { return readFileSync(join(ROOT, file), 'utf8'); }
});

test('PM tandem swarms playbook and orbit-pm skill match the shipped commands, flags and files', () => {
  const read = (file) => readFileSync(join(ROOT, file), 'utf8');
  const pmDoc = read('docs/PM.md');
  const tandem = pmDoc.split('\n## Tandem swarms\n')[1]?.split('\n## ')[0];
  assert.ok(tandem, 'docs/PM.md has a ## Tandem swarms section');

  // Every Orbit implementation file named in ## Tandem swarms exists on disk.
  const referencedFiles = [
    'ops/pm.mjs',
    'ops/socrates.mjs',
    'ops/socrates_panel.mjs',
    'templates/socrates/constructive/practices.md',
    'ops/drain.mjs',
    'lib/socrates-incorporation.mjs',
    'ops/hand_out.mjs',
    'ops/plan_compile.mjs',
    'ops/plan_select.mjs',
    'lib/router/seat.mjs',
    'plugin/lib/drain-seat.mjs',
    'plugin/lib/rule-guard.mjs',
    'ops/land.mjs',
    'ops/land_path.mjs',
    'ops/drain_integration_review.mjs',
  ];
  for (const file of referencedFiles) {
    assert.ok(tandem.includes(file), `## Tandem swarms names ${file}`);
    assert.ok(existsSync(join(ROOT, file)), `named file exists: ${file}`);
  }

  // Pair each stance's documented commands, flags and outcome codes with the code that implements them.
  const drain = read('ops/drain.mjs');
  const incorporation = read('lib/socrates-incorporation.mjs');
  const panel = read('ops/socrates_panel.mjs');
  const pmCli = read('ops/pm.mjs');
  const router = read('ops/router.mjs');
  const integration = read('ops/drain_integration_review.mjs');
  const drainSeat = read('plugin/lib/drain-seat.mjs');
  const snapshot = read('lib/pm-snapshot.mjs');

  for (const claim of [
    /orbit pm critique/,
    /--stances adversarial,constructive/,
    /panel check/,
    /panel tally --dir/,
    /checkSocratesGate/,
    /needsSocratesGate/,
    /on by default for PM-started drains/i,
    /--skip-socrates/,
    /ORBIT_DRAIN_SOCRATES_GATE=1/,
    /orbit drain <EN-id>/,
    /orbit dispatch <id> --headless/,
    /router\.seat\.enabled: true/,
    /orbit router severity <base> <head>/,
    /orbit router seat run <pr>/,
    /orbit router seat run --range <base>\.\.<head>/,
    /--disable-auto/,
    /seat-hold/,
    /seat_rejected/,
    /seat_unavailable/,
    /seat_bypassed/,
    /drain-seat/,
    /integration-review\.json/,
    /integration-review-unavailable/,
    /node ops\/drain_integration_review\.mjs --drain <id>/,
    /https:\/\/arxiv\.org\/abs\/2512\.08296/,
    /https:\/\/arxiv\.org\/abs\/2503\.13657/,
    /https:\/\/arxiv\.org\/html\/2502\.08788v3/,
    /Operator decision \(2026-10-21\)/,
    /Operator decision \(2026-12-05\)/,
  ]) assert.match(tandem, claim);

  assert.match(pmCli, /if \(sub === 'critique'\)/);
  assert.match(panel, /'--stances'/);
  assert.match(panel, /argv\[0\] === 'tally'/);
  assert.match(panel, /argv\[0\] === 'check'/);
  assert.match(drain, /checkSocratesGate/);
  assert.match(drain, /needsSocratesGate/);
  assert.match(drain, /ORBIT_DRAIN_SOCRATES_GATE/);
  assert.match(incorporation, /export function checkSocratesGate/);
  assert.match(incorporation, /export function needsSocratesGate/);
  assert.match(drain, /--disable-auto/);
  assert.match(drain, /seat_rejected/);
  assert.match(drain, /seat_unavailable/);
  assert.match(drain, /seat_bypassed/);
  assert.match(drain, /integration-review/);
  assert.match(drainSeat, /SEAT_HOLD_REASON = 'seat-hold'/);
  assert.match(router, /orbit router severity <base> <head>/);
  assert.match(router, /orbit router seat run <pr>/);
  assert.match(router, /orbit router seat run --range <base>\.\.<head>/);
  assert.match(integration, /export const INTEGRATION_REVIEW_FILE = 'integration-review\.json'/);
  assert.match(integration, /usage: node ops\/drain_integration_review\.mjs --drain <id>/);
  assert.match(snapshot, /kind: 'drain-seat'/);
  assert.match(snapshot, /kind: 'integration-review'/);
  assert.match(snapshot, /kind: 'integration-review-unavailable'/);
});
