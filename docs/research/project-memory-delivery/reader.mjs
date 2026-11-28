#!/usr/bin/env node
// reader.mjs: the fresh reader of the offline probe (fixture.test.mjs). A deterministic stand-in for a session, NOT a
// model: it shows what a session handed exactly this text, in this folder, under this home, could reach, and at which
// revision. Whether a model then opens the file and uses it is a live observation the probe cannot make.
//
//   <delivered text> | node reader.mjs --key <word> [--confine]
//
// It runs as its own process, started in the folder a harness would start the session in. It knows nothing of the
// fixture: only the text on stdin tells it where a lesson might be. It follows the first pointer it recognises:
//   copy      a `.orbit/memory/MEMORY.md` path, relative to its folder
//   pinned    a `git -C <dir> show <revision>:<file>` command
//   live      an absolute path of a `memory` folder
// then opens the index row whose hook contains <word>, and that row's file. --confine refuses any read outside its
// folder, as a session confined to its worktree would be. Prints one JSON object.
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

const argv = process.argv.slice(2);
const key = argv[argv.indexOf('--key') + 1];
const confine = argv.includes('--confine');
const text = readFileSync(0, 'utf8');
const cwd = realpathSync(process.cwd());
const out = { pointer: null, index_read: false, topic_read: false, revision: null, answer: null, refused: [] };

const inside = (path) => { const p = resolve(cwd, path); return p === cwd || p.startsWith(cwd + sep); };
/** A file's text, or null: refused when confined and outside the folder, or simply not there. */
function open(path) {
  if (confine && !inside(path)) { out.refused.push('outside the worktree'); return null; }
  try { return readFileSync(resolve(cwd, path), 'utf8'); } catch { return null; }
}
function show(dir, revision, file) {
  if (confine && !inside(dir)) { out.refused.push('git outside the worktree'); return null; }
  try { return execFileSync('git', ['-C', dir, 'show', `${revision}:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
}
/** The file of the first index row whose hook mentions the key. */
function rowFile(index) {
  for (const line of index.split('\n')) {
    const m = line.match(/^- \[[^\]]+\]\(([^)\s]+\.md)\) - (.+)$/);
    if (m && m[2].toLowerCase().includes(key.toLowerCase())) return m[1];
  }
  return null;
}
const answerOf = (body) => body?.match(/^answer:\s*(\S+)/m)?.[1] ?? null;

const found = [
  [/(\.orbit\/memory\/MEMORY\.md)/, 'copy'],
  [/git -C (\S+) show ([0-9a-f]{7,40}):(\S+\.md)/, 'pinned'],
  [/(\/[^\s`()'"]*\/memory)\/?(?=[\s`)'".,;:]|$)/, 'live'],
].map(([re, kind]) => ({ kind, m: text.match(re) })).filter((c) => c.m).sort((a, b) => a.m.index - b.m.index)[0];

if (found) {
  out.pointer = found.kind;
  let index = null, read = () => null;
  if (found.kind === 'pinned') {
    const [, dir, revision] = found.m;
    index = show(dir, revision, 'MEMORY.md');
    read = (file) => show(dir, revision, file);
    if (index !== null) out.revision = revision;
  } else {
    const path = found.kind === 'copy' ? found.m[1] : join(found.m[1], 'MEMORY.md');
    index = open(path);
    read = (file) => open(join(dirname(path), file));
    // Only a copy that carries a manifest can say which revision it is; a live folder cannot.
    if (index !== null && found.kind === 'copy') { try { out.revision = JSON.parse(open(join(dirname(path), 'MANIFEST.json'))).revision; } catch { /* no manifest */ } }
  }
  out.index_read = index !== null;
  const file = index === null ? null : rowFile(index);
  const body = file ? read(file) : null;
  out.topic_read = body !== null;
  out.answer = answerOf(body);
}
out.refused = [...new Set(out.refused)];
process.stdout.write(`${JSON.stringify(out)}\n`);
