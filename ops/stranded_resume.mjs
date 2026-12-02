#!/usr/bin/env node
// Resume navigation consumes the detector, without changing what qualifies as stranded.
import { existsSync, closeSync, openSync, readFileSync, readSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanStranded, branchState } from './stranded_tasks.mjs';
import { ensureProjectEnv } from './project.mjs';
import { optionalProject } from '../plugin/lib/config.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { TEMPLATE_POINTER } from './templates.mjs';
import { YOLO_POINTER } from '../plugin/lib/autonomy.mjs';
import { mainCheckout, projectDir } from '../plugin/lib/claude-paths.mjs';
import { lastSessionReason, listTrees, owner, treeAt } from '../plugin/lib/worktree-owner.mjs';
import { codexTranscript } from '../chain/codex.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { backlogOf, readTasks, taskIdsIn } from './backlog_cli.mjs';
import { mirrorConversation, mirrorDir } from './mirror_dispatch.mjs';

/** The harnesses a resume may open: claude, codex, mirror, or antigravity (Gemini through agy). */
export const RESUME_ENGINES = Object.freeze(['claude', 'codex', 'mirror', 'antigravity']);

const clean = s => String(s ?? '').replace(/[\t\r\n\x1f\x1b]/g, ' ');
/** Observe local file availability before drawing; the row renderer itself only consumes facts. */
export function localTaskFiles(result) {
  return { ...result, tasks: result.tasks.map(t => ({ ...t,
    file: t.branches.filter(b => b.worktree).map(b => resolve(b.worktree, t.path)).find(existsSync) || null,
  })) };
}
export function resumeRows(result) {
  return result.tasks.map(t => {
    const file = t.file;
    return `${clean(t.id)}\t${clean(t.title)} · ${clean(t.path)} · ${t.branches.map(b => `${clean(b.branch)} (${clean(branchState(b))})`).join(', ')}\t${file && !/[\x00-\x1f\x7f]/.test(file) ? file : '__no_file__'}`;
  }).join('\n') || '__empty__\tNo tasks need landing.\t__no_file__';
}
export function resumeCandidate(result, id, branch) {
  const task = result.tasks.find(t => t.id === id);
  const candidate = task?.branches.find(b => b.branch === branch);
  if (!candidate) throw new Error('This task/branch is no longer stranded. Rescan before resuming.');
  return { ...task, ...candidate };
}
export function resumeBrief(task, dir) {
  const root = realpathSync(dir), file = task.path ? realpathSync(resolve(root, task.path)) : null;
  if (file && !file.startsWith(root + sep)) throw new Error('The task file is outside the selected worktree.');
  const project = optionalProject(root);
  const templates = builtinBacklog(project?.main ?? root, project?.backlog) ? `\n${TEMPLATE_POINTER}` : '';
  return `Continue ${file ? `the stranded backlog work ${task.id}: ${task.title || ''}` : `the existing worktree work: ${task.branch || 'detached HEAD'}`}.
Work only in ${dir}, on ${task.branch}. This worktree is explicitly assigned to you.
Task file: ${task.path || (task.records ? 'matching records listed below' : 'none selected; inspect the matching backlog record if there is one')}. Observed PR: ${task.pr ? `#${task.pr} open` : 'none known'}.
Read the repository rules first. Inspect existing changes and preserve uncommitted work; do not restart or reset it.
Finish or refine the task record and explain what remains to land it.
Opening this session grants no consent to commit, push, open or merge a PR. Ask the operator for landing consent according to the repository rules — unless \`orbit yolo rules\` prints rules, which approve it. ${YOLO_POINTER}${templates}

Current task record:
${file ? readFileSync(file, 'utf8') : task.records || 'No task record is associated with this worktree. Inspect its branch and existing changes to establish the next step.'}`;
}

