// antigravity-adapter.mjs: the native boundary to Google's Antigravity CLI (`agy`), the harness that runs the Gemini 4
// models on a project's own Gemini API key (NF-MWWRKC0OCHUR). Antigravity owns its toolset, conversation and
// inference; Orbit hands it a brief in a worktree, under a dedicated worker HOME, and reads back the events it prints.
// Nothing here calls a model or runs a tool loop.
//
// Checked against Google's documentation and then by live runs of the installed `agy` 1.5.17 on 2026-11-26
// (T-MWWVV57PZYIT), of 1.5.18, the release agy updated itself to that day, on 2026-11-27 (T-MWXIG6T3TR3C), of
// 1.5.23 on 2026-12-04 (CH-MX8HHOUV3L73), and of 1.5.24, the release an unheld interactive agy updated itself to, on
// 2026-12-05 (BF-MX92AU0LNC8I):
// AGY_CHECKED.facts says what was observed, so an upgrade knows what to recheck. docs/PROVIDERS.md, "Antigravity
// adapter", holds the operator-facing facts; tests/antigravity-adapter.test.mjs drives this module against
// a fixture executable replaying the captured streams.
//
// The contract the documentation describes, and what the adapter takes from it:
//   launch      `agy -p <brief> --output-format stream-json --model <slug> --effort <e> --dangerously-skip-permissions`
//               in the worktree. stdout is NDJSON: one `init` (cwd, tools, permission_mode, model), `step_update`
//               events (step_type, text_delta, tool_info, usage) and one `result` (conversation_id, status, response,
//               error, usage). Exit 0 on success, non-zero when the run produced no response, reason on stderr.
//   permission  `--dangerously-skip-permissions` makes `init.permission_mode` `always-proceed`; otherwise it is
//               `request-review`, and an action that needs an approval nobody can give in headless mode is
//               denied: the run continues, ends SUCCESS with exit 0, and prints a notice on stderr (observed: "a tool
//               required the "command" permission that headless mode cannot prompt for, so it was auto-denied").
//               So exit 0, and even SUCCESS, is never enough. A Google subscription account starts agy in `auto`
//               mode, where agy's own reviewer approves routine actions under the same `request-review` (observed
//               on 1.5.23), so only always-proceed is ever accepted from an unattended launch.
//   credentials API-key mode needs `"modelProvider": "gemini"` in ~/.gemini/antigravity-cli/settings.json and
//               GEMINI_API_KEY; the key alone has no effect, GOOGLE_API_KEY and .env files are not read,
//               GOOGLE_GEMINI_BASE_URL redirects the endpoint and AGY_ADC_AUTH switches to application-default
//               credentials. Google sign-in tokens live in the OS keychain, not under ~/.gemini.
//   home        no flag names a home or config folder, so the worker home is the process's HOME. It holds only the
//               settings file: no credential is copied there, and no keychain is linked into it.
//   usage       tokens only (input, output, thinking, cache_read, total); no dollar cost anywhere. Observed:
//               input_tokens is the uncached input, cache_read_tokens is apart from it (it can exceed it), and
//               total_tokens is input + output, with thinking already inside output.
import { spawn as spawnChild, spawnSync } from 'node:child_process';
import { accessSync, chmodSync, constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANTIGRAVITY_PUSH_SERVICE } from './router/provider-key.mjs';
import { VERSION_TIMEOUT_MS } from './harness-version.mjs';
import { withPluginEntry } from './antigravity-plugin.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { readSwitch, switchFile } from '../plugin/lib/autonomy.mjs';
import { mainCheckout } from '../plugin/lib/config.mjs';

const PLUGIN_ROOT = fileURLToPath(new URL('../plugin/antigravity', import.meta.url));

