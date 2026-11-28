// harnesses.mjs: the harness registry. Orbit launches harnesses (Claude Code, Codex, Mirror, Antigravity), not models, and each
// harness is a fork of code: the launcher's if/else (chain/launch-agent.sh), its monitor (chain/claude-agent.mjs,
// chain/codex-agent.mjs, chain/mirror-agent.mjs), its usage and context readers (chain/usage.mjs, chain/codex.mjs,
// chain/mirror.mjs), its status surfaces and its sandbox translation (ops/brainstorm.mjs). Those stay code. What this
// module holds is the fact each `=== 'codex'` fork used to encode, as a field: metering, plan limits, headroom advice
// and plan-check ask "how is this harness metered?" or "does it run under a time cap?" instead of "is this codex?"
// (the research note docs/research/routing-evidence.md, "Harness and model registry"). The registry chooses nothing:
// it describes the harnesses as they are, and the run-log's `provider` fields validate against its keys
// (chain/run.mjs). A harness is a row here plus the code the row names; the fields are that code's checklist.
//
// Fields:
//   title          the harness's name in a headroom line or verdict.
//   metering       'dollars': cost is estimated from tokens (chain/prices.json) and a dollar budget caps the agent
//                  (`claude --max-budget-usd`); 'tokens': token counts only, cost_usd null, no dollar allowance;
//                  'metered-dollars': the harness runs every model through a hosted provider that bills dollars
//                  Orbit never sees (Mirror through OpenRouter): no allowance, cost unknown rather than zero, and
//                  tokens from the harness's own records (the same value `engineMetering` gives a Codex plan that
//                  names `engine.model_provider`).
//   resume         whether a session can be resumed to answer a question (chain/transports/run-dir.mjs).
//   guards         'plugin-hooks': the Claude plugin's hooks hold Orbit's rules in the session; 'githooks-only':
//                  only the git hooks do, and the brief carries the rest (docs/PROVIDERS.md).
//   sandbox        the per-harness read-only sandbox translation in ops/brainstorm.mjs, by export name, or null:
//                  a harness with none is refused by every read-only seat (SEEDLING, Einstein, Socrates, the
//                  design-map refresh) before launch, never run through another harness's branch.
//   headroom       the account-window reader in ops/tokens.mjs, by export name, or null: a harness with none has
//                  no account window to read or warn on (its spend is capped at its hosted provider).
//   model_pattern  the model ids plan-check accepts for the harness (`engine.model`) besides its model rows below.
//   default_model  the model a plan without `engine.model` gets.
//   effort_values  the `engine.reasoning_effort` values the harness accepts; an empty list refuses the key.
//   time_limited   whether a unit runs under `limits.agent_minutes` (the plan snapshot always carries it then).
//   session_id     the shape of the session id the harness assigns and publishes (null: Orbit chooses a UUID).
//   child_limits   native child-limit adapter, or null when no qualified adapter exists.
//   batch          whether a BATCH unit can run on the harness: its branch in the launcher (chain/launch-agent.sh)
//                  and its monitor exist. Plan-check refuses a plan's engine or a project's default provider whose
//                  row says false, so no plan names a harness the launcher would start as another one.

export const HARNESSES = Object.freeze({
  claude: Object.freeze({
    title: 'Claude',
    child_limits: 'claude-env',
    metering: 'dollars',
    resume: true,
    guards: 'plugin-hooks',
    sandbox: 'claudeSettings',
    headroom: 'claudePlan',
    model_pattern: /^(claude-[A-Za-z0-9.\-[\]]+|(?:opus|sonnet|haiku|fable)(?:\[1m\])?)$/,
    default_model: 'claude-opus-5-5[1m]',
    effort_values: Object.freeze([]),
    time_limited: false,
    session_id: null,
    batch: true,
  }),
  codex: Object.freeze({
    title: 'Codex',
    child_limits: 'codex-disabled',
    metering: 'tokens',
    resume: false,
    guards: 'githooks-only',
    sandbox: 'codexArgs',
    headroom: 'codexLimits',
    model_pattern: /^gpt-[A-Za-z0-9.-]+$/,
    default_model: 'gpt-6.1-sol',
    effort_values: Object.freeze(['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']),
    time_limited: true,
    session_id: /^[0-9a-f-]{36}$/i,
    batch: true,
  }),
  // Reflection's Mirror, the native harness for Beam through a hosted provider (lib/mirror-adapter.mjs; docs/PROVIDERS.md,
  // "Mirror native adapter"). Every model enters by a row naming its hosted provider: the pattern matches nothing, so a
  // plan names the pair explicitly (`engine.model` and `engine.model_provider`). Wired seats: BATCH units
  // (chain/mirror-agent.mjs) and headless dispatch (ops/dispatch_headless.mjs); no read-only mode and no account
  // window are qualified, so `sandbox` and `headroom` are null and those seats refuse the id (EN-MVOJ0ATHSDVY).
  mirror: Object.freeze({
    title: 'Mirror',
    child_limits: null,
    metering: 'metered-dollars',
    resume: false,
    guards: 'githooks-only',
    sandbox: null,
    headroom: null,
    model_pattern: /^(?!)/,
    default_model: 'reflection/beam-1.0-501b-a23b',
    effort_values: Object.freeze(['none', 'low', 'medium', 'high', 'xhigh', 'max']),
    time_limited: true,
    session_id: /^[0-9a-f]{32}$/,
    batch: true,
  }),
  // Google's Antigravity CLI (`agy`), the harness for the Gemini 4 models on a project's own Gemini API key
  // (lib/antigravity-adapter.mjs; docs/PROVIDERS.md, "Antigravity adapter"). Every model enters by a pinned row: the
  // pattern matches nothing. Headless dispatch and BATCH units use the same unattended adapter.
  antigravity: Object.freeze({
    title: 'Antigravity',
    child_limits: null,
    metering: 'metered-dollars',
    resume: false,
    guards: 'githooks-only',
    sandbox: null,
    headroom: null,
    model_pattern: /^(?!)/,
    default_model: 'gemini-4-carbon-medium',
    effort_values: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']),
    time_limited: true,
    session_id: /^[0-9a-f-]{36}$/i,
    batch: true,
  }),
});

