#!/usr/bin/env node
// backlog_mint_brief.mjs: the minting session's brief for Orbit's built-in backlog (commands.mintBrief;
// docs/CONFIG.md). Ops → MINT opens Claude on it in the worktree backlog_mint.mjs cut.
//
//   node backlog_mint_brief.mjs <id> <branch> <worktree> <title> [description]
//
// The session interviews the operator, fills in the task file the mint command wrote, and asks one
// blocking question that confirms the task and collects landing consent (docs/OPS-MENU.md, "Landing
// consent in the mint interview"). It never implements the task.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureProjectEnv } from './project.mjs';
import { YOLO_POINTER } from '../plugin/lib/autonomy.mjs';
import { fileOf } from './backlog_cli.mjs';

function domainArgs(argv) {
  const args = [], domains = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== '--domain') { args.push(argv[i]); continue; }
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error('--domain needs a value');
    domains.push(argv[++i]);
  }
  return { args, domains: [...new Set(domains)] };
}

// One authored source for both provider discovery and the deterministic MINT brief.
const mintSkill = readFileSync(new URL('../plugin/skills/orbit-mint/SKILL.md', import.meta.url), 'utf8')
  .replace(/^---\n[\s\S]*?\n---\n/, '').trim();

/** The brief, from the mint's facts and the project's (ORBIT_* from the shell layer, else its config). */
export function mintBrief({ id, branch, worktree, title, description = '', domains = [] }, env = process.env) {
  const base = env.ORBIT_BASE || 'main';
  const project = env.ORBIT_PROJECT || 'this';
  const dir = env.ORBIT_BACKLOG_DIR || 'the backlog folder';
  const operator = env.ORBIT_BACKLOG_OPERATOR || 'operator';
  const file = join(dir, fileOf(id));
  const desc = String(description).trim();
  const map = '';
  return [
    `You are minting backlog task ${id} in the ${project} repository, opened from the Ops menu's MINT. ` +
      'Your job is to turn the operator\'s idea into a task an agent can pick up and finish without asking: ' +
      'you write the task, you do not do it.',
    `## The task so far\nTitle: ${title}\n\nThe mint command wrote \`${file}\` in this worktree with that title, status TODO and placeholders. ` +
      'Everything else in it is yours to fill in.' +
      (desc ? `\n\nYour description, as the operator typed it:\n\n> ${desc.replace(/\n/g, '\n> ')}\n\nStart the interview from it: draft the summary and criteria from it and ask only for what it leaves open. ` +
        'If it ends mid-word or mid-sentence, it may have been cut short: stop and ask the operator for the rest instead of building criteria from the fragment.' : ''),
    `## Where you are\nYou are in the worktree ${worktree} on branch ${branch}, cut from origin/${base}. ` +
      'This session was launched inside it, so it is already isolated: do not call EnterWorktree or create another worktree. ' +
      `Change only \`${file}\`. The configured operator owner is ${operator}.`,
    '## Steps\n' + [
      'Read CLAUDE.md (and what it points to) first; its rules override anything here.',
      'Interview the operator until you know what is wrong or wanted, why, and what done looks like. Read the code the task touches, enough to name files and tests, so the task is concrete. Keep questions few and specific.',
      `Author and validate the task with the shared orbit-mint skill below.`,
      'Then ask ONE blocking question with AskUserQuestion that confirms the title, points and dependencies AND asks for landing consent: may you commit the task, push this branch, open a pull request to ' +
        `${base} and merge it once its checks pass. A yes is the explicit approval to push, open the PR and merge that CLAUDE.md asks for, and covers the whole landing: no further question. ` +
        'Ask it unless `orbit yolo rules` prints rules, which approve it: then ask nothing and land as on a yes. ' +
        'If anything you confirmed changes before the commit, ask again, naming the old and new values.',
      `Commit only \`${file}\`, by explicit path. On a yes: push, open the PR (gh pr create --base ${base}), wait for its checks (gh pr checks --watch --interval 60 --fail-fast) and merge it the way CLAUDE.md says. On a no: stop at the commit.`,
    ].map((l, i) => `${i + 1}. ${l}`).join('\n'),
    `## Shared orbit-mint skill\n\n${mintSkill}`,
    ...(map ? [map] : []),
    `## Yolo\n${YOLO_POINTER}`,
    '## Final message\n' +
      `If the task is not on origin/${base} yet, the first line says so: "${id} is committed but not landed: BACKLOG cannot dispatch it until it lands." ` +
      'Then the task id, its title, its criteria in one line each, its dependencies, and the PR if there is one.',
  ].join('\n\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let parsed;
  try { parsed = domainArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  const [id, branch, worktree, title, description] = parsed.args;
  if (!id || !branch || !worktree || !title) {
    process.stderr.write('usage: backlog_mint_brief.mjs <id> <branch> <worktree> <title> [description] [--domain <domain>]\n');
    process.exit(2);
  }
  ensureProjectEnv(process.cwd());
  process.stdout.write(`${mintBrief({ id, branch, worktree, title, description, domains: parsed.domains })}\n`);
}
