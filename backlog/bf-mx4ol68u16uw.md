---
id: BF-MX4OL68U16UW
title: Keep CLEAN UP as the last Ops result across the WORKTREES child shell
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
    text: Drive the real WORKTREES c binding in a fresh fixture shell after a prior PULL action. Returning to the
      parent Ops header shows CLEAN UP and its result instead of PULL. A fresh ops invocation has no last
      result. Preserve failure acknowledgement and activity history.
    check:
      command: grep -qF 'D5 cleanup result crosses the execute shell' tests/ops-ui.test.mjs && node --test
        tests/ops-ui.test.mjs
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
      ref: ops/agents.zsh
  outputs:
    - kind: path
      ref: ops/agents.zsh
      ac:
        - AC1
  effects:
    writes:
      - ops/agents.zsh
      - ops/ops_menu.zsh
      - tests/ops-ui.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 89eff457, its review and verifier, against the merged contract for EN-MUXHG8MVXT5C. See docs/research/router-d5-results.md for the merge SHA and verdict.

ops/agents.zsh:1062,1088 calls _ops_run through fzf execute in a new shell; ops/ops_menu.zsh:547 stores _OPS_LAST only in that shell. The parent retains its previous result.

Root-cause hypothesis before implementation: ops/agents.zsh:1062,1088 calls _ops_run through fzf execute in a new shell; ops/ops_menu.zsh:547 stores _OPS_LAST only in that shell. The parent retains its previous result. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 cleanup result crosses the execute shell" in tests/ops-ui.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.
