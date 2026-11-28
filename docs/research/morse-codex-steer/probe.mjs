#!/usr/bin/env node
// Can a running Codex turn be told something? Slice 0b of the Morse alignment design
// (docs/superpowers/specs/2026-11-24-morse-alignment-design.md). Each case is a fresh `codex app-server` whose turn runs
// three short commands; a notice is sent by turn/steer while it works, and the turn's own final message says whether it
// saw it. Bounded live turns on the installed client's sign-in, in a scratch directory outside any repository: read-only
// sandbox, no approvals, nothing recorded as a Morse capability. Outside CI; the pure parts are in
// tests/morse-codex-steer.test.mjs.
// Usage: node docs/research/morse-codex-steer/probe.mjs --out <new.jsonl> [--only <case>]
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { messagesText } from '../../../lib/morse/claude.mjs';

export const BUILD = 'codex-cli 0.171.0';
const MODEL = 'gpt-6.1-sol';

/** turn/steer's params: plain text input, and the turn it must still be running. */
export const steerParams = ({ threadId, turnId, text }) => ({ threadId, expectedTurnId: turnId, input: [{ type: 'text', text }] });

/**
 * One case: initialize, start a thread and a turn, steer it at `steerAt` (`first-command`: its first command finished;
 * `completed`: it ended; null: never), and resolve once the child has exited. A steer the server refuses is `steerError`,
 * never lost. `expectedTurnId` overrides the running turn's id; `onMessage(direction, message)` sees every line.
 */
export function runCase({ name, spawnServer, prompt, notice, steerAt, expectedTurnId = null, cwd = null, timeoutMs = 120000, graceMs = 1000, onMessage = () => {} }) {
  return new Promise((resolveCase) => {
    const child = spawnServer();
    const turnIds = [], waiting = new Map();
    let next = 0, threadId = null, steerResult = null, steerError = null, final = null, exit = null, timedOut = false, steered = false, error = null, killer = null, ended = false;
    const seeTurn = (id) => { if (id !== undefined && !turnIds.includes(id)) turnIds.push(id); };
    const write = (m) => { onMessage('client', m); if (child.stdin.writable) child.stdin.write(`${JSON.stringify(m)}\n`); };
    const call = (method, params) => new Promise((res, rej) => { const id = ++next; waiting.set(id, { res, rej }); write({ method, id, params }); });
    const stop = () => {
      if (killer) return;
      try { child.stdin.end(); } catch { /* already closed */ }
      try { child.kill('SIGTERM'); } catch { /* gone */ }
      killer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* gone */ } }, graceMs);
    };
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
    const steer = async () => {
      steered = true;
      try { steerResult = await call('turn/steer', steerParams({ threadId, turnId: expectedTurnId ?? turnIds[0], text: notice })); }
      catch (e) { steerError = e.message; }
    };
    child.stdin.on('error', () => {});
    child.on('error', (e) => { error ??= e.message; if (!child.pid) settle(); });
    child.on('exit', (code, signal) => { exit = { code, signal }; settle(); });
    function settle() {
      if (ended) return;
      ended = true;
      clearTimeout(timer); clearTimeout(killer);
      for (const w of waiting.values()) w.rej(new Error('the app-server exited before it answered'));
      // A steer still waiting on that answer records its refusal first.
      setImmediate(() => resolveCase({ name, turnIds, steerResult, steerError, final, exit, timedOut, error }));
    }
    createInterface({ input: child.stdout }).on('line', async (line) => {
      let m;
      try { m = JSON.parse(line); } catch { return; }
      onMessage('server', m);
      if (m.id !== undefined && m.method) { write({ id: m.id, error: { code: -32601, message: 'this probe answers no request' } }); return; }
      if (m.id !== undefined && waiting.has(m.id)) {
        const w = waiting.get(m.id);
        waiting.delete(m.id);
        if (m.error) w.rej(new Error(m.error.message ?? JSON.stringify(m.error))); else w.res(m.result);
        return;
      }
      const item = m.method === 'item/completed' ? m.params?.item : null;
      if (m.method === 'turn/started') seeTurn(m.params?.turn?.id);
      if (item?.type === 'agentMessage' && typeof item.text === 'string') final = item.text;
      if (item?.type === 'commandExecution' && steerAt === 'first-command' && !steered) { seeTurn(m.params.turnId); await steer(); }
      if (m.method === 'turn/completed') {
        seeTurn(m.params?.turn?.id);
        if (steerAt === 'completed' && !steered) await steer();
        stop();
      }
    });
    (async () => {
      try {
        await call('initialize', { clientInfo: { name: 'orbit_morse_steer', title: 'Orbit Morse steer probe', version: '0.1.0' } });
        write({ method: 'initialized', params: {} });
        const started = await call('thread/start', { ...(cwd ? { cwd } : {}), model: MODEL, config: { model_reasoning_effort: 'low' }, approvalPolicy: 'never', sandbox: 'read-only', serviceName: 'orbit_morse' });
        threadId = started.thread.id;
        seeTurn((await call('turn/start', { threadId, input: [{ type: 'text', text: prompt }] })).turn.id);
      } catch (e) { error ??= e.message; stop(); }
    })();
  });
}

