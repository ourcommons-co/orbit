---
id: T-MW1GHX9PVIFT
title: "Router D5: build the test-proven evaluator qualification and run it for G2"
kind: feature
status: DONE
owner: agent
stream: implement
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "The harness docs/research/router-d5.mjs selects eligible changes deterministically from the frozen seed, runs each case's proof and discards any case whose proof does not hold (a flawed half that passes its proof, a correct half that fails it, or a check that is not deterministic), blinds each packet (no history, commit message, pull request text, class or pair marker) and scores results exactly as docs/research/router-d5-protocol.md says, including a void run counting as missing. Fixture cases with a stub evaluator and stub author prove each rule; no model is called."
    check: { command: "node --test tests/router-d5.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: docs-updated
    text: "docs/research/router-d5-results.md records the frozen manifest hash, the case sources, every review's verdict by anonymous case id, disagreement, cost against the granted caps, label errors, the pass, fail or inconclusive verdict by the protocol's rules, and what the result does not show. A stop at a cap is reported as inconclusive."
    check: { command: "grep -q 'Verdict' docs/research/router-d5-results.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 158.385867, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 2115, cache_creation: 5237530, cache_read: 492243433, output: 901424 }, context_pct: 69.9 }
---

Build and run [the D5 protocol](../docs/research/router-d5-protocol.md) inside its grant: 88 Claude reviews at most
$2.00 each and $200 in total at list prices, at most 3,000 banked Codex credits, one attempt within 24 hours. No step
asks the operator to judge a case: every label is proven by running something. The operator's only part is
recording the verdict from their own terminal (`orbit router gate record`), which an agent session cannot do.

Keep the answer key, flawed artifacts and raw transcripts out of the repository, in `~/.orbit-router-d5/`; the results page cites anonymous case ids. Run the evaluator with read-only tools and check each session's
tool log for access to the key or the source repository. The fixtures use a stub evaluator and a stub author only at
the process boundary.

Tests that prove it: tests/router-d5.test.mjs over a scratch repository with fixture tasks: each flaw class's proof
holding and not holding, a nondeterministic check discarded, a packet searched for leaked markers, a voided run, either
review's error counting against an artifact, each pass, fail and inconclusive boundary, and a label error excluded.

Agent decision (2026-11-04, yolo): caps of $200 at list prices ($2.00 per review) and 3,000 Codex credits, replacing the $60 and 1,000 first drafted. Why: the operator approved higher caps and left the figures open, and a review of real code is unmeasured, so a stop at a low cap would waste the run. Alternatives: keep the $60 and 1,000 (rejected: the operator asked for higher, and more than $0.68 a review would stop the run inconclusive); no cap (rejected: the protocol requires frozen caps).

Agent decision (2026-11-04, yolo): keep Claude as the evaluator and Codex as the case author, and leave OpenRouter models out. Why: the flaws must not come from the evaluator's model family, and OpenRouter's tool-using route is unqualified. Alternatives: swap to a Codex evaluator with Claude-authored cases (rejected: the session authoring cases would be the same family as the operator's main worker and the protocol is already drafted around one evaluator; it can follow as a second run); use a cheap OpenRouter model as the evaluator (rejected: unqualified route, and it would send the repository to another host for no need).

Agent decision (2026-11-04, yolo): raise the label-error limit from 2 to 6. Why: a trial review proved a real defect in merged code (T-MW1WHC2F13X0), so a good evaluator could find more than two and end inconclusive for being right; 6 matches the clean-rejection limit. Alternatives: keep 2 (rejected: it punishes a reviewer for finding real defects); no limit (rejected: a bad verifier test could then excuse any number of false rejections); replace label-error cases and re-review (rejected: chooses cases by outcome after unblinding).

Agent decision (2026-11-04, yolo): report D5 as a fail although the accepted flaw may be an unfair case and the other limits are in dispute, and do not rerun it. Why: the rules were frozen before any review, so changing or excluding anything after unblinding would void the gate; a rerun needs new cases and a new grant. Alternatives: exclude the unfair case and report a pass or inconclusive (rejected: choosing cases by outcome); rerun at once with a tighter case rule (rejected: spends without knowing from the triage whether the reviewer over-rejects).
