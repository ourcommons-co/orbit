---
id: DO-MWK1WOU5S1OX
title: "docs/MORSE.md: a final pass so every stage, harness row and cost it states is true"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - EN-MWK1WLPM7XWZ
  - EN-MWK1WMD4O20O
  - EN-MWK1WNFZTTPD
  - EN-MWK1WO8GA1P1
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/MORSE.md states that the observe stage runs a paid reasoning turn per question and its default limits, what each stage needs before it is switched on (version recorded, probes, grant flags), and the capability table matches chain/harnesses.mjs; no line calls a shipped path prospective. Review item for the substance; the check pins the cost line and the probe command."
    check:
      command: "grep -q 'paid reasoning turn' docs/MORSE.md && grep -q 'orbit morse probe' docs/MORSE.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.380168, session: f3754583-6a4e-4fd4-bf3c-9cf6623f10a3, usage: { input: 98, cache_creation: 117294, cache_read: 4895820, output: 23113 }, context_pct: 13.1 }
---

Each Morse task updates the doc for its own piece; this pass reads the whole of docs/MORSE.md against the code once they have landed, and corrects what the pieces left inconsistent (the ops/morse.mjs:12 comment that a launcher enrolls, the Mirror line, the stage table).

Agent decision (2026-11-18, yolo): the Mirror line states what ships (no enrollment, the run inbox bridged, ACP qualify-only) and the code gap goes to found work T-MWLSMRIA5VR4. Why: this is a docs pass, and the doc must be true of the code as it stands. Alternatives: change the dispatch to enroll Mirror runs here (rejected: a code change outside a docs task's scope); keep "prospective" for ACP (rejected: AC1 forbids it and Orbit has no ACP client at all).
Agent decision (2026-11-18, yolo): the capability table is pinned by a new tests/morse-doc.test.mjs that rebuilds it from MORSE_CAPABILITIES and probeCommand. Why: a grep alone cannot keep a table in step with the registry. Alternatives: extend tests/operator-docs.test.mjs (rejected: it is already large and the Morse tests live in tests/morse-*.test.mjs); grep for a few cells (rejected: drifts silently on new rows).
