#!/usr/bin/env node
// Locate activity independently of assistant usage: a new transcript is still progress.
import { statSync, openSync, closeSync } from 'node:fs';
import { claudeTranscript } from '../plugin/lib/claude-paths.mjs';
import { codexTranscript } from './codex.mjs';

const usage = 'usage: orbit chain transcript --provider <claude|codex> --session <id> [--json]';
function main(argv) {
  let provider = process.env.CHAIN_PROVIDER || 'claude', session, json = false;
  try {
    for (let i = 0; i < argv.length; i++) {
      if (argv[i] === '--provider') provider = argv[++i];
      else if (argv[i] === '--session') session = argv[++i];
      else if (argv[i] === '--json') json = true;
      else throw new Error('unknown argument');
    }
    if (!['claude', 'codex'].includes(provider) || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(session ?? '')) throw new Error('invalid provider or session');
  } catch { console.error(usage); process.exitCode = 1; return; }
  let result = null;
  try {
    if (provider === 'claude') result = claudeTranscript(session);
    else {
      const transcript = codexTranscript(session);
      const stat = statSync(transcript);
      if (stat.isFile()) {
        closeSync(openSync(transcript, 'r'));
        result = { transcript, subagents: [], changed_at: stat.mtime.toISOString() };
      }
    }
  } catch { /* missing or unreadable rollout */ }
  if (!result) { console.error('transcript: not found'); process.exitCode = 2; return; }
  result.idle_minutes = Math.round(Math.max(0, Date.now() - Date.parse(result.changed_at)) / 6000) / 10;
  console.log(json ? JSON.stringify(result) : result.transcript);
}
main(process.argv.slice(2));
