---
id: BF-MXDBPXVUA1IA
title: Exclude HOME-isolated Antigravity on Socrates-panel tasks and hold open-PR write overlaps in drain
type: BF
status: TODO
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "On an activated Router fixture (verifying profileReadiness does not overwrite the exclusion), requiresSocratesPanel, practicalInput, and pinnedProfileReady exclude antigravity profiles with profile-unavailable for type: RS tasks when socrates.researchPanel !== false (such as T-MXAB57HOVOLK) and for tasks with covers: adversarial-review, selecting opus-high (or eligible claude/codex preserving operator HOME) under --provider auto and refusing --provider antigravity --profile <id>, while keeping antigravity eligible for non-RS check-only tasks (e.g. socrates.mjs panel check without RS or adversarial-review) and when socrates.researchPanel: false."
    check:
      command: node --test --test-name-pattern "Socrates panel tasks exclude HOME-isolated Antigravity" tests/router-practical.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: inFlightWriteEntries and the ops/drain.mjs launch and --check gates hold overlapping spec.effects.writes and BARRIER_FILES tasks (including two different barrier files and spec-less waiting-pr holders) while a predecessor PR is open in waiting-pr, retry (allowing the owning task itself to retry), or blocked (excluding heldByBlockedPr from alive so the drain terminates cleanly instead of spinning when only blocked open-PR holds remain), while allowing disjoint tasks to pipeline and releasing after merge.
    check:
      command: node --test --test-name-pattern "inFlightWriteEntries holds open-PR overlaps" tests/drain-hardening.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: lib/router/characterization.mjs
    - kind: path
      ref: lib/router/practical.mjs
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: ops/drain.mjs
    - kind: path
      ref: lib/task-readiness.mjs
  outputs:
    - kind: path
      ref: lib/router/characterization.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/router/practical.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/dispatch_headless.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/drain.mjs
      ac:
        - AC2
  effects:
    writes:
      - lib/router/characterization.mjs
      - lib/router/practical.mjs
      - ops/dispatch_headless.mjs
      - ops/drain.mjs
      - tests/router-practical.test.mjs
      - tests/drain-hardening.test.mjs
    changes:
      - run-log
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Operator decision (2026-12-08): Mint the control-plane BF excluding HOME-isolated Antigravity workers on Socrates-panel tasks and holding open-PR write overlaps in orbit drain. Why: T-MXAB57HOVOLK attempt 1 routed to neon-sub-xhigh under HOME=/Users/someone/.orbit/router/workers/google-sub where ops/socrates.mjs panel cannot authenticate multi-vendor seats, exiting 0 and halting the Bugbash drain via recovery-held, while ops/drain.mjs:2009-2015 checks write_overlap only against live/launching PIDs and releases writes across open unmerged PRs. Alternatives: pass operator HOME into unattended Antigravity workers (rejected: breaks the workerHomeProblem credential isolation boundary in lib/antigravity-adapter.mjs:211,238-240); add manual depends_on edges onto every pair of tasks sharing files across every future drain (rejected: brittle and still leaves unguarded drains exposed to open-PR branch races).

Agent decision (2026-12-08, yolo): key requiresSocratesPanel strictly on structured task metadata (type === 'RS' with socrates.researchPanel !== false, or covers containing adversarial-review), append Antigravity exclusions after profileReadiness in practicalInput plus pinnedProfileReady, and track open-PR write holds across waiting-pr/retry/blocked states in ops/drain.mjs within one cohesive PR. Why: 3-seat Socrates panel review verified that practical.mjs:24 overwrites earlier profileExclusions assignments, shell regexes false-positive on panel check, pinnedProfileReady bypasses practicalInput, empty-write entries in liveWrites break spec-less barrier_serialization, and AGENTS.md favors one cohesive PR over double High-tier CI cycles. Alternatives: match socrates CLI strings with a shell regex in check.command (rejected: false-positives on local panel check/tally/profiles); split Router and drain helpers into two separate High-tier BF PRs (rejected: doubles CI and seat-review cost contrary to AGENTS.md).

