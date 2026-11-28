# Bounded model routing for factual work: what is eligible, how to measure it, and whether to enable it

Research for RS-MUY1I3Z7S8JQ, inspected **2026-10-08** at revision **dbe97be** (the originating assessment used
eaf7a5e and the task's exploration 3d7c779; two commits since then change what they observed, see "Current
behaviour"). It builds on [program-caching.md](program-caching.md) (RS-MUW7E1HTO828, "the caching research"),
[delivery-evaluation-baseline.md](delivery-evaluation-baseline.md) (RS-MUY1I3NC2TOF, "the delivery baseline") and
[prefix-stability-follow-up.md](prefix-stability-follow-up.md) (RS-MUY1I3VASYM1, "the prefix report"), and reuses
their metrics, attribution rules and cache figures rather than restating them.

Decision: **no evidence, so no change: do not enable a cheaper model for factual answers, and do not build a model
registry or worker interface now.** The work it would route does not occur yet: across every local run and program
log there is not one `question` or `answer` event, so experiment D has no population to measure. Where factual
answers do occur, code reading the artefacts costs nothing and a warm fork at the capable model costs about as much
as a cold cheaper session. The published routing savings are emulated, and three quarters of the largest one come
from a price relation Orbit's current model does not have. The bounded experiment below is what would change the
decision, and it needs the operator's grant.

Nothing here changes runtime, templates, schema, grant or model policy, launches anything, makes a paid request or
mints anything. Each statement is marked **observed** (a repository path at dbe97be, a local run record, or a dated
primary source), **inferred** (drawn from observations), or **proposed** (nobody has built it; never shipped
behaviour). Source keys resolve in [Sources](#sources).

## Questions

1. Which of Orbit's factual work could a cheaper model do without taking authority it must not have, and how does
   code-only handling compare with a separate bounded session and with choosing the model at session start?
2. How should a model and brief be compared against the delivery baseline's outcomes and the prefix report's cache
   costs, so that accuracy, escalation, repair, latency and cold-cache penalties are all counted?
3. On the evidence available now, should routing be enabled, disabled, or left unproven, and what bounded
   experiment would decide it?

## Current behaviour (observed, dbe97be)

What already selects a model in Orbit, and what does not. Each row is paired with a check in "Repository claim
checks".

| Mechanism | Where | What it decides | Basis |
|---|---|---|---|
| Plan engine: `engine.provider` (`claude`, default, or `codex`), `engine.model`, `engine.reasoning_effort` (Codex only) | chain/plan-check.mjs:140-201, :276 [R1] | the model of every unit agent of a run, fixed in the plan snapshot, recovery agents included | the plan author; session-start, per run |
| `chain.supervisorModel` (default `opus`), `chain.programModel` (default the supervisor's) | chain/plan-check.mjs:50-51; chain/program-start.mjs:107; chain/program-runtime.mjs:244 [R2] | the run supervisor's and the program boundary session's model | project config; session-start |
| `models.prefer` from `orbit chain headroom` | chain/headroom.mjs:233-251, `modelAdvice` [R3] | advice to name the other provider in the **next** plan when one account nears `claudeWarnPct`/`codexWarnPct`; null below threshold | account quota, not task quality |
| Admission by the chosen provider's headroom | chain/ready.mjs:133, :304 (`judgeHeadroom` with `provider`) [R3] | whether a lane may start; Claude warnings do not refuse a Codex lane | quota |
| `program ask` fork | chain/program.mjs:482-512; chain/transports/run-dir.mjs:59-72 [R4] | answers a question to an ended agent by forking its transcript **at the plan's engine model**, no tools, no MCP, `--max-budget-usd` | fixed: the agent's own model; Codex returns `unavailable` |
| Shedding | docs/PROGRAM.md:774-777, :1556 [R5] | never downgrades a lane's model or effort | settled |
| Cheaper model for a factual `answer` | docs/PROGRAM.md:1340-1348, :1577, :1583 [R5] | allowed by design in a separate bounded conversation, measured in experiment D | **not implemented**: no code path takes a cheaper model; enabling it is "open for the operator, after baseline A" |

The task's exploration (at 3d7c779) recorded that "the engine block accepts only `model`" and that "batch workers
explicitly launch `claude -p`". Both are now out of date: 5e9270e (2026-10-08) added `engine.provider` and a Codex
launcher path (chain/launch-agent.sh:115-121), and 40ae32e added the five-minute/one-hour split and first-request
counters to chain/usage.mjs. Its other observations still hold: dispatch eligibility is `handOut` in
ops/hand_out.mjs (operator ownership, unmet dependencies, holds) [R6]; chain/usage.mjs prices each message from
chain/prices.json and makes the cost null for a model the table lacks [R7]; and no inference client exists: every
model call is a `claude` or `codex` CLI process.

So Orbit today has **quota steering and session-start choice by configuration**, and **no routing by demonstrated
task quality**. These are different things: `models.prefer` moves work to where there is room, whatever the work
is; quality routing would move a kind of work to a model shown to do it acceptably.

## Eligible work

### Three classes (proposed classification, examples observed)

| Class | Examples in Orbit today | Expected handling | Authority |
|---|---|---|---|
| **Artefact lookup**: the answer is a field of a record | a unit's PR number and merge commit (`unit-end`), its CI conclusion (`unit-accepted`), a task's status and criteria (`backlog_cli show --json`), usage and cost (`orbit chain usage`), headroom, the open-question rule | **code only.** Deterministic readers already exist for each; no model call. A question that code can answer is answered by code or not at all | none taken: reading |
| **Factual summarisation**: the answer is in supplied artefacts but needs wording | "what did unit 2 find?" from its cursor and `found` list; "which criteria are still open and why?" from a task file and PR body; relaying an existing `decision` into a handover | code assembles the evidence bundle; **a cheaper model may phrase it in a separate bounded session**, every claim cited to the bundle and checked against it in code; the question id, evidence and timeout stay in code (docs/PROGRAM.md:1340-1348) | none: the summary is an `answer`, never a `question`, `freeze` or `decision` |
| **Judgement or escalation**: the answer depends on reasoning not in any record, or creates a ruling | why an agent chose an implementation; reconciling contradictory evidence; whether a situation warrants a freeze; scope, safety, merge authority, architecture; a re-plan; a grant term | **the capable model**: the boundary session, a `program ask` fork of the ended agent at its own model, or the operator. A route with no class is product | kept by the program and operator; bookkeeping never grants it |

Two rules hold across the classes (observed in the settled design, docs/PROGRAM.md:1340-1348, :1577):

- **Authority does not move with the model.** Questions, freezes, scope decisions and grants are issued only by
  the program or the operator, whatever answered the factual part. A cheaper session's output is evidence for the
  capable session to accept or reject, not an action.
- **Uncertain class means the capable path.** An answer the cheaper session cannot ground in the bundle, or a
  question whose class code cannot establish, escalates to the capable path; it is never guessed. Backlog types
  (`CH`, `BF`, `DO`) are too coarse to establish eligibility, as the task's exploration says; the operation and its
  evidence bundle are what classify it.

### Three ways to apply a cheaper model, compared (inferred, from the cache figures)

| Handling | What it costs | What it risks | Fits |
|---|---|---|---|
| **Code only** | nothing per answer; engineering once per reader | none beyond the reader's own bugs; cannot phrase or reconcile | artefact lookup, always first |
| **Separate bounded session** (a side lane: a new conversation given only the bundle) | a cold start on the cheaper model, about $0.05 to $0.07 per answer at Haiku 4.5's table rates with a CLI-sized prefix (Evaluation) | a wrong but well-formed answer; a missed escalation | factual summarisation, if D shows it accurate |
| **Session-start routing** (choose a cheaper model for a whole session: a plan's `engine.model`, `supervisorModel`, `programModel`) | cheaper on every request of the session | every judgement in the session goes to the cheaper model too, including the ones that create rulings | sessions whose work is all of one class; no such Orbit session is known |

**A running reasoning conversation is not downgraded by default.** This is settled policy (docs/PROGRAM.md:777,
:1556) and it is also the cheaper course: a model switch discards the cache, which is model-scoped [P1, P2], so the
new model must rewrite the whole carried context before it saves anything. With unit 1's context at `unit-end`
(about 136,700 tokens) and its rate of about 660 output tokens per request, switching a live unit from Opus 5.5 to
Sonnet 5.5 costs about $0.55 to rewrite the context at the one-hour write rate and saves about $0.0066 per later
request, since both read cache at $0.20 per million and only output is cheaper: about 83 requests to pay back,
against 44 to 54 in a whole unit. To Haiku 4.5 it pays back in about 12 requests, at a quality cost nobody has
measured. Session-start routing avoids the rewrite but, for a unit agent, puts judgement on the cheaper model. A
separate bounded session leaves the running conversation and its cache alone, which is why the settled design
chose it.

### What the operator's open-weight question adds (recorded 2026-10-08, not rechecked)

The task records an exploration of delegating low-complexity work to open-weight models, hosted or on rented GPUs,
through a proposed `orbit models` registry and a bounded worker. That interface is **proposed, not shipped**. Its
dated external facts (Anthropic does not support Claude Code routed to non-Claude models; Claude Code speaks
Anthropic Messages and Codex's custom provider speaks Responses; listed prices for a hosted open-weight model and an
A100 hour) are kept in the task file and were not rechecked here, because the recommendation below does not depend
on them: the question it answers comes before any backend choice. A bounded factual session is the smallest
version of that worker, with the evidence bundle as its fixed input and a cited answer as its structured output; if
D finds no Claude model below the capable one accurate enough on Orbit's factual work, a cheaper backend is the
next question, not the first.

## Evaluation

Everything in this section is **proposed**, except the figures marked observed.

### What exists to compare against (observed)

- **Outcomes** (the delivery baseline): accepted units, `first_pass_share` over accepted units, settled cost per
  accepted unit, escalations by class and outcome, with coverage beside every rate [R8].
- **Cache costs** (the prefix report): every fresh Opus 5.5 session's first request reads 12,029 tokens and writes
  about 19,000; launch to ack costs about $0.26; all main-conversation writes are one-hour; a model switch discards
  the cache [R9, P2].
- **Program 2026-10-08-1 so far** (local records, event fields only): two units accepted (PR #106 at 66c9769, $2.70;
  PR #110 at 652884a, $3.26; each a session's cumulative `unit-end` estimate); two program boundary sessions ($1.04
  and $0.55); **zero `question`, `answer`, `freeze` or `decision` events**, in this program and in all six earlier
  batch runs [L1].
- **Volume of the work in scope: none observed.** The settled design anticipates factual answers to questions
  from the program; none has been asked. Experiment D's population is empty.

### Cost of one factual answer by handling (inferred; table rates of 2026-10-06)

Rates from chain/prices.json (USD per million: Opus 5.5 input 4, one-hour write 8, read 0.20, output 20; Haiku 4.5
input 1, one-hour write 2, five-minute write 1.25, read 0.10, output 5) [R7]. These are API-equivalent estimates,
not money spent or saved (the delivery baseline's rule). A CLI session's own prefix is taken as about 31,000
tokens, the first request's R + W in the prefix report, plus a 5,000-token evidence bundle.

| Handling | Prefill | Output (500 tokens) | About |
|---|---|---|---|
| Code reads the artefact | — | — | $0 |
| Bounded Haiku 4.5 session, cold, five-minute write | 36,000 at $1.25 | $0.0025 | $0.048 |
| Bounded Haiku 4.5 session, cold, one-hour write | 36,000 at $2 | $0.0025 | $0.074 |
| Fresh Opus 5.5 session, cold | 36,000 at $8 | $0.010 | $0.30 |
| `program ask` fork at Opus 5.5, inherited context 136,700, cache warm | read at $0.20 | $0.010 | $0.037 |
| The same fork, cache cold or keyed differently | written at $8 | $0.010 | $1.10 |

Two things follow. A warm fork at the capable model costs about what a cold cheaper session does, so "cheaper
model" saves money only against cold paths. And whether the fork is warm is not known: it runs with `--tools ''`
and an empty MCP configuration (chain/transports/run-dir.mjs:68-70), and tools sit at the start of the cached
prefix [P1, P2], so a fork may miss the agent's cache even within the hour (inferred). The first real `answer`
event's `cost_usd`, and its fork's first-request counters (now read by chain/usage.mjs), settle that at no extra
cost.

### Emulated, benchmark and observed evidence, kept apart

| Source | Kind | What it reports (read 2026-10-08) | What transfers to Orbit |
|---|---|---|---|
| Kwartler, Aqrawi, Abbasi, "Harness Tokenomics: A Router for the Enterprise Agentic Control Plane", arXiv 2609.28919v2, 26 September 2026 [E1] | **emulation**: 46 authored conversations, 109 turns, Monte Carlo variants from about 10,000 public Claude Code sessions; list prices of 21 September 2026; no live deployment | 13 to 21 percent of model spend for a 10,000-seat population; about three quarters of the saving from a long-session crossover where Fable 5.1's cache reads make it cheaper than Opus 5; side lanes about a fifth; 12.5 percent false downgrades among routed turns; saving 3.1 percent without Fable 5.1 | the method: session-start choice, side lanes, a payback rule for mid-task switches, holding when unsure. **Not** the savings: Orbit runs Opus 5.5, whose read rate ($0.20) is below Fable 5.1's ($0.25) in chain/prices.json, so the dominant crossover does not exist here (inferred) |
| Lysandre, Habib, Cuenca, "Is it agentic enough? Benchmarking open models on your own tooling", Hugging Face blog, 18 June 2026 [E2] | **benchmark**: deterministic tasks with exact-match grading, tool-access tiers, open models from 4B to frontier-size | an added affordance (a CLI plus skill documentation) helped large models and hurt small ones; one 14B model fell from all to none correct on one task when given the skill | the brief is part of the treatment: guidance written for the capable model must be tested with the cheaper one, not assumed. No figure transfers |
| Program 2026-10-08-1 and earlier runs [L1] | **observed** | no factual question asked; $2.70 and $3.26 per accepted unit (session estimates); boundary sessions $0.55 to $1.04 | the addressable spend is near zero today |

### Comparison design: model × brief, against the capable path

Arms are pairs of a model and a brief, each against the capable path on the same cases:

- **A0** code reader alone (abstains when it cannot answer);
- **A1** capable model (`program ask` fork, or a fresh Opus 5.5 bounded session where no agent transcript exists);
- **D1** cheaper model with the bundle and a minimal brief (the question, the bundle, "cite or abstain");
- **D2** the same cheaper model with Orbit's full guidance (the briefs the capable session reads), to test E2's
  finding that guidance which helps a strong model can hurt a weak one.

Cases: 30 to 50 factual questions built from accepted units' artefacts (cursor, PR body, `unit-end`, task file),
each with a reference answer and its evidence lines; a third are judgement questions dressed as factual (the right
outcome is escalation) and a fifth have no answer in the bundle (the right outcome is abstention). Hold a third of
the cases out of any brief change, as the delivery baseline's holdout does.

Measures, per arm, with sample size and coverage beside each rate:

| Measure | Definition |
|---|---|
| Accuracy | correct answers over answered cases, every claim checked against the bundle in code (string or field match on the cited lines) and a sample by the operator |
| Incorrect acceptance | wrong answers the capable session or checker accepted: the cost that matters most |
| Abstention and escalation, both ways | missed (answered a judgement or no-answer case) and unnecessary (escalated a factual case), as the delivery baseline's C9 to C12 score escalation |
| Repair and retry cost | the capable path's cost to correct or redo a rejected answer, charged to the cheaper arm |
| Latency | question to `answer`, and launch to first token |
| Cold-cache penalty | first-request I, W, R and the five-minute/one-hour split of every session, from chain/usage.mjs's `first_request` |
| Cost per accepted answer | all spend, including retries, escalations and repairs, over answers accepted, never token price alone |

Decision rule (proposed): enable a cheaper arm for a question kind only if its incorrect acceptance is no worse
than A1's on the holdout, missed escalations are zero, and its cost per accepted answer, repairs included, is at
least 15 percent below A1's (the settled cost target). Otherwise keep A0 then A1.

## Recommendation

1. **Not enabled: no evidence.** Leave the settled row "open for the operator, after baseline A"
   (docs/PROGRAM.md:1583) open. No question of the eligible kind has been asked, so neither enabling nor disabling
   it can be shown to matter. Effort: none. Owner: the operator.
2. **Disabled for running conversations**, as already settled: no automatic downgrade of a unit agent, supervisor or
   boundary session mid-session. The payback arithmetic above agrees with the policy. Effort: none.
3. **Code first, unchanged.** Artefact lookups stay deterministic. Where a future `answer` is needed, the existing
   readers (`unit-end`, `orbit chain usage`, `backlog_cli show --json`, the cursor) are the first tier, as
   docs/PROGRAM.md:846-849 already orders it.
4. **No registry, worker interface, open-weight backend, GPU rental or provider purchase.** The proposed
   `orbit models` interface and bounded worker in the task's exploration wait for evidence that a factual-work
   population exists and that a Claude model below the capable one fails on it. Effort if pursued: large. Owner:
   the operator.
5. **Bounded future experiment D (proposed, needs a grant naming it).** Trigger: a program has logged at least 20
   factual `answer` events, or the operator wants the offline version below. Caps: $10 total, $0.25 per answer, one
   attempt per case per arm, 120 seconds per answer, one session at a time, Claude models only (Haiku 4.5 and Sonnet
   5.5 against Opus 5.5), no tools in the answering session. Fallbacks: a timeout, an over-budget stop, a missing
   citation or a failed check yields `escalate` to A1, never a guessed answer; an unavailable model yields A1.
   Offline first: the cases are built from existing artefacts and answered outside any live run, so no delivery is
   affected. Effort: small to medium. Owner: the operator (grant), then an agent (cases and scoring).
6. **Free evidence first.** The first real `program ask` gives the fork's cold-or-warm cost with no new spend: read
   its `answer.cost_usd` and first-request counters. If a fork at the capable model is warm and cheap, D's case
   shrinks further.

Candidate follow-ups for the operator to mint (this run mints nothing): a `program status` count of `answer` events
by `via` and outcome, so the population D needs is visible; and recording the fork's first-request counters on the
`answer` event. Each is small.

The recommendation follows from the evidence: the eligible work has no observed volume (L1), its cheapest handling
is code, which already exists (Current behaviour), a cold cheaper session is no cheaper than a warm capable fork
(cost table), and the external savings are emulated and rest on a price relation Orbit lacks (E1).

## Repository claim checks

These read-only checks pair the report's claims about current behaviour with their source or an existing fixture.
They establish current behaviour, not live-model effectiveness. Results are from 2026-10-08 at dbe97be.

```sh
# The plan engine selects provider (claude default, or codex), model and Codex reasoning effort.
grep -qF 'v.block("engine", fm.engine, ["provider", "model", "reasoning_effort"], false)' chain/plan-check.mjs &&
  grep -qF "v.oneOf('engine.provider', provider, ['claude', 'codex']);" chain/plan-check.mjs
# Supervisor and program models are config, defaulting to opus.
grep -qF "programModel: c.programModel ?? c.supervisorModel ?? 'opus'," chain/plan-check.mjs
# The launcher has a Codex path and a Claude path; the Claude path passes --model.
grep -qF 'if [ "$PROVIDER" = codex ]; then' chain/launch-agent.sh &&
  grep -qF -- '-p --session-id "$SESSION" --model "$MODEL" --dangerously-skip-permissions' chain/launch-agent.sh
# models.prefer is quota advice, null below the selected provider's warn threshold.
grep -qF 'if (selected && (selected.pct === null || selected.pct < threshold)) prefer = null;' chain/headroom.mjs
# program ask forks at the plan's engine, without tools, and refuses non-Claude engines.
grep -qF 'transport.resume({ engine: ctx.plan.engine' chain/program.mjs &&
  grep -qF "'--max-budget-usd', String(budgetUsd), '--tools', ''," chain/transports/run-dir.mjs &&
  grep -qF "has no resume capability" chain/transports/run-dir.mjs
# Dispatch eligibility refuses operator-owned tasks and unmet dependencies.
grep -qF "if (row.owner === operator) add('owned_by_operator'" ops/hand_out.mjs &&
  grep -qF "filter((d) => statusOf(d) !== 'DONE')" ops/hand_out.mjs
# Usage prices by model and returns null for an unknown one; it now reports first-request counters.
grep -qF 'if (!p || speed !== "standard" || cost === null) { cost = null; continue; }' chain/usage.mjs &&
  grep -qF 'first_request: first?.ttl ? counters(first) : null' chain/usage.mjs
# The rates used in the cost table.
node -e 'const m=require("./chain/prices.json").models,o=m["claude-opus-5-5"],s=m["claude-sonnet-5-5"],h=m["claude-haiku-4-5"],f=m["claude-fable-5-1"];process.exit(o.cache_write_1h===8&&o.cache_read===0.2&&s.cache_read===0.2&&s.output===10&&h.cache_write_1h===2&&h.cache_write_5m===1.25&&h.cache_read===0.1&&f.cache_read>o.cache_read?0:1)'
# No code path takes a cheaper model for an answer: model names in chain/ only in validation, engine naming and
# the provider's usage-limit message pattern.
! grep -rn -i -E 'haiku|sonnet' chain --include='*.mjs' --include='*.sh' | grep -v -E 'plan-check.mjs:196:|run-dir.mjs:62:|usage-limit.mjs:25:'
# The settled rows: no downgrade, cheaper factual answers in a bounded conversation, enabling open after baseline A.
grep -qF "never downgrade a lane's model or effort" docs/PROGRAM.md &&
  grep -qF 'An `answer` of fact may use a cheaper model in a bounded conversation' docs/PROGRAM.md &&
  grep -qF 'Whether the cheaper model for factual answers is enabled for Orbit' docs/PROGRAM.md
# The fixtures for usage accounting, plan limits, plan validation and headroom.
node --test tests/chain-usage.test.mjs tests/plan-limits.test.mjs tests/plan-check.test.mjs tests/headroom.test.mjs
```

| Claim | Check | Result | Limitation |
|---|---|---|---|
| Unit agents' model and provider are chosen per plan at session start | the plan-check greps; tests/plan-check.test.mjs (provider, model and effort validation) | hold | a plan author's choice, not a quality route |
| The exploration's "engine accepts only `model`" and "workers launch `claude -p`" are out of date | the plan-check and launcher greps; `git log 3d7c779..dbe97be` lists 5e9270e | hold | — |
| Supervisor and program sessions have their own configured model | the `programModel` grep | holds | no run has set a non-default value |
| `models.prefer` is quota steering | the headroom grep; tests/headroom.test.mjs | holds | readings are the accounts', not task quality |
| `program ask` forks at the agent's own model, toolless, Claude only | the program and run-dir greps | hold | whether the toolless fork hits the agent's cache is untested |
| Dispatch eligibility comes before any model choice | the hand_out greps | hold | — |
| Unknown-model cost is null; first-request counters are read | the usage greps; tests/chain-usage.test.mjs | hold | Codex cost is null by design |
| The cost table's rates | the prices.json check | holds | list rates as of 2026-10-06, not a bill; not rechecked against the pricing page |
| No cheaper-model answer path exists | the negative grep over chain/ | holds | a configured `engine.model` could name a cheaper model for a whole run; that is session-start choice |
| The settled rows this report leaves standing | the PROGRAM.md greps | hold | — |
| Fixture suites | the `node --test` line above | 78 tests pass, 0 fail | stub readings and figures: they fix validation and arithmetic, not model quality |
| AC4's own suites | `node --test tests/chain-usage.test.mjs tests/plan-limits.test.mjs` | pass | as above |
| No factual question has been asked | local run and program logs, event names counted | 0 `question`, 0 `answer` in seven run logs and one program log | local machine only; not committed |
| The external figures | E1 and E2 read on 2026-10-08 | as tabled | E1 is emulation; E2 is a benchmark on other tasks; neither measures Orbit |

A reviewer should check that the recommendation follows from the evidence: the routing the settled design allows
has no observed work to route (L1), the classes that do exist are already served by code or reserved for the capable
model (Eligible work), the cheaper session's advantage disappears against a warm capable fork (cost table), and the
external savings do not transfer (E1). The experiment is therefore deferred to a trigger, capped and fallback-safe.

## Sources

- **L1 — local run records (observed, read-only, 2026-10-08):** event names and fields of the seven run logs and
  program 2026-10-08-1's log under the repository's ignored `.orbit/` directory; no transcript text.
- **R1 —** chain/plan-check.mjs:128-201 and :265-277 at dbe97be (the plan schema's engine block and snapshot);
  docs/PROGRAM.md, "Unit execution provider".
- **R2 —** chain/plan-check.mjs:37-51, chain/program-start.mjs:107, chain/program-runtime.mjs:244 at dbe97be.
- **R3 —** chain/headroom.mjs:46-51, :233-251 and :280-305; chain/ready.mjs:133 and :302-305 at dbe97be.
- **R4 —** chain/program.mjs:480-512 and :533; chain/transports/run-dir.mjs:55-80 at dbe97be.
- **R5 —** docs/PROGRAM.md:774-777, :846-849, :1335-1348, :1556, :1577 and :1583 at dbe97be.
- **R6 —** ops/hand_out.mjs:21-45 at dbe97be.
- **R7 —** chain/usage.mjs:1-90 and chain/prices.json at dbe97be (rates as of 2026-10-06).
- **R8 —** docs/research/delivery-evaluation-baseline.md, "What each metric means" and "The cases".
- **R9 —** docs/research/prefix-stability-follow-up.md, "Baseline availability" and "Why the cache rate alone decides
  nothing"; docs/research/program-caching.md, "Protocol/model selection".
- **E1 — emulation:** T. Kwartler, A. Aqrawi, A. Abbasi, [Harness Tokenomics: A Router for the Enterprise Agentic
  Control Plane](https://arxiv.org/html/2609.28919v2), arXiv 2609.28919v2 (v1 24 September, v2 26 September 2026),
  read 2026-10-08.
- **E2 — benchmark:** Lysandre, N. Habib, P. Cuenca, [Is it agentic enough? Benchmarking open models on your own
  tooling](https://huggingface.co/blog/is-it-agentic-enough), Hugging Face blog, 18 June 2026, read 2026-10-08.
- **P1 — provider fact:** [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching),
  as checked by the prefix report on 2026-10-08: tools, system, messages order; caches are per model.
- **P2 — provider fact:** [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching), as
  checked by the prefix report on 2026-10-08: model, MCP and plugin changes invalidate the cache.
