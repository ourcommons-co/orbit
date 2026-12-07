// pm-guard.mjs: cross-harness fail-closed PreToolUse guard for interactive Orbit PM sessions
// (active strictly when ORBIT_SESSION_ROLE === 'pm'). Shared by Claude Code, Codex, and Antigravity.
//
// Preserves full view access (skills, web, browser, read-only DB/MCPs, gh, ps, orbit pm CLI)
// while hard-blocking:
//   1. File writes/edits outside <ideas>/ or to non-.md files. The one other place: an Antigravity session's own
//      plan artifacts, top-level .md files in <home>/.gemini/antigravity-cli/brain/<conversationId>/, when the hook
//      passes a valid UUID conversationId (antigravityArtifactAllowed).
//   2. Direct file reads of secret/credential paths (~/.ssh, ~/.aws, .env*, auth files, keychains)
//   3. Direct git/PR mutations (git commit/push/worktree add/branch create, gh pr create)
//   4. PR merges, unless the main checkout's .orbit/config.json sets pm.allowMerge: true; a merge with --admin or
//      --bypass (which skips the base branch's required checks) is refused even then.
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { resolvePath } from './installed.mjs';
import { loadProject, mainCheckout, pmAuthority, pmAuthorityOf } from './config.mjs';

export const PM_EDIT_TOOLS = new Set([
  'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'apply_patch',
  'write_file', 'edit_file', 'write_to_file', 'replace_file_content', 'multi_replace_file_content',
]);
export const PM_READ_TOOLS = new Set(['Read', 'read_file', 'view_file']);
export const PM_SHELL_TOOLS = new Set(['Bash', 'run_command']);

const SECRET_REL_PATHS = [
  '.ssh',
  '.aws',
  '.netrc',
  join('.claude', '.credentials.json'),
  join('.codex', 'auth.json'),
  join('Library', 'Keychains'),
];

// agy's file-based Google sign-in, in whichever home holds it (a subscription worker home's, under ~/.orbit/router).
const SECRET_NAMES = new Set(['antigravity-oauth-token']);

const ENV_TEMPLATE_RE = /^\.env\.(?:example|sample|template|dist)$/i;
const ENV_SECRET_RE = /^\.env(?:\..+)?$/i;

