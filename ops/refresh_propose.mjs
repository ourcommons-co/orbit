// refresh_propose.mjs: REFRESH's optional proposal step on the built-in backlog (T-MWKHH02TUUCN; the decisions are
// docs/research/refresh-proposer.md, the operator's view docs/OPS-MENU.md, "The proposal step"). With
// `backlog_refresh.mjs --propose`, one model turn drafts what a built-in task file can hold and the plain piles cannot
// supply: a summary for a row with none, the first criteria (one per required tag, each with a check) for an
// unfinished row that has a kind, and a depends_on edge the row's own words name. It writes nothing: REFRESH shows each
// proposal as a picker card, and applies only those the operator accepts (writeProposal, at apply).
//
// Code, never the model, decides what is offered and how sure it is:
//   - nothing for a row that is closing (the closable pile, or picked to close), nor one a holder keeps; no
//     criterion for a finished row (IN_REVIEW, every criterion done); no edge from a member to the initiative that
//     lists it, none that closes a cycle, none the row's own words do not name. Each dropped proposal is listed
//     with its reason.
//   - confidence is the checks that could be run on the proposal's evidence (confidenceOf), never the model's own
//     probability, which the request never asks for; `unverified` where none could run.
// A failed model call is reported and leaves REFRESH on its plain piles.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parseTask } from '../lib/backlog-source.mjs';
import { memberIds } from './delivery_map.mjs';
import { TEMPLATES } from './templates.mjs';

// The body backlog_cli.mjs create writes until someone fills the summary in.
const PLACEHOLDER = /^\(What is wrong or wanted, and why\./;
export const hasSummary = (r) => typeof r.summary === 'string' && r.summary.trim() !== '' && !PLACEHOLDER.test(r.summary.trim());

/** The most rows one REFRESH asks about: each is a card the operator reads cold. */
export const MAX_ROWS = 12;
const MIN_QUOTE = 15;
/** A prerequisite in one of these is work a row can usefully wait on; DEFERRED is parked. */
const WORKING = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED'];
const TASK_ID_RE = /\b[A-Z]{1,3}-[0-9A-Z]{12}\b/g;
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export const WHY = {
  closing: (id) => `${id} is closing in this run (the closable pile, or picked to close): a closing row gains no summary, criterion or dependency`,
  notAsked: (id, kind) => `the step did not ask about ${kind === 'edge' ? 'an edge' : `a ${kind}`} for ${id}`,
  finished: (id) => `${id} is finished (IN_REVIEW, every criterion done): a finished row gains no criterion, since a check drafted after the work is written to pass`,
  member: (child, parent) => `${child} is a member of ${parent} (${parent} links it in its body), so ${parent} closes after ${child}: ${child} waiting on ${parent} would leave both waiting`,
  cycle: (from, to, path) => `${to} already waits on ${from} (${path.join(' → ')}): the edge would close a cycle`,
  quote: (id) => `its quote is not in ${id}'s own record`,
};

// ── The record a row offers as evidence ──

/** Everything a row says in words: title, summary, blocked reason and criterion texts. */
const recordText = (r) => [r.title, r.summary, r.blocked_reason, ...(r.acceptance_criteria ?? []).map((a) => a?.text)].filter(Boolean).join('\n');
const quoteIn = (quote, record) => squash(quote).length >= MIN_QUOTE && squash(record).toLowerCase().includes(squash(quote).toLowerCase());

/** The first sentence of text naming id, or null. */
export function sentenceWith(text, id) {
  for (const line of String(text ?? '').split(/\r?\n/)) {
    for (const sentence of line.split(/(?<=[.!?;])\s+/)) if (sentence.includes(id)) return clip(sentence.trim(), 400);
  }
  return null;
}

/**
 * The open rows that link each row as a member (delivery_map.mjs): child id -> Set(parent id). A member listed in
 * depends_on needs no entry here: an edge back to that parent is a cycle, which waitPath finds.
 */
function parentsOf(rows) {
  const out = new Map();
  for (const parent of rows) for (const { id, via } of memberIds(parent, parent.summary ?? '')) {
    if (!via.includes('link')) continue;
    if (!out.has(id)) out.set(id, new Set());
    out.get(id).add(parent.id);
  }
  return out;
}

/** A depends_on path from `from` to `to` over open rows (both ends included), or null. */
function waitPath(rows, from, to) {
  const deps = new Map(rows.map((r) => [r.id, r.depends_on ?? []]));
  const prev = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift();
    if (at === to) { const path = []; for (let n = to; n; n = prev.get(n)) path.unshift(n); return path; }
    for (const d of deps.get(at) ?? []) if (!prev.has(d)) { prev.set(d, at); queue.push(d); }
  }
  return null;
}

