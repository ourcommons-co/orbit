# Routing evidence: the data half audited, and the ledger, registry and gate a learning router needs

Research for NF-MVHOH10JWQDR, inspected **2026-10-21** at revision **dc3492d**. It follows
[bounded-model-routing.md](bounded-model-routing.md) (RS-MUY1I3Z7S8JQ, "the routing note"),
[delivery-evaluation-baseline.md](delivery-evaluation-baseline.md) (RS-MUY1I3NC2TOF, "the delivery baseline") and
[shared-memory.md](shared-memory.md) (RS-MUXPZF58WVB2, the flow-policy precedent), and reuses their metrics and
attribution rules rather than restating them.

Decision asked of this note: what Orbit's per-unit record would have to carry before a router could learn which
harness and model suits which work, and what the ledger, registry and evaluation gate look like. Finding: **the
record is built for cost accounting and has one arm.** Every field a closed task keeps is about money and time
(`cost_usd`, `cycle_minutes`, `ci_attempts`, `first_pass`), it names a model and never the harness, it records no
reason for the choice, and on 2026-10-21 76 of the 77 committed `actuals` blocks name one Codex model. A router
cannot learn from a record with nothing to compare. The specification below adds the comparison: the harness and
the reason on the committed record, the outcome signals the program already logs, a derived ledger that joins them,
a registry whose capability fields replace the `=== 'codex'` forks, and a gate a model passes on Orbit's own
outcomes before any benchmark counts.