/** Pick from already-read facts. A provider change or --fresh cannot reuse an incompatible conversation. */
export function resumeContext({ locked, conversation = null, handoff = null, engine = null, forceFresh = false }) {
  if (forceFresh) return { source: 'task' };
  const hold = owner({ main: false, locked: locked ?? null });
  if (hold.kind === 'session' && conversation && (!engine || engine === conversation.engine)) {
    // Codex's and Mirror's locks carry a launch time, not a conversation id: the conversation came from that harness's own records.
    const native = /^(codex|mirror|antigravity):(.*)$/.exec(hold.id);   // safety-allow: regular-expression match
    const id = native ? native[2] : hold.id;
    if ((id === conversation.session || (native && /^\d+$/.test(id))) && (!native || conversation.engine === native[1])) {
      return { source: 'conversation', ...conversation };
    }
  }
  return handoff?.trim() ? { source: 'handoff', handoff } : { source: 'task' };
}

const readableFile = file => {
  try {
    if (!statSync(file).isFile()) return false;
    const fd = openSync(file, 'r'); closeSync(fd);
    return true;
  } catch { return false; }
};

// A Claude session may start in a worktree subfolder. Its exact locked id is authoritative;
// search other project folders only when the normal root/main lookup misses, and reject copied duplicates.
function savedClaudeThread(id, root, main, env) {
  const primary = [...new Set([projectDir(root, env), projectDir(main, env)])];
  const direct = primary.map(d => join(d, `${id}.jsonl`)).find(readableFile);
  if (direct) return direct;
  const projects = resolve(projectDir(root, env), '..');
  try {
    const files = readdirSync(projects).map(d => join(projects, d, `${id}.jsonl`)).filter(readableFile);
    return files.length === 1 ? files[0] : null;
  } catch { return null; }
}

/** Read an exact saved thread for a recorded provider; shared spaces must never choose the newest thread. */
export function sessionConversation(session, { dir, main = mainCheckout(dir), engine, env = process.env } = {}) {
  if (!/^[A-Za-z0-9_-]+$/.test(session ?? '')) return null;
  const file = engine === 'claude' ? savedClaudeThread(session, dir, main, env)
    : engine === 'codex' ? codexTranscript(session, env) : null;
  return file && readableFile(file) ? { engine, session } : null;
}

// session_meta includes base instructions, so its first line can exceed the usual head buffer.
function rolloutMetadata(fd) {
  const chunk = Buffer.alloc(16_384), parts = [];
  for (let total = 0; total < 1_048_576;) {
    const size = readSync(fd, chunk, 0, chunk.length, null);
    if (!size) break;
    const end = chunk.subarray(0, size).indexOf(10);
    parts.push(Buffer.from(chunk.subarray(0, end < 0 ? size : end)));
    if (end >= 0) return JSON.parse(Buffer.concat(parts).toString('utf8'));
    total += size;
  }
  return null; // incomplete or oversized metadata cannot identify a saved thread
}

// Interactive Codex's legacy lock stores a timestamp, not a thread id. Resolve only root threads in this folder.
function savedCodexThread(dir, env, trees) {
  const root = env.OPS_CODEX_SESSIONS || join(env.CODEX_HOME || join(env.HOME || homedir(), '.codex'), 'sessions');
  let files;
  try { files = readdirSync(root, { recursive: true }); } catch { return null; }
  let best = null;
  for (const name of files) {
    if (!/(^|[\/])rollout-.*\.jsonl$/.test(name)) continue;
    const file = join(root, name);
    let fd;
    try {
      if (!statSync(file).isFile()) continue;
      fd = openSync(file, 'r');
      const meta = rolloutMetadata(fd);
      const p = meta?.payload;
      if (meta?.type !== 'session_meta' || !/^[0-9a-f-]{36}$/i.test(p?.id) || typeof p.cwd !== 'string' ||
          p.parent_thread_id || (typeof p.source === 'object' && p.source?.subagent) || treeAt(trees, realpathSync(p.cwd))?.path !== dir) continue;
      const at = statSync(file).mtimeMs;
      if (!best || at > best.at || (at === best.at && file > best.file)) best = { at, file, engine: 'codex', session: p.id };
    } catch { /* missing, unreadable or incomplete metadata cannot supply a conversation */ }
    finally { if (fd !== undefined) closeSync(fd); }
  }
  return best ? { engine: best.engine, session: best.session, file: best.file } : null;
}

