---
id: BF-MVQJ7X35F1EW
title: Allow project-history citations outside routed design domains in check-pr
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    text: "A named regression, project history outside routed domains, proves check-pr accepts a resolved project-map applied citation outside the task's routed design domains, while still rejecting unknown or ambiguous codes and out-of-domain applied design-map entries. It fails before the fix and passes after it, including the CLI with --task and separate fixture maps."
    covers: regression-test
    check:
      command: "grep -q 'project history outside routed domains' tests/design-map-check-pr.test.mjs && node --test tests/design-map-check-pr.test.mjs"
      expected_exit: 0
  - id: AC2
    text: The final PR head's required ci-ok check passes; record its run ID, head SHA and result in the PR body and leave the local suite-green mark unset.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17d0e-696c-7911-a948-d2d4cf0e977e, usage: { input: 39204, cache_read: 320000, output: 4789 } }
---

## What is wrong

Found while completing BF-MVP120L2D2GJ. Its mandatory consultation searches project history before querying
the three routed design domains. A fitting project decision lives in process-and-delivery, outside those
domains. Recording it accurately as applied makes the optional local C2 check fail:

`node ops/design_map_check_pr.mjs --body-file <PR-body.md> --task backlog/archive/bf-mvp120l2d2gj.md`

Observed exit 1: `applied code PH7E3A1915EBAFD447DA5F-S1-FIX_QUEUE_TOOL_NOT_DEMOTE_HOLDS is outside required domains (process-and-delivery)`.
The code exists, is unambiguous, and its directive fits the reported queue defect. C1 checks format only;
the failure is in local code resolution, not the queue implementation or the required CI format check.

## Root-cause hypothesis

`lib/design-map-pr.mjs:87` applies the routed-domain restriction to every resolved map label. The routing
constrains the design-domain queries, while the separately required project-history search is unfiltered.
Confirm with a fixture project citation outside requiredDomains: resolution currently returns false.
If that fixture passes, investigate before choosing a fix. The existing test named
`applied entries outside required domains fail but not-applicable project entries resolve` pins the
current conflicting behavior and must be split to distinguish project history from design guidance.

### Reproduction evidence (before the fix)

Parent: `1ef31858c5a92c59eccb7b487208fec6a832034f`. Only regression tests had changed when running:

```sh
node --test --test-name-pattern='project history outside routed domains' tests/design-map-check-pr.test.mjs
```

Observed exit 1: both the direct resolver and the CLI with `--task` and separate fixture maps fail.
Both report `applied code PH1-S1-HISTORY is outside required domains (process-and-delivery)`;
the CLI still resolves the entry's map as `project` and its domain as `process-and-delivery`.
This confirms the hypothesis at `lib/design-map-pr.mjs:87`: the domain check ignores the already
resolved map label. Unknown and ambiguous code checks precede that condition and must stay intact.
The proposed fix exempts only resolved project-map entries from the design-domain restriction.

## Scope and tests that prove it

Allow applicable project-history citations from other domains without weakening restrictions for design
guidance or changing frozen study assignments. Preserve code existence and ambiguity checks and CI's
format-only behavior. Update the checking-record documentation to explain the source distinction.

Add the named regression beside local resolution cases in `tests/design-map-check-pr.test.mjs`; use its
`maps`, `section` and CLI fixture shapes with separate design and project maps and an explicit task.
Run it against the parent before changing the resolver. Negative cases must cover unknown project codes,
the same code in both maps, and an applied design citation outside required domains. No live map edits.

Related: EN-MVNHYCNTKWAA introduced the PR record checker; EN-MVNHYCNSJOKR requires project-first consultation.
No dependencies: this correction is independent of the stamped-decision parser fix.

## Resolution and validation

The resolver now applies the domain restriction only when the uniquely resolved map is not `project`.
It still rejects unknown and ambiguous codes before considering that exception. C1 format lint,
routing, study assignments and snapshot selection are unchanged. The checking-record documentation
now explains the distinction, including an empty required-domain set.

AC1's exact check passed (exit 0, 26 tests), including both regressions that failed before the fix,
unknown project codes, codes present in both maps, out-of-domain applied design guidance, empty
required domains, frozen study domains, and format-only CI. AC2 remains locally unset; closure is
proposed conditional on the final PR head's required `ci-ok` passing and the PR merging.

Sibling search: inspected `resolveDesignMapRecord` callers, `requiredDomains.includes`, the
outside-domain diagnostic and consultation documentation across `lib`, `ops`, `plugin`, and related
tests. The sole resolver caller is `ops/design_map_check_pr.mjs`; no duplicate restriction or
additional found work was identified.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: project: "Why was project-first consultation chosen separately from routed design-domain queries in the PR record checker?"; testing-and-verification: "Prefer a failing regression and negative boundary cases when fixing source-specific validation."; code-design-and-refactoring: "Prefer the smallest change to the faulty condition when existing validation already resolves the source."; reliability-and-operations: "Prefer rejecting unknown or ambiguous identifiers before applying source-specific validation exceptions."
- none found (project map): "Why was project-first consultation chosen separately from routed design-domain queries in the PR record checker?"
- SDAE-18-BUSINESS_RULE_TEST_SET: applied: tests/design-map-check-pr.test.mjs covers allowed project history, rejected design guidance, unknown and ambiguous codes, and empty/frozen domain boundaries.
- none found (code-design-and-refactoring): no returned applicability fit this conditional bugfix.
- none found (reliability-and-operations): no returned applicability fit this read-only citation resolver.

Consulted through MCP after reproduction and the recorded hypothesis, before the resolver fix;
one project query, one query per routed domain and one fitting get. No live map edits.

## Agent decisions

Agent decision (2026-10-27, yolo): Exempt only uniquely resolved project-map citations from the routed-domain condition. Why: project-history consultation is unfiltered and the resolver already knows the source. Alternatives: expand the routed domain set (rejected: weakens design guidance and changes frozen assignments); exempt codes by their PH prefix (rejected: spelling does not establish map membership).

## Lesson

Lesson: none. The violated source distinction is captured in regression tests and documentation.
