---
code: GEN-2-FENCE
title: Fence writes with an ownership token that changes on every handoff
kind: rule
domain: distributed-coordination
source_form: prose
directive: Fence writes with an ownership token that changes on every handoff.
rationale: An expired owner may still be running when a successor takes over.
problem: ""
applies_when: A lease or lock can expire.
does_not_apply_when: A single process owns all writes.
trade_off: Storage must verify the token at the write boundary.
check: Resume an expired owner after handoff and verify its write is refused.
anti_pattern: A stale worker writes after its lease expires.
tags:
  - fence
confidence: stated
citations:
  - book: Generic starter
    file: entries/distributed-coordination/GEN-2-FENCE.md
    chapter: "2"
    section: Directive
    lines:
      - 1
      - 60
---

# Fence writes with an ownership token that changes on every handoff

## Directive

Fence writes with an ownership token that changes on every handoff.

## Rationale

An expired owner may still be running when a successor takes over.

## Problem



## Applies when

A lease or lock can expire.

## Does not apply when

A single process owns all writes.

## Trade-off

Storage must verify the token at the write boundary.

## Check

Resume an expired owner after handoff and verify its write is refused.

## Anti-pattern

A stale worker writes after its lease expires.
