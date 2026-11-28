# Antigravity harness (Gemini 4) implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline, task by task.

**Goal:** Make Google's Gemini 4 models launchable and measurable from Orbit through the Antigravity CLI (`agy`):
a fourth harness row, an adapter, a provider key, three paid Router profiles ranked last in their tiers, opt-in
activation and a pinned headless dispatch.

**Architecture:** One adapter module (`lib/antigravity-adapter.mjs`) owns everything Orbit knows about `agy`:
its pinned version, preflight, launch plan, stream reader and failure rules. The registry row, the Router
profile, activation and dispatch only name that adapter; none of them learns `agy` flags. Google is opt-in per
project: an activation without `homes.google` or `bounds.google` is byte-for-byte what it is today.

**Tech Stack:** Node.js (node:test), zsh for the dispatch shell half, no new dependency.

**Spec:** backlog/nf-mwwrkc0ochur.md (acceptance criteria AC1–AC9).

## What the earlier integrations taught (Mirror, DeepSeek)

Orbit has added a harness or provider twice. This plan keeps what those efforts settled:

- **A harness is a registry row plus the code it names** (project map
  PH30DE816294D2972DFF9A-S1-REGISTRY_REOPENED_AS_HARNESS_MODEL_TABLE,
  PH13B8C25F462A7B1B192C-S1-CAPABILITY_FIELD_NOT_LITERAL). No new `=== 'antigravity'` fork where a field can
  answer; where a fork is unavoidable it sits beside the Mirror one.
- **An unknown harness id reads as Claude** (PH13B8C25F462A7B1B192C-S1-UNKNOWN_HARNESS_DEFAULT), so every site
  the new id can reach either handles it or refuses it by name. "Lessons applied" lists the sites.
- **`--provider` pins the harness; a pinned launch never falls back** (T-MWAIWJYTWT4N, commit 34919608).
- **An activation must not outlive a paid bound it copies** (BF-MWSO8QNFBKG2).
- **Unknown cost is never zero**; a paid launch reserves before it starts and keeps the reservation when usage
  is unknown (T-MW8JQ9MQL0XF).
- **Publish the completed record before the exit marker** (commit a77f82b7), and let a test wait for the
  detached monitor before its fixture is removed (T-MW8NR4KFLLLC).
- **Tests never see the operator's provider variables or HOME**
  (PHD8CD5968CEF3115D6BD5-S1-PROVIDER_COLOR_ENV_LEAK_TESTS,
  PH038E2C548378591EF09C-S1-FIXTURE_ISOLATED_FROM_OPERATOR_HOME): `withoutOrbitEnv`, a temporary HOME, a stub
  executable on a scratch PATH.

The full review of both efforts is in "Lessons applied", at the end.

## Facts checked on 2026-11-26, and what could not be checked

Read from antigravity.google/docs (cli/headless, cli/reference, install, cli/troubleshooting, models,
permissions) and aistudio.google.com/docs/pricing.

- `agy -p <prompt> --output-format stream-json` emits NDJSON `{"event":"init"|"step_update"|"result", ...}`.
  `result` carries `conversation_id`, `status`, `response`, `usage`.
