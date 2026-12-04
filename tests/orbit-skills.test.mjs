import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { KINDS, TEMPLATES } from '../ops/templates.mjs';
import { FOUND_WORK_STEP } from '../plugin/lib/autonomy.mjs';
import { mintBrief } from '../ops/backlog_mint_brief.mjs';
import { discoverSkills } from '../lib/personal-sync.mjs';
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
    'orbit mint --from <draft> --check', 'orbit yolo rules'].sort());
  assert.match(orbit('help', 'mint'), /orbit mint --from <draft> \[--from <draft> \.\.\.\] \[--repo <main checkout>\] \[--pr <n>\] \[--check\]/);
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
