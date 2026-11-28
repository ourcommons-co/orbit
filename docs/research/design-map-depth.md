# Design-map depth study

[Documentation index](../README.md) · [S1 canonical workflow](design-map-depth/README.md)

## Current disposition: parked

The November 3 operator decision parked source augmentation research. S4 is complete
and inconclusive; S5 remains an interrupted checkpoint and is DEFERRED. Later trials
and diagnostics did not complete S5. See the [recovery closeout](design-map-depth/closeout.md)
and [allowlisted provenance](design-map-depth/public/recovery.json). Experimental selection
is research-only; no production source fetching or automatic restart is authorized.

## S4 reviewed pilot (2026-11-03)

**Verdict: inconclusive.** Adding the independently retrieved top-two canonical sections
to identical card context produced three gains and zero losses across 60 paired questions
after independent review and adjudication. Net +3 falls below the registered +4 continuation
threshold. Live confirmation was ineligible under that original result. The operator
subsequently authorized a fresh S5 follow-up as a prospective exception to the launch
condition; the pilot verdict and all its evidence remain unchanged. The
[S5 registration](design-map-depth/confirmation-registration.md) records that decision.
This does not authorize threshold changes, production adoption or source consolidation.

The [registration and prospective amendments](design-map-depth/registration.md) govern
the analysis. [Pilot tables](design-map-depth/public/pilot.json) retain the S2 registration
aggregate under `registration`, original machine results under `tables.machine`, and
adjudicated results under `tables.adjudicated`. [Sizing](design-map-depth/public/sizing.json)
is a conditional calculation, not a confirmation launch decision. The historical S4 handoff described these interfaces as **proposed until this implementation lands**.
This recovery publishes their implementation and the S5 authoring checkpoint for replay.
The later park decision supersedes any implied next action; answer exposure remains unauthorized.

### Option-B paired results

Arm 1 is closed-book. Arm 2 receives five card previews and two full cards. Arm 3 adds
two complete canonical sections independently retrieved with the identical question query.
Card hits and card bytes are identical in arms 2/3. The primary contrast is arm 3 versus
arm 2; only `correct` is binary success. R counts strict correct-to-wrong losses and is
reported separately from all binary losses L.

| Version | Arm 1 correct | Arm 2 correct | Arm 3 correct | G | L | R | Net / n | Exact p | Paired 95% CI | Source-cluster 95% CI |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- | --- |
| Machine | 51 | 58 | 58 | 2 | 2 | 0 | 0 / 60 | 1 | −6.67 to +6.67 pp | −4.88 to +4.26 pp |
| Adjudicated | 52 | 56 | 59 | 3 | 0 | 0 | +3 / 60 (+5 pp) | .25 | 0 to +11.67 pp | 0 to +12.07 pp |

The machine transition matrix contains 56 correct→correct, two partly→correct, one
correct→partly and one correct→unsupported. The adjudicated matrix contains 56
correct→correct, three partly→correct and one partly→partly. All other cells are zero.
Full four-category matrices and arm-label counts are exported for every stratum.
Applying the rule to machine labels alone gives stop; adjudication gives inconclusive.
Neither result demonstrates a confirmatory benefit or equivalence.

All 200 answers and judgments are sealed. Four fresh isolated GPT-family review sessions
reviewed 18 targets using the frozen rubric, independently of the Beam judge. These cover
the ten seeded reliability targets and every category-discordant primary pair. One seeded
label disagreement passes the maximum-two gate. Four category corrections were accepted;
one additional fact assessment changed without changing its category. The remaining 182
judgments retain their machine assessments. Review transcripts, delegation, raw session
identity, reasons, and the separately signed supervisor adjudications remain private.

| Adjudicated stratum | n | G | L | R | Difference | Exact p | Retrieved support / required facts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Recent | 44 | 2 | 0 | 0 | +4.55 pp | .50 | 73 / 151 |
| Classic | 16 | 1 | 0 | 0 | +6.25 pp | 1 | 36 / 57 |
| Card-sufficient | 9 | 0 | 0 | 0 | 0 pp | 1 | 12 / 29 |
| Section-only | 51 | 3 | 0 | 0 | +5.88 pp | .25 | 97 / 179 |
| Recent × card-sufficient | 5 | 0 | 0 | 0 | 0 pp | 1 | 6 / 16 |
| Recent × section-only | 39 | 2 | 0 | 0 | +5.13 pp | .50 | 67 / 135 |
| Classic × card-sufficient | 4 | 0 | 0 | 0 | 0 pp | 1 | 6 / 13 |
| Classic × section-only | 12 | 1 | 0 | 0 | +8.33 pp | 1 | 30 / 44 |

These strata are descriptive; their p-values introduce no additional decision thresholds.
RA5's preregistered author-family exclusions also preserve the primary decision rule:

