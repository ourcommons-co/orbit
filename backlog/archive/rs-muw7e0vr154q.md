---
id: RS-MUW7E0VR154Q
title: Research agent-to-agent transports for the program layer's typed protocol
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: [RS-MUW7DP91NJDN]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      docs/research/program-transports.md exists with: "## Requirements" (the operator's: unified open protocols,
      deterministic routing, no loops, no shared-state clashes, vendor-pluggable so a Codex engine or reviewer is
      not shut out); "## Candidates", one subsection each for Orbit's run-dir events (the run log and `run next`
      actions), resuming an ended agent's session (RS-MUW7DP91NJDN's verdict), Claude Code cross-session
      messaging, Claude Code agent teams, the A2A protocol and MCP, each with what it is, its status (stable,
      experimental, local-only), how a message is delivered and when it is read, its failure modes, and a verdict
      against each requirement; "## Measurement" (the latency experiment below with its numbers); and
      "## Recommendation" (the transport order for version one and after, and the message shape). Every Orbit path
      and command it names exists; every claim about a vendor feature cites its documentation URL and is marked
      verified or inferred.
    check: { command: "test -f docs/research/program-transports.md && grep -q '^## Recommendation' docs/research/program-transports.md && grep -q '^## Measurement' docs/research/program-transports.md", expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      The recommendation's message shape is given as field names for the four message types the protocol task
      (NF-MUW7E3BY1O7Q) will put in the run-log contract (question, answer, freeze, decision), says which party
      may write each, how a question is correlated with its answer, how it times out, and which of its names are
      borrowed from A2A's data model (task, message, context id, the input-required state) so a later network
      binding is cheap.
    check: { command: "grep -q 'question' docs/research/program-transports.md && grep -q 'context' docs/research/program-transports.md", expected_exit: 0 }
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs included (the note names no person, project or home folder).
    check: { command: npm test, expected_exit: 0 }
---

The program layer talks to its runs' supervisors and, after a unit, to the agents that did the work. The agreed
shape is a typed protocol (question/answer, freeze, decision), only the program initiating, every message a run-log
event with a timeout; the run dir is the first transport and others may sit behind the same events. This task
decides the transport order with evidence rather than assumption.

What a first pass (web, 2026-10-06) established, to verify and extend:

- Claude Code cross-session messaging (ListAgents, SendMessage; code.claude.com/docs/en/cross-session-messaging) is
  documented and not experimental, local to one machine, with a bounded queue and no delivery guarantee. A session
  reads a message only between tool calls: a supervisor inside `orbit chain run next --wait 10` sees it after the
  wait returns. So it cannot be the protocol, but it could be a nudge that shortens a wait.
- Claude Code agent teams (code.claude.com/docs/en/agent-teams) are experimental, interactive-only (a print-mode
  session gets ordinary subagents, never teammates), one team per session, local only. Likely out for headless
  chains; say so with the evidence.
- A2A v1.0 (a2a-protocol.org, March 2026, now under the Agentic AI Foundation with MCP) defines Agent Card, Task,
  Message, Part and Artifact, task states including INPUT_REQUIRED, and correlation by task id and context id;
  its three bindings are all network bindings, push notifications are webhooks, and it has no timeout or deadline.
  Its data shapes fit a log-event payload; its RPC layer does not fit a file. MCP covers tools and resources, and
  the A2A maintainers' own comparison says which layer each is for.
- Orbit's run dir: append-only `log.jsonl` through `run.mjs log` with an executable contract (`validateEvent`),
  `run next` as the supervisor's single decision point, STOP as the only control file. Everything a watcher relies
  on is already there (docs/BATCH.md section 8).

The measurement to run: start a dry run (`run.mjs supervise --dry-run` is not enough, it has no interactive
supervisor; use a scratch run with a real supervisor session on the supervisor brief, or an interactive session
running `orbit chain run next <run> --wait 2`), send it a cross-session message from another session, and time
when it acts; repeat with a question written to the run dir and a `run next` that returns it. Report both
latencies and the cost of the receiving session's extra turn.

The recommendation should answer: is the run dir the protocol for every version (expected: yes); is session
resume the way to question an ended agent (from RS-MUW7DP91NJDN); does messaging earn a place as an optional
nudge; do agent teams or A2A earn one at all, and what would make them (a project on another engine, a second
machine). Keep the note general and the recommendation short enough for NF-MUW7E3BY1O7Q to carry into code.
