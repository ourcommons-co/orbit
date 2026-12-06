import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  discoverSharedSkills, orbitSkillsSteps, PERSONAL_BEGIN, PERSONAL_END, PERSONAL_REL, personalBlock, personalRulesSteps,
  personalSyncSteps, sharedSkillsSteps, STEP_ORBIT_SKILLS, STEP_RULES, STEP_SKILLS, withPersonalBlock, withSkillsEntry,
} from '../lib/personal-sync.mjs';
import { BEGIN as CODEX_BEGIN, END as CODEX_END, codexAgentsStep } from '../lib/codex-agents.mjs';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ORBIT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');

test('personalSyncSteps is a no-op without PERSONAL.md or extra shared skills, and honours ORBIT_PERSONAL_SYNC=off', (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-personal-empty-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = hermeticEnv({ HOME: home, PATH: '/usr/bin:/bin' });

  const steps = personalSyncSteps({ home, env });
  assert.equal(steps.length, 2);
  assert.deepEqual(steps.map((s) => [s.step, s.status]), [[STEP_SKILLS, 'ok'], [STEP_RULES, 'ok']]);
  assert.equal(existsSync(join(home, '.claude')), false);
  assert.equal(existsSync(join(home, '.gemini')), false);

  const off = personalSyncSteps({ home, env: { ...env, ORBIT_PERSONAL_SYNC: 'off' } });
  assert.ok(off.every((s) => s.status === 'ok' && /ORBIT_PERSONAL_SYNC=off/.test(s.detail)));
});

test('sharedSkillsSteps symlinks ~/.agents/skills/* into ~/.claude/skills (skipping orbit-mint), prunes stale links, preserves foreign entries, and updates ~/.gemini/config/skills.json', (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-skills-sync-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = hermeticEnv({ HOME: home, PATH: '/usr/bin:/bin' });

  const skillsRoot = join(home, '.agents/skills');
  mkdirSync(join(skillsRoot, 'orbit-mint'), { recursive: true });
  writeFileSync(join(skillsRoot, 'orbit-mint/SKILL.md'), '---\nname: orbit-mint\n---\n');
  mkdirSync(join(skillsRoot, 'my-review'), { recursive: true });
  writeFileSync(join(skillsRoot, 'my-review/SKILL.md'), '---\nname: my-review\n---\n');
  mkdirSync(join(skillsRoot, 'conflict-skill'), { recursive: true });
  writeFileSync(join(skillsRoot, 'conflict-skill/SKILL.md'), '---\nname: conflict-skill\n---\n');
  mkdirSync(join(home, '.claude/skills/conflict-skill'), { recursive: true });
  writeFileSync(join(home, '.claude/skills/conflict-skill/SKILL.md'), 'local claude override\n');
  mkdirSync(join(home, '.gemini'), { recursive: true });
  // Plant a dangling symlink that previously pointed into ~/.agents/skills
  symlinkSync(join(skillsRoot, 'deleted-skill'), join(home, '.claude/skills/deleted-skill'));

  assert.deepEqual(discoverSharedSkills(home), ['conflict-skill', 'my-review', 'orbit-mint']);

  const preview = sharedSkillsSteps({ check: true, home, env });
  assert.ok(preview.some((s) => s.status === 'would' && /link 1 skill/.test(s.detail) && /prune 1 stale/.test(s.detail) && /skills\.json/.test(s.detail)));
  assert.ok(preview.some((s) => s.status === 'manual' && /conflict-skill/.test(s.detail)));
  assert.equal(existsSync(join(home, '.claude/skills/my-review')), false);

  const applied = sharedSkillsSteps({ home, env });
  assert.ok(applied.some((s) => s.status === 'set'));
  assert.ok(applied.some((s) => s.status === 'manual' && /conflict-skill/.test(s.detail)));
  assert.equal(readlinkSync(join(home, '.claude/skills/my-review')), join(skillsRoot, 'my-review'));
  assert.equal(existsSync(join(home, '.claude/skills/orbit-mint')), false, 'orbit-mint is skipped for Claude');
  assert.equal(readFileSync(join(home, '.claude/skills/conflict-skill/SKILL.md'), 'utf8'), 'local claude override\n', 'foreign folder preserved');
  assert.throws(() => lstatSync(join(home, '.claude/skills/deleted-skill')), /ENOENT/, 'dangling managed symlink pruned');
  assert.deepEqual(JSON.parse(readFileSync(join(home, '.gemini/config/skills.json'), 'utf8')), {
    entries: [{ path: '~/.agents/skills' }],
  });

  // Malformed skills.json is reported manual and never overwritten
  writeFileSync(join(home, '.gemini/config/skills.json'), '{broken');
  const bad = sharedSkillsSteps({ home, env });
  assert.ok(bad.some((s) => s.status === 'manual' && /skills\.json/.test(s.detail)));
  assert.equal(readFileSync(join(home, '.gemini/config/skills.json'), 'utf8'), '{broken');
  assert.equal(withSkillsEntry('[]', '~/.agents/skills').ok, false);
});

