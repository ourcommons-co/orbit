---
id: EN-MW1GTUWDR4DW
title: "Allow quality-gated agent minting independently of execution grants and mint caps"
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 8
depends_on: ["RS-MW1GTSV1HZL1"]
blocked_reason: null
created: 2026-11-04
origin: {"by":"operator","via":"seedling","note":"~/orbit-dev-ideas/2026-11-04-a-bunch-of-different-ideas-for-seedlings-and-min.md"}
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "Implement proposed contract v1 in docs/research/mint-quality-policy.md: agent-origin work can be drafted and, after applicable quality gates pass, minted/landed through its authorized task branch without operator approval even when the executing run has mint:none, exhausted legacy mint slots or no program membership. Capture remains idempotent and preserves agent/run/session provenance and related-task evidence; no fabricated run/unit is used. Do not make every draft immediately dispatchable. Fixtures exercise standalone, BATCH, drain-origin and lean-mint capture, repeated/concurrent capture and historical Morse origins. Retired coordinators are not restored."
    check:
      command: "test -f tests/agent-mint-quality.test.mjs && node --test tests/agent-mint-quality.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "Quality selection uses task characteristics and fixed mandatory rules, not points alone. Verify schema/check coverage, meaningful evidence references, dependency graph integrity and contract-required assessment/review receipts. A structured drafter assessment is supported; Jev remains optional and disabled for gate authority unless separately qualified. Missing, failed, stale, malformed or revision-mismatched evidence never yields readiness. Unknowns remain preserved and actionable for repair/research. Tests drive the real capture/readiness entry points, including low-point authority work, policy docs, false or stale receipts, cycles, missing prerequisites and optional-classifier outage."
    check:
      command: "test -f tests/agent-mint-quality.test.mjs && node --test tests/agent-mint-quality.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: behaviour-test
    text: "Free task capture never widens implementation scope, execution caps, budget or irreversible-action authority. Existing dependency completion, prerequisite-claim verification, well-scoped launch checks and BATCH admission remain necessary. Drain fold-in keeps its existing grant and origin boundary; folded-in drafts cannot launch. Preserve surviving legacy event/origin readers and archived program/grant data without restoring the removed runtime; historical full replay uses the old revision. Old slots are not execution permission. Implement proposed backlog.mintQuality v1/off configuration: adopters default off, Orbit explicitly opts in, and off restores legacy capture restrictions. Update shared authoring instructions and rendering paths coherently."
    check:
      command: "test -f tests/agent-mint-quality.test.mjs && node --test tests/agent-mint-quality.test.mjs tests/run.test.mjs tests/drain-scope.test.mjs tests/readiness.test.mjs tests/yolo-grant.test.mjs tests/backlog-lint.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: docs-updated
    text: "docs/DRAIN.md, docs/CONFIG.md, docs/OPS-MENU.md, backlog documentation and shared mint guidance describe capture versus qualification versus execution admission, repair/recovery and provenance. Add changelog.d/en-mw1gtuwdr4dw.md with the new policy, compatibility and opt-out; do not edit CHANGELOG.md directly. Required chain-brief edits stay within one section per brief per PR; split a necessary further brief change into a dependent task rather than silently expanding it."
    check:
      command: "test -f tests/agent-mint-quality-docs.test.mjs && node --test tests/agent-mint-quality-docs.test.mjs tests/operator-docs.test.mjs tests/yolo-briefs.test.mjs"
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
    - { kind: doc, ref: docs/research/mint-quality-policy.md, from: RS-MW1GTSV1HZL1 }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
    - { kind: path, ref: chain/plan-check.mjs }
    - { kind: doc, ref: batches/STANDING-GRANT.md }
  outputs:
    - { kind: path, ref: tests/agent-mint-quality.test.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: chain/plan-check.mjs, ac: [AC3] }
    - { kind: path, ref: tests/agent-mint-quality-docs.test.mjs, ac: [AC4] }
  effects:
    writes: [lib/mint-quality.mjs, ops/backlog_cli.mjs, ops/readiness.mjs, ops/mint_land.mjs, ops/drain.mjs, plugin/lib/autonomy.mjs, chain/briefs/AGENT.md, chain/plan-check.mjs, batches/STANDING-GRANT.md, .orbit/config.json, plugin/lib/config.mjs, plugin/skills/orbit-mint/SKILL.md, docs/DRAIN.md, docs/CONFIG.md, docs/OPS-MENU.md, backlog/README.md, tests/agent-mint-quality.test.mjs, tests/agent-mint-quality-docs.test.mjs, tests/yolo-briefs.test.mjs, changelog.d/en-mw1gtuwdr4dw.md]
    changes: [backlog-schema, chain-brief, config-schema]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

