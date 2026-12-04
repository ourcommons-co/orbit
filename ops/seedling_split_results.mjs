// The parent is the only writer of its backlog. The host journals decisions and reserves IDs.
// allocate runs inside the ordinary parent sandbox and writes only the task or the parent's draft.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, existsSync, fstatSync, readdirSync, openSync, readFileSync,
  realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { isMain } from '../lib/is-main.mjs';
import { intentHandoff, readIntent } from '../lib/seedling-intake.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { homeRelative, loadProject } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { withHeldLock, writeAtomic } from '../plugin/lib/state.mjs';
import { listTrees } from '../plugin/lib/worktree-owner.mjs';
import { create, newId, readTasks, rowOf } from './backlog_cli.mjs';
import { readiness } from './readiness.mjs';
import { readSeedling } from './seedling.mjs';
import { readLaunch, readSplitLedger, splitLocation } from './seedling_split_review.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const keyOf = (...values) => hash(JSON.stringify(values));
const normal = value => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ').replace(/[?.!]+$/u, '');
const plain = value => typeof value === 'string' && value.trim() && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
const strings = value => Array.isArray(value) && value.every(plain);
const resultsFile = ctx => ctx.file.replace(/\.json$/, '.results.json');
const marker = key => `Seedling finding: ${key}`;
const unique = values => [...new Set(values)];
const write = (ctx, state) => writeAtomic(resultsFile(ctx), JSON.stringify(state, null, 2) + '\n');

function readState(ctx, review) {
  let state;
  try { state = JSON.parse(readFileSync(resultsFile(ctx), 'utf8')); }
  catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return { schema: 1, binding: ctx.binding, parent: review.parent, frozen: {}, questions: [], decisions: {}, closure: null };
  }
  if (state.schema !== 1 || state.binding !== ctx.binding || state.parent !== review.parent) throw new Error('Foreign parent result ledger.');
  return state;
}

// Keep ordinary seedlings, nested qualification notes and their landing paths independent of split registration.
export function hasSplitReview(main, note) {
  const dir = join(main, '.orbit', 'seedling-splits');
  if (!existsSync(dir)) return false;
  const path = join(realpathSync(dirname(note)), basename(note));
  return existsSync(join(dir, hash(path) + '.json'));
}

function directory(row) {
  const dir = row.attempt.result;
  if (realpathSync(dir) !== dir || basename(dir) !== row.attempt.launch ||
      basename(dirname(dir)) !== row.id || row.attempt.note !== join(dir, 'result.md')) {
    throw new Error('Private result directory no longer matches its claimed attempt.');
  }
  return dir;
}

function delivery(ctx, snapshot, child, row) {
  const file = join(directory(row), 'result.md');
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let raw;
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || st.nlink !== 1 || st.size > 65536) throw new Error('Expected one regular result file of at most 64 KiB.');
    raw = readFileSync(fd, 'utf8');
  } finally { closeSync(fd); }
  const header = raw.split(/^## /m)[0];
  for (const [field, expected] of [['Project', ctx.project], ['Launch', row.attempt.launch], ['Provider', child.provider]]) {
    const values = [...header.matchAll(new RegExp('^' + field + ': (.*)$', 'gm'))];
    if (values.length !== 1 || values[0][1] !== expected) throw new Error('Result header does not match the approved attempt.');
  }
  const blocks = [...raw.matchAll(/^```seedling-result\r?\n([\s\S]*?)^```[ \t]*\r?$/gm)];
  if (!blocks.length) {
    if (row.state === 'returned') return { raw, status: 'unstructured', findings: [], questions: [],
      unknowns: ['Earlier Markdown result retained for parent review.'], suggestions: [] };
    return null;
  }
  if (blocks.length !== 1) throw new Error('Expected one seedling-result block.');
  const data = JSON.parse(blocks[0][1]);
  if (data?.attempt !== row.attempt.launch || data.child !== child.id || data.revision !== snapshot.revision) {
    throw new Error('Result identifies another child, revision or attempt.');
  }
  if (!Array.isArray(data.questions) || !data.questions.every(q => plain(q?.text) && plain(q.reason) && q.scope === child.scope) ||
      !Array.isArray(data.findings) || !data.findings.every(f => plain(f?.symptom) && plain(f.observation) && plain(f.evidence)) ||
      !strings(data.unknowns) || !strings(data.suggestions)) throw new Error('Malformed questions, findings or unknowns. Changed scope needs fresh parent review.');
  const status = [...raw.matchAll(/^Status: (complete|partial|declined)\b/gm)];
  if (row.state === 'returned' && (status.length !== 1 || status[0][1] === 'declined')) throw new Error('Missing or inconsistent result status.');
  return { raw, ...Object.fromEntries(['questions', 'findings', 'unknowns', 'suggestions'].map(k => [k, data[k]])), status: status[0]?.[1] };
}

