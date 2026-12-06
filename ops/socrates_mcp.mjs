#!/usr/bin/env node
// socrates_mcp.mjs: the seedling's authenticated review (NF-MV64MQQ8N2H1), an MCP server with one tool, `review`.
// A seedling's shell children and Read tool cannot read the reviewer's login files (brainstorm.mjs CREDENTIAL_FILES),
// so socrates.mjs run from its shell fails to authenticate. Claude and Codex start their MCP servers themselves, on
// the host side and outside the shell sandbox, as they do the read-only Supabase server that reads its own token. So
// this server, started with the session's note and reviewer (Carbon first with the other provider as fallback unless
// socrates.carbonFirst is false; brainstorm.mjs launch), runs that critique turn where the login works and hands back
// only the critique. Einstein (einstein.mjs) starts the same server bound to its run's SHORTLIST.md, with
// einstein.socratesProfile as --profile when one is configured.
//
//   node socrates_mcp.mjs --note <idea note> --ideas <ideas folder> --reviewer codex|claude|antigravity [--fallback codex|claude] --context <main checkout> [--profile <name>]
//   node socrates_mcp.mjs --note <idea note> --ideas <ideas folder> --panel [--reviewers codex,claude,antigravity] [--require-all] [--allow-degraded <reason>] [--again <reason>] --context <main checkout> [--profile <name>]
//
// The tool takes file, which must be the session's note: no other file, path, command, reviewer or output (with
// --panel, an optional `again` reason is accepted for repeat passes after a material rewrite). The note must be
// Markdown inside the ideas folder, so the critique(s) and panel record go beside it there (never under the
// repository's .orbit/reviews). Each call is one critique turn (or one parallel blinded panel pass with --panel) by
// socrates.mjs with its read-only reviewer arguments, one at a time, and --deny-credentials: the reviewer's own read
// tools are denied the login files too, so a note that asks the reviewer to quote one gets nothing back. A failed turn
// writes no critique and returns the reason. The note may be written after the server starts (Einstein's shortlist is):
// until it exists, a call is refused and says so. The profile, mode and reviewer set are fixed at launch; the tool's
// caller never chooses one.
// stdout is JSON-RPC only.
import { isMain } from '../lib/is-main.mjs';
import { parsePanelRecord } from '../lib/socrates-incorporation.mjs';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const VERSION = '2025-06-18', VERSIONS = ['2024-11-05', VERSION, '2025-11-25'], FRAME_LIMIT = 65536;
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const result = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

export const TOOL = {
  name: 'review',
  description: 'Socrates: one critique turn on this session\'s idea note by the other model, run on the host side with its own login. ' +
    'Writes the critique beside the note in the ideas folder and returns it. Takes only file, the note\'s path.',
  inputSchema: { type: 'object', properties: { file: { type: 'string', minLength: 1, maxLength: 4096, description: 'This session\'s idea note, exactly as the brief names it.' } }, required: ['file'], additionalProperties: false },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
};

