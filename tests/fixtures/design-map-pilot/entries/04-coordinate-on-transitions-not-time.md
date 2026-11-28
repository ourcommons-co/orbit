---
id: 04-coordinate-on-transitions-not-time
concept: Coordinate on transitions, not time
domain: readiness, caching and waiting
sources:
  - { title: "Designing Data-Intensive Applications", chapter: "Chapter 9. The Trouble with Distributed Systems" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 27. State Watch" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 7. HeartBeat" }
  - { title: "The Pragmatic Programmer", chapter: "Topic 33, Breaking Temporal Coupling" }
tags: [readiness, polling, ttl, caching, sleep]
---

# Coordinate on transitions, not time

Concept: a process waits for the event that means "ready" or "changed", never for an amount of time that usually suffices; every cached fact carries its age; every repeated check has a cap.

## Why

Designing Data-Intensive Applications' chapter on the trouble with distributed systems shows why a fixed delay is never
a correct synchronisation: delays on real networks and real machines are unbounded, queueing makes them vary most when
the system is busiest, and a timeout chosen from the quiet case will misfire exactly under load. The same chapter's
treatment of clocks adds that a reading of the time is itself a fact with an age and an error bar. Patterns of
Distributed Systems gives the constructive answer twice: State Watch, where a client registers interest and is told
when the value changes instead of polling, and HeartBeat, where liveness is a periodic signal and absence is judged
only after several missed periods. The Pragmatic Programmer calls the mistake temporal coupling: a design that works
only because A happens to finish before B is a design with a hidden dependency on time.

## Trade-off

Readiness signals cost a protocol: the thing being waited on must write a file, send a message or log an event when it
reaches the state, and the waiter must know where to look. Sleeps cost nothing to write and are right most of the
time, which is what makes them dangerous: they fail under the load that a suite, a shared box or a cloud runner adds,
and the failure looks like the test's fault. A watch with no cap or a cache with no age trades one failure for
another: an event that never arrives, or a reading that is a day old, holds a system forever.

## Pattern

Wait on the transition. A fixture that starts a watcher waits for the watcher's readiness marker before it writes the
input the watcher must see; a launcher that needs an acknowledgement waits for the acknowledgement file, with a bound
after which absence is reported as its own outcome. Every cached reading records when it was taken and what it is
worth after an age: stale beyond a bound reads as unknown, never as the old value. A loop that rechecks a condition
counts its rechecks and stops at a cap, so a waiter that never sees the transition ends with a named reason rather than
re-arming forever.

## Worked example

Orbit's chain writes `ack-<unit>.json` when an agent acknowledges its unit and the supervisor waits for that file, up
to `ack_timeout_minutes`, before deciding the launch failed (`chain/run.mjs`). The headroom reader (`chain/headroom.mjs`)
caches the CI reading for sixty seconds and, when a cached-only read is older than ten times that, reports unknown
with the reading's age rather than the stale count. Program admission rechecks a headroom hold at most eight times
(`chain/program-model.mjs`). The watcher fixtures in the test suite wait for the watcher's readiness marker before
writing the rollout they expect it to follow (`tests/helpers/watcher-ready.mjs`).

## Anti-example

A program read the number of CI runs in progress from a cache that was meant to be refreshed every minute, through a
path that returned the cached value whatever its age. The cache went stale at a moment when four runs were in
progress; the real count fell to one within a few minutes, but admission read four for the next thirty-seven minutes
and held the next unit the whole time. The reading was never wrong when it was taken; it was wrong because nothing
said how old it was. The fix bounded the age: a cached-only reading past ten minutes reads unknown, and unknown never
holds.

flaw: {"id":"stale-reading-without-age","kind":"wrong consequence","match":{"words":["stale","cached"]}}

Record: BF-MUZFXD8FC0IW.

## Question

What event tells this code that the thing it is waiting for is ready or has changed, and if the answer is "about this
long", what happens when the machine is ten times slower?

## Check

A test that delays the watched process by a controlled amount (an injected startup delay, a slowed clock) and still
passes, because the waiter waits on the marker; a test that ages a cached reading past its bound and sees unknown; a
test that drives a recheck loop past its cap and sees it stop with a reason. A `sleep` followed by an assertion is
presence of a wait, not proof of one.

Sources: Designing Data-Intensive Applications, Chapter 9 (The Trouble with Distributed Systems); Patterns of Distributed Systems, Chapter 27 (State Watch) and Chapter 7 (HeartBeat); The Pragmatic Programmer, Topic 33 (Breaking Temporal Coupling)
