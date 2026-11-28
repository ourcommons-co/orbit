// Morse and FOR YOU use this same reviewed operator interaction. Opening a view never submits.
import { readFileSync, statSync } from 'node:fs';
import { load, readState } from '../lib/morse/store.mjs';
import { close, decide } from '../lib/morse/broker.mjs';
import { currentSuggestion, submissionToken } from '../lib/morse/answers.mjs';
import { operatorView, questionLabel, sessionStatus } from '../lib/morse/attention.mjs';
import { setupMorse } from '../lib/morse/settings.mjs';
import { startBackground, stopBackground } from '../lib/morse/service.mjs';
import { addNote, withdrawNote } from '../lib/morse/guidance.mjs';
import { createDiscussion, readDiscussion, discuss, attachments, cancelQueued, drainConversation, queuedMessages, replyTurn } from '../lib/morse/discussion.mjs';
import { hostLive } from '../lib/morse/host.mjs';
import { exchanges, readMessageLog, storeSizes } from '../lib/morse/messages.mjs';
import { messageRows, shortAddress } from './morse_home.mjs';
import { refreshMorseView } from './morse_sessions.mjs';
import { mintOutcome } from './morse_mint.mjs';
import { pick, textInput, viewText } from './morse_terminal.mjs';

const actions = names => names.map(label => ({ label, value: label }));
const view = at => operatorView(at.dir, readState(at.dir));
export function discoveredSessions(file) {
  if (!file) return [];
  try {
    if (Date.now() - statSync(file).mtimeMs > 120_000) return [{ provider: 'Discovery', connection: 'Session discovery is stale', recovery: 'Refresh Ops to update session discovery.' }];
    const live = JSON.parse(readFileSync(file, 'utf8'));
    return (live.agents ?? []).map(a => ({ provider: a.tool, native: a.session, worktree: a.cwd, pid: a.pid }));
  } catch { return [{ provider: 'Discovery', connection: 'Session discovery is unavailable', recovery: 'Refresh Ops to update session discovery.' }]; }
}
const notify = message => viewText('Morse', message);
/** How a question that ended without a current answer is named on its screen (lib/morse/broker.mjs close). */
const ENDED = { cancelled: 'Withdrawn by its asker', closed: 'Closed', stale: 'Stale' };

/**
 * Answer one question through its review: the question, Morse's suggestion, the answer picked or typed, the review,
 * then the save. `draft` ({ text, derivedFrom: { discussion, turn } }) pre-fills a typed answer from a Morse reply and
 * marks the review as drafted from it; the saved decision is still the operator's, with `derived_from` recorded.
 */
/**
 * What answering one question needs, read once: its entry, the submission token and revision a save must still match,
 * Morse's current suggestion, whether an answer was already delivered (a save is then a correction), its asker, and
 * whether the console can answer it in place (`inline`: one item, not multi-select, not a mint proposal, nothing to
 * correct). Null when the journal has no such question. respond and the console both save through saveAnswer.
 */
export function answerPlan(state, qid) {
  const entry = state?.questions?.[qid];
  if (!entry) return null;
  const delivered = ['delivered', 'applied', 'uncertain'].includes(entry.delivery);
  const items = entry.question.items ?? [];
  return { qid, entry, token: submissionToken(state, entry), revision: entry.revision, suggestion: currentSuggestion(state, entry), delivered,
    ended: ENDED[entry.state] ?? null, asker: Object.values(state.sessions).find(s => s.ref.id === entry.question.session)?.ref ?? null,
    inline: !ENDED[entry.state] && !delivered && !entry.question.mint && items.length === 1 && !items[0].multiSelect };
}

/** Save the operator's answers against the plan's revision and token: a question changed since throws `stale`, writing nothing. */
export const saveAnswer = (at, plan, answers, { draft = null } = {}) =>
  decide(at.dir, { qid: plan.qid, by: 'operator', answers, expectedRevision: plan.revision, token: plan.token, correction: plan.delivered, derivedFrom: draft?.derivedFrom ?? null });

