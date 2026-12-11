import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { KINDS, TEMPLATES } from '../ops/templates.mjs';
import { FOUND_WORK_STEP } from '../plugin/lib/autonomy.mjs';
import { mintBrief } from '../ops/backlog_mint_brief.mjs';
import { discoverSkills, orbitSkillsSteps } from '../lib/personal-sync.mjs';
import { skillEvidence } from '../lib/router/skill-refusals.mjs';
import { TYPES } from '../ops/backlog_cli.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const SKILLS = join(ROOT, 'plugin/skills');
const readSkill = (name = 'orbit-mint') => {
  const text = readFileSync(join(SKILLS, name, 'SKILL.md'), 'utf8');
  const front = /^---\n([\s\S]*?)\n---\n/.exec(text); // safety-allow: regular-expression match, no child process
  assert.ok(front, 'portable YAML frontmatter');
  return { front: parse(front[1]), body: text.slice(front[0].length).trim() };
};

for (const name of discoverSkills(SKILLS)) {
  test(`${name} has portable frontmatter`, () => {
    const { front } = readSkill(name);
    assert.deepEqual(Object.keys(front).sort(), ['description', 'name']);
    assert.equal(front.name, name);
    assert.equal(typeof front.description, 'string');
    assert.ok(front.description.length > 0 && front.description.length <= 1024);
  });
}

