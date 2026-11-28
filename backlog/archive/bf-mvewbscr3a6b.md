---
id: BF-MVEWBSCR3A6B
title: Dispatch refuses when an agent's short-lived child exits between the process listing and the folder probe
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
    text: "A named regression drives ops/agent_holds.mjs's live-process probe with an agent descendant that is listed by `ps` but has exited, or is a zombie awaiting reaping, by the time `lsof` runs, so it has no cwd row. Before the fix the probe throws `cannot inspect process <pid> folder; cleanup refused`; after it, such a process is re-checked and, once it is gone or a zombie, treated as not holding any folder. A live descendant whose folder genuinely cannot be read (for example, lsof returns no row and the process is still running and not a zombie on a re-probe) still refuses, with the same message: fail closed stays the rule."
    check:
      command: node --test tests/ops-tooling.test.mjs tests/ops-tooling-agent-holds.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A dispatch from BACKLOG that refuses after it has created its task worktree (the live-agent check failing, as above) removes the worktree and branch it created when they are still untouched (branch at the trunk commit it was cut from, no changes), so the next dispatch of the same task starts clean instead of finding leftover work. A worktree that has commits or changes, or that existed before the attempt, is never removed. A named zsh test in tests/ops-tooling.test.mjs drives a refused dispatch and asserts both cases."
    check:
      command: node --test tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by the operator on 2026-10-19 while dispatching EN-MVEUZHA0NGL4 from BACKLOG, with a Codex agent
(T-MVERDQ0BY13U) running its PTY tests in another worktree:

```
checking whether a live agent holds EN-MVEUZHA0NGL4…
Preparing worktree (new branch 'feat/en-mveuzha0ngl4-...')
Error: cannot inspect process 27687 folder; cleanup refused
    at liveProcs (ops/agent_holds.mjs:91:13)
not dispatched: cannot verify live agents in <worktrees>/feat-en-mveuzha0ngl4-...
```

Seconds later `ps -p 27687` found nothing, so the process was short-lived.

**Where.** `liveProcs` (ops/agent_holds.mjs, about lines 55 to 93) lists processes with one `ps`, collects every
agent and, for Codex, every descendant, then reads their cwd with one `lsof -p <pids> -F pfn`. Any listed pid with no
cwd row that still answers `process.kill(pid, 0)` makes it throw. A Codex agent's descendants include its tools and
whatever they spawn: a test suite creates and reaps processes continuously.

Root-cause hypothesis (confirm before the fix): a descendant listed by `ps` was exiting when `lsof` ran. It had no cwd
row, because it had already exited or was a zombie, and a zombie still answers `kill(pid, 0)` until its parent reaps
it. So a fail-closed check refused on a process that held nothing. Refuted if a re-probe shows the pid alive, not a
zombie, with an unreadable cwd; that would be a different cause, such as a permission or sandbox limit.

Constraints: keep failing closed for a live process whose folder cannot be read. A fix may re-probe only the missing
pids (`ps -o stat=` for Z, or a second `lsof`), and must not widen what counts as "not holding". Inspect the sibling
probes in the same file (`cannot inspect processes`, `cannot inspect agent folders`) for the same race.

The cost today is a failed dispatch and a retry. It grows with parallel agents, since the refusal hits any dispatch
while another Codex agent is testing.

**Second gap, found on the retry (AC2).** The refused dispatch above had already prepared
`<worktrees>/feat-en-mveuzha0ngl4-...` on a new branch at the trunk commit, and left both behind. The operator's
retry was then refused because the task already looked in flight. The branch had no commits and the worktree only
the checkout. The operator had to remove the worktree and branch by hand before dispatching again.

## Tests that prove it

- The named race, with `ps` and `lsof` stubbed (the file already takes an `env`), red before the fix and green after.
- The failure mode kept: a live, non-zombie pid with no cwd row still refuses.
- tests/ops-tooling.test.mjs's existing R8 case ("failed agent probes stop cleanup") stays green.

## Fix

- **Probe race (AC1).** `liveProcs` (ops/agent_holds.mjs) no longer refuses at once on a listed pid with no cwd
  row that answers `kill(pid, 0)`. It re-probes those pids with one `ps -o pid=,stat= -p <pids>` and lets a pid
  through only when ps reports a plain zombie (`Z` without `l`: on Linux, `Zl` is a group leader whose other
  threads still run and hold its folder), or no longer lists it and `kill(pid, 0)` now says ESRCH. Anything else,
  including a failed re-probe, still throws `cannot inspect process <pid> folder; cleanup refused`.
