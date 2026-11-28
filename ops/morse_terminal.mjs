// Small keyboard-only controls using the shared Ops palette and width-aware renderer.
import { StringDecoder } from 'node:string_decoder';
import { createInterface } from 'node:readline/promises';
import { paint, ansiPrefix } from './style.mjs';
import { fitRow } from './menu_sections.mjs';
import { textCols, wrap } from './markdown_view.mjs';

const CLEAR = `${ansiPrefix}2J${ansiPrefix}H`;
// SGR mouse reporting (1000 + 1006), on only while a picker draws, as the Aristotle bar does (ops/aristotle_bar.mjs).
export const MOUSE_ON = `${ansiPrefix}?1000h${ansiPrefix}?1006h`, MOUSE_OFF = `${ansiPrefix}?1000l${ansiPrefix}?1006l`;
const CSI_RE = ansiPrefix.replace('[', '\\[');
const SGR_REPORT = new RegExp(`^${CSI_RE}<(\\d+);(\\d+);(\\d+)([Mm])`);
const SEQUENCES = { A: 'up', B: 'down', H: 'home', F: 'end', '1~': 'home', '4~': 'end', '7~': 'home', '8~': 'end', Z: 'shift-tab' };
/** Two presses on one row within this many milliseconds are a double-click. */
export const DOUBLE_CLICK_MS = 500;
export const plain = value => String(value ?? '').replace(/\x1b\][\s\S]*?(?:\x07|\x1b\\)/g, '').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
const line = value => plain(value).replace(/\s+/g, ' ');