// Execution binding and discovery for every shipped skill (CH-MXIY5YRZPC0C): each $ORBIT_HOME path it names exists, each
// `orbit <verb>` it names is one bin/orbit dispatches, and its description says when not to use it.
const ORBIT_VERBS = new Set([...readFileSync(join(ROOT, 'bin/orbit'), 'utf8').matchAll(/^ {2}([a-z|-]+)\)/gm)].flatMap((m) => m[1].split('|')));
for (const name of discoverSkills(SKILLS)) {
  test(`${name}: every $ORBIT_HOME path and orbit verb it names exists, and its description has a 'Not for' clause`, () => {
    const { front, body } = readSkill(name);
    assert.match(front.description, /\bNot for\b/, `${name}'s description says when not to use it`);
    for (const [, path] of body.matchAll(/\$ORBIT_HOME\/([A-Za-z0-9_./-]+)/g)) {
      const relative = path.replace(/[.,;:]+$/, '');
      for (const expanded of relative.includes('<kind>') ? KINDS.map((k) => relative.replace('<kind>', k)) : [relative]) {
        assert.ok(existsSync(join(ROOT, expanded)), `${name} names $ORBIT_HOME/${expanded}, which does not exist`);
      }
    }
    for (const [, verb] of body.matchAll(/`orbit ([a-z][a-z-]*)/g)) assert.ok(ORBIT_VERBS.has(verb), `${name} names \`orbit ${verb}\`, which bin/orbit does not dispatch`);
  });
}

test('orbit-mint has request-specific discovery text', () => {
  const { front, body } = readSkill();
  for (const request of [/mint/i, /task/i, /found work/i, /seedling/i]) assert.match(front.description, request);
  assert.match(body, /orbit backlog new/);
  assert.match(body, /orbit backlog lint/);
  assert.doesNotMatch(body, /`ops\//, "Orbit implementation references must carry an explicit root");
});

test('every Orbit path and kind template named by the skill resolves', () => {
  const { body } = readSkill();
  const paths = [...body.matchAll(/`([^`]*\/[^`]*)`/g)].map(m => m[1]);
  assert.ok(paths.includes('$ORBIT_HOME/templates/kinds/<kind>.md'));
  for (const path of paths.filter(path => path !== "origin/<base>")) {
    assert.ok(path.startsWith('$ORBIT_HOME/'), `path has an explicit Orbit root: ${path}`);
    const relative = path.slice('$ORBIT_HOME/'.length);
    for (const expanded of relative.includes('<kind>') ? KINDS.map(k => relative.replace('<kind>', k)) : [relative]) {
      assert.ok(existsSync(join(ROOT, expanded)), `skill reference exists: ${expanded}`);
    }
  }
});

test('skill kind and type guidance matches the canonical registries', () => {
  const { body } = readSkill();
  assert.ok(body.includes(`one of ${KINDS.join(', ')}.`));
  assert.match(body, /3\. Pick [^\n]*run `<backlog cli> kind <id> <kind>`/);
  assert.ok(body.includes(Object.entries(TYPES).map(([code, label]) => `${code} ${label}`).join(', ')));
});

test('found-work briefs carry the execution and BATCH rules from the skill’s authority section', () => {
  const { body } = readSkill();
  const section = body.split("## Keep the session's authority\n")[1].split('\n## ')[0];
  const foundWork = section.split('\n\n').find(paragraph => paragraph.startsWith('During execution,'));
  assert.ok(foundWork, 'the authority section contains the found-work rules');
  assert.ok(FOUND_WORK_STEP.includes(foundWork.trim()), 'the brief carries the complete paragraph verbatim');
});

test('Claude exposes the canonical skill and MINT renders that same authoring body', () => {
  const marketplace = JSON.parse(readFileSync(join(ROOT, '.claude-plugin/marketplace.json'), 'utf8'));
  const plugin = marketplace.plugins.find(p => p.name === 'orbit');
  assert.equal(realpathSync(join(ROOT, plugin.source, 'skills/orbit-mint/SKILL.md')), realpathSync(join(SKILLS, 'orbit-mint/SKILL.md')));
  const { body } = readSkill();
  const brief = mintBrief({ id: 'T-ABCDEFGHIJKL', branch: 'chore/mint-x', worktree: '/fixture', title: 'X' }, {});
  assert.ok(brief.includes(body), 'the brief uses the shared body, without a second authored copy');
  assert.match(brief, /orbit-mint/);
  assert.match(brief, /landing consent/);
});

test('skill commands run in an adopted scratch project and its criteria cover every kind', t => {
  const { body } = readSkill();
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-skill-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), cwd = join(base, 'project with spaces');
  mkdirSync(home); mkdirSync(cwd);
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_'))),
    HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  const run = (cmd, args) => {
    const r = spawnExited(cmd, args, { cwd, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `${cmd} ${args.join(' ')}\n${r.stdout}${r.stderr}`);
    return r.stdout.trim();
  };
  run('git', ['init', '-q', '-b', 'main']); hermeticGit(cwd);
  adoptFixture(cwd, { adapter: false, chain: false, extra: {
    backlog: { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' }, commands: {},
  } });
  mkdirSync(join(cwd, 'bin'));
  writeFileSync(join(cwd, 'bin/backlog'), '#!/bin/sh\nexec "$TEST_NODE" "$TEST_BACKLOG" "$@"\n', { mode: 0o755 });
  Object.assign(env, { TEST_NODE: process.execPath, TEST_BACKLOG: join(ROOT, 'ops/backlog_cli.mjs') });
  const orbit = (...args) => run(join(ROOT, 'bin/orbit'), args);
  // Each command mentioned by the skill has an actual invocation here; adding one requires proof.
  const commands = new Set([...body.matchAll(/`(orbit [^`]+)`/g)].map(m => m[1]));
  assert.deepEqual([...commands].sort(), ['orbit backlog lint', 'orbit backlog lint --run-checks <id>', 'orbit backlog list', 'orbit backlog new "<title>"',
    'orbit backlog ready <id>', 'orbit config get backlog.cli', 'orbit config get backlog.dir', 'orbit mint --from <draft>',
    'orbit mint --from <draft> --check', 'orbit mint --from <draft> --note <note.md>', 'orbit pm mint --plan',
    'orbit socrates panel check --file <note.md> --require-rewrite', 'orbit yolo rules'].sort());
  assert.match(orbit('help', 'mint'), /orbit mint --from <draft> \[--from <draft> \.\.\.\] \[--repo <main checkout>\] \[--pr <n>\] \[--check\]/);
  assert.match(orbit('help', 'mint'), /--note <note\.md>.*--skip-panel <reason>/);
  assert.match(orbit('help', 'pm'), /orbit pm mint.*--plan <plan\.json>/);
  assert.match(orbit('help', 'socrates'), /orbit socrates panel check.*--require-rewrite/);
  // tests/mint-land.test.mjs exercises draft publication, preview and resume in a built-in backlog.
  assert.equal(orbit('config', 'get', 'backlog.dir'), 'backlog');
  const cli = orbit('config', 'get', 'backlog.cli');
  const missing = spawnExited(join(cwd, cli), ['kind', 'T-ABCDEFGHIJKL', 'feature'], { cwd, env, encoding: 'utf8' });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /no task T-ABCDEFGHIJKL/);
  orbit('yolo', 'rules');
  orbit('backlog', 'list');
  let strengthTask;
  for (const kind of KINDS) {
    const [id, file] = orbit('backlog', 'new', `Fixture ${kind}`).split('\t');
    strengthTask = id;
    assert.match(id, /^T-[A-Z0-9]{12}$/);
    run(join(cwd, cli), ['kind', id, kind]);
    const path = join(cwd, file);
    const original = readFileSync(path, 'utf8');
    const front = /^---\n([\s\S]*?)\n---/.exec(original); // safety-allow: regular-expression match, no child process
    const fm = parse(front[1]);
    assert.equal(fm.kind, kind);
    fm.points = 2;
    fm.acceptance_criteria = TEMPLATES[kind].required.map(({ tag, text }, i) => ({
      id: `AC${i + 1}`, covers: tag, text,
      check: { command: 'node --test tests/fixture.test.mjs', expected_exit: 0 },
    }));
    assert.deepEqual(fm.origin, { by: 'operator' });
    writeFileSync(path, `---\n${stringify(fm)}---\n\nA concrete fixture summary.\n`);
  }
  assert.match(orbit('backlog', 'list'), /Fixture feature/);
  assert.match(orbit('backlog', 'ready', strengthTask), /ready to dispatch/);
  orbit('backlog', 'lint');
  orbit('backlog', 'lint', '--run-checks', strengthTask);
});

