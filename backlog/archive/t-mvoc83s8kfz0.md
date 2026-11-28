---
id: T-MVOC83S8KFZ0
title: Prevent slow worktree picker refreshes from being cancelled by idle timer ticks
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled real-fzf PTY regression proves that a worktree-list producer delayed beyond the idle polling interval completes and publishes repeated refreshed rows. Record the parent failure before fixing, preserve selection tracking, manual ctrl-r refresh, Escape return and terminal restoration.
    check:
      command: 'node --test --test-name-pattern="worktree picker refresh:" tests/ops-ui.test.mjs tests/ops-tooling.test.mjs'
      expected_exit: 0
  - id: AC2
    done: true
    text: A failed or suppressed worktree refresh has an explicit missing-row diagnostic, and Escape during refresh does not create a worktree or launch an agent. Keep isolated HOME and service stubs; do not mask cancellation with retries or longer polling/deadlines.
    check:
      command: 'node --test --test-name-pattern="worktree picker refresh:" tests/ops-ui.test.mjs tests/ops-tooling.test.mjs'
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17514-0309-7722-ab38-b138bbc0d1f7, usage: { input: 141647, cache_read: 5787520, output: 22476 } }
---

Found during T-MVOB5NZW6RXH's sibling search. `ops/agents.zsh:350-361` builds
`reload="reload-sync(source .../agents.zsh; _wt_list)"`, then emits that reload from
`every($_WT_PICK_REFRESH):bg-transform` whenever `FZF_IDLE_TIME >= 3`. The background transform
gates on keyboard idleness, not producer completion. `_WT_PICK_REFRESH` is ten seconds in production.
This appears to leave the same timer cancellation reachable when worktree enumeration exceeds that
interval; unlike TOKENS/LOAD, this producer has not yet been traced under a controlled delay.

Trace before choosing a fix. Start with the worktree picker wiring tests in `tests/ops-tooling.test.mjs`
and the sibling real-fzf PTY helpers used by `tests/ops-ui.test.mjs`. Keep the real `_wt_list` path,
fixture repositories and service isolation. Prove a delayed publication case red on the parent,
then apply the smallest lifecycle fix supported by its trace. Exercise ctrl-r while a refresh is
pending and preserve `--track --id-nth=1`, idle gating and cancellation without selection side effects.

Tests that prove it (bugfix): named `worktree picker refresh:` delayed-publication regression beside
the existing picker cases; a failed/suppressed refresh control with a useful diagnostic; explicit
Escape and terminal-restoration assertions. Suite evidence comes from final PR-head CI. No template changes.

Agent decision (2026-10-26, yolo): capture the worktree picker timer as separate found work. Why: its idle-gated background transform and shell producer need their own controlled trace. Alternatives: expand the TOKENS/LOAD fix (rejected: adds another producer and selection lifecycle); assume background transform prevents cancellation (rejected: it emits reload-sync without a completion gate).

## Investigation

Parent: `1c15bc06c399ea3bac53fce040876f55aa3527c3`, fzf 0.74.4, macOS.
Before any production change, ran
`node --test --test-name-pattern="worktree picker refresh:" tests/ops-ui.test.mjs tests/ops-tooling.test.mjs`:
exit 1, `PTY deadline before all keys were sent; awaiting 'WT_GENERATION_2'`.
The real `_wt_list` fixture delays `git worktree list --porcelain` by 600 ms against a 200 ms
poll, with the real three-second idle gate. After filtering to a not-yet-present commit subject,
the trace showed initial generation 0 starting/completing, then generations 1–27 starting about
200 ms apart with no reload completion. No production files had changed.

Root-cause hypothesis: `ops/agents.zsh:353-361` emits another `reload-sync` while enumeration
is pending. With no matching row, fzf has no tracking key to block timer actions, so each idle
tick cancels the preceding producer. A selected row masked this in the first probe: fzf blocks
most actions during tracked reloads. Confirmation requires the same original producer PID to
complete and publish on repeated loads after gating refresh until `load`; another incomplete
start sequence would refute it. Instrumentation detaches its Node descriptors from the tty;
real shell row builders, git repositories, HOME isolation and service stubs remain intact.

Design-map consultation: routed domains are testing-and-verification, code-design-and-refactoring,
and reliability-and-operations (no explicit domain tags or routing overrides). The configured CLI
was used because MCP has no project map configured. Each domain search refused to retrieve because
the live map has invalid RFC PROCEDURE labels; no directives were applied and no validation bypass
was attempted. Queries and project-map results are recorded in the PR body.

