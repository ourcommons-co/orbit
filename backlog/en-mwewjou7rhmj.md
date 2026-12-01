---
id: EN-MWEWJOU7RHMJ
title: "Lane outcomes: classify the end of a background Claude dispatch and a Beam (Mirror) tab dispatch"
type: EN
status: DONE
owner: operator
stream: needs_operator
kind: feature
points: 5
depends_on: [EN-MWEN51OK3GDY]
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`laneOutcomes` (lib/lane-outcomes.mjs) returns a verdict for a task whose newest run is a Beam (Mirror) tab dispatch, read from its launch record `<state>/mirror/<worktree>-<hash>/record.json` (`phase`, `exec.state`, `exec.failure`, `ended`): `running` while its recorded process lives, `failed` with the failure passed through for a failed or interrupted turn, `unlanded` or `ended` by the worktree facts for an answered one, and `unknown` with the reason for a record that cannot be read. tests/lane-outcomes.test.mjs covers each in a test named 'a Mirror tab dispatch is read from its launch record'."
    check:
      command: "grep -q \"^test('a Mirror tab dispatch is read from its launch record'\" tests/lane-outcomes.test.mjs && node --test tests/lane-outcomes.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A background Claude dispatch (Ops' `claude --bg` in a task worktree) whose session has ended is classified from a durable record: the record is one the launch writes, `<state>/dispatch-bg/<launch>.json` (task, worktree and the job id `claude --bg` prints), read together with Claude's own job entry where it still exists, and the reader returns `unknown` with the reason, never `ended`, when the launch record is missing. tests/lane-outcomes.test.mjs covers it in a test named 'a background Claude dispatch has a verdict'."
    check:
      command: "grep -q \"^test('a background Claude dispatch has a verdict'\" tests/lane-outcomes.test.mjs && node --test tests/lane-outcomes.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md's 'Lane outcomes' names both sources and what each verdict reads from them: the Mirror launch record and the background launch record, by path. Review item: the check pins the two paths; the passage is reviewed in the pull request."
    check:
      command: "grep -q 'dispatch-bg/' docs/DRAIN.md && grep -q 'mirror/<worktree>' docs/DRAIN.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "A background Claude launch from Ops leaves its launch record: the `--bg` branch of the launch writes `<state>/dispatch-bg/<launch>.json` holding the task, the worktree and the job id the client printed. tests/ops-tooling.test.mjs proves it with a stand-in `claude` that prints an id, in the test 'a background Claude launch leaves its launch record'."
    check:
      command: "grep -q \"^test('a background Claude launch leaves its launch record'\" tests/ops-tooling.test.mjs && node --test tests/ops-tooling.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/lane-outcomes.mjs }
    - { kind: path, ref: ops/mirror_dispatch.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/lane_status.mjs }
  outputs:
    - { kind: path, ref: lib/lane-outcomes.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/lane-outcomes.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: ops/agents.zsh, ac: [AC5] }
    - { kind: path, ref: ops/dispatch_bg.mjs, ac: [AC2, AC5] }
    - { kind: path, ref: ops/lane_status.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/ops-tooling.test.mjs, ac: [AC5] }
    - { kind: path, ref: tests/voyager-design.test.mjs, ac: [AC4] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC3] }
  effects:
    writes: [tests/voyager-design.test.mjs, ops/dispatch_bg.mjs, ops/lane_status.mjs, lib/lane-outcomes.mjs, ops/agents.zsh, tests/lane-outcomes.test.mjs, tests/ops-tooling.test.mjs, docs/DRAIN.md, changelog.d/en-mwewjou7rhmj.md]
    changes: [run-log]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: low
  complexity: complex
route: { class: ops, detail: "Optional read-only Router review refused: symlink input/record path refused. Delegation stopped without retry or workaround; implementation and independent tests can finish. Recorded for operator visibility." }
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22f95-a617-7073-a2d3-399c213effc8, usage: { input: 223057, cache_read: 4841344, output: 36533 }, context_pct: 29.5 }
---

## Review note (2026-11-27, checked at 086665a8)

Still wanted: neither source is read today. `laneOutcomes` (lib/lane-outcomes.mjs line 190) reads only the
headless dispatch folder, the tab dispatch folder and the drain's attempts. The `--bg` branch of `_agent_launch`
in ops/agents.zsh records nothing about how the session ended, and a Beam (Mirror) tab launch never goes through
`_agent_launch` at all; its record is written by ops/mirror_dispatch.mjs (`recordDir`).

