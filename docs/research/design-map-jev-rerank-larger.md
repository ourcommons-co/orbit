# Jev 1.14 reranking on a larger fresh design-map query set

T-MVSRHPC595QM, from T-MVRUOQDU6TZU ([design-map-jev-rerank-fresh.md](design-map-jev-rerank-fresh.md)). Registered
on 2026-10-29, before the query set was frozen, any candidate window was built, any Jev request was sent or any
entry was judged. Registration takes effect at this document's first commit, which also carries the five study
scripts. The frozen set's hash and the frozen windows' hash are added to this section when they exist, by the rule
below, and before any Jev request. Research only: no production module, default, map or configuration changes
here, whatever the verdict.

## Why

On RS-MVROX0P4GQBJ's 60 fresh design-scoped agent queries, Jev 1.14 at window 50 raised hit@5 from 23 to 30 of 60
(11 gained, 4 lost) and nDCG@5 from 0.373 to 0.585, with an end-to-end p95 of 1,526 ms. The registered exact McNemar
test gave p = 0.118, so MiniLM stayed. That study had about 25% power at its 0.025 threshold and 35% at 0.05, so
"not significant" there is low power, not evidence of no difference. Its post-review sensitivity, grading every
entry of a query in one turn, widened the gap (13 gained, 4 lost, p = 0.049). This study asks the same question of
window 50 alone, on a new set of real agent queries sized by power, with every entry of a query graded in one turn
from the start.

## Pre-registered

**Query source.** The configured design-map query log (`designMap.log` in `.orbit/config.json`). Snapshots stay
outside the repository: their rows carry session and request identifiers.
[set.mjs](design-map-jev-rerank-larger/set.mjs) freezes the set from a snapshot by these rules, in order:

1. Keep the rows logged on or after 2026-10-27T00:00:00Z: RS-MVROX0P4GQBJ's snapshot ended on 2026-10-26.
2. Apply RS-MVROX0P4GQBJ's `buildSet` to them, unchanged: successful `cli-search` and `search` rows with a query;
   every row of a map-work session (any query matching its `MAP_WORK` pattern) or of a repeat-only session
   dropped; queries deduplicated on NFKC, lower case and folded whitespace, first occurrence kept.
3. Drop every query that is not design-scoped (project-map and both-map queries need their own decision), every
   query whose normalised text is in RS-MVROX0P4GQBJ's set
   ([queries.json](design-map-retrieval-fresh/queries.json), SHA-256
   `d31accae2e3c7d1873e6546f89715081de4ec5350d83f3fa4b5059bb08790fcc`), so the two sets share no query, and every
   query the repository's generality scan flags, which could not be committed.
4. The first **160** remaining queries in log order are the set, `L001` to `L160`. Each keeps its text, domain and
   tool, and a salted hash of its logged session (the first 16 hex digits of SHA-256 over a fixed salt and the
   session identifier), never the identifier itself.

**Size, by power.** The assumed effect is T-MVRUOQDU6TZU's observed split at window 50: 11 gained and 4 lost per 60
queries, 18.3% and 6.7% of queries. Those rates are per query over all 60, so they already count the 21 queries no
arm could hit; that share is sized for, not added on top. The test is the exact two-sided McNemar test on hit@5 at
**alpha 0.05** (one window, so no correction), and it passes only when Jev gains more than it loses. Exact
enumeration over the multinomial of gained, lost and concordant queries (`metrics.mjs power`) gives:

| Queries | 60 | 120 | 152 | 153 | 160 |
|---|---:|---:|---:|---:|---:|
| Power | 0.353 | 0.677 | 0.797 | 0.800 | 0.821 |

The target power is **80%**, so the size is **160** (82%) and the **floor is 153**, the smallest set with 80%. If 60
queries overstate the effect, power is lower: at 10 gained and 5 lost per 60, 80% would need 298 queries, which this
study does not wait for. The one-turn sensitivity's split (13 gained, 4 lost) would need 106, so the assumption is
the more cautious of the two.

**Freeze rule, and the floor.** At registration the log held 96 eligible queries, logged on 2026-10-27 and 28, so
the study waits. The log is snapshotted about every 30 minutes, and the set freezes at the first snapshot that holds
160 eligible queries. If none does by **2026-11-05T00:00:00Z**, the set freezes then with what is eligible: with
at least 153 it runs on all of them; below 153 the study **stops**, the report gives the count and MiniLM stays. The
set is never topped up from project-scoped, older, entry-written or held-out queries. The 300 development questions
and the held-out forty are not read, run or tuned on. This session searches no map, so it adds nothing to the log.