- Two vocabularies describe permissions, and they do not contradict each other. The *agent mode* (`--mode`,
  the task file's "runs in `auto` when available, otherwise `default`" since v1.5.7) decides what proceeds
  without asking: in `auto`, workspace edits proceed inside the terminal sandbox and anything else needs an
  approval nobody can give, which is soft-denied with exit 0. The *tool permission* is what `init.permission_mode`
  reports: `request-review` by default, `always-proceed` under `--dangerously-skip-permissions`
  (`proceed-in-sandbox` and `strict` also exist). The adapter reads the second.
- The documented usage examples have `total_tokens = input_tokens + output_tokens` with `thinking_tokens` and
  `cache_read_tokens` both non-zero and smaller: thinking is already inside output, and cache reads inside input.
- `--effort` takes `low|medium|high|xhigh|max`; `--model` takes a slug such as `gemini-4-neon-high`.
- API-key mode needs `{"modelProvider":"gemini"}` in `~/.gemini/antigravity-cli/settings.json` and
  `GEMINI_API_KEY`. `GOOGLE_API_KEY` and `.env` have no effect. `GOOGLE_GEMINI_BASE_URL` redirects the endpoint;
  `AGY_ADC_AUTH` switches to application-default credentials. `AGY_CLI_DISABLE_AUTO_UPDATE` exists.
- There is no home or config-directory flag. Sign-in tokens live in the OS keychain (macOS item
  `Antigravity CLI`), not under `~/.gemini`. On macOS a process under another HOME does not find the login
  keychain (seen with Claude Code under a scratch HOME, RS-MVZTE3LGFNRJ), which is evidence that a separate HOME
  hides the sign-in, not proof for `agy`.
- Google publishes Gemini API prices per million tokens (Standard, paid tier): Neon 3.00 in / 15.00 out /
  0.15 cached; Carbon 2.00 / 10.00 / 0.10 until 2026-11-30, then 4.00 / 20.00 / 0.20; Hydrogen 1.50 / 7.50 /
  0.075. Thinking tokens bill as output.
- **Not checked: `agy` is not installed on this machine and it has no Gemini key.** Five things are documented
  or inferred, not observed: the `agy --version` text; the soft-denial notice's wording; whether `--effort` is
  accepted beside an effort-suffixed slug; whether a separate HOME hides a cached Google sign-in; and how the
  usage counters reconcile with a bill. Task 0 observes them if the operator provides the CLI and a key. Without
  that, the adapter records each as `documented`, the fixtures are shaped from the documented examples, and
  nothing can route to Gemini until the operator records `antigravity-profile` evidence from a live run (Task 5).

## Global constraints

- Work only in this worktree and branch. No `npm test` locally; `orbit test affected`, then `node --test <files>`.
- Orbit stays general: no project, person, home folder or secret in any file (`tests/scan.test.mjs`).
- A project that never names `homes.google` or `bounds.google` sees no change: same activation record, same
  blockers, same DeepSeek and Mirror messages.
- The key's value reaches only the `agy` child process. No credential is copied into a worker home.
- Every refusal names its fix. No refusal falls back to Claude, Codex or Mirror.
- Cost is null when usage or a price is missing, never 0.
- Out of scope (follow-ups, Task 8): the BATCH unit and its monitor, the interactive tab, the chooser row,
  Router children, the read-only seats, promotion above existing profiles, Google sign-in or Vertex.

## Decisions this plan makes (recorded as agent decisions in the task file and PR body)

1. **Slug and effort.** Profiles pin the effort-suffixed slugs (`gemini-4-hydrogen-low`,
   `gemini-4-carbon-medium`, `gemini-4-neon-high`) and also pass `--effort` with the same value.
   `nativeEfforts('antigravity', slug)` returns the one effort in the slug's suffix, so a profile can never ask
   for an effort its slug contradicts. Rejected: slug only (AC2 names `--effort`); an un-suffixed slug with
   `--effort` (`agy models` lists none for Gemini 4).
2. **Opt-in activation.** Google's profiles, build, G1, surface and bound are required only when the settings
   file names `homes.google` or `bounds.google`. Rejected: required for everyone (breaks every current
   activation); a `--with-google` flag (a second place to say the same thing).
3. **Unattended only, and only under yolo.** The adapter's one permission mode is `--dangerously-skip-permissions`
   (`always-proceed`), so the profiles carry `permissions: ['unrestricted-write']` and the pinned dispatch
   refuses, before the worktree, in a repository where yolo is off. Rejected: `--mode auto --sandbox` as a
   workspace-write boundary (the better boundary, but unqualified: it needs the terminal sandbox, which business
   accounts lack, and a push or a network call would be soft-denied and fail the run; it becomes a follow-up);
   run all-approved without yolo (Orbit's bypass flags come from yolo everywhere else).
4. **The worker HOME hides the operator's tools too.** With `HOME` swapped, git loses its global identity and
   `gh` its sign-in. The launch plan passes `GIT_CONFIG_GLOBAL` (the operator's global git config, when one
   exists) so the worker can commit, and `AGY_CLI_DISABLE_AUTO_UPDATE=1` so the pinned version holds. It passes
   no token. A Gemini worker may therefore be unable to push or open a pull request; docs say so and a
   follow-up is minted. Rejected: link the operator's keychain into the worker home (that is the sign-in the
   separate HOME exists to hide); copy a `gh` token (copies a credential).
5. **Prices.** `chain/prices.json` gets the three families at Google's Standard paid rates, Carbon at its rate
   from 2026-12-01. A Carbon run before that date therefore settles at up to twice its bill, for five days;
   it is never under-stated, which is the direction a spending ceiling can tolerate. A run with usage settles
   its reservation at tokens × price; a run without usage keeps the reservation. The table stays an estimate,
   as its `about` already says of every row. Rejected: leave cost unknown
   (each launch would hold its whole bound until settled by hand); the pre-December Carbon rate (wrong within
   the week); effective-dated rows (a new price-table shape for a five-day window).
7. **What counts as the google bound.** Orbit records the bound; Google enforces it. The settings file must
   cite a limit Google itself stops at (a prepaid balance or a hard project quota). A budget alert stops nothing
   and is not a bound. Activation cannot check this, so docs/ROUTER-ADOPTING.md says it and Task 0 asks the
   operator which control their account has. Rejected: accept any reference silently (a paid route with no
   real cap); refuse google until Orbit can read the cap (no such reader exists for DeepSeek either).
6. **BATCH refuses the harness until its unit exists.** The registry gains a `batch` field (true for claude,
   codex, mirror; false for antigravity) and plan-check refuses an engine or default provider whose row says
   false. Rejected: leave plan-check accepting it (a plan the launcher cannot run); a name check in plan-check
   (the fork the registry exists to remove).

## File map

| File | Change |
|---|---|
| `lib/antigravity-adapter.mjs` | new: `AGY_CHECKED`, `findExecutable`, `workerPaths`, `preflight`, `launchPlan`, `readStream`, `readOutcome`, `launch`, `AntigravityAdapterError` |
| `chain/antigravity.mjs` | new: `antigravityRunUsage(eventsText, model)` → `{ tokens, model, cost_usd }` or null (the adapter's reader plus `priceFor`) |
| `chain/harnesses.mjs` | `antigravity` row, three MODELS rows, `batch` field on every row, header comment |
| `templates/capabilities.yaml` | three routes |
| `chain/plan-check.mjs` | refuse a provider whose row has `batch: false` |
| `chain/prices.json` | three Gemini 4 rows, `about` names the source and date |
| `chain/usage.mjs` | `--provider antigravity --log <events.jsonl>` |
| `lib/router/provider-key.mjs` | `google` → `GEMINI_API_KEY`; export `providerService(provider)` |
| `lib/router/provider-home.mjs` | `googleSettings()`, `prepareGoogleHome({ home, check, env })` |
| `lib/router/profiles.mjs` | three profiles, PREFERENCES, RECOVERY, `nativeEfforts` |
| `lib/router/launch.mjs` | `antigravityLaunch(assignment, { writable, workerHome, build })`, `harnessCommand(harness)` |
| `lib/router/launch-site.mjs` | `ROUTED_HARNESSES`, the build probe by command, the adapter branch |
| `lib/router/activation.mjs` | opt-in google: homes, builds, surface, G1, bound, grants; readiness reasons |
| `lib/router/project-guards.mjs` | antigravity refuses a project with Codex controls, as Mirror does |
| `lib/router/launch-log.mjs`, `lib/router/unattended.mjs` | `authMode('antigravity')` is `api-key`; the paid provider default |
| `ops/router.mjs` | `provider-home --provider google`, `guard-check --provider google`, usage text |
| `ops/dispatch_headless.mjs` | `PROVIDERS`, `pinnedProfileReady`, `monitorAntigravity`, usage text |
| `bin/orbit`, `ops/agents.zsh` | `--provider antigravity` with its three profiles |
| `plugin/lib/autonomy.mjs` | `FLAGS.antigravity` |
| `plugin/lib/worktree-owner.mjs`, `ops/stranded_resume.mjs` | the lasting `orbit:session=antigravity:<ms>` reservation, as Codex and Mirror have |
| `ops/agent_holds.mjs` | an `agy` process is an agent to the hold scan and the double-dispatch guard |
| `lib/router/dispatch.mjs` | "Let Orbit decide" may hand a decision for antigravity to this site |
| `ops/drain.mjs` | `--provider antigravity` refused: a drain carries no profile |
| `docs/MORSE.md`, `lib/operator-help.mjs` | the fourth harness where they list three |
| `ops/task_brief.mjs`, `ops/agent_labels.mjs`, `ops/task_actuals.mjs`, `lib/pack-delivery.mjs`, `lib/inbox.mjs` | the antigravity form, label, actuals identity and delivery kinds |
| `tests/antigravity-adapter.test.mjs`, `tests/fixtures/antigravity/*` | new |
| `tests/helpers/practical-router.mjs` | `fixtureActivation(..., { google: true })` |
| `tests/harnesses.test.mjs`, `tests/router-provider-key.test.mjs`, `tests/router-practical.test.mjs`, `tests/router-grants.test.mjs`, `tests/dispatch-headless.test.mjs` | the named cases |
| `tests/fixtures/review-coverage-extra/antigravity-adapter.json` | the new test file's coverage rows |
| docs, `changelog.d/nf-mwwrkc0ochur.md`, `backlog/` | Task 7 and Task 8 |

## Review focus

The inputs the criteria imply but do not name, each pinned by a test in the task that owns the code:

1. A stream that ends without a `result` event (killed, truncated last line) is `unknown`, never answered (Task 2).
2. `init.permission_mode` other than `always-proceed` is a failure although the flag was passed (Task 2).
3. The worker home is a symlink to the operator's `~/.gemini` parent, or the same folder by another path (Task 2, Task 6).
4. An activation written before this change, with no google keys, still reads, routes and renews (Task 5).
5. A Keychain-held `GEMINI_API_KEY` reaches only an `agy` child: asking `providerEnv` for another provider adds
   nothing (Task 3). A key the operator *exports* is inherited by every child, as an exported
   `DEEPSEEK_API_KEY` is today; the docs say so, and this task does not change that.

## Order of work

Task 0 needs the operator (a CLI install and a key), so it is asked for at once and does not hold up the tasks
that do not depend on what it observes: Tasks 1, 3, 4 and 5 touch no stream, version text or notice wording.
Tasks 2 and 6 do, and come last. If Task 0's answers arrive before them, their fixtures are the recorded
streams; if not, they are built from the documented examples and the live qualification stays a minted
follow-up that activation already waits on.

---

### Task 0: One live turn before the stream-dependent code (operator access)

Smoke one before bulk: one real `agy` turn costs cents and settles the five unobserved facts.

- [ ] Ask the operator (`access`) for `agy` 1.5.16 on this machine and a `GEMINI_API_KEY` for a scratch run,
  and which Google control caps the key's spend.
- [ ] Under a scratch HOME holding only the settings file, in a scratch git repository: `agy --version`; one
  `agy -p` turn that edits a file and runs a command, with `--output-format stream-json --model
  gemini-4-hydrogen-low --effort low --dangerously-skip-permissions`; the same turn without the bypass flag
  (the soft-denial notice); the same turn with the key unset (does it fail, or use a sign-in?).
- [ ] Save the streams, trimmed and with no key or account text, as tests/fixtures/antigravity/*.ndjson; set
  `AGY_CHECKED.evidence` to `observed` for each fact seen; correct this plan where an observation differs.

### Task 1: Registry row, routes and the BATCH refusal (AC1)

**Files:** modify `chain/harnesses.mjs`, `templates/capabilities.yaml`, `chain/plan-check.mjs`,
`ops/agent_labels.mjs`; test `tests/harnesses.test.mjs`, `tests/backlog-spec.test.mjs` (unchanged, must pass),
the plan-check test file that covers `engine.provider`.

**Produces:** `HARNESSES.antigravity` = `{ title: 'Antigravity', child_limits: null, metering: 'metered-dollars',
resume: false, guards: 'githooks-only', sandbox: null, headroom: null, model_pattern: /^(?!)/, default_model:
'gemini-4-carbon-medium', effort_values: ['low','medium','high','xhigh','max'], time_limited: true, session_id:
/^[0-9a-f-]{36}$/i, batch: false }`; MODELS rows `{ id, harness: 'antigravity', provider: 'google' }` for
`gemini-4-hydrogen-low`, `gemini-4-carbon-medium`, `gemini-4-neon-high`; `batch: true` on the other three rows;
`MORSE_CAPABILITIES.antigravity.exec` = `{ discover, evidence }`, citing the dispatch record and the adapter's
launch record (tests/morse-host.test.mjs requires a row per harness id, so it lands with the row; the dispatch
case it cites lands in Task 6 of the same pull request).

- [ ] Write `antigravity harness row describes agy` in tests/harnesses.test.mjs: the fields above; the three
  rows; `acceptsModel('antigravity', 'gemini-4-neon-high')` true and `'gemini-4-argon-high'` false;
  `claudeOnlySeatProblem('gemini-4-neon-high')` names Antigravity; a read-only seat refuses it (drive the seat's
  real refusal in ops/brainstorm.mjs the way the Mirror case in tests/mirror-workers.test.mjs does); update the
  id list and FIELDS. Add a plan-check case: `engine.provider: antigravity` is refused with "no BATCH unit".
- [ ] Run both files; expect the new case to fail.
- [ ] Add the row, the model rows, the `batch` field and its header line; the three routes
  (`efforts: [low, medium, high, xhigh, max]`, `hooks: false`, `metering: metered-dollars`, `resume: false`,
  `max_context: null`, `tools: []`); the plan-check refusal; the headless label.
- [ ] Run `node --test tests/harnesses.test.mjs tests/backlog-spec.test.mjs` and the plan-check file; expect pass.
- [ ] `ops/backlog_cli.mjs ac NF-MWWRKC0OCHUR AC1`; commit.

### Task 2: The adapter (AC2, first half)

**Files:** create `lib/antigravity-adapter.mjs`, `tests/antigravity-adapter.test.mjs`,
`tests/fixtures/antigravity/{success,error-status,soft-denied,missing-usage,no-result}.ndjson`,
`tests/fixtures/review-coverage-extra/antigravity-adapter.json`.

**Produces:**

- `AGY_CHECKED` = `{ version: '1.5.16', date: '2026-11-26', evidence: 'documented', command: 'agy', keep:
  'AGY_CLI_DISABLE_AUTO_UPDATE=1', sources: [...] }`.
- `parseVersion(text)` → the first `\d+\.\d+\.\d+` in `agy --version` output, or null.
- `workerPaths(workerHome)` → `{ home, settings }` (`<home>/.gemini/antigravity-cli/settings.json`).
- `preflight({ env, worktree, workerHome, executable = null, probe = spawnSync })` → `[{ code, message }]` with
  codes `executable`, `version`, `credentials`, `base_url`, `auth_override`, `worker_home`, `settings`, `worktree`.
- `launchPlan({ brief, worktree, model, effort, workerHome, env, executable = null, printTimeout = null })` →
  `{ command, args, cwd, env, record }`; args are `['-p', brief, '--output-format', 'stream-json', '--model',
  model, '--effort', effort, '--dangerously-skip-permissions']`; `env` is the caller's with `HOME` = worker home,
  `GEMINI_API_KEY` kept, `AGY_CLI_DISABLE_AUTO_UPDATE: '1'`, `GIT_CONFIG_GLOBAL` when the operator has a global
  git config and none is set; throws `AntigravityAdapterError(code, message)`.
- `readStream(text)` → `{ conversation, permission_mode, model, response, status, usage, error, result }`;
  `usage` is `{ input, cache_creation: 0, cache_read, output }`, or null when the `result` has none or a count
  is not a non-negative integer. `total_tokens` decides the two ambiguities instead of the field names:
  thinking is added to output only when `total = input + output + thinking` (it is already inside output when
  `total = input + output`, as in the documented examples); cache reads are subtracted from input only when
  they fit inside it. A `total_tokens` that matches neither sum makes usage null: an unknown, not a guess.
- `readOutcome({ stdout, stderr, code, signal, cancelled })` → `{ state: 'answered'|'failed'|'interrupted'|
  'unknown', answer, session, usage, failure: { kind, message }|null, exit, cost_usd: null }`. Failure kinds:
  `permission_mode` (init is not `always-proceed`), `soft_denied` (stderr notice), `status` (result not
  SUCCESS), `no_result`, `interrupted`, `startup`.
- `launch(plan, { spawn, onStdout })` → `{ pid, session, done, cancel }`, shaped as the Mirror adapter's.

- [ ] Record the fixtures from the documented example lines (one conversation id, an `init` with
  `always-proceed`, two `step_update`, a `result`); vary one thing per fixture.
- [ ] Write the tests, each under a temporary HOME with `withoutOrbitEnv`, with a stub `agy` on a scratch PATH
  that answers `--version` and replays the fixture named by `STUB_STREAM`, logging its argv and environment:
  preflight refusals one by one (missing executable; version `1.4.0`; no key; `GOOGLE_GEMINI_BASE_URL` set;
  `AGY_ADC_AUTH` set; settings absent, unreadable, or without `modelProvider`; worker home equal to HOME, and a
  symlink alias of it), each asserting the message names its fix; the launch plan's argv and the stub's logged
  `HOME` and key; `launch` over each fixture asserting state, answer, usage buckets and failure kind; the
  no-result stream and a truncated last line are `unknown`.
- [ ] Run; expect failure (module missing). Implement. Run; expect pass.
- [ ] Add the coverage-extra rows; run `node --test tests/review-inventory.test.mjs`.
- [ ] Commit.

### Task 3: Provider key and worker home (AC3, AC2 second half)

**Files:** modify `lib/router/provider-key.mjs`, `lib/router/provider-home.mjs`, `ops/router.mjs`; tests in
`tests/router-provider-key.test.mjs`, `tests/antigravity-adapter.test.mjs`.

**Produces:** `providerService('google') === 'GEMINI_API_KEY'`; `prepareGoogleHome({ home, check = false, env })`
→ `{ home, file, status: 'would-prepare'|'prepared'|'present', writes }`, default home
`~/.orbit/router/workers/google`, throwing when the home is the operator's HOME or resolves to it, and when a
settings file exists with different content.

- [ ] Write `google provider key resolves GEMINI_API_KEY per project`: the environment value, the Keychain stub
  (`-s GEMINI_API_KEY`, the mapped account), the unmapped project, a non-darwin platform, and `providerEnv`
  adding the key only for `google` (asking for `deepseek` with `GEMINI_API_KEY` mapped adds nothing).
- [ ] Write provider-home cases through `ops/router.mjs` `main`: `--check` prints the paths and writes nothing;
  a second run is `present`; a different existing file refuses and is left intact; the operator's HOME refuses;
  no file but `settings.json` exists afterwards.
- [ ] Run, fail, implement, pass. `ac AC3`; commit.

### Task 4: Profiles, eligibility and the routed launch (AC4)

**Files:** modify `lib/router/profiles.mjs`, `lib/router/activation.mjs` (`profileReadiness`),
`lib/router/launch.mjs`, `lib/router/launch-site.mjs`, `lib/router/project-guards.mjs`,
`lib/router/launch-log.mjs`, `lib/router/unattended.mjs`; test `tests/router-practical.test.mjs`.

**Produces:** profiles `hydrogen-low`, `carbon-medium`, `neon-high` (`harness: 'antigravity'`, `provider:
'google'`, `paid: true`, `permissions: ['unrestricted-write']`); PREFERENCES `small: [..., 'hydrogen-low']`,
`ordinary: [..., 'carbon-medium']`, `complex: [..., 'neon-high']`; RECOVERY `hydrogen-low → [sol-medium,
fable-medium]`, `carbon-medium` and `neon-high → [astra-high, opus-high]`; `antigravityLaunch` returning
`{ refused, args: ['--model', m, '--effort', e], env: {} , workerHome }` and refusing `antigravity-read-only-
unavailable`, `antigravity-build-unqualified`, `worker-home-required`, `effort-unsupported`;
`harnessCommand('antigravity') === 'agy'`. `profileReadiness` reasons for google: build unavailable, `dedicated
google worker home missing`, `Antigravity worker settings missing or without "modelProvider": "gemini"`,
`GEMINI_API_KEY missing`, `google requires an enforced paid allowance`, and `<id> is not in the current
activation` when the activation's profile list lacks it.

- [ ] Write `gemini profiles rank last and recover off-provider`: for each tier, remove the profiles ahead one
  at a time and assert the Gemini profile is chosen only when none is left; `extraction` and `consequential`
  equal their current lists; each RECOVERY target is a non-google profile; over a google fixture activation,
  removing in turn the activation, the key, the worker home and the bound excludes the profile with a
  `profile-unavailable` (or, with no activation, an admission) reason whose detail names what is missing.
- [ ] Run, fail, implement, pass. Run the files `orbit test affected` lists; repair any list a new harness id
  lengthens (report keys, usage text). `ac AC4`; commit.

### Task 5: Activation (AC6)

**Files:** modify `lib/router/activation.mjs`, `ops/router.mjs` (help text), `tests/helpers/practical-router.mjs`;
test `tests/router-grants.test.mjs`.

**Produces:** in `activationPreview`, `google = Boolean(settings.homes?.google || settings.bounds?.google)`.
When false, nothing below runs and Gemini profiles are left out of `record.profiles` and the grants. When true:
`homes.google` defaults to the workers folder; `builds.antigravity` is probed with `agy --version`; the
`antigravity-profile` surface needs policy-specific evidence; G1 is read for surface `antigravity`;
`bounds.google` is checked like DeepSeek's and joins the expiry that `--days` must fit; `approvedBounds` gains
`antigravity`; qualifications for the three profiles carry `roles: ['implement']`.

- [ ] Write `google bound caps the activation like deepseek`: a settings file with google keys and every piece
  present is ready and lists the three profiles; without the surface record the blocker is `antigravity-profile:
  policy-specific compatibility evidence required`; a google bound expiring first blocks with the bound's time
  and a fractional `--days` that then fits; an expired or missing bound blocks; the same settings without any
  google key is ready with exactly today's profile list and no antigravity key anywhere in the record. Drive
  one case through `orbit router activate --check` (`ops/router.mjs` `main`).
- [ ] Pin backward compatibility, because the operator's own activation renews on 2026-11-30: capture
  `activationPreview(...).record` for the existing fixture settings before touching activation.mjs, and assert
  after the change that it is deeply equal (same keys, same order of profiles, grants and gates). A record
  written before this change, with no google key, still reads through `readActivation` and still routes a
  DeepSeek pinned dispatch (the existing cases, unchanged).
- [ ] Add `google: true` to `fixtureActivation`: worker home with its settings file, bound, surface, G1, build
  `agy 1.5.16`, a stub `agy`, `GEMINI_API_KEY: 'fixture-only'`.
- [ ] Run, fail, implement, pass; run the existing activation cases in tests/router-practical.test.mjs unchanged.
  `ac AC6`; commit.

### Task 6: The pinned headless dispatch (AC5)

**Files:** modify `ops/dispatch_headless.mjs`, `bin/orbit`, `ops/agents.zsh`, `plugin/lib/autonomy.mjs`,
`ops/task_brief.mjs`, `ops/task_actuals.mjs`, `lib/pack-delivery.mjs`, `lib/inbox.mjs`, `chain/prices.json`,
`chain/usage.mjs`; create `chain/antigravity.mjs`; test `tests/dispatch-headless.test.mjs`.

**Produces:**

- `pinnedProfileReady` accepts `codex` with `flash-low|pro-high` (messages unchanged) and `antigravity` with the
  three Gemini profiles, through one table of `{ label, provider, setup }` per harness. For antigravity it
  refuses, in this order and each naming its command: yolo off; not automatic with orbit-best-guess-v1; no
  current activation; profile not activated; readiness (home, settings, key, bound present); worker home is the
  operator's; bound not current; bound over the remaining paid budget; `siteRoute` refusal.
- `launchActivated`: `--provider antigravity` without a route or profile refuses ("runs only as a pinned
  profile or a Router decision"); the route carries `workerHome: activation.homes.google`.
- `monitorAntigravity(runDir, run, brief, release)`: the adapter's plan and launch, stdout appended to
  events.jsonl and stderr to stderr.log as they arrive, the conversation id patched into run.json, then
  evidence.json (`tokens`, `cost_usd`), `endLaunch` with `observed: { model: init.model, effort: null, provider:
  'google' }` and `paid_usd` = the priced cost or null, final.md, exit.json (state, failure, usage, `cost_usd`),
  `completeWorker`. Exit code 0 only for `answered`.
- `antigravityRunUsage(text, model)`; three price rows.
- The lasting reservation (`_wt_take --antigravity`), the hold scan's process name, the drain refusal, and
  `exit.json` `state` written so lib/lane-outcomes.mjs reads a soft-denied exit 0 as failed.

- [ ] Write `antigravity pinned dispatch refuses before the worktree`: one row per missing piece above, each
  asserting exit 1, the named command in stderr, no worktree, no run folder and no `agy`, `claude` or `codex`
  call. Include `GOOGLE_GEMINI_BASE_URL` set (the run is published and ends `failed` with `base_url`, nothing
  launched) and the bin/orbit argument refusals (`--provider antigravity` alone; `--profile pro-high`).
- [ ] Write `antigravity pinned dispatch launches and settles usage`: the real `orbit dispatch` over the
  fixture; run.json `launched` is `{ harness: 'antigravity', model, effort, model_provider: 'google' }`; the stub
  saw `HOME` = the worker home and the key; the ledger row is `settled` at the priced amount; the launch log
  line has reason `profile-pinned`; `orbit router report` lists it. A second case replays the missing-usage
  fixture: the reservation stays `reserved`. A third replays the soft-denied fixture: exit.json is `failed`
  although the stub exited 0.
- [ ] Run, fail, implement, pass. `zsh -n ops/agents.zsh`; `shellcheck -S warning bin/orbit`. `ac AC5`; commit.

### Task 7: Docs and changelog (AC7, AC8)

**Files:** `docs/PROVIDERS.md`, `docs/ROUTER.md`, `docs/ROUTER-ADOPTING.md`, `docs/AGENT-REFERENCE.md`,
`docs/README.md`, `changelog.d/nf-mwwrkc0ochur.md`.

- [ ] PROVIDERS: work through its own "Adding a provider" list, items 1–10, one by one: the provider-table row
  with version 1.5.16; the launch-site rows citing the adapter's file and line with its flags, and the yolo flag
  in `plugin/lib/autonomy.mjs`; the sandbox row (unattended only; no read-only mode, so those seats refuse);
  what it lacks against Claude Code, one row per gap; session identity and usage; the guard column; how it
  reads AGENTS.md; how yolo applies; the registry row; the Morse row. Then an "Antigravity adapter" section
  stating which facts are documented and not yet observed.
- [ ] ROUTER: the profiles, their rank, the google bound, `provider-home --provider google`, the yolo and
  permission boundary, how cost is priced.
- [ ] ROUTER-ADOPTING: "Adopting Gemini in a project": install `agy` at the checked version, the key in the
  environment or Keychain, the worker home, `homes.google` and `bounds.google`, G1 and the surface record,
  activate, the first pinned dispatch, the push and pull-request limitation, and how to opt out. Say what a
  google bound must cite (decision 7), that an exported key is inherited by every child while a Keychain key is
  not, and that the Gemini profiles are the one optional part of an otherwise all-or-nothing activation.
- [ ] AGENT-REFERENCE and README: four agent CLIs; the plan's row in docs/README.md.
- [ ] One changelog bullet. Run `node --test tests/operator-docs.test.mjs` and the AC7 and AC8 checks. Mark both; commit.

### Task 8: Found work, closure and landing (AC9)

- [ ] Mint follow-ups with `orbit backlog new`, each filled from its kind template: whatever Task 0 left
  unobserved, as one live-qualification task; `--mode auto --sandbox` as a workspace-write boundary; the BATCH
  unit and monitor; the interactive tab and chooser row; git and `gh` access for a
  worker under a separate HOME; the read-only seats and Router children.
- [ ] Record the agent decisions in the task file. Run `orbit test affected`, then `node --test` on its list
  through a file and `xargs`; run every non-suite criterion check.
- [ ] `ops/backlog_cli.mjs done NF-MWWRKC0OCHUR`; commit; push; open the pull request with the design-map
  record checked by `orbit design-map check-pr --body-file <file> --format-only`; queue the merge; watch `ci-ok`;
  record the run id and head SHA in the body.

## Socrates critique (2026-11-26, one turn each from Claude and Codex)

Both said the direction is justified and the draft was not ready unchanged. What changed in answer:

- Live qualification moved from a follow-up to Task 0, ahead of the stream-dependent code (both reviewers).
- The permission-mode facts are reconciled with the task file, and the wrong claim that every edit is
  soft-denied by default is gone (both).
- Usage normalisation follows `total_tokens`, since the documented examples already count thinking inside
  output (Codex).
- The key-leakage claim is narrowed to what `providerEnv` does (Codex).
- The Carbon over-statement window and the question of what enforces the google bound are stated (Codex).
- The Morse row cites the dispatch case of the same pull request; it stays with the registry row because a
  test requires one per harness id (Claude's point, answered by where the evidence lands).

Kept against the critique: automatic last-place ranking stays in this task (an operator decision, AC4), and
sign-in isolation is gated by the `antigravity-profile` surface that activation already requires, since no
preflight can observe it.

## Lessons applied

From a review of the Mirror and DeepSeek integrations (backlog tasks, the fix commits after each landed, the
project map, docs/plans/model-routing-checkpoint-handoff.md). Each line is what went wrong before and what this
plan does about it.

| Before | Evidence | Here |
|---|---|---|
| A pinned `--provider mirror` ran Codex while the line said Mirror | T-MWAIWJYTWT4N, 34919608 | The pinned profile builds its own decision and refuses any other result; `launched` is read from run.json (Task 6) |
| The Mirror adapter shipped on fixtures for the wrong default host; the first live probe passed elsewhere | RS-MVUBTHCDWW48, b71efa25 | Task 0 asks for one live turn first; without it every fact is marked `documented` and activation waits on live evidence |
| The Mirror adapter was held until the CLI was installed | NF-MVOJ06M8FWHS, operator decision 2026-10-29 | The same question is put to the operator (Task 0) rather than assumed either way |
| Guessed model ids and a catalogue field failed on first native contact | model-routing-checkpoint-handoff.md | Slugs are copied from `agy models` as documented; the settings file is one documented key; a differing existing file is refused, never rewritten (Task 3) |
| A CLI self-update broke routed dispatch, twice | T-MWA9ASKQY63Q, 7437bc9d, f179536d | `AGY_CLI_DISABLE_AUTO_UPDATE=1` on every launch; the build text must equal the activation's; the version parser reads the number inside any packaging label (Task 2, Task 4) |
| An activation outlived a paid bound it copied | BF-MWSO8QNFBKG2 | The google bound joins the expiry check and the `--days` hint (Task 5) |
| exit.json was published before the completion record | a77f82b7 | The monitor writes evidence, the launch end and final.md before exit.json (Task 6) |
| Detached monitors raced fixture teardown | T-MW8NR4KFLLLC, PH063C1DBE20A6F7AC6680-S1-WAIT_FOR_WRITERS_BEFORE_FIXTURE_REMOVAL | The dispatch cases use the existing fixture, which waits for exit.json and the monitor's exit (Task 6) |
| `orbit dispatch status` showed a working Mirror run as silent | BF-MVUYYW0JIX5K | The stream is appended to events.jsonl as it arrives, so the run folder changes while `agy` works (Task 6) |
| An unknown cost was summed as zero | 01adc97a, PH187362D306732C1EFB6B-S1-NAMED_PROVIDER_METERED_AS_UNKNOWN | `cost_usd` is null without usage or a price; the reservation is kept (Task 6) |
| A scratch HOME hid the macOS Keychain sign-in from Claude | BF-MWQ3AWA6HXDX | Used here on purpose: the worker HOME links no keychain, so the sign-in stays out of reach; still to be observed for `agy` (Task 0) |
| Provider keys lived only in interactive shells | 7437bc9d | `google` joins the per-project Keychain map (Task 3) |
| New test files and modules needed "register coverage" repair commits | c4dd721a and four more | The coverage-extra rows and docs/REVIEW.md entry land with the test; `tests/review-inventory.test.mjs` runs locally (Task 2) |
| A registry row left a pinned list stale and CI red | PHF52D804AD94CAD6A117B-S1-HEADROOM_CAVEAT_PIN_RED_CI | After Task 1, run every test that names the three harness ids, not only the affected list: tests/harnesses, morse-host, morse-doc, operator-docs, operator-help, mirror-workers, dispatch-headless, headroom |
| A fact row carried a version it was never checked against | PHDA30B2530F5FCB52051D-S1-PER_ROW_CHECKED_AGAINST_VERSION | PROVIDERS rows say `agy 1.5.16 (documented)` until Task 0 observes them (Task 7) |
| The Mirror trial could not be judged: its ledger rows had no outcome | model-intake-harnesses.md | The launch end records outcome and usage; the push limitation below is the remaining gap, and is stated |

Standing decisions honoured: native harness with Orbit at the boundaries, no inference or tool loop in Orbit
(NF-MVOJ06M8FWHS); unqualified seats refused by name; credentials presence-checked and never written to a
record, plan or argv; exit 0 is not success; live paid calls need the operator's grant, which is why Task 0 asks.

Known limits this task leaves, each a minted follow-up or a documented boundary:

- A worker under a separate HOME may not push or open a pull request, and its own `orbit` commands read the
  worker HOME's state. `orbit router report` then shows usage and exit state but few landed outcomes.
- `hydrogen-low` is unlikely to be chosen automatically from a headless dispatch: yolo's flag declares
  unrestricted write, which fails the small-task contract (BF-MWJ6D2GX8ELA). It is reachable by pin.
- Each launch reserves the whole google bound against the shared ceiling; a run with no usage holds it until
  `orbit router usage settle`.
- `orbit router requalify` and the automatic build probes do not cover `agy`: a new build refuses the launch
  until the operator activates again.
