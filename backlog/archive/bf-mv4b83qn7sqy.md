---
id: BF-MV4B83QN7SQY
title: Make propagation fixture clones safe during concurrent commit-graph writes
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-tooling-0-4, unit: 10 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With commit-graph writes interleaved with local cloning, the propagation fixture successfully creates its machine and developer clones and still proves an update reaches both adopted projects without editing them. A deterministic regression fails before the fix and passes afterward; no assertion or guard is weakened."
    check:
      command: "node --test tests/propagation.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

(What is wrong or wanted, and why. The acceptance criteria above say what done looks like.)

Observed in Linux CI run 38173716355, job 114571615994, for PR #191: the propagation test failed at its first
local clone (tests/propagation.test.mjs:39) with Git exit 128, hardlink different from source, naming a temporary
file under the fixture remote's objects/info/commit-graphs. macOS and the complete local suite passed. No clone or
maintenance change was made in unit 10; this is outside the shared-readiness feature.

Hypothesis to investigate, not an established cause: maintenance started by the fixture push is writing a commit
graph while the local clone copies/hardlinks it. Reproduce and trace the writer before choosing a fix. Follow the
bugfix template's seven-step method, retain temporary HOME and stubbed tools, and search sibling fixture clones.
