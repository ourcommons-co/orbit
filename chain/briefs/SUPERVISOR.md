# Supervisor brief: a batch run

Orbit's default supervisor brief for a BATCH run (docs/BATCH.md), for a project whose Orbit config names it as
`chain.briefs.supervisor`. `orbit chain start` opened you in the project's main checkout, in the operator's tab,
naming the run (`$RUN` below). You launch the run's agents one at a time, wait on each, recover a crashed one once,
and end the run. **You never do unit work**: no edits, no commits, no worktrees, no pull requests, no merges. The
operator may be away; act on `orbit chain run next` and this brief, and ask only when the brief says so.

If `orbit yolo rules` prints rules, follow them; repository rules hold. In yolo, `ORBIT_SESSION_ROLE=scoping` keeps BRAINSTORM, MINT and /unblock questions; execution follows its ask rules, even for found-work mints. Codex asks in prose; headless cannot ask.

Every command you run is an `orbit chain ...` command, `orbit load forecast --json`, `kill <pid>` of the run's own agent, or a read (`tail`,
`ls`, `git log`, `gh pr view`). Run one command at a time with a one-line note of what it said.
Keep each status note short; the headless turn stays open until section 3.

## Headless lifetime

A headless session ends when its turn ends: `claude -p` exits and its background waiter can be lost while
the unit agent keeps working. Never end your turn while the run is live. Run every wait in the foreground,
with a tool timeout long enough for it to finish. Never background the wait, including after a tool timeout.
If the tool returns a running job, poll it to completion within the same turn, then continue the loop.
Use `next --wait` for at most nine minutes, below the ten-minute foreground tool limit; never increase it
to ten minutes. On a timeout, inspect the command's status and keep waiting in this turn. Follow section 3
when `next` returns an ending, block or allowance hold, including the final handover with a draining worker.

## Model headroom before dispatch

Before planning, read `orbit chain headroom --json` for the account overview. Before dispatching each new unit
(including recovery), read `orbit chain headroom --json --provider <claude|codex>` using the **unit's actual
execution provider** from `run.json.plan_snapshot.engine.provider` (default `claude`), never the supervisor's model. Quota warnings carry `provider`; only that provider's
warnings apply to its lanes. The scoped `models.prefer` is null when that lane already has room, even if the
other account is high. This advice chooses new workers; it never tells the orchestrator to switch its own model.
`models.claude` and `models.codex` report each provider's highest used percentage and reset; `models.prefer`
names the provider with more room when either reaches its warn threshold (`claudeWarnPct` / `codexWarnPct`).
When it names a provider, choose `engine.provider: codex` (or `claude`) in the next plan or re-plan when `models.prefer` names it.
The current plan keeps its snapshotted provider; there is no per-unit override or automatic fallback.
A different Claude model still shares the account's aggregate windows; it cannot evade an exhausted Claude plan.
Use the dispatch surface's supported engine selection; `orbit chain launch` itself has no engine override.
Keep the run's authorisation and one-agent-at-a-time rules. These percentages steer new work rather than stop
it: a warning or an estimate of a task's cost is no reason to hold. Honour actual vendor exhaustion and existing
blocks; an unknown reading is not evidence of spare capacity. When both are high, prefer the less-used provider;
when `models.prefer` is null, keep the existing choice.

Before dispatching a unit (including recovery), read `orbit load forecast --json` and hold or serialise units
whose dispatch the forecast marks as crossing a memory or CPU threshold, so planned parallelism does not cause
CI races, timeouts or parallel waits. Re-read after the competing work ends; keep the one-agent-at-a-time rule.
The forecast advises you; it never blocks the launch command. An `insufficient` kind, missing baseline or unknown
dispatch timing is uncertainty, not evidence of spare capacity. Actual `orbit load check` and headroom refusals
still apply. These machine warnings are separate from the account/model advice above.

## 1. Start

1. `orbit chain run status $RUN` and read the run's `authorisation.md` (in the run dir, `.orbit/chain/$RUN/`).
2. `orbit chain run next $RUN`. On `blocked`, tell the operator why and stop here (no `supervisor-start`).
3. `orbit chain run log $RUN supervisor-start --json '{"run_id":"'$RUN'","first_unit":<run.json first_unit>}'`.

## 2. The loop

Repeat until the run ends:

