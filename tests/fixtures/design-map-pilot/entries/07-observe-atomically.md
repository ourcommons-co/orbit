---
id: 07-observe-atomically
concept: Observe atomically
domain: reading state that others change
sources:
  - { title: "Java Concurrency in Practice", chapter: "Chapter 2. Thread Safety" }
  - { title: "Designing Data-Intensive Applications", chapter: "Chapter 8. Transactions" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 13. Singular Update Queue" }
tags: [check-then-act, snapshot, atomicity, races]
---

# Observe atomically

Concept: a decision is made from one observation taken at one moment, under the same protection as the action it leads to; two readings taken a little apart are not one fact.

## Why

Java Concurrency in Practice names the race this entry prevents: check-then-act, where a potentially stale
observation is used to make a decision, and the observation can stop being true between the check and the act. Its
example is lazy initialisation, but the shape is general, and the chapter's rule is that compound actions on shared
state must be atomic. Designing Data-Intensive Applications' chapter on transactions shows the database forms of the
same race, lost updates and write skew, where each transaction reads something that another is about to change and
both commit a decision that was valid only in isolation. Patterns of Distributed Systems' Singular Update Queue is one
clean escape: route every change to state through one thread, so that observation and update cannot interleave.

## Trade-off

Observing atomically costs a snapshot or a lock around the read, and the discipline of passing observations into a
decision rather than letting the decision read the world for itself. Reading piecemeal is easier, and when the
pieces are read microseconds apart the race window is small enough to pass every test on a quiet machine. The window
opens under load, when a supervisor exits between the log being read and its pid being checked, and the decision
then records a fault that did not happen.

## Pattern

Read everything the decision needs, once, into a value; take the lock before the read when the write depends on it;
pass the value into a pure decision; publish the decision's record before releasing the lock. Where several writers
must change one state, serialise them through one queue or one lock holder rather than letting each read and write.
When the decision is replayed later, it must see the same observation it saw the first time, so the observation is
part of the record.

## Worked example

Orbit's program evaluation is a pure function of the event log plus a set of observations passed in: `evaluateProgram`
receives `isAlive` and the headroom readings with their `observed_at`, and runs under the state lock (`withLock` in
`chain/program.mjs`). Its result, including `observed_at`, is appended to the log by `writeAtomic` before the lock is
released, so the next evaluation sees the decision and the observation it was based on. Views that show liveness read
the pid and the log in one pass.

## Anti-example

A program's reconciliation read a snapshot of a run's log and then, in a separate step, checked whether the run's
supervisor process was alive. A fast supervisor could write its stop record and exit between the two reads. The
reconciler then held a stale snapshot without the stop and a dead pid, and recorded "supervisor gone" as the fault,
losing the real reason the run ended; independently, the lane could admit a replacement run before the first run's
ending was recorded, and the replacement could complete the program instead of applying the retry. Both were
check-then-act races between a log read and a process observation. The fix observed the log and the pid together
under one lock and recorded the ending before admitting anything.

flaw: {"id":"snapshot-then-pid","kind":"wrong consequence","match":{"words":["snapshot","pid"]}}

Record: BF-MUYXRBTQ5DO9.

## Question

Between this code's reading of the state and its action on it, what can another process change, and is the reading
taken under the same protection as the action?

## Check

A test that widens the window (a scheduler delay or an injected pause between the two reads) and shows the decision
unchanged; a test that runs two writers through the serialised path and sees one outcome. A single lock around the
write alone, with the read outside it, is presence of a lock, not atomic observation.

Sources: Java Concurrency in Practice, Chapter 2 (Thread Safety); Designing Data-Intensive Applications, Chapter 8 (Transactions); Patterns of Distributed Systems, Chapter 13 (Singular Update Queue)
