// morse_console.mjs: `orbit morse console`, the Morse console beside HOME (docs/MORSE.md, "Operator surfaces";
// design/handoffs/T-MWRO4WZKCKM5, artboard 2a). It draws ops/morse_home.mjs consoleFrame from the journal every half
// second: the header and heartbeat, NOW, the view bar, and the conversation beside a rail (NEEDS YOU, SESSIONS, KEYS).
// Its three lanes are kept apart:
//   talk      t starts typing, and nothing else does: a message to Morse (lib/morse/discussion.mjs discuss), which
//             queues while Morse is busy. Advice only: it records the discussion and nothing else, and never becomes
//             an answer or a note. @id (or t on a session in SESSIONS) attaches a session to the next message.
//   answer    enter on a question: pick (Morse's suggestion preselected), review, then enter saves it, through
//             ops/morse_panel.mjs saveAnswer. A question the console cannot show in place (several items, multi-select,
//             a mint proposal, a correction) opens respond's own reviewed flow.
//   guidance  g, or d from Morse's last reply (with derived_from): the note, its conflict review, then enter saves it
//             through saveGuidance; notes to replace, or a task or expiry, open newGuidance's full form (ctrl-e).
// c s v a p switch views (console, sessions, messages, activity, grant), all read only; ? and w are overlays; n starts a
// new discussion; , opens the panel; m focuses the other split (Ops); esc goes back, and out. Opening and closing the
// console submits nothing and leaves the host as it was; closing records when, outside the journal, for the next
// open's SINCE YOU WERE AWAY. Input from before the first frame is dropped, a terminal's replies are never keys
// (keyReader), and a tick paints over the last frame without clearing it. Spec: tests/morse-console.test.mjs.
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { keyReader, settleInput } from './morse_terminal.mjs';
import { readState } from '../lib/morse/store.mjs';
import { hostLive } from '../lib/morse/host.mjs';
import { operatorView } from '../lib/morse/attention.mjs';
import { cancelQueued, createDiscussion, discuss, queuedMessages, readDiscussion, replyTurn } from '../lib/morse/discussion.mjs';
import { exchanges, readMessageLog } from '../lib/morse/messages.mjs';
import { activityPane, awaySummary, consoleFrame, doingPanel, grantPane, keysPanel, messagesPane, morseModel, namesQuestion, scrollAnchor, selectedExchange,
  sessionsPane, shortAddress, streamItems, suggestedQuestions } from './morse_home.mjs';
import { copy } from './copy.mjs';
import { textCols } from './markdown_view.mjs';
import { answerPlan, applicableGuidance, newGuidance, panel, respond, saveAnswer, saveGuidance } from './morse_panel.mjs';
import { refreshMorseView } from './morse_sessions.mjs';
import { ansiPrefix, clipboardSequence, githubRepo, linksOn } from './style.mjs';

const HOME = `${ansiPrefix}H`, CLEAR = `${ansiPrefix}2J${HOME}`, ERASE_LINE = `${ansiPrefix}K`, ERASE_BELOW = `${ansiPrefix}J`, HIDE = `${ansiPrefix}?25l`, SHOW = `${ansiPrefix}?25h`;
/** The redraw tick: the Ops menu's own half second. It also steps the spinner and a waiting question's flash. */
export const TICK_MS = 500;
/** How long the console must have been closed for SINCE YOU WERE AWAY to show on the next open. */
export const AWAY_MS = 30 * 60_000;
const FOCUS_ON = `${ansiPrefix}?1004h`, FOCUS_OFF = `${ansiPrefix}?1004l`;
const VIEW_KEYS = { c: 'console', s: 'sessions', a: 'activity', p: 'grant' };
const hhmm = (iso) => (Number.isFinite(Date.parse(iso)) ? new Date(iso).toISOString().slice(11, 16) : '');
const typable = (text, k) => Boolean(text) && !k.ctrl && !k.meta && text >= ' ' && text !== '\x7f';

