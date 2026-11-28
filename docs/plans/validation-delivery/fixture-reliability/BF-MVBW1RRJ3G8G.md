Configuration C2 candidate — installed revision `1dcad5e43b0637315e8c48111ffe283459426f83`; unchanged C1 workflow blob `72d630fd8e6f54acc06bdc081dbd7cdc56f81979`.

# BF-MVBW1RRJ3G8G — slot fixture publication repair

This fixture repair is separate from F1 (CH-MVBT0995Y5FA). F1's observed
91–92 s setup saving remains its own C1 measurement. This change does not touch
the workflow, apt setup, confinement, shard allocation or production slot code.
It starts C2 when adopted because it changes validation fixtures; do not pool
its delivery timing with the F1 setup experiment. Option A is not dispatched,
and no installed Orbit update is performed.

## Source failure and ownership

Main run 39001493041 on merge dd4179d953b4d3547756fb59e568a28a112696a8:
macOS job 117305209298 failed the slot-serialization test with `Unexpected end
of JSON input`. Job-log lines 6717–6730 identify the reader at
`tests/ops-load.test.mjs:272`, called from the priority assertion setup at :293.
The suite recorded 2,325 pass, one failure, four skips; both Ubuntu shards passed
and main ci-ok failed. macOS confinement passed. No rerun was used to erase this
failure or claim a repair.

Current main was still dd4179d at investigation. No matching open PR, live batch
claim, matching branch/worktree or open backlog issue was found. The fresh repair
branch was cut from that revision. No guard refused work on this red base; no
bypass or override was used. Installed revision was read live and left unchanged.

## Hypothesis, controlled reproduction and fix

Before editing the writer, the task recorded one hypothesis: writeFileSync opens
and creates the readiness file before it writes JSON, while the parent treats
existsSync as a complete-record signal. The expected observation was the same
JSON parse error when the child was paused at that open/write boundary.

The regression loads a test-only filesystem hook into the fixture command child,
not into the slot supervisor. It opens the actual write destination, signals an
`opened` barrier and waits for the parent to release `write`. The parent executes
the same existence/read/parse sequence while that boundary is held. On the old
writer it deterministically raised `Unexpected end of JSON input`. Thus the
source race, rather than load or timing luck, reproduces the reported failure.

The fix writes the same record to a sibling `.start.tmp` file, then renames it to
`.start` after writing completes. The regression proves readiness is absent at
the incomplete-write boundary and the final record is complete, parseable and
contains every existing field. It also checks child exit and slot cleanup.
The barrier's condition polling is not a timed release: only the parent's
explicit signal lets the write continue. Cleanup releases both the write and
command barriers before terminating any remaining fixture processes.

The original serialization, program priority, inherited niceness, non-overlapping
start/end intervals and holder removal assertions are unchanged. No parse-error
retry, fixed startup delay, wider timeout, skipped test or production change was
added. Every sibling `.start` reader uses the same repaired fixture writer;
`.end` records are consumed after the corresponding command exit, while production
holder and queue records already use writeAtomic. No separate sibling defect was
identified within that inspected path.

## Attempts (none omitted)

| Attempt | Result |
|---|---|
| Source main run 39001493041 | macOS slot fixture failed; both Ubuntu shards passed; ci-ok failed |
| Controlled regression, original writer | exit 1; exactly the reported JSON SyntaxError; 913.375 ms runner duration |
| Controlled regression, atomic writer | exit 0; 1/1 passed; 878.395 ms runner duration |
| First task lint | exit 1; supplemental AC3 used a tag absent from the bugfix template; removed that optional tag |
| Full ops-load file | exit 0; 34/34 passed, no skips; 27,283.946 ms runner duration |
| Corrected lint and scan/review inventory | lint exit 0; 3/3 tests passed, 17,781.103 ms runner duration |
| Final evidence/closure checks | lint exit 0; scan/review inventory 3/3 passed; 18,021.629 ms runner duration |
| Final installed-slot suite | exit 0; 2,331/2,331 passed, zero skips; 677,108.464 ms runner duration |

The local suite ran once with `orbit load run --priority side -- npm test` on
macOS 26.3 / Node v26.3.0. The controlled regression and original serialization
test both passed within this concurrent suite. Slot acquisition was at epoch-ms
1792210978010, 1 ms after request/start; released at 1792211655457. No implementation edits followed this run;
only evidence and task-closure metadata were finalised. Tested fixture blob:
`d9b1e1ba8c47196cfdf562f93ba087e87abfea72`.

The original hosted failure is retained as a failure, not counted as an accepted
unit. Subsequent repair PR/main run IDs, job results, audit outcomes and merge time
will be recorded in the repair PR completion record when those events exist.
Required main macOS, Ubuntu and ci-ok evidence must be verified after merge;
PR-only green is not claimed as complete platform proof.

Independent read-only implementation review found no issues; it confirmed the
barrier is isolated to the fixture child and the original assertions are unchanged.

Lesson: none.
