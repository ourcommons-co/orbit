---
id: BF-MWANZMAHN23H
title: Keep an empty field when zsh reads the dispatch guard's reply and the other tab-separated records
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on:
  - BF-MWEN534LX6K8
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a free task whose existing worktree carries its id only in a commit (the folder and branch name do not), the test 'a dispatch verdict with an empty reason keeps its where' in tests/ops-backlog.test.mjs passes: the guard's reply `dispatch<TAB><TAB><worktree>` reaches `_task_existing` with that worktree, in `_task_pick claude` and in `_task_headless <id> codex`, and no tab-IFS read of `_backlog_guard`'s reply is left in ops/agents.zsh (a source assertion, which also covers the read behind the typed outside-program confirmation). It fails on the code before the fix, where `_task_existing` is given an empty where."
    check:
      command: "grep -q 'a dispatch verdict with an empty reason keeps its where' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "With an Agent View job whose project folder is empty, the test 'a job record with an empty project keeps its task ids' in tests/ops-backlog.test.mjs passes: `_wt_clean` keeps the landed worktree of that job's task with the reason naming the job and its state, and `_wt_take` refuses that worktree naming the job and its state. It fails on the code before the fix, where the job's name is read as its ids."
    check:
      command: "grep -q 'a job record with an empty project keeps its task ids' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
  - id: AC4
    done: true
    text: "changelog.d/bf-mwanzmahn23h.md has one bullet: after the next `orbit update` a dispatch continues a task's existing worktree even when only its commits name the task, and a live Agent View job whose project is unknown keeps its worktree; there is nothing to opt out of."
    check:
      command: test -f changelog.d/bf-mwanzmahn23h.md
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/backlog.zsh }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: path, ref: tests/helpers/backlog-zsh-fixture.mjs }
    - { kind: path, ref: tests/backlog-detached-holds.test.mjs }
  outputs:
    - { kind: interface, ref: "_task_pick and _task_headless: the guard's reply keeps its where when its reason is empty", ac: [AC1] }
    - { kind: interface, ref: "_wt_clean and _wt_take: an Agent View job record with an empty project keeps its ids, name and state", ac: [AC2] }
    - { kind: doc, ref: changelog.d/bf-mwanzmahn23h.md, ac: [AC4] }
  effects:
    writes: ["ops/agents.zsh", "ops/backlog.zsh", "tests/ops-backlog.test.mjs", "changelog.d/bf-mwanzmahn23h.md", "backlog/bf-mwanzmahn23h.md", "docs/PROVIDERS.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a20826-58b0-7530-aab5-218af4b11694, usage: { input: 84403, cache_read: 2031744, output: 8703 }, context_pct: 38.6 }
---

## Reproduction and root-cause hypothesis

Before the runtime fix, on parent 78af5c2b, ran
`node --test --test-name-pattern='a dispatch verdict with an empty reason keeps its where|a job record with an empty project keeps its task ids' tests/ops-backlog.test.mjs`.
Both named regressions failed: `_task_pick` and `_task_headless` passed an empty second argument to
`_task_existing`; cleanup said `would remove` for the job's landed worktree; `_wt_take --check` returned 0
instead of refusing. The source assertion also found all three guard reads.

Hypothesis: zsh's whitespace-IFS read folds empty tab fields, shifting the guard's worktree from `where`
to `why` (ops/agents.zsh:1859, 1865, 2159) and the job's task ids out of `jids` (1332, 2480).
Replacing only the nullable-field readers with quoted tab splits should preserve these positions and make
both regressions pass without changing guard output; failure with correct field positions would refute it.

Confirmed after the fix: the same targeted command passes all seven tests/subtests. Both dispatch paths
receive the commit-associated worktree; cleanup reports `would remove 0 · kept 1` and names `lane name (working)`;
takeover refuses with `lane name, working`. Quoted tab splits preserve the empty fields in all three guard
reads and the five nullable job/session reads. Guard output is unchanged. `zsh -n` passes for both changed shells.
The full AC1/AC2 commands and affected files are checked locally; AC3 remains conditional on final-head CI,
with its local suite-green mark unset. Proposed task closure is accepted only with green CI and merge.

Sibling audit: the specified `_wt_tasks`, `_backlog_live_records` inner job loop, and `_wt_clean` background
session loop are fixed. `_wt_rows`, `_wt_facts`, and `_wt_preview` remain unchanged because only their final
field can be empty; the remaining tab readers have required earlier fields. No additional found work.
The affected operator-docs test required refreshing three source line references in docs/PROVIDERS.md after
the shell additions moved their anchors; no provider behavior or documentation claims changed.
Design consultation reused the existing splitting convention and real shell/Git consumers in the regression
tests; the complete queries and entry verdicts are recorded in the PR. Lesson: none.

## Original report

zsh's `IFS=$'\t' read -r a b c` treats a run of tabs as one separator, so an empty middle field is dropped and every
later field shifts left. T-MVZSK9Q8E0YG fixed this in `_backlog_live_records` (ops/backlog.zsh), where a detached
worktree's empty branch lost the worktree's task holds. The same read is still used on records that can carry an
empty field, as read at the head of that task's branch:

- `_task_pick` and the headless dispatch path in ops/agents.zsh read the guard's reply with
  `IFS=$'\t' read -r act why where <<< "$(_backlog_guard …)"` (three places). `guard` in ops/backlog_view.mjs answers
  `{ action: 'dispatch', why: '', where }` for a free task, so the reply is `dispatch<TAB><TAB><where>`: `where` lands
  in `why` and `_task_existing "$id" ""` runs. `_task_existing` then finds existing work only by folder or branch
  name, so a worktree that carries the id only in its commits is not continued and a new worktree is cut.
- The readers of `_agent_jobs` (`<project><TAB><ids><TAB><name><TAB><state>`) in `wt clean` and `_wt_take` lose a
  live job's ids when the project folder is empty (`linkScanPath` unset).
- Lower risk, same read: `_wt_tasks`, the inner jobs loop of `_backlog_live_records`, `_wt_rows` (which also omits
  detached worktrees from its display), and the other tab-IFS readers in ops/agents.zsh.

Split each record without losing empty fields, as `_backlog_live_records` now does: `f=("${(@ps:\t:)line}")`. Fix the
first two groups with their tests; for the third, change the read where a field can be empty and say in the pull
request which ones cannot. Do not change what the guard answers.

For the third group, a field before the last can be empty in the `_agent_jobs` readers (`_wt_tasks`, and the inner jobs
loop of `_backlog_live_records` in ops/backlog.zsh) and in `_wt_clean`'s reader of `_bg_sessions` (a row with no pid):
change those three. `_wt_rows`, `_wt_facts` and `_wt_preview` can only have an empty last field; leave them, and leave
which worktrees `_wt_rows` shows. ops/ops_menu.zsh has no such record reader on this tree: do not touch it.

Tests: the two named cases in tests/ops-backlog.test.mjs, next to the dispatch guard's existing cases, each run once
against the parent commit to see it fail. tests/backlog-detached-holds.test.mjs shows the fixture shape for a worktree
whose branch field is empty.

How the cases run with nobody at a terminal: `zshFixture` in tests/ops-backlog.test.mjs stubs the live probes, and 'no
double dispatch: an in-flight task with no live agent continues in the worktree the guard found, ...' is the model. For
`_task_pick`, stub `_task_select` to print a TODO row (T-RDY0IMPL0001). For both paths, replace `_task_existing` with one
that prints its two arguments and exits 0, so nothing launches. `_task_headless` refuses under an agent session unless
`ORBIT_ADMISSION_BY` is set: set it in the case's environment. For AC2, redefine `_agent_jobs` in the case to print
`<TAB>T-RDY0IMPL0001<TAB>lane name<TAB>working`, over a landed worktree whose branch carries that id.

Agent decision (2026-11-23, yolo): prove the outside-program read by the source assertion only. Why: that branch reads a typed confirmation from /dev/tty, which a headless run has no terminal for, and all three reads become the same split. Alternatives: a pseudo-terminal case (rejected: more machinery than the one-line read); leave it unproved (rejected: the body names three places).
Agent decision (2026-11-23, yolo): name which third-group readers change and which stay. Why: the fields that can be empty were read off this tree, so the implementer need not decide. Alternatives: convert every tab-IFS read (rejected: churn in readers that cannot lose a field); leave the choice open (rejected: nobody to ask).
