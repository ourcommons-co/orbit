import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { makeProject } from './helpers/project.mjs';
import { operatorHelp } from '../lib/operator-help.mjs';
import { spawnExited, exited } from './helpers/child-status.mjs';

test('Router comparison uses the shipped report window and refresh flags', () => {
  const doc = readFileSync('docs/research/router-routed-vs-default.md', 'utf8');
  const cli = readFileSync('ops/router.mjs', 'utf8');
  assert.ok(cli.includes('orbit router report [--since <days>] [--fresh] [--json]'));
  assert.ok(doc.includes('orbit router report --since 7 --fresh --json'));
  assert.ok(doc.includes('orbit router report --since 8 --json'));
  assert.match(cli, /since: values.since === '0' \? null : Number\(values.since \?\? 7\)/);
  assert.match(cli, /fresh: values.fresh/);
});

test('adopter activation runbook names shipped Router commands and operator help interfaces', () => {
  const doc = readFileSync('docs/ROUTER-ADOPTING.md', 'utf8');
  const cli = readFileSync('ops/router.mjs', 'utf8');
  for (const family of ['provider-home', 'requalify', 'activate', 'report']) {
    assert.ok(doc.includes(`orbit router ${family}`), family);
    assert.ok(cli.includes(`family === '${family}'`), family);
  }
  for (const usage of [
    'orbit router activate --policy orbit-best-guess-v1 [--settings <file.json>] [--days <n>] [--check] [--json]',
    'orbit router requalify --settings <file> [--check]',
  ]) assert.ok(cli.includes(usage), usage);
  assert.match(doc, /orbit router activate --check --policy orbit-best-guess-v1/);
  for (const command of ['gate record', 'gate show', 'grant show', 'grant qualification']) {
    assert.ok(doc.includes(`orbit router ${command}`), command);
    if (command === 'grant qualification') assert.ok(operatorHelp('router').includes('orbit router grant qualification|'));
    else assert.ok(operatorHelp('router').includes(`orbit router ${command}`), command);
  }
  assert.ok(doc.includes('orbit config get router.mode'));
  assert.ok(operatorHelp('config').includes('orbit config get <key> [dir]'));
  assert.ok(doc.includes('orbit status'));
  assert.ok(readFileSync('docs/ROUTER.md', 'utf8').includes('In automatic mode, `orbit status` shows this machine'));
  assert.ok(operatorHelp('status').includes('orbit status'));
  const preview = doc.indexOf('orbit router activate --check');
  assert.ok(preview < doc.indexOf('orbit router activate --policy'), 'preview precedes activation');
  assert.match(cli, /if \(values.check\) \{ out\(`\$\{JSON.stringify\(preview, null, 2\)\}\\n`\); return 0; \}/);
});

test('headless documentation uses the published provider and status syntax', () => {
  const help = operatorHelp('dispatch');
  const section = readFileSync('docs/OPS-MENU.md', 'utf8').split('\n## Headless dispatch: orbit dispatch --headless\n')[1].split('\n## ')[0];
  const usage = 'orbit dispatch <task-id> --headless --provider claude|codex|mirror|auto [--note <file>] [--outside-program]';
  assert.ok(help.includes(usage));
  assert.ok(section.includes(`\`${usage}\``));
  assert.ok(help.includes('orbit dispatch status [--silent-minutes <n>] [--json]'));
  assert.ok(section.includes('orbit dispatch status [--silent-minutes <n>] [--json]'));
});

test('RFC citation audit uses published lint, assembly and later swap interfaces', () => {
  const help = operatorHelp('design-map');
  const doc = readFileSync('docs/research/design-map-rfc-citation-ranges.md', 'utf8');
  assert.match(help, /orbit design-map lint\|list.*\[--dir <folder>\]/);
  assert.match(help, /orbit design-map assemble --out <new folder> <map>/);
  assert.match(help, /\[--no-embed\]/);
  assert.match(help, /orbit design-map swap <new folder> <live folder>/);
  assert.match(doc, /orbit design-map lint --dir "\$SCRATCH\/candidate"/);
  assert.match(doc, /orbit design-map assemble --out "\$SCRATCH\/assembled-check" "\$SCRATCH\/candidate" --no-embed/);
  assert.match(doc, /orbit design-map assemble --out "\$NEXT" "\$REVIEWED"/);
  assert.match(doc, /orbit design-map swap "\$NEXT" "\$LIVE_MAP"/);
  assert.match(doc, /only with separate explicit operator approval/);
});

