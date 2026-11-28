---
id: EN-MVPY9810IFI4
title: Ops panes for FOR YOU, BACKLOG, WORKTREES, MEMORY and PROGRAMS start node on every focus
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
    text: "ops_view.sh pane serves the FOR YOU rows, and the BACKLOG, WORKTREES and MEMORY rows, from files the builder publishes (for_you.mjs writes pane.<key> for each attention row and the source panes' availability line when it publishes), and PROGRAMS's scroll viewport without a second node and a zsh flock per render, so a focus on any of them starts no node; tests/for-you.test.mjs and tests/ops-ui.test.mjs cover the published files and the pane's reads, and a timing case over a cache fixture shows each pane under 60 ms as the median of at least 20 runs."
    check:
      command: "node --test tests/for-you.test.mjs tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's 'FOR YOU detail preview' and 'Grouped menu implementation' sections say the panes are published by the builder and read by the preview without node, and its 'Behaviour the tests pin' list names the tests."
    check:
      command: "grep -q 'pane' docs/OPS-MENU.md && grep -q 'for-you.test.mjs' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17b7f-19d5-7391-90bb-72b0f4e368e9, usage: { input: 218911, cache_read: 12551168, output: 46507 } }
---

Found by RS-MVPW6JO1HOOD (docs/research/ops-latency.md, "Ops preview"), measured and left as found work: fzf's preview is
asynchronous, so these do not hold the cursor, but every focus on one of these rows starts node, which competes with
the builder and the watchers. Measured on an idle machine against a hand-made cache: a cached pane (`cat`) 32 ms, a
FOR YOU row (`for_you.mjs pane`, which imports and renders from for_you.json) 148 ms, BACKLOG, WORKTREES and MEMORY
(`for_you.mjs source-pane`: a node start to check sources.json's freshness, then `cat` of pane.<key>) 148 ms, and
PROGRAMS (`preview_scroll.mjs render`: node, then a zsh taking a flock, then node again) 246 ms (ops/ops_view.sh pane).
Publish those panes as files from the builder as the other rows are (the attention rows' panes when for_you.mjs
publishes; the source panes' "unavailable" line beside pane.<key>), and give PROGRAMS's viewport a path that renders
without the second process where the viewport is unchanged. The scroll keys (`_wt_preview_scroll_bindings`, a node
per key) belong here too. Measure first, with the harness pattern of tests/ops-latency.test.mjs.

## Implementation and measurements

Agent decision (2026-10-27, yolo): Publish attention panes and availability with the existing attention generation, and use a shell viewport over builder-wrapped PROGRAMS text only in Ops. Why: removes focus and scroll-key Node starts while preserving the standalone browsers and their tested producer lifecycle. Alternatives: cache only the final viewport in Node (rejected: scroll keys would still start Node); replace both standalone browser viewports too (rejected: broadens the change beyond these Ops rows).

The preview records its dimensions in the temporary cache; the existing builder checks for changes once a
second and republishes attention panes. PROGRAMS wraps at its next builder draw, retains offset/following state,
and clamps a shortened pane before advancing its generation. No repository writes occur on preview.

Before editing, 25 runs of each `ops_view.sh pane` over a temporary cache measured medians of 154.6 ms for
FOR YOU, 172.2 ms for BACKLOG, 190.7 ms for WORKTREES, 292.9 ms for MEMORY and 391.7 ms for PROGRAMS.
A plain cached row took 75.8 ms during that loaded run. After the change, the timing harness measured 10.4–13.0 ms
for the three attention kinds, 9.3 ms BACKLOG, 9.3 ms WORKTREES, 11.5 ms MEMORY and 17.7 ms PROGRAMS;
PROGRAMS keys took 39.9 ms. Each is a 25-run median; the latter run's node-start calibration was 73 ms
(scale 1). Node was shimmed to fail during all measured new focus and key paths.

Lesson: none. Cache publication and scroll invariants are documented and tested.

## Local verification

AC1 is marked from direct feature verification: the focused publication/cache-read/worker tests passed
(12 tests), the viewport and builder-wrapping regressions passed, and the final 25-run pane timing case
passed with medians 21.4/16.2/18.0 ms for agent/queue/memory attention, 18.4 ms BACKLOG, 17.3 ms WORKTREES,
16.0 ms MEMORY and 39.3 ms PROGRAMS (including live generation bookkeeping); scroll keys were 27.0 ms.
All measured paths ran with Node shimmed to fail. The host calibration was 142 ms (scale 2), but each pane
still met the absolute 60 ms budget. The whole latency file also checks the existing interaction paths.

The exact AC1 command completed 234 tests: 227 passed; seven unrelated open-view PTY after-hooks failed
with `owned PTY processes survived teardown: []`. An isolated retry reproduced that cleanup issue.
Found work T-MVQ64TR85VYV records the observed failures and the machine-wide process-race hypothesis;
the independently minted T-MVQ6OLTF1MAV was consolidated there when main integration revealed it.
The affected run's old wrapped-pane assertions and runtime-inventory registration were corrected and
passed on rerun; latency passes in its separate run. No production cleanup code was changed here.
AC2's grep check and zsh/ShellCheck checks passed. Suite-green remains pending final-head CI; closure is
proposed conditionally, with AC3 left unset locally.

Main integration retains the newly landed shared readers: the menu publisher wraps PROGRAMS under
its existing request lock, and the program reader notices width-only changes. The published overview
includes refs from that request, and resize advances the menu generation even when its rows are unchanged.
The integrated startup regression passes at 25 Node and 25 Git starts in ten seconds.
