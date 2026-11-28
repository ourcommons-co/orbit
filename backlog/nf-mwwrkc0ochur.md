---
id: NF-MWWRKC0OCHUR
title: Add Google Gemini 4 to the Router through an Antigravity CLI harness
type: NF
kind: feature
status: DONE
owner: agent
stream: implement
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "chain/harnesses.mjs has an `antigravity` row (title 'Antigravity', metering 'metered-dollars', guards 'githooks-only', sandbox null so every read-only seat refuses it before launch, headroom null, effort_values the native `agy --effort` values) and MODELS rows for the three pinned Gemini 4 slugs. templates/capabilities.yaml has a matching route per row. The case 'antigravity harness row describes agy' in tests/harnesses.test.mjs asserts those fields and that a read-only seat refuses the harness; tests/backlog-spec.test.mjs still pins routes to the registry."
    check:
      command: "grep -q 'antigravity harness row describes agy' tests/harnesses.test.mjs && node --test tests/harnesses.test.mjs tests/backlog-spec.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A new lib/antigravity-adapter.mjs launches `agy` headless: its preflight refuses, naming the fix, when `agy` is missing or not the pinned checked version (AGY_CHECKED), when GEMINI_API_KEY is absent, when the worker settings lack `\"modelProvider\": \"gemini\"`, and when the worker home is the operator's own (HOME/.gemini). Its launch plan is `agy -p --output-format stream-json --model <slug> --effort <native effort>` plus the unattended permission flag, run with HOME set to the dedicated worker home and only GEMINI_API_KEY added to the environment. Its stream reader returns the last agent response, the `result` status and usage normalised to Orbit's four buckets (input excluding cache reads, cache_read, output with thinking tokens counted, cache_creation 0). A run whose `init` permission mode or stderr shows a soft-denied action, or whose `result` status is not SUCCESS, is a failure even on exit 0. `orbit router provider-home --provider google --check` previews the worker home and settings without writing; without `--check` it writes only the settings file, copies no credential and refuses an existing different settings file. tests/antigravity-adapter.test.mjs proves each of these with a stub `agy` on PATH that emits recorded stream-json fixtures, under a temporary HOME."
    check:
      command: "test -f lib/antigravity-adapter.mjs && node --test tests/antigravity-adapter.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "lib/router/provider-key.mjs maps provider `google` to GEMINI_API_KEY, so a project adopts Gemini by exporting the key or by storing it in the macOS Keychain under the account named for its main checkout in ~/.config/orbit/router-keychains.json; only the Antigravity process receives the value. The case 'google provider key resolves GEMINI_API_KEY per project' in tests/router-provider-key.test.mjs covers the environment, the Keychain stub and the unmapped project."
    check:
      command: "grep -q 'google provider key resolves GEMINI_API_KEY per project' tests/router-provider-key.test.mjs && node --test tests/router-provider-key.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "lib/router/profiles.mjs adds paid profiles `hydrogen-low`, `carbon-medium` and `neon-high` (harness 'antigravity', provider 'google', the slugs `agy models` lists for Gemini 4 Hydrogen, Carbon and Neon), with nativeEfforts for those models. PREFERENCES puts hydrogen-low last in `small`, carbon-medium last in `ordinary` and neon-high last in `complex`; `extraction` and `consequential` are unchanged. RECOVERY gives each one a stronger non-Google successor (hydrogen-low → sol-medium, fable-medium; carbon-medium and neon-high → astra-high, opus-high). The case 'gemini profiles rank last and recover off-provider' in tests/router-practical.test.mjs asserts that a Gemini profile is selected only when every profile ahead of it in its tier is ineligible, and that a missing activation, key, worker home or google bound makes it ineligible with a named exclusion."
    check:
      command: "grep -q 'gemini profiles rank last and recover off-provider' tests/router-practical.test.mjs && node --test tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "`orbit dispatch <id> --headless --provider antigravity --profile <gemini profile>` runs one unattended turn through the adapter. Before it cuts a worktree it refuses, naming the setup command, with no Claude, Codex or other fallback, when any of these is missing: automatic mode with orbit-best-guess-v1, a current activation that lists the profile, the worker home, GEMINI_API_KEY, or a current `bounds.google` provider allowance within the remaining paid budget. On success, run.json `launched` records harness antigravity, provider google, model and native effort; the launch reserves through admitPaidLaunch and settles observed usage, or keeps the reservation when usage is unknown. `orbit router report` lists it with reason `profile-pinned`. The pinned-profile check in ops/dispatch_headless.mjs (pinnedProfileReady) accepts the Gemini profiles beside DeepSeek's flash-low and pro-high without changing DeepSeek's messages. The cases 'antigravity pinned dispatch refuses before the worktree' and 'antigravity pinned dispatch launches and settles usage' in tests/dispatch-headless.test.mjs drive the real command with a stub `agy`."
    check:
      command: "grep -q 'antigravity pinned dispatch launches and settles usage' tests/dispatch-headless.test.mjs && grep -q 'antigravity pinned dispatch refuses before the worktree' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: behaviour-test
    text: "`orbit router activate --check` accepts `homes.google` and `bounds.google` in the settings file and requires a compatibility record for a new `antigravity-profile` surface before it activates any Gemini profile. Activation refuses to outlive the google bound, as it does for DeepSeek and Reflection, and suggests the same fractional `--days`. The case 'google bound caps the activation like deepseek' in tests/router-grants.test.mjs covers this."
    check:
      command: "grep -q 'google bound caps the activation like deepseek' tests/router-grants.test.mjs && node --test tests/router-grants.test.mjs"
      expected_exit: 0
  - id: AC7
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md lists Antigravity (`agy`) in its provider table with the checked version, and its launch-site table has the adapter's row (tests/operator-docs.test.mjs finds its flags). docs/ROUTER.md describes the Gemini profiles, their PREFERENCES rank, the google bound and the provider-home command. docs/ROUTER-ADOPTING.md has a section on adopting Gemini in a project: install `agy`, put GEMINI_API_KEY in the environment or Keychain, prepare the worker home, add homes.google and bounds.google, and activate. docs/AGENT-REFERENCE.md and docs/README.md do not still say Orbit has only three agent CLIs."
    check:
      command: "grep -q 'GEMINI_API_KEY' docs/ROUTER-ADOPTING.md && grep -q 'agy' docs/PROVIDERS.md && grep -q 'neon-high' docs/ROUTER.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC8
    done: true
    text: "changelog.d/nf-mwwrkc0ochur.md has one bullet. It says that after the next `orbit update` a project can route to Gemini 4 through `orbit dispatch --headless --provider antigravity --profile <id>`, and that Router automatic selection can pick a Gemini profile last in its tier once the operator activates it. A project opts out by never activating a Gemini profile or putting a google bound in its settings."
    check:
      command: test -f changelog.d/nf-mwwrkc0ochur.md
      expected_exit: 0
  - id: AC9
    covers: suite-green
    text: The final PR head has passing required ci-ok, recorded with run ID and head SHA in the PR body.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: chain/harnesses.mjs }
    - { kind: path, ref: lib/router/profiles.mjs }
    - { kind: path, ref: lib/router/provider-key.mjs }
    - { kind: path, ref: lib/router/provider-home.mjs }
    - { kind: path, ref: lib/router/activation.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/mirror-adapter.mjs }
    - { kind: doc, ref: "https://antigravity.google/docs/cli/headless/" }
  outputs:
    - { kind: interface, ref: "chain/harnesses.mjs HARNESSES.antigravity and its MODELS rows, with templates/capabilities.yaml routes", ac: [AC1] }
    - { kind: path, ref: lib/antigravity-adapter.mjs, ac: [AC2] }
    - { kind: interface, ref: "providerKey('google') → GEMINI_API_KEY", ac: [AC3] }
    - { kind: interface, ref: "PROFILES hydrogen-low, carbon-medium, neon-high; PREFERENCES and RECOVERY entries", ac: [AC4] }
    - { kind: interface, ref: "orbit dispatch --headless --provider antigravity --profile <id>", ac: [AC5] }
    - { kind: interface, ref: "orbit router activate: homes.google, bounds.google, antigravity-profile surface", ac: [AC6] }
    - { kind: doc, ref: docs/ROUTER-ADOPTING.md, ac: [AC7] }
    - { kind: doc, ref: changelog.d/nf-mwwrkc0ochur.md, ac: [AC8] }
  effects:
    writes: ["lib/antigravity-adapter.mjs", "chain/harnesses.mjs", "templates/capabilities.yaml", "lib/router/*.mjs", "ops/dispatch_headless.mjs", "ops/router.mjs", "chain/prices.json", "tests/antigravity-adapter.test.mjs", "tests/fixtures/antigravity/**", "tests/harnesses.test.mjs", "tests/router-*.test.mjs", "tests/dispatch-headless.test.mjs", "docs/PROVIDERS.md", "docs/ROUTER.md", "docs/ROUTER-ADOPTING.md", "docs/AGENT-REFERENCE.md", "docs/README.md", "changelog.d/nf-mwwrkc0ochur.md", "backlog/nf-mwwrkc0ochur.md"]
    changes: [cli-surface, config-schema, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 58.923819, session: 26729b8b-c216-4985-8915-7b8ed0f8cef4, usage: { input: 454, cache_creation: 1128672, cache_read: 97652582, output: 274097 }, context_pct: 63.9 }
