---
id: BF-MX8JTYFOVSQV
title: Skip _backlog_subscribe in _task_select on custom backlog adapters and disabled liveIndex
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23f8f-a868-7521-84e7-8359403bd748, usage: { input: 75905, cache_read: 3090432, output: 8554 }, context_pct: 18.5 }
---

Resolves GitHub Issue #198 (include `Closes #198` in the pull request body so merging auto-closes it).

Opening `Ops -> BACKLOG` (`_task_select` in `ops/backlog.zsh:135-137`) on a project with a custom backlog CLI (`ORBIT_BACKLOG_BUILTIN=0`) or `backlog.liveIndex.enabled: false` unconditionally spawns `( _backlog_subscribe "$c" "$main" ) &`, unlike `_ops_backlog_watch` in `ops/ops_menu.zsh:479` (`[[ ${ORBIT_BACKLOG_BUILTIN-1} == 1 ]] || return 0`). `backlog_view.mjs subscribe` -> `lib/backlog-state.mjs` immediately throws `shared indexing unavailable for custom backlog adapters`, writing `$c/subscriber.error` and showing a false `backlog subscriber unavailable` warning banner on every lens header.

Fix: guard `_backlog_subscribe` in `ops/backlog.zsh` (both at `_task_select` launch and/or inside `_backlog_subscribe`) so non-built-in backlog adapters (`ORBIT_BACKLOG_BUILTIN=0`) and projects with `backlog.liveIndex.enabled: false` skip spawning the subscriber without writing `subscriber.error`. Add a named regression test in `tests/ops-backlog.test.mjs` that fails before the fix and passes after it, run `zsh -n ops/backlog.zsh`, and add a `changelog.d/` fragment.

## Diagnosis and evidence

Root-cause hypothesis (before runtime changes): ops/backlog.zsh:89-93 starts the shared subscriber without checking adapter support or backlog.liveIndex.enabled. The custom-adapter rejection in lib/backlog-state.mjs:49 is consequently converted into subscriber.error by ops/backlog.zsh:97. A test observing subscribe invocation for custom and disabled configurations confirms this; no invocation would refute it.

Reproduction on unchanged parent runtime: `node --test --test-name-pattern BF-MX8JTYFOVSQV tests/ops-backlog.test.mjs` failed both custom backlog adapter and disabled liveIndex cases with `true !== false` (subscribe started); enabled and failed-enabled controls passed.

Agent decision (2026-12-04, yolo): Guard inside _backlog_subscribe using the existing config reader. Why: all callers skip unsupported subscriptions before opening cache output files. Alternatives: guard only _task_select (rejected: direct callers remain unprotected); suppress subscriber errors (rejected: hides real failures).

Confirmed cause: both unsupported cases invoked subscribe before the guard. The helper now returns before traps, worker creation or output redirection for custom adapters and explicit liveIndex false. An absent setting preserves the enabled default. Five named cases cover both skips, enabled and default-enabled starts, and a real failing worker that must still publish subscriber.error.

Sibling search: _ops_backlog_watch in ops/ops_menu.zsh already guards custom adapters, but not disabled liveIndex. Found work T-MX8K1KTF4JZD records that independent menu-watcher optimization; its readiness and backlog lint pass. The existing _backlog_live_records guard already handles custom adapters.

Local validation: zsh syntax and custom-backlog name check pass. Final `orbit test affected` selection run with `node --test` passes all 276 tests across eight selected files. AC1 marked locally; AC2 suite-green remains unset pending final-head ci-ok. Proposed task closure is conditional on CI and merge.
