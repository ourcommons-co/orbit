#!/usr/bin/env node
// inbox.mjs: Codex PostToolUse and Stop hook (installed in ~/.codex/hooks.json by lib/codex-hooks.mjs).
// Delivers unread Orbit run-inbox notices to headless Codex dispatches; exits immediately in all other sessions.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (!process.env.ORBIT_DISPATCH_RUN || !process.env.ORBIT_STATE_DIR) process.exit(0);

try {
  let payload;
  try { payload = JSON.parse(readFileSync(0, 'utf8') || 'null'); } catch { process.exit(0); }
  if (!payload) process.exit(0);
  const adapterPath = fileURLToPath(new URL('../../lib/inbox.mjs', import.meta.url));
  if (!existsSync(adapterPath)) process.exit(0);
  const { handleInboxHook } = await import(pathToFileURL(adapterPath).href);
  const out = handleInboxHook(payload);
  if (out?.error) process.stderr.write(`inbox-delivery: ${out.error}\n`);
  else if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
} catch { /* never block */ }
process.exit(0);
