// A scratch project for `orbit router request` and `orbit router grant`: a real backlog with a closed dependency carrying
// actuals and an open task, a temporary HOME with one account window, and the commands as child processes. Only the
// process list is a stand-in.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { route } from '../../lib/router/controller.mjs';
import { STORES } from '../../lib/router/request.mjs';
import { create } from '../../ops/backlog_cli.mjs';
import { project } from './backlog-fixture.mjs';
import { spawnExited } from './child-status.mjs';
import { OPUS, qual } from './router-fixture.mjs';

const ORBIT = join(fileURLToPath(new URL('../..', import.meta.url)), 'bin', 'orbit');
export const INCUMBENT = Object.freeze({ id: 'incumbent-1', harness: OPUS.harness, model: OPUS.model, reference: 'fixture:runs today' });

/** With `qualifications` or `incumbents` null, that store has no file. */
export function fixture(t, { qualifications = [qual(OPUS)], incumbents = [INCUMBENT] } = {}) {
  const p = project(t), procs = join(p.base, 'procs.json');
  writeFileSync(procs, '[]');
  Object.assign(p.env, { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(p.base, 'sessions'), OPS_CLAUDE_PROJECTS: join(p.base, 'projects') });
  const dep = create(p.b, { title: 'Dependency', points: 1 }), id = create(p.b, { title: 'Route me', points: 2, dependsOn: [dep.id] }).id;
  const file = join(p.main, 'backlog', `${dep.id.toLowerCase()}.md`);
  writeFileSync(file, readFileSync(file, 'utf8').replace('status: TODO', `status: DONE\nactuals: ${JSON.stringify({ harness: OPUS.harness, model: OPUS.model, outcome: 'accepted', first_pass: true, ci_attempts: 1, refusals: 0 })}`));
  const stores = join(p.main, '.orbit', 'router');
  const store = (name, value) => {
    mkdirSync(stores, { recursive: true });
    writeFileSync(join(stores, STORES[name].file), typeof value === 'string' ? value : JSON.stringify(value));
  };
  if (qualifications) store('qualifications', qualifications);
  if (incumbents) store('incumbents', incumbents);
  const cache = join(p.env.HOME, '.cache', 'orbit');
  mkdirSync(cache, { recursive: true });
  const windows = (pct) => writeFileSync(join(cache, 'claude-rate-limits.json'), JSON.stringify({ at: Date.now(), rate_limits: { five_hour: { used_percentage: pct } } }));
  windows(10);
  const out = join(p.base, 'route.json');
  const orbit = (args, { cwd = p.main, env = {} } = {}) => spawnExited(ORBIT, args, { cwd, env: { ...p.env, ...env }, encoding: 'utf8', timeout: 120_000 });
  const request = (...extra) => orbit(['router', 'request', id, '--role', 'implement', '--out', out, ...extra]);
  /** The file `orbit plan route` reads, with rows as the Map it hands the Router. */
  const decide = () => {
    const input = JSON.parse(readFileSync(out, 'utf8'));
    return route(input.request, { ...input.ctx, rows: new Map(Object.entries(input.ctx.rows)) });
  };
  return { ...p, id, dep: dep.id, out, stores, store, windows, orbit, request, decide, read: () => JSON.parse(readFileSync(out, 'utf8')) };
}


/** The project's backlog CLI, made one that answers USAGE to `ledger` as a CLI written before the ledger would. */
export function withoutLedgerCommand(main) {
  const cli = join(main, 'bin', 'backlog'), orbitCli = fileURLToPath(new URL('../../ops/backlog_cli.mjs', import.meta.url));
  writeFileSync(cli, `#!/bin/sh\nif [ "$1" = ledger ]; then echo '{"ok":false,"code":"USAGE","message":"unknown command: ledger"}'; exit 1; fi\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(orbitCli)} "$@"\n`, { mode: 0o755 });
}

/** A headless run folder under <main>/.orbit/dispatch, as ops/dispatch_headless.mjs leaves one. exit null: still going. */
export function runFolder(main, name, { task, provider = 'claude', started, exit = 0, evidence = null, raw = null }) {
  const dir = join(main, '.orbit', 'dispatch', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'run.json'), raw ?? JSON.stringify({ id: name, task, provider, started, worktree: null }));
  if (exit !== null) writeFileSync(join(dir, 'exit.json'), JSON.stringify({ code: exit, signal: null, ended: started }));
  if (evidence) writeFileSync(join(dir, 'evidence.json'), JSON.stringify(evidence));
  return dir;
}
