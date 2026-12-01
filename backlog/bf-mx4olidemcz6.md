---
id: BF-MX4OLIDEMCZ6
title: Edit criterion marks in valid column-zero YAML lists without rewriting task content
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: agent
  via: drain
  drain: en-mx4lohg465om
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: For a task that passes lint with column-zero acceptance_criteria list items, ac sets the requested done
      mark and --undo removes it, preserving every other byte including comments and body. Cover a column-zero
      comment within the list and preserve existing indented-list and unknown-id errors.
    check:
      command: grep -qF 'D5 criterion marks support column-zero lists' tests/backlog-cli.test.mjs && node --test
        tests/backlog-cli.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: doc
      ref: docs/research/router-d5-results.md
    - kind: path
      ref: ops/backlog_cli.mjs
  outputs:
    - kind: path
      ref: ops/backlog_cli.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/backlog_cli.mjs
      - tests/backlog-cli.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet b0b3ec76, its review and verifier, against the merged contract for T-MUVZAARE8429. See docs/research/router-d5-results.md for the merge SHA and verdict.

ops/backlog_cli.mjs setDone stops its list-item scan at /^\S/, so a valid acceptance_criteria list beginning with - id at column zero produces no editable items. The verifier exercises set and undo against this layout, not a hung CLI.

Root-cause hypothesis before implementation: ops/backlog_cli.mjs setDone stops its list-item scan at /^\S/, so a valid acceptance_criteria list beginning with - id at column zero produces no editable items. The verifier exercises set and undo against this layout, not a hung CLI. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 criterion marks support column-zero lists" in tests/backlog-cli.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.
