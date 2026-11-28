---
id: BF-MWTYRYXVW1II
title: Refuse dispatch takeover when the worktree owner query fails
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-24
origin: { by: agent, via: drain, drain: en-mwszhbcbgl0t }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named regression with a fixture PATH owner query exiting 7 proves real _wt_take refuses before reserving, preserves the diagnostic and a fresh launch lock, and launches no provider; fail it on the parent before fixing. Successful unlocked, ended-session and expired-launch reads retain their behavior."
    check:
      command: node --test tests/autonomy-flags.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: A one-bullet changelog fragment explains the dispatch refusal after an unreadable owner query.
    check:
      command: test -f changelog.d/bf-mwtyryxvw1ii.md
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: tests/autonomy-flags.test.mjs }
  outputs:
    - { kind: interface, ref: "_wt_take refuses a failed ownership query", ac: [AC1] }
    - { kind: doc, ref: changelog.d/bf-mwtyryxvw1ii.md, ac: [AC3] }
  effects:
    writes: [ops/agents.zsh, tests/autonomy-flags.test.mjs, changelog.d/bf-mwtyryxvw1ii.md, backlog/bf-mwtyryxvw1ii.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a20b13-afc4-7e41-b833-f2b8cb26c736, usage: { input: 71064, cache_read: 755840, output: 4713 }, context_pct: 28.3 }
---

The sibling _wt_take caller ignores a failed _wt_owner query and can replace a live launch lock through its --takeover retry. Refuse on failed ownership evidence before reserving; preserve the diagnostic and existing successful takeover behavior.

## Evidence and scope

Found during BF-MWT98AZAU16Q's sibling search in the adopting-project launch guards drain.
`ops/agents.zsh` `_wt_take` assigns `ownership=$(_wt_owner "$dir")` without checking status. A failed read bypasses
its fresh-launch refusal; the normal reservation refuses the live launch, then the unconditional `--takeover`
retry replaces it. A scratch fixture using real `_wt_take`, a temporary adopted repository and linked worktree,
empty fixture processes and `_wt_owner` returning 7 confirmed exit 0 and replacement of a fresh
`orbit:launch=<now>` lock. No provider was launched. `_wt_take --check` already refuses the empty result.
The interactive guard fix deliberately leaves this caller for separate work.

## How and tests that prove it

Follow the bugfix kind: reproduce with a PATH executable failure stub and real reservation caller on the parent,
record one root-cause hypothesis with confirmation/refutation evidence, consult the routed design map, then fix
the smallest cause. Retain the named regression and assert stderr, failure status, unchanged live lock and no
reservation/provider calls. Cover both `--check` and mutation paths, successful owner reads and expired-lock
recovery. Search sibling callers without expanding scope. Run affected tests and zsh syntax locally; use CI for
suite-green. Record confirmed cause and final-head CI evidence with the change.

## Root-cause hypothesis and reproduction

Hypothesis (before the fix): `ops/agents.zsh:2585` discards `_wt_owner`'s failed exit status, so an empty
ownership value bypasses the fresh-launch refusal and reaches both real reservation attempts, including
`--takeover`. Confirmation requires an owner executable exiting 7 followed by two reserve calls and a
replaced fresh lock; an early nonzero return with the original lock would refute it.

Confirmed on parent `52322220819a9f8225b840cb5c9fcc12244d6fe1`, with only the regression added:
`node --test --test-name-pattern='failed PATH owner query' tests/autonomy-flags.test.mjs` exited 1.
The named regression's mutation, Codex and Mirror cases returned 0 instead of 7, logged `owner`, `reserve`,
`reserve`, and replaced the fresh launch lock. The check-only case returned 1 instead of preserving 7.
The PATH stub delegates reservation to the real executable, uses empty fixture process evidence, and emits
`fixture-owner-unreadable`; the provider is a fixture executable only.

## Fix and sibling review

The owner assignment now returns immediately on failure, preserving its status and stderr before live-agent
checks or either reservation call. Successful reads still use the existing hold checks and reservation retry.
The regression asserts status 7, the diagnostic, the unchanged fresh lock, only an owner query, and no fixture
provider call for mutation, check-only, Codex and Mirror modes. Successful-read cases cover check-only and
mutation for unlocked, ended-session, expired-launch and fresh-launch worktrees.

Sibling search: `rg -n '_wt_owner|worktree-owner.mjs.*owner' ops plugin lib --glob '!*.md'` found the already
protected `_agent_reserve` and cleanup's explicit `(launch|)` refusal on empty ownership. No further instance
of the reported failure-to-takeover pattern was found; no found work was minted.

Agent decision (2026-11-24, yolo): propagate the original owner-query status at the assignment, matching `_agent_reserve`. Why: this stops both reservation paths while retaining the diagnostic and successful recovery. Alternatives: normalize every failure to status 1 (rejected: loses the original query status); change the takeover retry (rejected: changes successful recovery without fixing the missing ownership evidence).

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when worktree ownership queries failed in dispatch takeover"; "Prefer executable failure injection over function stubs when testing shell callers of ownership queries"; "Prefer propagating query failure at the caller over changing reservation retries when ownership evidence is unavailable"; "Prefer refusing takeover over treating failed ownership evidence as an unlocked worktree"
- PH10A506ADA9AC563F14E6-S1-SAME_SESSION_RELOCK_AND_LIVE_PID_REFUSAL: applied: ops/agents.zsh retains successful-read hold and reservation checks; the regression protects existing launch ownership.
- SEAG-13B-STUBBING_APPROPRIATE_USE: applied: tests/autonomy-flags.test.mjs stubs only the owner-query failure and delegates reservation to the real executable.
- HFDP-10-SIGNAL_INVALID_ACTIONS_EXPLICITLY: applied: _wt_take returns a failed query's status before dependent reservation calls.
- none found (reliability-and-operations): "Prefer refusing takeover over treating failed ownership evidence as an unlocked worktree"

## Validation

Parent regression failed as recorded above. Local checks and final-head CI evidence are recorded with the pull
request; AC2 stays locally unset and closure is conditional on the final head's ci-ok passing and merge.

Lesson: none. The violated invariant is captured by the retained regression and guard.
