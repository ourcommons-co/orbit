#!/usr/bin/env node
// backlog_ci_reconcile.mjs: compare recorded task actuals with ciRounds evidence, PR by PR.
//
// Before `orbit chain ci-rounds`, BATCH units summed every non-cancelled run on their branch, so a
// `design-map PR record` run from the brief's own PR-body edit entered ci_attempts. This reads each recorded row
// with a PR at or above --since-pr through the ledger's one per-PR read (prCiRounds, ops/backlog_ledger_ci.mjs,
// within its call limits) and prints recorded and recomputed values. --write rewrites ci_attempts and first_pass in
// the task files' one-line actuals. Rows without evidence (incomplete history, no green ci-ok) are listed and left alone.
//
// Usage:
//   node ops/backlog_ci_reconcile.mjs --since-pr <n> [--write] [--json] [--root <dir>]
// Exit: 0 every row with evidence matches (after --write, once rewritten); 1 a mismatch; 2 GitHub unavailable or
// the call budget spent (nothing is written, and an unread row is never reported as a match); 64 usage error.

import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { parseTask } from '../lib/backlog-source.mjs';
import { CiIncomplete, githubApi, prCiRounds } from './backlog_ledger_ci.mjs';

const ACTUALS_LINE = /^actuals: (\{.*\})$/m;

/** Recorded rows: closed or open task files whose one-line actuals carry a PR at or above `since` and a CI field. */
export function recordedRows(root, since) {
  const rows = [];
  for (const dir of ['backlog', join('backlog', 'archive')].map(d => join(root, d)).filter(existsSync)) {
    for (const name of readdirSync(dir).filter(n => n.endsWith('.md') && n !== 'README.md').sort()) {
      const file = join(dir, name), text = readFileSync(file, 'utf8');
      let fm; try { fm = parseTask(text).fm; } catch { continue; }
      const a = fm?.actuals;
      if (!a || typeof a !== 'object' || !Number.isInteger(a.pr) || a.pr < since) continue;
      if (a.ci_attempts === undefined && a.first_pass === undefined) continue;
      rows.push({ id: fm.id, file, pr: a.pr, recorded: { ci_attempts: a.ci_attempts ?? null, first_pass: a.first_pass ?? null }, oneLine: ACTUALS_LINE.test(text) });
    }
  }
  return rows.sort((a, b) => a.pr - b.pr || String(a.id).localeCompare(String(b.id)));
}

/** Read each PR once, newest first. Returns { rows, unavailable }: an unavailable read stops all reading. */
export function reconcile(rows, { cwd, env = process.env, sh, now = Date.now() } = {}) {
  const gh = githubApi({ cwd, env, sh }), evidence = new Map();
  let unavailable = null;
  for (const pr of [...new Set(rows.map(r => r.pr))].sort((a, b) => b - a)) {
    try {
      const rounds = prCiRounds(pr, gh, { now });
      evidence.set(pr, rounds.ci_attempts === null ? { none: 'no successful ci-ok' } : rounds);
    } catch (error) {
      if (error instanceof CiIncomplete) { evidence.set(pr, { none: error.message }); continue; }
      unavailable = error.message;
      break;
    }
  }
  return {
    unavailable,
    rows: rows.map(r => {
      const e = evidence.get(r.pr);
      if (!e) return { ...r, status: 'unread' };
      if (e.none) return { ...r, status: 'no evidence', reason: e.none };
      const recomputed = { ci_attempts: e.ci_attempts, first_pass: e.first_pass };
      const same = r.recorded.ci_attempts === recomputed.ci_attempts && r.recorded.first_pass === recomputed.first_pass;
      return { ...r, recomputed, status: same ? 'match' : 'mismatch' };
    }),
  };
}

/** Rewrite ci_attempts and first_pass in a task file's one-line actuals, keeping every other field and its order. */
export function rewriteActuals(text, { ci_attempts, first_pass }) {
  return text.replace(ACTUALS_LINE, (line, flow) => {
    let out = flow;
    for (const [key, value] of [['ci_attempts', ci_attempts], ['first_pass', first_pass]]) {
      const field = new RegExp(`(\\{ |, )${key}: [^,}]*`);
      out = field.test(out) ? out.replace(field, `$1${key}: ${value}`) : out.replace(/ \}$/, `, ${key}: ${value} }`);
    }
    const parsed = parseYaml(out);
    if (parsed.ci_attempts !== ci_attempts || parsed.first_pass !== first_pass) throw new Error('the actuals line did not rewrite cleanly');
    return `actuals: ${out}`;
  });
}

const show = v => (v === null || v === undefined ? '?' : String(v));

function main(argv) {
  const value = flag => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : undefined; };
  const since = Number(value('--since-pr')), write = argv.includes('--write'), json = argv.includes('--json');
  const root = resolve(value('--root') ?? process.cwd());
  if (!Number.isInteger(since) || since < 1) {
    console.error('usage: node ops/backlog_ci_reconcile.mjs --since-pr <n> [--write] [--json] [--root <dir>]');
    return 64;
  }
  const result = reconcile(recordedRows(root, since), { cwd: root });
  const mismatched = result.rows.filter(r => r.status === 'mismatch');
  if (!result.unavailable && write) {
    for (const r of mismatched) {
      if (!r.oneLine) { r.status = 'unwritable'; r.reason = 'actuals is not a one-line mapping'; continue; }
      writeFileSync(r.file, rewriteActuals(readFileSync(r.file, 'utf8'), r.recomputed));
      r.status = 'rewritten';
    }
  }
  const rows = result.rows.map(({ oneLine, file, ...r }) => ({ ...r, file: relative(root, file) }));
  if (json) console.log(JSON.stringify({ since_pr: since, unavailable: result.unavailable, rows }, null, 2));
  else {
    console.log('PR    TASK            RECORDED      RECOMPUTED    STATUS');
    for (const r of rows) {
      const pair = v => v ? `${show(v.ci_attempts)}/${show(v.first_pass)}` : '-';
      console.log(`${String(r.pr).padEnd(6)}${String(r.id).padEnd(16)}${pair(r.recorded).padEnd(14)}${pair(r.recomputed).padEnd(14)}${r.status}${r.reason ? ` (${r.reason})` : ''}`);
    }
  }
  if (result.unavailable) {
    console.error(`backlog_ci_reconcile: GitHub unavailable: ${result.unavailable}; ${rows.filter(r => r.status === 'unread').length} rows unread, nothing written`);
    return 2;
  }
  const left = rows.filter(r => r.status === 'mismatch' || r.status === 'unwritable');
  if (left.length) console.error(`backlog_ci_reconcile: ${left.length} rows differ from ciRounds evidence${write ? '' : '; --write rewrites them'}`);
  return left.length ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
