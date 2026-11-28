---
id: T-MWA2AW40PTOF
title: orbit update reports every finished BATCH run and program as live work
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
type: BF
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "updateLiveRuns (lib/update-transaction.mjs) reads a run or program as ended from the terminal events Orbit actually writes, not from event names no writer emits: a run whose log ends in stop/supervisor-stop with no live supervisor, and a program whose log has program-stop, are not reported. A run whose supervisor is still live, and a record with no terminal event, are still reported, and an unreadable record still says so."
    check:
      command: "node --test tests/update-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Fixtures are built from the real event shapes: chain/run.mjs's event schema and chain/program-events.mjs, so a renamed terminal event fails the test instead of silently reviving the false positive."
    check:
      command: "node --test tests/update-safety.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1c3fd-4cc7-7262-8ba4-5f748000c480, usage: { input: 103120, cache_read: 1922944, output: 12997 }, context_pct: 26 }
---

`orbit update` printed about 80 `live-work` warnings on 2026-11-10, one for every October BATCH run and program in
Orbit's dev copy and an adopted project, each "live or not yet confirmed ended". They are finished: for example run
`2026-10-27-1-ops-fixes-0-1` ends with `stop` (`plan-complete`), `summary` and `supervisor-stop`, and program
`2026-10-27-1` with `program-stop`. The warnings are advisory and did not block the update, but 80 false lines hide a
real live run.

Cause found while minting: `updateLiveRuns` (`lib/update-transaction.mjs:83`) skips a record only when its marker has
`ended`, an `exit.json` exists, or the folder's own `log.jsonl` has a `run-end` or `program-end` event. No writer
emits either name: a run's log records `stop`/`supervisor-stop` (schema in `chain/run.mjs` ~line 108), `run-ended`
is written to the program's log, not the run's, and a program records `program-stop`. Liveness of a run whose
supervisor has stopped may also need the supervisor-start/stop pairing that `chain/run.mjs:403` already reads; reuse
that rather than a new rule. Keep the function's stance: include uncertain records rather than claim quiet.

Tests that prove it: `tests/update-safety.test.mjs` (it covers `lib/update-transaction.mjs`;
`orbit test affected` names it) with fixture folders for a finished run, a finished program, a live supervisor, a
record with no terminal event, and an unreadable record.

## Investigation

Reproduced on parent 7b844bf7 with `node --test --test-name-pattern='update live work' tests/update-safety.test.mjs`: exit 1, four finished-record cases fail (ordinary stop/summary/supervisor-stop, standalone stop, supervisor-stop, program-stop); six live/uncertain/unreadable cases pass. Fixtures assert event membership and validate fields against the run and program contracts.

Root-cause hypothesis (before the fix): `lib/update-transaction.mjs:97` looks for `run-end` and `program-end`, neither of which the run (`chain/run.mjs:108,130`) or program (`chain/program-events.mjs:37`) schema defines. Recognising their actual terminal events, while preserving the latest supervisor-start/stop ordering already used at `chain/run.mjs:403`, should remove completed records without hiding a restarted supervisor. The four failing completion cases turning green while the live/uncertain cases remain green would confirm this; lost live warnings or continued completion warnings would refute it.

Confirmed cause: all original four failing completion cases pass after the reader recognises `stop`, `supervisor-stop` and `program-stop`. The reader considers only the latest run lifecycle, and calls the existing supervisor liveness predicate before accepting a run stop. No terminal event remains uncertain. Parsing errors retain the unreadable warning. Read-only run state and the PID probe move unchanged into `chain/run-state.mjs`; the driver retains its project-root defaults and public exports. This lets update reuse the predicate without importing YAML, preserving emergency rollback after npm removes dependencies.

Agent decision (2026-11-10, yolo): Extract builtin-only run state and reuse supervisor liveness, requiring terminal evidence in the latest lifecycle. Why: preserves live/restarted warnings and dependency-free rollback. Alternatives: import the complete run driver into update (rejected: loads YAML before emergency dependency restoration); duplicate supervisor/PID logic in update (rejected: lifecycle readers would drift).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: project: "what broke when update live-run detection or supervisor terminal events changed"; testing-and-verification: "Prefer schema-validated lifecycle fixtures and failing regression tests when fixing terminal-event readers"; code-design-and-refactoring: "Prefer reusing the existing supervisor liveness predicate over duplicating lifecycle rules when fixing update warnings"; reliability-and-operations: "Prefer explicit terminal events and shared supervisor liveness checks while retaining uncertain records in advisory update scans"
- PHCAEBB0A600AD10CA1C59-S1-LIVE_REQUIRES_SUPERVISOR_START: applied: update calls the shared supervisor predicate from chain/run-state.mjs before accepting a run terminal event.
- CR-02-FAILING_TEST_FIRST_BUG_AGENT: applied: tests/update-safety.test.mjs reproduces four completion failures on the parent before the fix; fixture event names and fields are checked against the actual schemas.
- REF-01-COPY_PASTE_IS_A_MENACE: applied: existing run-state functions moved into a shared builtin-only module, preserving driver APIs instead of copying liveness rules.
- none found (design reliability-and-operations): no returned applies_when fit terminal-event classification; the project liveness directive above applies.

## Found work

None. Sibling search covered lib/, chain/ and ops/ readers and callers. The remaining `program-end` in ops/design_map_refresh.mjs is a refresh trigger, not a lifecycle-log reader.

Lesson: none. The violated event-contract invariant is captured by regression tests.
