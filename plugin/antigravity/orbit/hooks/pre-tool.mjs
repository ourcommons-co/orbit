#!/usr/bin/env node
// pre-tool.mjs: Antigravity PreToolUse hook — installed-copy guard, Orbit rule-bypass guard,
// and .codex/{hooks.json,rules/*.rules} project control enforcement.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { copyHolding, installedCopies, resolvePath } from '../../../lib/installed.mjs';
import { logEvent } from '../../../lib/yolo-log.mjs';
import { logRefusal } from '../../../lib/guard-log.mjs';
import { context, judge } from '../../../lib/rule-guard.mjs';
import { judgePm, PM_READ_TOOLS } from '../../../lib/pm-guard.mjs';
import { CONFIG_FILE, mainCheckout } from '../../../lib/config.mjs';
import { evaluateCodexCommand, evaluateCodexFileEdit } from '../../../../lib/router/codex-controls.mjs';

const deny = (reason) => {
  process.stdout.write(`${JSON.stringify({ decision: 'deny', reason })}\n`);
  process.exit(0);
};

let input;
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); }
catch { deny('BLOCKED: Antigravity PreToolUse hook could not parse its input'); }
if (!input || typeof input !== 'object' || Array.isArray(input)) {
  deny('BLOCKED: invalid PreToolUse hook input');
}

const cwd = input.cwd || input.workspacePaths?.[0] || process.cwd();
const tool = input.toolCall?.name || '';
const args = input.toolCall?.args || {};
const session = input.conversationId || 'antigravity';

const WRITE_TOOLS = new Set(['write_file', 'write_to_file']);
const EDIT_TOOLS = new Set(['write_file', 'edit_file', 'write_to_file', 'replace_file_content', 'multi_replace_file_content']);
const targetPath = (a) => a.Path || a.TargetFile || a.file_path || a.AbsolutePath || '';

// 0. Orbit PM session guard (active only when ORBIT_SESSION_ROLE === 'pm')
if (process.env.ORBIT_SESSION_ROLE === 'pm') {
  try {
    const t = targetPath(args);
    const pmReason = judgePm({
      tool,
      targets: EDIT_TOOLS.has(tool) && t ? [String(t)] : [],
      readPath: PM_READ_TOOLS.has(tool) ? String(t) : '',
      command: tool === 'run_command' ? String(args.CommandLine ?? '') : '',
      cwd,
      // Scopes plan-artifact writes to this conversation's own brain/<conversationId>/ folder (pm-guard.mjs).
      conversationId: typeof input.conversationId === 'string' ? input.conversationId : null,
    });
    if (pmReason) deny(`BLOCKED: ${pmReason}`);
  } catch (e) { deny(`BLOCKED: Orbit PM guard failed (${e?.message ?? e}).`); }
}

// Fast exit for non-mutating tools (avoids spawning git in mainCheckout on read_file/grep/list_dir/etc.).
if (tool !== 'run_command' && !EDIT_TOOLS.has(tool)) {
  process.stdout.write('{"decision":"allow"}\n');
  process.exit(0);
}

// 1. Installed-copy guard on file edits (every session on the machine)
if (EDIT_TOOLS.has(tool)) {
  const target = targetPath(args);
  if (target) {
    try {
      const copies = installedCopies();
      if (copies.length) {
        const resolved = resolvePath(target, cwd);
        const copy = copyHolding(resolved, copies);
        if (copy) deny(`BLOCKED: ${resolved} is in ${copy}, the installed copy of Orbit. Make changes in a dev copy on a branch instead.`);
      }
    } catch (e) { deny(`BLOCKED: ${e.message}`); }
  }
}

// 2. Orbit rule-bypass guard (in adopted repositories)
const main = mainCheckout(cwd);
if (main && existsSync(join(main, CONFIG_FILE))) {
  try {
    let mapped = null;
    if (tool === 'run_command') {
      mapped = { tool_name: 'Bash', tool_input: { command: String(args.CommandLine ?? '') }, cwd, session_id: session };
    } else if (EDIT_TOOLS.has(tool)) {
      mapped = { tool_name: WRITE_TOOLS.has(tool) ? 'Write' : 'Edit', tool_input: { file_path: targetPath(args) }, cwd, session_id: session };
    }
    if (mapped) {
      const ctx = context({ cwd, session });
      const reason = judge(mapped, ctx);
      const merging = mapped.tool_name === 'Bash' && /\bgh\s+pr\s+merge\b/.test(mapped.tool_input.command);
      const here = reason || merging ? ctx.at(cwd) : null;
      if (reason) {
        if (here?.yolo) logEvent(here.name, 'refused', { session, tool: mapped.tool_name, reason, command: mapped.tool_input.command ?? mapped.tool_input.file_path });
        logRefusal(here?.name ?? 'unknown', { session, tool: mapped.tool_name, reason, command: mapped.tool_input.command ?? mapped.tool_input.file_path, yolo: Boolean(here?.yolo), harness: 'antigravity' });
        deny(`BLOCKED: ${reason} (Orbit's rule-bypass guard).`);
      }
      if (merging && here?.yolo) logEvent(here.name, 'merged', { session, command: mapped.tool_input.command });
    }
  } catch (e) {
    deny(`BLOCKED: Orbit rule-bypass guard failed (${e?.message ?? e}).`);
  }
}

// 3. Project .codex controls bridge (in any project with .codex/hooks.json or .codex/rules/*.rules)
if (tool === 'run_command') {
  try {
    const verdict = evaluateCodexCommand(cwd, String(args.CommandLine ?? ''), { sessionId: session });
    if (verdict.decision === 'deny') deny(verdict.reason);
  } catch (e) {
    deny(`BLOCKED: project .codex control check failed (${e?.message ?? e}).`);
  }
} else if (EDIT_TOOLS.has(tool)) {
  try {
    const filePath = String(targetPath(args));
    const content = WRITE_TOOLS.has(tool)
      ? String(args.Content ?? args.CodeContent ?? '')
      : tool === 'edit_file'
        ? String(args.Replacement ?? '')
        : Array.isArray(args.ReplacementChunks)
          ? args.ReplacementChunks.map(c => String(c?.ReplacementContent ?? '')).join('\n')
          : String(args.ReplacementContent ?? '');
    const verdict = evaluateCodexFileEdit(cwd, {
      toolName: WRITE_TOOLS.has(tool) ? 'Write' : 'Edit',
      filePath,
      content,
    }, { sessionId: session });
    if (verdict.decision === 'deny') deny(verdict.reason);
  } catch (e) {
    deny(`BLOCKED: project .codex control check failed (${e?.message ?? e}).`);
  }
}

process.stdout.write('{"decision":"allow"}\n');
process.exit(0);
