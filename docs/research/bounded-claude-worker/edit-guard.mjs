#!/usr/bin/env node
// Roots-only edit guard for the study (adapted from `brainstorm.mjs edit-guard`, without its Markdown-only rule):
// a file-tool path is allowed only under an --allow root, and never at or under a --deny path. Exit 2 refuses.
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, basename, join, resolve, sep } from 'node:path';
const argv = process.argv.slice(2);
const pick = (flag) => argv.filter((_, i) => argv[i - 1] === flag);
// the real path of the deepest existing ancestor, with the rest appended (a file being created has no real path yet)
function realish(p) {
  let head = resolve(p), tail = [];
  for (;;) {
    try { return join(realpathSync(head), ...tail); } catch { if (dirname(head) === head) return resolve(p); tail.unshift(basename(head)); head = dirname(head); }
  }
}
const under = (p, r) => p === r || p.startsWith(r + sep);
let input = null;
try { input = JSON.parse(readFileSync(0, 'utf8') || 'null'); } catch {}
const target = input?.tool_input?.file_path ?? input?.tool_input?.notebook_path;
if (typeof target !== 'string' || !target) { console.error('Workspace limit: the edit names no file path'); process.exit(2); }
const real = realish(resolve(input?.cwd || process.cwd(), target));
const allow = pick('--allow').map(realish), deny = pick('--deny').map(realish);
if (deny.some((d) => under(real, d))) { console.error(`Workspace limit: ${target} is git metadata this session may not change. Do not retry it another way.`); process.exit(2); }
if (!allow.some((a) => under(real, a))) { console.error(`Workspace limit: ${target} is outside this session's writable roots. Do not retry it another way.`); process.exit(2); }