function collect(ctx, review, state) {
  const launch = readLaunch(ctx), rows = [], findings = new Map();
  if (launch && launch.parent !== review.parent) throw new Error('Launch ledger identifies another root parent.');
  const current = review.versions.at(-1);
  for (const version of review.versions) {
    const snapshot = version.snapshot;
    const wave = launch?.waves.find(w => w.digest === version.digest && w.revision === snapshot.revision);
    if (!version.receipt && !version.approvedAt && !wave) continue;
    const active = version === current && current.state === 'approved';
    for (const child of snapshot.children) {
      const row = wave?.rows.find(r => r.id === child.id);
      const attempt = row?.attempt?.launch ?? null;
      const source = { child: child.id, revision: snapshot.revision, attempt };
      const summary = { ...source, checkout: snapshot.checkout, scope: child.scope, state: row?.state ?? 'missing', reason: row?.reason };
      rows.push(summary);
      if (!active || (wave && (wave.receipt !== version.receipt || wave.checkout !== snapshot.checkout)) ||
          (row && row.provider !== child.provider)) { summary.state = 'stale'; continue; }
      if (!attempt || !['opened', 'starting', 'unknown', 'returned'].includes(row.state)) continue;
      if (row.attempt.exit != null && row.attempt.exit !== 0) { summary.state = 'failed'; continue; }
      let output;
      try { output = state.frozen[attempt] ?? delivery(ctx, snapshot, child, row); }
      catch (e) {
        summary.state = e.code === 'ENOENT' ? 'missing' : 'stale';
        summary.reason = e.message;
        continue;
      }
      if (!output) continue;
      for (const q of output.questions) {
        const id = keyOf(review.parent, version.digest, normal(q.text));
        let group = state.questions.find(item => item.id === id);
        if (!group) state.questions.push(group = { id, revision: snapshot.revision, text: q.text, sources: [], answer: null });
        if (!group.sources.some(s => s.attempt === attempt)) {
          group.sources.push({ ...source, reason: q.reason, scope: child.scope });
          group.key = keyOf(id, group.sources);
          // A later source needs its own scope checked before receiving an earlier clarification.
          if (group.answer) { (group.previousAnswers ??= []).push(group.answer); group.answer = null; }
        }
      }
      if (row.state !== 'returned') continue;
      state.frozen[attempt] ??= output;
      summary.state = output.status;
      summary.unknowns = output.unknowns;
      summary.suggestions = output.suggestions;
      if (output.status === 'unstructured') summary.markdown = output.raw;
      for (const f of output.findings) {
        const key = keyOf(review.parent, normal(f.symptom));
        if (!findings.has(key)) findings.set(key, { key, symptom: f.symptom, observations: [] });
        const group = findings.get(key);
        let obs = group.observations.find(o => normal(o.observation) === normal(f.observation) && o.evidence === f.evidence);
        if (!obs) group.observations.push(obs = { observation: f.observation, evidence: f.evidence, sources: [] });
        if (!obs.sources.some(s => s.attempt === attempt)) obs.sources.push(source);
      }
    }
  }
  return { revision: current.snapshot.revision, rows, findings: [...findings.values()] };
}

function backlog(ctx, review, { optional = false } = {}) {
  const project = loadProject(ctx.project);
  if (!builtinBacklog(ctx.project, project.backlog)) return null;
  const worktree = review.worktree ?? readSeedling({ ...ctx, main: ctx.project })?.backlogWt;
  if (!worktree && optional) return null;
  if (!worktree) throw new Error('Resume the saved parent with its locked backlog worktree.');
  const tree = listTrees(ctx.project).find(t => t.path === worktree);
  if (!tree?.branch?.startsWith('chore/mint-brainstorm-') || !tree.locked?.startsWith('orbit:brainstorm=')) throw new Error('The parent backlog worktree is no longer registered and locked.');
  return { root: worktree, dir: containedPath(worktree, project.backlog.dir), requireSpec: project.backlog.requireSpec === true };
}

