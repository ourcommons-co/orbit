#!/usr/bin/env node
// Read-only UNBLOCK row, ranked pane and dry run. Queue order belongs to unblock_queue.mjs;
// worktree planning belongs to unblock.mjs. Only --row-file writes, into the menu's temporary cache.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadQueue } from './unblock_queue.mjs';
import { dayWorktreePlan, today } from './unblock.mjs';
import { ensureProjectEnv, foreignSnapshot } from './project.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { roles, reset } from './style.mjs';

/** Counts every hold and every freed row once, including rows shared across clusters. */
export function unblockRow(q) {
  if (!q.length) return 'UNBLOCK · nothing held';
  const items = q.flatMap(c => c.items);
  const found = items.filter(i => i.kind === 'found').length;
  const holds = items.length - found;
  const toAnswer = items.filter(i => i.kind !== 'found' && !i.answered).length;
  const frees = new Set(q.flatMap(c => c.freed)).size;
  return `UNBLOCK · ${holds} holds · ${toAnswer} to answer · frees ${frees}${found ? ` · ${found} found` : ''}`;
}

/** Every cluster and downstream tree, in the queue's own rank order. */
export function unblockPane(q) {
  const lines = [`${roles.bold}${unblockRow(q)}${reset}`, ''];
  if (!q.length) return [...lines, 'Nothing holds the backlog back: no blocked rows or pending decisions.'].join('\n');
  for (const [n, c] of q.entries()) {
    lines.push(`${roles.accent}${n + 1}. frees ${c.frees} · ${c.items.length} ${c.kind === 'found' ? 'discoveries' : 'holds'} · ${c.items.filter(i => !i.answered).length} to answer${reset}`);
    for (const i of c.items) {
      lines.push(`   ${i.id}  ${i.kind}  frees ${i.frees}  ${i.title}`,
        `      ${i.kind === 'found' ? `sources: ${i.sources.join(', ')}` : i.reason ? `why: ${i.reason}` : `owner: ${i.owner ?? 'unassigned'}`}`);
      if (i.answered) lines.push(`      answered: ${i.answered.date} by ${i.answered.by}`);
      if (i.refs?.length) lines.push(`      refs: ${i.refs.map(r => `${r.id} (${r.status})`).join(', ')}`);
      if (i.holds.length) lines.push(`      held rows waiting on it: ${i.holds.join(', ')}`);
      if (i.tree.length) lines.push('      frees:', ...i.tree.map(l => `        ${l}`));
    }
    lines.push('');
  }
  return lines.join('\n');
}

const decisionLine = 'decision line alone';
const drop = { name: 'drop it', effect: 'decision line, status WONTFIX; move to archive/' };
const stop = { name: 'stop', effect: 'no change to this item; keep earlier answers' };

/** Protocol options from /unblock step 3, with only the answer's implied change (step 4). */
export function questionOptions(i) {
  if (i.kind === 'found') return [
    { name: 'mint', effect: 'read the kind template; create a task with its required checks; record mint and task id in found-decisions.json' },
    { name: 'decline', effect: 'record discovery, date and reason in found-decisions.json; never ask it again' },
    { name: 'covered', effect: 'record discovery, existing task id, date, reason and original sources in found-decisions.json' }, stop,
  ];
  if (i.kind === 'blocked') return [
    { name: 'resolved', effect: 'decision line, status TODO' },
    { name: 'unblock it this way', effect: 'decision line; apply the specified status/depends_on change, or owner: agent if handed over' },
    { name: 'keep it blocked', effect: decisionLine }, drop, stop,
  ];
  if (i.kind === 'prerequisite') return [
    { name: 'approve it as is', effect: 'decision line alone; owner: agent only if handed over' },
    { name: 'reorder', effect: 'decision line, depends_on edit (remove or add only the chosen dependency)' }, drop, stop,
  ];
  return [
    { name: 'recommended task option', effect: 'decision line; apply only its implied change (owner: agent if handed over, depends_on if reordered)' },
    { name: 'other task option', effect: 'decision line; apply only its implied change' },
    { name: 'keep it', effect: decisionLine }, stop,
  ];
}

