---
id: BF-MX43XD8OSBUE
title: Parse only complete newline-terminated lines in backlog-state manyObserver trace reader
type: BF
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "`manyObserver().trace()` in `tests/backlog-state.test.mjs` parses only complete newline-terminated JSONL lines while ignoring an in-flight unterminated trailing fragment, proven by the named regression `manyObserver trace reader ignores an unterminated trailing JSONL fragment` plus `the observer leaves promptly however many watchers it holds`."
    check:
      command: grep -Fq 'manyObserver trace reader ignores an unterminated trailing JSONL fragment' tests/backlog-state.test.mjs && node --test --test-name-pattern='manyObserver trace reader ignores an unterminated trailing JSONL fragment|the observer leaves promptly however many watchers it holds' tests/backlog-state.test.mjs
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: tests/backlog-state.test.mjs
  outputs:
    - kind: path
      ref: tests/backlog-state.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/backlog-state.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Observed in CI on PR #90 (run 46555790331 attempt 1, Ubuntu shard 5 job 142330469703, `tests/backlog-state.test.mjs:891:48` in `close latency 0 ms` / `the observer leaves promptly however many watchers it holds`: `SyntaxError: Unterminated string in JSON at position 40`).

Root cause: `manyObserver().trace()` (`tests/backlog-state.test.mjs:855`) runs `readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)` while the observer child process concurrently appends trace lines, so an in-flight partial trailing line without a terminating newline throws `SyntaxError`.

Fix: parse only complete newline-terminated JSONL lines in `manyObserver().trace()` (ignoring any trailing unterminated fragment currently being written by the observer), and add a named regression test `manyObserver trace reader ignores an unterminated trailing JSONL fragment` that fails on the parent reader and passes after the fix.
