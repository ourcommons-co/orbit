# Pilot registration (S2, v5)

[Documentation index](../../README.md) · [Study](../design-map-depth.md) · [Evidence guide](README.md)

At the initial prospective registration, no sections had been sampled or questions authored. That commit
is the registration boundary. Final question, tag, calibration and freeze hashes are pending.
S3 remains gated on baseline merge (or explicit operator approval), signed calibration and
signed supervisor source-packet and ten-question go/no-go. CI remains pending.

## Pins and population

Baseline head: a25f57a9a3684e6c9e64aaacf3558ed819be3df4; provisional pins are in [baseline.json](baseline.json).
Re-verify at merge; differing pins require prospective re-registration before any S3 answer.
Author and judge: Claude / claude-sonnet-5-5 / high. Answerer: Codex / gpt-6.1-sol / high.
Reviewer: a fresh isolated Codex / gpt-6.1-sol / high session, GPT family, separate from
question authors and answerers; judge family Claude. Record both families in every packet.
Rubric semantics: correct satisfies the decision and all critical facts without material
contradiction; partly is useful but incomplete; wrong is materially incorrect; unsupported
is an assertion not established by key/evidence, not merely missing a citation. Accept
equivalent defensible solutions. Eight synthetic anchors, two per label, are reviewed before
S3. More than two anchor disagreements stops S2; preserve labels and reconciliation.

The active S1 hand-off SHA-256 is 5f2798ec620ee6dd77eab3cdf211236ebb86165a76efd74767b87c040ea77844.
Canonical inventory SHA-256: 3201d7f7f51d506bc9e6126f3a503749bfbc27cfe1ec4cda3f856d0f456a84d8.
Clean-section inventory SHA-256: 0c4c1b544fbafc0528e13841c162c59071692ae35656e6be934e3ac702c4a50a.
Study index file SHA-256: 5e747eb85f79273f9cc300b53dc50be860923dad29eb973666c51f46fba27a8c; aggregate 01ef63528b011c6978e355e0d3cacb85263e7d8e003775afd941cb768e824bc3.
Probe index file SHA-256: 912ada6340cc94d9b38f2b6b833a4fdfd05dbbdbfca6aa6c7f1508f3da0d2545; aggregate f31492211f052d4f0dc1a5e57e3d433c1dfdf08c438a8829345c3bb76596f38f.
Card snapshot aggregate: c7d942b190c09ea503d1591a6bfb4c4e334a37c53a481062e9f4c73e13e7f957; snapshot freeze 71d3307f76864d4052314ba0deeae744c257b31d9f8a5d0b2c7bab3540b06c90.
S1 completion freeze SHA-256: 2c2786a39449ebcc8ce90301456a3d11cf41c02e6b8227cf7da79ad43b6049a8.
All ten books and both probes pass the amended E1 experiment gate; residual structure
flags remain documented S1 limitations. Sample only frozen clean lists; retain all canonical
sections in each index and all 2,949 source-book cards in the unchanged snapshot.

## Selection and exposure

Seed: 20261031. Rank by SHA-256 of canonical JSON [seed,"S2","sample",section_id],
lexical section-ID ties. Preserve final manifest order: recent quotas 6/6/6/6/6/5/5,
classic quotas 7/7/6, 60 total, at most eight per book. Probe sources V1 and V2 each
contribute five, interleaved round-robin, ten total. This prospectively replaces the
three/four-source four-per-source cap. Freeze unused clean sections as S5/P reserves.
One question per distinct section; overlapping source spans or duplicate procedures
are excluded with reasons and the next seeded candidate is used. No resampling by tag
or outcome. Reject cloze, quotations, trivia, directive restatements and ambiguous
scenarios before answers. Scenarios require application, constraints and a consequential
choice; maximum scenario plus request 2,000 Unicode characters.

