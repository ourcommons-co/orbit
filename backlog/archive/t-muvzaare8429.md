---
id: T-MUVZAARE8429
title: Track acceptance-criterion progress on the task's branch and show it in BACKLOG
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [T-MUVZAAOTUCQ5]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      A criterion in a task file may carry `done: true`. `backlog_cli.mjs ac <id> <AC-id>` sets it and
      `ac <id> <AC-id> --undo` clears it, changing nothing else in the file. An unknown task or criterion id is an
      error. rowOf passes `done` through on each criterion, and lint rejects a `done` that is not a boolean.
      tests/backlog-cli.test.mjs covers set, undo, both errors and the lint rule.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      Marks travel on the task's own branch, so tracking progress costs no extra pull request or CI run. The dispatch
      brief (ops/task_brief.mjs) and chain/briefs/BACKLOG-UNIT.md tell the agent to mark each criterion in its
      worktree as soon as it holds (its check passes, or it is otherwise verified), and to commit the mark with the
      work that met it. They also say never to push or open a pull request just to record a mark. For a row with
      `close_with` but no `ac` support (another project's CLI), the brief says nothing about marks. Tests pin the
      wording in both briefs.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC3
    done: true
    text: >-
      The BACKLOG view shows in-flight progress without anything pushed. The live scan (_backlog_live), for each
      local worktree that holds an open task, runs the project's backlog CLI `list --json` with that worktree as its
      working directory and records each held task's criteria `done` marks in the view's cache. The preview and full
      view (T-MUVZAAOTUCQ5) take an in-flight row's marks from there, over main's. A row whose worktree is not on
      this machine shows main's marks and says "progress: not on this machine". The scan stays in the background,
      and a failing CLI in one worktree leaves that row on main's marks and does not stop the scan.
      tests/ops-backlog.test.mjs covers a worktree with marks main lacks, a missing worktree and a failing CLI.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC4
    done: true
    covers: [docs-updated, suite-green]
    text: >-
      The list row of an in-flight task shows its count met (e.g. "2/5") next to its points. docs/OPS-MENU.md
      (BACKLOG), docs/CONFIG.md (the built-in backlog's `ac` command and the criterion `done` field) and
      backlog/README.md describe the marks and where they are read from. The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

Each acceptance criterion has a mark in BACKLOG's preview (✓ met, · not yet). Nothing ever sets it, so every
criterion shows "not yet" until the task closes. The operator wants to see how far an in-flight task has got. That
must not cost a pull request or a CI run per mark: dispatched agents and chain units would flood CI and clog the
merge flow.

So marks are written where the work happens: the agent sets `done: true` in the task file in its own worktree and
commits it on its branch with the work, so the marks land in the same pull request that closes the task. The BACKLOG
view reads in-flight marks straight from the local worktree (the live scan already maps worktrees to the tasks they
hold), so progress shows as soon as the agent records it, with nothing pushed.

Depends on T-MUVZAAOTUCQ5, which builds the preview and full view the marks appear in. The chain brief change
(BACKLOG-UNIT.md) reaches every later chain agent, so keep it additive: an agent that skips marks still closes its
task as before.
