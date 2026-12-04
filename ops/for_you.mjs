#!/usr/bin/env node
// FOR YOU consumes snapshots only. Collection and lifecycle belong to the Ops cache worker.
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ansiPattern, ansiPrefix, linkClose, linkPattern, notifySequence, palette, paint, pathLink, reset, taskLink } from './style.mjs';
import { cpCols } from './markdown_view.mjs';
import { fitRow } from './menu_sections.mjs';
import { status as keepAwakeStatus } from './keep_awake.mjs';
import { summary as keepAwakeSummary, row as keepAwakeRow, pane as keepAwakePane } from './keep_awake_view.mjs';
import { hasDetail, parseLive, previewText } from './backlog_view.mjs';
import { lanesRow, lanesText } from './lane_status.mjs';
import { collectSystemsState } from './systems_state.mjs';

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

export function freshness(source, now) {
  const capturedAt = source?.capturedAt;
  const age = now - capturedAt;
  const reason = !source || !Number.isFinite(capturedAt) ? 'missing'
    : source.available !== true ? 'failed' : age < 0 || age > MAX_AGE ? 'expired' : null;
  return { capturedAt: Number.isFinite(capturedAt) ? capturedAt : null, available: !reason, ...(reason ? { reason } : {}) };
}

/** DRAIN's row (drain_view.mjs, "<level><TAB><label>") as a FOR YOU item: a worker question, missing report, stalled loop or unreadable record. */
export function drainItem(row) {
  const [level, label] = String(row ?? '').split('\t').map(flat);
  return level === 'needs' && label ? { id: '__for_you_drain__', kind: 'drain', label } : null;
}

/** The snapshot's items with the drain's. `drain.row` has no collection time, so no snapshot holds it. */
export function withDrain(snapshot, row) {
  const drain = drainItem(row);
  if (!drain) return snapshot;
  return { ...snapshot, items: [...snapshot.items, drain] };
}

/** A cache row shares the local snapshot's deadline; an expired read never means zero failed lanes. */
export function lanesItem(row, snapshot, now) {
  if (row == null) return null;
  const state = freshness(snapshot?.freshness?.agents, now);
  const [level, label] = String(row).split('\t').map(flat);
  const expired = !state.available;
  return expired || level === 'needs' && label ? { id: '__for_you_lanes__', kind: 'lanes',
    label: expired ? `lanes: unavailable · local snapshot ${state.reason}` : label, unavailable: expired || label.startsWith('lanes: unavailable') } : null;
}
export function withLanes(snapshot, row, now = snapshot.capturedAt) {
  const item = lanesItem(row, snapshot, now);
  return item ? { ...snapshot, items: [...snapshot.items, item] } : snapshot;
}

