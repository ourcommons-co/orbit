---
code: GEN-1-NAMESPACE
title: Give each concurrent actor a private namespace
kind: rule
domain: concurrency
source_form: prose
directive: Give each concurrent actor a private namespace.
rationale: Parallel actors otherwise overwrite each other’s transient state.
problem: ""
applies_when: Multiple actors write temporary or mutable data.
does_not_apply_when: All state is immutable.
trade_off: Private state increases cleanup work.
check: Run two actors concurrently and verify their outputs and cleanup remain
  independent.
anti_pattern: Two workers share one temporary file.
tags:
  - namespace
confidence: stated
citations:
  - book: Generic starter
    file: entries/concurrency/GEN-1-NAMESPACE.md
    chapter: "1"
    section: Directive
    lines:
      - 1
      - 61
---

# Give each concurrent actor a private namespace

## Directive

Give each concurrent actor a private namespace.

## Rationale

Parallel actors otherwise overwrite each other’s transient state.

## Problem



## Applies when

Multiple actors write temporary or mutable data.

## Does not apply when

All state is immutable.

## Trade-off

Private state increases cleanup work.

## Check

Run two actors concurrently and verify their outputs and cleanup remain independent.

## Anti-pattern

Two workers share one temporary file.
