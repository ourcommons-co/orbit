#!/usr/bin/env node
// aristotle_bar.mjs: the inline 🧠 Aristotle control at a brake (docs/ARISTOTLE.md), provider-neutral.
//
//   orbit aristotle open --provider claude|codex --parent-terminal <ghostty terminal id> --transcript <abs path>
//                        [--parent-session <id>] [--worktree <abs path>]
//       ensure a compact Ghostty split under the parent tab runs the bar: opened, preserved (the recorded
//       split still exists, as when Agent Deck reuses the tab) or restored (the parent tab was recreated).
//   orbit aristotle bar --provider ... --parent-terminal <id> --parent-session <id> --transcript <abs path>
//                       [--worktree <abs path>] [--poll-ms <n>] [--size <rows>x<cols> | --size-file <path>]
//       the bar itself, run inside that split: it polls the parent's transcript by absolute path, shows the
//       button only while a brake is current, and one SGR press/release on the button launches
//       `orbit aristotle --brake <manifest>` in a new Ghostty tab, once per brake. It reads only the transcript
//       and never types into the parent; stale sessions, a changed brake, repeated clicks and a destroyed
//       parent tab cannot launch or answer the wrong parent.
//   orbit aristotle brake-manifest --provider ... --transcript <abs path> [--parent-session <id>] [--out <file>]
//       the frozen manifest for the current brake, for a launch by hand.
//
// Ghostty is driven through osascript alone (tests put a fake one on PATH). The split takes Ghostty's measured
// minimum height (three rows in the research window); the bar renders into whatever it is given.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from '../lib/is-main.mjs';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { brakeManifest, currentBrake, parseRows, transcriptIdentity } from './aristotle_brake.mjs';
import { aristotleHome } from './aristotle_home.mjs';
import { ansiPrefix } from './style.mjs';

// Terminal control sequences are built on the shared style module's CSI prefix, the one escape writer in ops/.
const CSI = ansiPrefix, CSI_RE = CSI.replace('[', '\\[');
const MOUSE_ON = `${CSI}?1000h${CSI}?1006h`, MOUSE_OFF = `${CSI}?1000l${CSI}?1006l`, CLEAR = `${CSI}2J${CSI}H`;
const SGR_REPORT = new RegExp(`^${CSI_RE}<(\\d+);(\\d+);(\\d+)([Mm])`), OTHER_CSI = new RegExp(`^${CSI_RE}[0-9;<?]*[A-Za-z~]`);

const OPS = dirname(fileURLToPath(import.meta.url));
export const LABEL = '🧠 Aristotle';
/** The emoji is two cells wide; the hit box is row 1, columns 1..LABEL_CELLS. */
export const LABEL_CELLS = 12;
const cleanId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,256}$/.test(id);
const say = line => process.stderr.write(`${line}\n`);

/** SGR mouse reports and keys out of a raw input chunk: {type: press|release|key, x, y, button, key}. */
export function decodeInput(text) {
  const events = [];
  let rest = String(text);
  while (rest.length) {
    const m = SGR_REPORT.exec(rest); // safety-allow: regular-expression match
    if (m) { const button = Number(m[1]); events.push({ type: m[4] === 'M' ? 'press' : 'release', button: button & 3, x: Number(m[2]), y: Number(m[3]), motion: Boolean(button & 32) }); rest = rest.slice(m[0].length); continue; }
    const esc = OTHER_CSI.exec(rest); // safety-allow: regular-expression match
    if (esc) { rest = rest.slice(esc[0].length); continue; }
    events.push({ type: 'key', key: rest[0] }); rest = rest.slice(1);
  }
  return events;
}

/** Whether a click lands on the button: row 1, within the label's cells. */
export const onButton = ({ x, y }, cells = LABEL_CELLS) => y === 1 && x >= 1 && x <= cells;

/** The bar's text for a size: line 1 the button and its state, line 2 the brake's first words when there is room. */
export function render({ brake, state, columns = 80, rows = 1 }) {
  const detail = { none: 'no brake', ready: brake?.kind === 'ask' ? 'question waiting' : 'asked a question', launched: 'launched', stale: 'stale session', gone: 'parent tab gone' }[state] ?? state;
  const first = `${LABEL} · ${detail}`.slice(0, Math.max(0, columns));
  const lines = [first];
  if (rows >= 2 && brake) lines.push(brake.text.split('\n')[0].slice(0, Math.max(0, columns)));
  return lines.slice(0, Math.max(1, rows));
}