test('RFC procedure repair command family uses the published assemble and swap syntax', () => {
  const help = operatorHelp('design-map');
  const doc = readFileSync('docs/research/design-map-rfc-procedure-repair.md', 'utf8');
  assert.match(help, /orbit design-map assemble --out <new folder> <map>/);
  assert.match(help, /\[--no-embed\]/);
  assert.match(help, /orbit design-map swap <new folder> <live folder>/);
  assert.match(doc, /orbit design-map assemble --out "\$NEXT" "\$SCRATCH\/candidate"/);
  assert.match(doc, /orbit design-map swap "\$NEXT" "\$LIVE_MAP"/);
});

test('citation research command options match the offline CLI help', () => {
  const r = spawnExited(process.execPath, ['experiments/jev/cli.mjs', 'citations', '--help'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const doc = readFileSync('docs/research/jev-citations.md', 'utf8');
  for (const flag of ['--evaluate', '--mode', '--allow-send', '--prices', '--max-requests', '--max-input-tokens', '--max-usd', '--out', '--replay', '--json']) {
    assert.ok(doc.includes(flag), flag);
    assert.ok(r.stdout.includes(flag), flag);
  }
  assert.match(r.stdout, /at most 300 requests and USD 2/);
  assert.match(r.stdout, /re-run the bundle's evaluation from its recorded responses/);
});

test('orbit help deck lists --open, and that the app carries Orbit\'s icon', () => {
  const deck = operatorHelp('deck');
  assert.match(deck.split('\n')[0], /^orbit deck \[--check\] \[--open\]$/);
  assert.match(deck, /--open compiles if needed, then opens the app/);
  assert.match(deck, /Orbit's icon/);
});

test('orbit help aristotle pins the shipped entry points and the dry-run example', () => {
  const help = operatorHelp('aristotle');
  assert.match(help.split('\n')[0], /^orbit aristotle \[--codex \| --provider claude\|codex\] \[--dry-run\] \[--brake <manifest\.json>\]/);
  for (const line of ['orbit aristotle qualify [--codex] [--force]', 'orbit aristotle finish --session <id> [--drop-answer]', 'orbit aristotle stop', 'orbit aristotle open|bar|brake-manifest']) assert.ok(help.includes(line), line);
  assert.match(help, /Example: orbit aristotle --dry-run; orbit aristotle --codex; orbit aristotle finish --session/);
  assert.match(help, /Reference: docs\/ARISTOTLE\.md/);
  assert.match(readFileSync('bin/orbit', 'utf8'), /\n  aristotle\) exec node "\$ORBIT_HOME\/ops\/aristotle\.mjs" "\$@" ;;/);
  const launcher = readFileSync('ops/aristotle.mjs', 'utf8');
  for (const route of ["command === 'stop'", "command === 'finish'", "command === 'qualify'", "['bar', 'open', 'brake-manifest'].includes(command)", 'options.dryRun', "flag === '--brake'", "flag === '--codex'", "flag === '--drop-answer'"]) assert.ok(launcher.includes(route), route);
  const qualification = readFileSync('docs/ARISTOTLE.md', 'utf8').split('### Live qualification\n')[1]?.split('\n## ')[0];
  assert.ok(qualification?.includes('orbit aristotle open --provider codex --parent-terminal <id>'));
  const bar = readFileSync('ops/aristotle_bar.mjs', 'utf8');
  for (const flag of ['--provider', '--parent-terminal', '--transcript']) {
    assert.ok(help.includes(flag), `inline-control help lacks ${flag}`);
    assert.ok(bar.includes(`flag === '${flag}'`), `bar parser lacks ${flag}`);
  }
  assert.ok(operatorHelp().includes('orbit aristotle ['), 'the family list names it');
});

test('help works outside a project and cannot invoke lifecycle tools or mutate files', t => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-help-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const bin = join(home, 'bin'); mkdirSync(bin);
  for (const tool of ['git', 'gh', 'claude', 'codex', 'fzf', 'osacompile', 'npm'])
    writeFileSync(join(bin, tool), '#!/bin/sh\necho unexpected-tool >&2\nexit 99\n', { mode: 0o755 });
  const env = { PATH: `${bin}:${process.env.PATH}`, HOME: home, ORBIT_MAIN: home, ORBIT_BASE: 'main' }; // path-allow: bash and node run the help command while service CLIs are refusal stubs
  const orbit = resolve('bin/orbit');
  const before = readdirSync(home, { recursive: true });
  for (const family of ['adopt', 'update', 'deck', 'config', 'status', 'plan', 'chain', 'test', 'memory', 'router', 'sessions', 'yolo', 'version', 'wt', 'task', 'backlog', 'ui-design', 'aristotle']) {
    for (const args of [['help', family], ...(family === 'wt' || family === 'task' ? [] : [[family, '--help']])]) {
      const r = spawnExited(orbit, args, { cwd: home, env, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout.trim(), operatorHelp(family));
      assert.doesNotMatch(r.stderr, /unexpected-tool/);
    }
  }
  for (const command of ['wt', 'task']) {
    const r = spawnSync('zsh', ['-f', '-c', 'source "$1"; "$2" --help', 'help-test', resolve('ops/agents.zsh'), command], { cwd: home, env, encoding: 'utf8' });
    if (r.error?.code === 'ENOENT') continue;
    exited(r);
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout.trim(), operatorHelp(command));
  }
  const backlog = spawnExited(process.execPath, [resolve('ops/backlog_cli.mjs'), '--help'], { cwd: home, env, encoding: 'utf8' });
  assert.equal(backlog.status, 0, backlog.stderr); assert.match(backlog.stdout, /--depends-on/);
  assert.deepEqual(readdirSync(home, { recursive: true }), before);
  assert.equal(spawnExited(orbit, ['help', 'absent'], { cwd: home, env }).status, 2);
  assert.equal(spawnExited(orbit, ['absent'], { cwd: home, env }).status, 2);
});

test('representative help examples work against a real fixture project', t => {
  const repo = makeProject(); t.after(() => rmSync(repo, { recursive: true, force: true }));
  for (const args of [['config', 'check'], ['config', 'get', 'base']]) {
    const r = spawnExited(resolve('bin/orbit'), args, { cwd: repo, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  }
  assert.match(operatorHelp(), /zsh functions/);
  assert.match(operatorHelp(), /^orbit backlog <verb> \[args\]/m);
  assert.match(operatorHelp('backlog'), /orbit backlog new <title>/);
  assert.match(operatorHelp('wt'), /clean \[-n\]/);
  // the UI design tools (docs/UI-DESIGN.md): the shipped verbs, the sign-in that is the client's, and no invented command
  const ui = operatorHelp('ui-design');
  assert.match(operatorHelp(), /^orbit ui-design preflight/m);
  for (const word of ['preflight', 'scope', 'handoff init', 'handoff select', 'handoff check', 'brief --flow', 'smoke', 'claude mcp login refero', 'codex mcp login refero', 'docs/UI-DESIGN.md']) assert.ok(ui.includes(word), word);
  assert.doesNotMatch(ui, /orbit ui-design (login|auth|design)/, 'sign-in and artifact creation are the clients\' commands, never Orbit\'s');
  assert.doesNotMatch(ui, /https?:\/\//, 'no endpoint in the help');
});

test('chain help retires program planning and points to DRAIN with a project grant', () => {
  const help = operatorHelp('chain');
  assert.match(help, /Programs are retired/);
  assert.match(help, /Ops → DRAIN or orbit drain <EN-id>/);
  assert.match(help, /Each project needs its own drain\.grant/);
  assert.match(help, /Program status or Run history/);
  assert.match(help, /orbit chain program check\|ready\|init/);
  assert.match(help, /BATCH remain available/);
  assert.doesNotMatch(help, /New program/);
});

// EN-MW1S8FDF8MPS: each Orbit command the CI recovery section names is one the help and the dispatcher publish.
test('CI recovery allowance docs name only published backlog, yolo and chain commands', () => {
  const doc = readFileSync('docs/BATCH.md', 'utf8').split('\n### CI recovery allowance\n')[1].split('\n### ')[0];
  assert.ok(doc.includes('`ops/backlog_cli.mjs route <id> ops --detail "recovery history is unknown: <what is missing>"`'));
  assert.ok(operatorHelp('backlog').includes('orbit backlog route <id> <class> --detail <why> | --undo'));
  assert.ok(doc.includes('`orbit yolo rules`'));
  assert.match(operatorHelp('yolo'), /orbit yolo on\|off\|status\|rules\|report/);
  assert.ok(doc.includes('`orbit chain ci-rounds --pr <pr> --json`'));
  assert.match(readFileSync('bin/orbit', 'utf8'), /usage: orbit chain [^"]*\|ci-rounds/);
  // The policy adds no command of its own: the declining line and the request line are prose an agent reads.
  assert.doesNotMatch(doc, /orbit (ci )?recovery\b/);
});
