---
code: GEN-9-RECORD
title: Record an effect’s stable identity before executing the effect
kind: rule
domain: data-and-storage
source_form: prose
directive: Record an effect’s stable identity before executing the effect.
rationale: Recovery needs to distinguish an unfinished attempt from a new operation.
problem: ""
applies_when: An operation can be interrupted and retried.
does_not_apply_when: The effect is purely local and cannot outlive the caller.
trade_off: Durable records add storage and coordination work.
check: Interrupt the operation at each boundary and verify recovery does not
  duplicate the effect.
anti_pattern: A retry repeats an external effect because no durable identity was recorded.
tags:
  - record
confidence: stated
citations:
  - book: Generic starter
    file: entries/data-and-storage/GEN-9-RECORD.md
    chapter: "9"
    section: Directive
    lines:
      - 1
      - 61
---

# Record an effect’s stable identity before executing the effect

## Directive

Record an effect’s stable identity before executing the effect.

## Rationale

Recovery needs to distinguish an unfinished attempt from a new operation.

## Problem



## Applies when

An operation can be interrupted and retried.

## Does not apply when

The effect is purely local and cannot outlive the caller.

## Trade-off

Durable records add storage and coordination work.

## Check

Interrupt the operation at each boundary and verify recovery does not duplicate the effect.

## Anti-pattern

A retry repeats an external effect because no durable identity was recorded.