const script = (lines, ...args) => {
  const r = spawnSync('osascript', [...lines.flatMap(l => ['-e', l]), ...args], { encoding: 'utf8', timeout: 20000 });
  if (r.status !== 0) throw new Error(`osascript: ${(r.stderr || `exit ${r.status}`).trim().split('\n').pop()}`);
  return r.stdout.trim();
};
/** Ghostty through osascript: existence, a split under a terminal's tab, a tab running a command, typed text. */
export const ghostty = {
  exists: id => script(['on run argv', 'tell application "Ghostty" to return exists (terminal id (item 1 of argv))', 'end run'], id) === 'true',
  // The tab holding the terminal: its terminal ids before and after the split name the new one.
  split: (id, command) => script(['on run argv', 'tell application "Ghostty"',
    'set parentId to item 1 of argv', 'set found to false', 'set beforeIds to {}', 'set afterIds to {}',
    'repeat with w in windows', 'repeat with tb in tabs of w',
    'if (id of every terminal of tb) contains parentId then', 'set found to true', 'set beforeIds to id of every terminal of tb',
    'perform action "new_split:down" on terminal id parentId', 'set afterIds to id of every terminal of tb', 'end if',
    'end repeat', 'end repeat',
    'if not found then error "parent terminal not found"',
    'repeat with candidate in afterIds', 'if beforeIds does not contain (contents of candidate) then',
    'perform action "resize_split:down,10000" on terminal id (contents of candidate)',
    'tell terminal id (contents of candidate) to input text (item 2 of argv)', 'return contents of candidate', 'end if', 'end repeat',
    'error "no new split"', 'end tell', 'end run'], id, `${command}\n`),
  tab: (cwd, title, command) => script(['on run argv', 'tell application "Ghostty"',
    'set t to new tab in front window with configuration {initial working directory:(item 1 of argv)}',
    'perform action ("set_tab_title:" & (item 2 of argv)) on focused terminal of t', 'select tab t',
    'tell focused terminal of t to input text (item 3 of argv)', 'return id of focused terminal of t',
    'end tell', 'end run'], cwd, title, `${command}\n`),
};

