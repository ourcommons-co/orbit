#!/usr/bin/env node
// One managed Stop response: compose YOLO correction and inbox before emitting JSON.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { autonomy } from '../../plugin/lib/autonomy.mjs';
import { askingInProse, DENY, isHeadless, STOP_REASON } from '../../plugin/lib/yolo-asks.mjs';
import { logEvent } from '../../plugin/lib/yolo-log.mjs';
import { inboxOutput } from './inbox.mjs';

// Codex rollouts wrap assistant messages in response_item, unlike Claude transcripts.
function lastAssistantText(file) {
  let lines;
  try { lines = readFileSync(file, 'utf8').split('\n'); } catch { return ''; }
  for (let i = lines.length - 1; i >= 0; i--) {
    let e; try { e = JSON.parse(lines[i]); } catch { continue; }
    const p = e?.type === 'response_item' ? e.payload : null;
    if (p?.type !== 'message' || p.role !== 'assistant' || !Array.isArray(p.content)) continue;
    const text = p.content.filter((c) => c?.type === 'output_text' && typeof c.text === 'string').map((c) => c.text).join('\n').trim();
    if (text) return text;
  }
  return '';
}

// Only CLI exec and TUI have live qualification. Unknown/IDE sources retain inbox only.
function qualifiedSurface(input) {
  try {
    const first = JSON.parse(readFileSync(input.transcript_path, 'utf8').split('\n', 1)[0]);
    return first?.type === 'session_meta' && ['exec', 'cli'].includes(first.payload?.source)
      && first.payload?.id === input.session_id;
  } catch { return false; }
}

export function guardReason(input) {
  if (!input || input.hook_event_name !== 'Stop' || input.stop_hook_active || input.agent_id) return '';
  if (!qualifiedSurface(input)) return '';
  const a = autonomy(input.cwd || process.cwd());
  if (!a.yolo) return '';
  const text = typeof input.last_assistant_message === 'string' ? input.last_assistant_message : lastAssistantText(input.transcript_path);
  const headless = isHeadless();
  if (!askingInProse(text, { headless })) return '';
  if (a.role === 'scoping' && !headless) {
    logEvent(a.name, 'stop-allowed', { session: input.session_id, role: a.role, text: text.slice(-300) });
    return '';
  }
  logEvent(a.name, 'stop-blocked', { session: input.session_id, role: a.role, text: text.slice(-300) });
  return headless ? DENY.headless : STOP_REASON;
}

export async function stopOutput(input) {
  // Escape applies to BOTH inbox paths: queued notices remain unread for the next boundary.
  if (!input || input.hook_event_name !== 'Stop' || input.stop_hook_active || input.agent_id) return null;
  const reason = guardReason(input);
  const inbox = await inboxOutput(input);
  const reasons = [reason, inbox?.reason].filter(Boolean);
  return reasons.length ? { decision: 'block', reason: reasons.join('\n\n') } : null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    const out = await stopOutput(input);
    if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
  } catch { /* malformed input or unavailable state must never prevent stopping */ }
}
