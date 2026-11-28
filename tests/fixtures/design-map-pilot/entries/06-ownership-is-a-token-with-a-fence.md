---
id: 06-ownership-is-a-token-with-a-fence
concept: Ownership is a token with a fence
domain: leases, locks and succession
sources:
  - { title: "Designing Data-Intensive Applications", chapter: "Chapter 9. The Trouble with Distributed Systems" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 26. Lease" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 11. Generation Clock" }
tags: [lease, fencing, generation, ownership, succession]
---

# Ownership is a token with a fence

Concept: holding a resource means holding a numbered token for it, and every effect carries the number, so that a holder that lost ownership without noticing is refused by the thing it tries to change.

## Why

Designing Data-Intensive Applications' chapter on distributed trouble works through the failure in detail: a client
holds a lease, pauses or is cut off, the lease expires, a second client is granted it, and the first client comes back
believing it still owns the resource. Nothing the first client can check locally will tell it otherwise, so the
protection has to live at the resource: a fencing token that increases with every grant, sent with every write, and
checked by the storage so that a write with an older token is refused. Patterns of Distributed Systems gives the two
halves as patterns: a Lease, which is ownership with a time to live that must be renewed and is tracked by a
consistent core, and a Generation Clock, a number that rises with every change of leadership and travels with every
message so a deposed leader's requests fail on arrival.

## Trade-off

A fence costs a number in every record, a comparison at every effect, and a path for the refused holder to learn it
was refused and step down. A plain lock with no number is simpler and works while every holder is well behaved and
nobody pauses. The hard case is not the crash, which releases the lock, but the pause, the slow network and the
restarted process that still carries a stale idea of itself: without a fence those produce two owners, and the damage
is done by the one that acts last, not the one that was wrong first.

## Pattern

Number every grant and carry the number with every effect. A lease is granted with a generation; the holder includes
the generation when it writes, settles or signals; the resource compares and refuses an older one. A process that
continues under a new identity re-claims under that identity rather than inheriting the old grant, and the grant's
record names enough of the holder (its id and its process) for a successor to tell a dead holder from a live one.
Expiry is by the lease's clock, and the holder renews before it acts if the remaining time is short.

## Worked example

Orbit's program boundaries run under a lease number: each `boundary-launched` event carries `lease: n`, and
`settle` refuses a settlement from a lease the program no longer recognises (`chain/program-runtime.mjs`). A session's
worktree lock reason is `orbit:session=<id>@<pid>`; a successor in a new process must present the same session id, or
the lock's process must be dead, before the guard treats the worktree as its own (`plugin/lib/worktree-owner.mjs`), and
a continued session re-claims under its new pid.

## Anti-example

A program's stop was issued when every one of its processes had already ended. The stop recorded the intent and
evaluated the program, but the evaluation's path to terminal required a live run to drain; with none alive and no
waiter installed, nothing ever re-evaluated, and the program sat non-terminal, blocking the next program from starting,
until an operator ran a wake by hand. The holder of the program's state had ended without a successor, and the stop
assumed one existed. The missing piece was a fence on the state's ownership: a stop with no live holder should install
its own waiter or finish the transition itself, rather than leaving a grant nobody holds.

flaw: {"id":"stop-without-live-holder","kind":"wrong consequence","match":{"words":["waiter","terminal"]}}

Record: BF-MV5XYMOPTC68.

## Question

If the current holder of this lock or lease pauses for a minute and comes back, what refuses its next action, and
where does that refusal get its number from?

## Check

A test that grants a lease, advances the generation (a second grant, a continued session, a re-election), and then
replays the first holder's effect: the effect is refused and logged with both numbers. A test that stops the holder
and shows the successor's claim succeeds by the fence, not by waiting for emptiness.

Sources: Designing Data-Intensive Applications, Chapter 9 (The Trouble with Distributed Systems); Patterns of Distributed Systems, Chapter 26 (Lease) and Chapter 11 (Generation Clock)
