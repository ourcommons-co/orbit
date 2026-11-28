---
id: 02-every-concurrent-actor-owns-a-namespace
concept: Every concurrent actor owns a namespace
domain: shared state between concurrent sessions
sources:
  - { title: "The Pragmatic Programmer", chapter: "Topic 34, Shared State Is Incorrect State" }
  - { title: "The Pragmatic Programmer", chapter: "Topic 35, Actors and Processes" }
  - { title: "Release It!", chapter: "Chapter 5, Stability Patterns (Bulkheads)" }
  - { title: "Software Engineering at Google", chapter: "Chapter 14, Larger Testing" }
tags: [isolation, fixtures, hermetic, shared-state, locks]
---

# Every concurrent actor owns a namespace

Concept: two actors that can run at the same time never share a mutable place by default; each gets its own home, its own checkout, its own temporary folder, and the few places that must be shared are entered one at a time under a lock.

## Why

The Pragmatic Programmer's chapter on concurrency opens with a diner: two waiters each look at the same display case,
each promises the last slice of pie, and one of them is wrong. The point is not that two processes can write the same
memory; it is that neither can trust its view of it. Its answer is actors that own their state and exchange messages,
so that nothing is shared without a protocol. Release It!'s Bulkheads pattern says the same for capacity: partition so
that one actor's failure, or its surge, cannot reach another. Software Engineering at Google's larger-testing chapter
gives the test-suite form: a system under test with high hermeticity is one with the least exposure to other
components' concurrency, and tests that share a database, a home folder or a working tree share each other's
failures.

## Trade-off

A namespace per actor costs setup: a temporary home per fixture, a hermetic git configuration, a worktree per
session, a lock around the one object store several checkouts share. It also costs disk and the occasional surprise
when an actor expects to see another's work and cannot. Sharing is cheaper and faster until two actors overlap, and
then the failure is the kind that passes alone, fails under load, and is blamed on whichever test or session ran
second. The stash, the fetch head and the process-wide environment are the usual shared places because they are the
convenient ones.

## Pattern

Give each actor its own namespace and name the exceptions. Test fixtures build a fresh home and configuration per
test and strip every inherited variable of the tool's family. Sessions work in their own worktree, locked under their
name. Where one object store must be shared, every write into it goes through a single lock and an operation that
cannot read a stale intermediate (a fast-forward merge of a fetched ref, not a pull that reads a fetch head another
process can move). Shared structures with no owner, like a stash stack, are never used by an automated actor at all.

## Worked example

Orbit's test helpers (`tests/helpers/ops-fixture.mjs`, `tests/helpers/project.mjs`) create a temporary home and a
scratch repository per test and remove inherited `ORBIT_*` and `CHAIN_*` variables. Every unit of a chain runs in a
worktree cut for it and locked to its session. The launcher runs under one lock per runs directory
(`plugin/lib/launch-lock.mjs`), fetches into the shared `.git` with retries on git's transient ref-lock error, and
fast-forwards with `git merge --ff-only origin/<base>` rather than `git pull`, so no process reads a fetch head that
another has rewritten (`chain/launch-agent.sh`). The session rules forbid a bare stash, because the stash stack is
shared by every worktree of the checkout.

## Anti-example

A unit's agent merged its pull request and fetched the moved branch from its worktree; at the same moment the
supervisor launched the next unit, whose launcher pulled the same branch in the main checkout. Both wrote into one
object store: the launcher's pull read the remote ref, the agent's fetch moved it, and the pull failed to lock the
ref it had just read. The launch was reported as failed, the run ended, and the program spent a retry on a collision
that recurs by chance at every unit boundary. The fix was a lock around every fetch into the shared store, a retry on
git's transient lock error, and a fast-forward merge in place of the pull.

flaw: {"id":"shared-object-store-race","kind":"missed alternative","match":{"words":["concurrent","fetch"]}}

Record: BF-MV3X4U6U59H7.

## Question

Which mutable places can two concurrently running actors of this system both touch, and for each, who owns it and
what serialises the writes?

## Check

A test that runs two actors against one shared store at once (two fetches, two fixtures, two mints) and sees both
succeed, with the lock's log showing them serialised; a fixture test that asserts the fixture's home and environment
are fresh. Presence of a lock file is not the check; the check is two writers and one outcome.

Sources: The Pragmatic Programmer, Topic 34 (Shared State Is Incorrect State) and Topic 35 (Actors and Processes); Release It!, Chapter 5 (Stability Patterns: Bulkheads); Software Engineering at Google, Chapter 14 (Larger Testing)
