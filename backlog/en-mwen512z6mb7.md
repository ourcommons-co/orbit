---
id: EN-MWEN512Z6MB7
title: "Run the unattended clean-up after each launch and at a drain's start and end"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: 
  - EN-MWEN50VCZALS
  - EN-MWEN51ZEEU2R
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "After a launch has reserved its worktree, each of the interactive task dispatch (claude, codex, mirror and routed), `_task_headless`, the mint launch and the brainstorm launch starts `orbit wt clean --unattended` detached, outside launch.lock, without waiting for it; a clean-up that exits non-zero or cannot start never fails or delays the launch. A per-repository stamp written when a run starts makes a second trigger within 10 minutes a no-op, so ten launches in a row start one clean-up. tests/ops-tooling.test.mjs proves it with a stub orbit that records its calls, in the test 'a launch starts one unattended clean-up and never waits on it'."
    check:
      command: "grep -q \"^test('a launch starts one unattended clean-up and never waits on it'\" tests/ops-tooling.test.mjs && node --test tests/ops-tooling.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit drain` starts the unattended clean-up once after its first gather and once after it has written its report, the second time ignoring the 10-minute stamp, on a clean end, a STOP file and a SIGINT or SIGTERM alike; the child is detached and unref'd so the loop's exit never waits on it; a host without zsh, or a clean-up that fails, is logged in the drain's log.jsonl and changes neither the report nor the exit code. tests/drain.test.mjs covers the three ends and the failing clean-up in the test 'a drain starts the unattended clean-up at its start and end'."
    check:
      command: "grep -q \"^test('a drain starts the unattended clean-up at its start and end'\" tests/drain.test.mjs && node --test tests/drain.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's clean-up paragraph says what now runs the clean-up and when (each launch, a drain's start and end, the BATCH supervisor at a run's end), that the manual `c` and `wt clean` are unchanged and still the only runs that end idle sessions, and how to turn it off; docs/DRAIN.md names the two drain runs; tests/operator-docs.test.mjs is updated with the paragraph it splits on; the dispatch brief (ops/task_brief.mjs) tells the agent to leave its worktree in place when it finishes, since Orbit removes it once landed; a changelog fragment says what the next orbit update changes and the opt-out. The test 'the clean-up paragraph names what runs it automatically and the opt-out' in tests/operator-docs.test.mjs pins the paragraph."
    check:
      command: "grep -q \"^test('the clean-up paragraph names what runs it automatically and the opt-out'\" tests/operator-docs.test.mjs && grep -q 'wt clean --unattended' docs/DRAIN.md && grep -q 'leave its worktree in place' ops/task_brief.mjs && grep -q 'autoClean' changelog.d/en-mwen512z6mb7.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "orbit wt clean --unattended", from: EN-MWEN50VCZALS }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: plugin/lib/launch-lock.mjs }
  outputs:
    - { kind: path, ref: ops/agents.zsh, ac: [AC1] }
    - { kind: path, ref: tests/ops-tooling.test.mjs, ac: [AC1] }
    - { kind: path, ref: ops/drain.mjs, ac: [AC2] }
    - { kind: path, ref: tests/drain.test.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
  effects:
    writes: [ops/wt_autoclean.mjs, ops/agents.zsh, ops/drain.mjs, ops/task_brief.mjs, tests/ops-tooling.test.mjs, tests/drain.test.mjs, tests/operator-docs.test.mjs, tests/templates.test.mjs, tests/dispatch-headless.test.mjs, tests/helpers/drain-fixture.mjs, tests/autonomy-flags.test.mjs, tests/helpers/router-site.mjs, docs/OPS-MENU.md, docs/DRAIN.md, changelog.d/en-mwen512z6mb7.md]
    changes: [run-log]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22ed7-f020-7932-8f08-792c3c6ee40d, usage: { input: 141016, cache_read: 9479552, output: 35943 }, context_pct: 36.8 }
---

EN-MWEN50VCZALS adds a clean-up mode that is safe with nobody watching. This task makes it run: at the moments the
operator or a drain is already starting work, so no timer, no scheduled job and no GitHub call is added.

## Where

- **zsh launches** (ops/agents.zsh): after `_wt_take` succeeds in `task` (claude, codex, mirror, routed),
  `_task_headless`, and the mint and brainstorm tab wrapper (`_agent_launch` after `_agent_reserve`). Triggering
  after the reservation means the launch's own worktree is already locked when the clean-up judges.
