---
code: GEN-5-ONE_JUDGE
title: Give each decision one authoritative implementation and make callers use it
kind: rule
domain: architecture-and-boundaries
source_form: prose
directive: Give each decision one authoritative implementation and make callers use it.
rationale: Independent copies of policy drift as the system changes.
problem: ""
applies_when: Several components enforce the same rule.
does_not_apply_when: The rules intentionally describe different policies.
trade_off: Shared authority needs a stable interface.
check: Change the rule once and verify every caller observes the new decision.
anti_pattern: Two entry points duplicate the same eligibility logic.
tags:
  - one_judge
confidence: stated
citations:
  - book: Generic starter
    file: entries/architecture-and-boundaries/GEN-5-ONE_JUDGE.md
    chapter: "5"
    section: Directive
    lines:
      - 1
      - 60
---

# Give each decision one authoritative implementation and make callers use it

## Directive

Give each decision one authoritative implementation and make callers use it.

## Rationale

Independent copies of policy drift as the system changes.

## Problem



## Applies when

Several components enforce the same rule.

## Does not apply when

The rules intentionally describe different policies.

## Trade-off

Shared authority needs a stable interface.

## Check

Change the rule once and verify every caller observes the new decision.

## Anti-pattern

Two entry points duplicate the same eligibility logic.