/** Paths a row's spec says it writes or outputs (globs kept as written). */
const declared = (r) => [...(r.spec?.effects?.writes ?? []), ...(r.spec?.outputs ?? []).map((o) => o?.ref)].filter((p) => typeof p === 'string' && /[/.]/.test(p) && !/\s/.test(p));
const globMatch = (pattern, path) => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0000/g, '.*')}$`).test(path);
const isDeclared = (r, path) => declared(r).some((p) => p === path || globMatch(p, path));

// ── Shell words of a drafted check ──

/** A check's words with quotes resolved, and whether any shell metacharacter sits outside quotes ('&&' aside). */
function shellWords(command) {
  const words = [], meta = [];
  let word = null, quote = null;
  const s = String(command);
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) { if (c === quote) quote = null; else word += c; continue; }
    if (c === "'" || c === '"') { quote = c; word ??= ''; continue; }
    if (/\s/.test(c)) { if (word !== null) words.push(word); word = null; continue; }
    if (c === '&' && s[i + 1] === '&') { if (word !== null) words.push(word); word = null; words.push('&&'); i++; continue; }
    if (/[;|<>`$(){}\\]/.test(c) || c === '&') meta.push(c);
    word = (word ?? '') + c;
  }
  if (word !== null) words.push(word);
  return { words, meta, unclosed: quote !== null };
}

/** The words of a check that may name files: every word but each grep's flags and pattern. */
function fileWords(words) {
  const out = [];
  let segment = [];
  const flush = () => {
    const grep = /^(?:grep|egrep|fgrep|rg)$/.test(segment[0] ?? '');
    let pattern = grep && !segment.includes('-e');
    for (let i = 1; i < segment.length; i++) {
      const w = segment[i];
      if (grep && w === '-e') { i++; continue; }
      if (w.startsWith('-')) continue;
      if (pattern) { pattern = false; continue; }
      out.push(...w.split('='));
    }
    segment = [];
  };
  for (const w of words) { if (w === '&&') flush(); else segment.push(w); }
  flush();
  return out;
}

