---
id: 05-probes-have-three-values
concept: Probes have three values
domain: liveness and fault detection
sources:
  - { title: "Designing Data-Intensive Applications", chapter: "Chapter 9. The Trouble with Distributed Systems" }
  - { title: "Release It!", chapter: "Chapter 5, Stability Patterns (Timeouts)" }
  - { title: "The Pragmatic Programmer", chapter: "Topic 24, Dead Programs Tell No Lies" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 7. HeartBeat" }
tags: [liveness, unknown, timeouts, probes]
---

# Probes have three values

Concept: a probe of the world answers yes, no, or could-not-tell, and the third answer is its own branch, never folded into one of the other two.

## Why

The fault-detection section of Designing Data-Intensive Applications lists the ways a system learns that something
is down (a refused connection, a crash notification, a router's unreachable reply) and then says plainly that none of
them can be counted on: in general you get no response at all, and no response does not say whether the node is dead,
slow, or cut off from you. A timeout is a decision to stop waiting, not a verdict. Release It! makes the same point
from the caller's side: a timeout protects the caller from someone else's failure, and what the caller does next must
not assume it learned anything about the callee. The Pragmatic Programmer's dead-programs topic covers the other
failure: code that treats "I could not read this" as "this is empty" carries the lie forward until something far away
breaks.

## Trade-off

A third value costs a branch at every probe site and a vocabulary for it in logs, views and decisions (`unknown`,
`stale`, `pending`). Two-valued probes are simpler to write and to read, and they are right whenever the probe
succeeds, which is almost always. The price comes due on a cancelled run, an unreadable process table, a tool that
exits with a code the caller never mapped: the system then takes a confident action on no information, and the action
is usually the destructive one, because "not alive" and "not green" are the branches that remove and retry.

## Pattern

Give every probe three outcomes and give each outcome a different consequence. A run that was cancelled is not red and
not green: fetch again, or wait for a re-run. A process whose start time cannot be read is not dead: treat it as
alive until a readable fact says otherwise, and let the permission error that means "running, but not mine to signal"
count as alive. A search tool's "error" exit is not "no match". Where a decision needs a verdict and only has unknown,
the decision waits or asks; it does not pick a side.

## Worked example

Orbit's worktree-owner check counts a process as alive when the signal probe fails with a permission error
(`plugin/lib/worktree-owner.mjs`), because that error means the process exists. The headroom reader reports
`headroom-unknown` for an unreadable or stale reading, and admission never holds on unknown. The unit brief's
green-base gate (`chain/briefs/AGENT.md`) says a cancelled CI run is no verdict: fetch the moved tip and read its run,
or wait for a re-run, and stop with `base-red` only on a failed run.

## Anti-example

A program's workflow cancelled the previous push's CI run on the shared branch whenever a newer push arrived, and
under a program a boundary's small pull request lands minutes after every unit's. The next unit's gate found the
cancelled run on the tip it had fetched, read "not green" as red, and stopped the run; the program then waited out a
thirty-minute retry. The run had been cancelled, not failed, and the newer run on the moved tip was green. Two fixes
followed: the workflow keeps every run on the shared branch, and the gate's text says what a cancelled run means.

flaw: {"id":"cancelled-read-as-red","kind":"false premise","match":{"words":["cancelled","verdict"]}}

Record: BF-MV3V41DJK1ZV.

## Question

For each probe this code makes (a pid, a file, a run status, a tool's exit code), what does it do when the probe
itself fails, and is that the same thing it does on a definite no?

## Check

A test per probe that makes the probe fail (an unreadable pid, a cancelled run, an exit code the tool documents as
error) and asserts the third branch: no removal, no retry, a named unknown in the log. Grepping for the word `unknown`
proves vocabulary, not behaviour.

Sources: Designing Data-Intensive Applications, Chapter 9 (The Trouble with Distributed Systems); Release It!, Chapter 5 (Stability Patterns: Timeouts); The Pragmatic Programmer, Topic 24 (Dead Programs Tell No Lies); Patterns of Distributed Systems, Chapter 7 (HeartBeat)