**Frozen set, added at freezing.** The snapshot of 2026-10-29T08:56Z (SHA-256
`2f4ac52a6b3b8e6dc0b5c8d947810bfe5d54e4ae063c8fbf1147220631201845`, 332 rows logged 2026-10-26 to 2026-10-29) was the
first to hold 160 eligible queries; the one 30 minutes earlier held 156. Of its rows, 3 fall before the cut. From
the rest `buildSet` kept 245 queries from 80 of 92 sessions (5 map-work and 7 repeat-only sessions, 23 rows, went;
3 duplicates). 71 were not design-scoped; none was in RS-MVROX0P4GQBJ's set and the generality scan flagged none,
so 174 were eligible and the first 160 are the set: [queries.json](design-map-jev-rerank-larger/queries.json),
SHA-256 `5d5eb66b33af8a627e9a0335ed00ea67a17ca7690c70de45b3f336ab6292b962`. They come from 68 sessions: 46 gave three
routed queries each and 22 gave one. 147 carry a domain filter, 13 none; 148 came from the CLI and 12 from MCP, and
60 were logged hybrid, but both arms replay every query hybrid, as RS-MVROX0P4GQBJ's did.

**Map.** A frozen copy of the live design map, byte-identical to it at copy time on 2026-10-29: 17,072 entries,
entry hash `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12`, the map RS-MVROX0P4GQBJ and
T-MVRUOQDU6TZU ranked and judged. The runners refuse any other.

**Candidate windows and the baseline arm.** [candidates.mjs](design-map-jev-rerank-larger/candidates.mjs) replays
each query through the production hybrid, as T-MVRUOQDU6TZU's windows did: production BM25 and confined E5
(`intfloat/e5-base-v2`) fused by equal-weight RRF at k=60 over the whole map, then deprecated and out-of-domain
entries dropped. The first 50 of that list are the query's window, and the confined MiniLM stub
(`cross-encoder/ms-marco-MiniLM-L-6-v2`) reranks them for the baseline arm. **Parity:** for every query, the
shipped resident searcher (`createMapSearcher`, confined) must return the same 50 positions with reranking off and
the same top ten with it on, or the run stops. A window that is not full stops it too. Nothing in this step leaves
the machine.

The machine's confined runtime manifest is stale (`orbit design-map setup --check`: "runtime configuration
differs"), and its sandbox refuses Homebrew's `openssl@3` libraries, which the venv's `_ssl` loads: the fault
RS-MVROX0P4GQBJ met. As there, the step runs under a copy of the machine's manifest with exactly two extra
read-only grants, `libssl.3.dylib` and `libcrypto.3.dylib`; interpreter, models and every other grant are the
machine's, and the copy's SHA-256 is recorded with the windows. The machine's manifest is left unchanged.

**First-stage timing, on an idle machine where possible.** After one warm-up embedding and one warm-up rerank of a
fixed string outside the set, `candidates.mjs` waits until the one-minute load average is under 4 (half the 8
cores), checking each minute for at most 12 hours, and then times each query's first stage (query embedding, both
searches, fusion and filter), one query at a time. It records the one-minute load at every query and the load at the
start and end. If the machine does not idle within 12 hours, the step runs anyway and the load is reported.

**Frozen windows, added before any Jev request.** Built from 2026-10-29T08:59Z to 09:47Z under the manifest copy
(SHA-256 `4105f33657e37887d69f51ffed5e2df16969cc7a2da22c008879bc835923c287`): the step waited 45 minutes for the
one-minute load to fall from 27.2 to 3.41, then timed the 160 queries, during which other sessions raised it again
(median 6.12 at a query, highest 8.54; 15 queries under 4). First stage p50 75 ms, p95 101 ms. **Parity held on all
160 queries**, at all 50 window positions and in the MiniLM top ten, and every filtered list holds at least 814
entries, so every window is full. The windows and the baseline's top ten are
[candidates.json](design-map-jev-rerank-larger/candidates.json), SHA-256
`d9ce9f42e5be42b4394fc621705a734401090c3ce963210a7c8a654c20243e0c`.

**Arms.** Two, and nothing else, over the same frozen queries:

