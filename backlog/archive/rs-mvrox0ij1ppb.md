---
id: RS-MVROX0IJ1PPB
title: Run the registered design-map re-test's headroom pilot and paired questions on the fourth intake and an adopting product repository's history
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-test-guards-1-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-retest.md records stages 0 to 2 of the re-test registered in docs/research/design-map-test-validity.md '## Re-test design', applied as written: the preconditions with the command that verified each; per half (project map, design map) the frozen question set's hash, the seed string `design-map-retest-20261028`, the pinned answering and judge models, the closed-book pilot score against the 7-of-10 stop, and, for a half that passed, the 30 paired answers with the per-question retrieval record; and the verdict per half under that decision rule. Its substance is reviewed in the pull request; the check proves the structure."
    check:
      command: "f=docs/research/design-map-retest.md; test -f $f && grep -q '^## Stage 1' $f && grep -q '^## Stage 2' $f && grep -q '^## Decision' $f && grep -q 'design-map-retest-20261028' $f && grep -q 'design-map-test-validity.md' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/README.md indexes the report with one line, and neither the report nor any committed result file names the product repository, a person or a home folder: product-half questions, keys and answers stay in the product repository or the private study folder, and the Orbit report publishes their counts, hashes and verdicts only."
    check:
      command: "grep -q 'design-map-retest.md' docs/README.md && node --test tests/scan.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18cba-fd39-79d2-abb6-f4ec073ca46f, usage: { input: 74625, cache_read: 1547520, output: 11191 } }
---

From RS-MVNGQRVXFXTJ (docs/research/design-map-test-validity.md), which audited the earlier design-map tests and
registered a re-test of the operator's hypothesis: with consultation required and production retrieval, the map
helps implementing agents in real product work. This task runs the re-test's first two links; its third, the
real-world arm, is RS-MVNHYCNU96A6, extended to the adopting product repository and run only for a half that passes
here.

Do exactly what '## Re-test design' registers, without changing a rule after an outcome:

- **Stage 0.** Verify every precondition by its command. The operator names the adopting product repository; if no
  repository is named, or its config lacks the project map or `designMap.log`, route `ops` with `access:` and the
  missing item, and run nothing.
- **Stage 1.** Per half, the first 10 seeded questions closed-book; a half with 7 or more correct stops there with
  "no headroom". The design half draws from the live map's held-out entries of the fourth intake's agent, coding
  and testing books (208 at registration); the project half from the product project map's held-out decisions and
  incidents. Questions are written from each entry's cited source by a session that never answers.
- **Stage 2.** For a half that passed, the 30 reserved questions closed-book and with the routed consultation
  procedure over production hybrid search with reranking, arm order alternating, judged blind; the verdict by the
  registered six-net-correct rule.

Record the live map's hash at each stage; a change between stages is drift and is re-verified before the next.
Allow one retry only for a transport or schema failure, keeping both attempts. Stop at a provider headroom block
or the unit's budget; missing results stay explicit.

## Tests that prove it

- The checks above, and the report's figures recomputed from its committed result files (counts and hashes for the
  product half) by a script beside the report, named in the pull request with its output.
- tests/scan.test.mjs passes on the report and its result files.