function allocated(task, intent) {
  return task?.fm?.id === intent.taskId && task.fm.origin?.via === 'seedling' &&
    task.fm.origin.note === intent.origin.note && task.body.split('\n').includes(marker(intent.key));
}

function inspect(ctx, review, state) {
  const report = collect(ctx, review, state);
  const b = report.rows.length ? backlog(ctx, review, { optional: true }) : null;
  const tasks = b && (report.findings.length || Object.keys(state.decisions).length) ? readTasks(b) : [];
  const catalog = b && report.findings.length ? [...tasks, ...readTasks({ root: ctx.project,
    dir: containedPath(ctx.project, loadProject(ctx.project).backlog.dir) })] : tasks;
  const note = readFileSync(ctx.note, 'utf8');
  const unknowns = [];
  for (const row of report.rows) {
    if (row.state !== 'complete') unknowns.push(`${row.child} revision ${row.revision}: ${row.state}`);
    for (const u of row.unknowns ?? []) unknowns.push(`${row.child}: ${u}`);
    for (const s of row.suggestions ?? []) unknowns.push(`${row.child} suggests: ${s} (new scope needs fresh review)`);
  }
  const pending = state.questions.filter(q => !q.answer);
  for (const q of pending) unknowns.push(`Pending question: ${q.text} (${q.sources.map(s => s.child).join(', ')})`);
  for (const f of report.findings) {
    const terms = [f.symptom, ...f.observations.map(o => o.evidence)].map(normal).filter(Boolean);
    const matches = catalog.filter(t => {
      if (!t.fm?.id) return false;
      const text = normal(t.fm.title + '\n' + t.body);
      return terms.some(term => text.includes(term));
    });
    f.matches = [...new Map(matches.map(t => [t.fm.id, { id: t.fm.id, title: t.fm.title, archived: t.archived }])).values()];
    f.digest = keyOf(f.observations);
    const d = state.decisions[f.key];
    if (!d || d.digest !== f.digest) unknowns.push(`Review evidence for ${f.symptom}`);
  }
  const unfinished = [];
  for (const d of Object.values(state.decisions)) {
    if (d.disposition !== 'ready') continue;
    const current = report.findings.find(f => f.key === d.key);
    if (current && current.digest !== d.digest) unfinished.push(`Recompare the changed evidence for ${d.title}`);
    if (!b) {
      if (note.split('\n').includes(marker(d.key))) d.state = 'drafted';
      else unfinished.push(`Write Draft task for ${d.title}`);
      continue;
    }
    const task = tasks.find(t => t.fm?.id === d.taskId);
    if (!task) { unfinished.push(`Allocate or recover ${d.taskId}`); continue; }
    if (!allocated(task, d)) throw new Error(`Reserved ID ${d.taskId} has different provenance. Inspect the parent tree.`);
    d.state = 'allocated';
    if (!task.body.split('\n').includes('Reviewed evidence: ' + d.digest)) unfinished.push(`Carry the revised evidence and comparison into ${d.taskId}`);
    const verdict = readiness(rowOf(task.fm, task.body, task.rel), { requireSpec: b.requireSpec });
    if (!verdict.ready) unfinished.push(`Finish ${d.taskId}: ${verdict.reasons.map(r => r.detail).join(', ')}`);
  }
  const active = review.versions.at(-1).state === 'approved';
  const nextQuestion = active && pending.find(q => q.revision === report.revision);
  return { ...report, parent: review.parent, worktree: b?.root ?? null, nextQuestion: nextQuestion || null,
    questions: state.questions, unknowns, unfinished, dispositions: state.decisions, closure: state.closure };
}

