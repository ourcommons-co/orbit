# Prefix stability and session reuse: what baseline A allows, and what to test next

Research for RS-MUY1I3VASYM1, inspected **2026-10-08** at revision **66c9769** (the originating assessment used
eaf7a5e; `git log eaf7a5e..66c9769` touches none of chain/run.mjs, chain/launch-agent.sh, chain/usage.mjs,
chain/start.mjs, chain/prices.json or the two briefs, so its code observations still hold; line numbers below are
66c9769's). It follows [program-caching.md](program-caching.md) (RS-MUW7E1HTO828, "the caching research") and
[delivery-evaluation-baseline.md](delivery-evaluation-baseline.md) (RS-MUY1I3NC2TOF, "the delivery baseline"), and
reuses their attribution arithmetic and baseline A checklist rather than restating them.

Decision: **no change now, and do not fund the prefix-order edit as specified.** The first two launches of program
2026-10-08-1 already show what the caching research could only predict: every fresh agent session reads the same
12,029-token prefix from cache on its first request and writes about 19,000 more, because the CLI's own project
context and startup git snapshot sit before Orbit's handover and change at every merge. The handover is about 1.6 KB
of that. Even a perfect cross-session prefix would save at most about 5 to 9 percent of a unit's API-equivalent
cost, below the settled 15 percent target. Session reuse is the larger and less obvious lever, and on the current
model the cheaper direction may be the opposite of "keep the session warm". Both need baseline A to finish first.

Nothing here changes runtime, templates, schema, grant or model policy, launches anything or mints anything. Each
statement is marked **observed** (a repository path at 66c9769, a local run record, or a dated primary source),
**inferred** (drawn from observations), or **proposed** (nobody has built it; never shipped behaviour). Source keys
resolve in [Sources](#sources).

## Questions

1. What baseline A evidence exists now, with which launcher, brief, model, CLI, TTL and billing settings, and what
   is still unknown?
2. How must a prefix-order comparison and a session-reuse comparison be run separately, and attributed, so that
   their effects can be told apart from each other and from everything else that moves?
3. What does the existing evidence say about total consumption per accepted unit, and against the settled decision
   targets, is either change worth an experiment?

## Baseline availability

### What was inspected, and how

This run's and program 2026-10-08-1's local records under the repository's ignored `.orbit/` directory: event
fields of `log.jsonl`, `run.json`'s hashes, and SHA-256 of the two rendered handovers and the authorisation. For the
two agent sessions of this run, the per-request `usage` objects (token counts, timestamps, model, CLI version) were
read from their transcripts with a short script that applies chain/usage.mjs's rule (each message id once, synthetic
messages skipped). **No message text was read or reproduced**, and no session id, process id or machine path is
given here. [L1, L2]

Agent decision (2026-10-08, yolo): read the usage fields of this run's own two agent transcripts, not their text.
Why: AC1 asks for first-request and TTL counters, which no event records, and `orbit chain usage` already reads the
same fields from the same files. Alternatives: event fields only (no first-request or TTL evidence; the delivery
baseline's choice, made before any program run existed); full transcripts (excluded by the task's privacy rule).

### Inventory (observed, 2026-10-08)

Program 2026-10-08-1 is the first program run, and it started before any prompt, brief order, model, TTL or session
policy change, so its member runs are baseline A's source, as the delivery baseline set out. At inspection it has
one run and two agent launches.

| Item | Unit 1 launch (`delivery-baseline`) | Unit 2 launch (`prefix-caching`, this unit) |
|---|---|---|
| Base revision at launch | 4c7ddb9 | 66c9769 (unit 1's merge) |
| chain/launch-agent.sh, chain/run.mjs SHA-256 (first 12) | 569f4079d308, cdd0038db189 | the same |
| chain/briefs/AGENT.md, chain/briefs/BACKLOG-UNIT.md | 1a7a1d5e4147, c61ba390d53b | the same |
| Plan (`run.json` `plan_sha256`), authorisation.md | 36f42deeb9a5, a56251b31227 | the same |
| Cursor | absent at 4c7ddb9 | 0be799405245 |
| Handover | c0b0751b1d79 (1,517 bytes) | 9108267277f7 (1,710 bytes); differs from line 1 (`unit 1` / `unit 2`) |
| Model (`agent-launched`; transcript) | claude-opus-5-5[1m]; claude-opus-5-5 | the same |
| CLI version (transcript; not in any event) | 2.1.285 | 2.1.285 |
| Budget, subagent and process caps | $50 from the plan; caps from preflight, not logged per launch | the same |
| TTL of main-conversation writes | all one-hour (`ephemeral_1h` 129,235; `ephemeral_5m` 0) | all one-hour so far |
| Billing mode | not recorded | not recorded |
| Requests (deduplicated) | 58 in the session; 54 to `unit-end` | in progress |
| First request: I / W / R | 2 / 18,961 / 12,029 | 2 / 18,964 / 12,029 |
| First-request hit rate R/(I+W+R) | 38.8 % | 38.8 % |
| Launch to ack: requests, W, R, API-equivalent cost | 4, 27,973, 111,470, $0.262 | 2, 29,305, 43,022, $0.261 |
| `unit-end` cumulative usage (I, W, R, O), cost | 108, 124,715, 4,909,639, 35,774; $2.696 | not yet logged |
| Whole session from transcript (I, W, R, O), cost | 116, 129,235, 5,463,462, 37,794; $2.883 | in progress |
| Aggregate hit rate at `unit-end` | 97.5 % | — |
| Context at `unit-end`; `context` event | 136,746 tokens; 13.8 % | — |
| Request gaps over 5 min / over 1 h (longest) | 3 / 0 (603 s) | 1 / 0 (603 s) so far |
| Case | cold (first launch of the run) | cold successor after a forced handover |
| Outcome | PR #106 merged by the run; `found` listed one item | in progress |

Costs are API-list-price estimates from chain/prices.json at Opus 5.5's rates ($4 input, $8 one-hour write, $0.20
read, $20 output per million; 2026-10-06, rechecked against the pricing page on 2026-10-08), the same rule as
chain/usage.mjs. They are not money spent or saved. [R1, R2, P1]

### What the inventory shows (inferred)

- **The cross-session hit stops at a fixed point.** Both first requests read exactly 12,029 tokens and wrote about
  18,960. The launcher, both briefs, the plan and the grant were byte-identical between the launches; the base
  commit, the cursor and the handover were not. Claude Code's documentation says the request opens with tools and
  system prompt, then project context, and that sequential sessions share a prefix only when the startup git
  snapshot (branch and recent commits) matches [P2]. Every unit of a run merges a commit and the launcher pulls the
  base before launching [R3], so each successor's snapshot differs. Where exactly the 12,029-token boundary falls
  cannot be read from counters; the consistent value and the documented layering make it most likely the end of
  the tools and system prompt, before project context.
- **Orbit's handover is a small part of what is rewritten.** About 1.6 KB, a few hundred tokens of the roughly
  19,000 written on the first request; the rest is context the CLI assembles before it (project instructions,
  memory, hook output, the environment and git announcement). Reordering the handover cannot reach the bytes before
  it, and the handover is one user message, so a hit inside it would also need the CLI to place a breakpoint in the
  middle of that message, which it does not document. [P2, R4]
- **The one-hour TTL is in effect.** All main-conversation writes were one-hour. The launcher sets no TTL variable
  (no `PROMPT_CACHE` or `FORCE_PROMPT_CACHING` anywhere in chain/, ops/, bin/ or plugin/), and Claude Code's default
  is one hour on a subscription within plan usage and five minutes on an API key or usage credits [P2]. That is
  consistent with a subscription, but user-level settings were not inspected, so the billing mode stays unknown.
  The same table means the TTL would **drop to five minutes mid-run** if the account crossed into usage credits.
- **Snapshots miss the session tail.** Unit 1's session went on after its `unit-end` (context reading, handover,
  four requests): $0.187, 6.5 percent of the whole session, invisible to the run log, as the caching research
  warned for "work after the final snapshot". [R5]
