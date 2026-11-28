// Provider metadata only: no credential copying and no edits to the operator's Codex or Antigravity home.
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { writeAtomic } from '../../plugin/lib/state.mjs';
import { workerPaths } from '../antigravity-adapter.mjs';

// DeepSeek's native Responses integration schema, with Orbit's own brief instead of copied provider instructions.
// https://api-docs.deepseek.com/quick_start/agent_integrations/codex/
export function deepseekCatalogue() {
  return { models: ['deepseek-flash', 'deepseek-v4-pro'].map((slug, i) => ({
    slug, display_name: slug, description: 'DeepSeek through the Orbit Codex worker', priority: i + 1,
    prefer_websockets: false, support_verbosity: true, default_verbosity: 'low',
    apply_patch_tool_type: 'freeform', web_search_tool_type: 'text',
    input_modalities: i === 0 ? ['text', 'image'] : ['text'], supports_image_detail_original: i === 0,
    truncation_policy: { mode: 'tokens', limit: 10000 }, supports_parallel_tool_calls: true,
    tool_mode: null, experimental_supported_tools: [], multi_agent_version: 'v2', use_responses_lite: false, include_skills_usage_instructions: false,
    auto_review_model_override: null, context_window: 1048576, max_context_window: 1048576,
    effective_context_window_percent: 95, auto_compact_token_limit: null, comp_hash: '3000',
    reasoning_summary_format: 'experimental', default_reasoning_summary: 'none', default_reasoning_level: 'high',
    supported_reasoning_levels: ['none', 'low', 'high', 'max'].map(effort => ({ effort, description: `Native ${effort}` })),
    shell_type: 'shell_command', visibility: 'list', minimal_client_version: '0.144.0', supported_in_api: true,
    availability_nux: null, upgrade: null,
    model_messages: { instructions_template: 'You are a coding agent working within an Orbit launch. Follow the task brief, repository instructions and permission boundary. Preserve existing changes. Verify acceptance independently; report unknown outcomes honestly. Do not launch other agents or change your own model.' },
  })) };
}

/** Idempotent preparation, with no authorizations. A conflicting existing catalogue is never overwritten. */
export function prepareDeepseekHome({ home, check = false, env = process.env } = {}) {
  home = resolve(home ?? join(env.HOME || homedir(), '.orbit', 'router', 'workers', 'deepseek'));
  const operator = resolve(env.CODEX_HOME || join(env.HOME || homedir(), '.codex'));
  const canonical = p => existsSync(p) ? realpathSync(p) : p;
  if (canonical(home) === canonical(operator)) throw new Error('DeepSeek requires a dedicated worker home, separate from the operator Codex home');
  const file = join(home, 'models.json'), wanted = deepseekCatalogue();
  if (existsSync(file)) {
    const current = JSON.parse(readFileSync(file, 'utf8'));
    if (JSON.stringify(current) !== JSON.stringify(wanted)) {
      // Only upgrade the exact catalogue shipped before Codex required this field; preserve custom metadata.
      const previous = structuredClone(wanted);
      for (const model of previous.models) delete model.experimental_supported_tools;
      if (JSON.stringify(current) !== JSON.stringify(previous)) throw new Error(`existing model catalogue differs: ${file}; review it explicitly`);
      if (!check) writeAtomic(file, `${JSON.stringify(wanted, null, 2)}\n`);
      return { home, file, status: check ? 'would-upgrade' : 'upgraded', writes: [file] };
    }
    return { home, file, status: 'present', writes: [] };
  }
  if (!check) { mkdirSync(home, { recursive: true, mode: 0o700 }); writeAtomic(file, `${JSON.stringify(wanted, null, 2)}\n`); }
  return { home, file, status: check ? 'would-prepare' : 'prepared', writes: [file] };
}

/** The one setting Antigravity needs to use GEMINI_API_KEY (docs/install, "Using a Gemini API key"). */
export const googleSettings = () => ({ modelProvider: 'gemini' });

/** The settings for a subscription-signed-in Antigravity worker home (no `modelProvider: "gemini"` override). */
export const googleSubSettings = () => ({});

function prepareAntigravityHome({ home, check = false, env = process.env, defaultName, wanted, validateCurrent, guidance }) {
  const operator = env.HOME || homedir();
  home = resolve(home ?? join(operator, '.orbit', 'router', 'workers', defaultName));
  const canonical = p => existsSync(p) ? realpathSync(p) : p;
  if (canonical(home) === canonical(resolve(operator)) || (existsSync(join(home, '.gemini')) && canonical(join(home, '.gemini')) === canonical(join(operator, '.gemini'))))
    throw new Error('Antigravity requires a dedicated worker home, separate from the operator home');
  const file = workerPaths(home).settings;
  if (existsSync(file)) {
    let current = null;
    try { current = JSON.parse(readFileSync(file, 'utf8')); } catch { /* reported below */ }
    if (!validateCurrent(current)) throw new Error(`existing Antigravity settings differ: ${file}; ${guidance ?? 'review it explicitly'}`);
    return { home, file, status: 'present', writes: [], settings: current };
  }
  if (!check) { mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); writeAtomic(file, `${JSON.stringify(wanted, null, 2)}\n`); }
  return { home, file, status: check ? 'would-prepare' : 'prepared', writes: [file], settings: wanted };
}

/**
 * The Antigravity worker home: a HOME of its own whose only file is the settings that select the Gemini API. No key,
 * sign-in or keychain is copied or linked into it, and an existing settings file that differs is the operator's to
 * review, never overwritten. The operator's own HOME, by any path, is refused: agy would read their sign-in there.
 */
export function prepareGoogleHome({ home, check = false, env = process.env } = {}) {
  return prepareAntigravityHome({
    home, check, env, defaultName: 'google', wanted: googleSettings(),
    validateCurrent: current => JSON.stringify(current) === JSON.stringify(googleSettings()),
  });
}

/**
 * The Antigravity subscription worker home: a dedicated HOME where the operator signs in once with their Google AI
 * Pro/Ultra account (`HOME=<dir> agy`), without `modelProvider: "gemini"` so API keys never hijack subscription quota.
 */
export function prepareGoogleSubHome({ home, check = false, env = process.env } = {}) {
  return prepareAntigravityHome({
    home, check, env, defaultName: 'google-sub', wanted: googleSubSettings(),
    validateCurrent: current => Boolean(current && typeof current === 'object' && !Array.isArray(current) && current.modelProvider !== 'gemini'),
    guidance: 'a subscription worker home must not set modelProvider to "gemini"',
  });
}
