// Saved idea notes carry exact conversation IDs; the shared brainstorm checkout owns no single thread.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { containedPath } from '../plugin/lib/paths.mjs';
import { readConfig, resolveConfig } from '../plugin/lib/config.mjs';
import { listTrees } from '../plugin/lib/worktree-owner.mjs';
import { slugOf } from './backlog_mint.mjs';
import { resumeContext, sessionConversation } from './stranded_resume.mjs';

const clean = s => String(s ?? '').replace(/[\t\r\n\x1f\x1b]/g, ' ');
const fields = ['Project', 'Provider', 'Session', 'Launch', 'Backlog worktree'];
const headerOf = text => text.split(/^## /m)[0];
const field = (text, name) => headerOf(text).match(new RegExp(`^${name}: (.*)$`, 'm'))?.[1]?.trim() ?? '';
const noteFile = (note, ideas) => containedPath(ideas, relative(resolve(ideas), resolve(note)));
const sessionId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** An argv-visible launch identity, also present before Codex records its real Session id. */
export function seedlingMarker({ main, topic, backlogWt, launch }) {
  return `[orbit-seedling:${Buffer.from(JSON.stringify({ main, topic: clean(topic), backlogWt, launch })).toString('base64url')}]`;
}

/** Immutable host launch facts supply the topic; editable notes are never ownership authority. */
export function liveSeedlingName({ args, cwd, main }) {
  const markers = [...String(args).matchAll(/\[orbit-seedling:([A-Za-z0-9_-]+)\]/g)];
  if (markers.length !== 1 || !main) return '';
  try {
    const identity = JSON.parse(Buffer.from(markers[0][1], 'base64url').toString('utf8'));
    const { topic, backlogWt, launch } = identity;
    if (identity.main !== main || typeof topic !== 'string' || topic !== clean(topic) ||
        typeof backlogWt !== 'string' || !backlogWt || !sessionId.test(launch ?? '')) return '';
    const config = readConfig(main);
    if (!config) return '';
    const { brainstorm } = resolveConfig(config, main);
    if (realpathSync(cwd) !== realpathSync(brainstorm)) return '';
    const slug = slugOf(topic), branch = `chore/mint-brainstorm-${slug}`;
    const trees = listTrees(main), tree = trees.find(t => t.path === backlogWt);
    if (!trees.some(t => t.path === realpathSync(brainstorm) && t.locked === 'ops brainstorm space')) return '';
    if (tree?.locked !== `orbit:brainstorm=${slug}` ||
        !(tree.branch === branch || new RegExp(`^${branch}-(?:[2-9]|[1-9][0-9]+)$`).test(tree.branch))) return '';
    return `brainstorm: ${topic}`;
  } catch { return ''; } // malformed identities, foreign projects and unregistered paths confer no ownership
}

// Resolve a contained parent once: nested Einstein notes and root-level idea notes use the same safe replacement.
function writeNote(file, text, ideas, root) {
  const parent = realpathSync(dirname(file));
  containedPath(root, relative(root, parent) || '.');
  const tmp = join(root, `.seedling-${randomUUID()}.tmp`);
  let created = false;
  try {
    writeFileSync(tmp, text, { flag: 'wx', mode: 0o600 });
    created = true;
    renameSync(tmp, join(parent, basename(file))); // replace a planted link beneath the pinned physical ideas root
  } finally { if (created) rmSync(tmp, { force: true }); }
}

/** Read a note only inside the configured ideas folder. Legacy notes without metadata still work. */
export function readSeedling({ note, ideas, main }) {
  const file = noteFile(note, ideas);
  if (!existsSync(file)) return null;
  const text = readFileSync(file, 'utf8'), project = field(text, 'Project');
  if (project && resolve(project) !== resolve(main)) throw new Error('This seedling belongs to another project.');
  const topic = clean(text.match(/^# (.+)$/m)?.[1] || basename(file, '.md').replace(/^\d{4}-\d{2}-\d{2}-/, ''));
  // A note is not authority to grant writes to an arbitrary folder. Reuse only a registered brainstorm tree.
  const path = field(text, 'Backlog worktree');
  const tree = path && listTrees(main).find(t => t.path === path && t.branch?.startsWith('chore/mint-brainstorm-') &&
    t.locked?.startsWith('orbit:brainstorm='));
  return { note: file, text, topic, provider: field(text, 'Provider'), session: field(text, 'Session'),
    launch: field(text, 'Launch'), backlogWt: tree && existsSync(tree.path) ? tree.path : '', at: statSync(file).mtimeMs };
}

/** Use unit 6's chooser, substituting the idea note for a worktree handoff. Never guess a shared-space thread. */
export function seedlingContext({ note, ideas, main, dir, engine = null, env = process.env, forceFresh = false }) {
  if (forceFresh) return { source: 'fresh' };
  const saved = readSeedling({ note, ideas, main });
  if (!saved) return { source: 'fresh' };
  const provider = saved.provider || 'claude';
  const conversation = sessionConversation(saved.session, { dir, main, engine: provider, env });
  const locked = `orbit:session=${provider === 'codex' ? 'codex:' : ''}${saved.session}`;
  const context = resumeContext({ locked, conversation, handoff: saved.text, engine });
  return { ...context, source: context.source === 'handoff' ? 'note' : context.source === 'task' ? 'fresh' : context.source };
}

/** Pure picker content: targets stay hidden in column 1, titles and resume sources in column 2. */
export function seedlingRows(notes) {
  return ['__new__\t＋ New seedling', ...notes.map(n => `${clean(n.note)}\t${clean(n.topic)} · ${n.source === 'conversation'
    ? `resume ${n.engine} conversation` : 'continue from note'}`)].join('\n');
}

export function recentSeedlings(options) {
  let names;
  try { names = readdirSync(options.ideas); } catch { return []; }
  return names.filter(n => n.endsWith('.md') && !n.includes('.socrates-') && !n.includes('.second-opinion-') && !n.endsWith('.changes.md')).flatMap(name => {
    try {
      const note = resolve(options.ideas, name), saved = readSeedling({ ...options, note });
      return saved ? [{ ...saved, ...seedlingContext({ ...options, note }) }] : [];
    } catch { return []; } // unrelated, unreadable or escaped notes are not picker candidates
  }).sort((a, b) => b.at - a.at || a.note.localeCompare(b.note)).slice(0, 20);
}

/** Add launch metadata without discarding the idea, verdict or other existing note content. */
export function writeSeedlingHeader({ note, ideas, main, topic, provider, session, launch, backlogWt = '' }) {
  const root = realpathSync(ideas);
  const file = noteFile(note, ideas);
  const saved = readSeedling({ note: file, ideas, main });
  const text = saved?.text || `# ${clean(topic)}\n\n`;
  const head = headerOf(text), body = text.slice(head.length);
  const kept = head.split('\n').filter(l => !fields.some(f => l.startsWith(`${f}: `))).join('\n');
  const lines = kept.split('\n');
  const metadata = [`Project: ${clean(main)}`, `Provider: ${provider}`, `Session: ${session || 'pending'}`,
    `Launch: ${launch}`, ...(backlogWt ? [`Backlog worktree: ${clean(backlogWt)}`] : [])];
  const titleAt = lines.findIndex(l => l.startsWith('# '));
  const frontEnd = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  lines.splice(titleAt >= 0 ? titleAt + 1 : frontEnd + 1, 0, '', ...metadata);
  writeNote(file, `${lines.join('\n').trimEnd()}\n\n${body}`, ideas, root);
}

/** Codex's existing notifier supplies its real thread ID after a turn; stale launches cannot replace it. */
export function recordSeedlingSession(payload, env = process.env) {
  if (payload?.type !== 'agent-turn-complete' || !/^[0-9a-f-]{36}$/i.test(payload['thread-id'] ?? '')) return;
  const root = realpathSync(env.ORBIT_SEEDLING_IDEAS);
  const file = noteFile(env.ORBIT_SEEDLING_NOTE, env.ORBIT_SEEDLING_IDEAS);
  const text = readFileSync(file, 'utf8');
  if (field(text, 'Provider') !== 'codex' || field(text, 'Launch') !== env.ORBIT_SEEDLING_LAUNCH) return;
  if (field(text, 'Session') === payload['thread-id']) return;
  const head = headerOf(text);
  writeNote(file, head.replace(/^Session: .*$/m, `Session: ${payload['thread-id']}`) + text.slice(head.length), env.ORBIT_SEEDLING_IDEAS, root);
}
