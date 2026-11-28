---
id: BF-MVEX7TIP7717
title: Dispatch treats an idle Claude session's old cd or git -C mention of a worktree, even a refused one, as a live hold
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named regression feeds ops/agent_holds.mjs a fake Claude session (OPS_CLAUDE_SESSIONS / OPS_CLAUDE_PROJECTS) whose transcript has one Bash tool call naming a task worktree with `git -C <path> status`, followed by a tool_result marking that call refused (is_error), and whose status is idle. Before the fix, the BACKLOG dispatch guard (ops/backlog_view.mjs guard) answers goto for the task, naming that session. After it, a refused call is no touch at all, and a by-path hold (how cd or edit) from a session that is not working or waiting does not stop a dispatch, matching wt clean's rule for by-path holds. A session whose own folder or child process is in the worktree, or that is working there now, still holds it."
    check:
      command: node --test tests/ops-tooling.test.mjs tests/ops-backlog.test.mjs tests/ops-tooling-agent-holds.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found on 2026-10-19 by the operator's dispatch of EN-MVEUZHA0NGL4 from BACKLOG:

```
EN-MVEUZHA0NGL4 is already in flight: Claude (pid 67484) BF-MVEL4ZMG9VV5-walk-the-operator-through-the, idle,
in <worktrees>/feat-en-mveuzha0ngl4-...
not dispatched: <worktrees>/feat-en-mveuzha0ngl4-... already has an agent (claude:67484).
```

Session 67484 was the planning session for BF-MVEL4ZMG9VV5, idle, working in its own `.claude/worktrees/...`
worktree. While it was diagnosing the first refused dispatch (BF-MVEWBSCR3A6B) it issued
`git -C <worktrees>/feat-en-mveuzha0ngl4-... status --short`. Its own worktree-isolation guard refused the call, so
nothing ran. The operator then removed that worktree and its branch by hand and dispatched again; the new worktree,
at the same path, was still attributed to the idle session.