Operator decision (2026-10-29, at plan review): the adopting product repository is named; the operator has a local
checkout with an `.orbit/` config, and Orbit's rules keep its name out of this file. The operator passes the
checkout path in the dispatch note. Stage 0 applies as written: the unit verifies each precondition by its command
(on 2026-10-29 that checkout's `designMap.log` had no entries yet) and routes `ops` with the missing item if any
still fails. Why: stage 0 is the registered gate; naming the repository does not by itself satisfy it.

Run record (2026-10-30): Stage 0 stopped before questions or model answers. The named repository's search and
map/split checks pass, but the registered brief command returns only a pointer: all 81 backlog rows lack kind
and a required route. Routed ops with access for the missing production consultation integration. Both halves
remain unrun; docs/research/design-map-retest.md and its aggregate result files retain the evidence. AC1's
structural check can pass without satisfying its pilot and paired-answer substance; leave AC1 open. No protocol
amendment, no duplicate found-work task, and no closure while this prerequisite is missing. Lesson: none.

Unblocked (2026-10-30): the adopting repository now emits an Orbit `kind` for every task (its PR 1753, merged
02:58Z; this machine's checkout pulled at 03:5xZ). Re-checked from that repository's root by the supervising session:
its backlog reports kinds on all 80 open tasks (38 bugfix, 26 feature, 13 docs, 2 refactor, 1 ops-view), and
`task_brief.mjs <id> --design-map` renders `## Design map (a bugfix)` and `(a feature)` with routed domains and the
full consultation procedure. Re-verify stage 0 by its commands, then proceed with stages 1 and 2 as registered.

Agent decision (2026-10-30, yolo): return the task to an agent now that its stage 0 blocker is fixed upstream, rather than re-asking the operator. Why: the route's stated condition (the production consultation procedure renders in that repository) is now met and checked. Alternatives: keep it routed until the operator re-confirms (rejected: the condition is mechanical and verified); re-register stage 0 (rejected: the registered procedure now works unchanged).


Resumed run (2026-10-30): Re-verified every Stage 0 command; the procedure now renders for a real bugfix and
all 80 rows have kinds. Both live map hashes and splits are unchanged; the adopter's searches still report the
local cross-encoder with Jev disabled. Frozen 40 project questions from cited sources, then collected ten fresh
closed-book answers and ten blind judgments: 0 correct, 8 partly, 2 wrong. The seeded ten-item operator review
packet is ready privately and unfilled. Nine book files cited by the first 40 design candidates were not located,
so that half has no questions or answers. Stage 2 remains unrun. Routed ops with access for sources and review;
AC1 remains open and no task closure is proposed. Evidence: docs/research/design-map-retest.md and resume.json.

Agent decision (2026-10-30, yolo): pin the answer model to the adopting program's explicitly configured Codex lane, gpt-6.1-sol at high effort, and the other-provider judge to claude-sonnet-5-5 at high effort before answers. Why: the registered answer settings must match a real implementing lane and its effort is explicit. Alternatives: infer settings from this dispatch (rejected: it is not a product program); use an unpinned model alias (rejected: it would not satisfy registration).

The independent operator adjudication remains required; no decision substitutes for it. Lesson: none.

Operator supplies received (2026-10-30): the ten independent Stage 1 re-judgments are complete: 1 correct,
8 partly, 1 wrong, compared with the blind machine's 0 correct, 8 partly, 2 wrong. Exactly two disagreements
pass the registered adjudication limit; the project half establishes headroom. All ten reviewed answers match
the sealed originals, including the restored final review answer. The raw save, operator notes and enum mappings
remain private. The nine cited book sources were supplied, copied into separate new private directories and
converted there; no source names, paths or text enter Orbit. Passage matching and design authoring remain unrun.
The obsolete route for those two supplied items is cleared.

Continuation stop (2026-10-30): before any new model call, `orbit chain headroom --json --provider codex`
returned a quota block at 100 percent of the seven-day allowance, with reset reported as 2026-11-04T10:08:40Z.
The registered stop rule applies. No new author, answer or judge session ran; no provider substitution, retry
or budget increase was attempted. Project Stage 2 remains unrun and the design pilot is still missing ten answers.
The task remains open with owner operator and stream needs_operator, BLOCKED for this new headroom condition.
Resume the same frozen project set and private study after headroom returns, rechecking live hashes and splits
before advancing. AC1 remains substantively open; this checkpoint is not a proposed task closure.

Agent decision (2026-10-30, yolo): clear the resolved route and retain operator ownership in needs_operator with a provider-headroom blocked reason. Why: the operator supplied both old prerequisites and requested route removal, while the registered rule requires stopping at the newly observed provider block. Alternatives: retain the old route (rejected: it falsely requests supplied materials); change the answer provider (rejected: it breaks the pinned implementing-lane settings).

Lesson: none.

Headroom restored (2026-10-30 ~08:55Z): the operator reset the Codex allowance; `orbit chain headroom` reads Codex 7d 0%. The provider-headroom block recorded in #980 is cleared; the task returns to the agent to resume from the sealed continuation with fresh precondition and drift verification.

Agent decision (2026-10-30, yolo): return this task to TODO, owner agent, now that its only blocker (Codex headroom) is cleared. Why: the operator review and sources were already supplied, and dispatch refuses a BLOCKED row. Alternatives: keep it BLOCKED until the original 2026-11-04 reset (rejected: the allowance is already restored); leave owner operator (rejected: nothing in it needs an operator action now).

Resumed (2026-10-30): headroom restoration verified; continuing the sealed study with fresh preconditions and drift checks.

Agent decision (2026-10-30, yolo): freeze paired-question routing before answers, using the production bugfix route for incident sources and feature route for decision sources. Why: the registered questions represent repair and implementation choices, and these kinds render the required production procedure. Alternatives: use one bugfix route for every question (rejected: decision questions would inherit repair-specific domains); let the answering model choose domains freely (rejected: it would not enforce production routing).

Continuation record (2026-10-30): Fresh Stage 0 and split checks pass with no map drift. Forty design questions
were authored from the supplied private passages and frozen before ten isolated answers and blind judgments:
7 correct, 3 partly, reaching the registered ceiling. The ten-item independent review packet is ready privately.
Both retrieval snapshots exclude all held-out entries. Four project pairs completed, but the private MCP launch
omitted the configured runtime manifest and returned BM25-only results with null rerankers. The initial snapshot
preflight failed to reject that degradation. Stopped further model calls; retained all eight exposed answers,
52 missing answer slots and 60 missing judgments. A read-only recovery probe confirms both cross-encoders with
the existing runtime setting, without replacing any answer. Routed product for the rule-clash: the registered
retry rule cannot replace completed, nonconforming answers. AC1 remains open and no closure is proposed.

Agent decision (2026-10-30, yolo): preserve the four degraded pairs and stop for a protocol disposition. Why: the hybrid/rerank requirement was not met, and the completed BM25 answers are not transport or schema failures. Alternatives: replace those answers after fixing the harness (rejected: an unregistered post-exposure retry); continue and claim the six-net-correct rule on mixed retrieval conditions (rejected: it would not test the registered treatment).

The separate required operator review of the design pilot remains outstanding.

Lesson: none.

Operator decision (2026-10-30): resolve the PR #991 route. (1) Protocol disposition: run the same questions in both arms. Re-run the four project pairs' retrieval answers under the registered treatment (production hybrid retrieval with cross-encoder reranking, runtime setting supplied); keep their closed-book answers, which the fault did not touch; preserve the four BM25-exposed answers as nonconforming with a sensitivity line in the report; then run the remaining 26 pairs. None of the eight answers had been judged, so the replacement cannot follow outcomes. (2) Independent reviews: the operator delegated the registered independent operator reviews to Claude, a different model family from the pinned Codex judge, graded blind against the keys. Claude reviewed the design pilot packet on 2026-10-30: 8 correct, 2 partly, 0 wrong, 0 unsupported; one disagreement with the machine judge (within the two-disagreement limit), so the design half's 7-of-10 ceiling stop is confirmed. The project stage-2 independent review is likewise Claude's: prepare its packet as registered and route for it, then publish.


Recovery record (2026-10-30): Re-verified Stage 0 and both held-out splits with no drift. Supplied the configured
runtime manifest to the private MCP launch; the read-only probe and first completed treatment query log confirm
cross-encoder reranking. All 134 primary treatment queries also retain vector-ranked rows and rerank scores.
Replaced only the four authorized retrieval answers, retained their closed answers and all original BM25 evidence,
then completed the remaining 26 pairs. All 60 primary answers and 60 blind machine judgments are retained; no
retries, fallback stops or provider blocks occurred. The machine counts are closed 0 correct, 20 partly, 7 wrong,
3 unsupported; retrieval 9 correct, 14 partly, 5 wrong, 2 unsupported. The numeric rule passes at +9 correct and
-2 wrong, pending independent review. Eight questions retain late second project queries as explicit procedure
deviations. The four unjudged BM25 substitutions bound net correct at 8 to 12 and additional wrong at -3 to 1.

The supplied design review is folded in: 8 correct and 2 partly, one disagreement, confirming no headroom.
Actual sealed pins remain Codex for answers and Claude for machine judgments; the operator's delegated Claude
review is recorded without a claim that its model family differs from the machine judge. Different questions
ran in batches while each new pair kept its frozen arm order and each model call used a fresh isolated session.

The ten seeded Stage 2 target judgments have a private blind packet with both arms' answers, the original rubric
and no machine verdicts, plus a sealed pre-review copy. Routed ops for the delegated review as instructed.
No publication or task closure is proposed before that handoff returns. AC1's structural check passes but its
independent review remains open; AC2 remains satisfied; AC3 awaits final-head CI on publication. Evidence:
docs/research/design-map-retest.md and design-map-retest/recovery.json. Lesson: none.


Publication record (2026-10-30): The operator supplied the completed delegated Claude Stage 2 review and
instructed publication and landing. All ten sampled targets retain the sealed questions, keys, source lines and
both answers. Review counts are 2 correct, 6 partly, 1 wrong, 1 unsupported; the same targets' machine counts
are 0 correct, 7 partly, 2 wrong, 1 unsupported. Exactly two disagreements pass the registered reliability gate.
The full primary machine totals remain unchanged: +9 net correct and -2 additional wrong, so the project half
passes Stage 2 and is eligible for RS-MVNHYCNU96A6's real-world arm. The design half retains null, no headroom,
confirmed by its independent review. The completed review route is removed. Review provenance, both packet
hashes, counts and verdicts are public; all product content and review notes remain private. The source metadata
calls the machine judge Codex, but sealed pins identify Claude; the report retains that distinction and the
operator's delegation without inventing a different-family review or an exact reviewer model pin.

Agent decision (2026-10-30, yolo): retain all 60 primary machine verdicts and use the ten delegated reviews only for the registered disagreement gate. Why: the registration tests judgment reliability with that sample, and both halves now have a verdict. Alternatives: substitute the ten review verdicts into the full totals (rejected: selective replacement changes the registered scoring); re-run disputed judgments (rejected: disagreement is not a transport or schema failure).

AC1 is substantively met, including both final verdicts and the retained recovery limitations. AC2 is locally
verified; AC3 stays pending final-head CI without a local suite-green mark. Closure is proposed conditional on
CI and merge. Stage 3 is separate and unrun by this task. No new model calls. Lesson: none.
