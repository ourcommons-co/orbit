#!/usr/bin/env node
// pre-tool.mjs: Antigravity PreToolUse hook — installed-copy guard, Orbit rule-bypass guard,
// and .codex/{hooks.json,rules/*.rules} project control enforcement.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { copyHolding, installedCopies, resolvePath } from '../../../lib/installed.mjs';
import { context, judge } from '../../../lib/rule-guard.mjs';
import { claudePid } from '../../../lib/worktree-owner.mjs';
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

const EDIT_TOOLS = new Set(['write_to_file', 'replace_file_content', 'multi_replace_file_content']);

// 1. Installed-copy guard on file edits (every session on the machine)
if (EDIT_TOOLS.has(tool)) {
  const target = args.TargetFile || args.file_path;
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
      mapped = { tool_name: 'Edit', tool_input: { file_path: args.TargetFile || args.file_path || '' }, cwd, session_id: session };
    }
    if (mapped) {
      const ctx = context({ cwd, session, pid: claudePid });
      const reason = judge(mapped, ctx);
      if (reason) deny(`BLOCKED: ${reason} (Orbit's rule-bypass guard).`);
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
    const filePath = String(args.TargetFile || args.file_path || '');
    const content = tool === 'write_to_file'
      ? String(args.CodeContent ?? '')
      : Array.isArray(args.ReplacementChunks)
        ? args.ReplacementChunks.map(c => String(c?.ReplacementContent ?? '')).join('\n')
        : String(args.ReplacementContent ?? '');
    const verdict = evaluateCodexFileEdit(cwd, {
      toolName: tool === 'write_to_file' ? 'Write' : 'Edit',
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
