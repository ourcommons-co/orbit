#!/usr/bin/env node
// pre-tool.mjs: Codex PreToolUse hook (installed in ~/.codex/hooks.json by lib/codex-hooks.mjs).
// Enforces Orbit's installed-copy guard (every session on the machine) and rule-bypass guard (in adopted
// repositories) across both shell execution (Bash) and file edits (apply_patch, Edit, Write).
// Exits 2 with the denial reason on stderr to block execution; exits 0 to allow.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { copyHolding, installedCopies, resolvePath } from '../../plugin/lib/installed.mjs';
import { CONFIG_FILE, mainCheckout } from '../../plugin/lib/config.mjs';
import { context, judge } from '../../plugin/lib/rule-guard.mjs';
import { judgePm, PM_READ_TOOLS } from '../../plugin/lib/pm-guard.mjs';
import { codexPid, forgetLastOwner, rememberLastOwner } from '../../plugin/lib/worktree-owner.mjs';
import { logEvent } from '../../plugin/lib/yolo-log.mjs';
import { logRefusal } from '../../plugin/lib/guard-log.mjs';

const PATCH_HEADER = /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/;
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

/** Extract every target file path named in a Codex `apply_patch` payload. */
export function patchPaths(patchText) {
  if (typeof patchText !== 'string') return [];
  const out = [];
  for (const line of patchText.split(/\r?\n/)) {
    const m = PATCH_HEADER.exec(line); // safety-allow: regular-expression match
    if (m && m[1].trim()) out.push(m[1].trim());
  }
  return [...new Set(out)];
}

/** Extract target file paths from a Codex PreToolUse input payload. */
export function editTargets(input) {
  const tool = input?.tool_name;
  const ti = input?.tool_input ?? {};
  if (tool === 'apply_patch') {
    const patch = typeof ti.command === 'string' ? ti.command : typeof ti.input === 'string' ? ti.input : null;
    if (patch === null) throw new Error('unreadable apply_patch input');
    return patchPaths(patch);
  }
  if (EDIT_TOOLS.has(tool)) {
    const p = ti.file_path || ti.notebook_path;
    return p ? [String(p)] : [];
  }
  return [];
}

function block(msg) {
  process.stderr.write(`${msg}\n`);
  process.exit(2);
}

function run() {
  let input;
  try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { block('BLOCKED: Orbit Codex PreToolUse hook could not parse its input'); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) block('BLOCKED: invalid hook input');

  const cwd = input.cwd || process.cwd();
  const tool = input.tool_name || '';
  const session = input.session_id || '';

  let targets = [];
  try { targets = editTargets(input); } catch (e) { block(`BLOCKED: ${e.message}`); }

  // 0. Orbit PM session guard (active only when ORBIT_SESSION_ROLE === 'pm')
  if (process.env.ORBIT_SESSION_ROLE === 'pm') {
    let pmReason;
    try {
      const ti = input.tool_input ?? {};
      pmReason = judgePm({
        tool,
        targets,
        readPath: PM_READ_TOOLS.has(tool) ? String(ti.file_path || ti.path || '') : '',
        command: tool === 'Bash' ? String(ti.command ?? '') : '',
        cwd,
      });
    } catch (e) { block(`BLOCKED: Orbit PM guard failed (${e?.message ?? e})`); }
    if (pmReason) block(`BLOCKED: ${pmReason}`);
    if (PM_READ_TOOLS.has(tool)) process.exit(0);
  }

  // Fast exit for non-mutating / read-only tools (avoids git fork in mainCheckout).
  if (tool !== 'Bash' && !targets.length) process.exit(0);

  // 1. Installed-copy guard on file edits (every session on the machine, adopted repository or not)
  if (targets.length) {
    let copies;
    try { copies = installedCopies(); } catch { block('BLOCKED: cannot read the installed-copy registry'); }
    if (copies.length) {
      for (const target of targets) {
        let resolved;
        try { resolved = resolvePath(target, cwd); } catch (e) { block(`BLOCKED: ${e.message}`); }
        const copy = copyHolding(resolved, copies);
        if (copy) {
          block(`BLOCKED: ${resolved} is in ${copy}, the installed copy of Orbit that this machine runs. Make changes in a dev copy on a branch instead (AGENTS.md).`);
        }
      }
    }
  }

  // 2. Orbit rule-bypass guard (in adopted repositories)
  const main = mainCheckout(cwd);
  if (!main || !existsSync(join(main, CONFIG_FILE))) process.exit(0);

  let reason = null, merging = false, here = null;
  try {
    const ctx = context({ cwd, session, pid: codexPid });
    if (tool === 'Bash') {
      reason = judge(input, ctx);
      if (!reason) {
        for (const path of ctx.worktreeLocks) forgetLastOwner(path);
        for (const path of ctx.worktreeUnlocks) {
          if (!ctx.worktreeLocks.has(path)) {
            try { rememberLastOwner(path, session); } catch { /* best effort */ }
          }
        }
      }
      merging = /\bgh\s+pr\s+merge\b/.test(String(input.tool_input?.command ?? ''));
    } else if (targets.length) {
      for (const target of targets) {
        reason = judge({ tool_name: 'Edit', tool_input: { file_path: target }, cwd, session_id: session }, ctx);
        if (reason) break;
      }
    }
    here = reason || merging ? ctx.at(cwd) : null;
  } catch (e) {
    block(`BLOCKED: Orbit's rule-bypass guard failed (${e?.message ?? e}). Do not retry this another way; report it to the operator.`);
  }

  if (reason) {
    if (here?.yolo) {
      logEvent(here.name, 'refused', { session, tool, reason, command: input.tool_input?.command ?? targets[0] });
    }
    logRefusal(here?.name ?? 'unknown', { session, tool, reason, command: input.tool_input?.command ?? targets[0], yolo: Boolean(here?.yolo), harness: 'codex' });
    block(`BLOCKED: ${reason} (Orbit's rule-bypass guard). Do not retry this another way. If the task cannot be finished without it, route the task to the operator with the reason.`);
  }
  if (merging && here?.yolo) {
    logEvent(here.name, 'merged', { session, command: input.tool_input?.command });
  }
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