/** The main checkout's origin URL, read once as the console opens, or null (no remote, no git). */
const remoteOf = (main) => {
  try { return execFileSync('git', ['-C', main, 'config', '--get', 'remote.origin.url'], { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null; } catch { return null; }
};

/** The discussion the console talks in: the newest one it made, else a new one when the first message is sent. */
const consoleDiscussion = (state) => Object.values(state?.discussions ?? {}).filter(d => /^Console/.test(d.title ?? '')).sort((a, b) => String(b.created).localeCompare(String(a.created)))[0]?.id ?? null;

/**
 * Where the console records when it last closed: beside the notification record (ops_menu.zsh _ops_local_collect), named
 * from the main checkout's path, never in the journal. ORBIT_MORSE_SEEN_FILE overrides it.
 */
export const seenFile = (main, env = process.env) => env.ORBIT_MORSE_SEEN_FILE
  || join(env.HOME || homedir(), 'Library', 'Caches', 'orbit', `morse-console-seen.${String(main).replace(/\//g, '_').replace(/^_/, '')}.json`);
const readSeen = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')).closed ?? null; } catch { return null; } };
const writeSeen = (file, at) => { try { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, `${JSON.stringify({ closed: at })}\n`); } catch { /* a convenience: the next open just shows no summary */ } };

/** The enrolled session a typed `@claude:7c21` names, by its short address, or null. */
const sessionByShort = (state, short) => Object.values(state?.sessions ?? {}).find(s => s.status === 'active' && shortAddress(s.ref.id) === short)?.ref.id ?? null;

/**
 * Run the console on a terminal until esc, q or ctrl-c. `lanes` is the reviewed flows a lane hands over to (tests pass
 * the real ones over a pseudo-terminal). The opening refresh retires stale enrollments before the first frame.
 */
export async function runConsole(at, { model, env = process.env, reserve, input = process.stdin, output = process.stdout, lanes = { respond, newGuidance, panel }, now = () => Date.now() } = {}) {
  if (!input.isTTY || !output.isTTY) throw new Error('The Morse console needs an interactive terminal; orbit morse status --json is for scripts');
  let refresh = refreshMorseView(at, env), lostFocus = false;
  const seen = seenFile(at.main, env);
  const ui = { view: 'console', overlay: null, lane: 'talk', typing: false, input: '', attached: [], selected: 0, viewSelected: 0, viewOffset: 0, filter: {},
    notice: null, viewNotice: null, sending: false, hint: null, discussion: null, anchor: null, base: 0, frame: 0, flash: false, away: null, answer: null, guidance: null };
  let previous = '', clear = true, timer = null, paused = true, closing = null;
  let last = { layout: [], streamHeight: 0, items: [], m: null, suggestions: [] };
  // Task ids link to their file on the project's GitHub remote, else into the main checkout (ops/style.mjs taskLink).
  const links = { main: at.main, repo: linksOn(output) ? githubRepo(remoteOf(at.main)) : null, on: linksOn(output) };
  const read = () => readState(at.dir);
  const currentState = () => read().state;
  ui.discussion = consoleDiscussion(currentState());
  const closedAt = readSeen(seen);
  if (closedAt && now() - Date.parse(closedAt) >= AWAY_MS) ui.away = awaySummary(currentState(), closedAt, now());

  const turnsOf = () => { try { return ui.discussion ? readDiscussion(at.dir, ui.discussion).turns : []; } catch { return []; } };

  const draw = () => {
    if (paused) return;
    const { state, error } = read();
    const width = output.columns ?? 80, height = output.rows ?? 24, room = Math.max(0, height - 4);
    const m = morseModel(state, { error, reserve, verified: refresh.verified });
    ui.selected = Math.min(ui.selected, Math.max(0, m.needs.length - 1));
    const yours = new Set(m.needs.filter(n => n.kind === 'question').map(n => n.id));
    const items = streamItems(state, turnsOf(), { now: now(), yours });
    const suggestions = suggestedQuestions(m, { since: ui.away?.since ?? new Date(now() - 3_600_000).toISOString() });
    let body = null;
    if (ui.view !== 'console' && ui.overlay) body = ui.overlay === 'help' ? keysPanel({ width }) : doingPanel(m, { width });
    else if (ui.view === 'sessions') body = sessionsPane(m, state, { width, height: room, selected: ui.viewSelected });
    else if (ui.view === 'activity') body = activityPane(state ? operatorView(null, { state }).activity : [], { width, height: room, offset: ui.viewOffset });
    else if (ui.view === 'grant') body = grantPane(state, { width, height: room, offset: ui.viewOffset });
    else if (ui.view === 'messages') {
      body = messagesPane(state ? exchanges(state, { log: [] }) : [], { width, height: room, selected: ui.viewSelected, filter: ui.filter, older: Boolean(readMessageLog(at.dir).length),
        notice: [ui.filter.session ? `filter: ${shortAddress(ui.filter.session)} · v clears` : null, ui.viewNotice].filter(Boolean).join(' · ') || null }).trimEnd().split('\n');
    }
    const frame = consoleFrame(m, { width, height, view: ui.view, frame: ui.frame, flash: ui.flash, selected: m.needs.length ? ui.selected : null, links, overlay: ui.overlay, away: ui.away, body,
      stream: { items, anchor: ui.anchor, fresh: ui.anchor ? Math.max(0, items.length - ui.base) : 0 }, suggestions, lane: ui.lane, answer: ui.answer, guidance: ui.guidance,
      talk: { input: ui.input, typing: ui.typing, hint: ui.hint, sending: ui.sending, attached: ui.attached, focus: env.ORBIT_MORSE_PEER_TTY ? 'm focus HOME' : '',
        notice: [refresh.notice, ui.notice].filter(Boolean).join(' · ') } });
    last = { layout: frame.layout, streamHeight: frame.streamHeight, items, m, suggestions };
    if (frame.text === previous) return;
    // Painted over the last frame: clearing the screen first, at every changed tick, is a flicker. A line that fills the
    // width takes no erase, which would take its last cell, and the last line no newline, which would scroll the header off.
    const lines = frame.text.replace(/\n$/, '').split('\n').map(l => (textCols(l) < width ? `${l}${ERASE_LINE}` : l));
    output.write(`${clear ? CLEAR : HOME}${lines.join('\r\n')}${ERASE_BELOW}`);
    previous = frame.text; clear = false;
  };

  /** Hand the terminal to a reviewed flow (its own picker and prompts), then take it back. */
  const suspended = async (fn) => {
    paused = true; clearInterval(timer); input.off('data', reader.push); reader.reset();
    output.write(`${FOCUS_OFF}${SHOW}${CLEAR}`);
    try { await fn(); } catch (e) { ui.notice = e.message; }
    finally {
      input.setRawMode(true); input.resume(); input.on('data', reader.push);
      output.write(FOCUS_ON + HIDE); paused = false; previous = ''; clear = true; timer = setInterval(tick, TICK_MS); draw();
    }
  };

  const selectedQuestion = () => { const n = last.m?.needs?.[ui.selected]; return n?.kind === 'question' ? n.id : null; };
  const leaveLane = (notice) => { ui.lane = 'talk'; ui.answer = null; ui.guidance = null; if (notice !== undefined) ui.notice = notice; };

  /** The last Morse reply in this discussion, as a draft source. */
  const lastReply = () => {
    if (!ui.discussion) return null;
    try {
      const turn = readDiscussion(at.dir, ui.discussion).turns.findLast(t => t.speaker === 'morse' && t.state === 'complete');
      return turn ? { text: replyTurn(at.dir, ui.discussion, turn.id).text, at: turn.at, derivedFrom: { discussion: ui.discussion, turn: turn.id } } : null;
    } catch { return null; }
  };

  const send = (text) => {
    const state = currentState();
    if (!ui.discussion) ui.discussion = createDiscussion(at.dir, 'Console');
    const named = [...text.matchAll(/@([a-z]+:[0-9a-f]{4})/gi)].map(x => sessionByShort(state, x[1].toLowerCase())).filter(Boolean);
    const sessions = [...new Set([...ui.attached, ...named])];
    // Talk is never converted: a message naming a question goes as a message; the stream says the question still waits.
    ui.hint = namesQuestion(text, state);
    ui.sending = true; ui.notice = null; ui.anchor = null; ui.attached = [];
    discuss(at.dir, ui.discussion, text, { model, env, reserve, sessions, live: hostLive(state ?? {}) })
      .then((r) => { ui.notice = r.queued ? `queued, number ${r.position}: ${r.reason}` : null; })
      .catch((e) => { ui.notice = e.message; })
      .finally(() => { ui.sending = false; previous = ''; draw(); });
  };

  const scroll = (delta) => {
    const was = ui.anchor;
    ui.anchor = scrollAnchor(last.layout, { height: last.streamHeight, anchor: ui.anchor, delta });
    if (!was && ui.anchor) ui.base = last.items.length;
  };

  // ── answer: pick, review, save ──
  const openAnswer = (qid, draft = null) => {
    if (!qid) { ui.notice = 'Nothing needs you: no question to answer.'; return draw(); }
    const plan = answerPlan(currentState(), qid);
    if (!plan) { ui.notice = `${qid} is no longer in this project's Morse journal.`; return draw(); }
    if (!plan.inline) return void suspended(() => lanes.respond(at, qid, undefined, { draft }));
    const item = plan.entry.question.items[0];
    const suggestion = plan.suggestion?.answers?.[item.question] ?? null;
    const labels = (item.options ?? []).map(o => o.label);
    const options = [...labels.map(l => ({ label: l, suggested: l === suggestion })), { label: 'type your own answer…', own: true }];
    ui.lane = 'answer'; ui.typing = false; ui.notice = null;
    ui.answer = { plan, item: item.question, asker: shortAddress(plan.entry.question.session), task: plan.entry.question.task ?? null, text: item.question, options,
      index: draft || !labels.length ? options.length - 1 : Math.max(0, labels.indexOf(suggestion)), step: draft ? 'own' : 'pick',
      own: draft?.text ?? (labels.length ? '' : suggestion ?? ''), choice: null, suggestion, drafted: Boolean(draft), draft };
    draw();
  };
  const answerKey = (text, k) => {
    const a = ui.answer;
    if (a.step === 'review') {
      if (k.name === 'escape') { a.step = a.options[a.index].own ? 'own' : 'pick'; ui.notice = null; }
      else if (k.name === 'return') {
        if (!a.choice) { ui.notice = 'Type your answer first.'; a.step = 'own'; }
        else {
          try { saveAnswer(at, a.plan, { [a.item]: a.choice }, { draft: a.drafted ? a.draft : null }); leaveLane(`Saved. It goes to ${a.asker} at its next turn boundary.`); }
          catch (e) { leaveLane(e.code === 'stale' ? 'The question changed while you reviewed it: nothing was saved. enter opens it again.' : e.message); }
        }
      }
      return draw();
    }
    if (a.step === 'own') {
      if (k.name === 'escape') { if (a.options.length > 1) a.step = 'pick'; else leaveLane('Left waiting: nothing was saved.'); }
      else if (k.name === 'return') { a.choice = a.own.trim(); a.step = 'review'; ui.notice = null; }
      else if (k.name === 'backspace') a.own = a.own.slice(0, -1);
      else if (typable(text, k) && a.own.length < 6000) a.own += text;
      return draw();
    }
    if (k.name === 'escape') leaveLane('Left waiting: nothing was saved.');
    else if (k.name === 'up') a.index = Math.max(0, a.index - 1);
    else if (k.name === 'down') a.index = Math.min(a.options.length - 1, a.index + 1);
    else if (k.name === 'return') {
      if (!a.options[a.index].own) { a.choice = a.options[a.index].label; a.step = 'review'; }
      else { if (!a.own && a.options.length === 1 && a.suggestion) a.own = a.suggestion; a.step = 'own'; }
    }
    else if (text === 'd') {
      const draft = lastReply();
      if (!draft) ui.notice = 'No Morse reply to draft from yet.';
      else Object.assign(a, { own: draft.text, draft, drafted: true, index: a.options.length - 1, step: 'own' });
    }
    return draw();
  };

  // ── guidance: the note, its conflict review, save ──
  const openGuidance = (draft = null) => {
    ui.lane = 'guidance'; ui.typing = false; ui.notice = null;
    ui.guidance = { step: 'edit', text: draft?.text ?? '', draft, applicable: [], source: draft ? `drafted from Morse's ${hhmm(draft.at)} reply · review before saving` : 'typed by you' };
    draw();
  };
  const fullGuidance = () => {
    const g = ui.guidance;
    leaveLane();
    return void suspended(() => lanes.newGuidance(at, g.draft ? { draft: { ...g.draft, text: g.text } } : { text: g.text }));
  };
  const guidanceKey = (text, k) => {
    const g = ui.guidance;
    if (k.ctrl && k.name === 'e') return fullGuidance();
    if (g.step === 'review') {
      if (k.name === 'escape') g.step = 'edit';
      else if (k.name === 'return') {
        if (g.applicable.length) return fullGuidance();
        try { saveGuidance(at, { text: g.text.trim(), draft: g.draft }); leaveLane('Guidance saved · until you withdraw it. Morse reads it from the next decision.'); }
        catch (e) { ui.notice = e.message; }
      }
      return draw();
    }
    if (k.name === 'escape') leaveLane('Guidance cancelled: nothing was saved.');
    else if (k.name === 'return') {
      if (!g.text.trim()) ui.notice = 'Type the guidance first.';
      else { g.applicable = applicableGuidance(currentState()?.guidance).map(n => `${n.task ?? 'project'}: ${n.text}`); g.step = 'review'; ui.notice = null; }
    } else if (k.name === 'backspace') g.text = g.text.slice(0, -1);
    else if (typable(text, k) && g.text.length < 4000) g.text += text;
    return draw();
  };

  const onKey = (text, k = {}) => {
    // Ghostty keeps the split running when Ops regains focus. Check again when the operator returns.
    if (k.sequence === `${ansiPrefix}O`) { lostFocus = true; return; }
    if (k.sequence === `${ansiPrefix}I`) {
      if (lostFocus) refresh = refreshMorseView(at, env);
      lostFocus = false;
      return draw();
    }
    if (k.ctrl && k.name === 'c') return close();
    if (ui.lane === 'answer') return answerKey(text, k);
    if (ui.lane === 'guidance') return guidanceKey(text, k);
    // Typing: every key is text until enter sends or esc stops; letters never switch a view here.
    if (ui.typing) {
      if (k.name === 'escape') { ui.typing = false; ui.input = ''; }
      else if (k.name === 'return') { const message = ui.input.trim(); ui.typing = false; ui.input = ''; if (message) send(message); }
      else if (k.name === 'backspace') ui.input = ui.input.slice(0, -1);
      else if (k.ctrl && k.name === 'u') ui.attached = [];
      else if (typable(text, k) && ui.input.length < 6000) ui.input += text;
      return draw();
    }
    if (text === '?') { ui.overlay = ui.overlay === 'help' ? null : 'help'; return draw(); }
    if (text === 'w') { ui.overlay = ui.overlay === 'doing' ? null : 'doing'; return draw(); }
    if (ui.overlay) { if (k.name === 'escape' || text === 'q') ui.overlay = null; return draw(); }
    const notice = ui.viewNotice; ui.viewNotice = null; ui.notice = null;
    if (text === 'v') {
      const s = ui.view === 'sessions' ? last.m?.sessionList?.[Math.min(ui.viewSelected, (last.m?.sessionList?.length ?? 1) - 1)] : null;
      ui.filter = s ? { session: s.id } : {};
      ui.view = 'messages'; ui.viewSelected = 0;
      return draw();
    }
    if (VIEW_KEYS[text] && !(text === 's' && ui.view === 'sessions')) { ui.view = VIEW_KEYS[text]; ui.viewSelected = 0; ui.viewOffset = 0; return draw(); }
    if (text === 'm') { focusPeer(env).then(n => { ui.notice = n; draw(); }); return draw(); }
    if (text === ',') return void suspended(() => lanes.panel(at, { model, env, reserve }));
    if (ui.view !== 'console') {
      if (k.name === 'escape' || text === 'q') ui.view = 'console';
      else if (k.name === 'up') { ui.viewSelected = Math.max(0, ui.viewSelected - 1); ui.viewOffset = Math.max(0, ui.viewOffset - 1); }
      else if (k.name === 'down') { ui.viewSelected += 1; ui.viewOffset += 1; }
      else if (text === 't' && ui.view === 'sessions') {
        const list = last.m?.sessionList ?? [], s = list[Math.min(ui.viewSelected, list.length - 1)];
        if (s) { ui.attached = [s.id]; ui.view = 'console'; ui.typing = true; }
      } else if (text === 'y' && ui.view === 'messages') {
        // y copies the selected exchange's body to the clipboard through this terminal (OSC 52); nothing is written.
        const r = selectedExchange(exchanges(currentState(), { log: [] }), ui.viewSelected, { filter: ui.filter });
        ui.viewNotice = copy(r ? `message ${r.id}` : '', r?.body ?? '', { write: (t) => Boolean(output.isTTY) && (output.write(clipboardSequence(t)), true) });
      } else ui.viewNotice = notice;
      return draw();
    }
    if (k.name === 'escape' || text === 'q') return close();
    if (k.name === 'up') ui.selected = Math.max(0, ui.selected - 1);
    else if (k.name === 'down') ui.selected += 1;
    else if (k.name === 'pageup' || k.name === 'pagedown') scroll((k.name === 'pageup' ? -1 : 1) * Math.max(1, last.streamHeight - 2));
    else if (text === 'G' || k.name === 'end') ui.anchor = null;
    else if (k.name === 'return') return openAnswer(ui.hint?.id ?? selectedQuestion());
    else if (text === 't') ui.typing = true;
    else if (text === 'g') return openGuidance();
    else if (text === 'd') { const draft = lastReply(); if (!draft) ui.notice = 'No Morse reply to draft from yet.'; else return openGuidance(draft); }
    else if (text === 'n') { ui.discussion = null; ui.hint = null; ui.anchor = null; ui.notice = 'A new discussion: it starts with your next message. The earlier one is kept.'; }
    else if (/^[1-3]$/.test(text ?? '')) { const s = last.suggestions[Number(text) - 1]; if (s) send(s); }
    else if (text === 'x') {
      const newest = queuedMessages(currentState()).at(-1);
      if (newest) { try { cancelQueued(at.dir, newest.id); ui.notice = 'Cancelled the newest queued message; nothing was sent.'; } catch (e) { ui.notice = e.message; } }
      else if (ui.away) ui.away = null;
      else ui.notice = 'Nothing queued.';
    } else if (text === 'o') {
      // What the newest reply read: an attached session opens its MESSAGES, anything else ACTIVITY.
      const reply = last.items.findLast(i => i.kind === 'morse');
      const session = reply?.reads?.sessions?.[0];
      if (!reply) ui.notice = 'No Morse reply yet.';
      else if (session) { ui.view = 'messages'; ui.filter = { session }; ui.viewSelected = 0; }
      else { ui.view = 'activity'; ui.viewOffset = 0; }
    } else if (k.ctrl && k.name === 'u') ui.attached = [];
    draw();
  };

  const tick = () => { ui.frame += 1; ui.flash = !ui.flash; draw(); };
  const close = () => {
    clearInterval(timer); input.off('data', reader.push); reader.reset();
    writeSeen(seen, new Date(now()).toISOString());
    try { input.setRawMode(false); } catch { /* the terminal is gone */ }
    input.pause();
    output.write(`${FOCUS_OFF}${SHOW}${CLEAR}`);
    closing?.();
  };

  // Input from before the first frame is dropped: what waited in the terminal (an ESC, a reply to the Ops menu) is not
  // the operator's to this console. The wait ends on a turn that has read the terminal, with no sequence half read.
  const reader = keyReader((text, k) => { if (!paused) onKey(text, k); });
  input.setRawMode(true); input.resume();
  output.write(FOCUS_ON + HIDE);
  input.on('data', reader.push);
  output.on('resize', () => { previous = ''; clear = true; draw(); });
  await settleInput(reader);
  paused = false;
  timer = setInterval(tick, TICK_MS);
  draw();
  await new Promise((resolve) => { closing = resolve; });
}

/**
 * m: focus the other split, the Ops tab's terminal (ORBIT_MORSE_PEER_TTY, which Ops sets when it opens the split).
 * Resolves to a notice when there is no split to go to, or Ghostty refuses.
 */
export function focusPeer(env = process.env) {
  const tty = env.ORBIT_MORSE_PEER_TTY;
  if (!tty || !/^\/dev\/ttys?\d+$/.test(tty)) return Promise.resolve('No HOME split here: the MORSE row opens this console in the Ops tab.');
  const script = `tell application "Ghostty" to focus (first terminal whose tty is "${tty}")`;
  return new Promise((resolve) => execFile('osascript', ['-e', script], { timeout: 3000 }, (e) => resolve(e ? `Ghostty did not focus HOME: ${e.message.split('\n')[0]}` : null)));
}
