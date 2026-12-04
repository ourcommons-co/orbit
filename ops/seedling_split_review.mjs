// Host review of an ordinary saved Seedling. The two short transactions bracket
// the operator's decision. No lock or editable note is held open across the picker.
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { isMain } from '../lib/is-main.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { resolvePath } from '../plugin/lib/installed.mjs';
import { listTrees } from '../plugin/lib/worktree-owner.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { readSeedling } from './seedling.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const digestOf = snapshot => hash(JSON.stringify(snapshot));
const controls = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;
const plain = text => typeof text === 'string' && text.trim() && !controls.test(text);
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value) && plain(value);
const fixed = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key));
const draftKeys = ['project', 'proposal', 'revision', 'checkout', 'decisions', 'concurrency', 'children'];
const childKeys = ['id', 'name', 'provider', 'scope', 'exclude', 'output'];

export function parseSplitDraft(markdown) {
  const blocks = [...markdown.matchAll(/^```seedling-split\r?\n([\s\S]*?)^```[ \t]*\r?$/gm)];
  if (blocks.length !== 1) throw new Error('Expected one fenced seedling-split JSON block in the root parent note.');
  if (Buffer.byteLength(blocks[0][1]) > 65536) throw new Error('The split proposal exceeds 64 KiB.');
  let draft;
  try { draft = JSON.parse(blocks[0][1]); } catch { throw new Error('Invalid seedling-split JSON.'); }
  if (!fixed(draft, draftKeys)) throw new Error('Expected the fixed root proposal fields. Send child subdivisions to the root parent for fresh review.');
  const { project, proposal, revision, checkout, decisions, concurrency, children } = draft;
  if (!plain(project) || !id(proposal) || !Number.isSafeInteger(revision) || revision < 1 ||
      !plain(checkout) || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(checkout)) throw new Error('Invalid project, proposal ID, revision or full checkout SHA.');
  if (!Array.isArray(decisions) || !decisions.every(plain)) throw new Error('Expected a list of single-line shared decisions.');
  if (!Array.isArray(children) || !children.length || concurrency !== children.length) throw new Error('Concurrency must equal the complete nonempty roster size.');
  const seen = new Set();
  const roster = children.map(child => {
    if (!fixed(child, childKeys) || !childKeys.every(key => plain(child[key])) ||
        !id(child.id) || !['claude', 'codex'].includes(child.provider)) throw new Error('Incomplete or unsafe child assignment.');
    if (seen.has(child.id)) throw new Error('Duplicate child ID.');
    seen.add(child.id);
    return Object.fromEntries(childKeys.map(key => [key, child[key]]));
  });
  return { project, proposal, revision, checkout, decisions, concurrency, children: roster };
}

function location(main, note) {
  const project = loadProject(main);
  const root = realpathSync(main), ideas = realpathSync(project.ideas);
  note = resolve(note);
  if (!plain(ideas) || root !== project.main || dirname(note) !== resolve(project.ideas) || !note.endsWith('.md') ||
      !plain(note) || !lstatSync(note).isFile()) throw new Error('Select the saved root parent in its project. Return child subdivisions to that parent.');
  note = join(ideas, basename(note));
  const directory = join(root, '.orbit', 'seedling-splits');
  const file = join(directory, hash(note) + '.json');
  const writeRoots = [ideas];
  if (project.backlog) {
    for (const tree of listTrees(root)) {
      if (tree.branch?.startsWith('chore/mint-brainstorm-')) writeRoots.push(resolvePath(join(tree.path, project.backlog.dir)));
    }
  }
  if (resolvePath(file) !== file || writeRoots.some(path => file.startsWith(join(path, sep)))) {
    throw new Error('Split review needs host state outside the session write roots.');
  }
  // A replacement checkout at the same pathname cannot inherit the former project's consent.
  const git = statSync(join(root, '.git'), { bigint: true });
  const binding = hash(JSON.stringify([root, String(git.dev), String(git.ino), String(git.birthtimeNs)]));
  return { project: root, ideas, note, file, binding };
}

