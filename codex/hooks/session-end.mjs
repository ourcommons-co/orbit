#!/usr/bin/env node
// session-end.mjs: Codex SessionEnd hook (installed in ~/.codex/hooks.json by lib/codex-hooks.mjs, timeout 3s).
// Releases only this session's own worktree lock on exit, mirroring plugin/hooks/worktree-release.mjs with Codex's
// process (codexPid) in place of Claude's. Never blocks.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

try {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  if (input?.hook_event_name !== 'SessionEnd' || input.agent_id
      || ['clear', 'resume'].includes(input.reason)
      || typeof input.session_id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(input.session_id)
      || typeof input.cwd !== 'string' || !input.cwd) process.exit(0);

  const { CONFIG_FILE, mainCheckout } = await import('../../plugin/lib/config.mjs');
  const { alive, codexPid, compareAndUnlock, listTrees, owner, treeAt } = await import('../../plugin/lib/worktree-owner.mjs');
  const main = mainCheckout(input.cwd);
  if (!main || !existsSync(join(main, CONFIG_FILE))) process.exit(0);
  const tree = treeAt(listTrees(main), input.cwd), hold = owner(tree);
  // This session's lock: by its id, and in this Codex process, or one that has ended, or with no process recorded (the
  // claim found no Codex ancestor, codexPid). A same-id lock held by another live process (a resume elsewhere) stays.
  if (hold.kind !== 'session' || hold.id !== input.session_id || hold.pid > 2147483647
      || (hold.pid !== null && hold.pid !== codexPid() && alive(hold.pid))) process.exit(0);
  if (compareAndUnlock(tree, tree.locked, { rememberSession: true })) {
    process.stdout.write(`Orbit released session lock: ${tree.path}\n`);
  }
} catch { /* never block session exit */ }
process.exit(0);