Agent decision (2026-10-26, yolo): suspend timer and ctrl-r triggers during initial loading and each refresh, then restore them on fzf's load event. Why: the no-match trace proves overlapping reloads cancel enumeration, and the same lifecycle gate already protects sibling views. Alternatives: increase the poll interval (rejected: any slower enumeration can still starve); rely on tracking to block timer events (rejected: a filter with no matching row has no tracking key).

The fix confirms the hypothesis: generation 0 and repeated generations 1 and 2 each start and
complete with the same producer PID; both refreshed commit subjects are visible in real fzf.
The trigger gate covers initial loading and manual ctrl-r as well as idle ticks. Pending ctrl-r
cannot replace enumeration and works again after publication. The fixture changes actual commit
subjects and activity ordering, so selection tracking is checked against a reordered real list.
Escape during enumeration creates no worktree and calls no task/agent action. The PTY compares
terminal attributes on return (excluding macOS's transient PENDIN bit, which is not a mode).
A suppressed refresh still fails with its expected missing-row diagnostic at the existing deadline.

Project-map entries read: PH6F1EBF693DC3EFFA392F-S1-NODE_PRODUCER_RESTORES_TERMINAL_MODES
applied to fixture instrumentation descriptors and raw/restore assertions;
PHAAC5B4F3A74C59E5F6D6-S1-RE_SOURCE_RESTORES_REAL_PROBE applied by keeping service isolation
in PATH stubs across reload shells, while caller-only action sentinels remain in the picker shell.
The design corpus validation issue is already tracked as T-MVM8EKSDADNQ.

Sibling search: TOKENS, LOAD and MERGE QUEUE already gate their timers; other ordinary reloads are
explicit actions. PROGRAMS and run history use changed-file probes, but repeated log churn can
still emit another reload while rows are pending: captured for its own trace as T-MVODSS4IW5J8.

Lesson: none (the invariant belongs in the regression tests).

Review follow-up hypothesis, before changing the gate: unbinding future timer events does not
invalidate a `bg-transform` callback already running. A timer-shell barrier that begins a manual
ctrl-r reload before releasing that callback reproduced a second cancellation: generation 1
started (PID 88741), then generation 2 started 214 ms later (PID 88850) and completed while
generation 1 never did. Explicitly cancelling background callbacks before reload should leave
the manual producer as the sole owner. The barrier regression must retain generation 1 publication;
if it still starts generation 2 first, that hypothesis is refuted.

The eight-case run also exposed an Escape ordering: rows 1 and 2 had published, but a subsequent
tracked refresh began before the single Escape reached fzf, and the picker stayed open. fzf
0.74.4's track-blocked action handler consumes `abort` to unblock tracking without executing it.
Hypothesis before the cancellation change: explicitly untracking before abort will make one Escape
return even with a selected row and an in-flight producer, without accepting any selection. Add a
controlled test sending Escape after enumeration starts while a row is tracked; a completed reload
or absent PICKER_RETURNED after that key would refute the fix.

The integrated callback-barrier test failed before `bg-cancel`, awaiting WT_GENERATION_1: the
manual generation 1 was replaced 179 ms later. It now completes. The tracked-Escape test also
failed before the explicit Escape binding: one Escape was sent during generation 1, but fzf
stayed open and completed generations 1–5. `esc:untrack-current+abort` releases the block before
aborting, with no accepted selection. Tracking remains enabled throughout ordinary navigation
and reloads. Both cases retain the same PTY bounds and real producer path.

Agent decision (2026-10-26, yolo): cancel pending background callbacks when taking refresh ownership and explicitly untrack before Escape aborts. Why: controlled traces showed stale callbacks replacing manual refresh and tracked reloads consuming the cancel key. Alternatives: unbind only future timer events (rejected: leaves a running callback alive); send Escape twice from tests (rejected: hides the single-key cancellation failure).

Initial affected run: 341/342 checks passed. The existing LOAD post-salvage case lost its first
salvage input (trace had no salvage event); it passed in isolation. No LOAD production code was
changed. Captured as T-MVODYTB1T7W8 with a controlled readiness-regression requirement, rather than
weakening its trace or expanding this fix. Both found-work tasks pass backlog lint.
