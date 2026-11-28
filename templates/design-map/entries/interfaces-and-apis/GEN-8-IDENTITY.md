---
code: GEN-8-IDENTITY
title: Pass identity explicitly across process boundaries and validate it on entry
kind: rule
domain: interfaces-and-apis
source_form: prose
directive: Pass identity explicitly across process boundaries and validate it on entry.
rationale: Inherited state can identify an unrelated caller or resource.
problem: ""
applies_when: A child process receives environmental state.
does_not_apply_when: The operation is pure and has no external identity.
trade_off: Callers must supply identity at every boundary.
check: Inject foreign inherited identity and verify the operation refuses it
  before any effect.
anti_pattern: A child trusts a session identifier left in its environment.
tags:
  - identity
confidence: stated
citations:
  - book: Generic starter
    file: entries/interfaces-and-apis/GEN-8-IDENTITY.md
    chapter: "8"
    section: Directive
    lines:
      - 1
      - 61
---

# Pass identity explicitly across process boundaries and validate it on entry

## Directive

Pass identity explicitly across process boundaries and validate it on entry.

## Rationale

Inherited state can identify an unrelated caller or resource.

## Problem



## Applies when

A child process receives environmental state.

## Does not apply when

The operation is pure and has no external identity.

## Trade-off

Callers must supply identity at every boundary.

## Check

Inject foreign inherited identity and verify the operation refuses it before any effect.

## Anti-pattern

A child trusts a session identifier left in its environment.
