#!/usr/bin/env node
// FOR YOU consumes snapshots only. Collection and lifecycle belong to the Ops cache worker.
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ansiPattern, notifySequence, palette, paint, pathLink, reset, taskLink } from './style.mjs';
import { cpCols } from './markdown_view.mjs';
import { fitRow } from './menu_sections.mjs';
import { status as keepAwakeStatus } from './keep_awake.mjs';
import { summary as keepAwakeSummary, row as keepAwakeRow, pane as keepAwakePane } from './keep_awake_view.mjs';
import { hasDetail, parseLive, previewText } from './backlog_view.mjs';
import { readMorse, transferWaits } from '../lib/morse/attention.mjs';
import { morseConfig } from '../lib/morse/session.mjs';
import { homeBlock, morseModel, needsYouItems, shortAddress } from './morse_home.mjs';

/**
 * The collection's one Morse read (lib/morse/attention.mjs readMorse): FOR YOU's attention summary and, from the same
 * state, HOME's Morse model (ops/morse_home.mjs morseModel), which the MORSE block and NEEDS YOU draw from. A project
 * with no journal and Morse off has no model, so HOME shows no MORSE block.
 */
export function morseSource(main, { env = process.env, now = Date.now() } = {}) {
  const { attention, state, error } = readMorse(main, { env, now });
  const home = state || error || morseConfig(main, env).enabled ? morseModel(state, { error, now }) : null;
  // Sessions waiting on a transfer for ten minutes or more, for the notifications below (T-MWRO4WZKCKM5).
  return { ...attention, home, waits: state ? transferWaits(state, { now }) : [] };
}

/** Morse's desktop notifications unless the project sets morse.notify (docs/CONFIG.md). */
export const NOTIFY_DEFAULTS = Object.freeze({ enabled: true, afterSeconds: 30, perHour: 6 });
const HOUR_MS = 3_600_000, WEEK_MS = 7 * 24 * HOUR_MS;
const cut120 = (s) => { const t = String(s ?? '').replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > 120 ? `${t.slice(0, 119)}…` : t; };

/**
 * Which Morse questions to notify the operator of now: { send: [{ id, title, body }], record }. A question qualifies
 * once it needs the operator (attention's `operator`) and has waited `afterSeconds`; one answered sooner has left the
 * list and is never notified. `record` ({ sent: { id: at }, times: [at], held }) is what was sent: a question in it
 * is never sent again, which is how a restart repeats nothing. At most `perHour` go out in a rolling hour; a question
 * past the limit is held, counted into the next one's `and N more`, and never sent on its own. Pure: the clock is
 * injected. The title is `Morse · <asker> · <task>`; the body the question, then `Morse suggests <answer>` when there
 * is one, each part cut to 120 characters with control characters removed. Only the question's own text is sent.
 * `waits` (lib/morse/attention.mjs transferWaits) are sessions waiting on a transfer: each ticket's wait notifies once
 * per state, `Morse · <session> · <task>` / `Waiting on a transfer for N minutes.`, from what the hour has left after
 * the questions; one past the limit is not marked sent, so it goes out once the hour allows.
 */
export function notifyPlan(questions, record = {}, { now = Date.now(), enabled = true, afterSeconds = 30, perHour = 6, waits = [] } = {}) {
  const sent = Object.fromEntries(Object.entries(record.sent ?? {}).filter(([, at]) => now - at < WEEK_MS));
  let times = (record.times ?? []).filter((at) => now - at < HOUR_MS), held = record.held ?? 0;
  if (!enabled) return { send: [], record: { sent, times, held } };
  const due = (questions ?? []).filter((q) => q.operator && !(q.id in sent) && now - Date.parse(q.opened) >= afterSeconds * 1000)
    .sort((a, b) => Date.parse(a.opened) - Date.parse(b.opened));
  const send = [];
  for (const q of due) {
    sent[q.id] = now;
    if (times.length >= perHour) { held += 1; continue; }
    const answer = q.recommendation ? Object.values(q.recommendation.answers ?? {}).join(' / ') : '';
    const body = [cut120(q.items?.[0]?.question), answer ? cut120(`Morse suggests ${answer}`) : '', held ? `and ${held} more` : ''].filter(Boolean).join(' · ');
    send.push({ id: q.id, title: cut120(`Morse · ${q.provider ?? 'worker'} · ${q.task ?? 'project'}`), body });
    times = [...times, now];
    held = 0;
  }
  for (const w of waits ?? []) {
    const key = `transfer:${w.ticket}:${w.state}`;
    if (key in sent || times.length >= perHour) continue;
    sent[key] = now;
    send.push({ id: key, title: cut120(`Morse · ${shortAddress(w.session)} · ${w.task ?? 'project'}`), body: [`Waiting on a transfer for ${w.minutes} minutes.`, cut120(`${w.worktree} · from ${shortAddress(w.from)}`)].join(' · ') });
    times = [...times, now];
  }
  return { send, record: { sent, times, held } };
}

/**
 * The collection's notifications: plan them from attention's questions, write each as OSC 777 to the Ops pane's own
 * terminal (`tty`), so a click focuses the Ops menu, and keep the record in `file` (the menu cache, outlasting a
 * restart). The record is saved before anything is written to the terminal, so a crash repeats nothing.
 */
export function notifyMorse(questions, { file, tty, now = Date.now(), notify = NOTIFY_DEFAULTS, waits = [] } = {}) {
  if (!file || !tty) return [];
  const plan = notifyPlan(questions, json(file) ?? {}, { now, ...NOTIFY_DEFAULTS, ...notify, waits });
  writeFileSync(`${file}.new`, JSON.stringify({ v: 1, ...plan.record }));
  renameSync(`${file}.new`, file);
  if (plan.send.length) {
    try { writeFileSync(tty, plan.send.map((n) => notifySequence(n.title, n.body)).join(''), { flag: 'a' }); } catch { /* the pane's terminal is gone */ }
  }
  return plan.send;
}

export const MAX_AGE = 30_000;
const read = file => { try { return readFileSync(file, 'utf8'); } catch { return null; } };
const json = file => { try { return JSON.parse(read(file)); } catch { return null; } };
// Strip terminal controls (including OSC), then flatten all row delimiters.
const flat = value => String(value ?? '').replace(/\x1b\][\s\S]*?(?:\x07|\x1b\\)/g, '')
  .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim();
const within = (cwd, dir) => Boolean(cwd && dir && (cwd === dir || cwd.startsWith(`${dir}/`)));
const rgb = role => `38;2;${palette[role].slice(1).match(/../g).map(v => parseInt(v, 16)).join(';')}`;

/** The legacy key still joins HOLD records; attention additionally pins process birth and session. */
export const agentIdentity = a => `${a.key}:${a.processStarted || a.started || 0}:${a.session || ''}`;
export const itemId = key => `__for_you_agent_${Buffer.from(key).toString('base64url')}__`;
/** A Morse question or ticket id is already a token: the row id carries it as it is, for the menu's Enter. */
export const morseItemId = id => `__for_you_morse_${String(id).replace(/[^\w-]/g, '-')}__`;

export function freshness(source, now) {
  const capturedAt = source?.capturedAt;
  const age = now - capturedAt;
  const reason = !source || !Number.isFinite(capturedAt) ? 'missing'
    : source.available !== true ? 'failed' : age < 0 || age > MAX_AGE ? 'expired' : null;
  return { capturedAt: Number.isFinite(capturedAt) ? capturedAt : null, available: !reason, ...(reason ? { reason } : {}) };
}

export function memoryCount(text) {
  const m = typeof text === 'string' && text.trim().match(/^(\d+) (\d+) ([01])$/);
  if (!m) return null;
  const [pending, trigger, proposal] = m.slice(1).map(Number);
  return Number.isSafeInteger(pending) && Number.isSafeInteger(trigger) && trigger > 0
    ? { pending, trigger, proposal: Boolean(proposal) } : null;
}

/** DRAIN's row (drain_view.mjs, "<level><TAB><label>") as a FOR YOU item: a drain ended not complete, stalled or unreadable. */
export function drainItem(row) {
  const [level, label] = String(row ?? '').split('\t').map(flat);
  return level === 'needs' && label ? { id: '__for_you_drain__', kind: 'drain', label } : null;
}

/** The snapshot's items with the drain's, before MEMORY. `drain.row` has no collection time, so no snapshot holds it. */
export function withDrain(snapshot, row) {
  const drain = drainItem(row), items = snapshot.items;
  if (!drain) return snapshot;
  return { ...snapshot, items: [...items.filter(i => i.kind !== 'memory'), drain, ...items.filter(i => i.kind === 'memory')] };
}