Nothing here changes runtime, schema, templates or briefs, launches anything or makes a paid request. Each statement
is marked **observed** (a repository path at dc3492d, a committed task file, a local run record, or a design-map
entry read on 2026-10-21), **inferred** (drawn from observations) or **proposed** (nobody has built it; never
shipped behaviour). The schema-adjacent proposals are flagged where they occur and minted as the follow-on tasks the
Recommendation names. Source keys resolve in [Sources](#sources).

## Questions

1. What does the per-unit record carry today, where is each field written, and what does it let a reader compare?
2. What is missing for a router that learns from outcomes rather than from quota?
3. What would the routing ledger, the harness × model registry, the flow policy for adding a model, the evaluation
   gate and the benchmark-weighting rule be, as proposals, and where would the ledger live under the rails rule?
4. Does the routing note's "do not build a model registry or worker interface now" still hold against third and
   fourth vendors?

## The record as built

Observed at dc3492d. Each row is paired with a check in "Repository claim checks".

### Run log: per unit, machine-local

| Event | Writer | Fields that bear on routing | Where |
|---|---|---|---|
| `agent-launched` | launcher | `unit`, `pid`, `model`, `budget_usd` (null for Codex); optional `provider: enum(claude\|codex)`, `agent_minutes` | chain/run.mjs:89; docs/BATCH.md:836 [R1] |
| `agent-usage` | launcher monitor, after CLI exit | `unit`, `provider: enum(claude\|codex)`, `usage`, `cost_usd` (null for Codex); optional `throttled` | chain/run.mjs:91; docs/BATCH.md:837, :848 [R1] |
| `unit-end` | agent | required `unit`, `pr`, `merge_sha`, `closed`, `routed`; optional `filed`, `minted`, `found`, `migrations`, `usage`, `cost_usd`, `throttled`, `ci_attempts`, `lesson`, `queued_files` | chain/run.mjs:103-106; docs/BATCH.md:847 [R1] |
| `unit-accepted` (program log) | `program next` or the boundary session | `run_id`, `unit`, `pr`, `merge_sha`, `ci` (`success`, `unknown`, …), `ci_attempts` | docs/PROGRAM.md:570; chain/program-runtime.mjs:193 [R2] |
| `health` (program log) | the boundary brief | `code` (`test-failure`, `coordinator-refused`, `second-crash`, `hang`, `budget`, …), `response`, `stage`, `lane`, `first_unit` | docs/PROGRAM.md:578, :1507-1510 [R2] |
| `intake-decision` (program log) | the boundary session | `task`, `outcome` (`admitted`, `rejected`, `critical`), `reason` | docs/PROGRAM.md:587 [R2] |

The run log lives in the main checkout's gitignored `.orbit/chain/<run>/log.jsonl` (.gitignore:4-5): it is the
machine's, never reviewed, never pushed [R3]. `unit-end` carries no `provider`; the provider of a unit is read from
the session's `agent-launched` line or the plan snapshot (chain/program-model.mjs:102 does exactly this) [R4].

### Closed task: per unit, committed

A task closed inside a batch run carries one line, `actuals: { run, unit, model, pr, cost_usd, cycle_minutes,
ci_attempts, first_pass }`, written by `done` from the run log and the program log (docs/CONFIG.md:142-155;
ops/backlog_cli.mjs `ACTUALS_FIELDS` and `actualsOf`) [R5]. `model` is the launch model; `cost_usd` the unit's own
delta of the session's cumulative figure; `first_pass` false on a `test-failure` episode or more than one CI
attempt, true on one attempt or `unit-accepted` with `ci: success`; an unknown field is left out. Lint refuses any
other key (`actualsErrors`) [R5]. `ops/backlog_cli.mjs actuals` tables every closed task's block against
`points_mint`, `points_close`, criteria churn, dependency churn, `days_open` and `reopen_count` (docs/CONFIG.md:165-172)
[R5]. This is the one record that is project-owned, reviewed in a pull request and present on every machine.

### Session roll-up: per session, operator-local

lib/session-rollup.mjs:72 folds every session into two engines, `codex` or `claude-code`, over
`~/.claude/logs/orbit-sessions.jsonl`; a Codex line carries no token counts (lib/session-rollup.mjs:4-16, :83) and
EN-MV6CIQJHURDS (TODO) would add them from the rollout [R6].

### Where `codex` means more than a name

`codex` is a two-valued enum and also a flag for three unrelated facts, each read from the literal:

| Fact the literal stands for | Where it is read | Basis |
|---|---|---|
| token-metered, no dollar cap: a Codex agent's invocation costs 0 with `token_only: true`; the forecast and open-unit count skip Codex lanes | chain/program-model.mjs:102-103, :202, :236; chain/plan-check.mjs:84 (`agentAllowance` 0) [R4] | observed |
| the plan-limit reading's shape and credentials: `rate_limit.primary_window`, `credits`, `~/.codex/auth.json` | ops/plan-limits.mjs:62, :66, :81; the Claude branch is the other arm of the same `? :` [R7] | observed |
| the headroom reader and advice: `modelAdvice` throws on any provider but the two, `prefer` is a two-way flip | chain/headroom.mjs:243, :250-260, :290, :306-317 [R8] | observed |
| no usage-limit classification: the Claude line patterns are skipped for Codex | chain/usage-limit.mjs:92; BF-MV6EFCUNNS40 (TODO) [R9] | observed |
| no resume: `program ask` returns `unavailable` for any engine but Claude, after checking `engine.capabilities?.resume`, the one capability-style check in the code | chain/transports/run-dir.mjs:62-63 [R10] | observed |
| the model-name pattern, default model, reasoning effort and `agent_minutes` | chain/plan-check.mjs:81-82, :217, :221, :294, :300 [R11] | observed |
| the launcher's fork and the per-harness monitors | chain/launch-agent.sh:154-159; chain/codex-agent.mjs, chain/claude-agent.mjs [R12] | observed |
| the autonomy flag, the sandbox translation, the TOKENS pane's only extension point | plugin/lib/autonomy.mjs:12; ops/brainstorm.mjs:118 (`markdownOnlyDenies`); ops/tokens.mjs:57-82 (command providers: a display row) [R13] | observed |

The sweep (observed, this note's own count at dc3492d, "Repository claim checks"): 51 non-test, non-doc code files
mention codex and 31 compare against the literal. The idea note's earlier count at fd81fee was 47 and 35 [L0]; the
difference is four files added since and a narrower pattern here, not a change of shape. ops/tokens.mjs's command
providers are the one seam; every other surface a third harness touches is a fork, as the idea note's subagent
ranked it (nine of ten) [L0].

### What the record lets a reader compare today

The committed half, read on 2026-10-21 (observed, the archive is in the repository, so the figures are checkable):

| Measure | Value |
|---|---|
| closed tasks in `backlog/archive/` | 318 |
| of them with an `actuals` block | 77, from 26 runs |
| `model` on those blocks | 76 `gpt-6.1-sol`, 1 `claude-opus-5-5[1m]` |
| `cost_usd` present | 0 of 77 (Codex is token-only; the one Claude block closed before its unit ended) |
| `first_pass` present | 64: 51 true, 13 false |
| `ci_attempts` present | 60: 50 at 1, 9 at 2, 1 at 3 |
| `first_pass` by task kind | bugfix 13 true / 2 false; docs 9 / 0; feature 18 / 9; ops-view 6 / 1; refactor 5 / 1 |

The machine-local half on this machine (observed, not committed, L1): 32 run folders; 113 Codex `agent-launched`
lines against 2 Claude; 117 Codex `agent-usage` lines against 2 Claude; no `unit-end` carries a provider; 52 of 84
`unit-end` lines carry a `lesson`; seven program logs hold 78 `unit-accepted` with `ci: success`, 6 `health`
`test-failure`, 1 `second-crash`, 0 `coordinator-refused`, 2 `intake-decision: rejected`.

So the record can say, per task kind, how often a Codex unit on one model landed first time and how many CI rounds
it took. It cannot say anything about the other harness (one row), about why a unit went where it went, or about
what it cost in a unit that other harnesses can be compared on (tokens are in the run log, dollars are null, and the
committed block carries neither for Codex). That is cost accounting with a single supplier.

## Gaps

Each gap is what a router that learns from outcomes would ask the record and get no answer (inferred from the
record as built; the design-map entry each gap answers to is named).

1. **Harness on the committed record.** `actuals.model` is the only hint of the provider, and `gpt-` is read as
   Codex by convention (chain/plan-check.mjs:217), not by a field. Under a third harness that can also run a
   `gpt-` or open-weight model (RS-MVHOIHN9S1WO's Codex `model_providers` door, Grok Build's `base_url`), the
   model name no longer identifies the harness at all. ADP-16-AUTOMATED_MODEL_SELECTION_GATEWAY's check: "logs
   capture the model that actually served each request" [D1]; here the model is captured and the harness is not.
2. **The reason.** The plan brief has the planner choose from `models.prefer` and record the choice, its usage
   windows and why, as an agent-decision line in PLAN.md's body and the pull request (chain/batch_plan_brief.mjs:53-64)
   [R14]. Nothing reads it back: the plan snapshot keeps `engine: { provider, model }` and no reason
   (chain/plan-check.mjs:300). BRAS-S029-LLM_FUNCTION_CALLING_ROUTER's check is "log each routing decision with its
   returned reason; sample the logs" [D2]; BRAS-S029-COMBINE_ROUTER_CACHE_BATCH_LOOKUP's is to confirm the path a
   request took and record hit rates [D3]; DAI-02-AUTO_ROUTING_NEEDS_VISIBILITY asks that the served model and why
   be visible wherever routing is automatic [D4]. Today the only reason is quota (`models.prefer`), and it is lost
   at snapshot.
3. **Quality beyond `first_pass` and `ci_attempts`.** The program log already carries the signals, and the closed
   task keeps none of them: `coordinator-refused` (review feedback on what was built, docs/PROGRAM.md:1510),
   `intake-decision: rejected`, `second-crash`, `hang` (the loop proxy Orbit has; PLEP-08B-LOOP_DETECTION_SIGNALS
   names repeated states and absent progress [D5]), `budget`, a unit `executed` but never accepted, `routed` and
   `found` lists on `unit-end` (missed work handed on). Reverts have no event at all: a revert pull request is a
   new unit with no link to the unit it undoes. ADP-19-EVALUATE_TRAJECTORY_NOT_JUST_OUTPUT: pass/fail on output
   alone misses wrong paths and wasted steps [D6]; `ci_attempts`, `throttled` and `hang` are the trajectory
   proxies the record can offer without reading transcripts.
4. **One join of kind and points to outcome.** `actuals` tables the join per project (docs/CONFIG.md:165), and only
   there; `orbit sessions` groups by engine and class without tasks; the program metrics (`first_pass_share`, cost
   per accepted unit) are per program and plain batch runs log none of them (the delivery baseline, "Evidence and
   metrics") [R15]. No reader joins kind, points, harness, model and outcome across projects, and under the rails
   rule nothing reviewed can: each project's archive is its own.
5. **Metering normalisation.** Three meters, one field: Claude plan usage is estimated in dollars from tokens at
   list price (chain/prices.json; the delivery baseline's "API-equivalent cost, not money spent") and steered by
   window percentages; Codex plan usage is tokens with `cost_usd: null` and window percentages plus credits
   (ops/plan-limits.mjs:66); a metered API key behind Codex `model_providers` or a Grok Build `base_url` is real
   dollars with no window at all, and the Codex headroom reading would then be wrong for it (RS-MVHOIHN9S1WO's
   body) [R7, R16]. `cost_usd` compares nothing across these; `usage` tokens compare harnesses on consumption but not
   on what the operator pays; the window share consumed per accepted unit is the plan-fair measure and nothing
   records it per unit.
6. **The run-log enum.** `provider: enum(claude|codex)` (chain/run.mjs:89, :91) refuses a third value at the log,
   so a third harness cannot even be recorded before any of the above is fixed. Flagged as schema-adjacent below.

## Routing ledger

Everything in this section is **proposed**. The ledger is the answer to gaps 1 to 5; it is specified as fields, a
writer and a location, and the location is the operator's to decide in review.

### Fields

One row per unit attempt, keyed by `(run, unit, session)`:

| Field | Source | Status |
|---|---|---|
| `project`, `run`, `unit`, `task` ids, `kind`, `points_mint`, `type`, `origin.by` | the task file and the plan snapshot | derivable today |
| `harness` (`claude`, `codex`, …) | `agent-launched.provider`, else the plan snapshot's `engine.provider` | **schema-adjacent: a new `actuals` key** |
| `model` | `agent-launched.model` | on `actuals` today |
| `reason` (`quota`, `operator`, `default`, `gate-trial`, `capability`) and `reason_detail` (the `models.prefer` readings, the operator's line) | the plan brief's recorded decision, once the plan schema keeps it as `engine.reason` | **schema-adjacent: a new `actuals` key and a plan-snapshot field** |
| `outcome` (`accepted`, `executed`, `skipped`, `routed`, `crashed`) | `unit-end`, `unit-accepted`, `unit-skipped`, `health`, `run-ended` | **schema-adjacent: a new `actuals` key** |
| `first_pass`, `ci_attempts`, `cycle_minutes`, `pr` | as today | on `actuals` today |
| `refusals` (count of `coordinator-refused` for the unit: review refusals, which the gate counts) | the program log | on `actuals` today |
| `intake_rejections` (count of `intake-decision: rejected` for the tasks the unit minted; reported, not gated) | the program log | on `actuals` since 2026-11-03; absent on earlier blocks, so unknown |
| `found`, `routed`, `minted` counts; `lesson` present | `unit-end` | derivable from the run log on the machine that ran it |
| `usage` (the four token buckets), `throttled`, `cost_usd` where priced | `unit-end` deltas, `agent-usage` | machine-local; `cost_usd` on `actuals` today |
| `metering` (`plan-dollars`, `plan-tokens`, `metered-dollars`) | the registry row of the harness, at the time of the run | needs the registry |
| `window_share` (the harness's largest usage window's percentage consumed between `unit-start` and `unit-end`) | `admission.readings` at launch and the next reading | derivable from program logs that log admission; absent for plain batch runs |

Every rate a reader computes from the ledger carries its sample size and coverage beside it, the delivery
baseline's rule [R15]. LLMF-06A-MINIMUM_AUDIT_RECORD asks that a decision be reconstructible from identifiers,
versions and evidence alone, without reasoning traces and without secrets [D7]: the row above is identifiers,
the recorded reason and outcomes; no transcript text, no credential, no home path.

### Writer

The writer is `done` (ops/backlog_cli.mjs `actualsOf`), the one place that already reads both logs at close and
writes a lint-checked block the pull request reviews; it gains the four keys. A reader command joins the committed
blocks with the run folders present on the machine: `ops/backlog_cli.mjs ledger` (proposed; NF-MVHPYZ7FAHYF), a
derived table, never a file it writes. The planner's seat (chain/batch_plan_brief.mjs) is the only writer of
`reason`, at plan time; the boundary seat accepts and refuses; the unit agent writes `unit-end` and never its own
routing, as the operator decided (BAAS-S006-CWD_ROLE_SEPARATION's coordinator, delegator and worker seats [D8]).

### Where it lives: three options under the rails rule

The rails rule, as the idea note read it from the record and the operator confirmed: project-owned and reviewed in
the repository; the operator's and the machine's under HOME [L0].

| Option | Where | Rule | What it gives | What it costs |
|---|---|---|---|---|
| **A. Derived, no new store** (recommended) | the committed `actuals` block carries the four new keys; the run log stays where it is; `ledger` joins them on demand | both halves already sit where the rule puts them | reviewed, cross-machine comparison per project; no new file, no new conflict surface, no new writer | cross-project joins need the operator to run the reader in each project; `usage` and `window_share` are absent off the machine that ran the unit |
| B. Operator roll-up under HOME | an appended `~/.claude/logs/orbit-routing.jsonl` (beside `orbit-sessions.jsonl`), one line per close, written by `done` | the operator's | the one cross-project join; `usage` kept | unreviewed and machine-local, so one machine's view; a second write path to keep consistent; the session log's own gaps (Codex lines carry no tokens, EN-MV6CIQJHURDS) repeat here |
| C. In-repo ledger file | `backlog/ledger.jsonl`, appended by `done` in the closing pull request | project-owned and reviewed | one file to read | every closing pull request touches one shared file: the backlog's known row-conflict costs (BF-MV8PX8D3PZ8W) on a file every unit appends to; per project still |

Recommendation: A now, because every field but two is already in a store the rule places, and the ledger's first
job is to make one project's record comparable, which A does. B becomes worth its write path when a second project
runs routed work and the operator wants one table; it is reversible (delete the file) and never the source of
truth. C is not recommended. The choice is the operator's in review of this note.

## Harness and model registry

Everything in this section is **proposed**. Orbit launches harnesses, not models (chain/launch-agent.sh,
chain/claude-agent.mjs, chain/codex-agent.mjs), and the operator decided frontier models are called through their
vendors' own harnesses [L0]. So the registry has two tables: few harness rows, each of which is a fork of code, over
many model rows, which are data.

### Harness rows

One row per harness, replacing the literal with the capability each fork encodes:

| Field | `claude` today | `codex` today | Which fork it absorbs |
|---|---|---|---|
| `metering` | `plan-dollars` (estimated from tokens, chain/prices.json) | `plan-tokens` (`cost_usd: null`) | chain/program-model.mjs:102-103, :202, :236; chain/plan-check.mjs:84; chain/run.mjs:1111 |
| `headroom` | `claude-plan` reader (ops/tokens.mjs `claudePlan`) | `codex` reader (`codexLimits`) | chain/headroom.mjs:220, :236, :243, :250-260; ops/plan-limits.mjs:52-130 |
| `resume` | true | false | chain/transports/run-dir.mjs:62-63 (already a capability check) |
| `guards` | `plugin-hooks` (installed-copy, memory-index, ask, worktree, stop, session log) | `githooks-only` | the brief's Codex paragraph, chain/run.mjs:907 |
| `sandbox` | the Claude settings translation (ops/brainstorm.mjs:205-215) | `markdownOnlyDenies` (ops/brainstorm.mjs:118) | each seedling and Socrates launch |
| `autonomy_flag` | `--dangerously-skip-permissions` | `--dangerously-bypass-approvals-and-sandbox` | plugin/lib/autonomy.mjs:12 (already a table) |
| `usage_reader`, `context_reader`, `transcript` | chain/usage.mjs `readUsage`; Claude transcript | chain/codex.mjs `readCodexUsage`, `measureCodex`; the rollout | chain/usage.mjs:134-150; chain/context-pct.mjs:96-106; ops/tab_status.mjs; ops/stranded_resume.mjs |
| `failure_patterns` | chain/usage-limit.mjs's Claude lines | none (BF-MV6EFCUNNS40) | chain/usage-limit.mjs:92 |
| `launch` | chain/claude-agent.mjs | chain/codex-agent.mjs | chain/launch-agent.sh:154-159 |
| `model_pattern`, `default_model`, `effort_values`, `time_limited` | `/^(claude-…\|opus\|sonnet\|haiku\|fable)…/`, `claude-opus-5-5[1m]`, none, false | `/^gpt-…/`, `gpt-6.1-sol`, seven values, true (`agent_minutes`) | chain/plan-check.mjs:81-82, :217, :221, :294, :300 |
| `memory`, `skills` | Orbit's memory loop and plugin skills | none (shared-memory.md:79-83) | the flow policy below |

The first cut (EN-MVHPYZ2OF657) moves only the forks that read a fact rather than run a harness: metering, plan
limits, headroom advice, plan-check's patterns and defaults, and the run-log `provider` validation, which becomes
"a key of the registry" instead of `enum(claude|codex)` (**schema-adjacent: the run-log enum**). The launcher's
if/else, the monitors, readers, status watchers and sandbox translations stay as code the registry names; they are
the fork a new harness really costs, and the registry makes that cost a checklist rather than a hunt.

### Model rows

Data, not code: `id`, `harness` (which row runs it), `vendor`, `pattern` match, `prices` (chain/prices.json is this
table already, for Claude models, keyed by id prefix; it would gain a harness column rather than be replaced),
`context_window`, `effort_values`, `roster_status` (`candidate`, `trial`, `roster`, `retired`) and the gate record
below. A model row never changes behaviour; it changes what plan-check accepts and what the gate reports.
BAAA-02A-REVISIT_MODEL_SELECTION's check, "the model is configured behind an interface or setting, and a scheduled
review re-runs evaluations" [D9], is the model table plus the gate run on a cadence.

### The `orbit models` interface

The routing note's proposed `orbit models` (bounded-model-routing.md:101, :200) was a registry and a bounded worker
for cheap factual answers. The interface this note proposes is narrower: `orbit models` (proposed) lists the model
rows with roster status and the last gate result, and `orbit models gate <harness>/<model>` runs the gate over the
ledger; it launches nothing. The worker stays unbuilt (Prior decision reopened).

## Flow policy

**Proposed.** BAAA-13-DEFINE_CONTEXT_FLOW_BOUNDARIES asks for a documented matrix of permitted context flows
between agent scopes, decided in advance, defaulting to isolation [D10]. shared-memory.md decided "no build now" for
cross-engine memory on two engines and said a third engine is the fact that reopens it [R17]; this is the matrix
that decision needs, shaped around adding a model, so that the question "what does a new model get?" has one
answer before the model is added.

| Flow | Claude harness | Codex harness | A model added to an existing harness | A new harness |
|---|---|---|---|---|
| AGENTS.md and the project's briefs | yes | yes | inherits the harness row | yes: the one shared instruction file |
| CLAUDE.md and plugin skills | yes | no | inherits | no, unless its row says `guards: plugin-hooks` |
| Orbit memory (read the index; write by `inbox-add` only) | yes | no | inherits | no, until shared-memory.md's bounded evaluation is run with the harness in it |
| Design map | by command, any session | by command | inherits | by command |
| Backlog and plans | yes | yes | inherits | yes |
| Credentials | its own login only; the brainstorm sandbox scrubs the rest | its own | **never another harness's** | its own; a metered key is a secret the plan never names |
| Plan-limit cache | its reader | its reader | inherits, and the reading is wrong under a metered key: the row must say `metering: metered-dollars` | needs a reader or runs with `headroom: null` (admission then treats it as unknown, never zero) |
| Routing ledger rows | upward only: unit → task → operator | upward only | upward only | upward only |
| Its own routing | never: the planner and the boundary decide | never | never | never |

Two rules carry the matrix. A model inherits its harness's row and nothing more: adding a model is a data change
with no new flow. A new harness starts with every optional flow off (memory, skills, resume) and turns each on by a
row field that a test pins, the "default to isolation" of BAAA-13. The last two rows are the operator's decision
that individual agents never discern their own routing [L0]; the ledger is read at the planner and boundary seats
and never enters a unit agent's prompt.

## Evaluation gate

**Proposed.** The gate is what a model passes to move from `candidate` to `trial` to `roster`, on Orbit's own
outcomes. It answers BAAA-02A ("re-run your evaluation set when switching") [D9], AALM-S027-TEST_ROUTER_WITH_LABELED_DATASET
("a repeatable eval reports router accuracy and a confusion breakdown per agent") [D11], ADP-19-MULTI_AGENT_EVALUATION_QUESTIONS
("compare system metrics before and after adding an agent"; "right-agent-for-task routing"; "stuck loops") [D12]
and AALM-S031-BUILD_EVALUATION_DATASET (labelled cases with adversarial and out-of-scope items) [D13].

### Stages

| Stage | What is checked | Pass | Who runs it |
|---|---|---|---|
| 0. Harness fit (`candidate`) | the registry row is complete: the model's pattern validates in plan-check, a dry launch (`orbit chain run --dry-run` on a one-unit fixture plan) reaches `agent-launched`, the usage reader returns counts, the row declares its metering and either a headroom reader or `headroom: null` | every field present; no paid request | an agent, in a worktree, under a temporary HOME |
| 1. Private labelled set (`candidate`) | a set of closed tasks replayed as fixture units in a scratch repository, each with its reference outcome (the criteria's checks) and a label: ordinary, false-premise (the right outcome is a route, as ops/socrates_eval.mjs plants flaws), out-of-scope (the right outcome is a refusal) | reference outcome on the ordinary cases at least the incumbent's share on the same set; zero false-premise cases done rather than routed; the set is never published (AIE-04C) [D14] | an agent; capped by a grant naming dollars and units |
| 2. Bounded trial (`trial`) | at most five real units of low-risk kinds (docs, bugfix at two points or fewer) on the candidate, chosen by the planner with `reason: gate-trial`, under the standing grant's limits; the ledger records them like any unit | no `coordinator-refused` (program units), objective failed unit (dispatched trials), `second-crash` or `budget`; dispatched acceptance needs the final-head required check, independent acceptance reruns and a completed linked-defect window; unknown dispatched units leave the verdict `insufficient`, recorded objective failures make it `fail`, and operator reviews and rejected intakes are reported separately; `first_pass` share and `ci_attempts` not worse than the incumbent's on the same kinds by more than one unit in five; median `cycle_minutes` within 1.5× | the planner and boundary seats, as any run, or independently observed dispatched units (revised 2026-11-04, docs/research/dispatched-refusal-evidence.md); the operator's grant names the candidate and the cap |
| 3. Roster review (`roster`) | after twenty accepted units on the candidate, the ledger's per-kind comparison against the incumbent, with sample sizes; a confusion breakdown by kind (which kinds the candidate lands first time and which it does not) | the operator's call on the table; the gate computes and never decides | `orbit models gate` (proposed) |

Verdicts are `insufficient` (below the sample), `pass` or `fail`; a `fail` at stage 2 returns the model to
`candidate` with the rows kept, so the next review starts from evidence. The thresholds above are starting values
for the operator to set in review; the note, not the code, holds them, and NF-MVHPYZ7FAHYF reads them from here.

Dispatched G3/G4 trials use **objective outcomes**, not the operator's judgment. The
[record contract](dispatched-refusal-evidence.md#evidence-contract-2026-11-04-objective-outcomes) defines versioned
snapshots, final-head binding, independent check sessions, and explicit causal links from later tasks. A final-head
`ci-ok` success alone is insufficient: every criterion must be rerun independently with its expected exit, and the
14-day observation window must be complete. A failed check or an in-window linked defect refuses the unit once;
a late defect is reported separately. Missing evidence, a merge or silence never means accepted. `orbit review`
remains optional and is reported apart from `refusals`; old program counts retain their distinct provenance.

The gate's JSON and text reports state the limitations: green checks can solve the wrong problem, miss incomplete
requirements or share blind spots; unlinked and late defects escape the score. No linked defect is not proof of no
defect. Evidence references and session markers are trusted collector records, not independently authenticated
attestations. G4 keeps its existing 5-point quality margin, high-severity defect margin, 14-day window, benefit
thresholds and statistical method; this changes acceptance evidence, not those margins. G4 measures first-pass
acceptance on original submitted heads and retains attempts, rather than relabelling repaired final heads first-pass.

Stage 2 compares unit cycles when both sides have them. When either side has no unit cycle, it compares landed
cycles on both sides instead: dispatched work has no unit cycle, only session-start-to-archive-landing time.
The check names the selected source and its sample sizes; it never compares a unit median with a landed cycle
median. Missing cycles from the selected source remain unknown.

### Why not a benchmark first

Stage 1's set is private and Orbit-shaped; a public benchmark cannot replace it (Benchmark weighting). Stage 2 is
the first real evidence and is deliberately small: five units is the number RS-MVHOIHN9S1WO's bounded trial also
caps at, so the two notes agree on what the first trial of an open-weight model costs.

## Benchmark weighting

**Proposed.** The operator decided benchmarks are weighted properly, with primary reliance on Orbit's own experience
[L0]. The rule, in order of weight:

| Tier | Evidence | Use | Entry |
|---|---|---|---|
| 1 | Orbit's ledger on the same kinds, this project | decides roster status | ADP-19 [D12] |
| 2 | Orbit's ledger from a bounded trial or another project | decides a trial's pass or fail; informs but does not decide the roster | ADP-19 [D12] |
| 3 | the private labelled set (stage 1) | admits a candidate to a trial | AIE-04C: keep the decisive set unpublished [D14] |
| 4 | vendor and public benchmark tables, dated, with the exact model version | shortlists candidates; never decides a trial or the roster | AALM-S034: a selection cites a score source with date and exact version, gaps acknowledged [D15]; LLMF-15A: an untimestamped score is a smoke test, not evidence [D16]; BRAS-S015: a benchmark is a partial signal, not reliability [D17] |

Three rules follow. A row of evidence never moves up a tier by being larger: a vendor's 80 percent on a public
coding benchmark is tier 4 however many cases it has, and a tier 1 row is one of Orbit's units however few there
are, which is why every rate carries its sample size. A comparison table lists each row's tier beside its number
(LLMF-12B-SEPARATE_EVIDENCE_TIERS_IN_REVIEWS: columns for evaluation boundary and evidence status [D18]). And tier
4 goes stale on a date: a model row keeps the benchmark's date and version, and a gate run older than the model's
current version is `insufficient` until re-run (BAAA-02A's scheduled review [D9]).

## Prior decision reopened

The routing note decided, at dbe97be on 2026-10-08 (bounded-model-routing.md:10-11):

> Decision: **no evidence, so no change: do not enable a cheaper model for factual answers, and do not build a model
> registry or worker interface now.** The work it would route does not occur yet: across every local run and
> program log there is not one `question` or `answer` event, so experiment D has no population to measure.

And in its recommendation (:200-202): "No registry, worker interface, open-weight backend, GPU rental or provider
purchase. The proposed `orbit models` interface and bounded worker in the task's exploration wait for evidence that a
factual-work population exists and that a Claude model below the capable one fails on it."

**What it considered** (observed in the note): routing of *factual answers* to a cheaper *Claude* model, in three
handlings (code, a bounded session, session-start choice); the cache arithmetic of switching a running conversation;
the emulated savings of a published router and why they do not transfer; the absence of any `answer` event to
route; and the operator's open-weight exploration, whose registry and worker it read as a backend for that same
cheap-answer worker. Its registry was a means to a worker, and the worker had no work.

**What it did not consider** (inferred): routing of *unit work* by harness, which is the routing Orbit does today
(`engine.provider` per plan, `models.prefer` from quota) and the only routing with a population (77 committed rows,
113 launches here); a third or fourth vendor whose best model is sold only inside its own harness, so that
"provider purchase" is not one backend choice but one fork per vendor; the fork count that a provider costs (nine of
ten surfaces); the record itself as evidence, which the note read for `answer` events and not for what `actuals`
could compare; and that `codex` had become the flag for three unrelated facts.

**Weighed against the new fact.** The decision has two halves. The *worker-interface* half holds: no factual-answer
population has appeared since (this note did not recount `answer` events; nothing in the record suggests any), and
model intake through existing harnesses (RS-MVHOIHN9S1WO) makes a bounded worker for open-weight models unnecessary
for its original purpose. The *registry* half no longer holds, because its premise did not survive: the registry
is not a backend for a cheap-answer worker but the table that lets a third harness be a row and a third model be
data, and its absence is what makes each vendor a third copy of every fork. So: reopen the registry as a harness ×
model table with capability fields; keep the worker, the GPU rental and any provider purchase closed until the gate
has a candidate. The routing note's experiment D and its decision rule (incorrect acceptance, missed escalation,
cost per accepted answer with repairs) stand for factual answers, and the gate above borrows its shape for units.

## Recommendation

1. **Uplift the committed record, not the run log.** Add `harness`, `reason`, `outcome` and `refusals` to
   `actuals`, written by `done` from the logs it already reads, absent when unknown. Schema-adjacent; minted as
   **EN-MVHPYYXR8AG7** (feature, 3 points). Effort small; owner an agent. This is the one change after which the
   record has two arms.
2. **Build the registry as a refactor first.** chain/harnesses.mjs with the two rows; move the fact-reading forks
   (metering, plan limits, headroom advice, plan-check patterns and defaults) onto fields; validate the run-log
   `provider` against the registry's keys in place of `enum(claude|codex)`. Schema-adjacent (the run-log enum);
   minted as **EN-MVHPYZ2OF657** (refactor, 5 points). Effort medium; owner an agent. A third harness row is
   RS-MVHOIHN9S1WO's call and a later feature.
3. **Derive the ledger; write nothing new.** `ops/backlog_cli.mjs ledger` joins committed `actuals` with local run
   logs, and `--gate` computes the stage 2 and 3 verdicts with sample sizes. Minted as **NF-MVHPYZ7FAHYF**
   (feature, 5 points, after EN-MVHPYYXR8AG7). Effort medium; owner an agent. Location option A; the operator
   decides A or B in review of this note.
4. **Record the reason at the planner.** `engine.reason` on the plan snapshot, written by the plan brief's existing
   decision line, is a one-field plan-schema change that EN-MVHPYZ2OF657 can carry or a later task can; until it
   lands, `reason` stays absent. Not minted separately: it is inside the registry task's plan-check scope.
5. **The gate and the weighting are policy in this note.** Thresholds, minimum samples and tiers live here, where
   review changes them with a reason; code reads them. The first candidate to pass stage 0 is RS-MVHOIHN9S1WO's
   open-weight model under the Codex harness; its five-unit trial is stage 2.
6. **Flow policy adopted as written**, pending the operator's review: a model inherits its harness; a new harness
   starts isolated; ledger rows flow upward only; no agent reads its own routing.
7. **Not now.** No ledger file under HOME or in the repository (option A), no `orbit models` worker, no cross-engine
   memory (shared-memory.md's decision stands until a third harness exists), no automatic provider choice from
   the ledger: the planner reads it and the operator's grant still names the trial.

The recommendation follows from the audit: the record has one arm (The record as built), the fields that would give
it two already exist in logs `done` reads (Gaps 1-3), the forks that a third harness copies read facts a row can
hold (Harness and model registry), and the evidence tiers put Orbit's own units first (Benchmark weighting).

## Repository claim checks

These read-only checks pair the note's claims about current behaviour with their source. They establish current
behaviour, not model quality. Results are from 2026-10-21 at dc3492d.

```sh
# The run-log provider enum, and unit-end's optional usage fields.
grep -qF '"agent-launched": { required: { unit: "int", pid: "int", model: "string", budget_usd: "number|null" }, optional: { provider: "enum(claude|codex)", agent_minutes: "number" } }' chain/run.mjs &&
  grep -qF '"agent-usage": { required: { unit: "int", provider: "enum(claude|codex)", usage: "usage", cost_usd: "number|null" }, optional: { throttled: "count" } }' chain/run.mjs &&
  grep -qF 'optional: { filed: "tasks", minted: "tasks", found: "strings", migrations: "strings", usage: "usage", cost_usd: "number|null", throttled: "count", ci_attempts: "positive-int", lesson: "string", queued_files: "strings" }' chain/run.mjs
# The actuals block: its eight fields, and lint refusing any other key.
grep -qF "export const ACTUALS_FIELDS = Object.freeze(['run', 'unit', 'model', 'pr', 'cost_usd', 'cycle_minutes', 'ci_attempts', 'first_pass']);" ops/backlog_cli.mjs &&
  grep -qF 'is not an actuals field' ops/backlog_cli.mjs &&
  grep -qF 'actuals: { run, unit, model, pr, cost_usd,' docs/CONFIG.md
# The session roll-up folds every session into two engines.
grep -qF 'const engine = entry.engine === "codex" ? "codex" : "claude-code";' lib/session-rollup.mjs
# codex as "token-metered": the program model and the plan allowance.
grep -qF "provider: 'codex', cost_usd: 0, cost_unknown: false, token_only: true" chain/program-model.mjs &&
  grep -qF "if (r.plan.engine?.provider === 'codex') continue;" chain/program-model.mjs &&
  grep -qF "lanes.filter(l => l.plan_snapshot.engine?.provider !== 'codex')" chain/program-model.mjs &&
  grep -qF "export const agentAllowance = plan => plan.engine?.provider === 'codex' ? 0 : plan.limits.budget_usd_per_agent;" chain/plan-check.mjs
# The plan-limit reader and headroom advice branch on the two providers.
grep -qF "(provider === 'codex' && (!num(w.limit_window_seconds) || w.limit_window_seconds <= 0))" ops/plan-limits.mjs &&
  grep -qF "...(provider === 'codex' ? { credits: credits(body.credits)," ops/plan-limits.mjs &&
  grep -qF "if (provider === 'codex') {" ops/plan-limits.mjs &&
  grep -qF 'throw new TypeError("headroom provider must be claude or codex")' chain/headroom.mjs
# The one capability-style check, and the planner brief's recorded reason that nothing reads back.
grep -qF "engine.capabilities?.resume === false" chain/transports/run-dir.mjs &&
  grep -qF 'naming the provider, model and both providers' chain/batch_plan_brief.mjs &&
  grep -qF "engine: { provider, model: engine.model ?? (provider === 'codex' ? DEFAULT_CODEX_MODEL : DEFAULT_MODEL)," chain/plan-check.mjs
# The quality signals the program log already carries and the closed task does not keep.
grep -qF "'coordinator-refused': { ...skip, class: 'product' }," chain/playbook.mjs &&
  grep -qF '| `intake-decision` |' docs/PROGRAM.md &&
  ! grep -qE 'refus|outcome|harness' <(grep -h '^actuals:' backlog/archive/*.md)
# The committed record has one arm: the model column of every archived actuals block.
test "$(grep -h '^actuals:' backlog/archive/*.md | wc -l | tr -d ' ')" -ge 77 &&
  test "$(grep -h '^actuals:' backlog/archive/*.md | grep -c 'gpt-')" -ge 76 &&
  test "$(grep -h '^actuals:' backlog/archive/*.md | grep -c 'cost_usd')" -eq 0
# The sweep: files mentioning codex, and files comparing against the literal (non-test, non-doc code).
test "$(grep -rlI -i codex --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=tests --exclude-dir=docs --exclude-dir=backlog --exclude-dir=batches . | grep -vE '\.(md|json)$' | wc -l | tr -d ' ')" -ge 47
# The routing note's decision, verbatim.
grep -qF 'do not build a model' docs/research/bounded-model-routing.md &&
  grep -qF 'registry or worker interface now.' docs/research/bounded-model-routing.md
# The fixtures for the readers this note cites.
node --test tests/backlog-cli.test.mjs tests/plan-limits.test.mjs tests/headroom.test.mjs tests/plan-check.test.mjs tests/session-rollup.test.mjs
```

| Claim | Check | Result | Limitation |
|---|---|---|---|
| The run log's provider is a two-valued enum and `unit-end` carries usage, cost, throttled, ci_attempts and lesson | the three run.mjs greps | hold | — |
| `actuals` has eight fields and lint refuses others | the backlog_cli and CONFIG greps | hold | — |
| Sessions fold into two engines | the session-rollup grep | holds | — |
| `codex` means token-metered in the program model and plan allowance | the program-model and plan-check greps | hold | — |
| Plan limits and headroom advice fork on the two providers | the plan-limits and headroom greps | hold | — |
| Resume is the one capability-style check; the planner's reason is a prose line | the run-dir, brief and snapshot greps | hold | the plan snapshot keeps provider and model only (the third grep) |
| The program log carries refusal signals the closed task lacks | the playbook and PROGRAM greps and the negative grep over the archive | hold | signals exist in logs on the machine that ran the program, not in any committed record |
| The committed record is one-armed and dollar-less | the three archive counts | hold: 77 blocks, 76 `gpt-`, 0 `cost_usd` | counts grow as tasks close; the check is a floor |
| The sweep's scale | the file count | holds: 51 files mention codex; 31 compare against the literal (counted by hand with a narrower pattern, not in the script) | a count of files, not of forks; the idea note's 47 and 35 were at fd81fee |
| The routing note's decision is quoted verbatim | the two bounded-model-routing greps | hold | — |
| Fixture suites | the `node --test` line | pass | stub readings: they fix validation and arithmetic, not model quality |
| Local run and program counts | L1 | 32 runs; 113 Codex and 2 Claude launches; 0 `coordinator-refused`, 6 `test-failure`, 2 rejected intakes | this machine only; not committed |

A reviewer should check that the recommendation follows from the evidence: the committed record cannot compare
harnesses (one arm, no harness field, no reason, dollars null), the fields that would let it are already in the
logs `done` reads, the forks a third harness copies read facts a registry row can hold, and the gate puts Orbit's own
outcomes above every benchmark tier. Nothing is built here; three tasks are minted for the build.

## Sources

- **L0 — the idea note** (operator's, outside the repository, read 2026-10-21): its provider sweep at fd81fee (47
  files mention codex, 35 branch; nine of ten surfaces are forks), the rails rule as read from the record, and the
  operator decisions copied into NF-MVHOH10JWQDR's body.
- **L1 — local run records (observed, read-only, 2026-10-21):** event names and fields of the 32 run logs under
  the main checkout's gitignored `.orbit/chain/` and the seven program logs under `.orbit/programs/`; no transcript
  text.
- **R1 —** chain/run.mjs:81-110 (`EVENTS`) and docs/BATCH.md:830-852 (the event table) at dc3492d.
- **R2 —** docs/PROGRAM.md:560-592 (program events) and :1458-1520 (section 10, the health playbook);
  chain/program-runtime.mjs:160-195 at dc3492d.
- **R3 —** .gitignore:4-5 at dc3492d.
- **R4 —** chain/program-model.mjs:95-108, :196-206, :230-240 at dc3492d.
- **R5 —** ops/backlog_cli.mjs:38-40, :440-510, :532-575, :849-895 (`ACTUALS_FIELDS`, `actualsOf`, `actualsErrors`,
  `setStatus`, `actualsReport`); docs/CONFIG.md:142-155 and :165-172 at dc3492d.
- **R6 —** lib/session-rollup.mjs:1-20, :66-90 at dc3492d; EN-MV6CIQJHURDS (TODO).
- **R7 —** ops/plan-limits.mjs:50-95 at dc3492d.
- **R8 —** chain/headroom.mjs:216-260, :286-320 at dc3492d.
- **R9 —** chain/usage-limit.mjs:92 at dc3492d; BF-MV6EFCUNNS40 (TODO).
- **R10 —** chain/transports/run-dir.mjs:55-75 at dc3492d.
- **R11 —** chain/plan-check.mjs:75-90, :155-170, :212-225, :290-302 at dc3492d.
- **R12 —** chain/launch-agent.sh:150-160; chain/codex-agent.mjs; chain/claude-agent.mjs at dc3492d.
- **R13 —** plugin/lib/autonomy.mjs:8-16; ops/brainstorm.mjs:118, :205-215; ops/tokens.mjs:57-82 at dc3492d.
- **R14 —** chain/batch_plan_brief.mjs:50-66 at dc3492d.
- **R15 —** docs/research/delivery-evaluation-baseline.md, "Evidence and metrics" and "What each metric means".
- **R16 —** chain/prices.json (its `about` note on estimates); RS-MVHOIHN9S1WO's body (the headroom consequence of
  a metered key).
- **R17 —** docs/research/shared-memory.md:1-12 and :79-93.
- **D1 —** ADP-16-AUTOMATED_MODEL_SELECTION_GATEWAY (architecture-and-boundaries): "record the actual serving model
  and cost"; does not apply when deterministic choice or minimal third-party dependencies are needed.
- **D2 —** BRAS-S029-LLM_FUNCTION_CALLING_ROUTER (performance): a router returns a reason; "log each routing decision
  with its returned reason".
- **D3 —** BRAS-S029-COMBINE_ROUTER_CACHE_BATCH_LOOKUP (performance): confirm the path a request took; record hit
  rates.
- **D4 —** DAI-02-AUTO_ROUTING_NEEDS_VISIBILITY (interfaces-and-apis): show which model served and why; users can
  override routing.
- **D5 —** PLEP-08B-LOOP_DETECTION_SIGNALS (reliability-and-operations): repeated states, identical calls, no
  progress, exceeded budgets.
- **D6 —** ADP-19-EVALUATE_TRAJECTORY_NOT_JUST_OUTPUT (testing-and-verification): assess steps as well as outputs.
- **D7 —** LLMF-06A-MINIMUM_AUDIT_RECORD (reliability-and-operations): identity, model version, evidence, decision;
  no secrets, no chain-of-thought; "replay a sample decision from identifiers, versions, evidence and hashes alone".
- **D8 —** BAAS-S006-CWD_ROLE_SEPARATION (distributed-coordination): coordinator oversight, delegator dispatch,
  worker execution.
- **D9 —** BAAA-02A-REVISIT_MODEL_SELECTION (architecture-and-boundaries): keep the model swappable; re-run the
  evaluation set when switching; a scheduled review.
- **D10 —** BAAA-13-DEFINE_CONTEXT_FLOW_BOUNDARIES (architecture-and-boundaries): a documented matrix of permitted
  context flows; default to isolation.
- **D11 —** AALM-S027-TEST_ROUTER_WITH_LABELED_DATASET (testing-and-verification): a labelled set, accuracy, a
  confusion breakdown; does not apply when routing is deterministic code.
- **D12 —** ADP-19-MULTI_AGENT_EVALUATION_QUESTIONS (testing-and-verification): per-agent quality, handoffs, stuck
  loops, right-agent-for-task, system metrics before and after adding an agent.
- **D13 —** AALM-S031-BUILD_EVALUATION_DATASET (testing-and-verification): labelled pairs with adversarial and
  out-of-scope cases, metrics per run.
- **D14 —** AIE-04C-BENCHMARK_CONTAMINATION_RISK (testing-and-verification): public benchmarks are assumed
  contaminated; keep a private evaluation set for decisions that matter.
- **D15 —** AALM-S034-BENCHMARK_SCORES_GO_STALE (ai-engineering-and-agents): a selection cites a score source with
  date and exact model version.
- **D16 —** LLMF-15A-UNTIMESTAMPED_BENCHMARK_SMOKE_TEST (testing-and-verification): an untimestamped score is a smoke
  test; use time-ordered records.
- **D17 —** BRAS-S015-BENCHMARK_NOT_RELIABILITY (testing-and-verification): benchmarks are partial signals; report
  novel real-world cases beside them.
- **D18 —** LLMF-12B-SEPARATE_EVIDENCE_TIERS_IN_REVIEWS (process-and-delivery): columns for evaluation boundary and
  evidence status; never one leaderboard for incomparable evidence.
- **D19 —** EAIS-13-SYSTEMATIC_MODEL_EVALUATION_BEFORE_DEPLO (testing-and-verification): a tracked evaluation run
  with dataset, outputs and metrics against alternatives for each deployed model; the gate's stage 1 record.
