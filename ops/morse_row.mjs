// morse_row.mjs: the Ops menu's MORSE row (docs/OPS-MENU.md, "Morse"), pure over Morse's journal state: the questions
// for you, whether the host is running, stopped, unresponsive (its heartbeat overdue) or dead (its process gone), the
// grant when it answers nothing, and what the host holds. The menu publisher (ops/menu_state.mjs, `morse`) writes it to
// <cache>/morse.row as "<level>\t<label>" beside the pane; ops_view.sh draws the row from that file and never computes
// it. Enter opens the console; ctrl-s and ctrl-x start and stop the host after a confirm (ops_menu.zsh,
// _ops_morse_host); p pretypes `orbit morse status`. Nothing here starts or stops anything. Spec: tests/ops-morse.test.mjs.
import { attentionOf } from '../lib/morse/attention.mjs';
import { hostLive } from '../lib/morse/host.mjs';

/** Morse's hand-run commands: the key, the command, what it does. p on the row pretypes `status` (ops/pretype.mjs). */
export const MORSE_ACTIONS = Object.freeze([
  Object.freeze({ key: 'status', command: 'orbit morse status', text: 'the host, its grant and the waiting questions' }),
  Object.freeze({ key: 'grant', command: 'orbit morse grant project-lead', text: 'delegate the eligible backlog to Morse' }),
  Object.freeze({ key: 'run', command: 'orbit morse run', text: 'start the host here, in the foreground' }),
  Object.freeze({ key: 'stop', command: 'orbit morse stop', text: 'stop the host; workers and the journal stay' }),
]);

/** The command a key names, or null for an unknown key. */
export const morseCommand = (key) => MORSE_ACTIONS.find((a) => a.key === key)?.command ?? null;

const day = (iso) => (Number.isFinite(Date.parse(iso)) ? new Date(iso).toISOString().slice(0, 10) : String(iso));

/** Whether a process is there to signal (EPERM: there, another user's). */
const pidAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/**
 * The facts the row states: { host: 'running' | 'stopped' | 'unresponsive' | 'dead', stage, grant: { revision, until,
 * state: 'in force' | 'expired' | 'revoked' } | null, waiting, forYou, onlyYou, transfers, enrolled }. A running host
 * whose heartbeat is overdue is unresponsive while its process is there, dead once it is gone. `isAlive` is injected so
 * a fixture journal can show either.
 */
export function morseRowFacts(state, { now = Date.now(), isAlive } = {}) {
  if (!state) return { host: 'stopped', stage: null, grant: null, waiting: 0, forYou: 0, onlyYou: 0, transfers: 0, enrolled: 0 };
  const h = state.host ?? {};
  const live = hostLive(state, { now, ...(isAlive ? { isAlive } : {}) });
  const host = h.state !== 'running' ? 'stopped' : live ? 'running' : (isAlive ?? pidAlive)(h.pid) ? 'unresponsive' : 'dead';
  const g = state.grant;
  const grant = !g ? null : { revision: g.revision ?? null, until: g.valid_until ?? null,
    state: g.revoked ? 'revoked' : g.valid_until && Date.parse(g.valid_until) <= +now ? 'expired' : 'in force' };
  const a = attentionOf(state, { now, isAlive });
  const yours = a.questions.filter((q) => q.operator);
  return { host, stage: h.stage ?? state.settings?.stage ?? null, grant, waiting: a.questions.length, forYou: yours.length,
    onlyYou: yours.filter((q) => q.authority === 'operator' || ['permission', 'failure'].includes(q.class)).length,
    transfers: a.transfers.length, enrolled: Object.values(state.sessions ?? {}).filter((s) => s.status === 'active').length };
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const HOST_WORDS = { running: '● running', stopped: '○ stopped', unresponsive: '⚠ unresponsive', dead: '✗ dead: the host went without stopping' };

/**
 * The row's level and label: "<needs|live|idle>\t<label>", as DRAIN's and EINSTEIN's rows are kept (1b and 1c of
 * design/handoffs/T-MWRO4WZKCKM5). Questions for you lead, as DRAIN's do: `MORSE · 2 need you · 1 only you · ● running`.
 * Otherwise the host, then what it holds: `MORSE · ● running · 1 transfer · 7 enrolled`. A grant that answers nothing
 * says so: `MORSE · ✗ grant expired 11-20 · answers nothing`. Each state has its glyph and word.
 */
export function morseRow(state, options = {}) {
  const f = morseRowFacts(state, options);
  const update = state?.host?.exitCode === 'version';
  const host = update ? '○ stopped for an update: restart with orbit morse start' : HOST_WORDS[f.host];
  const grantGone = f.grant && f.grant.state !== 'in force';
  let parts;
  if (f.forYou) parts = ['MORSE', `${f.forYou} need${f.forYou === 1 ? 's' : ''} you`, ...(f.onlyYou ? [`${f.onlyYou} only you`] : []), host];
  else if (grantGone) parts = ['MORSE', f.grant.state === 'expired' ? `✗ grant expired ${day(f.grant.until).slice(5)}` : '✗ grant revoked', 'answers nothing', ...(f.host === 'running' ? [] : [host])];
  else if (f.host === 'running') parts = ['MORSE', host, ...(f.transfers ? [plural(f.transfers, 'transfer')] : []), `${f.enrolled} enrolled`, ...(f.grant ? [] : ['no grant'])];
  else parts = ['MORSE', host, ...(f.host === 'stopped' && !update ? ['questions come to you'] : [])];
  const level = update || ['dead', 'unresponsive'].includes(f.host) || f.forYou || grantGone ? 'needs' : f.host === 'running' ? 'live' : 'idle';
  return `${level}\t${parts.join(' · ')}`;
}
