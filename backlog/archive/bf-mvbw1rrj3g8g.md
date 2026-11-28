---
id: BF-MVBW1RRJ3G8G
title: Publish slot fixture start records only after their JSON is complete
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled child-write barrier reproduces the reported empty JSON read on the parent fixture and passes after the fix: an incomplete start record is never visible as ready, and a published record parses completely. The original slot serialization, program priority, niceness, interval and ownership assertions remain intact; no arbitrary sleeps, relaxed bounds, retries or ignored parse errors. All tests in tests/ops-load.test.mjs pass."
    check: { command: "node --test tests/ops-load.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: suite-green
    text: "The full suite passes once on the final implementation through the installed side-priority slot."
    check: { command: "npm test", expected_exit: 0 }
  - id: AC3
    done: true
    text: "The repair evidence records the original failure, root-cause hypothesis, controlled red/green results and every validation attempt; it distinguishes this fixture repair from F1's C1 setup saving and identifies final hosted evidence in the PR completion record."
    check: { command: "test -s docs/plans/validation-delivery/fixture-reliability/BF-MVBW1RRJ3G8G.md", expected_exit: 0 }
---

Main run 39001493041, macOS job 117305209298 on dd4179d, failed the slot-serialization test with
`Unexpected end of JSON input` at tests/ops-load.test.mjs:272 (`info`), called at :293.
The suite recorded 2325 pass, 1 fail, 4 skips. This repair is separate from F1
(CH-MVBT0995Y5FA): it does not change apt setup, confinement, workflow placement or option A.

## Root-cause hypothesis (before fixture changes)

The child writes its start JSON directly to the readiness pathname using writeFileSync.
Opening that file makes it exist before the contents are written. The parent waits only for
existsSync and immediately parses it. A controlled pause after open but before write should
reproduce the same SyntaxError, without load or timing luck; failure to reproduce there would
refute this explanation. Production slot holder/queue records already use writeAtomic and
are a separate publication path. Confirm the fixture cause before choosing a fix.

## Plan and evidence

1. Preserve the original start writer and add a controlled, child-only open/write barrier.
2. Observe the regression failing against that writer; then change only start-record publication.
3. Run the focused regression and full ops-load file, scan/review inventory/backlog lint,
   then one final full suite via `orbit load run --priority side -- npm test`.
4. Close this task in its repair PR, follow existing required-check merge authority, then
   inspect the merged revision's required main platform evidence and report the actual verdict.

No matching open backlog issue, open PR, live batch claim or matching branch/worktree was
found at start. Fresh repair branch was cut from current main dd4179d; no guard refused it.
No option A dispatch and no installed Orbit update are part of this work.

## Confirming evidence and fix decision

The controlled regression failed before changing the start writer: the child-only preload
paused after openSync created the destination and before writeFileSync wrote its JSON. The
existing existsSync/read/JSON.parse sequence raised exactly `Unexpected end of JSON input`.
The failure is the fixture start record, not production holder.json or slot arbitration.

Agent decision (2026-10-17, yolo): publish the fixture start record by writing a sibling temporary file and renaming it after completion. Why: readiness must imply the whole immutable record is visible, while the reader remains strict and all slot assertions remain intact. Alternatives: retry JSON.parse or sleep before reading (rejected: masks incomplete publication and depends on scheduling); change production slot arbitration (rejected: the controlled failure is in the fixture writer and production records already publish atomically).