/** Ensure `<workerHome>/.gemini/config/plugins.json` registers Orbit's Antigravity plugin. */
export function ensureAntigravityPlugin(workerHome) {
  const file = path.join(workerHome, '.gemini', 'config', 'plugins.json');
  let raw = null;
  try { raw = readFileSync(file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const merged = withPluginEntry(raw, PLUGIN_ROOT);
  if (!merged.ok) throw new Error(`${file}: ${merged.reason}`);
  if (!merged.changed) return file;
  mkdirSync(path.dirname(file), { recursive: true });
  writeAtomic(file, merged.text, { mode: 0o644 });
  return file;
}

/**
 * Carries the machine's yolo switch for the worktree's main checkout into the worker home, where a worker's hooks and
 * `orbit yolo rules` read it: HOME is the worker home, and the switch is `<config>/orbit/yolo.json` under it
 * (BF-MX9ZWRZ4EOAB). Only that checkout's entry moves: it is added when the operator's switch has it and taken away
 * when it does not, so a later launch never inherits an entry switched off since. Entries other launches carried for
 * other checkouts stay. An unreadable switch on either side counts as none, as autonomy() counts it. Returns the file.
 */
export function carryYoloSwitch({ env, cwd, workerHome, childEnv }) {
  const main = mainCheckout(cwd);
  if (!main) return null;
  const read = (e, home) => { try { return readSwitch(e, home); } catch { return {}; } };
  const entry = read(env, env.HOME)[main];
  const file = switchFile(childEnv, workerHome);
  mkdirSync(path.dirname(file), { recursive: true });
  withLock(`${file}.lock`, () => {
    const worker = read(childEnv, workerHome);
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) worker[main] = entry;
    else delete worker[main];
    writeAtomic(file, `${JSON.stringify(worker, null, 2)}\n`);
  });
  return file;
}

/** The release these facts were checked against, how an operator keeps it, and on what evidence each fact rests. */
export const AGY_CHECKED = Object.freeze({
  version: '1.5.24',
  date: '2026-12-05',
  command: 'agy',
  install: 'https://antigravity.google/docs/getting-started?tab=cli',
  keep: 'AGY_CLI_DISABLE_AUTO_UPDATE=true',
  evidence: 'observed',
  // `observed`: seen in a live run of this release (BF-MX92AU0LNC8I); `documented` would mean read in Google's docs only.
  // The usage counters' meaning was observed; whether Google's bill matches Orbit's price estimate was not checked.
  facts: Object.freeze({
    stream_events: 'observed', permission_mode: 'observed', soft_denial_notice: 'observed', version_text: 'observed',
    effort_beside_suffixed_slug: 'observed', sign_in_isolation: 'observed', usage_counters: 'observed', prepay_hard_stop: 'observed',
    update_hold: 'observed', xhigh_effort: 'observed', codex_controls: 'observed',
    // `agy -p /usage` prints the subscription's model quota (ops/plan-limits.mjs, fetchAntigravityQuota); undocumented.
    usage_report: 'observed',
  }),
  sources: Object.freeze([
    'https://antigravity.google/docs/cli/headless/',
    'https://antigravity.google/docs/cli/reference/',
    'https://antigravity.google/docs/install',
    'https://antigravity.google/docs/cli/troubleshooting/',
  ]),
});

/** Supported authentication modes: API key (`modelProvider: "gemini"`) or Google subscription login. */
export const AUTH_MODES = Object.freeze(['api-key', 'subscription']);

/**
 * What holds the checked release: agy honours `AGY_CLI_DISABLE_AUTO_UPDATE=true` and logs "Auto-update disabled". With
 * `=1`, what Orbit set until 1.5.18, every run still spawned its background updater (observed on 1.5.18).
 */
export const HOLD_RELEASE = Object.freeze({ AGY_CLI_DISABLE_AUTO_UPDATE: 'true' });

/** `agy --effort` values (docs/cli/reference); each model accepts some of them. */
export const EFFORTS = Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']);

/** The adapter's one qualified permission mode: unattended, every tool call approved, no read-only or workspace bound. */
export const PERMISSION_MODES = Object.freeze({
  unattended: Object.freeze({ flags: Object.freeze(['--dangerously-skip-permissions']), init: 'always-proceed', note: 'every tool call approved; no sandbox' }),
});

/**
 * The Socrates reviewer seat (T-MX8FD4XGYYB6), the one read-only Antigravity seat: agy's unattended words, bounded in
 * time, run inside an outer macOS sandbox (`wall`) over a scratch copy of the reviewed checkout. agy approves every
 * tool call; the wall refuses a write outside the scratch copy, its temporary directory and the worker home's agy
 * state, a read of a denied credential path, and running /usr/bin/security, which answers for any keychain item that
 * trusts it. docs/PROVIDERS.md, "The Socrates reviewer seat", holds the live probes.
 */
export const REVIEW_MODE = Object.freeze({
  flags: Object.freeze(['--dangerously-skip-permissions', '--print-timeout', '20m']),
  init: 'always-proceed',
  wall: '/usr/bin/sandbox-exec',
  note: 'every tool call approved by agy and contained by the macOS sandbox around it; Socrates only',
});

/** The documented Gemini API endpoint, named in the refusal of an override. */
export const ENDPOINT = 'https://generativelanguage.googleapis.com';

/** How long `agy --version` may take: the bound every harness probe shares (lib/harness-version.mjs). */
export { VERSION_TIMEOUT_MS };

/** The brief travels in argv (`-p`), so it stays well under the system's argument limit. */
export const MAX_BRIEF_BYTES = 256 * 1024;

const SETTINGS = path.join('.gemini', 'antigravity-cli', 'settings.json');

/** A refusal the adapter makes before agy runs; `code` names the boundary, `message` says why and what fixes it. */
export class AntigravityAdapterError extends Error {
  constructor(code, message) { super(message); this.name = 'AntigravityAdapterError'; this.code = code; }
}

const refuse = (code, message) => { throw new AntigravityAdapterError(code, message); };
const fix = 'run orbit router provider-home --provider google';
const canonical = file => { try { return realpathSync(file); } catch { return null; } };

/** The worker home and the one file Orbit writes in it. */
export const workerPaths = home => ({ home, settings: path.join(home, SETTINGS) });

/**
 * agy's file-based secret store under a worker home (observed 2026-12-07: the sign-in on 1.5.25, a review on 1.5.24).
 * With `force` set, agy keeps its Google sign-in in `token` (JSON: `token` with `access_token` and `refresh_token`,
 * `auth_method`, `id_token_email`) instead of the OS keychain; denied /usr/bin/security, as the review wall denies it,
 * agy reads `token` and keeps plugin secrets in `secrets` ("falling back to file-based secret storage").
 */
export const FILE_STORE = Object.freeze({
  token: path.join('.gemini', 'antigravity-cli', 'antigravity-oauth-token'),
  secrets: path.join('Library', 'Application Support', 'antigravity', 'plugin-secrets.json'),
  force: 'AGY_CLI_FORCE_FILE_TOKEN_STORAGE',
});

/** The `token` object of the sign-in in a home's file store, or null when it holds none or cannot be read. */
function fileStoreToken(home) {
  try {
    const token = JSON.parse(readFileSync(path.join(home, FILE_STORE.token), 'utf8'))?.token;
    return token && typeof token === 'object' && !Array.isArray(token) ? token : null;
  } catch { return null; }
}

/** The access and refresh tokens of the sign-in in a home's file store, the secrets a critique must not hold. */
export const fileStoreTokens = home => {
  const token = fileStoreToken(home);
  return token ? [token.access_token, token.refresh_token].filter(v => typeof v === 'string' && v.trim()) : [];
};

/** Whether a worker home holds a Google sign-in in agy's file store: a refresh token, which outlives the access token. */
export const fileStoreSignedIn = home => {
  const refresh = fileStoreToken(home)?.refresh_token;
  return typeof refresh === 'string' && refresh.trim() !== '';
};

const shellWord = s => /^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`;

/** The operator's one-time sign-in of a subscription worker home into agy's file store (a browser login, Google OAuth). */
export const fileStoreSignInCommand = home => `HOME=${shellWord(home)} ${FILE_STORE.force}=1 ${Object.entries(HOLD_RELEASE).map(([k, v]) => `${k}=${v}`).join(' ')} agy (choose Google OAuth)`;

/**
 * Shared by build probes and turns. A HOME swap alone leaves explicit git/gh config and ssh agents live. A subscription
 * home signed in through agy's file store keeps reading and refreshing that sign-in there, walled or not (FILE_STORE).
 */
export function workerEnv(env, home, { authMode = 'api-key' } = {}) {
  const child = Object.fromEntries(Object.entries(env).filter(([name]) =>
    !/^(GIT_|GH_|GITHUB_|SSH_|XDG_)/.test(name)
    && name !== ANTIGRAVITY_PUSH_SERVICE
    && !(authMode === 'subscription' && /^(GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GEMINI_BASE_URL|AGY_ADC_AUTH)$/.test(name))));
  const fileStore = authMode === 'subscription' && home && fileStoreSignedIn(home) ? { [FILE_STORE.force]: '1' } : {};
  return { ...child, HOME: home, ...HOLD_RELEASE, ...fileStore, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
}

/** The release number inside `agy --version` output, whatever label surrounds it, or null. */
export const parseVersion = text => /(\d+\.\d+\.\d+)/.exec(String(text ?? ''))?.[1] ?? null; // safety-allow: regular-expression match

/** The effort a Gemini 4 slug carries in its name (`gemini-4-neon-high` → `high`), or null. */
export const slugEffort = model => new RegExp(`-(${EFFORTS.join('|')})$`).exec(String(model ?? ''))?.[1] ?? null; // safety-allow: regular-expression match

/** The executable: an explicit path, else `agy` on the launch environment's PATH. Null when neither exists. */
export function findExecutable(env, executable = null, name = AGY_CHECKED.command) {
  const runnable = file => { try { return statSync(file).isFile() && (accessSync(file, constants.X_OK), true); } catch { return false; } };
  if (executable) return runnable(executable) ? executable : null;
  for (const dir of (env?.PATH ?? '').split(path.delimiter).filter(Boolean)) {
    const file = path.join(dir, name);
    if (runnable(file)) return file;
  }
  return null;
}

/** Why `workerHome` is not a dedicated worker home for the operator's HOME, or null when it is one. */
export function workerHomeProblem(workerHome, operatorHome) {
  if (typeof workerHome !== 'string' || !workerHome) return `no worker home is set; ${fix}`;
  const home = canonical(workerHome);
  if (!home || !statSync(home).isDirectory()) return `the worker home ${workerHome} does not exist; ${fix}`;
  const operator = canonical(operatorHome);
  const gemini = canonical(path.join(home, '.gemini')), operatorGemini = canonical(path.join(operatorHome, '.gemini'));
  if (home === operator || (gemini && gemini === operatorGemini))
    return `the worker home ${workerHome} is the operator's own (HOME or ~/.gemini): Antigravity needs a dedicated worker home, so the operator's Google sign-in and settings stay out of reach; ${fix}`;
  return null;
}

/**
 * Why the worker settings do not match `authMode`, or null.
 * In `api-key` mode, settings must hold `{"modelProvider": "gemini"}`.
 * In `subscription` mode, settings must exist (prepared worker home) and must NOT set `modelProvider: "gemini"`.
 */
export function settingsProblem(workerHome, authMode = 'api-key') {
  const { settings } = workerPaths(workerHome);
  const subFix = 'run orbit router provider-home --provider google-sub';
  let value;
  try { value = JSON.parse(readFileSync(settings, 'utf8')); } catch { value = null; }
  if (authMode === 'subscription') {
    return value && typeof value === 'object' && !Array.isArray(value) && value.modelProvider !== 'gemini' ? null
      : `${settings} must exist and not set "modelProvider": "gemini" for subscription mode; ${subFix}`;
  }
  return value && typeof value === 'object' && !Array.isArray(value) && value.modelProvider === 'gemini' ? null
    : `${settings} must hold {"modelProvider": "gemini"}, without which agy ignores GEMINI_API_KEY; ${fix}`;
}

/**
 * What stands between a selection and a launch, as a list of problems (empty means ready), each with the code the
 * launch would refuse with and the fix. The key is checked by presence, never read. agy is started only for its
 * version, and only under a worker home that passed its own check.
 */
export function preflight({ env, worktree, workerHome, authMode = 'api-key', executable = null, probe = spawnSync } = {}) {
  const problems = [];
  const push = (code, message) => problems.push({ code, message });
  if (!AUTH_MODES.includes(authMode)) push('configuration', `unsupported authMode ${JSON.stringify(authMode)}: expected ${AUTH_MODES.join(' or ')}`);
  if (!env?.HOME) push('configuration', 'the launch environment has no HOME: the operator\'s home is what the worker home is kept apart from');
  const command = findExecutable(env, executable);
  if (!command) push('executable', executable ? `${executable}: not an executable file` : `agy is not on the launch PATH: install Antigravity CLI ${AGY_CHECKED.version} (${AGY_CHECKED.install}) and keep it with ${AGY_CHECKED.keep}`);
  if (authMode === 'api-key') {
    if (!String(env?.GEMINI_API_KEY ?? '').trim()) push('credentials', 'GEMINI_API_KEY is not set in the launch environment: export it, or map this project\'s main checkout to a Keychain account in ~/.config/orbit/router-keychains.json');
    if (env?.GOOGLE_GEMINI_BASE_URL) push('base_url', `GOOGLE_GEMINI_BASE_URL is set: it would redirect Gemini requests away from ${ENDPOINT}; unset it for Orbit launches`);
    if (env?.AGY_ADC_AUTH) push('auth_override', 'AGY_ADC_AUTH is set: it would sign in with Google Cloud application-default credentials instead of the project\'s key; unset it for Orbit launches');
  }
  const home = env?.HOME ? workerHomeProblem(workerHome, env.HOME) : null;
  if (home) push('worker_home', home);
  else if (env?.HOME) {
    const settings = settingsProblem(workerHome, authMode);
    if (settings) push('settings', settings);
  }
  let resolved = null;
  try { resolved = realpathSync(worktree); if (!statSync(resolved).isDirectory()) resolved = null; } catch { /* below */ }
  if (!resolved) push('worktree', `${worktree}: not a directory`);
  if (command && !home && env?.HOME) {
    const r = probe(command, ['--version'], { env: workerEnv(env, workerHome, { authMode }), encoding: 'utf8',
      timeout: VERSION_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 16384, stdio: ['ignore', 'pipe', 'ignore'] });
    const observed = r.status === 0 ? r.stdout.trim() : '';
    if (r.error?.code === 'ETIMEDOUT')
      push('version', `${command} --version did not answer within ${VERSION_TIMEOUT_MS / 1000} s, so its release is unknown: run it once by hand and launch again`);
    else if (parseVersion(observed) !== AGY_CHECKED.version)
      push('version', `${observed ? JSON.stringify(observed.slice(0, 80)) : 'an unreadable version'} is not the release this adapter was checked against agy ${AGY_CHECKED.version}: install that release (${AGY_CHECKED.install}) and keep it with ${AGY_CHECKED.keep}`);
  }
  return problems;
}

/**
 * The exact launch for a selection, without starting it: command, argv, cwd, environment and the launch record a
 * consumer keeps. HOME is the worker home; in api-key mode GEMINI_API_KEY stays as the caller resolved it, while in
 * subscription mode API keys are stripped so agy uses its Google sign-in; the update check is off; Git receives the
 * effective commit identity and gh receives the dedicated repository token in memory.
 */
export function launchPlan({ brief, worktree, model, effort = null, permissionMode, workerHome, authMode = 'api-key', env, pushToken, runDir, executable = null, printTimeout = null, probe } = {}) {
  if (typeof brief !== 'string' || !brief.trim() || brief.startsWith('-')) refuse('brief', 'the brief is empty or would read as a flag');
  if (Buffer.byteLength(brief, 'utf8') > MAX_BRIEF_BYTES) refuse('brief', `the brief exceeds the ${MAX_BRIEF_BYTES / 1024} KiB the argument list carries`);
  if (typeof model !== 'string' || !model.trim() || model.startsWith('-')) refuse('model', `the model must be an explicit slug, got ${JSON.stringify(model)}`);
  const named = slugEffort(model);
  effort ??= named;
  if (!EFFORTS.includes(effort)) refuse('effort', `no effort for ${model}: name one of ${EFFORTS.join(', ')}`);
  if (named && effort !== named) refuse('effort', `${model} carries effort ${named} in its slug; ${effort} would contradict it`);
  if (permissionMode === 'workspace') refuse('permission_mode', 'Antigravity workspace mode is unqualified: the terminal sandbox allows writes to temporary directories outside the worktree');
  if (!Object.hasOwn(PERMISSION_MODES, permissionMode ?? '')) refuse('permission_mode', `unsupported permission mode ${JSON.stringify(permissionMode)}: unattended is the only qualified one`);
  if (printTimeout !== null && !/^(\d+(\.\d+)?(ms|s|m|h))+$/.test(printTimeout)) refuse('print_timeout', `--print-timeout takes a duration such as 45m, not ${JSON.stringify(printTimeout)}`);
  const problems = preflight({ env, worktree, workerHome, authMode, executable, ...(probe ? { probe } : {}) });
  if (problems.length) refuse(problems[0].code, problems.map(p => p.message).join('; '));
  const cwd = realpathSync(worktree);
  // The unattended mode's flags are `--dangerously-skip-permissions`: init then reports always-proceed.
  const args = ['-p', brief, '--output-format', 'stream-json', '--model', model, '--effort', effort, ...PERMISSION_MODES[permissionMode].flags,
    ...(printTimeout ? ['--print-timeout', printTimeout] : [])];
  if (!/^github_pat_[A-Za-z0-9_]+$/.test(pushToken ?? ''))
    refuse('push_credentials', `set ${ANTIGRAVITY_PUSH_SERVICE} for this dispatch or its project Keychain account to a fine-grained GitHub token for this repository`);
  if (!findExecutable(env, null, 'gh')) refuse('push_credentials', 'install gh on the launch PATH for GitHub pushes and pull requests');
  const childEnv = { ...workerEnv(env, workerHome, { authMode }), GH_TOKEN: pushToken, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1',
    GH_TELEMETRY: '0', GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'false' };
  if (runDir) {
    ensureAntigravityPlugin(workerHome);
    childEnv.GH_CONFIG_DIR = path.join(runDir, 'gh-config');
    childEnv.XDG_CACHE_HOME = path.join(runDir, 'cache');
    childEnv.XDG_STATE_HOME = path.join(runDir, 'state');
    carryYoloSwitch({ env, cwd, workerHome, childEnv });
  }
  // Git resolves both global files, includes and repository overrides in its normal order.
  const config = [];
  for (const key of ['user.name', 'user.email']) {
    const value = spawnSync('git', ['config', '--null', '--get', key], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    if (value.status === 0) config.push([key, value.stdout.slice(0, -1)]);
    else if (value.status !== 1) refuse('git_identity', `git could not read ${key} in the worktree`);
  }
  config.push(['credential.helper', ''], ['credential.https://github.com.helper', '!gh auth git-credential'],
    ['url.https://github.com/.insteadOf', 'git@github.com:'], ['url.https://github.com/.insteadOf', 'ssh://git@github.com/']);
  childEnv.GIT_CONFIG_COUNT = String(config.length);
  config.forEach(([key, value], index) => {
    childEnv[`GIT_CONFIG_KEY_${index}`] = key;
    childEnv[`GIT_CONFIG_VALUE_${index}`] = value;
  });
  const provider = authMode === 'subscription' ? 'google-sub' : 'google';
  const record = { harness: 'antigravity', version: AGY_CHECKED.version, provider, model, effort, permission_mode: permissionMode, worktree: cwd, worker_home: workerHome };
  return { command: findExecutable(env, executable), args, cwd, env: childEnv, record };
}

const count = v => Number.isInteger(v) && v >= 0;

/**
 * Orbit's four buckets from a `result` usage, or null. Observed on 1.5.17 and 1.5.18: input_tokens is the uncached input,
 * cache_read_tokens is a bucket of its own (it can exceed input) that total_tokens never counts, and total_tokens is
 * input + output with thinking already inside output. A total that counts thinking apart adds it to output once; a
 * total that fits neither reading is unknown, never a guess.
 */
export function normaliseUsage(u) {
  if (!u || typeof u !== 'object' || !count(u.input_tokens) || !count(u.output_tokens)) return null;
  const thinking = u.thinking_tokens ?? 0, cache = u.cache_read_tokens ?? 0;
  if (!count(thinking) || !count(cache)) return null;
  const inside = u.input_tokens + u.output_tokens, apart = inside + thinking;
  const total = u.total_tokens ?? inside;
  const output = total === inside ? u.output_tokens : total === apart ? u.output_tokens + thinking : null;
  return output === null ? null : { input: u.input_tokens, cache_creation: 0, cache_read: cache, output };
}

/**
 * What a stream-json run printed: the conversation, the permission mode and model `init` reported, the last agent
 * response (the result's, else the last agent step's text), the result's status, error and usage, and whether a
 * result event arrived at all. Unparseable lines (a line cut off mid-write) are skipped.
 */
export function readStream(text) {
  const out = { conversation: null, permission_mode: null, model: null, response: null, status: null, usage: null, error: null, hook_denied: null, result: false };
  const steps = new Map();
  let last = null;
  for (const line of String(text ?? '').split('\n')) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (!e || typeof e !== 'object') continue;
    if (typeof e.conversation_id === 'string') out.conversation ??= e.conversation_id;
    if (e.event === 'init' && e.init) {
      out.permission_mode = typeof e.init.permission_mode === 'string' ? e.init.permission_mode : null;
      out.model = typeof e.init.model === 'string' ? e.init.model : out.model;
    } else if (e.event === 'step_update' && e.step_update) {
      const s = e.step_update;
      if (typeof s.conversation_id === 'string') out.conversation ??= s.conversation_id;
      if (s.step_type === 'tool' && s.state === 'ERROR' && typeof s.tool_info?.error?.message === 'string'
        && /tool call denied by pre-tool hook/i.test(s.tool_info.error.message)) {
        out.hook_denied ??= s.tool_info.error.message;
      }
      if (s.step_type === 'agent_response' && typeof s.text_delta === 'string') {
        steps.set(s.step_index, (steps.get(s.step_index) ?? '') + s.text_delta);
        last = s.step_index;
      }
    } else if (e.event === 'result' && e.result) {
      const r = e.result;
      out.result = true;
      if (typeof r.conversation_id === 'string') out.conversation ??= r.conversation_id;
      out.status = typeof r.status === 'string' ? r.status : null;
      out.response = typeof r.response === 'string' ? r.response : null;
      out.error = typeof r.error === 'string' ? r.error : r.error?.message ?? null;
      out.usage = normaliseUsage(r.usage);
    }
  }
  if (!out.result && last !== null) out.response = steps.get(last);
  return out;
}

// agy's notice for a refused tool (observed: "... so it was auto-denied. Add an allow-rule ..."); the docs say soft-denied.
const SOFT_DENIED = /soft[- ]denied|auto-denied|cannot prompt for/i;
const CREDENTIALS = /authentication required|API key|GEMINI_API_KEY|permission denied by the API|unauthori[sz]ed|\b401\b|\b403\b/i;
const INTERRUPTED = ['CANCELED', 'INTERRUPTED'];

/**
 * What one run came to, from what it printed and how it exited. `state` is `answered`, `failed`, `interrupted` or
 * `unknown`; an answered run is a completed turn, never a finished task. A run is answered only with a `result`
 * whose status is SUCCESS, a non-empty response, exit 0, `init` reporting `always-proceed` and no soft-denial notice
 * on stderr: the CLI exits 0 when it soft-denies an action, so the exit code alone never makes a run answered.
 */
export function readOutcome({ stdout = '', stderr = '', code = null, signal = null, cancelled = false } = {}) {
  const s = readStream(stdout);
  const notice = String(stderr).split('\n').map(l => l.trim()).filter(Boolean);
  const base = { session: s.conversation, answer: null, failure: null, exit: { code, signal }, usage: s.usage, cost_usd: null,
    permission_mode: s.permission_mode, status: s.status, model: s.model };
  const fail = (state, kind, message) => ({ ...base, state, failure: { kind, message } });
  if (cancelled || signal || code === 130 || code === 143 || INTERRUPTED.includes(s.status))
    return fail('interrupted', 'interrupted', cancelled ? 'cancelled by Orbit' : signal ? `ended by ${signal}` : s.status ?? `exit ${code}`);
  if (!s.result) {
    if (code === 0) return fail('unknown', 'no_result', 'the stream ended without a result event');
    const reason = notice.at(-1) ?? `exit ${code ?? 'unknown'} without a reason`;
    return fail(code === null ? 'unknown' : 'failed', CREDENTIALS.test(reason) ? 'credentials' : 'startup', reason);
  }
  // A run agy refused before starting a session (a bad model selection, a failed login) prints a result but no init:
  // its own error is the cause, reported below. Any session that started must have run with every action approved.
  if (s.permission_mode !== PERMISSION_MODES.unattended.init && (s.permission_mode !== null || s.status === 'SUCCESS'))
    return fail('failed', 'permission_mode', `the unattended launch requires ${PERMISSION_MODES.unattended.init}, but init reported ${s.permission_mode ?? 'none'}`);
  const denied = notice.find(l => SOFT_DENIED.test(l));
  if (denied) return fail('failed', 'soft_denied', denied);
  if (s.hook_denied) return fail('failed', 'hook_denied', s.hook_denied);
  if (s.status !== 'SUCCESS') {
    const message = `${s.status ?? 'no status'}: ${s.error ?? 'no error given'}`;
    const code = /\b402\b|prepayment credits are depleted|insufficient.*(?:quota|allowance|credits)/i.test(message) ? 'paid_bound' : null;
    return { ...base, state: 'failed', failure: { kind: 'status', ...(code ? { code } : {}), message } };
  }
  if (code !== 0) return fail('failed', 'exit', `result SUCCESS but exit ${code}`);
  if (!s.response?.trim()) return fail('unknown', 'no_result', 'SUCCESS without a response');
  return { ...base, state: 'answered', answer: s.response.endsWith('\n') ? s.response.slice(0, -1) : s.response };
}

/**
 * Start agy on a plan, detached in a process group of its own, and read it back. Returns a handle: `pid`, the plan,
 * `session` (resolves to the conversation id once the stream names it, or null at exit), `done` (resolves to the
 * outcome; it never rejects: a spawn error is a failed outcome) and `cancel()`, which ends the group within a bound.
 * `onStdout` and `onStderr` see the output as it arrives, so a caller can log it while the run works.
 */
export function launch(plan, { spawn = spawnChild, onStdout = null, onStderr = null } = {}) {
  let stdout = '', stderr = '', settled = false, cancelled = false, killTimer = null, resolveSession, resolveDone;
  const session = new Promise(r => { resolveSession = r; });
  const done = new Promise(r => { resolveDone = r; });
  const child = spawn(plan.command, plan.args, { cwd: plan.cwd, env: plan.env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const finish = outcome => {
    if (settled) return;
    settled = true;
    clearTimeout(killTimer);
    if (child.pid) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* the group is gone */ } }
    resolveSession(outcome.session);
    resolveDone(outcome);
  };
  child.on('error', e => finish({ ...readOutcome({ stdout, stderr, cancelled }), state: 'failed', failure: { kind: 'startup', message: e.message } }));
  child.stdout?.on('data', d => {
    stdout += d;
    onStdout?.(d);
    const id = /"conversation_id":"([^"]+)"/.exec(stdout)?.[1]; // safety-allow: regular-expression match
    if (id) resolveSession(id);
  });
  child.stderr?.on('data', d => { stderr += d; onStderr?.(d); });
  child.on('close', (code, signal) => finish(readOutcome({ stdout, stderr, code, signal, cancelled })));
  const cancel = ({ graceMs = 2000 } = {}) => {
    if (settled) return done;
    cancelled = true;
    if (child.pid) {
      try { process.kill(-child.pid, 'SIGTERM'); } catch { /* exited */ }
      killTimer ??= setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* exited */ } }, graceMs);
    }
    return done;
  };
  return { pid: child.pid ?? null, plan, session, done, cancel };
}

// The Socrates reviewer seat (REVIEW_MODE): a scratch copy of the checkout, the wall around agy and the outcome reader.

const SBPL_UNSAFE = /["\\\u0000-\u001f\u007f]/;
const sbplString = p => {
  if (SBPL_UNSAFE.test(p)) refuse('wall', `${JSON.stringify(p)}: a sandbox rule cannot name a path with quotes, backslashes or control characters`);
  return `"${p}"`;
};

/** A sandbox regular expression for a deny path that holds `*` or `**` (the shape of `~/**\/.env*`), matching below it too. */
function globRegex(pattern) {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*' && pattern[i + 1] === '*' && pattern[i + 2] === '/') { out += '(.*/)?'; i += 2; }
    else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else out += /[.+^${}()|[\]]/.test(c) ? `\\${c}` : c;
  }
  return `^${out}(/.*)?$`;
}