/** Pure versioned aggregation. Missing/failed/expired sources contribute no invented facts. */
export function aggregate(sources = {}, { now = Date.now() } = {}) {
  const freshnessBySource = Object.fromEntries(['agents', 'ledger', 'terminals', 'queue', 'memory', 'morse']
    .map(key => [key, freshness(sources[key], now)]));
  const data = key => freshnessBySource[key].available ? sources[key].data : null;
  const items = [], live = data('agents');
  const seen = new Set();
  for (const a of live?.agents ?? []) {
    if (a.parent || !['claude', 'codex'].includes(a.tool)) continue;
    // A shared app-server can host several root sessions. Child threads never get a row.
    const roots = a.sessions?.length ? a.sessions.map(s => ({ ...a, ...s })) : [a];
    for (const root of roots) {
      if (root.status !== 'waiting' || !(root.processStarted || root.started || root.session)) continue;
      const trees = live.worktrees ?? [];
      const own = trees.find(w => within(root.cwd, w.path));
      const held = trees.find(w => (live.holds ?? []).some(h => h.key === a.key && h.wt === w.path));
      // Shared daemon holds cannot assign one root's question to a different root's project.
      const worktree = own?.path || (within(root.cwd, sources.project) ? sources.project : '')
        || (a.sessions?.length > 1 ? '' : held?.path);
      if (!worktree) continue;
      const agentKey = agentIdentity(root);
      if (seen.has(agentKey)) continue;
      seen.add(agentKey);
      const tree = trees.find(w => w.path === worktree);
      const taskId = tree?.tasks?.[0] || null;
      const title = data('ledger')?.rows?.find(r => r.id === taskId)?.title || root.name || taskId || 'task unknown';
      const terminal = data('terminals')?.find(t => t.agentKey === agentKey && typeof t.terminalId === 'string' && t.terminalId);
      items.push({ id: itemId(agentKey), kind: 'agent', tool: root.tool, agentKey, recordKey: a.key,
        taskId, title: flat(title), worktree, terminalId: terminal?.terminalId ?? null,
        tabIndex: Number.isInteger(terminal?.tabIndex) ? terminal.tabIndex : null,
        tabCount: Number.isInteger(terminal?.tabCount) ? terminal.tabCount : null,
        shortcutUsable: terminal?.shortcutUsable !== false,
        status: root.status });
    }
  }
  const queue = typeof data('queue') === 'string' ? data('queue').trim().match(/^(\S+)(?:\s+([\s\S]*))?$/) : null;
  if (queue && ['fix', 'stop'].includes(queue[1])) items.push({ id: '__for_you_mq__', kind: 'merge-queue', level: queue[1], summary: flat(queue[2]) });
  // Morse (lib/morse/attention.mjs): one row per unresolved question, each pending transfer, and Morse's own failures.
  const morse = data('morse');
  for (const q of morse?.questions ?? []) items.push({ ...q, morseId: q.id, id: morseItemId(q.id), kind: 'morse' });
  for (const tr of morse?.transfers ?? []) items.push({ ...tr, morseId: tr.id, id: morseItemId(tr.id), kind: 'morse-transfer' });
  if (morse?.error || morse?.failures?.length) items.push({ id: '__for_you_morse_attention__', kind: 'morse-attention', error: morse.error ?? null, failures: morse.failures ?? [] });
  const memory = memoryCount(data('memory'));
  if (freshnessBySource.memory.available && !memory) freshnessBySource.memory = { ...freshnessBySource.memory, available: false, reason: 'malformed' };
  if (memory && memory.pending >= memory.trigger) items.push({ id: '__for_you_memory__', kind: 'memory', ...memory });
  const started = sources.agents?.capturedAt, finished = sources.collectedAt;
  const collection = Number.isFinite(started) && Number.isFinite(finished) && finished >= started ? { startedAt: started, finishedAt: finished } : undefined;
  // HOME's Morse model rides in the snapshot beside the rows it came from (morseSource), read by renderHome.
  return { version: 1, capturedAt: now, freshness: freshnessBySource, items, ...(collection ? { collection } : {}), ...(morse?.home ? { morse: morse.home } : {}) };
}

export function terminalHint(item) {
  if (!item.terminalId) return 'terminal unavailable';
  const n = item.tabIndex, total = item.tabCount;
  const verified = item.shortcutUsable !== false && Number.isInteger(n) && Number.isInteger(total) && n > 0 && total >= n;
  return `enter → ${verified && n <= 8 ? `⌘${n}` : verified && n === total ? '⌘9' : 'tab'}`;
}

export function renderRows(snapshot, { width = 0 } = {}) {
  return (snapshot?.items ?? []).flatMap(item => {
    let label, role;
    if (item.kind === 'agent') {
      role = 'input';
      label = `✋  ${item.tool === 'claude' ? 'Claude' : 'Codex'} · ${flat(item.taskId || item.title)} waiting on you   ${terminalHint(item)}`;
    } else if (item.kind === 'merge-queue') {
      role = 'input'; label = `🚦  MERGE QUEUE · ${flat(item.level)} · ${flat(item.summary)}`;
    } else if (item.kind === 'drain') {
      role = 'input'; label = `✋  ${item.label}`;
    } else if (item.kind === 'memory') {
      role = 'input'; label = `🧠  MEMORY · ${item.pending}/${item.trigger} · consolidate${item.proposal ? ' · proposal waiting' : ''}`;
    } else if (item.kind === 'morse') {
      role = item.operator ? 'input' : 'info';
      label = `📨  MORSE · ${flat(item.class)}${item.operator ? ' · for you' : ' · Morse on it'} · ${flat(item.task || item.session)} · ${flat(item.items?.[0]?.question).slice(0, 80)}`;
    } else if (item.kind === 'morse-transfer') {
      role = 'input'; label = `🔁  MORSE TRANSFER · ${flat(item.state)} · ${flat(basename(item.worktree || ''))}${item.reason ? ` · ${flat(item.reason)}` : ''}`;
    } else if (item.kind === 'morse-attention') {
      const stores = item.failures.filter(f => f.kind === 'store'), actions = item.failures.length - stores.length;
      role = 'input'; label = item.error ? `📨  MORSE · state unreadable · ${flat(item.error).slice(0, 80)}`
        : [`📨  MORSE`, ...(actions ? [`${actions} action(s) need attention`] : []), ...(stores.length ? [`${stores.map(s => flat(s.target)).join(', ')} over ${stores.length === 1 ? 'its cap' : 'their caps'}`] : [])].join(' · ');
    } else return [];
    return [`${item.id}\t${fitRow(`  ${paint(`${item.kind === 'agent' ? '' : '1;'}${rgb(role)}`, label)}`, width)}\n`];
  }).join('');
}

/** Join the existing shell-PID files to the SAME process snapshot that supplied AGENT/HOLD. */
export function terminalMappings(live, tabs, records) {
  const byPid = new Map((live?.processes ?? []).map(p => [String(p.pid), p]));
  const result = [];
  for (const a of live?.agents ?? []) {
    if (a.kind === 'bg' || a.parent) continue;
    if (!a.processStarted || byPid.get(String(a.pid))?.started !== a.processStarted) continue;
    let pid = String(a.pid), visited = new Set();
    for (let depth = 0; depth < 32 && !visited.has(pid); depth++) {
      visited.add(pid);
      const p = byPid.get(pid);
      if (!p) break;
      const record = records[pid];
      if (record && p.started > 0 && record.started === p.started) {
        const tab = tabs.find(t => t.terminalId === record.terminalId);
        if (tab) for (const root of a.sessions?.length ? a.sessions.map(s => ({ ...a, ...s })) : [a]) {
          result.push({ agentKey: agentIdentity(root), terminalId: tab.terminalId, tabIndex: tab.tabIndex, tabCount: tab.tabCount, shortcutUsable: tab.shortcutUsable === true });
        }
        break;
      }
      pid = String(p.ppid);
    }
  }
  return result;
}

