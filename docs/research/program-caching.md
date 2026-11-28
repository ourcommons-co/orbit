# Cache-aware routing for chains

Verified against vendor documentation and this checkout on 2026-10-06. This is a research and measurement
proposal, not an implemented cache policy or a measured speedup. Start with instrumentation, then stable prompt
assembly; keep session reuse and cheaper-model experiments separate so their effects can be identified.

## Rules

### Anthropic

A prefix is the exact request beginning through a cache breakpoint: **tools → system → messages**. Changing a
level invalidates it and subsequent levels; changing a timestamp inside messages prevents reuse beyond that
change. Automatic caching advances the breakpoint to the last cacheable block. Identical files alone are
insufficient: their preceding messages must match too. Explicit breakpoints can protect a stable prefix before
a variable suffix; lookup covers up to 20 preceding block boundaries. The prefix must already have been written.
[Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching).

Minimum prefix lengths in that documentation (tokens, not a minimum size for each file):

| Models | Minimum tokens |
| --- | ---: |
| Fable 5.1, Mythos 5.1, Opus 5.5, Opus 5, Sonnet 5.5, Fable 5, Mythos 5 | 512 |
| Opus 4.8, Sonnet 5, Sonnet 4.6, Sonnet 4.5 | 1,024 |
| Mythos Preview, Opus 4.7 | 2,048 |
| Opus 4.6, Opus 4.5, Haiku 4.5 | 4,096 |
| Legacy Opus 4.1, Opus 4, Sonnet 4 / Haiku 3.5 | 1,024 / 2,048 |

