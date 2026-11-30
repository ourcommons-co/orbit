---
id: RS-MW1GTSV1HZL1
title: "Define stratified mint gates and a bounded drafter/Jev evaluation"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: {"by":"operator","via":"seedling","note":"~/orbit-dev-ideas/2026-11-04-a-bunch-of-different-ideas-for-seedlings-and-min.md"}
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/mint-quality-policy.md specifies a versioned, task-nature-based gate contract covering evidence/duplication, bounded specification, observable ACs, dependency reasons, proposed behavior/regression/failure tests and applicable map guidance. It separates drafter characterization, deterministic gate selection, verification and dispatch readiness; mandatory rules cannot be waived by a score. Current claims cite inspected code; proposed interfaces are labelled proposed. The substance is reviewed in the PR; the command establishes artifact presence and runs contract fixtures."
    check:
      command: "f=docs/research/mint-quality-policy.md; t=tests/mint-quality-policy.test.mjs; grep -Eq '^Contract version: [0-9]+' $f && grep -q 'a mandatory gate cannot be waived by a score' $t && node --test $t"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    text: "Review item: the same report defines a compatible rollout for free agent capture despite run mint:none or exhausted slots, while preserving execution admission, provenance, deduplication and old program/event replay. It names exact integration sites, draft/rejected/ready handling, invalidation rules, failure/retry ownership, project defaults and opt-out. A decision table with at least twelve cited or explicitly synthetic cases includes low-effort authority work, policy-changing docs, ordinary docs, missing dependencies, stale evidence, ambiguous premise and overlapping gates; fixture assertions reject missing required gates and demonstrate that points alone do not select a profile."
    check:
      command: "f=docs/research/mint-quality-policy.md; t=tests/mint-quality-policy.test.mjs; grep -q '^## Decision table' $f && grep -q 'a proposal missing a required gate is rejected' $t && grep -q 'points alone do not select a profile' $t && node --test $t"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    text: "Review item: a predeclared evaluation protocol compares rules, drafter assessment plus rules, and the same workflow plus Jev. Define independently reviewed labels, family-separated development/held-out sets with negative and ambiguous cases, missed-gate and unnecessary-review measures, corrected versus introduced errors, repeatability and full-cost accounting. Specify payload boundary, model/rubric pins, abstention/fallback and a proposed explicit call/spend ceiling; do not execute paid inference or claim classifier effectiveness. Select an implementable non-Jev baseline now and identify which future adoption decision remains contingent on evidence. Extend the already-minted implementation task rather than duplicate it; mint any additional adopted follow-up with concrete criteria in this PR."
    check:
      command: "f=docs/research/mint-quality-policy.md; grep -Eq '^Baseline selected: ' $f && grep -Eq '^Spend ceiling \\(proposed\\): ' $f"
      expected_exit: 0
      timeout_s: 300
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes the required ci-ok whole-suite checks, including privacy scan and operator documentation tests. Record CI run id, head SHA and result in the PR body; leave local suite-green unset until that evidence exists. Follow repository affected-test and shell syntax checks; unit agents do not run npm test locally."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: plugin/skills/orbit-mint/SKILL.md }
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
    - { kind: doc, ref: docs/MORSE.md }
    - { kind: doc, ref: docs/research/lean-mint-path.md }
    - { kind: doc, ref: docs/research/jev-results.md }
  outputs:
    - { kind: doc, ref: docs/research/mint-quality-policy.md, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/mint-quality-policy.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [docs/research/mint-quality-policy.md, tests/mint-quality-policy.test.mjs, "tests/fixtures/mint-quality-policy/**", "tests/fixtures/review-coverage-extra/*.json", backlog/en-mw1gtuwdr4dw.md, "backlog/*.md", docs/README.md]
  capabilities:
    required: [node-tests, design-map]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22c88-21d6-78d0-b599-05fffa7adcc8, usage: { input: 116169, cache_read: 2537088, output: 23739 }, context_pct: 30.9 }
---

## Delivery decision (2026-12-01)