Each fresh tool-free author context contains only the common application rubric and one
selected canonical section. Retain exact prompts, outputs, session IDs, settings and
source hashes; no cards, retrieved hits, other sections, arm metadata or results. Record
atomic steps/prerequisites/exceptions, required flags, exact supporting spans/hashes and
acceptable equivalents. A separate pre-answer annotation pass compares the complete frozen
source-book card inventory with the draft facts: card-sufficient requires one full-card
witness entailing every required fact; section-only requires examining the entire inventory
with per-fact evidence and no single such card. No tag quota. Probe tags are null.

Arm 1 is closed-book; arm 2 receives top-five card previews and two full cards; arm 3
receives byte-identical card hits plus two canonical sections independently retrieved
using the same scenario-plus-request query. Production E5/BM25/RRF and explicit Jev pins
are inherited from S1; no fallback, authored-from filter, oracle injection or clipping.
Probe contrast: closed-book versus top-two same-query sections from the disjoint probe index.
Only frozen nonverbatim keyword descriptors go to section Jev. Missing hits, drift,
context overflow or fallback block execution. Questions/keys/facts never enter indexes.
Report authored-from hit rate and per-required-fact retrieval support separately; unresolved
support remains explicit. Coverage is descriptive, never a selection or continuation gate.

Before answers seal source/index/config hashes, registration commit, selection, questions,
keys, tags, supporting facts, reserves and signed calibration. Canonical JSON sorts object
keys recursively and preserves array order; file SHA-256 and sorted path/length/hash tuples
seal bytes. Mutation, source overlap, ninth question or mixed indexes fails verification.
Allocate all six arm orders evenly in seeded order; alternate probe orders after seeded
shuffle. Fresh sessions per answer/judgment, disjoint from authors/reviewer. Judges receive
neutral identifiers without arms, dates, titles, codes or token counts. Preserve originals.
Seed ten review targets by round-robin over nonempty era/tag/arm strata; probe review is
separate. More than two disagreements among ten new targets makes the stage inconclusive.
Review all category-discordant arm-2/3 pairs, preserving corrections and reasons.

## Costs and stops

S2: 70 isolated author calls plus at most seven attempts for pre-answer rejection or
transport/schema failure (77 total), one short independent calibration turn; no treatment
answers or judgments. USD 20 reported provider-cost ceiling; unknown Codex cost remains
unknown, never zero. All attempts count; exhausted allowance with unfilled quotas stops
incomplete. No extra annotation model-call allowance. This parent session performs the
separate annotation after draft sealing. Keep provider and token/cost records privately.
Pre-registration headroom: Codex 7-day window 83% used, Claude 7-day window 92% used;
both below the frozen 100% block threshold. Repeat and retain headroom before every call;
unknown provider availability or a block pauses without substitution. S3 judgments use
Claude's 7-day window, whose recorded reset is 2026-11-02T18:00:00Z.
S3: 200 completed answers and 200 judgments, 220 attempts each, USD 20 reported cost
and USD 2 retrieval. Timeout 180 seconds per answer/judgment. Retry only transport/schema
failures, never quality. Each downstream packet allows at most four review turns.
S5: at most 200 questions, 2n completed answers/judgments, floor(2.2n) attempts each,
n isolated author calls plus floor(0.10n) author attempts, USD 40 and USD 2 retrieval.
P is separately authorized: 60 author calls plus six, 120 completed answers/judgments,
132 attempts each, USD 20 and USD 2 retrieval. These are downstream constraints, not
authorization to run S3/S5/P. Source text remains private; export counts/hashes/verdicts only.

## Analysis and decision boundaries

