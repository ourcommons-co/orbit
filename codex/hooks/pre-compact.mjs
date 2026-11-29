#!/usr/bin/env node
// pre-compact.mjs: Codex PreCompact hook (installed in ~/.codex/hooks.json by lib/codex-hooks.mjs).
// Writes .orbit/checkpoint.md (Pinned pack rules + latest state record) before compaction so the post-compact
// SessionStart injects it instead of relying on compaction summaries. Never blocks.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

try {
  let payload;
  try { payload = JSON.parse(readFileSync(0, 'utf8') || 'null'); } catch { process.exit(0); }
  if (!payload) process.exit(0);
  const adapterPath = fileURLToPath(new URL('../../lib/pack-delivery.mjs', import.meta.url));
  if (!existsSync(adapterPath)) process.exit(0);
  const { handlePackHook } = await import(pathToFileURL(adapterPath).href);
  const out = handlePackHook({ ...payload, hook_event_name: 'PreCompact' });
  if (out?.error) process.stderr.write(`pack-delivery: ${out.error}\n`);
  else if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
} catch { /* never block */ }
process.exit(0);
