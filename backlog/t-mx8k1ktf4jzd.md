---
id: T-MX8K1KTF4JZD
title: Skip the Ops menu backlog watcher when liveIndex is disabled
type: BF
status: TODO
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
---

Found during BF-MX8JTYFOVSQV. ops/ops_menu.zsh:467-473 guards custom adapters but launches backlog_view.mjs subscribe for disabled liveIndex. Skip the process for that intentional opt-out. Keep the fix scoped to the menu watcher; the interactive BACKLOG subscriber is handled by BF-MX8JTYFOVSQV. No dependency: these functions can be fixed independently.

Add a named disabled-liveIndex-menu-watcher test using a scratch config and an instrumented node command, asserting no subscribe invocation when disabled and invocation when enabled; retain custom-adapter coverage and test an actual subscriber failure. Run it on the parent before the fix. Existing tests matching no such name can pass early because the new regression is part of implementation; that is not implementation evidence.
