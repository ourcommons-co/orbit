---
id: EN-MV8S57MZKW1V
title: Socrates eval writes blinded adjudication sheets and scores them, names notes opaquely and checks the registered freeze format
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`node ops/socrates.mjs eval adjudicate --run <eval json> --out <dir>` writes one blinded sheet per note (the frozen note, its check or its sound status from a private manifest, every profile's findings shuffled under random IDs) and the ID-to-profile key outside the sheets folder; `eval score --labels <labels.json> --key <key>` reports per profile the flawed notes with a supported finding, label counts, raw and adjudicated unsupported sound-note findings, and the paired net gain. Tests prove the sheets reveal no profile, every finding appears once, and scoring matches a hand-computed fixture."
    check:
      command: node --test tests/socrates-eval.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`eval` refuses a set whose note filenames disclose a label (anything other than opaque names such as n01.md), and a `--freeze` check verifies a registered freeze file (length-framed SHA-256 over the sorted notes, sidecars, eval manifest and source manifest) before and after each profile, refusing on any change. Tests cover both refusals."
    check:
      command: node --test tests/socrates-eval.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md documents adjudication, scoring, opaque naming and the freeze check, and warns that a plain critic near the ceiling leaves no headroom to show a profile's gain."
    check:
      command: "grep -q 'adjudicat' docs/SOCRATES.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
---

The design-map study's eval (2026-10-15) needed three things the shipped eval lacks, built ad hoc outside the repository: blinded adjudication sheets with the key held apart, a scorer joining labels to the key, and the protocol's own guards. The run also deviated from its registration in ways the tooling could have caught: label-revealing filenames (fNN, sNN), and a freeze hash in a different framing from the registered one. Adjudication changed the picture (matcher recall 11 and 12 of 20; adjudicated 18 and 18), so it is part of the measurement, not an extra.

Agent decision (2026-10-15, yolo): build adjudication and the guards into Socrates eval. Why: every future profile comparison needs them, and a guard is cheaper than a recorded deviation. Alternatives: keep the scripts (rejected: one machine, untested); rely on protocol text (rejected: the study shows text alone did not prevent the deviations).

Agent decision (2026-10-23, yolo): require n<digits>.md names and preserve note/check snapshots from the private source manifest in eval JSON; export JSON sheets with a separate key and score complete four-label judgments against the first profile as baseline. Why: this follows the registered protocol and keeps adjudication independent of later input edits. Alternatives: infer blindness from arbitrary filenames (rejected: label leakage is not reliably detectable); reread live notes when exporting sheets (rejected: later edits would change the evidence).

Agent decision (2026-10-23, yolo): require a versioned freeze.json with an explicit sorted file list and the registered length-framed SHA-256 digest. Why: checking both coverage and bytes catches the previous framing deviation and missing source manifest. Alternatives: accept any SHA-256 framing (rejected: it would not enforce registration); regenerate the freeze automatically at review time (rejected: it would bless changed inputs).