const sq = s => `'${String(s).replace(/'/g, `'\\''`)}'`;
const recordFile = (base, terminal) => join(base, 'bars', `${terminal}.json`);
const readJson = file => { try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null; } catch { return null; } };

/** The shell line the bar split runs and the one a click launches; both through the installed `orbit`. */
export const barCommand = ({ orbit, provider, parentTerminal, parentSession, transcript, worktree, main }) => `cd ${sq(main)} && ${sq(orbit)} aristotle bar --provider ${provider} --parent-terminal ${sq(parentTerminal)} --parent-session ${sq(parentSession)} --transcript ${sq(transcript)}${worktree ? ` --worktree ${sq(worktree)}` : ''}`;
export const launchCommand = ({ orbit, provider, manifest, main }) => `cd ${sq(main)} && ${sq(orbit)} aristotle --brake ${sq(manifest)}${provider === 'codex' ? ' --codex' : ''}`;

/** Ensure the bar split under the parent tab: {state: opened|preserved|restored, split}. Refuses a gone parent. */
export function openBar({ provider, parentTerminal, parentSession = null, transcript, worktree = null, main, env = process.env, orbit = join(OPS, '..', 'bin', 'orbit'), driver = ghostty }) {
  if (!['claude', 'codex'].includes(provider)) throw new Error('provider must be claude or codex');
  if (!cleanId(parentTerminal)) throw new Error('--parent-terminal must be a Ghostty terminal id');
  if (typeof transcript !== 'string' || !transcript.startsWith('/') || !existsSync(transcript)) throw new Error('--transcript must be an existing absolute path');
  const identity = transcriptIdentity(provider, parseRows(readFileSync(transcript, 'utf8')));
  if (!identity) throw new Error('the transcript names no session yet');
  if (parentSession && parentSession !== identity.session) throw new Error('stale parent session: the transcript belongs to another session');
  parentSession = identity.session;
  if (!driver.exists(parentTerminal)) throw new Error(`parent terminal ${parentTerminal} is gone; nothing to attach to`);
  const base = aristotleHome({ env }), file = recordFile(base, parentTerminal);
  const record = readJson(file);
  if (record && record.parent?.session === parentSession && record.split && driver.exists(record.split)) return { state: 'preserved', parent: record.parent, split: record.split, record: file };
  const command = barCommand({ orbit, provider, parentTerminal, parentSession, transcript, worktree, main });
  const split = driver.split(parentTerminal, command);
  if (!cleanId(split)) throw new Error('Ghostty returned no split id');
  const next = { version: 1, parent: { provider, terminal: parentTerminal, session: parentSession }, transcript, worktree, split, at: new Date().toISOString() };
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); writeAtomic(file, JSON.stringify(next, null, 2));
  return { state: record ? 'restored' : 'opened', parent: next.parent, split, record: file };
}

/**
 * The bar: polls the transcript, renders into `out`, decodes `input`, launches once per brake. `size` gives
 * rows and columns (a function, re-read on resize). Returns a controller with `stop()`; `onEvent` sees every
 * decision as {event, ...} (the CLI prints them as JSON lines on stderr).
 */
export function runBar({ provider, parentTerminal, parentSession, transcript, worktree = null, main, project = null, env = process.env, input, out, size, pollMs = 2000, driver = ghostty, orbit = join(OPS, '..', 'bin', 'orbit'), onEvent = () => {}, launch = null, now = () => Date.now() }) {
  if (!['claude', 'codex'].includes(provider)) throw new Error('provider must be claude or codex');
  if (!cleanId(parentTerminal) || !cleanId(parentSession)) throw new Error('parent terminal and session ids are required');
  if (typeof transcript !== 'string' || !transcript.startsWith('/')) throw new Error('--transcript must be an absolute path');
  const base = aristotleHome({ env });
  const state = { brake: null, state: 'none', launched: null, pressed: null, lastSize: null, mtime: null, polls: 0, ended: false };
  const emit = event => onEvent(event);
  const draw = () => {
    const { rows, columns } = size();
    const lines = render({ brake: state.brake, state: state.state, rows, columns });
    out.write(`${CLEAR}${lines.join('\r\n')}`);
    emit({ event: 'render', rows, columns, state: state.state, lines });
  };
  const refresh = () => {
    let rows = [];
    try { const st = statSync(transcript); state.mtime = st.mtimeMs; rows = parseRows(readFileSync(transcript, 'utf8')); } catch { state.brake = null; state.state = 'none'; return; }
    const identity = transcriptIdentity(provider, rows);
    if (identity && identity.session !== parentSession) { state.brake = null; state.state = 'stale'; return; }
    const brake = currentBrake(provider, rows);
    state.brake = brake;
    state.state = !brake ? 'none' : state.launched === String(brake.id) ? 'launched' : 'ready';
  };
  const parentGone = () => { try { return !driver.exists(parentTerminal); } catch { return false; } };
  const end = (reason, code = 0) => { if (state.ended) return; state.ended = true; clearInterval(timer); out.write(`${MOUSE_OFF}${CLEAR}`); emit({ event: 'end', reason, code }); controller.onEnd?.(code); };
  const fire = () => {
    if (parentGone()) { emit({ event: 'refused', reason: 'parent tab gone' }); state.state = 'gone'; draw(); end('parent-gone', 2); return; }
    refresh();
    if (state.state !== 'ready' || !state.brake) { emit({ event: 'refused', reason: state.state === 'launched' ? 'already launched for this brake' : state.state === 'stale' ? 'stale session' : 'no brake' }); draw(); return; }
    let manifest;
    try { manifest = brakeManifest({ provider, transcript, main, project: project ?? {}, env, parentSession, terminal: parentTerminal, worktree }); }
    catch (error) { emit({ event: 'refused', reason: error.message }); draw(); return; }
    if (manifest.parent.brake !== String(state.brake.id).replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 100)) { emit({ event: 'refused', reason: 'the brake changed while reading it' }); refresh(); draw(); return; }
    const file = join(base, 'brakes', `${parentTerminal}-${manifest.parent.brake}.json`);
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); writeAtomic(file, JSON.stringify(manifest));
    const command = launchCommand({ orbit, provider, manifest: file, main });
    try { const tab = (launch ?? (m => driver.tab(main, `🧠 Aristotle · ${manifest.task.title.slice(0, 40)}`, launchCommand({ orbit, provider, manifest: m, main }))))(file); state.launched = manifest.parent.brake; emit({ event: 'launch', manifest: file, brake: manifest.parent.brake, parent: manifest.parent, tab, command }); }
    catch (error) { emit({ event: 'refused', reason: `launch failed: ${error.message}` }); }
    refresh(); draw();
  };
  const onInput = chunk => {
    for (const e of decodeInput(chunk.toString('utf8'))) {
      if (e.type === 'key' && (e.key === 'q' || e.key === '\u0003')) { end('quit'); return; }
      if (e.type === 'press' && e.button === 0 && !e.motion) { state.pressed = onButton(e) ? now() : null; if (!onButton(e)) emit({ event: 'ignored', reason: 'outside the button', x: e.x, y: e.y }); continue; }
      if (e.type === 'release' && e.button === 0) {
        const pressed = state.pressed; state.pressed = null;
        if (pressed === null || !onButton(e)) { emit({ event: 'ignored', reason: pressed === null ? 'release without a press on the button' : 'released outside the button', x: e.x, y: e.y }); continue; }
        fire();
      }
    }
  };
  const tick = () => {
    state.polls++;
    if (state.polls % 5 === 0 && parentGone()) { state.state = 'gone'; draw(); end('parent-gone', 2); return; }
    const before = `${state.state}:${state.brake?.id ?? ''}`;
    refresh();
    if (`${state.state}:${state.brake?.id ?? ''}` !== before) draw();
  };
  out.write(MOUSE_ON);
  refresh(); draw();
  input.on('data', onInput); input.on('end', () => end('input-closed'));
  const timer = setInterval(tick, pollMs);
  const controller = { stop: () => end('stopped'), redraw: draw, state, onEnd: null };
  return controller;
}

function parse(argv) {
  const o = { provider: 'claude', pollMs: 2000 };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i], value = argv[i + 1];
    const take = key => { if (value === undefined) throw new Error(`${flag} needs a value`); o[key] = value; i++; };
    if (flag === '--provider') take('provider');
    else if (flag === '--parent-terminal') take('parentTerminal');
    else if (flag === '--parent-session') take('parentSession');
    else if (flag === '--transcript') take('transcript');
    else if (flag === '--worktree') take('worktree');
    else if (flag === '--out') take('out');
    else if (flag === '--size') take('size');
    else if (flag === '--size-file') take('sizeFile');
    else if (flag === '--poll-ms') { take('pollMs'); o.pollMs = Number(o.pollMs); }
    else throw new Error(`invalid argument ${flag}`);
  }
  for (const key of ['transcript', 'worktree', 'out', 'sizeFile']) if (o[key]) o[key] = resolve(o[key]);
  return o;
}

export async function main(argv, { env = process.env, output = process.stdout } = {}) {
  const [command, ...rest] = argv;
  try {
    const o = parse(rest);
    const main_ = mainCheckout(env.ORBIT_MAIN || process.cwd());
    const project = loadProject(main_, { home: env.HOME ?? homedir() });
    const orbit = env.ORBIT_ARISTOTLE_ORBIT || join(OPS, '..', 'bin', 'orbit');
    if (command === 'brake-manifest') {
      const manifest = brakeManifest({ provider: o.provider, transcript: o.transcript, main: main_, project, env, parentSession: o.parentSession ?? null, terminal: o.parentTerminal ?? null, worktree: o.worktree ?? null });
      if (o.out) { writeAtomic(o.out, JSON.stringify(manifest)); output.write(`${o.out}\n`); } else output.write(`${JSON.stringify(manifest, null, 2)}\n`);
      return 0;
    }
    if (command === 'open') {
      const result = openBar({ ...o, main: main_, env, orbit });
      output.write(`${JSON.stringify(result)}\n`);
      return 0;
    }
    if (command === 'bar') {
      if (!o.parentSession) throw new Error('bar needs --parent-session');
      const parseSize = text => { const m = /^(\d+)x(\d+)$/.exec(String(text).trim()); return m ? { rows: Number(m[1]), columns: Number(m[2]) } : null; }; // safety-allow: regular-expression match
      const size = () => (o.sizeFile && existsSync(o.sizeFile) && parseSize(readFileSync(o.sizeFile, 'utf8'))) || (o.size && parseSize(o.size)) || { rows: process.stdout.rows ?? 1, columns: process.stdout.columns ?? 80 };
      if (process.stdin.isTTY) process.stdin.setRawMode(true);
      const bar = runBar({ ...o, main: main_, project, env, input: process.stdin, out: output, size, orbit, onEvent: event => process.stderr.write(`${JSON.stringify(event)}\n`) });
      const code = await new Promise(done => { bar.onEnd = done; process.on('SIGWINCH', bar.redraw); process.on('SIGTERM', () => bar.stop()); process.on('SIGINT', () => bar.stop()); });
      if (process.stdin.isTTY) process.stdin.setRawMode(false);
      process.stdin.pause();
      return code;
    }
    throw new Error(`unknown command ${command}`);
  } catch (error) {
    say(`aristotle ${command ?? ''}: ${error.message}`);
    return /invalid argument|needs|unknown command|must be/.test(error.message) ? 64 : 1;
  }
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
