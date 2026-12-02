---
id: BF-MX3WI4TYVTEF
title: "Retire DeepSeek, drop the DeepSeek and Beam token rows, read Antigravity's quota and group HOME's LIMITS"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "TOKENS gains a built-in `antigravity` provider (title `Antigravity`) that reads the Google subscription quota itself. At most once per `planFetchMinutes` (default 15, `0` disables, the interval claimed before the read so concurrent panes and failures are throttled too) it runs `agy -p /usage` under the Router's dedicated subscription worker home `~/.orbit/router/workers/google-sub`, with the environment lib/antigravity-adapter.mjs's `workerEnv(env, home, { authMode: 'subscription' })` builds (never the operator's HOME, never a Gemini API key), a deadline, and its process group killed on overrun. It parses the tab-separated lines `<group>\\t<Five Hour|Weekly> Limit Remaining\\t<n>%\\t<ISO reset>`: used is 100 less remaining, `Five Hour` is `5h`, `Weekly` is `7d`, and a reset at or before the epoch (`1970-01-01T00:00:00Z`) is no reset. The provider's windows are the `Gemini Models` group's, `5h` then `7d`; the pane also lists every other group the report prints. Only validated fields go to `~/.cache/orbit/antigravity-quota.json`, never the raw output. With no worker home there is no row and no process is started. A missing `agy`, a non-zero exit, a timeout or an unparseable report keeps the last good reading while its reset is ahead and names the failure; with no good reading the provider is `unavailable` with the reason, and no percentage is ever invented. At 100% the outcome is `falls-back` with text `then other models`. `AGY_CHECKED.facts` gains `usage_report: 'observed'`. Named cases in tests/ops-tokens.test.mjs cover the captured report in the task body, each failure mode, the throttle and the absent home, through a fixture executable and a temporary HOME."
    check:
      command: "grep -rq 'antigravity-quota' ops/ && grep -q 'usage_report' lib/antigravity-adapter.mjs && node --test tests/ops-tokens.test.mjs tests/plan-limits.test.mjs tests/antigravity-adapter.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "TOKENS has no DeepSeek row and no Beam row. ops/router-usage.mjs's `routerUsage` returns only the `Router paid budget` provider (when the ledger holds launches) and `deepseekCredit` is gone: nothing in ops, lib or chain names `api.deepseek.com`, so TOKENS no longer sends a DeepSeek key anywhere. The Router paid budget still counts every reservation in `~/.orbit/router/paid-usage.json` whatever its provider, a ledger row whose provider is `deepseek` or `reflection` included. The machine file's `accounts` key is retired: `accounts.deepseek`, `accounts.reflection` and `accounts.typesafe` (which nothing has read since the Jev meter was removed) are accepted and ignored with no error in the pane, so a machine file written for the current release still loads clean. tests/router-usage.test.mjs and tests/ops-tokens.test.mjs pin the absent rows, the ledger with a legacy `deepseek` reservation and the ignored `accounts`."
    check:
      command: "! grep -rIq 'api.deepseek.com' ops lib chain && node --test tests/router-usage.test.mjs tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "DeepSeek is no longer a Router provider. lib/router/profiles.mjs holds no `deepseek` profile: `flash-none`, `flash-low` and `pro-high` leave PROFILES, PREFERENCES and RECOVERY, and every remaining ladder keeps its order (`extraction` is `fable-low`, `sol-low`; `small` and `ordinary` lose only their DeepSeek entry). chain/harnesses.mjs's MODELS holds no DeepSeek row and `modelProviders('codex')` is `['openai', 'openrouter']`, so plan-check refuses an engine naming `model_provider: deepseek`. lib/router/activation.mjs has no DeepSeek option, catalogue check or `deepseek-tools` evidence; lib/router/launch.mjs builds no DeepSeek provider config; lib/router/provider-key.mjs maps no `DEEPSEEK_API_KEY`; lib/router/provider-home.mjs prepares no DeepSeek home. `POLICY_VERSION` stays `orbit-best-guess-v1`."
    check:
      command: >-
        node --input-type=module -e 'import {PROFILES,PREFERENCES,RECOVERY} from "./lib/router/profiles.mjs"; import {MODELS} from "./chain/harnesses.mjs"; process.exit(/deepseek|flash-none|flash-low|pro-high/.test(JSON.stringify([PROFILES,PREFERENCES,RECOVERY,MODELS])) ? 1 : 0)'
        && node --test tests/router-grants.test.mjs tests/router-practical.test.mjs tests/harnesses.test.mjs tests/plan-check.test.mjs tests/router-eligibility.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "What a machine already holds keeps working, minus DeepSeek, and nothing is deleted. (a) Activation settings that still name `homes.deepseek` or `bounds.deepseek` activate the other providers and warn `deepseek: retired; remove homes.deepseek and bounds.deepseek`; they are never a blocker. (b) An activation record written before this change (tests/fixtures/router-activation-record-04ca2f4f.json names DeepSeek profiles) is read without throwing; its DeepSeek ids are never eligible, never selected and never launched, and the rest of the record routes as before. (c) `orbit dispatch <id> --headless --provider codex --profile pro-high` (and `flash-low`), `orbit router provider-home --provider deepseek` and `orbit router guard-check --provider deepseek` each exit 1 before cutting a worktree or writing anything, saying DeepSeek is retired. (d) The dispatch chooser has no `DeepSeek (via Codex), headless` row and ops/router_dispatch_choice.mjs has no `--deepseek-preview` mode. (e) `orbit router usage show` and `orbit router usage settle --id <id> --usd <n>` still read and settle a legacy `deepseek` reservation. (f) Orbit never deletes or writes `~/.orbit/router/workers/deepseek`: lib/codex-hooks.mjs installs hooks into the `openai` worker home only. (g) A `DEEPSEEK_API_KEY` left in the environment is never read, required or passed to a child; code that strips it from a child's environment may stay."
    check:
      command: "! grep -qi deepseek ops/agents.zsh && zsh -n ops/agents.zsh && node --test tests/dispatch-headless.test.mjs tests/router-dispatch-choice.test.mjs tests/router-provider-key.test.mjs tests/codex-hooks.test.mjs tests/router-grants.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "HOME's LIMITS block is grouped in a fixed order, as the mock in the task body: a dim sub-heading `agent plans` (claude, codex, antigravity), `paid` (router), `ci` (actions, a GitHub allowance that has a percentage, gh api), then `other` (the machine file's command providers, in file order); a group with no row prints no sub-heading, and the heading reads `LIMITS` with no `tightest first` text. Each limit is one line in shared columns: glyph in the level's colour, name (12 wide, so `antigravity` is whole), window label, ten-cell bar, percentage, then the detail joined by ` · `: spend, reset, what happens at 100%. A provider's further windows follow in its own order as continuation lines in the same columns. `actions` shows `mo`, its spend and reset, and `usage blocked` when blocked; its owner and runner split stay in TOKENS only. `gh api` shows one `hr` bar of the fuller of core and graphql, with `resets hourly`. The transcript token count (`claude use`) has no row unless a budget gives it a percentage. A provider that is not `ok`, or has no percentage, keeps its place with words and no bar (`unavailable · <note>`, or `usage unavailable · <cause>`). At 60 columns the detail is cut from the right with `…`; the bar and the percentage are never cut, and no line is wider than the pane. The compact one-line LIMITS still lists tallies tightest first and includes antigravity. NEEDS YOU keeps its rules: an antigravity window at the warn or stop threshold adds `antigravity <label> at <n>% · <reset>, then other models`, never urgent. tests/ops-home.test.mjs pins each of these over fixture snapshots."
    check:
      command: "grep -q 'agent plans' ops/for_you.mjs && node --test tests/ops-home.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: behaviour-test
    text: "A failing account read is no longer silent. ops/plan-limits.mjs's cache reader exposes the last attempt's `error` and `attempted_at` beside the last good reading. When the newest attempt failed, TOKENS prints `account read failing <age>: <error>` under that plan (Claude Code plan and Codex alike) while it shows the status-line or rollout reading. When no usable reading is left, HOME's row names the cause (`usage unavailable · account read refused · waiting for the status line`) instead of the generic `waiting for fresh limits`. A status-line reading of `seven_day.used_percentage: 0` with a reset ahead renders `claude 7d` with an empty bar and `0%` plus its reset, never `usage unavailable`. The cause of the refused Claude account read on a signed-in machine (the evidence is in the task body) is recorded in the task body with what confirmed it, and fixed when it is Orbit's; the read still never refreshes a token or invokes a CLI. Named cases in tests/plan-limits.test.mjs and tests/ops-tokens.test.mjs cover the failing read beside a newer local reading, the failing read with no reading, and the zero reading."
    check:
      command: "grep -q 'account read failing' ops/tokens.mjs && node --test tests/plan-limits.test.mjs tests/ops-tokens.test.mjs tests/ops-home.test.mjs"
      expected_exit: 0
  - id: AC7
    done: true
    covers: docs-updated
    text: "The docs say what the code now does. docs/OPS-MENU.md: the TOKENS table loses its DeepSeek, Beam and Jev rows (the Jev meter `~/.orbit/router/jev-usage.json` left the code in 7c30331 and the docs still describe it) and gains an Antigravity row naming `agy -p /usage`, the worker home, the cache file and what an unreadable report shows; the machine-file example drops `accounts` and says the key is retired and ignored; the HOME section describes the grouped LIMITS block; the `DeepSeek in the dispatch chooser` section is removed; `Behaviour the tests pin` names the new and changed tests. docs/ROUTER.md, docs/ROUTER-ADOPTING.md and docs/PROVIDERS.md no longer present DeepSeek as a provider, profile or setup step, and say once that it is retired and how to clean up (remove `homes.deepseek` and `bounds.deepseek` from the activation settings, unset `DEEPSEEK_API_KEY`, delete `~/.orbit/router/workers/deepseek` by hand); docs/PROVIDERS.md's Antigravity adapter facts gain the `/usage` report. lib/operator-help.mjs and ops/router.mjs's usage text no longer offer DeepSeek. `changelog.d/bf-mx3wi4tyvtef.md` holds one bullet saying what the next `orbit update` changes (DeepSeek retired with no opt-out, the two rows gone, the Antigravity row, the grouped LIMITS). Files under docs/research, docs/plans and docs/superpowers are history and stay as they are."
    check:
      command: "test -f changelog.d/bf-mx3wi4tyvtef.md && grep -q 'agy -p /usage' docs/OPS-MENU.md && ! grep -q 'jev-usage.json' docs/OPS-MENU.md docs/ROUTER.md && ! grep -q 'DeepSeek in the dispatch chooser' docs/OPS-MENU.md && ! grep -qi 'deepseek' lib/operator-help.mjs"
      expected_exit: 0
  - id: AC8
    covers: suite-green
    text: "The whole suite passes, `zsh -n ops/agents.zsh` included."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/tokens.mjs
    - kind: path
      ref: ops/router-usage.mjs
    - kind: path
      ref: ops/plan-limits.mjs
    - kind: path
      ref: ops/for_you.mjs
    - kind: path
      ref: lib/antigravity-adapter.mjs
    - kind: path
      ref: lib/router/profiles.mjs
    - kind: path
      ref: lib/router/activation.mjs
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: chain/harnesses.mjs
    - kind: fixture
      ref: tests/fixtures/router-activation-record-04ca2f4f.json
    - kind: doc
      ref: docs/OPS-MENU.md
    - kind: doc
      ref: docs/ROUTER.md
  outputs:
    - kind: path
      ref: ops/tokens.mjs
      ac: [AC1, AC2, AC6]
    - kind: path
      ref: ops/router-usage.mjs
      ac: [AC2]
    - kind: path
      ref: ops/plan-limits.mjs
      ac: [AC6]
    - kind: path
      ref: ops/for_you.mjs
      ac: [AC5, AC6]
    - kind: path
      ref: lib/antigravity-adapter.mjs
      ac: [AC1]
    - kind: path
      ref: lib/router/profiles.mjs
      ac: [AC3]
    - kind: path
      ref: lib/router/activation.mjs
      ac: [AC3, AC4]
    - kind: path
      ref: chain/harnesses.mjs
      ac: [AC3]
    - kind: interface
      ref: orbit dispatch --headless --provider codex --profile
      ac: [AC4]
    - kind: interface
      ref: orbit router provider-home --provider
      ac: [AC4]
    - kind: path
      ref: ops/agents.zsh
      ac: [AC4]
    - kind: doc
      ref: docs/OPS-MENU.md
      ac: [AC7]
    - kind: doc
      ref: docs/ROUTER.md
      ac: [AC7]
    - kind: path
      ref: changelog.d/bf-mx3wi4tyvtef.md
      ac: [AC7]
  effects:
    writes:
      - ops/tokens.mjs
      - ops/router-usage.mjs
      - ops/plan-limits.mjs
      - ops/for_you.mjs
      - ops/router.mjs
      - ops/router_dispatch_choice.mjs
      - ops/dispatch_headless.mjs
      - ops/agents.zsh
      - lib/antigravity-adapter.mjs
      - lib/codex-hooks.mjs
      - lib/operator-help.mjs
      - lib/router/*.mjs
      - lib/router/probes/native.mjs
      - chain/harnesses.mjs
      - chain/codex-agent.mjs
      - chain/run.mjs
      - tests/**
      - docs/OPS-MENU.md
      - docs/ROUTER.md
      - docs/ROUTER-ADOPTING.md
      - docs/PROVIDERS.md
      - changelog.d/bf-mx3wi4tyvtef.md
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 19.287231, session: 084515e3-3c63-45cc-b71f-dfeae956797c, usage: { input: 372, cache_creation: 512620, cache_read: 58694616, output: 172293 }, context_pct: 52.7 }
---

The operator's HOME (Ops → HOME, the LIMITS block) still lists DeepSeek and Beam, has no line for the Google
subscription that Antigravity's Gemini profiles now run on, and reads badly: the Claude row looked blank, rows
without a number take space, and the block reorders itself. This task retires DeepSeek from Orbit altogether, drops
the DeepSeek and Beam token rows, reads Antigravity's own quota report, lays LIMITS out in fixed groups and makes a
failing account read visible.

## Operator decisions

- Operator decision (2026-12-01): DeepSeek is retired from Orbit, Router included, in this one task. In the
  operator's words: "Deepseek is not secure and we have other cheap workhorse models available, like Beam or any one
  of the google, anthropic or openai cheap workhorse models".
- Operator decision (2026-12-01): the Beam row leaves TOKENS and HOME. Beam stays a Router profile; any dollars it
  costs still show in the Router paid budget row.
- Operator decision (2026-12-01): the Antigravity row shows the subscription model quota only. Not the Google AI
  credits balance, not the Gemini API key's prepaid credit, not Orbit's own Gemini token counts.
- Operator decision (2026-12-01): HOME's LIMITS is grouped in a fixed order (agent plans, paid, ci), not sorted
  tightest first. NEEDS YOU already raises a limit at its warn or stop threshold.
- Operator decision (2026-12-01): where no machine-readable quota existed the operator would state the allowance
  ("I can state it, but where do I find my quota?"). The probe below found one, so nothing is stated: Orbit reads it.
  The operator sees the same figures with `/usage` (alias `/quota`) inside `agy`, or on Antigravity's Settings page.
- Agent decision (2026-12-01, yolo): the ladders lose their DeepSeek entries and gain none, and `POLICY_VERSION` stays `orbit-best-guess-v1`. Why: the operator named no replacement for a ladder, and an unchanged policy keeps every current activation valid. Alternatives: put a Gemini or Beam profile first in `extraction` (rejected: a new routing preference is the operator's to choose, not a removal's side effect); bump the policy version (rejected: it would void every machine's activation for a change that only removes profiles).
- Agent decision (2026-12-01, yolo): the quota is read under the Router's default `google-sub` worker home only. Why: TOKENS is a machine view with no project, and that is where `orbit router provider-home --provider google-sub` puts the home. Alternatives: follow `homes.google-sub` from an activation record (rejected: records are per project and two may disagree); add a machine-file setting for the home (rejected: no machine needs it yet).
- Agent decision (2026-12-02, yolo): a Claude login past its `expiresAt` is recorded as `login expired` and not sent. Why: it is the cause found for the refused read, and naming it is Orbit's part while refreshing stays the CLI's. Alternatives: keep sending it and reporting `login refused` (rejected: the operator cannot tell a lapsed token from a revoked login); refresh the token (rejected: the task and the reader's contract forbid refreshing or invoking a CLI).
- Agent decision (2026-12-02, yolo): the retired DeepSeek profile ids refuse with exit 1 only with `--provider codex`; `--provider antigravity --profile pro-high` stays the exit-2 profile mismatch. Why: AC4(c) names the codex form, and the antigravity form is a usage error whatever the id. Alternatives: refuse any provider naming a retired id as retired (rejected: it changes an existing usage error's code for no gain); refuse only in dispatch_headless.mjs (rejected: the shell would sync the main checkout first).
- Agent decision (2026-12-02, yolo): HOME's words for a plan with no usable reading name what it waits for (`waiting for the status line` for Claude, `waiting for a Codex session` for Codex), and a failing read other than `login refused` or `login expired` reads `account read failing` with its detail left to TOKENS. Why: the row has room for one cause and the pane has the error. Alternatives: print the raw error in HOME (rejected: it cuts the row at 100 columns); keep `waiting for fresh limits` (rejected: AC6 asks for the cause).
- Agent decision (2026-12-02, yolo): an attempt that found no CLI login (`credential unavailable`) is not an `account read failing`. Why: a machine without a Claude or Codex login has no account to read, and flagging it would print a warning on every such machine. Alternatives: flag every recorded error (rejected: permanent noise, and a phantom Claude Code plan row); flag it only in HOME (rejected: TOKENS and HOME would disagree).
- Agent decision (2026-12-02, yolo): the two child-request tests that made a DeepSeek first choice unavailable to reach a recorded fallback become one hold case. Why: with DeepSeek gone Codex has OpenAI alone, so every recorded Codex fallback shares the first choice's readiness and the fallback-used path for a Codex child has no reachable two-provider fixture. Alternatives: withdraw the profile from the activation record (rejected: the parent's activation hash then refuses everything); stub readiness inside the module under test (rejected: a stub stands in only for a process boundary).
- Agent decision (2026-12-01, yolo): the machine file's whole `accounts` key is ignored without error. Why: its three providers (deepseek, reflection, typesafe) are all unread after this change, and a file written for the current release must still load clean. Alternatives: report each retired key as an error (rejected: it would break a working machine file on `orbit update`); keep validating `accounts.typesafe` (rejected: nothing has read it since the Jev meter left in 7c30331).

## What was found (operator's machine, 2026-12-01)

**The rows today.** HOME's LIMITS at 60 columns, rendered from this checkout against live readings:

```
LIMITS                              tightest first · at 100%
  ● actions    mo  ██████████  99% · $840.43 of $850
               acme · Linux $676.20 · macOS $164.24 · re…
  ● router     day ████████░░  80% · $19.963 of $25.00
               total ███░░░░░░░  27% · $19.963 of $75.00 · …
  ● codex      7d  ██░░░░░░░░  16% · resets Sun
  ● gh api     core 1% · graphql 0%            resets hourly
  ● claude     7d  ░░░░░░░░░░   0% · resets 8 Dec
  · claude use usage recorded · no limit reported · TOKENS
  · deepseek   USD 9.89 credit remaining
  · beam       0 tokens today · $0.00 settled · $0.00 reser…
```

The rows come from `routerUsage` (ops/router-usage.mjs:74), `build` and `headroomSnapshot` (ops/tokens.mjs:686,
:648) and `headroomBlock` (ops/for_you.mjs:718).

**DeepSeek was still routed.** Both activations on the machine held `flash-none`, `flash-low` and `pro-high` with
`bounds.deepseek`, and the paid ledger holds two `flash-low` reservations from 2026-11-30. TOKENS also sent
`DEEPSEEK_API_KEY` to `https://api.deepseek.com/user/balance` every 15 minutes (`deepseekCredit`).
DeepSeek is named in 17 source files (lib/codex-hooks.mjs, lib/operator-help.mjs, lib/router/provider-home.mjs,
launch.mjs, activation.mjs, profiles.mjs, provider-key.mjs, probes/native.mjs, ops/router_dispatch_choice.mjs,
ops/dispatch_headless.mjs, ops/router.mjs, ops/router-usage.mjs, ops/tokens.mjs, ops/agents.zsh, chain/harnesses.mjs,
chain/codex-agent.mjs, chain/run.mjs) and 22 files under tests/, most in router-practical, router-grants,
dispatch-headless and router-usage.

**Antigravity prints its quota.** `agy` 1.5.20 has no usage subcommand and writes no quota figure to its logs, but
its `/usage` slash command (alias `/quota`, documented as "Display model quota usage") runs in print mode. Run once
under the subscription worker home, with no Gemini key in the environment, it exited 0 and printed these four
tab-separated lines:

```
Gemini Models	Weekly Limit Remaining	67%	2026-12-06T05:17:10Z
Gemini Models	Five Hour Limit Remaining	95%	2026-12-01T02:17:10Z
Claude and GPT models	Weekly Limit Remaining	100%	1970-01-01T00:00:00Z
Claude and GPT models	Five Hour Limit Remaining	100%	1970-01-01T00:00:00Z
```

The figures are what remains, not what is used; an untouched window carries the epoch as its reset. Google's plans
page says the quota is per model group, "refreshed every five hours until the weekly limit is reached", and gives no
unit. Print mode for `/usage` is observed, not documented (the headless page shows only `agy -p /model`), so it joins
`AGY_CHECKED.facts` as `observed` and a release that changes the format must read as `unavailable`, never as zero.

**The Claude row.** `~/.cache/orbit/claude-plan-limits.json` held a last good account reading from
2026-11-30T16:56Z (`7d` at 92%, resetting 17:59Z) and `"error": "login refused"` on the attempt at 23:19Z, while
Claude Code sessions were signed in and running. No `~/.claude/.credentials.json` exists and `CLAUDE_CONFIG_DIR` is
unset, so the token came from the keychain item `Claude Code-credentials` (ops/plan-limits.mjs:110). TOKENS says
nothing about the refusal: `readPlanCache` (ops/plan-limits.mjs:32) drops `error`, and the pane reads `status line
0m ago`. The status line then supplied only `seven_day` at 0% (the week had reset six hours earlier), so the row was
first `usage unavailable · waiting for fresh limits` and then an empty bar at 0%. Neither source reports a five-hour
window any more, for Claude or for Codex; the code is already driven by what each source sends.
Hypotheses for the refusal, to confirm or refute before changing code: the keychain's access token had expired and
nothing had rewritten it (compare `claudeAiOauth.expiresAt` with the clock, printing no token); the installed Claude
Code keeps its login under another keychain service or account name; the usage endpoint or its beta header changed.

**Cause of the refused read (agent, 2026-12-02).** The stored access token had lapsed; nothing in Orbit was wrong.
What confirmed it: on 2026-12-02 the same reader, unchanged, read the account successfully (`claude-plan-limits.json`
`at` 01:17:27Z, `error: null`, `7d` at 18%), from the keychain item `Claude Code-credentials` under the login user
(the only Claude Code credentials item in the login keychain besides `Claude Code-write-check`), whose
`claudeAiOauth` held an `expiresAt` 3h 15m ahead of the clock (keys only were printed, never the token). That refutes
the second and third hypotheses: the service name, account, endpoint and beta header are the ones that work. The
first fits the 23:19Z refusal: a 401 (`login refused`) is what the endpoint returns for an access token past its
`expiresAt` that no Claude Code process had yet rewritten in the keychain (a running session refreshes on its own
next request). The token's expiry at 23:19Z itself cannot be recovered: the keychain keeps only the current one.
Orbit's part, fixed here: the read now checks `expiresAt` first and records `login expired` without sending a token it
knows will be refused (still never refreshing it or invoking a CLI), and a failing read is said in TOKENS
(`account read failing <age>: <error>`) and HOME instead of dropped.

**The unsettled reservations (agent, 2026-12-02).** The machine's ledger holds three DeepSeek `flash-low`
reservations of $9.98, one Reflection `beam-low` at $0 and one TypeSafe advice reservation, all `reserved` with no
`ended_at`. They are usage the monitor never observed, which the accounting keeps as unknown by design rather than
settling at zero; they wait for `orbit router usage settle --id <id> --usd <n> --reference <evidence>`, which this
change keeps working for a legacy DeepSeek row. No launch-path defect was found, so no task was minted.

**Stale docs.** docs/OPS-MENU.md (TOKENS table, machine-file example) and docs/ROUTER.md still describe a Jev row and
`~/.orbit/router/jev-usage.json`; no code reads or writes that file since 7c30331.

**Not this task: the Router's unsettled reservations.** The Router paid budget's day bar read 80% because four
reservations never settled (two DeepSeek `flash-low` at $9.98 each, the whole bound per launch, one Reflection, one
TypeSafe). That is the Router's accounting (lib/router/budget.mjs), not the view. If the cause is a launch that ends
without settling, mint it as found work; do not change the accounting here.

## The layout

Illustrative figures; the columns and the order are the point.

```
LIMITS
  agent plans
  ● claude       7d   ░░░░░░░░░░   0%  resets Tue 8 Dec · then stops
  ● codex        7d   ██░░░░░░░░  16%  resets Sun · then credits · 6.7K left
  ● antigravity  5h   █░░░░░░░░░   5%  resets 13:17 · then other models
                 7d   ███░░░░░░░  33%  resets Sun
  paid
  ● router       day  ████████░░  80%  $19.96 of $25 · then subscriptions
                 total ███░░░░░░░  27%  $19.96 of $75
  ci
  ● actions      mo   ██████████  99%  $840.43 of $850 · resets 11:00
  ● gh api       hr   ░░░░░░░░░░   1%  resets hourly
```

## How

1. Antigravity first, since it is new: the reader, its cache and throttle (ops/plan-limits.mjs's `fetchPlanLimits` is
   the pattern: claim the interval under a lock, validate, keep the last good reading), then the provider in
   `build`, `atLimit` and the pane. Drive it in tests through a fixture executable on PATH that replays the captured
   report, as tests/antigravity-adapter.test.mjs does for the stream.
2. Remove the DeepSeek and Beam rows and the `accounts` validation; keep the Router paid budget row.
3. Retire DeepSeek from the Router. Work outward from lib/router/profiles.mjs; `profileById` returns null for a
   retired id, so every reader of an activation record's `profiles` must take that (lib/router/activation.mjs:33,
   ops/dispatch_headless.mjs:329). `readActivationRecord` does not check profile ids, so an older record loads.
4. Lay out LIMITS. Keep `headroomNeeds` and the compact line's rules.
5. Find why the Claude account read is refused, record the cause here, then surface a failing read.
6. Docs and the changelog fragment last, against the code as it then stands.

## Tests that prove it

- The quota reader as its real export over a temporary HOME holding a `google-sub` worker home and a fixture `agy`:
  the captured report, a report with an unknown line, exit 1, a hang past the deadline, no `agy`, no worker home, and
  two builds inside one interval starting one process.
- The pane and the headroom snapshot through `build` and `headroomSnapshot`, ANSI stripped, in
  tests/ops-tokens.test.mjs; HOME through `renderPreview` over fixture snapshots in tests/ops-home.test.mjs, at 100
  and 60 columns, including a group with no rows and a provider that is unavailable.
- The Router through its commands as child processes on a scratch repository and temporary HOME (the existing
  fixtures in tests/helpers/practical-router.mjs): the legacy settings warning, the legacy record, each refusal's
  exit code and message, and that a refused dispatch cut no worktree.
- Existing DeepSeek tests are removed or turned into the retirement cases above; a test that only loses its DeepSeek
  rows keeps its other assertions unchanged.
- A new test file needs its map under tests/fixtures/review-coverage-extra/, or tests/review-inventory.test.mjs
  fails; adding the cases to the existing files avoids that.

## Related

- T-MVX0S2Z3WX97 (Track model spend for OpenRouter (Beam, Jev) and Reflection in TOKENS) proposes a Reflection
  provider and a Jev line. The Beam-row decision above runs against it; it is the operator's to keep or close, and
  nothing here depends on it.
- T-MWX86ROYAX6G made DeepSeek and Reflection optional per activation; its DeepSeek half goes with this task.
