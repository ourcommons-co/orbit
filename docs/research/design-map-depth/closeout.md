# Design map source-depth recovery and parked disposition

[Documentation index](../../README.md) · [Study report](../design-map-depth.md) ·
[Evidence and replay](README.md) · [Public recovery record](public/recovery.json)

Research is **parked**, following the operator's November 3 decision at
2026-11-03T08:25:30.514Z. This publication recovers existing analysis and experimental
code. It authorizes no new scoring, authoring, source fetching, S5 restart, map refresh
or EINSTEIN launch. Normal delivery keeps its existing card context.

## What happened

| Stage | Retained result | Relationship to the next stage |
| --- | --- | --- |
| S3 and independent review | 200 answers and 200 judgments, including probes; 18 review targets, one disagreement among the seeded ten | Review gate passed. The earlier public execution checkpoint's `review_complete:false` predates completed independent review. |
| S4 reviewed pilot | Machine: two gains and two losses. Adjudicated: cards 56/60, cards plus sections 59/60; three gains, zero losses, exact p=.25 | Inconclusive under the registered four-net-gain rule. Both tables remain separate in [pilot.json](public/pilot.json). |
| S5 prospective exception | Operator authorized a fresh 78-question follow-up despite S4's verdict | Historical launch authorization changed neither S4's verdict nor the confirmation criteria. |
| S5 interrupted authoring | Eight attempts: one accepted question, four rejected drafts, two schema failures and one isolation interruption; no answers or judgments | Attempt eight requested a shell tool; approval was refused. There is no evidence the tool executed. The immutable checkpoint remains interrupted, never completed or infeasible. |
| Separate real-task trials | Two cases: one slight preference and one tie; neither demonstrated source-dependent added value | These were separate trials, not S5 completion. |
| Experimental selector and v2 replay | Excluded 61 non-guidance sections; both cases returned the exact unchanged card context at the provisional 0.5 cutoff | Established filtering and no-match behavior, not improved usefulness or a validated cutoff. |
| Keyword diagnostic | 12 new scoring requests, 200 earlier requests reused; score overlap remained | Cleanup did not resolve discrimination. Reserved validation calls were unused. |
| Relationship audit | Both development examples previously labeled additive became redundant on rereading briefs/cards | Gate stopped new scoring. Structured descriptors were prepared but never evaluated. A relevant passage missed the final 50 candidates; a 200-candidate trace recovered it with greater reranking burden. |
| November 3 park decision | Further scoring/retrieval experiments parked; S5 not resumed | Targeted source consultation remains plausible; no automatic source augmentation was adopted. |

The adjudicated paired interval was 0 to +11.67 percentage points. A high card baseline
left little observed headroom. This is neither confirmed benefit nor evidence of
equivalence. Exact-span retrieval supported 109 of 208 required study facts; the other
99 were unresolved, not proven absent. Unknown costs and missing telemetry remain
unknown in the [report](../design-map-depth.md) and frozen exports.

The private structured-descriptor sender is retained privately. Seven private checks
passed and one fixture was refused by a symlink guard. Its full failure checks did not
pass; it has no evaluated descriptor result and is not ready for future live use.

## Publication and provenance

The earlier sessions left local commits and CI/publication pending. Later diagnostic
scope expressly excluded publication, and the final closeout treated existing normal
card behavior as already implemented. Retained conversation records and the origin
investigation found no push, PR or merge attempt for these changes. This was a
publication gap, not evidence of a rejected PR or a failed completed confirmation.

Recovery task [EN-MW1TUJHQ8NK4](../../../backlog/en-mw1tujhq8nk4.md) transplants these
deltas onto current main, without publishing retained branch ancestry:

| Delta | Selected source commit | Copy retained privately |
| --- | --- | --- |
| S4 analysis | `427f4caf41f8ad7dd11aeaac4128621e561bc65f` | `e2838b96951b25958b79b88bb21ef9b2e1b80f43` |
| S5 registration/authoring | `cc1307b4e318f4c30372858b4e264683baf70e6d` | None |
| S5 interruption | `7c23aec6a0fd53e2a899660160bc8447c94fd385` | None |
| Research selector | `3764a55472df1df1a241ae54f39349bfd82d59a3` | `0ba6aaac6109c1f6cb3a4769586753ec72e56027` |

The selector copies have identical stable patch IDs. S4 research deltas and resulting
files match; their patch IDs differ because the coverage insertion has different base
context. Each delta is integrated once. Coverage registrations were reconciled with
current main. S4 replay now tolerates at most 1e-12 platform rounding **only in
calculated power fields**. Sealed outputs, discrete decisions, counts, hashes and
verdicts remain exact and unchanged.

The [recovery manifest](public/recovery.json) exports only fixed stage facts, source
commit IDs, opaque evidence IDs and SHA-256 hashes of historical seals. Its private
counterpart resolves those IDs to the original locations and independent preserved
copies. The authorized operator can locate it through this task's origin note and
private recovery records, then set `RECOVERY` to that directory. Public-only checks
cannot reproduce private observations or prove inventory completeness.

The private inventory includes the retained Git bundle, verified restore, all four
candidate worktree inventories, study/trial evidence, original seals and preservation
hold, and the relevant dated conversation decisions. Credentials, client configuration
and disposable dependency caches are excluded. No corpus or provider upload is needed.
Original handoffs and seals remain byte-for-byte unchanged. A separate append-only
publication receipt records the eventual merge and final-head CI evidence.

## Task disposition and cleanup boundary

[S4 T-MVVZKO6P3UYO](../../../backlog/t-mvvzko6p3uyo.md) is proposed closed with verified
local replay, conditional on the publication PR's final-head required CI and merge.
[S5 T-MVVZKOB7KTH7](../../../backlog/t-mvvzkob7kth7.md) is DEFERRED with its original
origin and unmet criteria preserved. Interruption is not terminal completion, and later
trials cannot discharge the confirmation criteria. Adjacent tasks receive no closure
from this recovery.

Private cleanup candidates are limited to the four inventoried S4, S5, selector and
diagnostic worktrees. Original S3/recovery trees remain retained. Publication, archive
verification and a restore test precede cleanup readiness. The existing preservation
hold still requires a fresh reconciliation and an operator decision naming removals.
No deletion is performed here. Corpus, trials, evidence, conversations and recovery
bundles are never cleanup targets. Even after approval, recheck live ownership, HEAD
and unique payload before using the supported narrow cleanup flow; a refusal means
retain, never force deletion or remove a lock.

## Reopening conditions

A future task needs an explicit operator decision and a prospectively registered
question: what source information adds value beyond the actual brief and cards, how
retrieval will find it, and how evaluation will distinguish retrieval misses from
use failures. It must recheck licensing/privacy, isolation, provider resources,
independent review and failure tests. The historical 0.5 setting is neither a
calibrated probability nor a production default. The dormant sender needs full
verification before any live use.

No delivered-work benefit, validated cutoff or structured-descriptor result has been
established. These findings do **not** establish that sources never help. Jev's card
ranking evidence and observed consultation frequency answer different questions from
source depth and delivered-code benefit. This closeout is searchable by existing
repository/history tools; it does not start a new ingestion or experiment system.
