---
id: EN-MUYZUZPSEUV0
title: Replace Program status's raw JSON pane with a progress dashboard
type: EN
status: DONE
owner: agent
stream: implement
points: 5
depends_on: [BF-MUYZQOBK12P7]
blocked_reason: null
created: 2026-10-08
kind: ops-view
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "A pure function in ops/program_watch.mjs (e.g. `renderProgramStatus(status, { width, at })`) builds the Program status preview from the `queryProgram` result (`lanes[].units[]` with `disposition`, `tasks`, `end.pr`, `end.merge_sha`; `budget`; `forecast`; `metrics`; `decision`). browserDetail returns it in place of `JSON.stringify(status, null, 2)`. The pane no longer contains the raw JSON dump. Named tests in tests/ops-program-watch.test.mjs, over the program fixture, match the output with ANSI stripped. Each test fails on the code before the change."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "Overall progress: the pane opens with a bar drawn the same way as the chain tiles' bar (ops/chain_watch.mjs renderTile: █ filled, ░ remaining, `X/Y NN%`). It counts accepted units out of all units in the program snapshot, and skipped or superseded units count as closed. A second bar or line shows budget spent (settled + outstanding) against the grant's budget, with the forecast when there is one. The bar fits the preview width (FZF_PREVIEW_COLUMNS, default 80) and is tested at 40 and 100 columns."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: "Plan checklist: under a heading for each stage and each lane (plan name), every unit is listed in plan order with a mark for its disposition: ✓ accepted, ▸ in progress (open, with a live run), · open, ⊘ skipped, ↷ superseded, ✗ executed but not accepted. The line shows the unit id and its task ids. The stage the decision points at is marked as current, and later stages read as not started. A test covers a fixture with accepted, open, skipped and in-progress units across two stages."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: view-test
    text: "Pull requests: each unit with a PR shows `PR #n`, plus `merged <short sha>` when it has a merge_sha (or a unit-accepted event), or `open` when a pr-opened event exists without a merge. A summary line gives the totals (`PRs: N merged · M open`). A test pins both states."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: view-test
    text: "The decision, budget and waiter lines that exist today stay, and so does BF-MUYZQOBK12P7's `Waiting on:` line. Live member runs show one line each, using chain_watch's runLine or an equivalent (state, unit, PR). A one-line metrics footer shows accepted units, cost per accepted unit and first-pass share when known. The footer names `orbit chain program status <id>` for the full JSON. A test checks that the view writes nothing: it digests the program dir before and after, as the existing 'without writing' test does."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's Program status bullet in the PROGRAMS section describes the dashboard (progress bar, plan checklist with its marks, PRs, budget). Its \"Behaviour the tests pin\" list names the new tests."
    check:
      command: "grep -q 'plan checklist' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC7
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
---

Ops → PROGRAMS → 📊 Program status (ops/agents.zsh `_wt_program_status`, preview built by `browserDetail` in
ops/program_watch.mjs) shows four summary lines and then a raw `JSON.stringify` of the whole `queryProgram` result.
The operator can't tell from it how far the program has got. Replace the JSON with a readable dashboard that shows:

- an overall progress bar, like the chain run tiles in the PROGRAMS pane (ops/chain_watch.mjs `renderTile`)
- the plan as a checklist, stage by stage and lane by lane: which units and tasks are done, which are running,
  and which are left
- the PRs pushed and merged
- budget used against the grant

All of this is already in the status query (`lanes[].units[]`, `budget`, `forecast`, `metrics`), so no new state
or network calls are needed. Reuse chain_watch's paint/fit/pad/visibleWidth helpers instead of copying them.

Depends on BF-MUYZQOBK12P7, which adds a `Waiting on:` line to the same `browserDetail`. Land it first so the two
don't conflict, and keep that line in the new layout.

Agent decision (2026-10-08, yolo): the raw JSON leaves the pane. The footer points at `orbit chain program status
<id>`, which still prints it. Why: the operator called the JSON the problem, and the CLI keeps the full data one
command away. Alternatives: a key that toggles raw JSON in the pane (more zsh wiring), or keeping the JSON below the
dashboard (still noisy).

Agent decision (2026-10-08, yolo): points 5. Why: a new renderer with four sections, fixture tests at two widths,
and docs. Alternatives: 3, if the PR and metrics sections were split out.
