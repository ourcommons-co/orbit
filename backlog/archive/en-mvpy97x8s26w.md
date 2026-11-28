---
id: EN-MVPY97X8S26W
title: "MEMORY view: lens keys and the row preview start a zsh or node per key"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "In the MEMORY view, tab and shift-tab serve the lens backlog_view-style from files memory_view.mjs drew with the last snapshot (rows and header per lens in the view cache), and the row preview is served from a drawn file at the pane width, each falling back to the node command only when the file is not drawn; tests/ops-memory-view.test.mjs covers the drawn files, the sh serving and the fallback, and a timing case shows a lens switch and a preview under 60 ms as the median of at least 20 runs."
    check:
      command: "node --test tests/ops-memory-view.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's MEMORY section states the budget (lens switch and preview under 60 ms, no zsh or node per key) and its 'Behaviour the tests pin' list names the test."
    check:
      command: "grep -q 'MEMORY' docs/OPS-MENU.md && grep -q 'ops-memory-view.test.mjs' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by RS-MVPW6JO1HOOD (docs/research/ops-latency.md), a sibling of the Ops and BACKLOG fixes it landed: the MEMORY
view (ops/ops_menu.zsh, `_ops_memory`) binds tab and shift-tab to `transform:source agents.zsh; _ops_memory_rows <cache> next|prev`
(a zsh that sources the whole shell layer, then node memory_view.mjs, per key, and fzf holds the input while a
transform runs) and its preview to `node memory_view.mjs preview --snapshot ... --id {1}` (a node start per row). The
same shape BACKLOG had: draw every lens and every row's preview once per snapshot into the view's cache, and serve
them with sh (ops_view.sh lens and task show how), falling back to node only for a file the draw did not leave.
Measure first with the harness pattern of tests/ops-latency.test.mjs (median of at least 20 runs, baseline printed);
the budget is the operator's for BACKLOG: lens switch and preview under 60 ms. resize and ctrl-r may keep node.

## Agent decisions

Agent decision (2026-10-27, yolo): `ops_view.sh lens` reads the lens order from `<cache>/lenses` when the draw left one, else BACKLOG's fixed order, so MEMORY serves tab and shift-tab through the same subcommand as BACKLOG. Why: one serving path for one behaviour, and MEMORY's order is the draw's (Proposal exists only while an index waits). Alternatives: a MEMORY-only `mlens` subcommand (rejected: two copies of the step-and-show logic); MEMORY's order hard-coded in sh (rejected: the Proposal lens comes and goes with the proposed index, which only the draw knows).
Agent decision (2026-10-27, yolo): one `memory_view.mjs draw` command replaces the three node starts of a lens step (next, rows, header), draws every lens and preview, and appends the swap refusal to every header itself. Why: the fallback and the first draw pay one node start instead of three, and the refusal must end `header.<lens>` as well as `header`. Alternatives: keep the rows and header commands and loop the lenses in zsh (rejected: a node start per lens per draw); append the refusal in zsh after the draw (rejected: the drawn per-lens headers would lose it on the next tab).
