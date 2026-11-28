---
id: T-MUV5TS985YMO
title: Let a brainstorm mint and edit backlog tasks
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: >-
      When the project's backlog is Orbit's built-in file backlog (its backlog.cli is ops/backlog_cli.mjs or a shim
      to it), every BRAINSTORM open cuts, from outside the sandbox, a backlog worktree on a fresh chore/mint-brainstorm-<topic
      slug> branch from origin/<base> under <worktrees> (backlog_mint.mjs's naming and collision rules) and passes it
      to brainstorm.mjs as --backlog-wt. A project with its own backlog CLI, or none, gets no such worktree and
      launches exactly as today. tests/ops-brainstorm.test.mjs covers both cases.
    check: { command: node --test tests/ops-brainstorm.test.mjs, expected_exit: 0 }
  - id: AC2
    text: >-
      Claude's sandbox adds <backlog wt>/<backlog.dir> to filesystem.allowWrite. The rest of that worktree, its
      .git, the brainstorm space, the main checkout and the other worktrees stay in denyWrite, and the network
      allowlist stays empty. Edit and Write are no longer disallowed. A new PreToolUse hook (brainstorm.mjs
      edit-guard, matcher Edit|Write|NotebookEdit) refuses any file path outside the ideas folder and that
      backlog dir, symlinks resolved. Codex's brainstorm profile gets the same backlog dir as a second "write"
      path. With no backlog worktree, Claude and Codex launch with the flags they get today. tests/ops-brainstorm.test.mjs pins
      the exact flags and the hook's allow and refuse cases, including a ../ escape and a symlink.
    check: { command: node --test tests/ops-brainstorm.test.mjs, expected_exit: 0 }
  - id: AC3
    text: >-
      With a backlog worktree, the brief (brainstorm_brief.mjs) says the session may mint tasks (the CLI's new),
      edit their summary, acceptance criteria, points and depends_on in the files, change status, and run lint.
      All of it happens in that worktree only, by running the main checkout's CLI there (cd <backlog wt> && node
      <cli> ...), never committing or pushing. Application code stays read-only. The session ends by telling the
      operator to land the branch (NOT LANDED), not by offering Ops → MINT. Without a backlog worktree the brief
      keeps today's no-backlog-changes wording. tests/brainstorm-brief.test.mjs covers both briefs.
    check: { command: node --test tests/brainstorm-brief.test.mjs, expected_exit: 0 }
  - id: AC4
    text: >-
      NOT LANDED (stranded_tasks.mjs) lists a chore/mint-brainstorm-* worktree whose backlog dir differs from
      origin/<base>, uncommitted or committed, and that includes edits to tasks that already exist on base (today it
      only finds task files missing from base). A brainstorm worktree with no backlog changes is not listed, and
      wt clean may remove it. tests/ops-backlog.test.mjs covers a new task, an edited existing task and an untouched
      worktree.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC5
    text: >-
      docs/OPS-MENU.md ("BRAINSTORM" and its tested-behaviour list) and the header comments of brainstorm.mjs and
      brainstorm_brief.mjs describe the backlog worktree, the second writable path and the edit guard, and the full
      suite passes.
    check: { command: npm test, expected_exit: 0 }
---

A brainstorm session (Ops → BRAINSTORM) runs in a sandbox that can only write its idea note. Its purpose is to
keep the session away from the application code, but today it can't touch the backlog either, so a ready idea
has to go through a separate MINT session. The brainstorm should be able to work on the backlog itself: mint one
or more tasks, refine their summaries and acceptance criteria, set dependencies between them, and change status.
Application code, git history and the network stay out of reach.

How: the launch, which runs outside the sandbox, cuts a chore/mint-brainstorm-<slug> worktree from origin/<base>.
The sandbox may write only that worktree's backlog dir. It never commits or pushes, which keeps .git and the
network denied. The operator lands the branch from NOT LANDED, like any mint. Claude gets Edit/Write back, but
only behind a PreToolUse hook that confines them to the ideas folder and the backlog dir. The shell sandbox
enforces the same limit for Bash.

Out of scope: projects with their own backlog CLI (it may write a database or need network). Those stay
read-only in a brainstorm. Also out of scope: committing, pushing or opening a PR from inside the sandbox.

Files: ops/brainstorm.mjs, ops/brainstorm_brief.mjs, ops/agents.zsh (_wt_brainstorm), ops/stranded_tasks.mjs,
docs/OPS-MENU.md; tests/ops-brainstorm.test.mjs, tests/brainstorm-brief.test.mjs, tests/ops-backlog.test.mjs.