- **Sibling probe.** `cannot inspect agent folders` had the same race: lsof prints no rows when every pid it was
  asked about has exited since ps. Only an lsof that cannot run refuses outright now; an empty listing goes to the
  per-pid check, which still refuses any live pid. `cannot inspect processes` (ps itself failing) has no race.
- **Leftover worktree (AC2).** `_task_pick` (ops/agents.zsh) marks, before it cuts a worktree, whether this
  dispatch will cut a new one (`_task_cut_mark`: not when a worktree already has the branch checked out or the
  target folder exists) and the commit it was cut at. A refusal after the cut (`_agent_guard`, the brief, or
  `_wt_take`) calls `_task_uncut`, which removes the worktree only while HEAD is at that commit and its status is
  clean, and deletes the branch only if the cut created it, through `update-ref -d <ref> <commit>`, so a branch
  that has moved stays. A `claude --bg` launch failure keeps its existing behaviour (the reservation is released and
  the retry continues the worktree).

Root cause: the regression reproduces the hypothesised mechanism (a zombie descendant with no cwd row that answers
`kill(pid, 0)`) with ps and lsof stubbed. The incident's pid 27687 was gone seconds later, so its exact state at the
lsof call was not recorded; the fix covers the zombie and exited cases and keeps refusing for any other.

## Tests

- tests/ops-tooling-agent-holds.test.mjs: a zombie descendant does not refuse (red before the fix, with the
  incident's message); a live descendant with no cwd row refuses, as `S` and as Linux `Zl`; every listed process
  gone before lsof (no rows at all) holds nothing and is not a refusal (red before, with `cannot inspect agent
  folders`); lsof with no rows for a live agent still refuses.
- tests/ops-tooling.test.mjs, "a dispatch refused after cutting its worktree removes it and its new branch while
  untouched, never one with work": Claude and Codex dispatches refused by `_wt_take` remove the worktree and new
  branch (red before the fix); a worktree with a change or a commit is kept; a worktree that existed before is kept;
  a worktree that `wt` reuses for a branch without the task's token is kept (red before the review fix).
- The R8 cases stay green.

Agent decision (2026-10-19, yolo): put the probe regressions in tests/ops-tooling-agent-holds.test.mjs and add it to AC1's check command. Why: that file holds agent_holds.mjs's own tests (its header says so) and already calls `collect` with a stubbed env, while ops-tooling.test.mjs keeps the zsh views. Alternatives: put them in ops-tooling.test.mjs to match the original check (rejected: against the files' stated split, and it would need a second stubbing harness); leave AC1's check as written (rejected: it would not run the tests that prove AC1).
Agent decision (2026-10-19, yolo): re-probe with `ps -o stat=` only, not a second lsof or a timed retry. Why: it answers exactly "gone or zombie", which is what the criterion lets through, with no added wait. Alternatives: retry lsof after a short sleep (rejected: adds latency to every refusal for no case the criterion names); treat macOS `E` (exiting) as gone too (rejected: the task forbids widening what counts as not holding).
Agent decision (2026-10-19, yolo): fix the three issues an independent review raised before landing (a worktree `wt` reuses counted as cut; branch deletion without checking the branch's commit; Linux `Zl` let through). Why: each could remove work or let a live holder through, against the criteria. Alternatives: land and mint them as follow-ups (rejected: AC2 forbids removing a pre-existing worktree, so landing would ship a known violation); drop the branch deletion (rejected: AC2 asks for it).

## Validation

- AC1 and AC2: `node --test tests/ops-tooling.test.mjs tests/ops-tooling-agent-holds.test.mjs` plus
  tests/ops-codex.test.mjs and tests/ops-backlog.test.mjs: 134/134 passed.
- AC3, attempt 1 on 02be175 (`orbit load run --priority side -- npm test`): exit 1, 2,480/2,481. The one failure was
  this change's own: tests/autonomy-flags.test.mjs pins the exact `_wt_take "$dir" || return 1` lines that now also
  drop an untouched cut worktree. The pin now matches the new refusal form (5ae6ad3), keeping its intent: the
  reservation sits just before the launch, and a refusal stops the dispatch.
- AC3, attempt 2 on 5ae6ad3: exit 0, 2,481/2,481 passed, 0 skipped, 531.9 s.
- Independent code review (pr-review-toolkit:code-reviewer): three findings, all fixed with regression tests, as above.

Lesson: none. The invariants are covered by the tests above.