Availability and Bedrock requirements need provider-specific verification. A hit refreshes lifetime from request
start, including generation time. [Minimums and lifetime](https://platform.claude.com/docs/en/build-with-claude/prompt-caching).

| Operation | Multiple of ordinary input price | Lifetime |
| --- | ---: | --- |
| Write | 1.25× | Five minutes |
| Write | 2× | One hour |
| Read/refresh | 0.1× normally; 0.025× Fable 5.1/Mythos 5.1; 0.05× Opus 5.5 | Refreshes the written TTL |

These are replacement token rates, not surcharges added to another full input charge. Other pricing modifiers
still apply. For the example below, Sonnet 4.6 standard input is $3/million and output $15/million.
[Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing).

### OpenAI

The rendered order is hidden instructions, tools, developer instructions, then conversation history. Exact
prefix matching includes settings that alter this context; changing tools, schemas, model, or earlier messages
can break reuse. Current GPT-5.6-and-later models require 1,024 visible input tokens, charge 1.25× for writes,
and normally 0.1× for reads (GPT-6.1 Sol: 0.05×). Their default/minimum TTL is 30 minutes after write/reuse.
Earlier-model minimums depend on request settings; retention options include roughly 5–10 idle minutes, at most
one hour, or extended retention up to 24 hours, depending on model and account.

Routing uses load and an initial-token hash; older models benefit from a stable `prompt_cache_key`. On current
models that key separates accounting, rather than optimizing routing. Cache entries remain machine-local;
overflow can reduce hits. Automatic caching is enabled, but a reusable prefix still needs an eligible written
breakpoint. The initial 1,024-token/no-write-premium assumption is therefore not universal.
[OpenAI prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching).

### Claude Code and routers

Claude Code manages caching and appends turns/tool results. Model changes, tool changes and compaction can
invalidate reuse. Startup directory, memory paths and git snapshots also affect the prefix. Resume preserves
history, but only unchanged, unexpired prefixes hit. Forks can inherit a prefix; ordinary subagents have separate
prompts. [Claude Code caching](https://code.claude.com/docs/en/prompt-caching).

The same page documents TTL controls from v2.1.242: `CLAUDE_CODE_PROMPT_CACHE_TTL` and
`CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` accept `5m`/`1h`; `FORCE_PROMPT_CACHING_5M=1` overrides both.
Subscription main conversations normally receive one hour within included usage; API/usage-credit requests
normally receive five minutes. JSON usage distinguishes `ephemeral_5m_input_tokens` and
`ephemeral_1h_input_tokens`. Check the installed version and actual usage before assuming a TTL.
[CLI TTL selection](https://code.claude.com/docs/en/prompt-caching#cache-lifetime).

The vLLM Router's `cache_aware` policy estimates locality with per-worker prefix trees. Under balanced load it
chooses the highest match above its threshold (default 0.5), otherwise the smallest tree; under imbalance it
chooses the least-loaded worker. Prefix caching must be enabled in the workers.
[vLLM routing policy](https://github.com/vllm-project/router/blob/main/docs/load_balancing/README.md#cache-aware).
Ray's alpha `PrefixCacheAffinityRouter` similarly uses prefix history, with Power of Two Choices on imbalance;
its default match threshold is 0.1 and imbalance threshold is infinity, so a finite threshold is needed to
exercise that fallback. Neither tree proves the KV entry survived eviction.
[Ray prefix affinity](https://docs.ray.io/en/latest/serve/llm/user-guides/prefix-aware-routing.html).

These self-hosted policies choose among workers serving the same model. They do not route Claude Code calls
onto Anthropic's warm workers, and are distinct from selecting a cheaper model. Orbit currently launches a CLI,
not an inference fleet; there is no router to configure in this checkout.

## Orbit today

Source paths below are repository files; names such as `authorisation.md`, `run.json` and `log.jsonl` denote
runtime artifacts generated or read by those files, not additional checked-in documents.

1. [chain/launch-agent.sh](../../chain/launch-agent.sh) calls preflight, takes model/budget/handover from its
   output, generates a fresh session UUID, fast-forwards a clean main checkout, and starts
   `claude -p --session-id` with `--model`, `--max-budget-usd` and the handover's complete text as the prompt.
   It does not use `--resume`, supply a system prompt, set API cache breakpoints or choose an inference worker.
   The CLI supplies its own tools, system and project context before Orbit's first user message. The launcher
   exports run/unit/session metadata and records `agent-launched` before releasing the held process.
2. [chain/run.mjs](../../chain/run.mjs) `renderHandover` begins with
   `# Handover: run <run-id>, unit <unit>`. The next paragraph repeats those values, batch, plan path, unit ID
   and title; smoke instructions are conditional. Next come the reading list, optional handover/recovery body,
   and a read-then-ack instruction containing the run and unit goal. The run ID is stable within a run, but
   differs between runs; the unit number changes in the first line within a run. No current timestamp is
   inserted by `renderHandover` itself. The shared opening words before the first changed ID are very short.
3. `readingList` returns **read_first → plan → unit brief → cursor → agent brief → authorisation**,
   removing duplicates in first-occurrence order (and omitting a separate unit brief when it is the plan).
   These are instructions to the agent, not a launcher-enforced series of Read calls. Brief contents enter
   later as tool results in message history, not the system prompt. Even identical paths and file bytes cannot
   repair an earlier handover mismatch; generated tool calls, IDs, read ranges and intervening assistant text
   can also differ. A fixed reading order does **not** establish an identical prefix across agents.
4. [chain/briefs/AGENT.md](../../chain/briefs/AGENT.md) requires reading before acknowledgement, then permits
   several units in the same live session until a boundary requests handover. Its body is generally stable;
   commands interpolate the run environment. The cursor is overwritten after each unit and is currently read
   before both the agent brief and grant. [chain/briefs/BACKLOG-UNIT.md](../../chain/briefs/BACKLOG-UNIT.md)
   says to read it after the agent brief, contrary to the generated list. Both briefs are live checkout files:
   a merged tooling change can change them for the next agent. The run stores a parsed plan snapshot, but the
   reading list still names the original plan file, which can change independently.
5. [chain/start.mjs](../../chain/start.mjs) `standingGrantRecord` puts the run ID and plan path before the
   copied grant. `yoloGrantRecord` also puts the yolo `since` timestamp before otherwise stable grant terms.
   These values are fixed for that grant, not regenerated every request. In `chain/run.mjs`, `run.json` has
   `created_at`, every log event has `ts`, and acknowledgements have `started_at`. Reading those artifacts or
   a fresh log tail early would place volatile text ahead of subsequent reference material.
6. [chain/briefs/SUPERVISOR.md](../../chain/briefs/SUPERVISOR.md) starts with status/grant and loops on
   `next --wait 10`, using log tails and git/PR evidence for recovery. It is a separate conversation, not a
   shared agent prefix. Fresh agents start on the same main directory, but the launcher's pull can change
   the CLI's startup git snapshot. Thus even text before the handover is not guaranteed identical.

The launcher can influence model selection, prompt contents, launch directory and inherited TTL settings;
briefs influence read order. It cannot guarantee tool-call serialization, server placement, retention, or hits.
Moving text is an opportunity to measure, not evidence that the CLI wrote a reusable breakpoint there.

## Changes

These are proposed follow-ups, not behavior changed by this note. Preserve authorisation precedence and
read-before-ack throughout; a later location never weakens a grant or permits work before it is read.

| Concrete edit | Expected effect and limit |
| --- | --- |
| `chain/run.mjs`: make `renderHandover` start with a stable instruction section; put run ID, unit, smoke flag, recovery body and ack arguments in a final state section. | Extends the identical opening; moving only the header cannot make later Read results reusable across launches. |
| `chain/run.mjs`: change `readingList` to read_first, agent brief, unit brief, plan, grant, then cursor, with the same deduplication. Update `chain/briefs/AGENT.md` and `chain/briefs/BACKLOG-UNIT.md` together. | Removes the order contradiction and postpones volatile state; read order alone is insufficient. |
| `chain/run.mjs` and `chain/launch-agent.sh`: prototype deterministic assembly of full stable reference contents before the final state section, using canonical relative labels and fixed separators. Snapshot bytes/hashes once and reuse until an explicit revision. | Briefs, grant, plan and eventually program instructions must precede unit metadata in the actual prompt, not merely appear in a list of paths. Test whether the CLI caches the boundary; a single large user message may not expose one. If it cannot, evaluate an SDK adapter with an explicit breakpoint separately. |
| `chain/start.mjs`: put invariant grant terms first and run/plan/since provenance last; the assembler keeps that provenance in the state section. | Enables sharing across runs with the same grant. Never remove provenance from the durable grant or silently reuse revoked terms. |
| `chain/briefs/SUPERVISOR.md`: keep its instructions stable and request bounded state deltas/log tails after references; avoid repeatedly dumping the whole run log. `chain/briefs/AGENT.md`: reuse already-read unchanged references within its live unit loop. | Reduces tool round trips and input growth. Changed grant, plan or code evidence must still be read. |
| `chain/launch-agent.sh`: record resolved model, CLI version, effective TTL, stable-content hashes and first-response timing alongside launch identity; add an opt-in TTL experiment after version verification. | Makes cache misses attributable. Do not select one-hour writes by default without idle-gap measurements. |
| `chain/run.mjs`: add the measurement/status aggregation below after usage logging lands; extend `ops/tokens.mjs` only if a cross-run TOKENS presentation is wanted. | Keeps collection and reporting deterministic and exposes missing coverage. |
| `chain/plan-check.mjs` and `chain/launch-agent.sh`: if a self-hosted engine is later added, validate its engine capability and select its prefix-affinity endpoint there. | Benchmark affinity plus load fallback against round robin, including p95 queue time; this is not an available Claude CLI routing knob. |

For the future program, carry the stable-instructions/state separation into the implementation tracked in
[backlog/archive/ar-muw7e24g3oeg.md](../../backlog/archive/ar-muw7e24g3oeg.md); no program runtime file exists here yet.
Keep program identity/cursor/decisions outside the invariant instructions, and version any changed instruction
bundle rather than decorating it with a generation timestamp on every launch.

### Reusing a boundary session

Prefer the existing live-session continuation in `chain/briefs/AGENT.md` when its context gate permits it.
Resuming a stopped agent or persistent supervisor at a unit boundary could preserve its prefix across units
if model, tools, history and TTL still match; a ten-minute wait alone can exceed a five-minute TTL. Resume
preserves a transcript, not a permanently warm KV cache. Do not replace a context-limit handover with unbounded resume.

The installed-CLI resume/fork spike is recorded in [resume-finished-session.md](resume-finished-session.md),
and its results must precede any resume edit in `chain/launch-agent.sh`. It tested a stopped session
immediately, after more than five minutes and after more than one hour, and inspected usage and hooks. On that
version the cache lifetime was one hour, not five minutes; SessionStart hooks ran again on each resume and fork;
and `total_cost_usd` and `--max-budget-usd` both counted the inherited transcript. For questions to ended
agents, require a fork and no live writer. Subtract inherited transcript usage when attributing the fork's new
work. A model switch to answer cheaply would forfeit same-model reuse, so compare its total cost first.
These are hypotheses and prerequisites, not results of an experiment performed for this note.

### Protocol/model selection

The four events now implemented by NF-MUW7E3BY1O7Q are documented in
[the run-log contract](../BATCH.md#82-events) and enforced by `chain/run.mjs` `EVENTS`. Apply the following
policy to that implementation and the supervisor brief:

| Message/work | Cheapest suitable handling |
| --- | --- |
| `question`: assign ID, destination, timeout, enforce one open question | Code in `chain/run.mjs`; a model is unnecessary. Only the program may initiate. |
| `answer`: report unit/PR state, usage, an existing test result or quoted artifact fact | Read artifacts directly first; a cheaper model may format a short evidence-backed answer when code cannot. Keep the question ID, evidence and timeout validation in code. |
| `answer`: explain why an agent chose an implementation, reconcile contradictory evidence | Resume/fork the ended agent if needed; retain the capable model for judgment and compare warm/cold costs. |
| `freeze`: create STOP at the next boundary, acknowledge it | Deterministic code; deciding whether an ambiguous situation warrants a freeze remains program/operator judgment. |
| `decision`: relay an already-made ruling into the handover | Code can copy it; a cheaper model may summarize with evidence checks. Creating a ruling about scope, safety, merge authority or architecture remains with the capable program/operator. |

Keep cheap answering in a separate bounded conversation so it does not replace the main session's model.
Evaluate factual accuracy and escalation rate alongside cost; “bookkeeping” never grants authority to issue a
question, freeze or decision. Polling, health checks and state arithmetic should incur no model call.

## Measurement plan

### Counters and attribution

[backlog/archive/en-muw7do14xe9g.md](../../backlog/archive/en-muw7do14xe9g.md) specified optional cumulative
`unit-end.usage` fields `input`, `cache_creation`, `cache_read`, `output`, plus `cost_usd` and `throttled`. They are
in the event contract now (`EVENTS` in [chain/run.mjs](../../chain/run.mjs); `orbit chain usage` reads them,
[chain/usage.mjs](../../chain/usage.mjs)), and `summary` totals `usage` and `cost_usd`.
[ops/tokens.mjs](../../ops/tokens.mjs) already deduplicates assistant message usage by message ID; its current pane
totals tokens rather than exposing chain cache rates.

Implement aggregation in `chain/run.mjs` once those counters land:

1. Group ordered records by run and `session_id`. Let `U(s,k)` be a session's kth cumulative usage vector.
   For a fresh session `U(s,0)=0`; the unit contribution is `D(s,k)=U(s,k)-U(s,k-1)` component by component.
   The first contribution includes startup/reading/ack overhead. For a resume of an existing session, take
   its pre-launch vector as the baseline. Deduplicate inherited message IDs for forks too.
2. Sum contributions for each unit across attempts. For each launch, sum its contributions, equivalently its
   last vector minus its pre-launch baseline. With today's fresh UUID per launch the last vector suffices.
   Sum each session's last cumulative vector minus its run-entry baseline once for a run;
   **never sum cumulative unit-end snapshots**.
   If resume reuses a session ID across launches, record launch start/end offsets so their intervals do not overlap.
3. Missing usage is unknown, not zero. If an intermediate unit lacks a snapshot, the next delta spans multiple
   units: retain the session total but leave individual unit attribution unavailable. Negative deltas indicate
   a reset or bad attribution and are unavailable until reconciled. A crashed attempt with no `unit-end`, work
   after the final snapshot, supervisor calls and subagents are invisible to these four counters unless
   separately collected. Reconcile their transcript deltas into an accounting sidecar/final snapshot;
   otherwise label totals “through last unit-end” and report
   covered launches / all launches. Do not present successful attempts alone as total run spend.

For a launch or unit's deltas, let `I=input`, `W=cache_creation`, `R=cache_read`, `O=output`:

```text
T = I + W + R
token_hit_rate = R / T
cache_reuse_ratio = R / (R + W)       # secondary metric; excludes ordinary input
run_hit_rate = sum(R) / sum(T)       # weighted; not the mean of unit percentages
```

Zero denominators yield unavailable. These are token-weighted rates, not the fraction of API requests that hit.
Report per-launch totals AND first-request `R/T` from transcript usage; otherwise strong within-session reuse
can hide a completely cold start. Request-hit frequency requires per-request records. OpenAI's cached tokens
are a subset of its total input: an adapter must normalize disjoint `I/W/R` buckets before applying this formula.

For rates `p` (ordinary input dollars/million), `q` (output dollars/million), write multiplier `w`, read multiplier `r`:

```text
uncached_baseline_usd = (p * (I + W + R) + q * O) / 1_000_000
estimated_actual_usd = (p * (I + w * W + r * R) + q * O) / 1_000_000
saving_usd = uncached_baseline_usd - estimated_actual_usd
          = p * ((1 - r) * R - (w - 1) * W) / 1_000_000
saving_pct = saving_usd / uncached_baseline_usd
```

This uncached baseline prices exactly the same token workload; it is distinct from the before-change run.
Output cost cancels in dollar saving, but belongs in the total-cost percentage. Savings can be negative.
For mixed TTLs use `1.25*W5 + 2*W60`, where `W5+W60=W`. The four proposed counters cannot identify that split:
record it from transcript/API usage or hold TTL fixed. Without it report a cost interval, not an exact saving.
For unknown prices show dollars as unavailable; stratify by actual model and price date rather than pricing
an entire mixed-model session using its last model. Include provider modifiers. Subscription results are
API-equivalent estimates, not a claim of reduced subscription fees.

Worked example at the Sonnet 4.6 rates above, with five-minute writes and `r=0.1`:

| Scope | I | W | R | O | Hit rate | Uncached | Estimated actual | Saving |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| First unit snapshot | 10,000 | 20,000 | 70,000 | 2,000 | 70% | $0.330 | $0.156 | $0.174 |
| Second unit delta | 5,000 | 10,000 | 85,000 | 2,000 | 85% | $0.330 | $0.108 | $0.222 |
| Launch total (last snapshot) | 15,000 | 30,000 | 155,000 | 4,000 | 77.5% | $0.660 | $0.264 | $0.396 (60%) |

The second cumulative snapshot is `(15000,30000,155000,4000)`, not its delta. If all writes were one-hour,
the same launch would cost $0.3315 and save $0.3285. For a stable block written once and read `n` times,
break-even is `n > (w-1)/(1-r)`: one reuse pays for five-minute writes; two for one-hour writes at `r=0.1`.
Choosing the longer TTL still requires measuring which expired writes it actually avoids.

### Baseline, experiment and display

Take **the next real run before any prompt, model, TTL or session-policy change** as baseline A. Capture its
current launcher/brief revision, CLI version, actual model, provider/billing mode, TTL split, content hashes,
launch/session/unit IDs, gaps between requests, token vectors, cost estimates, throttling and compactions.
If usage logging has not landed, retain deduplicated transcripts and event timestamps for the same calculation;
do not substitute a dry run or claim an observed hit rate now.

Compare B with only deterministic prefix/order changes, then C with session reuse, then D with cheaper factual
answers. Use matched unit kinds/sizes and at least 20 launches per arm across repeated runs when possible;
report the sample size and range when the next run is smaller. Do not rerun mutations merely to manufacture
paired samples. Split results by first/cold launch, warm successor, recovery, idle gap below five minutes,
five-to-sixty minutes, and above one hour. Hold model/TTL/tool configuration constant for A versus B.

Proposed B targets: at least 80% overall token hit rate; at least 20 percentage points improvement in median
first-request hit rate where A leaves that headroom (otherwise retain A); at least 15% lower estimated cost per
completed comparable unit and 10% lower median end-to-end unit duration. Require no more than 5% p95 duration
regression, no extra failed acceptance checks, and no increase in unapproved actions. These are decision targets,
not vendor promises. Keep a change only when total cost/latency improve; a higher ratio obtained by padding
prompts does not count as success.

Measure unit wall time from `unit-start` to `unit-end`, and startup from `agent-launched` to acknowledgement.
For the end-to-end comparison include startup and recovery time, reporting run elapsed time per completed unit
and launch-to-terminal duration alongside the unit-only timings.
Also record launch-to-first-response time in `chain/launch-agent.sh`; acknowledgement includes file reads and
is not time-to-first-token. Record actual request TTFT in a future engine adapter, if available. Report median
and p95, test/CI/tool wait time and 429 exposure separately so cache prefill gains are not confused with git,
tests, output generation or queue delays. The existing unit timestamps are insufficient for request TTFT.

Add a line to **`chain/run.mjs status`** (and fields to its JSON output), for example:

```text
cache through last unit-end: 77.5% (155k/200k); estimated $0.264 vs $0.660 uncached; saved $0.396; coverage 1/1 launches
```

Follow it with launch/unit rows or a JSON breakdown containing first-request and aggregate rates, elapsed time,
model/TTL and unknowns. This display is proposed, not present today. Keep TOKENS' existing account-limit view;
an optional drill-down in `ops/tokens.mjs` can consume the same aggregation later. Extend
[tests/operator-docs.test.mjs](../../tests/operator-docs.test.mjs) for the note's code claims, and
[tests/run.test.mjs](../../tests/run.test.mjs) with cumulative/delta, resumed/forked, missing-data, mixed-TTL
and worked-example fixtures when implementing the measurement code.
