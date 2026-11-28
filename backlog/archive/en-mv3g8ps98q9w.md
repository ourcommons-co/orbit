---
id: EN-MV3G8PS98Q9W
title: "Act on rows in the WORKTREES view: go to a live agent's tab, resume an idle worktree"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: [EN-MV3G8PNPWKN9]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "A pure function (ops/clean_view.mjs) decides each WORKTREES row's actions: a worktree held by a live agent → enter selects that agent's Ghostty tab, or says where it runs when the tab is unknown (Agent View, background); no live agent and uncommitted or unpushed work → `r` / `R` resume it through EN-MV3G8PNPWKN9's chooser after `_wt_take`'s live-holder recheck; any other row → the bar says why it cannot be resumed."
    check:
      command: "node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "The bar under the highlighted row names what `r` would restore: the conversation and its age, the handoff, or the task record."
    check:
      command: "node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's WORKTREES section lists the new keys (enter selects the agent's tab, `r`, `R`) and its \"Behaviour the tests pin\" list names the new tests."
    check:
      command: "grep -q \"agent's tab\" docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-docs-seedling-0-2, unit: 7, model: gpt-6.1-sol, pr: 206, cycle_minutes: 40, ci_attempts: 1, first_pass: true }
---

WORKTREES (docs/OPS-MENU.md) is a map plus clean-up: it already groups kept worktrees under the live agent holding
each, but a row cannot be acted on beyond `c`. The operator asked to tab through kept trees, see live ones, and resume
uncommitted ones.

Agent decision (2026-10-11, yolo), accepted by the operator: resume lives in the WORKTREES view, not a new row. Why:
one view already judges every worktree, and MAP and CLEAN UP were merged into it to stop two views disagreeing.
Alternatives: widen NOT LANDED (rejected: keyed by task files, and many resumable worktrees carry none); a new RESUME
row (rejected: undoes that merge); hide held rows (rejected: loses the map).

Depends on EN-MV3G8PNPWKN9 so resume behaves the same from every entry point.

Source: draft D8 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-12, yolo): keep cleanup verdicts unchanged and attach hidden row targets for live-agent navigation and worktree resume. Move reload to ctrl-r; use r/R for restore/fresh, including worktrees without a stranded task. Read matching built-in task records when present, otherwise inspect the existing changes. Why: preserves the single WORKTREES view and unit 6's chooser while covering taskless work. Alternatives: a separate resume view; limiting actions to task branches.

Agent decision (2026-10-12, yolo): add read-only _wt_take --check before opening the resume tab, and check live holders before reserving even an unlocked worktree. Why: preserves the saved session lock during context selection and closes the unlocked-holder gap at the wrapper. Alternatives: reserving early (loses the saved lock and makes the wrapper reject its own pending launch); trusting the drawn snapshot.