function transaction(main, note, action, parentTree = null) {
  const ctx = splitLocation(main, note);
  return withHeldLock(resultsFile(ctx) + '.lock', () => {
    const review = readSplitLedger(ctx);
    if (!review) throw new Error('No split review for this parent.');
    const state = readState(ctx, review);
    review.worktree ??= state.worktree || parentTree;
    const before = JSON.stringify(state);
    const report = inspect(ctx, review, state);
    for (const question of state.questions) {
      if (question.answer?.delivered === false && question.revision === report.revision && review.versions.at(-1).state === 'approved') {
        deliverAnswers(question, state.questions, readLaunch(ctx));
        question.answer.delivered = true;
      }
    }
    if (report.worktree) state.worktree ??= report.worktree;
    const collected = JSON.stringify(state);
    if (before !== collected || !existsSync(resultsFile(ctx))) write(ctx, state);
    const result = action({ ctx, state, review, report });
    if (collected !== JSON.stringify(state)) write(ctx, state);
    return result;
  });
}

export const reviewResults = (main, note, parentTree = null) => transaction(main, note, ({ ctx, report }) => {
  report.allocateCommand = [process.execPath, join(import.meta.dirname, 'seedling_split_results.mjs'), 'allocate', ctx.project, ctx.note, '<finding key>'];
  report.file = ctx.file.replace(/\.json$/, '.report.json');
  writeAtomic(report.file, JSON.stringify(report, null, 2) + '\n');
  return report;
}, parentTree);

// wt clean must retain even an untouched tree between the parent exiting and the children returning.
function holdsTree(main, worktree) {
  const dir = join(main, '.orbit', 'seedling-splits');
  for (const file of readdirSync(dir).filter(f => /^[a-f0-9]{64}\.json$/.test(f))) {
    const ledger = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    if (!ledger.versions.some(v => v.receipt || v.approvedAt)) continue;
    const state = readState({ file: join(dir, file), binding: ledger.binding }, ledger);
    if ((ledger.worktree || state.worktree) !== worktree) continue;
    if (state.closure?.revision !== ledger.versions.at(-1).snapshot.revision || !state.closure.handoff) return true;
  }
  return false;
}

function deliverAnswers(question, questions, launch) {
  for (const source of question.sources) {
    const row = launch.waves.flatMap(w => w.rows).find(r => r.id === source.child && r.attempt?.launch === source.attempt);
    if (!row) throw new Error('Question source is no longer bound to this attempt.');
    const dir = directory(row);
    // Stage outside the child's writable root, then replace the leaf (including a planted link) atomically.
    const tmp = join(dirname(dir), randomUUID() + '.tmp');
    const messages = questions.flatMap(item =>
      [...(item.previousAnswers ?? []), item.answer].filter(a => a?.attempts.includes(source.attempt))
        .map(a => `- ${item.text} — ${a.by} (${a.at}): ${a.text}`)).join('\n');
    try {
      writeFileSync(tmp, messages + '\n', { flag: 'wx', mode: 0o600 });
      renameSync(tmp, join(dir, 'answers.md'));
    } finally { rmSync(tmp, { force: true }); }
  }
}

export function answerQuestion(main, note, key, kind, text) {
  return transaction(main, note, ({ ctx, state, review, report }) => {
    const q = state.questions.find(q => q.key === key);
    if (!q || q.revision !== report.revision || review.versions.at(-1).state !== 'approved') throw new Error('Stale question. Review the current parent.');
    if (kind !== 'clarify') throw new Error('Changed scope or shared decisions require a new parent review.');
    if (!plain(text)) throw new Error('Provide a single-line operator clarification.');
    if (q.answer && q.answer.text !== text) throw new Error('This question already has an attributed answer.');
    if (!q.answer && report.nextQuestion?.key !== key) throw new Error('Answer the displayed next question first.');
    q.answer ??= { by: 'operator', text, at: new Date().toISOString(), attempts: q.sources.map(s => s.attempt) };
    // A host crash between recording the answer and replacing the last mailbox is recoverable on review.
    q.answer.delivered = false;
    write(ctx, state);
    deliverAnswers(q, state.questions, readLaunch(ctx));
    q.answer.delivered = true;
    write(ctx, state);
    return q;
  });
}