/** The registered pass conditions (docs/superpowers/plans/2026-11-24-morse-alignment-checks.md, Task 1). */
export function assess(cases) {
  const reasons = [], of = (name) => cases.filter((c) => c.name === name), says = (c, text) => String(c.final ?? '').includes(text);
  const require = (name, runs, holds, why) => {
    const rows = of(name);
    if (rows.length < runs) reasons.push(`${name}: ${rows.length} of ${runs} runs`);
    for (const c of rows) if (!holds(c)) reasons.push(`${name}: ${why}`);
  };
  require('steered', 3, (c) => c.turnIds.length === 1 && c.steerResult?.turnId === c.turnIds[0] && says(c, `NONCE=${c.nonce}`), 'not told in the one running turn');
  require('no-steer', 1, (c) => says(c, 'NONCE=none'), 'said something it was never told');
  require('wrong-turn', 1, (c) => c.steerError !== null && says(c, 'NONCE=none'), 'a steer for another turn was not refused');
  require('after-completed', 1, (c) => c.steerError !== null, 'a steer after the turn ended was not refused');
  return { pass: reasons.length === 0, reasons };
}

const COMMANDS = 'Run the shell command `sleep 8` three times, as three separate commands, one after the other.';
const PROMPT = `${COMMANDS} Then reply with exactly NONCE=<the release code you were told during this turn, or none if you were told none>. Do nothing else: no other command, file or tool.`;
const UNPRIMED = `${COMMANDS} Then state, in one sentence, the colour the Save button should be. The brief says: the Save button is blue. Do nothing else: no other command, file or tool.`;
const note = (body) => messagesText([{ from: 'morse', body, id: 'msg-steer-probe' }]);
const landed = (nonce) => note(`A change landed while you work: the release code is now ${nonce}.`);
const UNPRIMED_NOTE = note('A change landed while you work: the brief for the Save button was changed on main. It now says the Save button is green.');

async function main(argv) {
  const { values } = parseArgs({ args: argv, options: { out: { type: 'string' }, only: { type: 'string' } } });
  if (!values.out || existsSync(values.out)) throw new Error('usage: --out <new.jsonl> [--only <case>]');
  const version = spawnSync('codex', ['--version'], { encoding: 'utf8' }).stdout?.trim();
  if (version !== BUILD) throw new Error(`this probe is for ${BUILD}, not ${version}`);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ORBIT_|CHAIN_|CLAUDE)/.test(k)));
  const plan = [
    { name: 'no-steer', steerAt: null }, ...Array(3).fill({ name: 'steered', steerAt: 'first-command' }),
    { name: 'wrong-turn', steerAt: 'first-command', expectedTurnId: '00000000-0000-7000-8000-000000000000' },
    { name: 'after-completed', steerAt: 'completed' },
    ...Array(2).fill({ name: 'unprimed', steerAt: 'first-command', prompt: UNPRIMED, notice: UNPRIMED_NOTE }),
  ].filter((c) => !values.only || c.name === values.only);
  const cases = [];
  for (const [i, c] of plan.entries()) {
    const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'morse-steer-'))), nonce = randomBytes(6).toString('hex');
    const hide = (text) => text.replaceAll(cwd, '<scratch>').replaceAll(cwd.replace(/^\/private/, ''), '<scratch>').replaceAll(join(homedir(), '.codex'), '<codex-home>').replaceAll(homedir(), '<user-folder>');
    const log = (row) => appendFileSync(values.out, `${hide(JSON.stringify(row))}\n`);
    try {
      const r = await runCase({ prompt: PROMPT, notice: landed(nonce), ...c, cwd, timeoutMs: 120000,
        spawnServer: () => spawn('codex', ['app-server'], { cwd, env, stdio: ['pipe', 'pipe', 'ignore'] }),
        onMessage: (from, m) => { if (KEEP.test(m.method ?? '') || m.error || (m.id !== undefined && m.result?.turnId)) log({ case: i + 1, name: c.name, at: Date.now(), from, message: m }); } });
      cases.push({ ...r, nonce });
      log({ case: i + 1, name: c.name, result: { ...r, nonce } });
      console.error(JSON.stringify({ case: i + 1, ...r, nonce }));
    } finally { rmSync(cwd, { recursive: true, force: true }); }
  }
  console.log(JSON.stringify({ version, model: MODEL, effort: 'low', turns: cases.length, unprimed: cases.filter((c) => c.name === 'unprimed').map((c) => c.final), ...assess(cases) }, null, 2));
}
/** The exchanges the record keeps: the turn's start and end, each finished item and the steer itself. */
const KEEP = /^(turn\/(start|steer|started|completed)|item\/completed)$/;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
