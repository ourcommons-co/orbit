#!/usr/bin/env node
// Read PR bodies as data, never shell source. CI uses only --format-only and needs no map or project config.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { expandHome, loadProject } from '../plugin/lib/config.mjs';
import { taskDomains } from '../lib/design-map-routing.mjs';
import { lintDesignMapRecord, resolveDesignMapRecord } from '../lib/design-map-pr.mjs';
import { readMap } from './design_map.mjs';

const usage = 'usage: orbit design-map check-pr --body-file <file|-> [--task <task.md>] [--dir <design snapshot>] [--project-dir <project snapshot>] [--format-only] [--json] | --event <event.json> --format-only | --pr <number> --format-only';
const sources = ['--body-file', '--event', '--pr'];

// The pull request's body as it is now, not as its event carried it: a re-run after a body edit then lints the
// correction (T-MW2ALAIIIM2N). The repository comes from the Actions environment; gh carries the token.
function liveBody(number) {
  if (!/^[1-9][0-9]*$/.test(number)) throw new Error('--pr needs a pull request number');
  const repository = process.env.GITHUB_REPOSITORY;
  if (!/^[^/\s]+\/[^/\s]+$/.test(repository ?? '')) throw new Error('--pr needs GITHUB_REPOSITORY (owner/repo) in the environment');
  const r = spawnSync('gh', ['api', `repos/${repository}/pulls/${number}`], { encoding: 'utf8' });
  if (r.error || r.status !== 0) throw new Error(`could not read pull request #${number}: ${(r.error?.message ?? r.stderr ?? '').trim() || `gh exited ${r.status}`}`);
  const pull = JSON.parse(r.stdout);
  if (!pull || (pull.body !== null && typeof pull.body !== 'string')) throw new Error(`pull request #${number} has no readable body`);
  return pull.body ?? '';
}

export function checkPrMain(argv) {
  try {
    const flags = {};
    for (let i = 0; i < argv.length; i++) {
      const key = argv[i];
      if (![...sources, '--task', '--dir', '--project-dir', '--format-only', '--json'].includes(key) || Object.hasOwn(flags, key)) throw new Error(usage);
      if (['--format-only', '--json'].includes(key)) flags[key] = true;
      else {
        if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error(`${key} needs a value`);
        flags[key] = argv[++i];
      }
    }
    if (sources.filter(key => flags[key]).length !== 1) throw new Error(usage);
    for (const key of ['--event', '--pr']) if (flags[key] && !flags['--format-only']) throw new Error(`${key} requires --format-only`);
    if (flags['--project-dir'] && !flags['--dir']) throw new Error('--project-dir requires --dir');
    let body;
    if (flags['--event']) {
      const event = JSON.parse(readFileSync(flags['--event'], 'utf8'));
      if (!event.pull_request || (event.pull_request.body !== null && typeof event.pull_request.body !== 'string')) throw new Error('event needs pull_request.body');
      body = event.pull_request.body ?? '';
    } else if (flags['--pr']) body = liveBody(flags['--pr']);
    else body = readFileSync(flags['--body-file'] === '-' ? 0 : flags['--body-file'], 'utf8');
    // Snapshot mode never loads configured live maps; format-only CI never reads maps.
    const project = !flags['--format-only'] && !flags['--dir'] ? loadProject() : null;
    let task = {};
    if (flags['--task']) {
      const front = readFileSync(flags['--task'], 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
      if (!front) throw new Error('--task needs YAML front matter');
      task = parse(front[1]);
      if (!task || typeof task !== 'object' || Array.isArray(task)) throw new Error('--task needs a task mapping');
    }
    // The routed domains plus the task's canonical domain tags: the set its brief consults (lib/design-map-brief.mjs).
    const requiredDomains = taskDomains(task, project?.designMap?.routing);
    let result = lintDesignMapRecord(body, { requiredDomains });
    if (!flags['--format-only'] && result.ok && result.entries.length) {
      const dirs = flags['--dir'] ? [['design', resolve(expandHome(flags['--dir']))], ['project', flags['--project-dir'] && resolve(expandHome(flags['--project-dir']))]]
        : [['design', project.designMap?.dir], ['project', project.projectMap?.dir]];
      const maps = dirs.filter(([, dir]) => dir).map(([label, dir]) => {
        const map = readMap(dir);
        if (map.faults.length) throw new Error(`${label} map unreadable: ${map.faults[0]}`);
        return { label, entries: map.entries };
      });
      if (!maps.length) throw new Error('no design or project map configured');
      result = resolveDesignMapRecord(result, maps);
    }
    if (flags['--json']) console.log(JSON.stringify(result, null, 2));
    else if (result.ok) console.log(`design-map check-pr: ok (${flags['--format-only'] ? 'format only' : `${result.entries.length} codes resolved`})`);
    else {
      for (const error of result.errors) console.error(`design-map check-pr: ${error}`);
      // The live body is what a re-run reads, so a corrected record needs no commit and no close and reopen.
      if (!result.ok && flags['--pr']) console.error(`design-map check-pr: edit the pull request body, then re-run this run (gh run rerun ${process.env.GITHUB_RUN_ID ?? '<run id>'}); the lint reads the current body, so no new commit is needed`);
    }
    return result.ok ? 0 : 1;
  } catch (error) { console.error(`design-map check-pr: ${String(error.message).replace(/[\r\n]+/g, ' ')}`); return 1; }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = checkPrMain(process.argv.slice(2));