**Where.** `claudeTouches` (ops/agent_holds.mjs) records every Bash tool_use's `cd` and `git -C` targets as a `cd`
touch, with no regard to whether the call ran (a refused call's tool_result is an error) or whether the command
only read. `collect` keeps the hold for as long as the session lives; it has no time window. The dispatch guard
(ops/backlog_view.mjs `guard`, through `inFlightTag`) treats any agent hold as `goto`, whatever the agent's status.
`wt clean`, by contrast, keeps a worktree held only by path while that agent's turn runs (agent_holds.mjs header).
So cleanup and dispatch disagree about the same hold.

Root-cause hypothesis (confirm before the fix): the guard counts by-path holds from idle sessions, and transcript
touches include refused calls. Either alone produced this block. Refuted if the refusal never reaches the transcript
as an error result, or if the guard already filters by status and the hold came from elsewhere.

Constraints: a session working in a worktree (its folder, a child process, or a by-path hold while its turn is
working or waiting) must still stop a second dispatch. Do not drop by-path holds wholesale; a Codex orchestrator's
sub-agents work by path. Keep the WORKTREES view's grouping as it is unless the fix needs it.

Workaround until fixed: end the idle session (`claude stop <id>`) or start a new transcript, then dispatch.

## Tests that prove it

- The refused git -C case and the idle by-path case, each red before the fix, green after.
- Failure mode kept: a working session's by-path hold, and an idle session's own folder, still answer goto.
- The existing agent_holds and guard cases stay green.

Agent decision (2026-10-19, yolo): mint this separately from BF-MVEWBSCR3A6B. Why: a different mechanism (transcript touches and the guard's status rule, not the process probe) in different functions, with its own tests. Alternatives: fold it into BF-MVEWBSCR3A6B (rejected: it would grow a two-point fix into an unrelated hold-semantics change); only document the workaround (rejected: any diagnosing session can block dispatches again without knowing it).

## Fix

Root cause confirmed, both halves: the refused call's tool_result reaches the transcript as an error
(`This session is isolated in the worktree … Refusing to run it`), and the guard counted any hold, whatever the
agent's status.

- **Refused calls are no touch** (`claudeTouches`, ops/agent_holds.mjs). A call whose error result is a known
  refusal (`PreToolUse:… hook error`, `<tool_use_error>`, the isolation guard, a user or permission denial,
  `This command requires approval`) never ran, so it touches nothing, and a row whose every call was refused records
  no cwd. Any other error, a Bash `Exit code <n>` or a result rewritten later, may have run and still counts. Checked
  against the error shapes in the 600 most recent local transcripts: every pattern matches only calls that never ran.
- **Dispatch reads holds as `wt clean` does.** `holdBinds` (ops/backlog_view.mjs) drops a by-path hold (edit,
  workdir, cd, cwd) from a done or idle agent in `inFlightTag`; `_binding_holds` (ops/agents.zsh) applies the same
  rule in `_wt_take` and `_wt_resume`. A `folder` or `child` hold, or any hold from a working, waiting or
  unknown-status agent, still stops a dispatch.
- **Claude sessions now get `child` holds**, as Codex agents had: their descendants are probed for cwd, and a folder a
  background command runs in is held while it runs. Without this, an idle session's background dev server or test
  in a worktree, held only as `cd`, would have stopped holding it (found by review). The Claude daemon's own tree is
  not probed as one agent; its sessions are probed individually.

## Tests

- tests/ops-tooling-agent-holds.test.mjs: refused git -C, refused Edit, user denial and `<tool_use_error>` are no
  touch; `Exit code 1` and a rewritten error still are; a row of refused calls records no cwd (red before). A Claude
  session's background command in a worktree is a `child` hold (red before).
- tests/ops-backlog.test.mjs, end to end through `collect` and `guard`: an idle session's refused git -C and its
  old cd both dispatch (red before: goto naming the session); a working session's refused git -C dispatches; a
  working session's cd, an idle session sitting in the worktree, and an idle session's background process there
  still answer goto.
- tests/ops-tooling.test.mjs: `_wt_take` accepts a worktree an idle or done agent held by cd, edit or cwd (red
  before), and refuses one held by a working, waiting or unknown-status agent, or by an idle agent's folder or child.

Agent decision (2026-10-19, yolo): list the refusal shapes that mean a call never ran, rather than treat every error except Bash's `Exit code` as never run. Why: an unknown error must count as a touch, so the rule fails closed; review found Bash results rewritten by a transcript pruner after they ran. Alternatives: drop every non-`Exit code` error (rejected: fails open on rewritten or unfamiliar results); keep refused calls as touches and rely on the idle rule (rejected: AC1 asks that a refused call be no touch, and a working session's refused call would still block).
Agent decision (2026-10-19, yolo): give Claude sessions `child` holds rather than keep idle by-path holds binding. Why: it keeps "a process it started there always holds" true for Claude, which the idle rule depends on, and matches Codex. Alternatives: keep a by-path hold binding while recent (rejected: an arbitrary window, still wrong for a long-running server); leave the guard rule unchanged and fix only refused calls (rejected: AC1 asks for wt clean's by-path rule).
Agent decision (2026-10-19, yolo): apply the rule in `_wt_resume` too, through one `_binding_holds` helper. Why: resume read holds with the same awk as `_wt_take`, and two readings of one hold would disagree again. Alternatives: change only `_wt_take` (rejected: resume would still be blocked by the idle session); leave both and change only the BACKLOG guard (rejected: the incident's second refusal came from `_wt_take`).

## Validation

- AC1: `node --test tests/ops-tooling.test.mjs tests/ops-backlog.test.mjs tests/ops-tooling-agent-holds.test.mjs`:
  127/127 passed (with tests/autonomy-flags, ops-codex, ops-worktrees, operator-docs and scan: 210/210).
- AC2: `orbit load run --priority side -- npm test` on 4b343e8: exit 0, 2,485/2,485 passed, 0 skipped, 529.5 s.
- The probe run read-only on the operator's machine: exit 0, every hold a real one (own folders, Codex children
  and workdirs), no refusal.
- Independent code review (pr-review-toolkit:code-reviewer): three findings (Claude background processes held only
  by path, a non-`Exit code` error counted as never run, the guard test not pinning the refusal), all fixed with
  regression tests above.

Lesson: none. The invariants are covered by the tests above.