| Arm | Reranker | Window |
|---|---|---|
| baseline | production hybrid + `cross-encoder/ms-marco-MiniLM-L-6-v2` over the embedded stub | first 50 |
| jev-50 | Jev 1.14 pointwise | first 50 |

Jev asks [design-map-jev-rerank.md](design-map-jev-rerank.md)'s question unchanged: rubric `design-map-rerank/1`, one
Noul per query-candidate pair, state `{ query, candidate }` with the candidate passage title, directive, problem,
applies-when and does-not-apply-when joined by newlines, question sha256
`5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b`. The query is the logged query text. Ranking is
that study's: sort the window by Noul with the production rerank sort, ties in fused order, an unscored pair below
every scored one. Window 100 is not run: in T-MVRUOQDU6TZU it was level with window 50 (4 gained, 3 lost) at twice
the requests, with an 86 ms p95 margin.

**Door, replay and budget.** T-MVRUOQDU6TZU's, reused by import from
[design-map-rerank-fresh.mjs](../../experiments/jev/design-map-rerank-fresh.mjs): OpenRouter's Decisions API with
the model pinned to `typesafe/jev-1.14`, every response required to name `typesafe/jev-1.14-20261014`; the key read
from `OPENROUTER_API_KEY` and sent only in the bearer header; the Jev client with recipe `prior-work-rerank/2`, at
most two attempts per request and 30 s per attempt; every 200 response written raw to a replay keyed by model,
question sha256 and the exact query and passage bytes, with its window and latency. The runner is
[design-map-rerank-larger.mjs](../../experiments/jev/design-map-rerank-larger.mjs).

**Concurrency, and the latency gate.** Queries run one at a time in set order. Each query's 50 pairs are sent with
all 50 in flight, one client at the door's cap of 50: **concurrency 50**, one query's whole window at once, as a
brief-time lookup would need. A query's end-to-end time is its committed first-stage time plus the measured wall
time of its Jev fan-out; the gate is its **p95 over the set, strictly under 2,000 ms**. Per-request and fan-out
percentiles are reported apart, with the one-minute load at each fan-out. There is no Jev warm-up. One pass, from
one machine, over the public internet.

**Ceilings.** Jev, T-MVRUOQDU6TZU's budget: at most **12,000 requests** (retries included), 50,000,000 input tokens
and **USD 2** at the provider. The plan is 160 × 50 = 8,000 requests, about 3.7 million input tokens at the previous
run's 459 per request, or about USD 0.15 at the listed USD 0.042 per million. The run stops on any ceiling, a stop a
client latches, a 401/403 or other 4xx, an unexpected snapshot, 429/529 after its retry, or four consecutive failed
attempts. Judge: **USD 8** of reported cost, and no new turn starts past USD 7; at the previous studies' USD 0.024
per turn, 160 turns cost about USD 3.90. A stopped Jev run or incomplete judgments make the verdict inconclusive,
with the reason stated, and MiniLM stays.

**Pooled judgments, one turn per query.** After the Jev run and before any metric is computed,
[judge.mjs](design-map-jev-rerank-larger/judge.mjs) pools, per query, the union of both arms' top fives (5 to 10
entries) and grades the whole pool in **one turn**, with RS-MVROX0P4GQBJ's judge, rubric, prompt, schema, isolation
and retry rule: `claude-sonnet-5-5`, one fresh tool-free turn, one retry of invalid output, four turns in flight. The
pool is listed in that study's order (SHA-256 of `[20261028, query id, code]`), so the judge sees no arm, rank or
marker of where an entry came from. Every entry either arm shows in its top five is graded, in the same turn as
every other entry of its query: no entry is unjudged and no two arms are graded in different turns. Grades are 2
(useful), 1 (related) or 0 (not useful), under the rubric committed in RS-MVROX0P4GQBJ's `judge.mjs`.

**Metrics, at five rows,** as RS-MVROX0P4GQBJ defines them: nDCG@5 with gain 2^grade − 1 against the ideal ordering
of the query's pooled grades, zero when nothing in the pool is relevant; hit@5 is a grade-2 entry in the top five;
the paired test is the exact two-sided McNemar test on hit@5.

**Session-clustered sensitivity.** Queries cluster by session: many are one dispatch's routed queries. Beside the
per-query test, and not gated, the report gives an exact sign-flip test over sessions: each session contributes its
gained less its lost queries, the arms are swapped for a whole session's queries at once, and p is the share of the
2^sessions sign patterns whose sum is at least as far from zero as the observed one. With one query per session it
is the exact McNemar test. A session is what the log records: a dispatch's `ORBIT_DESIGN_MAP_SESSION`, an MCP
server's identifier, or, when neither is set, one CLI process, so the clustering is only as coarse as the log.