---

Add Google's Gemini 4 models to Orbit as a fourth agent harness: Google's Antigravity CLI (`agy`), authenticated
with a project's own Gemini API key. Make them reachable from the Router, both as an explicitly pinned headless
dispatch and as automatic choices ranked last in their tiers. The operator's premise is that recent benchmarks put
the Gemini 4 family ahead of Anthropic's and OpenAI's models at a fraction of the cost. Orbit has no evidence of its
own for that yet, so this task makes the models usable and measurable through `orbit router report`; it does not
make them the default.

## Decisions

- Operator decision (2026-11-26): Orbit runs Gemini through the Antigravity CLI as a new harness, authenticated by the project's GEMINI_API_KEY in a dedicated worker home, never the operator's own Google sign-in or `~/.gemini`. A bare API key cannot execute an agentic task without a harness. Mirror's `gemini` API route was the alternative and is not taken: it is unqualified and has no subagent delegation.
- Operator decision (2026-11-26): this task covers the harness core: the registry row, the adapter, the provider key, the Router profiles, activation and bound handling, and the pinned headless dispatch. The BATCH unit (`chain/launch-agent.sh`, a `chain/antigravity-agent.mjs` monitor), the interactive tab, the dispatch chooser row, managed or native Router children and the read-only seats (SEEDLING, Einstein, Socrates) are follow-up tasks.
- Operator decision (2026-11-26): the Gemini profiles join PREFERENCES now rather than staying pin-only.
- Operator decision (2026-11-26): they rank last in each tier, so automatic selection picks one only when every profile ahead of it is ineligible. Promote them once `orbit router report` shows Gemini outcomes on Orbit's own work.
- Agent decision (2026-11-26, yolo): profiles `hydrogen-low` (small), `carbon-medium` (ordinary) and `neon-high` (complex), each `paid: true` with a provider-enforced `bounds.google` allowance, as DeepSeek has. `extraction` and `consequential` stay unchanged. Why: the tiers match the three Gemini 4 families Antigravity lists, and a pay-as-you-go key bills dollars that Orbit cannot see. Alternatives: add Gemini 4 Argon or Gemini 3.8 Flash (rejected: Antigravity lists both as "Will be removed on November 30, 2026"); treat the key as unmetered (rejected: unknown cost must never read as zero, and the paid ledger is what caps it).
- Agent decision (2026-11-26, yolo): the acceptance criteria were written by the agent from the operator's description and the answers above. Why: yolo rule 3. Alternatives: ask the operator for each criterion (rejected: the scope answers settle them); leave criteria to the implementer (rejected: the task must be finishable without rediscovering scope).

