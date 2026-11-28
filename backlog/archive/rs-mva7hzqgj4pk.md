---
id: RS-MVA7HZQGJ4PK
title: Measure validation after local suite coordination and CI deduplication, then decide whether extra remote capacity is needed
type: RS
status: DONE
owner: agent
stream: implement
points: 2
depends_on:
  - EN-MV9FDO59O055
  - CH-MV9F0FMRN54S
blocked_reason: null
created: 2026-10-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/validation-after-optimisation.md and companion validation-after-optimisation.json record a fixed observation window after both dependencies land and local coordination is installed. Include run IDs, revisions, runner configuration, eligible full-suite PR count, queue/setup/test/acceptance/total CI durations, merge-to-next-unit delay, local full-suite overlap, retries, known defects and accepted units per elapsed hour. Exclude lint-only/tree-equal-only runs from the full-suite speed sample; retain them separately for cost. Compare pre/post windows and explain missing observations. These checks prove artifact presence and JSON syntax only; reviewers verify source records, calculations and conclusions."
    check:
      command: test -s docs/research/validation-after-optimisation.md && node -e "JSON.parse(require('fs').readFileSync('docs/research/validation-after-optimisation.json','utf8'))"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: the report's Decision section records sufficient, trial-needed, or insufficient-evidence, identifies the bottleneck and a bounded next action without buying capacity. Preserve the release gate: one complete program stage with full-suite PR ci-ok under five minutes, no stalled runs and intact platform coverage on the selected remote configuration. Report the existing 1.35-attempts-per-PR quality measure over ten accepted units; fewer observations cannot establish that measure. If current hosted CI qualifies, say no VM is required. If extra capacity is warranted, compare a managed larger runner and self-hosting on total time and operating cost. If data is insufficient, leave downstream blocked and name remaining observation work. The heading check does not prove substance; reviewers verify the decision."
    check:
      command: grep -q '^## Decision' docs/research/validation-after-optimisation.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes when this research task is completed and landed, including scan and operator-docs checks. This is future task validation, not an instruction to run a suite while merely minting the task.
    check:
      command: npm test
      expected_exit: 0
kind: docs
---

**Prime directive: increase accepted work per elapsed hour without compromising validation quality.**

## Why

The recorded Mac incident establishes local full-suite contention. GitHub CI already runs remotely, so replacing its host does not by itself remove local work. Measure the residual bottleneck after the local lock and CI deduplication before treating a VM as necessary.

## Plan

1. Wait for EN-MV9FDO59O055 and CH-MV9F0FMRN54S, including its corrected macOS/base-verdict behaviour. Verify the installed local lock is in use without changing a live program.
2. Observe ordinary program work and CI remotely. Prefer existing logs and job timings; do not start competing local full suites to manufacture a baseline. Separate CPU execution, runner queue, setup, acceptance evidence and platform-evidence waits.
3. Record the sample, source run IDs, revisions and calculations in the two artifacts. Report medians and upper-tail durations with sample size; do not call an underfilled sample proof of the release gate.
4. Record the decision. Current hosted CI may be sufficient. If not, identify whether more CPU would address the measured delay and specify a short managed/self-hosted comparison with spending still owned by the operator.
5. EN-MV9GSKJYWB8L stays BLOCKED until its speed and quality gate is evidenced. Closing this measurement task alone does not release it. CH-MV9F0FMXJBYP stays DEFERRED unless the decision and operator select self-hosting; a managed-runner trial does not require implementing that task.

## Decisions

- Agent decision (2026-10-16): make measurement an explicit backlog deliverable in the operator's five-step sequence. Additional remote capacity is conditional; the acceptance threshold is provider-neutral. Do not modify the currently running program or purchase infrastructure under this research task. Alternatives: infer capacity need from the Mac incident alone (rejected: remote CI is a different bottleneck); make measurement an informal note only (rejected: downstream dispatch needs an explicit evidence deliverable).


- Operator decision (2026-10-19): finish this measurement and its combined Socrates review, then the adopting-project documentation, before a later qualification program. The runbook amendment explicitly defers that program; the under-five-minute/no-stall/platform gate, ten-unit quality measure and twenty-unit audit requirement remain unmet where stated. No capacity purchase, local-suite removal or new option is authorised. Required task validation is unchanged.
