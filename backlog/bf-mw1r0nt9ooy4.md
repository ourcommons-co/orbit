---
id: BF-MW1R0NT9OOY4
title: Make the Mirror progress fixture tolerate SQLite read contention
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a controlled concurrent reader holding a snapshot of the fixture Mirror state.db through all progress-entry writes, the activity stub completes while that snapshot remains open and the dispatched-turn test prints reasoning, command, failed-tool result and the complete summary before opening the interactive view. A named regression fails before the fix and passes after it."
    check:
      command: "node --test tests/mirror-dispatch.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A competing fixture writer that holds its transaction open produces an explicit bounded contention failure, without fabricated progress, successful partial output or leaked fixture processes. The test holds a real transaction through the provider subprocess, with no sleep-based coordination."
    check:
      command: "node --test tests/mirror-dispatch.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1a510-8781-7851-a366-ad2be49ad9df, usage: { input: 226543, cache_read: 25601536, output: 61016 }, context_pct: 13.7 }
---

Found while validating T-MW1M7LKNZNLS in PR #1079. CI run 41784655058, Ubuntu shard 1
(job 126424008247), failed only `tests/mirror-dispatch.test.mjs:450`:
`a dispatched turn shows its steps as Mirror records them, then a summary, ahead of the interactive view`.
The generated fixture executable's second activity insert raised `ERR_SQLITE_ERROR`, errcode 5,
`database is locked`. The output contained the first assistant reasoning and command but omitted the
failed-tool result and complete summary. The headless evidence tests were green; macOS and both other
Ubuntu shards passed. The run and job IDs above identify the retained CI evidence.

Scope: the `mirrorStub` activity mode in `tests/mirror-dispatch.test.mjs` and its fixture helpers.
It announces the session, creates state.db, and writes each react_entry separately while the real
progress reader can open that store. Keep the real progress reader and provider process boundary in
the regression; do not stub the module or suppress the missing-output assertions.

Root-cause hypothesis: the progress reader briefly holds a SQLite read transaction while the fixture's
unconfigured writer attempts its next auto-commit insert. Confirm the lock holder and transaction
ordering with a controlled read transaction before choosing a fixture-only fix. Refute this hypothesis
if the writer is contending with another writer or the reader has already closed before the insert.
Do not change production Mirror behavior without evidence that the real store has the same problem.

Tests that prove it:
- A temporary HOME and scratch adopted repository using tests/helpers/ops-fixture.mjs and withoutOrbitEnv.
- A real fixture SQLite store and a controlled read transaction held across the provider subprocess,
  proving the original writer fails and the fixed writer delivers every progress event while the snapshot stays open.
- A persistent-lock failure case that asserts the diagnostic, exit status and owned-process cleanup.
- Preserve the existing real dispatch command test and its interactive-view ordering assertions.

Points: 2. No migration or production database access is needed.

Reproduction (2026-11-04): before enabling WAL, `node --test --test-name-pattern='a dispatched turn shows|activity fixture reports' tests/mirror-dispatch.test.mjs` exited 1 (one failure, one pass). Holding a read-only BEGIN/SELECT transaction across the real dispatch forced the fixture INSERT to raise the same `database is locked` error as CI. The existing dispatch assertions failed on missing reasoning/progress output. This confirms reader/writer contention without relying on scheduler timing.

Agent decision (2026-11-04, yolo): initialize the activity fixture in WAL mode before launch and test a read snapshot held through completion. Why: SQLite permits the fixture's writer to commit while a reader holds its snapshot, eliminating this contention rather than waiting for favorable timing. Alternatives: raise busy_timeout (rejected: a sufficiently long reader still fails and the fixture becomes timing-dependent); delay or suppress the progress reader (rejected: weakens the concurrent production flow the integration test must exercise).

The negative case holds a competing writer, which must still fail visibly.

SQLite reference: https://sqlite.org/wal.html (Overview and Concurrency). Only the fixture database changes.

Verification after fix (2026-11-04): the same selected regression command exited 0, 2/2. The read transaction remains open until the real dispatched turn and interactive view finish; all reasoning, command, failed-tool result and summary assertions remain intact. The competing-writer case exits 1 explicitly and writes no entries or success output.

Design-map consultation for the fixture repair: project query "Mirror progress fixture SQLite database is locked concurrent activity reader"; architecture-and-boundaries "Fix fixture database concurrency at the writer boundary without changing production readers"; interfaces-and-apis "Preserve production read-only contracts when a test fixture writer contends with readers"; testing-and-verification "Reproduce SQLite lock races using explicit transaction and process handshakes instead of sleeps". No fitting project-map entry selected. The previously consulted deterministic-harness guidance applies: use the real dispatch and fixture provider process with a held SQLite transaction.

Sibling check: the activity-mode writer is confined to tests/mirror-dispatch.test.mjs. The other Mirror fixture helpers seed stores for later usage reads rather than this live activity-polling flow; no additional raced activity writer was found.
