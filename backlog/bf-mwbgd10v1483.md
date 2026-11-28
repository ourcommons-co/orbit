---
id: BF-MWBGD10V1483
title: Say so when ready-to-land is handed to a lander that is not running
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With `landing.authority: lander`, a lander state that says stopped (`lander.json` ended, or a `STOP` file, and no live process) and open pull requests labelled `ready-to-land`, `orbit status` prints a lander line saying it is stopped, since when, how many pull requests wait on it and the command that starts it; `--json` carries the same under `lander`. With a live lander the line says running; with the setting off there is no line. An unreadable state is `unavailable`, never `running`. The test 'status says when ready-to-land pull requests wait on a stopped lander' in tests/orbit-status.test.mjs covers the four cases, and fails on the code before the fix."
    check:
      command: "grep -q 'status says when ready-to-land pull requests wait on a stopped lander' tests/orbit-status.test.mjs && node --test tests/orbit-status.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: regression-test
    text: "Yolo rule 4 under `landing.authority: lander` no longer says nobody waits when this machine's lander state says stopped: it keeps the hand-off steps and adds that no lander is running here, so the final message must say the pull request waits for the operator to start one. With a live lander, or no lander state on this machine, the rule is unchanged. It reads local state only: no network call at session start. The test 'yolo rule 4 says so when the lander is stopped' in tests/autonomy.test.mjs covers the three cases."
    check:
      command: "grep -q 'yolo rule 4 says so when the lander is stopped' tests/autonomy.test.mjs && node --test tests/autonomy.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    text: "docs/LAND.md, under 'Landing: landing.authority: lander', says what an agent and the operator see while the lander is stopped."
    check:
      command: "grep -qi 'while the lander is stopped' docs/LAND.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/land.mjs }
    - { kind: path, ref: lib/status.mjs }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
  outputs:
    - { kind: interface, ref: "orbit status", ac: [AC1] }
    - { kind: interface, ref: "plugin/lib/autonomy.mjs yoloRules", ac: [AC2] }
    - { kind: path, ref: docs/LAND.md, ac: [AC3] }
  effects:
    writes: [lib/status.mjs, ops/status.mjs, plugin/lib/autonomy.mjs, plugin/hooks/yolo-session.mjs, tests/orbit-status.test.mjs, tests/autonomy.test.mjs, docs/LAND.md]
    changes: [cli-surface, plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
actuals: { model: claude-sonnet-5-5, harness: claude, cost_usd: 1.882344, session: 1988529b-a8f0-47cd-909d-bfd3d1b9d3cc, usage: { input: 110, cache_creation: 104904, cache_read: 5988342, output: 26484 }, context_pct: 13.5 }
---

With `landing.authority: lander`, an agent's last step is to label its pull request `ready-to-land`, pin the head and
stop, and the guard refuses `gh pr merge`. When no lander is running, that hand-off goes nowhere and nothing says so.

## What happened

Found by the pull request pipeline audit (docs/research/pr-pipeline-audit-2026-11.md). On 2026-11-11 this
repository's config said `landing.authority: lander`, and `orbit land status --json` read
`"running":false,"stop_requested":true`, with the lander's last record `ended_by: stop` at 00:01 UTC and no remote
lease. The lander had landed nothing since 10:55 UTC the day before: it paused on the Actions allocation from 12:10
to 20:57, evicted #1242 from a red batch at 22:32 and held on an unclassified red from 22:39.

- Eight pull requests that had been handed to it (#1233, #1239, #1240, #1241, #1243, #1244, #1245, #1246) were merged
  directly between 23:46 and 00:42. Four of them had waited 12 to 18 hours.
- #1242 was still open on 2026-11-11 with the label, and its `red-at-landing` comment unanswered.
- A session started after the stop is still told, in yolo rule 4, "`orbit land` tests it in a batch and lands it, so
  nobody waits on it" (`LANDER_RULE` in plugin/lib/autonomy.mjs). The audit's own pull request was handed off that way.
- `orbit status` lists open pull requests and their `ci-ok` state and does not mention the lander (lib/status.mjs has
  no reading of it). `orbit land status` is the only place that says stopped.

## Root-cause hypothesis

Nothing outside `orbit land status` joins the landing authority to whether a lander is alive. The rule text is chosen
from config alone (`yoloRules({ landing })`), and `orbit status` reads pull requests, runs and tasks but not
`<state>/land/`. Confirm by running both against a fixture with a stopped `lander.json`: the rule and the status
table are byte-identical to the running case. If either already differs, this hypothesis is wrong: look again before
changing anything.

## Fix direction

- `liveLander` and the status reading in ops/land.mjs (`main`, action `status`) already decide running or stopped
  from `lander.json` and `STOP`. Share that reading; do not write a second one.
- The lander may run on another machine, and only the lease on the remote shows that. `orbit status` may read the
  lease, as `orbit land status` does; the session-start rule must not, so it speaks only of this machine.
- The agent still hands off when the lander is stopped. Merging stays the lander's or the operator's: this task
  changes what is said, not who lands.

## Tests that prove it

- tests/orbit-status.test.mjs: `orbit status` and `--json` over a fixture project with a stopped, a live, an
  unreadable and an absent lander state, and `gh` stubbed to return labelled pull requests.
- tests/autonomy.test.mjs: `yoloRules` and the yolo-session hook's printed rules for a stopped, a live and an absent
  local state.
- The failure mode: an unreadable `lander.json` reports `unavailable` and never claims a running lander.

Related: T-MWB6SYI2NK2T (a superseded failed `ci-ok` hides a green pull request from the lander), T-MW2BQAE134OL (a
boundary waiting on a pull request only the operator can land).

## Agent decisions

Agent decision (2026-11-11, yolo): mint this as found work and change neither `landing.authority` nor the lander's state. Why: which path lands pull requests is the operator's choice, put to them in docs/research/pr-pipeline-audit-2026-11.md; what an agent can fix is that a stopped lander is silent. Alternatives: set `landing.authority` back to agents merging in this pull request (rejected: it reverses an operator setting on the strength of one day's data); start the lander (rejected: it runs from the installed copy under the operator's budget, and it was stopped deliberately).

## Cause

Confirmed (2026-11-12): `yoloRules({ landing })` chose rule 4 from config alone and `orbit status` never read `<state>/land/`, so a stopped
lander and a live one printed byte-identical rules and tables. The new tests failed on the parent (`rule 4` still said "nobody waits on it" with
`lander.json` ended; `status --json` had no `lander` key). The fix moves `liveLander` into `plugin/lib/lander-state.mjs` with a
`landerState(dir)` reading (running, stopped, absent, unavailable) that `orbit land status`, `orbit status` and `autonomy()` share. Rule 4 reads it
from local files only; `orbit status` also counts `ready-to-land` pull requests and reads the remote lease.

Agent decision (2026-11-12, yolo): an unreadable `lander.json` leaves rule 4 as it was and reads `unavailable` in `orbit status`. Why: it cannot be called stopped or running. Alternatives: treat it as stopped (rejected: claims a state nobody read); treat it as running (rejected: the task forbids it).
