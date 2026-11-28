---
id: 08-the-record-precedes-the-effect
concept: The record precedes the effect
domain: logs, identity of effects and derived state
sources:
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 3. Write-Ahead Log" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 15. Idempotent Receiver" }
  - { title: "Designing Data-Intensive Applications", chapter: "Chapter 12. Stream Processing" }
  - { title: "Software Architecture: The Hard Parts", chapter: "Chapter 12. Transactional Sagas" }
tags: [write-ahead, event-log, idempotency, derived-state]
---

# The record precedes the effect

Concept: a system writes what it is about to do, with a stable identity, before it does it; its state is a fold over that record; and every effect can be applied again without doing twice.

## Why

Patterns of Distributed Systems' Write-Ahead Log is the base case: a server that appends each change to a log before
applying it can lose all of its memory and still recover by replaying the log, and the log's entries carry
identifiers so later operations (truncation, replication, de-duplication) can name them. Its Idempotent Receiver adds
the client side: a client that cannot know whether its request was processed must retry, so the receiver must
recognise the retry by the request's identity and not process it twice. Designing Data-Intensive Applications'
stream-processing chapter generalises both into event sourcing: the log of what happened is the truth, and current
state is a view derived from it that can be rebuilt. Software Architecture: The Hard Parts shows what happens
without the record: a saga whose steps are not durably recorded cannot be compensated when one of them fails midway.

## Trade-off

Recording first costs an append on every step, a schema for the events, and the discipline of never updating state
except through an event. It makes "what happened" cheap and "what is the state" a computation. Mutating state
directly is faster and simpler until a process dies between the state change and the note about it; then the note is
missing, the accounting is wrong, and every reader that trusted the state's completeness reasons from a gap. Deriving
actuals from the log rather than from a running total pays the same cost for the same protection.

## Pattern

Append the event, with an identity, before the effect; make the effect idempotent on that identity; compute the state
by folding the log; and when a process ends, the last thing it does is append its ending so that an absent ending is
itself a fact a later reader can act on. Costs, acceptances and settlements are derived from the events that record
them, never from a counter that a crash could leave behind.

## Worked example

Orbit's program state is a fold over `log.jsonl`: `evaluateProgram` in `chain/program-model.mjs` reads the events and
decides the next action without any other mutable state, and every held, admitted, accepted or stopped event carries
an id or a run-and-unit identity so a replay or a second boundary cannot apply it twice. A unit's actuals in the
backlog are derived from the run log's `unit-end` and the program's `unit-accepted` by `actualsOf` in
`ops/backlog_cli.mjs`. A supervisor's ending is its own event, `supervisor-stop`, and reconciliation treats a run with
no ending as unreconciled rather than finished.

## Anti-example

Member-run supervisors ended without writing their stop record: the process exited at the last handover, and the log
held no `supervisor-stop`. Four consequences followed from the one missing record: each run settled its full
supervisor allowance (about five dollars against forty cents observed), the program logged a launch-failed retry for
a run that had ended cleanly, the lane idled up to the hang limit after the handover, and the views showed a live
supervisor that was gone. The fix did not add a monitor; it made the ending an event the supervisor writes at the
terminal handover, recovered a missing one in reconciliation from the session's own usage record, and never
substituted zero for an unknown cost.

flaw: {"id":"missing-stop-record","kind":"wrong consequence","match":{"words":["supervisor-stop","allowance"]}}

Record: BF-MUZFXCV0UCXG.

## Question

If this process dies right after its effect and before its note about it, what in the log says the effect happened,
and what does the next reader do about the gap?

## Check

A test that kills the process between the record and the effect and replays: the effect happens once. A test that
removes a state file and rebuilds it from the log: the same state. A running counter that is not derivable from events
is presence of accounting, not a record.

Sources: Patterns of Distributed Systems, Chapter 3 (Write-Ahead Log) and Chapter 15 (Idempotent Receiver); Designing Data-Intensive Applications, Chapter 12 (Stream Processing); Software Architecture: The Hard Parts, Chapter 12 (Transactional Sagas)