| Excluded author family | Remaining n | G / L / R | Net | Exact p | Paired 95% CI |
| --- | ---: | --- | ---: | ---: | --- |
| Claude | 15 | 1 / 0 / 0 | +1 | 1 | 0 to +20 pp |
| Beam | 50 | 2 / 0 / 0 | +2 | .50 | 0 to +10 pp |
| GPT | 55 | 3 / 0 / 0 | +3 | .25 | 0 to +12.73 pp |

The exports also retain machine sensitivities, all twelve source rows, and empty cells.
Two of the ten frozen study sources have zero pilot questions after prospective allocation
amendments. The primary cluster bootstrap samples the ten-source frame, retaining every
question from each drawn source. In a sparse stratum, draws can contain no questions;
its cluster interval is then NA with the empty-replicate count retained. No replicates are
silently removed. Degenerate zero-width intervals, including card-sufficient paired
intervals, are flagged and do not establish certainty.

### Coverage and missingness

The descriptive top-two section metric uses each question's authored-from required facts
as its denominator. It counts matching support anywhere in the retrieved sections, without
double credit; an authored-from ID hit alone is insufficient. S3's frozen assessor proves
exact supporting spans only. Unmatched paraphrases remain **unresolved**, so these values
are lower bounds on semantic support and cannot establish a retrieval miss.

| Population | Supported / required | Unresolved | All required supported | Authored-from hit |
| --- | --- | ---: | --- | --- |
| Study | 109 / 208 (52.40%) | 99 | 31 / 60 | 31 / 60 |
| Probes | 33 / 40 (82.50%) | 7 | 8 / 10 | 8 / 10 |

Study arm-payload support is 0/208 with all facts absent for closed-book, 0/208 with
208 unresolved for cards, and 109/208 with 99 unresolved for cards plus sections.
The zero exact-span card score does not imply that cards contain no useful evidence.
Adjudicated answer-fact coverage is 198/208, 203/208 and 206/208 for arms 1/2/3,
respectively. Contradicted required facts number 2/0/0; unsupported-claim counts are
21/5/11. One arm-2 judgment records suspected unblinding. Coverage never changes
continuation or sizing, and no missing annotation is converted to zero.

All 31 study questions with completely demonstrated retrieved support receive correct
augmented answers. Three of eight fully supported probes have noncorrect augmented
answers, a descriptive evidence-use failure signal. The other 29 study and two probe
questions have unresolved retrieval support, preventing a clean miss/use attribution.
Probes remain separate: closed-book correct 6/10 versus sections correct 7/10, G=2,
L=1, net +1, p=1, paired and cluster intervals −20 to +40 pp. They do not enter primary
inference and received no additional selective review.

No outcome or scoring row is missing. However, `needed_context` was not collected for
any of the 200 answers, so missing-context rates are NA with denominator 200 missing.
Unique-context token counts and retrieval latency are also unavailable. Provider input
tokens include prompt overhead and are reported separately; they cannot substitute for
unique-context counts. These telemetry limitations are retained without inventing values.

### Resources, costs and assumptions

| Study arm | Input tokens median / p95 | Output tokens median / p95 | Answer latency median / p95 |
| --- | --- | --- | --- |
| Closed-book | 9,038.5 / 9,103 | 824 / 1,370 | 46.786 / 72.583 seconds |
| Cards | 10,574.5 / 11,121 | 861 / 1,209 | 45.731 / 66.112 seconds |
| Cards + sections | 14,875 / 16,190 | 782 / 1,198 | 40.357 / 68.591 seconds |

S3 used 207 answer attempts, 200 judgment attempts and four review turns. All failed
attempts remain counted. Provider-reported costs are unknown for all 411 attempts.
The frozen nominal credit valuation yields USD 4.9110532 for 200 completed answers
(seven failed-attempt costs unknown), USD 0 for judgments on the registered free
endpoint, and USD 0.190048 for review. These are budget valuations, not billed totals.

Both retrieval legs include retries: study cards used 3,001 requests with USD 0.080973018
known reported cost and one unknown; study sections used 3,003 requests with
USD 0.120249066 known and three unknown. Probe sections used 500 requests with
USD 0.017941938 known. Total known retrieval cost is USD 0.219164022, with four
requests unresolved. Local embedding/ranking cost is unknown.

Layer-1 construction and index-build time/cost are separately unavailable. Index creation
made zero Jev calls. Retained structural-repair accounting contains 600 proposals,
554 accepted and 46 unresolved, with zero separate provider calls; attributed session
cost/time remains unknown. This excludes any inference that local construction was free.
S3's operator-authorized cost, token-reserve and runtime exceptions remain specific to
S3. They confer no exception on S5. The historical baseline export remains labelled
provisional; its pins were re-verified against landed PR #1000 as recorded in the
[evidence guide](design-map-depth/README.md). The actual S2/S3 provider pins and
prospective amendments remain sealed.