/** The harness ids, in registry order: the key set a run-log `provider` and a plan's `engine.provider` draw on. */
export const HARNESS_IDS = Object.freeze(Object.keys(HARNESSES));

/** The harness ids a BATCH unit can run on: the ones a plan's engine and a project's default provider may name. */
export const BATCH_HARNESS_IDS = Object.freeze(HARNESS_IDS.filter(id => HARNESSES[id].batch));

/** The harness a plan or launch line without a provider ran on, and the one an unknown id reads as. */
export const DEFAULT_HARNESS = 'claude';

/** Whether `id` is a registry key. Strict: the validators use this. */
export const isHarness = id => typeof id === 'string' && Object.hasOwn(HARNESSES, id);

/**
 * The row for `id`. An absent or unknown id reads as the default harness's row: the forks this replaces asked
 * "is this codex?" and treated everything else as Claude, so a snapshot without an engine, or a launch line from
 * before `provider` was logged, keeps the same answer.
 */
export const harness = id => isHarness(id) ? HARNESSES[id] : HARNESSES[DEFAULT_HARNESS];

/** How the harness `id` is metered: 'dollars', 'tokens' or 'metered-dollars' (see `harness` for an absent or unknown id). */
export const metering = id => harness(id).metering;

/** The harness ids whose row names an account-window reader: the ones headroom reads, warns on and steers between. */
export const WINDOWED_HARNESS_IDS = Object.freeze(HARNESS_IDS.filter(id => HARNESSES[id].headroom !== null));

/**
 * Why `model` may not seat a Claude-only role (the BATCH and program supervisors, the boundary session), or null: a
 * model row of another harness, or an id another harness's pattern claims, is that harness's selection, which those
 * seats refuse before launch rather than pass to `claude --model`. An id no harness claims passes to Claude as before.
 */
export function claudeOnlySeatProblem(model, rows = MODELS) {
  if (typeof model !== 'string') return null;
  const others = HARNESS_IDS.filter(id => id !== DEFAULT_HARNESS && (HARNESSES[id].model_pattern.test(model) || rows.some(r => r.id === model && r.harness === id)));
  return others.length ? `${JSON.stringify(model)} is a ${others.map(id => HARNESSES[id].title).join(' or ')} model (chain/harnesses.mjs): this seat runs on Claude Code only` : null;
}