/** The parent's launch ledger, or null. One that names another parent or project is refused, never adopted. */
export function readLaunch(ctx) {
  let text;
  try { text = readFileSync(ctx.file.replace(/\.json$/, '.launch.json'), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  const ledger = JSON.parse(text);
  if (ledger.schema !== 1 || ledger.binding !== ctx.binding || ledger.note !== ctx.note || !Array.isArray(ledger.waves)) {
    throw new Error('The split launch ledger belongs to a different parent or project.');
  }
  return ledger;
}

function readLedger(ctx) {
  let data;
  try { data = readFileSync(ctx.file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  const ledger = JSON.parse(data);
  if (ledger.schema !== 1 || ledger.binding !== ctx.binding || ledger.note !== ctx.note ||
      !id(ledger.parent) || !Array.isArray(ledger.versions) || !ledger.versions.length) throw new Error('Split ledger belongs to a different parent or project, or is incomplete.');
  const current = ledger.versions.at(-1);
  if (current.snapshot?.project !== ctx.project || current.snapshot.parent !== ledger.parent ||
      current.digest !== digestOf(current.snapshot)) throw new Error('Invalid stored split snapshot.');
  return ledger;
}
const save = (ctx, ledger) => writeAtomic(ctx.file, JSON.stringify(ledger, null, 2) + '\n');

/** The parent's host-state location and its review ledger, for admission (ops/seedling_split_launch.mjs). */
export { location as splitLocation, readLedger as readSplitLedger };

/** Resolve only the current approved receipt, from host state. Admission must
 * share the review lock when checking this and reserving its starts. */
export function approvedSplit(main, note, receipt) {
  const current = readLedger(location(main, note))?.versions.at(-1);
  if (!receipt || current?.state !== 'approved' || current.receipt !== receipt) return null;
  return current.snapshot;
}

function stage(ctx) {
  const saved = readSeedling({ main: ctx.project, ideas: ctx.ideas, note: ctx.note });
  const draft = parseSplitDraft(saved.text);
  if (draft.project !== ctx.project) throw new Error('Proposal belongs to another project.');
  const commit = spawnSync('git', ['-C', ctx.project, 'rev-parse', '--verify', draft.checkout + '^{commit}'], { encoding: 'utf8' });
  if (commit.status !== 0 || commit.stdout.trim() !== draft.checkout) throw new Error('The pinned commit is unavailable in this project.');
  const ledger = readLedger(ctx) ?? { schema: 1, binding: ctx.binding, note: ctx.note, parent: randomUUID(), versions: [] };
  const snapshot = { ...draft, parent: ledger.parent }, digest = digestOf(snapshot);
  const last = ledger.versions.at(-1);
  if (last) {
    if (last.digest === digest) return { shown: last, previous: ledger.versions.at(-2)?.snapshot };
    if (last.snapshot.proposal !== draft.proposal || draft.revision <= last.snapshot.revision) {
      throw new Error(`Keep the parent proposal ID and submit a revision above ${last.snapshot.revision} to change the roster.`);
    }
    if (['pending', 'approved'].includes(last.state)) last.state = 'superseded';
  }
  const version = { snapshot, digest, state: 'pending', receipt: null };
  ledger.versions.push(version);
  save(ctx, ledger);
  return { shown: version, previous: last?.snapshot };
}

function changes(previous, next) {
  if (!previous) return [];
  const lines = [`Changes since revision ${previous.revision}`];
  const compare = (label, before, after) => {
    if (JSON.stringify(before) !== JSON.stringify(after)) lines.push(`  ${label}: ${JSON.stringify(before)} → ${JSON.stringify(after)}`);
  };
  for (const key of ['checkout', 'decisions', 'concurrency']) compare(key, previous[key], next[key]);
  compare('roster IDs', previous.children.map(c => c.id), next.children.map(c => c.id));
  const old = new Map(previous.children.map(c => [c.id, c]));
  for (const child of next.children) {
    const before = old.get(child.id);
    if (before) for (const key of childKeys.slice(1)) compare(child.id + ' ' + key, before[key], child[key]);
  }
  return lines;
}

function picker(ctx, shown, previous) {
  const s = shown.snapshot;
  const rows = [
    `Project: ${s.project}`, `Root parent: ${s.parent} · ${ctx.note}`, `Proposal: ${s.proposal} · revision ${s.revision}`,
    `Pinned checkout: ${s.checkout}`, `Snapshot: ${shown.digest}`, `Shared decisions (${s.decisions.length})`,
    ...s.decisions.map(d => '  ' + JSON.stringify(d)), `Children: ${s.children.length} · requested concurrently: ${s.concurrency}`,
    'Capacity: unchecked until admission · seats reserved: 0',
    ...s.children.flatMap(c => [`Child ${c.id} · ${JSON.stringify(c.name)} · ${c.provider}`, `  Scope: ${JSON.stringify(c.scope)}`,
      `  Exclusions: ${JSON.stringify(c.exclude)}`, `  Expected output: ${JSON.stringify(c.output)}`]),
    ...changes(previous, s),
  ];
  const approved = shown.state === 'approved';
  const header = approved ? `Approved · receipt ${shown.receipt}` : 'Review every assignment before approving the roster.';
  const keys = approved ? 'esc return,ctrl-d revoke approval' : 'ctrl-y approve all,ctrl-d decline,esc cancel';
  // Only fzf's host-generated key line is interpreted. Selection text is inert.
  const r = spawnSync('bash', ['-c', '. "$0" && ops_fzf "$@"', join(import.meta.dirname, 'fzf_style.sh'),
    '--mode', 'view', '--title', 'Seedling split review', '--header', header, '--keys', keys, '--',
    '--no-sort', '--wrap', '--expect=ctrl-y,ctrl-d', '--bind=enter:ignore'],
  { input: rows.join('\n') + '\n', encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] });
  if (r.error || (r.status !== 0 && r.status !== 1 && r.status !== 130)) throw new Error('Split review closed without a decision.');
  const key = r.status === 0 ? r.stdout.split('\n')[0] : '';
  return key === 'ctrl-y' ? 'approved' : key === 'ctrl-d' ? 'declined' : 'cancelled';
}

function review(main, note) {
  const ctx = location(main, note);
  const lock = ctx.file + '.lock';
  const { shown, previous } = withLock(lock, () => stage(ctx));
  if (['cancelled', 'declined'].includes(shown.state)) return `Split ${shown.state}. Stage a higher revision for fresh review.`;
  const choice = picker(ctx, shown, previous);
  return withLock(lock, () => {
    const now = location(main, note);
    if (now.file !== ctx.file || now.binding !== ctx.binding) throw new Error('The parent or project changed during review.');
    const ledger = readLedger(now), current = ledger?.versions.at(-1);
    if (current?.digest !== shown.digest) throw new Error('This review is stale. Review the current revision.');
    if (current.state === 'approved' && (choice === 'approved' || (choice === 'cancelled' && shown.state === 'approved'))) {
      return `Approved split proposal receipt ${current.receipt}`;
    }
    if (current.state !== shown.state) throw new Error('Another host review already decided this version.');
    if (choice === 'approved') {
      current.approvedAt = new Date().toISOString();
      // Keep the parent's registered tree even if the editable note later loses its header.
      ledger.worktree ??= readSeedling({ main: now.project, ideas: now.ideas, note: now.note }).backlogWt || null;
    }
    current.state = choice;
    current.receipt = choice === 'approved' ? randomUUID() : null;
    save(now, ledger);
    return current.receipt ? `Approved split proposal receipt ${current.receipt}` : `Split ${choice}. Stage a higher revision for fresh review.`;
  });
}

if (isMain(import.meta.url)) {
  try { console.log(review(...process.argv.slice(2))); }
  catch (err) {
    console.error('Seedling split review:', String(err.message).replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, ' '));
    process.exitCode = 1;
  }
}