test('systematic-debugging stays within 220 lines, resolves every $ORBIT_HOME path, and provides all four playbooks', () => {
  const raw = readFileSync(join(SKILLS, 'systematic-debugging/SKILL.md'), 'utf8');
  const lineCount = raw.trimEnd().split('\n').length;
  assert.ok(lineCount <= 220, `expected <= 220 lines, got ${lineCount}`);
  const { front, body } = readSkill('systematic-debugging');
  assert.deepEqual(Object.keys(front).sort(), ['description', 'name']);
  assert.equal(front.name, 'systematic-debugging');
  for (const term of [/boundary|Seatbelt/i, /hermetic/i, /lock|race|timing/i, /second hypothesis/i]) {
    assert.match(front.description, term);
  }
  // No Claude shell-on-load syntax so strict routed launches can load the skill safely.
  assert.doesNotMatch(body, /!`|```!|!\$ARGUMENTS/);
  const paths = [...body.matchAll(/`([^`]*\/[^`]*)`/g)].map(m => m[1]);
  assert.ok(paths.length >= 10, 'references concrete Orbit files');
  for (const path of paths) {
    assert.ok(path.startsWith('$ORBIT_HOME/'), `path has an explicit Orbit root: ${path}`);
    const relative = path.slice('$ORBIT_HOME/'.length);
    assert.ok(existsSync(join(ROOT, relative)), `skill reference exists: ${relative}`);
  }
  for (const required of [
    /Playbook 1:.*Cross-process.*hook.*Seatbelt/i,
    /Playbook 2:.*hermetic git.*worktree/i,
    /withoutOrbitEnv/,
    /Playbook 3:.*lock.*race.*timing/i,
    /Playbook 4:.*2-refuted-hypothesis/i,
    /fresh trace instrumentation/i,
  ]) assert.match(body, required);
});