## Exact Implementation Scope
1. **Structured `requiresSocratesPanel` predicate (`lib/router/characterization.mjs`):**
   - Export `requiresSocratesPanel(task, { researchPanel = true } = {})`: returns `true` when `(task?.type === 'RS' && researchPanel !== false)` or when any criterion `a` in `task?.acceptance_criteria` has `[a?.covers].flat().map(String).includes('adversarial-review')`. Do not regex-match `check.command` so check-only tasks (`socrates.mjs panel check`) never false-positive.
2. **Append Antigravity panel exclusion after `profileReadiness` and refuse pinned `--profile` (`lib/router/practical.mjs`, `ops/dispatch_headless.mjs`):**
   - In `practicalInput` (`lib/router/practical.mjs:14-29`), resolve `researchPanel` from `context.researchPanel` (defaulting via `optionalProject(main)?.socrates?.researchPanel !== false` from `plugin/lib/config.mjs:907` inside a `try/catch` fallback to `true`). After `input.ctx.profileExclusions` is populated (including `profileReadiness` inside `if (activation)` at line 24) and before `eligibility()` filters `work.eligible_classes` at line 27, append `(input.ctx.profileExclusions[p.id] ??= []).push('requires operator HOME for multi-provider Socrates panel review; Antigravity isolates worker HOME')` for every `PROFILES` entry with `p.harness === 'antigravity'` when `requiresSocratesPanel(task, { researchPanel })` is true.
   - In `pinnedProfileReady` (`ops/dispatch_headless.mjs:323-360,489,1000`), accept optional `task` (resolved via `mainRow` when `task` is passed from `launch()` or `profile-ready --task <id>`) and throw an explicit refusal when `provider === 'antigravity'` and `requiresSocratesPanel(taskRow, { researchPanel })` holds.
3. **Open-PR write serialization, barrier preservation, and deadlock-free termination (`ops/drain.mjs`):**
   - Export pure helper `inFlightWriteEntries({ attemptsRows = [], states = new Map(), ledgerAll = [], excludeTask = null } = {})`:
     - Collect active task IDs from `attemptsRows` (`a.outcome === 'live' || a.outcome === 'launching'`) and `states.values()` (`s.state === 'waiting-pr' || ((s.state === 'retry' || s.state === 'blocked') && Array.isArray(s.prs) && s.prs.length > 0)`), deduplicated and excluding `excludeTask` (so a `retry` task never blocks its own continuation).
     - Populate `liveWrites` strictly for active tasks with non-empty `spec.effects.writes` (`writes.length > 0`) while returning `liveCount: activeIds.size` so `lib/task-readiness.mjs:176-180` (`liveTouchesBarrier || (liveCount > 0 && liveWrites.length === 0)`) continues serializing spec-less `waiting-pr` holders and distinct barrier files.
     - Return `blockedPrTasks` (active IDs whose state is `'blocked'` with open `prs`). In `ops/drain.mjs:2008-2018`, when `checkWellScoped` defers `task` and all conflicting holders belong to `blockedPrTasks` (no `live`/`launching`/`waiting-pr`/`retry` holder), add `task` to a per-tick `heldByBlockedPr` set and exclude `heldByBlockedPr` from `alive` at `ops/drain.mjs:2060` (recording the hold reason in `states.json`), preventing both unmerged-PR write races and infinite idle tick loops. Filter `would launch` in `check()` (`ops/drain.mjs:1650-1657`) with the same `inFlightWriteEntries` check.
4. **Tests (`tests/router-practical.test.mjs`, `tests/drain-hardening.test.mjs`):**
   - Add named test `Socrates panel tasks exclude HOME-isolated Antigravity` covering an activated Router fixture on `T-MXAB57HOVOLK`-shaped `RS` tasks, `covers: adversarial-review`, `pinnedProfileReady` refusal, `socrates.researchPanel: false`, and check-only negative cases.
   - Add named test `inFlightWriteEntries holds open-PR overlaps` covering `waiting-pr`, `retry` self-allowance vs sibling hold, `blocked` open-PR termination without `alive` spin, distinct `BARRIER_FILES`, spec-less `waiting-pr` barrier serialization, disjoint pipelining, and post-merge release.