/** The repository paths a check names: words with a slash or a file extension, up to any glob segment. */
function pathsIn(command) {
  const out = [];
  for (const w of fileWords(shellWords(command).words)) {
    if (/^[a-z]+:\/\//i.test(w) || !/[/]|\.[A-Za-z0-9]{1,8}$/.test(w) || /^\d/.test(w)) continue;
    const segments = [];
    for (const seg of w.split('/')) { if (/[*?[{]/.test(seg)) break; segments.push(seg); }
    while (segments.length && segments.at(-1) === '') segments.pop();
    if (segments.length) out.push(segments.join('/'));
  }
  return [...new Set(out)];
}

/** Why a drafted check can never be written, or null. */
export function checkProblem(command) {
  const cmd = String(command ?? '').trim();
  if (!cmd) return 'no check command';
  if (/\n/.test(cmd)) return 'the check is more than one line';
  if (/\$(?:[A-Za-z_{]|\d)/.test(cmd)) return 'the check uses a shell variable, which resolves differently on each machine';
  for (const w of shellWords(cmd).words) if ((w.startsWith('/') && w !== '/dev/null') || w.startsWith('~') || /(^|\/)\.\.(\/|$)/.test(w)) return `the check reads ${w}, outside the repository`;
  return null;
}

/** Whether a check is one REFRESH may run while drafting: grep and test segments joined by &&, nothing else. */
export function runnable(command) {
  const { words, meta, unclosed } = shellWords(command);
  if (unclosed || meta.length || !words.length) return false;
  const segments = [[]];
  for (const w of words) { if (w === '&&') segments.push([]); else segments.at(-1).push(w); }
  return segments.every((s) => {
    const head = s[0] === '!' ? s[1] : s[0];
    if (head === 'test' || head === '[') return s.length <= 5;
    if (head === 'grep') return s.slice(1).filter((w) => w.startsWith('-')).every((f) => /^-[qiFEwxlsc]+$|^-e$/.test(f));
    return false;
  });
}

// ── Confidence: the checks code could run ──

/**
 * A proposal's confidence from its checks ([{ check, result: 'pass'|'fail'|'unknown', detail }]): level 'failed' when
 * any failed, 'checked' when one passed and none failed, else 'unverified'; score ranks proposals (higher first), a
 * failure below every unverified one. Never a probability.
 */
export function confidenceOf(checks) {
  const passed = checks.filter((c) => c.result === 'pass').length, failed = checks.filter((c) => c.result === 'fail').length;
  const ran = passed + failed;
  const level = failed ? 'failed' : passed ? 'checked' : 'unverified';
  const label = failed ? `${failed} of ${ran} check${ran === 1 ? '' : 's'} failed`
    : passed ? `checked: ${passed} of ${passed} pass${checks.length > ran ? `, ${checks.length - ran} could not be run` : ''}`
      : 'unverified';
  return { level, label, passed, failed, score: failed ? -failed : passed, checks };
}

const WAIT = /\b(?:needs?|requires?|waits?\s+(?:on|for)|depends?\s+on|blocked\s+(?:by|on)|after|once|until|prerequisites?|first)\b/i;
const NOT_WAIT = /\b(?:not\s+(?:a\s+)?prerequisites?|not\s+blocked|related|follow-?ups?|unblocks?|blocks|before|supersed\w*|replaces|instead\s+of)\b/i;
const STATUS_AFTER = (id) => new RegExp(`${id}\\s*(?::\\s*|\\(\\s*)?(?:TODO|IN_PROGRESS|IN_REVIEW|BLOCKED|DEFERRED|DONE|WONTFIX)\\b`);

/** Does the sentence naming the prerequisite say the row waits on it? */
function waitsCheck(row, dep, sentence) {
  const ids = new Set(String(sentence).match(TASK_ID_RE) ?? []);
  if (ids.size >= 8 || STATUS_AFTER(dep).test(sentence)) return { check: 'the row\'s words say it waits', result: 'fail', detail: `${row} names ${dep} only in a list of tasks with their status, not as work it waits on` };
  const at = sentence.indexOf(dep);
  const before = sentence.slice(0, at);
  // The clause around the id: what precedes it, and the few words that follow ("T-X is related").
  const around = `${before}${sentence.slice(at, at + dep.length + 40)}`;
  if (NOT_WAIT.test(around)) return { check: 'the row\'s words say it waits', result: 'fail', detail: `the sentence calls ${dep} ${around.match(NOT_WAIT)[0].toLowerCase()}, not something ${row} waits on` };
  if (WAIT.test(before)) return { check: 'the row\'s words say it waits', result: 'pass', detail: `the sentence says ${row} ${before.match(WAIT)[0].toLowerCase()} ${dep}` };
  return { check: 'the row\'s words say it waits', result: 'unknown', detail: 'the sentence names it without saying which way the work runs' };
}

function edgeChecks(row, dep, sentence) {
  const status = dep.status;
  return [
    WORKING.includes(status)
      ? { check: 'the target is open', result: 'pass', detail: `${dep.id} is ${status}, so there is work to wait on` }
      : { check: 'the target is open', result: 'fail', detail: `${dep.id} is ${status}: ${row.id} would wait on parked work` },
    waitsCheck(row.id, dep.id, sentence),
  ];
}

function summaryChecks(row, text) {
  const record = recordText(row);
  // Ids, and path-like words with a slash (trailing punctuation off).
  const paths = (text.match(/[\w.-]+(?:\/[\w.-]+)+/g) ?? []).map((w) => w.replace(/[.-]+$/, ''));
  const named = [...new Set([...(text.match(TASK_ID_RE) ?? []), ...paths])];
  const out = [];
  if (named.length) {
    const unknown = named.filter((n) => !record.includes(n));
    out.push(unknown.length
      ? { check: 'grounded', result: 'fail', detail: `it names ${unknown.join(', ')}, which ${row.id} never mentions` }
      : { check: 'grounded', result: 'pass', detail: `every id and path it names (${named.join(', ')}) is in ${row.id}'s record` });
  } else out.push({ check: 'grounded', result: 'unknown', detail: 'it names no id or path code could look up' });
  const words = (s) => new Set(String(s).toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
  const title = words(row.title);
  if ([...words(text)].every((w) => title.has(w))) out.push({ check: 'adds to the title', result: 'fail', detail: 'it only restates the title' });
  return out;
}

function criterionChecks(row, c, { exists, runCheck }) {
  const paths = pathsIn(c.check);
  const absent = paths.filter((p) => !exists(p));
  const neither = absent.filter((p) => !isDeclared(row, p));
  const pending = absent.filter((p) => isDeclared(row, p));
  const at = `${c.covers}: `;
  let before;
  if (runCheck && runnable(c.check) && !neither.length) {
    const r = runCheck(c.check);
    before = r.status == null ? { result: 'unknown', detail: `${at}it could not be run (${r.error ?? 'no exit status'})` }
      : r.status !== 0 ? { result: 'pass', detail: `${at}it fails today (exit ${r.status}), as a check for unfinished work should` }
        : { result: 'fail', detail: `${at}it already passes today, so it cannot tell whether the work was done` };
  } else if (pending.length) before = { result: 'pass', detail: `${at}it names ${pending.join(', ')}, which ${row.id} says it writes and which does not exist yet` };
  else before = { result: 'unknown', detail: `${at}it was not run (${neither.length ? 'a path it names is missing' : runCheck ? 'only grep and test checks are run while drafting' : 'no check runner'})` };
  const after = neither.length
    ? { result: 'fail', detail: `${at}it names ${neither.join(', ')}, which neither exists nor is a file ${row.id}'s spec says it writes` }
    : paths.length ? { result: 'pass', detail: `${at}every path it names exists or is one ${row.id}'s spec says it writes` }
      : { result: 'unknown', detail: `${at}it names no path to look for` };
  return [{ check: 'fails before the work', ...before }, { check: 'can pass after the work', ...after }];
}

// ── What the step asks about ──

/**
 * The rows the step asks the model about, from the ledger (open rows in list --json shape) and REFRESH's piles.
 * closing is the ids picked to close, beyond the closable pile. Returns { asks: [{ id, wants: { summary, criteria,
 * pairs: [{ id, sentence }] } }], dropped: [{ key, row, kind, why }], over } with over the rows past MAX_ROWS.
 */
export function asks(ledger, p, { closing = [], cap = MAX_ROWS } = {}) {
  const rows = ledger?.rows ?? [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const shut = new Set([...(p?.closable ?? []).map((r) => r.id), ...closing]);
  const held = new Set((p?.kept ?? []).map((r) => r.id));
  const out = [], dropped = [];
  for (const r of [...rows].sort((a, b) => a.id.localeCompare(b.id))) {
    if (held.has(r.id)) continue;
    const text = [r.summary, r.blocked_reason].filter(Boolean).join('\n');
    const named = [...new Set(text.match(TASK_ID_RE) ?? [])].filter((id) => id !== r.id && byId.has(id) && !(r.depends_on ?? []).includes(id));
    const wants = {
      summary: !hasSummary(r),
      criteria: r.status !== 'IN_REVIEW' && !(r.acceptance_criteria ?? []).length && Object.hasOwn(TEMPLATES, r.kind ?? ''),
      pairs: named.map((id) => ({ id, sentence: sentenceWith(text, id) })).filter((x) => x.sentence),
    };
    if (!wants.summary && !wants.criteria && !wants.pairs.length) continue;
    if (shut.has(r.id)) {
      for (const kind of [wants.summary && 'summary', wants.criteria && 'criteria'].filter(Boolean)) dropped.push({ key: `${r.id}#${kind}`, row: r.id, kind, why: WHY.closing(r.id) });
      for (const x of wants.pairs) dropped.push({ key: `${r.id}#edge:${x.id}`, row: r.id, kind: 'edge', why: WHY.closing(r.id) });
      continue;
    }
    out.push({ id: r.id, wants });
  }
  return { asks: out.slice(0, cap), dropped, over: out.slice(cap).map((a) => a.id) };
}

/** The one request the model answers: the rows, what is wanted of each, and the rules it is held to. */
export function request(ledger, list) {
  const byId = new Map((ledger?.rows ?? []).map((r) => [r.id, r]));
  return {
    instructions: [
      'You draft backlog fills for an operator to accept or reject. Answer with proposals only for the rows and kinds listed under wants; abstain (give no proposal) when the record gives no basis.',
      'summary: one to three plain sentences on what is wrong or wanted and why, using only what the record says. quote: copy one sentence of the record verbatim that it rests on.',
      'criteria: one criterion for each tag in required_tags (covers: the tag), each with a one-line shell check that passes only once the work is done and runs from the repository root: grep, test, node --test or the project\'s test command, naming repository paths, no shell variables. Use the paths in declared_writes where the work creates them. quote: one sentence of the record verbatim.',
      'edge: for each pair, propose { kind: "edge", depends_on: <pair id> } only when the sentence says this row cannot be done until that task is; never when it is merely related, a follow-up, or the other task waits on this one.',
      'Do not give a confidence or probability.',
    ].join('\n'),
    rows: list.map(({ id, wants }) => {
      const r = byId.get(id);
      return {
        id, title: r.title, status: r.status, kind: r.kind ?? null, summary: r.summary ?? '', blocked_reason: r.blocked_reason ?? null,
        acceptance_criteria: (r.acceptance_criteria ?? []).map((a) => ({ id: a?.id, text: a?.text, check: a?.check?.command ?? null })),
        declared_writes: declared(r),
        wants: [wants.summary && 'summary', wants.criteria && 'criteria', wants.pairs.length && 'edge'].filter(Boolean),
        ...(wants.criteria ? { required_tags: TEMPLATES[r.kind].required.map(({ tag, text, check_hint }) => ({ tag, text, check_hint })) } : {}),
        ...(wants.pairs.length ? { pairs: wants.pairs.map((x) => ({ id: x.id, title: byId.get(x.id).title, status: byId.get(x.id).status, sentence: x.sentence })) } : {}),
      };
    }),
  };
}

/** The JSON schema of the model's answer. */
export const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['proposals'],
  properties: {
    proposals: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['row', 'kind'],
        properties: {
          row: { type: 'string' }, kind: { enum: ['summary', 'criteria', 'edge'] },
          text: { type: 'string' }, quote: { type: 'string' }, depends_on: { type: 'string' },
          criteria: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['covers', 'text', 'check'], properties: { covers: { type: 'string' }, text: { type: 'string' }, check: { type: 'string' } } } },
        },
      },
    },
  },
};

// ── Judging what came back ──

/**
 * One drafted proposal judged against the ledger: { offered } with its confidence, or { dropped } with why.
 * ctx: { byId, wanted (Map id -> wants), shut (closing ids), parents, rows, exists, runCheck }.
 */
export function judge(d, ctx) {
  const id = String(d?.row ?? ''), kind = d?.kind;
  const key = `${id}#${kind === 'edge' ? `edge:${d?.depends_on}` : kind}`;
  const drop = (why) => ({ dropped: { key, row: id, kind, why } });
  const r = ctx.byId.get(id);
  if (!r) return drop(`${id || '(no row)'} is not an open row`);
  if (ctx.shut.has(id)) return drop(WHY.closing(id));
  const wants = ctx.wanted.get(id);
  if (kind === 'summary') {
    if (!wants?.summary) return drop(hasSummary(r) ? `${id} already has a summary` : WHY.notAsked(id, kind));
    const text = squash(d.text);
    if (text.length < 20) return drop('no summary text');
    if (!quoteIn(d.quote, recordText(r))) return drop(WHY.quote(id));
    const checks = summaryChecks(r, text);
    return { offered: { key, row: id, kind, text, quote: squash(d.quote), confidence: confidenceOf(checks) } };
  }
  if (kind === 'criteria') {
    if (r.status === 'IN_REVIEW') return drop(WHY.finished(id));
    if (!wants?.criteria) return drop((r.acceptance_criteria ?? []).length ? `${id} already has criteria` : r.kind ? WHY.notAsked(id, kind) : `${id} has no kind: \`backlog_cli.mjs kind ${id} <kind>\` adds its template's criteria`);
    const tags = TEMPLATES[r.kind].required.map((t) => t.tag);
    const items = (Array.isArray(d.criteria) ? d.criteria : []).map((c) => ({ covers: squash(c?.covers), text: squash(c?.text), check: String(c?.check ?? '').trim() }));
    for (const c of items) {
      if (!tags.includes(c.covers)) return drop(`${c.covers || 'a criterion'} is not a tag of kind ${r.kind} (${tags.join(', ')})`);
      if (!c.text) return drop(`${c.covers}: no criterion text`);
      const problem = checkProblem(c.check);
      if (problem) return drop(`${c.covers}: ${problem}`);
    }
    const missing = tags.filter((t) => !items.some((c) => c.covers === t));
    if (missing.length) return drop(`it leaves ${missing.join(', ')} uncovered: the backlog lint refuses criteria that do not cover every required tag of kind ${r.kind}`);
    if (!quoteIn(d.quote, recordText(r))) return drop(WHY.quote(id));
    const criteria = tags.map((t) => items.find((c) => c.covers === t));
    const checks = criteria.flatMap((c) => criterionChecks(r, c, ctx));
    return { offered: { key, row: id, kind, kindName: r.kind, criteria, quote: squash(d.quote), confidence: confidenceOf(checks) } };
  }
  if (kind === 'edge') {
    const depId = String(d.depends_on ?? '');
    if (!wants) return drop(WHY.notAsked(id, kind));
    const pair = wants.pairs.find((x) => x.id === depId);
    if (!pair) return drop(ctx.byId.has(depId) ? `${id}'s own words do not name ${depId} as a task it does not yet depend on` : `${depId || '(no id)'} is not an open row`);
    const path = waitPath(ctx.rows, depId, id);
    if (path) return drop(WHY.cycle(id, depId, path));
    if (ctx.parents.get(id)?.has(depId)) return drop(WHY.member(id, depId));
    const checks = edgeChecks(r, ctx.byId.get(depId), pair.sentence);
    return { offered: { key, row: id, kind, depends_on: depId, quote: pair.sentence, confidence: confidenceOf(checks) } };
  }
  return drop(`${kind ?? '(no kind)'} is not a proposal this step makes`);
}

const KIND_ORDER = ['edge', 'criteria', 'summary'];
/** Best evidence first; then edges (the costliest to get wrong) before criteria and summaries; then by row. */
export const rank = (list) => [...list].sort((a, b) => b.confidence.score - a.confidence.score
  || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.key.localeCompare(b.key));

/**
 * The step: ask, draft through the model boundary, judge. ledger: { rows } in list --json shape; p: REFRESH's piles;
 * draft(request) resolves the model's answer ({ proposals: [...] }); exists(path) answers for a repository path;
 * runCheck(command) runs a runnable() check read-only ({ status, error }). Never throws: a failed call answers
 * { ran: false, error } with the drops code made before asking, and REFRESH carries on with its piles.
 * Returns { ran, error, asked: [ids], over: [ids], proposals (ranked), dropped }.
 */
export async function propose({ ledger, piles: p, closing = [], draft, exists = () => false, runCheck = null, cap = MAX_ROWS }) {
  const { asks: list, dropped, over } = asks(ledger, p, { closing, cap });
  const base = { asked: list.map((a) => a.id), over, proposals: [], dropped };
  if (!list.length) return { ran: false, error: null, ...base };
  let answer;
  try {
    answer = await draft(request(ledger, list));
  } catch (e) {
    return { ran: false, error: `model call failed: ${clip(squash(e?.message ?? e), 200)}`, ...base };
  }
  if (!Array.isArray(answer?.proposals)) return { ran: false, error: 'the model gave no proposals list', ...base };
  const rows = ledger.rows ?? [];
  const ctx = {
    byId: new Map(rows.map((r) => [r.id, r])), rows, parents: parentsOf(rows), exists, runCheck,
    wanted: new Map(list.map((a) => [a.id, a.wants])),
    shut: new Set([...(p?.closable ?? []).map((r) => r.id), ...closing]),
  };
  const offered = [], seen = new Set(dropped.map((d) => d.key));
  for (const d of answer.proposals) {
    const j = judge(d, ctx);
    const key = (j.offered ?? j.dropped).key;
    if (seen.has(key)) continue;
    seen.add(key);
    if (j.offered) offered.push(j.offered); else dropped.push(j.dropped);
  }
  return { ran: true, error: null, ...base, proposals: rank(offered) };
}

// ── The picker ──

const firstSentence = (s) => { const t = squash(s); return t ? clip(t.split(/(?<=[.!?])\s/)[0], 200) : ''; };
const about = (r) => `The task: "${r?.title ?? ''}". ${hasSummary(r ?? {}) ? firstSentence(r.summary) : 'It has no summary yet.'}`;

/** One proposal as the card the operator judges cold. */
function proposalCard(pr, byId, { branch }) {
  const r = byId.get(pr.row);
  const accept = `Accept: written to ${pr.row}'s task file on ${branch} and landed in the close-out pull request with the rest.`;
  const evidence = [`Evidence: ${pr.confidence.label}`, ...pr.confidence.checks.map((c) => `  ${c.result === 'pass' ? '✓' : c.result === 'fail' ? '✗' : '·'} ${c.check}: ${c.detail}`)];
  let head, change, reject;
  if (pr.kind === 'edge') {
    const dep = byId.get(pr.depends_on);
    head = `${pr.row} · proposed dependency (needs your judgement)`;
    change = `The change: ${pr.row} would wait on ${pr.depends_on} "${dep?.title ?? ''}" (${dep?.status ?? 'unknown'}): ${pr.depends_on} is added to ${pr.row}'s depends_on, so ${pr.row} is not dispatched until ${pr.depends_on} is DONE.`;
    reject = `Reject: ${pr.row}'s depends_on stays ${(r?.depends_on ?? []).length ? r.depends_on.join(', ') : 'empty'}; nothing is written.`;
  } else if (pr.kind === 'summary') {
    head = `${pr.row} · proposed summary (needs your judgement)`;
    change = `The change: writes this summary as ${pr.row}'s body: "${pr.text}"`;
    reject = `Reject: ${pr.row} keeps no summary, so REFRESH cannot judge it (unjudged: no summary body); nothing is written.`;
  } else {
    head = `${pr.row} · proposed criteria (needs your judgement)`;
    change = [`The change: adds ${pr.criteria.length} criteria to ${pr.row} (kind ${pr.kindName}), each with a check its work must pass before it can close:`,
      ...pr.criteria.map((c, i) => `  AC${i + 1} (${c.covers}): ${c.text}\n      check: ${c.check}`)].join('\n');
    reject = `Reject: ${pr.row} keeps no criteria; nothing is written.`;
  }
  return [head, about(r), change, `Why: ${pr.row}'s own words: "${pr.quote}"`, ...evidence, accept, reject].join('\n');
}

/**
 * REFRESH's picker items: the mechanical group (closable rows: close; unblockable rows: unblock), accepted together
 * with one keypress, then the proposals, each judged alone. Each is { key, group: 'mechanical'|'judgement', action,
 * line (the picker's one line), card (the text that judges it cold) }.
 */
export function pickerItems(ledger, p, result = null, { branch = 'chore/refresh-<date>' } = {}) {
  const byId = new Map((ledger?.rows ?? []).map((r) => [r.id, r]));
  const mechanical = [
    ...(p?.closable ?? []).map((x) => ({
      key: x.id, group: 'mechanical', action: 'close', line: `close    ${x.id}  ${x.title}`,
      card: [`${x.id} · close a finished task (mechanical)`, about(byId.get(x.id) ?? x),
        `The change: marks it DONE. It is IN_REVIEW with every criterion done; REFRESH re-runs its checks on ${branch} first and drops it if one fails.`,
        `Accept: closed in the close-out pull request. Reject: it stays IN_REVIEW and is offered again next REFRESH.`].join('\n'),
    })),
    ...(p?.unblockable ?? []).map((x) => {
      const deps = byId.get(x.id)?.depends_on ?? [];
      return {
        key: x.id, group: 'mechanical', action: 'unblock', line: `unblock  ${x.id}  ${x.title}`,
        card: [`${x.id} · unblock a task whose prerequisites are done (mechanical)`, about(byId.get(x.id) ?? x),
          `The change: status BLOCKED → TODO. Every task it depends on${deps.length ? ` (${deps.join(', ')})` : ''} is DONE.`,
          `Accept: it becomes dispatchable once the close-out pull request lands. Reject: it stays BLOCKED and is offered again next REFRESH.`].join('\n'),
      };
    }),
  ];
  const judgement = (result?.proposals ?? []).map((pr) => ({
    key: pr.key, group: 'judgement', action: 'propose', proposal: pr,
    line: `${pr.kind.padEnd(8)} ${pr.row}  ${pr.kind === 'edge' ? `waits on ${pr.depends_on}` : pr.kind === 'summary' ? clip(pr.text, 60) : `${pr.criteria.length} criteria`}  [${pr.confidence.label}]`,
    card: proposalCard(pr, byId, { branch }),
  }));
  return [...mechanical, ...judgement];
}

// ── Apply ──

/**
 * The apply-side rule: a proposal on a row also picked to close is refused with its reason, whether or not the close
 * then applies. Returns { keep, refused: [{ id, why }] }.
 */
export function refuseClosing(proposals, closing) {
  const shut = new Set(closing);
  const keep = [], refused = [];
  for (const pr of proposals) (shut.has(pr.row) ? refused.push({ id: pr.key, why: `refused: ${WHY.closing(pr.row)}` }) : keep.push(pr));
  return { keep, refused };
}

/** Re-judge an accepted proposal against the apply-time ledger's rows: null when it still holds, else why not. */
export function stillHolds(pr, rows) {
  const r = rows.find((x) => x.id === pr.row);
  if (!r) return `${pr.row} is no longer an open row`;
  if (pr.kind === 'summary') return hasSummary(r) ? `${pr.row} has a summary now` : null;
  if (pr.kind === 'criteria') return r.status === 'IN_REVIEW' ? WHY.finished(pr.row) : (r.acceptance_criteria ?? []).length ? `${pr.row} has criteria now` : null;
  const dep = rows.find((x) => x.id === pr.depends_on);
  if (!dep) return `${pr.depends_on} is no longer an open row`;
  if ((r.depends_on ?? []).includes(pr.depends_on)) return `${pr.row} already depends on ${pr.depends_on}`;
  const path = waitPath(rows, pr.depends_on, pr.row);
  if (path) return WHY.cycle(pr.row, pr.depends_on, path);
  return parentsOf(rows).get(pr.row)?.has(pr.depends_on) ? WHY.member(pr.row, pr.depends_on) : null;
}

const FRONT = /^---\n([\s\S]*?)\n---(?:\n|$)/;
const yamlString = (s) => JSON.stringify(String(s));

/**
 * A task file's text with one accepted proposal written in, edited by line so the rest keeps its layout, and proved
 * before it is returned: the same task with only that field changed. Throws when the layout cannot be edited safely.
 */
export function writeProposal(text, pr) {
  const m = FRONT.exec(String(text)); // safety-allow: regular-expression match, no child process
  const before = parseTask(text);
  const cannot = () => new Error(`${pr.row}: its task file has a layout the proposal step cannot edit safely; make the change by hand`);
  if (!m || !before.fm) throw cannot();
  const lines = m[1].split('\n');
  const rest = String(text).slice(m[0].length);
  // The separator after the closing ---, kept as it was; a written summary gets the usual blank line.
  let front = lines, body = `${m[0].endsWith('\n') ? '\n' : ''}${rest}`, want = { ...before.fm }, wantBody = before.body;
  if (pr.kind === 'summary') {
    // Only an empty body or the bare placeholder paragraph is replaced: notes below it are never lost.
    if ((before.fm.summary != null && String(before.fm.summary).trim()) || (before.body && !(PLACEHOLDER.test(before.body) && !/\n\s*\n/.test(before.body)))) throw cannot();
    body = `\n\n${pr.text}\n`;
    wantBody = pr.text;
  } else if (pr.kind === 'edge') {
    const old = Array.isArray(before.fm.depends_on) ? before.fm.depends_on.map(String) : [];
    want.depends_on = [...old, pr.depends_on];
    const at = lines.findIndex((l) => /^depends_on:/.test(l));
    if (at < 0) front = [...lines, `depends_on: [${pr.depends_on}]`];
    else if (/^depends_on:\s*\[.*\]\s*$/.test(lines[at])) front = lines.map((l, i) => (i !== at ? l : l.replace(/\s*\]\s*$/, old.length ? `, ${pr.depends_on}]` : `${pr.depends_on}]`)));
    else if (/^depends_on:\s*(?:null)?\s*$/.test(lines[at])) {
      let end = at + 1;
      while (end < lines.length && /^\s+- /.test(lines[end])) end++;
      const indent = end > at + 1 ? /^(\s+)- /.exec(lines[end - 1])[1] : '  '; // safety-allow: regular-expression match, no child process
      front = [...lines.slice(0, end), `${indent}- ${pr.depends_on}`, ...lines.slice(end)];
      if (end === at + 1) front[at] = 'depends_on:';
    } else throw cannot();
  } else if (pr.kind === 'criteria') {
    if ((before.fm.acceptance_criteria ?? []).length) throw cannot();
    const items = pr.criteria.map((c, i) => ({ id: `AC${i + 1}`, covers: c.covers, text: c.text, check: { command: c.check, expected_exit: 0, timeout_s: 300 } }));
    want.acceptance_criteria = items;
    const block = items.flatMap((c) => [`  - id: ${c.id}`, `    covers: ${c.covers}`, `    text: ${yamlString(c.text)}`, '    check:', `      command: ${yamlString(c.check.command)}`, '      expected_exit: 0', '      timeout_s: 300']);
    const at = lines.findIndex((l) => /^acceptance_criteria:/.test(l));
    if (at < 0) front = [...lines, 'acceptance_criteria:', ...block];
    else if (/^acceptance_criteria:\s*(?:\[\s*\]|null)?\s*$/.test(lines[at]) && !/^\s+- /.test(lines[at + 1] ?? '')) front = [...lines.slice(0, at), 'acceptance_criteria:', ...block, ...lines.slice(at + 1)];
    else throw cannot();
  } else throw cannot();
  const out = `---\n${front.join('\n')}\n---${body}`;
  const after = parseTask(out);
  if (!after.fm || !isDeepStrictEqual(after.fm, want) || after.body !== wantBody) throw cannot();
  return out;
}

