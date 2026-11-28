#!/usr/bin/env node
// One read-only handoff to the system's viewer. The plan consumes facts; only the CLI reads files or runs it.
import { isMain } from '../lib/is-main.mjs';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import { optionalProject } from '../plugin/lib/config.mjs';
import { memoryDir } from '../plugin/lib/claude-paths.mjs';

const controls = /[\x00-\x1f\x7f]/;
const inside = (root, path) => {
  const rel = relative(root, path);
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
};
const noFile = () => ({ ok: false, reason: 'this row has no file available locally' });

/** Pure decision over observed file/root facts. A symlink must stay inside the same owning root. */
export function openPlan({ file, target, regular, roots = [], platform, opener }) {
  if (!file || file.startsWith('__')) return noFile();
  if (controls.test(file) || (target && controls.test(target)) || file.split(/[\\/]/).includes('..')) return { ok: false, reason: 'path contains traversal or control characters' };
  if (!roots.some(root => inside(root.path, file) && target && inside(root.target, target))) {
    return { ok: false, reason: 'path escapes the main checkout, worktrees, ideas or memory folder' };
  }
  if (!regular) return { ok: false, reason: 'path is not an existing regular file' };
  if (opener && controls.test(opener)) return { ok: false, reason: 'ORBIT_OPENER must name one executable without control characters' };
  return { ok: true, command: opener || (platform === 'darwin' ? 'open' : 'xdg-open'), args: [file] };
}

export async function main(argv, env = process.env) {
  const { values: v, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    bar: { type: 'boolean' }, cache: { type: 'string' }, id: { type: 'string' }, 'memory-root': { type: 'string' },
  } });
  const project = optionalProject(env.ORBIT_MAIN ?? process.cwd());
  const main = env.ORBIT_MAIN || project?.main || process.cwd();
  let file = positionals[0];
  if (v.cache) {
    const ledger = JSON.parse(readFileSync(join(v.cache, 'ledger.json'), 'utf8'));
    file = ledger.rows?.find(row => row.id === v.id)?.file;
  }
  let plan;
  if (!file || file.startsWith('__')) plan = noFile();
  else if (controls.test(file) || file.split(/[\\/]/).includes('..')) plan = { ok: false, reason: 'path contains traversal or control characters' };
  else {
    file = resolve(main, file);
    const roots = [main, env.ORBIT_WT || project?.worktrees, env.ORBIT_IDEAS || project?.ideas,
      v['memory-root'] || env.OPS_MEMORY_DIR || memoryDir({ from: main, env })].filter(Boolean).flatMap(path => {
      try { return [{ path: resolve(path), target: realpathSync(path) }]; } catch { return []; }
    });
    let target, regular = false;
    try { target = realpathSync(file); regular = statSync(file).isFile(); } catch { /* report the missing file below */ }
    // Keep lexical containment meaningful for missing files too.
    plan = openPlan({ file, target: target || file, regular, roots, platform: process.platform, opener: env.ORBIT_OPENER });
  }
  if (plan.ok) {
    const failure = await new Promise(done => {
      // A fixed viewer may keep its process alive for the whole window's lifetime. Detach it; only wait
      // briefly for launch errors and early exit failures, never kill it when returning to the view.
      const child = spawn(plan.command, plan.args, { env, detached: true, stdio: 'ignore' });
      const timer = setTimeout(() => { child.unref(); done(null); }, 500);
      child.once('error', error => { clearTimeout(timer); done(error.message); });
      child.once('exit', (code, signal) => { clearTimeout(timer); done(code === 0 ? null : `exit ${code ?? signal}`); });
    });
    if (failure) plan = { ok: false, reason: `${plan.command}: ${failure}` };
  }
  const message = plan.ok ? `Opened ${file} in the system viewer` : `Cannot open: ${plan.reason}`;
  return { code: v.bar || plan.ok ? 0 : 1, message: message.replace(/[\x00-\x1f\x7f]/g, ' ') };
}

if (isMain(import.meta.url)) {
  main(process.argv.slice(2)).then(result => {
    process.stdout.write(`${result.message}\n`); process.exitCode = result.code;
  }, e => {
    process.stdout.write(`Cannot open: ${e.message.replace(/[\x00-\x1f\x7f]/g, ' ')}\n`);
    process.exitCode = process.argv.includes('--bar') ? 0 : 1;
  });
}