export async function respond(at, qid, ui = { pick, textInput, viewText }, { draft = null } = {}) {
  const state = load(at.dir).state, plan = answerPlan(state, qid);
  // A row Ops still lists can name a question the journal no longer holds (pruned, or asked in another checkout). The
  // Ops loop reopens FOR YOU over whatever this prints, so the answer is a screen that waits for a key, never a throw.
  if (!plan) { await ui.viewText('Question', `${qid} is no longer available: this project's Morse journal has no such question. FOR YOU drops its row on the next refresh.`); return; }
  const { entry, ended, token, suggestion, asker } = plan;
  const mint = entry.question.mint;   // a mint proposal: the draft itself, as the proposer offered it (worker · unverified)
  const summary = [entry.question.items.map(i => i.question).join('\n'),
    ...(mint ? [`title ${mint.title}`, `type ${mint.type ?? 'untyped'}${mint.origin_task ? ` · from ${mint.origin_task}` : ''}`, mint.summary, ...(mint.why ? [`why ${mint.why}`] : []),
      'worker · unverified · only you decide; Morse never answers these, and MINT still interviews and confirms'] : []),
    `Asked by ${asker?.provider ?? 'Worker'} · ${entry.question.task ?? 'project'} · waiting ${Math.max(0, Math.floor((Date.now() - Date.parse(entry.question.opened)) / 60000))} min`,
    entry.question.blocked ? `Blocks: ${entry.question.blocked}` : '',
    suggestion ? `Morse suggests ${Object.values(suggestion.answers).join(' / ')} because ${suggestion.rationale}` : '',
    questionLabel(entry, suggestion, state),
    ended ? `${ended}${entry.close_reason ? `: ${entry.close_reason}` : ''} · nothing to answer; FOR YOU drops this row on its next refresh` : ''].filter(Boolean).join('\n');
  await ui.viewText('Question', summary);
  if (ended) return;
  const { delivered } = plan;
  const action = await ui.pick('Choose an action', actions([delivered ? 'Correct answer' : 'Answer', 'Leave waiting', ...(delivered ? [] : ['Close without answering']), 'Details']));
  if (!action || action === 'Leave waiting') return;
  if (action === 'Details') { await ui.viewText('Details', JSON.stringify(entry, null, 2)); return; }
  if (action === 'Close without answering') {
    if (await ui.pick('Close this question without an answer?', actions(['Leave waiting', 'Close without answering'])) === 'Close without answering') close(at.dir, qid, { by: 'operator', token, reason: 'Closed from Morse' });
    return;
  }
  const answers = {};
  for (const item of entry.question.items) {
    const suggested = suggestion?.answers[item.question];
    if (item.options?.length) {
      const labels = item.options.map(o => o.label), choices = item.options.map((o,i) => ({ label: `${o.label}${(item.multiSelect ? suggested?.split(',').map(s => s.trim()).includes(o.label) : suggested === o.label) ? ' (Morse suggestion)' : ''}`, detail: o.description ?? '', value: i }));
      const value = await ui.pick(item.question, choices, { selected: Math.max(0, labels.indexOf(suggested)), multi: item.multiSelect, marked: item.multiSelect ? labels.flatMap((l,i) => suggested?.split(',').map(s => s.trim()).includes(l) ? [i] : []) : [] });
      if (value === null) return;
      answers[item.question] = item.multiSelect ? value.map(i => labels[i]).join(', ') : labels[value];
    } else { const value = await ui.textInput(draft ? `${item.question} (drafted from Morse's reply: edit it; saved, it is yours)` : item.question, draft?.text ?? suggested ?? ''); if (!value) return; answers[item.question] = value; }
  }
  await ui.viewText('Review your answers', `${delivered ? 'The worker may have received the earlier answer. This creates a correction.\n\n' : ''}${draft ? `Drafted from Morse's reply ${draft.derivedFrom.turn}; saved, it is your answer.\n\n` : ''}${Object.entries(answers).map(([q,a]) => `${q}\n${a}`).join('\n\n')}`);
  if (await ui.pick('Save these answers?', actions(['Answer', 'Leave waiting'])) !== 'Answer') return;
  try {
    saveAnswer(at, plan, answers, { draft });
    // A mint proposal: the choice opens MINT's interview (or discards it) and tells the proposer (ops/morse_mint.mjs).
    if (mint) {
      // Discard asks why (optional); the proposer is told it with the outcome.
      const why = Object.values(answers)[0] === 'Discard' ? await ui.textInput('Why discard it? (optional; the proposer is told)', '') : '';
      const r = mintOutcome(at, qid, answers, { reason: why, ...(ui.openTab ? { openTab: ui.openTab } : {}) });
      await ui.viewText(r.choice, r.notice); return;
    }
    await ui.viewText('Saved', 'Your answer is saved; waiting for the worker to collect it. Activity shows the receipt when it arrives.');
  } catch (e) { if (e.code !== 'stale') throw e; await ui.viewText('Question changed', `${e.message}\nNo answer was submitted. Open the question again to see the current state.`); }
}

/**
 * While a panel is open and no host runs, it drains the conversation queue the host would: one message at a time,
 * checked every `every` ms. Closing the panel (the returned stop) leaves what is left for the host or the next panel.
 */
export function drainWhileOpen(at, { model, env = process.env, reserve, every = 2000, live = () => hostLive(readState(at.dir).state ?? {}), drain = drainConversation } = {}) {
  let running = false;
  const timer = setInterval(async () => {
    if (running || live()) return;
    running = true;
    try { await drain(at.dir, { model, env, reserve, live: false }); } catch { /* the journal records a failed message */ } finally { running = false; }
  }, every);
  timer.unref?.();
  return () => clearInterval(timer);
}

export async function chat(at, { id = null, model, env = process.env, reserve } = {}) {
  if (!id) {
    const discussions = Object.values(load(at.dir).state.discussions);
    const selected = await pick('Talk to Morse', [{ label: 'New discussion', value: 'new' }, ...discussions.map(d => ({ label: d.title, value: d.id }))]);
    if (!selected) return;
    if (selected === 'new') { const title = await textInput('Discussion name'); if (!title) return; id = createDiscussion(at.dir, title); } else id = selected;
  }
  let attached = [];
  for (;;) {
    const d = readDiscussion(at.dir, id);
    const waiting = queuedMessages(load(at.dir).state).filter(c => c.discussion === id);
    const lastReply = d.turns.findLast(t => t.speaker === 'morse' && t.state === 'complete');
    const action = await pick(d.title, actions(['Write message', 'Read discussion', ...(waiting.length ? ['Cancel a queued message'] : []), ...(lastReply ? ['Draft guidance from the last reply'] : []), 'Attach a text file', 'Record standing guidance', 'Answer a pending question', 'Review a document', 'Back']),
      { notice: () => { const n = queuedMessages(readState(at.dir).state ?? {}).filter(c => c.discussion === id).length; return n ? `⏸ ${n} queued · after the question turns · advice only` : ''; } });
    if (!action || action === 'Back') return;
    if (action === 'Read discussion') await viewText(d.title, d.turns.map(t => `${t.speaker}${t.state !== 'complete' ? ` (${t.state})` : ''}: ${t.text}`).join('\n\n'));
    if (action === 'Cancel a queued message') {
      const selected = await pick('Cancel which queued message?', waiting.map(c => ({ label: c.text.slice(0, 120), value: c.id })));
      if (selected) { try { cancelQueued(at.dir, selected); await notify('Cancelled. Nothing was sent to Morse.'); } catch (e) { await notify(e.message); } }
    }
    if (action === 'Attach a text file') { const path = await textInput('Path to text file (at most 8,000 bytes)'); if (path) attached = attachments([path]); }
    if (action === 'Record standing guidance') await guidance(at);
    if (action === 'Draft guidance from the last reply') {
      try { const reply = replyTurn(at.dir, id, lastReply.id); await newGuidance(at, { draft: { text: reply.text, derivedFrom: { discussion: id, turn: reply.id } } }); } catch (e) { await notify(e.message); }
    }
    if (action === 'Answer a pending question') await questions(at);
    if (action === 'Review a document') await review(at, { model, env });
    if (action === 'Write message') {
      const message = await textInput('Message to Morse'); if (!message) continue;
      process.stdout.write('Morse is considering your message…\n');
      try {
        const r = await discuss(at.dir, id, message, { model, env, attached, reserve, live: hostLive(load(at.dir).state) });
        if (r.queued) await viewText('Queued', `Number ${r.position} in the queue: ${r.reason}${r.resumes ? `; a turn frees at ${r.resumes}` : ''}.\nMorse replies in this discussion once it is free; Read discussion shows it. A queued message is still advice, and Cancel a queued message withdraws it.`);
        else await viewText(d.title, `${r.reply}${r.contextChanged ? '\nGuidance changed during this reply; review it against current guidance.' : ''}`);
      } catch (e) { await notify(e.message); }
    }
  }
}

async function questions(at) {
  const rows = view(at).questions;
  const selected = await pick('Needs you', rows.map(q => ({ label: `${q.provider ?? 'Worker'} · ${q.task ?? 'project'} · ${q.items[0]?.question}`, detail: q.label, value: q.id })));
  if (selected) await respond(at, selected);
}

async function guidance(at) {
  const notes = Object.values(load(at.dir).state.guidance);
  const selected = await pick('Standing guidance', [{ label: 'Add guidance', value: 'new' }, ...notes.map(n => ({ label: `${n.withdrawn ? 'Withdrawn' : n.until && Date.parse(n.until) <= Date.now() ? 'Expired' : 'Active'} · ${n.text}`, value: n.id }))]);
  if (!selected) return;
  if (selected !== 'new') {
    const note = notes.find(n => n.id === selected); await viewText('Guidance', JSON.stringify(note, null, 2));
    if (!note.withdrawn && await pick('Guidance action', actions(['Keep', 'Withdraw'])) === 'Withdraw') { const reason = await textInput('Reason for withdrawal'); if (reason) withdrawNote(at.dir, selected, reason); }
    return;
  }
  await newGuidance(at);
}

/**
 * Save a standing guidance note through its review: the text (pre-filled from a Morse reply when `draft` is
 * `{ text, derivedFrom: { discussion, turn } }`), its scope, when it ends (asked every time: a date, for this task, or
 * until withdrawn), and the conflict review. A drafted note records where it came from and is still the operator's.
 * Returns the saved note, or null when the operator stops anywhere before saving.
 */
/** The guidance in force that a new note for `task` (null: the project) sits beside, so a conflict is replaced explicitly. */
export const applicableGuidance = (notes, task = null, now = Date.now()) =>
  Object.values(notes ?? {}).filter(n => !n.withdrawn && (!n.until || Date.parse(n.until) > now) && (!task || !n.task || n.task === task));

/** Record one note as the operator's, as newGuidance and the console's guidance lane both do. */
export const saveGuidance = (at, { text, task = null, until = 'never', replaces = [], draft = null }) =>
  addNote(at.dir, { text, task: task || null, until, replaces: replaces.filter(Boolean), derivedFrom: draft?.derivedFrom ?? null });

/** `text` pre-fills the note without marking it drafted (the console's guidance lane hands over what was typed). */
export async function newGuidance(at, { draft = null, text: typed = '' } = {}, ui = { pick, textInput, viewText }) {
  const notes = Object.values(load(at.dir).state.guidance);
  const text = await ui.textInput(draft ? "Standing guidance, drafted from Morse's reply: edit it; saved, it is yours (cannot change permissions or repository rules)" : 'Standing guidance (cannot change permissions or repository rules)', draft?.text ?? typed);
  if (!text) return null;
  const task = await ui.textInput('Task ID, or leave empty for this project');
  const expiry = await ui.pick('When does this guidance end?', [{ label: 'At a date and time', value: 'date' }, ...(task ? [{ label: `For this task (${task})`, value: 'task' }] : []), { label: 'Until I withdraw it', value: 'never' }]);
  if (!expiry) return null;
  const until = expiry === 'date' ? await ui.textInput('Expiry time (ISO, for example 2026-12-01T09:00:00Z)') : expiry;
  if (!until) return null;
  const ends = expiry === 'date' ? `until ${until}` : expiry === 'task' ? `for ${task}` : 'until you withdraw it';
  const source = draft ? `drafted from Morse's reply ${draft.derivedFrom.turn} in ${draft.derivedFrom.discussion}` : 'typed by you';
  const applicable = applicableGuidance(notes, task);
  await ui.viewText('Review guidance for conflicts', `New guidance (${source}; ${ends}):\n${text}\n\nExisting guidance:\n${applicable.map(n => `${n.task ?? 'Project'}: ${n.text}`).join('\n\n') || 'None'}\n\nConflicting guidance must be replaced explicitly.`);
  const replace = await ui.pick('Supersede any existing notes? Space marks; Enter reviews.', applicable.map(n => ({ label: `${n.task ?? 'Project'}: ${n.text}`, value: n.id })), { multi: true });
  if (replace === null) return null;
  if (await ui.pick('Record this exact guidance as yours?', actions(['Record guidance', 'Cancel'])) !== 'Record guidance') return null;
  return saveGuidance(at, { text, task, until, replaces: replace, draft });
}

export async function panel(at, { model, env = process.env, reserve, discovered = () => discoveredSessions(env.ORBIT_MORSE_DISCOVERY) } = {}) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('The Morse panel requires an interactive terminal; use status --json for scripts');
  const refresh = refreshMorseView(at, env);
  const stopDraining = drainWhileOpen(at, { model, env, reserve });
  try { await panelLoop(at, { model, env, reserve, discovered, refresh }); } finally { stopDraining(); }
}