test('systematic-debugging is exposed to Claude, synced to Codex and Antigravity worker homes, and observed by skill_loads', t => {
  const marketplace = JSON.parse(readFileSync(join(ROOT, '.claude-plugin/marketplace.json'), 'utf8'));
  const plugin = marketplace.plugins.find(p => p.name === 'orbit');
  assert.equal(
    realpathSync(join(ROOT, plugin.source, 'skills/systematic-debugging/SKILL.md')),
    realpathSync(join(SKILLS, 'systematic-debugging/SKILL.md')),
  );
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-debug-sync-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const openai = join(home, '.orbit/router/workers/openai');
  const googleSub = join(home, '.orbit/router/workers/google-sub');
  mkdirSync(openai, { recursive: true });
  mkdirSync(googleSub, { recursive: true });
  const env = { ...withoutOrbitEnv(), HOME: home };
  const steps = orbitSkillsSteps({ home, orbit: ROOT, env });
  assert.ok(steps.every(s => s.status === 'set'), JSON.stringify(steps));
  for (const dir of [home, openai, googleSub]) {
    assert.equal(
      readlinkSync(join(dir, '.agents/skills/systematic-debugging')),
      join(ROOT, 'plugin/skills/systematic-debugging'),
    );
  }
  const agySkills = JSON.parse(readFileSync(join(googleSub, '.gemini/config/skills.json'), 'utf8'));
  assert.deepEqual(agySkills.entries, [{ path: join(googleSub, '.agents/skills') }]);

  const stream = [
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'c1', name: 'Skill', input: { skill: 'systematic-debugging' } }] } }),
    JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'c1', is_error: false, content: 'ok' }] } }),
    JSON.stringify({ type: 'item.completed', item: { type: 'command_execution', command: 'cat "$ORBIT_HOME/plugin/skills/systematic-debugging/SKILL.md"', exit_code: 0, status: 'completed' } }),
    JSON.stringify({ event: 'step_update', step_update: { step_type: 'tool', state: 'DONE', tool_info: { name: 'read_file', parameters: { Path: '/opt/orbit/plugin/skills/systematic-debugging/SKILL.md' } } } }),
  ].join('\n');
  assert.deepEqual(skillEvidence(stream), { skill_loads: [{ skill: 'systematic-debugging', count: 3 }] });
});