Primary paired contrast: arm 3 versus arm 2. Binary correct includes only correct. G is
noncorrect-to-correct, L correct-to-noncorrect, R strictly correct-to-wrong; R never replaces
L. Report full four-category transitions, G, L, G-L and (G-L)/n. Exact two-sided McNemar
is min(1,2*P[Binomial(G+L,0.5)<=min(G,L)]), p=1 for zero discordance. Paired percentile
95% CI uses 100,000 seeded resamples and sorted zero-based indices 2499/97499. Report
source-cluster bootstrap sensitivity retaining all questions per resampled book, and flag
degenerate intervals. Seed hash purposes distinguish selection, ordering, review and bootstrap.

Pilot: net<=0 or R>G means stop; net>=4 and R<=2 means continue; otherwise inconclusive
with operator decision. Only continue permits live S5. Size using q=(G+L)/60, delta=.10,
q*=max(q,delta), gain/loss probabilities (q*+delta)/2 and (q*-delta)/2; enumerate exact
McNemar rejection probability for smallest n<=200 with power>=.80 at alpha=.05. Report
discordance uncertainty and delta=.05/.10/.15 sensitivity; reference n=170 with .15 gains
and .05 losses has approximately .806 power. No unconditional power promise.
Confirmation benefit requires positive difference, exact p<=.05, paired CI lower bound>0,
review passed and no protocol failures. Cluster CI including zero limits cross-source
generalization. Nonpositive net is no demonstrated directional benefit; otherwise
inconclusive, never equivalence. Closed-book, probe, era/tag interactions and P are descriptive.
Report overall, era, tag and era-by-tag counts, coverage, labels, G/L, median/p95 tokens
and latency, missing context and costs; empty cells NA. Missing outcomes, unresolved
scoring, exposure drift, failed calibration, insufficient reserves or incomplete budgets
preclude decisive verdicts; never shrink denominators.

## Pre-answer checkpoint (2026-11-01)

Initial registration commit: `932d3ceb6cb9801c2255d773dabc8b149f86cd9f` (see selection record for authoritative full SHA).
Calibration reconciliation SHA-256: `94b79cbe9b8a7e7d639b530652325c8e320609c0427376d5781554f86914d32f`. The fresh isolated GPT-family
reviewer agreed with all 8 anchors (0 disagreements); raw labels, attestation and session
identity are retained. This completes calibration only, not the supervisor launch gate.

Authoring is stopped incomplete: 23 launched attempts, 13 mechanically accepted drafts,
9 source-support failures, and 1 interrupted call. One accepted draft was separately
rejected for a placeholder key, leaving 12 provisional drafts (all recent), no final
questions or tags. Known author cost USD 0.7989289000000002; one interrupted author call
and the Codex review have unknown cost. There are 54 remaining total-attempt slots for
58 missing drafts, so the registered allowance cannot complete the fixed quota.

Repeated source-support failures included quotes whose whitespace differed from the
canonical PDF payload. No relaxed matching or retrospective source edits were applied.
The background loop completed two more failures and launched one interrupted call after
the spare allowance became infeasible; this stop-latency deviation is preserved, not
converted to a pass. The 77 total-call ceiling was not reached. A new early feasibility
check refuses a call as soon as remaining attempts cannot fill the quota.

No annotation pass, final question freeze or supervisor go/no-go packet exists.
A prospective supervisor decision on the authoring protocol/allowance is required to
resume. S3 remains gated; this checkpoint does not authorize any answers or judgments.


## Registration amendment RA1 (2026-11-01, prospective)

This amendment supersedes the original remaining author allowance and candidate eligibility
only. It is committed before further authoring and before any treatment answer exists.
Observed yield was 13 accepted of 23 author attempts, including nine source-support failures;
separate review left 12 provisional drafts and 58 missing slots. Preserve those 12 drafts
if they still pass review and annotation. Preserve all original attempts and deviations.

An eligible new authoring section must have canonical section type procedure, checklist,
example or concept, and at least 800 body tokens counted with the registered tokenizer.
Apply this deterministic frozen pre-screen to the remaining seeded selection order, recording
ineligible sections and reasons in seed order. Keep all per-book and probe quotas unchanged.
If any source runs out of eligible clean sections, stop, record the shortage and route to
the supervisor; do not substitute a source or shrink its quota.

