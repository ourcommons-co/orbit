# UI and specification intake gate plan

> **For agentic workers:** Use superpowers:executing-plans for this bounded research task.

**Goal:** Enforce the prior pilot ceiling and make a justified no-intake decision reproducible.

**Architecture:** Reuse the frozen pilot evaluator and inventory. Add a research decision artifact,
reviewed existing-entry citations and a report; test them against the actual taxonomy, map reader
and citation handling. No runtime or corpus changes.

**Tech Stack:** Node built-in tests, JSON evidence, Markdown, existing map utilities.

**Spec:** `backlog/archive/t-mvoc0ydlk2tr.md` and `docs/research/design-map-ui-spec-coverage.md`.

## Global constraints

- Work only in the dispatched worktree; no paid intake, distillation, publication or live-map writes.
- All three strata met the frozen >=80% stop ceiling. Do not repeat exposed questions.
- A new experiment requires concrete unmet questions, fresh preregistration and decision-changing
  source-assisted comparison. No such experiment is justified by the supplied evidence.
- Whole-suite evidence comes from final-head CI; do not run the full suite locally.

## Review focus

- Incomplete or duplicated questions, answers or judgments cannot count as a completed gate.
- Registration and question/result hashes must precede and bind the original responses.
- AA notes must neither disappear nor migrate to AAA; WCAG is a versioned standard, not an RFC.
- Multiple citations from one source do not become multiple independent sources.
- Reviewed topic tags preserve existing domains and are proposals, not published corpus edits.

## Task 1: No-intake evidence and regression checks

**Files:** Create `docs/research/design-map-ui-spec-intake.md`,
`docs/research/design-map-ui-spec-intake/decision.json`,
`tests/design-map-ui-spec-intake.test.mjs`, and
`tests/fixtures/review-coverage-extra/design-map-ui-spec-intake.json`.

**Interfaces:** Consume existing `gate`, `summarize`, `readMap`, canonical/distiller `DOMAINS`
and RFC citation validation. Produce an offline, hash-bound research decision, not an intake API.

- [x] Run both non-suite AC checks before creating paths; both exit 1.
- [x] Write failing artifact/report tests and mutation cases for the five review risks above.
- [x] Record the stop decision, five existing entries with original citation metadata and reviewed
  tags, free primary source relevance, and AA/AAA clause support. Explicitly record candidate
  inputs, outputs, retained units, duplicate and faithfulness checks as none.
- [x] Add affected mappings for every direct artifact and code input; run the selected test files
  and both AC commands. No operator-facing workflow changes, so no help changes.
- [x] Fresh branch review; address important findings, mark local AC1/AC2 and propose task closure.
  Commit explicit paths; landing and final-head CI evidence/attempts are tracked in the PR body.

Agent decision (2026-10-26, yolo): Keep intake stopped and execute this bounded plan inline. Why:
all strata meet the frozen ceiling and no fresh unmet question is evidenced. Alternatives:
repeat the exposed pilot (rejected: contaminates the evidence); start a generic source intake
(rejected: sparse tags and one already-scored miss do not establish decision-changing gain).

Review: the fresh reviewer verified original registration against Git and found one important
normative-status ambiguity. Separated informative notes from normative exceptions and added
the previously tested dragging criterion's actual exceptions. New assertions failed before
the correction and pass afterward. No fresh question or source-assisted arm was run.
