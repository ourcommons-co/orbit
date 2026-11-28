---
id: DO-MVRU3BQL6UMO
title: Correct three design-map research reports whose claims their own records do not support
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/project-knowledge-value.md states the lexical miss rate as its own record has it, 26 of 40 (65 percent), and no longer says \"three times in four\" (Results) or \"three misses in four\" (Decision)."
    check:
      command: "! grep -qE 'three (times|misses) in four' docs/research/project-knowledge-value.md && grep -qE '26 of 40|65 percent' docs/research/project-knowledge-value.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/research/design-map-pilot.md no longer says each rejected pair's one-sentence reason is recorded in design-map-pilot/eval-manifest.json, unless the manifest gains a reason for every judged pair; it says where the reasons are kept, or that they are not committed."
    check:
      command: "! grep -q 'reason recorded for each in .design-map-pilot/eval-manifest.json.' docs/research/design-map-pilot.md || grep -q '\"reason\"' docs/research/design-map-pilot/eval-manifest.json"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "docs/research/design-map-build-batch4.md's 'Retrieval spot check across the swap' either has its spot_queries.json, spot_pre.json and spot_post.json committed beside the report, or says they are not committed and the check cannot be re-run from the repository."
    check:
      command: "git ls-files | grep -q 'spot_queries.json' || sed -n '/^## Retrieval spot check/,/^## [^R]/p' docs/research/design-map-build-batch4.md | grep -qi 'not committed'"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a185cb-cd2a-7543-a60c-6914a0bbfc5c, usage: { input: 53761, cache_read: 414336, output: 4038 } }
---

RS-MVNGQRVXFXTJ's audit (docs/research/design-map-test-validity.md, row 20 and Further issues) found three research
reports stating things their own committed records do not support:

- docs/research/project-knowledge-value.md says lexical search missed the source "three times in four" (Results,
  line 136) and "three misses in four" (Decision, line 197). Its own record, a few lines up, is 26 misses of 40
  questions: 65 percent.
- docs/research/design-map-pilot.md (line 68) says Codex's one-sentence reason for each of the 31 rejected pairs is
  recorded in `design-map-pilot/eval-manifest.json` and the flaws log; the committed manifest has no reason or
  causal field.
- docs/research/design-map-build-batch4.md's ten-query retrieval spot check names `spot_pre.json`, `spot_post.json`
  and `spot_queries.json` "beside this note's working files", but none is committed, so the check cannot be re-run.

Correct each claim to what the record supports. Commit the reasons or spot-check files only if they exist and hold
nothing private (no held-out answer key, home folder or person: tests/scan.test.mjs); otherwise say plainly that
they are not committed. Change no figure the records do support.

Found in batches/p14-research-audit/CURSOR.md:24-26, repeated in program 2026-10-27-1 log line 180.

Operator decision (2026-10-28): mint one docs task for all three reports, since one audit found them and each fix
is small.

## Tests that prove it

- AC1 to AC3's greps, each failing on today's text.
- tests/operator-docs.test.mjs (links and anchors in docs/) and tests/scan.test.mjs in the suite.

## Execution record

Agent decision (2026-10-29, yolo): Correct the prose and explicitly identify the uncommitted pair reasons and spot-check files. Why: the manifest and available repository files do not contain that evidence. Alternatives: reconstruct the missing judgments or results (rejected: new work would not recover the original evidence); remove the reported counts and ranks (rejected: the task requires preserving supported figures).

Design map: not applicable; these are corrections to the committed research record, with no new design rationale.

AC1–AC3: their recorded checks pass. Regression checks recompute the lexical miss rate from the committed questions and retrieved codes and pair the artifact-availability statements with repository evidence. AC4 remains pending the final pull request head's ci-ok run; closure is proposed conditional on that result.

Lesson: none.
