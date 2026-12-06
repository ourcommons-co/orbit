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
//
// The tool takes one argument, file, which must be the session's note: no other file, path, command, reviewer or
// output. The note must be Markdown inside the ideas folder, so the critique goes beside it there (never under the
// repository's .orbit/reviews). Each call is one critique turn by socrates.mjs with its read-only reviewer arguments,
// one at a time, and --deny-credentials: the reviewer's own read tools are denied the login files too, so a note
// that asks the reviewer to quote one gets nothing back. A failed turn writes no critique and returns the reason. The
// note may be written after the server starts (Einstein's shortlist is): until it exists, a call is refused and says so.
// The profile is fixed at launch like the reviewer; the tool's caller never chooses one.
// stdout is JSON-RPC only.
import { isMain } from '../lib/is-main.mjs';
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

const real = (p) => { try { return realpathSync(p); } catch { return null; } };
// A Socrates profile name, as config.mjs validates einstein.socratesProfile: never a path.
const PROFILE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const REVIEWERS = ['codex', 'claude', 'antigravity'];
const FALLBACK_REVIEWERS = ['codex', 'claude'];
const USAGE = 'usage: socrates_mcp.mjs --note <idea note> --ideas <ideas folder> --reviewer codex|claude|antigravity [--fallback codex|claude] --context <main checkout> [--profile <name>]';

/** The server's launch options from its argv, or { error } with the usage line. */
export function serverOptions(argv) {
  const opt = (k) => { const i = argv.indexOf(k); return i === -1 ? undefined : argv[i + 1]; };
  const hasFallback = argv.includes('--fallback');
  const fallback = hasFallback ? opt('--fallback') : undefined;
  const options = { note: opt('--note'), ideas: opt('--ideas'), reviewer: opt('--reviewer'), context: opt('--context'), profile: opt('--profile') ?? null };
  const { profile, ...required } = options;
  if (Object.values(required).some((v) => !v) || !REVIEWERS.includes(options.reviewer) ||
    (hasFallback && (options.reviewer !== 'antigravity' || !FALLBACK_REVIEWERS.includes(fallback))) ||
    (argv.includes('--profile') && !PROFILE_NAME.test(profile ?? ''))) return { error: USAGE };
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

/** A request's verdict: { ok, file } for exactly { file: <the session's note> }, else { ok: false, why }. */
export function checkRequest(args, { note, ideas }) {
  const keys = object(args) ? Object.keys(args) : null;
  if (!keys || keys.length !== 1 || keys[0] !== 'file' || typeof args.file !== 'string' || !args.file) {
    return { ok: false, why: `The review takes only file, this session's idea note: no command, reviewer, output or other argument (got ${keys ? keys.join(', ') || 'nothing' : 'no arguments object'}).` };
  }
  const own = designatedNote({ note, ideas });
  if (!own && note && String(note).endsWith('.md') && !existsSync(note)) return { ok: false, why: `${note} has not been written yet: write it, then call review again.` };
  if (!own) return { ok: false, why: `${note} is not a Markdown note in the ideas folder (${ideas}), so this server reviews nothing.` };
  if (real(resolve(ideas, args.file)) !== own) return { ok: false, why: `This tool reviews only this session's idea note, ${note}; ${args.file} is not it.` };
  return { ok: true, file: own };
}

/** socrates.mjs's argv for one turn: the profile only when one was given, so Socrates' default applies otherwise. */
export function turnArgs({ file, reviewer, context, profile = null }) {
  return [join(HERE, 'socrates.mjs'), '--reviewer', reviewer, '--file', file, '--context', context, ...(profile ? ['--profile', profile] : []), '--deny-credentials'];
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

export function createHandler({ note, ideas, reviewer, context, profile = null, fallback = null, turn = socratesTurn }) {
  let initialized = false, busy = false;
  const review = async (args) => {
    const verdict = checkRequest(args, { note, ideas });
    if (!verdict.ok) return result(verdict.why, true);
    if (busy) return result('A review of this note is already running; wait for it.', true);
    busy = true;
    try {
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
    if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: [TOOL] } };
    if (method === 'tools/call') {
      if (params.name !== TOOL.name) return rpcError(id, -32602, `Unknown tool: this server has only ${TOOL.name}`);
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