function savedAntigravityRun(root, main, env) {
  const dispatchRoot = join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'dispatch');
  if (!existsSync(dispatchRoot)) return null;
  const matches = [];
  for (const name of readdirSync(dispatchRoot)) {
    const file = join(dispatchRoot, name, 'run.json');
    if (!existsSync(file)) continue;
    try {
      const r = JSON.parse(readFileSync(file, 'utf8'));
      if ((r.provider === 'antigravity' || r.launched?.harness === 'antigravity') && r.session && r.worktree && existsSync(r.worktree) && realpathSync(r.worktree) === root) {
        matches.push(r);
      }
    } catch { /* unreadable run */ }
  }
  const latest = matches.sort((a, b) => String(b.started ?? '').localeCompare(String(a.started ?? '')))[0];
  return latest ? { engine: 'antigravity', session: latest.session, run: latest.id } : null;
}

/** Read the selected worktree's saved sources without renaming its handoff or changing its lock. */
export function worktreeContext(dir, { engine = null, forceFresh = false, env = process.env, withAge = false, main: project = null, admin = null } = {}) {
  if (forceFresh) return resumeContext({ forceFresh });
  const root = realpathSync(dir), main = project || mainCheckout(root);
  const trees = listTrees(main), tree = treeAt(trees, root);
  const locked = tree && !tree.main && tree.locked === null ? lastSessionReason(admin || tree.path) : tree?.locked;
  const hold = owner(tree ? { ...tree, locked } : tree);
  let conversation = null, handoff = null, mirrorWhyNot = null;
  if (hold.kind === 'session') {
    const codex = hold.id.startsWith('codex:'), mirror = hold.id.startsWith('mirror:'), antigravity = hold.id.startsWith('antigravity:'), id = codex || mirror || antigravity ? hold.id.slice(hold.id.indexOf(':') + 1) : hold.id;
    if (mirror) {
      // Mirror's lock names no conversation; Orbit's own launch record does, checked against Mirror's store
      // (this worktree, this model). Nothing here reads the newest conversation.
      const found = mirrorConversation({ worktree: root, root: mirrorDir({ env, cwd: main }), env });
      if (found.ok) conversation = { ...found.conversation };
      else mirrorWhyNot = found.reason;
    } else if (antigravity) {
      conversation = savedAntigravityRun(root, main, env);
    } else if (codex && /^\d+$/.test(id)) conversation = savedCodexThread(root, env, trees);
    else if (/^[A-Za-z0-9_-]+$/.test(id)) {
      const claudeFile = !codex && savedClaudeThread(id, root, main, env);
      if (claudeFile) {
        conversation = { engine: 'claude', session: id, file: claudeFile };
      } else {
        const file = codexTranscript(id, env);
        if (file && readableFile(file)) conversation = { engine: 'codex', session: id, file };
        // A Morse-enrolled Codex session's lock names its run, not its thread: the worktree's saved thread is its conversation.
        else if (codex) conversation = savedCodexThread(root, env, trees);
      }
    }
  }
  if (conversation) {
    if (withAge && conversation.file) conversation.at = statSync(conversation.file).mtimeMs / 1000;
    if (!withAge) delete conversation.at;
    delete conversation.file;
  }
  // A Mirror resume continues that exact conversation or starts afresh on purpose: a lock Mirror holds whose
  // conversation cannot be verified refuses, rather than picking another conversation or another harness's.
  if (engine === 'mirror' && mirrorWhyNot !== null) throw new Error(`cannot resume the Mirror session in ${dir}: ${mirrorWhyNot}. Start fresh (R, or ctrl-f in BACKLOG) to begin a new conversation on the task record.`);
  try {
    const file = containedPath(projectDir(root, env), 'handoff.md');
    if (readableFile(file)) handoff = readFileSync(file, 'utf8');
  } catch { /* no readable handoff: use the task record */ }
  return resumeContext({ locked, conversation, handoff, engine });
}

/**
 * The argv the existing agent wrapper runs; callers retain its live-holder and landing-consent guards. For Mirror the
 * argv is the prompt alone: its interactive session takes none from the command line, so the shell hands the prompt
 * and the conversation (`session`, when the context is one) to ops/mirror_dispatch.mjs, which opens exactly that.
 */
