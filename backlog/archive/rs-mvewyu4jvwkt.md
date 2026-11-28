---
id: RS-MVEWYU4JVWKT
title: Design and critique verified PR evidence reuse across a closure-only head change
type: RS
status: DONE
owner: agent
stream: plan
kind: docs
points: 2
depends_on:
  - RS-MVEUZHJ0KP7D
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: the proposed docs/research/pr-closure-evidence-reuse.md has Current proof, Candidate boundary, Failure cases, Cost and attempts, Authority, Critique and Recommendation sections, with a cross-provider Socrates critique and dispositions beside it. Current claims are paired with checks of the named source; proposed interfaces are marked proposed. Every current path and command exists. The heading check proves structure only; the substance is reviewed in the PR."
    check:
      command: "f=docs/research/pr-closure-evidence-reuse.md; test -f $f && for s in 'Current proof' 'Candidate boundary' 'Failure cases' 'Cost and attempts' 'Authority' 'Critique' 'Recommendation'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "tests/operator-docs.test.mjs pairs the study's present-tense claims with the workflow, tested-tree judge and acceptance audit; tests/operator-help.test.mjs still passes. The study supplies a builder-reviewable recommendation or evidenced rejection, not a changed brief, workflow, check or release gate."
    check:
      command: node --test tests/operator-docs.test.mjs tests/operator-help.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Found by the overlap-local-suite study and its cross-provider critique: honest closure after local green triggers another full PR matrix. Study whether runner-produced evidence can safely carry across a narrowly verified closure-only head change while auditing the closing revision; recommend before any implementation.

Read docs/research/overlap-local-suite.md and its critique/dispositions. That study rejects a briefs-only
rollout: .github/workflows/test.yml classifies the whole PR diff, and ops/acceptance_evidence.mjs audits newly
archived DONE tasks only after closure. Current chain/base-verdict.mjs proof reuse is not cross-head PR reuse.

Settle these questions from source and recorded ordinary runs, with no benchmark or extra measurement suite:

- Define the exact proof relationship between the earlier validated merge tree and the closing head, including
  base movement, workflow changes, fork/untrusted provenance, superseded or cancelled runs and stale artifacts.
  A path under backlog is not proof of harmlessness: task criteria and their check commands live there.
- Keep the full local suite and its hold, truthful marks/closure in the same PR, required hosted platform
  coverage, and runner-produced final-revision acceptance checks. Decide whether any candidate changes the
  current trust boundary or the meaning of validated before main; identify those as operator decisions.
- Specify fail-closed fallback to a fresh full matrix, ordinary merging authority, failure recording and recovery.
  Evaluate both serial closure publications and a future overlap use; do not assume draft alone proves safety.
- Account for the extra publication even if its matrix is reused. Preserve the more-than-1.35-attempts rule over
  ten accepted units, its post-rollout semantics and publication/rerun/cancellation breakdown. Use measured audit
  costs as well as suite costs; no claim that the closing audit is free.
- Compare a narrow reuse proof, a pending-closure audit and keeping the current serial order. Recommend only
  with explicit evidence and unresolved assumptions. If recommending implementation, mint it as found work;
  no implementation or rollout follows automatically from this study.

## Tests that prove it

- Grep current claims paired with source greps/tests; extend tests/operator-docs.test.mjs for the study and
  run tests/operator-help.test.mjs. Proposed interfaces must be explicitly marked, not asserted to exist.
- The heading check is a review item. Save the cross-provider critique and resolve each finding beside the study.
- Run the task's one final full suite through the existing slot; never run a suite just to collect timings.

Agent decision (2026-10-19, yolo): mint an agent-owned evidence-reuse study with operator decisions identified before implementation. Why: the overlap critique found a concrete lead but no safe proof or saving has been established. Alternatives: implement cross-head reuse now (rejected: changes evidence trust without a reviewed design); route all research to the operator (rejected: source analysis is delegable and only the resulting policy decisions are reserved).

Agent decision (2026-10-19, yolo): recommend keeping the current serial order, mint no reuse implementation, and mint BF-MVF5W26G1LBN as the one found-work task. Why: no follow-up publication in 42 recorded PRs met the strict closure-only rule, final-head PR reuse moves the matrix to main, overlap with reuse breaks the preserved 1.35 rule, and the remaining savings need operator trust decisions. Alternatives: mint an implementation task for the narrow reuse proof (rejected: no recorded qualifying case, unsafe while suite tests read task files, and six operator decisions unresolved); mint a pending-closure audit (rejected: it saves no publication on its own and cannot replace the closing-revision audit).
