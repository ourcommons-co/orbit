// codex-controls.mjs: validates and enforces .codex/{hooks.json,rules/*.rules} for Antigravity turns.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { segments } from '../../plugin/lib/rule-guard.mjs';

const SUPPORTED_HOOK_EVENTS = new Set(['PreToolUse']);
const ALLOWED_DECISIONS = new Set(['forbidden', 'prompt', 'allow']);
const ALLOWED_RULE_KEYS = new Set(['pattern', 'decision', 'justification', 'match', 'not_match']);
const ALLOWED_AGENTS_CONFIG_KEYS = new Set(['max_threads', 'max_depth', 'interrupt_message']);
const ALLOWED_MCP_SERVER_KEYS = new Set(['command', 'args', 'env_vars', 'url', 'enabled', 'startup_timeout_sec', 'tool_timeout_sec']);
const ALLOWED_AGENT_ROLE_KEYS = new Set(['name', 'description', 'sandbox_mode', 'developer_instructions', 'model', 'model_reasoning_effort']);
const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/;
const DECLARE_OR_WRAPPER = new Set(['export', 'env', 'declare', 'typeset', 'local', 'readonly', 'command', 'time', 'nohup', 'exec', 'timeout']);

/** Parse a Starlark string literal starting at `pos`; returns { value, next }. */
function parseString(src, pos) {
  const quote = src[pos];
  if (quote !== '"' && quote !== "'") throw new Error('expected string literal');
  let out = '', i = pos + 1;
  while (i < src.length) {
    const c = src[i++];
    if (c === quote) return { value: out, next: i };
    if (c === '\\') {
      if (i >= src.length) throw new Error('unterminated escape in string');
      const esc = src[i++];
      out += { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', "'": "'" }[esc] ?? esc;
    } else {
      out += c;
    }
  }
  throw new Error('unterminated string literal');
}

function skipWsAndComments(src, pos) {
  let i = pos;
  while (i < src.length) {
    if (/\s/.test(src[i])) { i++; continue; }
    if (src[i] === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    break;
  }
  return i;
}

function parseValue(src, pos) {
  let i = skipWsAndComments(src, pos);
  if (src[i] === '"' || src[i] === "'") return parseString(src, i);
  if (src[i] === '[') {
    i++;
    const items = [];
    while (true) {
      i = skipWsAndComments(src, i);
      if (i >= src.length) throw new Error('unterminated list');
      if (src[i] === ']') return { value: items, next: i + 1 };
      const item = parseValue(src, i);
      items.push(item.value);
      i = skipWsAndComments(src, item.next);
      if (src[i] === ',') { i++; continue; }
      if (src[i] === ']') return { value: items, next: i + 1 };
      throw new Error('expected comma or ] in list');
    }
  }
  throw new Error(`unsupported Starlark expression near ${JSON.stringify(src.slice(i, i + 20))}`);
}

/**
 * Parse a `.codex/rules/*.rules` file consisting strictly of `prefix_rule(...)` statements.
 * Throws naming the untranslatable construct when anything else appears.
 */
export function parseCodexRules(text, name = 'rules.rules') {
  const src = String(text ?? ''), rules = [];
  let i = 0;
  while ((i = skipWsAndComments(src, i)) < src.length) {
    if (!src.startsWith('prefix_rule', i)) {
      throw new Error(`Antigravity cannot enforce .codex/${name}: unsupported rule statement near ${JSON.stringify(src.slice(i, i + 24))}`);
    }
    i = skipWsAndComments(src, i + 'prefix_rule'.length);
    if (src[i] !== '(') throw new Error(`Antigravity cannot enforce .codex/${name}: expected '(' after prefix_rule`);
    i++;
    const rule = {};
    while (true) {
      i = skipWsAndComments(src, i);
      if (i >= src.length) throw new Error(`Antigravity cannot enforce .codex/${name}: unterminated prefix_rule`);
      if (src[i] === ')') { i++; break; }
      const m = /^([A-Za-z_][A-Za-z0-9_]*)/.exec(src.slice(i)); // safety-allow: regular-expression match
      if (!m) throw new Error(`Antigravity cannot enforce .codex/${name}: expected keyword argument`);
      const key = m[1];
      if (!ALLOWED_RULE_KEYS.has(key)) throw new Error(`Antigravity cannot enforce .codex/${name}: unsupported argument ${key}`);
      i = skipWsAndComments(src, i + key.length);
      if (src[i] !== '=') throw new Error(`Antigravity cannot enforce .codex/${name}: expected '=' after ${key}`);
      let parsed;
      try { parsed = parseValue(src, i + 1); }
      catch (e) { throw new Error(`Antigravity cannot enforce .codex/${name}: ${e.message}`); }
      rule[key] = parsed.value;
      i = skipWsAndComments(src, parsed.next);
      if (src[i] === ',') { i++; continue; }
      if (src[i] === ')') { i++; break; }
      throw new Error(`Antigravity cannot enforce .codex/${name}: expected ',' or ')'`);
    }
    if (!Array.isArray(rule.pattern) || !rule.pattern.length || !rule.pattern.every(p => typeof p === 'string' || (Array.isArray(p) && p.length && p.every(x => typeof x === 'string')))) {
      throw new Error(`Antigravity cannot enforce .codex/${name}: untranslatable pattern`);
    }
    if (!ALLOWED_DECISIONS.has(rule.decision)) {
      throw new Error(`Antigravity cannot enforce .codex/${name}: unsupported decision ${JSON.stringify(rule.decision)}`);
    }
    rules.push(rule);
  }
  return rules;
}

/**
 * Minimal fail-closed TOML structural scanner for Codex metadata files.
 * Yields `{ section, key, value }` entries and throws on malformed multi-line strings/arrays or syntax.
 */
function scanTomlEntries(text, label) {
  const src = String(text ?? '');
  const entries = [];
  let section = '', i = 0;
  const skipSpaces = () => { while (i < src.length && (src[i] === ' ' || src[i] === '\t' || src[i] === '\r')) i++; };
  const skipWsAndComments = () => {
    while (i < src.length) {
      if (src[i] === ' ' || src[i] === '\t' || src[i] === '\r' || src[i] === '\n') { i++; continue; }
      if (src[i] === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
      break;
    }
  };
  const readValue = () => {
    skipSpaces();
    if (i >= src.length || src[i] === '\n' || src[i] === '#') throw new Error(`Antigravity cannot enforce project control ${label}: missing value`);
    const start = i;
    if (src.startsWith('"""', i) || src.startsWith("'''", i)) {
      const delim = src.slice(i, i + 3);
      i += 3;
      while (i < src.length) {
        if (delim === '"""' && src[i] === '\\') { i += 2; continue; }
        if (src.startsWith(delim, i)) { i += 3; return src.slice(start, i); }
        i++;
      }
      throw new Error(`Antigravity cannot enforce project control ${label}: unterminated multi-line string`);
    }
    if (src[i] === '"' || src[i] === "'") {
      const q = src[i++];
      while (i < src.length && src[i] !== '\n') {
        if (q === '"' && src[i] === '\\') { i += 2; continue; }
        if (src[i] === q) { i++; return src.slice(start, i); }
        i++;
      }
      throw new Error(`Antigravity cannot enforce project control ${label}: unterminated string`);
    }
    if (src[i] === '[') {
      let depth = 0;
      while (i < src.length) {
        if (src[i] === '"' || src[i] === "'") {
          const q = src[i++];
          while (i < src.length && src[i] !== q) { if (q === '"' && src[i] === '\\') i += 2; else i++; }
          if (i >= src.length) throw new Error(`Antigravity cannot enforce project control ${label}: unterminated string in array`);
          i++;
          continue;
        }
        if (src[i] === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
        if (src[i] === '[') depth++;
        else if (src[i] === ']') { depth--; i++; if (depth === 0) return src.slice(start, i); continue; }
        i++;
      }
      throw new Error(`Antigravity cannot enforce project control ${label}: unterminated array`);
    }
    while (i < src.length && src[i] !== '\n' && src[i] !== '#') i++;
    return src.slice(start, i).trim();
  };

  while (true) {
    skipWsAndComments();
    if (i >= src.length) break;
    if (src[i] === '[') {
      const end = src.indexOf('\n', i);
      const rawLine = (end === -1 ? src.slice(i) : src.slice(i, end)).replace(/#.*$/, '').trim();
      const sec = /^\[([A-Za-z0-9_."'-]+)\]$/.exec(rawLine); // safety-allow: regular-expression match
      if (!sec) throw new Error(`Antigravity cannot enforce project control ${label} (${rawLine})`);
      section = sec[1];
      i = end === -1 ? src.length : end + 1;
      continue;
    }
    const keyMatch = /^([A-Za-z0-9_.-]+)\s*=/.exec(src.slice(i)); // safety-allow: regular-expression match
    if (!keyMatch) {
      const end = src.indexOf('\n', i);
      const snippet = (end === -1 ? src.slice(i) : src.slice(i, end)).trim();
      throw new Error(`Antigravity cannot enforce project control ${label} (${snippet})`);
    }
    const key = keyMatch[1];
    i += keyMatch[0].length;
    const value = readValue();
    skipSpaces();
    if (i < src.length && src[i] === '#') { while (i < src.length && src[i] !== '\n') i++; }
    if (i < src.length && src[i] !== '\n') throw new Error(`Antigravity cannot enforce project control ${label} (${key})`);
    entries.push({ section, key, value });
  }
  return entries;
}

/** Validate `.codex/config.toml`: `[features] hooks`, declarative `[agents]` and `[mcp_servers.<name>]` are admitted; everything else refuses. */
function inspectCodexConfigToml(text) {
  const entries = scanTomlEntries(text, '.codex/config.toml');
  for (const { section, key, value } of entries) {
    if (section === 'features') {
      if (key !== 'hooks' || !/^(true|false)$/.test(value)) {
        throw new Error(`Antigravity cannot enforce project control .codex/config.toml (${key})`);
      }
    } else if (section === 'agents') {
      if (!ALLOWED_AGENTS_CONFIG_KEYS.has(key)) {
        throw new Error(`Antigravity cannot enforce project control .codex/config.toml ([agents].${key})`);
      }
    } else if (/^mcp_servers\.("[^"]+"|[A-Za-z0-9_-]+)$/.test(section)) {
      if (!ALLOWED_MCP_SERVER_KEYS.has(key)) {
        throw new Error(`Antigravity cannot enforce project control .codex/config.toml ([${section}].${key})`);
      }
    } else {
      throw new Error(`Antigravity cannot enforce project control .codex/config.toml (${section ? `[${section}]` : key})`);
    }
  }
}

/** Validate a declarative `.codex/agents/*.toml` Codex sub-agent persona file. */
function inspectCodexAgentToml(text, name) {
  const entries = scanTomlEntries(text, `.codex/${name}`);
  for (const { section, key } of entries) {
    if (section || !ALLOWED_AGENT_ROLE_KEYS.has(key)) {
      throw new Error(`Antigravity cannot enforce project control .codex/${name} (${section ? `[${section}]` : key})`);
    }
  }
}

/**
 * Inspect all `.codex/` control files in `main` (and `cwd`) for Antigravity enforcement.
 * Throws naming any control file, event, or rule Antigravity cannot enforce.
 */
export function inspectCodexControlsForAntigravity(main, controls) {
  for (const name of controls) {
    const file = join(main, '.codex', name);
    if (name === 'config.toml') {
      inspectCodexConfigToml(readFileSync(file, 'utf8'));
    } else if (name === 'hooks.json') {
      let parsed;
      try { parsed = JSON.parse(readFileSync(file, 'utf8')); }
      catch (e) { throw new Error(`Antigravity cannot enforce .codex/hooks.json: ${e.message}`); }
      const hooks = parsed?.hooks;
      if (!hooks || typeof hooks !== 'object' || Array.isArray(hooks)) {
        throw new Error('Antigravity cannot enforce .codex/hooks.json: invalid hooks object');
      }
      for (const [event, groups] of Object.entries(hooks)) {
        if (!SUPPORTED_HOOK_EVENTS.has(event)) {
          throw new Error(`Antigravity cannot enforce .codex/hooks.json event ${event}`);
        }
        if (!Array.isArray(groups)) throw new Error(`Antigravity cannot enforce .codex/hooks.json event ${event}`);
        for (const group of groups) {
          if (group?.matcher) {
            try { new RegExp(group.matcher); }
            catch { throw new Error(`Antigravity cannot enforce .codex/hooks.json matcher ${group.matcher}`); }
          }
          for (const handler of group?.hooks ?? []) {
            if (handler?.type !== 'command' || typeof handler.command !== 'string' || !handler.command.trim()) {
              throw new Error(`Antigravity cannot enforce .codex/hooks.json ${event} handler`);
            }
          }
        }
      }
    } else if (name.startsWith('rules/') && name.endsWith('.rules')) {
      parseCodexRules(readFileSync(file, 'utf8'), name);
    } else if (name.startsWith('hooks/')) {
      // Hook helper scripts invoked by .codex/hooks.json; drift against main is checked by requireProjectGuards.
    } else if (name.startsWith('agents/') && name.endsWith('.toml')) {
      inspectCodexAgentToml(readFileSync(file, 'utf8'), name);
    } else {
      throw new Error(`Antigravity cannot enforce project control .codex/${name}`);
    }
  }
}

function stripCommandPrefix(words) {
  let k = 0, opts = false;
  while (k < words.length) {
    const x = words[k];
    if (ASSIGN.test(x)) { k++; }
    else if (x === 'env') {
      k++;
      while (words[k]?.startsWith('-')) k += ['-u', '--unset', '-C', '--chdir', '-S', '--split-string', '-P'].includes(words[k]) ? 2 : 1;
      opts = false;
    } else if (DECLARE_OR_WRAPPER.has(x)) {
      if (x === 'timeout') {
        k++;
        while (words[k]?.startsWith('-')) k += ['-s', '-k', '--signal', '--kill-after'].includes(words[k]) ? 2 : 1;
        k++;
        opts = false;
      } else { opts = true; k++; }
    } else if (opts && x.startsWith('-')) { k++; }
    else break;
  }
  return words.slice(k);
}

function matchPattern(words, pattern) {
  if (words.length < pattern.length) return false;
  for (let i = 0; i < pattern.length; i++) {
    const p = pattern[i], w = i === 0 ? basename(words[i]) : words[i];
    if (Array.isArray(p)) { if (!p.includes(w) && !p.includes(words[i])) return false; }
    else if (w !== p && words[i] !== p) return false;
  }
  return true;
}

function runPreToolUseHooks(cwd, { toolName, toolInput, env = process.env, sessionId = 'antigravity', spawn = spawnSync }) {
  const hooksFile = join(cwd, '.codex', 'hooks.json');
  if (!existsSync(hooksFile)) return { decision: 'allow' };
  let parsed;
  try { parsed = JSON.parse(readFileSync(hooksFile, 'utf8')); }
  catch (e) { return { decision: 'deny', reason: `Invalid .codex/hooks.json: ${e.message}` }; }
  const groups = parsed?.hooks?.PreToolUse ?? [];
  for (const group of groups) {
    if (group?.matcher && group.matcher !== '*' && !new RegExp(group.matcher).test(toolName)) continue;
    for (const handler of group?.hooks ?? []) {
      if (handler?.type !== 'command' || !handler.command) continue;
      const payload = JSON.stringify({
        session_id: sessionId,
        cwd,
        hook_event_name: 'PreToolUse',
        tool_name: toolName,
        tool_input: toolInput,
      });
      const r = spawn('sh', ['-c', handler.command], {
        cwd, env, input: payload, encoding: 'utf8',
        timeout: (Number.isFinite(handler.timeout) ? handler.timeout : 30) * 1000,
      });
      let outJson = null;
      try { outJson = JSON.parse((r.stdout ?? '').trim() || 'null'); } catch { /* plain stdout */ }
      const jsonDecision = outJson?.hookSpecificOutput?.permissionDecision ?? outJson?.decision;
      if (r.error || r.status !== 0 || jsonDecision === 'deny' || jsonDecision === 'block' || outJson?.continue === false) {
        const reason = (r.stderr ?? '').trim()
          || outJson?.hookSpecificOutput?.permissionDecisionReason
          || outJson?.reason
          || outJson?.stopReason
          || r.error?.message
          || `Blocked by .codex/hooks.json PreToolUse hook (exit ${r.status})`;
        return { decision: 'deny', reason };
      }
    }
  }
  return { decision: 'allow' };
}

/**
 * Evaluate a shell command against `.codex/rules/*.rules` and `.codex/hooks.json` (`PreToolUse`) in `cwd`.
 * Returns `{ decision: 'allow' }` or `{ decision: 'deny', reason }`.
 */
export function evaluateCodexCommand(cwd, command, { env = process.env, sessionId = 'antigravity', spawn = spawnSync } = {}) {
  const codexDir = join(cwd, '.codex');
  if (!existsSync(codexDir)) return { decision: 'allow' };
  const rulesDir = join(codexDir, 'rules');
  if (existsSync(rulesDir)) {
    const ruleFiles = readdirSync(rulesDir, { recursive: true }).filter(f => String(f).endsWith('.rules'));
    const allRules = [];
    for (const rel of ruleFiles) {
      const full = join(rulesDir, rel);
      if (statSync(full).isFile()) allRules.push(...parseCodexRules(readFileSync(full, 'utf8'), `rules/${rel}`));
    }
    if (allRules.length) {
      for (const seg of segments(String(command ?? ''))) {
        const words = stripCommandPrefix(seg);
        if (!words.length) continue;
        for (const rule of allRules) {
          if (rule.decision === 'allow') continue;
          if (matchPattern(words, rule.pattern)) {
            return { decision: 'deny', reason: rule.justification || `Blocked by .codex/rules (${rule.decision}): ${words.slice(0, rule.pattern.length).join(' ')}` };
          }
        }
      }
    }
  }
  return runPreToolUseHooks(cwd, {
    toolName: 'Bash',
    toolInput: { command: String(command ?? '') },
    env,
    sessionId,
    spawn,
  });
}

/**
 * Evaluate a file write/edit against `.codex/hooks.json` (`PreToolUse` matching `Edit` or `Write`) in `cwd`.
 * Returns `{ decision: 'allow' }` or `{ decision: 'deny', reason }`.
 */
export function evaluateCodexFileEdit(cwd, { toolName = 'Edit', filePath = '', content = '' } = {}, { env = process.env, sessionId = 'antigravity', spawn = spawnSync } = {}) {
  const codexDir = join(cwd, '.codex');
  if (!existsSync(codexDir)) return { decision: 'allow' };
  return runPreToolUseHooks(cwd, {
    toolName: toolName === 'Write' ? 'Write' : 'Edit',
    toolInput: { file_path: String(filePath ?? ''), content: String(content ?? '') },
    env,
    sessionId,
    spawn,
  });
}