async function panelLoop(at, { model, env, reserve, discovered, refresh }) {
  for (;;) {
    const { state, error } = readState(at.dir), v = operatorView(at.dir, { state, error, discovered: discovered(), verified: refresh.verified });
    const seq = state?.seq ?? 0;
    const header = `Morse · ${v.health.label} · ${{ observe: 'Suggestions only', answer: 'Answer delegated questions', coordinate: 'Coordinate work', transfer: 'Coordinate transfers' }[state?.settings?.stage ?? state?.host.stage ?? 'observe']} · ${v.questions.length} question(s) need you`;
    const selected = await pick(header, actions(['Needs you', 'Talk to Morse', 'Activity', 'Messages', 'Sessions', 'Start Morse for this project', 'Stop Morse', 'Settings', 'Close panel']),
      { notice: () => { const s = readState(at.dir); return `${refresh.notice} ${v.health.reason ?? ''} ${v.usage ? `${v.usage.turns}/${v.usage.limit} reasoning turns this hour · ${v.usage.usd === null ? 'Cost unknown' : `$${v.usage.usd.toFixed(2)} provider estimate`}` : ''}${s.state?.seq > seq ? ' · New activity available' : ''}`; } });
    if (!selected || selected === 'Close panel') return;
    try {
      if (selected === 'Needs you') await questions(at);
      if (selected === 'Talk to Morse') await chat(at, { model, env, reserve });
      if (selected === 'Messages') await messagesView(at);
      if (selected === 'Activity') {
        const event = await pick('Activity · last 500 events · Enter for details', v.activity.slice().reverse().map(e => ({ label: `${e.at}  ${e.text}`, value: e })),
          { notice: () => readState(at.dir).state?.seq > seq ? 'New activity available; reopen to refresh. Your reading position is preserved.' : '' });
        if (event) {
          const qid = event.type.startsWith('question.') ? event.data.question?.id ?? event.data.id : null;
          if (qid && load(at.dir).state.questions[qid]) await respond(at, qid);
          else await viewText('Activity details', JSON.stringify(event, null, 2));
        }
      }
      if (selected === 'Sessions') await viewText('Sessions', v.sessions.map(s => `${s.provider} · ${s.task ?? 'project'}\n${sessionStatus(s)}\n${s.boundaryMessages ? 'Can receive messages at turn boundaries' : 'Boundary messages unavailable or unknown'}\n${s.interactiveAnswer ? 'Direct interactive answering supported' : 'Direct interactive answering unavailable'}${s.recovery ? `\n${s.recovery}` : ''}`).join('\n\n') || 'No connected sessions. New sessions connect after Morse is enabled.');
      if (selected === 'Start Morse for this project') {
        if (!state?.settings) {
          await viewText('Start Morse', 'Suggestions only (observe).\n20 reasoning turns/hour; $10/day provider estimate limit.\nQuestions and conversation share these limits. Unknown cost pauses inference.\nMorse cannot approve permissions.\n\nThe project-lead grant delegates eligible clarification, implementation, scope and ownership decisions and launches, but observe applies none. Transfer is excluded. Broader stages require an explicit settings action within repository policy. Existing grants are preserved.');
          if (state?.grant) await viewText('Existing authority and limits (preserved)', JSON.stringify(state.grant, null, 2));
          if (await pick('Save this configuration and grant?', actions(['Start Morse', 'Cancel'])) !== 'Start Morse') continue;
        }
        setupMorse(at.main, { dir: at.dir, stage: state?.settings?.stage ?? 'observe' });
        const result = await startBackground(at.main, at.dir, { env }); await notify(result.attached ? `Existing host: ${result.health ?? 'Starting'}. ${result.reason ?? ''}` : 'Morse is ready. Closing this panel leaves it running.');
      }
      if (selected === 'Stop Morse') { stopBackground(at.dir); await notify('Morse stopped. Workers and records are preserved.'); }
      if (selected === 'Settings') {
        const action = await pick('Settings', actions(['Guidance', 'Authority and limits', 'Change stage', 'Back']));
        if (action === 'Guidance') await guidance(at);
        if (action === 'Authority and limits') await viewText('Authority and limits', JSON.stringify(state?.grant ?? {}, null, 2));
        if (action === 'Change stage') {
          const stage = await pick('Effective authority', [
            { label: 'Suggestions only', value: 'observe' }, { label: 'Answer delegated questions', value: 'answer' },
            { label: 'Answer and schedule eligible work', value: 'coordinate' }, { label: 'Also coordinate qualified transfers (requires grant)', value: 'transfer' }]);
          if (stage && await pick(`Change authority to ${stage}? Takes effect on restart.`, actions(['Cancel', 'Apply stage'])) === 'Apply stage') setupMorse(at.main, { dir: at.dir, stage });
        }
      }
    } catch (e) { await notify(e.message); }
  }
}

