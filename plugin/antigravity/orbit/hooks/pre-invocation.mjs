#!/usr/bin/env node
// pre-invocation.mjs: Antigravity PreInvocation hook — delivers unread Orbit inbox notices before each model call.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installedCopies } from '../../../lib/installed.mjs';

if (!process.env.ORBIT_DISPATCH_RUN || !process.env.ORBIT_STATE_DIR) {
  process.stdout.write('{}\n');
  process.exit(0);
}

const ADAPTER = join('lib', 'inbox.mjs');
try {
  let payload;
  try { payload = JSON.parse(readFileSync(0, 'utf8') || 'null'); } catch { payload = null; }
  const local = fileURLToPath(new URL(`../../../../${ADAPTER}`, import.meta.url));
  let file = existsSync(local) ? local : null;
  if (!file) {
    try { file = installedCopies().map(c => join(c, ADAPTER)).find(p => existsSync(p)) ?? null; } catch { /* none */ }
  }
  if (!file || !payload) {
    process.stdout.write('{}\n');
    process.exit(0);
  }
  const { handleInboxHook } = await import(pathToFileURL(file).href);
  const out = handleInboxHook({ ...payload, hook_event_name: 'PreInvocation' });
  const text = out?.hookSpecificOutput?.additionalContext;
  if (text) {
    process.stdout.write(`${JSON.stringify({ injectSteps: [{ systemMessage: { systemMessage: text } }] })}\n`);
  } else {
    if (out?.error) process.stderr.write(`inbox-delivery: ${out.error}\n`);
    process.stdout.write('{}\n');
  }
} catch {
  process.stdout.write('{}\n');
}
process.exit(0);
