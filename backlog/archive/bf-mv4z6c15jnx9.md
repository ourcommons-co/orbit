---
id: BF-MV4Z6C15JNX9
title: Make Ops watcher fixtures reliably publish changed rows under suite load
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-12
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-ops-surfaces-0-3, unit: 6 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A controlled reproduction of the TOKENS and MERGE QUEUE row-refresh failures identifies the cause; a regression fails before the fix and passes after it without weakening expected row, pane, generation or timing assertions. Each affected watcher case passes ten consecutive runs and sibling cache watchers are checked for the same lifecycle pattern.
    check:
      command: node --test tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Observed twice during memory-view unit 6 on the green 3296b2a base, with CHAIN_PROVIDER and NO_COLOR unset
only in the test child. The requested concurrency option followed the file glob and was not applied,
so both used Node’s default scheduling. First full run (1,553 cases) failed the TOKENS watch case
in tests/ops-tooling.test.mjs:1294 after 44.7 seconds: the initial row was codex 86%; after writing a 97%
rollout STOP still showed 86%, while the full-view read showed 97%. The unchanged isolated case passed in
2.1 seconds. The next full run failed the MERGE QUEUE watch case after 44.6 seconds instead. Unit 5's
cursor already noted a TOKENS watcher stall under load; no assertion was changed in either unit.

Root-cause hypothesis (unconfirmed): a watcher lifecycle or publication race can leave its menu row on the
first reading while a direct pane read sees updated data. Trace the watch process and publication files to
confirm or refute it before fixing. CPU/load and concurrent fixture isolation are leads, not established causes.
This differs from BF-MV3YEARP2C7F's Codex live-tab readiness failure: these watches start and publish once,
then fail to advance. Inspect siblings without expanding this task into unrelated production changes.

Agent decision (2026-10-12, yolo): mint a follow-up and leave its fix outside memory-view. Why: the browser
preserves these watcher functions, and their failure needs its own reproduction. Alternative: weaken waits or
expand unit 6 (rejected). Program mint slot 14.

Closed by the coordinating session (2026-10-14): the fixture work landed in PR #299 (merge 5a434d5), a Codex unit dispatched by the operator with the instruction to leave backlog files untouched; its body reports 1,800 of 1,800 locally, forty consecutive watcher rounds, and controlled regressions that fail without the synchronisation. Scope limitation it records: the production menu-publication race itself remains; the fixtures now drain startup publishers and take one baseline before mutating.
