---
id: T-MX8K1KTF4JZD
title: Skip the Ops menu backlog watcher when liveIndex is disabled
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A named regression proves _ops_backlog_watch starts no subscriber with backlog.liveIndex.enabled false, still starts one when enabled, and retains the custom-adapter guard; fails before the fix.
    check:
      command: zsh -n ops/ops_menu.zsh && node --test --test-name-pattern disabled-liveIndex-menu-watcher tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: tests/ops-backlog.test.mjs }
  outputs:
    - { kind: path, ref: ops/ops_menu.zsh, ac: [AC1] }
    - { kind: path, ref: tests/ops-backlog.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/ops_menu.zsh, tests/ops-backlog.test.mjs, changelog.d/t-mx8k1ktf4jzd.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a24185-216f-7f00-b76f-aa1e72cfd1e5, usage: { input: 38286, cache_read: 532864, output: 2639 }, context_pct: 10.5 }
---

Found during BF-MX8JTYFOVSQV. ops/ops_menu.zsh:467-473 guards custom adapters but launches backlog_view.mjs subscribe for disabled liveIndex. Skip the process for that intentional opt-out. Keep the fix scoped to the menu watcher; the interactive BACKLOG subscriber is handled by BF-MX8JTYFOVSQV. No dependency: these functions can be fixed independently.

Add a named disabled-liveIndex-menu-watcher test using a scratch config and an instrumented node command, asserting no subscribe invocation when disabled and invocation when enabled; retain custom-adapter coverage and test an actual subscriber failure. Run it on the parent before the fix. Existing tests matching no such name can pass early because the new regression is part of implementation; that is not implementation evidence.

## Investigation

Root-cause hypothesis (before runtime edit): `_ops_backlog_watch` at ops/ops_menu.zsh:475-480 checks only the adapter, so disabled liveIndex still reaches subscribe. Confirmed if the scratch-config disabled case records a subscribe call while enabled/custom/failure controls behave correctly; refuted if disabled already skips it.

Parent reproduction: `node --test --test-name-pattern disabled-liveIndex-menu-watcher tests/ops-backlog.test.mjs` against unchanged parent runtime: 4 pass, 1 fails (disabled: true !== false for subscribe marker). Earlier fixture setup attempts were corrected before this reproduction. The missing config check is confirmed; mirror the existing `_backlog_subscribe` check before waiting for the cache.

Sibling search: ops/backlog.zsh already guards disabled liveIndex (BF-MX8JTYFOVSQV); no additional unguarded subscriber caller found in nearby shell code. No new found work.

Agent decision (2026-12-05, yolo): Reuse the interactive subscriber's explicit-false config guard in the menu watcher. Why: preserves default behavior with the smallest scoped change. Alternatives: change backlog_view subscribe globally (rejected: expands scope); disable all menu watchers (rejected: breaks enabled subscriptions).

Validation: the final scratch fixture includes a git root and the configured CLI file so config validation succeeds. Rechecked that exact final regression against parent 3341eee65bbdc6815f6baf98eca9b6d700181467: only disabled fails, four controls pass. With the fix restored, zsh syntax and all five named cases pass. AC2 stays locally unset; proposed closure is conditional on final-head ci-ok and merge.
