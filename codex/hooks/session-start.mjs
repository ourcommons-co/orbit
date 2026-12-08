#!/usr/bin/env node
// session-start.mjs: Codex SessionStart hook (installed in ~/.codex/hooks.json by lib/codex-hooks.mjs).
// Never blocks: injects installed-copy warnings, worktree claims/notices, yolo rules, and pack/checkpoint delivery.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { copyHolding, installedCopies, resolvePath } from '../../plugin/lib/installed.mjs';
import { installedBehind, refreshInstalledBehind, updateContext } from '../../plugin/lib/installed-behind.mjs';
import { CONFIG_FILE, mainCheckout } from '../../plugin/lib/config.mjs';
import { autonomy, yoloRules } from '../../plugin/lib/autonomy.mjs';
import { logEvent } from '../../plugin/lib/yolo-log.mjs';
import { claim, codexPid, isCodexReserve, listTrees, owner, standing, treeAt } from '../../plugin/lib/worktree-owner.mjs';

let payload = {};
try { payload = JSON.parse(readFileSync(0, 'utf8') || '{}') ?? {}; } catch { process.exit(0); }
const cwd = payload.cwd || process.cwd();
const session = payload.session_id || '';
const messages = [];

// 1. Installed-copy check (every session on the machine)
try {
  const copies = installedCopies();
  if (copies.length) {
    const notice = updateContext(installedBehind({ cachedOnly: true }));
    refreshInstalledBehind();
    const copy = copyHolding(resolvePath(cwd), copies);
    if (copy) {
      messages.push(`INSTALLED ORBIT: this session is in ${copy}, the installed copy of Orbit that this machine runs. Do not edit files here: Orbit's guard blocks edits and commits here. Work in a dev copy on a branch instead (AGENTS.md).`);
    }
    if (notice) messages.push(notice);
  }
} catch { /* non-blocking */ }

// 2. Adopted-repo checks: worktree claim & notice, yolo rules, pack/checkpoint delivery
const main = mainCheckout(cwd);
if (main && existsSync(join(main, CONFIG_FILE))) {
  try {
    const trees = listTrees(main), t = treeAt(trees, cwd);
    if (t && !t.main) {
      // Take the worktree the launcher reserved (orbit:session=codex:<ms>), or a free or own one, then say it is this
      // session's only if the lock now is: claim refuses another session's lock, and may lose a race.
      let pid;
      const me = () => (pid === undefined ? (pid = codexPid()) : pid);
      const o = owner(t);
      const takeable = o.kind === 'unlocked' || o.kind === 'launch' || isCodexReserve(o)
        || (o.kind === 'session' && standing(t, session, Date.now(), me) === 'own');
      if (takeable && session) {
        try { claim(t, session, Date.now(), me(), { acceptCodexReserve: true }); } catch { /* judged below on the lock as read */ }
      }
      const mine = !!session && owner(t).kind === 'session' && standing(t, session, Date.now(), me) === 'own';
      if (mine) {
        messages.push(`WORKTREE: this session works in its own worktree, ${t.path} (branch '${t.branch || 'detached HEAD'}'), locked to it by Orbit. Work here.`);
      } else {
        messages.push(`WORKTREE LAUNCH NOTICE: this session was launched inside an existing linked worktree, ${t.path} (branch '${t.branch || 'detached HEAD'}'), which is locked (${t.locked}). Work only in your own assigned worktree.`);
      }
    }
  } catch { /* non-blocking */ }

  try {
    const a = autonomy(cwd);
    if (a.yolo) {
      logEvent(a.name, 'session', { session, role: a.role, cwd, source: payload.source || 'codex' });
      messages.push(yoloRules(a));
    }
  } catch { /* non-blocking */ }

  try {
    const adapterPath = fileURLToPath(new URL('../../lib/pack-delivery.mjs', import.meta.url));
    if (existsSync(adapterPath)) {
      const { handlePackHook } = await import(pathToFileURL(adapterPath).href);
      const out = handlePackHook({ ...payload, cwd, hook_event_name: 'SessionStart', source: payload.source || 'startup' });
      const ctx = out?.hookSpecificOutput?.additionalContext;
      if (ctx) messages.push(ctx);
    }
  } catch { /* non-blocking */ }

  // Session name: a launch through Orbit's codex wrapper reserved one (ORBIT_SESSION_LAUNCH_REF); join this thread to
  // it, or show the name this project already bound for a resumed thread (lib/session-names.mjs, docs/PROVIDERS.md).
  try {
    const namesPath = fileURLToPath(new URL('../../lib/session-names.mjs', import.meta.url));
    if (session && existsSync(namesPath)) {
      const { sessionStartIdentity } = await import(pathToFileURL(namesPath).href);
      const identity = await sessionStartIdentity({ provider: 'codex', nativeId: session, cwd, source: payload.source ?? null, env: process.env });
      if (identity?.context) messages.push(identity.context);
    }
  } catch { /* non-blocking */ }
}

if (messages.length) {
  process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: messages.join('\n\n') } })}\n`);
}
process.exit(0);
