#!/usr/bin/env node
// PostToolUse entrypoint; Stop calls inboxOutput through the single composed stop-guard.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export async function inboxOutput(payload) {
  if (!payload || !['PostToolUse', 'Stop'].includes(payload.hook_event_name) || payload.agent_id) return null;
  if (payload.hook_event_name === 'Stop' && payload.stop_hook_active) return null;
  const isDispatch = Boolean(process.env.ORBIT_DISPATCH_RUN && process.env.ORBIT_STATE_DIR);
  const isPm = process.env.ORBIT_SESSION_ROLE === 'pm' && Boolean(process.env.ORBIT_MAIN);
  if (!isDispatch && !isPm) return null;
  try {
    if (isPm) {
      const pmPath = fileURLToPath(new URL('../../lib/pm-notices.mjs', import.meta.url));
      if (!existsSync(pmPath)) return null;
      const { consumePmNotices, formatPmNotices } = await import(pathToFileURL(pmPath).href);
      const notices = consumePmNotices(process.env.ORBIT_MAIN, { session: payload.session_id || 'pm-codex' });
      const text = formatPmNotices(notices);
      if (!text) return null;
      const event = payload.hook_event_name;
      return event === 'Stop'
        ? { decision: 'block', reason: text }
        : { hookSpecificOutput: { hookEventName: event, additionalContext: text } };
    }
    const adapterPath = fileURLToPath(new URL('../../lib/inbox.mjs', import.meta.url));
    if (!existsSync(adapterPath)) return null;
    const { handleInboxHook } = await import(pathToFileURL(adapterPath).href);
    const out = handleInboxHook(payload);
    if (out?.error) { process.stderr.write(`inbox-delivery: ${out.error}\n`); return null; }
    return out;
  } catch { return null; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const out = await inboxOutput(JSON.parse(readFileSync(0, 'utf8')));
    if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
  } catch { /* never block */ }
}
