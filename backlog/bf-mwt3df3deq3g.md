---
id: BF-MWT3DF3DEQ3G
title: "A test shell that waits for a file ends when its fixture or its test is gone, instead of looping for days"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When the test process that runs the shell of 'two clean-ups at once run one after the other' (tests/ops-worktrees.test.mjs) is killed with SIGKILL while a clean-up is held at its gate, and its fixture folder is then removed, no process of that shell is left within 10 seconds. The case 'a killed test leaves no waiting shell behind' in tests/ops-worktrees.test.mjs holds it: it starts a child node process that runs that shell text (shared with the existing case, not copied) over a fixture of its own with a short wait bound, waits for the gate's `.in` file, kills the child with SIGKILL, removes the fixture folder, and polls until no process whose command names that folder remains. Its teardown ends whatever it finds, so the case cannot leak when it fails. It fails on the code before the fix, where the shell and its held clean-up loop for ever."
    check:
      command: "grep -q 'a killed test leaves no waiting shell behind' tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "Every shell wait in tests/ that polls for a file is bounded: it ends at a deadline, and it ends when the folder that will hold the file is gone. tests/static-safety.test.mjs has the rule 'a shell wait for a file in a test is bounded': a `while` or `until` loop in a file under tests/ whose condition only tests that a path exists (`[[ -e`, `[ -e`, `! -e`) and whose body sleeps is a finding, as file:line, unless the same condition also holds a deadline. The rule is proved on synthetic sources (a bare `while [[ ! -e x ]]`, a bare `until [[ -e x ]]`, a `[ ! -e x ]`, and the same three with a deadline) and then on the discovered tests, where it finds none. It fails on the code before the fix, which holds such loops in tests/ops-worktrees.test.mjs, tests/for-you.test.mjs, tests/ops-chain-watch.test.mjs, tests/ops-tooling.test.mjs, tests/morse-console.test.mjs and tests/design-map.test.mjs."
    check:
      command: "grep -q 'a shell wait for a file in a test is bounded' tests/static-safety.test.mjs && node --test tests/static-safety.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/ops-worktrees.test.mjs }
    - { kind: path, ref: tests/static-safety.test.mjs }
    - { kind: path, ref: tests/helpers/owned-processes.mjs }
    - { kind: path, ref: tests/helpers/probe.mjs }
    - { kind: path, ref: tests/helpers/child-status.mjs }
  outputs:
    - { kind: interface, ref: "the gate waits of tests/ops-worktrees.test.mjs: they end at a deadline or when the fixture folder is gone", ac: [AC1] }
    - { kind: interface, ref: "tests/static-safety.test.mjs: a test's shell wait for a file names a deadline", ac: [AC2] }
  effects:
    writes: ["tests/fixtures/review-coverage-extra/test-shell-gates.json", "tests/backlog-state.test.mjs", "backlog/bf-mwt3p2xxoy5n.md", "tests/ops-worktrees.test.mjs", "tests/static-safety.test.mjs", "tests/for-you.test.mjs", "tests/ops-chain-watch.test.mjs", "tests/ops-tooling.test.mjs", "tests/morse-console.test.mjs", "tests/design-map.test.mjs", "backlog/bf-mwt3df3deq3g.md"]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a207dc-5819-7713-97ee-f5515f362120, usage: { input: 84455, cache_read: 2484736, output: 13324 }, context_pct: 21.7 }
---

A killed run of tests/ops-worktrees.test.mjs leaves shells that loop for ever, each starting a `sleep` about every 50 to
150 ms. They add up over days and slow the whole machine: every project's agents and tests, and every drain, which holds
its launches while the load average is high.

## What was seen

2026-11-23, one developer's machine (8 cores), with no agent running: load average 8.9. `ps` showed 27 orphaned shells
(parent 1), 108 processes with their children, the oldest 10 days old and the newest from that afternoon. They came from
ten worktrees. All 27 ran the stubbed shell of tests/ops-worktrees.test.mjs, the one sampled in full being the text of
'two clean-ups at once run one after the other', and every fixture folder (`ops-worktrees-*` under the temporary folder)
was gone. In twelve samples of `ps`, 638 of 710 `sleep` processes were theirs.

| | Before | After the 27 trees were killed |
|---|---|---|
| processes started in 10 s | 12,053 | 600 |
| CPU idle (`top`) | 20 to 26% | 73% |

That day's drain had held its launches eight times for "0 idle cores", about two hours in all.

## What is wrong

- `held()` and the `git()` wrapper in that case wait with `while [[ ! -e <file> ]]; do sleep 0.05; done`, and so does the
  line that waits for `second.in`. None has a deadline.
