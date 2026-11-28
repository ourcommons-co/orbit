---
id: BF-MVKLF9YBPIA4
title: Codex seedling has no topic identity in the live-agent probe, leaving its untouched backlog worktree eligible for cleanup
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-bf-seedling-chain-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A regression using the real live-agent collector's Codex session facts and a seedling launch or saved note proves that an untouched orbit:brainstorm=<slug> backlog tree is kept by both wt clean -n and wt clean while its Codex seedling lives in the shared brainstorm space, including between turns; after the process exits, the untouched tree is eligible again. It fails against the parent runtime and passes with the fix. Tests belong in tests/ops-tooling-agent-holds.test.mjs and tests/ops-brainstorm.test.mjs."
    check:
      command: "node --test tests/ops-tooling-agent-holds.test.mjs tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "A missing, malformed or unrelated idea note cannot manufacture a live owner or grant arbitrary path ownership. Unnamed non-seedling Codex sessions do not hold every brainstorm tree; existing Claude topic holds, dirty trees and WORKTREES/dry-run agreement still work. Documentation describes the identity actually used."
    check:
      command: "node --test tests/ops-tooling-agent-holds.test.mjs tests/ops-brainstorm.test.mjs tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; changed zsh files pass zsh -n."
    check:
      command: "zsh -n ops/agents.zsh && npm test"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a172e2-9a63-78e3-b3bc-7899571768e1, usage: { input: 144965, cache_read: 7690880, output: 36411 } }
---

Found while fixing BF-MV66MYOAB4XK in program 2026-10-23-1, unit 1 of the seedling lane. The reported Claude
failure is fixed by matching AGENT records in the brainstorm space named `brainstorm: <topic>` to the topic's
backlog lock. Codex launches have no such process name, so that tie cannot protect a Codex seedling before it
touches its backlog tree. This is a provider-specific identity gap in the probe, rather than a reason to keep
every brainstorm lock permanently.

**Evidence.** `ops/brainstorm.mjs` `claudeArgs` supplies `-n brainstorm: <topic>`, while `launch`'s Codex route
supplies the note, ideas root and launch token through `ORBIT_SEEDLING_*`. In `ops/agent_holds.mjs`, `collect`
initialises `a.name` to empty, sets it from the Claude process registry only in the Claude branch, and its Codex
branch calls `codexThreads` without assigning a topic name. `format` emits that empty name in the AGENT record.
`ops/seedling.mjs` already records Provider, Session, Launch and Backlog worktree in note headers, and validates
registered brainstorm trees when reading them. A fresh Codex note has Session pending until its notification.

**Root-cause hypothesis.** Codex's seedling identity is never joined to its live AGENT record. Confirm by
collecting a Codex process/rollout fixture and its real seedling metadata, then running cleanup with that probe
output: the named-topic hold is absent. Refute if that production probe already emits a verified identity linking
the process and tree. Do not write a fake named Codex AGENT directly and call that provider coverage.

Investigate a stable process/session or launch-to-note tie, preserving the pending-session case and path safety.
Use the existing probe and hold pipeline so WORKTREES and cleanup share one verdict. Reproduce first against the
parent, test both ownership and refusal cases, and search sibling shared-space launchers. This task has no
blocking claim against the completed named-Claude cleanup regression.

## Investigation

Confirmed the hypothesis before changing runtime code on parent
`e9683c4bae6356b555ea8426c61893bcdd977265` with:
`node --test --test-name-pattern=BF-MVKLF9YBPIA4 tests/ops-tooling-agent-holds.test.mjs tests/ops-brainstorm.test.mjs`.
Both regressions failed: the collector returned an empty name instead of `brainstorm: Saved idea`, and the
cleanup dry run printed `chore/mint-brainstorm-saved-idea ... would remove` for the live Codex process.
The fixtures use the actual Codex launcher, saved metadata and root rollout; no named AGENT record is fabricated.
`ops/agent_holds.mjs:400,409,425-428` initializes the name and assigns it only in the Claude branch.
`ops/brainstorm.mjs` live-topics consumes that name, so Codex never contributes a topic hold.

Agent decision (2026-10-25, yolo): Encode the host's launch token, project, topic and backlog tree in the Codex prompt argv; validate these immutable facts against configuration and Git before naming the agent. Why: the existing process probe can identify the launch before its first notification, and editable notes cannot create, redirect or revoke ownership. Alternatives: match the note's current Launch header (rejected: reopening the same note overwrites that header while an older process can still be alive); use only the recorded Session id (rejected: fresh notes remain pending until notification); inspect process environment (rejected: the macOS ps probe did not expose even a synthetic child's launch variables); retain every brainstorm lock (rejected: abandoned untouched trees must remain eligible).

## Cause and fix

The launch had topic/backlog identity, but its only probe-visible identity was a generic Codex command. The
collector now verifies the immutable launch marker against the configured, marked shared space and the exact
registered backlog branch/topic lock, then supplies the existing `brainstorm: <topic>` AGENT name. Both WORKTREES
and cleanup consume that same topic hold. Codex headings now display the verified name. No note contents grant
ownership; no session selection from a shared folder is needed. A missing process supplies no AGENT record.

Review caught the concurrent-note case: a second launch overwrites the note's Launch header even if its tab never
opens. The named reopening regression failed with a note-header join; it now exercises immutable launch facts.

Sibling search: `ops/einstein.zsh` qualification uses the same `brainstorm.mjs command` route and inherits this
fix. `ops/einstein.mjs` discovery shares the main checkout with AGENT_SHARE, but has no per-topic brainstorm
backlog tree. The ordinary launch wrappers and review launchers have no independent shared-space backlog owner
to join. Validation found unrelated fixture-isolation work: BF-MVNSE0UZ30FA, "Ops UI landing fixture inherits
ORBIT_MAIN and loses its synthetic backlog". It fails on the parent too and passes with ORBIT_MAIN unset.
Lesson: none; the ownership invariant is captured in tests and documentation.

Local criteria: AC1 passed (80 tests), AC2 passed (114 tests), and `zsh -n ops/agents.zsh` passed. The affected
run passed 438/439 tests; the remaining existing fixture failure is recorded above, with its isolated regression
passing. AC3's full-suite evidence remains pending final-head CI; no local full-suite run was made.