/** How long an ESC, or a sequence that has not finished, waits for the rest of it (readline's own timeout). */
const ESCAPE_MS = 500;
/** How long a Morse view drops input before its first frame: what waited in the terminal, and what trails in behind it. */
const SETTLE_MS = 100;
// What a terminal sends as one sequence: CSI (and the Linux console's ESC [ [ form), a control string (DCS, SOS, OSC, PM
// or APC, up to BEL or ST), or SS3. BEGUN is one so far, without its end.
const SEQUENCE = /^\x1b(?:\[\[?[0-?]*[ -/]*[@-~]|[PX\]^_][^\x00-\x1f]*(?:\x07|\x1b\\)|O[0-9;]*[@-~])/;
const BEGUN = /^\x1b(?:\[\[?[0-?]*[ -/]*|[PX\]^_][^\x00-\x1f]*|O[0-9;]*)/;
const UNFINISHED = new RegExp(`^(?:\\x1b?${BEGUN.source.slice(1)}|\\x1b)\\x1b?$`);
const SEQUENCE_KEYS = { A: 'up', B: 'down', F: 'end', '4~': 'end', '8~': 'end', '5~': 'pageup', '6~': 'pagedown', '[5~': 'pageup', '[6~': 'pagedown' };
const CONTROL_KEYS = { '\r': 'return', '\n': 'enter', '\t': 'tab', '\b': 'backspace', '\x7f': 'backspace' };
/** One character as a key, in readline's shape. */
const charKey = (ch, meta = false) => {
  const ctrl = !CONTROL_KEYS[ch] && ch <= '\x1a';
  return { sequence: ch, name: CONTROL_KEYS[ch] ?? (ctrl ? String.fromCharCode(ch.charCodeAt(0) + 96) : ch.toLowerCase()), ctrl, meta };
};

/**
 * The terminal's input as keys: onKey(text, key), as readline's keypress events have them. Readline splits a terminal's
 * reply (a cell size, a cursor position, a mouse report, a colour) into typed characters; this takes every sequence
 * whole, however its bytes arrive, and passes on only a key's or a focus report's. An ESC nothing follows is esc; a
 * sequence that never finishes is dropped. A control character ends an unfinished one and is a key, so ctrl-c always is.
 * Consumers can supply their navigation map and observe complete sequences (for example, SGR mouse reports).
 */
export function keyReader(onKey, { onSequence = () => {}, sequenceKeys = SEQUENCE_KEYS } = {}) {
  const decoder = new StringDecoder('utf8');
  let buffer = '', timer = null;
  const clear = () => { clearTimeout(timer); timer = null; };
  const take = (n) => { clear(); const taken = buffer.slice(0, n); buffer = buffer.slice(n); return taken; };
  const character = () => take(String.fromCodePoint(buffer.codePointAt(0)).length);
  const sequence = (s, name) => onKey(undefined, { sequence: s, name, ctrl: false, meta: false });
  const reset = () => { clear(); buffer = ''; };
  const late = () => { const esc = /^\x1b+$/.test(buffer); reset(); if (esc) sequence('\x1b', 'escape'); };
  const push = (chunk) => {
    buffer += typeof chunk === 'string' ? chunk : decoder.write(chunk);
    while (buffer) {
      if (buffer[0] !== '\x1b') { const ch = character(); onKey(ch, charKey(ch)); continue; }
      const whole = buffer.match(SEQUENCE)?.[0], begun = buffer.match(BEGUN)?.[0];
      if (whole) {
        take(whole.length);
        onSequence(whole);
        // A modifier (ESC [ 1;2 A, a shifted arrow) is not read.
        const name = /^\x1b(?:\[|O)/.test(whole) ? sequenceKeys[whole.slice(2).replace(/^[0-9;]+(?=[A-Z]$)|;[0-9]+(?=~$)/, '')] : undefined;
        if (name || whole === `${ansiPrefix}I` || whole === `${ansiPrefix}O`) sequence(whole, name);
      } else if (UNFINISHED.test(buffer)) {
        // One deadline, from its first byte: what is typed behind it cannot keep it waiting.
        timer ??= setTimeout(late, ESCAPE_MS);
        return;
      } else if (begun) take(begun.length);
      else if (buffer[1] === '\x1b') { take(1); if (!BEGUN.test(buffer)) sequence('\x1b', 'escape'); }   // ESC before a sequence is its meta prefix
      else { take(1); onKey(undefined, charKey(character(), true)); }
    }
  };
  return { push, reset, pending: () => buffer.length > 0 };
}

/** Drop queued input and unfinished replies before the first frame, after a turn that has read the terminal. */
export async function settleInput(reader) {
  do {
    await new Promise(resolve => setTimeout(resolve, SETTLE_MS));
    await new Promise(resolve => setImmediate(resolve));
  } while (reader.pending());
}

const pickerReader = onEvent => keyReader((text, k) => {
  if (k.meta) return;
  const name = k.ctrl && k.name === 'c' ? 'ctrl-c' : k.name === 'enter' ? 'return' : k.name === ' ' ? 'space' : k.name;
  onEvent({ type: 'key', name: ['escape', 'ctrl-c', 'return', 'tab', 'space', ...Object.values(SEQUENCES)].includes(name) ? name : null, text: text ?? '' });
}, {
  sequenceKeys: SEQUENCES,
  onSequence(sequence) {
    const mouse = sequence.match(SGR_REPORT);
    if (!mouse) return;
    const b = Number(mouse[1]);
    onEvent({ type: mouse[4] === 'M' ? 'press' : 'release', button: b & 3, wheel: Boolean(b & 64), motion: Boolean(b & 32), x: Number(mouse[2]), y: Number(mouse[3]) });
  },
});

/**
 * A raw input chunk as picker events: { type: 'press' | 'release', button, x, y } for an SGR mouse report, else
 * { type: 'key', name, text }. Mouse reports never become keys, so a click's digits are never taken for 1–9.
 */
export function decodeInput(chunk) {
  const events = [];
  const reader = pickerReader(event => events.push(event));
  if (String(chunk) === '\x1b') events.push({ type: 'key', name: 'escape', text: '' });
  else reader.push(chunk);
  reader.reset(); // This one-shot helper drops incomplete sequences; live views retain their reader across chunks.
  return events;
}

/** Which row a terminal row (1-based) shows, as renderPicker lays rows out: title, notice, then the rows. */
const layout = (count, selected, height) => {
  const room = Math.max(1, height - 7), start = Math.max(0, Math.min(selected - Math.floor(room / 2), count - room));
  return { room, start, rowAt: (y) => { const i = start + (y - 3); return y >= 3 && y < 3 + room && i < count ? i : null; } };
};

export function renderPicker({ title, rows, selected = 0, marked = null, detail = '', width = 80, height = 24, notice = '' }) {
  const { room, start } = layout(rows.length, selected, height);
  return [paint('info', fitRow(line(title), width)), fitRow(line(notice), width),
    ...rows.slice(start, start + room).map((r,i) => {
      const index = start + i;
      // The first nine rows carry their number key.
      return paint(index === selected ? 'accent' : '0', fitRow(`${index === selected ? '▶' : ' '} ${index < 9 ? index + 1 : ' '}  ${marked ? (marked.has(index) ? '[x] ' : '[ ] ') : ''}${line(r.label ?? r)}`, width));
    }), '', fitRow(line(detail), width), paint('dim', fitRow(`↑↓ move · 1-9 pick · tab next · click selects · enter ${marked ? 'reviews selections' : 'or double-click opens'} · ${marked ? 'space marks · ' : ''}esc back`, width))].join('\n');
}

/**
 * The shared picker (FOR YOU, the MORSE panel, the console's lanes). Keys: arrows, home and end move; 1–9 select the
 * first nine rows and tab the next one, without opening it; space marks in a multi-pick; enter opens; esc and ctrl-c
 * leave with nothing. Mouse: a click on a row selects it, a double-click (two presses on one row within
 * DOUBLE_CLICK_MS) opens it as enter would, and a click anywhere else does nothing. A single key or click never opens:
 * what it opens is a review step or another choice, never a save. Mouse reporting is on only while it draws.
 */
async function runView(title, rows, reading, { selected = 0, multi = false, marked = [], notice = () => '', input = process.stdin, output = process.stdout, now = Date.now } = {}) {
  if (!input.isTTY || !output.isTTY) throw new Error('The Morse panel requires an interactive terminal; use status --json for scripts');
  if (!rows.length) rows = [{ label: 'Nothing here yet', value: null }];
  let index = Math.max(0, Math.min(selected, rows.length - 1));
  const marks = new Set(marked), raw = input.isRaw;
  input.setRawMode(true); input.resume();
  if (reading === null) output.write(MOUSE_ON);
  return new Promise(resolve => {
    let previous = '', lastPress = null, sawData = false, finished = false, ready = false;
    let readingRoom = 1;
    const draw = () => {
      if (!ready || finished) return;
      const width = Math.max(2, output.columns ?? 80), height = output.rows ?? 24;
      let screen;
      if (reading !== null) {
        // No picker prefix or fitRow on body text: wrapping must preserve every character.
        rows = reading.split('\n').flatMap(row => {
          if (textCols(row) <= width) return [row];
          const indent = row.match(/^ */)[0];
          return wrap(row.trimStart(), width, textCols(indent) < width ? indent : '', textCols(indent) < width ? indent : '');
        });
        const hint = wrap('↑↓ scroll · home/end · enter/esc continue', width);
        // Leave the last terminal row for the trailing CRLF, so it cannot scroll the title off.
        readingRoom = Math.max(1, height - 4 - hint.length);
        index = Math.max(0, Math.min(index, rows.length - readingRoom));
        screen = [paint('info', fitRow(`${line(title)} · ${index + 1}/${rows.length}`, width)), '', ...rows.slice(index, index + readingRoom), '', ...hint.map(row => paint('dim', row))].join('\n');
      } else screen = renderPicker({ title, rows, selected: index, marked: multi ? marks : null, detail: rows[index]?.detail ?? '', width: output.columns ?? 80, height: output.rows ?? 24, notice: notice() });
      if (screen !== previous) { output.write(`${CLEAR}${screen.replace(/\n/g, '\r\n')}\r\n`); previous = screen; }
    };
    const done = value => {
      if (finished) return;
      finished = true;
      reader.reset(); clearInterval(timer); input.off('keypress', key); input.off('data', data); output.off('resize', draw);
      output.write(MOUSE_OFF); input.setRawMode(Boolean(raw)); input.pause(); output.write(CLEAR); resolve(value);
    };
    const open = () => done(multi ? [...marks].sort((a,b) => a-b).map(i => rows[i].value ?? i) : rows[index].value ?? null);
    const act = (name, text = '') => {
      if (name === 'escape' || name === 'ctrl-c') return done(null);
      if (reading !== null) {
        if (name === 'return') return done(null);
        if (name === 'up') index -= 1;
        if (name === 'down') index += 1;
        if (name === 'home') index = 0;
        if (name === 'end') index = rows.length - readingRoom;
        draw(); return;
      }
      if (name === 'up') index = (index - 1 + rows.length) % rows.length;
      if (name === 'down' || name === 'tab') index = (index + 1) % rows.length;
      if (name === 'shift-tab') index = (index - 1 + rows.length) % rows.length;
      if (name === 'home') index = 0;
      if (name === 'end') index = rows.length - 1;
      if (!name && /^[1-9]$/.test(text) && Number(text) <= rows.length) index = Number(text) - 1;
      if (multi && name === 'space') { if (marks.has(index)) marks.delete(index); else marks.add(index); }
      if (name === 'return') return open();
      draw();
    };
    const click = (e) => {
      if (reading !== null) return;
      if (e.type !== 'press' || e.button !== 0 || e.wheel || e.motion) return;
      const row = layout(rows.length, index, output.rows ?? 24).rowAt(e.y);
      if (row === null) { lastPress = null; return; }   // the title, a divider, the detail or the hint line: nothing
      const at = now(), double = lastPress && lastPress.row === row && at - lastPress.at <= DOUBLE_CLICK_MS;
      index = row;
      if (double) { lastPress = null; return open(); }
      lastPress = { row, at };
      draw();
    };
    // Only the shared reader decodes raw data; readline must not turn a reply into a second stream of keys.
    const reader = pickerReader(e => {
      if (!ready || finished) return;
      if (e.type === 'key') act(e.name, e.text); else click(e);
    });
    const data = chunk => { sawData = true; reader.push(chunk); };
    const key = (text, k = {}) => {
      if (!ready || sawData || finished) return;
      if (k.ctrl && k.name === 'c') return act('ctrl-c');
      act(['escape', 'up', 'down', 'home', 'end', 'tab', 'space', 'return'].includes(k.name) ? k.name : k.shift && k.name === 'tab' ? 'shift-tab' : null, k.name && k.name.length > 1 ? '' : text ?? '');
    };
    // The redraw never holds the process open by itself: the terminal's input does that while the picker waits.
    const timer = setInterval(draw, 1500);
    timer.unref?.();
    input.prependListener('data', data); input.on('keypress', key); output.on('resize', draw);
    settleInput(reader).then(() => { ready = true; draw(); });
  });
}

export async function textInput(label, initial = '') {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try { const waiting = rl.question(`${plain(label)}\n> `); if (initial) rl.write(plain(initial)); return (await waiting).trim(); }
  finally { rl.close(); }
}

/** Choices retain their numbered, mouse-enabled picker. Reading views share its input and cleanup path. */
export function pick(title, rows, options = {}) {
  return runView(title, rows, null, options);
}

export async function viewText(title, text, options = {}) {
  await runView(title, [], plain(text), options);
}
