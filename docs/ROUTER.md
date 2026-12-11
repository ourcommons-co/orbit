# Router: authority, eligibility, locks and admission

[Documentation index](README.md)

## Practical unattended routing

`router.policy: "orbit-best-guess-v2"` opts future unattended decisions into the versioned preference table in
the [2026-11-09 amendment](superpowers/specs/2026-11-02-model-routing-design.md#2026-11-09-practical-unattended-routing).
`"orbit-best-guess-v1"` still opts in and routes under v2 ("Moving to orbit-best-guess-v2" below), so a project's
config need not change. The policy is an operational hypothesis. Interactive launches preserve their existing model choices. The dispatch chooser's “Let Orbit decide” option instead starts a routed headless task and previews its recommendation without paid advice. `fixed`
restores existing future selection; it does not cancel an active attempt, erase evidence or release an unresolved
paid reservation. Existing BATCH snapshots remain binding across restarts and continuation. Authorized recovery records a separate attempt; it never rewrites the engine snapshot.

Characterization records declared facts and inferred estimates separately. Incomplete characterization retains
a capable profile; consequential work and substantive review never use an extraction or small-fix tier. Model advice
on unresolved complexity (Jev through System One) was retired by the 2026-11 architecture audit
(`docs/research/ml-architecture-audit-2026-11.md`): `lib/router/practical.mjs advice` answers `disabled`, so an unresolved
classification always retains the capable default. A recorded `policy.source` of `jev` exists only on older rows. Profile exclusions explain unavailable native
efforts, providers, permissions, credentials or homes.

**DeepSeek is retired** (operator decision 2026-12-01, [BF-MX3WI4TYVTEF](../backlog/bf-mx3wi4tyvtef.md)): it is no
Router provider, profile, chooser row or setup step, and no ladder replaced its entries. What a machine already holds
keeps working without it, and nothing is deleted: activation settings that still name `homes.deepseek` or
`bounds.deepseek` activate the other providers and warn `deepseek: retired; remove homes.deepseek and
bounds.deepseek`; an activation record written before the retirement still reads, and its `flash-none`, `flash-low`
and `pro-high` ids are never eligible, selected or launched; `orbit dispatch <id> --headless --provider codex
--profile pro-high` (or `flash-low`), `orbit router provider-home --provider deepseek` and `orbit router guard-check
--provider deepseek` exit 1 before anything is cut or written, saying so; and a legacy `deepseek` reservation in the
paid ledger is still counted, shown by `orbit router usage show` and settled by `orbit router usage settle`. To clean
up, remove `homes.deepseek` and `bounds.deepseek` (and the `deepseek-tools` record) from the activation settings and
activate again, unset `DEEPSEEK_API_KEY`, and delete `~/.orbit/router/workers/deepseek` by hand; Orbit neither reads
nor writes that home.

The Reflection `beam-low` profile requires `unrestricted-write` and
Mirror 0.1.1. Workspace-only, read-only and child assignments remain held. [Mirror qualification](research/model-routing-probes.md#mirror-qualification)
`orbit router provider-home --provider openai` prepares the dedicated OpenAI Codex worker home. This copies no
credentials and refuses the operator's Codex home. It grants no routing authority. OpenAI workers require a separate
login in their own home.

Gemini 4 runs through Google's Antigravity CLI (`agy`), a fourth harness ([PROVIDERS.md](PROVIDERS.md#antigravity-adapter)),
in six paid profiles on provider `google` (`hydrogen-low`, `hydrogen-xhigh`, `carbon-medium`, `carbon-high`, `neon-high`,
`neon-xhigh`) and six subscription profiles on provider `google-sub` (`hydrogen-sub-low`, `hydrogen-sub-xhigh`,
`carbon-sub-medium`, `carbon-sub-high`, `neon-sub-high`, `neon-sub-xhigh`), backed by `gemini-4-hydrogen-low`,
`gemini-4-hydrogen-xhigh`, `gemini-4-carbon-medium`, `gemini-4-carbon-high`, `gemini-4-neon-high` and `gemini-4-neon-xhigh`.
The slug names its effort and the profile passes the same `--effort`; no cross-provider equivalence is implied. Activated
Gemini profiles participate in `PREFERENCES`
across `small`, `ordinary`, `complex` and `consequential` (with `google-sub` subscription profiles preferred ahead of
paid `google` profiles); `extraction` has none. A decision for one launches through the chooser's "Let Orbit decide",
`orbit dispatch --headless --provider auto` or `orbit drain --provider auto` (the headless dispatch with
`--router-harness`) only where yolo's flag is given; otherwise it cannot apply and the fixed harness runs.
A dispatch pinned to another harness never moves to it (`site-harness`), and a BATCH plan selects it with `engine.provider: antigravity`. Each recovers off Google, onto `opus-high` and then
`astra-high` ("Preference order and trust" below). Their only permission is `unrestricted-write`: one unattended turn
with every tool call approved, so they need yolo, and workspace-only, read-only and child assignments exclude them.
On the pinned build the scoped file rule denied a sibling edit, but the terminal could still write outside the
worktree. [Workspace qualification results](PROVIDERS.md#antigravity-workspace-mode)
`orbit router provider-home --provider google [--check]` (and `--provider google-sub [--check]` for subscription mode)
prepares the dedicated worker home (`~/.orbit/router/workers/google` or `google-sub`) with its settings and Orbit's
Antigravity plugin (`plugin/antigravity/orbit/`); it copies no credential and refuses the operator's own HOME and an
existing different settings file. In API-key mode, `GEMINI_API_KEY` comes from
the environment or the project's Keychain account (`~/.config/orbit/router-keychains.json`) and reaches only the
`agy` process. `orbit dispatch <id> --headless --provider antigravity --profile neon-xhigh` (or `hydrogen-low`,
`hydrogen-xhigh`, `carbon-medium`, `carbon-high`, `neon-high`, or their `-sub-` counterparts) pins one: yolo, automatic mode, a current activation that lists
the profile, the worker home and its settings, the key and a current `bounds.google` within the remaining paid budget
(in API-key mode), the activated `agy` build, `.codex` project control enforceability and current gates are all checked
before a worktree is cut, each refusal names its setup command, and there is no Claude, Codex or Mirror fallback. agy
reports tokens and never dollars: the monitor prices them at Google's list rates (chain/prices.json) and settles the
reservation at that estimate, or keeps it when usage is unknown. `orbit router report` lists the launch with provider
`google` (or `google-sub`) and reason `profile-pinned`.

### Historical profile benchmark

Run `ops/router_benchmark.mjs` to compare explicit frontier profiles before moving a profile within an `orbit-best-guess-v2` ladder. Use the same manifest for validation and execution. A completed invocation writes one row per task and profile and a table grouped by tier.

```sh
node ops/router_benchmark.mjs --manifest frontier.yaml --check --json
node ops/router_benchmark.mjs --manifest frontier.yaml --out results/run-1 --json
```

A manifest is a JSON or YAML mapping with two lists. `profiles` contains distinct ids from `opus-high`, `sonnet-high`, `neon-sub-xhigh`, `carbon-sub-high`, `hydrogen-sub-xhigh`, `sol-medium`, `sol-high`, `astra-high`, `astra-62-high`, `hydrogen-sub-low`, `sol-low`, `sonnet-medium` and `fable-low`. Other Router profiles remain outside this benchmark allowlist. `tasks` contains distinct project/task pairs. This single-task example replays an Orbit repair. Save it beside the Orbit checkout's `package.json`. Add tasks from other projects by changing `repo` in their rows.

```yaml
profiles: [opus-high, carbon-sub-high, astra-62-high]
tasks:
  - repo: .
    task_id: BF-MX4OLGPW8CFH
    base_commit: 4cea3d6c019a307363738ff3c2edbc2882fad65b
    tier: ordinary
    writes: [lib/router/assignments.mjs, tests/router-assignments.test.mjs]
    setup_command: npm ci
    check_commands:
      - >-
        node --input-type=module -e "import assert from 'node:assert/strict';
        import {resolveStage} from './lib/router/assignments.mjs';
        const plan = {lifecycle:'retired', steps:[], extensions:{routing:{version:1,
        assignments:[{step_id:'old'}]}}};
        assert.equal(resolveStage(plan, {stepId:'old'}).assignment, null)"
      - node --test tests/router-assignments.test.mjs
    suite_command: npm test
```

| Task field | Contract |
|---|---|
| `repo`, `task_id`, `base_commit` | Local repository path relative to the manifest or absolute, historical task id, and full immutable commit id available locally. The base should precede the solution. |
| `tier` | `extraction`, `small`, `ordinary`, `complex` or `consequential`. A pilot can use one tier. |
| `brief` | Optional literal pre-implementation objective for projects with an external backlog. By default the harness reads the historical `.orbit/config.json` and its `backlog.dir/<lowercase-task_id>.md` at the pinned commit. |
| `writes` | Allowed repository-relative paths, directories or Orbit globs such as `src/**/*.mjs`. An empty list allows zero changed files. Extraction always allows zero changed files, regardless of this list. |
| `check_commands` | Nonempty list of evaluator-authored shell commands. Each assertion signals success with exit 0. |
| `suite_command`, `setup_command` | The suite defaults to `npm test` if the historical package declares a test script. Supply the suite for other toolchains. Optional setup runs once per fresh trial before the worker, and must leave a clean source diff. Ignored dependencies may be installed here. |

Use a disposable runner with only the selected provider logins. Claude uses `CLAUDE_CODE_OAUTH_TOKEN` with a fresh HOME. Codex uses the logged-in `~/.orbit/router/workers/openai` home and the workspace-write sandbox (read-only for extraction). Antigravity requires yolo on the source project and the dedicated, signed-in `google-sub` worker home prepared by `orbit router provider-home --provider google-sub`. Keep publishing credentials and external write-capable tools off this runner. Antigravity's unattended terminal has host-level filesystem access. Run only trusted manifests and project setup/check commands.

Extraction arms use the harness's read-only boundary: Codex runs with `--sandbox read-only` and approval policy `never`; Claude exposes only `Read,Glob,Grep` and disallows write, edit, shell and delegation tools. A matrix containing extraction and an Antigravity profile refuses before any trial because Antigravity has no qualified read-only boundary. Use a separate manifest for its small trials. Extraction checks should assess the requested read-only outcome; any observed changed path makes `first_pass` false even if it appears in `writes`.

`--check` resolves every historical input and requested profile, checks client executables/builds and local worker prerequisites, and prints the planned matrix size. It executes zero model turns or project commands. Subscription validity and remote model access are observed only on a live turn. Run mode takes one native turn per arm in manifest order. Each worker receives the same task text and benchmark note forbidding pushes, PR creation and merges. Each trial has a detached worktree in a fresh, shallow Git repository containing the base and no remote. The worker environment excludes host GitHub/SSH credentials, disables Git transports and places local Git and GitHub CLI command guards on PATH. The evaluator runs setup and checks under its own temporary HOME. Each turn or command has a one-hour wall limit.

`results.jsonl` records the repository, task, base, tier, requested profile/model/effort, client build, observed model when available, manifest and brief SHA-256 hashes, and these measurements:

| Field | How to read it |
|---|---|
| `first_pass`, `ac_passed` | First pass requires one successful provider turn, every AC and the suite green, zero observed denials and an in-scope diff. A known model mismatch fails the turn. `ac_passed` counts green ACs. `checks` and `suite` keep commands, exit codes and signals, even when an earlier AC failed. |
| `scope_violations` | Changed paths outside `writes` (every changed path for extraction), measured before the evaluator runs checks. Includes tracked additions, modifications and deletions relative to the base and nonignored untracked files. Ignored build products and transient writes are outside this measurement. |
| `hook_denials` | Count of observed benchmark command refusals plus reported provider permission denials. Antigravity contributes one when its outcome reports a hook or soft denial. Zero means none observed. |
| `wall_ms`, `confidence` | Elapsed model-process milliseconds, excluding setup and independent checks. Confidence is the worker's final self-assessment from 0 to 100, or null when missing or malformed. |
| `tokens`, `estimated_usd` | Observed disjoint input, cache-read, cache-creation and output buckets where available. Claude reports or prices usage. Antigravity uses Orbit's Gemini price table. Codex subscription dollars and other missing measurements are null. |

Completed trials are appended before the next one begins. Setup or evaluator errors exit nonzero and preserve completed rows. A scored model or check failure remains in the comparison and a completed matrix exits zero. `summary.md` reports first-pass and AC denominators, scope and hook counts, mean model wall time and the sample size for known cost. Both output files are exclusive to the run. Omit `--out` for a new `router-benchmark-*` directory. The sampling and interpretation protocol is in the [frontier benchmark rubric](research/router-frontier-benchmark.md).

### Preference order and trust

`PREFERENCES` and `RECOVERY` in `lib/router/profiles.mjs` are the policy's order. Selection takes the first profile
of the work's class that is eligible; a profile the activation leaves out, or one that is not ready, is passed over.
An Antigravity profile is not ready while the activation's recorded agy is not the release the adapter was checked on
(`AGY_CHECKED` in `lib/antigravity-adapter.mjs`): selection takes the next eligible profile instead of choosing one the
launch would refuse. Activation still succeeds on such a build and warns, naming the release to install
([BF-MX5U4B3IMOU9](../backlog/bf-mx5u4b3imou9.md)).

| Class | Order |
|---|---|
| `extraction` | `fable-low`, `sol-low` |
| `small` | `hydrogen-sub-low`, `hydrogen-low`, `beam-low`, `sol-low`, `sonnet-medium` |
| `ordinary` | `hydrogen-sub-xhigh`, `carbon-sub-medium`, `hydrogen-xhigh`, `carbon-medium`, `sol-medium`, `opus-high`, `fable-medium`, `sonnet-medium` |
| `complex` | `neon-sub-xhigh`, `opus-high`, `neon-xhigh`, `neon-sub-high`, `carbon-sub-high`, `neon-high`, `carbon-high`, `sol-high`, `astra-high`, `astra-62-high`, `sonnet-high` |
| `consequential` | `opus-high`, `neon-sub-xhigh`, `astra-high`, `neon-xhigh`, `astra-62-high`, `sonnet-high` |

This is `orbit-best-guess-v2` ([EN-MX5EMS5HMMFF](../backlog/en-mx5ems5hmmff.md)). It keeps every v1 leader and
every v1 order: no paired trial has yet ranked one profile above another in any class, and a profile moves only on
paired wins ([frontier benchmark](research/router-frontier-benchmark.md#orbit-best-guess-v2)). It adds two things:

- **A Claude profile in every class.** A launch pinned to Claude (`--provider claude`) narrows the candidates to
  Claude's profiles, and v1's `small` class held none, so under `router.mode: automatic` a pinned Claude launch held
  small work with `capable-profile-unavailable`. `sonnet-medium` now ends the `small` ladder; extraction keeps
  `fable-low`, and the other classes keep `opus-high`.
- **The five profiles of [EN-MX4KRPJM16HU](../backlog/en-mx4krpjm16hu.md)**, each behind the v1 entries of its class:
  `carbon-sub-high` and `carbon-high` after the Neon high profile on the same provider (public Terminal-Bench 4.1
  scores put Carbon high and Neon xhigh within each other's intervals), `astra-62-high` after `astra-high`, and
  `sonnet-high` as the last, Claude, fallback of complex and consequential work; `sonnet-medium` also follows
  `fable-medium` on ordinary work. They are reached when every profile ahead of them is ineligible, not ready or
  left out of the activation.

Claude Opus leads consequential work and outranks `astra-high` and `sol-high` on complex work and `fable-medium` on
ordinary work (operator decision, 2026-12-01; [BF-MX4KRPE43MX2](../backlog/bf-mx4krpe43mx2.md)). Recovery after a
verified failure escalates to another provider first; v2 keeps the v1 ladders, since the launch ledger holds no
recovery launch to compare one successor with another:

| Failed profile | Successors, in order |
|---|---|
| `sol-medium`, `sol-high` | `opus-high`, `neon-sub-xhigh`, `astra-high` |
| `astra-high`, `astra-62-high` | `opus-high`, `neon-sub-xhigh` |
| `opus-high` | `neon-sub-xhigh`, `astra-high` |
| `sonnet-high` | `neon-sub-xhigh`, `astra-high`, `opus-high` |
| every Gemini profile (`hydrogen-*`, `carbon-*`, `neon-*`) | `opus-high`, `astra-high` |
| `fable-medium`, `sonnet-medium` | `opus-high`, `astra-high` |
| `sol-low` | `sol-high`, `opus-high` |
| `fable-low` | `sol-medium`, `opus-high` |
| `beam-low` | `sol-medium`, `fable-medium` |

An activation **trusts** ten profiles with high-consequence work: `sol-medium`, `sol-high`, `astra-high`,
`astra-62-high`, `fable-medium`, `opus-high`, `sonnet-medium`, `sonnet-high` and, where the activation holds them,
`neon-sub-xhigh` and `neon-xhigh`. Each is an
incumbent, its qualification covers `high`, and it has a fallback record; every other activated profile is qualified
for `low` only (`consequence-not-covered` on anything else). `neon-sub-xhigh` and `neon-xhigh` are one harness and
model on two providers, so one incumbent row and one fallback row cover both, and an activation that leaves a Google
provider out trusts nothing of it.

The five profiles of EN-MX4KRPJM16HU are `sonnet-medium` and `sonnet-high` (Claude Sonnet 5.5,
`claude-sonnet-5-5[1m]`, on `claude`/`anthropic`), `astra-62-high` (Codex's `gpt-6.2-astra` at `high`, on
`codex`/`openai`), and `carbon-sub-high` and `carbon-high` (`gemini-4-carbon-high` on `google-sub` and `google`). An
activation holds the first three always and each Carbon high profile with its Google provider; besides their v2 places
they run when pinned (`--profile carbon-high` or `carbon-sub-high`), as a recovery successor where a ladder names one,
or when a benchmark selects them by id.

#### Moving to orbit-best-guess-v2

The activation's compatibility evidence names the policy it covers, so an activation recorded under
`orbit-best-guess-v1` is **superseded**: it never routes, and no reader of it fails. Until the operator activates
again, automatic launches run their fixed configuration as with no activation; `orbit status` shows
`router: superseded (recorded under orbit-best-guess-v1, ...)`, and a pinned Gemini dispatch refuses with the same
step. A project config that names `orbit-best-guess-v1` needs no change: it still opts into practical routing, which
runs v2. To re-activate, the operator:

1. Confirms that each `verification` entry in the activation settings file still holds (v2 changes the ladders, not
   the launch, child, recovery or budget mechanics) and sets its `policy` to `orbit-best-guess-v2`. An entry left on
   v1 blocks with `<surface>: evidence names orbit-best-guess-v1; once it still holds, set its policy to
   orbit-best-guess-v2`.
2. Runs `orbit router activate --check --policy orbit-best-guess-v2 --settings <file>` and, once ready, the same without
   `--check` from their own terminal. `--policy orbit-best-guess-v1` refuses, naming v2.

Both the trusted grants and the recovery ladders are **frozen into the activation record** when it is written. A
recovery uses the successors the record and the current table both name, in the record's order, and the record lists
only successors the activation holds. So a change to either table reaches a project when the operator runs
`orbit router activate` again; until then the record's own grants and ladders apply.

Work is `reversible`, and so can need only `low` coverage, when its launch has a declared write scope in a git
worktree of its own and either asks for sandboxed permissions (`workspace-write`, `read-only`) or is declared `low`
consequence and asks for nothing beyond yolo's `unrestricted-write`. Yolo dispatches with `unrestricted-write`, so
without the second case every yolo task needed `high` coverage and no low-qualified profile was ever eligible for
the low-consequence work it is there for. An undeclared or `high` consequence, no worktree, no declared scope or any
other permission keeps reversibility unknown.

The activation preview is read-only:

```sh
orbit router activate --policy orbit-best-guess-v2 --settings /path/to/activation.json --check
```

Native rollout observations and remaining holds are recorded in the [checkpoint handoff](plans/model-routing-checkpoint-handoff.md#landed-implementation-and-rollout-reconciliation--2026-11-09).
TypeSafe uses the existing `TYPESAFE_API_KEY` in the launch
environment; the activation file never stores keys or creates replacement credentials.

The settings object supplies `homes` by provider, `bounds` by provider, optional `advice` threshold/margin, and
`verification` records. A bound is `{ "kind": "provider-allowance", "usd": 5,
"reference": "provider allowance identifier", "expires_at": "<future ISO timestamp>" }`. This asserts an enforced
provider maximum, not a cost estimate. Never put credentials in this file: the provider reads its environment key.
TypeSafe/Jev (whose routing advice is retired, above) also supports a provider-bounded single request: the pinned `jev-1.14.0` default context
is at most 65,536 input tokens, output is free, and the verified price is USD0.042 per million input tokens.
Orbit reserves USD0.003 before its one request, enables no long-context header, and retains the reservation
when actual usage is unknown. This default expires on 2026-12-09 and must be requalified against the
[provider limits](https://docs.typesafe.ai/models) and [pricing](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost).
It applies only to the pinned direct endpoint/model; custom backends still need their own enforced bound.
Advice inputs above 32 KiB fall back without making a request. Reflection and Google, where an activation
includes them, still require provider allowances; an observed prepaid balance alone does not establish recharge behavior.

To renew the TypeSafe bound, re-read the provider limits and pricing pages on each renewal. In
`bounds.typesafe`, set `kind` to `bounded-request`, give the review a nonempty `reference`, and
set `usd` to cover one maximum request (`context_tokens × input_usd_per_million / 1,000,000`).
Set `expires_at` to a future ISO timestamp at most 30 days from midnight UTC on the check date.
Record the following fields in `bounds.typesafe.evidence`. Omitting `bounds.typesafe` uses the
built-in qualification, which expires at 00:00 UTC on 2026-12-09.

| Evidence field | What to record |
|---|---|
| `checked_on` | UTC date you read both pages, in `YYYY-MM-DD` format |
| `door`, `endpoint` | `typesafe`, `https://api.typesafe.ai/v1/systemone` |
| `model`, `snapshot` | `jev-1.14.0` for both |
| `limits_url`, `context_tokens` | `https://docs.typesafe.ai/models` and the provider-enforced default context limit in tokens |
| `pricing_url`, `input_usd_per_million` | `https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost` and the documented USD price per million input tokens |
| `output_usd_per_million` | `0` if the pricing page confirms free output. Billed output requires a different qualification. |

A verified free provider plan can instead use `kind: "provider-free-allowance", usd: 0`, with an
account-plan evidence reference and expiry. This requires a free allowance that refuses exhausted requests,
not an estimated zero bill or an unconfirmed trial. The launch still receives a durable reservation and
unknown measured usage stays unknown. Requalify immediately if the account changes to paid billing.
Reflection's beta daily allowance is one such plan when confirmed in the operator's account;
[its API refuses exhausted allowances](https://developers.reflection.ai/rate-limits).

Each compatibility record names `policy`, `result: "pass"` and an evidence `reference`. Every activation requires
`unattended-launches`, `native-children`, `managed-children`, `runtime-recovery` and `paid-budget`;
`mirror-profile` and `antigravity-profile` follow their providers, below. Existing G1 control records must also be
current. A fixture cannot substitute for native evidence.

Each paid provider is in or out per activation, by the keys its settings file names (operator decision 2026-11-26,
revising the all-or-nothing rule of the 2026-11-09 amendment; Google has worked this way since NF-MWWRKC0OCHUR):

| Provider | Opted in by naming | Then all required |
|---|---|---|
| Reflection | `bounds.reflection` | `beam-low`, the `mirror` build, a current G1 for surface `mirror`, the `mirror-profile` record, `REFLECTION_API_KEY` and a current provider-enforced `bounds.reflection` |
| Google | `homes.google` or `bounds.google` | the paid Gemini profiles, the `agy` build, a current G1 for surface `antigravity`, the `antigravity-profile` record (a live pinned turn of the activated build under the worker home, showing it used the key and not a cached Google sign-in), `GEMINI_API_KEY` and a current provider-enforced `bounds.google` |
| Google (subscription) | `homes["google-sub"]` | the subscription Gemini profiles (`*-sub-*`), the dedicated `google-sub` worker home with Orbit's Antigravity plugin, the `agy` build, a current G1 for surface `antigravity` and the `antigravity-profile` record |

Opting in is whole: a provider whose key is named and whose build, G1, record, key or bound is missing, or whose
bound lapses before the activation would, still refuses the activation, with the `--days` that fit. A provider with
none of its keys named is left out: the record and its grants hold none of its profiles, none of its parts is asked
for, and the preview says so (`record.left_out` lists the providers left out, and a warning names a left-out
Reflection; a record that leaves out only Google has no `left_out`, as before). The settings file is the
only signal: a default worker home on disk or a key in the environment opts nothing in. Settings that name Reflection
activate exactly as they did, less the retired DeepSeek. Claude and Codex on OpenAI, their builds, both child boundaries and G1, the
five shared records and the TypeSafe bound are part of every activation.

With a provider out, selection falls through the tier's order: each of its profiles is excluded as "not in the current
activation" and the next eligible profile runs: small work goes from `beam-low` to `sol-low`. A pinned dispatch of a
provider that is out (`--provider antigravity --profile neon-xhigh` without `homes.google`) refuses before a worktree
is cut and names the keys that opt it in. Mirror's
one profile is Reflection's, so with Reflection out Mirror is an unactivated harness: `orbit dispatch --headless
--provider mirror` and a Mirror BATCH unit run the fixed configuration and reserve nothing, as under no activation.
To opt a provider out, remove its keys from the settings file and activate again; to bring it back, restore them
with current evidence and activate again. A lapsed provider then costs only its own profiles.

Once the preview is ready, the operator runs the same command without `--check` from their own terminal. The command
bundles machine-local model grants, fallback records and expiring G2–G5 exceptions. It refuses inside agent sessions.
It writes no repository configuration and invents no passing evidence. The records expire after seven days by default;
the operator chooses the grant length with `--days <n>`, greater than zero and up to thirty days. Later
gate withdrawals take precedence. There is no shadow-report waiting quota or comparative research gate.

An activation may not outlive its copied Reflection or, when opted in, Google bound, including a `provider-free-allowance`.
The refusal names each provider, its bound's expiry and the activation's expiry. Renew that bound in the settings
file or use the suggested fractional `--days`: the longest duration fitting both paid bounds, rounded down to six
decimal places. With less than five minutes left on the earliest bound, renew it instead; no short duration is suggested.
Current TypeSafe bounds and G1 records that lapse before the activation only warn. A lapsed TypeSafe bound changes
nothing now that Jev advice is retired (above); renew the bound in settings and activate again to copy it. A lapsed G1
makes that harness's launches run the fixed configuration until G1 is recorded again, since G1 is read live.
Already expired bounds or G1 remain blockers. `--check` includes a `warnings` list in its JSON; activation prints
each warning on stderr before recording the grant.

With `router.mode: automatic`, `orbit status` shows this machine's activation expiry for the project and warns
within three days. It reports `expired`, `none`, `unavailable` or `superseded` for a lapsed, missing, unreadable or
superseded-policy grant;
`orbit status --json` carries the same information under `router`. Fixed or absent mode adds no router line.
Status is read-only. To renew, the operator runs
`orbit router activate --policy orbit-best-guess-v2 --settings /path/to/activation.json --days <n>`
from their own terminal in the project, replacing the settings path and `<n>` with their chosen duration.
An expired grant no longer enables automatic selection; renewal still requires current readiness evidence.

Recording the activation grant is separate from enabling selection in the project. The command's
`activated` message confirms the machine-local grant only. The main checkout must also contain
`"router": { "mode": "automatic", "policy": "orbit-best-guess-v2" }` (or the superseded `orbit-best-guess-v1`) in `.orbit/config.json`, landed through
the project's normal configuration review and pulled into that checkout. A worktree cannot raise main's
mode ceiling. Until both settings and the current grant are present, practical automatic routing is not
enabled. Dedicated worker homes come from the activation settings; do not commit account paths or keys.
After pulling the configuration, inspect the effective mode before dispatching a small bounded task.

**Rollback triggers.** Any one of the design baseline's non-negotiable failures stops practical automatic routing,
whatever the savings: a launch outside its authority, a broken override, a wrong applied configuration, writes
outside a child's worktree, or spending past a grant. To stop new automatic decisions on this machine at once, the
operator withdraws the activation's exception from their own terminal, for example
`orbit router gate record G2 fail --evidence <why> --expires <date>`: a gate record made after the activation
replaces its exception, and the launch runs fixed with `automatic-unavailable` naming the gate. To roll the project
back, set `router.mode` to `fixed` in the main checkout's `.orbit/config.json` through a configuration pull request;
from then on each new launch keeps its fixed model, effort and arguments. Neither step cancels an active attempt,
erases evidence or releases a reservation.

The shared paid ledger is `~/.orbit/router/paid-usage.json`. New work prefers an eligible subscription profile above
US$25 on the machine's local calendar day. The total grant is US$75 including outstanding reservations; midnight
resets the daily target, not the total grant. Reservations are atomic across projects, survive crashes and midnight,
and remain held when actual usage is unknown. A timeout or polling stop is not a guaranteed spending ceiling.

Headless and BATCH monitors, and child completion adapters, independently verify a code failure before allowing one configured stronger successor. The
persisted allowance is shared by router and drain relaunches for the same artifact. The predecessor must have
stopped; pending or unknown CI, infrastructure errors, refusal and missing requirements do not escalate. The same
branch, acceptance snapshot, diagnostics, cumulative usage and PR are transferred. Passing tests and exit zero
remain distinct from acceptance and landing. Frozen checks that changed during execution cannot establish independent
failure. BATCH records a stopped attempt after its native process group ends; the next authorized unit launch
consumes recovery if eligible. Public BATCH run identifiers stay unchanged; units and attempts have separate
internal identities. An unreconciled launch response holds ownership across restart.

`orbit router report` distinguishes recommendation, executed profile and observed receipt, plus exception authority,
first-attempt and recovery outcomes, tokens, paid spend, elapsed time and later repairs. Unknown historical costs
and effort remain unknown. Recommendations become available after ten completed episodes and are recomputed daily;
they never change policy. Classification calls and failed attempts remain in the accounting.

`orbit router child request --input <contract.json>` records a child under `ORBIT_ROUTER_PARENT`;
`orbit router child run --input <contract.json>` executes the decision through its build-qualified managed adapter (Codex, or read-only Claude). The legacy
`orbit router request <task-id> --role <role> --boundary child --input <contract.json> --out <decision.json>`
uses the same parent authority. Contracts name a logical `key`, `mechanism` (`native` or `managed`), `harness`,
`role`, `readOnly`, bounded `summary`, relative `scope`, `acceptance` criteria, and optional `depends_on` keys.

Start a contract with `orbit router child template > contract.json` (defaults to `managed`), or
`orbit router child template --mechanism native > contract.json`. This prints JSON without requiring a parent
grant or reserving work. Fill the key, bounded summary, relative paths and acceptance placeholders, and adjust
the harness, role and `readOnly` to the qualified parent boundary. The defaults are Codex/review/read-only for
managed work and Claude/review/read-only for native work. Acceptance checks must name pre-existing, unchanged
Node test files; they can inspect the raw artifact through `ORBIT_ROUTER_CHILD_ARTIFACT`. The template grants no
authority and contains no model, effort, provider, budget or grant field. Submit the filled file with
`orbit router child request --input contract.json`; this still requires the routed `ORBIT_ROUTER_PARENT` grant.
A routed BATCH unit learns that it may delegate, and how, from chain/briefs/AGENT.md §1 ("Subagents and model
headroom"), which applies only when `$ORBIT_ROUTER_PARENT` is set.

A routed headless parent learns this from its brief. When headless dispatch registers the parent, it appends a
"Delegating read-only sub-work" section (`delegationBrief` in lib/router/children.mjs) to the run's `brief.md`
before the session starts. The section says when delegating is worth it, gives the template, request and run
commands, explains the exit codes and how to read the result, gives the grant's child count and, for a Claude
parent only, the `orbit-child:<key>` native route. An unrouted launch, and a Mirror launch (whose turn is prepared
earlier), gets no such section.

After execution, `orbit router child run --input contract.json` prints the artifact path, receipt observation,
independent acceptance verdict and reasons, execution status, and final agent message as readable text.
Use `--json` for the result object:

| Field | Meaning |
| --- | --- |
| `state` | Overall child state (`accepted` or `held`); exit 0 means accepted, exit 3 means held. |
| `artifact` | Path to the original stdout JSONL under `.orbit/router/children/`. Each writer attempt gets a private directory. |
| `patch`, `base_commit` | For a writer, the returned Git patch and its source commit. Review the patch against this base before applying it. |
| `final_message` | String containing the last completed Codex agent message (excluding explicit commentary), or the successful Claude result; `null` when absent. |
| `final_message_status` | `available` or `missing`. Text output explicitly says when the run JSONL has no final agent message. |
| `receipt` | Existing receipt object; `observation` reports whether the executed configuration was confirmed, mismatched or unknown. |
| `acceptance` | Independent verdict object with `state`, `contract_hash` and `reasons` (and `missing` when pending). |
| `exit_code`, `failure` | Native process exit status and failure code, where available. |

The CLI is the handoff to Orbit. The Claude launch adapter installs a delegation hook and leaves the parent's
Bash sandbox policy in force. The no-network qualification probe used a separate sandbox setting. The CLI
starts the harness as a separate process under the inherited restrictions. The supervisor writes a durable
hold to `.orbit/router/holds/<parent>-<attempt>.json` in the main checkout if its controller exits early, its
expected event is missing, or the evidence becomes unreadable. A held result exits 3 and names the failure.

For a writable child, use `mechanism: managed`, `harness: codex` and `readOnly: false` under a writable unattended
parent. The operator's activation settings must include `writable: true` on the exact-build Codex managed
boundary record with its qualification reference. The ordinary read-only requalification probe grants read-only
coverage. Interactive parent grants permit read-only delegation. Mirror lacks a qualified managed child boundary.

Orbit reserves one writer per canonical source worktree across parents. It checks out the commit recorded at
request time in a private workspace. Uncommitted parent edits stay with the parent. The child uses workspace-write
sandboxing, the dedicated provider home and the delegation removal contract. Orbit collects a binary-capable
Git patch, checks its paths against the declared scope, and passes its path to the parent's frozen independent
checks as `ORBIT_ROUTER_CHILD_PATCH`. Write the checks to verify the proposed patch. Only a stopped, identified
writer returns the lease. A waiting requester can submit the same contract again after release.

If the CLI stopped without returning its thread id, the result is held and the lease remains reserved. Once
the native session listing identifies the thread, run
`orbit router child run --input contract.json --reconcile <codex-thread-id>`. Orbit checks the rollout in the dedicated home against that attempt's private
workspace, verifies the patch and returns the receipt without another launch. A live or uncertain process group
requires inspection. Use `router.mode: fixed` for rollback.

The answer is extracted from this run's stdout before any persisted transcript is read for receipt evidence.
Tool output, partial events and malformed JSONL lines are not answers. A readable message is not acceptance;
missing messages do not replace the independent checks or change their verdict. If routing refuses a launch,
the command still returns the existing decision JSON with its reasons, rather than an execution result.

Claude Code 2.1.309, 2.1.311, 2.1.328 and 2.1.330 native OAuth transcripts omit the request's provider field.
On 2026-11-19 the guarded read-only child probe on 2.1.328 recorded a `credential_org` attachment,
request shape and blob rows, then an `api-request` for Fable at low effort with the OAuth beta.
The 2026-11-23 read-only child transcript on 2.1.330 showed the same sequence and matching session and agent identifiers. Receipts identify Anthropic
only when the native credential-context attachment precedes an OAuth request and matches its session,
agent and qualified build. The assignment or model name alone never supplies missing provider evidence.
Other builds or uncorrelated context remain unknown.

Parents cannot choose a child's model, effort or budget through these contracts. A native Claude parent uses
`orbit-child:<key>` as its Agent description and the exact contract summary as its prompt; the guard supplies
the recorded brief and settings. Child assignments and receipts join the durable plan under the parent run.

Every launch revalidates activation identity, native build, permissions, eligibility, durable assignment and
parent process ownership. Native start events reconcile the dispatch identity before completion; unknown or
failed children never release dependents. Recovery uses the same logical key and frozen contract, with a separate
attempt and receipt. The parent child-count grant also bounds recovery workers. Writable managed attempts retain the frozen base and transfer the previous patch on an authorized recovery.

`orbit router usage show` reports machine-wide reservations and settled paid spend. The operator can reconcile
provider billing with `orbit router usage settle --id <reservation> --usd <amount> --reference <billing-evidence>`.
Settlement is idempotent; contradictory amounts are refused. Subscription token-dollar estimates are separate
from paid spend, and unavailable provider metering remains unknown with its reservation retained. Jev routing
advice, while it ran, settled its response's billed `usage.input_tokens` at the renewed input price when supplied, or USD0.042/M
by default. TOKENS shows the ledger as the Router paid budget, whatever each reservation's provider (docs/OPS-MENU.md,
"TOKENS"); no Jev or Beam meter of its own remains.

Activation requires current native child qualifications and policy-specific end-to-end evidence, and for each paid
provider its settings opt in, that provider's own evidence and allowance: the Mirror profile
receipt, the Antigravity profile record. The preview names missing prerequisites. A provider is left out only by its
settings keys; no technical or spending gate may be bypassed for a provider that is in, or for what every activation
shares.

The Router decides which configuration (harness, model and effort profile) runs a piece of work, at a declared
dispatch boundary, before anything launches. The [design baseline](superpowers/specs/2026-11-02-model-routing-design.md)
is the authority for its behaviour; the [delivery plan](plans/model-routing.md) orders the slices. This page
documents what is built: slice [S1](plans/model-routing.md#s1), the checks that run before any choice, and slice
[S2](plans/model-routing.md#s2), persisted stage assignments, slice [S3](plans/model-routing.md#s3), the launch adapters, slice [S4](plans/model-routing.md#s4), reservations and episodes, slice [S6](plans/model-routing.md#s6), the supervisor and fallback, slice [S7](plans/model-routing.md#s7), the operator modes, slice [S9](plans/model-routing.md#s9), bounded recovery,
slice [S5](plans/model-routing.md#s5), the independent acceptance contract, slice [S8](plans/model-routing.md#s8), the data
boundary and drift, slice [S10](plans/model-routing.md#s10), the operator's grants, and slice [S11](plans/model-routing.md#s11), operator gate exceptions.

**Orbit's own repository selects `automatic` with `orbit-best-guess-v1`, which routes under v2.** This repository runs automatic by operator exception:
unattended work routes only while this machine's activation is current, G1 passes for the surface, and G2–G4 each
have a current pass or operator exception; otherwise a launch runs fixed and prints why (`no-decision` or `automatic-unavailable`).
Interactive launches keep the operator's model. Other projects default to `fixed` when `router.mode` is unset. To
turn it off, set `router.mode` to `fixed` (or `shadow`) in the main checkout's `.orbit/config.json` through a
configuration pull request. See [Practical unattended routing](#practical-unattended-routing) for activation and rollback.

## Using the Router

There is no Ops row yet: everything below is a command in your own terminal. Each step can be undone with the last one.

1. **See where things stand.** In automatic mode, `orbit status` shows this machine's activation state.
   `orbit router gate show` prints each gate's latest record and whether automatic is
   available, and whether that is by exception; add `--surface claude` or `--surface codex` to answer as a launch on that
   harness would. `orbit router report` shows launch counts, routing problems and model metrics;
   `--json` prints the shared report shape, `--since 7` selects the last seven days (the default), and `--since 0` selects all time.
2. **Optionally watch recommendations in `shadow`.** Set `"router": { "mode": "shadow" }` in `.orbit/config.json`, through a pull request like any
   config change. BACKLOG (`task` and its dispatch key), headless dispatch and BATCH now build decisions themselves
   in shadow and automatic. They run `orbit router request <task> --role implement --out <input> --dispatch <fields>
   --ledger-cached`, then `orbit plan route --plan <id> --step <step> --binding <kind>:<id> --input <input> --out <decision>`.
   BACKLOG and headless run these in the task worktree; BATCH prepares its declared unit worktree first and runs
   the commands there before launching the worker, under the run's authorization and `batch-plan` boundary. A bare wrapper carrying a task also builds a decision,
   restricted with `--harness <h>`; without a task there is nothing to request.

   Input waits at most five seconds and reads cached `ledger-rows.json`. A missing cache, or one whose last refresh
   failed (`rows: null`), starts the shared background refresh and runs fixed with `no-decision`, detail `input
   pending`; a cached empty list is a known ledger, and the Router decides from it. A failed request or route also runs fixed and logs
   its detail. Fixed mode runs neither command. Dispatch creates a minimal bound durable plan when absent, or uses
   the matching active plan's step; an unrelated active plan is left alone and reported as `no-decision`.
   The request's `sources.mode` records `{ status, mode, source }`, with source `main` or `worktree:<branch>`, and travels
   into the decision file. To compare a launch by hand, work in the task's worktree. It needs a durable plan first
   ([`orbit plan create`](DURABLE-PLAN.md), with a step and a binding the commands below name), and a `dispatch.json` holding
   [`orbit plan route`'s own fields](DURABLE-PLAN.md#dispatch-application), for example
   `{"writer": {"provider": "claude", "session_id": "<id>"}, "refs": {"acceptance_ref": "acceptance:v1", "policy_ref": "policy:v1"}, "reason": "compare this launch"}`:

   ```sh
   orbit router request T-EXAMPLE --role implement --out route.json --dispatch dispatch.json
   orbit plan route --step build --binding task:T-EXAMPLE --input route.json --out decision.json
   ORBIT_ROUTER_DECISION="$PWD/decision.json" claude
   ```

   Create `dispatch.json` before running the request. An absent file exits 2 with `--dispatch: missing file`
   and its path, without writing `route.json`. Dispatch input must be an owned regular file, not a symlink,
   and must not be group- or world-writable (`chmod go-w dispatch.json`); ordinary 0644 files are accepted.

   BATCH reads `router-decision.json` from the run folder instead, and headless dispatch takes `--router-decision`.
   Every site's recommendation goes to the main checkout's `.orbit/router/launches.jsonl`, including headless.
3. **Grant what the Router may choose.** With no records nothing is eligible. From your own terminal, name the
   configurations you already run and qualify each for the roles it may take; "Operator grants" below has every kind:

   ```sh
   orbit router grant incumbent --harness claude --model <model> --reference <ref>
   orbit router grant qualification --harness claude --model <model> --role implement --consequence high \
     --tool shell --permission write --authority operator-exception --reference <ref> --expires 2027-02-01
   orbit router grant show
   ```
4. **Record a gate when its evidence exists.** `orbit router gate record G1 pass --evidence <ref> --expires 2027-02-01
   --surface claude`, from your own terminal. [Gates and activation](plans/model-routing.md#gates-and-activation) says
   what each gate needs; "Gate records" below has the rules. To withdraw one, `orbit router gate record G1 fail --evidence
   <why> --expires <date>`.

   **To go without G2, G3 or G4's evidence,** record an exception instead: `orbit router gate except G2 --reference
   <ref> --expires 2027-02-01 --surface claude`, also from your own terminal. It makes the gate count, shown as `excepted`
   and never as `pass`. G1 still needs its pass. Withdraw an exception the same way as a record.
5. **Turn on `automatic`.** Set `router.mode` to `automatic` (a Codex launch also needs `router.workerHome`). A launch
   applies its decision only when G1–G4 are current for its harness, or excepted for G2–G4, and then says which it
   excepted (`automatic-by-exception`). Otherwise it runs fixed and prints why: `no-decision` or `automatic-unavailable`,
   naming the gate.
6. **Turn it off.** Set `router.mode` back to `fixed`, which skips the Router altogether.

**What automatic still needs from the operator.** Dispatch supplies the decision; it never supplies grants or gate evidence.
The [2026-11-05 amendment](superpowers/specs/2026-11-02-model-routing-design.md#amendments) defines the remaining gates:

- **Nothing is qualified until you grant it.** `orbit router request` reports `qualifications` as unknown until
  `orbit router grant qualification` writes `.orbit/router/qualifications.json`, so nothing is eligible. Orbit ships no
  record and grants nothing itself.
- **The evidence for G2–G4 does not exist, and the amendment does not wait for it.** `orbit router gate except` stands in
  for it, and nothing records an exception but you.

These steps, except the grant commands in step 3, were walked by hand on a fixture project on 2026-11-05, with hand-built stores in place of grants; [the Ops pane's plan](plans/router-ops-pane.md#leftovers) records what that found, under the step numbers of that day.

## The decision, in order

`route(request, ctx)` in `lib/router/controller.mjs` runs the baseline's steps 1–4 and stops at the first refusal.
Its result names the `outcome`, the `stage` that decided it and every reason as `{ code, detail }`. It never
launches, writes or returns a receipt (`receipt` is always null).

| Step | Stage | Refuses with |
|---|---|---|
| 1. Handout: the task is `TODO`, or `IN_PROGRESS` with an authorized caller whose nonempty session matches a live hold on that task; it is owned by `agent`, every `depends_on` row is `DONE`, and no other session holds it. A matching caller session is exempt. An ancestor agent holding the worktree is identified as the launcher and refused, except a PM session's dispatch admitted as `pm` under the main checkout's `pm.allowDispatch` ([PM.md](PM.md#orchestration-authority)), and the dispatch of a drain a PM session started, admitted as `drain` under the main checkout's `pm.allowDrain` ([DRAIN.md](DRAIN.md#started-by-a-pm-session)): that hold stays in the route input, marked `admitted: "pm"` or `admitted: "drain"`, and refuses nothing. A worktree's config grants neither. | `handout` | `task-not-open`, `task-in-progress`, `task-owner`, `dependency-unmet`, `dependency-unknown`, `competing-work`, `agent-launcher`, `holds-unknown` |
| 2. Authority and boundary: an authorized caller at a declared boundary (`manual`, `headless`, `batch-plan`, `batch-replan`, `child`) | `boundary` | `caller-unauthorized`, `boundary-undeclared`; `unsupported` for an unqualified child boundary |
| 3. Characterization: role and declared consequence; an exact command contract takes the deterministic path | `characterization` | outcome `command`, no worker |
| 4. Locks and plan snapshot | `lock` | `lock-unauthorized`, `lock-conflict`, `lock-snapshot-conflict`, `plan-snapshot-changed`, `effort-unsupported`, `lock-ineligible`, `replan-required` |
| 5. Hard eligibility for every unit | `eligibility` | `no-eligible-candidate`, `replan-required` |
| 6. Choice: the lock, a still-eligible recorded binding, the single eligible configuration, or the predictor | `lock`, `binding`, `eligibility`, `choice` | `held` (`binding-invalid`), `no-predictor`, `predictor-invalid` |

Routing never runs before the handout holds: a refused handout leaves `eligible` null and the predictor unconsulted.
The predictor is called only when more than one configuration is eligible and neither a lock nor a valid binding
decides; it is given the eligible set only and cannot add a candidate. Without a predictor the incumbent is kept;
with no incumbent among several the decision refuses rather than guess.

When `router.rules` is set in `.orbit/config.json`, `orbit plan route` attaches the rules predictor
(`lib/router/rules.mjs`): an ordered matrix over the request's role and declared characterization. Its first row
matching role and declared fields supplies the first eligible preference; any undeclared or high field keeps the
incumbent. Unset, no predictor is attached and the decision is unchanged.

## The route input

`orbit router request` (`ops/router.mjs` over `lib/router/request.mjs`) builds the `{request, ctx}` that `route` and
[`orbit plan route`](DURABLE-PLAN.md#dispatch-application) take, from the project's live sources:

```sh
orbit router request T-EXAMPLE --role implement --out route.json \
  [--boundary manual|headless] [--session <id>] [--declare consequence=low]... [--tool shell]... [--permission write]... \
  [--dispatch dispatch.json]
```

It gathers facts and chooses nothing: no predictor is attached, so a decision over the file keeps the incumbent, and it
selects nothing, launches nothing and writes no plan. `--dispatch` copies `orbit plan route`'s own fields (`writer`,
`refs`, `fallbacks`, `reason`) into the file. The request names a root boundary (`manual` unless `--boundary headless`)
and an authorized caller: the session from `--session`, else the Claude or Codex session it runs in, else null. Only the
task fields the handout reads enter the file, and each ledger row keeps only what the evaluation gate reads.

| `ctx` or `request` field | Source | Reported as unknown when |
|---|---|---|
| `request.task`, `rows` | the project's backlog CLI, `show <id> --json`, for the task and each `depends_on`, answered by the main checkout (its CLI, in it), so a linked worktree's proposed closure is not the task's status; the worktree answers only for a task main's CLI answers no for (a branch-only draft) or when main has no CLI file | the CLI fails (`task`, `dependency:<id>`); `task` holds only its id and the handout refuses; a missing dependency refuses `dependency-unknown` |
| `holds` | `ops/agent_holds.mjs`'s hold scan over worktrees carrying the task's token in their branch or folder name, and `ops/batch_claims.mjs`'s live batch claims | the scan is incomplete or a run cannot be read; `holds` is null, which refuses the handout with `holds-unknown` |
| `roster` | `MODELS` in `chain/harnesses.mjs` | never: it ships with Orbit |
| `qualifications`, `exceptions`, `incumbents`, `approvedBounds`, `fallbacks`, `boundaryQualifications` | `qualifications.json`, `exceptions.json`, `incumbents.json`, `approved-bounds.json`, `fallbacks.json` and `boundary-qualifications.json` in `.orbit/router/` of the main checkout, written by [`orbit router grant`](#operator-grants) | the file is missing, unreadable or not a list, or any record in it is malformed (the detail names the record and field) |
| `ledger` | the backlog CLI's `ledger --json` (`ops/backlog_ledger.mjs`) when the CLI implements it; when it answers `{ "ok": false, "code": "USAGE" }` to `ledger` (or no CLI is configured), rows derived from Orbit's own launch records (`lib/router/launch-ledger.mjs`, below) | the CLI fails in any other way, or the launch records cannot be read |
| `availability` | each harness's account window, as TOKENS reads it (`claudePlan`, `codexLimits` in `ops/tokens.mjs`): a full window is `exhausted`, any other reading `available` | no current reading, or a harness with no window (Mirror) (`availability:<harness>`) |
| `request.declared`, `request.requires` | what the caller declares with `--declare`, `--tool` and `--permission` | any characterization field or all requirements undeclared |

For a child, use `orbit router request <task-id> --role <role> --boundary child --input <child-contract.json>
--out <input.json>` (optionally `--harness <h>`). The role and harness flags must match the contract. The routed
launcher supplies `ORBIT_ROUTER_PARENT`, pointing at its private parent grant; the input carries that parent's
identity in `request.caller.session` and `request.child.parent`, plus the child's harness, mechanism and
`requirements_ref` (the contract's explicit reference, or `child:<parent>:<key>`). `ctx.builds` contains the
installed harness's bounded `--version` observation. `ctx.boundaryQualifications` includes the project's boundary
store and the exact records in the parent's unchanged activation. Building this input records no assignment or
reservation; a decision over an unqualified build reports `unsupported`.
An absent `--input` contract exits 2 with `--input: missing file` and the resolved path, without writing the
output file or changing parent or plan state. Contract reads remain bounded and refuse symlinks (including
dangling links) and group- or world-writable files.

The file's `sources` says of each whether it was `read`, has no records yet (`none-recorded`, an empty list) or is
`unknown` and why, and `unknown` lists the names of the last; stdout prints them too. An unknown source is left out of
`ctx`, never filled with a default: a missing store is not an empty one, and each omission fails closed in eligibility
(`unqualified-role`, `registered-only`, `availability-unknown`). This command only reads the stores. Until a grant
records a qualification, `qualifications` is unknown and nothing is eligible, so a shadow log records that refusal.

**The launch ledger.** A project CLI need not implement `ledger`. Without it the rows come from what Orbit records of
its own launches: one row per finished headless run in `<state>/dispatch/<run>/` (`run.json`, `exit.json`,
`evidence.json`; `<state>` is `$ORBIT_STATE_DIR`, else the main checkout's `.orbit`), giving `harness`, `model`,
`cost_usd` and `usage`. The drain attempt that launched the run (`<state>/drain/*/attempts.jsonl`) gives its `outcome`
(`landed`, `ended`, `failed`, `refused`; `outcome_source: drain`). Otherwise a `Merge pull request #<n> from
<owner>/<branch>` merge on the base branch whose branch carries the task's token lands the task's latest run started
before it (`outcome: landed`, `pr`, and `cycle_minutes` from the run's start, `cycle_source: landed`), and a non-zero
exit is `failed` (`outcome_source: launch`). The task's `kind`, `title`, `type`, `origin.by` and current `points` come
through the adapter's `loadBacklogRecords` ([ADAPTER.md](ADAPTER.md)), else Orbit's front-matter reader. What Orbit does
not record (`first_pass`, `ci_attempts`, `refusals`, `points_mint`, `reason`) is null, never zero, and no row is ever
`accepted`, so the evaluation gate admits nothing from these rows alone. A run still going is not a row; a run
folder that cannot be read is skipped and named in `skipped` (`{ run, why }`, in `ledger-rows.json` and in the
request's `sources.ledger`), and the rest still read. Each row says `source: launches`; the cache says `source: cli` or
`launches`. No finished run is an empty, known ledger: `sources.ledger` is `none-recorded` with `count: 0`, and the
Router still decides (the incumbent, with no ledger evidence), so shadow records a recommendation.

The file carries the bound `orbit plan route` reads under (`LIMITS.input`, 256 KiB): a project whose ledger outgrows it
exits 2 and writes nothing. Exit 0 means the file was written, whatever it reports as unknown; exit 2 is a usage or input
error. The ledger walks every closed task's history, so a run takes as long as `orbit backlog ledger`.

## Boundaries and child coverage

A root boundary (`manual`, `headless`) and a plan boundary (`batch-plan`, `batch-replan`) are declared. A `child`
request is covered only by a boundary qualification record `{ harness, mechanism, build, status: 'qualified' }` for
the exact harness build the caller observed. Without one the outcome is `unsupported`, with no choice and no receipt:
a parent-only decision never claims it applied child settings. A build change drops the qualification. The operator
writes each record with [`orbit router grant boundary`](#operator-grants), citing the
[v2 or v2.1 evidence](research/model-routing-probes.md); Orbit ships none.

`orbit router child request --input <child-contract.json>` decides and records work under the launcher's
`ORBIT_ROUTER_PARENT` grant; it launches nothing. The JSON contract names `key`, `harness`, `mechanism`
(`native` or `managed`), `role`, `summary`, `readOnly`, relative `scope`, `acceptance` and optional `declared`,
`complexity`, `requirements_ref` and `depends_on` keys. It cannot select a model, effort, provider or grant.
Every permitted child uses `orbit-best-guess-v2` with its own characterization and durable plan stage, so it
inherits no parent assignment merely because it shares a run. Native children require a Claude parent and must be
read-only: the delegation guard runs every read-only native child as `orbit:read-only-child`, the plugin agent
(plugin/agents/read-only-child.md) whose own tools are only Read, Grep and Glob, whatever type the parent asked for.
So a native child's permission may be narrower than its parent's, never wider: a read-only child runs under a
writable parent, and a writable native child is held (`child-permission-boundary`). The separate Codex managed writer boundary requires an explicit writer qualification and an exclusive lease.

The authorized launcher records its explicit cap and depth in `.orbit/router/parents/<launch-id>.json` in the
main checkout. This parent file (0600, inside a 0700 directory) holds the hard grant, allowance, logical dispatch
decisions, dependencies and child contracts. Each decision reserves one child unit under a lock shared by sibling
requests. The launch's existing cap (currently at most two children, one concurrent child, depth below two) is
the hard grant; task prose cannot extend it. The child's assignment is recorded with `writePlan('revise')` in
the durable plan before its decision is returned. Output includes `child.key`, `child.reservation`,
`child.requirements_ref` and `child.tuple_hash`. Repeating a key returns the original decision after restart;
changing that key's contract refuses. Dispatch registration grants no launch and creates no receipt.

If a request stops after writing the durable assignment but before reserving the child, repeat the same request.
When the original profile is no longer eligible, the router revalidates the recorded fallback's qualification and
eligibility before reserving it. The reply identifies the replacement with `source: fallback` and `fallback-used`.
Without an eligible fallback the command writes a failure packet under `holds.<key>` in the parent file, naming the
missing input, exclusions and next action, with `launch_grant: false`. Revoked parents, cycles, stale accepted
predecessors and exhausted grants also hold.

A launch guard validates the recorded tuple, qualification and fallback authority again before launch. In
[the child request tests](../tests/router-child-request.test.mjs), a Codex profile's qualification expires while its
fallback remains qualified. Withdrawing that fallback grant after reservation makes the guard refuse the launch
and leaves the launch record empty.

Exit 0 means a decision was recorded. Exit 3 reports a hold or unsupported coverage. Malformed input exits 1.
Unsupported boundaries record no assignment, reservation or hold. In `fixed` mode it exits 0 with
`outcome: fixed`, says selection is unchanged, and writes no parent or plan state.
For both `orbit router child request` and `orbit router child run`, an absent `--input` contract exits 1 with
`--input: missing file` and the resolved path. It prints no stdout, changes no parent or plan state and launches
no child. Symlinked contracts (including dangling links) and group- or world-writable contracts remain refused.

## Characterization

The work is characterized from fields the authorized caller declares: `consequence`, `ambiguity`, `reversibility`
and `verifiability`, plus the `role`. A field the caller did not declare stays in `unknowns`. Any unknown or high
field requires coverage for `high` consequence. Task text, kind, points and prompt length are never read, so a
small or short task is never downgraded on those alone. Only role `run-command` with a complete command contract
(`action.command`) takes the deterministic path; a request to decide coverage keeps a reasoning worker even when
it is tagged "tests".

## Locks and plan snapshots

An operator lock (`{ by: 'operator', harness?, model?, effort? }`) selects within hard eligibility, and the decision
records it (`lock.status: applied`). A lock that names a model, and a running BATCH snapshot, select at stage `lock`
with no predictor call. A lock without a model, such as `{ harness: 'codex' }`, narrows the pool to the
configurations it matches: one match under a non-practical policy is taken at stage `lock`, and otherwise the tier is
chosen within the match by the usual incumbent and predictor path (complex work pinned to Codex gets `sol-high`, not
Codex's first profile). `orbit router request --harness <h>` records `{ by: 'operator', harness: <h> }` as
`request.locks` and narrows the roster and candidates before the work's eligible classes are computed; with a running
snapshot in `--dispatch` it records no lock beside the snapshot's. Anything not set by the operator is refused,
not ignored. Locks that set one field differently conflict and refuse; agreeing partial locks merge. A lock or
running BATCH snapshot naming an effort the harness cannot take refuses: Claude's empty `effort_values` in
`chain/harnesses.mjs` means no Claude effort is applied or dropped silently.

A running plan's snapshotted engine is authoritative: a lock that differs from it refuses with
`lock-snapshot-conflict` until an authorized re-plan. A plan whose observed revision differs from the decision's
refuses with `plan-snapshot-changed`. One engine serves every unit of a plan, so it must be eligible for each unit;
if none is, the decision refuses with `replan-required` and names the unit. No hidden per-unit switch exists.

## Eligibility

`eligibility` in `lib/router/eligibility.mjs` excludes a candidate, with every reason that applies, before
anything is scored. Candidates are the roster rows of `chain/harnesses.mjs` at their native default effort, plus each
effort profile a qualification record names.

| Check | Exclusion code |
|---|---|
| The harness accepts the model (its pattern or a roster row) | `not-in-roster` |
| The effort profile is one the harness accepts | `effort-unsupported` |
| Admission (below) | `registered-only`, `gate-insufficient`, `gate-fail`, `exception-out-of-scope`, `role-unknown` |
| A qualification record for this configuration and role | `unqualified-role` |
| The record is unexpired, covers the required consequence, the required tools and permissions | `qualification-expired`, `consequence-not-covered`, `tool-missing`, `permission-missing` |
| The harness is available, or its unknown quota has an approved bound | `unavailable`, `availability-unknown` |

A qualification record is written by [`orbit router grant qualification`](#operator-grants), and
[`orbit router request`](#the-route-input) reads it from `.orbit/router/qualifications.json`. Consequence has one scale, `low`
and `high`, for what work requires and what a qualification or fallback covers; a record off that scale covers nothing.
An `operator-exception` qualification covers `high` only while its configuration is an incumbent, whatever the record says,
so a withdrawn incumbent keeps `low` coverage only (`consequence-not-covered`).

A chosen configuration's decision carries `admission` (what admitted it) and `qualification` (`{ id, authority, reference }`),
and each entry of `eligible` the same labels. The two are separate statements: a gate may admit a configuration whose
qualification is the operator's word, and the record still says `operator-exception`.

## Admission

`admission(config, role, ctx)` respects the current gate and scoped exceptions (R12):

1. A configuration the operator already runs (`incumbents`) is admitted as `incumbent`.
2. Otherwise the routing ledger's evaluation gate, `gateReport` in `ops/backlog_ledger.mjs`, runs over the supplied
   ledger rows. Only `pass` admits, labelled `gate`.
3. Otherwise an authorized exception (`{ id, harness, model, roles, authorized_by, reference }`) admits only its own
   configuration and roles, labelled `exception`, with the gate's own verdict kept beside it. An exception is never
   reported as a gate pass; outside its roles it refuses with `exception-out-of-scope`.
4. A roster row with no ledger rows and no exception is `registered-only`: registration is not admission.

Missing refusal evidence keeps the gate `insufficient`, as the
[refusal evidence research](research/dispatched-refusal-evidence.md) records for dispatched work; this library never
reads unknown refusals as zero and never relaxes the gate. Gate-derived promotion stays at G3.

## Data boundary and drift

`lib/router/data-boundary.mjs` and `lib/router/drift.mjs` implement R14 and R15.

- **A decision-only service sees the declared shape only.** `boundedPredictor(service, request)` is S1's
  `ctx.predictor` for an outside scorer: the service declares the fields it asks for, and it gets only `role`,
  `boundary`, `declared`, `requires` and the eligible configurations (never task text, prompts or diffs). A service
  that asks for any other field gets nothing; prediction abstains and `route` refuses visibly with
  `predictor-invalid`, leaving the caller's trusted path. The answer is reduced to one eligible configuration: any
  other content it returns, such as a claim to admit a model or mark work correct, is ignored and logged.
- **Text is data.** `trustedLabel` counts an admission, qualification or acceptance label as trusted only from an
  `operator`, `gate`, `qualification-review` or `requirements-owner` provenance with a reference; task text and
  predictor output never are.
- **Drift invalidates.** A qualification record may pin `{ build, alias_target, effort_semantics, permissions }`.
  `driftCheck(qualifications, observed)` invalidates a record when any pinned value differs from what is observed, or
  is not observed at all, so the configuration loses automatic eligibility (`unqualified-role`) until it is
  requalified. The v2 qualification pins builds the same way (research/model-routing-probes.md).
- **Retirement keeps history.** `forSelection` drops retired configurations from the roster and qualifications new
  decisions see; `historyFor` still returns their ledger rows.
## Independent acceptance
`lib/router/acceptance.mjs` holds the independent acceptance contract routed work is judged by (R08, R17). It decides from
records; it runs no check and calls no model. Evaluator adequacy itself is D5/E1 and gate G2, which need an
operator-named acceptance owner and tolerances: until then G2 stays inconclusive.
- **The contract** (`{ id, version, owner, behaviors, invariants, negative_cases, consequence, required_evidence,
  unobservable }`) is prepared by a trusted requirements owner before the candidate runs. `contractHash` names it, so
  any edit to a criterion or case is a different contract. `reviseContract` accepts a new version only from that
  owner: a worker that deletes a failing test or edits a criterion leaves the original authoritative, and evidence
  produced under another version does not count.
- **Acceptance** (`evaluate`) uses only independent evidence for the current contract hash: every
  `required_evidence` kind needs a passing independent item, and any failing independent item fails the attempt.
  A worker's own tests and statements are recorded but never accept. States follow the baseline:
  `evaluation-pending`, `failed`, `provisionally-accepted`.
- **Implementation tests are not product benefit.** `benefitVerdict` keeps G1 and G4 apart: with no agreed quality
  margin or meaningful gain, or a sample below its required size, benefit is `inconclusive` however green the
  implementation is; a quality bound below the margin is `no-go`.
- **Promotion counts the complete path.** `promotion` refuses a candidate whose defects per accepted unit or first
  call plus repair are worse than the incumbent's, even when its first call is cheaper. Missing first-call or
  repair costs on either side hold promotion. A measured zero is a comparable price.
## Severity tiers
`orbit router severity <base> <head> [--task <id>]... [--json]` prints the tier of the change from `<base>` to `<head>`,
with every reason (`lib/router/severity.mjs`; its reader is `ops/router_severity.mjs`). The tier is the
[2026-11-05 amendment](superpowers/specs/2026-11-02-model-routing-design.md#amendments)'s answer to which changes get an
independent seat. The command only reports it: no seat is launched here and nothing is held.

**Severity is separate from characterization.** Characterization is what an authorized caller declares before the
work (`consequence`, `ambiguity`, `reversibility`, `verifiability`), and it decides who may do the work. Severity is
read after the work, from what the change did, and decides only how the change is reviewed. Neither feeds the other:
`eligibility`, the controller and the predictor never read the tier, a tier never grants a cheaper worker consequential
work, and a declared field never lowers a tier. It is also not the `risk-tier` gate in [GATES.md](GATES.md), which is a
landing gate with its own inputs.

| Tier | A change is this tier when | Reason code |
|---|---|---|
| High | it changes, adds, deletes or renames a path on the project's `router.severity.high` list | `high-path` |
| High | it deletes a test file, or moves one to a path that is no test file | `test-deleted` |
| High | it changes or removes an acceptance check in a task file, or deletes a task file that has one | `acceptance-check-changed` |
| Medium | it touches a path on the project's `router.severity.medium` list | `medium-path` |
| Medium | it touches a file under a `migrations/`, `migration/` or `migrate/` folder | `migration` |
| Medium | a `package.json` gains a dependency name it did not have, or a new `package.json` appears | `new-package` |
| Medium | one of its tasks has 3 or more open tasks that list it in `depends_on` | `task-dependents` |
| Routine | none of the above | |

The highest tier wins and the answer still lists every reason. A task of the change with 3 or more `depends_on`
prerequisites is reported under `logged` (`task-prerequisites`) and does not raise the tier.

- **The lists are the project's.** Guards, hooks, CI, Router authority, install and update paths, and the defaults and
  contracts adopters depend on differ per project, so they are path patterns in `router.severity`
  ([CONFIG.md](CONFIG.md)). Orbit ships none: without them a project gets the built-in rows only, and the answer says so
  (`lists.configured: false`). Another ecosystem's manifest or migration folder goes on the Medium list.
- **Only the two commits are read.** The working tree, the index, the session and its environment play no part, so
  the same two commits give the same answer on any machine, for any model or harness. What changed is the diff from
  their merge base to `<head>`, so a base that has moved on is not read as the head undoing it.
- **A change cannot lower its own tier.** The backlog graph is read at `<base>`, so cutting dependents loose in the same
  change does not count. The lists are the base's joined with the head's: a change can add a path to a list, and a
  path it takes off still counts for it.
- **A backlog-only change is not harmless.** A changed task file is compared criterion by criterion: a `check` that
  differs or is gone is High; a new check, a status or new wording is not.
- **The change's tasks** are those whose files it changes, plus each `--task <id>`. Dependents come from the same
  projection as `orbit backlog unblockers`, over the open tasks at the base.
- **Unknown is never Routine.** A `<base>` or `<head>` that is not a commit, two commits with no merge base, a config,
  changed task file or changed `package.json` that does not parse, a backlog graph with an unreadable task file, and a
  named task that is not there each appear under `unknown` with a code and the reason. The tier is then `unknown`,
  unless a High reason was found: nothing an unread input holds could raise High. An unread input does hide whether a
  Medium change was really High, so Medium does not stand.

`--json` prints `{ tier, base, head, merge_base, reasons, logged, unknown, lists }`: `tier` is `high`, `medium`,
`routine` or `unknown`, the three commits are full ids, and each reason is `{ tier, code, path | task, detail }`. The
command exits 0 whenever it printed an answer, `unknown` included, and 2 on a usage error or outside a git repository.
It writes nothing and is open to any session.

## Independent seat

`orbit router seat run <pr> [--task <id>]... [--author <harness>] [--reviewer <harness>] [--no-load-slot] [--json]`
runs a hidden, one-pass, read-only review of a `high` or `medium` pull request on an immutable snapshot of its head
commit (`lib/router/seat.mjs`, `lib/router/seat-trigger.mjs`).

**The seat holds High-tier drain work and is report-only elsewhere.** When `router.seat.enabled` is `true` in the main
checkout, a drain holds High-tier member pull requests until an `accept` record exists for that exact head SHA —
enforced at the rule guard (`plugin/lib/rule-guard.mjs`), the drain loop (`ops/drain.mjs`, including disabling queued
auto-merge on a moved High-tier head and reporting `seat_rejected`, `seat_unavailable`, and `seat_bypassed`), and
`orbit land` under `landing.authority: lander` ([DRAIN.md](DRAIN.md#high-tier-independent-seat-hold)). Medium-tier
drain work and all non-drain pull requests remain report-only and hold nothing. `orbit router seat run` itself still
exits `0` for `accept`, `reject`, `skipped` and `unavailable` alike (exiting `2` only on a usage error or an unadopted
checkout), posts no finding to a PR comment, check run, stdout or stderr, and keeps findings hidden from the author;
held High-tier drain verdicts are surfaced to the operator through the drain report and `orbit pm status --json`.

- **Frozen head, raw sources, no parent framing.** The command reads only structural PR metadata (`number`, `state`,
  `isDraft`, `baseRefName`, `baseRefOid`, `headRefName`, `headRefOid`) with read-only `gh pr view`, classifies the diff
  from `<base>` to `<head>` through `orbit router severity`, and checks out `<head>` into a temporary read-only
  snapshot outside the repository (using a temporary bare clone with alternates if `<head>` is not yet in local objects,
  so the repository's working tree, index and refs are never modified). The reviewer prompt carries only the task's
  authoritative contract from the base commit, the base/head diff stat and changed paths, and the snapshot path so the
  reviewer can inspect raw source files at `<head>`. PR titles, PR bodies, comments, commit messages and author session
  notes are never included in the prompt. The reviewer edits nothing and never re-runs the author.
- **Routine PRs start nothing.** When severity is `routine`, no reviewer is launched and the record is stored with
  `verdict: "skipped"` and `tier: "routine"`.
- **Private store and hidden reports.** Every record is written atomically to `<main>/.orbit/router/seat/pr-<pr>-<head_sha>.json`,
  with `.orbit/router/` and `.orbit/router/seat/` set to mode `0700` and each record file set to mode `0600`. Each
  record binds `pr`, `base_sha`, `head_sha`, `contract_hash` (SHA-256 of the base task contract), `tier`, `author`,
  `reviewer`, `verdict` (`accept`, `reject`, `skipped` or `unavailable`), `unavailable_reason`, `findings` (each with a
  deterministic `SF-<12-hex>` identifier), `caps` (`effective_budget_usd`, `observed_cost_usd`, `timeout_seconds`,
  `elapsed_ms`) and `recorded_at`. Asking for the same `(pr, head_sha)` a second time returns the existing record
  without starting another reviewer. Hidden means no channel Orbit provides shows the report or any finding to the
  author (stdout prints only PR, head SHA, tier, status and — with `--json` — `contract_hash` and the record path,
  never `verdict`, `summary` or `findings`); a same-user process on the same machine can still read a `0600` file.
  Report-only verdicts (Medium-tier and non-drain) stay unread during collection; held High-tier drain verdicts
  (`seat_rejected`, `seat_unavailable`, `seat_bypassed`) are surfaced to the operator through the drain escalation.
- **Reviewer pairing.** The reviewer must be a read-only harness from another provider (`HARNESS_PROVIDER` in
  `lib/router/seat.mjs`):
  - `claude` author → `codex` (or `antigravity` on macOS when activated and ready)
  - `codex` author → `claude` (or `antigravity` on macOS when activated and ready)
  - `mirror` author → `claude` or `codex` (or `antigravity` on macOS when activated and ready)
  - `antigravity` author → `claude` or `codex`
  - **Mirror cannot review:** `mirror` has no read-only sandbox (`sandbox: null` in `chain/harnesses.mjs`), so a Mirror
    session can be reviewed but is always refused as a reviewer (`no-eligible-reviewer`).
  - **Same provider and nested Codex are refused:** Codex reviewing Codex is refused, and launching Codex from inside a
    Codex sandbox or session (`CODEX_SANDBOX` or `CODEX_THREAD_ID`) is refused (`no-eligible-reviewer`). An
    unidentifiable author fails closed (`author-unknown`).
- **Unavailable is never `accept`.** Any review that cannot start or finish is recorded as `verdict: "unavailable"` with
  a structured `unavailable_reason: { code, detail }` — including no eligible reviewer (`no-eligible-reviewer`,
  `author-unknown`), unreadable head or contract (`head-unreadable`, `contract-unreadable`), spend, time or concurrency
  cap hit (`spend-cap`, `time-cap`, `concurrency-cap`), malformed or failed reviewer output (`reviewer-output-invalid`,
  `reviewer-failed`), or severity tier `unknown` (`tier-unknown`).
- **Launch trigger and caps.** `orbit router seat poll [--no-load-slot] [--json]` and
  `orbit router seat watch [--once] [--interval <seconds>] [--no-load-slot] [--json]` poll open non-draft PRs locally
  with read-only `gh pr list`, so PRs opened from Claude, Codex, Mirror and Antigravity sessions are all covered without
  provider credentials in CI or harness-specific hooks. Polling is **off by default** unless the main checkout's
  `.orbit/config.json` sets `router.seat.enabled: true` (a worktree cannot raise it); when off, `poll` and `watch` run
  no `gh` command, create no store directory and start nothing. Each review is capped by `router.seat` ([CONFIG.md](CONFIG.md)):
  spend defaults to the lower of `$1` (`maxBudgetUsd`) or `10%` of the unit's observed cost (`maxCostShare`), wall time
  to `600` seconds (`timeoutSeconds`), and concurrent reviews to `1` (`maxConcurrent`). Actual reviewer turns run through
  `orbit load run --priority side` when `useLoadSlot` is `true` (default), while Routine, cached and preflight-unavailable
  checks skip the load slot.

- **Range mode (post-drain integration review).** `orbit router seat run --range <base>..<head> [--commit <sha>]... [--author <harness>]... [--member <json>]... [--drain <id>] [--initiative <id>] [--out <file>] [--reviewer <harness>] [--no-load-slot] [--json]` reuses the seat's cross-provider reviewer pairing, read-only snapshot, load-slot handoff, and spend/time/concurrency caps to review a combined range restricted to the landed members' merge commits on a provider other than the majority of those members' authors. Unlike per-PR seat records (which stay hidden under `.orbit/router/seat/`), post-drain integration reviews are report-only and visible to the PM, writing `<state>/drain/<id>/integration-review.json` and `.md` with deterministic `IR-<12-hex>` finding identifiers and `member_prs` ([DRAIN.md](DRAIN.md#after-the-end)).

## Persisted assignments: select, revalidate, revise
`resolveStage(plan, stage, ctx)` in `lib/router/assignments.mjs` decides one stage of a stored durable plan
([routing extension v1](DURABLE-PLAN.md#routing-reference-extension-v1-d3)) with S1's `route` and returns the decision
plus, for a new choice, the `revise` input the caller records with `writePlan('revise', ...)`. It adds no store field
and never writes, launches or renews a grant.
| Stored state (`routingState`) | Operation | Behaviour |
|---|---|---|
| `unassigned` (no assignment for this explicit binding) | select | `route` without a binding; the choice becomes the record |
| `needs_revalidation` (step unchanged) | revalidate | `route` with the recorded configuration as `binding`: reused with **no predictor call** while still eligible; `held` when it is not, unless an already-authorized recorded fallback is eligible (`fallback`, not recorded) |
| `needs_revision` (the step's semantic revision moved: requirements, dependencies or goal) | revise | a new decision for this stage only; earlier decision revisions stay in history and other stages keep theirs |
| an operator lock on an assigned stage | revise | an `override` record with `operator_lock: true`, chosen within the lock; when the recorded configuration already meets the lock and is still eligible (a routine `orbit dispatch --provider codex` over a Codex stage), it is reused as `revalidate`, with no predictor call or write. A recorded configuration on another harness, or one the locked harness no longer admits, revises instead of holding with `binding-invalid` |
| `invalidated` (step deleted or plan retired) or `unsupported` | — | `held`: references are withheld, never remapped by title or position |
Inheritance needs an explicit binding: a new task bound to the same initiative reuses the stage, while unrelated
work under another binding selects for itself. A child whose `requirements_ref` differs from the stage's is refused
with `own-assignment-required`. Rename, reorder, progress and whole-array replacement keep step ids and semantic
revisions, so they never trigger a new decision. `orbit plan route` applies these results to a dispatch
([dispatch application](DURABLE-PLAN.md#dispatch-application)).

## Launch adapters

`lib/router/launch.mjs` turns an assignment into a harness launch, for the boundary the
[v2 qualification](research/model-routing-probes.md#recorded-v2-native-result--2026-11-03) selected (R05, R16, R20).

- **Claude:** `claudeLaunch` adds `--model` (and `--effort` when assigned), a per-launch `--settings` hook running
  `lib/router/delegation-guard.mjs` on `Agent|Task|SendMessage|Workflow|Skill` with `onFailure: block`, and
  `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=2`. The guard reads the assignment file the launch writes (`status`, `model`,
  `effort`). It denies a **fork**, which would inherit the parent's tuple, and denies remote isolation, `Workflow` and
  `SendMessage`. It decides each `Skill` call by the skill's files ([Skills in a routed launch](#skills-in-a-routed-launch)).
  Without child routing it rewrites any other child to the assignment's model alias, and it denies
  everything when the assignment is revoked, missing or unreadable. Ordinary sessions never load it.
- **Native children (S14):** a child-routing launch (`childRouting`, or an interactive parent's passthrough) names its
  parent record in the assignment (`children.parent`), and the guard then applies a decision **per child**, never the
  parent's tuple. The role reaches the guard from the authorized caller, not from the child's prompt: the parent records
  a child spec with its `role`, scope and acceptance through `orbit router child request`, which routes it (the ledger
  walk happens there, outside any hook timeout) and records the decision under the spec's `key`. The `Agent` call names
  that key as `description: orbit-child:<key>` with the recorded summary as its prompt, and the guard rewrites the call
  to that decision's model alias and effort. Fable profiles still pin 5.1 while the Agent alias runs 5.2, so native
  Fable calls are refused (`child-model-alias-unqualified`) before launch and their unused allowance is released;
  request a managed child under a new key instead. This does not requalify Fable 5.2 or relax receipt matching.
  A read-only child runs as `orbit:read-only-child`
  (`plugin/agents/read-only-child.md`, Read, Grep and Glob only), whatever type was asked for. A call with no key, a key
  with no recorded decision or one whose request was held is denied `child-decision-missing`; a changed prompt is
  `child-contract-mismatch`; a revoked parent, withdrawn gates or an unreadable parent record also deny. At the spawn
  the guard only revalidates the recorded decision (one build probe, a reused route), well inside the 5-second hook
  timeout. Its `SubagentStart` and `SubagentStop` hooks correlate the harness's agent id with the child and, at stop,
  write the receipt from the child's own transcript (`observedClaude`, `launchReceipt`: `confirmed`, `mismatch` or
  `unknown`); a mismatch holds the parent. The stop's independent checks share one 3.5-second deadline, and a check
  cut short proves nothing. Only a confirmed receipt, a successful run and `provisionally-accepted` independent
  acceptance release the child to a successor: the child's own report never accepts. Every guard hook is
  `onFailure: block`, so a guard that crashes or exceeds its timeout blocks the child (N09). A native child is always
  a Claude model; a child on another harness is managed (S15).
- **Codex:** `codexLaunch` adds `-m`, the assigned effort and the removal contract (`agents.enabled=false`,
  `features.multi_agent=false`, `features.multi_agent_v2=false`, `agents.max_threads=1`). A writable worker runs
  under a dedicated, separately logged-in `CODEX_HOME`, and without one it is refused (`worker-home-required`).
  Effort `ultra`, which delegates automatically, is never assigned.
- **Mirror** uses the native adapter for the pinned Reflection Beam tuple on an unrestricted worker. `observedMirror`
  reads the stored inference model, provider and effort for the launch receipt. [Qualification evidence](research/model-routing-probes.md#mirror-qualification)
- **Receipts:** `observedClaude` (the first API request's model and `output_config.effort`) and `observedCodex` (the
  first turn context and native provider metadata) read what the harness applied. The end line's `receipt` is
  `confirmed` when the observed model and every requested provider and effort match. A known difference gives
  `mismatch`. Missing evidence for a requested field gives `unknown` when the available fields agree.
  An unrequested native effort can still appear in `observed`. The launch records the deciding policy version.
- **Dispatch keys:** `DispatchController` (`lib/router/dispatch-keys.mjs`) launches a logical key at most once.
  A lost launch response holds until a native listing reconciles it, also across a controller restart, and a revoked
  parent mints no child. Writers are fenced by lease, a dependency cycle is refused, and only a provisionally accepted
  artifact (S5) of the expected input and assignment revisions and receipt releases a successor.

Headless dispatch (`ops/dispatch_headless.mjs`) takes an optional `route`, writes the Claude assignment file into the
run folder and applies the adapter. The BATCH and interactive launch sites apply it through the operator's mode
(below, "Launch sites").

## Skills in a routed launch

Headless Claude, Codex and Antigravity runs record passive `skill_loads` in `evidence.json`. Each row names the
skill and counts observed successful calls to `Skill` or reads of a named skill directory’s `SKILL.md`. The reader
recognizes native file reads and simple shell reads with `cat`, `head`, `tail` or `sed -n`. Providers can load
context without emitting a tool event. Claude guard denials still appear under `refused_skills`.

Each launch records `brief_digest`, the SHA-256 of the exact UTF-8 bytes in its final `brief.md`, including
provider-specific additions. Drain attempts retain that digest and the observed loads. Run
`orbit chain briefs-report --json` and inspect `drains[].attempt_details[]` to compare each settled attempt’s
digest, loads and outcome, including retries. Older attempts show `null` for evidence they did not record.

A skill that does not fork adds text to the turn the assignment already covers; any agent that text asks for is an
`Agent` call, which the guard decides as it does every other. So the strict guard lets a `Skill` call through when its
name resolves to a project, user or plugin skill file, or a project or user legacy command (`.claude/commands/<name>.md`),
that can be read, starts no agent and is the file the session started with (`lib/router/skill-resolution.mjs`). It then
stays silent: Claude's own permission rules still apply. It denies every
other skill with a reason the session and the drain report both show, `router: Skill <name>: <code>: <detail>`:

| Code | Denied because |
|---|---|
| `skill-forks` | its frontmatter sets `context` to anything but `inline`, or sets `agent` or `background` |
| `skill-unreadable` | a file that could answer the name cannot be read, is not a regular file, is over 1 MB, holds a lone carriage return (Claude ends a line there), or has frontmatter that is neither valid YAML nor plain `key: value` lines, which Claude repairs and can still fork on |
| `skill-unresolved` | no project, user or plugin skill or command file answers the name, one this cannot list could answer it first, or the session's start left no snapshot |
| `skill-changes-model` | it sets `model` (other than `inherit`) or `effort` |
| `skill-changes-session` | it sets `hooks`, `mcpServers`, `agents` or another key that adds to the session |
| `skill-runs-shell` | it runs a `!` command as it loads, its text would let the call's arguments form one, or it names an argument outside letters, digits, `_` and `-` |
| `skill-changed` | the file, its folder or link, its plugin, or a folder looked in before it changed since the launch, or the files that answer the name are not the ones the session's snapshot recorded, so which version Claude holds is unknown |

A revoked or missing assignment denies every call before any of this, and a passthrough launch's skills are untouched.

**The snapshot at the session's start.** Claude keeps the skills it loaded as it started, so a file gone or swapped since
then says nothing about what it holds: with an operator skill that forks and a clean project skill of the same name,
removing the operator's `skills` folder mid-run leaves only the clean file to look at, and Claude still forks the one it
holds. So a launch adds a `SessionStart` hook (on startup and resume) that runs the guard with `--skill-snapshot`. It
writes `<assignment>.skills.json` beside the assignment: for each folder below, the identity (device and inode) of each
file that answers each name. A `Skill` call is denied `skill-changed` when what answers its name in a recorded folder
is not what the snapshot holds, whether a file, its folder, a `.claude` or `skills` folder or a linked skill's target
moved, and every skill is denied so when the folders a starting folder reads have changed (a new `.git` below the git
root, or a linked worktree gaining its own `skills` folder). The session's starting folders are searched at every call,
wherever the call is made. It writes nothing into the session. Compacting or clearing a session keeps the record, since Claude reads no
skill afresh then. A client started with the hook and no record loads no skill (`skill-unresolved`); one started
before the hook existed has neither, and is judged by the checks above alone until it relaunches. Plugin skills are not
in the record: their folders and install record are checked against the launch time. The record is as trustworthy as
the assignment beside it, and a change in the moment between Claude reading its skills and the hook recording them is
not seen.

**Which file a name loads.** Claude Code does not tell a hook, so the guard does not bet on the order: it lists **every**
file that could answer the name and requires each one to pass. Whichever Claude picks is then safe, but for the change
`skill-changed` cannot see. Those are the managed
folder, `$CLAUDE_CONFIG_DIR/skills` and `.claude/skills` from the session's folder up to the git root (in a linked
worktree with no skills folder, the main checkout's); the same folders' legacy commands, `commands/<name>.md` or
`commands/<name>/SKILL.md`, which a skill of the same name beats; and for
`plugin:skill` the enabled plugin's installed copies and, where its marketplace has a directory source, that source, which
is what Claude loads. Both the session's folder and the call's must resolve the name. As observed, the first of managed,
user and project wins, so a user skill shadows a project one.

These are denied as `skill-unresolved`, because another file could answer in the skill's place or the list would not be
Claude's:

- a legacy command in a subfolder (`<folder>:<name>`), and bundled, synced, managed, nested-folder and MCP skills, and a
  plugin skill's bare name;
- a skill or command file two folders or names share, of which Claude keeps one name;
- `disable-model-invocation`, `paths`, `fallback`, `skillOverrides` and `strictPluginOnlyCustomization`, which hand the
  name on;
- a plugin skill behind a command, workflow, skills-folder plugin or synced plugin of that name, or one whose manifest or
  marketplace entry sets its own paths;
- a client started with `--plugin-dir`, `--plugin-dir-no-mcp`, `--plugin-url`, `--setting-sources`, `--bare`, `--safe-mode` or
  `--restricted`, with `--settings` that names plugins, marketplaces or skill overrides, or with a variable that moves the
  plugin folders, and any settings or plugin record that cannot be read. The flags are read from the client's whole command
  line, so a brief that quotes one denies skills too.

**What a skill can change as it loads**, observed on Claude Code 2.1.311 and 2.1.330 (2026-11-24):

| What | Observed | The guard |
|---|---|---|
| Model and effort | `effort` reaches the following requests; `model` sets the turn's model where Claude allows it | denied |
| Tools | `allowed-tools` pre-approves tools and `disallowed-tools` removes them; neither skips a PreToolUse hook. Under `dontAsk` Claude itself refuses a skill that pre-approves tools | let through: silent, so it grants nothing Claude would not, and Agent, Workflow and SendMessage calls come back to the guard |
| Hooks | frontmatter `hooks` run from then on, and could rewrite the guard's own rewrite | denied |
| Shell commands | a `!` command runs as the skill loads, with no PreToolUse hook; `!$ARGUMENTS` runs one the arguments supply | denied |

A changed Claude build may load from a new place. `tests/router-skill-native.test.mjs` checks the installed one, and an
activation already keeps an unqualified build unrouted.

## Launch sites

Dispatch builds the decision itself in shadow and automatic with the request/route commands above. BACKLOG hands it
through `ORBIT_ROUTER_DECISION`; headless passes it directly to its launch resolver; BATCH's `route-unit` writes the run
folder's `router-decision.json` before `chain/launch-agent.sh` reads it. A dispatch that names its harness (BACKLOG's
Claude, Codex and Beam (Mirror) rows, `orbit dispatch --headless --provider <h>` and so each drain launch) pins it:
like BATCH and bare wrappers it asks with `--harness <h>`, and a decision for another harness refuses the launch
(`site-harness`). BACKLOG's "Let Orbit decide", `orbit dispatch --headless --provider auto` and `orbit drain --provider auto` (`dispatch_headless.mjs launch --router-harness`) launch the
decision's harness when automatic can apply it, falling back to Codex when no decision can be built.
The harness is not known until that launch has routed, so the dispatch prepares for all of them
([BF-MX4KRPE43MX2](../backlog/bf-mx4krpe43mx2.md)). It reserves the worktree as a launch (`orbit:launch=<ms>`), the
one reservation the Claude, Codex and Antigravity SessionStart claims all take; a named provider keeps its own lasting
lock (`orbit:session=<tool>:<ms>`), which only that provider's session claims. Mirror runs no hook, so a launch routed
to Mirror re-keys the reservation to `orbit:session=mirror:<ms>` and releases it if it then fails to start. It
renders the task brief once per harness and passes the others as `--brief-for <harness>=<file>`: the session is sent
the form of the harness that runs (`CLAUDE.md` or `AGENTS.md`, launched inside its worktree or not, Antigravity's and
Mirror's one-turn guidance, its run-inbox delivery), and all forms are kept in the run folder's `briefs.json`.
When a routed interactive wrapper returns, it looks up the native transcript or rollout for that launch.
A fresh Claude session gets the launch UUID as its session ID. A named resume can use its explicit session ID.
For a session whose ID the harness selects,
the Claude Stop hook or the Codex turn notifier tags its session record with the launch UUID. A Codex worker
home uses the Orbit notifier to identify a newly created thread. Resumed sessions contribute only new turn evidence. Missing or
ambiguous session identity leaves the receipt unknown. BATCH observes when its provider process ends.
The headless monitor uses the same native observation for the launch log and the bound durable-plan stage
before it publishes `exit.json`. For Codex app-server it can also use the native thread-start response.
Unattended helpers read the session their command identified. A helper with session persistence disabled can
leave the receipt unknown. A root mismatch appears in the report and preserves the harness's exit status.

Request/route failure runs fixed with `no-decision` and its detail in stderr and the launch log.
Under "Let Orbit decide", headless dispatch also keeps fixed when explicit provider flags cannot travel to the chosen
harness; permission flags are never silently discarded.

`lib/router/launch-site.mjs` applies the mode (S7, "Operator modes" below) at the BATCH and interactive launch sites
([EN-MW012XHL1P1N](../backlog/en-mw012xhl1p1n.md)); docs/PROVIDERS.md's launch-site table names the lines.

| Site | Decision and gate records | Shadow recommendation |
|---|---|---|
| BATCH unit (`chain/launch-agent.sh` with `chain/claude-agent.mjs`, `chain/codex-agent.mjs` or `chain/mirror-agent.mjs`) | `router-decision.json` and `router-gates.json` in the run folder | the main checkout's `launches.jsonl` |
| Interactive `claude` and `codex` (`_agent_launch` in `ops/agents.zsh`) | the files `ORBIT_ROUTER_DECISION` and `ORBIT_ROUTER_GATES` name | the main checkout's `launches.jsonl` |
| Headless dispatch (`ops/dispatch_headless.mjs`) | `--router-decision` and `--router-gates`, or the same two variables | the main checkout's `launches.jsonl` |

**Gate records.** A named gate file that exists is used as it stands, even an empty one (headless dispatch refuses a
named file that is missing), and its rows follow the store's rule: a `pass` needs a readable `expires_at`, and an `excepted` row also needs G2, G3 or G4, a `reference` and `seat: operator`. Otherwise an `automatic` launch reads the operator's store (`orbit router gate`, "Operator modes" below) from the main checkout, with the launch's
harness as its surface. `fixed` and `shadow` never read the store.

- **`fixed` leaves every site unchanged.** The resolver reads the config, appends telemetry when opted in, prints nothing on stdout, and the site's argv and
  environment are byte-identical to an unrouted launch's; a malformed decision file cannot change a fixed launch.
- **`shadow`** launches the fixed configuration unchanged and appends the Router's recommendation, whether it
  disagrees and the decision's cost to the launch log. Disagreement is null when the fixed model is unknown;
  the recommendation makes no claim about how an alternative would have performed.
- **`automatic`** applies the same adapter headless dispatch does, only when the decision selected and G1–G4 have
  passing, unexpired records. A Claude unit's `--model` is replaced by the adapter's model, effort and guard
  settings, with the guard's assignment in the run folder (`assignment-<unit>.json`) and the plan's depth cap lowered
  to at most 2; a Codex unit's model and effort words by the adapter's, with the removal contract and the
  `router.workerHome` CODEX_HOME. For unrestricted Beam, `mirrorLaunch` supplies the Reflection provider, model
  and native effort to BATCH and headless dispatch. Without the gate evidence (`automatic-unavailable`) or without a decision file
  (`no-decision`) it runs fixed; no-decision prints only when the launch carries a task.
- **A launch by exception says so.** With a current exception for any of G2–G4, the site's result carries `excepted`, the
  resolver prints `automatic-by-exception` on stderr and `excepted=G2,G3,G4` on stdout, and it appends a line with `mode`,
  `fixed`, `executed`, admission authority and `excepted` to the shared launch log. Headless also keeps `route.excepted`
  in `run.json`. Log failures are reported without blocking the launch; passing gates produce a line with no exceptions.
- **A refusal launches nothing:** a refused or held decision, a decision for another harness than the site launches,
  a pinned Mirror (`--provider mirror`) whose build changed or cannot be observed (`build-unqualified`), a pinned Mirror
  or agy whose `--version` did not answer within 15 s (`build-timeout`: the first run after an upgrade is slow while
  macOS checks the new binary, so every build probe shares that bound, `VERSION_TIMEOUT_MS`; a Codex or Claude timeout
  runs fixed and says so), a pinned Gemini profile whose agy is not the activated build, a Mirror assignment outside the pinned adapter contract, a writable Codex worker without
  `router.workerHome`, or Codex effort `ultra`. BATCH stops
  the unit; the interactive wrapper starts nothing (any other resolver failure there runs the fixed command).
- **An unverifiable agy or Mirror runs fixed under "Let Orbit decide".** There the site's fixed configuration is on
  another harness (Codex), so a Gemini or Mirror (`beam-low`) route whose build drifted from the activated one, cannot
  be observed, did not answer `--version`, or is not the release the adapter was checked on (`build-unqualified`,
  `build-timeout`, `antigravity-build-unqualified`, `mirror-build-unqualified`) runs that configuration, with the
  reason ending "Running fixed", and reserves no Gemini or Reflection spend
  ([BF-MX4M8CAQI650](../backlog/bf-mx4m8caqi650.md)). Any other adapter refusal, such as a Mirror assignment outside
  the adapter's contract (`mirror-provider-unqualified`), still refuses. Selection already passes over Gemini on an activated agy that is not the checked release, so this check
  is the last guard, for a decision made before it; a refusal with nothing else eligible names that build
  (`antigravity-build-unqualified`). A pinned `--provider antigravity --profile <id>` or `--provider mirror` has no
  other configuration and still refuses. The automatic upgrade probe (`autoProbeUpdates`, `lib/router/check-upgrades.mjs`) does
  not cover agy: the adapter runs one checked release, so a newer build has no qualification to earn until the
  adapter itself moves.
- **A malformed decision names `decision-unreadable` on stderr.** Fixed never reads it; shadow reports it and
  launches the fixed configuration. In automatic, BATCH and headless stop, while the interactive wrapper reports
  the error and runs fixed. BATCH distinguishes a resolver failure (exit 2) from a routing refusal (exit 3) in its
  diagnostic; both stop the unit.
- **What is not routed:** a dry run, a design-map study arm (its frozen configuration is the experiment), an
  interactive launch where the operator chose `-m` or `--model`, and, under a `router.policy`, every interactive launch:
  a policy routes unattended launches only, so an interactive one keeps the operator's configuration by design and logs
  `manual-unrouted`.
- **An interactive task session may still delegate.** Under a policy in `automatic`, with a current activation, an
  interactive launch carrying a task (any backlog type's id) registers as a Router parent. The launch site prints only
  `env=ORBIT_ROUTER_PARENT=…` and logs `router-parent`. `_agent_launch` attaches its shell as the owner
  (`children.mjs attach-parent`) and revokes the parent when the session ends (`revoke-parent`), Ctrl-C included. The
  session's own model is untouched, and its children must be read-only
  ([2026-11-16 amendment](superpowers/specs/2026-11-02-model-routing-design.md#2026-11-16-interactive-task-sessions-may-delegate)).
  A registration that fails logs `router-parent-unavailable` and the session starts without children.
- **A background session is a Router parent too.** `claude --bg` returns as the session starts, and Claude Code's
  daemon can host the session in a process it started earlier (`claude bg-spare`), with the launch's flags (the job's
  `respawnFlags`) and none of its environment; it can stop that process when the job idles and resume the job in a new
  one. So nothing about a background parent rests on a process or an environment variable. `_agent_launch` says the
  launch is background (`--background`) and hides any inherited `ORBIT_ROUTER_PARENT` or `ORBIT_ROUTER_ASSIGNMENT`
  from it; the launch site registers the parent (`background: true`, no owner pid), logs `router-parent`, and prints
  the passthrough guard's `--settings` and the parent's file, and no environment.
  - **The job owns it.** Once `claude --bg` has returned, the wrapper binds the parent to the one job under
    `~/.claude/jobs/` whose saved flags name this launch's assignment (`children.mjs bind-job`): its short id and
    session id. The parent is alive while that job folder still names that session, which holds across an idle or
    finished job and the daemon's respawns, since each keeps the folder. A fork, or the copy `claude --bg --resume`
    starts of a running session, runs the same hooks under another session id: the guard refuses its `orbit-child:`
    calls and offers it no section, and `orbit router child` finds no grant for it.
  - **What revokes it.** `claude rm` deletes the job folder: that ends the session for good, and the next child
    request, background launch or session lookup in the project revokes the parent (`sweepParents`). A launch whose
    `claude --bg` fails, or whose job cannot be found within 3 s (`background-parent-unbound` on stderr), is revoked
    at once and the session runs without children. The activation's expiry bounds every parent whatever happens, and
    the grant's two-child allowance bounds what it can spend. No SessionEnd hook revokes it: that fires when one
    process ends, not the session.
  - **How it finds its files.** The assignment is kept beside the parent record in the main checkout's private
    router folder (`.orbit/router/parents/<launch>.assignment.json`), which neither a reboot nor the temp folder's
    clean-up removes, and the guard's hooks name it in their own arguments. The hooks name the first `node` on `PATH`
    that is the running one (`/opt/homebrew/bin/node` on Homebrew), which an upgrade keeps, before the running binary's
    own versioned path. The guard's own SessionStart hook, on every source, offers the session the delegation section
    (the plugin's SessionStart hook runs beside it and keeps the environment path for an interactive parent).
    `orbit router child request` and `run`, and `orbit router request --boundary child`, take
    `ORBIT_ROUTER_PARENT` when it is set and otherwise the background parent bound to `CLAUDE_CODE_SESSION_ID`,
    Claude Code's own variable. The lookup grants nothing by itself: the job, the activation and the allowance still
    decide each child.
  - **What stays unavailable.** A background launch with the operator's own `--settings` (Claude keeps the last one,
    so the guard's hooks could not reach the session) registers no parent and logs `background-parent-unavailable`.
    A routed (strict) background launch, which a project without a policy can still make, keeps its assignment and
    caps in the environment, so in a daemon-hosted process it refuses every delegation and skill call: safe and
    unusable, and left as it is ([BF-MWYU6EFOKCKR](../backlog/bf-mwyu6efokckr.md) covers the caps).
- **Its native children go through a passthrough guard.** For a Claude parent, the launch site also prints
  `claudeLaunch`'s passthrough adapter: the delegation guard's PreToolUse, SubagentStart and SubagentStop hooks in
  `--settings`, with no `--model`, `--effort` or subagent caps, and an assignment `{ status: 'active', passthrough: true,
  children: { parent } }`. In passthrough the guard routes only an Agent call described `orbit-child:<key>` (as the
  read-only agent) and leaves every other Agent, Task, Skill and SendMessage call alone. The operator's ordinary
  subagents keep their routing, and an unrelated subagent's start and stop are ignored. Each passthrough hook names
  the assignment file in its own arguments (`--assignment <file>`), which the guard reads before
  `ORBIT_ROUTER_ASSIGNMENT`, so it does not depend on the session's process inheriting the launch's environment. A
  passthrough hook whose assignment file is gone refuses `orbit-child:` calls and leaves every other call alone. A routed launch's hooks carry
  no such argument: its assignment stays in the environment with its caps. The wrapper separately
  applies `chain.launch` child caps (see [CONFIG.md](CONFIG.md)); a routed worker keeps its adapter's contract.
  Claude keeps only the last
  `--settings`, so when the operator passes their own, the wrapper says so (`--operator-settings`), no hooks are added,
  and the session is a parent for managed children only (`native-children-unavailable`). The SessionStart hook offers
  the native route only under a passthrough assignment, and adds nothing to a routed unattended session, whose brief
  already has the section.

`orbit plan route --out` writes the decision file from a durable plan's recorded stage assignment
([dispatch application](DURABLE-PLAN.md#dispatch-application)); headless dispatch reads it with `--router-decision`.

### Launch telemetry and report

A project with a `router` key logs every launch in every mode to the **main checkout's**
`.orbit/router/launches.jsonl`, shared by its worktrees. Removing the key opts out; Orbit itself selects
`"router": { "mode": "automatic", "policy": "orbit-best-guess-v1" }` (routing under v2). Interactive launches with an explicit model log `kept-default` and `operator-model`;
under a policy, other interactive launches log `kept-default` and `manual-unrouted`, and the report counts kept-default
launches by reason (`kept_default_by_reason`, unexplained when none was given). Commands such as `claude --version` and dry runs write nothing. A BATCH record names its run and the unit's first
scoped task, or null for a pool unit. A study's frozen model is logged as an explicit model choice.

Each launch line in `launches.jsonl` records the decision's admission label (`admission`) and qualification id, authority and reference (`qualification`).
These fields come only from the decision; each is null when absent, never inferred from gates or the incumbent.
An `operator-exception` qualification records launch authority, not passing empirical evidence.

`lib/router/launch-log.mjs` writes one versioned raw line: launch id and time, site, task and run ids, effective mode,
its source (`main` or `worktree:<branch>`) and main's mode, fixed/chosen/executed configurations, outcome and reason
codes, admission authority (`evidence` or `operator-exception`) and excepted gates, receipt state, any shadow
recommendation, policy version (`policy.version`), the Orbit that wrote the row (`orbit: { version, sha }`, the version tag
on the checkout's commit and the commit, each null when unknown) and the routing evidence below. Configurations include provider and native effort when recorded.
No prompts, diffs, briefs, file contents or reason detail text. A receipt
stays `unknown` until an observer exists; it never infers `confirmed` from a successful start. The folder is private (`0700`), self-ignoring,
and files are `0600`. An append failure prints one stderr diagnostic and never stops a launch. A torn last line
is kept, with the next record on its own line.

These fields are what a later route is judged on ([the plan's §7](plans/target-architecture.md#7-intra-agent-communication-the-steer)).
Routes change only at phase boundaries, because a model switch cold-starts the prompt cache, so the record says which
phase and boundary a launch was and what its cache did. Nothing routes on them yet. Each is null when unknown, never zero, and so on a line
from before they existed.

| Field | Value | Known |
|---|---|---|
| `boundary` | the decision's dispatch boundary, else the site's: `manual`, `headless` or `batch-plan` | at launch |
| `phase` | `implement` for a task's launch or a BATCH unit; null for an operator's session with no task | at launch |
| `auth_mode` | how the harness signs in, read from its environment and, for Codex, `auth.json`; never the credential: `login`, `api-key`, `bedrock`, `vertex`, `foundry` or `gateway`. Null when a Codex home does not say | at launch |
| `capability`, `tier` | the task's `spec.capabilities.required` and `tier_hint` ([the typed spec block](TEMPLATES.md#the-typed-spec-block)), read from its file in the launch's worktree; null with no tag or no readable file | at launch |
| `cache_read_input_tokens`, `cache_creation_input_tokens` | the session's cumulative counters. Codex reports no cache creation, so that one stays null | when the run ends |
| `confidence` | the 0–100 value of the worker's `final.json` ([the state record](DRAIN.md#the-state-record)); its reason stays there. Null when the file is missing or invalid, and on a BATCH unit, which writes none | when the run ends |

The final cache counters, confidence and observed receipt belong to the end line, `{ v, kind: 'end', launch, at, ... }`.
Headless dispatch appends it before `exit.json`. BATCH joins the provider's final observation through `launch-<session>.json`
in the run folder, even when usage is missing. A routed interactive launch appends its end line on return and leaves
cache counters and confidence null. `readLaunches` folds the end line into its original launch across log rotations.
The report counts one receipt per launch and lists a known difference as `receipt-mismatch`.

Past **64 MiB**, the next append renames the file `launches.YYYY-MM-DD.jsonl` (`-2`, `-3`, etc. for more rotations
that day), then opens a fresh log. Nothing is age-pruned. The reader takes every rotated part in date and numeric
order, then the active file. An unreadable line is counted and named by file and line; only that line is skipped.

`orbit router report [--since <days>] [--fresh] [--json]` reads the log and cached routing-ledger rows. It reports
counts by site, harness/model, outcome and receipt, shares, shadow agreement, newest-first problems, and first-pass,
rework and cost per task joined by task id. Context suffixes are folded when matching models, and off-roster models
remain visible. Repeated launches do not multiply a task's outcome or cost. Missing measurements are null, never
zero; a measured zero remains zero. Rates in JSON include their sample sizes. No log means `no data` (JSON
`launches: null`), exit 0. Invalid arguments exit 2. A failed ledger read names why and leaves its columns unknown.

`lib/router/report.mjs` caches seven-day and all-time rollups in `.orbit/router/report.json`; log size/mtime changes
and window expiry invalidate them. `lib/router/report-cache.mjs` caches derived ledger rows in `ledger-rows.json`,
keyed on main's HEAD, with the rows' `source` (`cli` or `launches`, [the launch ledger](#the-route-input)) and the run
folders it `skipped`. Ordinary reports read those rows, state their age in `coverage.ledger.as_of`, and request at
most one background refresh per hour under `orbit load run --priority side`. A changed HEAD marks old rows stale
without overriding that throttle. `--fresh` walks now and waits. A failed refresh reports unknown data and its reason.
Only caches are written by the report. The pane and EINSTEIN read `report.json` directly, including the all-time
rollup under `_cache.data.grains.all`; they never run a ledger walk on redraw or start a refresh.

## Reservations and episodes

`lib/router/reservations.mjs` and `lib/router/episodes.mjs` implement R07 and R11, and keep subscription capacity apart
from money: a grant names its `unit`.

- **An explicit hard grant reserves before launch.** `Allowance.reserve(id, amount, { expectedRevision })` holds
  (`hard-limit`) when the next attempt cannot fit, and siblings reading the same revision race safely: the second
  gets `conflict`, rereads and holds. No estimate and no approved bound is `telemetry-missing`, a hold, never zero.
- **An advisory target only warns.** Crossing `advisory_target` returns `advisory-target` with the reservation, and
  `withReservation` keeps the qualified choice: nothing downshifts to fit. A hold also keeps the choice and marks
  the decision `held`.
- **Settlement is once.** `settle(id, spent)` releases the unused room a single time and keeps what was spent; delayed
  usage (`null`) keeps the reservation held. `extend(limit, { authorized_by })` adds a grant version, never invented,
  without rewriting earlier spending.
- **Episodes keep every outcome.** `denominators` counts delivered, failed, abstained, abandoned and missing outcomes,
  with coverage beside the rate. `observeDefect` moves a delivered episode to `defect-observed`, links the repair,
  keeps attribution uncertainty and appends history.

## Supervisor, fallback and failure packets

`lib/router/fallback.mjs` and `lib/router/supervisor.mjs` implement R06 and R21 (D6). Nothing here needs a model.

- **The predictor proposes; the guard decides.** `boundedPredict(predictor, eligible, { timeoutMs, fallback })` takes
  the predictor's choice only when it names an eligible configuration. Anything else it returns (a host, a
  permission, a budget) is ignored and logged. On a timeout, an error, malformed output or a proposal outside the set,
  it uses a **fallback record** that `validFallback` accepts: authorized, unexpired, covering the role and the consequence
  the work requires, and with an unexpired qualification still on record. Otherwise it holds with reasons. The overhead is recorded.
  [`orbit router grant fallback`](#operator-grants) stores this shape, and `orbit router request` carries it as
  `ctx.fallbacks`; the hand-written `fallbacks` of `orbit plan route` stay a dispatch's own per-step field and are not stored.
- **The launch guard revalidates.** `launchGuard` launches only a decision recorded durably before launch
  (`tuple_hash`), whose qualification is still in force. It refuses a tampered tuple, a receipt claimed before
  launch, and a fallback revoked between choice and launch.
- **The supervisor is its own process.** `node lib/router/supervisor.mjs --controller-pid … --events … --expect …
  --deadline-ms … --evidence … --holds …` writes a durable hold when the controller exits without `completed`, when
  the expected interception event (the guard loading) does not arrive by the deadline, or when the evidence store is
  unreadable. The hold names the scope and the known or unknown applied tuple.
- **The operator packet is local.** `failurePacket` renders identity, scope, the applied tuple or `unknown`, the
  failure and evidence, alternatives and exclusions, a recommended next action and the smallest missing input. A
  recommendation is never a launch grant.

## Operator modes

`lib/router/modes.mjs` implements R13 and R18 over the `router.mode` key in `.orbit/config.json` (docs/CONFIG.md);
unset is `fixed`. The main checkout's mode is the **ceiling**. A worktree's config may lower it
(automatic → shadow → fixed); absent local config uses main. A higher local mode is ignored with
`mode-raise-refused`, naming both values on stderr and in the launch log, and the launch uses main's mode.
Raising the ceiling takes a merged config pull request. To trial a rollback on a branch, set a lower mode there.
Evidence stores stay in the main checkout.

| Mode | What runs | What is recorded |
|---|---|---|
| `fixed` | The authorized configuration; the Router is not asked | Nothing new |
| `shadow` | The same fixed configuration | The Router's recommendation, whether it disagrees, the decision's cost, and `alternative_outcome: unknown`: a shadow never claims the alternative would have succeeded |
| `automatic` | The Router's choice, only when G1 has a passing, unexpired record and G2–G4 each have one or a current exception (`gateGaps`) | Otherwise `automatic-unavailable` and the fixed configuration runs, as it does with no decision file (`no-decision`); a refused decision launches nothing (`automatic-refused`). A launch resting on an exception says `automatic-by-exception` and names the gates (`excepted`) |

`changeMode(state, mode, { by, at })` changes the mode for new decisions only; running BATCH snapshots stay exactly as
they were, and the change is recorded with who made it. `inspect(decision, { receipt, policy_version })` explains a
decision: requested and actual values (or `not launched`), the admission label, the qualification's id, authority and
reference, lock, whether the predictor was called, policy version,
every exclusion with its reasons, the undeclared characterization fields, and the decision's reasons.

### Gate records

A gate record is the operator's statement about a gate's evidence ([Gates and activation](plans/model-routing.md#gates-and-activation)
names the evidence and its owners). `lib/router/gates.mjs` keeps them, one JSON line each, in
`.orbit/router/gates.jsonl` in the main checkout: private (the folder `0700`, the file `0600`), kept out of Git by the
folder's own `.gitignore`, and shared by every worktree of that checkout.

```bash
orbit router gate record <G1..G7> pass|fail|inconclusive --evidence <ref> --expires <date> [--surface <s>]
orbit router gate except <G2|G3|G4> --reference <ref> --expires <date> --surface <s>
orbit router gate show [--surface <s>] [--json]
```

- **Only the operator records.** `record` and `except` refuse inside an agent session, as `orbit review` does (`agentSession` reads
  the Claude, Codex, Mirror and Orbit dispatch environment). An agent hands the operator the evidence and the command. `show` is
  read-only and answers anywhere.
- **`excepted` means the evidence was skipped.** `except` is the operator standing in for G2, G3 or G4 with no evidence
  ([the 2026-11-05 amendment](superpowers/specs/2026-11-02-model-routing-design.md#amendments), item 2). It appends a line
  to the same file, with verdict `excepted` and `--reference` in place of `--evidence`. A current exception covers its gate
  for automatic, and is always shown and logged as `excepted`, never as `pass`. G1 cannot be excepted, because it is the proof that the
  controls work. The practical activation supplies a separate, scoped G5 exception for [bounded recovery](#bounded-recovery). An exception always names its surface,
  unlike a record, so each surface takes one of its own.
- **To withdraw an exception,** do what withdraws a record: `orbit router gate record G2 fail --evidence <why> --expires
  <date>`, or `inconclusive`. Recording `pass` replaces it too, and setting `router.mode` to `fixed` stops every launch
  reading it. Expired or withdrawn, the launch runs fixed with `automatic-unavailable` naming the gate.
- **History is never rewritten.** Each `record` or `except` appends a line, and a gate's latest record is the one that counts.
- **To withdraw a record,** record `fail` or `inconclusive` for that gate, with the reason as `--evidence`. It replaces
  the pass from the next launch on, and its own expiry never revives the pass. A running BATCH snapshot is not rewritten.
- **Expiry.** `--expires` takes a future `YYYY-MM-DD` (00:00 UTC on that date) or a zoned ISO time. A record past its
  expiry stops counting: `gateGaps` names the gate and the launch runs fixed until the gate is recorded again.
- **Surface.** Launch sites use the harness name (`claude`, `codex`) as the surface. A record with `--surface` covers only
  that surface, and an unscoped record covers every surface. At a launch, a gate's latest is its last record naming that
  surface or none, so qualifying `codex` leaves a `claude` record standing, and a later unscoped record replaces both.
- **`show`** prints each gate's latest record and whether `gateGaps` counts it as current, for G1–G7 on one rule, then
  whether automatic is available: only G1–G4 decide that. `automatic available: G1-G4 current` is a pass for all four;
  `automatic available by exception: G2, G3 excepted; G1, G4 current` names what rests on your word (`automatic_excepted`
  under `--json`). `--surface` answers as a launch on that surface would. Without it, once a record names a surface, a gate's
  row may come from any surface, so `show` answers automatic per surface named, then for any other surface
  (`automatic_by_surface` under `--json`).
- **A line that cannot be read** could have said anything about any gate, so it hides every record before it until they are
  recorded again; `show` and the launch name its line. The line itself stays. A store that cannot be read at all stops
  an `automatic` resolver (exit 2): BATCH stops the unit, an interactive launch runs its fixed command and headless dispatch fails.

### Operator grants

[The baseline's 2026-11-05 amendment](superpowers/specs/2026-11-02-model-routing-design.md#amendments) makes the operator the
writer of every record eligibility decides from. Orbit ships none and grants none itself.

```bash
orbit router grant <kind> <flags>
orbit router grant show [--json]
orbit router grant withdraw <kind> <id> --reference <why>
```

| Kind | Store under `.orbit/router/` | Flags (all required unless marked) | Read by |
|---|---|---|---|
| `qualification` | `qualifications.json` | `--harness`, `--model`, `--effort` (optional), `--role`..., `--consequence low\|high`, `--tool`..., `--permission`..., `--authority evidence\|operator-exception`, `--reference`, `--expires`; optional `--policy-version` and the pins `--pin-build`, `--pin-alias-target`, `--pin-effort-semantics`, `--pin-permission`... | `eligibility`, `driftCheck` |
| `incumbent` | `incumbents.json` | `--harness`, `--model`, `--reference` | `admission` |
| `exception` | `exceptions.json` | `--harness`, `--model`, `--role`..., `--reference` (`authorized_by` is `operator`) | `admission` |
| `bound` | `approved-bounds.json`, a list of harness names | `--harness`, `--reference` (kept in the history; the store stays the list eligibility reads) | `eligibility` |
| `fallback` | `fallbacks.json`, `{ id, harness, model, effort, roles, consequence, valid_until, authority }` | `--harness`, `--model`, `--effort` (optional), `--role`..., `--consequence`, `--reference` (stored as `authority: operator:<reference>`), `--expires` | `validFallback` |
| `boundary` | `boundary-qualifications.json`, `{ id, harness, mechanism, build, status, reference }` | `--harness`, `--mechanism native\|managed`, `--build`, `--reference`: `docs/research/model-routing-probes.md#recorded-v2-native-result--2026-11-03` or `...#recorded-v21-result--2026-11-03` | `boundaryCheck` |

- **Only the operator records.** Each kind and `withdraw` refuse inside an agent session, as `orbit router gate record` does. An
  agent hands the operator the evidence and the command. `show` is read-only and answers anywhere.
- **Authority.** `evidence` says a trial stands behind the qualification; `operator-exception` says it does not. There is no
  third value: `gate` and `incumbent` are admission labels, and neither can be granted as an authority. The authority and
  reference stay with the decision, `inspect`, `orbit plan route`'s decision file and the stored assignment (`admission`,
  `qualification_authority`, `qualification_reference`), so a model the operator granted shows apart from one a trial proved.
- **`operator-exception` scope.** It may name `high` consequence only for an incumbent, so grant the incumbent first; any other
  configuration is granted at `low`. Refused at the grant, and enforced again at eligibility.
- **Scope.** A qualification alone does not make a configuration eligible: admission must hold too, through an incumbent
  record, a gate pass or an exception. Eligibility holds only inside the record's roles, consequence, tools and permissions.
- **Expiry.** Qualifications and fallbacks expire: `--expires` takes a future `YYYY-MM-DD` (00:00 UTC on that date) or a zoned
  ISO time. A record past its expiry stays well formed and stops counting (`qualification-expired`, `fallback-expired`).
  Incumbents, exceptions, bounds and boundaries stand until withdrawn, and a boundary's pinned build drops it when the build
  changes.
- **Validation.** Every record is checked field by field on write and on read, unknown fields included. A refused grant writes
  nothing, not even the folder. A store holding a malformed record is reported `unknown` by `orbit router request` and
  `show`, never read as empty, and a grant or withdrawal on that store refuses and leaves the file for you to look at.
  A write also checks the harness, model and effort against the roster; a read does not, so a retired model's record
  stays readable and eligibility excludes it as `not-in-roster`.
- **Only one of each.** A second incumbent or exception for a harness and model, bound for a harness, or boundary for a harness,
  mechanism and build is refused: withdraw the first. Several qualifications for a configuration may stand side by side.
- **Withdraw and history.** `withdraw` takes the id `show` prints (a bound's id is its harness) and removes the record from its
  store, leaving `[]` when it was the last, which reads as `none-recorded`. Every grant and withdrawal first appends one line
  to `.orbit/router/grants.jsonl`: `{ action, kind, id, record, reference, at, seat }`. It is never rewritten, and an id is
  never reused. To extend a qualification, grant a new one and withdraw the old.
- **Files.** Stores and history are `0600` in the `0700` folder `orbit router gate` uses, kept out of Git by its own
  `.gitignore` and shared by every worktree of the main checkout.

## Bounded recovery

**Practical activation grants one stronger successor after a verified implementation failure.** The operator's
G5 exception covers two worker attempts in total for the same artifact. `lib/router/attempts.mjs` checks that
the predecessor has stopped, CI is settled and a configured successor is eligible within the original grant.
Missing or withdrawn authority holds the retry.

A headless recovery runs as its first attempt was dispatched. A pinned harness recovers within itself. Under "Let
Orbit decide" the monitor asks the Router again from the harness and flags the dispatch was given (`run.json`'s
`requested` and `requested_flags`), not from the harness the first attempt was routed to, so the successor may run on
another harness (a Gemini attempt escalating to `opus-high` starts Claude) and is sent that harness's brief. Before it
starts, the monitor hands the worktree on: the ended attempt's own lock (its ended process's session lock, its own
pid-less conversation lock, or an unclaimed reservation) becomes a launch reservation the successor claims. A lock
that is anyone else's stops the recovery with `recovery stopped` in the run's `stderr.log`, and starts nothing.

**Remote-CI settlement (`reconcilePendingAttempt`).** When attempt 1 exits `0` after queueing `gh pr merge --auto`
while GitHub Actions checks are still running, `verifyCompletion` persists `state: 'stopped', pending_ci: true,
failure: null`. Before evaluating recovery on a follow-up launch, `reconcilePendingAttempt` (`lib/router/attempts.mjs`,
backed by `inspectPullRequestCi` in `lib/router/completion.mjs`) fast-paths with zero subprocesses unless the latest
attempt is stopped with `pending_ci: true`, and otherwise reconciles it under lock against `gh pr view` and local
`git rev-parse HEAD` bound to `OPEN` state, the recorded PR URL, `headRefOid === HEAD`, and `newestRuns`
(`lib/status.mjs`) so superseded red runs are ignored. Once every check in `newestRuns` is `COMPLETED`, it settles
`pending_ci: false` and records `failure: { verified: true, class: 'local-code-error', source: 'remote-ci', head }`
plus failed-check `diagnostics` only when `ci-ok` concluded `FAILURE` alongside at least one non-verdict check job
concluding `FAILURE` with zero infrastructure conclusions. Pending checks, `gh`/`git` failures, PR URL mismatches, and
stale head SHAs fail closed (`pending_ci` remains `true`); infrastructure failures (`TIMED_OUT`, `STARTUP_FAILURE`,
`ACTION_REQUIRED`, or `CANCELLED` without a failing test job) settle `pending_ci: false` with `failure: null` and
infrastructure diagnostics so recovery holds for the infrastructure path instead of spending attempt 2; and `CLOSED` or
`MERGED` pull requests record `terminal_pr` and clear `failure` (even after an earlier local failure) so closed work
never launches a repair worker. When a follow-up launch authorizes recovery without an existing recovery header in its
brief, `ops/dispatch_headless.mjs` appends the bounded recovery header and serialized `decision.recovery.diagnostics`
before writing `brief.md`.

**Drain pinned-profile continuation (`authority: 'drain-pinned-profile'`).** Decision 2A escalates unpinned verified
failures across vendors through `RECOVERY[from]`, and `T-MWA9SW8PYMAF` keeps standalone `orbit dispatch --headless
--profile <id>` launches single-attempt so an explicit profile choice never silently switches vendors or auto-spawns a
successor in `completeWorker`. As a narrow amendment for Option 3C drain retries (`ops/drain.mjs`), when `orbit drain`
itself launches with `--profile <id>` (`ORBIT_ADMISSION_BY === 'drain'`, guarded against spoofing by
`plugin/lib/rule-guard.mjs`), `drainPinnedRecoveryDecision` authorizes attempt 2 on that same pinned profile and logs
`authority: 'drain-pinned-profile'` (`drainPinned: true` in `beginAttempt`). It preserves the 2-attempt ceiling, `G5`
gate, branch/acceptance/grant/PR-identity checks, and same-profile pinning (never escalating cross-vendor), while
unpinned drains keep cross-vendor `RECOVERY[from]` escalation and standalone `--profile` dispatches remain
single-attempt.

**The bugbash exception (`authority: 'bugbash-exception'`).** The one scoped departure from the two-attempt allowance,
the operator's decision of 2026-12-05 for bugbash drains only ([BUGBASH.md](BUGBASH.md#bash)). Recovery routing
otherwise stays manual and cascades stay off (amendment 2026-11-05, items 1 and 4) for every other drain and dispatch.
`bugbashContext` (`lib/router/attempts.mjs`) opens the ladder only when all of these hold, re-read at every rung:

- the task is a member of an open EN whose `bugbash:` block gives a usable policy, and its criteria name its pending
  reproducer;
- the launch is that initiative's own drain (`ORBIT_DRAIN_ID`);
- a current bugbash exception for that initiative is recorded (`orbit router grant bugbash`, a G5-shaped record with
  surface `bugbash`, scope `bugbash-ladder`, `maxAttempts` 2–8 and at most the ladder's length, `ladder`,
  `authorized_by`, `reference` and `expires_at`, at most 30 days out), its ladder is the policy's, and neither its
  expiry nor the policy's `exceptionExpires` has passed. `modes.isException` accepts it for G5, so `gateGaps` checks its
  shape and expiry; it is always `excepted`, never `pass`, and `grant show` says so.

The predecessor's harness still needs its own G5 from the activation, and every stop above still holds. Then the cap
is the lower of the two `maxAttempts`, and attempt *n* runs on the next eligible rung of the policy's ladder above the
last one run, in place of the single `RECOVERY[from]` edge; a rung the Router does not find eligible is skipped
without spending an attempt. `beginAttempt` re-verifies the exception, the rung and its profile before recording the
launch, and records `rung`, `profile` and `bugbash` on each attempt, so per-rung outcomes are kept. Under an in-force
ladder `completeWorker` records the rung's outcome and starts nothing: the drain schedules the next rung. An explicit
`--profile` pin keeps precedence: `drainPinnedRecoveryDecision` allows the ladder's attempts on the pinned profile and
never climbs. A challenged or edited reproducer (`reproducer-challenged`, `reproducer-altered`), an exhausted budget
(`budget-exhausted`) or an unpriced rung (`cost-unknown-budget-hold`) holds the next rung for the operator. The ladder is
an authorized, unproven experiment: `excepted` records permission, not effectiveness.

`lib/router/recovery.mjs` implements the general R09 and R10 contract. Qualifying a broader cascade through E5
still requires G1–G4 and the design baseline's
[five applicability conditions](superpowers/specs/2026-11-02-model-routing-design.md#evaluation-acceptance-and-recovery):

1. Independent verification is adequate.
2. An allowed recovery has measured conditional rescue.
3. Post-attempt information improves the decision over initial features.
4. Full-path resources and latency are acceptable.
5. Failed attempts and their side effects are contained.

- **Alternatives, not a ladder.** `recoveryOptions(failure)` permits the actions the failure class allows: repair for a
  local code error, replan for a wrong approach, restore inputs for absent information or infrastructure, a
  configuration change only with qualified rescue evidence for that class, and always stop. An action that already
  failed on the same inputs is excluded, and at the cap only `stop` remains.
- **The controller chooses.** `decideRecovery` runs only a permitted controller choice. A worker's help request is
  recorded, but it cannot choose, expand the grant, or repeat an action without new information. Attempts and spending
  carry forward, and `stop` is `unresolved`, never accepted.
- **Handoff keeps identity.** `handoff` passes base, artifact, diagnostics and spending, and gives the successor a fresh
  writer lease from S3's controller, which fences the predecessor's. A moved base, someone else's edits, missing required
  context, or no current lease refuses the transfer with evidence; nothing is overwritten and no lease is minted.

## Tests

`tests/router-launch-record.test.mjs` runs headless and BATCH launches as child processes with stand-in harnesses, and reads the routing evidence back from the log.
`tests/router-dispatch-decision.test.mjs` runs the same routed headless Claude launch with and without a practical-policy
activation. It checks that only the activated run records the monitor as the Router parent's owner and appends the
“Delegating read-only sub-work” section to the brief the harness receives.
`tests/router-request.test.mjs` runs `orbit router request` as a child process over a scratch backlog and temporary
HOME, and on through `orbit plan route` into a shadow launch.
`tests/router-eligibility.test.mjs` (T01, T02, T05–T08, T23, T24) and `tests/router-locks.test.mjs` (T03, T04) run
the contract over hand-built tasks, roster rows, qualification records and ledger rows.
`tests/router-recovery.test.mjs` (T17–T20) runs S9.
`tests/router-modes.test.mjs` (T25, T26, T35, T36) runs S7.
`tests/router-gates.test.mjs` runs `orbit router gate` as a child process and each launch site against its store.
`tests/router-grants.test.mjs` (T05, T24, T45, T48) runs `orbit router grant` as a child process, then `orbit router request` and `orbit plan route` over what it wrote.
`tests/router-gate-exceptions.test.mjs` (T36, T47) runs `orbit router gate except` as a child process and each launch site against its store, with one named test per case.
`tests/router-fallback.test.mjs` (T11, T12, T45, T46) and `tests/router-supervisor.test.mjs` (T41, T42; real processes) run S6.
`tests/router-reservations.test.mjs` (T13, T14, T43, T44) and `tests/router-episodes.test.mjs` (T21, T22) run S4.
`tests/router-delegation-guard.test.mjs`, `tests/router-launch-claude.test.mjs` and `tests/router-launch-codex.test.mjs` (T09, T10, T31,
T32, T37, T38) run S3, the guard as a subprocess hook, and the shipped Claude launch against the installed client where present.
`tests/router-skill-guard.test.mjs` runs the guard over scratch skill, plugin and settings folders, and
`tests/router-skill-native.test.mjs` runs the installed client, against a loopback server, on the skills it allows and refuses.
`tests/router-data-boundary.test.mjs` (T27, T28) and `tests/router-drift.test.mjs` (T29, T30) run S8 through `route`.
`tests/router-acceptance.test.mjs` (T15, T16, T33, T34) runs S5 over hand-built contracts and evidence.
`tests/severity-tiers.test.mjs` runs `orbit router severity` as a child process over scratch git repositories, one named test per signal and unreadable input.
`tests/router-assignments.test.mjs` (T39, T40) runs S2 against the shipped durable-plan store.

For a declared-small, low-consequence headless task with local write paths, declared offline capabilities and independent local Node test checks (the small-fix contract, `offlineSmallTask`), the chooser was built to select a Codex workspace-write launch, enforced with network access disabled even when the project normally bypasses approvals. That launch is off (`HOST_LANDS_BOUNDED_WORKERS` in `ops/router.mjs`) until the host lands a bounded worker's work: Codex keeps a linked worktree's git directory read-only under workspace-write, so a worker that commits its own work fails (BF-MX9SL95AZ4AG, [research/bounded-codex-worker.md](research/bounded-codex-worker.md)). Until then such a task keeps the permission and flags it was launched with. A complete low-risk task without the small-fix contract runs in the ordinary tier. Missing risk information retains the existing capable default.

### Requalifying a client update

A changed or unreadable Claude or Codex build sends the automatic dispatch back to the original fixed provider and flags. Preview the scratch probes with `orbit router requalify --settings <file> --check`. From the operator terminal, omit `--check` to run the native Claude and managed Codex read-only probes and writer-denial checks. Each successful receipt must pass independent acceptance and release its dependent. Evidence is saved under `~/.orbit/router/requalify-*`. Orbit replaces both boundary records together after rechecking builds and settings. Preview and activate the resulting settings separately.
