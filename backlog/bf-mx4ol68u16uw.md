---
id: BF-MX4OL68U16UW
title: Keep CLEAN UP as the last Ops result across the WORKTREES child shell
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
    text: Drive the real WORKTREES c binding in a fresh fixture shell after a prior PULL action. Returning to the
      parent Ops header shows CLEAN UP and its result instead of PULL. A fresh ops invocation has no last
      result. Preserve failure acknowledgement and activity history.
    check:
      command: grep -qF 'D5 cleanup result crosses the execute shell' tests/ops-ui.test.mjs && node --test
        tests/ops-ui.test.mjs
      expected_exit: 0
      timeout_s: 900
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a231a5-0926-7e93-bec1-465da89e089c, usage: { input: 148050, cache_read: 16352640, output: 32091 }, context_pct: 35.1 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 89eff457, its review and verifier, against the merged contract for EN-MUXHG8MVXT5C. See docs/research/router-d5-results.md for the merge SHA and verdict.

ops/agents.zsh:1062,1088 calls _ops_run through fzf execute in a new shell; ops/ops_menu.zsh:547 stores _OPS_LAST only in that shell. The parent retains its previous result.

Root-cause hypothesis before implementation: ops/agents.zsh:1062,1088 calls _ops_run through fzf execute in a new shell; ops/ops_menu.zsh:547 stores _OPS_LAST only in that shell. The parent retains its previous result. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 cleanup result crosses the execute shell" in tests/ops-ui.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

## Investigation

Hypothesis before runtime edits: the fzf execute shell updates only its own `_OPS_LAST`; the parent will still render PULL even though the child toast and activity log report CLEAN UP. Confirm with the real c binding in a separate zsh and the parent's real cache header; refute if the parent already renders CLEAN UP.

Reproduction on parent f93219030d65b57fa22872f0e795367b749ebfae: `node --test --test-name-pattern='D5 cleanup result crosses the execute shell' tests/ops-ui.test.mjs` failed in both success and failure cases: the child returned 0/3 and printed CLEAN UP, but the parent header still read `✓ PULL staging · pulled fixture`. Runtime files were unchanged. Localised to ops/agents.zsh:2112 (execute child), ops/agents.zsh:2006 (real runner call), and ops/ops_menu.zsh:853 (shell-local assignment).

Agent decision (2026-12-01, yolo): transfer the last result through a temporary file scoped to the WORKTREES viewer and import it on return. Why: this preserves the existing runner and isolates results to one viewer invocation. Alternatives: persistent activity-log lookup (rejected: could import another Ops session's result); replace execute with a parent dispatch loop (rejected: larger change to picker behavior).

Cause confirmed: `_wt_view_key clean` runs `_ops_run` in a new zsh, so its global array belongs to that child. The fix exports a temporary result-file path only during `_wt_view`, writes the six last-result fields as NUL-delimited data alongside the existing assignment, and restores the parent's array when the picker returns. An `always` block removes the file; empty/view-only invocations leave the prior result alone. A new Ops call still resets its last result.

Verification: the named regression passes both cases after the fix (3 tests, 0 failures). It drives the actual c binding in a separate fixture zsh after PULL and checks the parent cache header, child exit/toast, failure acknowledgement, both activity records, and a fresh Ops header. No live providers or model calls. `zsh -n ops/agents.zsh ops/ops_menu.zsh` passes.

Sibling search: inspected the WORKTREES dry, archive, goto, resume and fresh bindings and Ops history/help execute bindings. Only clean invokes `_ops_run` across this boundary; the others are viewers or perform actions without recording a last Ops result. No additional instance of this bug found and no found work minted. The durable lesson is pinned by the boundary regression.

Closure is proposed conditional on final-head ci-ok and merge; AC2 remains locally unset until CI supplies the evidence.

Agent decision (2026-12-02, yolo): allow 900 seconds for the unchanged full-file AC1 audit check. Why: this is the schema maximum and gives CI more time than the original 120 seconds; the slow Node 26 host run is disclosed separately. Alternatives: keep 120 seconds (rejected: the complete UI file substantially exceeds that allowance on this host); narrow the check to the new test (rejected: AC1 explicitly requires the whole Ops UI file).

Full local Node 26.14.0 check: `grep -qF 'D5 cleanup result crosses the execute shell' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs` ran 325 tests in 2057.8 seconds: 323 passed, 2 failed. The cleanup regression passed. The failures were the existing worktree-picker controlled-scheduling idle-gate assertion and its bypass negative control. Temporarily restoring both runtime files from parent f93219030d65b57fa22872f0e795367b749ebfae, running only those two cases, then restoring the fix in `finally` reproduced the negative control's `Missing expected exception` on the parent (1 pass, 1 fail). Rechecking both gate cases plus D5 with the fix passed the controlled-scheduling case and D5 but retained that same inherited negative-control failure. The remaining eight affected files passed all 259 tests without skips. CI pins Node 22; matching-runtime verification follows.

Matching CI's Node 22.23.5: D5's success/failure cases and both existing picker gate assertions passed in the focused run. Its controlled-scheduling after-hook alone failed because `/bin/ps -A` exceeded the existing two-second process-snapshot deadline; this is independent of the result handoff. A focused recheck follows. No picker assertion, timeout, or cleanup safeguard was weakened.

Agent decision (2026-12-02, yolo): verify local AC1 behavior with the real-boundary regression and matching-CI-runtime focused cases, disclose the full Node 26 run's inherited failures, and keep closure conditional on final-head CI. Why: the parent reproduces the negative-control failure, and Node 22 passes both gate assertions while this host also times out OS process snapshots. Alternatives: expand this patch into picker scheduling and process-snapshot policy (rejected: those are outside the assigned result-handoff defect); skip or weaken the existing gate assertions (rejected: that would remove their negative-control coverage).

Final focused recheck: `npx --yes --package=node@22 node --test --test-name-pattern='worktree picker refresh: controlled child scheduling preserves two real automatic generations' tests/ops-ui.test.mjs` passed including teardown (1 test, 0 failures). All three focused behaviors have now passed with CI's Node major, without modifying the inherited tests. The full-file local Node 26 command's two failures remain disclosed rather than represented as a green run.