The 100,000 paired resamples use canonical SHA-256 draws with root seed
`design-map-depth-20261031`, stage `pilot`, purpose `bootstrap`, and sorted question frames.
Percentile indices are 2499/97499. Private frame and draw files allow exact replay.
Source-cluster intervals use the same draw rule modulo the registered source frame.
Ten sources, eight contributing questions, uneven allocation, a small discordant count,
and key specificity limit generalization. The adjudicated card baseline is 93.33% correct,
leaving only 6.67 percentage points of improvement in this observed sample.

Registered sizing still uses delta=.10 and q*=max(q,delta), with observed q=3/60=.05.
It gives n=78 and exact independent-question power .8041753. Exact discordance uncertainty
is [.0104323, .1392432]; using its upper endpoint raises n to 113 at delta=.10.
At delta=.05, n=157 at observed discordance, while the upper-discordance case cannot
reach 80% within n≤200 (power .3984 at 200). At delta=.15, n=52 in these scenarios.
The reference n=170, gain=.15/loss=.05 reproduces .80610244. Correlation and future
baseline accuracy are unknown, and fresh confirmation material has not been validated.
These assumptions provide no unconditional 80% promise or permission to launch S5.

### Phase 2 and next stage

The pilot provides insufficient evidence to continue under the unchanged rule. S5 owns
the required disposition for this outcome. Live confirmation requires a continue verdict,
fresh material, a prospective registration, provider resources and explicit network
authorization; the first gate failed at S4 completion. No S5 live calls were made during S4.

The later operator decision allows one fresh follow-up with n=78. Its clean-section
frame can allocate 52 recent and 26 classic questions across ten books while excluding
all prior author-attempt sections and overlapping spans. The pilot recovery's 800-token
screen is not inherited; strict source support, changed-situation application and
procedure-novelty review still apply to every new draft. There are at most 85 author
attempts, including rejected drafts and transport/schema failures. The S3 dollar,
token-reserve and timeout exceptions do not transfer. Registration and implementation
were committed before the first S5 authoring call. Authoring does not permit answering:
all 78 accepted questions, tags, contexts and the pre-answer GO must be sealed first.

### S5 authoring interruption

The [S5 checkpoint](design-map-depth/public/confirmation.json) records **interrupted**,
not completed or infeasible. Eight isolated author attempts produced one accepted
question, four drafts rejected in pre-answer review, two JSON/schema failures, and
one isolation interruption. On attempt eight, the author requested a shell tool and
Mirror refused the required approval. The no-tools boundary excludes that attempt
and stops further calls. No confirmation answers, judgments or retrieval calls exist.
The original 78-question sample and all limits remain unchanged; 77 questions and
77 author attempts remain, with no spare attempt allowance.

Every raw response, native session record, review decision and source selection is
retained and sealed. Offline checkpoint verification reproduces the candidate/retry
order, source hashes, raw-draft correspondence, native isolation and usage, review
bindings, counts and missingness. It refuses terminal closure. The eight calls used
42,999 uncached input, 14,592 cached input and 41,007 output tokens, with 180.172 seconds
of cumulative provider-call time. Reported dollar cost is unknown for all eight calls;
the registered free endpoint's known-cost subtotal is not presented as total cost.
Coverage and confirmation effect are unmeasured. This checkpoint supplies no new
evidence of retrieval benefit and leaves Phase 2 decisions unchanged.

The canonical layer still supplies stable section identities and reproducible original
source access. This inconclusive result concerns the tested retrieval and answer
configuration. If future authorized evidence supports augmentation, Phase 2 can consider
library-wide layer 1, regenerated cards with claim-level section provenance, and pattern
pages preserving scope, exceptions and disagreements. Those are proposed operator
decisions. Progressive access requires its separate experiment. S6's bounded audit
remains a separate input and authorizes no consolidation.

Local verification must replay private rows, all source/index/review seals, both result
versions, coverage denominators and sizing, then apply the public export allowlist and
source-shingle privacy scan. Public-only verification explicitly leaves private evidence
unchecked. Final-head `ci-ok` remains pending until an authorized PR supplies its run ID,
head SHA and successful result; local results do not satisfy suite-green.

## Retained S1 context

S1 now evaluates all sources and all four fidelity gates before deciding feasibility. Amendment
G2 excludes only navigation targets proven absent from the original archive; present unmatched
headings remain in the denominator. The earlier preflight, G1 and F1 attempts remain sealed.

The [public aggregates](design-map-depth/public/sources.json) report heading, character, block
and size results for every study, probe and declared replacement source. Passing sources receive
private canonical sections, directory indexes, local E5/BM25 section indexes and seeded review
packets. Partial passing artifacts do not authorize S2 when any active study book fails or fewer
than two probes pass. Unresolved PDF block layouts remain failures, not assumed clean conversions.

Private verification replays the original evidence and checks the seals, complete-payload indexes
and seeded packets. Checkpoint verification is not feasibility, supervisor sign-off, S0 completion
or final-head CI. No question, answer, judge or live Jev calls are part of S1.
