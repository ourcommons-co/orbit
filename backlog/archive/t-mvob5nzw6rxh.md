---
id: T-MVOB5NZW6RXH
title: Prevent slow TOKENS and LOAD refreshes from being cancelled by their own timer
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
    text: Controlled delayed TOKENS and LOAD producers complete and publish refreshed rows when they take longer than the polling interval. Named real-fzf PTY tests fail on the parent and pass after the fix, including repeated refresh, raw-mode preservation, Escape return and terminal restoration.
    check:
      command: 'node --test --test-name-pattern="remaining producer:" tests/ops-ui.test.mjs tests/ops-tooling.test.mjs'
      expected_exit: 0
  - id: AC2
    done: true
    text: A failed refresh stays observable and Escape cancels without running salvage or other work. Keep the scratch HOME, service stubs and existing deadlines; do not fix with retries or longer polling.
    check:
      command: 'node --test --test-name-pattern="remaining producer:" tests/ops-ui.test.mjs tests/ops-tooling.test.mjs'
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a174ef-9ad8-7370-a7ba-7e1959d10b6e, usage: { input: 111790, cache_read: 3431936, output: 18560 } }
---

Found during T-MVNS7WP4XXJD's sibling search. `ops/ops_menu.zsh` binds both `_ops_tokens_view`
and `_ops_load_view` directly to `every($_OPS_TOKENS_POLL):reload-sync($draw)`. The same pattern
in MERGE QUEUE repeatedly cancelled a configured producer delayed beyond the polling interval:
40 reload starts, zero publications, initial rows still visible. `reload-sync` waits for EOF to
publish but does not serialize the producers. The TOKENS/LOAD production interval is three seconds;
their slow-path omission needs its own controlled regression, not an assumption from MERGE QUEUE.

Use the existing `remainingProducerFixture` and sibling PTY helpers in `tests/ops-ui.test.mjs`.
Preserve the real Node producers and service isolation. Trace each view before changing it, then
apply the smallest lifecycle change supported by that trace. LOAD also has an `s:execute(...)+reload-sync`
path: account for its interaction with timer state and retain explicit cancellation coverage.

Tests that prove it (bugfix): place named delayed-publication regressions beside the remaining
producer cases, prove them red on the parent, and add a failed/suppressed refresh control with a
useful diagnostic. Suite evidence comes from the final PR head's required CI. No kind-template changes.

Agent decision (2026-10-26, yolo): record TOKENS and LOAD timer starvation separately. Why: both are siblings outside the assigned configured MERGE QUEUE check. Alternatives: expand the current fix (rejected: requires producer-specific delay and salvage coverage); ignore the siblings (rejected: the same cancellation mechanism remains reachable).

## Investigation

Execution plan: instrument the real TOKENS and LOAD producers in the existing sibling PTY fixture;
prove separate delayed-publication regressions red on dispatch parent
`5aeeb6ce4eca305a32777188c893a1749ee7dcce`; record a root-cause hypothesis and consult the design map;
change only the implicated view lifecycle; verify repeated publication, failures, cancellation and
LOAD's explicit salvage refresh; run affected tests and local criteria, then close conditionally on CI.
Keep the existing scratch HOME, service isolation, 10-second PTY/15-second subprocess deadlines and
production polling cadence. Suite-green evidence comes from the final PR head's required CI.

Root-cause hypothesis (before the fix): `ops/ops_menu.zsh:769,782` fires another `reload-sync`
while its real Node producer is still pending, cancelling it before EOF. The timer must remain
unbound until `load`, including LOAD's explicit post-salvage refresh. Confirmation would be repeated
reload starts without completion on the parent, followed by two completed and visibly published
generations when the timer is suspended. A completed generation missing from the PTY would refute
this explanation and implicate publication or observation instead.

Parent reproduction: with production files unchanged at `5aeeb6ce4eca305a32777188c893a1749ee7dcce`,
`node --test --test-name-pattern='remaining producer: (TOKENS|LOAD) publishes controlled' tests/ops-ui.test.mjs`
failed both named tests at the existing 10-second PTY deadline, awaiting `TOKENS_GENERATION_2`
and `LOAD_GENERATION_2`. Both initial real panes completed, both raw-mode ordering events appeared,
and subsequent 400 ms delayed Node imports repeatedly started under the 200 ms timer without
completing. The trace precedes any production change; no retries or deadline changes were used.

