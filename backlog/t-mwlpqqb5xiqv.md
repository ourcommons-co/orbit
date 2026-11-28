---
id: T-MWLPQQB5XIQV
title: Have orbit drain say when a task's hold clears, as it does for a load hold
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "When `orbit drain` has printed `<task> held at <step>: ...` for a task and a later tick judges that task with no hold, the loop prints one line to stderr, `drain <id>: <task> no longer held: now <state>`, naming the task's state on that tick (`free`, `live`, `waiting`...). It prints once per clearing however many ticks follow, and never for a task whose hold was not printed (a `waiting` task). tests/drain-prelaunch.test.mjs asserts the line and its count in the loop's stderr, in the case that fixes a held task on the base; the assertion fails on the code before the change."
    check:
      command: "node --test tests/drain-prelaunch.test.mjs && grep -q 'no longer held' tests/drain-prelaunch.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md, 'The pre-launch protocol', says the terminal prints a task's hold when it starts and `no longer held` when it clears, next to what it already says about the `prelaunch` row with `step: null`."
    check:
      command: "grep -q 'no longer held' docs/DRAIN.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: docs/DRAIN.md }
    - { kind: path, ref: tests/drain-prelaunch.test.mjs }
  outputs:
    - { kind: interface, ref: "orbit drain's stderr line when a task's printed pre-launch hold clears", ac: [AC1] }
    - { kind: doc, ref: "docs/DRAIN.md, 'The pre-launch protocol'", ac: [AC2] }
  effects:
    writes: ["ops/drain.mjs", "docs/DRAIN.md", "tests/drain-prelaunch.test.mjs"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 5.431358, session: 1cc5e4f8-a127-4f37-abb5-5ca8a3d94887, usage: { input: 40, cache_creation: 156004, cache_read: 1758878, output: 11040 }, context_pct: 11.5 }
---

## What is wrong

`orbit drain` prints a line when a member task becomes held at a pre-launch step, and nothing when that hold clears.
The last line on the operator's terminal then goes on naming a hold that is over, until some unrelated event prints.
A load hold does not have this gap: it prints `holding launches: load: ...` and later `hold cleared`.

Observed 2026-11-18 in drain EN-MWK1WQUCI4XH. The terminal's last line was

    drain en-mwk1wquci4xh: EN-MWL92PYHU6X2 held at existence: held: worktree ... 1 commit(s) not on main; held: open pull request #1345 (...)

The drain's own log (`<main checkout>/.orbit/drain/<id>/log.jsonl`) recorded that hold at 05:40:58Z and its clearing
at 05:44:08Z, as `{"event":"prelaunch","task":"EN-MWL92PYHU6X2","step":null,"reasons":[]}`; pull request #1345 had
merged at 05:43:49Z, and `states.json` showed the task `free`. The terminal said none of that, and the operator read
the stale line as the drain being stuck. The same happened earlier in that drain for T-MWLME9Q0TN9F: held at `fields`
with `spec_missing`, and no line when it cleared.

Where it is, all in `main` (ops/drain.mjs:940), in the tick loop's pre-launch block:

- ops/drain.mjs:1063-1069: for each judged task, a changed verdict (`prelaunchKey`, ops/drain.mjs:1019) is logged as
  a `prelaunch` row (line 1067), with `step: null` and empty reasons when the hold has cleared. Line 1068 prints
  `<task> held at <step>: <reasons>` only when the new verdict has a step and the task is not `waiting`. There is no
  branch that prints for a cleared verdict.
- ops/drain.mjs:1090 and 1093: the load and CI hold prints `holding launches: ...` once, and `hold cleared` once when
  capacity returns. This is the behaviour to match.
- ops/drain.mjs:956: `say` writes `drain <id>: <line>` to stderr, so `--json` on stdout is untouched.

## How

Follow templates/kinds/feature.md. Remember which tasks had a `held at` line printed by this process. When such a
task's verdict changes to one that line 1068 would not print (no step, or a step while the task is `waiting`), print
`<task> no longer held: now <state>` once, with the state the tick judged (`s.state`), and forget the task. A hold that
moves to another step already prints its own new `held at` line and needs nothing more.

Keep the `prelaunch` row in `log.jsonl`, `states.json` and the `--json` report as they are: this changes the
human-readable stderr line only. Update docs/DRAIN.md, "The pre-launch protocol" (the paragraph at line 104 that
describes the `prelaunch` row and `step: null`), to say what the terminal prints.

Agent decision (2026-11-18, yolo): the cleared line is printed only for holds this process itself printed, not for a hold read back from log.jsonl at restart. Why: the gap is a stale last line on the running terminal, and a restarted loop has printed no hold line to correct. Alternatives: also print for a logged hold found cleared at restart (rejected: the log row does not say whether the hold was printed, since a waiting task's is not, so it could announce a clearing of a hold nobody saw); print a line for every prelaunch row with step null (rejected: it adds lines for waiting tasks whose holds were never shown).

Not in scope: the load-hold lines, the `prelaunch` log row, the Ops DRAIN view (ops/drain_view.mjs reads
`states.json`, which is already right), and the wording of the `held at` line.

## Tests that prove it

In tests/drain-prelaunch.test.mjs, on the `drainProject` fixture, reading the loop's stderr (`r.stderr`):

- "a task fixed on the base leaves the hold" (line 125) already drives a `fields` hold and its clearing through the
  real loop. Assert that stderr holds the `held at fields` line for the task, then exactly one `no longer held` line
  naming the same task and a state, after several further ticks.
- "an incomplete task never launches" (line 101): the hold never clears, so stderr holds no `no longer held` line.
- A task that is only `waiting` on a dependency in the same drain: no `held at` line, and no `no longer held` line
  when the dependency lands.

## Checks

AC1's and AC2's checks fail today: neither tests/drain-prelaunch.test.mjs nor docs/DRAIN.md says `no longer held`.

## Related

T-MWLNU11QVDX4 (the spec-block gap found in the same drain; not a dependency).