// The model rows: the allow-list beyond each harness's `model_pattern`. A harness accepts a model id that matches
// its pattern or has a row here with its `harness`; a row is how an id outside the pattern (an open-weight model
// served to Codex through a custom provider) enters a plan, and the pattern is what keeps a Claude id out of a
// Codex plan (docs/research/model-intake-harnesses.md, "Open-weight door"). Every shipped default and every
// engine model of a plan on `main` has a row; tests/harnesses.test.mjs pins that.
//
// Fields:
//   id        the model id as a plan's `engine.model` names it.
//   harness   the registry key of the harness that runs it.
//   provider  the id the harness's launch selects the model's provider by: Codex's `model_provider` (`openai` is
//             its reserved default; a custom `[model_providers.<id>]` table in the machine's Codex config is
//             another), which a plan names as `engine.model_provider` and plan-check checks against this field;
//             null where the harness selects no provider (Claude Code runs on its account alone), so no plan may
//             name one for the model.
export const MODELS = Object.freeze([
  Object.freeze({ id: 'claude-opus-5-5[1m]', harness: 'claude', provider: null }),
  Object.freeze({ id: 'claude-fable-5-1[1m]', harness: 'claude', provider: null }),
  Object.freeze({ id: 'gpt-6.1-sol', harness: 'codex', provider: 'openai' }),
  // Codex's frontier model, on Codex's own account like gpt-6.1-sol.
  Object.freeze({ id: 'gpt-6-astra', harness: 'codex', provider: 'openai' }),
  Object.freeze({ id: 'deepseek-flash', harness: 'codex', provider: 'deepseek' }),
  Object.freeze({ id: 'deepseek-v4-pro', harness: 'codex', provider: 'deepseek' }),
  // The open-weight trial's candidate (CH-MVHREO6SD9QN): OpenRouter's slug, served to Codex through the machine's
  // `[model_providers.openrouter]` table; a plan names it with `engine.model_provider: openrouter`.
  Object.freeze({ id: 'reflection/beam-1.0-501b-a23b', harness: 'codex', provider: 'openrouter' }),
  // The same slug on its native harness: Beam through Mirror, keyed by OpenRouter (`--api openrouter`).
  // A row is (harness, id): the Codex row above stays
  // first, so a lookup without a harness still finds it, and a lookup with one finds its own.
  Object.freeze({ id: 'reflection/beam-1.0-501b-a23b', harness: 'mirror', provider: 'openrouter' }),
  // Reflection's own API: the native tool-using route qualified by RS-MVUBTHCDWW48. Plans name both fields.
  Object.freeze({ id: 'Beam-1.0-501B-A23B', harness: 'mirror', provider: 'reflection' }),
  // Gemini 4 through Antigravity on the Gemini API (`modelProvider: gemini`) or Google subscription (`google-sub`):
  // the slugs `agy models` lists, each with its effort in its name (lib/router/profiles.mjs pins profiles per tier).
  Object.freeze({ id: 'gemini-4-hydrogen-low', harness: 'antigravity', provider: 'google' }),
  Object.freeze({ id: 'gemini-4-hydrogen-xhigh', harness: 'antigravity', provider: 'google' }),
  Object.freeze({ id: 'gemini-4-carbon-medium', harness: 'antigravity', provider: 'google' }),
  Object.freeze({ id: 'gemini-4-neon-high', harness: 'antigravity', provider: 'google' }),
  Object.freeze({ id: 'gemini-4-neon-xhigh', harness: 'antigravity', provider: 'google' }),
]);

/**
 * The model row for `id`, or null: the row of `harnessId` when one is given (two harnesses may serve one slug), else
 * the first row with that id. `rows` is the registry's unless a caller (a test) passes its own.
 */
export const modelRow = (id, rows = MODELS, harnessId = null) =>
  rows.find(r => r.id === id && (harnessId === null || r.harness === harnessId)) ?? null;

/** Whether the harness `harnessId` accepts the model id `model`: its pattern, or a row of that harness. */
export const acceptsModel = (harnessId, model, rows = MODELS) =>
  typeof model === 'string' && (harness(harnessId).model_pattern.test(model) || rows.some(r => r.harness === harnessId && r.id === model));

/** The distinct provider ids the harness's rows name, in row order: nonempty means a plan can point it at another account. */
export const modelProviders = (harnessId, rows = MODELS) => [...new Set(rows.filter(r => r.harness === harnessId && r.provider !== null).map(r => r.provider))];

/**
 * How a plan's engine is metered: the harness's `metering`, unless the plan names a `model_provider`, when the
 * unit's dollars are capped at that provider and unknown here ('metered-dollars'): Orbit has no rate card for it,
 * so a program counts the unit as unknown rather than zero (chain/program-model.mjs).
 */
export const engineMetering = engine => typeof engine?.model_provider === 'string' && engine.model_provider ? 'metered-dollars' : metering(engine?.provider);