// Decisions bind to the observations actually reviewed. A late sibling can require another comparison,
// but the original allocation remains the identity of this finding.
export function decide(main, note, key, digest, disposition, comparison, links = []) {
  return transaction(main, note, ({ ctx, state, report, review }) => {
    const f = report.findings.find(f => f.key === key);
    if (!f || digest !== f.digest) throw new Error('Evidence changed. Review this finding again.');
    if (state.closure?.revision === report.revision && (state.closure.handoff || state.closure.digest === closureDigest(report))) throw new Error('This review has closed.');
    if (!['ready', 'duplicate', 'parked', 'rejected'].includes(disposition) || !plain(comparison)) throw new Error('Record a disposition and symptom/evidence comparison.');
    if (disposition === 'duplicate' && !links.length) throw new Error('A duplicate needs an existing task ID.');
    const b = backlog(ctx, review);
    if (b) {
      const projectBacklog = { root: ctx.project, dir: containedPath(ctx.project, loadProject(ctx.project).backlog.dir) };
      const ids = new Set([...readTasks(b), ...readTasks(projectBacklog)].map(t => t.fm?.id));
      if (links.some(id => !ids.has(id))) throw new Error('Related task ID missing from the open and archived parent backlog.');
    }
    const old = state.decisions[key];
    if (disposition === 'ready' && f.matches.some(t => t.id !== old?.taskId && !links.includes(t.id))) {
      throw new Error('Compare and link each matching open or archived task before minting.');
    }
    if (old?.disposition === 'ready' && disposition !== 'ready') throw new Error('This finding already has a mint intent. Preserve its task identity.');
    const d = { ...old, key, digest, disposition, comparison, links: unique([...(old?.links ?? []), ...links]), title: f.symptom };
    if (disposition === 'ready') {
      const saved = readSeedling({ ...ctx, main });
      const intake = intentHandoff(readIntent(saved.text));
      if (!intake.handoff) throw new Error('The parent intent is not qualified: ' + [...intake.issues, ...intake.blockers].join(', '));
      d.origin ??= { by: 'operator', via: 'seedling', note: homeRelative(ctx.note),
        ...(saved.session && saved.session !== 'pending' ? { session: saved.session } : {}) };
      d.taskId ??= b ? newId() : null;
      d.state ??= 'intent';
      d.summary = [marker(key), 'Reviewed evidence: ' + digest, ...review.versions.at(-1).snapshot.decisions, intake.handoff,
        'Parent comparison: ' + comparison, 'Related tasks: ' + d.links.join(', '),
        ...f.observations.map(o => `- ${o.observation} (${o.evidence}): ${o.sources.map(s => `${s.child} revision ${s.revision} attempt ${s.attempt}`).join(', ')}`)].join('\n');
    }
    state.decisions[key] = d;
    return d;
  });
}

// This is the only sandbox-side operation. The reserved ID and finding marker are written together
// by create's exclusive publish. Losing the process before the next host review needs no repair write.
export function allocate(main, note, key) {
  const ctx = splitLocation(main, note), review = readSplitLedger(ctx), state = readState(ctx, review);
  review.worktree ??= state.worktree;
  const d = state.decisions[key];
  if (d?.disposition !== 'ready') throw new Error('No qualified mint intent for this finding.');
  const b = backlog(ctx, review);
  if (b) {
    if (realpathSync('.') !== b.root || !d.taskId) throw new Error('Run allocation in the registered parent backlog worktree.');
    const task = readTasks(b).find(t => t.fm?.id === d.taskId);
    if (task && allocated(task, d)) return d.taskId;
  } else if (d.taskId) throw new Error('The parent backlog configuration changed.');
  const current = collect(ctx, review, state).findings.find(f => f.key === key);
  if (!current || keyOf(current.observations) !== d.digest) throw new Error('Mint intent needs a fresh evidence comparison.');
  if (b) {
    try { return create(b, { reservedId: d.taskId, title: d.title, summary: d.summary, origin: d.origin }).id; }
    catch (e) {
      if (readTasks(b).some(t => allocated(t, d))) return d.taskId; // a concurrent allocation published first
      throw e;
    }
  }
  const parentNote = readFileSync(ctx.note, 'utf8');
  if (!parentNote.split('\n').includes(marker(key))) {
    writeAtomic(ctx.note, `${parentNote.trimEnd()}\n\n## Draft task\n\n### ${d.title}\n\n${d.summary}\n`, { tempPrefix: 'orbit-write-' });
  }
  return 'Draft task: ' + d.title;
}

const closureDigest = report => keyOf(report.rows, report.findings.map(f => f.digest), report.questions, report.dispositions);