/** A deterministic preview of the session's protocol; it never chooses or applies an answer. */
export function unblockDryRun(q, { plan, base, yolo = false }) {
  const action = { cut: `cut from fresh ${plan.from}`, 'reuse-branch': 'reuse branch (check it out in a new worktree)',
    'reuse-worktree': 'reuse worktree as it is, keeping earlier answers' }[plan.action];
  const lines = ['UNBLOCK · dry run (read only; no session starts)', `Branch: ${plan.branch}`, `Worktree: ${plan.worktree}`,
    `Would ${action}.`, yolo ? 'YOLO on: the scoping session asks the operator; yolo still grants landing.' : 'YOLO off: ask the operator before writing answers.', '', unblockPane(q),
    'Answered holds stay above with their decision date; explicitly request a re-ask to revisit them.',
    'Questions (unanswered only; one call per cluster; more than four items split in dependency order):'];
  for (const [n, c] of q.entries()) {
    if (c.items.every(i => i.answered)) continue;
    lines.push(`Cluster ${n + 1} · frees ${c.frees}`);
    for (const i of c.items) {
      if (i.answered) continue;
      const question = i.kind === 'found' ? `mint / decline / covered: ${i.title}? Sources: ${i.sources.join(', ')}`
        : i.kind === 'blocked' ? `Is "${i.reason}" resolved, or what unblocks it?`
        : i.kind === 'prerequisite' ? `Approve ${i.title} as is, reorder it, or drop it? Held: ${i.holds.join(', ')}`
          : `Which option for ${i.title}? Read the task and relevant code; recommend the task's best option first, with why.`;
      lines.push(`  ${i.id} (${i.kind}): ${question}`, ...questionOptions(i).map(o => `    ${o.name} → ${o.effect}`));
    }
  }
  const record = 'Operator decision (YYYY-MM-DD): <answer>.';
  lines.push('', `Write each answer before the next question: ${record} in the task body (found answers go in found-decisions.json).`,
    `Landing: lint the changed tasks; explicit backlog paths only; one backlog-only PR to ${base}; merge when checks pass.`,
    yolo ? 'YOLO grants landing within the repository rules.' : 'Ask for landing consent before push, PR and merge.');
  if (!q.length) lines.push('Empty queue: the session stops without answers or a PR.');
  return lines.join('\n');
}

async function main(argv) {
  const { values: v } = parseArgs({ args: argv, options: { repo: { type: 'string' }, root: { type: 'string' },
    'dry-run': { type: 'boolean' }, 'row-file': { type: 'string' } } });
  if (v['dry-run'] && v['row-file']) throw new Error('--dry-run cannot write --row-file');
  const repo = resolve(v.repo ?? process.cwd());
  // ORBIT_WT belongs to the snapshot ORBIT_MAIN scopes: read it before ensureProjectEnv replaces a foreign one.
  const inheritedRoot = v['dry-run'] && !foreignSnapshot(repo) ? process.env.ORBIT_WT : undefined;
  ensureProjectEnv(repo);
  const dir = mkdtempSync(join(tmpdir(), 'orbit-unblock-view-'));
  try {
    const q = await loadQueue(repo, dir);
    if (v['row-file']) writeFileSync(v['row-file'], `${unblockRow(q)}\n`);
    if (!v['dry-run']) return unblockPane(q);
    const p = loadProject(repo);
    const plan = dayWorktreePlan({ main: p.main, root: resolve(v.root ?? inheritedRoot ?? p.worktrees),
      base: p.base, branch: `chore/refresh-unblock-${today()}` });
    return unblockDryRun(q, { plan, base: p.base, yolo: autonomy(repo).yolo });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(out => process.stdout.write(`${out}\n`), e => {
    process.stderr.write(`unblock_view: ${e.message}\n`); process.exitCode = 1;
  });
}