/**
 * The read denials of a review, from the credential paths Socrates denies its reviewers (`~/` is `home`): the sandbox
 * filters the wall applies, and `denies(file)`, the same test in JavaScript, which keeps such a file out of the scratch
 * copy. A literal path is denied with everything under it, at its real path too, since the sandbox sees resolved paths.
 */
export function reviewDenials(denyRead = [], home) {
  const homes = [...new Set([home, canonical(home)].filter(Boolean))];
  const filters = [], tests = [];
  for (const entry of new Set(denyRead)) {
    const expanded = entry.startsWith('~/') ? homes.map(h => path.join(h, entry.slice(2))) : [entry];
    for (const p of expanded) {
      if (!path.isAbsolute(p)) refuse('wall', `${entry}: a denied path must be absolute or start with ~/`);
      sbplString(p);
      if (/[*?]/.test(p)) {
        const source = globRegex(p);
        filters.push(`(regex #"${source}")`);
        const re = new RegExp(source); // safety-allow: a fixed pattern built from Orbit's own deny list
        tests.push(file => re.test(file));
      } else {
        for (const q of new Set([path.resolve(p), canonical(p)].filter(Boolean))) {
          filters.push(`(subpath ${sbplString(q)})`);
          tests.push(file => file === q || file.startsWith(q + path.sep));
        }
      }
    }
  }
  return { filters, denies: file => tests.some(t => t(file)) };
}

