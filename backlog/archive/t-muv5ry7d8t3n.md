---
id: T-MUV5RY7D8T3N
title: "Add /unblock: a ranked Q&A that gets the operator's sign-off on what holds the backlog back"
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: "ops/unblock_queue.mjs exports a pure queue(ledger) over the backlog CLI's list, blockers and unblockers --json answers (the shapes backlog_view.mjs loadLedger reads) and a CLI (node ops/unblock_queue.mjs --repo <dir> [--json]) that prints it. Each item has a kind: blocked (status BLOCKED, with its blocked_reason), decision (owner the operator, backlog.operator, and stream resolve_intent or a title starting \"Decide\", as backlog_view.mjs's decide group) or prerequisite (an open row that rows of the first two kinds wait on). Items are ranked by how many open rows answering them frees (the unblockers count, direct plus transitive), and items that interact (one depends on another, or they share a waiting row) are grouped into one cluster that is asked together, ranked by the cluster's combined count. An empty backlog, or one with nothing held, gives an empty queue."
    check:
      command: node --test tests/unblock.test.mjs
      expected_exit: 0
  - id: AC2
    text: "plugin/commands/unblock.md defines /unblock, usable in any session in an adopted repository: it runs ops/unblock_queue.mjs (through ORBIT_HOME), then goes through the queue cluster by cluster, highest impact first, one AskUserQuestion at a time, phrased for the item's kind (blocked: is the reason resolved, or what unblocks it; decision: the options with a recommendation; prerequisite: approve, reorder or drop it). It shows each answer's downstream rows as an indented text tree. Each answer is written into the task's body as a dated \"Operator decision (YYYY-MM-DD): ...\" line, and the status and owner change it implies is applied (BLOCKED to TODO through the backlog CLI's status, owner operator to agent in the front matter). It never implements a task, and the operator can stop at any point and keep the answers given so far."
    check:
      command: test -f plugin/commands/unblock.md && grep -q unblock_queue plugin/commands/unblock.md && grep -q AskUserQuestion plugin/commands/unblock.md && grep -q 'Operator decision' plugin/commands/unblock.md
      expected_exit: 0
  - id: AC3
    text: "Landing is a backlog-only close-out PR: /unblock works on a chore/refresh-unblock-<YYYY-MM-DD> branch, runs the backlog CLI's lint, then asks one consent question listing every task it changed. On a yes it commits only files under backlog.dir, by explicit path, pushes, opens one PR to the base branch and merges it once its checks pass. On a no it stops at the commit. A session opened outside such a worktree refuses to edit and says how to start one (AC4)."
    check:
      command: grep -q 'chore/refresh-unblock-' plugin/commands/unblock.md && grep -q 'lint' plugin/commands/unblock.md
      expected_exit: 0
  - id: AC4
    text: "The BACKLOG view gets a ctrl-u key (in ops/backlog.zsh's --keys list and bindings). It runs ops/unblock.mjs, which, like backlog_mint.mjs, cuts chore/refresh-unblock-<date> from fresh origin/<base> into the worktrees root (reusing that day's branch and worktree when they exist) and prints { branch, worktree } as JSON. The key then opens a Claude tab in that worktree running /unblock. docs/OPS-MENU.md's BACKLOG section describes the key and the Q&A."
    check:
      command: node --test tests/unblock.test.mjs && grep -q 'ctrl-u' ops/backlog.zsh && grep -q '/unblock' docs/OPS-MENU.md && zsh -n ops/backlog.zsh
      expected_exit: 0
  - id: AC5
    text: ".github/workflows/test.yml skips the heavy matrix (shellcheck, zsh syntax, scan, adopt, propagation, the full suite on both OSes) for a pull request whose changes all sit under backlog/. A backlog-only PR still runs ops/backlog_cli.mjs lint in a light job, so gh pr checks has a check to wait on and it passes. Every other PR, and every push to main, runs the matrix as before. tests/ci-workflow.test.mjs parses the workflow and asserts both paths."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC6
    text: "tests/unblock.test.mjs covers, over fixture backlogs: each kind is recognised; ranking by unblock count; two interacting items fall into one cluster and an unrelated one stays separate; an empty or fully actionable backlog gives an empty queue; ops/unblock.mjs cuts the branch and worktree from a scratch remote and reuses them on a second run the same day."
    check:
      command: node --test tests/unblock.test.mjs
      expected_exit: 0
  - id: AC7
    text: "plugin/.claude-plugin/plugin.json's description names /unblock, README.md says in a few lines what it does, and the whole suite passes, including tests/scan.test.mjs"
    check:
      command: grep -q /unblock plugin/.claude-plugin/plugin.json && grep -q /unblock README.md && npm test
      expected_exit: 0
---

Approvals and sign-offs hold the backlog back without anyone seeing which matter most: BLOCKED rows wait on a
reason only the operator can clear, operator-owned decisions sit in BACKLOG's "for me" lens, and every row that
depends on them waits too. Add `/unblock`, a Claude plugin command that ranks those holds by how much of the
backlog each answer frees, using the dependency graph the backlog CLI already exposes (`blockers`, `unblockers`).
It then walks the operator through them one question at a time, phrasing each question for the kind of hold. Holds
that interact (one depends on another, or they share a waiting row) are asked together so the answers stay
consistent. Each answer is written back into its task, with the status or owner change it implies, and everything
lands as one backlog-only close-out PR (REFRESH-style) that skips Orbit's heavy CI.

It opens from a ctrl-u key in the BACKLOG view, which cuts a dated chore/refresh-unblock- worktree and starts
Claude there on `/unblock`. It works on any project's backlog through the backlog CLI contract (docs/CONFIG.md).
A project with its own `commands.refresh` keeps it, since `/unblock` only edits tasks. A dependency-map view
(a map lens in BACKLOG) is out of scope and is a separate task. This task only uses the graph to rank questions
and to show each answer's downstream rows as a text tree.