## Implementable baseline (2026-12-01)

RS-MW1GTSV1HZL1 supplies [proposed contract v1](../docs/research/mint-quality-policy.md). Implement that baseline
without waiting for an experiment: drafter characterization plus deterministic union of base/nature/path gates;
missing, failed, stale or unknown mandatory assessments hold readiness. Preserve asserted versus executed/reviewed
trust and reject fabricated execution receipts. Jev is optional advisory data, disabled by default, and can neither
waive a gate nor automatically block readiness. Do not restore the removed Jev service or design-map ceremony.

The report specifies proposed receipt digests, invalidation, draft/rejected/qualified dispositions, idempotency,
repair ownership, Seedling reuse and the proposed v1/off setting. Use canonical kind/spec validation. Check edge
reasons against the consumer/source, not graph validity alone. Preserve scope and origin grants at execution.
The tests in this task must drive production create/ready/lean-mint/drain entry points, including ID rebinding,
stale source/context, malformed receipts, unsupported edges and capture races; do not merely import the report's
test-local reference model. The report's synthetic cases are compatibility examples, not classifier gold labels.

Use static import coverage for fixtures; current main forbids hand-maintained extra maps. The earlier scope
named removed program files, tests and docs. Do not recreate them: `chain/run.mjs` validation,
`ops/backlog_cli.mjs` origin compatibility and immutable historical revisions provide the compatibility boundary.
Morse is also retired (`docs/MORSE.md`); retain its old origins without a new materialization path. Keep the
standing-grant landing restriction below: this research note does not grant a worker authority to approve its
own grant change. No paid experiment is adopted by this task.

Agent decision (2026-12-01, yolo): implement proposed contract v1 with drafter-plus-rules readiness and preserve retired services only as historical data compatibility. Why: this ships quality capture without a paid dependency and matches current main. Alternatives: block implementation on Jev qualification (rejected: no mint-workload evidence or paid grant); restore program, Morse and design-map runtimes (rejected: reverses their retirement and expands scope).

## Review note (2026-11-27, checked at 8d7d78b2)

Partly overtaken, and still waiting on RS-MW1GTSV1HZL1: AC1 implements "the versioned baseline contract delivered
by RS-MW1GTSV1HZL1", and that research's output (docs/research/mint-quality-policy.md) does not exist yet. The edge
is a real prerequisite.

What has changed since this was written: outside BATCH, an agent can already mint without a cap. A standalone,
drain or Morse session mints found work under the found-work step (plugin/lib/autonomy.mjs, `FOUND_WORK_STEP`),
yolo rule 5, the dispatch brief and a drain's fold-in. The caps that remain are BATCH's: the unit brief
(chain/briefs/AGENT.md), the standing grant's `mint: none` (batches/STANDING-GRANT.md), chain/plan-check.mjs and
the legacy mint slots. No quality gate exists beyond lint and readiness. #1577 added a lean landing path for a
session's mint; it did not change who may mint. So what this task still delivers is the quality gate, and capture
under BATCH without a slot.

The checks all fail today (each requires a test file the task creates). They run whole files; when the research
lands, name the tests after its contract, one per criterion, and grep for each. AC4's changelog entry is a
fragment, changelog.d/en-mw1gtuwdr4dw.md. The body's open question, whether a quality finding blocks readiness, is
the research's to answer; if it does not, route this task with that one question.

**Landing.** This task edits batches/STANDING-GRANT.md, the operator's recorded grant, and the mint rules every
agent follows. The worker opens the pull request, gets its checks green, and then routes this task to the operator
(`route EN-MW1GTUWDR4DW ops --detail "access: the operator reviews a change to the standing grant; pull request
#<n> is green"`) instead of queueing the merge.

Agent decision (2026-11-27, yolo): a pull request that edits the standing grant is left for the operator to merge. Why: the grant is the operator's approval in their own words, and a worker merging its own change to it would be approving itself. Alternatives: let the worker merge on green (rejected: self-approval of a grant); keep the grant file out of the task (rejected: the criteria require the cap to change).

T-MWLNU11QVDX4 edits the same found-work text and is better landed first; it is not a prerequisite. Config files
are also written by EN-MWYB7VFH1BHX and NF-MWYB9589QOU9. `consequence: high`, `complexity: consequential`: it
changes what an unattended agent may add to the backlog. Files this task creates: lib/mint-quality.mjs, the two
test files and the fragment.

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Re-point the active capture and admission cases to standalone dispatch, BATCH and drain-origin discoveries, including drain fold-in under its grant; retain program slot/event/grant fixtures only for compatibility, and document current behavior in docs/DRAIN.md while keeping docs/PROGRAM.md historical.

## Summary

