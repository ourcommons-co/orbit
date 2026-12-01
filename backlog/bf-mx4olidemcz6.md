---
id: BF-MX4OLIDEMCZ6
title: Edit criterion marks in valid column-zero YAML lists without rewriting task content
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a231a6-4ec0-7bb0-8454-fdfb389ec9ae, usage: { input: 103324, cache_read: 8697728, output: 17157 }, context_pct: 23.7 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet b0b3ec76, its review and verifier, against the merged contract for T-MUVZAARE8429. See docs/research/router-d5-results.md for the merge SHA and verdict.

ops/backlog_cli.mjs setDone stops its list-item scan at /^\S/, so a valid acceptance_criteria list beginning with - id at column zero produces no editable items. The verifier exercises set and undo against this layout, not a hung CLI.

Root-cause hypothesis before implementation: ops/backlog_cli.mjs setDone stops its list-item scan at /^\S/, so a valid acceptance_criteria list beginning with - id at column zero produces no editable items. The verifier exercises set and undo against this layout, not a hung CLI. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 criterion marks support column-zero lists" in tests/backlog-cli.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

Implementation evidence (2026-12-01): before any runtime change, on parent d61ef78373776d2abd12e41bc66b89f2df3f3e6c, `node --test --test-name-pattern='D5 criterion marks support column-zero lists' tests/backlog-cli.test.mjs` exits 1 after fixture lint passes: AC1 is refused with "layout this command cannot edit safely". The first fixture draft lacked a kind and was corrected before this reproduction.

Root-cause confirmation: ops/backlog_cli.mjs:943 stops collecting starts at the first column-zero comment or item; :947 also treats a column-zero comment inside the last item as the next key. The hypothesis predicts the observed refusal; a successful mark on unchanged runtime would refute it. Use the neighboring setKind block-list continuation predicate for both scans, preserving the semantic check before writing.

Agent decision (2026-12-01, yolo): reuse setKind's block-list boundary predicate in setDone. Why: it already recognizes column-zero items and comments while retaining byte-preserving edits. Alternatives: reserialize YAML (rejected: would rewrite comments and layout); introduce a new YAML editing abstraction (rejected: unnecessary scope for two boundary scans).

Sibling search: the only `/^\S/` list-boundary checks in ops/backlog_cli.mjs were the two setDone scans, both fixed here. setKind already accepts column-zero items/comments. No additional initiative work found. The named regression is the durable invariant; no new skill or documentation is needed.

Validation adjustment: the full AC1 command initially passed 126/127 tests, including D5, but an existing brief assertion matched "marks" in this worktree's absolute template path. Normalize ROOT only in that assertion; all brief-content and exact additive-bullet assertions remain intact. This is a fixture-path false positive, not a criterion-editing failure.

Agent decision (2026-12-02, yolo): normalize the repository source path in the existing no-marking-instructions assertion. Why: the dispatched worktree name contains criterion-marks and falsely trips its broad text check. Alternatives: weaken the assertion to omit mark (rejected: loses instruction coverage); relocate this worktree (rejected: violates the dispatch worktree lock).

Local validation: the named D5 regression passes after the fix. The exact AC1 grep plus `node --test tests/backlog-cli.test.mjs` passes all 127 tests after the fixture-path assertion correction, including existing indented-list and unknown-id errors. AC1 is marked; task closure is proposed conditional on final-head ci-ok and merge, and AC2 stays locally unmarked.

Broader validation: the 152-file affected run reported observer large-fixture deadline failures and a base-verdict child-process failure. A serial focused recheck passes base-verdict; the observer checks still report "index deadline exceeded: reading the task files took too long". The same observer cases fail with the same error against an untouched `git archive HEAD` export of parent d61ef78373776d2abd12e41bc66b89f2df3f3e6c using the existing dependencies. These failures predate this fix; no observer runtime or deadlines were changed. Record them in the PR, with final-head CI authoritative for suite-green. This unrelated baseline observation is outside the initiative, so no new task is minted.
