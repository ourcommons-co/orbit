# Design map source sections: adoption decision and status

[Closeout](closeout.md) · [Study report](../design-map-depth.md) · [Evidence and replay](README.md)

**Decision (operator, 2026-11-09): adopt cards plus source sections, opt-in.** A project that turns it on gets the
cited source sections with its design-map cards. The study stays parked: this adopts what it found, and it starts no new
scoring, authoring or confirmation run. The build is [T-MW8FZ44KMNUQ](#the-build), below.

## Why

The study asked whether adding complete source sections to the design-map cards an agent already gets makes its
answers better. On the 60-question pilot (S4), after independent review:

| Arm | Correct of 60 |
| --- | ---: |
| No design map | 52 |
| Cards | 56 |
| Cards plus two source sections | **59** |

Three answers went from partly correct to correct and none got worse. The registered rule needed four net gains to
call it a confirmed benefit, so the study recorded it as inconclusive (exact p = .25; paired 95% interval 0 to +11.67
percentage points). The automated judge alone scored the arms level (58 and 58, two gains and two losses). Two later
real-task trials gave one slight preference and one tie. No harm was found after review, and the likely gain is small.

## What it costs

From the S3 run (the study report's "Resources, costs and assumptions"):

| Per lookup | Cards | Cards plus sections | Difference |
| --- | --- | --- | --- |
| Input tokens, median / p95 | 10,574.5 / 11,121 | 14,875 / 16,190 | about +4,300 / +5,100 (+41%) |
| Output tokens, median | 861 | 782 | slightly fewer |
| Answer latency, median | 45.7 s | 40.4 s | no slower |
| Section retrieval | – | USD 0.12 known over 3,003 requests | negligible |

In an agent session the extra context stays for the rest of the session: an agent that looks things up three to five
times carries roughly 13,000 to 25,000 more input tokens. Billed provider costs were never recorded, and building the
source index was never costed. That is why the setting is opt-in, and why the build records the tokens it adds.

## Status of the study, 2026-11-09

| Stage | Task | Status | Where it lives |
| --- | --- | --- | --- |
| S1 canonical source layer and section index | T-MVVZKNIS2F01 | IN_REVIEW; the build may reuse its index | branch `feat/t-mvvzknis2f01-anchored-private-source-library` |
| S2 preregistration and questions | T-MVVZKNVN7XX4 | DONE | archived task; branch kept |
| S3 pilot run and independent review | – | complete: 200 answers, 200 judgments | private study evidence |
| S4 reviewed pilot | T-MVVZKO6P3UYO | reconciled by EN-MW1TUJHQ8NK4 | [pilot.json](public/pilot.json) |
| S5 confirmation | T-MVVZKOB7KTH7 | DEFERRED, interrupted, not resumed | [closeout](closeout.md) |
| S6 consolidation audit | T-MVVZKOFTIALE | DONE | archived task; branch kept |
| Recovery and publication | EN-MW1TUJHQ8NK4 | DONE (PR #1195) | [closeout](closeout.md), [public record](public/recovery.json) |

The retained worktrees were removed on 2026-11-08 (four) and 2026-11-09 (eight), each after a recheck and with a
release receipt in the private recovery folder. Every branch was kept. Their commits are in the private recovery
folder's two verified bundles: `retained.bundle` (S4, S5, selector and one diagnostic) and
`retained-held-2026-11-09.bundle` (S1, S2, S6, the S3 trees, the re-test and the other diagnostic). Study evidence,
trials and seals stay in that folder and in their original private roots.

Known gap: the private recovery verifier also requires every published file to stay byte-identical on main, so any
later edit to one (for example a task's done mark) fails it. T-MW8FZ4L6W088 makes it check publication at the merge
commit instead.

## The build

T-MW8FZ44KMNUQ turns the decision into a setting: `designMap.sections`, off unless a project turns it on. The
studied configuration was two complete sections retrieved with the same query as the cards, alongside five card
previews and two full cards, with no score cutoff. The build follows that as closely as the production map allows,
and it logs the tokens each lookup adds so the cost above can be checked in use.
