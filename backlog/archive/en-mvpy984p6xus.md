---
id: EN-MVPY984P6XUS
title: "Opening Ops starts 77 node and 99 git processes in ten seconds: stagger the builder and watchers"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "Opening Ops against a fixture main checkout (the ops-ui zshFixture shape, with node and git wrapped to log each start) starts at most 25 node and 25 git processes in the first ten seconds, measured by a test that counts them per second and prints the count by script; the rows and panes still appear (every pane.<key> within the same window) and no watcher polls faster than before while nothing it watches changed."
    check:
      command: "node --test --test-name-pattern='process starts' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's 'Grouped menu implementation' section states the builder's start-up budget and how the builder and watchers stagger or share their reads, and the 'Behaviour the tests pin' list names the test."
    check:
      command: "grep -q 'process starts' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17b7f-821a-78e1-ae8a-4057700a7f85, usage: { input: 173117, cache_read: 7215360, output: 32136 } }
---

Found by RS-MVPW6JO1HOOD (docs/research/ops-latency.md, "The builder's own contention"), measured and left as found work.
Against a fixture main checkout with no live agents and a stub backlog, opening Ops started 77 node and 99 git
processes in the first ten seconds, peaking at 15 node and 38 git starts in one second: `_ops_cache_build` starts
five `_ops_cache_put` node processes and the unblock pane at once, `_ops_local_collect` runs several more, the
chain (3 s), merge-queue (2 s), tokens (10 s), load and einstein watchers each start node on their poll, and
`for_you.mjs expired` runs every second. A node start is 64 ms alone on the dev machine; a dozen at once take far
longer each, and the remote collection's fetches compete with them, which is part of why PULL and UPDATE lit late
(the ordering half is fixed). Stagger the first builds, let watchers share one process where they read the same
files (the chain and program watches), and poll only what changed (the einstein watch already does), without
delaying any row's first appearance. Measure first: the counting harness is in the research note
(tests/ops-latency.test.mjs has the fixture shape).


Agent decision (2026-10-27, yolo): keep one menu publisher and one shared chain/program reader alive for each open menu, retain watcher intervals, and stagger their first reads within half a second. Why: the measured cost is repeated startup and duplicate reads; this preserves immediate rows and live freshness. Alternatives: lengthen poll intervals (rejected: leaves operator state stale); port grouping and attention logic into shell (rejected: duplicates the tested pure renderers).

Measured before changes: 75 Node and 95 Git starts in ten seconds with the wrapped
ops-ui fixture; all panes appeared. The startup regression records totals by
second and script and pins the 25/25 budget. AC3 remains conditional on the final
pull request head's ci-ok result.

Found work: T-MVQ64TR85VYV, Keep unrelated process exits from stalling owned PTY teardown.
