---
id: 10-one-judge-per-rule
concept: One judge per rule
domain: duplicated decisions
sources:
  - { title: "The Pragmatic Programmer", chapter: "Topic 9, DRY: The Evils of Duplication" }
  - { title: "A Philosophy of Software Design", chapter: "Chapter 5, Information Hiding (and Leakage)" }
  - { title: "A Philosophy of Software Design", chapter: "Chapter 9, Better Together or Better Apart?" }
  - { title: "Clean Architecture", chapter: "Chapter 13, Component Cohesion (the Common Closure Principle)" }
  - { title: "Patterns of Distributed Systems", chapter: "Chapter 25. Consistent Core" }
tags: [dry, information-leakage, single-source, consistency]
---

# One judge per rule

Concept: a rule that several paths must agree on is computed in one place and consumed everywhere else; two implementations of one rule will disagree, and the disagreement will be found by the user.

## Why

The Pragmatic Programmer's DRY principle is about knowledge, not text: every piece of knowledge has a single,
unambiguous, authoritative representation, and duplicated knowledge drifts because the copies are changed at
different times by different hands. A Philosophy of Software Design calls the same thing information leakage: when
two modules both know a format or a rule, a change to it must be made in both, and the dependency is invisible until
one is missed; its chapter on bringing code together or keeping it apart says that pieces which share information
belong together. Clean Architecture's Common Closure Principle restates it for components: gather what changes for
the same reason. Patterns of Distributed Systems' Consistent Core is the distributed version: cluster-wide decisions
are made by one small, strongly consistent core and consumed by the many, instead of each node deciding for itself.

## Trade-off

One judge costs a seam: the rule must be reachable from every path that needs it, which may mean a shared module,
an extra argument or an extra read. A second copy is often the path of least resistance when the first lives in an
inconvenient place or another language. Where a rule genuinely must be parsed in several runtimes (a shell hook, a
Node module, a zsh view), the copies are a known exception, named as such and pinned by one test that feeds every
parser the same inputs.

## Pattern

Compute the verdict once and hand it around. Readiness, authorisation, grant resolution and liveness are functions
in one module that every command calls; a view or a second command reads the function's result rather than
re-deriving it. When a new switch or grant is added, it is added to the judge, and the test that pins the judge is the
test that proves every caller sees it. The deliberate exceptions are listed, each with the test that keeps the
copies in step.

## Worked example

Orbit's readiness verdict is computed by one module (`ops/readiness.mjs`) and shared by every dispatch path, after
each path once judged readiness for itself. Pre-flight checks for a run come from `chain/ready.mjs`, whose `gather`
and `judge` functions are called by both `program ready` and the start commands. The worktree lock reason,
`orbit:session=<id>@<pid>`, is the named exception: it is parsed in a Node module, a zsh view and a shell hook, and a
test feeds all three the same reasons.

## Anti-example

A program's `ready` command and its `start` command judged the same plans differently. Both used the shared gatherer
and judge for grants, but only the start path read the yolo switch and filtered the block that switch lifts; the
`ready` command did not, so with yolo on it blocked every stage plan outside the standing grant as unauthorised while
`start` would have accepted them. The operator landed an authorisation file beside each of ten plans, one extra
pull-request cycle, before the program could begin. The rule had one judge for grants and a second, partial judge for
the switch.

flaw: {"id":"two-judges-one-grant","kind":"existing duplicate","match":{"words":["ready","start"]}}

Record: BF-MV5XYH2A7U8P.

## Question

Which other command, view or hook decides the same thing this code decides, and do they call the same function or
reimplement it?

## Check

A test that runs each consumer of a rule over the same inputs and asserts the same verdict (for the lock reason, the
same inputs through every parser); a grep that finds the rule's logic in exactly one module, with the listed
exceptions. Two passing test files for two commands prove each command, not their agreement.

Sources: The Pragmatic Programmer, Topic 9 (DRY: The Evils of Duplication); A Philosophy of Software Design, Chapter 5 (Information Hiding and Leakage) and Chapter 9 (Better Together or Better Apart?); Clean Architecture, Chapter 13 (Component Cohesion: the Common Closure Principle); Patterns of Distributed Systems, Chapter 25 (Consistent Core)