**Decision rule.** Jev at window 50 qualifies only if all hold, over a set at or above the floor, a complete run and
complete judgments:

1. Its hit@5 count over the set is higher than the baseline's.
2. The exact McNemar p on hit@5 against the baseline is **below 0.05**.
3. Its mean nDCG@5 is higher than the baseline's.
4. Its end-to-end p95, at concurrency 50, is strictly under 2,000 ms.
5. Every pair it sent was scored.

If it qualifies, **adopt** it: a follow-on task, minted in this study's pull request, to implement Jev reranking for
design-map searches only, with its own regression tests; it is not done here. If the session-clustered p is not
below 0.05 when the rule adopts, the Decision says so and the follow-on task carries it. Otherwise **keep MiniLM**.
The per-query USD is stated. No size, floor, threshold, grade, window, cutoff or exclusion changes once the set
freezes. Reported but ungated: hit@5 counting a grade-1 entry, useful entries in the top five, per-query nDCG@5 wins
and losses, identical top fives, Noul ties at the cut, queries with no useful entry in the pool, the power at the
frozen size, and the load.

**Amendment 1, 2026-10-29, before any scoring: one resume of a throttled pass.** The pass began at 09:48:57Z and
stopped at 09:49:49Z on query L086 of 160: the provider answered 23 of its 50 pairs with HTTP 429, and the client's
registered stop on four consecutive failed attempts latched before any retry. 85 queries were complete: 4,277
requests answered 200 with the pinned snapshot, USD 0.082 at the provider. As first registered, a stopped run makes
the verdict inconclusive. No Noul has been read, no entry judged and no metric computed, and the stop came from the
provider's rate limit, not from any result. So, before any of those, this amendment resumes the pass once:

- The stopped pass's results and replay are committed as they stand, with this amendment.
- After a pause of at least 10 minutes, the runner (`--live --resume`) keeps L001 to L085's rows and replay records as
  recorded, sends L086 again whole, and continues in set order to L160, with the same client, door, question,
  recipe, concurrency and stops.
- The first segment's 27 answered records for L086 move from the replay into the results' record of that segment,
  so each scored pair has exactly one response.
- The second segment's budget is what the first left of the registered ceilings, so the run as a whole stays within
  12,000 requests, 50,000,000 input tokens and USD 2.
- If the second segment stops for any reason, the verdict is inconclusive, as registered. There is no second resume.
- The latency gate pools both segments' fan-outs over the 160 queries; each segment's fan-out percentiles are
  reported apart.
- The report states that under the rule as first registered this run is inconclusive, beside the amended verdict.

**Reproduction.** From the repository root:

```sh
# Freeze the set from a log snapshot (offline; the snapshot stays outside the repository).
node docs/research/design-map-jev-rerank-larger/set.mjs freeze "$LOG_SNAPSHOT" docs/research/design-map-jev-rerank-larger/queries.json
# Windows, baseline and parity (local; needs the frozen map and the confined runtime).
node docs/research/design-map-jev-rerank-larger/candidates.mjs docs/research/design-map-jev-rerank-larger/queries.json \
  "$FROZEN_DESIGN_MAP" "$RUNTIME_MANIFEST" "$SCRATCH/candidates"
# The Jev run (spends; needs OPENROUTER_API_KEY).
node experiments/jev/design-map-rerank-larger.mjs --live --map "$FROZEN_DESIGN_MAP"
# Amendment 1: resume the stopped pass once.
node experiments/jev/design-map-rerank-larger.mjs --live --resume --map "$FROZEN_DESIGN_MAP"
# Judge every query's pool (spends; needs the Claude CLI).
node docs/research/design-map-jev-rerank-larger/judge.mjs "$FROZEN_DESIGN_MAP" "$SCRATCH/judge"
# Recompute every figure from the committed files; no network, model or map.
node docs/research/design-map-jev-rerank-larger/metrics.mjs power
node experiments/jev/design-map-rerank-larger.mjs
node docs/research/design-map-jev-rerank-larger/metrics.mjs
node --test tests/jev-design-map-rerank-larger.test.mjs
```

## Results