/**
 * The read-only MESSAGES view: one row per message, question or answer (sender → recipient, kind, task, age), newest
 * first, with the body and its receipts in the detail. It reads the live journal; the rotated message log only when the
 * operator asks for older records. Filters by session and task. Writes nothing.
 */
export async function messagesView(at, ui = { pick, viewText }) {
  let filter = {}, older = false;
  for (;;) {
    const { state } = readState(at.dir);
    const all = exchanges(state, { log: older ? readMessageLog(at.dir) : [] });
    const log = storeSizes(at.dir).find(s => s.store === 'message log');
    const rows = messageRows(all, { filter }).reverse();
    const sessions = [...new Set(all.flatMap(r => [r.from, r.to]).filter(a => a && a.startsWith('morse:')))];
    const tasks = [...new Set(all.map(r => r.task).filter(Boolean))];
    const controls = [
      { label: `Filter by session · ${filter.session ? shortAddress(filter.session) : 'all sessions'}`, value: '__session' },
      { label: `Filter by task · ${filter.task ?? 'all tasks'}`, value: '__task' },
      ...(!older && log.files ? [{ label: `Older: read the message log (${log.size})`, value: '__older' }] : []),
    ];
    const choice = await ui.pick(`Messages · read only · ${rows.length} on record · log ${log.size} of ${Math.round(log.cap / 1048576)} MB`,
      [...controls, ...rows.map(r => ({ label: r.label, detail: r.detail, value: r.id }))]);
    if (!choice) return;
    if (choice === '__older') { older = true; continue; }
    if (choice === '__session') { const s = await ui.pick('Show messages to or from', [{ label: 'All sessions', value: '__all' }, ...sessions.map(a => ({ label: shortAddress(a), detail: a, value: a }))]); if (s) filter = { ...filter, session: s === '__all' ? null : s }; continue; }
    if (choice === '__task') { const k = await ui.pick('Show messages for task', [{ label: 'All tasks', value: '__all' }, ...tasks.map(id => ({ label: id, value: id }))]); if (k) filter = { ...filter, task: k === '__all' ? null : k }; continue; }
    const row = rows.find(r => r.id === choice);
    if (row) await ui.viewText(row.label, row.detail);
  }
}

