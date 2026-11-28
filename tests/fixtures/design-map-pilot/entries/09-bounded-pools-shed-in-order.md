---
id: 09-bounded-pools-shed-in-order
concept: Bounded pools, shed in order
domain: shared capacity and retries
sources:
  - { title: "Release It!", chapter: "Chapter 4, Stability Antipatterns (Unbalanced Capacities, Dogpile)" }
  - { title: "Release It!", chapter: "Chapter 5, Stability Patterns (Shed Load, Create Back Pressure, Governor)" }
  - { title: "Java Concurrency in Practice", chapter: "Chapter 7 as printed on disk (Chapter 8 in the book), Applying Thread Pools" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 31. Request Batch" }
tags: [rate-limits, retries, back-pressure, budgets, shared-pools]
---

# Bounded pools, shed in order

Concept: every shared pool (an API allowance, a model window, CPU on one box, runner minutes) is drawn on at a bounded rate, and when it runs short the system sheds the least valuable work first by a rule it can name, never by whoever retried hardest.

## Why

Release It!'s stability antipatterns describe how a front end with three thousand threads floods a back end with
seventy-five, how a dogpile forms when many actors wake at the same moment, and how a self-inflicted surge looks
like an attack. Its stability patterns answer in order: Shed Load, because no service controls its demand and a slow
response is worse than a refusal; Back Pressure, because a bounded queue must do one of four unpleasant things when
full and blocking the producer is the honest one inside a system boundary; and a Governor, because automation has no
judgement and should slow itself in the unsafe direction so a person can intervene. Java Concurrency in Practice's
thread-pool chapter is the small-scale form: a bounded pool with a saturation policy, sized from the resource it
competes for. Patterns of Distributed Systems' Request Batch shows the cooperative side: many small requests cost
more than their payload, and batching them is how a client respects a shared link.

## Trade-off

Bounding a pool and naming a shedding order costs a limit to choose, a place to enforce it and a policy for what gets
refused; the refused work must be queued, routed or reported, never dropped silently. Unbounded use is simpler and
fine while the pool is idle, and every automated actor is tempted to retry at once because its own task looks
urgent. The pool is shared, so the cost of one actor's eagerness lands on every other session drawing on the same
allowance, usually later and somewhere else.

## Pattern

Set an explicit rate for every call into a shared pool and make it the same rate everywhere. On a limit error, stop
and hold until the pool's reset rather than retrying; give every fault code a retry budget and a delay, and when the
budget is spent, route the work to a person instead of trying again. Batch what can be batched. Let an admission step
read the pool's headroom before starting new work, and let a governor halve the concurrency on the first sign of a
limit and raise it only on a clean stage.

## Worked example

Orbit polls GitHub once a minute (`gh pr checks --watch --interval 60`), because every session on the account draws
on one API pool, and the rule is written where agents read it (AGENTS.md). A usage-limit error parks the run until the
provider's reset instead of retrying. The health playbook (`chain/playbook.mjs`) gives each fault code a list of
delays, counts the retries already spent, and routes the work to the operator when the list is exhausted. Program
admission reads headroom (memory, processes, the provider windows, queued CI runs) before a lane starts, and the lane
limit halves on a throttle or a hold and grows by one only at a clean stage end.

## Anti-example

A backlog refresh waited for its close-out pull request's checks with the watch command but no interval, so the tool
polled every ten seconds, six times the agreed rate. Nothing failed in that session; the cost was paid by the other
sessions sharing the account's pool, which were closer to the limit for the next hour. The rule existed in the
repository's own instructions and in a test that pinned the call; the fix was the interval the rule already named.

flaw: {"id":"unbounded-poll","kind":"false premise","match":{"words":["interval","pool"]}}

Record: BF-MV3FHH31U321.

## Question

Which shared pool does this call draw on, at what rate, what happens on the pool's limit error, and what is shed
first when the pool runs short?

## Check

A test that pins the rate of every call into a shared pool (the interval argument, the batch size); a test that
feeds the limit error and sees a hold until reset, not a retry; a test that spends a fault code's retry budget and
sees the route. A retry loop with a sleep is presence of a delay, not a budget.

Sources: Release It!, Chapter 4 (Stability Antipatterns: Unbalanced Capacities, Dogpile) and Chapter 5 (Stability Patterns: Shed Load, Create Back Pressure, Governor); Java Concurrency in Practice, Chapter 7 as printed on disk (Chapter 8 in the book: Applying Thread Pools); Patterns of Distributed Systems, Chapter 31 (Request Batch)