Agent decision (2026-11-27, yolo): the background Claude verdict reads a record the launch writes, `<state>/dispatch-bg/<launch>.json`, and uses Claude's own job entry only to add to it. Why: Claude prunes its job registry (five entries were left on this machine), so a verdict that depended on it would turn `unknown` for most ended sessions, and AC2 lets the task choose. Alternatives: read only the client's registry (rejected: pruned, so most verdicts would be unknown); scan the worktree for signs of an ended session (rejected: guesses, and the criterion forbids `ended` without a record).

AC5 is new: without it nothing proved the launch writes the record AC2 reads. AC3's check used to grep `--bg`,
which says nothing about the sources; it now pins the two record paths. Every check greps for a named test at the
start of a line, or for a path absent from the docs, so all fail today. Points: 5, for two sources and a launch-side
record. Files this task creates: changelog.d/en-mwewjou7rhmj.md.

The edge to EN-MWEN51OK3GDY (DONE) stays as history. EN-MWEN51TV9MXR only consumes this reader: no edge either way.
T-MVZTP65OSH7B edits the same `--bg` launch lines in ops/agents.zsh, and docs/DRAIN.md is also written by
BF-MWEN52QGNT8O, EN-MWEN512Z6MB7 and EN-MWEN51ZEEU2R: no prerequisite among them; whichever lands later merges
`origin/main` first.

The lane reader (lib/lane-outcomes.mjs, EN-MWEN51OK3GDY) classifies a task's newest run from headless runs, drain
attempts and the exit record a tab wrapper writes (`<state>/dispatch-tab/`). Two ways Ops dispatches a task leave
nothing it reads, so their failures still go unseen:

- **Ops' Claude dispatch runs `claude --bg`** (`_agent_launch claude "$dir" --bg ...` in ops/agents.zsh). The wrapper
  returns as soon as the background session is registered, so its exit path has no exit code to record, and the
  session's end is known only to Claude Code's own registry (`~/.claude/sessions/`, `claude agents`).
- **A Beam (Mirror) tab dispatch** records its turn in `<state>/mirror/<worktree>-<hash>/record.json`
  (ops/mirror_dispatch.mjs: `phase`, `exec.state`, `exec.failure`), which the reader does not open.

Wanted: both read as lanes, with the same verdicts and the same rule that an unreadable or missing record is
`unknown`, never `ended`. Decide for the background session which durable record to read before writing code: the
registry entry may be removed when the session ends, in which case the launch must leave its own.

Found while building EN-MWEN51OK3GDY (2026-11-13); the operator's decision there asks that failure recording cover
Ops dispatches as well as headless ones.

## Tests that prove it

- The reader over hand-built state folders in the shapes ops/mirror_dispatch.mjs and the background launch write,
  one named test per source (tests/lane-outcomes.test.mjs).
- A failure mode for each: a record cut short, and a record that is missing, asserting `unknown` with the reason.
- No real HOME: a temporary state folder and, for the session registry, a fixture folder passed in.

## Implementation decision

Agent decision (2026-12-01, yolo): preserve Claude terminal job states with a detached observer in ops/dispatch_bg.mjs and include the two new source folders in ops/lane_status.mjs. Why: a launch exit cannot prove a session ended, pruned jobs need durable terminal evidence, and the collector otherwise skips these lanes. Alternatives: infer completion when a registry entry disappears (rejected: removal proves no successful outcome); install Claude completion hooks (rejected: changes operator hook settings and may miss daemon-hosted launches).

Agent decision (2026-12-01, yolo): give the ten-launch cleanup fixture a bounded 120-second child budget while retaining its blocked-cleaner handshake. Why: it exhausted the shared 60-second budget under concurrent local testing even after non-task launches skipped record planning, and the handshake independently proves nonblocking launches. Alternatives: reduce the ten-launch case (rejected: loses repeated-launch coalescing coverage); remove its timeout (rejected: permits an unbounded hang).

Agent decision (2026-12-01, yolo): apply only the already-landed Voyager assertion repair from 7af688f to this branch. Why: CI used an older merge snapshot whose documentation no longer matched the historical sentence, and the upstream repair asserts the stable idea-note interface. Alternatives: merge origin/main merely for being behind (rejected: repository rules forbid it); rerun the unchanged CI snapshot (rejected: it retains the stale assertion).
