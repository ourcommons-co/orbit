---
id: 03-register-every-writer-before-it-runs
concept: Register every writer before it runs
domain: ownership and teardown
sources:
  - { title: "Java Concurrency in Practice", chapter: "Chapter 6 as printed on disk (Chapter 7 in the book), Cancellation and Shutdown" }
  - { title: "The Pragmatic Programmer", chapter: "Topic 26, How to Balance Resources" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 25. Consistent Core" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 26. Lease" }
tags: [registry, teardown, ownership, process-groups]
---

# Register every writer before it runs

Concept: anything that can write, hold or clean up a shared resource is recorded as its owner before it starts, so that teardown reasons from the registry and never from what it happens to find.

## Why

Java Concurrency in Practice's chapter on cancellation and shutdown makes a point that holds far beyond Java: there is
no safe way to stop a task from outside; stopping is a cooperative protocol between the owner, who knows what the task
holds, and the task, which checks for the request. That protocol needs an owner who knows the task exists. The
Pragmatic Programmer's rule for resources is to finish what you start: the one who allocates is the one who releases,
and allocation and release are paired in the same scope so neither can be forgotten. Patterns of Distributed Systems
turns the same idea into cluster machinery: a node registers in the consistent core before it is given work, its
registration carries a lease, and membership is whatever the core says it is, not whatever answers a ping.

## Trade-off

A registry is one more thing to keep true: entries must be written before the work starts, refreshed while it runs and
removed when it ends, and a crash between any two of those steps leaves a stale entry that someone must expire. The
cheaper design, where teardown looks around for things that seem unused and removes them, saves the bookkeeping and
pays for it with the one case the bookkeeping existed for: a live owner whose work is not yet visible, whose resource
looks abandoned to anyone judging by its contents.

## Pattern

Make the registry the source of truth for ownership, and the first write of every owner. A detached child is started in
its own process group so the owner can signal the whole group and nothing else; a session that is granted a folder
locks it under its own name before it is told the folder exists; a clean-up pass reads the registry and the lock
reasons, treats a registered live owner as a blocker whatever the folder contains, and removes only what the registry
does not claim. Expiry of a registration is explicit, by lease or by a liveness check the registry defines, never by
"it looks empty".

## Worked example

Orbit's Codex launcher (`chain/codex-agent.mjs`) spawns the agent detached in its own process group and ends it with a
signal to the group, so a time limit stops the agent and its children and nothing else. A session's worktree carries a
git lock reason naming the session and its process (`plugin/lib/worktree-owner.mjs`), written by the claim hook before
the session edits anything, and the clean-up command (`orbit wt clean`) lists each worktree's blockers (a live agent, a
hold, a lock) before removing any. The supervisor brief runs the dry form first so the operator can read the blockers
it found.

## Anti-example

A brainstorm session was given a backlog worktree to mint tasks into, locked with a reason naming the brainstorm. Six
minutes later a supervisor in another program ran the routine clean-up between units; the clean-up judged the worktree
by its contents (no commits, no files, no process running inside it) and by the lock's prefix (a brainstorm lock was
not kept as locked), found nothing to keep, and removed it. The session was live in a shared space outside the
worktree, with a brief still naming the folder as its only writable path; it fell back to drafting its tasks into its
notes for a later mint. The registry existed (the live-agent probe knew the session's name and the note knew the
folder) but teardown did not consult it.

flaw: {"id":"teardown-by-contents","kind":"wrong consequence","match":{"words":["untouched","removed"]}}

Record: BF-MV66MYOAB4XK.

## Question

Before this process writes, holds or deletes a shared thing, where is its ownership recorded, and does the code that
cleans up read that record or judge by what it finds?

## Check

A test that starts an owner, leaves its resource empty and untouched, and runs the clean-up: the resource survives and
the clean-up names the owner as the blocker. The lock or registry entry exists before the owner's first write, and
stale entries expire by a rule the test can trigger (a dead pid, an elapsed lease), not by emptiness.

Sources: Java Concurrency in Practice, Chapter 6 as printed on disk (Chapter 7 in the book: Cancellation and Shutdown); The Pragmatic Programmer, Topic 26 (How to Balance Resources); Patterns of Distributed Systems, Chapter 25 (Consistent Core) and Chapter 26 (Lease)