- **Drain** (ops/drain.mjs `main`): after the first gather, and after `report.json` and `REPORT.md` are written.
  A drain's lanes go through `_task_headless`, so the stamp absorbs their triggers.
- **Not here:** BATCH and program runs keep the supervisor's run-end `orbit wt clean` (chain/briefs/SUPERVISOR.md
  section 3). `orbit update` and Ops menu refreshes do not trigger it.

## Where the code is (checked at 43cd7f01, 2026-11-27)

In ops/agents.zsh the launch sites are `task`'s claude, codex, mirror and routed branches, `_task_headless` (line
2264) and `_agent_launch` (2713) after `_agent_reserve` (2656). A drain's lanes and Morse's launches both go through
`orbit dispatch --headless` and end in `_task_headless`, so the stamp covers them. In ops/drain.mjs the report is
written near the end of `main`, just before `drainEnded` (line 1026) is called.

**The signal end.** `drainEnded` deliberately starts nothing when a drain ends on a signal ("a signal is the restart
path"), and tests/drain.test.mjs pins that for the project-map refresh. AC2 asks for the clean-up on a signal too.

Agent decision (2026-11-27, yolo): the end-of-drain clean-up is its own call beside `drainEnded`, not inside it, so it runs on a signal while the refresh still does not. Why: the clean-up is cheap, idempotent and guarded by its own lock, while the refresh is a paid model run that a restart would repeat; AC2 and the operator's "at a drain's end" stand as written. Alternatives: start it from `drainEnded` and skip it on a signal (rejected: contradicts AC2, and an interrupted drain is exactly when landed worktrees are left); reverse `drainEnded`'s signal rule for everything (rejected: restarts the refresh on every Ctrl-C, outside this task).

The drain's report block is also rewritten by EN-MWEN51ZEEU2R (a live report). That task lands first
(`depends_on`): this task's "after it has written its report" hooks the final write of the report that task
introduces, and AC2's test drives the same ends. Files this task creates: changelog.d/en-mwen512z6mb7.md.

## Rules

- Detached (`nohup`, HUP ignored, output to a log under the user's cache), never inside `launch.lock`
  (plugin/lib/launch-lock.mjs): a 10-second sweep there would hold up every other launcher.
- The stamp is written at the start of a run, not its end, so parallel launches do not each start one.
- `worktrees.autoClean: false` stops the trigger before it spawns anything.
- A trigger never changes a launch's exit code or output.

## Edge cases

- A launch that fails after the trigger: the clean-up still runs; harmless.
- A dispatch that reuses a task's existing worktree: reserved before the trigger, so its lock protects it; the
  compare-and-unlock of BF-MWEN50MPNDHM covers the remaining window.
- The drain is killed with SIGKILL: no end run; the next launch or drain start runs it.
- Two repositories on one machine: the stamp and the whole-run lock are per repository.

## Docs and tests this deliberately changes

docs/OPS-MENU.md's "**Nothing runs the clean-up for you**" paragraph is rewritten. tests/operator-docs.test.mjs
splits on that literal heading (lines 246 and 267 at 43cd7f01), forbids `activity.log` inside the section (262) and
pins the supervisor sentence (277): change those assertions with the paragraph, and add the named test of AC3 beside
them. This reverses the documented manual-only
decision, on the operator's decision below.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Operator decision (2026-11-13): automatic clean-up is triggered by every launch and at a drain's end, "to make the most of intervals like that without increasing chron job load and potentially unnecessary github actions or tokens". Options considered: a schedule; a trigger when a pull request lands.

Operator decision (2026-11-13): automatic clean-up is on by default for every adopting project, with a config opt-out. Options considered: off and opt-in per project; on but report-only for a first release.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

Agent decision (2026-12-01, yolo): share the launch and drain stamp transaction and detached failure monitor in ops/wt_autoclean.mjs. Why: one atomic per-repository throttle covers both entry points and the monitor can log failures after a drain exits. Alternatives: duplicate stamp logic in zsh and Node (rejected: concurrent callers could disagree); wait for the cleaner in the drain (rejected: delays exit and loses the detached contract).

Agent decision (2026-12-01, yolo): opt unrelated launch, dispatch and drain fixtures out of automatic clean-up while dedicated launch and drain fixtures keep it enabled. Why: those fixtures own their agent monitors, not an independent detached cleaner, so deleting their temporary HOME can race its cache writes. Alternatives: wait for the cleaner in dispatch (rejected: violates the feature contract); stub the trigger in every fixture (rejected: bypasses the real opt-out and couples fixtures to implementation details).