export function resumeLaunch(task, dir, { engine = 'claude', ...options } = {}) {
  if (!RESUME_ENGINES.includes(engine)) throw new Error(`choose ${RESUME_ENGINES.join(', ')}`);
  const context = worktreeContext(dir, { engine, ...options });
  const brief = resumeBrief(task, dir);
  const prompt = context.source === 'handoff' ? `HANDOFF from the previous session:\n\n${context.handoff}\n\n${brief}` : brief;
  const args = context.source === 'conversation' && engine !== 'mirror'
    ? engine === 'antigravity'
      ? ['--resume', context.session]
      : [...(engine === 'claude' ? ['--resume'] : ['resume']), context.session, prompt]
    : [prompt];
  return { ...context, engine, args };
}

/** Resume a registered worktree even when it has no stranded task. Read matching built-in records only. */
export function worktreeLaunch(dir, options = {}) {
  const root = realpathSync(dir), main = mainCheckout(root), tree = treeAt(listTrees(main), root);
  if (!tree || tree.main || tree.path !== root) throw new Error('Select a registered linked worktree, not a heading or the main checkout.');
  const project = optionalProject(root);
  let records = '';
  if (builtinBacklog(project?.main || main, project?.backlog)) {
    const git = args => {
      const result = spawnSync('git', ['--no-optional-locks', '-C', root, ...args], { encoding: 'utf8' });
      if (result.status !== 0) throw new Error('Cannot read the selected worktree’s task records.');
      return result.stdout.split('\n').filter(Boolean);
    };
    const changed = new Set([...git(['diff', '--name-only', `origin/${project.base}...HEAD`]),
      ...git(['diff', '--name-only', 'HEAD']), ...git(['ls-files', '--others', '--exclude-standard'])]);
    const ids = new Set(taskIdsIn([tree.branch || '', basename(root), ...git(['log', '--format=%s%n%b', `origin/${project.base}..HEAD`])].join('\n')));
    const env = { ...options.env, ORBIT_BACKLOG_DIR: project.backlog.dir, ORBIT_BACKLOG_CLI: project.backlog.cli };
    records = readTasks(backlogOf(root, env)).filter(t => changed.has(t.rel) || ids.has(t.fm?.id))
      .map(t => `Task file: ${t.rel}\n${readFileSync(t.path, 'utf8')}`).join('\n\n');
  }
  return resumeLaunch({ branch: tree.branch, records }, root, options);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, repo, id, branch] = process.argv.slice(2);
  try {
    if (cmd === 'worktree-launch') console.log(JSON.stringify(worktreeLaunch(repo, { engine: id, forceFresh: process.argv.includes('--fresh') })));
    else if (cmd === 'launch') console.log(JSON.stringify(resumeLaunch(JSON.parse(readFileSync(repo, 'utf8')), id, { engine: branch, forceFresh: process.argv.includes('--fresh') })));
    else if (cmd === 'brief') console.log(resumeBrief(JSON.parse(readFileSync(repo, 'utf8')), id));
    else {
      ensureProjectEnv(repo);
      const result = scanStranded(repo);
      if (cmd === 'rows') console.log(resumeRows(localTaskFiles(result)));
      else if (cmd === 'candidates') {
        const task = result.tasks.find(t => t.id === id);
        if (!task) throw new Error('This row is not stranded. Use normal dispatch for landed tasks.');
        console.log(task.branches.map(b => `${clean(b.branch)}\t${clean(b.worktree || 'branch only')} · ${clean(branchState(b))}`).join('\n'));
      } else if (cmd === 'resolve') console.log(JSON.stringify(resumeCandidate(result, id, branch)));
      else throw new Error('usage: stranded_resume.mjs rows|candidates|resolve <repo> [id] [branch] | brief <record.json> <worktree> | launch <record.json> <worktree> <claude|codex|mirror> [--fresh] | worktree-launch <worktree> <claude|codex|mirror> [--fresh]');
    }
  } catch (e) { console.error(`resume: ${e.message}`); process.exitCode = 1; }
}