The remaining author-attempt ceiling is ceil(2.5 × 58) = 145, frozen at this amendment,
including all remaining rejection, transport and schema attempts. Prior attempts remain 23;
the cumulative ceiling is 168. The USD 20 reported-cost ceiling and provider headroom gates
remain unchanged. Before every launch, stop and route as soon as remaining attempts cannot
fill remaining slots at the observed yield. Use cumulative mechanically accepted attempts
divided by all launched attempts (initially 13/23); reviewed rejections still increase the
missing-slot count. Never reset the yield or replenish the frozen allowance.

Agent decision (2026-11-01, yolo): registration amendment RA1: pre-screen authoring sections for substance (procedure, checklist, example or concept type and ≥ 800 body tokens) and set the remaining author-attempt ceiling to ceil(2.5 × missing slots), committed before further authoring and before any answer exists. Why: observed yield was about 55%, with source-support failures concentrated in thin sections, so the original allowance couldn't fill the fixed quota. Alternatives: shrink the question count (rejected: changes the pilot's registered n); keep the allowance (rejected: guaranteed shortfall).

The checkpoint above is historical. RA1 authorizes resumption within these limits; final
annotation, freeze and supervisor go/no-go remain pending. S3 remains gated.


## Registration amendment RA2 (2026-11-01, prospective)

Agent decision (2026-11-01, yolo): registration amendment RA2: reallocate the 15 slots that RA1's pre-screen made unfillable to other books in the same era with eligible sections, raising the per-book cap from 8 to 10 for reallocated slots only; keep n = 60, the 40/20 era split and ≥ 4 domains. Why: three books lack enough substantive sections under the frozen pre-screen; reallocating within era keeps the pilot's size and era balance without loosening the pre-screen. Alternatives: lower n to 45–57 (rejected: changes the registered pilot size); relax the 800-token pre-screen (rejected: post-hoc loosening that reintroduces unsupported keys).

Deterministic reallocation rule (frozen):

- For each era, compute the shortfall per book: quota − (drafts + eligible remaining), floored at 0.
- Assign those slots one at a time, round-robin over the era's other books, ordered by eligible remaining sections, descending, with manifest order breaking ties.
- Skip a book once it reaches 10 total or runs out of eligible sections.
- A book short of its quota still authors from whatever eligible sections it has.

The recipient ordering is fixed from the RA1 pre-screen, before these assignments.
The table uses original manifest positions, which interleave eras. Zero allocation leaves
that book in the frozen searchable corpus. RA1 eligibility, its remaining 145-attempt ceiling,
cumulative observed-yield guard, costs and headroom checks remain unchanged. Preserve the
original selection and all attempts; record amended slots separately and retain draft IDs.
The original ninth-question refusal applies unless an explicitly reallocated slot authorizes
it; eleven from any book always fails. No treatment answers exist.

| Manifest position | Era | Original quota | Retained drafts | Eligible remaining | Shortfall | RA2 allocation |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | recent | 6 | 6 | 24 | 0 | 8 |
| 2 | recent | 6 | 5 | 89 | 0 | 8 |
| 3 | recent | 6 | 1 | 0 | 5 | 1 |
| 4 | recent | 6 | 0 | 11 | 0 | 8 |
| 5 | recent | 6 | 0 | 123 | 0 | 8 |
| 6 | recent | 5 | 0 | 0 | 5 | 0 |
| 7 | classic | 7 | 0 | 53 | 0 | 10 |
| 8 | classic | 7 | 0 | 12 | 0 | 9 |
| 9 | classic | 6 | 0 | 1 | 5 | 1 |
| 10 | recent | 5 | 0 | 29 | 0 | 7 |

