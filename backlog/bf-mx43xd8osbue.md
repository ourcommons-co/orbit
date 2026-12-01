---
id: BF-MX43XD8OSBUE
title: Parse only complete newline-terminated lines in backlog-state manyObserver trace reader
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22fe3-203a-7571-995d-dd6cb5d3e541, usage: { input: 34198, cache_read: 294400, output: 1901 }, context_pct: 9.7 }
---

Observed in CI on PR #90 (run 46555790331 attempt 1, Ubuntu shard 5 job 142330469703, `tests/backlog-state.test.mjs:891:48` in `close latency 0 ms` / `the observer leaves promptly however many watchers it holds`: `SyntaxError: Unterminated string in JSON at position 40`).

Root cause: `manyObserver().trace()` (`tests/backlog-state.test.mjs:855`) runs `readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)` while the observer child process concurrently appends trace lines, so an in-flight partial trailing line without a terminating newline throws `SyntaxError`.

Fix: parse only complete newline-terminated JSONL lines in `manyObserver().trace()` (ignoring any trailing unterminated fragment currently being written by the observer), and add a named regression test `manyObserver trace reader ignores an unterminated trailing JSONL fragment` that fails on the parent reader and passes after the fix.

## Investigation

Hypothesis before changing the reader: tests/backlog-state.test.mjs:855 parses the trailing fragment because trim/split does not distinguish a terminated JSONL record from an in-flight write. A deterministic trace containing a complete record followed by an unterminated JSON string should throw in the parent reader, confirming this; returning only complete records would refute it.

## Agent decisions

Agent decision (2026-12-01, yolo): exercise the actual manyObserver trace reader using deterministic fixture writes with watcher tracing disabled. Why: this reproduces partial writes without a timing race and preserves the existing helper API. Alternatives: rely on concurrent writes to reproduce the failure (rejected: nondeterministic); extract a separate parser solely for testing (rejected: unnecessary helper change).

Parent-reader reproduction (HEAD before the fix): `node --test --test-name-pattern='manyObserver trace reader ignores an unterminated trailing JSONL fragment' tests/backlog-state.test.mjs` exited 1: `SyntaxError: Unterminated string in JSON at position 12`, at Object.trace tests/backlog-state.test.mjs:855:138, on the partial-only input `{"event":"op`. This confirms the hypothesis. The fix splits on newlines and drops the final segment before parsing: that segment is either an in-flight fragment or empty after a terminating newline. Complete malformed records still throw, and empty lines retain the previous behavior.

Sibling search: inspected JSON.parse mappings and trace readers in tests/backlog-state.test.mjs, tests/*observer*, and lib/backlog*. The other events.log reader handles plain text, not JSONL; branch-name splits are not concurrent JSONL readers. No matching sibling defect found; no found-work task needed.

## Validation

AC1 passed: the exact criterion command exited 0 (4 tests, including both close-latency cases). The regression covers empty traces, partial-only input, a complete record plus fragment, valid but unterminated JSON, newline completion, and malformed complete JSON.

AC2 remains pending final-head ci-ok; no local full-suite run. Task closure is proposed conditional on CI and merge.
