---
id: T-MX8K2EA8V11K
title: Treat archived initiatives as closed in the shared drain judge
status: DONE
owner: agent
stream: implement
kind: bugfix
type: BF
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: An ended drain with pending leftovers and an archived TODO initiative is complete in drainState and HOME, while an unarchived open initiative remains ended; a named regression fails before the fix.
    check:
      command: "grep -q 'archived initiative closes ended drain' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/drain_view.mjs }
    - { kind: path, ref: tests/drain-view.test.mjs }
  outputs:
    - { kind: path, ref: ops/drain_view.mjs, ac: [AC1] }
    - { kind: path, ref: tests/drain-view.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/drain_view.mjs, tests/drain-view.test.mjs]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a24184-0e3b-7e02-85d2-add4cf4aadf1, usage: { input: 64116, cache_read: 217728, output: 1670 }, context_pct: 9.8 }
---

Found during BF-MX8JTZ91MSYS sibling search. ops/drain_view.mjs:233 settles an ended initiative only for DONE/WONTFIX, ignoring archived: true on a TODO row. HOME uses this shared judge, so it can retain a false ended warning for an archived initiative. PM now recognizes archived initiatives locally; align the shared judge and preserve genuinely open incomplete warnings. Keep missing-backlog and failed-read behavior conservative.

Reproduce with a drain meta { initiative: EN-X, ended: x }, a report with one pending missing task, and byId containing { id: EN-X, status: TODO, archived: true }. drainState currently returns ended. Add the named regression `archived initiative closes ended drain` beside the closed-initiative cases, confirm failure before editing runtime code, and cover an unarchived control and unavailable backlog. No prior task found for this archived-initiative case; related BF-MX8JTZ91MSYS concerns PM custom backlog ingestion.


## Investigation

Root-cause hypothesis: ops/drain_view.mjs:233 only recognizes terminal statuses, so an archived TODO initiative retains an ended warning. The named regression returning ended instead of complete confirms this; a pre-fix complete result would refute it.

Reproduction on unchanged parent runtime: `node --test --test-name-pattern='archived initiative closes ended drain' tests/drain-view.test.mjs` failed (exit 1), actual ended, expected complete, at tests/drain-view.test.mjs:498.

Agent decision (2026-12-05, yolo): Extend the existing initiative closure predicate with archived === true. Why: matches the reported boolean contract with the smallest reversible change. Alternatives: normalize all archived rows to DONE (rejected: changes unrelated reconciliation); special-case HOME (rejected: leaves shared callers inconsistent).


Confirmed cause: the terminal-status-only predicate at ops/drain_view.mjs:233 ignored archived TODO rows. Adding the explicit archived boolean settles the initiative without changing leftover reconciliation or failed-read handling. The named regression now passes; all 24 drain-view tests pass including open, absent backlog, missing initiative and failed-read controls.

Sibling search: ops/drain_view.mjs initiativeChoices already excludes archived rows; reconcile already suppresses archived task routes. lib/pm-snapshot.mjs:184 already treats archived initiatives as complete. HOME uses the shared pane/drainRow via ops/ops_menu.zsh:174. No additional unfixed sibling identified; BF-MX8JTZ91MSYS already tracks PM ingestion. No new command/default/update contract, so no changelog fragment is needed.

Closure is proposed conditional on final-head ci-ok; AC2 remains locally unset and CI evidence is recorded in the PR body.