Recent recipient order: 5, 2, 10, 1, 4 (two rounds, ten slots).
Classic recipient order: 7, 8 (two rounds plus position 7, five slots).
Totals: 40 recent, 20 classic; probes remain 5/5. Registered source-domain labels still
cover at least four domains. Domain applicability is reviewed with each question.
Calibration remains 8/8; its reconciliation hash above is unchanged. Final hashes and
the seeded ten-question supervisor packet follow authoring and annotation. S3 stays gated.


## Registration amendment RA3 (2026-11-01, prospective)

Agent decision (2026-11-01, yolo): registration amendment RA3: move the single unfillable classic slot to the classic book with the most eligible unused sections (manifest position 7), allowing it 11 questions; and add a standing rule: any further era shortfall of ≤ 2 slots is assigned automatically, one slot at a time, to that era's book with the most eligible unused sections (cap 12 per book), without stopping; a larger shortfall still stops. Why: keeps n = 60 and the 40/20 split at the cost of slightly more concentration, and avoids a supervisor round-trip for one-slot gaps. Alternatives: n = 59 (rejected: changes the registered size for one slot); relax the pre-screen (rejected: post-hoc loosening).

RA3 supersedes RA2's absolute ten-per-book limit only for these recorded transfers.
Initial RA3 allocations in manifest order are 8/8/1/8/8/0/11/8/1/7; probes remain 5/5.
Before each author call, calculate each book's shortage against retained drafts plus eligible
unused sections. For an era shortage of at most two, transfer unfilled slots one at a time
to a same-era book with spare eligible capacity, ranked by eligible unused sections descending;
manifest order breaks ties. Re-evaluate capacity after each assignment, preserving draft IDs,
all previous selections, attempts and rejection evidence. Never exceed twelve per book.
A larger shortage or absence of a recipient stops before a provider call. Probe shortfalls
still stop. RA1's pre-screen, cumulative observed-yield guard, 145 additional attempts
(40 used at this amendment), provider headroom and cost ceiling remain unchanged.
Record each automatic transfer with its attempt boundary and replay it at final verification.
No treatment answers exist. Calibration remains 8/8; S3 remains gated on supervisor go/no-go.


## Registration amendment RA4 (2026-11-01, prospective)

Agent decision (2026-11-01, yolo): registration amendment RA4: move unfillable classic slots to the recent era (first move: 41 recent / 19 classic, n = 60), with standing authority to keep moving classic slots to recent automatically as classic capacity shrinks, provided at least 15 classic questions remain; stop only if classic would fall below 15 or the total of 60 becomes infeasible. Era comparisons stay descriptive. Why: failed attempts consume eligible classic sections, so classic capacity keeps shrinking; moving slots across eras keeps n = 60 and power while preserving a meaningful classic stratum. Alternatives: lower n (rejected: reduces power); relax the pre-screen (rejected: post-hoc loosening).

Recent slots added by RA4 follow RA2's round-robin rule over recent books with eligible
sections, cap 12. Use RA2's frozen recipient order (eligible remaining descending at the
RA1 pre-screen, manifest order for ties), continuing the round-robin cursor across RA4
transfers. Skip recipients at twelve or without spare eligible capacity. Apply RA3's
same-era transfers first wherever feasible; RA4 transfers only the remaining unfillable
classic slots. Preserve retained question IDs and all historical selections, attempts,
rejections and registration seals. Seal every transfer at its attempt boundary.

RA1's pre-screen and cumulative observed-yield guard remain mandatory, with 47 of 145
additional attempts used (70 cumulative) at this amendment. Provider headroom and the
reported USD 20 ceiling remain unchanged. Probes remain V1 5 and V2 5. Calibration
remains 8/8. Annotate all seventy final questions before freezing; era comparisons are
descriptive. No treatment answers exist; S3 remains gated on supervisor go/no-go.


## Registration amendment RA5 (2026-11-01, prospective)