/** Paired files behind one atomic directory pointer; readers see only complete generations. */
export function publish(cache, snapshot, options = {}) {
  const dir = mkdtempSync(join(cache, '.attention-'));
  writeFileSync(join(dir, 'for_you.json'), JSON.stringify(snapshot));
  const data = previewData(cache);
  writeFileSync(join(dir, 'for_you.rows'), renderRows(withDrain(snapshot, data.drain), options));
  const size = read(join(cache, 'pane.size'))?.trim().split(' ').map(Number);
  const preview = { now: snapshot.capturedAt, width: size?.[0] || Number(process.env.FZF_PREVIEW_COLUMNS) || 80,
    height: size?.[1] || Number(process.env.FZF_PREVIEW_LINES) || 24 };
  const files = ['for_you.json', 'for_you.rows', 'pane.unavailable', 'pane.__home__', 'gen.__home__'];
  writeFileSync(join(dir, 'pane.unavailable'), renderPreview(snapshot, '', data, preview));
  const home = renderPreview(snapshot, '__home__', data, preview);
  writeFileSync(join(dir, 'pane.__home__'), home);
  const awake = keepAwakePane(data.keepAwake, preview);
  for (const [file, value] of [['keep-awake.row', keepAwakeRow(data.keepAwake, preview)], ['pane.__keep_awake__', awake],
    ['gen.__keep_awake__', String((Number(read(join(cache, 'gen.__keep_awake__'))) || 0)
      + (awake !== read(join(cache, 'pane.__keep_awake__')) ? 1 : 0))]]) {
    files.push(file); writeFileSync(join(dir, file), value);
  }
  // Overview freshness can change while the menu rows stay identical. Use the
  // existing pane-generation tick, without a menu reload or another collector.
  const homeGeneration = Number(read(join(cache, 'gen.__home__'))) || 0;
  writeFileSync(join(dir, 'gen.__home__'), String(homeGeneration + (home !== read(join(cache, 'pane.__home__')) ? 1 : 0)));
  for (const item of snapshot.items) {
    const file = `pane.${item.id}`;
    files.push(file);
    writeFileSync(join(dir, file), renderPreview(snapshot, item.id, data, preview));
  }
  for (const [key, source] of [['__backlog__', 'agents'], ['__worktrees__', 'agents'], ['__memory__', 'memory']]) {
    const file = `unavailable.${key}`;
    files.push(file);
    writeFileSync(join(dir, file), snapshot.freshness[source]?.available ? ''
      : `${source === 'memory' ? 'Memory' : 'Local'} snapshot unavailable; waiting for a local refresh.\n`);
  }
  const next = `${dir}.link`;
  symlinkSync(basename(dir), next);
  renameSync(next, join(cache, 'attention'));
  for (const file of files) {
    // A removed attention item leaves a dangling link; it can become actionable again later.
    try { symlinkSync(`attention/${file}`, join(cache, file)); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  // Keep the preceding generation for readers that already resolved the old pointer.
  const old = read(join(cache, '.attention.previous'));
  if (old && /^\.attention-[\w-]+$/.test(old)) rmSync(join(cache, old), { recursive: true, force: true });
  const current = read(join(cache, '.attention.current'));
  if (current) writeFileSync(join(cache, '.attention.previous'), current);
  writeFileSync(join(cache, '.attention.current'), basename(dir));
  // The shell can check this deadline without starting Node every second. Expiry
  // is strictly after MAX_AGE; failed/missing sources have no future deadline.
  const deadlines = Object.values(snapshot.freshness).filter(s => s.available).map(s => s.capturedAt + MAX_AGE + 1);
  if (data.keepAwake?.observedAt && snapshot.capturedAt <= data.keepAwake.observedAt + MAX_AGE) deadlines.push(data.keepAwake.observedAt + MAX_AGE + 1);
  writeFileSync(join(cache, 'attention.expires'), String(deadlines.length ? Math.min(...deadlines) : 0));
}

export function cachedItem(snapshot, id, now) {
  if (snapshot?.version !== 1 || !freshness({ capturedAt: snapshot.capturedAt, available: true }, now).available) return null;
  const item = snapshot.items?.find(i => i.id === id);
  const source = item?.kind === 'agent' ? 'agents' : item?.kind === 'merge-queue' ? 'queue' : item?.kind?.startsWith('morse') ? 'morse' : 'memory';
  return item && freshness(snapshot.freshness?.[source], now).available ? item : null;
}

export function detail(snapshot, id, { now = Date.now() } = {}) {
  const item = cachedItem(snapshot, id, now);
  if (!item) return 'Attention snapshot unavailable; waiting for a local refresh.\n';
  if (item.kind !== 'agent') return plainRow(item) + '\nEnter opens the existing view.\n';
  return `${plainRow(item)}\n${flat(item.title)}\n${flat(item.worktree)}\n${item.terminalId ? 'Enter locates the recorded terminal after rechecking this session.' : 'Terminal unavailable; use the existing terminal or Agent View.'}\n`;
}
const plainRow = item => renderRows({ items: [item] }).split('\t').slice(1).join('\t').replace(/\x1b\[[0-9;]*m/g, '').trim();

const tint = (role, text) => paint(rgb(role), text);
const unavailable = 'unavailable; waiting for refresh';
const freshSnapshot = (snapshot, now) => snapshot?.version === 1
  && freshness({ capturedAt: snapshot.capturedAt, available: true }, now).available;
const freshSource = (snapshot, key, now) => freshSnapshot(snapshot, now) && freshness(snapshot.freshness?.[key], now).available;
const array = value => Array.isArray(value) ? value : [];

// Terminal graphemes stay whole (ZWJ emoji, flags, combining marks), including at a one-cell edge.
const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const cells = text => {
  const visible = text.replace(/[\p{Mark}\p{Default_Ignorable_Code_Point}\u1160-\u11ff]/gu, '');
  if (!visible) return 0;
  if (/\p{Emoji_Presentation}|\uFE0F|\u20E3/u.test(text)) return 2;
  return [...visible].reduce((n, ch) => n + cpCols(ch.codePointAt(0)), 0);
};
function fitPreviewLine(line, width) {
  // Retain only SGR styling; cache text must not move the cursor or emit OSC controls.
  let safe = String(line).replace(/\x1b\][\s\S]*?(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, code => /^\x1b\[[0-9;]*m$/.test(code) ? code : '')
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, ch => ch === '\x1b' ? ch : '').replace(/\t/g, ' ');
  if (!reset) safe = safe.replace(ansiPattern, '');
  const tokens = (safe.match(/\x1b\[[0-9;]*m|[^\x1b]+/g) ?? []).flatMap(part => part.startsWith('\x1b')
    ? [{ text: part, width: 0 }] : [...segments.segment(part)].map(s => ({ text: s.segment, width: cells(s.segment) })));
  const clipped = tokens.reduce((n, t) => n + t.width, 0) > width;
  let out = '', used = 0;
  for (const token of tokens) {
    if (used + token.width > width - (clipped ? 1 : 0)) break;
    out += token.text; used += token.width;
  }
  return out + (clipped ? '…' : '') + (out.includes('\x1b') ? reset : '');
}

function agentDetail(snapshot, item, data, now) {
  const terminal = freshSource(snapshot, 'terminals', now) ? item : { ...item, terminalId: null };
  const hint = terminalHint(terminal).replace(/^enter → (⌘\d)$/, '$1');
  const lines = [tint('input',
    `✋ waiting on you · ${item.tool === 'claude' ? '🟠 Claude' : '🟣 Codex'} · ${hint}`)];
  const ledger = freshSource(snapshot, 'ledger', now) && Array.isArray(data.ledger?.rows)
    ? { ...data.ledger, blockers: array(data.ledger.blockers), unblockers: array(data.ledger.unblockers) } : null;
  const row = ledger?.rows.find(r => r?.id === item.taskId);
  const live = freshSource(snapshot, 'agents', now) && data.live ? { ...data.live,
    agents: array(data.live.agents), holds: array(data.live.holds), branches: array(data.live.branches),
    worktrees: array(data.live.worktrees).map(w => ({ ...w, tasks: array(w.tasks) })),
    marks: Object.fromEntries(Object.entries(data.live.marks ?? {}).filter(([, m]) => Array.isArray(m?.criteria))),
  } : null;
  if (row) {
    // Use BACKLOG's pure formatter, never its CLI (which may fetch missing task detail).
    // Omit its relation lists and full-task action: Enter here focuses the agent's terminal.
    // Fit exactly once here: BACKLOG's code-point wrapping could otherwise split a ZWJ cluster.
    // Summary/relation sections aren't part of this compact detail, so don't lay out the summary.
    const task = previewText({ ...row, summary: '' }, ledger, Infinity, live).trimEnd().split('\n');
    lines.push(...task.slice(0, task.indexOf('')));
    lines.push(`worktree  ${item.worktree ? pathLink(item.worktree, { text: flat(item.worktree) }) : 'unavailable'}`, '');
    if (hasDetail(row)) {
      const start = task.findIndex(line => line.replace(ansiPattern, '').startsWith('Acceptance '));
      const end = task.findIndex((line, index) => index > start && line === '');
      if (start >= 0) lines.push(...task.slice(start, end < 0 ? task.length - 1 : end));
    } else lines.push('Task detail unavailable in the retained BACKLOG snapshot.');
  } else {
    lines.push(`${flat(item.taskId || 'Task unknown')} · ${flat(item.title)}`,
      item.taskId ? ledger ? `Task ${flat(item.taskId)} unavailable in the retained BACKLOG snapshot.`
        : 'Task detail unavailable; waiting for the BACKLOG snapshot.' : 'Task unknown; no task is linked to this session.',
      `status    ${flat(item.status) || 'unavailable'}`, `worktree  ${flat(item.worktree) || 'unavailable'}`);
  }
  return { lines, action: terminal.terminalId ? 'enter jumps to its tab · answer there · ⌘1 back'
    : 'Terminal unavailable; use the existing terminal or Agent View.' };
}

/** Adapt the existing presentation caches; unknown facts never become healthy zeroes. */
function overviewValues(snapshot, data, now) {
  let agents = unavailable;
  if (freshSource(snapshot, 'agents', now) && Array.isArray(data.live?.agents)) {
    const roots = new Map();
    for (const a of data.live.agents) if (!a.parent && ['claude', 'codex'].includes(a.tool)) {
      for (const root of a.sessions?.length ? a.sessions.map(s => ({ ...a, ...s })) : [a]) roots.set(agentIdentity(root), root);
    }
    agents = `${roots.size} active · ${[...roots.values()].filter(a => a.status === 'waiting').length} waiting`;
  }
  const batch = flat(data.batchCount).match(/^(\d+) (\d+)(?:\s+(.*))?$/);
  const queue = freshSource(snapshot, 'queue', now) && flat(data.queueRow).match(/^(fix|stop|wait|busy|ready|unknown|stale)(?:\s+(.*))?$/);
  const tokens = flat(data.tokensRow).match(/^(ok|warn|stop) (\S+) (\d+(?:\.\d+)?|on credits)$/);
  const machine = flat(data.loadRow).match(/^LOAD · (.+)$/);
  const main = String(data.mainState ?? '').trim().match(/^(\d+)\t(\d+)$/);
  return [
    ['agents', agents],
    ['keep awake', keepAwakeSummary(data.keepAwake, now)],
    ['backlog', freshSource(snapshot, 'ledger', now) && flat(data.backlogCount) || unavailable],
    ['programs', batch ? `${batch[1]} live · ${Number(batch[2]) ? tint('input', `✋ ${batch[2]} needs you`) : '0 needs you'}${batch[3] ? ` ${batch[3]}` : ''}` : unavailable],
    ['merge q', queue ? `${queue[1]}${queue[2] ? ` · ${queue[2]}` : ''}` : unavailable],
    ['budgets', tokens ? `${tokens[2]} ${tokens[3]}${tokens[3] === 'on credits' ? '' : '%'} · ${tokens[1]}`
      : flat(data.tokensRow) === 'none' ? 'unavailable: no percentage reported' : unavailable],
    ['machine', machine?.[1] || unavailable],
    ['main', main && flat(data.base) ? `${flat(data.base)} · ${main[1]} behind · ${main[2]} ahead` : unavailable],
  ];
}

// ── HOME: the project's home base, laid out top-down ──
// NEEDS YOU (one ranked list), BACKLOG (a bar per stage), AGENTS and SYSTEMS, each fact marked with its state.
// Like the overview it reads only the retained caches; it starts no collector and invents no zero.

/** A fact's state and its mark: the glyph carries the meaning, so NO_COLOR loses nothing. */
const MARK = { ok: ['●', 'ok'], reading: ['⠿', 'spinner'], stale: ['○', 'warn'], failed: ['✗', 'fail'], off: ['·', 'dim'] };
const mark = state => tint(MARK[state][1], MARK[state][0]);
const textWidth = text => [...segments.segment(String(text).replace(ansiPattern, ''))].reduce((n, s) => n + cells(s.segment), 0);
/** Left and right parts on one line; the right part is dropped when the two do not fit. */
const spread = (left, right, width) => {
  const gap = right && textWidth(right) ? width - textWidth(left) - textWidth(right) : -1;
  return gap >= 2 ? `${left}${' '.repeat(gap)}${right}` : left;
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const heading = (title, right, width) => spread(paint(`1;${rgb('info')}`, title), right ? tint('dim', right) : '', width);

/** BACKLOG's lens counts as its view writes them; anything else is unknown. */
export function backlogCounts(text) {
  const m = flat(text).match(/^(\d+) ready · (\d+) for you · (\d+) in flight(?:, (\d+) waiting on you)? · (\d+) blocked$/);
  return m ? { ready: +m[1], forYou: +m[2], inFlight: +m[3], waiting: m[4] == null ? 0 : +m[4], blocked: +m[5] } : null;
}
const unblockCounts = text => {
  const m = flat(text).match(/^UNBLOCK · (\d+) holds · (\d+) to answer · frees (\d+)/);
  return m ? { holds: +m[1], toAnswer: +m[2], frees: +m[3] } : null;
};
const count = text => /^\d+$/.test(flat(text)) ? Number(flat(text)) : null;
/** `orbit yolo status`: only "on since … (migrations up to X)" is on. */
const yoloOn = text => flat(text).match(/^on since .*\(migrations up to ([^)]*)\)$/)?.[1] ?? null;
/** The menu's capability gates: "<row key>\t<missing config>", one per line. */
export const notSetUp = text => Object.fromEntries(String(text ?? '').split('\n').map(line => line.split('\t'))
  .filter(f => /^__\w+__$/.test(f[0]) && f[1]).map(f => [f[0], flat(f[1])]));

/** A snapshot source's state: ok, reading (never read), stale (expired) or failed. */
function sourceState(snapshot, key, now) {
  const f = snapshot?.version === 1 ? snapshot.freshness?.[key] : null;
  if (!f) return 'reading';
  if (freshSource(snapshot, key, now)) return 'ok';
  if (f.reason === 'missing') return 'reading';
  return f.reason === 'failed' || f.reason === 'malformed' ? 'failed' : 'stale';
}
const ageText = (snapshot, key, now) => {
  // The older of the snapshot and its source: either one past 30 seconds makes the fact stale.
  const at = Math.min(...[snapshot?.capturedAt, snapshot?.freshness?.[key]?.capturedAt].filter(Number.isFinite));
  if (!Number.isFinite(at) || now < at) return '';
  const seconds = Math.round((now - at) / 1000);
  return seconds < 90 ? `${seconds}s` : seconds < 5400 ? `${Math.round(seconds / 60)}m` : `${Math.round(seconds / 3600)}h`;
};

/** Root sessions, deduplicated as the overview counts them (no helpers, no chain children). */
function rootAgents(live) {
  const roots = new Map();
  for (const a of array(live?.agents)) if (!a.parent && ['claude', 'codex'].includes(a.tool)) {
    for (const root of a.sessions?.length ? a.sessions.map(s => ({ ...a, ...s })) : [a]) roots.set(agentIdentity(root), root);
  }
  return [...roots.values()];
}

/** Everything that needs the operator, most urgent first. Each names the menu row that acts on it. */
function needsYou(snapshot, data, now) {
  const items = [];
  for (const item of snapshot?.items ?? []) {
    if (!cachedItem(snapshot, item.id, now)) continue;
    if (item.kind === 'agent') items.push({ urgent: true, glyph: '✋', role: 'input',
      text: `${item.tool === 'claude' ? 'Claude' : 'Codex'} · ${flat(item.taskId || item.title)} waiting on you`, view: '↓ FOR YOU' });
    else if (item.kind === 'merge-queue') items.push({ urgent: true, glyph: '✋', role: 'input',
      text: `MERGE QUEUE · ${flat(item.level)} · ${flat(item.summary) || 'blocked'}`, view: '↓ FOR YOU' });
  }
  // Morse: one item per kind (ops/morse_home.mjs needsYouItems), urgent only when a question is the operator's alone,
  // each naming the MORSE row. FOR YOU's own Morse rows stay in FOR YOU; HOME counts them here.
  const morse = homeMorse(snapshot, now);
  if (morse) items.push(...needsYouItems(morse).map(i => ({ ...i, text: flat(i.text) })));
  const unblock = unblockCounts(data.unblock);
  if (unblock?.toAnswer > 0) items.push({ urgent: true, glyph: '✋', role: 'input',
    text: `answer ${plural(unblock.toAnswer, 'question')} · frees ${plural(unblock.frees, 'task')}`, view: 'UNBLOCK' });
  const drain = drainItem(data.drain);   // the same parse FOR YOU's row is drawn from (publish)
  if (drain) items.push({ urgent: true, glyph: '✋', role: 'input', text: drain.label, view: '↓ FOR YOU' });
  for (const item of snapshot?.items ?? []) if (item.kind === 'memory' && cachedItem(snapshot, item.id, now)) items.push({
    urgent: false, glyph: '✋', role: 'input', text: `MEMORY · ${item.pending}/${item.trigger} · ${item.proposal ? 'review the proposal' : 'consolidate'}`, view: '↓ FOR YOU' });
  const stranded = count(data.stranded);
  if (stranded > 0) items.push({ urgent: false, glyph: '⚠', role: 'warn',
    text: `${plural(stranded, 'task')} not landed · inspect worktree, branch and PR`, view: 'NOT LANDED' });
  const backlog = sourceState(snapshot, 'ledger', now) === 'ok' || lastKnown(snapshot, 'ledger', now) ? backlogCounts(data.backlogCount) : null;
  if (backlog?.forYou > 0) items.push({ urgent: false, glyph: '▸', role: 'accent', text: `${plural(backlog.forYou, 'task')} for you`, view: 'BACKLOG' });
  // Limits and machine pressure join the same list; a stable sort keeps urgent ones first, in their order.
  return [...items, ...headroomNeeds(data, now)].sort((a, b) => Number(b.urgent) - Number(a.urgent));
}

/** HOME's Morse model from the snapshot while the Morse source is fresh or last known (morseSource), else null. */
function homeMorse(snapshot, now) {
  if (!snapshot?.morse) return null;
  return sourceState(snapshot, 'morse', now) === 'ok' || lastKnown(snapshot, 'morse', now) ? snapshot.morse : null;
}

/** HOME's MORSE section (ops/morse_home.mjs homeBlock), or nothing where Morse is off. */
function morseBlock(snapshot, now, width) {
  const m = homeMorse(snapshot, now);
  return m ? homeBlock(m, { width }) : { full: [], compact: [] };
}

function needsBlock(snapshot, data, now, width) {
  const items = needsYou(snapshot, data, now);
  const state = sourceState(snapshot, 'agents', now);
  const head = heading('NEEDS YOU', state === 'ok' || items.length ? String(items.length) : '', width);
  if (!items.length) {
    if (state === 'reading') return { full: [head, `  ${mark('reading')} ${tint('secondary', 'reading the local snapshot · the menu works now')}`] };
    if (state !== 'ok') return { full: [head, `  ${mark(state)} ${tint('secondary', `not ranked: the local snapshot is ${state === 'stale' ? 'older than 30s' : 'unavailable'}`)}`] };
    const lines = [head, `  ${tint('ok', '✓')} ${tint('secondary', 'nothing needs you')}`];
    const backlog = sourceState(snapshot, 'ledger', now) === 'ok' ? backlogCounts(data.backlogCount) : null;
    if (backlog?.ready > 0) lines.push(spread(`  ${tint('accent', '▸')} ${tint('accent', `dispatch from BACKLOG · ${backlog.ready} ready`)}`, tint('dim', 'BACKLOG'), width));
    return { full: lines };
  }
  const [top, ...rest] = items;
  // Input keeps red foreground; other urgent conditions retain reverse video in their own role.
  const topText = `▶ ${top.glyph} ${top.text}`;
  const topLine = top.urgent
    ? paint(`1;${top.role === 'input' ? '' : '7;'}${rgb(top.role)}`, ` ${spread(topText, top.view, Math.max(0, width - 2))} `)
    : spread(`${tint('accent', '▶')} ${tint(top.role, `${top.glyph} ${top.text}`)}`, tint('dim', top.view), width);
  const others = rest.map(i => spread(`  ${tint(i.role, i.glyph)} ${tint(i.role, i.text)}`, tint('dim', i.view), width));
  return { full: [head, topLine, ...others], compact: [head, topLine, ...(rest.length ? [tint('dim', `  +${rest.length} more`)] : [])] };
}

// A stale snapshot keeps its last-known agents and backlog on HOME, dimmed and aged, for this long. FOR YOU's
// attention rows (which Enter acts on) keep the strict 30-second rule; HOME only shows these.
export const LAST_KNOWN = 300_000;
const lastKnown = (snapshot, key, now) => {
  const state = sourceState(snapshot, key, now), at = snapshot?.freshness?.[key]?.capturedAt;
  return state === 'stale' && Number.isFinite(at) && now - at <= LAST_KNOWN;
};

function backlogBlock(snapshot, data, now, width) {
  const state = sourceState(snapshot, 'ledger', now);
  const counts = backlogCounts(data.backlogCount);
  const stale = state !== 'ok' && lastKnown(snapshot, 'ledger', now);
  if ((state !== 'ok' && !stale) || !counts) {
    const why = state === 'ok' ? 'reading' : state;
    const was = state === 'stale' && counts ? ` · was ${flat(data.backlogCount)}` : '';
    const line = `  ${mark(why)} ${tint(why === 'stale' ? 'dim' : 'secondary', `${why === 'reading' ? 'reading' : why}${was}`)}`;
    return { full: [heading('BACKLOG', '', width), line], compact: [heading('BACKLOG', '', width), line] };
  }
  const stranded = count(data.stranded), unblock = unblockCounts(data.unblock);
  const rows = [
    { glyph: '✗', role: 'fail', label: 'blocked', n: counts.blocked, bar: '░',
      note: unblock ? `${plural(unblock.holds, 'hold')} · ${unblock.toAnswer} to answer` : '' },
    { glyph: '▸', role: 'accent', label: 'ready', n: counts.ready, bar: '█', note: counts.forYou ? `${counts.forYou} for you` : '' },
    { glyph: '⠿', role: 'spinner', label: 'in flight', n: counts.inFlight, bar: '█', note: counts.waiting ? `${counts.waiting} waiting on you` : '' },
    ...(stranded == null ? [] : [{ glyph: '⚠', role: 'warn', label: 'not landed', n: stranded, bar: '█', note: stranded ? 'PR not merged' : '' }]),
  ];
  const total = rows.reduce((n, r) => n + r.n, 0);
  const digits = Math.max(...rows.map(r => String(r.n).length));
  // One block per task while it fits, else to scale; any non-zero stage keeps at least one block.
  const lead = 2 + 2 + 10 + 1 + digits + 2, noteW = Math.max(0, ...rows.map(r => textWidth(r.note)));
  const room = Math.max(4, width - lead - (noteW ? noteW + 2 : 0));
  const most = Math.max(1, ...rows.map(r => r.n)), scale = most <= room ? 1 : room / most;
  // Last-known counts draw in dim, with their age: the shape stays, so a slow refresh does not blink the block out.
  const role = r => stale ? 'dim' : r.role;
  const title = stale ? `was ${total} tasks · ${ageText(snapshot, 'ledger', now)} ago` : `${total} tasks`;
  const full = [heading('BACKLOG', title, width), ...rows.map(r => {
    const blocks = r.n > 0 ? Math.max(1, Math.round(r.n * scale)) : 0;
    return spread(`  ${tint(role(r), r.glyph)} ${tint(stale ? 'dim' : 'info', r.label.padEnd(10))} ${tint('dim', String(r.n).padStart(digits))}  ${tint(role(r), r.bar.repeat(blocks))}`,
      tint('dim', r.note), width);
  })];
  const tally = `  ${rows.map(r => tint(role(r), `${r.glyph} ${r.n} ${r.label}`)).join(tint('dim', ' · '))}`;
  return { full, compact: [heading('BACKLOG', title, width), tally] };
}

const SESSION = {   // most urgent first: a worktree shows its most urgent session
  waiting: { rank: 0, glyph: '✋', role: 'input', word: 'waiting on you' },
  working: { rank: 1, glyph: '⠿', role: 'spinner', word: 'working' },
  idle: { rank: 2, glyph: '○', role: 'dim', word: 'idle' },
  unknown: { rank: 3, glyph: '·', role: 'dim', word: 'state unknown' },
};
const sessionState = status => status === 'waiting' || status === 'working' ? status : status === 'idle' || status === 'done' ? 'idle' : 'unknown';

/** Root sessions grouped by the worktree they work in (else the folder), most urgent first. */
export function agentGroups(live, ledgerRows = null) {
  const trees = array(live?.worktrees), groups = new Map();
  for (const a of rootAgents(live)) {
    const tree = trees.find(w => within(a.cwd, w.path));
    const key = tree?.path ?? a.cwd ?? '';
    const g = groups.get(key) ?? { name: basename(flat(key)) || 'unknown folder', task: array(tree?.tasks)[0] || '', tools: {}, states: [] };
    g.tools[a.tool] = (g.tools[a.tool] ?? 0) + 1;
    g.states.push(sessionState(a.status));
    groups.set(key, g);
  }
  return [...groups.values()].map(g => {
    const state = g.states.reduce((best, s) => SESSION[s].rank < SESSION[best].rank ? s : best, 'unknown');
    const row = ledgerRows?.find(r => r?.id === g.task);
    // The ledger holds open tasks only: a linked task missing from a known ledger is no longer open.
    const task = !g.task ? { id: '', text: 'no task linked' }
      : row ? { id: g.task, text: flat(row.title) } : { id: g.task, text: ledgerRows ? 'not open' : '' };
    return { ...g, state, task, sessions: g.states.length, waiting: g.states.filter(s => s === 'waiting').length };
  }).sort((a, b) => SESSION[a.state].rank - SESSION[b.state].rank || a.name.localeCompare(b.name));
}

function agentsBlock(snapshot, data, now, width) {
  const state = sourceState(snapshot, 'agents', now);
  const showing = (state === 'ok' || lastKnown(snapshot, 'agents', now)) && Array.isArray(data.live?.agents);
  if (!showing) {
    const why = state === 'ok' ? 'reading' : state;
    const line = `  ${mark(why)} ${tint('secondary', why === 'stale' ? `stale · last read ${ageText(snapshot, 'agents', now)} ago` : why)}`;
    return { full: [heading('AGENTS', '', width), line], compact: [heading('AGENTS', why, width)] };
  }
  const stale = state !== 'ok';
  const ledgerKnown = sourceState(snapshot, 'ledger', now) === 'ok' || lastKnown(snapshot, 'ledger', now);
  const groups = agentGroups(data.live, ledgerKnown && Array.isArray(data.ledger?.rows) ? data.ledger.rows : null);
  const sessions = groups.reduce((n, g) => n + g.sessions, 0), waiting = groups.reduce((n, g) => n + g.waiting, 0);
  const summary = `${plural(sessions, 'session')} · ${waiting} waiting`;
  const head = heading('AGENTS', stale ? `was ${summary} · ${ageText(snapshot, 'agents', now)} ago` : summary, width);
  // Columns: state, worktree (as wide as the widest, within reason), who and how, then the task, which may clip.
  const nameW = Math.min(26, Math.max(8, ...groups.map(g => textWidth(g.name))));
  const lines = groups.map(g => {
    const look = SESSION[g.state], who = Object.entries(g.tools).map(([tool, n]) => `${n} ${tool}`).join(' ');
    const name = textWidth(g.name) > nameW ? `${[...g.name].slice(0, nameW - 1).join('')}…` : g.name.padEnd(nameW);
    const word = `${who} · ${look.word}`;
    const task = g.task.id ? `${tint(stale ? 'dim' : 'accent', taskLink(flat(g.task.id), { main: process.env.ORBIT_MAIN ?? null }))}${g.task.text ? tint('dim', ` · ${g.task.text}`) : ''}`
      : tint('dim', g.task.text);
    const line = `  ${tint(look.role, look.glyph)} ${tint(stale ? 'dim' : 'info', name)}  ${tint(stale ? 'dim' : g.state === 'waiting' ? 'input' : 'secondary', word.padEnd(22))}  ${task}`;
    return line;
  });
  return { full: [head, ...(lines.length ? lines : [`  ${tint('dim', '· no sessions running')}`])], compact: [head] };
}

/** SYSTEMS: one fact per line, each with its state; "not set up" names the config that would turn it on. */
export function systemFacts(snapshot, data, now) {
  const off = notSetUp(data.unavailable);
  const main = String(data.mainState ?? '').trim().match(/^(\d+)\t(\d+)$/);
  const awake = keepAwakeSummary(data.keepAwake, now);
  const batch = flat(data.batchCount).match(/^(\d+) (\d+)(?:\s+(.*))?$/);
  const queueState = sourceState(snapshot, 'queue', now);
  const queue = flat(data.queueRow).match(/^(fix|stop|wait|busy|ready|unknown|stale)(?:\s+(.*))?$/);
  const queueText = queue ? `${queue[1]}${queue[2] ? ` · ${queue[2]}` : ''}` : '';
  const tokens = flat(data.tokensRow).match(/^(ok|warn|stop) (\S+) (\d+(?:\.\d+)?|on credits)$/);
  const machine = flat(data.loadRow).match(/^LOAD · (.+)$/);
  return [
    ['main', main && flat(data.base) ? ['ok', `${flat(data.base)} · ${main[1]} behind · ${main[2]} ahead`] : ['reading', 'reading']],
    ['keep awake', [/^Failed/.test(awake) ? 'failed' : /^Unknown/.test(awake) ? 'reading' : 'ok', awake]],
    ['programs', off.__batch__ ? ['off', `not set up · ${off.__batch__}`]
      : batch ? ['ok', `${batch[1]} live · ${batch[2]} need you${batch[3] ? ` ${batch[3]}` : ''}`] : ['reading', 'reading']],
    ['merge q', off.__mq__ ? ['off', `not set up · ${off.__mq__}`]
      : queueState === 'ok' && queue ? ['ok', queueText]
      : queueState === 'stale' ? ['stale', queueText ? `stale · was ${queueText}` : 'stale']
      : queueState === 'failed' ? ['failed', 'failed · open MERGE QUEUE'] : ['reading', 'reading']],
    ['budgets', tokens ? ['ok', `${tokens[2]} ${tokens[3]}${tokens[3] === 'on credits' ? '' : '%'} · ${tokens[1]}`]
      : flat(data.tokensRow) === 'none' ? ['off', 'no percentage reported'] : ['reading', 'reading']],
    ['machine', machine ? ['ok', machine[1]] : ['reading', 'reading']],
  ];
}

function systemsBlock(snapshot, data, now, width) {
  // HEADROOM and LIMITS carry the machine and budgets in full once their snapshots arrive.
  const shown = { machine: headroomState(data.loadHeadroom, now) !== 'ok', budgets: headroomState(data.tokensHeadroom, now) !== 'ok' };
  const facts = systemFacts(snapshot, data, now).filter(([label]) => shown[label] ?? true);
  // Narrow panes lose the indent and the mark, not the fact: every state other than ok also says itself in words.
  const lead = state => width < 50 ? '' : `  ${mark(state)} `;
  const full = [heading('SYSTEMS', '', width), ...facts.map(([label, [state, text]]) =>
    `${lead(state)}${tint('info', label.padEnd(10))} ${state === 'off' || state === 'stale' ? tint('dim', text) : text}`)];
  const tally = Object.keys(MARK).map(s => [s, facts.filter(([, [state]]) => state === s).length]).filter(([, n]) => n)
    .map(([s, n]) => `${mark(s)} ${n}`).join('  ');
  return { full, compact: [spread(paint(`1;${rgb('info')}`, 'SYSTEMS'), tally, width)] };
}

// ── HEADROOM and LIMITS: LOAD's and TOKENS's compact snapshots ──
const HEADROOM_MAX_AGE = 60_000;   // both are rebuilt every ten seconds while the menu is open
const headroomState = (snap, now) => !snap || snap.version !== 1 || !Number.isFinite(snap.at) ? 'reading'
  : now - snap.at > HEADROOM_MAX_AGE || snap.at - now > HEADROOM_MAX_AGE ? 'stale' : 'ok';
const SPARK = '▁▂▃▄▅▆▇█';
const spark = (values, scale) => array(values).map(v => Number.isFinite(v) ? SPARK[Math.max(0, Math.min(7, Math.round(scale(v) * 7)))] : ' ').join('');
const fmtNum = n => n < 1e3 ? String(Math.round(n)) : n < 1e6 ? `${(n / 1e3).toFixed(1)}K` : `${(n / 1e6).toFixed(1)}M`;
/** A reset as the operator reads it: a time today, a weekday this week, else a date. */
function resetText(at, now) {
  if (!Number.isFinite(at) || at <= now) return '';
  const d = new Date(at), pad = n => String(n).padStart(2, '0');
  if (at - now < 86400000) return `resets ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (at - now < 6 * 86400000) return `resets ${d.toLocaleDateString('en-AU', { weekday: 'short' })}`;
  return `resets ${d.getDate()} ${d.toLocaleDateString('en-AU', { month: 'short' })}`;
}
const providerName = p => ({ 'claude-plan': 'claude', claude: 'claude use', github: 'github' })[p.name] ?? flat(p.name).slice(0, 10);
const levelOf = (pct, snap) => !Number.isFinite(pct) ? 'none' : pct >= (snap.stop ?? 95) ? 'stop' : pct >= (snap.warn ?? 80) ? 'warn' : 'ok';
const levelRole = { stop: 'fail', warn: 'warn', ok: 'ok', none: 'dim' };
// As TOKENS judges: credits keep work running past a full window, and nothing stops when the Actions allowance fills,
// so those windows are warn, never stop.
const windowLevel = (w, p, snap) => { const l = levelOf(w.pct, snap); return l === 'stop' && (p.at_limit?.outcome === 'credits' || w.warn_only) ? 'warn' : l; };
const bar = (pct, role, cellsWide = 10) => {
  const fill = Math.max(0, Math.min(cellsWide, Math.round((Math.min(pct, 100) / 100) * cellsWide)));
  return `${tint(role, '█'.repeat(fill))}${tint('border', '░'.repeat(cellsWide - fill))}`;
};
const RATE_WINDOWS = new Set(['core', 'graphql']);

/** The limits that need the operator: windows at TOKENS' thresholds, an Actions budget nearing or spent, a
 * machine verdict. Each names the view that shows it. Nothing from a snapshot older than a minute. */
function headroomNeeds(data, now) {
  const items = [], tokens = data.tokensHeadroom, load = data.loadHeadroom;
  if (headroomState(tokens, now) === 'ok') for (const p of array(tokens.providers)) {
    if (p?.status !== 'ok') continue;
    for (const w of array(p.windows)) {
      const level = windowLevel(w, p, tokens);
      if (level === 'ok' || level === 'none' || w.owner) continue;   // Actions minutes are handled below, once
      const outcome = p.at_limit?.outcome;
      const then = outcome === 'credits' ? ', then credits' : outcome === 'stops' ? ', then stops' : outcome === 'falls-back' ? ', then subscriptions' : '';
      const reset = resetText(w.resets_at, now);
      items.push({ urgent: level === 'stop' && outcome === 'stops', glyph: '⚠', role: levelRole[level],
        text: `${providerName(p)} ${flat(w.label)} at ${w.pct}%${reset ? ` · ${reset}` : ''}${then}`, view: 'TOKENS' });
    }
    for (const w of array(p.windows).filter(w => w.owner)) {
      // A spent budget that stops usage stops CI, so work stops; nearing or past one otherwise is a warning.
      if (w.blocked) items.push({ urgent: true, glyph: '⚠', role: 'fail', text: `Actions budget spent · ${flat(w.spend)} · usage blocked`, view: 'TOKENS' });
      else if (['warn', 'stop'].includes(levelOf(w.pct, tokens))) items.push({ urgent: false, glyph: '⚠', role: 'warn',
        text: `Actions at ${w.pct}% of budget · ${resetText(w.resets_at, now) || 'this month'}`, view: 'TOKENS' });
    }
  }
  if (headroomState(load, now) === 'ok' && ['warn', 'critical'].includes(load.verdict?.level)) items.push({
    urgent: load.verdict.level === 'critical', glyph: '⚠', role: load.verdict.level === 'critical' ? 'fail' : 'warn',
    text: `${flat(load.verdict.resource)} ${load.verdict.level === 'critical' ? 'critical' : 'high'} · hold heavy dispatches`, view: 'LOAD' });
  return items;
}

function headroomBlock(data, now, width) {
  const load = data.loadHeadroom, tokens = data.tokensHeadroom;
  const loadState = headroomState(load, now), tokensState = headroomState(tokens, now);
  const lines = [heading('HEADROOM', 'machine · last 60 min', width)];
  const row = (state, label, left, right) => spread(`  ${mark(state)} ${tint('info', label.padEnd(10))} ${left}`, right ? tint('dim', right) : '', width);
  if (loadState === 'ok') {
    const c = load.cpu ?? {}, m = load.memory ?? {};
    lines.push(row(Number.isFinite(c.busy_pct) ? 'ok' : 'reading', 'cpu',
      `${tint('accent', spark(c.spark, v => v / 100))}  ${Number.isFinite(c.busy_pct) ? `${c.busy_pct}% busy` : 'reading'}`,
      Number.isFinite(c.load1) && Number.isFinite(c.cores) ? `load ${c.load1} on ${c.cores} cores` : ''));
    lines.push(row(m.name ? 'ok' : 'reading', 'memory',
      `${tint('accent', spark(m.spark, v => v >= 4 ? 1 : v >= 2 ? 0.6 : 0.15))}  ${m.name ? flat(m.name) : 'reading'}`,
      Number.isFinite(m.available_pct) ? `${m.available_pct}% available` : ''));
    if (load.slot) lines.push(row('reading', 'heavy slot', `${flat(load.slot.command) || 'held'}${load.slot.priority ? tint('dim', ` · ${flat(load.slot.priority)}`) : ''}${
      Number.isFinite(load.slot.started) && now >= load.slot.started ? tint('dim', ` · ${Math.round((now - load.slot.started) / 60000)}m`) : ''}`, 'next heavy job waits'));
    if (load.owners) lines.push(row('off', 'by owner', tint('secondary', `programs ${load.owners.programs_cores} cores · everything else ${load.owners.other_cores}`), 'LOAD'));
  } else lines.push(row(loadState, 'machine', tint(loadState === 'stale' ? 'dim' : 'secondary', loadState === 'stale' ? 'stale · LOAD has not rebuilt for a minute' : 'reading')));

  const limits = [heading('LIMITS', 'tightest first · at 100%', width)];
  if (tokensState !== 'ok') limits.push(`  ${mark(tokensState)} ${tint('secondary', tokensState === 'stale' ? 'stale · TOKENS has not rebuilt for a minute' : 'reading')}`);
  else {
    const rows = [];
    for (const p of array(tokens.providers)) {
      const name = providerName(p);
      if (p.status !== 'ok') { rows.push({ pct: -1, lines: [`  ${mark(p.status === 'nodata' ? 'off' : 'failed')} ${tint('info', name.padEnd(10))} ${tint('dim', `${p.status === 'nodata' ? 'no data' : 'unavailable'}${p.note ? ` · ${flat(p.note)}` : ''}`)}`] }); continue; }
      const windows = array(p.windows).filter(w => !RATE_WINDOWS.has(w.label) && !w.owner && Number.isFinite(w.pct)).sort((a, b) => b.pct - a.pct);
      // A summary beside bars continues the provider's row; alone it is the row.
      if (p.summary && !windows.length) rows.push({ pct: -1, lines: [`  ${mark('off')} ${tint('info', name.padEnd(10))} ${tint('secondary', flat(p.summary))}`] });
      else if (!p.summary && !array(p.windows).some(w => Number.isFinite(w.pct) || w.owner)) {
        const detail = array(p.windows).some(w => Number.isFinite(w.used))
          ? 'usage recorded · no limit reported · TOKENS' : 'usage unavailable · waiting for fresh limits';
        rows.push({ pct: -1, lines: [`  ${mark('off')} ${tint('info', name.padEnd(10))} ${tint('dim', detail)}`] });
      }
      windows.forEach((w, i) => {
        const level = windowLevel(w, p, tokens), reset = resetText(w.resets_at, now);
        const text = `${flat(w.label).padEnd(3)} ${bar(w.pct, levelRole[level])} ${String(w.pct).padStart(3)}%${w.spend ? tint('dim', ` · ${flat(w.spend)}`) : ''}${reset ? tint('dim', ` · ${reset}`) : ''}`;
        const line = i ? `${' '.repeat(15)}${text}` : spread(`  ${tint(levelRole[level], '●')} ${tint('info', name.padEnd(10))} ${text}`, tint('dim', flat(p.at_limit?.text ?? '')), width);
        if (!i) rows.push({ pct: w.pct, lines: [line] }); else rows.at(-1).lines.push(line);
      });
      if (p.summary && windows.length) rows.at(-1).lines.push(`${' '.repeat(15)}${tint('dim', flat(p.summary))}`);
      for (const w of array(p.windows).filter(w => w.owner)) {
        const level = w.blocked ? 'stop' : levelOf(w.pct, tokens), reset = resetText(w.resets_at, now);
        const used = flat(w.spend);
        const left = Number.isFinite(w.pct) ? `mo  ${bar(w.pct, levelRole[level])} ${String(w.pct).padStart(3)}%${tint('dim', ` · ${used}`)}` : used;
        const right = w.blocked ? tint('fail', 'usage blocked') : '';
        const skus = Object.entries(w.skus ?? {}).filter(([, v]) => Number.isFinite(v) && v > 0).sort((a, b) => b[1] - a[1]);
        rows.push({ pct: Number.isFinite(w.pct) ? w.pct : 0, lines: [
          spread(`  ${tint(levelRole[level], '●')} ${tint('info', 'actions'.padEnd(10))} ${left}`, right, width),
          `${' '.repeat(15)}${tint('dim', [flat(w.owner), ...skus.map(([k, v]) => `${flat(k)} $${Number.isInteger(v) ? v : v.toFixed(2)}`), reset].filter(Boolean).join(' · '))}`] });
      }
      const rate = array(p.windows).filter(w => RATE_WINDOWS.has(w.label) && Number.isFinite(w.pct));
      if (rate.length) {
        const worst = Math.max(...rate.map(w => w.pct)), level = levelOf(worst, tokens);
        rows.push({ pct: worst, lines: [spread(`  ${tint(levelRole[level], '●')} ${tint('info', 'gh api'.padEnd(10))} ${tint('secondary', rate.map(w => `${flat(w.label)} ${w.pct}%`).join(' · '))}`, tint('dim', 'resets hourly'), width)] });
      }
    }
    rows.sort((a, b) => b.pct - a.pct);
    limits.push(...rows.flatMap(r => r.lines));
    if (!rows.length) limits.push(`  ${mark('off')} ${tint('dim', 'no provider reported a limit · TOKENS')}`);
  }
  // Compact: one line each.
  const loadLine = loadState === 'ok' ? [Number.isFinite(load.cpu?.busy_pct) ? tint('accent', `cpu ${load.cpu.busy_pct}%`) : '',
    load.memory?.name ? `mem ${flat(load.memory.name)}` : '', load.slot ? tint('spinner', '⠿ slot') : ''].filter(Boolean).join(tint('dim', ' · ')) : tint('dim', loadState);
  // One figure per limit, tightest first: a provider's tightest window, Actions spend, the API rate limits.
  const tallies = tokensState !== 'ok' ? [] : array(tokens.providers).filter(p => p.status === 'ok').flatMap(p => {
    const ws = array(p.windows).filter(w => Number.isFinite(w.pct));
    const group = (name, list) => {
      if (!list.length) return [];
      const top = list.reduce((a, b) => (b.pct > a.pct ? b : a));
      return [{ name, pct: top.pct, level: windowLevel(top, p, tokens) }];
    };
    return [...group(providerName(p), ws.filter(w => !w.owner && !RATE_WINDOWS.has(w.label))),
      ...group('actions', ws.filter(w => w.owner)), ...group('gh api', ws.filter(w => RATE_WINDOWS.has(w.label)))];
  }).sort((a, b) => b.pct - a.pct);
  const worst = tokensState === 'ok' ? tallies.map(t => tint(levelRole[t.level], `${t.name} ${t.pct}%`)).join(tint('dim', ' · '))
    : tint('dim', tokensState);
  return { full: [...lines, '', ...limits],
    compact: [spread(paint(`1;${rgb('info')}`, 'HEADROOM'), loadLine, width), spread(paint(`1;${rgb('info')}`, 'LIMITS'), worst, width)] };
}

/** HOME: header, then the blocks in order; when the pane is short they shrink, then go: agents, backlog, headroom, systems. */
export function renderHome(snapshot, data = {}, { now = snapshot?.capturedAt ?? 0, width = 80, height = 24 } = {}) {
  const date = new Date(now), clock = Number.isFinite(date.getTime())
    ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : '';
  const yolo = yoloOn(data.yolo);
  const live = sourceState(snapshot, 'agents', now);
  // How long the last local collection took. Freshness counts from a collection's start, so one slower than half
  // the 30-second window leaves the snapshot stale before the next lands: say so, where it explains the state.
  const took = snapshot?.collection ? Math.round((snapshot.collection.finishedAt - snapshot.collection.startedAt) / 1000) : null;
  const slow = took !== null && (live === 'stale' || took * 1000 > MAX_AGE / 2) ? tint('warn', ` · collection ${took}s`) : '';
  const pulse = (live === 'ok' ? `${mark('ok')} ${tint('dim', 'live')}` : live === 'reading' ? `${mark('reading')} ${tint('dim', 'reading')}`
    : `${mark(live)} ${tint('warn', live === 'stale' ? `stale ${ageText(snapshot, 'agents', now)}` : 'failed')}`) + slow;
  const right = [yolo !== null ? paint(`1;${rgb('fail')}`, `🔥 YOLO on · migrations up to ${flat(yolo)}`) : '', pulse,
    clock ? tint('dim', clock) : ''].filter(Boolean).join(tint('dim', ' · '));
  const title = `${paint(`1;${rgb('info')}`, '⌂ HOME')}${tint('dim', ' · ')}${paint('1', flat(data.project) || 'project unavailable')}`;
  let header = spread(title, right, width);
  if (header === title && yolo !== null) header = spread(title, paint(`1;${rgb('fail')}`, '🔥 YOLO on'), width);
  const blocks = {
    header: { full: [header, tint('border', '─'.repeat(width))], compact: [header] },
    needs: needsBlock(snapshot, data, now, width),
    morse: morseBlock(snapshot, now, width),
    backlog: backlogBlock(snapshot, data, now, width),
    agents: agentsBlock(snapshot, data, now, width),
    systems: systemsBlock(snapshot, data, now, width),
    headroom: headroomBlock(data, now, width),
  };
  const order = ['header', 'needs', 'morse', 'backlog', 'agents', 'systems', 'headroom'];
  const shown = Object.fromEntries(order.map(k => [k, blocks[k].full]));
  // Under 50 columns the console replaces the split (design/handoffs/EN-MWLHOZK9WX26), and HOME keeps Morse's tally.
  if (width < 50) shown.morse = blocks.morse.compact;
  let gaps = true;
  const lines = () => order.filter(k => shown[k]?.length).flatMap((k, i) => [...(i && gaps ? [''] : []), ...shown[k]]);
  // MORSE compacts just before AGENTS does, and is dropped just before BACKLOG is.
  const steps = [['morse', 'compact'], ['agents', 'compact'], ['backlog', 'compact'], ['headroom', 'compact'], ['systems', 'compact'],
    ['agents', null], ['morse', null], ['backlog', null], ['headroom', null], ['systems', null], ['needs', 'compact'], ['header', 'compact'], ['gaps', null]];
  for (const [key, form] of steps) {
    if (lines().length <= height) break;
    if (key === 'gaps') gaps = false;
    else shown[key] = form ? blocks[key][form] ?? shown[key] : null;
  }
  return lines().slice(0, height).map(line => fitPreviewLine(line, width)).join('\n') + '\n';
}

/** Pure bounded render over version-1 attention and retained menu snapshots; clock and dimensions are injected. */
export function renderPreview(snapshot, id, data = {}, { now = snapshot?.capturedAt ?? 0, width = 80, height = 24 } = {}) {
  width = Number.isFinite(width) ? Math.max(0, Math.floor(width)) : 80;
  height = Number.isFinite(height) ? Math.max(0, Math.floor(height)) : 24;
  if (!width || !height) return '';
  if (id === '__home__') return renderHome(snapshot, data, { now, width, height });
  const item = cachedItem(snapshot, id, now);
  let detail = { lines: ['Attention snapshot unavailable; waiting for a local refresh.'], action: '' };
  if (item?.kind === 'agent') detail = agentDetail(snapshot, item, data, now);
  else if (item?.kind === 'merge-queue') detail = {
    lines: [tint('input', '🚦 MERGE QUEUE · waiting on you'), `${flat(item.level)} · ${flat(item.summary) || 'blocking reason unavailable'}`],
    action: `Enter opens MERGE QUEUE · ${item.level === 'stop' ? 'resolve the stop before merging' : 'inspect and fix the failing checks'}`,
  };
  else if (item?.kind === 'memory') detail = {
    lines: [tint('input', '🧠 MEMORY · waiting on you'), `${item.pending}/${item.trigger} · ${item.proposal ? 'proposal waiting' : 'inbox reached its consolidation trigger'}`],
    action: `Enter opens MEMORY · ${item.proposal ? 'review the proposal before swapping' : 'consolidate the inbox'}`,
  };
  else if (item?.kind?.startsWith('morse')) detail = morseDetail(item, now);
  const date = new Date(now), clock = Number.isFinite(date.getTime())
    ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : 'unavailable';
  const overview = [tint('dim', `── overview · ${flat(data.project) || 'project unavailable'} · ${clock} ──`),
    ...overviewValues(snapshot, data, now).map(([label, value]) => tint('info', label.padEnd(10) + (label === 'keep awake' ? ' ' : '')) + value)]
    .slice(0, Math.min(9, Math.max(1, height - 4)));
  const room = height - overview.length;
  let body = detail.lines;
  if (room === 1) body = [body[0] + (body.length > 1 || detail.action ? ' …' : '')];
  else if (room > 1) {
    const contentRoom = room - (detail.action ? 1 : 0);
    if (body.length > contentRoom) body = [...body.slice(0, contentRoom - 1), tint('dim', '… detail omitted; open its tab or view')];
    if (detail.action) body = [...body, tint('dim', detail.action)];
  } else body = [];
  return [...body, ...Array(Math.max(0, room - body.length)).fill(''), ...overview]
    .map(line => fitPreviewLine(line, width)).join('\n') + '\n';
}

/** A Morse row's preview: the exact question, its age, who decides it, Morse's recommendation and what Enter does. */
export function morseDetail(item, now) {
  if (item.kind === 'morse-transfer') return {
    lines: [tint('input', '🔁 MORSE TRANSFER · waiting'), `${flat(item.worktree)}`, `${flat(item.predecessor)} → ${flat(item.successor)} · ${flat(item.state)}`, ...(item.reason ? [flat(item.reason)] : [])],
    action: `Enter shows orbit morse transfer status · orbit morse transfer abort ${item.morseId} cancels it`,
  };
  if (item.kind === 'morse-attention') return {
    lines: [tint('input', '📨 MORSE · needs attention'), ...(item.error ? [`journal unreadable: ${flat(item.error)}`, 'Nothing is read as an empty queue: inspect the journal before Morse runs again.']
      : item.failures.map(f => `${flat(f.id)} · ${flat(f.kind)} ${flat(f.target)} · ${flat(f.state)}${f.reason ? ` · ${flat(f.reason)}` : ''}`))],
    action: !item.error && item.failures.some(f => f.kind !== 'store')
      ? 'orbit morse settle <action-id> applied|failed · Enter shows orbit morse status'
      : 'Enter shows orbit morse status',
  };
  const minutes = Math.max(0, Math.round((now - Date.parse(item.opened)) / 60_000));
  const rec = item.recommendation;
  return {
    lines: [tint('input', `📨 MORSE · ${flat(item.class)} · ${item.authority === 'operator' ? 'only you decide this' : item.operator ? 'waiting on you' : 'Morse is answering'}`),
      `${flat(item.provider || 'Worker')} · ${flat(item.task || 'project')} · ${minutes < 60 ? `${minutes}m` : `${Math.round(minutes / 60)}h`} waiting${item.blocked ? ` · blocks ${flat(item.blocked)}` : ''}`,
      ...item.items.flatMap(i => [`? ${flat(i.question)}`, ...(i.options.length ? [`  ${i.options.map(flat).join(' | ')}`] : [])]),
      ...(rec ? [`Morse recommends: ${Object.values(rec.answers).map(flat).join(' / ')} (${flat(rec.rationale)})`] : []),
      ...(item.escalation ? [`for you: ${flat(item.escalation)}`] : []),
      ...(item.delivery && !['none', 'pending'].includes(item.delivery) ? [flat(item.label ?? 'Waiting for worker confirmation')] : [])],
    action: 'Enter opens the answer picker · Review and confirm to save · Esc leaves it waiting',
  };
}

/** Only reads supplied files. The rows worker owns collection, refreshing and cleanup. */
function previewData(cache) {
  const data = { ledger: json(join(cache, 'backlog', 'ledger.json')), live: json(join(cache, 'backlog', 'live.json')),
    keepAwake: json(join(cache, 'local', 'keep-awake.json')) };
  for (const [key, file] of Object.entries({ project: 'project', base: 'base', backlogCount: 'backlog.count',
    batchCount: 'batch.count', queueRow: 'mq.row', tokensRow: 'tokens.row', loadRow: 'load.row', mainState: 'main.state',
    yolo: 'yolo.row', stranded: 'stranded.count', unblock: 'unblock.row', drain: 'drain.row', unavailable: 'unavailable' })) data[key] = read(join(cache, file));
  // LOAD's and TOKENS's own ten-second builds write these beside their rows; HOME only reads them.
  data.loadHeadroom = json(join(cache, 'load.headroom.json'));
  data.tokensHeadroom = json(join(cache, 'tokens.headroom.json'));
  return data;
}

function supplied(cache) {
  const local = json(join(cache, 'local', 'sources.json')) ?? json(join(cache, 'sources.json')) ?? {};
  const queue = json(join(cache, 'queue.json'));
  return { ...local, queue };
}

export function main([command, cache, arg, extra, width], { now = Date.now() } = {}) {
  if (command === 'publish') {
    const snapshot = aggregate(supplied(cache), { now: Number(arg) || now });
    publish(cache, snapshot, { width: Number(extra) || 0 });
  } else if (command === 'local') {
    const capturedAt = Number(arg), available = data => ({ capturedAt, available: data !== null, data });
    const live = json(join(cache, 'backlog', 'live.json'));
    const tabs = (read(join(cache, 'tabs')) ?? '').split('\n').map(line => line.split('\t'))
      .filter(f => f[0] === 'TERMINAL' && f[1]).map(f => ({ terminalId: f[1], tabIndex: Number(f[2]), tabCount: Number(f[3]), shortcutUsable: f[4] === 'true' }));
    const records = {};
    for (const p of live?.processes ?? []) {
      const terminalId = read(join(extra, String(p.pid)))?.trim();
      const started = Date.parse(read(join(extra, `${p.pid}.start`))?.trim() ?? '') / 1000;
      if (terminalId && Number.isFinite(started)) records[String(p.pid)] = { terminalId, started };
    }
    // collectedAt: when the slow part (backlog, memory, tabs) finished; capturedAt stays the start, as freshness needs.
    const sources = { project: width, collectedAt: now, agents: available(live), ledger: available(json(join(cache, 'backlog', 'ledger.json'))),
      terminals: available(existsSync(join(cache, 'tabs')) ? terminalMappings(live, tabs, records) : null),
      memory: available(read(join(cache, 'memory.count'))), morse: available(width ? morseSource(width) : null) };
    writeFileSync(join(cache, 'sources.json'), JSON.stringify(sources));
    // Morse's desktop notifications ride this same collection, from the read just made: no process of their own.
    // The menu names its own terminal and the record file (ops/ops_menu.zsh _ops_local_collect).
    if (width && sources.morse.data?.questions) {
      try { notifyMorse(sources.morse.data.questions, { file: process.env.OPS_MORSE_NOTIFY_FILE, tty: process.env.OPS_MORSE_NOTIFY_TTY, now, notify: morseConfig(width).notify ?? {}, waits: sources.morse.data.waits ?? [] }); } catch { /* a notification never fails the collection */ }
    }
  } else if (command === 'publish-local') {
    const next = join(cache, '.local.next');
    symlinkSync(basename(arg), next);
    renameSync(next, join(cache, 'local'));
  } else if (command === 'unavailable') {
    const capturedAt = Number(arg);
    writeFileSync(join(cache, 'sources.json'), JSON.stringify(Object.fromEntries(['agents', 'ledger', 'terminals', 'memory', 'morse']
      .map(key => [key, { capturedAt, available: false, data: null }]))));
  } else if (command === 'expired') {
    const snapshot = json(join(cache, 'for_you.json'));
    return Object.values(snapshot?.freshness ?? {}).some(s => s.available && !freshness(s, Number(arg) || now).available) ? '1' : '';
  } else if (command === 'verify') {
    let item;
    try { item = JSON.parse(cache); } catch { return ''; }
    if (!item.terminalId || !item.agentKey) return '';
    const live = parseLive(readFileSync(0, 'utf8')), records = {};
    for (const p of live.processes) {
      const terminalId = read(join(arg, String(p.pid)))?.trim();
      const started = Date.parse(read(join(arg, `${p.pid}.start`))?.trim() ?? '') / 1000;
      if (terminalId && Number.isFinite(started)) records[String(p.pid)] = { terminalId, started };
    }
    const match = terminalMappings(live, [{ terminalId: item.terminalId }], records).find(m => m.agentKey === item.agentKey);
    return match?.terminalId || '';
  } else if (command === 'pane') return renderPreview(json(join(cache, 'for_you.json')), arg, previewData(cache), {
    now, width: Number(process.env.FZF_PREVIEW_COLUMNS ?? 80), height: Number(process.env.FZF_PREVIEW_LINES ?? 24),
  });
  else if (command === 'source-pane') {
    const sources = supplied(cache), source = arg === '__memory__' ? 'memory' : 'agents';
    if (!freshness(sources[source], now).available) return `${source === 'memory' ? 'Memory' : 'Local'} snapshot unavailable; waiting for a local refresh.\n`;
    return read(join(cache, `pane.${arg}`)) || 'Snapshot unavailable; waiting for a local refresh.\n';
  }
  else if (command === 'target') {
    const item = cachedItem(json(join(cache, 'for_you.json')), arg, now);
    return item?.kind === 'agent' ? JSON.stringify(item) : '';
  } else if (command === 'queue') {
    writeFileSync(join(cache, 'queue.json.new'), JSON.stringify({ capturedAt: Number(arg), available: extra === 'ok', data: read(join(cache, 'mq.row')) }));
    renameSync(join(cache, 'queue.json.new'), join(cache, 'queue.json'));
  } else if (command === 'worktrees') {
    const sources = supplied(cache), state = freshness(sources.agents, now);
    if (!state.available) return 'Worktree snapshot unavailable; waiting for a local refresh.\n';
    const transfers = freshness(sources.morse, now).available ? sources.morse.data?.transfers ?? [] : [];
    return (sources.agents.data.worktrees ?? []).map(w => `${flat(w.path)} · ${(sources.agents.data.agents ?? []).filter(a => within(a.cwd, w.path)).map(a => `${a.tool} ${a.status || 'unknown'}`).join(', ') || 'no agent in this folder'}`
      + transfers.filter(tr => tr.worktree === w.path).map(tr => ` · Morse transfer ${flat(tr.state)} to ${flat(tr.successor)}`).join('')).join('\n') + '\nEnter opens WORKTREES; cleanup checks run there.\n';
  } else throw new Error(`unknown for_you command: ${command}`);
  return '';
}

// Collection shares the existing local transaction, never a UI poller or preview.
export async function collectKeepAwake(cache, options = {}) {
  writeFileSync(join(cache, 'keep-awake.json'), JSON.stringify(await keepAwakeStatus(options)));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === 'local') await collectKeepAwake(process.argv[3]);
  try { process.stdout.write(main(process.argv.slice(2), { now: Number(process.env.OPS_NOW_MS) || Date.now() })); }
  catch (e) { process.stderr.write(`for_you: ${e.message}\n`); process.exitCode = 1; }
}