async function review(at, { model, env }) {
  const mode = await pick('Advisory document review', [
    { label: 'Document comprehension (requires explicit API billing)', value: 'document' },
    { label: 'Linked-context readiness (requires evidence manifest)', value: 'linked' }]);
  if (!mode) return;
  const file = await textInput('Document path'); if (!file) return;
  const manifest = mode === 'linked' ? await textInput('Evidence manifest path') : null;
  if (mode === 'linked' && !manifest) return;
  await viewText('Review scope', mode === 'document'
    ? 'Reads only the selected document using Claude bare mode, without tools, MCP or ambient instructions. Requires an API key and may incur API charges. Shares the project inference limits. This is advisory, not a quality gate.'
    : 'Reads the document and hash-verified sources listed in the manifest. Tool access is disabled; ambient instruction exclusion is unqualified. Shares the project inference limits. This is advisory, not a quality gate.');
  if (await pick('Run this advisory review?', actions(['Cancel', 'Run review'])) !== 'Run review') return;
  const { reviewDocument } = await import('../lib/morse/review.mjs');
  process.stdout.write('Morse is reviewing the document…\n');
  const receipt = await reviewDocument(at.main, at.dir, { file, mode, manifest, apiIsolation: mode === 'document', model, env });
  await viewText('Advisory review', `${receipt.status}\n${receipt.path}\n\n${receipt.error ?? JSON.stringify(receipt.result, null, 2)}`);
}
