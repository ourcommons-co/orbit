---
id: BF-MX8JTYFOVSQV
title: Skip _backlog_subscribe in _task_select on custom backlog adapters and disabled liveIndex
type: BF
status: TODO
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: With ORBIT_BACKLOG_BUILTIN=0 (a custom backlog CLI) or backlog.liveIndex.enabled false, _task_select / _backlog_subscribe in ops/backlog.zsh does not start backlog_view.mjs subscribe or write subscriber.error, while built-in backlogs with liveIndex enabled still start the subscriber as before; zsh -n ops/backlog.zsh and a named regression in tests/ops-backlog.test.mjs pass (failing before the fix).
    check:
      command: zsh -n ops/backlog.zsh && grep -q "custom backlog" tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence, and the PR body includes Closes #198."
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/backlog.zsh
    - kind: path
      ref: ops/ops_menu.zsh
    - kind: path
      ref: tests/ops-backlog.test.mjs
  outputs:
    - kind: path
      ref: ops/backlog.zsh
      ac:
        - AC1
    - kind: path
      ref: tests/ops-backlog.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/backlog.zsh
      - tests/ops-backlog.test.mjs
      - changelog.d/*.md
    changes:
      - ops-view
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: standard
  consequence: low
  complexity: small
---

Resolves GitHub Issue #198 (include `Closes #198` in the pull request body so merging auto-closes it).

Opening `Ops -> BACKLOG` (`_task_select` in `ops/backlog.zsh:135-137`) on a project with a custom backlog CLI (`ORBIT_BACKLOG_BUILTIN=0`) or `backlog.liveIndex.enabled: false` unconditionally spawns `( _backlog_subscribe "$c" "$main" ) &`, unlike `_ops_backlog_watch` in `ops/ops_menu.zsh:479` (`[[ ${ORBIT_BACKLOG_BUILTIN-1} == 1 ]] || return 0`). `backlog_view.mjs subscribe` -> `lib/backlog-state.mjs` immediately throws `shared indexing unavailable for custom backlog adapters`, writing `$c/subscriber.error` and showing a false `backlog subscriber unavailable` warning banner on every lens header.

Fix: guard `_backlog_subscribe` in `ops/backlog.zsh` (both at `_task_select` launch and/or inside `_backlog_subscribe`) so non-built-in backlog adapters (`ORBIT_BACKLOG_BUILTIN=0`) and projects with `backlog.liveIndex.enabled: false` skip spawning the subscriber without writing `subscriber.error`. Add a named regression test in `tests/ops-backlog.test.mjs` that fails before the fix and passes after it, run `zsh -n ops/backlog.zsh`, and add a `changelog.d/` fragment.