/**
 * Why a subscription worker home cannot sign in inside the review wall, or null. The wall denies running
 * /usr/bin/security, so agy can read only the sign-in in its file-based secret store (FILE_STORE): a home whose keychain
 * is the operator's own is refused first, then a home with no sign-in in that store.
 */
export function reviewKeychainProblem(workerHome, operatorHome) {
  const mine = canonical(path.join(workerHome, 'Library', 'Keychains'));
  if (mine && mine === canonical(path.join(operatorHome, 'Library', 'Keychains')))
    return `the subscription worker home ${workerHome} signs in through the operator's own keychain (~/Library/Keychains), which the review wall denies: remove that link and sign the home in through agy's file-based secret store (${fileStoreSignInCommand(workerHome)}), or review on carbon-high under the google worker home`;
  if (!fileStoreSignedIn(workerHome))
    return `the subscription worker home ${workerHome} has no sign-in in agy's file-based secret store (${path.join(workerHome, FILE_STORE.token)}), the only one agy can read inside the review wall: sign it in with ${fileStoreSignInCommand(workerHome)}`;
  return null;
}

const GIT_LOCATION = /^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|NAMESPACE|PREFIX)$/;

/**
 * A scratch copy of the git checkout at `context`, for the reviewer to work in: a clone sharing the checkout's objects
 * (read-only to the reviewer: the wall denies writes there) with the checkout's tracked and unignored files copied over
 * it, so `git log`, `git diff` and the working tree read as the checkout does. A file `skip(path)` names is left out.
 * Returns the scratch root, the copy, the reviewer's directory in it, a temporary directory and `cleanup()`.
 */