test('systematic-debugging commands and hook boundary failure modes work in an adopted scratch repository', t => {
  const { body } = readSkill('systematic-debugging');
  const commands = new Set([...body.matchAll(/`(orbit [^`]+)`/g)].map(m => m[1]));
  assert.deepEqual([...commands].sort(), [
    'orbit backlog route <id> <class> --detail "<why>"',
    'orbit backlog show <id>',
    'orbit config get backlog.cli',
    'orbit test affected',
  ].sort());

  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-debug-cmd-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), origin = join(base, 'origin.git'), cwd = join(base, 'repo');
  mkdirSync(home); mkdirSync(cwd);
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_'))),
    HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  const run = (cmd, args, opts = {}) => spawnExited(cmd, args, { cwd, env, encoding: 'utf8', ...opts });
  const ok = (cmd, args, opts = {}) => {
    const r = run(cmd, args, opts);
    assert.equal(r.status, 0, `${cmd} ${args.join(' ')}\n${r.stdout}${r.stderr}`);
    return r.stdout.trim();
  };
  ok('git', ['init', '-q', '--bare', origin]); hermeticGit(origin, { env });
  ok('git', ['init', '-q', '-b', 'main']); hermeticGit(cwd, { env });
  ok('git', ['config', 'user.name', 'fixture']);
  ok('git', ['config', 'user.email', 'fixture@localhost.invalid']);
  adoptFixture(cwd, { base: 'main', adapter: false, chain: false, extra: {
    backlog: { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' }, commands: {},
  } });
  mkdirSync(join(cwd, 'bin'));
  writeFileSync(join(cwd, 'bin/backlog'), '#!/bin/sh\nexec "$TEST_NODE" "$TEST_BACKLOG" "$@"\n', { mode: 0o755 });
  Object.assign(env, { TEST_NODE: process.execPath, TEST_BACKLOG: join(ROOT, 'ops/backlog_cli.mjs') });
  ok('git', ['add', '.']);
  ok('git', ['commit', '-qm', 'init']);
  ok('git', ['remote', 'add', 'origin', origin]);
  ok('git', ['push', '-qu', 'origin', 'main']);

  const orbit = (...args) => ok(join(ROOT, 'bin/orbit'), args);
  const orbitRaw = (...args) => run(join(ROOT, 'bin/orbit'), args);
  assert.equal(orbit('config', 'get', 'backlog.cli'), 'bin/backlog');
  const [id] = orbit('backlog', 'new', 'Boundary repro task').split('\t');
  assert.match(orbit('backlog', 'show', id), /Boundary repro task/);
  assert.match(orbit('backlog', 'route', id, 'product', '--detail', 'premise: repro disproved assumption'), /routed|product/i);
  assert.equal(orbit('test', 'affected'), '');

  // Failure modes: unknown task, invalid route class, invalid test-affected flag, and malformed hook JSON fail closed.
  const missing = orbitRaw('backlog', 'show', 'T-NOSUCHTASK00');
  assert.notEqual(missing.status, 0);
  const badRoute = orbitRaw('backlog', 'route', id, 'invalid-class', '--detail', 'why');
  assert.notEqual(badRoute.status, 0);
  const badAffected = orbitRaw('test', 'affected', '--unknown-flag');
  assert.equal(badAffected.status, 2);

  const claudeGuard = run(process.execPath, [join(ROOT, 'plugin/hooks/rule-bypass-guard.mjs')], { input: '{not json' });
  assert.equal(claudeGuard.status, 2);
  assert.match(claudeGuard.stderr, /BLOCKED/);
  const codexGuard = run(process.execPath, [join(ROOT, 'codex/hooks/pre-tool.mjs')], { input: '{not json' });
  assert.equal(codexGuard.status, 2);
  assert.match(codexGuard.stderr, /BLOCKED/);
  const agyGuard = run(process.execPath, [join(ROOT, 'plugin/antigravity/orbit/hooks/pre-tool.mjs')], { input: '{not json' });
  assert.equal(agyGuard.status, 0);
  assert.equal(JSON.parse(agyGuard.stdout).decision, 'deny');
});

test('EN-MXAA9ZWKRYRM: socrates-panel has portable 2-key frontmatter, $ORBIT_HOME paths, all 6 protocol steps, and cross-skill references', () => {
  const raw = readFileSync(join(SKILLS, 'socrates-panel/SKILL.md'), 'utf8');
  const lineCount = raw.trimEnd().split('\n').length;
  assert.ok(lineCount <= 220, `expected <= 220 lines, got ${lineCount}`);
  const { front, body } = readSkill('socrates-panel');
  assert.deepEqual(Object.keys(front).sort(), ['description', 'name']);
  assert.equal(front.name, 'socrates-panel');
  for (const term of [/RS.*AR.*NF.*EN/i, /high-consequence/i, /frontier/i, /V2/i]) {
    assert.match(front.description, term);
  }
  assert.doesNotMatch(body, /!`|```!|!\$ARGUMENTS/);
  const paths = [...body.matchAll(/`([^`]*\/[^`]*)`/g)].map(m => m[1]);
  assert.ok(paths.length >= 8, `references concrete Orbit files (got ${paths.length})`);
  for (const path of paths) {
    assert.ok(path.startsWith('$ORBIT_HOME/'), `path has an explicit Orbit root: ${path}`);
    const relative = path.slice('$ORBIT_HOME/'.length);
    assert.ok(existsSync(join(ROOT, relative)), `skill reference exists: ${relative}`);
  }
  for (const stepPattern of [
    /Step 1:.*V1 draft/i,
    /Step 2:.*parallel.*panel/i,
    /orbit socrates panel --file <note\.md> --require-all/,
    /Step 3:.*raw critiques.*cross-examine/i,
    /1-of-3 lone catches/i,
    /inter-model disagreements/i,
    /Step 4:.*V2 rewrite/i,
    /Mermaid schematics/i,
    /spec:`? blocks/i,
    /Step 5:.*## Adversarial review/i,
    /Step 6:.*Verify mechanically/i,
    /orbit socrates panel check --file <note\.md> --require-all --require-rewrite/,
  ]) assert.match(body, stepPattern);

  // Referenced from both orbit-pm and orbit-mint skills.
  for (const skillName of ['orbit-pm', 'orbit-mint']) {
    const skillBody = readSkill(skillName).body;
    assert.match(skillBody, /socrates-panel/, `${skillName} mentions socrates-panel`);
    assert.ok(skillBody.includes('$ORBIT_HOME/plugin/skills/socrates-panel/SKILL.md'), `${skillName} names $ORBIT_HOME path`);
  }
});

