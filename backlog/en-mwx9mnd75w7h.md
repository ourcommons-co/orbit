---
id: EN-MWX9MND75W7H
title: Show how long KEEP AWAKE has been On in its Ops row and pane
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "tests/ops-keep-awake.test.mjs has the test 'an On row and pane say since when': over fixture observations, `row` in ops/keep_awake_view.mjs shows `KEEP AWAKE · On · 24d` for an assertion whose owner started 24 days before `now` (hours under two days, minutes under an hour), the pane's detail gives the start as a date and the age, the row takes the warn style once the age passes a day while work is not the reason it is on, and Off, Starting, Failed, Unknown and Unsupported rows read as they do today. An observation with no start time shows On with no age, never a guessed one."
    check:
      command: "grep -q 'an On row and pane say since when' tests/ops-keep-awake.test.mjs && node --test tests/ops-keep-awake.test.mjs tests/keep-awake.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's 'KEEP AWAKE: this Mac's idle-sleep assertion' says the On row carries how long it has been on and when the row turns to the warn style, and its 'Behaviour the tests pin' list names the new test."
    check:
      command: "grep -q 'an On row and pane say since when' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, zsh -n on the changed zsh files included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/keep_awake.mjs }
    - { kind: path, ref: ops/keep_awake_view.mjs }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: path, ref: ops/keep_awake_view.mjs, ac: [AC1] }
    - { kind: path, ref: tests/ops-keep-awake.test.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC2] }
  effects:
    writes: ["ops/keep_awake.mjs", "ops/keep_awake_view.mjs", "tests/ops-keep-awake.test.mjs", "tests/keep-awake.test.mjs", "docs/OPS-MENU.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a21cce-316d-7412-ae2f-9ae68129b5cc, usage: { input: 59909, cache_read: 988160, output: 6002 }, context_pct: 15.7 }
---

Minted by BF-MWX7469EX092 (docs/research/harness-memory.md, finding F7). The KEEP AWAKE toggle holds an idle-sleep
assertion until someone switches it off, and nothing on screen says how long that has been. On the machine the
opening report sampled it had been On for 7 days. On the machine this research ran on (2026-11-26) its helper was
24 days and 3 hours old and `pmset -g assertions` showed its `caffeinate` child holding `PreventUserIdleSystemSleep`
for 578 hours. The helper itself is small, 41 MB by top's MEM column with 2 MB for its child, and it is working as
designed: the cost is a machine that never idles into sleep, so everything else stays resident and running.

## Root cause

- `ops/keep_awake_view.mjs:19` draws the row as `KEEP AWAKE · ${state}`: the state and nothing else.
- `ops/keep_awake_view.mjs:25` states the design: "Continues after Ops and terminal closure until Off or restart."
  There is no expiry, and none is asked for here.
- The helper's record already holds what an age needs: the owner's process start time (`owner.identity` in
  `state.json`, written by `ops/keep_awake.mjs:197`), which `status()` can pass through in its result.

## What to build

`status()` returns the time the owned assertion began; the row shows its age after `On`; the pane gives the start and
the age in words. Past a day the row takes the warn style, since the drain chain and each session already hold their
own assertions while they work, and a toggle left on for days is the only thing keeping an idle machine awake. No
expiry and no automatic Off: that would change what the operator switched on.

## Out of scope

An expiry or a timed On, which is a design change for the operator to ask for. Reporting other stray state
(NF-MWX9MMZDD493).

## Tests that prove it

tests/ops-keep-awake.test.mjs is pure text over observations ('missing, future and stale observations never show
saved On' shows the shape). The failure mode: a record whose start time is missing or in the future shows On with no
age.

## Agent decisions

Agent decision (2026-11-27, yolo): Prefer the assertion child process start over the retained supervisor start, using the owner only when no child identity is available. Why: the helper survives Off and a later On must measure the new assertion. Alternatives: always use the owner start (rejected: overstates age after Off/On); persist a new start field (rejected: requires changing already-running helper records).