// Direct git/PR mutation commands blocked in the PM shell; tasks land via `orbit pm mint` or workers.
const PM_DIRECT_MUTATIONS = [
  { re: /(?:^|[;&|(\n]\s*)(?:\S+\/)?git(?:\s+-[^\s]+(?:\s+[^\s]+)?)*\s+commit\b/, why: 'direct `git commit` is disabled in PM sessions; use `orbit pm mint` for backlog tasks or dispatch a worker for code' },
  { re: /(?:^|[;&|(\n]\s*)(?:\S+\/)?git(?:\s+-[^\s]+(?:\s+[^\s]+)?)*\s+push\b/, why: 'direct `git push` is disabled in PM sessions; use `orbit pm mint` for backlog tasks' },
  { re: /(?:^|[;&|(\n]\s*)(?:\S+\/)?git(?:\s+-[^\s]+(?:\s+[^\s]+)?)*\s+worktree\s+add\b/, why: 'direct `git worktree add` is disabled in PM sessions; `orbit pm mint` manages disposable mint worktrees' },
  { re: /(?:^|[;&|(\n]\s*)(?:\S+\/)?git(?:\s+-[^\s]+(?:\s+[^\s]+)?)*\s+(?:checkout\s+-b|switch\s+-c)\b/, why: 'creating branches directly is disabled in PM sessions' },
  { re: /(?:^|[;&|(\n]\s*)(?:\S+\/)?gh\s+pr\s+create\b/, why: 'direct `gh pr create` is disabled in PM sessions; use `orbit pm mint` to publish tasks or dispatch a worker for code' },
  { re: /(?:^|[;&|(\n]\s*)(?:\S+\/)?gh\s+api\b[^;&|\n]*\/pulls\/[^/\s]+\/merge\b/, why: 'merging through `gh api` is disabled in PM sessions; use `gh pr merge` where pm.allowMerge allows it' },
];

// A PR merge: allowed only under pm.allowMerge, and never one that bypasses the base branch's required checks.
const PM_MERGE = /(?:^|[;&|(\n]\s*)(?:\S+\/)?gh\s+pr\s+merge\b/;
const PM_MERGE_BYPASS = /(?:^|\s)--(?:admin|bypass)(?:[=\s]|$)/;

const inside = (target, dir) => target === dir || target.startsWith(dir + sep);

/** All absolute credential paths denied to PM file reads. */
export function pmSecretPaths({ home = homedir(), env = process.env } = {}) {
  const bases = SECRET_REL_PATHS.map((rel) => join(home, rel));
  const ghDirs = [join(home, '.config', 'gh')];
  if (env.GH_CONFIG_DIR && isAbsolute(env.GH_CONFIG_DIR)) ghDirs.push(resolve(env.GH_CONFIG_DIR));
  if (env.XDG_CONFIG_HOME && isAbsolute(env.XDG_CONFIG_HOME)) ghDirs.push(resolve(env.XDG_CONFIG_HOME, 'gh'));
  const all = [...bases, ...ghDirs];
  return [...new Set(all.flatMap((p) => {
    try { return [resolve(p), resolvePath(p)]; } catch { return [resolve(p)]; }
  }))];
}

/** True when `target` resolves to a denied credential file or `.env*` secret file. */
export function isSecretPath(target, { cwd = process.cwd(), home = homedir(), env = process.env } = {}) {
  if (typeof target !== 'string' || !target.trim()) return false;
  const expanded = target.startsWith('~/') ? join(home, target.slice(2)) : target;
  let resolved;
  try { resolved = resolvePath(expanded, cwd); } catch { return true; } // fail closed on unreadable paths
  for (const name of [basename(expanded), basename(resolved)]) {
    if (ENV_SECRET_RE.test(name) && !ENV_TEMPLATE_RE.test(name)) return true;
    if (SECRET_NAMES.has(name)) return true;
  }
  const secrets = pmSecretPaths({ home, env });
  return secrets.some((s) => inside(resolved, s));
}

/** Resolve the PM session's allowed ideas root (explicit arg > ORBIT_PM_IDEAS > ORBIT_IDEAS > project config). */
export function pmIdeasRoot({ ideas = null, cwd = process.cwd(), env = process.env } = {}) {
  const candidate = ideas || env.ORBIT_PM_IDEAS || env.ORBIT_IDEAS || (() => {
    const main = mainCheckout(cwd);
    if (!main) return null;
    try { return loadProject(main).ideas; } catch { return null; }
  })();
  if (!candidate) return null;
  try { return resolvePath(candidate); } catch { return null; }
}

const CONVERSATION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * True when `target` is a top-level .md file in this Antigravity conversation's own artifact folder,
 * <home>/.gemini/antigravity-cli/brain/<conversationId>/<file>.md, where Antigravity's /plan writes
 * implementation_plan.md and walkthrough.md. Nothing else: no other conversation's folder, no subfolder
 * (.system_generated/, scratch/), no other extension, no symlink resolving out, and no conversation folder
 * that is itself a symlink. An absent or non-UUID conversationId (Claude and Codex pass none) allows nothing.
 */
export function antigravityArtifactAllowed(target, { cwd = process.cwd(), home = homedir(), conversationId = null } = {}) {
  if (typeof conversationId !== 'string' || !CONVERSATION_ID_RE.test(conversationId)) return false;
  if (typeof target !== 'string' || !target.trim()) return false;
  try {
    const brain = resolvePath(join(home, '.gemini', 'antigravity-cli', 'brain'));
    const dir = resolvePath(join(home, '.gemini', 'antigravity-cli', 'brain', conversationId));
    if (dir !== join(brain, conversationId)) return false;
    const real = resolvePath(target, cwd);
    return dirname(real) === dir && /\.md$/i.test(basename(target)) && /\.md$/i.test(basename(real));
  } catch { return false; }
}

/**
 * Check whether one file edit target is a .md file inside the PM's allowed ideas folder, or (Antigravity only,
 * given its conversationId) a plan artifact of the session's own conversation.
 */
export function pmEditAllowed(target, { cwd = process.cwd(), ideas = null, env = process.env, home = homedir(), conversationId = null } = {}) {
  if (typeof target !== 'string' || !target.trim()) {
    return { ok: false, why: 'PM guard: file edit names no path' };
  }
  if (antigravityArtifactAllowed(target, { cwd, home, conversationId })) return { ok: true };
  const root = pmIdeasRoot({ ideas, cwd, env });
  if (!root) {
    return { ok: false, why: 'PM guard: cannot resolve the ideas folder; refusing file write' };
  }
  let real;
  try { real = resolvePath(target, cwd); } catch {
    return { ok: false, why: `PM guard: cannot safely resolve ${target}` };
  }
  if (!inside(real, root)) {
    return { ok: false, why: `PM guard: ${target} is outside the ideas folder (${root}). PM sessions write Markdown notes in ideas/ only; use \`orbit pm mint\` to create backlog tasks or dispatch a worker for code changes.` };
  }
  if (!/\.md$/i.test(basename(target)) || !/\.md$/i.test(basename(real))) {
    return { ok: false, why: `PM guard: ${target} is not a .md file; PM sessions write Markdown notes only.` };
  }
  return { ok: true };
}

/**
 * Judge a normalized PreToolUse hook event in a PM session.
 * Returns a string denial reason to block, or null to allow.
 * Outside `ORBIT_SESSION_ROLE === 'pm'`, always returns null immediately.
 */
export function judgePm({ tool, targets = [], readPath = '', command = '', cwd = process.cwd(), conversationId = null }, { ideas = null, home = homedir(), env = process.env, pm = null } = {}) {
  if (env?.ORBIT_SESSION_ROLE !== 'pm') return null;

  if (PM_EDIT_TOOLS.has(tool)) {
    if (!targets.length) return 'PM guard: edit tool provided no target path';
    for (const target of targets) {
      const verdict = pmEditAllowed(target, { cwd, ideas, env, home, conversationId });
      if (!verdict.ok) return verdict.why;
    }
    return null;
  }

  if (PM_READ_TOOLS.has(tool)) {
    if (readPath && isSecretPath(readPath, { cwd, home, env })) {
      return `PM guard: reading credential or secret file ${readPath} is denied in PM sessions.`;
    }
    return null;
  }

  if (PM_SHELL_TOOLS.has(tool)) {
    const cmd = String(command ?? '');
    for (const rule of PM_DIRECT_MUTATIONS) {
      if (rule.re.test(cmd)) return `PM guard: ${rule.why}`;
    }
    if (PM_MERGE.test(cmd)) {
      if (PM_MERGE_BYPASS.test(cmd)) return 'PM guard: `gh pr merge --admin`/`--bypass` skips the required checks (ci-ok) and is refused in PM sessions, whatever pm.allowMerge says';
      // Read from the main checkout's config only (pmAuthority), so a feature worktree cannot raise it.
      const authority = pm ? pmAuthorityOf(pm) : pmAuthority(cwd, { home });
      if (!authority.allowMerge) return "PM guard: `gh pr merge` is disabled in PM sessions unless the main checkout's .orbit/config.json sets pm.allowMerge: true";
    }
    return null;
  }

  return null;
}

/**
 * Claude Code read-only + wide-open web/browser + ideas-Markdown permission allowlist for `orbit pm`, plus the
 * dispatch, drain and merge commands of each pm authority flag that is true (`pm`, the main checkout's `pm` block).
 */
export function pmClaudeAllow(ideas, pm = null) {
  const ideasRule = ideas ? [`Edit(/${ideas}/**)`, `Write(/${ideas}/**)`] : [];
  const authority = pmAuthorityOf(pm);
  return [
    ...(authority.allowDispatch ? ['Bash(orbit dispatch * --headless*)', 'Bash(orbit dispatch status*)'] : []),
    ...(authority.allowDrain ? ['Bash(orbit drain *)'] : []),
    ...(authority.allowMerge ? ['Bash(gh pr merge *)'] : []),
    'Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch(domain:*)', 'Skill', 'Agent',
    ...ideasRule,
    'Bash(orbit pm status*)',
    'Bash(orbit pm health*)',
    'Bash(orbit pm orbit-info*)',
    'Bash(orbit pm mints*)',
    'Bash(orbit pm pulse*)',
    'Bash(orbit pm notebook*)',
    'Bash(orbit pm critique*)',
    'Bash(orbit socrates panel*)',
    'Bash(orbit status*)',
    'Bash(orbit backlog list*)',
    'Bash(orbit backlog ready*)',
    'Bash(orbit backlog show*)',
    'Bash(orbit backlog blockers*)',
    'Bash(orbit backlog unblockers*)',
    'Bash(orbit backlog map*)',
    'Bash(orbit backlog delivery-map*)',
    'Bash(orbit backlog refresh --summary*)',
    'Bash(orbit drain *--check*)',
    'Bash(orbit pr audit*)',
    'Bash(orbit land status*)',
    'Bash(orbit wt clean -n*)',
    'Bash(orbit wt footprint*)',
    'Bash(orbit einstein scan*)',
    'Bash(orbit version*)',
    'Bash(orbit config get*)',
    'Bash(orbit config check*)',
    'Bash(orbit yolo status*)',
    'Bash(orbit maintain status*)',
    'Bash(git status*)',
    'Bash(git log*)',
    'Bash(git diff*)',
    'Bash(git show*)',
    'Bash(git branch*)',
    'Bash(gh pr list*)',
    'Bash(gh pr view*)',
    'Bash(gh run list*)',
    'Bash(gh run view*)',
    'Bash(gh issue list*)',
    'Bash(gh issue view*)',
  ];
}

/** Claude Code Read deny rules for secret files in PM sessions. */
export function pmClaudeDeny({ home = homedir(), env = process.env } = {}) {
  const staticDenies = [
    '~/.ssh', '~/.aws', '~/.netrc', '~/**/.env*', '**/.env*',
    '~/.claude/.credentials.json', '~/.codex/auth.json', '~/Library/Keychains', '~/.config/gh',
  ];
  const dynamic = [];
  for (const dir of [env.GH_CONFIG_DIR, env.XDG_CONFIG_HOME && join(env.XDG_CONFIG_HOME, 'gh')].filter(Boolean)) {
    if (isAbsolute(dir)) dynamic.push(`/${resolve(dir)}`);
  }
  return [...new Set([...staticDenies, ...dynamic])].map((p) => `Read(${p})`);
}
