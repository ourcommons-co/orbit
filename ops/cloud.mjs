#!/usr/bin/env node
// orbit cloud doctor|setup|setup-script: Orbit in a cloud Claude Code session (docs/CLOUD.md). The logic lives in the
// plugin (plugin/lib/cloud-setup.mjs), which a cloud session loads from the operator's claude.ai account without the
// rest of this repository. Exit 0: done or reported; 1: a setup step failed; 2: a bad argument.
import { dirname } from 'node:path';
import { adoptedRepos } from '../plugin/lib/cloud.mjs';
import { doctor, runSetup, setupScript } from '../plugin/lib/cloud-setup.mjs';

const USAGE = 'usage: orbit cloud doctor [--json] | setup [--check] [--json] | setup-script';

/** The directory to look from: the session's start directory, else the repository above cwd's parent when cwd is one. */
export function lookFrom(env = process.env, cwd = process.cwd()) {
  const start = env.CLAUDE_PROJECT_DIR || cwd;
  const here = adoptedRepos(start);
  return here.length === 1 && here[0] === start && !env.CLAUDE_PROJECT_DIR ? dirname(start) : start;
}

export function main(argv = process.argv.slice(2), { env = process.env, out = console.log, err = console.error } = {}) {
  const [sub, ...rest] = argv;
  const json = rest.includes('--json'), check = rest.includes('--check');
  const unknown = rest.filter((a) => !['--json', '--check'].includes(a));
  if (unknown.length || (check && sub !== 'setup')) { err(USAGE); return 2; }
  const dir = lookFrom(env);
  if (sub === 'doctor') {
    const rows = doctor(dir, { env });
    if (json) out(JSON.stringify(rows, null, 2));
    else for (const r of rows) out(`${{ ok: '✓', warn: '!', fail: '✗', info: '·' }[r.state]} ${r.check}: ${r.detail}`);
    return 0;
  }
  if (sub === 'setup') {
    const rows = runSetup(adoptedRepos(dir), { check, env });
    if (json) out(JSON.stringify(rows, null, 2));
    else if (!rows.length) out(`No adopted repositories at or below ${dir}.`);
    else for (const r of rows) out(`${r.name}: fetch ${r.fetch}; setup ${r.setup}${check ? '' : `; log ${r.log}`}`);
    return rows.some((r) => /^failed/.test(r.fetch) || /^failed/.test(r.setup)) ? 1 : 0;
  }
  if (sub === 'setup-script') { out(setupScript().trimEnd()); return 0; }
  err(USAGE);
  return 2;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = main();