/** Pure versioned aggregation. Missing/failed/expired sources contribute no invented facts. */
export function aggregate(sources = {}, { now = Date.now() } = {}) {
  const freshnessBySource = Object.fromEntries(['agents', 'ledger', 'terminals', 'queue']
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
  const started = sources.agents?.capturedAt, finished = sources.collectedAt;
  const collection = Number.isFinite(started) && Number.isFinite(finished) && finished >= started ? { startedAt: started, finishedAt: finished } : undefined;
  return { version: 1, capturedAt: now, freshness: freshnessBySource, items, ...(collection ? { collection } : {}) };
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
    } else if (item.kind === 'drain' || item.kind === 'lanes') {
      role = 'input'; label = `✋  ${item.label}`;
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
  writeFileSync(join(dir, 'for_you.rows'), renderRows(withLanes(withDrain(snapshot, data.drain), data.lanes), options));
  const size = read(join(cache, 'pane.size'))?.trim().split(' ').map(Number);
  const preview = { now: snapshot.capturedAt, width: size?.[0] || Number(process.env.FZF_PREVIEW_COLUMNS) || 80,
    height: size?.[1] || Number(process.env.FZF_PREVIEW_LINES) || 24 };
  writeFileSync(join(dir, 'pane.__for_you_lanes__'), renderPreview(snapshot, '__for_you_lanes__', data, preview));
  const files = ['pane.__for_you_lanes__', 'for_you.json', 'for_you.rows', 'pane.unavailable', 'pane.__home__', 'gen.__home__'];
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
  for (const [key, source] of [['__backlog__', 'agents'], ['__worktrees__', 'agents']]) {
    const file = `unavailable.${key}`;
    files.push(file);
    // `missing` is a cold cache before the first local collection ends: nothing has failed, so the pane keeps its
    // loading spinner (ops_view.sh). A failed or expired source is the error.
    const fresh = snapshot.freshness[source];
    writeFileSync(join(dir, file), fresh?.available || fresh?.reason === 'missing' ? ''
      : 'Local snapshot unavailable; waiting for a local refresh.\n');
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
  const source = item?.kind === 'agent' ? 'agents' : item?.kind === 'merge-queue' ? 'queue' : null;
  return item && source && freshness(snapshot.freshness?.[source], now).available ? item : null;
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
// Keep only the field the renderer itself linked. Text on either side still passes through
// the control filter, even if a task title contains an entire OSC 8 sequence of its own.
function previewLink(line, field) {
  if (!field.endsWith(linkClose)) return line;
  const start = line.indexOf(field);
  if (start < 0) return line;
  const [open] = field.match(linkPattern);
  return { before: line.slice(0, start), open, label: field.slice(open.length, -linkClose.length), after: line.slice(start + field.length) };
}

function previewTokens(line) {
  let safe = line.replace(/\x1b\][\s\S]*?(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, code => /^\x1b\[[0-9;]*m$/.test(code) ? code : '')
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, ch => ch === '\x1b' ? ch : '').replace(/\t/g, ' ');
  if (!reset) safe = safe.replace(ansiPattern, '');
  return (safe.match(/\x1b\[[0-9;]*m|[^\x1b]+/g) ?? []).flatMap(part => part.startsWith('\x1b')
    ? [{ text: part, width: 0 }] : [...segments.segment(part)].map(s => ({ text: s.segment, width: cells(s.segment) })));
}

function fitPreviewLine(line, width) {
  const tokens = typeof line === 'string' ? previewTokens(line) : [
    ...previewTokens(line.before),
    { text: line.open, width: 0, link: true }, ...previewTokens(line.label), { text: linkClose, width: 0, link: false },
    ...previewTokens(line.after),
  ];
  const clipped = tokens.reduce((n, t) => n + t.width, 0) > width;
  let out = '', used = 0, linkOpen = false;
  for (const token of tokens) {
    if (used + token.width > width - (clipped ? 1 : 0)) break;
    out += token.text; used += token.width;
    if (token.link !== undefined) linkOpen = token.link;
  }
  if (linkOpen) out += linkClose;
  return out + (clipped ? '…' : '') + (out.includes(ansiPrefix) ? reset : '');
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
    const head = task.slice(0, task.indexOf(''));
    head[0] = previewLink(head[0], taskLink(flat(row.id), { main: process.env.ORBIT_MAIN }));
    const worktree = item.worktree ? pathLink(item.worktree, { text: flat(item.worktree) }) : 'unavailable';
    lines.push(...head, previewLink(`worktree  ${worktree}`, worktree), '');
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
  const queue = freshSource(snapshot, 'queue', now) && flat(data.queueRow).match(/^(fix|stop|wait|busy|ready|unknown|stale)(?:\s+(.*))?$/);
  const tokens = flat(data.tokensRow).match(/^(ok|warn|stop) (\S+) (\d+(?:\.\d+)?|on credits)$/);
  const machine = flat(data.loadRow).match(/^LOAD · (.+)$/);
  const main = String(data.mainState ?? '').trim().match(/^(\d+)\t(\d+)$/);
  return [
    ['agents', agents],
    ['keep awake', keepAwakeSummary(data.keepAwake, now)],
    ['backlog', freshSource(snapshot, 'ledger', now) && flat(data.backlogCount) || unavailable],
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
/** Plain text cut to at most `max` cells, its last cell `…` when anything was cut. */
const clipText = (text, max) => {
  if (textWidth(text) <= max) return text;
  let out = '', used = 0;
  for (const { segment } of segments.segment(text)) {
    const w = cells(segment);
    if (used + w > max - 1) break;
    out += segment; used += w;
  }
  return `${out}…`;
};
/** An item's text, clipped so that `lead` + text + two cells + `right` fit `width`; whole when the hint cannot fit. */
const fitBeside = (lead, text, right, width) => {
  const room = width - textWidth(lead) - textWidth(right) - 2;
  return room >= 1 ? clipText(text, room) : text;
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
/** The cached structured status is independent of the CLI's human wording. */
const yoloOn = text => {
  try { const s = JSON.parse(text); return s.state === 'on' ? s : null; }
  catch { return null; }
};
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

/** Operator-input alerts from the local systems snapshot (maintain, health, lander, router, freezes, headless). */
export function systemNeeds(data) {
  const s = data?.systems;
  if (!s || s.version !== 1) return [];
  const items = [];
  const l = s.lander;
  if (l) {
    if (l.held) items.push({ urgent: true, glyph: '✋', role: 'input',
      text: `lander · batch ${flat(l.held.batch)} held (${flat(l.held.reason)})`, view: 'orbit land unhold' });
    if (l.pause) items.push({ urgent: true, glyph: '⚠', role: 'fail',
      text: `lander · paused${l.pause.pct != null ? ` at ${l.pause.pct}% Actions` : ''}`, view: 'orbit land status' });
    if (l.state === 'stopped') items.push({ urgent: true, glyph: '⚠', role: 'fail',
      text: 'lander · stopped', view: 'orbit land start' });
    else if (l.state === 'unavailable') items.push({ urgent: true, glyph: '⚠', role: 'fail',
      text: `lander · unavailable (${flat(l.detail || 'read error')})`, view: 'orbit land status' });
  }
  const f = s.freezes;
  if (f) {
    if (array(f.errors).length) items.push({ urgent: true, glyph: '⚠', role: 'fail',
      text: 'freeze · state unreadable (automation stopped)', view: 'orbit freeze list' });
    if (array(f.longBlocks).length) items.push({ urgent: true, glyph: '⚠', role: 'fail',
      text: `freeze · ${plural(f.longBlocks.length, 'freeze')} long-blocked (>24h)`, view: 'orbit freeze list' });
  }
  const m = s.maintain;
  if (m) {
    if (m.error) items.push({ urgent: true, glyph: '⚠', role: 'fail',
      text: `maintain · ${flat(m.error)}`, view: 'orbit maintain status' });
    else if (m.refusal) items.push({ urgent: Boolean(m.refusal.longBlock), glyph: '⚠',
      role: m.refusal.longBlock ? 'fail' : 'warn',
      text: `maintain · ${m.refusal.longBlock ? `long block (${m.refusal.ageHours}h): ` : ''}${flat(m.refusal.result)}`, view: 'PULL' });
  }
  const r = s.router;
  if (r) {
    if (['expired', 'none', 'unavailable'].includes(r.state)) items.push({ urgent: true, glyph: '✋', role: 'input',
      text: `router · activation ${flat(r.state)}`, view: 'orbit router activate' });
    else if (r.state === 'expiring') items.push({ urgent: false, glyph: '⚠', role: 'warn',
      text: `router · activation expires in ${plural(r.daysLeft ?? 0, 'day')}`, view: 'orbit router activate' });
  }
  const h = s.health;
  if (h) {
    if (h.status === 'unavailable') items.push({ urgent: false, glyph: '⚠', role: 'warn',
      text: `health · ${flat(h.unavailable || 'unreadable scorecard')}`, view: 'orbit status' });
    else if (h.status === 'warn') items.push({ urgent: false, glyph: '⚠', role: 'warn',
      text: `health · ${array(h.warnings).map(flat).join(' · ') || 'check scorecard'}`, view: 'orbit status' });
    else if (h.present && h.stale && m?.optedIn && m?.enrolled) items.push({ urgent: false, glyph: '⚠', role: 'warn',
      text: `health · scorecard stale (${flat(h.date)})`, view: 'orbit status' });
  }
  const hd = s.headless;
  if (hd) {
    for (const run of array(hd.silent)) items.push({ urgent: true, glyph: '✋', role: 'input',
      text: `dispatch · ${flat(run.task || run.id)} silent ${run.silentMinutes ?? 20}m (${flat(run.provider || 'headless')})`, view: 'orbit dispatch status' });
    for (const run of array(hd.crashed)) items.push({ urgent: true, glyph: '⚠', role: 'fail',
      text: `dispatch · ${flat(run.task || run.id)} crashed (${flat(run.provider || 'headless')})`, view: 'orbit dispatch status' });
  }
  const pm = s.pmMints;
  if (pm) {
    for (const job of array(pm.failed)) items.push({ urgent: false, glyph: '⚠', role: 'warn',
      text: `pm mint · ${flat(job.title || job.id)} ${flat(job.status || 'failed')}`, view: 'orbit pm mints' });
  }
  return items;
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
  const unblock = unblockCounts(data.unblock);
  if (unblock?.toAnswer > 0) items.push({ urgent: true, glyph: '✋', role: 'input',
    text: `answer ${plural(unblock.toAnswer, 'question')} · frees ${plural(unblock.frees, 'task')}`, view: 'UNBLOCK' });
  const drain = drainItem(data.drain);   // the same parse FOR YOU's row is drawn from (publish)
  if (drain) items.push({ urgent: true, glyph: '✋', role: 'input', text: drain.label, view: '↓ FOR YOU' });
  const lanes = lanesItem(data.lanes, snapshot, now);
  if (lanes) items.push({ urgent: true, glyph: '✋', role: 'input', text: lanes.label, view: '↓ FOR YOU' });
  const decisions = count(data.worktreeDecisions);
  if (decisions > 0) items.push({ urgent: false, glyph: '▸', role: 'accent',
    text: `${plural(decisions, 'worktree')} ${decisions === 1 ? 'needs' : 'need'} a decision · resume or archive`, view: 'WORKTREES' });
  const stranded = count(data.stranded);
  if (stranded > 0) items.push({ urgent: false, glyph: '⚠', role: 'warn',
    text: `${plural(stranded, 'task')} not landed · inspect worktree, branch and PR`, view: 'NOT LANDED' });
  const backlog = sourceState(snapshot, 'ledger', now) === 'ok' || lastKnown(snapshot, 'ledger', now) ? backlogCounts(data.backlogCount) : null;
  if (backlog?.forYou > 0) items.push({ urgent: false, glyph: '▸', role: 'accent', text: `${plural(backlog.forYou, 'task')} for you`, view: 'BACKLOG' });
  // Limits, machine pressure and local system holds join the same list; a stable sort keeps urgent ones first.
  return [...items, ...systemNeeds(data), ...headroomNeeds(data, now)].sort((a, b) => Number(b.urgent) - Number(a.urgent));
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
  // An overlong item loses the end of its text, not its view hint: the hint says where to act on it.
  // Input keeps red foreground; other urgent conditions retain reverse video in their own role.
  const topWidth = top.urgent ? Math.max(0, width - 2) : width;
  const topBody = `${top.glyph} ${fitBeside(`▶ ${top.glyph} `, top.text, top.view, topWidth)}`;
  const topLine = top.urgent
    ? paint(`1;${top.role === 'input' ? '' : '7;'}${rgb(top.role)}`, ` ${spread(`▶ ${topBody}`, top.view, topWidth)} `)
    : spread(`${tint('accent', '▶')} ${tint(top.role, topBody)}`, tint('dim', top.view), width);
  const others = rest.map(i => spread(`  ${tint(i.role, i.glyph)} ${tint(i.role, fitBeside(`  ${i.glyph} `, i.text, i.view, width))}`,
    tint('dim', i.view), width));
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
  const ledgerRows = ledgerKnown && Array.isArray(data.ledger?.rows) ? data.ledger.rows : null;
  const groups = agentGroups(data.live, ledgerRows);
  const existingWorktrees = new Set(groups.map(g => g.name));
  const headless = array(data.systems?.headless?.running).filter(r => !r.worktree || !existingWorktrees.has(basename(flat(r.worktree))));
  const sessions = groups.reduce((n, g) => n + g.sessions, 0) + headless.length;
  const waiting = groups.reduce((n, g) => n + g.waiting, 0);
  const summary = `${plural(sessions, 'session')} · ${waiting} waiting`;
  const head = heading('AGENTS', stale ? `was ${summary} · ${ageText(snapshot, 'agents', now)} ago` : summary, width);
  // Columns: state, worktree (as wide as the widest, within reason), who and how, then the task, which may clip.
  const allNames = [...groups.map(g => g.name), ...headless.map(r => basename(flat(r.worktree || r.id || 'headless')))];
  const nameW = Math.min(26, Math.max(8, ...allNames.map(n => textWidth(n))));
  const lines = groups.map(g => {
    const look = SESSION[g.state], who = Object.entries(g.tools).map(([tool, n]) => `${n} ${tool}`).join(' ');
    const name = textWidth(g.name) > nameW ? `${[...g.name].slice(0, nameW - 1).join('')}…` : g.name.padEnd(nameW);
    const word = `${who} · ${look.word}`;
    const id = taskLink(flat(g.task.id), { main: process.env.ORBIT_MAIN });
    const task = g.task.id ? `${tint(stale ? 'dim' : 'accent', id)}${g.task.text ? tint('dim', ` · ${g.task.text}`) : ''}`
      : tint('dim', g.task.text);
    return previewLink(`  ${tint(look.role, look.glyph)} ${tint(stale ? 'dim' : 'info', name)}  ${tint(stale ? 'dim' : g.state === 'waiting' ? 'input' : 'secondary', word.padEnd(22))}  ${task}`, id);
  });
  for (const r of headless) {
    const rawName = basename(flat(r.worktree || r.id || 'headless'));
    const name = textWidth(rawName) > nameW ? `${[...rawName].slice(0, nameW - 1).join('')}…` : rawName.padEnd(nameW);
    const word = `${flat(r.provider || 'headless')} · headless`;
    const row = r.task ? ledgerRows?.find(x => x?.id === r.task) : null;
    const id = taskLink(flat(r.task), { main: process.env.ORBIT_MAIN });
    const task = r.task ? `${tint(stale ? 'dim' : 'accent', id)}${row?.title ? tint('dim', ` · ${flat(row.title)}`) : ''}` : tint('dim', 'no task linked');
    lines.push(previewLink(`  ${tint('spinner', '⠿')} ${tint(stale ? 'dim' : 'info', name)}  ${tint(stale ? 'dim' : 'secondary', word.padEnd(22))}  ${task}`, id));
  }
  return { full: [head, ...(lines.length ? lines : [`  ${tint('dim', '· no sessions running')}`])], compact: [head] };
}

/** SYSTEMS: one fact per line, each with its state; "not set up" names the config that would turn it on. */
export function systemFacts(snapshot, data, now) {
  const off = notSetUp(data.unavailable);
  const main = String(data.mainState ?? '').trim().match(/^(\d+)\t(\d+)$/);
  const awake = keepAwakeSummary(data.keepAwake, now);
  const queueState = sourceState(snapshot, 'queue', now);
  const queue = flat(data.queueRow).match(/^(fix|stop|wait|busy|ready|unknown|stale)(?:\s+(.*))?$/);
  const queueText = queue ? `${queue[1]}${queue[2] ? ` · ${queue[2]}` : ''}` : '';
  const tokens = flat(data.tokensRow).match(/^(ok|warn|stop) (\S+) (\d+(?:\.\d+)?|on credits)$/);
  const machine = flat(data.loadRow).match(/^LOAD · (.+)$/);
  const rows = [
    ['main', main && flat(data.base) ? ['ok', `${flat(data.base)} · ${main[1]} behind · ${main[2]} ahead`] : ['reading', 'reading']],
    ['keep awake', [/^Failed/.test(awake) ? 'failed' : /^Unknown/.test(awake) ? 'reading' : 'ok', awake]],
    ['merge q', off.__mq__ ? ['off', `not set up · ${off.__mq__}`]
      : queueState === 'ok' && queue ? ['ok', queueText]
      : queueState === 'stale' ? ['stale', queueText ? `stale · was ${queueText}` : 'stale']
      : queueState === 'failed' ? ['failed', 'failed · open MERGE QUEUE'] : ['reading', 'reading']],
    ['budgets', tokens ? ['ok', `${tokens[2]} ${tokens[3]}${tokens[3] === 'on credits' ? '' : '%'} · ${tokens[1]}`]
      : flat(data.tokensRow) === 'none' ? ['off', 'no percentage reported'] : ['reading', 'reading']],
    ['machine', machine ? ['ok', machine[1]] : ['reading', 'reading']],
  ];
  const s = data?.systems;
  if (s?.version === 1) {
    const m = s.maintain;
    if (m) {
      rows.push(['maintain', m.error ? ['failed', flat(m.error)]
        : m.refusal ? ['failed', `refused · ${flat(m.refusal.result)}`]
        : m.optedIn && m.enrolled ? ['ok', `on · ${flat(m.cadence)}`]
        : ['off', 'off · orbit maintain on']]);
    }
    const h = s.health;
    if (h) {
      if (h.status === 'unavailable') rows.push(['health', ['failed', `unavailable · ${flat(h.unavailable || 'unreadable')}`]]);
      else if (!h.present) rows.push(['health', ['off', 'not recorded yet · orbit maintain on']]);
      else {
        const pct = h.telemetryPct != null ? `${h.telemetryPct}%` : 'n/a';
        const dup = h.duplicates > 0 ? ` (${h.duplicates} dup)` : '';
        const text = `${h.status} · telemetry ${pct}${dup} · ${h.escalations ?? 0} esc/7d · ${h.quarantined ?? 0} quar · ${flat(h.date)}${h.stale ? ' (stale)' : ''}`;
        rows.push(['health', [h.status === 'warn' || h.stale ? 'stale' : 'ok', text]]);
      }
    }
    const l = s.lander;
    if (l) {
      rows.push(['lander', l.held ? ['failed', `held · ${flat(l.held.batch)} (${flat(l.held.reason)})`]
        : l.pause ? ['stale', `paused · ${l.pause.pct != null ? `${l.pause.pct}% Actions` : flat(l.pause.reason)}`]
        : l.state === 'running' ? ['ok', 'running']
        : l.state === 'unavailable' ? ['failed', `unavailable · ${flat(l.detail || 'read error')}`]
        : l.state === 'stopped' ? ['stale', 'stopped · orbit land start']
        : ['off', 'not started · orbit land start']]);
    }
    const r = s.router;
    if (r) {
      const exp = r.expiresAt ? flat(r.expiresAt).slice(0, 10) : '';
      rows.push(['router', r.state === 'current' ? ['ok', `automatic${exp ? ` · expires ${exp}` : ''}`]
        : r.state === 'expiring' ? ['stale', `expiring in ${plural(r.daysLeft ?? 0, 'day')} · orbit router activate`]
        : ['failed', `${flat(r.state)} · orbit router activate`]]);
    }
    const pm = s.pmMints;
    if (pm && (array(pm.running).length || array(pm.failed).length)) {
      const nRun = array(pm.running).length, nFail = array(pm.failed).length;
      const parts = [nRun ? `${nRun} running` : '', nFail ? `${nFail} failed` : ''].filter(Boolean);
      rows.push(['pm mints', [nFail ? 'failed' : 'ok', `${parts.join(' · ')} · orbit pm mints`]]);
    }
  }
  return rows;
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
const providerName = p => ({ 'claude-plan': 'claude', claude: 'claude use', github: 'github' })[p.name] ?? flat(p.name).slice(0, 12);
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
      // What falls back names where to: the Router's subscriptions, or Antigravity's other models.
      const then = outcome === 'credits' ? ', then credits' : outcome === 'stops' ? ', then stops'
        : outcome === 'falls-back' ? `, ${flat(p.at_limit?.text) || 'then subscriptions'}` : '';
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

// LIMITS in fixed groups (BF-MX3WI4TYVTEF): the agent plans, what costs money, CI, then the machine file's own commands
// in file order. NEEDS YOU raises a limit at its threshold, so the block need not reorder itself to.
const LIMIT_GROUPS = [['agent plans', ['claude-plan', 'claude', 'codex', 'antigravity']], ['paid', ['router']], ['ci', ['github']]];
function limitGroups(providers) {
  const known = new Set(LIMIT_GROUPS.flatMap(([, names]) => names));
  return [...LIMIT_GROUPS.map(([title, names]) => [title, names.flatMap(n => providers.filter(p => p?.name === n))]),
    ['other', providers.filter(p => p && !known.has(p.name))]];
}
// The shared columns: glyph, name 12 wide, window label, a ten-cell bar, the percentage, then the detail. A line wider
// than the pane is cut from the right by the preview's fitter, so the bar and the percentage are never what goes.
const LIMIT_NAME = 12, LIMIT_LABEL = 5;
const limitHead = (role, name) => role ? `  ${tint(role, '●')} ${tint('info', flat(name).padEnd(LIMIT_NAME))} ` : ' '.repeat(5 + LIMIT_NAME);
const limitBar = (label, pct, role) => `${flat(label).padEnd(LIMIT_LABEL)} ${bar(pct, role)} ${tint(role, `${pct}%`.padStart(4))}`;
const limitWords = (state, name, text) => `  ${mark(state)} ${tint('info', flat(name).padEnd(LIMIT_NAME))} ${tint('dim', text)}`;
const joinDetail = parts => parts.map(flat).filter(Boolean).join(' · ');
/** A failing account read, in the words a row can carry; TOKENS says what failed and when. */
const readCause = (r, p) => !r?.error ? '' : p.name === 'antigravity' ? 'quota read failing' : r.error === 'login refused' ? 'account read refused'
  : r.error === 'login expired' ? 'account login expired' : 'account read failing';
const waitingFor = p => p.name === 'codex' ? 'waiting for a Codex session' : p.name === 'claude-plan' ? 'waiting for the status line' : 'waiting for fresh limits';

/** One provider's LIMITS lines, in its group: a line per window with a percentage, its further windows continuing it. */
function limitRows(p, tokens, now) {
  const name = providerName(p);
  if (p.name === 'github') return githubLimitRows(p, tokens, now);
  const windows = array(p.windows).filter(w => Number.isFinite(w.pct));
  // The transcripts' token count is a limit only where a budget gives it a percentage.
  if (p.name === 'claude' && !windows.length) return [];
  if (!windows.length) {
    if (p.account_read) return [limitWords('off', name, `usage unavailable · ${readCause(p.account_read, p)} · ${waitingFor(p)}`)];
    if (p.status !== 'ok') return [limitWords(p.status === 'nodata' ? 'off' : 'failed', name, `${p.status === 'nodata' ? 'no data' : 'unavailable'}${p.note ? ` · ${flat(p.note)}` : ''}`)];
    if (p.summary) return [limitWords('off', name, flat(p.summary))];
    return [limitWords('off', name, array(p.windows).some(w => Number.isFinite(w.used))
      ? 'usage recorded · no limit reported · TOKENS' : `usage unavailable · ${waitingFor(p)}`)];
  }
  const top = windows.reduce((a, b) => (b.pct > a.pct ? b : a));
  return windows.map((w, i) => {
    const role = levelRole[windowLevel(w, p, tokens)];
    const detail = joinDetail([w.spend, resetText(w.resets_at, now), i ? '' : p.at_limit?.text]);
    return `${limitHead(i ? null : levelRole[windowLevel(top, p, tokens)], name)}${limitBar(w.label, w.pct, role)}${detail ? `  ${tint('dim', detail)}` : ''}`;
  });
}

/** GitHub's three CI limits: Actions spend against its budget, an allowance with a percentage, the hourly API pools. */
function githubLimitRows(p, tokens, now) {
  if (p.status !== 'ok') return [limitWords(p.status === 'nodata' ? 'off' : 'failed', 'github', `unavailable${p.note ? ` · ${flat(p.note)}` : ''}`)];
  const rows = [], windows = array(p.windows);
  // The Actions budget leads; a repository budget continues it, named in its spend. Owner and runner split stay in TOKENS.
  windows.filter(w => w.owner).forEach((w, i) => {
    const repo = w.label === 'repo budget', role = levelRole[w.blocked ? 'stop' : levelOf(w.pct, tokens)];
    const detail = joinDetail([w.spend, repo ? '' : resetText(w.resets_at, now), w.blocked ? 'usage blocked' : '']);
    const words = detail ? `  ${tint(w.blocked ? 'fail' : 'dim', detail)}` : '';
    if (!Number.isFinite(w.pct)) rows.push(i ? `${limitHead(null)}${tint('dim', detail)}` : limitWords(w.blocked ? 'failed' : 'off', 'actions', detail));
    else rows.push(`${limitHead(i ? null : role, 'actions')}${limitBar(repo ? 'repo' : 'mo', w.pct, role)}${words}`);
  });
  for (const w of windows.filter(w => w.label === 'allowance' && Number.isFinite(w.pct))) {
    const role = levelRole[windowLevel(w, p, tokens)], detail = joinDetail([w.spend, resetText(w.resets_at, now)]);
    rows.push(`${limitHead(role, 'allowance')}${limitBar('mo', w.pct, role)}${detail ? `  ${tint('dim', detail)}` : ''}`);
  }
  const rate = windows.filter(w => RATE_WINDOWS.has(w.label) && Number.isFinite(w.pct));
  if (rate.length) {
    const worst = Math.max(...rate.map(w => w.pct)), role = levelRole[levelOf(worst, tokens)];
    rows.push(`${limitHead(role, 'gh api')}${limitBar('hr', worst, role)}  ${tint('dim', 'resets hourly')}`);
  }
  return rows;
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

  const limits = [heading('LIMITS', '', width)];
  if (tokensState !== 'ok') limits.push(`  ${mark(tokensState)} ${tint('secondary', tokensState === 'stale' ? 'stale · TOKENS has not rebuilt for a minute' : 'reading')}`);
  else {
    const groups = limitGroups(array(tokens.providers));
    for (const [title, providers] of groups) {
      const rows = providers.flatMap(p => limitRows(p, tokens, now));
      if (rows.length) limits.push(`  ${tint('dim', title)}`, ...rows);
    }
    if (limits.length === 1) limits.push(`  ${mark('off')} ${tint('dim', 'no provider reported a limit · TOKENS')}`);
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
  // A compact line reads as a SYSTEMS row: its label in a left column, its figures beside it, never pushed to the far
  // edge of a wide pane.
  const compactLine = (label, value) => `  ${paint(`1;${rgb('info')}`, label.padEnd(10))} ${value}`;
  const headroomLine = compactLine('HEADROOM', loadLine);
  // limits: HEADROOM shrinks to its line first and the grouped LIMITS bars stay; compact: both one line.
  return { full: [...lines, '', ...limits], limits: [headroomLine, '', ...limits], compact: [headroomLine, compactLine('LIMITS', worst)] };
}

/** HOME: header, then the blocks in order; when the pane is short they shrink (agents, backlog, systems, headroom), then go:
 * agents, backlog, headroom, systems. */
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
  const right = [yolo !== null ? paint(`1;${rgb('fail')}`, `🔥 YOLO on · ${flat(yolo.limits)} · migration policy: ${flat(yolo.migrations.policy)}`) : '', pulse,
    clock ? tint('dim', clock) : ''].filter(Boolean).join(tint('dim', ' · '));
  const title = `${paint(`1;${rgb('info')}`, '⌂ HOME')}${tint('dim', ' · ')}${paint('1', flat(data.project) || 'project unavailable')}`;
  let header = spread(title, right, width);
  if (header === title && yolo !== null) header = spread(title,
    [paint(`1;${rgb('fail')}`, '🔥 YOLO on'), pulse, clock ? tint('dim', clock) : ''].filter(Boolean).join(tint('dim', ' · ')), width);
  if (header === title && yolo !== null) header = spread(title, paint(`1;${rgb('fail')}`, '🔥 YOLO on'), width);
  const blocks = {
    header: { full: [header, tint('border', '─'.repeat(width))], compact: [header] },
    needs: needsBlock(snapshot, data, now, width),
    backlog: backlogBlock(snapshot, data, now, width),
    agents: agentsBlock(snapshot, data, now, width),
    systems: systemsBlock(snapshot, data, now, width),
    headroom: headroomBlock(data, now, width),
  };
  const order = ['header', 'needs', 'backlog', 'agents', 'systems', 'headroom'];
  const shown = Object.fromEntries(order.map(k => [k, blocks[k].full]));
  let gaps = true;
  const lines = () => order.filter(k => shown[k]?.length).flatMap((k, i) => [...(i && gaps ? [''] : []), ...shown[k]]);
  // SYSTEMS shrinks to its tally before HEADROOM does: its rows are mostly steady facts, while LIMITS' bars say how
  // close each budget is. HEADROOM then keeps the LIMITS bars under a one-line HEADROOM before both go to a line.
  const steps = [['agents', 'compact'], ['backlog', 'compact'], ['systems', 'compact'], ['headroom', 'limits'], ['headroom', 'compact'],
    ['agents', null], ['backlog', null], ['headroom', null], ['systems', null], ['needs', 'compact'], ['header', 'compact'], ['gaps', null]];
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
  const item = id === '__for_you_lanes__' ? lanesItem(data.lanes, snapshot, now) : cachedItem(snapshot, id, now);
  let detail = { lines: ['Attention snapshot unavailable; waiting for a local refresh.'], action: '' };
  if (item?.kind === 'agent') detail = agentDetail(snapshot, item, data, now);
  else if (item?.kind === 'lanes') detail = { lines: (item.unavailable ? item.label : lanesText(data.live?.lanes ?? { unavailable: 'local lane snapshot missing' }, { width })).split('\n'), action: 'Enter opens BACKLOG (In flight, lane: filter) · ctrl-o resumes a task' };
  else if (item?.kind === 'merge-queue') {
    const summary = flat(item.summary);
    const nextStep = item.level === 'stop' ? 'resolve the stop before merging'
      : /\bnot queued\b/i.test(summary) && !/\b(?:fail\w*|eject\w*|conflict\w*|red|error\w*)\b/i.test(summary)
        ? 'inspect and enqueue the ready pull request' : 'inspect and resolve the queue issue';
    detail = {
      lines: [tint('input', '🚦 MERGE QUEUE · waiting on you'), `${flat(item.level)} · ${summary || 'blocking reason unavailable'}`],
      action: `Enter opens MERGE QUEUE · ${nextStep}`,
    };
  }
  const date = new Date(now), clock = Number.isFinite(date.getTime())
    ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : 'unavailable';
  const overview = [tint('dim', `── overview · ${flat(data.project) || 'project unavailable'} · ${clock} ──`),
    ...overviewValues(snapshot, data, now).map(([label, value]) => tint('info', label.padEnd(10) + (label === 'keep awake' ? ' ' : '')) + value)]
    .slice(0, Math.min(8, Math.max(1, height - 4)));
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

/** Only reads supplied files. The rows worker owns collection, refreshing and cleanup. */
function previewData(cache) {
  const data = { ledger: json(join(cache, 'backlog', 'ledger.json')), live: json(join(cache, 'backlog', 'live.json')),
    keepAwake: json(join(cache, 'local', 'keep-awake.json')), systems: json(join(cache, 'local', 'systems.json')) };
  for (const [key, file] of Object.entries({ project: 'project', base: 'base', backlogCount: 'backlog.count',
    queueRow: 'mq.row', tokensRow: 'tokens.row', loadRow: 'load.row', mainState: 'main.state',
    yolo: 'yolo.row', stranded: 'stranded.count', unblock: 'unblock.row', drain: 'drain.row', lanes: 'lanes.row', worktreeDecisions: 'worktrees.row', unavailable: 'unavailable' })) data[key] = read(join(cache, file));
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
    writeFileSync(join(cache, 'lanes.row'), lanesRow(live?.lanes ?? { unavailable: 'local lane snapshot missing' }));
    const tabs = (read(join(cache, 'tabs')) ?? '').split('\n').map(line => line.split('\t'))
      .filter(f => f[0] === 'TERMINAL' && f[1]).map(f => ({ terminalId: f[1], tabIndex: Number(f[2]), tabCount: Number(f[3]), shortcutUsable: f[4] === 'true' }));
    const records = {};
    for (const p of live?.processes ?? []) {
      const terminalId = read(join(extra, String(p.pid)))?.trim();
      const started = Date.parse(read(join(extra, `${p.pid}.start`))?.trim() ?? '') / 1000;
      if (terminalId && Number.isFinite(started)) records[String(p.pid)] = { terminalId, started };
    }
    // collectedAt: when the slow part (backlog, tabs) finished; capturedAt stays the start, as freshness needs.
    const sources = { project: width, collectedAt: now, agents: available(live), ledger: available(json(join(cache, 'backlog', 'ledger.json'))),
      terminals: available(existsSync(join(cache, 'tabs')) ? terminalMappings(live, tabs, records) : null) };
    writeFileSync(join(cache, 'sources.json'), JSON.stringify(sources));
  } else if (command === 'publish-local') {
    const next = join(cache, '.local.next');
    symlinkSync(basename(arg), next);
    renameSync(next, join(cache, 'local'));
  } else if (command === 'unavailable') {
    writeFileSync(join(cache, 'lanes.row'), lanesRow({ unavailable: 'local collection failed or timed out' }));
    const capturedAt = Number(arg);
    writeFileSync(join(cache, 'sources.json'), JSON.stringify(Object.fromEntries(['agents', 'ledger', 'terminals']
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
    const sources = supplied(cache);
    if (!freshness(sources.agents, now).available) return 'Local snapshot unavailable; waiting for a local refresh.\n';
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
    return (sources.agents.data.worktrees ?? []).map(w => `${flat(w.path)} · ${(sources.agents.data.agents ?? []).filter(a => within(a.cwd, w.path)).map(a => `${a.tool} ${a.status || 'unknown'}`).join(', ') || 'no agent in this folder'}`).join('\n') + '\nEnter opens WORKTREES; cleanup checks run there.\n';
  } else throw new Error(`unknown for_you command: ${command}`);
  return '';
}

// Collection shares the existing local transaction, never a UI poller or preview.
export async function collectKeepAwake(cache, options = {}) {
  writeFileSync(join(cache, 'keep-awake.json'), JSON.stringify(await keepAwakeStatus(options)));
}
export function collectSystems(cache, mainDir, options = {}) {
  writeFileSync(join(cache, 'systems.json'), JSON.stringify(collectSystemsState(mainDir, options)));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === 'local') await collectKeepAwake(process.argv[3]);
  if (process.argv[2] === 'local') collectSystems(process.argv[3], process.argv[6] || process.env.ORBIT_MAIN || '', { now: Number(process.env.OPS_NOW_MS) || Date.now() });
  try { process.stdout.write(main(process.argv.slice(2), { now: Number(process.env.OPS_NOW_MS) || Date.now() })); }
  catch (e) { process.stderr.write(`for_you: ${e.message}\n`); process.exitCode = 1; }
}
