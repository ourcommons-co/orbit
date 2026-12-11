#!/usr/bin/env node
// session-start.mjs: Antigravity SessionStart hook — installed-copy warning, worktree isolation & claim,
// operations list, and pack delivery.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installedCopies, copyHolding, resolvePath } from '../../../lib/installed.mjs';
import { installedBehind, refreshInstalledBehind, updateContext } from '../../../lib/installed-behind.mjs';
import { CONFIG_FILE, mainCheckout } from '../../../lib/config.mjs';
import { renderOperations } from '../../../lib/operations.mjs';
import { autonomy, yoloRules } from '../../../lib/autonomy.mjs';
import { logEvent } from '../../../lib/yolo-log.mjs';
import { claim, listTrees, owner, treeAt } from '../../../lib/worktree-owner.mjs';

let payload = {};
try { payload = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { payload = {}; }
const cwd = payload.cwd || payload.workspacePaths?.[0] || process.cwd();
const session = payload.conversationId || '';
const messages = [];

// 1. Installed-copy check (every session on the machine)
try {
  const copies = installedCopies();
  if (copies.length) {
    const notice = updateContext(installedBehind({ cachedOnly: true }));
    refreshInstalledBehind();
    const copy = copyHolding(resolvePath(cwd), copies);
    if (copy) {
      messages.push(`INSTALLED ORBIT: this session is in ${copy}, the installed copy of Orbit that this machine runs. Do not edit files here: Orbit's guard blocks edits and commits here. Work in a dev copy on a branch instead.`);
    }
    if (notice) messages.push(notice);
  }
} catch { /* non-blocking */ }

// 2. Adopted-repo checks: worktree isolation & claim, operations list, pack delivery
const main = mainCheckout(cwd);
if (main && existsSync(join(main, CONFIG_FILE))) {
  try {
    const trees = listTrees(main), t = treeAt(trees, cwd);
    if (t && !t.main) {
      // A hook parent can be shared by conversations or end with the hook. Only the conversation id identifies us.
      if (session) {
        try { claim(t, session, Date.now(), null, { acceptReserve: 'antigravity' }); }
        catch { /* re-read below: a failed claim must not announce ownership */ }
      }
      const o = owner(treeAt(listTrees(main), cwd));
      const mine = !!session && o.kind === 'session' && o.id === session;
      if (mine) {
        messages.push(`WORKTREE: this session works in its own worktree, ${t.path} (branch '${t.branch || 'detached HEAD'}'), locked to it by Orbit. Work here.`);
      } else {
        messages.push(`WORKTREE LAUNCH NOTICE: this session was launched inside an existing linked worktree, ${t.path} (branch '${t.branch || 'detached HEAD'}'), which is locked (${t.locked}). Work only in your own assigned worktree.`);
      }
    }
  } catch { /* non-blocking */ }

  try {
    const refPath = fileURLToPath(new URL('../../../../docs/AGENT-REFERENCE.md', import.meta.url));
    messages.push(renderOperations({ reference: existsSync(refPath) ? refPath : null }));
  } catch { /* non-blocking */ }

  try {
    const a = autonomy(cwd);
    if (a.yolo) {
      logEvent(a.name, 'session', { session, role: a.role, cwd, source: 'antigravity' });
      messages.push(yoloRules(a));
    }
  } catch { /* non-blocking */ }

  try {
    const adapterPath = fileURLToPath(new URL('../../../../lib/pack-delivery.mjs', import.meta.url));
    if (existsSync(adapterPath)) {
      const { handlePackHook } = await import(pathToFileURL(adapterPath).href);
      const out = handlePackHook({ ...payload, cwd, hook_event_name: 'SessionStart', source: 'startup' });
      const ctx = out?.hookSpecificOutput?.additionalContext;
      if (ctx) messages.push(ctx);
    }
  } catch { /* non-blocking */ }

  // Session name: a launch through Orbit's agy wrapper reserved one (ORBIT_SESSION_LAUNCH_REF); join this conversation
  // to it. An interactive conversation has no local stream Orbit can verify, so its name stays pending
  // (unsupported-evidence); see lib/session-names.mjs and docs/PROVIDERS.md.
  try {
    const namesPath = fileURLToPath(new URL('../../../../lib/session-names.mjs', import.meta.url));
    if (session && existsSync(namesPath)) {
      const { sessionStartIdentity } = await import(pathToFileURL(namesPath).href);
      const identity = await sessionStartIdentity({ provider: 'antigravity', nativeId: session, cwd, source: payload.source ?? null, env: process.env });
      if (identity?.context) messages.push(identity.context);
    }
  } catch { /* non-blocking */ }
}

if (messages.length) {
  process.stdout.write(`${JSON.stringify({ injectSteps: [{ systemMessage: { systemMessage: messages.join('\n\n') } }] })}\n`);
} else {
  process.stdout.write('{}\n');
}
process.exit(0);