export function reviewScratch(context, { env = process.env, skip = () => false } = {}) {
  const gitEnv = Object.fromEntries(Object.entries(env).filter(([name]) => !GIT_LOCATION.test(name)));
  const git = (args, cwd) => spawnSync('git', args, { cwd, env: gitEnv, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  let top = null;
  try { const r = git(['rev-parse', '--show-toplevel'], realpathSync(context)); if (r.status === 0) top = realpathSync(r.stdout.trim()); } catch { /* below */ }
  if (!top) refuse('context', `${context}: not a git checkout; the antigravity reviewer reads a scratch copy of one`);
  const root = mkdtempSync(path.join(realpathSync(tmpdir()), 'orbit-socrates-agy-'));
  const cleanup = () => rmSync(root, { recursive: true, force: true });
  try {
    const checkout = path.join(root, 'checkout'), tmp = path.join(root, 'tmp');
    mkdirSync(tmp);
    const clone = git(['clone', '--quiet', '--shared', '--no-checkout', top, checkout], root);
    if (clone.status !== 0) refuse('context', `git could not clone ${top} into a scratch copy: ${clone.stderr.trim().slice(0, 300)}`);
    const listed = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], top);
    if (listed.status !== 0) refuse('context', `git could not list the files of ${top}`);
    for (const name of new Set(listed.stdout.split('\0').filter(Boolean))) {
      const from = path.join(top, name), to = path.join(checkout, name);
      let st;
      try { st = lstatSync(from); } catch { continue; }  // deleted in the working tree
      if (skip(from) || skip(canonical(from) ?? from)) continue;
      if (!st.isFile() && !st.isSymbolicLink()) continue;  // a submodule's directory
      mkdirSync(path.dirname(to), { recursive: true });
      rmSync(to, { force: true });
      if (st.isSymbolicLink()) symlinkSync(readlinkSync(from), to);
      else { copyFileSync(from, to, constants.COPYFILE_FICLONE); chmodSync(to, st.mode & 0o777); }
    }
    git(['reset', '--quiet'], checkout);  // the index at HEAD, the copied working tree kept; an unborn HEAD has none
    const cwd = path.join(checkout, path.relative(top, realpathSync(context)));
    return { root, checkout, cwd, tmp, cleanup };
  } catch (e) { cleanup(); throw e; }
}

