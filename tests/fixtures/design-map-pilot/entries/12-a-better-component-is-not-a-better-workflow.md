---
id: 12-a-better-component-is-not-a-better-workflow
concept: A better component is not a better workflow
domain: trade-off analysis and adoption decisions
sources:
  - { title: "Head First Software Architecture", chapter: "Chapter 3. The Two Laws of Software Architecture: Everything's a Trade-Off" }
  - { title: "Designing Data-Intensive Applications", chapter: "Chapter 1. Trade-Offs in Data Systems Architecture" }
  - { title: "Software Architecture: The Hard Parts", chapter: "Chapter 15. Build Your Own Trade-Off Analysis" }
  - { title: "Tidy First?", chapter: "Chapter 24. Economics: Time Value and Optionality" }
  - { title: "Software Engineering at Google", chapter: "Chapter 7, Measuring Engineering Productivity" }
tags: [trade-offs, measurement, adoption, end-to-end]
---

# A better component is not a better workflow

Concept: a component that scores better on its own benchmark has earned nothing until the whole workflow it sits in is measured on what the workflow is for; adoption is decided on the end-to-end figure, with the cost of the change beside it.

## Why

Head First Software Architecture's first law is that everything in architecture is a trade-off, and its second is
that the why matters more than the how: a decision is a comparison of consequences for the people the system
serves, recorded with its reasons. Designing Data-Intensive Applications opens on the same ground: no approach is
fundamentally better, and the skill is asking the questions that compare them for this application. Software
Architecture: The Hard Parts turns that into a method, the trade-off table built for the decision at hand rather than
borrowed from a generic one. Tidy First? supplies the economics: a dollar now is worth more than one later and
options are worth more than things, so a change that costs now and pays uncertainly later must clear a bar. Software
Engineering at Google's chapter on measuring productivity says when not to measure, and that a measurement that
cannot change a decision is not worth taking; the corollary is that the measurement that does change the decision
is the one at the level where the decision acts.

## Trade-off

Measuring the whole workflow costs an end-to-end experiment: a held-out set, a baseline, a reader's time, a cost
column. Measuring the component is cheaper and gives a cleaner number, which is why component benchmarks are what
vendors publish and what a team reaches for first. The risk is a component that is better by every local measure and
worse in use: a search that ranks better and makes readers read more, a role prompt that scores well in an ablation
and changes nothing once a verification gate exists, a map that teaches a critic to find what the map planted.

## Pattern

Before adopting a component, state the workflow figure it must move (cost per accepted unit, reader minutes, first-
pass share, re-entries) and the gate it must clear, measured against the workflow as it is today on real, held-out
inputs that the component's author did not shape. Record the trade-off table with the decision, including the
option of doing nothing. A better local score with a flat or worse workflow figure is a rejection, written down with
the number that rejected it so the next proposal starts from it.

## Worked example

Orbit's retrieval decision rejected a reranker that found every held-out evidence unit (a perfect component score)
because readers starting from its top results read thirty-eight percent more than readers searching the corpus
themselves, for a complete cost only five percent lower; the pre-declared economics gate decided it
(docs/research/jev-results.md). Its program-practices research found that role prompts for agents did not survive
re-testing while verification gates and dependency-cut lanes carried the gain, and shaped the briefs accordingly
(docs/research/program-report-team-practices.md). The design-map pilot that produced this entry runs under the same
rule: its critic profile is measured on real notes with sound controls and against the delivery baseline before any
tooling is built.

## Anti-example

A proposal to add a retrieval service for prior-work search was drafted around the service's own quality: it
reranked well, resolved its version, returned the cited evidence spans and the conflicting prior decisions, and
every one of forty held-out evidence units came back. On that showing the integration was a clear improvement. The
measurement that decided it was the one taken a level up: a reader starting from the service's top five results
read more than a reader searching the existing corpus, and the full cost saved almost nothing. The component was
better; the workflow was not; the proposal was rejected on the gate it had declared in advance.

flaw: {"id":"component-score-as-workflow-gain","kind":"wrong consequence","match":{"regex":"workflow|end-to-end|in use","flags":"i"}}

Record: docs/research/jev-results.md (RS-MUY1K1B03Y5Y).

## Question

What figure of the whole workflow does this change claim to move, against which baseline, measured on inputs its
author did not choose, and what does doing nothing cost?

## Check

A decision record that names the workflow figure, the baseline value, the measured value and the gate; a held-out
set whose provenance is independent of the change's author; the cost of the change beside its benefit. A component
benchmark alone, however good, is the presence of a number, not the proof of a gain.

Sources: Head First Software Architecture, Chapter 3 (The Two Laws of Software Architecture); Designing Data-Intensive Applications, Chapter 1 (Trade-Offs in Data Systems Architecture); Software Architecture: The Hard Parts, Chapter 15 (Build Your Own Trade-Off Analysis); Tidy First?, Chapter 24 (Economics: Time Value and Optionality); Software Engineering at Google, Chapter 7 (Measuring Engineering Productivity)
