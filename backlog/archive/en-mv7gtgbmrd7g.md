---
id: EN-MV7GTGBMRD7G
title: Socrates eval report carries a judgment column per finding for the operator's adjacency and review-minutes record
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The eval's Markdown report prints, under each note, one line per finding with a blank judgment field (`judgment: ` and the allowed values: matched, adjacent, useful, incidental, wrong) and, under each profile, a `Review minutes:` line left blank for the operator, and `--json` carries the same empty fields; a test over the stub reviewers proves the lines and fields are there and empty."
    check:
      command: node --test tests/socrates-eval.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md says the matcher's recall is a coarse signal, that the operator records a judgment per finding and the review minutes per profile in the report, and that adjacent findings count when a profile is compared."
    check:
      command: grep -q 'adjacent' docs/SOCRATES.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0

---

Found by the design-map pilot NF-MV66KDY2QYDS (docs/research/design-map-pilot.md, "What would change", items 3
and 4). Across four critic runs the matcher's words matched one planted flaw in four, while a reading of the
findings showed the architect profile raising the mechanism behind two of three flawed notes without naming the
flaw; and no run recorded the operator's review minutes, the cost the critique asked to measure beside recall. The
report has nowhere to write either. This adds the fields, empty, where the operator fills them; it does not ask a
model to judge another model's findings.

Agent decision (2026-10-14, yolo): judgments are recorded in the report the eval writes, not in the sidecars. Why: the sidecars are the frozen answer key and must not change after the freeze; the report is per run. Alternatives: a separate judgments file (rejected: one more file to pair by hand); an AI judge (rejected: the eval's rule that no model grades another).

Implementation evidence (2026-10-14): JSON and Markdown retain the findings and matcher behavior while adding blank per-finding judgment fields, blank per-profile review minutes and the documented judgment vocabulary. Sound and flawed notes are covered. The new annotation regression failed before implementation; the combined eval/profile suite passes 22 tests. Whole-suite evidence is recorded separately at the final branch gate.

Final verification (2026-10-14): `env -u NO_COLOR npm test` passed all 1795 tests at normal concurrency, with no skips (507.8 seconds). An earlier full run exposed a missing review-inventory registration for the new design-map module, now corrected, and the pre-existing MERGE QUEUE stale-row failure tracked by BF-MV4Z6C15JNX9; that case passed unchanged in isolation and in the final full run. No assertions, waits or concurrency limits were weakened.
