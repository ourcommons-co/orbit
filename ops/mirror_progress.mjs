// mirror_progress.mjs: what a Beam (Mirror) tab shows while its unattended turn runs. Mirror's `exec` prints nothing
// between its session line and its final answer, and its log stays empty at the default level, but it records every
// step in its agent store as it happens. This follows the turn's recorded session there through
// lib/mirror-adapter.mjs, the only place that knows the store, and writes one short line per step to the terminal.
// It reads only and keeps nothing. The text comes from the model and its tools, so every line is reduced to printable
// characters before it reaches the terminal. A store it cannot read never affects the turn.

export const POLL_MS = 2000;
/** A turn this quiet says it is still waiting, so a long model request does not look like a hang. */
export const QUIET_MS = 60_000;
/** Consecutive failed reads before the tab says the feed is unavailable: Mirror's writes can briefly lock its store. */
export const FAILURE_LIMIT = 5;
const DEFAULT_COLUMNS = 120;

// Escape sequences go whole, so their parameters do not survive as text; any other control character becomes a space.
const ESCAPES = /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)?|[@-_])|\x9b[0-?]*[ -/]*[@-~]/g;
const CONTROLS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;

/** Text from the model or a tool as one printable line. */
export function printable(text) {
  return String(text ?? '').replace(ESCAPES, '').replace(CONTROLS, ' ').replace(/\s+/g, ' ').trim();
}

const firstLine = (text) => String(text ?? '').trim().split('\n', 1)[0];

function fit(line, columns) {
  const chars = [...line];
  return chars.length <= columns ? line : `${chars.slice(0, Math.max(1, columns - 1)).join('')}…`;
}

function arg(args, ...names) {
  let parsed;
  try { parsed = JSON.parse(args ?? ''); } catch { return null; }
  if (parsed === null || typeof parsed !== 'object') return null;
  for (const name of names) if (typeof parsed[name] === 'string') return parsed[name];
  return null;
}

/** One tool call in a few words: the command without its leading cd into the worktree, or the path or pattern. */
export function describeTool(name, args, worktree = null) {
  const inside = (path) => (worktree && path.startsWith(`${worktree}/`) ? path.slice(worktree.length + 1) : path);
  if (name === 'bash') {
    const command = arg(args, 'command');
    if (command === null) return 'bash';
    const here = worktree && [`cd ${worktree} && `, `cd "${worktree}" && `, `cd '${worktree}' && `].find((p) => command.startsWith(p));
    return `$ ${firstLine(here ? command.slice(here.length) : command)}`;
  }
  const target = arg(args, 'file_path', 'path', 'pattern', 'query');
  return target === null ? name : `${name} ${inside(firstLine(target))}`;
}

const clock = (at) => {
  if (at === null || at === undefined) return '--:--:--';
  const d = new Date(at), two = (n) => String(n).padStart(2, '0');
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
};

/** The line for one activity event, or null when it has nothing to show. */
export function activityLine(event, { worktree = null, columns = DEFAULT_COLUMNS } = {}) {
  let text = null;
  if (event.kind === 'thought') text = `· ${printable(firstLine(event.text))}`;
  else if (event.kind === 'tool') text = printable(describeTool(event.name, event.args, worktree));
  else if (event.kind === 'failed') text = `✗ ${event.exit ? `exit ${event.exit}` : printable(event.name)}: ${printable(firstLine(event.text))}`;
  else if (event.kind === 'error') text = `! ${printable(firstLine(event.text))}`;
  else if (event.kind === 'compaction') text = '~ context compacted';
  return text === null ? null : fit(`  ${clock(event.at)} ${text}`, columns);
}

export function duration(ms) {
  const seconds = Math.max(0, Math.round(ms / 1000)), minutes = Math.floor(seconds / 60), hours = Math.floor(minutes / 60);
  if (hours) return `${hours}h${String(minutes % 60).padStart(2, '0')}m`;
  return minutes ? `${minutes}m${String(seconds % 60).padStart(2, '0')}s` : `${seconds}s`;
}

const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** The turn in one line. Tokens are as recorded; Mirror records no dollars, so none are shown. */
export function summaryLine(s) {
  const failed = s.failed ? ` (${s.failed} failed)` : '';
  const unread = s.malformed ? `; ${count(s.malformed, 'entry', 'entries')} unreadable` : '';
  return `the turn took ${duration(s.elapsed)}: ${count(s.tools, 'tool call')}${failed}, ${count(s.requests, 'model request')}, `
    + `${count(s.prompt_tokens, 'prompt token')} (${s.cached_tokens.toLocaleString('en-US')} cached), ${count(s.completion_tokens, 'output token')}${unread}`;
}

/**
 * Follow one session until stopped. `read({ session, after })` is the adapter's activity reader: rows after a sequence,
 * null while the store does not exist. `stop()` reads once more, so the turn's last steps are shown, and returns the
 * totals. No failure here escapes to the turn.
 */
export function watchTurn({ session, read, write, worktree = null, columns = DEFAULT_COLUMNS, intervalMs = POLL_MS, quietMs = QUIET_MS, now = Date.now }) {
  const started = now();
  const stats = { tools: 0, failed: 0, requests: 0, prompt_tokens: 0, cached_tokens: 0, completion_tokens: 0, malformed: 0, elapsed: 0 };
  let after = 0, failures = 0, warned = false, lastSeen = started, lastQuiet = started, stopped = false;
  const emit = (line) => { try { write(`${line}\n`); } catch { /* a closed terminal does not stop the turn */ } };
  const take = (entry) => {
    if (entry.usage) {
      stats.requests += 1;
      stats.prompt_tokens += entry.usage.prompt_tokens;
      stats.cached_tokens += entry.usage.cached_tokens;
      stats.completion_tokens += entry.usage.completion_tokens;
    }
    for (const event of entry.events) {
      if (event.kind === 'tool') stats.tools += 1;
      if (event.kind === 'failed') stats.failed += 1;
      const line = activityLine(event, { worktree, columns });
      if (line) emit(line);
    }
  };
  const poll = () => {
    let batch;
    try { batch = read({ session, after }); }
    catch (e) {
      failures += 1;
      if (failures >= FAILURE_LIMIT && !warned) {
        warned = true;
        emit(`  live activity is unavailable (${printable(e.message)}); the turn carries on`);
      }
      return;
    }
    failures = 0;
    if (batch) {
      stats.malformed += batch.malformed;
      after = batch.last;
      for (const entry of batch.entries) take(entry);
      if (batch.entries.length || batch.malformed) { lastSeen = now(); lastQuiet = lastSeen; }
    }
    const t = now();
    if (!stopped && t - lastSeen >= quietMs && t - lastQuiet >= quietMs) {
      lastQuiet = t;
      emit(`  ${clock(t)} … waiting on the model, quiet for ${duration(t - lastSeen)}`);
    }
  };
  poll();
  const timer = setInterval(poll, intervalMs);
  timer.unref?.();
  return {
    stop() {
      if (!stopped) { stopped = true; clearInterval(timer); poll(); stats.elapsed = now() - started; }
      return { ...stats };
    },
  };
}
