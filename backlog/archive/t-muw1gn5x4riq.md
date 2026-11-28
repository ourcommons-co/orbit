---
id: T-MUW1GN5X4RIQ
title: Render the blocker map as a quadrant table and a top-down flow
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 8
depends_on: [T-MUVZAAOTUCQ5]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    text: >-
      The map's graph facts come from one pure function in ops/backlog_map.mjs, and every renderer reads them. It
      returns the ranked blockers as today plus `edges` (every [blocker, waiter] pair between open rows, deduplicated)
      and `cycles` (strongly connected groups of more than one task). `backlog_cli.mjs map --json` gives
      `{ blockers, edges, cycles }`. Its existing readers (backlog_view.mjs, backlog_cli.mjs) follow, and the change
      is described in docs/CONFIG.md. Tested on fixtures: a diamond yields both of its join edges, and a three-task
      cycle with a fourth task behind it yields one cycle of three.
    check: { command: node --test tests/backlog-map.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      A task in a cycle is not ranked as clearable. It leaves the four quadrants for a `cycle` bucket, its impact is
      not counted toward another blocker's, and every render opens with a banner naming the cycle in order
      (`⟳ CYCLE  T-X → T-Y → T-Z → T-X`) and saying that one depends_on must be broken. Today a cycle's members are
      ranked major · hard.
    check: { command: node --test tests/backlog-map.test.mjs, expected_exit: 0 }
  - id: AC3
    done: true
    covers: view-test
    text: >-
      A pure quadrant-table renderer draws a box-drawn table at a given width: rows major (frees ≥ MAJOR points) and
      minor, columns easy and hard to clear. Every blocker is listed in its cell with its id, kind, points freed and
      title. Each says either `can start now`, `after <ids>` (the open tasks it waits on), or `in a cycle`, so a
      blocker that is itself waiting is shown but never reads as actionable. An empty cell shows `—`. Golden-file
      tests cover the five fixtures (chain, diamond, cycle, mixed, wide) at 80 and 56 columns. The fixtures use
      real-length ids (T- and 12 characters).
    check: { command: node --test tests/backlog-map-render.test.mjs, expected_exit: 0 }
  - id: AC4
    done: true
    covers: view-test
    text: >-
      A pure top-down flow renderer, split into a layout function and a text function:
      (a) Tasks that can start are at the top and each task sits one layer below the deepest task it waits on.
      (b) Each connected group of tasks is laid out on its own, and groups sit side by side when they fit, the one
      holding the highest-ranked blocker first.
      (c) A blocker's box has a heavy border (┏━┓) and its quadrant and points freed; a task that only waits has a
      light border; a cycle member has a double border (╔═╗).
      (d) A line is drawn between adjacent layers only where it cannot be misread: one parent fanning out, or
      several parents merging into one child, without overlapping another group's line.
      (e) Every other edge is written inside the waiting task's box as `↑ <ids>`. The edge that closes a cycle is
      written as `⟳ <id>`.
      (f) Tasks that wait only on the same one parent, with nothing waiting on them, fold into one list box when
      there are more of them than fit side by side.
      A property test over the fixtures and over generated graphs (random DAGs, random graphs with cycles, up to 200
      tasks) proves that every edge appears exactly once, as a drawn line or as a label. Golden files pin the text
      output at 80 and 56 columns.
    check: { command: node --test tests/backlog-map-render.test.mjs, expected_exit: 0 }
  - id: AC5
    done: true
    covers: view-test
    text: >-
      `backlog_cli.mjs map` prints the cycle banners, then the table, then the flow. `map --mermaid` prints a
      top-down Mermaid flowchart (`flowchart TD`) from the same facts: every edge, blockers styled by quadrant, tasks
      that only wait styled plain, and cycle nodes and edges styled red and dashed. A test checks that every edge
      appears in the Mermaid output exactly once. Rendering a 200-task generated backlog takes under 20 ms in the
      test.
    check: { command: node --test tests/backlog-map-render.test.mjs tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC6
    done: true
    covers: view-test
    text: >-
      In the BACKLOG view's map lens, each row is one blocker in rank order, tagged `now`, `after` or `cycle`. The
      preview, rendered at the preview's width, shows the table, then the flow of the selected blocker's group with
      that blocker marked. This fits the preview layout that T-MUVZAAOTUCQ5 lands, and the zsh draws only what the
      pure functions return. tests/ops-backlog.test.mjs covers the lens's rows and preview over fixture rows, with
      ANSI stripped, and the view still writes nothing.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC7
    done: true
    covers: docs-updated
    text: >-
      docs/OPS-MENU.md's BACKLOG section describes the map lens's table, flow and cycle banner, its legend
      (heavy, light and double borders, `↑`, `⟳`, `now`/`after`/`cycle`) and `map --mermaid`. Its "Behaviour the
      tests pin" list names tests/backlog-map-render.test.mjs. Any new runtime file under ops/ has its row in
      tests/fixtures/review-coverage.json and docs/REVIEW.md.
    check: { command: grep -q 'map --mermaid' docs/OPS-MENU.md, expected_exit: 0 }
  - id: AC8
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs included, and zsh -n is clean on the changed zsh files.
    check: { command: npm test, expected_exit: 0 }
---

The blocker map (T-MUV5KYG5H3L3) ranks blockers well, but its render is hard to read and drops facts. On
2026-10-06 the operator reviewed a render spike and chose two views: the quadrant as a table, and a top-down flow
that shows where each blocker sits in the work. A mindmap was ruled out because it is a tree, so it draws a task
that waits on two others twice.

The spike also found two accuracy bugs in today's map.
- It drops edges. `waiters` is a tree that keeps each task once, so in a diamond (T-JOIN waits on T-LEFT and
  T-RIGHT) the edge from T-RIGHT is lost under T-ROOT, while each lower blocker's subtree is repeated in every
  quadrant.
- It ranks the members of a cycle as major · hard and clearable, though none of them can start.

The fix is one source of graph facts (edges and cycles alongside the ranking), and renderers that only draw them.

Speed is not a constraint: in the spike each render took about 0.02 ms on the fixtures, so the pane's cost stays the
`list --json` query. Accuracy is the constraint, so AC4's property test is the core of the task.

How the spike did it, for reference:
- Cycles: Tarjan's strongly connected components.
- Layers: break each cycle at the edge a depth-first search from the startable tasks finds closing it, then take
  the longest path.
- Ordering: sort each layer by the mean position of its parents.
- Lines: union-find the edges between adjacent layers into groups, draw a group only if it is one-to-many or
  many-to-one and does not overlap its neighbour, and write every other edge as a label.

The flow's boxes are 24 columns wide. Lay them out with this backlog's real ids, and with the type code
T-MUV5SC56O328 added.

Out of scope: an HTML page or a browser view beyond `map --mermaid` (GitHub renders Mermaid in pull requests and
markdown), and any change to how blockers are ranked other than AC2's cycle bucket.