Each view recorded 46 reload starts and zero reload completions. With the timer suspended until
`load`, both named tests publish generations 0, 1 and 2 in order, with each completion matching its
original producer PID. The production three-second cadence is unchanged. LOAD unbinds both its
timer and salvage key until `load`; salvage cannot overlap a pending producer and leave a stale
completion event that rearms polling underneath its post-salvage draw. Escape stays active.
The real pane commands still use detached stdin and relayed stderr; only the mutating salvage
action is stubbed in the PTY fixture.

LOAD-specific evidence: the fast-salvage test uses a 500 ms fixture tick and a 1,000 ms reload.
Removing only `s:unbind(every(...))` from the otherwise-fixed view makes that test fail: generation 1
starts but is cancelled, generation 2 completes, and the required generation 1 row is absent.
The retained binding passes. Additional controlled cases suppress salvage during a held refresh,
allow Escape to return, and reenable salvage after publication before verifying resumed timed
publication. Failed refreshes emit an explicit fixture error row and exit 7; the negative control
still rejects the missing success generation at the original deadline, and Escape returns without
running salvage. Escape also cancels a deliberately held refresh in each view.

Agent decision (2026-10-26, yolo): reuse MERGE QUEUE's load-bound timer lifecycle for TOKENS and LOAD, including LOAD's salvage binding. Why: separate real-producer traces confirmed cancellation before EOF in each view. Alternatives: lengthen polling or deadlines (rejected: hides starvation); introduce a shared refresh supervisor (rejected: adds lifecycle machinery beyond the traced cause).

Agent decision (2026-10-26, yolo): enable LOAD's salvage key only after the active load completes. Why: the broader trace exposed a previous load completing during execute and rearming the timer under the next producer. Alternatives: add a second pause after execute (rejected: queued load events can still rearm it afterward); add external generation state for the bindings (rejected: larger lifecycle and cleanup surface)

Design-map consultation: required domains are testing-and-verification, code-design-and-refactoring
and reliability-and-operations (no routing overrides or explicit tags). Project query:
`ops_menu.zsh fzf reload-sync timer cancellation producer terminal modes`. Read three fitting entries:
`PHCF10E258A2FDD6DF21BB-S1-OPS_PRODUCERS_TERMINAL_OWNERSHIP_INVARIA` and
`PH6F1EBF693DC3EFFA392F-S1-STUBBED_FZF_HIDES_RAW_MODE` apply to the unchanged producer descriptors
and real-fzf PTY coverage. `PHA26E1F24F87C0F0D38ED-S1-RELOAD_ON_NEW_ROWS_GENERATION` is not applicable:
these panes sample live data without a production rows-generation signal. One query per required
design domain was attempted: `Control asynchronous producer completion and assert visible refreshed
rows with failure controls instead of longer deadlines`; `Fix timer cancellation at the owning
lifecycle boundary with the smallest change and preserve existing behavior`; `Serialize periodic
refreshes until completion and keep failures and cancellation observable`. All three design-map
queries failed corpus validation with 32 existing `RFC directive for PROCEDURE must not have a label`
errors, already tracked by T-MVM8EKSDADNQ. None found in the unavailable design map; no retry or repair.

Sibling search: MERGE QUEUE is already fixed; PROGRAMS and BATCH use change probes, and the other
reload bindings are explicit actions. `_wt_pick` in `ops/agents.zsh` emits an unconditional
`reload-sync` from an idle-gated periodic background transform. Its slow path still needs a
producer-specific trace; recorded as T-MVOC83S8KFZ0 rather than expanding this fix.

Lesson: none (the violated publication invariant is captured by regressions).

Broader verification exposed a second LOAD ordering: 361/362 affected checks passed, but
`LOAD salvage overlaps refresh completion publishes again and rearms the timer` failed.
Its trace was initial start/complete, reload start, salvage, reload complete, reload start,
another reload start/complete: the post-salvage generation was cancelled. Hypothesis before
the follow-up fix: the earlier reload's completion can rearm the timer during `execute`, so
pausing only before `execute` is insufficient. A post-execute pause should prevent that
next timer launch; a missing post-salvage generation after that would refute the hypothesis.
Inspection of fzf 0.74.4's `executeCommand`, `UpdateList` and event loop shows load events can
remain queued until after the action chain, so a second pause alone cannot establish ownership.
Instead LOAD serializes salvage at the same completion boundary. Before that change, the new
`LOAD suppresses salvage during refresh` test failed because salvage ran, and `LOAD enables
salvage after the pending refresh publishes` failed awaiting generation 1 (cancelled by salvage).
Both now pass, including raw mode and Escape restoration. These replace the earlier permissive
overlap cases with the final interaction contract; no polling or deadline was lengthened in production.