The operator trusts agents to identify scope boundaries and capture follow-up tasks. Today authorisation.mint and program slot limits can prevent even that capture. Implement the predecessor's quality contract so valid discoveries enter the backlog independently of permission to execute them, without replacing the old cap with routine operator signoff.

## Scope, evidence and tests

Wait for RS-MW1GTSV1HZL1's implementable baseline, then use it as the specification rather than inventing a Jev threshold. Any genuinely unresolved product change is routed with the precise missing decision; ordinary implementation choices are the builder's. A live Jev experiment is not required to ship the drafter-plus-rules baseline and is not authorized by this task.

Inspect plugin/skills/orbit-mint/SKILL.md, ops/backlog_cli.mjs new/origin/readiness paths, chain/briefs/AGENT.md section 5, chain/program-check.mjs, chain/program-model.mjs, chain/program-runtime.mjs mintSlot, event validation and program intake. Model notes are evidence inputs, not permission to execute shell or modify grants. Define version/upgrade handling as the predecessor specifies; preserve read compatibility and do not mass-rewrite archived tasks.

Exercise proposed gating with actual fixture entry points. Seed stale assessment hashes, missing referenced evidence, forged reviewer records, classification uncertainty, duplicate proposals, slot exhaustion and concurrent capture races. An otherwise passing quality assessment cannot manufacture execution admission. Keep tests isolated with temporary HOME and withoutOrbitEnv. Explain which checks are deterministic and which rely on reviewed semantics; do not claim lint proves problem validity. Extend affected-test mappings for changed policy/brief fixtures.

## Dependencies and related work

Depends on RS-MW1GTSV1HZL1. Historical NF-MVHOHD043ECX supplies shared authoring, NF-MUW7E2Q7RX8Y supplies program mint slots, EN-MV3G8P9YASX6 provenance, EN-MVIXIGRMYLHT preimplementation checks. EN-MW1GTT08VOEV is adjacent operator intake, not a required predecessor for agent capture.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Agents may mint freely without operator approval and may decide scope boundaries, including capturing sufficiently evidenced, duplicate-checked work that their current run cannot execute. Task creation must meet a quality gate covering the specification/description, acceptance-criterion standards, a proper dependency-mapping exercise, and proposed tests that clarify the acceptance criteria. Existing execution-scope controls remain separate. Consider design-map/project-map references as evidence of applicable process and quality standards; their exact enforcement is not yet decided. Chosen over retaining existing mint caps as a restriction on task creation, because the operator trusts agents to capture valid follow-up work and does not want to be its bottleneck.

Operator decision (2026-11-04): Use stratified review and quality enforcement based on the nature of the proposed task; points alone cannot determine the required review. Explore a judge/classifier, potentially Jev, that assesses a mint proposal to determine applicable quality gates, with consistent system enforcement. Selecting applicable gates and establishing whether they are met are distinct concerns; Jev is a candidate, not an approved or proven implementation. This replaces the earlier binary choice between reviewing every task identically and author self-review alone.

Operator decision (2026-11-04): Drafter self-assessment is an acceptable option to explore; the operator expects it to be mostly correct. Explore Jev as a complementary sense-check for hallucinations and unusual edge cases that could mislead the gate-selection system. This is openness to a drafter-led assessment with a cross-check, not a requirement that Jev replace the drafter or certify every task. How often to invoke it and whether its findings block readiness remain undecided; its effectiveness is a hypothesis to test.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.

Agent decision (2026-11-04, yolo): Split delivery into seven tasks: stratified quality policy/evaluation design; adaptive Seedling intake; removal of the operator MINT menu choice; multiline composer investigation; bounded concurrent-split design; verified landing progress; and quality-gated free agent minting. Keep the last dependent on the policy task and the menu change dependent on adaptive intake. Why: the independent UI/lifecycle improvements can progress while classifier, composer and orchestration choices get evidence. Alternatives: one large implementation task (rejected: mixes independent surfaces and unresolved designs); research every topic before any implementation (rejected: delays the already-agreed intake and landing behavior).

## Validation at mint

The proposed test/report paths are intentionally new. The non-suite commands guard those paths before running tests, so absent implementation fails instead of a zero-test run appearing green. No implementation or test success is claimed by this task draft. Canonical template: templates/kinds/feature.md.

Mint validation (2026-11-04): backlog lint passed across 791 task files. The main checkout's backlog CLI ran lint --run-checks EN-MW1GTUWDR4DW in the assigned backlog worktree and returned 0 with no already-passing warnings; suite-green checks were intentionally skipped by that command. ready EN-MW1GTUWDR4DW --json returned ready:true, unknown:false, reasons:[] (structural readiness only, not dependency clearance or proof of implementation). No done marks were set and no local whole-suite run was made.