Registered in commit `d231cf4` at 2026-10-29T01:55:51Z. The set froze from the 08:56Z snapshot and was committed in
`e463167` at 08:59:57Z; the windows step had been launched a minute before and spent its first 45 minutes waiting
for an idle machine, reading only that frozen file. The windows were committed in `16ed329` at 09:48:26Z. The Jev
pass ran from 09:48:57Z and stopped at 09:49:49Z on query L086, as Amendment 1 records; the amendment was committed in
`6b3e2b74` at 09:54:15Z, and the second segment ran from 10:00:21Z to 10:01:11Z: L086 to L160, 3,750 requests, every
one HTTP 200 on its first attempt, every response naming `typesafe/jev-1.14-20261014`, nothing stopped. The judge then
ran 160 turns, one per query, from 10:01:40Z to 10:05:30Z, with no invalid output and no retry; every turn reported
the pinned `claude-sonnet-5-5`. Only then was anything scored. Environment: Apple M1 Pro, darwin 25.6.0, Node
v26.10.0; one-minute load at each query's fan-out from 4.55 to 7.61 (median 6.0).

Evidence: [queries.json](design-map-jev-rerank-larger/queries.json) (the frozen set),
[candidates.json](design-map-jev-rerank-larger/candidates.json) (the windows, baseline top tens, first-stage times and
load), [results](../../experiments/jev/results/design-map-rerank-larger.json) (every Noul, top ten, fan-out time and
load, passage hash, both segments' budgets and client ledgers, and the stopped query's set-aside records), the
[replay](../../experiments/jev/replay/design-map-rerank-larger.json) (all 8,000 raw responses scored) and
[judgments.json](design-map-jev-rerank-larger/judgments.json) (every pooled grade, prompt hash, order and cost).
`node experiments/jev/design-map-rerank-larger.mjs` recomputes every Noul and ranking from the replay, and
`node docs/research/design-map-jev-rerank-larger/metrics.mjs` every figure below, with no network, model or map:

| Arm | nDCG@5 | hit@5 | Gained | Lost | McNemar p | Session-clustered p | hit@5, grade ≥ 1 | Useful in top five |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline (hybrid + MiniLM stub) | 0.468 | 70/160 | | | | | 147/160 | 89 |
| jev, window 50 | 0.803 | 101/160 | 36 | 5 | 7.8e-7 | 8.2e-6 | 159/160 | 187 |

| Requests | Unscored | First stage p95 ms | Fan-out p50 ms | Fan-out p95 ms | End-to-end p50 ms | End-to-end p95 ms | Request p95 ms | In flight | Provider USD | USD per query |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 8000 | 0 | 101 | 597 | 852 | 679 | 928 | 705 | 50 | 0.1537 | 0.00096 |

Pooled entries: 1408 over 160 queries, graded 0/1/2: 595/607/206. Queries with no useful entry in the pool: 54. Identical top five in both arms: 0. nDCG@5 higher than the baseline on 135 queries, lower on 22. A Noul tie between ranks 5 and 6, cut by fused order, on 25. Sessions: 68, 46 with more than one query (largest 3); 32 with a net gain or loss. Power at 160 queries and the assumed rates: 0.821. Judge cost: USD 2.78. Requests sent, both segments: 8050. Fan-out p50/p95 by segment: 85 queries 551/730 ms, 75 queries 648/898 ms.

| Rule condition | Holds |
|---|---|
| hit5_higher | yes |
| mcnemar_below_alpha | yes |
| ndcg5_higher | yes |
| p95_under_gate | yes |
| all_pairs_scored | yes |
| **qualifies** | **yes** |

Verdict: **adopt jev-50**.

**Quality.** Jev at window 50 finds a useful entry in the top five on 101 of the 160 queries against the baseline's
70: 36 gained and 5 lost, exact McNemar **p = 7.8e-7**, far below the registered 0.05. Its mean nDCG@5 is 0.803
against 0.468, higher on 135 queries and lower on 22, and its top fives hold 187 useful entries against 89. Counting a
related entry as a hit, Jev is at 159 of 160 against 147. The two arms' top fives are never identical. 54 queries
have no useful entry anywhere in their pool and cannot separate the arms (34%, against 21 of 60 in T-MVRUOQDU6TZU);
the test was decided on the other 106. In 25 queries the fifth and sixth Nouls tie, so fused order decides the last
place in the top five, as registered.

