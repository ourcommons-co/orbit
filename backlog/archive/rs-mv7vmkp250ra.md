---
id: RS-MV7VMKP250RA
title: "Prospective measurement of the design map on the next program, by the pilot's method, with the held-out split as the flaw source and a pre-registered decision rule"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [EN-MV7VMKGA8TVN, NF-MV7VMKKTYBF4, NF-MV8141ZZ99FM]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-measurement.md pre-registers, before the next program starts, the arms (units with the map's pointer and snippet in their briefs and the rendered Socrates profile at review, against units without), the measures taken from the delivery baseline's method (first-pass share, CI attempts, bug tasks later citing the unit) and from the Socrates eval over an eval set whose flawed notes are drawn from the map's held-out split (a note that violates a held-out entry's check, written as the pilot's flaws were), the sample size the stop rule needs, and the decision rule for keeping the map in the briefs; then records the results and the decision. The substance is reviewed in the pull request; the check proves the sections exist."
    check:
      command: grep -q '^## Pre-registered' docs/research/design-map-measurement.md && grep -q '^## Results' docs/research/design-map-measurement.md && grep -q '^## Decision' docs/research/design-map-measurement.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The report names the map hash and held-out seed it drew from, the eval set's freeze hash and manifest (outside every repository, as the pilot's was), the program and units it measured, and the commit of the tooling; it names no home folder, person or secret."
    check:
      command: grep -q 'hash' docs/research/design-map-measurement.md && node --test tests/scan.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

The pilot (docs/research/design-map-pilot.md) found that a retrospective record holds few note-level flaws and that
the honest measurement of design knowledge is prospective: notes written now, flaws planted from a source the critic
has not seen, judged by the pilot's eval. The map's held-out split (1,099 entries, seed 20261014, never merged into
a brief or a profile) exists to be that source. The design note's rule stands: the build claims nothing; this task
measures, with the rule written before the run, as the pilot did.

Agent decision (2026-10-14, yolo): the flaw source is the held-out split and the critic arm is the rendered profile. Why: an eval whose flaws come from entries the critic was shown would measure recall of the briefs, not the map's effect. Alternatives: flaws from the whole map (rejected: contamination); the pilot's retrospective set (rejected: the pilot's own finding).

Agent decision (2026-10-14, yolo): register 40 assigned delivery units (20 per arm), 14-day follow-up and a paired 30-note eval (20 flawed, 10 sound); retain the map only when the delivery, CI and critic gates all pass. Why: each arm needs at least the pilot's 20-unit floor and sound controls must counter indiscriminate accusations. Alternatives: 20 units total (rejected: only ten per arm); critic improvement alone (rejected: it does not establish better delivery).

Agent decision (2026-10-14, yolo): land the protocol before enrolment and leave this task open pending the prospective evidence. Why: the last recorded program was stopped, the configured map has no map.json, and per-unit exposure isolation is not implemented. Alternatives: mark complete when the heading checks pass (rejected: sections do not prove results); reuse the stopped program or pilot scores (rejected: neither measures the registered prospective intervention).

## Execution record

Pre-registration: `docs/research/design-map-measurement.md`. Initially inspected at
`ea8455283f4e33d44f77532cfeb6772001a15abc`; rebased and source access verified on 2026-10-15 at
`f6c4b611bc064324899387db797ed1ef01099ea0`, after the configuration fixes landed. The access route is cleared.
`docs/research/design-map-measurement-inputs.json` records hashes, seeded membership checks and counts for
the original source and the expanded configured live map. No program was launched, no eval authored/run,
and no source or shared configuration was changed.
AC1 and AC2 remain incomplete regardless of their structural check exits. AC3 is marked only after the full suite.
Found work: NF-MV8141ZZ99FM, isolate and record program treatment/control exposure before enrolment.
Resume after that prerequisite, map verification and the next program's assignment freeze; collect uniform
follow-up, run the frozen eval, record judgments and apply the registered rule before closing this task.

Agent decision (2026-10-15, yolo): pin the original 10,991-entry book map and its 1,099-entry held-out split for the study, separately from the expanded configured live map. Why: both are available and verified, and the original is the flaw source specified by this task. Alternatives: silently use the live map's 1,305-entry split (rejected: changes the study population); regenerate the original split (rejected: unnecessary and would mutate frozen source metadata).

Note from RS-MVNGQRVXFXTJ (2026-10-28): docs/research/design-map-test-validity.md audited this study's 2026-10-15 eval. Its three recorded deviations (labelled filenames that reached the critic's prompt, an unpinned model, the run's own freeze framing) mean no adjudication, the operator's included, can make that run the registered decisive eval; and with the plain critic at 18 of 20 adjudicated, gate 4's net gain of 3 could not be met. The decision as recorded (inconclusive: no adoption claim) stands, so the operator's sign-off can close this task as inconclusive rather than wait on judgments that cannot change it; RS-MVNHYCNU96A6 waits on that closure. A revived critic arm needs flaws a plain critic misses (checked first by a closed-book critic pilot), opaque filenames, a pinned model, the registered freeze hash and the operator's adjudication; the re-test registered in that report has no critic arm.

Operator decision (2026-10-28): signed off: close inconclusive. Per RS-MVNGQRVXFXTJ's audit (docs/research/design-map-test-validity.md) no adjudication can make the 2026-10-15 run the registered decisive eval, so the operator does not adjudicate the notes. Record this sign-off in docs/research/design-map-measurement.md's Decision section (verdict as recorded: inconclusive, no adoption claim; delivery arms never enrolled) and close the task DONE, which frees RS-MVNHYCNU96A6.
