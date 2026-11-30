// Provider-aware labels shared by WORKTREES, BACKLOG and the shell navigation messages.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isMain } from '../lib/is-main.mjs';
import { isHarness } from '../chain/harnesses.mjs';

export function backgroundLabel(tool) {
  if (tool === 'claude') return 'background Claude session · Agent View (claude agents) · ⌘2';
  if (tool === 'codex') return 'Codex background (codex agents)';
  if (tool === 'mirror') return 'Mirror background (orbit dispatch status)';
  if (tool === 'antigravity') return 'Antigravity background (orbit dispatch status)';
  if (tool === 'chain') return 'background chain (orbit status)';
  return 'background session (provider unknown)';
}

/** Map of resolved worktree path -> latest headless origin label, read in a single directory pass. */
export function headlessOrigins(state) {
  const root = join(state, 'dispatch');
  let entries;
  try { entries = readdirSync(root, { withFileTypes: true }); } catch { return new Map(); }
  const latest = new Map();
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const run = JSON.parse(readFileSync(join(root, entry.name, 'run.json'), 'utf8'));
      if (typeof run?.worktree !== 'string') continue;
      const key = resolve(run.worktree);
      const started = String(run.started ?? '');
      const prev = latest.get(key);
      if (!prev || started.localeCompare(prev.started) > 0) latest.set(key, { started, provider: run.provider });
    } catch { /* Missing, malformed or concurrently removed records cannot identify a provider. */ }
  }
  const out = new Map();
  for (const [key, { provider }] of latest) {
    out.set(key, isHarness(provider) ? `${provider} headless` : 'headless unknown');
  }
  return out;
}

/** Latest recorded headless launch for this exact worktree. Never probe providers or infer one from its path. */
export function headlessOrigin(state, worktree) {
  return headlessOrigins(state).get(resolve(worktree)) ?? '';
}

if (isMain(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'background') console.log(backgroundLabel(args[0]));
  else if (command === 'origin') console.log(headlessOrigin(args[0], args[1]));
  else if (command === 'origins') {
    for (const [wt, label] of headlessOrigins(args[0])) console.log(`${wt}\t${label}`);
  } else { console.error('usage: agent_labels.mjs background <tool> | origin <state> <worktree> | origins <state>'); process.exitCode = 1; }
}