- Agent decision (2026-11-26, yolo): the Gemini profiles pin the effort-suffixed slugs and also pass `--effort` with the same value; `nativeEfforts('antigravity', slug)` is the slug's one effort and a contradicting effort is refused. Why: AC2 names `--effort`, and pinning both can never ask for an effort the slug contradicts. Alternatives: slug only (rejected: AC2 names `--effort`); an un-suffixed slug with `--effort` (rejected: `agy models` lists no un-suffixed Gemini 4 slug).
- Agent decision (2026-11-26, yolo): Google is opt-in per project: only settings naming `homes.google` or `bounds.google` bring in the Gemini profiles, the `agy` build, G1 for `antigravity`, the `antigravity-profile` record and the google bound; settings that name neither produce a byte-identical activation record (verified against the base commit). Why: every current activation would otherwise block on Gemini, and the operator's own renewal is due 2026-11-30. Alternatives: require Google for everyone (rejected: breaks every adopter's activation); a `--with-google` flag (rejected: a second place to say what the settings already say).
- Agent decision (2026-11-26, yolo): the adapter's one permission mode is unattended (`--dangerously-skip-permissions`), the profiles carry `permissions: ['unrestricted-write']`, and the pinned dispatch refuses before the worktree where yolo is off. Why: no narrower boundary is qualified, and Orbit's bypass flags come from yolo everywhere else. Alternatives: `--mode auto --sandbox` as a workspace boundary (rejected: unqualified, and it needs the terminal sandbox business accounts lack; minted as T-MWWVV68MWYOZ); all-approved without yolo (rejected: bypasses the operator's autonomy switch).
- Agent decision (2026-11-26, yolo): the worker runs with HOME set to the worker home and `GIT_CONFIG_GLOBAL` naming the operator's global git config, and no token is passed. Why: agy has no home flag, so a separate HOME is the only way to keep the operator's Google sign-in out of reach; git still needs an identity to commit. Alternatives: link the operator's keychain into the worker home (rejected: that is the sign-in the separate HOME hides; push and pull-request access is minted as T-MWWVV5QEXY1S); copy a `gh` token (rejected: copies a credential).
- Agent decision (2026-11-26, yolo): chain/prices.json gets Neon, Carbon and Hydrogen at Google's Standard paid rates (https://aistudio.google.com/docs/pricing, read 2026-11-26), Carbon at its rate from 2026-12-01; a run with usage settles its reservation at that estimate, one without keeps it. Why: Google publishes the prices, and without them every launch would hold its whole bound until settled by hand. Alternatives: leave cost unknown (rejected: the task allows prices Google publishes, and unknown pins the paid ceiling); the pre-December Carbon rate (rejected: under-states within the week).
- Agent decision (2026-11-26, yolo): the registry gains a `batch` field (true for claude, codex, mirror; false for antigravity) and plan-check refuses an engine or default provider whose row says false. Why: plan-check accepted any registry key, and chain/launch-agent.sh would start `claude --model <gemini slug>`. Alternatives: leave plan-check as it was (rejected: a plan the launcher cannot run); a name check in plan-check (rejected: the fork the registry exists to remove).
- Agent decision (2026-11-26, yolo): a changed `agy` build refuses a routed Antigravity launch (as Mirror's does), and an Antigravity launch registers no Router parent. Why: a pinned paid route has no fixed configuration to fall back to, and no Router children are qualified on it. Alternatives: run fixed on a build change, as Claude and Codex do (rejected: there is no fixed Gemini configuration); register a parent like Mirror (rejected: would advertise delegation nobody qualified).
- Agent decision (2026-11-26, yolo): `agy` is not installed here, so `AGY_CHECKED` pins 1.5.16 from the download page with every fact marked `documented`, the fixtures are shaped from Google's documented examples, and the live check is minted as T-MWWVV57PZYIT; an `access` question for a scratch run went to the operator through Morse and was unanswered at landing. Why: activation already waits on a live `antigravity-profile` record, so nothing routes to Gemini on documented facts alone. Alternatives: hold the task until the operator installs `agy` (rejected: the registry, key, profiles and activation do not depend on it); stub the install (rejected: the Mirror precedent, NF-MVOJ06M8FWHS, forbids it).

## Facts the implementation starts from (read 2026-11-26)

Read from https://antigravity.google/docs/cli/headless/, /docs/cli/reference/, /docs/getting-started?tab=cli,
/docs/models/ and /docs/cli/modes/; the CLI download page shows v1.5.16. Recheck each one against the installed
`agy --version` and `agy --help`, then pin it in AGY_CHECKED the way lib/mirror-adapter.mjs pins MIRROR_CHECKED.

- **Executable and headless mode.** The executable is `agy` (default `~/.local/bin/agy`). Headless mode is
  `agy -p "<prompt>"` (`--print`). `--output-format` takes `text`, `json` or `stream-json`; other flags include
  `--model <slug>`, `--effort low|medium|high|xhigh|max`, `--mode accept-edits|auto|plan`, `--sandbox`,
  `--dangerously-skip-permissions`, `--print-timeout` and `--conversation <id>`.
- **stream-json events.** It emits NDJSON `init`, `step_update` (`step_type`, `tool_info`, `subagent_info`) and
  `result`. The json envelope carries `conversation_id`, `status` (SUCCESS, ERROR, CANCELED, INTERRUPTED, INVALID,
  WAITING, RUNNING), `response` and `usage { input_tokens, output_tokens, thinking_tokens, cache_read_tokens,
  total_tokens }`. No dollar cost is reported.
- **Soft-denied actions exit 0.** Since v1.5.7 `agy -p` runs in `auto` when available, otherwise `default`. An action
  that needs approval and gets none is soft-denied: the run still exits 0, with a stderr notice. The adapter must read
  the `init` permission mode and stderr, not only the exit code.
- **API-key authentication.** It needs both `"modelProvider": "gemini"` in `~/.gemini/antigravity-cli/settings.json`
  and `GEMINI_API_KEY`; the key alone has no effect. `GOOGLE_API_KEY` and `.env` files are not read, and
  `GOOGLE_GEMINI_BASE_URL` overrides the endpoint. Refuse that override, as the Mirror adapter refuses
  OPENROUTER_BASE_URL. The docs name no home-directory flag, so the dedicated worker home is a separate HOME for the
  process. Confirm that this also isolates the keyring sign-in: an API-key run must never fall back to the
  operator's cached OAuth credentials.
- **Model slugs.** `agy models` lists the slugs, including `gemini-4-neon-{xhigh,high,medium,low}`,
  `gemini-4-carbon-{high,medium,low}` and `gemini-4-hydrogen-{xhigh,high,medium,low}`. The slugs embed an effort, so
  decide from `agy --help` whether the profile passes the effort-suffixed slug, `--effort`, or both, and record that
  in `nativeEfforts`. Neon and Carbon are not on the Free tier.

## Where it plugs in

- **Harness registry.** chain/harnesses.mjs (a row plus the code its fields name) and templates/capabilities.yaml
  `routes` (tests/backlog-spec.test.mjs pins them together). Check whether `run.mjs`, `chain/usage.mjs`,
  `ops/agent_labels.mjs` and `ops/task_actuals.mjs` validate harness names against the registry, and update them so
  run.json and actuals accept `antigravity`.
- **The model for the adapter.** lib/mirror-adapter.mjs is the nearest existing adapter: version pin, preflight,
  launch plan, usage aggregation and credential-presence checks.
- **Router.** lib/router/profiles.mjs (PROFILES, PREFERENCES, RECOVERY, nativeEfforts), lib/router/provider-key.mjs
  (services map), lib/router/provider-home.mjs (the DeepSeek catalogue is the model for a Google settings file),
  lib/router/activation.mjs (homes, bounds, required surfaces), and lib/router/eligibility.mjs and launch.mjs for
  profile exclusions.
- **Dispatch.** ops/dispatch_headless.mjs: PROVIDERS, the argv builder, the last-message reader and
  `pinnedProfileReady`, which today accepts only codex flash-low and pro-high. Add chain/prices.json entries only if
  Google publishes per-token API prices you can cite; otherwise cost stays unknown, never zero.

## Tests that prove it

- **tests/antigravity-adapter.test.mjs (new).** A stub `agy` script on a scratch PATH replays fixture streams from
  tests/fixtures/antigravity/: success with usage, ERROR status, soft-denied with exit 0, missing usage and a wrong
  version. Run each under a temporary HOME with inherited ORBIT_* variables stripped (`withoutOrbitEnv`). Assert the
  adapter's returned outcome, usage buckets and refusal text, not private fields.
- **The other criteria.** Each has a named case in its existing file (see the criteria). The dispatch cases run the
  real `orbit dispatch` command over a tests/helpers/ops-fixture.mjs project.
- **Failure modes.** Cover a missing key, the operator's own HOME as the worker home, an expired google bound, a
  GOOGLE_GEMINI_BASE_URL override and a stream with no `result` event. Each must refuse or report, not succeed.

## Not in scope

- The BATCH unit launch and monitor, the interactive `agy` tab and resume, the dispatch chooser row, Router
  children, and Antigravity's own subagents as Orbit-managed children. Mint these as follow-ups once this lands.
- Promoting Gemini above the existing profiles in PREFERENCES.
- Google sign-in (OAuth), Vertex AI or Gemini Enterprise authentication.
