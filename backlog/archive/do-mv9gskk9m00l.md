---
id: DO-MV9GSKK9M00L
title: "Document the measured CI workflow for an adopting project, including platform coverage and conditional remote capacity"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on:
  - RS-MVA7HZQGJ4PK
blocked_reason: null
created: 2026-10-15
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-15-modernised-validation-architecture.md", session: "e9be1203-9873-4b26-9484-dd461a2365ed" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/ADAPTER.md describes the workflow actually landed after RS-MVA7HZQGJ4PK: backlog scope, Ubuntu shards and required macOS on ordinary pull requests, required ci-ok, verified tested-tree reuse on main, the full Ubuntu/macOS fallback on non-backlog main pushes without proof and all merge groups, the switch that disables reuse and backlog skipping, and the measured choice of remote capacity. Every claimed current job or variable exists in test.yml. Describe CI_RUNNER and self-hosting as current only if CH-MV9F0FMXJBYP landed; otherwise clearly label them proposed and optional. Explain that two repository registrations on one box do not create capacity and need a shared heavy-job limit or separate capacity. Orbit supplies guidance and the baseCiStatus re-export, not a project's workflow. The heading check proves presence only; reviewers verify correspondence against the workflow and measurement report."
    check:
      command: grep -q "A project's CI workflow" docs/ADAPTER.md && test -s .github/workflows/test.yml && test -s docs/research/validation-after-optimisation.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item, operator-amended 2026-10-19 for this documentation-only task: accept the preserved local suite at revision 902a78de02c7c9dda861f80005f1cc5c73237ef4 with exactly 2392/2393 passing, zero skips/cancellations and only the named BACKLOG PTY driver rejects Opened output from a live shell without a surviving raw-mode view timeout tracked by BF-MVD9FJJZGLYK. Any other local failure is outside this carve-out. Preserve exit 1, the complete log/hash and diagnostic limits; do not describe the local suite as green or the PTY defect as fixed/independent. Changes since that run must remain docs/backlog-only. Scan, operator-docs and review-inventory checks must pass, and final-revision required CI must execute and pass both Ubuntu shards and macOS with verified tested-tree proof before merge. This task-specific acceptance amendment neither skips the test nor changes other tasks or release gates. The command below checks documentation; reviewers verify the recorded local failure and hosted evidence."
    check:
      command: node --test tests/scan.test.mjs tests/operator-docs.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The final-revision hosted whole-suite gate passes: both Ubuntu functional shards, the macOS functional suite and required ci-ok execute and pass with verified tested-tree provenance before merge. No test is excluded, skipped or weakened by the local AC2 carve-out. The acceptance audit may record this npm test criterion as covered by its same-revision hosted suite dependency; that is hosted suite coverage, not a claim that the preserved local run passed."
    check:
      command: npm test
      expected_exit: 0
---

**Prime directive: increase accepted work per elapsed hour without compromising validation quality.**

## End state

docs/ADAPTER.md carries the measured workflow shape an adopting project can reproduce. A self-hosted box is optional; the document must remain useful when existing hosted CI meets the speed and quality gate.

## Plan

1. Follow RS-MVA7HZQGJ4PK and read the workflow that actually landed. Describe scope, Linux validation, the required aggregate, required PR macOS and main coverage through verified reuse or full fallback.
2. Explain local full-suite coordination and the provider-neutral evidence gate before removing duplicate local runs.
3. Include self-hosting and CI_RUNNER as implemented only if their task landed. Otherwise mark them proposed. Explain shared-repository capacity, queues and fallback without claiming a new registration adds cores.
4. Review every command and job name against code; record the research decision and limits. Each adopting project owns its workflow and measures its own workload.

## How success is measured

The adopting project can reproduce the applicable checks without losing platform coverage. Compare accepted units per hour, full-suite CI duration including queue/setup, local contention and retries. Do not promise a speedup from a nominal CPU count.

## Decisions

- Agent decision (2026-10-16): Follow the measurement rather than require a VM. Document the actual selected remote configuration and label optional infrastructure as proposed until implemented. The 2026-10-15 shared-box choice is now conditional on measured need and operator selection. Alternatives: retain a mandatory VM dependency (rejected: hosted CI may meet the gate); describe proposed CI_RUNNER wiring as current (rejected: an adopting project would copy a workflow that does not exist).

- Operator decision (2026-10-15): the adopting project (the only other Orbit user) runs the same stack as this repository, so preview environments (Vercel, Railway, Render, ECS) are not a lever there; the four CI tasks apply to it through its own workflow, one self-hosted box can serve both repositories, and Orbit documents the reference workflow shape in docs/ADAPTER.md rather than shipping the workflow.

## Corpus entries relied on

- SEAG-23-CI_DECIDES_WHICH_TESTS_WHEN: each stage's test set is documented.
- SEAG-22-REDUCE_HETEROGENEITY_FOR_AUTOMATION: one shape across repositories makes the automation (the gate, the judge, the briefs) hold everywhere.


- Agent decision (2026-10-19): reconcile AC1 with the operator-approved macOS trial already landed in PR #400. Required macOS runs on ordinary PRs; main may reuse verified tested-tree evidence instead of rerunning it. The criterion check and full-suite requirement remain unchanged. Why: the original post-submit-only wording was superseded, and final Socrates S2 identified it before this task starts. Alternatives: document the obsolete split (rejected: contradicts shipped workflow); remove platform requirements (rejected: would weaken coverage).

## Local validation — 2026-10-19

Under the original criterion, AC2 was unmet: the one side-priority full suite on `902a78de02c7c9dda861f80005f1cc5c73237ef4` passed 2392/2393 in 705.523 seconds, exit 1. The sole failure was the BACKLOG PTY negative-control timeout already tracked as BF-MVD9FJJZGLYK. Its isolated pass does not replace the full-suite criterion, establish a repair, or prove independence from this change. Runtime and test files are identical to the preceding green #14 suite; only documentation and task/evidence records differ.

The operator subsequently amended AC2 for this task only, accepting this exact failed run with the single named carve-out and all other checks intact. No unchanged suite retry or repair of the sibling task is claimed. Full evidence is in `docs/plans/validation-delivery/validation-decision/DO-MV9GSKK9M00L.md`.

## Operator acceptance amendment — 2026-10-19

The operator selected an explicit AC2 carve-out for the known PTY timeout and task closure under that amended criterion. The original whole-suite-passes requirement is superseded for this documentation task only. The local result remains failed (2392/2393, exit 1); acceptance of the task is not a green local-suite result. BF-MVD9FJJZGLYK stays open, and independence from this change remains unproven. The final revision must still pass required Ubuntu/macOS CI and tested-tree verification before merge.

AC2 is now classified as a documentation/evidence review item with executable documentation checks, rather than suite-green with an npm-test coverage marker. Its audit can report those checks passing; that does not certify the waived local case. No test selection, timeout, runtime implementation, audit implementation or broader release gate changes.

AC3 separately retains the task kind's required whole-suite check as the unchanged, complete hosted platform gate. This preserves the suite-green schema requirement without relabelling the failed local attempt.