test('personalRulesSteps syncs PERSONAL.md across Claude, Codex (alongside codex-agents), and Antigravity, preserving user text', (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-personal-rules-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = hermeticEnv({ HOME: home, PATH: '/usr/bin:/bin' });

  mkdirSync(join(home, '.config/orbit'), { recursive: true });
  mkdirSync(join(home, '.claude'), { recursive: true });
  mkdirSync(join(home, '.codex'), { recursive: true });
  mkdirSync(join(home, '.gemini'), { recursive: true });

  writeFileSync(join(home, '.claude/CLAUDE.md'), '# Claude-only\nKeep answers terse.\n');
  writeFileSync(join(home, '.codex/AGENTS.md'), '# Codex-only\nUse tabs.\n');
  // Apply Orbit's codex-agents operations block first so both managed blocks coexist
  assert.equal(codexAgentsStep({ home, orbit: ORBIT }).status, 'set');
  writeFileSync(join(home, PERSONAL_REL), 'Always write dates in ISO 8601.\n');

  const preview = personalRulesSteps({ check: true, home, env });
  assert.equal(preview.length, 1);
  assert.equal(preview[0].status, 'would');
  assert.doesNotMatch(readFileSync(join(home, '.claude/CLAUDE.md'), 'utf8'), /ISO 8601/);

  const applied = personalRulesSteps({ home, env });
  assert.equal(applied.length, 1);
  assert.equal(applied[0].status, 'set');

  const claude = readFileSync(join(home, '.claude/CLAUDE.md'), 'utf8');
  const codex = readFileSync(join(home, '.codex/AGENTS.md'), 'utf8');
  const agy = readFileSync(join(home, '.gemini/config/rules/AGENTS.md'), 'utf8');

  assert.ok(claude.startsWith('# Claude-only\nKeep answers terse.\n'));
  assert.ok(claude.includes(personalBlock('Always write dates in ISO 8601.')));
  assert.ok(codex.startsWith('# Codex-only\nUse tabs.\n'));
  assert.ok(codex.includes(CODEX_BEGIN) && codex.includes(CODEX_END), 'codex-agents block preserved');
  assert.ok(codex.includes(PERSONAL_BEGIN) && codex.includes(PERSONAL_END), 'personal block added beside codex-agents');
  assert.ok(agy.includes('Always write dates in ISO 8601.'));

  // Re-running codexAgentsStep must leave the personal block intact, and personalRulesSteps is idempotent
  assert.equal(codexAgentsStep({ home, orbit: ORBIT }).status, 'ok');
  assert.equal(personalRulesSteps({ home, env })[0].status, 'ok');

  // Updating PERSONAL.md updates only the fenced block
  writeFileSync(join(home, PERSONAL_REL), 'Prefer UTC timestamps.\n');
  assert.equal(personalRulesSteps({ home, env })[0].status, 'set');
  assert.ok(readFileSync(join(home, '.claude/CLAUDE.md'), 'utf8').includes('Prefer UTC timestamps.'));
  assert.ok(!readFileSync(join(home, '.claude/CLAUDE.md'), 'utf8').includes('ISO 8601'));

  // Clearing PERSONAL.md strips the fenced block cleanly while keeping operator prose
  writeFileSync(join(home, PERSONAL_REL), '   \n');
  assert.equal(personalRulesSteps({ home, env })[0].status, 'set');
  assert.equal(readFileSync(join(home, '.claude/CLAUDE.md'), 'utf8'), '# Claude-only\nKeep answers terse.\n');
  assert.ok(withPersonalBlock(`${PERSONAL_BEGIN}\nunpaired`, personalBlock('x')) === null);

  // AGENTS.override.md reports manual for Codex without blocking Claude/Antigravity
  writeFileSync(join(home, PERSONAL_REL), 'Use metric units.\n');
  writeFileSync(join(home, '.codex/AGENTS.override.md'), 'override\n');
  const withOverride = personalRulesSteps({ home, env });
  assert.ok(withOverride.some((s) => s.status === 'manual' && /AGENTS\.override\.md/.test(s.detail)));
  assert.ok(readFileSync(join(home, '.claude/CLAUDE.md'), 'utf8').includes('Use metric units.'));
});