**Session-clustered sensitivity.** The 160 queries come from 68 sessions, 46 of them with three routed queries, and
32 sessions show a net gain or loss. Swapping the arms for whole sessions at once, the exact sign-flip test gives
**p = 8.2e-6**. Clustering weakens the evidence about tenfold, but not the conclusion.

**The effect against the assumption.** The size assumed 11 gained and 4 lost per 60 queries; the observed split is
36 and 5 per 160, or 13.5 and 1.9 per 60, close to T-MVRUOQDU6TZU's one-turn sensitivity (13 and 4). Grading both
arms' entries in one turn, as registered here, removes the mixed-turn labels that leaned against Jev there.

**Latency and cost.** The end-to-end p95 is 928 ms at 50 in flight (first stage p95 101 ms, fan-out p95 852 ms),
1,072 ms under the gate. The second segment's fan-outs were slower than the first's (p95 898 against 730 ms), and
both are inside it. The pass cost USD 0.154 for the 8,000 scored pairs, **USD 0.00096 per query**, equal to the
listed price times the reported tokens (3,659,093 input); all 8,050 requests, with the 23 throttled and the 27
set-aside answers, used USD 0.155 of the USD 2 ceiling, and the judge USD 2.78 of USD 8.

**The rule as first registered.** The first segment stopped on the provider's 429s, and the registration as first
committed made a stopped run inconclusive. Under that reading the verdict is **inconclusive**. Amendment 1, committed
before any Noul was read, any entry judged or any figure computed, resumed the pass once within the registered
ceilings; the verdict above is under the amended rule.

### Run record and deviations

- **Amendment 1.** One resume of the throttled pass, as recorded under Pre-registered. The 85 carried queries' rows
  and 4,250 replay records are byte-for-byte those committed with the amendment in `6b3e2b74`, and its 27 set-aside
  records are the stopped query's records committed there.
- **Runtime manifest copy.** The windows step ran under a copy of the machine's stale confined manifest with two
  extra read-only grants, as registered.
- **A field renamed before the set was committed.** The first freeze wrote the set's session count over
  `buildSet`'s own `sessions` count; it was renamed `set_sessions` and the set refrozen from the same snapshot before
  anything used it. No query changed.
- **p-values rendered in scientific notation.** The first `metrics.mjs` run printed both p-values as 0.000; the
  renderer now prints a value under 0.001 as, for example, 7.8e-7. No figure or rule changed.
- No size, floor, threshold, grade, window, cutoff, judge setting or exclusion changed after registration.

### Limits

- One judge, one sample per entry, reading the query without the agent's task. The judge reads each entry's whole
  record; Jev reads five of its fields and MiniLM the embedded stub. A reranker that reads what the judge reads may
  gain from that alone, as design-map-jev-rerank.md's Why noted. A second judge or a task-level outcome would test it.
- 160 queries from three days of logging and 68 sessions, most of them three routed queries from one dispatch, so
  the queries are close in style: 137 of the 160 are phrased as a directive ("Prefer X over Y when Z"), as the routed
  consultation asks. A free-form question may rank differently.
- Latency is one pass, from one machine with other sessions running, over the public internet, in two segments ten
  minutes apart. The provider throttled the first segment at 50 in flight; production traffic at that width may meet
  the same limit, which the follow-on task's fallback must absorb.
- The first stage was measured once, starting on an idle machine (load 3.41) that other sessions then loaded (up to
  8.54); its p95 of 101 ms is a small part of the end-to-end time.
- The map is the one frozen on 2026-10-29, not the one each query originally ran against. The project map is
  untested: its queries were not sent.

## Decision

**Adopt Jev 1.14 at window 50 for design-map searches.** Under the registered rule, as amended before scoring, every
condition holds: hit@5 rises from 70 to 101 of 160 (36 gained, 5 lost), the exact McNemar p is 7.8e-7, below 0.05;
nDCG@5 rises from 0.468 to 0.803; the end-to-end p95 is 928 ms at 50 in flight, under 2,000 ms; and every one of
the 8,000 pairs was scored. The session-clustered sensitivity agrees (p = 8.2e-6). Under the rule as first
registered, before the amendment, the run would read inconclusive, because the provider throttled its first segment.

Adopting means T-MVTDP8C3CBRK, minted in this pull request: a Jev reranking leg for design-map searches only, enabled
per project, with a MiniLM fallback on a missing key, a timeout or a provider error, and its own regression tests.
This study changes no production module, default, map or configuration. The project map keeps MiniLM until its
queries get their own decision.