// Morse's capabilities (lib/morse/capabilities.mjs, docs/MORSE.md, "Harness capabilities"), per harness and launch mode:
// what Morse may rely on that harness for, and on what evidence. Not the `resume` field: resuming a session to answer a
// chain question proves none of these. A status is 'qualified' (Orbit's own mechanism, proven by its tests on every
// version), 'documented' (the provider documents it; Morse uses it only once a probe for the installed client version is
// recorded) or absent (unsupported: the capability result says so and the fallback is the operator's route).
//
// Capabilities:
//   discover        Orbit can find and identify the session.
//   notice          a message from Morse reaches the session at its next turn boundary.
//   wake            a message wakes an idle session.
//   capture         a question the session asks becomes a Morse question.
//   answer          Morse's answer reaches the pending question, and the session continues with it.
//   continue        a completed turn can be continued with an answer.
//   pause           the session can pause and Orbit can verify its writers have stopped (transfers need it).
//   keep-ownership  the session's worktree ownership survives its resume.
//   evidence        the session reports delivery and application evidence.
const CLI = { status: 'qualified', evidence: 'orbit morse ask --wait: the answer is the command\'s output (tests/morse-claude.test.mjs)' };
const MORSE_HOOK = { status: 'qualified', evidence: 'plugin/hooks/morse.mjs at each turn boundary (tests/morse-claude.test.mjs)' };
const CLAUDE_ASK = { status: 'documented', evidence: 'https://code.claude.com/docs/en/hooks#tools-that-require-user-interaction: PreToolUse allow with updatedInput.answers' };
const CLAUDE_INBOUND = { status: 'documented', evidence: 'https://code.claude.com/docs/en/cross-session-messaging: crossSessionInbound accept in the launch --settings' };
const CLAUDE_PAUSE = { status: 'documented', evidence: 'orbit morse transfer release: the session releases when paused, and Orbit checks no other process works in the worktree (lib/morse/transfer.mjs)' };
// Codex app-server (lib/morse/codex-client.mjs): what docs/research/morse-codex-app-server.md observed on codex-cli 0.169.0,
// still documented until a probe for the installed client is recorded.
const CODEX_INPUT = { status: 'documented', evidence: 'docs/research/morse-codex-app-server.md (codex-cli 0.169.0): item/tool/requestUserInput in Default mode with thread config features.default_mode_request_user_input, the answers envelope accepted, serverRequest/resolved' };
const CODEX_TURN = { status: 'documented', evidence: 'docs/research/morse-codex-app-server.md (codex-cli 0.169.0): a new turn/start on the completed thread quoted the message' };
const CODEX_RESUME = { status: 'documented', evidence: 'docs/research/morse-codex-app-server.md (codex-cli 0.169.0): a fresh app-server resumed the persisted thread (thread/resume) and a new turn quoted the message' };
const CODEX_PAUSE = { status: 'documented', evidence: 'docs/research/morse-codex-app-server.md (codex-cli 0.169.0): turn/interrupt ended the turn as interrupted and cleared its request; the child stays alive until stdin closes and SIGTERM' };
export const MORSE_CAPABILITIES = Object.freeze({
  claude: Object.freeze({
    interactive: Object.freeze({ discover: CLI, notice: MORSE_HOOK, wake: CLAUDE_INBOUND, capture: MORSE_HOOK, answer: CLAUDE_ASK, evidence: MORSE_HOOK, pause: CLAUDE_PAUSE, 'keep-ownership': { status: 'qualified', evidence: 'plugin/lib/worktree-owner.mjs: a successor in the same process owns the lock' } }),
    headless: Object.freeze({ discover: CLI, notice: MORSE_HOOK, capture: CLI, answer: CLI, evidence: CLI, pause: CLAUDE_PAUSE, continue: { status: 'documented', evidence: 'claude -p --resume <session>' } }),
  }),
  codex: Object.freeze({
    interactive: Object.freeze({ discover: { status: 'qualified', evidence: 'ops/for_you.mjs: waiting root sessions' } }),
    exec: Object.freeze({ discover: CLI, capture: CLI, answer: CLI, evidence: CLI, notice: { status: 'qualified', evidence: 'orbit morse inbox at phase boundaries, by prose' } }),
    'app-server': Object.freeze({ discover: CLI, capture: CODEX_INPUT, answer: CODEX_INPUT, evidence: CODEX_INPUT, notice: CODEX_TURN, continue: CODEX_TURN, wake: CODEX_RESUME, pause: CODEX_PAUSE }),
  }),
  mirror: Object.freeze({
    exec: Object.freeze({
      discover: { status: 'qualified', evidence: 'ops/dispatch_headless.mjs records the native conversation id in record.json (tests/mirror-workers.test.mjs)' },
      evidence: { status: 'qualified', evidence: 'lib/mirror-adapter.mjs launch record' },
    }),
    acp: Object.freeze({ capture: { status: 'documented', evidence: 'https://github.com/reflection-oss/mirror/blob/main/mirror-cli/README.md: ACP client sessions' } }),
  }),
  antigravity: Object.freeze({
    exec: Object.freeze({
      discover: { status: 'qualified', evidence: 'ops/dispatch_headless.mjs records the native conversation id in run.json (tests/dispatch-headless.test.mjs)' },
      evidence: { status: 'qualified', evidence: 'lib/antigravity-adapter.mjs launch record and stream outcome' },
    }),
  }),
});
