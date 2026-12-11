---
id: BF-MXIY5XVM0I19
title: "Wire the mid-run tripwires into drain: stop a run that edits a protected path, log silence, and feed quarantine"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A live run whose worktree touches a protected path outside its declared writes is logged as a `tripwire` event in the drain's log.jsonl, its task is quarantined (blocked with reason `quarantined` on the next judgement) and its run is sent SIGTERM; a run silent past the limit is logged once as `silent_or_wedged` and is not stopped. Before this change no runtime path called evaluateTripwires."
    check:
      command: "node --test tests/drain-tripwires.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: lib/drain-tripwires.mjs, ac: [AC1] }
    - { kind: path, ref: ops/drain.mjs, ac: [AC1] }
    - { kind: path, ref: tests/drain-tripwires.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/DRAIN.md, ac: [AC1] }
  effects:
    writes: [lib/drain-tripwires.mjs, ops/drain.mjs, tests/drain-tripwires.test.mjs, docs/DRAIN.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Rows 01-n6 (drift detection inside a long run), 02-n4 (process stability) and 01-n8 item 1 (Symphony stops a stalled run).

**Verified 2026-12-11.** `lib/tripwires.mjs` defines five mid-run tripwires, but `evaluateTripwires` has no caller outside
`tests/drain-hardening.test.mjs`; `ops/drain.mjs:95` imports only `quarantineClosure`. Worse than the triage said: `classify()`
takes a `quarantined` argument that `judge()` never passes, so quarantine is unwired too. Yet `ops/drain_view.mjs:208`,
`lib/pm-snapshot.mjs`, `ops/health_scorecard.mjs:161` and `ops/systems_state.mjs` all count tripwire fires and
quarantined tasks, so they always read zero: a false quiet.

**Fix.** A per-tick check of each live attempt (after `settle`): silence and a dead monitor from `listRuns`'
`last_activity`/`state`, protected-scope escape from the worktree's committed and uncommitted paths against the spec's
`effects.writes` and `guardProtectedPaths`. Each trip is logged once per run and code. A protected-path trip stops the run
and quarantines its task (kept in drain.json so a resume keeps it); silence is reported, not stopped, because a long tool
call writes nothing until it returns. Churn, repeated-failure and token-velocity trips have no live signal yet and stay
unevaluated, which docs/DRAIN.md says.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
