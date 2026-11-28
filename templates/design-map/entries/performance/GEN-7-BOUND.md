---
code: GEN-7-BOUND
title: Bound shared work queues and define which work is rejected first
kind: rule
domain: performance
source_form: prose
directive: Bound shared work queues and define which work is rejected first.
rationale: Unbounded queues convert excess demand into growing latency and memory use.
problem: ""
applies_when: Work arrivals can exceed service capacity.
does_not_apply_when: The workload has a proven finite bound.
trade_off: Overload policy can reject useful work.
check: Saturate the queue and verify its bound and rejection order.
anti_pattern: Every failure starts another immediate retry in an unbounded queue.
tags:
  - bound
confidence: stated
citations:
  - book: Generic starter
    file: entries/performance/GEN-7-BOUND.md
    chapter: "7"
    section: Directive
    lines:
      - 1
      - 60
---

# Bound shared work queues and define which work is rejected first

## Directive

Bound shared work queues and define which work is rejected first.

## Rationale

Unbounded queues convert excess demand into growing latency and memory use.

## Problem



## Applies when

Work arrivals can exceed service capacity.

## Does not apply when

The workload has a proven finite bound.

## Trade-off

Overload policy can reject useful work.

## Check

Saturate the queue and verify its bound and rejection order.

## Anti-pattern

Every failure starts another immediate retry in an unbounded queue.
