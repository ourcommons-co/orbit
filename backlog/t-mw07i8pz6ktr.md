---
id: T-MW07I8PZ6KTR
title: "Stop moving a task file on close: status is the lifecycle, archive/ is frozen history"
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
unblock: { kind: build, effort: hard }
created: 2026-11-03
origin: { by: operator }
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The landing map derived from status changes (`git log --first-parent -G` over backlog/ and backlog/archive/, newest first-parent commit that set a closed status, a committed reopen clearing it) equals the map `archiveLandings` derives today from archive additions, for every file in this repository's real backlog/archive/; the test runs both derivations over the real history and asserts the same `{file: {at, pr}}` map, and it lands before `done` changes."
    check:
      command: "node --test tests/backlog-landings.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`ops/backlog_cli.mjs done`, `wontfix` and `status` set status without moving the file; on a fixture repository, two sibling tasks closed on two branches cut from the same base merge without conflict and touch no shared file, and a branch that edits a task main has since closed merges with a content conflict at worst, never modify/delete; the lint refuses an open status inside archive/ and accepts a closed status outside it; reopening an archived task moves it out of archive/ in the same commit, the one move that remains."
    check:
      command: "node --test tests/backlog-close-in-place.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`ops/acceptance_evidence.mjs` records criteria for a task closed in place (status open or absent at base, closed at head) and still for one moved under archive/ by an older branch; `ops/design_map_project.mjs` classifies a closed task outside archive/ as a task source; both are proven on fixtures through their real entry points in tests/close-in-place-consumers.test.mjs."
    check:
      command: "node --test tests/close-in-place-consumers.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "backlog/README.md, docs/AGENT-REFERENCE.md, docs/CONFIG.md, docs/BATCH.md and docs/DESIGN-MAP.md describe status as the lifecycle and archive/ as frozen history, the spec's status line says the build landed, and CHANGELOG.md says what the next `orbit update` changes for adopters (closed tasks stay in place) and that nothing needs doing to opt in."
    check:
      command: "grep -q 'frozen history' backlog/README.md && grep -q 'stay in place' CHANGELOG.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 9.430697, session: d82aad62-873d-4ed8-ab9a-3005e31f106e, usage: { input: 1732, cache_creation: 199487, cache_read: 8963949, output: 63653 } }
---

Build for the operator decision in [docs/superpowers/specs/2026-11-lifecycle-as-a-field.md](../docs/superpowers/specs/2026-11-lifecycle-as-a-field.md)
(T-MW030MP5QK0K): a closed task stays where it is, `status` is the only lifecycle signal, and
`backlog/archive/` is frozen history that is never migrated. The spec's consumer table is the work list; the
only behaviour change with downstream consumers is the landing evidence the acceptance ledger reads, so AC1's
equivalence test lands first and `done` changes after it.

Order: (1) `tests/backlog-landings.test.mjs` and the status-based derivation beside `archiveLandings`, asserting
equality over the real archive; (2) switch `archiveLandings` to it; (3) `setStatusUnlocked` stops renaming, the
lint invariant becomes "archive/ holds only closed files", `status` keeps the one move out of archive/ on reopen;
(4) `ops/acceptance_evidence.mjs` finds closed-at-head tasks by status; `ops/design_map_project.mjs` classifies by
status; (5) tests that assert the move or hardcode archive paths; (6) docs and CHANGELOG. Keep
T-MW01MN0WF7C3's resolver out of scope here; it serves the frozen archive either way.

## Tests that prove it

- The two derivations over the real repository history: tests/backlog-landings.test.mjs (a real git log, not a
  stub; skipped with a named reason in a shallow clone).
- The CLI as a child process on a fixture repository with two branches (tests/helpers/ops-fixture.mjs): the
  two-branch close, the modify/delete case, the reopen move, and the lint's two refusals.
- `ops/acceptance_evidence.mjs` and `ops/design_map_project.mjs` on fixtures through their real entry points,
  including the failure mode of a task whose front matter lacks a status.

## Agent decisions

Agent decision (2026-11-03, yolo): keep `archiveLandings` as the frozen archive's reference reading and point the routing ledger at `statusLandings`. Why: the equivalence test needs an independent oracle to hold the status reading to, and the ledger needs one source. Alternatives: rename `statusLandings` to `archiveLandings` (rejected: the equivalence test would then compare a function with itself); read the union of both (rejected: two sources of truth where the test proves one suffices).

Agent decision (2026-11-03, yolo): the project map's intake takes a file outside `archive/` as a task record when its front matter has an `id`, as a source when its status is closed, and refuses one without a status. Why: a README beside the tasks has no id, an adopter's backlog may name files differently, and a silent skip would drop history from the map without a trace. Alternatives: skip a record without a status (rejected: silent loss, and the feature template asks the failure mode to refuse or report); gate by the task file-name pattern (rejected: fixtures and adopters use other names).

Agent decision (2026-11-03, yolo): the acceptance-evidence audit exits 2 on a task file the change touched whose front matter has no status at head. Why: the audit cannot tell whether the change closed it, and its contract already makes an unreadable task its own failure. Alternatives: skip the file (rejected: a lost status would silently drop a close from the ledger); read it as closed (rejected: it would audit tasks that never closed).
