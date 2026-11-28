---
id: T-MUV69RE5XV3X
title: Review Orbit's operator-facing UI and UX and mint a task per improvement
status: DONE
owner: agent
stream: plan
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: >-
      The review covers every surface the operator sees: the Ops menu (ops/ops_menu.zsh, ops/ops_view.sh) with every
      row and pane, the BACKLOG, WORKTREES, BATCH, MERGE QUEUE, MEMORY and NOT LANDED views, the wt / task / wt mint /
      wt brainstorm / wt chain / wt clean commands (ops/agents.zsh, ops/backlog.zsh), the completion toast, progress
      lines and activity log, Agent Deck and the tab titles (ops/agent-deck.applescript, ops/tab_status.mjs), the
      orbit CLI (bin/orbit, lib/orbit.mjs), the plugin's hook and guard messages (plugin/hooks), install.sh output and
      the operator docs (README.md, docs/). It ends in at least 6 new TODO tasks under backlog/, each made with
      ops/backlog_cli.mjs new, and every task file lints.
    check:
      command: >-
        ops/backlog_cli.mjs lint && test "$(git diff --name-only --diff-filter=A origin/main -- 'backlog/t-*.md' | wc -l)" -ge 6
      expected_exit: 0
  - id: AC2
    text: >-
      Each new task's body starts with a line "Kind: consolidation", "Kind: duplicate", "Kind: feature" or
      "Kind: dead" (merge surfaces, remove one of two that do the same job, add something missing, remove something
      unused), then a line "Surfaces:" naming the files and commands it touches, then what is wrong or wanted and why,
      from what the agent read or ran. Each of the four kinds appears at least once, or the PR description says why
      the review found none of that kind.
    check:
      command: >-
        for f in $(git diff --name-only --diff-filter=A origin/main -- 'backlog/t-*.md'); do grep -Eq '^Kind: (consolidation|duplicate|feature|dead)$' "$f" && grep -q '^Surfaces:' "$f" || exit 1; done
      expected_exit: 0
  - id: AC3
    text: >-
      Each new task is complete enough to dispatch: a short imperative title, points (1, 2, 3, 5 or 8), owner agent
      unless only the operator can do it, and acceptance criteria that name the test file or command that proves
      them. None repeats an open or archived task (ops/backlog_cli.mjs list, backlog/archive/): where a proposal
      overlaps one, the new task says so by id and lists it in depends_on if it must land first, or the proposal is
      dropped.
    check: { command: ops/backlog_cli.mjs lint, expected_exit: 0 }
  - id: AC4
    text: >-
      Code stays as it is, apart from trivial fixes found along the way: a typo, wrong help or usage text, or a doc
      that no longer matches the code. Each such fix comes with the test that pins it (tests/ops-ui.test.mjs and the
      like) and is listed in the PR description. Anything larger is a task, not a fix. The full suite and shellcheck
      on any changed shell file pass.
    check: { command: npm test, expected_exit: 0 }
  - id: AC5
    text: >-
      This task is closed in the same pull request (ops/backlog_cli.mjs done T-MUV69RE5XV3X).
    check:
      command: ops/backlog_cli.mjs show T-MUV69RE5XV3X | grep -q 'status DONE'
      expected_exit: 0
---

Dispatch this one to Codex (BACKLOG, 🟣). Orbit's operator-facing surfaces have grown one feature at a time (the Ops
menu now has eleven rows, plus pickers, views, toasts, tab titles, a CLI and plugin hooks), and no one has looked at
them as a whole. Some likely overlap (two ways to reach the same view or action), some may no longer be used, and
there may be gaps the operator works around by hand. Have a fresh agent read and run the dev copy's surfaces
(`~/orbit-dev/bin/orbit ...`, the tests' fixture projects, never `install.sh` or the installed copy) and turn what
it finds into ready-to-dispatch backlog tasks: consolidations, duplicates to remove, features to add and dead
surfaces to cut. The tasks are the whole output, with no separate report.

Adjacent open work the review should read first and not repeat: T-MUV5GNL196VU (TOKENS row), T-MUV5KYG5H3L3
(blocker map), T-MUV5RY7D8T3N (/unblock), T-MUV5SC56O328 (task id prefixes), T-MUV5TF88XFS5 (task-kind templates),
T-MUV5TS985YMO (brainstorm mints tasks) and T-MUV5FVRFPVAZ (/handoff).