- **Startup costs about a quarter dollar per cold session**, about 10 percent of unit 1. The gate's
  `boundary-pending` hold (about 14 of the 15 minutes from unit 2's launch to its `unit-start`) is program wait, not prefill.

### Unknowns, and how each is closed

| Unknown | Why it matters | Bounded next step |
|---|---|---|
| Billing mode, and whether usage credits were drawn | sets the TTL bucket and what a cost estimate means | the operator notes it per account (delivery baseline checklist) |
| Where the 12,029-token boundary falls | decides whether anything Orbit controls lies before the first miss | read the first-request counters of the first **recovery** launch, or of two launches with no merge between them (same snapshot): if R rises to about 31,000 the snapshot is the divergence; no paid run needed |
| Five-minute vs one-hour split per unit | `unit-end.usage` has four counters, no split [R2, R6] | read from transcripts at capture, as here |
| Supervisor and program boundary-session spend | overhead per accepted unit | `boundary-ended.cost_usd` when logged; supervisor cost is not recorded (delivery baseline) |
| Warm-successor and recovery cases | only cold cases exist so far | they occur naturally in the program's later runs; capture them, do not induce them |
| Subagent requests | five-minute TTL by default, own prefix [P2] | counted in the session total by chain/usage.mjs; split them out at capture |

Baseline A is therefore **partly available**: two cold launches, one finished unit, docs work only. That is enough
to bound the prefix-order lever (below), and not enough for any comparison. The capture protocol is the delivery
baseline's "Baseline A capture checklist", plus these fields for this question, each read from the per-request
usage of every agent session when the program ends:

- the first request's I, W, R and its five-minute/one-hour split; the launch-to-ack and launch-to-`unit-start`
  vectors; the whole-session vector beside the last `unit-end` vector;
- request count, context size at each `unit-end`, inter-request gaps bucketed under 5 minutes, 5 to 60, over 60;
- CLI version, effort level, fast mode off, MCP and plugin set unchanged (each changes the cache key [P2]);
- the case of each launch (cold first, cold successor after `handover`, recovery, warm continuation) and the
  boundary decision and reason that produced it (`continue`, `handover`, `handover` for `found`/`routed`/`minted`).

No optimisation claim or prompt change precedes this capture.

## Experiment and attribution

Everything in this section is **proposed**.

### Two comparisons, run separately

**B, prefix order, against A.** Hold the CLI version, model, effort, TTL bucket, billing mode, tool and plugin set,
working directory, plan kind and session policy (`handover.pct` and the program's forced handovers) as in A. Vary
only what precedes Orbit's per-unit state in the first request. As the inventory shows, Orbit's handover order is
nearly all of what Orbit controls there, and it sits after the first miss, so B as the caching research specified
it (stable instructions first, run and unit last; reading list reordered) is expected to change the first-request
hit by about zero. A B arm is worth defining only if the unknown above resolves the other way: if two same-snapshot
launches read far more than 12,029, the divergence is Orbit's, and B becomes the handover reorder plus deterministic
assembly of the briefs' contents into the prompt, measured on first-request R/(I+W+R) and launch-to-ack cost.

**C, session reuse, against A.** Hold everything above, including the handover text, and vary only whether a unit
starts in a new session or continues in the live one. Orbit already has both paths: AGENT.md's boundary returns
`continue` below `handover.pct` (60 in this plan) [R7], and a program member run hands over after any unit whose
`unit-end` lists `found`, `routed` or `minted` (`handoverReason`, chain/run.mjs:344-348) [R8]. Unit 1 handed over
at 13.8 percent for that reason. The arms are therefore "continue unless context exceeds the threshold" against
"fresh session per unit", on the same units; resuming a stopped session at a boundary is a third arm only after the
resume spike's caveats (SessionStart hooks run again; budget and cost count the inherited transcript) [R9].

Run B and C on separate sets of runs, never together, and never alongside the cheaper-model experiment (D in the
caching research; RS-MUY1I3Z7S8JQ), since a model change discards the cache [P2].

### Why the file-read order proves nothing about the serialized prefix

The reading list (chain/run.mjs:300-305) names paths in an order; it is an instruction, not the request. What the
API caches is the serialized request: the CLI's tools and system prompt, its project context and git snapshot, the
handover message, then each assistant turn with its generated tool calls and the tool results. Two agents that read
the same files in the same order still differ in everything before the first read (the snapshot, the handover's
unit number) and in what they generate between reads (ids, read ranges, commentary). Only the counters of the
actual requests show where a prefix matched. The inventory is the example: identical briefs at identical paths,
and the match still stopped at 12,029 tokens. [R4, P2, P3]

### Why the cache rate alone decides nothing

A's unit 1 already reads 97.5 percent of its input from cache, above the settled 80 percent target, because one
long session rereads its own history on every request. A higher rate can come with a higher bill: a continued
session rereads everything carried from earlier units on every request. With carried context C, request count n,
startup writes S, and Opus 5.5's one-hour write and read multipliers w = 2 and r = 0.05, continuing costs about
`n * C * r` input-price units more and saves about `S * (w - r)`. From unit 1's figures (C about 105,700 tokens
carried, S about 29,300, n = 44 requests in the unit) continuing would cost about $0.93 more in reads and save about
$0.23 in writes. Break-even is about 11 requests, so a fresh session is cheaper for almost any unit, while its cache
rate is lower. This is arithmetic on one unit, with no account of compaction, quality or latency (inferred). It is
the hypothesis C tests, measured on total consumption, never on the rate.

### Attribution

Use the caching research's rules (its "Counters and attribution") unchanged: per-session cumulative vectors,
deltas between a session's consecutive snapshots, missing usage unknown and never zero, negative deltas unavailable,
coverage beside every rate, never summing cumulative snapshots. For these two comparisons, also:

- **First-request hits** come from the first deduplicated request of each launch, not from any event; report them
  by case (cold first, cold successor, recovery, warm continuation), since warm continuations have no first request
  of their own.
- **Startup overhead** (launch to ack, ack to `unit-start`) belongs to the unit the launch was for. In C the
  continuing arm has none and pays instead in carried-context reads on every later request; both are inside the
  unit's delta, so compare deltas per accepted unit, not startup alone.
- **Session tails** after the last `unit-end` (6.5 percent of unit 1's session) are added from the transcript, or
  the totals are labelled "through last `unit-end`" with the tail's size shown.
- **Resumes and forks**: subtract the inherited transcript (the resume spike: cost and budget both count it), and
  deduplicate inherited message ids. A session id reused across launches needs launch offsets so intervals do not
  overlap.
- **Missing or crashed attempts** count in the denominator of attempts and their spend in the numerator of cost per
  accepted unit (the delivery baseline's all-attempt accounting); a crash with no `unit-end` is read from its
  transcript or marked unknown, never dropped.
- **Overhead**: supervisor, boundary sessions, asks and subagents on their own lines, as in the delivery baseline.
- **Mixed TTL**: if a run crosses into usage credits, writes switch to five minutes mid-run; split by the per-request
  `ephemeral_5m`/`ephemeral_1h` fields, and exclude or stratify the affected units rather than pricing them at one rate.
- **Time**: report holds (`boundary-pending`, `usage-limit`, CI waits) separately from model time; unit 2's
  boundary hold of about 14 minutes is the example.

### Sample and stopping

The caching research asked for at least 20 launches per arm. Program 2026-10-08-1 will give at most nine docs
units, one per launch where a handover is forced: enough to describe A, not to compare. C can be estimated
observationally first, at no cost, from units of baseline A that did and did not continue in a live session; a
controlled C needs a grant naming its runs, budget and units, and stops on the delivery baseline's stop rules.

## Decision

### Original targets, observations and provider facts, kept apart

| Item | Kind | Value | What it means here |
|---|---|---|---|
| ≥ 80 % overall token hit rate | settled decision target (docs/PROGRAM.md:1552) | — | already exceeded by A |
| Overall hit rate, unit 1 | observed | 97.5 % at `unit-end` | one long session on one model; not general |
| +20 points first-request hit rate where A leaves headroom | settled decision target | — | needs about 6,200 more tokens read per first request |
| First-request hit rate, both launches | observed | 38.8 % | the miss is mostly before the handover |
| ≥ 15 % lower cost per completed comparable unit | settled decision target | — | about $0.40 on unit 1 |
| Cost per accepted unit | observed | $2.696 through `unit-end`, $2.883 whole session, one accepted unit; supervisor and boundary spend unknown | coverage: 1 of 1 finished sessions |
| Upper bound of B's saving per launch | inferred | $0.148 if the whole first-request write were read; $0.229 if all writes to ack were | 5.5 % and 8.5 % of unit 1, below 15 % |
| ≥ 10 % lower median unit duration; ≤ 5 % p95 regression | settled decision targets | — | — |
| Unit 1 duration | observed | `unit-start` to `unit-end` 40 m 25 s; launch to `unit-start` 6 m 45 s | includes CI waits; one observation |
| Quality guardrail | observed | PR #106 merged with checks green; no failed acceptance check; no unapproved action | one unit |
| Read price for Opus 5.5 | provider fact, 2026-10-08 | 0.05× input; one-hour write 2× | makes long carried contexts cheap per token, not free |
| Main-conversation TTL default | provider fact, 2026-10-08 | one hour on a subscription within plan usage, five minutes otherwise | a mid-run billing change moves it |
| Prefix sharing between sequential sessions | provider fact, 2026-10-08 | only when the startup git snapshot matches | broken by every merge in a run |

### Recommendation

1. **No change now** to prompts, handover, reading order, model, TTL or session policy. Effort: none. Nothing
   here is authorised to change them, and no paid run or self-hosted router is.
2. **Do not mint the prefix-order follow-up as specified** (docs/PROGRAM.md:1550: the reorder and deterministic
   assembly), unless the boundary measurement in "Unknowns" shows a same-snapshot launch reading well past 12,029
   tokens. Even then its ceiling is under the settled 15 percent target. Effort to decide: none beyond the capture.
   Owner: the operator, who mints follow-ups.
3. **Capture baseline A** with the delivery baseline's checklist and this report's added fields. Effort: small, an
   evaluator's hour after the program ends with a script like the one used here. Owner: the operator.
4. **Then decide on C.** First, at no cost, the observational comparison from baseline A's continued and fresh
   units, on cost per accepted unit with quality and duration beside it. Only if that suggests a difference above
   the 15 percent target is a controlled C worth a grant. Its likely direction is towards **earlier** handovers,
   not session reuse, which would be a session-policy change for the operator to decide. Effort: small, then medium.
   Owner: the operator.
5. **Candidate follow-ups for the operator to mint** (this run mints nothing): add the five-minute/one-hour split
   and the first request's counters to what `orbit chain usage` reports and `unit-end` carries (chain/usage.mjs
   already reads the split); log a last usage snapshot at `handover-ready` and `stop` so session tails are covered;
   record the CLI version on `agent-launched` (also the delivery baseline's candidate). Each is small and
   independent. None is required for the capture, which can read transcripts as this report did.

The recommendation follows from the evidence above: the controllable part of the prefix is small and after the
first miss (inventory), its best case is under target (decision table), and the rate the targets lead with is
already saturated while total consumption moves the other way (cache rate section).

## Repository claim checks

These read-only checks pair the report's claims about current behaviour with their source or an existing fixture.
They establish current behaviour, not live-model effectiveness. Results are from 2026-10-08 at 66c9769.

```sh
# The launcher pulls the base, then starts claude -p with a fresh session id, the model and the budget; no TTL control.
grep -q 'git -C "$MAIN" pull -q --ff-only origin "$BASE"' chain/launch-agent.sh &&
  grep -q 'CMD=(claude -p --session-id "$SESSION" --model "$MODEL"' chain/launch-agent.sh &&
  ! grep -rqE 'PROMPT_CACHE|FORCE_PROMPT_CACHING' chain ops bin plugin
# The handover opens with the run and unit, then the reading list, then decisions, then read-then-ack.
grep -q '`# Handover: run ${ctx.runId}, unit ${unit}' chain/run.mjs &&
  grep -q 'Read, in order: ${read}' chain/run.mjs &&
  grep -q 'decisionsParagraph(ctx.entries ?? \[\], { unit })' chain/run.mjs
# The reading list is read_first, plan, unit brief, cursor, agent brief, authorisation; the unit brief says otherwise.
grep -q 'list.push(plan.cursor.path, plan.briefs.agent, path.join(dir, "authorisation.md"))' chain/run.mjs &&
  grep -q 'Read it after the agent brief' chain/briefs/BACKLOG-UNIT.md
# A program member hands over after a unit with found, routed or minted work; otherwise above handover.pct.
grep -q "for (const key of \['found', 'routed', 'minted'\]) if (ended?.\[key\]?.length) return key;" chain/run.mjs &&
  grep -q 'action: pct > threshold || reason ? "handover" : "continue"' chain/run.mjs
# unit-end carries four counters; usage.mjs reads the one-hour split for cost but does not report it.
grep -q 'const USAGE_KEYS = \["input", "cache_creation", "cache_read", "output"\];' chain/run.mjs &&
  grep -q 'h1 \* p.cache_write_1h' chain/usage.mjs
# Opus 5.5 rates: one-hour write 2x, read 0.05x of input.
node -e 'const m=require("./chain/prices.json").models["claude-opus-5-5"]; process.exit(m.cache_write_1h===2*m.input && m.cache_read===0.05*m.input ? 0 : 1)'
# The settled rows this report weighs.
grep -q 'The caching edits are a follow-up task after baseline A' docs/PROGRAM.md &&
  grep -q 'Measurement targets for the prefix work (80 percent hit rate' docs/PROGRAM.md
# The fixtures for usage, run log, boundary and handover.
node --test tests/chain-usage.test.mjs tests/run.test.mjs
```

| Claim | Check | Result | Limitation |
|---|---|---|---|
| The launcher pulls the base before each launch, so each successor's git snapshot can differ; Orbit sets no TTL | the launcher greps and the TTL search | all hold | user settings and the account are not inspected |
| The handover puts run and unit first and the read-then-ack instruction last | the three run.mjs greps; "the agent reads before it acks" in tests/run.test.mjs | hold | text order is not request serialization |
| The reading order contradicts the unit brief | the readingList and BACKLOG-UNIT greps | holds, as the caching research found | — |
| Program members hand over after found, routed or minted work | the handoverReason and boundary greps; the boundary test in tests/run.test.mjs | hold | the reason for unit 1's handover is from the local log |
| `unit-end.usage` has no TTL split | the USAGE_KEYS and usage.mjs greps; tests/chain-usage.test.mjs fixes a one-hour write priced at its rate | hold | the split is in transcripts only |
| Cost is cumulative per session; a run sums each session's last snapshot | the summary test in tests/run.test.mjs ("unit-end may carry the session's usage ...") | holds | snapshots do not cover the session tail |
| Opus 5.5's multipliers | the prices.json check; the pricing page, 2026-10-08 | holds | list rates, not a bill |
| The targets and the deferred follow-up are settled rows | the PROGRAM.md greps (lines 1550, 1552; the task's pointer said 1547-1549) | hold | — |
| Fixture suites | `node --test tests/chain-usage.test.mjs tests/run.test.mjs` | 54 tests pass, 0 fail | stub figures: they fix arithmetic and decisions, not model behaviour |
| The inventory's counters and hashes | the local records, read with a short node script over usage fields and file hashes | as tabled | local, not committed; two launches; another machine's runs are not included |
| Sequential sessions share a prefix only with the same git snapshot; TTL defaults by billing | Claude Code's prompt-caching page, 2026-10-08 | as quoted | provider behaviour can change with the CLI version; recheck at capture |

A reviewer should check that the recommendation follows from the evidence: the first-request miss is the same in
both launches and lies mostly before anything Orbit renders (inventory and P2), so reordering Orbit's text has a
ceiling under the target (decision table); the settled overall-rate target is already met while the cost of
carried context grows (cache rate section), so session policy, not prefix order, is the open question, and it
waits on baseline A.

## Sources

- **L1 — local run records (observed, read-only, 2026-10-08):** this run's `log.jsonl`, `run.json`, handovers,
  acks and authorisation, and program 2026-10-08-1's `log.jsonl`, under the repository's ignored `.orbit/`
  directory; event fields and file hashes only.
- **L2 — usage fields of this run's two agent transcripts (observed, read-only, 2026-10-08):** per-request
  `usage`, `model`, `version` and timestamps; no message text.
- **R1 —** chain/prices.json at 66c9769 (list rates as of 2026-10-06; "a cost from this table is an estimate").
- **R2 —** chain/usage.mjs:1-20 and :54-75 at 66c9769 (cumulative figures; the one-hour split read for cost).
- **R3 —** chain/launch-agent.sh:109-112 and :128-129 at 66c9769 (pull, the agent command, `agent-launched`).
- **R4 —** chain/run.mjs:300-305 (`readingList`) and :528-556 (`renderHandover`) at 66c9769.
- **R5 —** docs/research/program-caching.md, "Counters and attribution" and "Baseline, experiment and display".
- **R6 —** chain/run.mjs:93-107 at 66c9769 (`unit-end` contract; `USAGE_KEYS`).
- **R7 —** chain/briefs/AGENT.md:76-81 and batches/research-reports/PLAN.md (`handover.pct: 60`) at 66c9769.
- **R8 —** chain/run.mjs:344-351 and :395-397 at 66c9769 (`handoverReason`; the boundary decision).
- **R9 —** docs/research/resume-finished-session.md (CLI 2.1.285; hooks rerun; inherited cost and budget).
- **R10 —** docs/research/delivery-evaluation-baseline.md, "Evidence and metrics" and "Baseline A capture checklist".
- **R11 —** docs/PROGRAM.md:1550, :1552 and :1557 at 66c9769 (the deferred caching edits; the settled targets; the
  cheaper-model choice open after baseline A).
- **P1 — provider fact:** [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching),
  Claude Platform documentation, checked 2026-10-08: tools, system, messages order; 512-token minimum for Opus 5.5;
  writes 1.25× (five minutes) and 2× (one hour); reads 0.1×, 0.05× on Opus 5.5 and Sonnet 5.5; lifetime counted from
  request start; `input_tokens`, `cache_creation_input_tokens` and `cache_read_input_tokens` disjoint.
- **P2 — provider fact:** [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching),
  checked 2026-10-08: system prompt, project context, conversation layers; model, effort, fast mode, MCP and plugin
  changes invalidate; TTL buckets and defaults, `CLAUDE_CODE_PROMPT_CACHE_TTL` and `FORCE_PROMPT_CACHING_5M`
  (v2.1.242 or later); subagents five minutes by default; sequential sessions share a prefix only when the startup
  git snapshot matches.
- **P3 — provider fact:** [Settings reference](https://code.claude.com/docs/en/settings-reference), checked
  2026-10-08: `includeGitInstructions` removes the built-in commit and PR instructions; no documented setting that removes
  the git status snapshot was found.
