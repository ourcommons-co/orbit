---
id: NF-MUW3YPSJPFTT
title: Give Orbit's built-in backlog a generic REFRESH command
type: NF
kind: feature
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    text: "ops/backlog_refresh.mjs exports a pure piles(ledger) over the backlog CLI's rows (the shapes backlog_view.mjs loadLedger reads). It sorts open rows into closable (status IN_REVIEW and every acceptance criterion done), unblockable (status BLOCKED and every depends_on task DONE, archived ones included) and unjudged, each unjudged row with its reasons: no summary body, a criterion with no check command, or a dependency it cannot find. Every other open row is in no pile. An empty backlog, or one with nothing stale, gives three empty piles."
    covers: [behaviour-test]
    check:
      command: node --test tests/backlog-refresh.test.mjs
      expected_exit: 0
  - id: AC2
    text: "node ops/backlog_refresh.mjs --summary prints the piles' counts and ids as REFRESH's pane text. node ops/backlog_refresh.mjs, run with no flag in the main checkout as Ops runs commands.refresh, lists closable and unblockable rows for a multi-select (fzf; with no terminal it prints them and exits 0 having changed nothing) and lists unjudged rows by reason, never selectable. After one confirmation naming the picked rows and asking consent to push, open a PR and merge it once its checks pass, it cuts chore/refresh-<YYYY-MM-DD> from fresh origin/<base> into the worktrees root (reusing that day's branch and worktree, as ops/unblock.mjs does), re-scans the piles there, drops any picked row no longer in its pile, re-runs each closable row's criterion checks and drops a row whose check fails, then applies backlog_cli done <id> or status <id> TODO, runs lint, and commits only files under backlog.dir by explicit path. On a yes it pushes and opens one backlog-only PR to the base branch and merges it once its checks pass. On a no it stops at the commit. It never touches the main checkout's branch."
    covers: [behaviour-test]
    check:
      command: node --test tests/backlog-refresh.test.mjs
      expected_exit: 0
  - id: AC3
    text: "tests/backlog-refresh.test.mjs covers, over fixture backlogs from tests/helpers/ops-fixture.mjs with ORBIT_* stripped: each pile's membership rules and each unjudged reason; --summary's text; and, on a scratch repository with a scratch remote, a run with a pre-answered pick that cuts the branch and worktree, closes a closable row, moves an unblockable row to TODO, drops a row whose check fails and leaves the main checkout on its base with no changes, plus a second run the same day that reuses the branch and worktree."
    covers: [behaviour-test]
    check:
      command: node --test tests/backlog-refresh.test.mjs
      expected_exit: 0
  - id: AC4
    text: "Orbit's own .orbit/config.json sets commands.refresh to node ops/backlog_refresh.mjs and commands.refreshSummary to node ops/backlog_refresh.mjs --summary, so the REFRESH row shows on the dev copy's Ops tab. A project with its own commands.refresh keeps it."
    check:
      command: |-
        node -e 'const c=require("./.orbit/config.json").commands; process.exit(/backlog_refresh\.mjs/.test(c.refresh) && /--summary/.test(c.refreshSummary) ? 0 : 1)'
      expected_exit: 0
  - id: AC5
    text: "docs/CONFIG.md's built-in backlog section names ops/backlog_refresh.mjs as the generic refresh command any project on the built-in backlog can point commands.refresh at, beside backlog_mint.mjs, and docs/OPS-MENU.md's REFRESH row and the REFRESH pane text in ops/ops_menu.zsh describe the generic piles and the chore/refresh-<date> close-out PR. Nothing either says is now wrong."
    covers: [docs-updated]
    check:
      command: grep -q 'backlog_refresh.mjs' docs/CONFIG.md && grep -q 'chore/refresh-' docs/OPS-MENU.md && zsh -n ops/ops_menu.zsh
      expected_exit: 0
  - id: AC6
    text: "The whole suite passes, including tests/scan.test.mjs."
    covers: [suite-green]
    check:
      command: npm test
      expected_exit: 0
---

REFRESH in the Ops menu runs whatever a project's `commands.refresh` names, and Orbit ships no generic one. When
Orbit was pulled out of the project it started in (stage 2, 607c1cd), that project's refresh stayed behind, so
Orbit's own backlog and every new project on the built-in backlog get no REFRESH row. MINT went the other way:
`ops/backlog_mint.mjs` is a generic mint any project can use. Do the same for refresh.

The behaviour to match is the one the REFRESH pane already describes (`ops/ops_menu.zsh`, `__refresh__`). A fresh
query sorts open rows into closable (IN_REVIEW, every AC done) and unblockable (BLOCKED, every dependency DONE).
The operator picks rows and confirms. The command re-scans on fresh origin/<base>, re-runs the checks, applies
done or status TODO, and opens a close-out PR. Rows it can't judge are listed by reason and never picked. A
backlog-only PR already skips the heavy CI matrix (T-MUV5RY7D8T3N, AC5), so the close-out PR is cheap to land.

Related: T-MUV5RY7D8T3N added /unblock, which answers the holds only the operator can clear and also lands on a
chore/refresh-unblock-<date> branch. This task deals with rows plain rules can judge. The two don't overlap.
T-MUV6RLHEOLBT hides rows a project's config doesn't supply, which is why REFRESH is invisible on Orbit today.

Out of scope: a default `staleRows` adapter hook for the chain pre-flight. `loadBacklogRecords` carries no
criteria, so that is a separate task.