test('EN-MXAA9ZWKRYRM: socrates-panel is exposed to Claude, synced to Codex and Antigravity worker homes, and observed by skill_loads', t => {
  const marketplace = JSON.parse(readFileSync(join(ROOT, '.claude-plugin/marketplace.json'), 'utf8'));
  const plugin = marketplace.plugins.find(p => p.name === 'orbit');
  assert.equal(
    realpathSync(join(ROOT, plugin.source, 'skills/socrates-panel/SKILL.md')),
    realpathSync(join(SKILLS, 'socrates-panel/SKILL.md')),
  );
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-panel-sync-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const openai = join(home, '.orbit/router/workers/openai');
  const googleSub = join(home, '.orbit/router/workers/google-sub');
  mkdirSync(openai, { recursive: true });
  mkdirSync(googleSub, { recursive: true });
  const env = { ...withoutOrbitEnv(), HOME: home };
  const steps = orbitSkillsSteps({ home, orbit: ROOT, env });
  assert.ok(steps.every(s => s.status === 'set'), JSON.stringify(steps));
  for (const dir of [home, openai, googleSub]) {
    assert.equal(
      readlinkSync(join(dir, '.agents/skills/socrates-panel')),
      join(ROOT, 'plugin/skills/socrates-panel'),
    );
  }
  const stream = [
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 's1', name: 'Skill', input: { skill: 'socrates-panel' } }] } }),
    JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 's1', is_error: false, content: 'ok' }] } }),
    JSON.stringify({ type: 'item.completed', item: { type: 'command_execution', command: 'cat "$ORBIT_HOME/plugin/skills/socrates-panel/SKILL.md"', exit_code: 0, status: 'completed' } }),
    JSON.stringify({ event: 'step_update', step_update: { step_type: 'tool', state: 'DONE', tool_info: { name: 'read_file', parameters: { Path: '/opt/orbit/plugin/skills/socrates-panel/SKILL.md' } } } }),
  ].join('\n');
  assert.deepEqual(skillEvidence(stream), { skill_loads: [{ skill: 'socrates-panel', count: 3 }] });
});

