---
id: NF-MUW7E3BY1O7Q
title: "Add typed program messages to the run log: question, answer, freeze and decision"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [AR-MUW7E24G3OEG]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      The run-log contract (`EVENTS` in chain/run.mjs, docs/BATCH.md section 8) gains four events. `question`:
      `id` (a uuid the program sets), `to` (`supervisor` or `agent`), `unit` (int or null), `text`,
      `timeout_minutes` (int), `context_id` (the program id). `answer`: `question_id`, `via` (`run-dir` or
      `resume`), `outcome` (`answered`, `no-transcript`, `hook-failed`, `budget-exhausted`, `late` or
      `unavailable`), `text` (the answer, or the failure's detail), `unit` (int or null: the question's), and with
      `via: resume` also `agent_session_id`, `fork_session_id` (string or null) and `cost_usd` (number or null: the
      fork's own incremental cost, as the adapter returns it). The run contract
      gains `uuid` and `enum` field types for these. `freeze`: `id` (a uuid), `reason`, `context_id`; logging it also creates the run's
      STOP file, so a freeze is a stop at the next unit boundary and nothing else, and `boundary` and `decide`
      treat a `freeze` line in the log as STOP even if the file was not written. `decision`: `text`, `question_id`
      (string or null), `freeze_id` (string or null: a decision naming a freeze releases it), `context_id`.
      `run.mjs log` refuses, under one per-run `withLock` (plugin/lib/state.mjs) around the
      check and the append, a `question`, `freeze` or `decision` whose session is not the program's current one
      (the program's `session_id` in program.json; CHAIN_PROGRAM_SESSION_ID or `--session` names it), an
      `answer` to a question that is not in the run or already has an answer whose `outcome` is not `late`, an
      `answer` after the deadline unless its `outcome` is `late` (and a `late` one before it), an `answer` with
      `via: run-dir` from a session other than the run's registered supervisor (`supervisor-start.session_id`) or
      to a question whose `to` is not `supervisor`, and an `answer` with `via: resume` to a question whose `to` is
      not `agent`, whose `unit` differs from the answer's, or whose unit's `unit-end` was not logged by
      `agent_session_id`, so an answer can never create a question, a question is answered at most once, only the
      addressed party answers, and a `late` answer is kept as evidence without closing the timed-out question.
      tests/run.test.mjs covers each shape and each refusal.
    check: { command: node --test tests/run.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      `run.mjs next` returns `answer` (with the question) before `wait` when an open, unexpired question addressed
      to the supervisor exists, and the supervisor brief's loop (chain/briefs/SUPERVISOR.md section 2) adds the
      action, additively: read the run's evidence, log `answer` through `run.mjs log`, go round again. At most one
      question per run may be open. `run.mjs handover` appends a "Decisions from the program" paragraph to the
      next handover listing every `decision` logged since the previous handover, and `orbit chain start --program
      --first-unit N` writes the same paragraph into the new run's first handover from the lane's previous run
      (its decisions since its last handover and any open freeze's reason), so a ruling reaches the next agent in
      the same run or a replacement one without the supervisor doing unit work. `program next` reports
      `question-timeout` with the question when one has expired with no answer and no `decision` naming it, for
      the brief to resolve with such a `decision`. tests/run.test.mjs covers next's ordering and both handover
      paragraphs; tests/batch-briefs.test.mjs pins the supervisor brief's line.
    check: { command: "node --test tests/run.test.mjs tests/batch-briefs.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: >-
      `orbit chain program ask <run> <unit> "<question>" [--budget-usd B]` puts a question to the agent session
      that ended unit `unit`: it refuses while that session's pid is alive (`pidAlive` in chain/run.mjs) or while
      the run has an open question, logs `question` with `to: agent`, calls the transport module
      chain/transports/run-dir.mjs through its interface `resume({ engine, session, forkId, prompt, budgetUsd,
      timeoutMs }) → { outcome, text, forkSessionId, costUsd }` (injectable for tests; for Claude, `claude -p
      --resume <session> --fork-session --session-id <fork id> --output-format json --max-budget-usd B` with the
      engine's tool-restriction option, verified against the installed CLI, so the fork edits nothing; `B` the
      agent's spend plus `limits.ask_usd_per_question`; one attempt, bounded by the question's timeout), stops the
      fork's SessionStart guard by the fork's id on every path, and logs `answer` with `via: resume`, the
      `outcome` (`answered`, `no-transcript`, `hook-failed`, `budget-exhausted`, `late`, or `unavailable` for an
      engine without the `resume` capability), `agent_session_id`, `fork_session_id` and `cost_usd` as the
      difference between the result's `total_cost_usd` and the transcript's cost before the call (null when no
      result came back). tests/program.test.mjs covers the two refusals and a stubbed resume for each outcome. An
      optional nudge over cross-session messaging sits behind `chain.transport.nudge` (default off) and sends
      nothing but "check the run dir"; nothing in the protocol depends on it.
    check: { command: node --test tests/program.test.mjs, expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: >-
      docs/BATCH.md section 8.2 lists the four events and the writer rules (only the program writes question,
      freeze and decision; supervisors and the ask command write answer; every question has a timeout; an answer
      never creates a question), docs/PROGRAM.md has "The message protocol" with the same rules, the transport
      module's interface and the A2A names it borrows (context id, the input-required state the open question
      corresponds to), and docs/CONFIG.md lists `chain.transport.nudge`.
    check: { command: "grep -q 'question' docs/BATCH.md && grep -q 'message protocol' docs/PROGRAM.md && grep -q 'transport' docs/CONFIG.md", expected_exit: 0 }
  - id: AC5
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

How the program talks to its team, agreed in the brainstorm note: a typed protocol, not a chat, whatever the
transport. Three sources by cost: live artefacts no one is asked for (the agent log, the branch, the pull-request
description written as the unit goes), the ended agent's own session resumed with a fork (RS-MUW7DP91NJDN), and a
live question to a supervisor through the run dir. Only the program initiates; supervisors and agents answer;
every message is a run-log event with a timeout. That is the deterministic routing and the loop guard the operator
asked for, and it is vendor-pluggable because the events are files: a Codex engine or reviewer answers through
the same `run.mjs log`.

The transport research (RS-MUW7E0VR154Q) decides the order; the expected outcome, which this task's criteria
assume, is the run dir first, session resume for ended agents, cross-session messaging at most as a nudge (it is
read only between tool calls, so a supervisor inside `next --wait` sees it after the wait returns), and agent
teams and A2A not in version one. If the research says otherwise, the transport module's interface is where it
changes; the events do not.

Naming borrows from A2A's data model (a2a-protocol.org): `context_id` groups every message of one program as A2A's
context id groups tasks, a question's `id` is its task id, and an open question is the lane's `INPUT_REQUIRED`
state, so a network binding later would be a mapping rather than a redesign. A2A has no timeout; Orbit's
`timeout_minutes` is its own rule.

Freeze is the note's "huddle" made mechanical: STOP at the boundary with a reason the next handover must address,
answers gathered by `ask`, the ruling written as a `decision` the next agent reads. No mid-unit pause: a unit is
one branch and one pull request, and `kill` stays the supervisor's crash path.


## Implementation decisions

Agent decision (2026-10-07, yolo): Reuse the run's `ack_timeout_minutes` for `program ask`, and treat
`--budget-usd` as a lower per-question allowance capped by `limits.ask_usd_per_question`. Why: both limits
already have validated, recorded owners. Alternatives: introduce another timeout setting or let the CLI widen
the program's grant.

Agent decision (2026-10-07, yolo): Use `handover-written` as an append-order delivery cursor and retain inherited
first-handover directives in `run.json`. Why: decisions with identical timestamps and recovery replacements
must not lose rulings. Alternatives: timestamp or file-mtime cursors, which can skip same-time events.

Agent decision (2026-10-07, yolo): Restrict the Claude fork to its transcript with `--tools ""`, no MCP tools and
no skills; retain the nudge as a disabled-by-default injected sender. Why: the installed CLI verifies these
flags and the transport research puts messaging after version one. Alternatives: read-tool allowlists or a
vendor-specific messaging dependency.

The `--program` start integration in this task registers membership and carries the prior lane's handover.
The headless supervisor launch and admission transaction remain with NF-MUW7E2Q7RX8Y, which already owns them.
