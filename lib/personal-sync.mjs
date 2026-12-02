// personal-sync.mjs: syncs machine-level shared skills (~/.agents/skills/) and optional personal rules
// (~/.config/orbit/PERSONAL.md) across Claude Code, Codex, and Antigravity.
// - Skills: Codex reads ~/.agents/skills/ natively; Orbit symlinks non-plugin skills into ~/.claude/skills/
//   and registers ~/.agents/skills in ~/.gemini/config/skills.json (when Antigravity is installed).
// - Personal rules: optional. When ~/.config/orbit/PERSONAL.md exists, Orbit syncs its contents between
//   dedicated `orbit-personal` markers into ~/.claude/CLAUDE.md, ~/.codex/AGENTS.md, and (when Antigravity is
//   installed) ~/.gemini/config/rules/AGENTS.md, preserving all surrounding operator text and Orbit's
//   separate `codex-agents` block.
// - Opt out with ORBIT_PERSONAL_SYNC=off. Per-project rules/skills always take precedence over global ones.
// install.sh (step personal-sync) and `orbit update` (lib/adopt.mjs) both apply it.
import {
  existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, statSync, symlinkSync, unlinkSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { hasAntigravity } from './antigravity-plugin.mjs';

export const STEP_SKILLS = 'shared-skills';
export const STEP_RULES = 'personal-rules';
export const PERSONAL_BEGIN = '<!-- >>> orbit-personal (install.sh and orbit update manage this block) >>> -->';
export const PERSONAL_END = '<!-- <<< orbit-personal <<< -->';
export const PERSONAL_REL = join('.config', 'orbit', 'PERSONAL.md');
const PERSONAL_LABEL = '~/.config/orbit/PERSONAL.md';
const PLUGIN_SKILLS = fileURLToPath(new URL('../plugin/skills/', import.meta.url));

const countLine = (text, line) => text.split('\n').filter((l) => l === line).length;

/** Wrap personal rules content in Orbit's dedicated personal-rules markers, or null when blank. */
export function personalBlock(content) {
  const body = String(content ?? '').trim();
  if (!body) return null;
  return `${PERSONAL_BEGIN}\n${body}\n${PERSONAL_END}`;
}

/**
 * Pure marker-safe transform for personal rules in a provider's global instruction file.
 * Returns the updated file contents, or null if existing markers are malformed/unpaired.
 */
export function withPersonalBlock(text, block) {
  const begins = countLine(text, PERSONAL_BEGIN), ends = countLine(text, PERSONAL_END);
  if (begins > 1 || begins !== ends) return null;
  if (begins === 1) {
    const from = text.indexOf(PERSONAL_BEGIN), to = text.indexOf(PERSONAL_END, from);
    if (to < from) return null;
    if (block === null) {
      const before = text.slice(0, from).replace(/\n+$/, '');
      const after = text.slice(to + PERSONAL_END.length).replace(/^\n+/, '');
      if (!before && !after) return '';
      if (!before) return `${after}\n`;
      if (!after) return `${before}\n`;
      return `${before}\n\n${after}${after.endsWith('\n') ? '' : '\n'}`;
    }
    return text.slice(0, from) + block + text.slice(to + PERSONAL_END.length);
  }
  if (block === null) return text;
  if (!text) return `${block}\n`;
  return `${text}${text.endsWith('\n') ? '' : '\n'}\n${block}\n`;
}

/** Pure JSON merge for `~/.gemini/config/skills.json`, preserving existing `entries` and `inherits`. */
export function withSkillsEntry(raw, entryPath, resolvedPath) {
  let current = {};
  if (raw !== null && raw !== '') {
    try { current = JSON.parse(raw); } catch { return { ok: false, reason: 'invalid JSON' }; }
    if (!current || typeof current !== 'object' || Array.isArray(current)) {
      return { ok: false, reason: 'top-level value must be a JSON object' };
    }
  }
  if (current.entries !== undefined && !Array.isArray(current.entries)) {
    return { ok: false, reason: '`entries` must be an array' };
  }
  const existing = current.entries ?? [];
  const matches = (p) => typeof p === 'string' && (p === entryPath || (resolvedPath && p === resolvedPath));
  if (existing.some((e) => e && typeof e === 'object' && matches(e.path))) {
    return { ok: true, changed: false, text: raw ?? '' };
  }
  const next = { ...current, entries: [...existing, { path: entryPath }] };
  return { ok: true, changed: true, text: `${JSON.stringify(next, null, 2)}\n` };
}

/** Discover valid skill directories (`<dir>/SKILL.md`) under `<home>/.agents/skills`. */
export function discoverSharedSkills(home = homedir()) {
  return discoverSkills(join(home, '.agents', 'skills'));
}

export function discoverSkills(dir) {
  if (!existsSync(dir)) return [];
  const names = [];
  for (const name of readdirSync(dir).sort()) {
    try {
      if (statSync(join(dir, name, 'SKILL.md')).isFile()) names.push(name);
    } catch { /* not a skill directory */ }
  }
  return names;
}

/** Sync `~/.agents/skills/` into Claude Code (`~/.claude/skills/`) and Antigravity (`~/.gemini/config/skills.json`). */
export function sharedSkillsSteps({ check = false, home = homedir(), env = process.env } = {}) {
  if (env?.ORBIT_PERSONAL_SYNC === 'off') {
    return [{ status: 'ok', step: STEP_SKILLS, detail: 'skipped (ORBIT_PERSONAL_SYNC=off)' }];
  }
  const steps = [];
  const sourceDir = join(home, '.agents', 'skills');
  const claudeDir = join(home, '.claude', 'skills');
  const skills = discoverSharedSkills(home);
  const shipped = new Set(discoverSkills(PLUGIN_SKILLS));
  const claudeTargets = skills.filter((name) => !shipped.has(name));

  let linked = 0, wouldLink = 0, pruned = 0, wouldPrune = 0;

  for (const name of claudeTargets) {
    const src = join(sourceDir, name);
    const dst = join(claudeDir, name);
    let stat = null;
    try { stat = lstatSync(dst); } catch (e) { if (e.code !== 'ENOENT') { steps.push({ status: 'FAIL', step: STEP_SKILLS, detail: `could not inspect ~/.claude/skills/${name}: ${e.code}` }); continue; } }
    if (stat) {
      if (stat.isSymbolicLink() && readlinkSync(dst) === src) continue;
      steps.push({ status: 'manual', step: STEP_SKILLS, detail: `~/.claude/skills/${name} already exists and is not linked to ~/.agents/skills/${name}; move it aside to share it` });
      continue;
    }
    if (check) { wouldLink++; continue; }
    try {
      mkdirSync(claudeDir, { recursive: true });
      symlinkSync(src, dst);
      linked++;
    } catch (e) {
      steps.push({ status: 'FAIL', step: STEP_SKILLS, detail: `could not link ~/.claude/skills/${name}: ${e.code || e.message}` });
    }
  }

  // Prune dangling symlinks inside ~/.claude/skills/ that pointed into ~/.agents/skills/.
  if (existsSync(claudeDir)) {
    for (const name of readdirSync(claudeDir).sort()) {
      const dst = join(claudeDir, name);
      try {
        const st = lstatSync(dst);
        if (!st.isSymbolicLink()) continue;
        const target = readlinkSync(dst);
        if (!target.startsWith(sourceDir + sep)) continue;
        if (existsSync(dst)) continue;
        if (check) { wouldPrune++; continue; }
        unlinkSync(dst);
        pruned++;
      } catch { /* leave untouched */ }
    }
  }

  // Register ~/.agents/skills in ~/.gemini/config/skills.json when Antigravity is installed.
  let agyChanged = false, agyWould = false;
  if (hasAntigravity({ home, env }) && existsSync(sourceDir)) {
    const skillsFile = join(home, '.gemini', 'config', 'skills.json');
    let raw = null;
    try { raw = readFileSync(skillsFile, 'utf8'); } catch (e) {
      if (e.code !== 'ENOENT') {
        steps.push({ status: 'FAIL', step: STEP_SKILLS, detail: `could not read ~/.gemini/config/skills.json: ${e.code}` });
        raw = undefined;
      }
    }
    if (raw !== undefined) {
      const merged = withSkillsEntry(raw, '~/.agents/skills', resolve(sourceDir));
      if (!merged.ok) {
        steps.push({ status: 'manual', step: STEP_SKILLS, detail: `~/.gemini/config/skills.json cannot be updated (${merged.reason}): fix it yourself, then re-run` });
      } else if (merged.changed) {
        if (check) agyWould = true;
        else {
          try {
            mkdirSync(join(home, '.gemini', 'config'), { recursive: true });
            writeAtomic(skillsFile, merged.text, { mode: 0o644 });
            agyChanged = true;
          } catch (e) {
            steps.push({ status: 'FAIL', step: STEP_SKILLS, detail: `could not write ~/.gemini/config/skills.json: ${e.code || e.message}` });
          }
        }
      }
    }
  }

  const actions = [];
  if (check) {
    if (wouldLink) actions.push(`link ${wouldLink} skill${wouldLink === 1 ? '' : 's'} into ~/.claude/skills`);
    if (wouldPrune) actions.push(`prune ${wouldPrune} stale link${wouldPrune === 1 ? '' : 's'} from ~/.claude/skills`);
    if (agyWould) actions.push('register ~/.agents/skills in ~/.gemini/config/skills.json');
    if (actions.length) steps.unshift({ status: 'would', step: STEP_SKILLS, detail: actions.join('; ') });
  } else {
    if (linked) actions.push(`linked ${linked} skill${linked === 1 ? '' : 's'} into ~/.claude/skills`);
    if (pruned) actions.push(`pruned ${pruned} stale link${pruned === 1 ? '' : 's'} from ~/.claude/skills`);
    if (agyChanged) actions.push('registered ~/.agents/skills in ~/.gemini/config/skills.json');
    if (actions.length) steps.unshift({ status: 'set', step: STEP_SKILLS, detail: actions.join('; ') });
  }

  if (!steps.length) {
    const count = claudeTargets.length;
    steps.push({
      status: 'ok',
      step: STEP_SKILLS,
      detail: count
        ? `${count} shared skill${count === 1 ? '' : 's'} from ~/.agents/skills are synced`
        : 'no extra shared skills in ~/.agents/skills to sync',
    });
  }
  return steps;
}

/** Sync optional `~/.config/orbit/PERSONAL.md` into Claude, Codex, and Antigravity global instruction files. */
export function personalRulesSteps({ check = false, home = homedir(), env = process.env } = {}) {
  if (env?.ORBIT_PERSONAL_SYNC === 'off') {
    return [{ status: 'ok', step: STEP_RULES, detail: 'skipped (ORBIT_PERSONAL_SYNC=off)' }];
  }
  const source = join(home, PERSONAL_REL);
  let rawSource = null;
  try { rawSource = readFileSync(source, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') {
      return [{ status: 'ok', step: STEP_RULES, detail: `${PERSONAL_LABEL} not present (optional; skipping personal rules sync)` }];
    }
    return [{ status: 'FAIL', step: STEP_RULES, detail: `could not read ${PERSONAL_LABEL}: ${e.code}` }];
  }

  const block = personalBlock(rawSource);
  const targets = [
    { file: join(home, '.claude', 'CLAUDE.md'), label: '~/.claude/CLAUDE.md' },
    { file: join(home, '.codex', 'AGENTS.md'), label: '~/.codex/AGENTS.md', override: join(home, '.codex', 'AGENTS.override.md') },
  ];
  if (hasAntigravity({ home, env })) {
    targets.push({ file: join(home, '.gemini', 'config', 'rules', 'AGENTS.md'), label: '~/.gemini/config/rules/AGENTS.md' });
  }

  const steps = [];
  const changed = [], would = [];

  for (const t of targets) {
    if (t.override && existsSync(t.override)) {
      steps.push({ status: 'manual', step: STEP_RULES, detail: `~/.codex/AGENTS.override.md exists, so Codex ignores ${t.label}: copy ${PERSONAL_LABEL} into the override yourself, or remove it` });
      continue;
    }
    let text = '';
    try { text = readFileSync(t.file, 'utf8'); } catch (e) {
      if (e.code !== 'ENOENT') {
        steps.push({ status: 'FAIL', step: STEP_RULES, detail: `could not read ${t.label}: ${e.code}` });
        continue;
      }
    }
    const next = withPersonalBlock(text, block);
    if (next === null) {
      steps.push({ status: 'manual', step: STEP_RULES, detail: `${t.label} has ${countLine(text, PERSONAL_BEGIN)} personal begin and ${countLine(text, PERSONAL_END)} end markers: leave one pair (or none), then re-run` });
      continue;
    }
    if (next === text) continue;
    if (check) { would.push(t.label); continue; }
    try {
      mkdirSync(join(t.file, '..'), { recursive: true });
      writeAtomic(t.file, next, { mode: 0o644 });
      changed.push(t.label);
    } catch (e) {
      steps.push({ status: 'FAIL', step: STEP_RULES, detail: `could not write ${t.label}: ${e.code || e.message}` });
    }
  }

  if (check && would.length) {
    steps.unshift({ status: 'would', step: STEP_RULES, detail: `sync ${PERSONAL_LABEL} into ${would.join(', ')}` });
  } else if (!check && changed.length) {
    steps.unshift({ status: 'set', step: STEP_RULES, detail: `synced ${PERSONAL_LABEL} into ${changed.join(', ')}` });
  } else if (!steps.length) {
    steps.push({ status: 'ok', step: STEP_RULES, detail: `${PERSONAL_LABEL} is synced across ${targets.map((t) => t.label).join(', ')}` });
  }
  return steps;
}

/** Combined steps for `install.sh` and `orbit update`. */
export function personalSyncSteps({ check = false, home = homedir(), env = process.env } = {}) {
  return [
    ...sharedSkillsSteps({ check, home, env }),
    ...personalRulesSteps({ check, home, env }),
  ];
}

// install.sh: node lib/personal-sync.mjs [--check] prints "<status>\t<step>\t<detail>" lines.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.slice(2).includes('--check');
  for (const s of personalSyncSteps({ check })) {
    process.stdout.write(`${s.status}\t${s.step}\t${s.detail}\n`);
  }
}