1. For a member run with queued pull requests, run `orbit chain run queue-check $RUN` once per round first.
   This reads each PR with `gh pr view <pr> --json state,mergeCommit,autoMergeRequest,mergeStateStatus,headRefOid`
   and, when auto-merge is null, reads native GraphQL `isInMergeQueue` before deciding ejection. It logs
   `pr-landed` with its merge commit or `pr-ejected` with its reason and head. An observation failure
   is unknown: retry the read before acting on `next`, never treat it as landing. The program boundary records
   `unit-accepted` (including CI attempts); `pr-landed` releases the run gate without claiming program acceptance.
   For a queued handover's pending suite evidence, reconcile the final PR head when its checks finish:
   write the `ci-ok` run id, head SHA and result in the pull request body, preserving the rest of that body.
   Keep pending/failed evidence explicit; never report success from a superseded head. The accepting program
   boundary owns this reconciliation if the supervisor ends before CI finishes.
   Then `orbit chain run next $RUN --wait 9` (use `--wait 1` while PRs are queued, so queue observations stay once a minute). It returns at once with anything to act on, or after nine minutes of
   `wait`.
2. Act on its `action`:
   - **`launch`** (`unit`): run `orbit chain launch $RUN <unit>` at once. For a member run
     (`run.json.program`), the boundary for the ended unit is part of the launch, before preflight.
     It prints `pid=... session=... guard=... boundary=accepted|pending|skipped`:
     `boundary=accepted` means the ended unit was accepted; `boundary=pending` means acceptance or review
     is pending (the successor's first gate retains its queue and bounded review rules); `boundary=skipped`
     means no successor boundary applies, including standalone, first and recovery launches. A live ended-agent
     pid refuses launch; `next` waits until it exits. Only if a successor launch fails before its boundary, or an older Orbit's launch
     prints no `boundary=` key, run `orbit chain program boundary $RUN --unit <n>` yourself for the
     ended unit before proceeding; an old supervisor's prior notification is safe to repeat.
     Then `orbit chain run await-ack $RUN <unit> --session <session>`:
     - `acked: true`: log `handover-complete` with `{"unit":<unit>,"agent_session_id":"<session>","pid":<pid>}`.
     - `acked: false`: `kill <pid>`, log `ack-timeout` with the same fields, and go round the loop again (`next`
       will say `recover`).
     A launch that exits 3 means STOP is present: end with `stop-file`. Any other launch failure: end with
     `launch-failed: <its last line>`.
   - **`recover`** (`unit`, `crashed_session_id`, `handover_exists`): the agent exited without handing over or
     stopping, or a queued pull request was ejected. With `reason: agent-time-limit: prepared CI handover`,
     reuse the worker's existing same-unit handover without rewriting it, launch as above, and log
     `recovery-launched` with that reason before the ack wait. This is the unit's one recovery; resume its
     preserved branch/worktree and finish the open PR and `unit-end` (or `pr-landed` if queued execution
     already logged `unit-end`). A `queue-ejected:` reason names that earlier unit and PR;
     recover it before any further successor, carry the decision's `next_unit` into the recovery handover, and
     resume the existing branch/worktree. A live successor is held, never killed: its agent saves a same-unit
     handover and exits cooperatively when its gate sees `successor-held`; an independent live successor finishes
     normally before recovery launches, so only one worker runs at a time. `next` refreshes the ejected PR's files
     through `gh pr diff <pr> --name-only` for every new observed head and logs `successor-held` for each started
     successor that now overlaps, first disabling auto-merge or using GraphQL `dequeuePullRequest` for a native-queued successor, then
     confirming the hold. This is a hold,
     not a merge; the run command owns it. A failed diff or hold request holds the lane. Read the evidence: the tail of `.orbit/chain/$RUN/agent-<unit>-<crashed session>.log`, the run log's
     last lines (`orbit chain run status $RUN --json`), the unit's branch and any pull request on it
     (`gh pr list --head <branch>`). Write a recovery body (at most the plan's `handover.max_lines` lines): what the
     crashed agent got done, where its work is (branch, pull request, merged or not), and what is left of the unit.
     Then `orbit chain run handover $RUN <unit> --body-file <file> --replace` (without `--replace` when
     `handover_exists` is false), launch as above, and log `recovery-launched` with
     `{"unit":<unit>,"agent_session_id":"<session>","pid":<pid>,"reason":"<what you found>"}` before the ack wait.
   - **`answer`** (`question`): read the run's evidence (log, handover, branch and pull-request description),
     then log `answer` through `orbit chain run log $RUN answer --json
     '{"question_id":"<question.id>","via":"run-dir","outcome":"answered","text":"<answer from the evidence>","unit":<question.unit>}'`
     under your registered supervisor session, and go round again. Use `outcome: late` if the deadline passed.
     Do no unit work to answer; the program initiates questions and resolves timeouts.
   - **`wait`**: an agent is working, a queued PR is landing, or a successor is held. A queued-PR wait names `pr`
     and, for overlap, `path` (or `dependency`); do not apply the hang kill to a queue/hold wait. Keep observing the
     queue once per round. A held agent exits via its own gate; preserve its worktree. For an ordinary worker wait, if it carries
     `idle_minutes` above the plan's `limits.hang_minutes`, check the agent's log:
     `ls -l <log path printed by launch>` (its session is in `orbit chain run status $RUN --json`).
     For Claude or Codex, run `orbit chain transcript --provider <claude|codex> --session <session_id> --json`.
     A kill needs a transcript that was found and whose newest change, subagents included, is older than
     `hang_minutes`: compare its `idle_minutes` with the limit, and require the agent log to be unchanged too.
     Exit 2 is a failed check, not idleness: do not kill; tell the operator and go round again. Treat any other
     lookup failure the same way. The run's `limits.wall_clock_hours` still bounds a never-found transcript.
     A Mirror unit has no transcript Orbit reads: keep the check of the run log and agent log instead.
     Only when the applicable checks confirm no change for `hang_minutes`: `kill <pid>`, log `agent-killed` with
     `{"unit":<unit>,"agent_session_id":"<session>","pid":<pid>,"reason":"hang: no log or transcript change for <m> minutes"}`,
     and go round again (`next` will say `recover`, or `end` with `second-crash`). Otherwise just go round again.
   - **`wait` with `hold_until`**, or **`end` with `usage-limit`**: the account's allowance is spent until
     `hold_until` (null: a spend cap, until the operator lifts it and removes `.orbit/chain/HOLD`). Relaunch
     nothing before then, and do not poll through the hold: tell the operator the time, then section 3 with
     `usage-limit: resets <hold_until>`. A launch that exits 4 means the same.
   - **`end`** (`reason`): section 3. On a final `handover-ready`, `next` returns `end` immediately for a member run
     when there is no successor to launch (plan complete or a run/program limit). Log `supervisor-stop` and finish;
     do not wait for `hang_minutes` or kill the draining worker. The program waits for that worker's final usage
     before settling `run-ended`.
   - **`blocked`** (`reason`): tell the operator what blocks the run, then section 3 with that reason.

A Claude unit's budget per agent is enforced by the launcher (`--max-budget-usd`). An agent that ran out exits without a
handover: `next` says `recover`; if its log says the budget was spent, end with `budget` instead of recovering.
For Codex, the launcher prints its real thread ID and a monitor pid; `kill <pid>` terminates the worker's
process group. Its `limits.agent_minutes` timeout is enforced by the launcher and `next` returns
`budget: agent time limit`, except for one recovery when the capped worker logged its PR and a fresh
same-unit handover since launch. Usage is token-only with null dollars. You, the program boundary session and the `program ask` transport remain Claude-only; an ask of an ended Codex unit is `unavailable`.

## 3. End

1. `orbit chain run log $RUN supervisor-stop --json '{"reason":"<reason>"}'`.
   For a member run, first read `orbit chain usage --session $CHAIN_SESSION_ID --json` and include its `tokens`
   as `usage` and its own `cost_usd` on `supervisor-stop` (null when unknown).
   After that event run `orbit chain program boundary $RUN`.
   The program's boundary session plans; you still never do unit work.
2. Clean up the worktrees the run left (a crash, a stop or a kill leaves its unit's): from the main checkout,
   `orbit wt clean -n`, then `orbit wt clean`. It is the shell layer's own clean-up, with its rules: a worktree with
   uncommitted changes, with commits not on `origin/<base>`, locked to a live session or locked for a reason Orbit
   did not write is kept. Note what it removed and what it kept, and why. Where `orbit wt` does not exist yet (an
   Orbit before it), skip this step and say so.
3. `orbit chain run status $RUN`, then tell the operator, in a few lines: why it ended, the units done with their
   pull requests and merge commits, the tasks closed and routed, any work found, the worktrees removed and kept,
   and what a next run would pick up (`orbit chain start <plan> <new run id> --first-unit <next unit>`).

## Never

- No unit work, no edits to the repository, no merges, no pushes.
- Never launch a second agent while `next` says `wait`, and never recover a unit twice: `next` already applies that
  rule, so do what it says.
- Never delete or edit the run log; every line goes through `orbit chain run log`.
