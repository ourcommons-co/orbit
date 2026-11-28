---
id: BF-MWT98AZAU16Q
title: Refuse an interactive launch when its worktree owner cannot be read
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: agent, via: drain, drain: en-mwszhbcbgl0t }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a fixture PATH node whose worktree-owner.mjs owner query exits 7 with a stderr marker, the named test 'an unreadable owner refuses an interactive launch' proves _agent_reserve and the Claude/Codex wrappers return nonzero, include the marker, reserve nothing and launch no provider. Run it against the parent once to prove it fails; successful owner reads, foreign locks, main checkout and AGENT_SHARE=1 retain their existing behavior."
    check:
      command: "node --test tests/autonomy-flags.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "A one-bullet changelog fragment describes the refusal and existing AGENT_SHARE=1 override at the next orbit update."
    check:
      command: test -f changelog.d/bf-mwt98azau16q.md
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: tests/autonomy-flags.test.mjs }
  outputs:
    - { kind: interface, ref: "_agent_reserve refuses failed ownership reads before launch", ac: [AC1] }
    - { kind: doc, ref: changelog.d/bf-mwt98azau16q.md, ac: [AC3] }
  effects:
    writes: [ops/agents.zsh, tests/autonomy-flags.test.mjs, changelog.d/bf-mwt98azau16q.md, backlog/bf-mwt98azau16q.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a20af9-12b3-7253-9c60-d3eda50ed4ee, usage: { input: 75562, cache_read: 990848, output: 6296 }, context_pct: 34.9 }
---

In ops/agents.zsh, _wt_owner discards stderr and _agent_reserve treats its empty failed result as a reason to skip reservation and return success. A linked-worktree launch can therefore proceed without checking a live launch lock when the ownership read fails. Preserve the cause and refuse that launch while retaining the intentional main-checkout and foreign-lock skips.


## Evidence and scope

Found while auditing BF-MWAO0WXAS31V's neighboring stderr suppressions. `_agent_reserve` tests `_wt_owner`'s stdout against `(unlocked|session|launch)` and returns 0 for everything else without checking its exit status. `_wt_owner` redirects the actual node query's stderr to `/dev/null`. A scratch linked-worktree probe using the real `_agent_reserve` with `_wt_owner` returning 7 printed `launch-would-proceed` after `_agent_reserve && print launch-would-proceed`; no provider was launched. This is separate from BF-MWAO0WXAS31V's commit, roots, session and backlog reads and fits the drain's adopting-project launch guards scope.

## How and tests that prove it

Reproduce first with a PATH executable stub for the ownership query, then record the cause and consult the routed design map before changing the guard. Use the real reservation and wrapper callers in `tests/autonomy-flags.test.mjs`, and only fixture providers and processes. Assert the failed query's status and diagnostic and absence of provider calls; also cover successful owner reads and the intentional skips. Run the named regression once on the parent, then the affected files and local syntax checks after the fix. Search sibling ownership callers without expanding this task; record confirmed root cause and final-head CI evidence with the change. Follow the bugfix kind's required regression and failure-mode checks.

## Reproduction and root-cause hypothesis

Parent: `ad477d0534b4653e49518d7c0c2523f6ff885c7c`. Before changing production code,
`node --test --test-name-pattern='an unreadable owner refuses an interactive launch' tests/autonomy-flags.test.mjs`
failed (exit 1): the PATH node stub exited 7; `_wt_owner` returned 7 but lost its stderr marker;
`_agent_reserve` returned 0 instead of 7; both real wrappers returned 0 instead of 1 and invoked fixture providers.
The override subcase also observed those earlier unwanted provider calls.

Hypothesis before the fix: `ops/agents.zsh:2574` suppresses the owner's diagnostic, and line 2643 tests only its
stdout, so a failed empty query is mistaken for an intentional skip. Capturing the query result separately,
returning its failure before classifying the owner, and preserving stderr should stop reservation and provider
launch. Confirmation: the same regression returns 7 from the helper/reservation and nonzero from both wrappers,
retains the marker, and records no reservation/provider calls; successful reads and intentional skips still pass.
Refutation: any failed read still reaches a reservation or provider, or a successful skip starts refusing.

## Confirmed cause and implementation

The parent regression confirmed the hypothesis: the failed query's empty stdout reached the skip branch,
while its exit status was ignored and its stderr discarded. `_wt_owner` now preserves stderr; `_agent_reserve`
assigns the owner separately and immediately returns the failed query's status before considering skip kinds.
No reservation is attempted on failure. Wrapper exit status remains 1, as its existing caller contract requires.
All 18 tests in `tests/autonomy-flags.test.mjs` pass after the fix, including the named regression, successful
owner reads, foreign locks, main checkout, and AGENT_SHARE bypass even when ownership cannot be read.
`zsh -n ops/agents.zsh`, `node --check tests/autonomy-flags.test.mjs` and the fragment existence check pass.

## Agent decisions

Agent decision (2026-11-24, yolo): preserve the query status directly at _agent_reserve and keep existing wrapper status 1. Why: the smallest change distinguishes failed evidence from a successful skip without changing caller contracts. Alternatives: map all helper failures to 1 (rejected: loses the query status); change ownership/reservation policy in the Node helper (rejected: the confirmed defect is in the shell caller).

## Sibling search and found work

Searched `_wt_owner` and direct owner-query callers across ops, plugin and tests. Cleanup explicitly keeps a
launch lock on empty ownership output (covered by tests/ops-tooling.test.mjs). `_wt_take` ignores the query
status and retries reservation with --takeover; a scratch fixture confirmed it replaced a fresh launch lock
when the owner query failed with 7, without launching any provider. Minted BF-MWTYRYXVW1II, Refuse dispatch
takeover when the worktree owner query fails, within this drain's launch-guard scope; no sibling code changed.

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when ops/agents.zsh worktree ownership launch guards ignored failed queries"; "Prefer executable boundary failure fixtures and real callers when verifying launch refusal"; "Prefer checking query exit status before classifying output when preserving intentional guard skips"; "Prefer refusing launch and preserving diagnostics when an ownership query fails"
- PH8C8F549C46757FDD377F-S1-OPS_RESOURCE_UNDOES_FIXTURE_STUBS: not applicable: these direct wrapper tests do not enter the Ops loop that re-sources helpers; fixture provider executables are already on PATH.
- SDAE-18-BUSINESS_RULE_TEST_SET: applied: autonomy-flags tests assert refusal without reservations or provider calls alongside allowed owner states and explicit sharing.
- HFDP-10-SIGNAL_INVALID_ACTIONS_EXPLICITLY: applied: _agent_reserve checks the owner query status before any dependent reservation or launch.
- RI-S001-FAULT_TOLERANCE_VS_LET_CRASH: applied: failed ownership evidence aborts this launch with the original diagnostic rather than continuing without a reservation.

## Validation and closure

Local AC1 and AC3 passed. AC2 remains locally unset pending final-head ci-ok, recorded in the PR body without
an evidence-only commit. Proposed task closure is conditional on that CI result and merge.

Lesson: none; the violated invariant is captured by the regression and guard.