// ── The model and check boundaries REFRESH uses ──

const CLAUDE_ISOLATION = ['--setting-sources', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--no-session-persistence', '--no-chrome', '--tools', ''];
const drafterProviderEnv = (env = process.env) => Object.fromEntries(Object.entries(env).filter(([k]) => !/^(CHAIN_|ORBIT_|CLAUDE_CODE_|CLAUDECODE)/.test(k)));
function executeIsolated(binary, args, { input = '', env = process.env, cwd, timeout = 10 * 60 * 1000 } = {}) {
  return new Promise((yes, no) => {
    const child = spawn(binary, args, { env, cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', timedOut = false, overflow = false;
    const timer = setTimeout(() => { timedOut = true; try { child.kill('SIGKILL'); } catch { /* exited */ } }, timeout);
    child.on('error', (e) => { clearTimeout(timer); no(e); });
    child.stdout.on('data', (x) => { stdout += x; if (stdout.length > 16 * 1024 * 1024) { overflow = true; try { child.kill('SIGKILL'); } catch { /* exited */ } } });
    child.stderr.on('data', (x) => { stderr = (stderr + x).slice(-8192); });
    child.stdin.on('error', () => {}); child.stdin.end(input);
    child.on('close', (code) => { clearTimeout(timer); yes({ stdout, stderr: timedOut ? 'provider timeout' : overflow ? 'provider output too large' : stderr, code: timedOut || overflow ? 1 : code }); });
  });
}

/**
 * The model boundary: one isolated Claude turn (no tools, no servers, no session kept, an empty working folder) that
 * answers SCHEMA. Throws with the reason when the turn fails or gives no structured answer.
 */
export function claudeDrafter({ dir, model = 'sonnet', claude = 'claude', timeoutMs = 10 * 60 * 1000 } = {}) {
  return async (req) => {
    const { prepareUnattended } = await import('../lib/router/unattended.mjs');
    const cwd = mkdtempSync(join(tmpdir(), 'orbit-refresh-propose-'));
    try {
      const routed = prepareUnattended({ dir, role: 'review', fixed: { harness: 'claude', model, effort: null },
        args: ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(SCHEMA), '--model', model, ...CLAUDE_ISOLATION],
        env: drafterProviderEnv(), summary: 'Draft advisory backlog fills for REFRESH', scope: ['provided-source'] });
      // The prompt goes on stdin: CLAUDE_ISOLATION ends with a variadic --tools that would swallow an argument.
      const r = await executeIsolated(claude, routed.args, { input: JSON.stringify(req), env: routed.env, cwd, timeout: timeoutMs });
      routed.finish({ outcome: r.code === 0 ? 'exited-successfully' : 'failed' });
      let body = null;
      try { body = JSON.parse(r.stdout); } catch { /* no answer */ }
      if (r.code !== 0 || body?.is_error) throw new Error(squash(body?.result ?? r.stderr) || `claude exited ${r.code}`);
      if (!body?.structured_output) throw new Error('claude gave no structured answer');
      return body.structured_output;
    } finally { rmSync(cwd, { recursive: true, force: true }); }
  };
}

/** The check boundary: run a runnable() check in a checkout, read-only, bounded to ten seconds. */
export const readOnlyRunner = (cwd) => (command) => {
  if (!runnable(command)) return { status: null, error: 'not a grep or test check' };
  const r = spawnSync('sh', ['-c', command], { cwd, stdio: 'ignore', timeout: 10000 }); // safety-allow: a grep/test check only (runnable), during an explicit REFRESH --propose
  return { status: r.status, error: r.error?.message ?? (r.signal ? `stopped by ${r.signal}` : null) };
};

/** Whether a repository path exists in a checkout. */
export const pathIn = (root) => (path) => existsSync(join(root, path));