Agent decision (2026-12-01, yolo): select drafter-plus-deterministic-rules contract v1; unresolved mandatory findings block quality readiness and Jev remains advisory. Why: the approved quality requirement can be enforced now without claiming unmeasured classifier authority or adding a blanket reviewer. Alternatives: let a score waive missing gates (rejected: defeats mandatory quality); block every mint on independent Jev review (rejected: no mint-workload evidence, paid authorization or need for a universal reviewer).

Agent decision (2026-12-01, yolo): use current standalone, BATCH, lean-mint and drain paths, preserving removed program, Morse and design-map interfaces only as historical compatibility evidence. Why: these services were removed after the brief was written and the baseline must match current main. Alternatives: restore retired runtimes (rejected: contradicts retirement and expands scope); ignore legacy records (rejected: loses provenance and compatibility required by AC2).

Agent decision (2026-12-01, yolo): replace the brief's superseded extra-map instruction with direct JSON imports and an automatic coverage-selection test. Why: current main explicitly forbids hand-maintained extra maps and already traces static imports. Alternatives: restore an extra map (rejected: violates the current coverage invariant); weaken the invariant test (rejected: reverses repository policy for one research task).

The research note and offline fixtures are the outputs; no live evaluation is adopted or run. The existing
dependent EN-MW1GTUWDR4DW is extended with the concrete baseline, current integration paths and builder tests.
Local closure remains conditional on final-head CI and merge; AC-SUITE stays unmarked locally. Semantic policy
and evaluation recommendations are review items in the PR, not facts established by fixture success.

## Review note (2026-11-27, checked at the head after #1583)

Still wanted, and not settled by what has landed. A spec block was added and the three checks, which were nearly
identical, now each test their own criterion.

Neither output exists, and the lean-mint research says in so many words that the quality gate for agent mints is
left to this task. EN-MW1GTUWDR4DW depends on this one, and that edge is a real prerequisite.

**What has changed around it**, and belongs among the integration sites the note must name:

- Outside BATCH an agent already mints found work with no cap (the autonomy rules); the remaining cap is BATCH's.
- Morse has a capture path, `orbit morse propose-mint` (docs/MORSE.md).
- The lean-mint research minted `orbit mint --from` (NF-MWYB9589QOU9) and a generality scan in lint
  (EN-MWYB7VFH1BHX).
- Programs are retired. AC2's "exhausted slots" and "old program/event replay", and the program files named
  below, describe legacy code: keep replay working, design nothing new on it.

The checks passed on a placeholder note and an empty test file. Each now names what it needs: AC1 a line starting
`Contract version:` and the test 'a mandatory gate cannot be waived by a score'; AC2 a `## Decision table` heading
and the tests 'a proposal missing a required gate is rejected' and 'points alone do not select a profile'; AC3
lines starting `Baseline selected:` and `Spend ceiling (proposed):`. All three fail today. A new test file needs
its entry in the coverage map (tests/fixtures/review-coverage-extra/).

It runs no paid inference. One question may come back to the operator: whether a quality finding blocks
readiness. If the research does not settle it, route that one question and finish the rest.

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Re-point the quality contract and evaluation to standalone, BATCH and drain-origin capture with execution admission separate; treat program mint slots as legacy compatibility evidence, and account for drain fold-in under its existing grant.

## Summary

Agents can already use orbit-mint, but BATCH mint grants and program slots can prevent capture. The operator has approved free capture subject to consistent quality, separate from execution authority. Specify the smallest enforceable contract before EN-MW1GTUWDR4DW implements it. This is policy/design research with offline contract fixtures, not a production classifier integration or a broad model survey.

## Scope, evidence and tests

Use existing canonical templates, readiness and provenance; avoid a competing specification system. Relevant code: plugin/skills/orbit-mint/SKILL.md; ops/backlog_cli.mjs:250-350; ops/kind-gaps.mjs; backlog/README.md readiness contract; chain/briefs/AGENT.md section 5; chain/program-check.mjs, chain/program-model.mjs and chain/program-runtime.mjs mint-slot; docs/PROGRAM.md. Evaluate evidence for each dependency, not just graph validity. Guidance must record applicability or none found rather than arbitrary citation counts. Apply equivalent standards to equivalent operator and agent tasks and permit reuse of Seedling evidence.

