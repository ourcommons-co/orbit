// Ledger rows are derived by a potentially minute-long history walk: the backlog CLI's `ledger --json`, or Orbit's own
// launch records when the CLI answers USAGE to it (launch-ledger.mjs). Reports never perform that walk implicitly.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, chmodSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from '../../plugin/lib/config.mjs';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { privateRouterDir, routerDir } from './gates.mjs';

const HERE = fileURLToPath(import.meta.url);
const ORBIT = resolve(import.meta.dirname, '../..');
export const HOUR = 60 * 60 * 1000;
export function readCache(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}
// Validate only fields this report consumes; extra ledger evidence stays forward-compatible.
const optionalText = v => v == null || typeof v === 'string';
const optionalNumber = v => v == null || Number.isFinite(v);
const ledgerRowsValid = rows => Array.isArray(rows) && rows.every(r => r && typeof r.id === 'string'
  && optionalText(r.harness) && optionalText(r.model)
  && (r.first_pass == null || typeof r.first_pass === 'boolean')
  && ['ci_attempts', 'refusals', 'cost_usd'].every(k => optionalNumber(r[k])));
function readLedgerCache(file) {
  try {
    const c = JSON.parse(readFileSync(file, 'utf8'));
    if (c?.v !== 1 || !Number.isFinite(Date.parse(c.as_of)) || !(c.rows === null || ledgerRowsValid(c.rows))) throw new Error('invalid ledger rows cache');
    return c;
  } catch (e) {
    return { v: 1, rows: null, as_of: null, head: null, why: e.code === 'ENOENT' ? 'ledger refresh pending; use --fresh to wait' : `ledger cache unreadable: ${e.message}` };
  }
}
export function cacheWrite(file, value) {
  writeAtomic(file, `${JSON.stringify(value)}\n`);
  chmodSync(file, 0o600);
}
export const mainHead = (main, env) => {
  const r = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: main, env, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};

const LAUNCH_LEDGER = join(ORBIT, 'lib/router/launch-ledger.mjs');
const lastLine = s => String(s ?? '').trim().split('\n').at(-1);

/** One subprocess's `{ ok, data }` answer. `{ usage: true }` when it answers that it has no such command. */
function answerOf(bin, args, { cwd, env, background, timeout, label, valid }) {
  const [cmd, ...rest] = background ? [process.execPath, join(ORBIT, 'ops/load.mjs'), 'run', '--priority', 'side', '--', bin, ...args] : [bin, ...args];
  const r = spawnSync(cmd, rest, { cwd, env, encoding: 'utf8', timeout, maxBuffer: 256 * 1024 * 1024 });
  if (r.error) throw r.error;
  let answer = null;
  try { answer = JSON.parse(r.stdout); } catch { /* reported below */ }
  if (answer?.ok === false && answer.code === 'USAGE') return { usage: true };
  if (r.status !== 0) throw new Error(`${label} exit ${r.status}: ${lastLine(r.stderr)}`);
  if (answer?.ok !== true || !valid(answer.data)) throw new Error(`${label} returned missing or malformed ledger rows`);
  return answer;
}

/**
 * The routing ledger's rows: the backlog CLI's `ledger --json` when it implements it, else (a USAGE answer, or no
 * CLI) rows derived from Orbit's own launch records (lib/router/launch-ledger.mjs). Throws what it could not read,
 * prefixed by `label`; `valid` checks the CLI's rows. Returns { rows, source: 'cli' | 'launches', skipped: [{ run, why }] }.
 */
export function readLedger(main, { cli = null, cwd = main, env = process.env, background = false, timeout = 35 * 60_000,
  label = 'ledger subprocess', valid = ledgerRowsValid } = {}) {
  if (cli) {
    const answer = answerOf(cli, ['ledger', '--json'], { cwd, env, background, timeout, label, valid });
    if (!answer.usage) return { rows: answer.data, source: 'cli', skipped: [] };
  }
  const derived = answerOf(process.execPath, [LAUNCH_LEDGER, main], { cwd: main, env, background, timeout, label: 'launch ledger subprocess', valid: ledgerRowsValid });
  if (derived.usage) throw new Error('launch ledger subprocess answered USAGE');
  return { rows: derived.data, source: 'launches', skipped: Array.isArray(derived.skipped) ? derived.skipped : [] };
}

/** Only an explicit --fresh or the background worker calls this. One walk at a time, including --fresh. */
export function refreshLedger(main, { env = process.env, now = Date.now(), background = false } = {}) {
  const dir = privateRouterDir(main);
  return withLock(join(dir, 'ledger-refresh.lock'), () => {
    const head = mainHead(main, env);
    let rows = null, why = null, source = null, skipped = [];
    try {
      const cli = readConfig(main)?.backlog?.cli;
      ({ rows, source, skipped } = readLedger(main, { cli: cli ? resolve(main, cli) : null, env, background }));
    } catch (e) { why = e.message; }
    const result = { v: 1, head, as_of: new Date(now).toISOString(), rows, why, source, skipped };
    cacheWrite(join(dir, 'ledger-rows.json'), result);
    cacheWrite(join(dir, 'ledger-request.json'), { at: now });
    return result;
  });
}

/** A timestamp under a short lock prevents a burst of reports from starting a burst of workers. */
export function ledgerForReport(main, { fresh = false, schedule = true, env = process.env, now = Date.now() } = {}) {
  if (fresh) return refreshLedger(main, { env, now });
  const dir = routerDir(main), file = join(dir, 'ledger-rows.json');
  const cached = readLedgerCache(file);
  if (!schedule) return cached; // A chooser preview must not start a background history walk.
  const head = mainHead(main, env);
  if (cached?.v === 1 && cached.head === head && now - Date.parse(cached.as_of) < HOUR) return cached;
  privateRouterDir(main);
  withLock(join(dir, 'ledger-request.lock'), () => {
    const requested = readCache(join(dir, 'ledger-request.json'));
    if (requested && now - requested.at < HOUR) return;
    cacheWrite(join(dir, 'ledger-request.json'), { at: now });
    const child = spawn(process.execPath, [HERE, main], { cwd: main, env, detached: true, stdio: 'ignore' });
    child.on('error', e => cacheWrite(file, { v: 1, head, as_of: new Date(now).toISOString(), rows: null, why: e.message }));
    child.unref();
  });
  return cached?.v === 1 ? cached : { rows: null, as_of: null, head: null, why: 'ledger refresh pending; use --fresh to wait' };
}

if (process.argv[1] && resolve(process.argv[1]) === HERE) {
  try { refreshLedger(resolve(process.argv[2]), { background: true }); }
  catch (e) { process.stderr.write(`router ledger: ${e.message}\n`); process.exitCode = 1; }
}
