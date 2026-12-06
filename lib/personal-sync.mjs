// personal-sync.mjs: syncs Orbit's shipped plugin skills ($ORBIT/plugin/skills/* -> ~/.agents/skills/ and
// existing Router worker homes), machine-level shared skills (~/.agents/skills/), and optional personal rules
// (~/.config/orbit/PERSONAL.md) across Claude Code, Codex, and Antigravity.
// - Orbit skills: symlinks every $ORBIT/plugin/skills/<name> (with SKILL.md) into ~/.agents/skills/<name> and
//   into existing Router worker homes (~/.orbit/router/workers/{openai,google,google-sub}/.agents/skills/<name>,
//   plus registering <workerHome>/.agents/skills in <workerHome>/.gemini/config/skills.json for Antigravity
//   worker homes), pruning only stale symlinks whose target points inside $ORBIT/plugin/skills/.
// - Shared skills: Codex reads ~/.agents/skills/ natively; Orbit symlinks non-plugin skills into ~/.claude/skills/
//   and registers ~/.agents/skills in ~/.gemini/config/skills.json (when Antigravity is installed).
// - Personal rules: optional. When ~/.config/orbit/PERSONAL.md exists, Orbit syncs its contents between
//   dedicated `orbit-personal` markers into ~/.claude/CLAUDE.md, ~/.codex/AGENTS.md, and (when Antigravity is
//   installed) ~/.gemini/config/rules/AGENTS.md, preserving all surrounding operator text and Orbit's
//   separate `codex-agents` block.
// - Opt out with ORBIT_PERSONAL_SYNC=off. Per-project rules/skills always take precedence over global ones.
// install.sh (steps codex-skills, personal-sync) and `orbit update` (lib/adopt.mjs) both apply it.
import {
  existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync, symlinkSync, unlinkSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { hasAntigravity } from './antigravity-plugin.mjs';

export const STEP_ORBIT_SKILLS = 'codex-skills';
export const STEP_SKILLS = 'shared-skills';
export const STEP_RULES = 'personal-rules';
// Router worker homes that receive Orbit's shipped portable skills. A retired provider's home (DeepSeek) is left alone.
export const SKILL_WORKER_PROVIDERS = Object.freeze([
  Object.freeze({ name: 'openai', antigravity: false }),
  Object.freeze({ name: 'google', antigravity: true }),
  Object.freeze({ name: 'google-sub', antigravity: true }),
]);
export const PERSONAL_BEGIN = '<!-- >>> orbit-personal (install.sh and orbit update manage this block) >>> -->';
export const PERSONAL_END = '<!-- <<< orbit-personal <<< -->';
export const PERSONAL_REL = join('.config', 'orbit', 'PERSONAL.md');
const PERSONAL_LABEL = '~/.config/orbit/PERSONAL.md';
const DEFAULT_ORBIT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const pluginSkillsDir = (orbit = DEFAULT_ORBIT) => join(resolve(orbit), 'plugin', 'skills');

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

function isInsideDir(candidate, dir) {
  const rel = relative(dir, candidate);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

function isValidSkillDir(dir) {
  try { return statSync(join(dir, 'SKILL.md')).isFile(); } catch { return false; }
}

function canonical(p) {
  try { return realpathSync(p); } catch { return resolve(p); }
}

function syncOrbitSkillsHome({
  homeDir, homeLabel, skillsDir, labelPrefix, antigravity, shipped, skillsSourceDir, sourceRoots, check,
}) {
  const allLinks = shipped.map((name) => `${labelPrefix}/${name} to ${join(skillsSourceDir, name)}`);
  const toLink = [];
  const conflicts = [];
  const errors = [];

  for (const name of shipped) {
    const src = join(skillsSourceDir, name);
    const dst = join(skillsDir, name);
    const label = `${labelPrefix}/${name}`;
    let st = null;
    try { st = lstatSync(dst); } catch (e) {
      if (e.code !== 'ENOENT') {
        errors.push({ status: 'FAIL', step: STEP_ORBIT_SKILLS, detail: `could not inspect ${label}: ${e.code || e.message}` });
        continue;
      }
    }
    if (st) {
      if (st.isSymbolicLink() && (readlinkSync(dst) === src || (isValidSkillDir(dst) && canonical(dst) === canonical(src)))) continue;
      conflicts.push({
        status: 'manual',
        step: STEP_ORBIT_SKILLS,
        detail: `${label} already exists and is not this Orbit link; move it aside yourself to use Orbit's skill`,
      });
      continue;
    }
    toLink.push({ name, src, dst, label });
  }

  // Prune only stale symlinks whose target points inside $ORBIT/plugin/skills/ and no longer resolves to a valid skill.
  const toPrune = [];
  let entries = [];
  try {
    entries = readdirSync(skillsDir).sort();
  } catch (e) {
    if (e.code !== 'ENOENT' && !errors.length) {
      errors.push({ status: 'FAIL', step: STEP_ORBIT_SKILLS, detail: `could not read ${labelPrefix}: ${e.code || e.message}` });
    }
  }
  const shippedSet = new Set(shipped);
  for (const name of entries) {
    if (shippedSet.has(name)) continue;
    const dst = join(skillsDir, name);
    let st;
    try { st = lstatSync(dst); } catch { continue; }
    if (!st.isSymbolicLink()) continue;
    let linkTarget;
    try { linkTarget = readlinkSync(dst); } catch { continue; }
    const resolvedTarget = resolve(skillsDir, linkTarget);
    if (!sourceRoots.some((root) => isInsideDir(resolvedTarget, root))) continue;
    if (!isValidSkillDir(resolvedTarget)) {
      toPrune.push({ name, dst, label: `${labelPrefix}/${name}` });
    }
  }

  // Register <workerHome>/.agents/skills in <workerHome>/.gemini/config/skills.json for Antigravity worker homes.
  const manuals = [];
  let agyNeedsWrite = null;
  if (antigravity) {
    const skillsFile = join(homeDir, '.gemini', 'config', 'skills.json');
    const skillsFileLabel = `${homeLabel}/.gemini/config/skills.json`;
    let raw = null;
    try { raw = readFileSync(skillsFile, 'utf8'); } catch (e) {
      if (e.code !== 'ENOENT') {
        errors.push({ status: 'FAIL', step: STEP_ORBIT_SKILLS, detail: `could not read ${skillsFileLabel}: ${e.code || e.message}` });
        raw = undefined;
      }
    }
    if (raw !== undefined) {
      const merged = withSkillsEntry(raw, resolve(skillsDir), '~/.agents/skills');
      if (!merged.ok) {
        manuals.push({
          status: 'manual',
          step: STEP_ORBIT_SKILLS,
          detail: `${skillsFileLabel} cannot be updated (${merged.reason}): fix it yourself, then re-run`,
        });
      } else if (merged.changed) {
        agyNeedsWrite = { file: skillsFile, label: skillsFileLabel, text: merged.text };
      }
    }
  }

  // Preserve the directory untouched when a foreign file/folder/symlink occupies a shipped skill's slot.
  if (conflicts.length) {
    return [...conflicts, ...manuals, ...errors];
  }

  const needsWork = toLink.length > 0 || toPrune.length > 0 || Boolean(agyNeedsWrite);
  const steps = [];
  if (!needsWork) {
    if (!errors.length && !manuals.length) {
      const agySuffix = antigravity ? ` (registered in ${homeLabel}/.gemini/config/skills.json)` : '';
      steps.push({ status: 'ok', step: STEP_ORBIT_SKILLS, detail: `linked ${allLinks.join(' and ')}${agySuffix}` });
    }
    return [...steps, ...manuals, ...errors];
  }

  if (check) {
    const actions = [];
    if (toLink.length) actions.push(`link ${toLink.map((x) => `${x.label} to ${x.src}`).join(' and ')}`);
    if (toPrune.length) {
      actions.push(`prune ${toPrune.length} stale Orbit skill link${toPrune.length === 1 ? '' : 's'} (${toPrune.map((x) => x.label).join(', ')})`);
    }
    if (agyNeedsWrite) actions.push(`register ${resolve(skillsDir)} in ${agyNeedsWrite.label}`);
    steps.push({ status: 'would', step: STEP_ORBIT_SKILLS, detail: actions.join('; ') });
    return [...steps, ...manuals, ...errors];
  }

  const linked = [];
  const pruned = [];
  let agyWritten = false;

  if (toLink.length) {
    let dirOk = true;
    try { mkdirSync(skillsDir, { recursive: true }); } catch (e) {
      dirOk = false;
      errors.push({ status: 'FAIL', step: STEP_ORBIT_SKILLS, detail: `could not create ${labelPrefix}: ${e.code || e.message}` });
    }
    if (dirOk) {
      for (const item of toLink) {
        try {
          symlinkSync(item.src, item.dst);
          linked.push(item);
        } catch (e) {
          errors.push({ status: 'FAIL', step: STEP_ORBIT_SKILLS, detail: `could not link ${item.label} to ${item.src}: ${e.code || e.message}` });
        }
      }
    }
  }

  for (const item of toPrune) {
    try {
      unlinkSync(item.dst);
      pruned.push(item);
    } catch (e) {
      errors.push({ status: 'FAIL', step: STEP_ORBIT_SKILLS, detail: `could not prune stale link ${item.label}: ${e.code || e.message}` });
    }
  }

  if (agyNeedsWrite) {
    try {
      mkdirSync(dirname(agyNeedsWrite.file), { recursive: true });
      writeAtomic(agyNeedsWrite.file, agyNeedsWrite.text, { mode: 0o644 });
      agyWritten = true;
    } catch (e) {
      errors.push({ status: 'FAIL', step: STEP_ORBIT_SKILLS, detail: `could not write ${agyNeedsWrite.label}: ${e.code || e.message}` });
    }
  }

  const actions = [];
  if (linked.length) actions.push(`linked ${linked.map((x) => `${x.label} to ${x.src}`).join(' and ')}`);
  if (pruned.length) {
    actions.push(`pruned ${pruned.length} stale Orbit skill link${pruned.length === 1 ? '' : 's'} (${pruned.map((x) => x.label).join(', ')})`);
  }
  if (agyWritten) actions.push(`registered ${resolve(skillsDir)} in ${agyNeedsWrite.label}`);
  if (actions.length) steps.push({ status: 'set', step: STEP_ORBIT_SKILLS, detail: actions.join('; ') });
  return [...steps, ...manuals, ...errors];
}

/**
 * Idempotently sync Orbit's shipped `$ORBIT/plugin/skills/<name>` directories (with `SKILL.md`) into
 * `<home>/.agents/skills/` and into existing Router worker homes (`openai`, `google`, `google-sub`),
 * registering `<workerHome>/.agents/skills` in `<workerHome>/.gemini/config/skills.json` for Antigravity
 * worker homes and pruning only stale symlinks whose target points inside `$ORBIT/plugin/skills/`.
 */
export function orbitSkillsSteps({ check = false, home = homedir(), orbit = DEFAULT_ORBIT, env = process.env } = {}) {
  if (env?.ORBIT_PERSONAL_SYNC === 'off') {
    return [{ status: 'ok', step: STEP_ORBIT_SKILLS, detail: 'skipped (ORBIT_PERSONAL_SYNC=off)' }];
  }
  const skillsSourceDir = pluginSkillsDir(orbit);
  const shipped = discoverSkills(skillsSourceDir);
  if (!shipped.length) {
    if (check) {
      return [{
        status: 'would',
        step: STEP_ORBIT_SKILLS,
        detail: "link Orbit's plugin skills into ~/.agents/skills once the checkout includes them",
      }];
    }
    return [{ status: 'FAIL', step: STEP_ORBIT_SKILLS, detail: `no SKILL.md files under ${skillsSourceDir}` }];
  }

  const sourceRoots = [resolve(skillsSourceDir)];
  const realSource = canonical(skillsSourceDir);
  if (!sourceRoots.includes(realSource)) sourceRoots.push(realSource);

  const steps = [
    ...syncOrbitSkillsHome({
      homeDir: home,
      homeLabel: '~',
      skillsDir: join(home, '.agents', 'skills'),
      labelPrefix: '~/.agents/skills',
      antigravity: false,
      shipped,
      skillsSourceDir,
      sourceRoots,
      check,
    }),
  ];

  const seenHomes = new Set([canonical(home)]);
  for (const worker of SKILL_WORKER_PROVIDERS) {
    const workerHome = join(home, '.orbit', 'router', 'workers', worker.name);
    let isDir = false;
    try { isDir = statSync(workerHome).isDirectory(); } catch { isDir = false; }
    if (!isDir) continue;
    const key = canonical(workerHome);
    if (seenHomes.has(key)) continue;
    seenHomes.add(key);
    steps.push(...syncOrbitSkillsHome({
      homeDir: workerHome,
      homeLabel: `~/.orbit/router/workers/${worker.name}`,
      skillsDir: join(workerHome, '.agents', 'skills'),
      labelPrefix: `~/.orbit/router/workers/${worker.name}/.agents/skills`,
      antigravity: worker.antigravity,
      shipped,
      skillsSourceDir,
      sourceRoots,
      check,
    }));
  }

  return steps;
}

/** Sync `~/.agents/skills/` into Claude Code (`~/.claude/skills/`) and Antigravity (`~/.gemini/config/skills.json`). */
export function sharedSkillsSteps({ check = false, home = homedir(), orbit = DEFAULT_ORBIT, env = process.env } = {}) {
  if (env?.ORBIT_PERSONAL_SYNC === 'off') {
    return [{ status: 'ok', step: STEP_SKILLS, detail: 'skipped (ORBIT_PERSONAL_SYNC=off)' }];
  }
  const steps = [];
  const sourceDir = join(home, '.agents', 'skills');
  const claudeDir = join(home, '.claude', 'skills');
  const skills = discoverSharedSkills(home);
  const shipped = new Set(discoverSkills(pluginSkillsDir(orbit)));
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
export function personalSyncSteps({ check = false, home = homedir(), orbit = DEFAULT_ORBIT, env = process.env } = {}) {
  return [
    ...sharedSkillsSteps({ check, home, orbit, env }),
    ...personalRulesSteps({ check, home, env }),
  ];
}

// install.sh:
//   node lib/personal-sync.mjs --orbit-skills [--check] [orbit]  -> "<status>\t<step>\t<detail>" lines
//   node lib/personal-sync.mjs [--check] [orbit]                 -> "<status>\t<step>\t<detail>" lines
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const orbitSkills = args.includes('--orbit-skills');
  const positional = args.filter((a) => a !== '--check' && a !== '--orbit-skills');
  const orbit = positional[0] || DEFAULT_ORBIT;
  const steps = orbitSkills ? orbitSkillsSteps({ check, orbit }) : personalSyncSteps({ check, orbit });
  for (const s of steps) {
    process.stdout.write(`${s.status}\t${s.step}\t${s.detail}\n`);
  }
}
