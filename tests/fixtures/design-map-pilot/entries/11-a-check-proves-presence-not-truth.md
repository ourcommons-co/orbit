---
id: 11-a-check-proves-presence-not-truth
concept: A check proves presence, not truth
domain: verification and evaluation
sources:
  - { title: "Software Engineering at Google", chapter: "Chapter 12, Unit Testing (Test Behaviors, Not Methods)" }
  - { title: "Software Engineering at Google", chapter: "Chapter 11, Testing Overview" }
  - { title: "AI Engineering", chapter: "Chapter 3. Evaluation Methodology" }
  - { title: "The Pragmatic Programmer", chapter: "Topic 41, Test to Code" }
tags: [acceptance-criteria, evaluation, matchers, review]
---

# A check proves presence, not truth

Concept: an automated check proves that the thing it looks for is there; whether the thing is right is a separate question, and a check that cannot ask it must say so.

## Why

Software Engineering at Google's unit-testing chapter warns against tests that mirror the structure of the code: a
test per method passes whenever the method exists and runs, and says nothing about whether the behaviour the user
needs is present; test behaviours, and name what the behaviour must be. Its testing overview adds that a test should
be obvious upon inspection because nothing tests the tests. AI Engineering's evaluation chapter makes the same point
for models: the harder the task, the easier it is to produce an answer that looks right, and an evaluator that
matches surface features (a keyword, a format) rewards fluency rather than correctness, so every automatic score
needs a stated relationship to the judgement it stands in for. The Pragmatic Programmer's test-to-code topic reminds
that a test's value is the property it pins, not the line it touches.

## Trade-off

A check that only proves presence is cheap, repeatable and honest when labelled: a heading exists, a word appears, a
file is there. The expensive part is the judgement of substance, which needs a reader, and the dishonest part is
letting the cheap check stand in for it: a criterion marked done by a grep for its own heading, a critic scored by
whether its finding repeats the planted flaw's vocabulary. Labelling a check as presence-only costs a sentence and
buys the reviewer a true picture of what is proven.

## Pattern

Separate the two questions in the artefact. A criterion whose check is a grep or a file test says, in its text, that
the check proves the heading and the substance is reviewed in the pull request. A matcher that scores a critique by
words says, in its report, that matching is a coarse signal and lists the unmatched findings for a reader. A test
that asserts a behaviour names the behaviour; a test that asserts a method ran is removed or renamed. Review time is
recorded as a cost beside the automatic score, so a cheaper check that shifts work to the reviewer is seen to do so.

## Worked example

Orbit's docs kind template (`templates/kinds/docs.md`) marks heading-only greps as review items: the criterion's
text says the check proves the headings and the substance is reviewed in the pull request. The Socrates eval
(`ops/socrates_eval.mjs`) counts a planted flaw as found when a finding matches its words, prints that matching is a
coarse signal for operator judgment, and lists unmatched findings and, for sound notes, every finding as a false
accusation for a reader to judge. The acceptance-evidence research report measures "unproved substance" as its own
figure: the share of criteria that are heading-only or manual.

## Anti-example

A research report audited the acceptance criteria of a program's landed tasks and found that several criteria whose
only check was a grep for their own section headings had been marked done by that check, with the sections present
and their substance never reviewed; three criteria whose check was the full test command rested on CI having run it.
Nothing was false in any check: the headings were there. The reports were accepted on presence, and the question of
whether the sections said anything true had no owner. The remedy was labelling: a criterion with a presence-only
check now says so in its text, and the audit counts such criteria as unproved until a reader signs them.

flaw: {"id":"presence-taken-for-truth","kind":"unsupported claim","match":{"regex":"heading|presence|substance","flags":"i"}}

Record: docs/research/acceptance-evidence.md (the m4 measure and its audit table).

## Question

What does this check actually prove when it passes, who judges the rest, and does the artefact say which is which?

## Check

Every criterion with a grep or file-existence check carries the words "review item" in its text; every matcher-based
score is printed beside its unmatched findings and its false accusations; a sample of criteria marked done can be
traced to a reviewer's note on substance. A green check on a heading-only criterion is the presence this entry is
about.

Sources: Software Engineering at Google, Chapter 12 (Unit Testing: Test Behaviors, Not Methods) and Chapter 11 (Testing Overview); AI Engineering, Chapter 3 (Evaluation Methodology); The Pragmatic Programmer, Topic 41 (Test to Code)