No live model calls, new provider setup, production writes or blanket extra merge reviewer. Read docs/research/jev-results.md, jev-citations.md, design-map-brief-gate.md and acceptance-evidence.md: their workloads and adoption decisions differ. Jev's shipped use in ops/design_map_jev.mjs excludes project-map payloads. Sources: https://docs.typesafe.ai/introduction and https://docs.typesafe.ai/cookbooks/classifying_rag_passages . Recheck documentation; vendor examples do not establish Orbit performance.

Tests should evaluate explicit fixture policy cases and compatibility examples, not merely count document headings. Mark human/AI semantic assessments as review items; source/hash presence proves identity, not truth. Record unmet evidence honestly. The baseline contract must be specific enough for the dependent builder to proceed without waiting on a paid Jev experiment.

## Dependencies and related work

EN-MW1GTUWDR4DW is the dependent implementation. Historical: NF-MVHOHD043ECX, T-MUV5TF88XFS5, EN-MVIXIGRMYLHT, RS-MUY1I3BGQE9V, RS-MUY1I3R9SNTP, RS-MUY1K1B03Y5Y, RS-MUZ4A7WP9P1P, T-MVQBNM05YQEK, T-MVTDP8C3CBRK. None is an unfinished prerequisite.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Agents may mint freely without operator approval and may decide scope boundaries, including capturing sufficiently evidenced, duplicate-checked work that their current run cannot execute. Task creation must meet a quality gate covering the specification/description, acceptance-criterion standards, a proper dependency-mapping exercise, and proposed tests that clarify the acceptance criteria. Existing execution-scope controls remain separate. Consider design-map/project-map references as evidence of applicable process and quality standards; their exact enforcement is not yet decided. Chosen over retaining existing mint caps as a restriction on task creation, because the operator trusts agents to capture valid follow-up work and does not want to be its bottleneck.

Operator decision (2026-11-04): Use stratified review and quality enforcement based on the nature of the proposed task; points alone cannot determine the required review. Explore a judge/classifier, potentially Jev, that assesses a mint proposal to determine applicable quality gates, with consistent system enforcement. Selecting applicable gates and establishing whether they are met are distinct concerns; Jev is a candidate, not an approved or proven implementation. This replaces the earlier binary choice between reviewing every task identically and author self-review alone.

Operator decision (2026-11-04): Drafter self-assessment is an acceptable option to explore; the operator expects it to be mostly correct. Explore Jev as a complementary sense-check for hallucinations and unusual edge cases that could mislead the gate-selection system. This is openness to a drafter-led assessment with a cross-check, not a requirement that Jev replace the drafter or certify every task. How often to invoke it and whether its findings block readiness remain undecided; its effectiveness is a hypothesis to test.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.

Agent decision (2026-11-04, yolo): Split delivery into seven tasks: stratified quality policy/evaluation design; adaptive Seedling intake; removal of the operator MINT menu choice; multiline composer investigation; bounded concurrent-split design; verified landing progress; and quality-gated free agent minting. Keep the last dependent on the policy task and the menu change dependent on adaptive intake. Why: the independent UI/lifecycle improvements can progress while classifier, composer and orchestration choices get evidence. Alternatives: one large implementation task (rejected: mixes independent surfaces and unresolved designs); research every topic before any implementation (rejected: delays the already-agreed intake and landing behavior).

## Validation at mint

The proposed test/report paths are intentionally new. The non-suite commands guard those paths before running tests, so absent implementation fails instead of a zero-test run appearing green. No implementation or test success is claimed by this task draft. Canonical template: templates/kinds/docs.md.

Mint validation (2026-11-04): backlog lint passed across 791 task files. The main checkout's backlog CLI ran lint --run-checks RS-MW1GTSV1HZL1 in the assigned backlog worktree and returned 0 with no already-passing warnings; suite-green checks were intentionally skipped by that command. ready RS-MW1GTSV1HZL1 --json returned ready:true, unknown:false, reasons:[] (structural readiness only, not dependency clearance or proof of implementation). No done marks were set and no local whole-suite run was made.
