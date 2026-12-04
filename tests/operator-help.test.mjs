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
    'orbit router activate --policy orbit-best-guess-v2 [--settings <file.json>] [--days <n>] [--check] [--json]',
    'orbit router requalify --settings <file> [--check]',
  ]) assert.ok(cli.includes(usage), usage);
  assert.match(doc, /orbit router activate --check --policy orbit-best-guess-v2/);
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
  assert.match(help, /orbit dispatch record.*standard input/);
  assert.match(help, /record.*refuses outside a headless run/);
  assert.ok(section.includes('orbit dispatch status [--silent-minutes <n>] [--json]'));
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
  for (const line of ['orbit aristotle qualify [--codex] [--force]', 'orbit aristotle finish --session <id> [--drop-answer]', 'orbit aristotle stop']) assert.ok(help.includes(line), line);
  assert.match(help, /Example: orbit aristotle --dry-run; orbit aristotle --codex; orbit aristotle finish --session/);
  assert.match(help, /Reference: docs\/ARISTOTLE\.md/);
  assert.match(readFileSync('bin/orbit', 'utf8'), /\n  aristotle\) exec node "\$ORBIT_HOME\/ops\/aristotle\.mjs" "\$@" ;;/);
  const launcher = readFileSync('ops/aristotle.mjs', 'utf8');
  for (const route of ["command === 'stop'", "command === 'finish'", "command === 'qualify'", 'options.dryRun', "flag === '--brake'", "flag === '--codex'", "flag === '--drop-answer'"]) assert.ok(launcher.includes(route), route);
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
  for (const family of ['adopt', 'update', 'deck', 'config', 'status', 'plan', 'chain', 'test', 'router', 'sessions', 'yolo', 'version', 'wt', 'task', 'backlog', 'ui-design', 'aristotle']) {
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
  assert.match(help, /Programs are retired and removed/);
  assert.match(help, /Ops → DRAIN or orbit drain <EN-id>/);
  assert.match(help, /Each project needs its own drain\.grant/);
  assert.match(help, /wt chain --browse/);
  assert.doesNotMatch(help, /orbit chain program/);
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

test('mint preview and retry instructions use the published command flags', () => {
  const docs = readFileSync('docs/OPS-MENU.md', 'utf8');
  const help = operatorHelp('mint');
  const cli = readFileSync('ops/mint_land.mjs', 'utf8');
  assert.ok(docs.includes('orbit mint --from <draft> --check'));
  assert.ok(help.includes('orbit mint --from <draft> [--from <draft> ...] [--repo <main checkout>] [--pr <n>] [--check] [--json]'));
  assert.match(cli, /check: \{ type: 'boolean' \}/);
  assert.match(cli, /from: \{ type: 'string', multiple: true \}, repo: \{ type: 'string' \}, pr: \{ type: 'string' \}/);
  assert.match(help, /--repo <main checkout>: land in another adopted project/);
  assert.match(help, /only\s+where that project is in yolo/);
  assert.match(help, /--pr <n>: repair an open chore\/mint-\* pull request/);
  assert.match(help, /MINT-ID-<n>/);
  assert.match(help, /Retry the same draft path to resume its id, branch and pull request/);
});

test('Mirror help publishes the Reflection default and explicit OpenRouter dispatch', () => {
  for (const topic of ['task', 'dispatch']) {
    const help = operatorHelp(topic);
    assert.match(help, /Reflection/);
    assert.match(help, /REFLECTION_API_KEY/);
    assert.match(help, /--host openrouter/);
    assert.match(help, /OPENROUTER_API_KEY/);
  }
  assert.match(operatorHelp('dispatch'), /bypasses automatic routing/);
});


test('yolo help documents the structured status contract', () => {
  const text = operatorHelp('yolo');
  assert.match(text, /orbit yolo status --json \[dir\]/);
  assert.match(text, /state .*since, reason, limits \(unrestricted\)/);
  assert.match(text, /migrations: \{ policy, enforced \}/);
});

test('yolo help defines standing approval and the advisory migration ceiling', () => {
  const text = operatorHelp('yolo');
  assert.match(text, /operator's standing approval, for one repository on one machine/);
  assert.match(text, /for agents to work and land without asking/);
  assert.match(text, /removes each harness's permission prompts/);
  assert.match(text, /adds no limits of its own beyond Orbit's guards/);
  assert.match(text, /migration ceiling is a rule the agent is told, not a check/);
});
