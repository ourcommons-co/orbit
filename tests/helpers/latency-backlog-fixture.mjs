// A fixture backlog for Orbit's own backlog CLI, the size of a working project's (RS-MVPW6JO1HOOD: 50 open tasks and
// 500 archived ones): <main>/backlog/<id>.md and <main>/backlog/archive/<id>.md with the front matter backlog_cli.mjs
// reads, a summary and three criteria each, a scripts/backlog.sh that runs Orbit's CLI (the config names a relative
// path), an .orbit/config.json adopting it and one commit. The tests time the views over it, so it is written
// once per test; the files are deterministic.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hermeticGit } from './hermetic-git.mjs';
import { hermeticEnv } from './hermetic-env.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
export const fixtureTaskId = (n) => `T-FIX${String(n).padStart(9, '0')}`;

/** Write the backlog under main (which must exist) and adopt it; returns { main, ids } with the open tasks' ids. */
export function writeBacklogFixture(main, { open = 50, archived = 500, env = hermeticEnv() } = {}) {
  const dir = join(main, 'backlog');
  mkdirSync(join(dir, 'archive'), { recursive: true });
  mkdirSync(join(main, 'scripts'), { recursive: true });
  mkdirSync(join(main, '.orbit'), { recursive: true });
  const kinds = ['feature', 'bugfix', 'refactor', 'docs'];
  const streams = ['implement', 'implement', 'plan', 'assess_cause', 'adjudicate', 'needs_operator'];
  const owners = ['agent', 'agent', 'agent', 'either', 'operator'];
  const statuses = ['TODO', 'TODO', 'TODO', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED'];
  const summary = 'The view felt slow because every keystroke started a process; this task measures the path, states the cause with file and line evidence, and lands the smallest fix the numbers support. '.repeat(3).trim();
  const task = (n, status, done) => {
    const id = fixtureTaskId(n);
    const deps = n % 5 === 0 && n > 1 ? [fixtureTaskId(n - 1)] : [];
    const acs = [1, 2, 3].map((k) => [`  - id: AC${k}`, ...(k === 1 ? ['    covers: regression-test'] : []),
      `    text: "Criterion ${k} of ${id} holds for the inputs that triggered it."`, '    check:', '      command: "node --test tests/fixture.test.mjs"', '      expected_exit: 0',
      ...(done || k === 1 ? ['    done: true'] : [])].join('\n')).join('\n');
    return `---\nid: ${id}\ntitle: "Fixture task ${n}: ${status === 'DONE' ? 'landed' : 'open'} work with a summary and criteria"\ntype: T\nkind: ${kinds[n % kinds.length]}\nstatus: ${status}\nowner: ${owners[n % owners.length]}\nstream: ${streams[n % streams.length]}\npoints: ${1 + (n % 8)}\ndepends_on: [${deps.join(', ')}]\nblocked_reason: ${status === 'BLOCKED' ? '"waits on an operator decision"' : 'null'}\ncreated: 2026-10-0${1 + (n % 9)}\norigin: { by: ${n % 2 ? 'agent' : 'operator'} }\nacceptance_criteria:\n${acs}\n---\n\n${summary}\n\n## How\n\n1. Reproduce first.\n2. Localise with evidence.\n3. Fix the cause.\n`;
  };
  const ids = [];
  for (let n = 1; n <= open; n++) { ids.push(fixtureTaskId(n)); writeFileSync(join(dir, `${fixtureTaskId(n).toLowerCase()}.md`), task(n, statuses[n % statuses.length], false)); }
  for (let n = 1; n <= archived; n++) writeFileSync(join(dir, 'archive', `${fixtureTaskId(10000 + n).toLowerCase()}.md`), task(10000 + n, 'DONE', true));
  writeFileSync(join(main, 'scripts', 'backlog.sh'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(ROOT, 'ops', 'backlog_cli.mjs'))} "$@"\n`);
  chmodSync(join(main, 'scripts', 'backlog.sh'), 0o755);
  writeFileSync(join(main, '.orbit', 'config.json'), `${JSON.stringify({ orbit: 1, name: 'fixture', description: 'a throwaway backlog for the latency tests',
    branches: { base: 'main', protected: ['main'] }, backlog: { dir: 'backlog', cli: 'scripts/backlog.sh', operator: 'operator' } }, null, 2)}\n`);
  const git = (...a) => { const r = spawnSync('git', a, { cwd: main, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`); };
  git('init', '-q', '-b', 'main', '.'); hermeticGit(main); git('add', '.'); git('-c', 'user.name=Ops Test', '-c', 'user.email=ops@example.invalid', 'commit', '-q', '-m', 'fixture backlog');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  return { main, ids };
}
