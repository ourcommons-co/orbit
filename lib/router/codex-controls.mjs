// codex-controls.mjs: validates and enforces .codex/{hooks.json,rules/*.rules} for Antigravity turns.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { segments } from '../../plugin/lib/rule-guard.mjs';

const SUPPORTED_HOOK_EVENTS = new Set(['PreToolUse']);
const ALLOWED_DECISIONS = new Set(['forbidden', 'prompt', 'allow']);
const ALLOWED_RULE_KEYS = new Set(['pattern', 'decision', 'justification', 'match', 'not_match']);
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

/** Validate `.codex/config.toml`: only `[features] hooks = true|false` is meaningful to Antigravity's bridge. */
function inspectCodexConfigToml(text) {
  let section = '';
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const sec = /^\[([A-Za-z0-9_.-]+)\]$/.exec(line); // safety-allow: regular-expression match
    if (sec) {
      section = sec[1];
      if (section !== 'features') throw new Error(`Antigravity cannot enforce project control .codex/config.toml ([${section}])`);
      continue;
    }
    const kv = /^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/.exec(line); // safety-allow: regular-expression match
    if (!kv || section !== 'features' || kv[1] !== 'hooks' || !/^(true|false)$/.test(kv[2].trim())) {
      throw new Error(`Antigravity cannot enforce project control .codex/config.toml (${kv?.[1] ?? line})`);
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
  const hooksFile = join(codexDir, 'hooks.json');
  if (existsSync(hooksFile)) {
    let parsed;
    try { parsed = JSON.parse(readFileSync(hooksFile, 'utf8')); }
    catch (e) { return { decision: 'deny', reason: `Invalid .codex/hooks.json: ${e.message}` }; }
    const groups = parsed?.hooks?.PreToolUse ?? [];
    for (const group of groups) {
      if (group?.matcher && group.matcher !== '*' && !new RegExp(group.matcher).test('Bash')) continue;
      for (const handler of group?.hooks ?? []) {
        if (handler?.type !== 'command' || !handler.command) continue;
        const payload = JSON.stringify({
          session_id: sessionId,
          cwd,
          hook_event_name: 'PreToolUse',
          tool_name: 'Bash',
          tool_input: { command: String(command ?? '') },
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
  }
  return { decision: 'allow' };
}
