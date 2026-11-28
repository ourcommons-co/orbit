---
id: BF-MV8RZEJAD9HU
title: "A Claude seedling cannot mint or change status in its backlog worktree: the Markdown-only deny refuses the backlog CLI's temp folder and status lock"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-15-aristotle-teach-the-operator-the-repo.md", session: 7d3c8eb6-4e08-400b-88f5-bc1bd0b92645 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Inside a Claude seedling with a backlog worktree, the commands the brainstorm brief tells the session to run in that worktree succeed: `backlog_cli.mjs new \"<title>\"` and `backlog_cli.mjs status <id> <STATUS>`. On 2026-10-15, `new` failed with `EPERM: operation not permitted, mkdtemp '<backlog worktree>/backlog/.orbit-write-XXXXXX'`. A test reproduces the failure against the parent commit: it matches every path that `create` and `setStatus` write under the backlog folder (writeAtomic's temp folder and file, the `.status.lock` lock, the task file and its archive move) against the seedling's denyWrite globs for a backlog worktree, as sandboxFilesystem builds them (ops/brainstorm.mjs:183-202), for Claude, and against codexFilesystem for Codex. It shows a refused path before the fix and none after. The fix still leaves the seedling unable to write any file but Markdown in the backlog folder: the same test shows that a `.js`, `.json` and `.sh` file there is still refused."
    check:
      command: node --test tests/ops-brainstorm.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-seedling-chain-0-1, unit: 3, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 614, cycle_minutes: 30, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while minting from the Aristotle brainstorm (2026-10-15). The brainstorm brief tells a seedling to mint with
`node <main>/ops/backlog_cli.mjs new "<title>"` and change status with `... status <id> <STATUS>`, run in the locked
backlog worktree. Inside a Claude seedling `new` fails with EPERM.

Evidence. The seedling's sandbox applies markdownOnlyDenies to the backlog folder as well as the ideas folder
(ops/brainstorm.mjs:195-198). `create` writes through `writeAtomic` (ops/backlog_cli.mjs:519-527), which makes a
`.orbit-write-XXXXXX` folder beside the target (plugin/lib/state.mjs:10). That name has a dot and does not end in `md`,
so the deny pattern `*.*[-a-ce-z0-9_]` refuses it. `setStatus` takes the lock `<backlog>/.status.lock`
(ops/backlog_cli.mjs:535), which the same patterns refuse by its name, so `status` should fail the same way. That is
inferred from the code and was not run in the session.

Root-cause hypothesis (to confirm by the regression test before fixing): the Markdown-only deny matches the backlog
CLI's own scratch and lock names, not only stray non-Markdown files. Where the fix goes (the deny patterns, an exception
for the CLI's scratch names, or scratch and lock paths outside the backlog folder) is for the implementer. It must keep a
seedling unable to leave a non-Markdown file in the backlog folder.

The workaround used in the session: the seedling wrote the three task files directly as Markdown, with ids from the
CLI's own `newId` scheme, then ran `backlog_cli.mjs lint` (read-only) on them.

Related: BF-MV66MYOAB4XK and BF-MV66QPSC224T (other seedling backlog-worktree mint bugs).

Investigation (2026-10-23): the regression traces real `create` and `setStatus` filesystem writes, including
archive and reopen. On parent df7d489, `env -u ORBIT_MAIN node --test --test-name-pattern='seedling backlog mint and status writes' tests/ops-brainstorm.test.mjs`
fails because the generated sandbox rules refuse `.orbit-write-*` directories and `.status.lock`. This confirms
the root-cause hypothesis above; the sandbox rules themselves need no broader exception.

Agent decision (2026-10-23, yolo): give backlog writes extensionless private scratch directories and a Markdown temporary payload, and use `orbit-status-lock` after atomically reserving the legacy `.status.lock` with an empty marker directory on the host. Why: writes fit the unchanged deny rules, a genuine legacy lock still refuses a writer, and older CLIs cannot race the new lock. Alternatives: exempt scratch names in deny globs (rejected: more complex rules could permit non-Markdown payloads); move scratch and locks outside the backlog (rejected: needs new sandbox grants and can cross filesystems for atomic writes).

Review caught a mixed-version race in merely checking the old lock before taking the renamed one. The cutover
now acquires the old lock by exclusive mkdir and keeps an empty `moved-to-orbit-status-lock` marker directory
inside it. Old CLIs cannot acquire that lock again; new ones recognize only the exact empty-directory marker,
and use the new lock. Seedling creation and reopening prepare it before sandboxing, so the sandboxed CLI only
reads the legacy reservation. Empty directories add no git artifacts. Tests failed with an older writer entering
before this correction, then passed with the reservation, alongside busy-lock refusal and sandbox path checks.