test('BF-MXAA9YWXINZK: orbitSkillsSteps syncs plugin/skills into operator home and existing worker homes, prunes only stale Orbit links, and preserves user skills', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-skills-workers-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const orbit = join(base, 'orbit');
  const external = join(base, 'external-skill');
  const prefixLookalike = join(orbit, 'plugin/skills-custom/my-ext');
  mkdirSync(home, { recursive: true });
  mkdirSync(external, { recursive: true });
  writeFileSync(join(external, 'SKILL.md'), '---\nname: external\n---\n');
  mkdirSync(prefixLookalike, { recursive: true });
  writeFileSync(join(prefixLookalike, 'SKILL.md'), '---\nname: my-ext\n---\n');

  // Fixture Orbit checkout with two real skills and one non-skill directory (no SKILL.md)
  for (const name of ['orbit-mint', 'orbit-pm']) {
    mkdirSync(join(orbit, 'plugin/skills', name), { recursive: true });
    writeFileSync(join(orbit, 'plugin/skills', name, 'SKILL.md'), `---\nname: ${name}\n---\n`);
  }
  mkdirSync(join(orbit, 'plugin/skills/not-a-skill'), { recursive: true });

  // Existing Router worker homes (openai, google, google-sub) plus retired deepseek home
  const openai = join(home, '.orbit/router/workers/openai');
  const google = join(home, '.orbit/router/workers/google');
  const googleSub = join(home, '.orbit/router/workers/google-sub');
  const deepseek = join(home, '.orbit/router/workers/deepseek');
  for (const dir of [openai, google, googleSub, deepseek]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(deepseek, 'models.json'), '{"models":[]}');

  // Preserve an existing custom entry in google's skills.json
  mkdirSync(join(google, '.gemini/config'), { recursive: true });
  writeFileSync(join(google, '.gemini/config/skills.json'), JSON.stringify({ inherits: false, entries: [{ path: '/custom/skills' }] }, null, 2));

  // Pre-seed operator home with: one existing valid link, two stale Orbit links (deleted & no-SKILL.md),
  // a user-owned folder, a user-owned external symlink, a dangling external symlink, and a prefix-lookalike symlink.
  const opSkills = join(home, '.agents/skills');
  mkdirSync(opSkills, { recursive: true });
  symlinkSync(join(orbit, 'plugin/skills/orbit-mint'), join(opSkills, 'orbit-mint'));
  symlinkSync(join(orbit, 'plugin/skills/removed-orbit-skill'), join(opSkills, 'removed-orbit-skill'));
  symlinkSync(join(orbit, 'plugin/skills/not-a-skill'), join(opSkills, 'not-a-skill'));
  mkdirSync(join(opSkills, 'user-folder'), { recursive: true });
  writeFileSync(join(opSkills, 'user-folder/SKILL.md'), '---\nname: user-folder\n---\n');
  symlinkSync(external, join(opSkills, 'user-link'));
  symlinkSync(join(base, 'gone-external'), join(opSkills, 'user-dangling'));
  symlinkSync(prefixLookalike, join(opSkills, 'lookalike-link'));

  // Plant a stale Orbit symlink inside openai worker home too
  mkdirSync(join(openai, '.agents/skills'), { recursive: true });
  symlinkSync(join(orbit, 'plugin/skills/retired-skill'), join(openai, '.agents/skills/retired-skill'));
  mkdirSync(join(openai, '.agents/skills/worker-custom'), { recursive: true });
  writeFileSync(join(openai, '.agents/skills/worker-custom/SKILL.md'), '---\nname: worker-custom\n---\n');

  const env = hermeticEnv({ HOME: home, PATH: '/usr/bin:/bin' });

  // --check previews without modifying anything
  const preview = orbitSkillsSteps({ check: true, home, orbit, env });
  assert.equal(preview.length, 4, JSON.stringify(preview));
  assert.ok(preview.every((s) => s.step === STEP_ORBIT_SKILLS && s.status === 'would'), JSON.stringify(preview));
  assert.match(preview[0].detail, /orbit-pm/);
  assert.match(preview[0].detail, /prune 2 stale Orbit skill links/);
  assert.equal(existsSync(join(opSkills, 'orbit-pm')), false, '--check creates no links');
  assert.ok(lstatSync(join(opSkills, 'removed-orbit-skill')).isSymbolicLink(), '--check prunes nothing');
  assert.equal(existsSync(join(googleSub, '.gemini/config/skills.json')), false, '--check writes no skills.json');

  // Apply links everything and prunes only stale Orbit-managed symlinks
  const applied = orbitSkillsSteps({ home, orbit, env });
  assert.equal(applied.length, 4, JSON.stringify(applied));
  assert.ok(applied.every((s) => s.step === STEP_ORBIT_SKILLS && s.status === 'set'), JSON.stringify(applied));

  for (const dir of [home, openai, google, googleSub]) {
    for (const name of ['orbit-mint', 'orbit-pm']) {
      assert.equal(readlinkSync(join(dir, '.agents/skills', name)), join(orbit, 'plugin/skills', name));
    }
    assert.equal(existsSync(join(dir, '.agents/skills/not-a-skill')), false, 'non-skill directory is not linked');
  }

  // Stale Orbit symlinks pruned; user-owned folders and external/lookalike symlinks untouched
  assert.throws(() => lstatSync(join(opSkills, 'removed-orbit-skill')), /ENOENT/);
  assert.throws(() => lstatSync(join(opSkills, 'not-a-skill')), /ENOENT/);
  assert.equal(readFileSync(join(opSkills, 'user-folder/SKILL.md'), 'utf8'), '---\nname: user-folder\n---\n');
  assert.equal(readlinkSync(join(opSkills, 'user-link')), external);
  assert.equal(readlinkSync(join(opSkills, 'user-dangling')), join(base, 'gone-external'));
  assert.equal(readlinkSync(join(opSkills, 'lookalike-link')), prefixLookalike);
  assert.throws(() => lstatSync(join(openai, '.agents/skills/retired-skill')), /ENOENT/);
  assert.equal(readFileSync(join(openai, '.agents/skills/worker-custom/SKILL.md'), 'utf8'), '---\nname: worker-custom\n---\n');

  // Antigravity worker skills.json files registered (preserving existing entries/keys); openai and deepseek get none
  assert.deepEqual(JSON.parse(readFileSync(join(google, '.gemini/config/skills.json'), 'utf8')), {
    inherits: false,
    entries: [{ path: '/custom/skills' }, { path: join(google, '.agents/skills') }],
  });
  assert.deepEqual(JSON.parse(readFileSync(join(googleSub, '.gemini/config/skills.json'), 'utf8')), {
    entries: [{ path: join(googleSub, '.agents/skills') }],
  });
  assert.equal(existsSync(join(openai, '.gemini')), false);
  assert.equal(existsSync(join(deepseek, '.agents')), false);
  assert.equal(readFileSync(join(deepseek, 'models.json'), 'utf8'), '{"models":[]}');

  // Second run is idempotent (all ok)
  const again = orbitSkillsSteps({ home, orbit, env });
  assert.equal(again.length, 4);
  assert.ok(again.every((s) => s.status === 'ok'), JSON.stringify(again));

  // Honours ORBIT_PERSONAL_SYNC=off
  const off = orbitSkillsSteps({ home, orbit, env: { ...env, ORBIT_PERSONAL_SYNC: 'off' } });
  assert.equal(off.length, 1);
  assert.equal(off[0].status, 'ok');
  assert.match(off[0].detail, /ORBIT_PERSONAL_SYNC=off/);
});