export function closeReview(main, note, mode, prerequisite) {
  return transaction(main, note, ({ state, report }) => {
    if (!report.rows.length) throw new Error('No approved child roster to close.');
    if (report.unfinished.length) throw new Error(report.unfinished.join('\n'));
    if (mode !== 'full' && mode !== 'partial') throw new Error('Choose full or partial closure.');
    if (mode === 'full' && report.unknowns.length) throw new Error(report.unknowns.join('\n'));
    if (mode === 'partial' && !plain(prerequisite)) throw new Error('Name the prerequisite for the remaining unknowns.');
    if (state.closure?.revision === report.revision && (state.closure.handoff || state.closure.digest === closureDigest(report))) return state.closure;
    state.closure = { revision: report.revision, mode, digest: closureDigest(report), unknowns: report.unknowns, prerequisite: prerequisite ?? null,
      worktree: report.worktree, handoff: null };
    return state.closure;
  });
}

// Called at the host tail, including for a parent that approved a split after its tab opened.
// A live claimant (or its detached worker) owns the handoff. After interruption the existing
// lander resolves the same worktree/branch and looks up its PR before publishing.
export function claimParentLanding({ main, note, worktree }, statusFile) {
  if (!hasSplitReview(main, note)) return true;
  return transaction(main, note, ({ state, report }) => {
    if (!report.rows.length) return true;
    const c = state.closure;
    if (c?.revision !== report.revision || report.unfinished.length || c.worktree !== worktree ||
        c.digest !== closureDigest(report)) return false;
    if (c.handoff) {
      let receipt;
      try { receipt = JSON.parse(readFileSync(statusFile, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
      const same = receipt?.splitHandoff === c.handoff.token;
      if (same && ['unchanged', 'merged', 'proposed', 'merge-queued', 'lander-queued'].includes(receipt.state)) return false;
      const live = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
      if (live(c.handoff.pid) || (c.handoff.worker && live(c.handoff.worker)) || (same && receipt.state === 'landing' && receipt.pid && live(receipt.pid))) return false;
    }
    c.handoff = { pid: process.pid, token: randomUUID() };
    return c.handoff.token;
  });
}

// The foreground may die after spawn but before the new worker starts. Only the worker that still
// owns this token may publish, and its PID is registered before the first remote effect.
export function claimParentWorker(main, note, worktree, token) {
  return transaction(main, note, ({ state }) => {
    const closure = state.closure;
    if (closure?.worktree !== worktree || closure.handoff?.token !== token || closure.handoff.worker) return false;
    closure.handoff.worker = process.pid;
    return true;
  });
}

if (isMain(import.meta.url)) {
  const [cmd, main, note, ...args] = process.argv.slice(2);
  try {
    let result;
    if (cmd === 'holds-tree') { console.log(holdsTree(main, note) ? 'pending parent split review' : ''); process.exit(0); }
    if (cmd === 'show') {
      const r = reviewResults(main, note);
      console.log(`Parent ${r.parent} · revision ${r.revision}`);
      for (const row of r.rows) console.log(`${row.child} · r${row.revision} · ${row.attempt ?? 'no attempt'} · ${row.state}`);
      for (const f of r.findings) {
        console.log(`\n${f.symptom} · ${r.dispositions[f.key]?.disposition ?? 'awaiting comparison'}`);
        for (const o of f.observations) console.log(`  ${o.observation} (${o.evidence}) · ${o.sources.map(s => s.child).join(', ')}`);
        for (const t of f.matches) console.log(`  ${t.id} · ${t.archived ? 'archived' : 'open backlog'} · ${JSON.stringify(t.title)}`);
      }
      if (r.nextQuestion) console.log(`\nNext question: ${r.nextQuestion.text} (${r.nextQuestion.sources.map(s => s.child).join(', ')})`);
      console.log(`\n${r.unknowns.length} unknowns · ${r.closure?.mode ?? 'review open'} · full report and decision keys: ${r.file}`);
      process.exit(0);
    }
    if (cmd === 'review') result = reviewResults(main, note);
    else if (cmd === 'answer') result = answerQuestion(main, note, ...args);
    else if (cmd === 'decide') result = decide(main, note, ...args.slice(0, 4), args.slice(4));
    else if (cmd === 'allocate') result = allocate(main, note, ...args);
    else if (cmd === 'close') result = closeReview(main, note, ...args);
    else throw new Error('Expected review, answer, decide, allocate or close.');
    console.log(JSON.stringify(result, null, 2));
  } catch (e) { console.error('Seedling results:', e.message); process.exitCode = 1; }
}