/**
 * The wall's sandbox profile: everything agy needs is allowed, then every file write is denied except under the
 * scratch root (the copy and the run's TMPDIR), /dev and the worker home's agy state, of which the settings file and
 * agy's unpacked built-ins stay denied, so a review cannot change what a later launch loads; the home's .gemini/config
 * stays denied too, once agy's default project is in it. agy writes its shell launcher under bin/ when a command runs
 * (observed on 1.5.24), so bin/ stays writable and reviewLauncherProblem checks it after the run. Reads of `deny`'s
 * filters and running /usr/bin/security are denied, except, for a subscription review, the worker home's own sign-in in
 * agy's file store (FILE_STORE.token), which the credential denials name in every home: agy reads it, and refreshes it
 * there, and the reviewer's commands can read it too, as they can the project key in a carbon-high review.
 */
export function reviewWallProfile({ scratch, workerHome, deny, authMode = 'api-key' }) {
  const gemini = path.join(canonical(workerHome) ?? workerHome, '.gemini'), state = path.join(gemini, 'antigravity-cli');
  // agy will not start a conversation without its default project, which it creates on a home's first conversation
  // (observed on 1.5.24): a home that has one keeps it as it is.
  const config = path.join(gemini, 'config'), projects = path.join(config, 'projects');
  const project = statSync(path.join(projects, 'default-cli-project.json'), { throwIfNoEntry: false })
    ? [] : [`(literal ${sbplString(config)})`, `(subpath ${sbplString(projects)})`];
  return [
    '(version 1)',
    '(allow default)',
    '(deny file-write*)',
    `(allow file-write* (subpath ${sbplString(canonical(scratch) ?? scratch)}) (subpath "/dev") (subpath ${sbplString(state)})${project.map(f => ` ${f}`).join('')})`,
    `(deny file-write* (literal ${sbplString(path.join(state, 'settings.json'))}) (subpath ${sbplString(path.join(state, 'builtin'))}))`,
    ...(deny.filters.length ? [`(deny file-read* ${deny.filters.join(' ')})`] : []),
    ...(authMode === 'subscription' ? [`(allow file-read* ${[...new Set([path.resolve(workerHome, FILE_STORE.token), path.join(canonical(workerHome) ?? workerHome, FILE_STORE.token)])].map(f => `(literal ${sbplString(f)})`).join(' ')})`] : []),
    '(deny process-exec (literal "/usr/bin/security"))', // safety-allow: a sandbox rule that forbids running the keychain tool, not a call to it
    '',
  ].join('\n');
}

