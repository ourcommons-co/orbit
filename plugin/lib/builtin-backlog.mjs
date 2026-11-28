import { readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

/** Whether the project's backlog is Orbit's built-in file backlog: its CLI is ops/backlog_cli.mjs, or a shim to it. */
export function builtinBacklog(main, backlog) {
  if (!backlog?.cli || !backlog?.dir) return false;
  const cli = join(main, backlog.cli);
  if (basename(cli) === 'backlog_cli.mjs') return true;
  try { return statSync(cli).size < 4096 && /backlog_cli\.mjs/.test(readFileSync(cli, 'utf8')); } catch { return false; }
}
