#!/usr/bin/env node
// The interactive planner appends Entry facts; the boundary launcher reads the Markdown brief directly.
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProject } from '../plugin/lib/config.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { unattendedMintDefault } from './program-check.mjs';
import { TEMPLATE_POINTER } from '../ops/templates.mjs';
import { designMapBrief } from '../lib/design-map-brief.mjs';
import { programDir, programsDir } from './program-paths.mjs';

export function workspace(p, date = new Date().toISOString().slice(0, 10)) {
  const state = programsDir(p.main), plans = p.chain?.plans && path.join(p.main, p.chain.plans);
  for (let n = 1; ; n++) {
    const id = `${date}-${n}`, branch = `chore/program-${id}`, worktree = path.join(p.worktrees, `program-${id}`);
    if (existsSync(programDir(id, state)) || (plans && existsSync(path.join(plans, id)))) continue;
    if (!existsSync(worktree) && spawnSync('git', ['-C', p.main, 'show-ref', '-q', '--verify', `refs/heads/${branch}`]).status !== 0) return { branch, worktree };
  }
}

export function programBrief(p, { branch, worktree, program = null }) {
  const file = p.chain?.briefs?.program ? path.join(p.main, p.chain.briefs.program) : path.join(import.meta.dirname, 'briefs', 'PROGRAM.md');
  const mintDefault = unattendedMintDefault(p.chain?.programGrant);
  // A program enrolled in a design-map study keeps the map out of its planner's brief in both arms.
  const study = program && existsSync(path.join(programDir(program, programsDir(p.main)), 'study.json'));
  return `${readFileSync(file, 'utf8').trimEnd()}\n\n## Entry facts\n\n` +
    `Project: ${p.name}. Main: ${p.main}. Base: ${p.base}.\n` +
    `Orbit reference: ${path.join(import.meta.dirname, '..', 'docs', 'PROGRAM.md')}.\n` +
    `Branch: ${branch}. Worktree: ${worktree}. Do not call EnterWorktree; work only here.\n` +
    `Backlog CLI: ${p.backlog?.cli ?? 'orbit config get backlog.cli'}. Plans: ${p.chain?.plans ?? '<chain.plans>'}.\n` +
    // Planning is where "we tried that" matters most: the project map comes first in the pointer.
    (study ? '' : designMapBrief(p, { first: 'project', flow: 'program' })) +
    (builtinBacklog(p.main, p.backlog) ? `${TEMPLATE_POINTER}\n` : '') +
    `Program grant: ${p.chain?.programGrant?.file ?? 'none configured; land explicit authorisation.md beside PROGRAM.md'}.\n` +
    (program ? '' : mintDefault === null ? 'No grant mint maximum; authorise an explicit limit.\n'
      : `New program default: limits.unattended_mints: ${mintDefault} (grant maximum; an explicit lower limit is respected).\n`) +
    `Member-run standing grant: ${p.chain?.standingGrant?.file ?? 'none configured; each run needs explicit authorisation'}.\n` +
    (program ? `Boundary entry: program ${program}. Read its status and act within its recorded grant.\n`
      : `Planning entry: reserve ${path.basename(worktree).replace(/^program-/, '')}; survey first.\n`);
}

export function main(argv, { cwd = process.cwd(), out = process.stdout, err = process.stderr } = {}) {
  try {
    if (argv.length === 2 && argv[0] === '--workspace') {
      const w = workspace(loadProject(path.resolve(argv[1]))); out.write(`${w.branch}\n${w.worktree}\n`); return 0;
    }
    if ((argv.length === 2 || (argv.length === 4 && argv[2] === '--program')) && !argv[0].startsWith('--')) {
      out.write(programBrief(loadProject(cwd), { branch: argv[0], worktree: argv[1], program: argv[3] })); return 0;
    }
    err.write('usage: program_brief.mjs --workspace <main> | <branch> <worktree> [--program <id>]\n'); return 2;
  } catch (e) { err.write(`program brief: ${e.message}\n`); return 1; }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