/**
 * The review launch, without starting it: `sandbox-exec -p <wall> agy -p <prompt> --output-format stream-json --model
 * <slug> --effort <e>` and REVIEW_MODE's words, in the scratch copy, under the worker home with TMPDIR in the scratch
 * root. No push token, no gh and no git identity: a reviewer has nothing to publish. Refuses, before anything starts,
 * whatever preflight refuses, a subscription home whose keychain is the operator's, and any system without the wall.
 */
export function reviewLaunchPlan({ prompt, scratch, model, workerHome, authMode = 'api-key', env, deny, executable = null, probe, platform = process.platform } = {}) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.startsWith('-')) refuse('brief', 'the review prompt is empty or would read as a flag');
  if (Buffer.byteLength(prompt, 'utf8') > MAX_BRIEF_BYTES) refuse('brief', `the review prompt exceeds the ${MAX_BRIEF_BYTES / 1024} KiB the argument list carries`);
  const effort = slugEffort(model);
  if (typeof model !== 'string' || model.startsWith('-') || !effort) refuse('model', `the reviewer needs a Gemini slug that names its effort, got ${JSON.stringify(model)}`);
  const problems = preflight({ env, worktree: scratch?.cwd, workerHome, authMode, executable, ...(probe ? { probe } : {}) });
  if (authMode === 'subscription' && env?.HOME && !problems.some(p => p.code === 'worker_home')) {
    const keychain = reviewKeychainProblem(workerHome, env.HOME);
    if (keychain) problems.push({ code: 'worker_home', message: keychain });
  }
  if (problems.length) refuse(problems[0].code, problems.map(p => p.message).join('; '));
  if (platform !== 'darwin' || !findExecutable({}, REVIEW_MODE.wall))
    refuse('platform', `the antigravity reviewer runs only inside macOS ${REVIEW_MODE.wall}, and this system has none: review with codex or claude here`);
  const wall = reviewWallProfile({ scratch: scratch.root, workerHome, deny, authMode });
  const args = ['-p', wall, findExecutable(env, executable), '-p', prompt, '--output-format', 'stream-json', '--model', model, '--effort', effort, ...REVIEW_MODE.flags];
  const childEnv = { ...workerEnv(env, workerHome, { authMode }), TMPDIR: scratch.tmp };
  const record = { harness: 'antigravity', version: AGY_CHECKED.version, provider: authMode === 'subscription' ? 'google-sub' : 'google', model, effort,
    permission_mode: 'review', worktree: scratch.cwd, worker_home: workerHome };
  return { command: REVIEW_MODE.wall, args, cwd: scratch.cwd, env: childEnv, record, wall };
}

