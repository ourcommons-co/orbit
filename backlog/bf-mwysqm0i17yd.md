---
id: BF-MWYSQM0I17YD
title: Stop Morse relaunching a task whose run has ended while its pull request is open or merged
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "Morse's launch plan holds a TODO task whose latest Morse run has ended while a pull request for the task is open or merged, and names that pull request in the held reason; it still launches the task once that pull request is closed unmerged, and still holds any task for RELAUNCH_AFTER_MS after a launch as today. The test 'a task whose run ended with its pull request open or merged is not launched again' in tests/morse-schedule.test.mjs proves it, and fails on the parent commit."
    check:
      command: "grep -q 'a task whose run ended with its pull request open or merged is not launched again' tests/morse-schedule.test.mjs && node --test tests/morse-schedule.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "A launch the dispatch refuses because the task is no longer open (its pull request merged after Morse read the backlog) is recorded as closed, not as a failed launch for the operator: nothing about it appears under NEEDS YOU. The test 'a launch refused because the task has closed is not a failure for the operator' proves it."
    check:
      command: "grep -rq 'a launch refused because the task has closed is not a failure for the operator' tests/morse-*.test.mjs && node --test tests/morse-schedule.test.mjs"
      expected_exit: 0
  - id: AC3
    text: "docs/MORSE.md's launch rule (the paragraph that lists what makes a task eligible) says a task whose run has ended is held while its pull request is open or merged, and changelog.d/bf-mwysqm0i17yd.md says what the next orbit update changes."
    check:
      command: "grep -q 'pull request is open or merged' docs/MORSE.md && test -f changelog.d/bf-mwysqm0i17yd.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/schedule.mjs }
    - { kind: path, ref: lib/morse/broker.mjs }
    - { kind: path, ref: lib/morse/store.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "plan() in lib/morse/schedule.mjs: the held reason for a task whose run ended with its pull request open or merged", ac: [AC1] }
    - { kind: interface, ref: "a dispatch refusal for a task no longer open, recorded as closed and kept out of NEEDS YOU", ac: [AC2] }
    - { kind: doc, ref: docs/MORSE.md, ac: [AC3] }
  effects:
    writes: [lib/morse/schedule.mjs, lib/morse/broker.mjs, lib/morse/attention.mjs, ops/morse.mjs, tests/morse-schedule.test.mjs, docs/MORSE.md, changelog.d/bf-mwysqm0i17yd.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## What happened

Found on 2026-11-27 while watching Morse's first wave (grant revision 4, then 5). BF-MWU26XM5KJM5 was launched by
Morse at 08:42:40Z. Its pull request, #1593, merged at about 09:15Z, and the run ended at 09:15:22Z. At 09:15:51Z
Morse launched the same task again (`launch:BF-MWU26XM5KJM5:2` in `.orbit/morse/journal.jsonl`), and the dispatch
refused it: `BF-MWU26XM5KJM5 not dispatched: not found: no such record`. The Morse console then showed "launch
failed · BF-MWU26XM5KJM5" under NEEDS YOU, and Morse's own reasoning could not say why. Nothing ran twice.

## Why

- `plan()` in `lib/morse/schedule.mjs` holds a task only for `RELAUNCH_AFTER_MS` (15 minutes) after Morse launched
  it, whatever became of that launch. A run that lasts longer than that is eligible again the moment it ends.
- Morse reads the backlog from the main checkout (`scheduleInputs`, the same file, `backlogOf(at.main)`), which moves
  only when a dispatch fast-forwards it. A task whose pull request merged on GitHub still reads TODO there.
- So when a run ends, its task is relaunched on the next tick. If the pull request has merged, the dispatch's own
  sync finds the task closed and refuses: noise under NEEDS YOU, as here. **If the pull request is still open (its
  merge queued, CI running), the task is TODO on GitHub too, and a second run starts for work that is already
  done or landing.** That is the "ended twice" case the first wave's gate counts.

## What to build

1. In the launch plan, hold a TODO task whose latest Morse run has ended while a pull request for that task is open
   or merged, naming the pull request. Find the pull request the way the run's own records allow (its branch, its
   `final.json` or `last-message.txt`, or one bounded `gh` query per ended run, cached): Morse ticks every 30 s and
   every session on the account draws on one GitHub API pool, so do not query per task per tick. A pull request
   closed unmerged frees the task, as does the hold's end when no pull request exists.
2. A launch the dispatch refuses because the task is no longer open is recorded as closed, not as a failure, and
   raises nothing under NEEDS YOU.
3. Say so in docs/MORSE.md's launch rule (the paragraph that lists what makes a task eligible), and add the
   changelog fragment.

Refreshing the main checkout from `origin` before each plan would also close the gap, but it puts a fetch on every
tick and writes to the operator's checkout; choose it only if the pull request route proves unworkable, and say why
in the pull request.

## Tests that prove it

In tests/morse-schedule.test.mjs, against `plan()` with injected rows, launches and pull request states: the case
from 2026-11-27 (a run ended, its pull request open), a merged pull request, a pull request closed unmerged (the task
is free again), and no pull request (the 15-minute hold applies as today). For AC2, a dispatch refusal of the "not
found" kind recorded as closed, with nothing raised for the operator. Each new case fails on the parent commit.

## Overlap

EN-MWX9MMD2PPTS (in the first Morse grant) changes how often `scheduleInputs` reads the backlog, in the same file.
Neither needs the other; whichever lands second merges `origin/main` first.

## Review note (2026-11-27, at mint)

Minted by the session that ran the backlog review (DO-MWXCHUS4B5SB), while watching the first Morse wave; the
`origin` field is what the mint command wrote. Consequence is low: the writes are on no severity list, and a
mistake here launches too few or too many runs, which the grant's worker cap bounds. Complex: it needs a design
choice about how Morse learns a pull request's state without spending the shared GitHub API allowance.