- `spawnExited`'s 90 s timeout ends the shell only while the test process lives. When that process is killed itself, the
  shell and the clean-up it put in the background are reparented, nothing signals them, and the fixture's removal takes
  away the folder the file would have appeared in.
- The same unbounded form is in tests/for-you.test.mjs, tests/ops-chain-watch.test.mjs, tests/ops-tooling.test.mjs,
  tests/morse-console.test.mjs and tests/design-map.test.mjs. tests/ops-ui.test.mjs has the bounded one
  (`&& (( EPOCHREALTIME < deadline ))`).

**Not known: what killed each test process** (a cancelled agent, an outer timeout). The fix must not depend on it.

## Root-cause hypothesis

The waits have no end of their own. Confirming evidence: AC1's case on the parent commit, where the processes are still
there after the bound. It is refuted if they end once the folder is gone.

## How

Follow templates/kinds/bugfix.md. Give each wait a deadline a little above the test's own timeout, and end it when the
file's folder is gone (`-d ${file:h}`); a wait that ends that way exits its shell rather than going on as if the file had
come, so a held clean-up never runs on after its test. Keep the existing cases' order and assertions: a passing run waits
exactly as today. Read processes through tests/helpers/probe.mjs (rule R5), and end what AC1's case started through
tests/helpers/owned-processes.mjs (rule R3).

## Edge cases

- The gate file appears just before the deadline: the wait takes it.
- The case where the holder is killed on purpose (`kill -KILL $!`): its orphaned `git` wrapper ends at the deadline too,
  without the closing `: > dead.gate` line having to run.
- A loop that waits on something other than a file, or that does not sleep, is no finding of AC2's rule.

## Out of scope

- How `orbit load` judges idle CPU. It reads the one-minute load average on purpose (ops/load.mjs, the comment above
  `readLoad`), which overstated use here because short processes raise it; the leak was the fault.
- Ending such shells on a machine that already has them.

## Related

- BF-MVULJC6PXPT1 and T-MVZTP5WF8AWN write tests/ops-worktrees.test.mjs; BF-MWEN534LX6K8, BF-MWSZH9NDLX6O and T-MVZTP5WF8AWN
  write tests/ops-tooling.test.mjs; BF-MWSZH9NDLX6O writes tests/for-you.test.mjs; BF-MWSXI5C9MVYX writes
  tests/morse-console.test.mjs. EN-MWSZHBCBGL0T orders them after this.

Agent decision (2026-11-23, yolo): bound the waits and forbid the unbounded form, rather than only reap the shells from the test. Why: no teardown runs when the test process is killed. Alternatives: start the shell detached and track its group (rejected: the same teardown is skipped); sweep orphans at the start of a run (rejected: one run could end another's live shells).

## Reproduction evidence

On the parent implementation, `node --test --test-name-pattern='a killed test leaves' tests/ops-worktrees.test.mjs`
failed: the orphaned gate shell survived 100 probes after SIGKILL and fixture removal (about 8 seconds).
The shared shell's git, held and second.in waits at original lines 1316, 1317 and 1324 have no independent end.
This confirms the hypothesis above; fixture removal does not end the waits. Teardown reaped the owned group.

## Fix and local validation

The shared clean-up shell now waits through one helper with a per-call 100 s deadline (above its runner's 90 s
limit), tests the gate's parent directory, and exits the shell if the file never arrived. The killed-parent
regression uses the same shell text with a 3 s bound, observes the first fetch gate, kills only its Node parent,
removes the fixture, and observes process absence through probe.mjs. Owned group teardown precedes fixture cleanup.
A separate killed-holder regression keeps the folder and never writes dead.gate, proving deadline exit without
relying on fixture removal. Present gates win even at the deadline; missing folders and timeouts cannot continue.
Sibling zsh gates use 70/130 s bounds above their 60/120 s runners; POSIX shell gates use a wall-clock deadline.

The static rule failed on the parent waits in all six named files. It covers while/until, single/double brackets,
non-file/non-sleep exclusions, escaped newlines, and a gate named deadline (which must not count as a time bound).
Its escaped-newline coverage also found the positive gate in tests/backlog-state.test.mjs:460.

Agent decision (2026-11-23, yolo): include the backlog-state -e gate required by AC2's discovered-tests scan. Why: excluding it would leave the new invariant false. Alternatives: exempt that file (rejected: conceals an unbounded file wait); defer the gate while landing a failing scan (rejected: AC2 requires no findings).

## Found work

BF-MWT3P2XXOY5N: Bound remaining regular-file gate waits in ops-ui test shells. These -f siblings are recorded
separately rather than expanding the -e rule and this task's listed fixture changes.

Lesson: none; the violated invariant is captured by the regression and static guard.
