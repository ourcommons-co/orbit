---
id: T-MVNF9MAJRL1D
title: "One tri-state process probe for tests and a rule against raw pgrep (R5)"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-project-map-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/helpers/probe.mjs offers one process probe that runs pgrep/ps under LC_ALL=C and answers alive, dead or unknown (exit 3 and unreadable output are unknown, never dead), plus an atomic publish helper; a static rule fails a test file calling raw pgrep. A named case, 'an unreadable process list is unknown, not dead', fails on the parent commit."
    check:
      command: "test -f tests/helpers/probe.mjs && grep -rq 'an unreadable process list is unknown, not dead' tests && node --test tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "BF-MVLIG1Q261YW's MINT fixture uses the helper, and its named cases pass: node --test --test-name-pattern='mint not landed:' tests/ops-ui.test.mjs."
    check:
      command: "node --test --test-name-pattern='mint not landed:' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-test-guards-0-1, unit: 1, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%", pr: 836, cost_usd: 7.25, cycle_minutes: 38, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Rule R5 and recommendation F4 of docs/research/test-reliability.md (RS-MV6CIQ15LUIL, #689): an indeterminate probe read as a verdict caused 8 recorded failures (for example pgrep beside non-UTF-8 argv). The report orders it fourth (9). It changes BF-MVLIG1Q261YW.

Found at the project-map stage end of program 2026-10-23-1, from a deferred unit-end item, and minted under program slot 24.

Agent decision (2026-10-25, yolo): mint this as an agent-owned bugfix at the project-map stage end. Why: the unit could not mint (plan mint: none), and the item names a concrete failing rule or defect with its evidence. Alternatives: hold it as found-held for a brainstorm (rejected: the report already specifies it and the slots allow it); fold several rules into one task (rejected: each guard converts its own files and closes its own open rows).

Cause (2026-10-28, unit 1 of run 2026-10-27-1-test-guards-0-1): six raw `pgrep` calls in five test files
(program-dry-launch, run, ops-ui, acceptance-evidence, ops-backlog) each decided on their own what a reading
meant, and the MINT fixture hand-rolled its own rename publish; nothing kept a new test from calling `pgrep` raw
under the caller's locale or reading an indeterminate result as a verdict. Evidence: on the parent the new static
rule lists exactly those six lines, and the named case fails because no shared probe exists. Fix:
tests/helpers/probe.mjs (`probe`: pgrep under LC_ALL=C, alive only on exit 0 with a pid list, dead only on exit 1
with nothing printed, anything else unknown with the whole reading; `waitForExit`: unknown fails at once;
`publish`: sibling write then rename), the six calls and the MINT fixture's writes moved onto it, and the rule in
tests/static-safety.test.mjs.

Agent decision (2026-10-28, yolo): a dead reading needs exit 1 with empty stdout and stderr; an alive one needs exit 0 and a pid list, whatever stderr says. Why: R5 makes an error on stderr unknown, and printed pids are matches either way. Alternatives: exit 1 alone is dead (rejected: an error beside it cannot prove absence); any stderr makes alive unknown (rejected: it would fail waits on a harmless warning).
Agent decision (2026-10-28, yolo): `waitForExit` fails at once on unknown instead of retrying. Why: the converted callers already failed at once, and their persistent-error tests expect it. Alternatives: retry unknown a few times (rejected: hides a persistent inspection error and lengthens a failing run); poll on as if alive (rejected: reads an indeterminate result as a verdict, the defect R5 names).
Agent decision (2026-10-28, yolo): the named case lives in a new tests/probe.test.mjs beside the helper, and the static rule in tests/static-safety.test.mjs. Why: static-safety holds source scans and the plan's later guards add their rules there; a helper's behaviour is tested beside it. Alternatives: both in static-safety.test.mjs (rejected: mixes process fixtures into the source-scan file); in ops-ui.test.mjs (rejected: the probe serves five files).
Agent decision (2026-10-28, yolo): found work is recorded, not minted. Why: the plan says mint: none and the run's authorisation.md says a plan's narrower term wins. Alternatives: mint under authorisation.md's mint: unattended (rejected: the narrower plan term wins); fold the raw `ps` conversions into this task (rejected: outside its criteria and paths).
