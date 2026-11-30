import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  discoverSharedSkills, PERSONAL_BEGIN, PERSONAL_END, PERSONAL_REL, personalBlock, personalRulesSteps,
  personalSyncSteps, sharedSkillsSteps, STEP_RULES, STEP_SKILLS, withPersonalBlock, withSkillsEntry,
} from '../lib/personal-sync.mjs';
import { BEGIN as CODEX_BEGIN, END as CODEX_END, codexAgentsStep } from '../lib/codex-agents.mjs';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './helpers/hermetic-env.mjs';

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