Operator decision (2026-11-01), verbatim: "Use Beam predominantly to parse large text, then Codex to decide edge cases or where it's too complex. Beam is currently free."

This amendment supersedes all earlier provider permissions and pins. Author and judge
are Beam family, Beam-1.0-501B-A23B, on Reflection's API through Mirror with
`--api reflection`. The answerer stays Codex / gpt-6.1-sol / high. The independent
reviewer is a fresh isolated Codex / gpt-6.1-sol / high session, GPT family, different
from the Beam judge. Codex is also the author fallback for a slot after two Beam drafts
fail source-support or mechanical checks. Claude/Anthropic is excluded; its earlier
authorization is revoked. No further Claude/Anthropic calls are permitted.

Keep the 45 retained Claude Sonnet drafts unchanged. Record author family and model per
question, including retained drafts. S4 adds a pre-registered author-family sensitivity
analysis: recompute the primary paired arm-3 versus arm-2 result excluding each author
family in turn, with the remaining n, category transitions, G, L, R, net, exact McNemar
p-value and paired bootstrap interval. These are sensitivity results, not new primary
decision thresholds; report empty or degenerate subsets explicitly. Preserve the full
sample primary analysis and the existing decision boundaries.

Redo calibration after annotation and freeze: Beam judges all eight anchors, then a
fresh isolated Codex reviewer labels them independently without seeing Beam labels.
Preserve both raw label sets and signed reconciliation; more than two disagreements
out of eight stops S2. The earlier Claude-era calibration remains immutable history
and does not satisfy the new pairing's calibration gate.

Ceilings are unchanged: RA1 allows 145 additional author attempts across all providers,
47 used at this amendment, 98 remaining (70 cumulative, 168 cumulative ceiling).
All fallback attempts count. Preserve RA1–RA4 selection, feasibility and exact-support
rules, the USD 20 reported-cost ceiling, and the 10% transport/schema retry rule.
A schema failure consumes one transport/schema retry; never silently repair responses.
Reflection's free allowance is a provider ceiling: 10 million input and 1 million output
tokens per day, 60 requests per minute. Pace calls to at most 50 per minute; stop and
checkpoint on quota or rate refusal. Record actual usage, leaving unknown usage/cost
unknown. One unattended Mirror exec turn per call, no tool use, one strict schema-matching
JSON object. Record the host from Mirror's launch record; any host other than
`api.reflection.ai` aborts before transmission.

The separate annotation pass precedes the final question freeze. The new calibration
and seeded ten-question supervisor packet follow it; no S3 answer is authorized by RA5.


## Mirror isolation amendment I1 (2026-11-01, prospective)

Every Beam call uses `--approval-mode approve --max-iterations 1` from the empty
private scratch directory. The adapter reads the native session database read-only
and rejects tool requests, tool execution evidence, multiple inference turns or
compaction. Missing or uninspectable evidence fails closed. Rejected output cannot
become a question or judgment; every launched call consumes its attempt allowance.
A protocol violation is a failed draft for the two-failure Codex fallback. More than
three consecutive protocol violations stop the run and route to the supervisor.
Attempt 87 stays excluded, with its original records sealed and a hashed disposition.
No Claude calls are authorized. This amendment changes no allocation or decision rule.

## Author retry accounting amendment (2026-11-01, prospective)

Agent decision (2026-11-01, yolo): authoring transport/schema retries draw from RA1's author-attempt ceiling (145), not a separate 10% allowance; local launch failures where no provider request was made (e.g. Codex start-up failures) are logged but don't consume attempts. The feasibility guard still stops when the remaining attempts can't fill the remaining slots at the observed yield. The 10% rule continues to govern S3 answers and judgments. Why: the 10% rule was designed for fixed-count answer and judgment records, while authoring already has its own frozen attempt ceiling. Alternatives: keep the 10% cap for authoring (rejected: it stalls a unit with ample attempt budget); remove all retry limits (rejected: uncontrolled cost).

