---
id: EN-MV79K9ERUSC4
title: "Let a Socrates eval set carry sound notes: an empty flaws sidecar marks a note with no planted flaw, and every finding on it is a false accusation"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`socrates.mjs eval` accepts a note whose `.flaws.json` sidecar is `[]` and reports it as sound: its planted count is 0, every finding a profile makes on it is counted in that profile's `false_accusations` (and in the report's sound-note count), it is listed in the Markdown report as a sound note rather than with a recall line, flawed notes keep their recall and unmatched findings unchanged, a set of sound notes alone is valid, and a sidecar that is not an array is still refused before any reviewer launches."
    check:
      command: node --test tests/socrates-eval.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md's 'Compare profiles with planted flaws' says that an empty sidecar marks a sound note, that false accusations on sound notes are reported per profile and per note, and how to read them against recall."
    check:
      command: grep -q 'sound note' docs/SOCRATES.md && grep -q 'false accusation' docs/SOCRATES.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The design-map pilot NF-MV66KDY2QYDS needs an eval set in which at least a third of the notes are sound (no planted
flaw), so that a profile's false accusations are measured beside its recall: the open-weight report's gate
(docs/research/socrates-open-weight.md) asks for the same. Today `loadEvalSet` (ops/socrates_eval.mjs) refuses a
sidecar that is an empty array, so a sound note cannot sit in a set at all, and a profile that accuses everything
scores perfect recall with nothing counted against it.

The change: an empty `.flaws.json` sidecar marks a sound note. `scoreFindings` reports `sound: true` for it, and the
eval report carries, per profile, the sound-note count and the list of false accusations (every finding on a sound
note), separate from the unmatched findings on flawed notes. The Markdown report prints `Sound notes: n, false
accusations: m` on each profile's line and a sound-note heading instead of a recall line. Nothing else changes:
flawed notes score as before, non-array sidecars and missing sidecars are refused, and the starter set is unchanged.

Agent decision (2026-10-14, yolo): a sound note is an empty sidecar, not a separate `sound.json` marker or a note without a sidecar. Why: every note already needs a sidecar, so `[]` is the smallest change to the set format and to the loader, and an orphan note is still refused as the operator's mistake. Alternatives: a `sound: true` key in the sidecar object (rejected: the sidecar is an array by contract, and a mixed shape needs two parsers); notes without sidecars as sound (rejected: a forgotten sidecar would silently become a control).

Closed 2026-10-15 by the coordinating session: shipped in bb72b8f (feat(socrates): an empty flaws sidecar marks a sound note; eval reports false accusations) and used by the design-map study's eval on 2026-10-15 (10 sound notes, false accusations reported). AC1 tests/socrates-eval.test.mjs passes; AC2 docs check passes; AC3 the suite is green on main.
