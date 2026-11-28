---
id: T-MVUELNERO5EX
title: Seedling tab title shows landing and merge queued instead of exited
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [T-MVUELNBCFJ6L]
blocked_reason: null
created: 2026-10-30
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-30-when-seedling-or-brainstom-session-exits-it-is-s.md", session: cdd4435c-108c-49e6-990d-bfb37bd023f3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In a seedling tab whose agent has exited, the tab watcher (`ops/tab_status.mjs watch`) titles the tab `📤 landing…` while the landing status record from T-MVUELNBCFJ6L says landing, `📤 merge queued · PR #<n>` once it says merge-queued, and `📤 not landed` when it says failed, never `○ exited` before landing ends. When the pull request merges, the title shows done and the watcher says \"has been merged\" once. A seedling with no backlog changes shows exited as today."
    check:
      command: "grep -q \"seedling landing title\" tests/ops-ui.test.mjs && node --test --test-name-pattern 'seedling landing title' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A missing, unreadable or malformed landing status record falls back to today's titles (exited, then not landed from NOT LANDED's detector) and never throws in the watcher."
    check:
      command: "grep -q \"seedling landing title: bad record\" tests/ops-ui.test.mjs && node --test --test-name-pattern 'seedling landing title: bad record' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "The header of `ops/tab_status.mjs` and the tab-title section of docs/OPS-MENU.md describe the landing and merge-queued titles of a seedling tab."
    check:
      command: "grep -q 'merge queued' ops/tab_status.mjs && grep -q 'merge queued' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18c08-2410-7d01-919d-f7cc40a712c8, usage: { input: 109786, cache_read: 2411264, output: 20453 } }
---

In the operator's screenshot (2026-10-30 14:04:15), a Codex seedling tab read `○ exited` while its host step was
still committing, pushing and opening PR #953. The watcher (`ops/tab_status.mjs`) follows the agent process, and the
not-landed title (`landingNote`, ~line 162) applies only when the tab's cwd is a `chore/mint-*` worktree. A seedling
tab's cwd is the read-only brainstorm sandbox, so its title goes straight to exited once the agent quits, even though
landing has not finished.

Operator decision (2026-10-30): agreed that the PR waiting on GitHub is fine. Closing the tab must be proven safe by a test at the point the tab says so, and the terminal shows a confirmation that it is OK to close.
Operator decision (2026-10-30): landing survives the tab closing. It finishes on its own and logs to the Orbit state folder; the tab shows step-by-step progress and then "✓ Safe to close this tab. PR #N lands on its own.", and the tab title goes `📤 landing…` → `📤 merge queued · PR #N`. Considered and not chosen: warning on close (Ghostty's confirm, which may not fire for a precmd-launched command), and progress only (relying on NOT LANDED to recover). Why: closing a tab should never be able to strand a PR, and no warning is needed when nothing can break.

Read the landing status record that T-MVUELNBCFJ6L writes (its location is documented there). The watcher must learn
which record belongs to its tab, for example from an argument `agents.zsh` or `brainstorm.mjs` passes at launch, not
by guessing from the cwd. Keep gh polling at the existing OPS_TAB_LANDING_MS cadence once the merge is queued, and reuse
the existing merged cue (NF-MVFZLFHGDP7F). Tests use the fake session and title sources `tests/ops-ui.test.mjs`
already uses for the "mint not landed" case.

Agent decision (2026-10-30, yolo): pass the stable status path and canonical backlog worktree from the seedling launcher to the watcher, read local records at the session polling interval, and retain the existing GitHub interval and NOT LANDED fallback. Why: the sandbox cwd cannot identify its backlog, and the fallback bridges agent exit before the host writes its first record. Alternatives: infer the backlog from the sandbox cwd (rejected: several seedlings share it); poll GitHub on every local refresh (rejected: it spends the shared API quota without improving local progress).

The watcher ignores records from another worktree or before its launch, preserves no-change exits, and reuses
the merged speech cue. Tests exercise both providers, the startup handoff, failed landing and retry, queued
merge cadence, malformed/unreadable/missing records, stale identities and the legacy landing detector.
The detached landing worker and its safe-to-close confirmation remain covered by T-MVUELNBCFJ6L's signal tests.

Lesson: none. The status identity and fallback contracts are documented and covered by regressions.