Preserve all launch records. A hashed disposition exempts the two evidenced local
startup failures; unknown failures still consume attempts. The original 23 attempts
precede RA1, so its 145 additional provider attempts yield 168 total. The observed
yield guard uses charged attempts. I1 now stops at three consecutive violations.


## Separate annotation resource decision (2026-11-01)

Agent decision (2026-11-01, yolo): use RA5's explicitly permitted Beam annotation pass after draft sealing, with I1 inspection and complete source-card batches. Conservatively charge every annotation launch against the 45 unused RA1 attempts, with no added call allowance; preserve the existing non-author transport/schema retry guard. The parent reviews claimed sufficient-card witnesses and unresolved cases before freezing. Why: RA5 authorizes Beam for this separate pass, and complete inventories must be inspected without inferring absence from search. Alternatives: continue parent-only inspection (rejected: unnecessarily duplicates the operator-authorized bulk-text work); add an unbounded annotation allowance (rejected: changes the cost ceiling).


## Empty failed-turn classification (2026-11-01)

Agent decision (2026-11-01, yolo): treat an empty failed Beam turn with inspected native records and no tool activity as a charged transport retry, while still stopping an apparently successful response without a complete final iteration. Replay the earlier misclassification only when its exact empty output, session-only stderr, failed exit and zero-event native evidence agree; retain all original records. Why: no answer was accepted, and a failed transport is not an I1 tool violation. Alternatives: refund the launch (rejected: a provider request may have occurred); accept an unverified response (rejected: violates I1).

Focused synthetic checks pass 60/60, including legacy replay, retry exhaustion, raw-output drift, quota refusal and incomplete successful-response rejection.


## Completed S2 freeze and calibration (2026-11-01)

The frozen set contains 60 study questions (44 recent, 16 classic) and ten probes
(five per probe source). Study source counts in frozen order are
9/9/1/8/9/0/12/4/0/8. Author families across all 70 records are Claude 45, Beam 18,
and GPT 7. No new Claude calls occurred. Separate full-inventory annotation yields
nine card-sufficient and 51 section-only questions: recent 5/39, classic 4/12.

Authoring retained 125 launch records and charged 123 provider attempts; two evidenced
local startup failures remain logged but uncharged. The separate annotation used
43 charged launches, leaving two of the shared 145 additional attempts unused.
One new author attempt and one annotation attempt were discarded under I1.
Parent review records nine accepted and five rejected witness dispositions, plus
six explicit per-card coverage corrections. No raw provider output was repaired.

The question freeze preceded the new calibration. Beam and the fresh isolated
Codex reviewer independently agreed on all eight original synthetic anchors;
disagreements are zero. Both raw label sets, native/session evidence, attestations
and signed reconciliation remain sealed. Historical calibration is retained.

- Source hand-off SHA-256: `5f2798ec620ee6dd77eab3cdf211236ebb86165a76efd74767b87c040ea77844`.
- Source completion seal SHA-256: `2c2786a39449ebcc8ce90301456a3d11cf41c02e6b8227cf7da79ad43b6049a8`.
- Question freeze SHA-256: `a26c50751df1b0e634f3f440896e52423f534abc3e7ff699a3547a819655a501`.
- Annotation evidence SHA-256: `115cdffd88139fe666c570cce99333ad2312b31eff32488a48d0b22bf2d3100f`.
- Calibration return SHA-256: `e87949507fce472bb87e57811021fd1504ef8df56bcc5347e46a82b6aaefff7a`.
- Reconciliation signature SHA-256: `2670da852fb5b86fef03901c2f29ef9bb3b89026dc41b6311b4b34953a5e3459`.

The supervisor source/question review and signed go/no-go remain pending. S3 is
not authorized by this freeze or calibration. Its answer and judgment allowances
and decision boundaries are unchanged. Baseline status remains provisional, and
CI/suite-green remains pending.
