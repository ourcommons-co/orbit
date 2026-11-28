---
code: GEN-4-OBSERVE
title: Test the claimed behavior through an observable effect
kind: rule
domain: testing-and-verification
source_form: prose
directive: Test the claimed behavior through an observable effect.
rationale: Presence of a symbol cannot prove that it governs execution.
problem: ""
applies_when: A requirement describes runtime behavior.
does_not_apply_when: The requirement explicitly concerns static structure.
trade_off: Behavioral fixtures require controlled inputs.
check: Disable the behavior and verify that its acceptance test fails.
anti_pattern: A grep for a function name is treated as proof that the function works.
tags:
  - observe
confidence: stated
citations:
  - book: Generic starter
    file: entries/testing-and-verification/GEN-4-OBSERVE.md
    chapter: "4"
    section: Directive
    lines:
      - 1
      - 60
---

# Test the claimed behavior through an observable effect

## Directive

Test the claimed behavior through an observable effect.

## Rationale

Presence of a symbol cannot prove that it governs execution.

## Problem



## Applies when

A requirement describes runtime behavior.

## Does not apply when

The requirement explicitly concerns static structure.

## Trade-off

Behavioral fixtures require controlled inputs.

## Check

Disable the behavior and verify that its acceptance test fails.

## Anti-pattern

A grep for a function name is treated as proof that the function works.
