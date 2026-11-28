---
id: 01-identity-is-explicit-at-every-process-boundary
concept: Identity is explicit at every process boundary
domain: process boundaries and inherited state
sources:
  - { title: "The Pragmatic Programmer", chapter: "Topic 25, Assertive Programming" }
  - { title: "The Pragmatic Programmer", chapter: "Topic 23, Design by Contract" }
  - { title: "Software Engineering at Google", chapter: "Chapter 11, Testing Overview" }
  - { title: "Release It!", chapter: "Chapter 5, Stability Patterns (Fail Fast)" }
tags: [environment, inheritance, contracts, hermetic]
---

# Identity is explicit at every process boundary

Concept: a child process never learns who it is, or what it is working on, from what it happened to inherit; every entry point is told, and checks.

## Why

A process boundary carries more than arguments. Environment variables, the working directory, open descriptors and the
parent's shell state all flow across it, and they flow silently: the child cannot tell a value its parent set on purpose
from one that leaked out of some other job three layers up. The Pragmatic Programmer's advice on assertions is to turn
"this can never happen" into a check, because the cases a programmer rules out are exactly the ones nobody tests; its
design-by-contract topic says the same for interfaces: write down what a caller must supply and what the callee
promises, then enforce it at the boundary rather than hoping. The testing chapter of Software Engineering at Google adds
the other half: a test that assumes anything about the environment it runs in is hermetic in name only, and a few
thousand such tests produce a daily stream of failures that have nothing to do with the code under test.

## Trade-off

Checking identity at every boundary costs an explicit argument or variable per entry point, one more thing to pass when
spawning, and a refusal path for the mismatch case. The alternative, trusting inheritance, is cheaper on the day it is
written and expensive on every day a different parent runs the same child: the failure appears far from its cause, in a
test that passes alone and fails under a session, or in a tool that quietly operates on the wrong repository. Release
It!'s Fail Fast pattern names the right side of the trade: when the system can know in advance that it will do the
wrong thing, refusing at the door is cheaper than discovering it after the work.

## Pattern

Pass identity explicitly and check it where it arrives. For a chain of processes that means: the launcher exports the
run, the repository and the session as named values; every entry point reads the named value, compares it with what it
can see for itself (the checkout it is in, the file it was told to write) and refuses on a mismatch; and the test
harness clears every inherited value of that family before loading any module that would read one, with a test that
fails if a future test file forgets. Nothing in the chain treats "it was already set" as "it was set for me".

## Worked example

Orbit's chain exports `CHAIN_RUN_ID`, `CHAIN_REPO_ROOT` and `CHAIN_SESSION_ID` when it launches an agent or a
supervisor. `chain/plan-check.mjs` resolves the project from `CHAIN_REPO_ROOT` when set and otherwise from the checkout
it is run in, and the worktree guards compare the exported repository with the one a command names. The test suite
imports `tests/helpers/no-chain-env.mjs` before any chain module so that a suite started from inside a live session
does not inherit the session's run, lease or program; `tests/chain-env-isolation.test.mjs` fails on any test file that
imports a chain module without clearing them first.

## Anti-example

A program's unit agents ran the full test suite as part of every unit. The program-runtime module read two of the
session's own environment variables as defaults, so the suite, started inside a member session, inherited that
session's lease and program id: ten lease and settlement tests failed, and one unit's suite took thirty-eight minutes
instead of three because the tests waited on a lease that a live session really held. Run from a plain shell, the same
suite passed. The fix was not in the runtime but at the boundary: a helper that clears every inherited variable of the
family before any chain module loads, imported first by each test file that needs it, and a test that enforces the
import order.

flaw: {"id":"inherited-session-env","kind":"unsupported claim","match":{"words":["inherited","environment"]}}

Record: BF-MUZFXCGZSR2F.

## Question

Which values does this process take from its environment or its working directory, and for each one, what tells it
that the value was set for this invocation rather than left behind by another?

## Check

Every entry point names the identity it expects as an argument or a named variable and refuses on a mismatch, and the
suite has a test that fails when a test file loads such a module before clearing the inherited family. A grep for the
variable names proves presence only; the proof is a test that runs the suite with the variables deliberately set to a
foreign session and still passes.

Sources: The Pragmatic Programmer, Topic 25 (Assertive Programming) and Topic 23 (Design by Contract); Software Engineering at Google, Chapter 11 (Testing Overview); Release It!, Chapter 5 (Stability Patterns: Fail Fast)
