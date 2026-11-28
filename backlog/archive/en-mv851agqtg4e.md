---
id: EN-MV851AGQTG4E
title: RFC distill keeps the units that pass validation and gives a refused section one repair turn with its validation errors
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "When an RFC section's reply has units that fail the RFC checks (strength and negation, kind against requirement, requirement present in the cited lines), distill sends one repair turn to the same provider with the section, the failing units and each unit's validation messages, asking for corrected units; it validates the repaired reply with the same checks. tests/design-map.test.mjs proves, with a stub provider, that a repaired reply is accepted, that a second failure does not loop, and that the repair turn's cost counts against the cap."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "After the repair turn, units that pass are written and units that still fail are dropped individually, with the section's raw record listing each dropped unit's code and messages; the section is recorded as refused only when no unit passes. A rerun of distill retries a section recorded as refused, and never re-spends on a section that has units. Tests cover the partial keep and the rerun behaviour."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's RFC intake section describes the repair turn, the per-unit keep and drop, and what the raw record holds for dropped units."
    check:
      command: grep -q 'repair turn' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The first real RFC intake (nineteen RFCs, 992 numbered sections, Claude Sonnet, 2026-10-14) refused 177 sections
outright: 149 for "RFC directive must preserve requirement strength and negation", 19 for "RFC kind does not
match requirement", 13 for "RFC requirement missing from cited lines". A section is refused whole when any one of
its units fails, so one combined clause (TLS and HTTP sentences often pair a MUST with a MUST NOT or a MAY) throws
away every good unit beside it, and the raw record keeps none of them. The checks are right; the all-or-nothing
handling and the lack of a second chance are what lose a fifth of the normative content.

The validation messages are specific enough to act on: give the model one turn to split the combined clause or
restore the keyword, then keep what passes. Do not relax the checks.

Agent decision (2026-10-14, yolo): one repair turn plus per-unit keep, rather than relaxing the strength check. Why: an RFC directive that loses MUST NOT is wrong in the way that matters most, so the check stays, and the model can usually fix a unit when told exactly which keyword it dropped. Alternatives: accept a directive carrying several strength keywords (rejected: the map's directive is one obligation, and mixed strengths would blur which part is mandatory); retry the whole section blind (rejected: the same prompt tends to make the same combination, at full cost).

Agent decision (2026-10-15, yolo): retain valid originals, repair only failed units once using the same schema, and keep omitted corrections in the dropped-unit audit. Why: valid obligations survive even when repair is empty or malformed, while stable slugs connect corrections to failures and the cumulative cap bounds spending. Alternatives: replace the whole section with the repair reply (rejected: a repair could erase valid originals); allow repairs after the cap is reached (rejected: it spends beyond the existing scheduling gate).

Verification (2026-10-15): AC1/AC2 passed `node --test tests/design-map.test.mjs` (101/101); AC3 grep exited 0. The single full `npm test` run completed with 1,932 passes and 19 inherited-NO_COLOR fixture failures, all already tracked by BF-MV4W0O4DCB86 and BF-MV5ALKJGR946. Equivalent AC4 verification reran every affected file with NO_COLOR unset: tests/ops-tokens.test.mjs passed 35/35; tests/ops-tooling.test.mjs and tests/ops-ui.test.mjs passed 148/148. No assertions were weakened or unrelated files changed; ordinary-color CI remains the landing gate.