test('bughunt stays within 220 lines, resolves every $ORBIT_HOME path, and covers pack load, four sources, triage, and PLAN.md', () => {
  const raw = readFileSync(join(SKILLS, 'bughunt/SKILL.md'), 'utf8');
  const lineCount = raw.trimEnd().split('\n').length;
  assert.ok(lineCount <= 220, `expected <= 220 lines, got ${lineCount}`);
  const { front, body } = readSkill('bughunt');
  assert.deepEqual(Object.keys(front).sort(), ['description', 'name']);
  assert.equal(front.name, 'bughunt');
  for (const term of [/bughunt|bugbash/i, /packs\/bughunt\.md/i, /triage/i, /PLAN\.md/]) {
    assert.match(front.description, term);
  }
  // No Claude shell-on-load syntax so strict routed launches can load the skill safely.
  assert.doesNotMatch(body, /!`|```!|!\$ARGUMENTS/);
  const paths = [...body.matchAll(/`([^`]*\/[^`]*)`/g)].map(m => m[1]);
  assert.ok(paths.includes('$ORBIT_HOME/packs/bughunt.md'));
  assert.ok(paths.includes('$ORBIT_HOME/ops/bugbash_format.mjs'));
  assert.ok(paths.includes('$ORBIT_HOME/docs/BUGBASH.md'));
  for (const path of paths) {
    assert.ok(path.startsWith('$ORBIT_HOME/'), `path has an explicit Orbit root: ${path}`);
    const relative = path.slice('$ORBIT_HOME/'.length);
    assert.ok(existsSync(join(ROOT, relative)), `skill reference exists: ${relative}`);
  }
  for (const required of [
    /\$ORBIT_HOME\/packs\/bughunt\.md/,
    /Static repo scan \(`static`\)/i,
    /Records, signals, and open-BF re-triage \(`records`, `open-bf`\)/i,
    /Runtime browser on a web app \(`browser`\)/i,
    /Runtime CLI and API probing \(`cli-api`\)/i,
    /Triage and write PLAN\.md/i,
    /withoutOrbitEnv/,
    /validate PLAN\.md/,
  ]) assert.match(body, required);
});

test('bughunt is exposed to Claude, synced to Codex and Antigravity worker homes, and observed by skill_loads', t => {
  const marketplace = JSON.parse(readFileSync(join(ROOT, '.claude-plugin/marketplace.json'), 'utf8'));
  const plugin = marketplace.plugins.find(p => p.name === 'orbit');
  assert.equal(
    realpathSync(join(ROOT, plugin.source, 'skills/bughunt/SKILL.md')),
    realpathSync(join(SKILLS, 'bughunt/SKILL.md')),
  );
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-bughunt-sync-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const openai = join(home, '.orbit/router/workers/openai');
  const google = join(home, '.orbit/router/workers/google');
  const googleSub = join(home, '.orbit/router/workers/google-sub');
  mkdirSync(openai, { recursive: true });
  mkdirSync(google, { recursive: true });
  mkdirSync(googleSub, { recursive: true });
  const env = { ...withoutOrbitEnv(), HOME: home };
  const steps = orbitSkillsSteps({ home, orbit: ROOT, env });
  assert.ok(steps.every(s => s.status === 'set'), JSON.stringify(steps));
  for (const dir of [home, openai, google, googleSub]) {
    assert.equal(
      readlinkSync(join(dir, '.agents/skills/bughunt')),
      join(ROOT, 'plugin/skills/bughunt'),
    );
  }
  for (const agyHome of [google, googleSub]) {
    const agySkills = JSON.parse(readFileSync(join(agyHome, '.gemini/config/skills.json'), 'utf8'));
    assert.deepEqual(agySkills.entries, [{ path: join(agyHome, '.agents/skills') }]);
  }

  const stream = [
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'b1', name: 'Skill', input: { skill: 'bughunt' } }] } }),
    JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'b1', is_error: false, content: 'ok' }] } }),
    JSON.stringify({ type: 'item.completed', item: { type: 'command_execution', command: 'cat "$ORBIT_HOME/plugin/skills/bughunt/SKILL.md"', exit_code: 0, status: 'completed' } }),
    JSON.stringify({ event: 'step_update', step_update: { step_type: 'tool', state: 'DONE', tool_info: { name: 'read_file', parameters: { Path: '/opt/orbit/plugin/skills/bughunt/SKILL.md' } } } }),
  ].join('\n');
  assert.deepEqual(skillEvidence(stream), { skill_loads: [{ skill: 'bughunt', count: 3 }] });
});