export const PANEL_TOOL = {
  name: 'review',
  description: 'Socrates frontier panel: one parallel blinded multi-model panel review on this session\'s idea note, run on the host side with its own logins and --deny-credentials. ' +
    'Writes the panel record and critiques beside the note in the ideas folder and returns them. Takes file (the note\'s path) and optional again (material rewrite reason for a repeat pass).',
  inputSchema: {
    type: 'object',
    properties: {
      file: { type: 'string', minLength: 1, maxLength: 4096, description: 'This session\'s idea note, exactly as the brief names it.' },
      again: { type: 'string', minLength: 1, maxLength: 500, description: 'Optional material rewrite reason for a repeat panel pass.' },
    },
    required: ['file'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
};

const real = (p) => { try { return realpathSync(p); } catch { return null; } };
// A Socrates profile name, as config.mjs validates einstein.socratesProfile: never a path.
const PROFILE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const REVIEWERS = ['codex', 'claude', 'antigravity'];
const FALLBACK_REVIEWERS = ['codex', 'claude'];
const BOOL_FLAGS = new Set(['--panel', '--require-all']);
const VALUE_FLAGS = new Set(['--note', '--ideas', '--reviewer', '--fallback', '--context', '--profile', '--reviewers', '--allow-degraded', '--again']);
const USAGE = 'usage: socrates_mcp.mjs --note <idea note> --ideas <ideas folder> (--reviewer codex|claude|antigravity [--fallback codex|claude] | --panel [--reviewers codex,claude,antigravity] [--require-all] [--allow-degraded <reason>] [--again <reason>]) --context <main checkout> [--profile <name>]';

/** The server's launch options from its argv, or { error } with the usage line. */
export function serverOptions(argv) {
  const seen = new Set();
  const vals = new Map();
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (BOOL_FLAGS.has(flag)) {
      if (seen.has(flag)) return { error: USAGE };
      seen.add(flag);
      continue;
    }
    if (VALUE_FLAGS.has(flag)) {
      const next = argv[i + 1];
      if (seen.has(flag) || !next || next.startsWith('--')) return { error: USAGE };
      seen.add(flag);
      vals.set(flag, next);
      i++;
      continue;
    }
    return { error: USAGE };
  }
  const hasPanel = seen.has('--panel');
  const hasFallback = seen.has('--fallback');
  const hasProfile = seen.has('--profile');
  const profile = hasProfile ? vals.get('--profile') : null;
  if (hasProfile && !PROFILE_NAME.test(profile ?? '')) return { error: USAGE };
  const note = vals.get('--note'), ideas = vals.get('--ideas'), context = vals.get('--context');
  if (!note || !ideas || !context) return { error: USAGE };

  if (hasPanel) {
    if (seen.has('--reviewer') || hasFallback) return { error: USAGE };
    let reviewers;
    if (seen.has('--reviewers')) {
      reviewers = vals.get('--reviewers').split(',').map((s) => s.trim()).filter(Boolean);
      if (!reviewers.length || new Set(reviewers).size !== reviewers.length || reviewers.some((r) => !REVIEWERS.includes(r))) return { error: USAGE };
    }
    const allowDegraded = seen.has('--allow-degraded') ? vals.get('--allow-degraded').trim() : undefined;
    if (seen.has('--allow-degraded') && !allowDegraded) return { error: USAGE };
    const again = seen.has('--again') ? vals.get('--again').trim() : undefined;
    if (seen.has('--again') && !again) return { error: USAGE };
    return {
      note,
      ideas,
      panel: true,
      context,
      profile,
      ...(reviewers ? { reviewers } : {}),
      ...(seen.has('--require-all') ? { requireAll: true } : {}),
      ...(allowDegraded ? { allowDegraded } : {}),
      ...(again ? { again } : {}),
    };
  }

  if (seen.has('--reviewers') || seen.has('--require-all') || seen.has('--allow-degraded') || seen.has('--again')) return { error: USAGE };
  const reviewer = vals.get('--reviewer');
  const fallback = hasFallback ? vals.get('--fallback') : undefined;
  const options = { note, ideas, reviewer, context, profile };
  if (!REVIEWERS.includes(reviewer) || (hasFallback && (reviewer !== 'antigravity' || !FALLBACK_REVIEWERS.includes(fallback)))) return { error: USAGE };
  return hasFallback ? { ...options, fallback } : options;
}

/** Extract a concise single-line failure reason from a socrates.mjs turn result ({ code, out, err }). */
export function failureReason(r) {
  const raw = String(r?.err ?? '').trim();
  if (!raw) return r?.code === 0 ? 'socrates.mjs wrote no critique' : `socrates.mjs exited ${r?.code ?? 'unknown'}`;
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // socrates.mjs prints progress lines ("asking Antigravity...", "socrates: passed over ...") before the final error.
  const relevant = lines.filter((l) => !/^asking (?:Antigravity|Codex|Claude)\b/.test(l) && !/^socrates: passed over /.test(l));
  const chosen = (relevant.length ? relevant : lines).join(' ').replace(/^socrates:\s*/, '').trim();
  return chosen.slice(-1500) || `socrates.mjs exited ${r?.code ?? 'unknown'}`;
}

/** Insert `**Carbon did not run:** <reason>` as the first line after the critique's `# ...` title. */
export function withCarbonNotice(markdown, reason) {
  const clean = String(reason ?? '').replace(/[\r\n]+/g, ' ').trim();
  const notice = `**Carbon did not run:** ${clean}`;
  const nl = markdown.indexOf('\n');
  if (markdown.startsWith('# ') && nl !== -1) return `${markdown.slice(0, nl)}\n${notice}${markdown.slice(nl)}`;
  return `${notice}\n\n${markdown}`;
}

/** Atomic rewrite replacing a critique file without following a planted symlink. */
export function writeCritiqueAtomic(out, text) {
  const tmp = `${out}.${process.pid}.${randomBytes(4).toString('hex')}.tmp.md`;
  try {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(tmp, text, { flag: 'wx' });
    renameSync(tmp, out);
  } finally { rmSync(tmp, { force: true }); }
}

/** The note this server may review: its real path when it is a Markdown file inside the ideas folder, else null. */
export function designatedNote({ note, ideas }) {
  const n = note && real(note), root = ideas && real(ideas);
  if (!n || !root || !n.startsWith(root + sep) || !n.endsWith('.md') || !String(note).endsWith('.md') || !statSync(n).isFile()) return null;
  return n;
}

/** A request's verdict: { ok, file } for { file: <the session's note> } (plus optional `again` in panel mode), else { ok: false, why }. */
export function checkRequest(args, { note, ideas, panel = false }) {
  const keys = object(args) ? Object.keys(args) : null;
  const allowedKeys = panel ? ['file', 'again'] : ['file'];
  const badKeys = !keys || !keys.includes('file') || keys.some((k) => !allowedKeys.includes(k));
  if (badKeys || typeof args.file !== 'string' || !args.file) {
    return {
      ok: false,
      why: panel
        ? `The panel review takes only file (and optional again) for this session's idea note: no command, reviewer, profile, output or other argument (got ${keys ? keys.join(', ') || 'nothing' : 'no arguments object'}).`
        : `The review takes only file, this session's idea note: no command, reviewer, output or other argument (got ${keys ? keys.join(', ') || 'nothing' : 'no arguments object'}).`,
    };
  }
  let again = null;
  if (panel && Object.hasOwn(args, 'again')) {
    if (typeof args.again !== 'string' || !args.again.trim() || args.again.length > 500 || /[\r\n\0]/.test(args.again)) {
      return { ok: false, why: 'again must be a non-empty single-line rewrite reason (at most 500 characters).' };
    }
    again = args.again.trim();
  }
  const own = designatedNote({ note, ideas });
  if (!own && note && String(note).endsWith('.md') && !existsSync(note)) return { ok: false, why: `${note} has not been written yet: write it, then call review again.` };
  if (!own) return { ok: false, why: `${note} is not a Markdown note in the ideas folder (${ideas}), so this server reviews nothing.` };
  if (real(resolve(ideas, args.file)) !== own) return { ok: false, why: `This tool reviews only this session's idea note, ${note}; ${args.file} is not it.` };
  return again ? { ok: true, file: own, again } : { ok: true, file: own };
}

/** socrates.mjs's argv for one turn: the profile only when one was given, so Socrates' default applies otherwise. */
export function turnArgs({ file, reviewer, context, profile = null }) {
  return [join(HERE, 'socrates.mjs'), '--reviewer', reviewer, '--file', file, '--context', context, ...(profile ? ['--profile', profile] : []), '--deny-credentials'];
}

/** socrates.mjs panel argv for one host-side blinded frontier panel pass, always passing --deny-credentials. */
export function panelArgs({ file, context, profile = null, reviewers = null, requireAll = false, allowDegraded = null, again = null }) {
  const revList = Array.isArray(reviewers) ? reviewers.join(',') : reviewers;
  return [
    join(HERE, 'socrates.mjs'),
    'panel',
    '--file', file,
    '--context', context,
    ...(revList ? ['--reviewers', revList] : []),
    ...(profile ? ['--profile', profile] : []),
    ...(requireAll ? ['--require-all'] : []),
    ...(allowDegraded ? ['--allow-degraded', allowDegraded] : []),
    ...(again ? ['--again', again] : []),
    '--deny-credentials',
  ];
}

/** One socrates.mjs turn on file by reviewer, with this process's own environment (the host's, its login readable). */
export function socratesTurn({ file, reviewer, context, ideas, profile = null, env = process.env }) {
  return new Promise((done) => {
    const child = spawn(process.execPath, turnArgs({ file, reviewer, context, profile }),
      { cwd: context, env: { ...env, ORBIT_IDEAS: ideas }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => done({ code: 127, out, err: e.message }));
    child.on('close', (code) => done({ code, out, err }));
  });
}

/** One socrates.mjs panel pass on file, run on the host side with --deny-credentials so seedlings never see credentials. */
export function socratesPanelTurn({ file, context, ideas, profile = null, reviewers = null, requireAll = false, allowDegraded = null, again = null, env = process.env }) {
  return new Promise((done) => {
    const child = spawn(process.execPath, panelArgs({ file, context, profile, reviewers, requireAll, allowDegraded, again }),
      { cwd: context, env: { ...env, ORBIT_IDEAS: ideas }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => done({ code: 127, out, err: e.message }));
    child.on('close', (code) => done({ code, out, err }));
  });
}

export function createHandler({
  note,
  ideas,
  reviewer = null,
  panel = false,
  reviewers = null,
  requireAll = false,
  allowDegraded = null,
  again = null,
  context,
  profile = null,
  fallback = null,
  turn = socratesTurn,
  panelTurn = socratesPanelTurn,
}) {
  let initialized = false, busy = false;
  const activeTool = panel ? PANEL_TOOL : TOOL;
  const review = async (args) => {
    const verdict = checkRequest(args, { note, ideas, panel });
    if (!verdict.ok) return result(verdict.why, true);
    if (busy) return result('A review of this note is already running; wait for it.', true);
    busy = true;
    try {
      if (panel) {
        const r = await panelTurn({
          file: verdict.file,
          context,
          ideas,
          profile,
          reviewers,
          requireAll,
          allowDegraded,
          again: verdict.again ?? again,
        });
        const panelPath = r.out.trim().split('\n').at(-1);
        const ideasRoot = real(ideas);
        const safePanelPath = panelPath ? real(panelPath) : null;
        const contained = Boolean(safePanelPath && ideasRoot && safePanelPath.startsWith(ideasRoot + sep));
        if (r.code === 0 && contained && existsSync(safePanelPath)) {
          const panelText = readFileSync(safePanelPath, 'utf8');
          const parsed = parsePanelRecord(panelText);
          const critiques = [];
          for (const [rev, status, , , , critiqueFile] of parsed.reviewers) {
            if (status !== 'ran' || !critiqueFile) continue;
            const safeCritique = real(critiqueFile);
            if (!safeCritique || !safeCritique.startsWith(ideasRoot + sep) || !existsSync(safeCritique)) continue;
            critiques.push(`### Critique: ${rev} (${critiqueFile})\n\n${readFileSync(safeCritique, 'utf8')}`);
          }
          const sections = [`Panel record written to ${panelPath}\n\n${panelText}`, ...critiques];
          return result(sections.join('\n\n---\n\n'));
        }
        const partial = contained && existsSync(safePanelPath) ? ` (panel record written to ${panelPath})` : '';
        return result(`The panel review failed${partial}: ${failureReason(r)}`, true);
      }
      const r = await turn({ file: verdict.file, reviewer, context, ideas, profile });
      const path = r.out.trim().split('\n').at(-1);
      if (r.code === 0 && path && existsSync(path)) {
        return result(`Critique written to ${path}\n\n${readFileSync(path, 'utf8')}`);
      }
      if (reviewer === 'antigravity' && fallback) {
        const carbonWhy = failureReason(r);
        const fb = await turn({ file: verdict.file, reviewer: fallback, context, ideas, profile });
        const fbPath = fb.out.trim().split('\n').at(-1);
        if (fb.code !== 0 || !fbPath || !existsSync(fbPath)) {
          const fallbackWhy = failureReason(fb);
          return result(`The review failed, so no critique was written: Carbon (antigravity) failed: ${carbonWhy}; fallback (${fallback}) failed: ${fallbackWhy}`, true);
        }
        const annotated = withCarbonNotice(readFileSync(fbPath, 'utf8'), carbonWhy);
        writeCritiqueAtomic(fbPath, annotated);
        return result(`Critique written to ${fbPath}\n\n${annotated}`);
      }
      return result(`The review failed, so no critique was written: ${(r.err.trim() || `socrates.mjs exited ${r.code}`).slice(-1500)}`, true);
    } finally { busy = false; }
  };
  return async (message) => {
    const validId = typeof message?.id === 'string' || Number.isSafeInteger(message?.id);
    const id = validId ? message.id : null;
    if (!object(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string' ||
      (Object.hasOwn(message, 'id') && !validId) || (message.params !== undefined && !object(message.params))) return rpcError(id, -32600, 'Invalid Request');
    if (!Object.hasOwn(message, 'id')) return null;   // a notification never runs a tool
    const { method, params = {} } = message;
    if (method === 'initialize') {
      initialized = true;
      return { jsonrpc: '2.0', id, result: { protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSION,
        capabilities: { tools: {} }, serverInfo: { name: 'orbit-socrates', version: '1.0.0' } } };
    }
    if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
    if (!initialized) return rpcError(id, -32000, 'Initialize first');
    if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: [activeTool] } };
    if (method === 'tools/call') {
      if (params.name !== activeTool.name) return rpcError(id, -32602, `Unknown tool: this server has only ${activeTool.name}`);
      return { jsonrpc: '2.0', id, result: await review(params.arguments) };
    }
    return rpcError(id, -32601, 'Method not found');
  };
}

/** Newline-framed JSON-RPC on stdin and stdout, one message at a time, oversized lines refused. */
export async function serve(options, { input = process.stdin, output = process.stdout } = {}) {
  const handle = createHandler(options);
  const send = async (m) => { if (m && !output.write(`${JSON.stringify(m)}\n`)) await once(output, 'drain'); };
  let pending = '';
  const line = async (text) => {
    if (!text.trim()) return;
    if (Buffer.byteLength(text) > FRAME_LIMIT) return send(rpcError(null, -32600, `Request exceeds ${FRAME_LIMIT} bytes`));
    let m;
    try { m = JSON.parse(text); } catch { return send(rpcError(null, -32700, 'Parse error')); }
    return send(await handle(m));
  };
  for await (const chunk of input) {
    pending += chunk;
    let i;
    while ((i = pending.indexOf('\n')) !== -1) { const text = pending.slice(0, i); pending = pending.slice(i + 1); await line(text); }
  }
  await line(pending);
}

if (isMain(import.meta.url)) {
  const options = serverOptions(process.argv.slice(2));
  if (options.error) {
    console.error(options.error);
    process.exit(64);
  }
  process.stdin.setEncoding('utf8');
  await serve(options);
}
