---
code: GEN-3-UNKNOWN
title: Keep an inconclusive probe distinct from a definite negative result
kind: rule
domain: reliability-and-operations
source_form: prose
directive: Keep an inconclusive probe distinct from a definite negative result.
rationale: A failed observation does not prove absence.
problem: ""
applies_when: A probe can fail or time out.
does_not_apply_when: The observation is an infallible local fact.
trade_off: Callers must handle a third outcome.
check: Force a probe error and verify it cannot trigger destructive cleanup.
anti_pattern: A timeout is interpreted as proof that the owner is dead.
tags:
  - unknown
confidence: stated
citations:
  - book: Generic starter
    file: entries/reliability-and-operations/GEN-3-UNKNOWN.md
    chapter: "3"
    section: Directive
    lines:
      - 1
      - 60
---

# Keep an inconclusive probe distinct from a definite negative result

## Directive

Keep an inconclusive probe distinct from a definite negative result.

## Rationale

A failed observation does not prove absence.

## Problem



## Applies when

A probe can fail or time out.

## Does not apply when

The observation is an infallible local fact.

## Trade-off

Callers must handle a third outcome.

## Check

Force a probe error and verify it cannot trigger destructive cleanup.

## Anti-pattern

A timeout is interpreted as proof that the owner is dead.
