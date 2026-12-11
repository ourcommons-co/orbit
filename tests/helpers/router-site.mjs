// The router's launch-site fixtures: a project whose committed config carries `router`, and `_agent_launch` in
// ops/agents.zsh run with a stub harness (tests/router-launch-sites.test.mjs, tests/router-gates.test.mjs).
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeProject } from './project.mjs';
import { spawnExited } from './child-status.mjs';
import { hermeticEnv } from './hermetic-env.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

export const NO_ZSH = spawnExited('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here';

/** A fixture project whose committed config carries `router`, with a run-like folder beside it. */
export function routerProject(t, router) {
  const root = makeProject(), dir = mkdtempSync(path.join(tmpdir(), 'router-site-'));
  t.after(() => { rmSync(root, { recursive: true, force: true }); rmSync(dir, { recursive: true, force: true }); });
  const file = path.join(root, '.orbit', 'config.json');
  // Routing fixtures own harnesses, not the independently detached cleanup service.
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), worktrees: { autoClean: false }, ...(router ? { router } : {}) }));
  return { root, dir };
}

/**
 * `_agent_launch <tool>` in a routerProject. `decision` and `gates`, when given, are files ORBIT_ROUTER_DECISION and
 * ORBIT_ROUTER_GATES name; `setup({ root, dir })` runs before the launch, and `env` is added to the shell's own (after
 * the hermetic strip, so a test can plant an inherited variable). Returns the shell's result and the stub's call.
 */
export function interactiveLaunch(t, tool, router, { decision = null, gates = null, args = [], setup = null, task = null, env = {} } = {}) {
  const { root, dir } = routerProject(t, router);
  const bin = path.join(dir, 'bin'); mkdirSync(bin);
  writeFileSync(path.join(bin, tool), `#!/usr/bin/env node
require('fs').writeFileSync(${JSON.stringify(path.join(dir, 'call.json'))}, JSON.stringify({ args: process.argv.slice(2), env: Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(ORBIT_ROUTER_ASSIGNMENT|CLAUDE_CODE_MAX_SUBAGENT)/.test(k))), codex_home: process.env.CODEX_HOME ?? null })); // env-allow: the stand-in harness records the environment it was given
`);
  chmodSync(path.join(bin, tool), 0o755);
  if (decision) writeFileSync(path.join(dir, 'decision.json'), JSON.stringify(decision));
  if (gates) writeFileSync(path.join(dir, 'gates.json'), JSON.stringify(gates));
  setup?.({ root, dir });
  const stubs = ['_agent_guard', '_agent_reserve', '_agent_term', '_agent_tab_record', '_agent_tint', '_agent_retitle', '_tab_watch', '_agent_ops_hint', '_yolo_flags']
    .map((f) => `${f}() { return 0; }`).join('\n');
  const body = `source ${JSON.stringify(path.join(ROOT, 'ops', 'agents.zsh'))}\n${stubs}\n${task ? `_task_label() { print -r -- ${JSON.stringify(task)}; }` : ''}\n_agent_launch ${tool} ${JSON.stringify(root)} ${args.map((a) => JSON.stringify(a)).join(' ')}`;
  const r = spawnExited('zsh', ['-f', '-c', body], { cwd: root, encoding: 'utf8', timeout: 30_000,
    env: { ...hermeticEnv({ HOME: dir, ORBIT_HOME: ROOT, PATH: `${bin}${path.delimiter}${process.env.PATH}`, TMPDIR: dir, // path-allow: zsh, git and node run the wrapper with a stand-in harness
      ...(decision ? { ORBIT_ROUTER_DECISION: path.join(dir, 'decision.json') } : {}),
      ...(gates ? { ORBIT_ROUTER_GATES: path.join(dir, 'gates.json') } : {}),
      // These fixtures pin the router's argv; session naming (its --session-id and -n) is
      // tests/session-interactive-registration.test.mjs's subject.
      ORBIT_NO_SESSION_NAME: '1' }), ...env } });
  let call = null;
  try { call = JSON.parse(readFileSync(path.join(dir, 'call.json'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return { r, call, dir, root };
}
