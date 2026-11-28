---
id: T-MV8MN3WS0FPS
title: One yolo grant rule shared by chain start, program start and program ready
status: DONE
owner: agent
stream: implement
kind: refactor
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    text: "The yolo rule (drop the `authorisation-missing` block, refuse `yolo-limits` when `facts.authorisation.limits` is nonempty) lives in one exported function, and chain/start.mjs, chain/program-start.mjs and chain/program-ready.mjs import it; none of the three filters `authorisation-missing` itself."
    check:
      command: "test $(git grep -lE \"code [!=]== .authorisation-missing\" -- chain | wc -l) -le 1"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-unchanged
    text: "tests/start.test.mjs and tests/program.test.mjs (including 'program ready: yolo covers a plan outside the standing grant, as start does') pass without edits to their assertions."
    check:
      command: node --test tests/start.test.mjs tests/program.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-runtime-fixes-0-1, unit: 4, model: gpt-6.1-sol, harness: codex, pr: 575, cycle_minutes: 27, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Found while fixing BF-MV5XYH2A7U8P. The yolo grant rule is written out three times: chain/start.mjs (the
`authorisation-missing` filter and the `yolo-limits` refusal), chain/program-start.mjs (the same filter inside its
block list, and the `yolo-limits` refusal later in `startMemberRun`), and now chain/program-ready.mjs (the filter
and a `yolo-limits` block per first-stage plan). BF-MV5XYH2A7U8P was exactly this drift: `program ready` had no
copy of the rule and so disagreed with `program start`. One function, for example `yoloVerdict(verdict, facts,
yolo)` in chain/start.mjs beside `yoloGrantRecord`, would keep the three from drifting again.

## Tests that prove it

- tests/start.test.mjs and tests/program.test.mjs, assertions unchanged.
- A source-level pin, as tests/ops-backlog.test.mjs does for the hand-out rule: the rule lives in one module and
  the three callers import it.

## Agent decisions

Agent decision (2026-10-22, yolo): Export yoloVerdict from chain/ready.mjs and return the limit fault separately so each caller keeps its refusal order and messages. Why: all three already import the pre-flight module, and this preserves behaviour without another runtime module. Alternatives: export from chain/start.mjs (rejected: start would own rather than import the shared rule); add a new grant module (rejected: another module is unnecessary for this small pure verdict rule).