/**
 * After a review: why the worker home's agy launcher directory (`.gemini/antigravity-cli/bin`) holds anything but the
 * shim agy writes there (`exec "<agy>" agentapi "$@"`), or null. A changed launcher would run in a later, unwalled
 * launch, so the caller removes the directory (agy writes it again) and refuses the review.
 */
export function reviewLauncherProblem(workerHome, agy) {
  const bin = path.join(canonical(workerHome) ?? workerHome, '.gemini', 'antigravity-cli', 'bin');
  let names;
  try { names = readdirSync(bin); } catch (e) { return e.code === 'ENOENT' ? null : `${bin}: ${e.message}`; }
  const shims = new Set([agy, canonical(agy)].filter(Boolean).map(a => `#!/bin/sh\nexec "${a}" agentapi "$@"\n`));
  for (const name of names) {
    const file = path.join(bin, name);
    let text = null;
    try { if (name === 'agentapi' && lstatSync(file).isFile()) text = readFileSync(file, 'utf8'); } catch { /* below */ }
    if (!shims.has(text)) return `${file} is not the launcher agy writes`;
  }
  return null;
}

const DENIAL = /denied|not permitted|permission/i;

/** Each denial a review run reports: refused tool calls in the stream, the result's denied actions and stderr notices. */
export function reviewDenied(stdout = '', stderr = '') {
  const out = [];
  for (const line of String(stdout).split('\n')) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    const s = e?.event === 'step_update' ? e.step_update : null;
    const message = s?.step_type === 'tool' && s.state === 'ERROR' ? s.tool_info?.error?.message : null;
    if (typeof message === 'string' && DENIAL.test(message)) out.push(`${s.tool_name ?? s.tool_info?.name ?? 'tool'}: ${message.split('\n')[0].slice(0, 200)}`);
    for (const a of e?.event === 'result' && Array.isArray(e.result?.denied_actions) ? e.result.denied_actions : [])
      if (typeof a?.action === 'string') out.push(`${a.action}: denied by agy`);
  }
  for (const line of String(stderr).split('\n').map(l => l.trim()).filter(l => SOFT_DENIED.test(l))) out.push(line.slice(0, 200));
  return [...new Set(out)];
}

/**
 * What one review run came to. Answered only with a `result` of SUCCESS, a non-empty response, exit 0 and `init`
 * reporting REVIEW_MODE.init. A denial is the wall or agy doing its job, so it never fails the run: `denied` lists it.
 */
export function readReviewOutcome({ stdout = '', stderr = '', code = null, signal = null } = {}) {
  const s = readStream(stdout);
  const notice = String(stderr).split('\n').map(l => l.trim()).filter(Boolean);
  const base = { session: s.conversation, answer: null, failure: null, exit: { code, signal }, usage: s.usage,
    permission_mode: s.permission_mode, status: s.status, model: s.model, denied: reviewDenied(stdout, stderr) };
  const fail = (state, kind, message, extra = {}) => ({ ...base, state, failure: { kind, ...extra, message } });
  if (signal || code === 130 || code === 143 || INTERRUPTED.includes(s.status))
    return fail('interrupted', 'interrupted', signal ? `ended by ${signal}` : s.status ?? `exit ${code}`);
  if (!s.result) {
    if (code === 0) return fail('unknown', 'no_result', 'the stream ended without a result event');
    const reason = notice.at(-1) ?? `exit ${code ?? 'unknown'} without a reason`;
    return fail(code === null ? 'unknown' : 'failed', CREDENTIALS.test(reason) ? 'credentials' : 'startup', reason);
  }
  if (s.permission_mode !== REVIEW_MODE.init && (s.permission_mode !== null || s.status === 'SUCCESS'))
    return fail('failed', 'permission_mode', `the review launch requires ${REVIEW_MODE.init} inside its wall, but init reported ${s.permission_mode ?? 'none'}`);
  if (s.status !== 'SUCCESS') {
    const message = `${s.status ?? 'no status'}: ${s.error ?? 'no error given'}`;
    return fail('failed', 'status', message, /\b402\b|prepayment credits are depleted|insufficient.*(?:quota|allowance|credits)/i.test(message) ? { code: 'paid_bound' } : {});
  }
  if (code !== 0) return fail('failed', 'exit', `result SUCCESS but exit ${code}`);
  if (!s.response?.trim()) return fail('unknown', 'no_result', 'SUCCESS without a response');
  return { ...base, state: 'answered', answer: s.response.trim() };
}
