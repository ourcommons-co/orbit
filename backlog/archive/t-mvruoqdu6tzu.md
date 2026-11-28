---
id: T-MVRUOQDU6TZU
title: Confirm the Jev 1.14 reranker gain on the fresh frozen design-map set, with a deeper window, before any production change
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [RS-MVROX0P4GQBJ]
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-jev-rerank-fresh.md has a '## Pre-registered' section committed before any request is scored. It names RS-MVROX0P4GQBJ's frozen query set hash, its pooled judgments and its map hash; how entries in any Jev arm's top five that the pool never judged are judged before scoring, by the same judge, blind to arm, with their count reported; the arms (production hybrid + MiniLM stub, and Jev 1.14 pointwise with design-map-jev-rerank.md's unchanged question and sha256, at windows 50 and 100); the concurrency the p95 is measured at; request and USD ceilings; and the decision rule with a paired test. Then '## Results' and '## Decision'. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/design-map-jev-rerank-fresh.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q '^## Decision' $f && grep -qi 'pooled' $f && grep -qi 'unjudged' $f && grep -q '5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/README.md indexes the report with one line. A committed replay and results file let a committed script recompute every figure without network, as experiments/jev/design-map-rerank.mjs does. No credential, project, person or home folder appears in the committed files (tests/scan.test.mjs)."
    check:
      command: "grep -q 'design-map-jev-rerank-fresh.md' docs/README.md && node --test tests/scan.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Agent decision (2026-10-28, yolo): judge entries that only a Jev arm surfaces before scoring, with RS-MVROX0P4GQBJ's judge and blinding, and require it in AC1. Why: the reused pool covers only that task's two arms, so unjudged Jev results would count as misses and bias the comparison against Jev. Alternatives: score unjudged entries as irrelevant and report the count (rejected: keeps the bias and only discloses it); widen RS-MVROX0P4GQBJ's pool to include Jev (rejected: changes a dispatched task's registered two-arm scope and makes it depend on OpenRouter).

Found work in T-MVQBNLWO24T9 (docs/research/design-map-jev-rerank.md). On the 300 development questions and the frozen fused
top-50, Jev 1.14 pointwise reached MRR 0.6757 and hit@10 0.7667, against MiniLM's 0.4643 / 0.6600 (current-full)
and 0.4466 / 0.6300 (stub). Paired against current-full it gained 33 top-ten hits and lost 1. Its p95 was 1,409 ms
at a 50-wide HTTP fan-out, and it cost about USD 0.00097 per query. The registered rule selected it as a research
candidate. Three things keep that from deciding production:

- Every arm was compared on the same 300 questions, which were written from their target entries and carry single
  targets (design-map-test-validity.md, findings 21, 23 and 24). A reader of the whole passage may gain more from
  that idiom than a cross-encoder does.
- Hit@10 now sits on first-stage recall@50 (0.7700), so a 100-candidate window (recall@100 0.8500) is the next
  quality lever. It doubles the requests and the fan-out.
- The p95 margin is 591 ms, from one pass on one network.

Run the Jev arm on RS-MVROX0P4GQBJ's fresh frozen set of logged agent queries, with its pooled judgments, scoring at
five rows as that task does. Run it against the production stub at windows 50 and 100, with the question unchanged.
RS-MVROX0P4GQBJ pools judgments over its own two arms only, so an entry that only Jev surfaces would be unjudged and
score as irrelevant, which biases the comparison against Jev exactly where it finds something new. Before scoring,
judge every unjudged entry in any Jev arm's top five with RS-MVROX0P4GQBJ's judge, prompt and blinding, mixed among
re-judged pooled entries so the judge cannot tell which are new, and report how many there were. Register the rule
before scoring, for example: adopt only if Jev's pooled hit@5 is higher by an exact paired
(McNemar) test at p below 0.05, its p95 stays strictly under 2 s at the registered concurrency, and the per-query
USD is stated. Otherwise keep MiniLM. The design map only: sending project-map queries to OpenRouter needs its own
decision. Reuse experiments/jev/design-map-rerank.mjs's door, replay keys and budget. Never touch the held-out forty.

## Tests that prove it

- The checks above, and the committed recompute script's output in the pull request.
- A test that recomputes the report's figures from the committed replay and results, and checks the question
  sha256 against every replay record, as tests/jev-design-map-rerank.test.mjs does.

Agent decision (2026-10-29, yolo): test each Jev window against the baseline at McNemar p < 0.025 (Bonferroni over the two windows). Why: two windows are two tests, and the family-wise level should stay at the brief's 0.05. Alternatives: p < 0.05 per window (rejected: about a 10% chance that one of two null windows passes); a fixed sequence, window 50 first at 0.05 and window 100 only if it passes (rejected: drops the deeper window whenever the shallower one fails, which is the case the deeper window exists for).

Agent decision (2026-10-29, yolo): run the 100-wide window as two door clients of 50 side by side, sharing one budget. Why: the OpenRouter door caps one client at 50 in flight, and the brief's 100-wide window is one query's whole window at once. Alternatives: raise the door's cap to 100 in experiments/jev/typesafe.mjs (rejected: changes a shared module and its pinned test for one study); run window 100 at concurrency 50, two waves (rejected: measures a slower lookup than production would run).

Agent decision (2026-10-29, yolo): judge each affected query's whole original pool plus its new entries in one turn, keeping committed grades for pooled entries and reporting the re-grades as agreement. Why: the judge then sees a list shaped like the original turn and cannot tell which entries are new, and the pooled labels stay RS-MVROX0P4GQBJ's. Alternatives: judge only the new entries (rejected: the judge would know every item is new); replace pooled grades with the re-grades (rejected: discards the committed judgments the brief names).
