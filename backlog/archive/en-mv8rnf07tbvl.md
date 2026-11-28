---
id: EN-MV8RNF07TBVL
title: "Einstein shows nothing while it runs: give the run a live status, its own tab and an Ops page with a live band and a fuller preview"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "While a run holds its lock, `orbit einstein run` keeps `<state>/einstein/live.json` (id, pid, started, provider, lenses, run folder, caps, phase) and removes it before releasing the lock; it prints a line per phase, each note the investigator writes, and one outcome line on stderr, with stdout unchanged; `einstein_view.mjs stop` sends SIGTERM only to a running `einstein.mjs run` pid and the run is recorded as capped. The Ops page leads with a live band (spinner, elapsed, phase, provider, lens, cap, notes) or a stale warning, then the last run, schedule, pool backpressure, proposals ranked with impact and confidence, and lens rates within the pane width; the EINSTEIN row reads live; the menu pane's spinner and clock tokens are redrawn by the tick; Run now opens its own Ghostty tab and refuses a second live run."
    check:
      command: node --test tests/einstein.test.mjs tests/ops-einstein.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/EINSTEIN.md's 'Following a run' describes live.json, the stderr lines and stop; docs/OPS-MENU.md's EINSTEIN section describes the page, the live row, the animation, Run now's tab and Stop, and its pinned-behaviour list names the tests."
    check:
      command: grep -q 'Following a run' docs/EINSTEIN.md && grep -q 'Stop the live run' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, zsh -n and ShellCheck on the changed shell files included.
    check:
      command: npm test
      expected_exit: 0
---

Reported (2026-10-15 Ops triage, item 1): no indication that Einstein is running. Run now ran `orbit einstein run`
in the foreground of the Ops pane, and the runner printed nothing between launch and its final ledger row, so the
pane sat for up to an hour (`einstein.agentMinutes`) with no sign of life. The EINSTEIN preview showed only the last
ledger row, open proposal titles and lens rates, and could not tell a live run from an idle one. The operator asked
for a fuller preview, a page of Einstein's own, and a holding view while it runs.

Operator decision (2026-10-15, from the Ops triage): Run now opens a tab of its own, like a seedling, and the Ops
row and page follow the run live; animated portraits are a separate spike (triage item 2), so the holding view here
is the shared spinner and a running clock.

Agent decision (2026-10-15, yolo): every run publishes a host-written live.json while it holds the lock, rather than the Ops launcher tracking only the tab it opened. Why: a scheduled run or one started from a terminal is just as invisible today, and the lock already marks exactly when a run is live. Alternatives: track the tab's process from Ops (rejected: misses scheduled and terminal runs); stream the agent's events into a log the page tails (rejected: Claude's `-p --output-format json` emits nothing until the end, so it needs a launch change and is a later step).

Agent decision (2026-10-15, yolo): the pane's spinner and clock are tokens that ops_view.sh fills on the menu's existing tick, while the page is rebuilt every five seconds only while a run is live. Why: the tick already runs every 0.6 s and pane is plain sh, so the animation costs a sed per tick on the focused row and no node start. Alternatives: rebuild the pane in node every tick (rejected: a node start every 0.6 s while focused); a static elapsed time refreshed every five seconds (rejected: the operator asked for a visible holding animation).

Agent decision (2026-10-15, yolo): one pull request for the live status and the preview uplift, not the two the triage proposed. Why: both rewrite the same view module and its tests, so splitting them would mean two reviews of one file in a row. Alternatives: two pull requests (rejected: conflict and double review for no isolation gain); the preview uplift alone first (rejected: the bug is the missing live status).