test('BF-MXAA9YWXINZK failure modes: orbitSkillsSteps reports missing plugin skills, foreign slot conflicts, and malformed worker skills.json without overwriting', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-skills-fail-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const emptyOrbit = join(base, 'empty-orbit');
  const orbit = join(base, 'orbit');
  mkdirSync(home, { recursive: true });
  mkdirSync(emptyOrbit, { recursive: true });
  mkdirSync(join(orbit, 'plugin/skills/orbit-mint'), { recursive: true });
  writeFileSync(join(orbit, 'plugin/skills/orbit-mint/SKILL.md'), '---\nname: orbit-mint\n---\n');
  const env = hermeticEnv({ HOME: home, PATH: '/usr/bin:/bin' });

  // 1. Missing/empty plugin/skills: check reports would, apply reports FAIL
  const missingCheck = orbitSkillsSteps({ check: true, home, orbit: emptyOrbit, env });
  assert.equal(missingCheck[0].status, 'would');
  const missingApply = orbitSkillsSteps({ home, orbit: emptyOrbit, env });
  assert.equal(missingApply[0].status, 'FAIL');
  assert.match(missingApply[0].detail, /no SKILL\.md files/);

  // 2. Foreign folder occupying a shipped skill slot in operator home -> manual, never clobbered
  mkdirSync(join(home, '.agents/skills/orbit-mint'), { recursive: true });
  writeFileSync(join(home, '.agents/skills/orbit-mint/SKILL.md'), 'operator custom\n');
  const google = join(home, '.orbit/router/workers/google');
  mkdirSync(join(google, '.gemini/config'), { recursive: true });
  writeFileSync(join(google, '.gemini/config/skills.json'), '{malformed');

  const res = orbitSkillsSteps({ home, orbit, env });
  assert.ok(res.some((s) => s.status === 'manual' && /~\/\.agents\/skills\/orbit-mint/.test(s.detail)), JSON.stringify(res));
  assert.equal(readFileSync(join(home, '.agents/skills/orbit-mint/SKILL.md'), 'utf8'), 'operator custom\n');

  // 3. Malformed worker skills.json -> manual, never overwritten, while worker skill symlink still lands
  assert.ok(res.some((s) => s.status === 'manual' && /workers\/google\/\.gemini\/config\/skills\.json/.test(s.detail)), JSON.stringify(res));
  assert.equal(readFileSync(join(google, '.gemini/config/skills.json'), 'utf8'), '{malformed');
  assert.equal(readlinkSync(join(google, '.agents/skills/orbit-mint')), join(orbit, 'plugin/skills/orbit-mint'));
});

test('BF-MXAA9YWXINZK: personal-sync CLI --orbit-skills emits tab-separated lines for operator and worker homes (install.sh contract)', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-skills-cli-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const openai = join(home, '.orbit/router/workers/openai');
  const googleSub = join(home, '.orbit/router/workers/google-sub');
  mkdirSync(openai, { recursive: true });
  mkdirSync(googleSub, { recursive: true });
  const env = hermeticEnv({ HOME: home, PATH: '/usr/bin:/bin' });
  const script = join(ORBIT, 'lib/personal-sync.mjs');

  const check = spawnExited(process.execPath, [script, '--orbit-skills', '--check', ORBIT], { env, encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr);
  const checkLines = check.stdout.trim().split('\n');
  assert.equal(checkLines.length, 3, check.stdout);
  assert.ok(checkLines.every((l) => l.startsWith('would\tcodex-skills\t')), check.stdout);
  assert.equal(existsSync(join(home, '.agents/skills/orbit-pm')), false);

  const apply = spawnExited(process.execPath, [script, '--orbit-skills', ORBIT], { env, encoding: 'utf8' });
  assert.equal(apply.status, 0, apply.stderr);
  const applyLines = apply.stdout.trim().split('\n');
  assert.equal(applyLines.length, 3, apply.stdout);
  assert.ok(applyLines.every((l) => l.startsWith('set\tcodex-skills\t')), apply.stdout);
  assert.equal(readlinkSync(join(openai, '.agents/skills/orbit-pm')), join(ORBIT, 'plugin/skills/orbit-pm'));
  assert.deepEqual(JSON.parse(readFileSync(join(googleSub, '.gemini/config/skills.json'), 'utf8')), {
    entries: [{ path: join(googleSub, '.agents/skills') }],
  });
});
