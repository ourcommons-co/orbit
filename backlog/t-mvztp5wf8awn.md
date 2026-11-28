---
id: T-MVZTP5WF8AWN
title: Remove the Agent View row when wt clean removes a Claude task worktree
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - BF-MVULJC6PXPT1
  - T-MVZTP613F46M
  - BF-MWSZH9NDLX6O
blocked_reason: null
created: 2026-11-02
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-03-dispatching-to-claude-background-rather-than-jus.md", session: 34e87158-bc49-442e-ac9a-0cca7c7de2d5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The case 'wt clean removes the Agent View row' in tests/ops-tooling.test.mjs runs _wt_clean, with the real `_bg_sessions` over a fixture claude, over a landed fixture worktree whose background session row (from `claude agents --json --all`, state done, cwd = that worktree, no process) is finished; it asserts `claude rm <id>` is called for that row before the folder moves and after the worktree's Orbit lock is released, that a live finished row there is stopped (`claude stop`) and then removed, and that no `claude rm` is issued for a row whose state is working or blocked (which keeps its worktree), whose cwd is another worktree or the main checkout, or in a dry run. It fails on the parent commit, which never calls `claude rm`."
    check:
      command: "grep -q 'wt clean removes the Agent View row' tests/ops-tooling.test.mjs && node --test tests/ops-tooling.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "_bg_sessions reads `claude agents --json --all` and prints pid, id, state and cwd for completed rows too (done, failed, stopped), so clean-up can match a row whose process has already exited, and whose pid is empty, to its worktree: the case '_bg_sessions lists completed rows with their folder' in tests/ops-tooling.test.mjs. A `claude rm` that fails (exit nonzero, e.g. the docs' `not deleted` case) keeps the worktree, its branch and its Orbit lock and reports 'could not remove session row', like the existing 'could not stop session' path: the case 'a session row that cannot be removed keeps the worktree and its lock'. Both fail on the parent commit."
    check:
      command: "grep -q '_bg_sessions lists completed rows with their folder' tests/ops-tooling.test.mjs && grep -q 'a session row that cannot be removed keeps the worktree and its lock' tests/ops-tooling.test.mjs && grep -q 'agents --json --all' ops/agents.zsh && node --test tests/ops-tooling.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    covers: suite-green
    text: The final PR head has a passing required ci-ok run, recorded with run id and head SHA in the PR body.
    check:
      command: npm test
      expected_exit: 0
  - id: AC4
    done: true
    text: "docs/OPS-MENU.md says, under '**Finished sessions go with their worktree**' and in 'wt clean ends only finished sessions', that the finished session's Agent View row is removed with the worktree (`claude rm`), so it no longer appears in ⌘2, and that a row that cannot be removed keeps the worktree. changelog.d/t-mvztp5wf8awn.md has one bullet saying so for the next `orbit update`; there is nothing to opt out of."
    check:
      command: "grep -q 'claude rm' docs/OPS-MENU.md && test -f changelog.d/t-mvztp5wf8awn.md"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: tests/ops-tooling.test.mjs }
    - { kind: path, ref: tests/ops-worktrees.test.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: interface, ref: "_wt_clean: the finished session rows of a worktree it removes are removed from Agent View, and a row that cannot be keeps the worktree", ac: [AC1, AC2] }
    - { kind: interface, ref: "_bg_sessions: pid, id, state and cwd of every background row, completed ones too", ac: [AC2] }
    - { kind: doc, ref: "docs/OPS-MENU.md, finished sessions and wt clean; changelog.d/t-mvztp5wf8awn.md", ac: [AC4] }
  effects:
    writes: ["ops/agents.zsh", "tests/ops-tooling.test.mjs", "tests/ops-worktrees.test.mjs", "tests/autonomy-flags.test.mjs", "tests/ops-backlog.test.mjs", "tests/transcript-lookup.test.mjs", "docs/PROVIDERS.md", "docs/OPS-MENU.md", "changelog.d/t-mvztp5wf8awn.md", "backlog/t-mvztp5wf8awn.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a2094e-7b00-7e33-a263-73e6c9640ba3, usage: { input: 117567, cache_read: 4668288, output: 20830 }, context_pct: 53.1 }
---

## What is wrong

Claude Code's Agent View (`claude agents`) fills with rows whose worktree no longer exists. Orbit's dispatch
starts each Claude task as a background session inside its worktree (`ops/agents.zsh` `_task_pick`, case `claude`,
`claude --bg ... -n <name> <brief>`). When the task is finished and `wt clean` (or Ops CLEAN UP)
removes the worktree, Orbit's only Agent View verb is `claude stop` (`_wt_stop` in `ops/agents.zsh`, called by
`_wt_clean` just before the folder is moved to trash, and only when the session's live `claude bg`
process sits inside that worktree). Stopping keeps the row: Claude's Completed group "holds finished,
failed, and stopped sessions together" (https://code.claude.com/docs/en/agent-view). Orbit never runs `claude rm`
anywhere in `ops/`, `chain/`, `lib/`, `plugin/` or `bin/`. Result: every cleaned worktree leaves a row that opens
onto a dead tree.

A second gap: `_bg_sessions` (`ops/agents.zsh`) runs `claude agents --json` without `--all`, so a session
whose process has already exited (done, failed, stopped) is not in the list and `_wt_clean` cannot match it to the
worktree it is about to remove. Claude's docs: the default list is live sessions plus background sessions "still
working or blocked even when their process has exited"; `--all` adds completed sessions; each row carries `id`,
`sessionId`, `cwd`, `kind`, `state` (working/blocked/done/failed/stopped), `pid`/`status` while alive, `name`;
`--cwd <path>` filters by start directory.

Operator report (2026-11-03): "piles of rows in claude agents ... others are appearing but when you try and open it,
the tree is dead." Verified cause above; the operator thought it might be Claude's intended design. It is not: the
docs give `claude rm <id>` ("removes the session row and a worktree Claude created for it when that's safe to
delete"; "A directory that's already gone clears immediately") and Orbit never calls it.

## Root-cause hypothesis

`_wt_clean` owns the worktree's end of life (unlock, trash, prune) but not the session row's. The fix is to make
the row part of the same lifecycle: for each finished row whose `cwd` is the worktree being removed, `claude stop`
(if still alive) then `claude rm <id>`, before the folder moves. Rows in state working or blocked keep the worktree,
as today ("agent running"). A row whose cwd is the main checkout is never touched (`wt clean` never judges main).
Evidence that confirms: with the fix, the fixture's `claude rm` stub records the row id; on the parent
commit it records nothing.

## How

Follow templates/kinds/bugfix.md: reproduce first with the fixture (stub `claude` on PATH as
tests/ops-tooling.test.mjs already does for `claude agents --json`, in its `zsh` helper's `_bg_sessions` stub; the real-command
probe in BF-MVHDYJN6V8F4 shows why stubs matter), state the hypothesis, consult the design map, fix, record cause.
Keep the order `_wt_stop` → `claude rm` → `mv "$wpath"` ('wt clean stops only finished background sessions (source)'
in tests/ops-tooling.test.mjs already pins stop before move). Do not delete rows for live sessions, the main checkout,
brainstorm sandboxes (locked `orbit:brainstorm=<slug>`) or any worktree `wt clean` keeps. `claude rm` on a locked
worktree is refused by Claude ("not deleted"); the companion task T-MVZTP613F46M releases Orbit's session lock at
session end, but a crashed session's lock is still there, so order rm after the unlock.

Rules:

- Rows match a worktree by cwd only (the worktree's path or below it). Removed: rows in state done, failed or stopped,
  and the ones this run just stopped. A working or blocked row there with no process keeps the worktree as
  `agent running`, as one with a process does. An idle row that was not stopped is not removed.
- `_wt_retire` unlocks and moves inside the transition lock, which must be held for a few git commands only, so
  `claude rm` does not run there. When there are rows to remove: after the last look (`_wt_recheck`), unlock in a
  transition of its own (`_wt_transition _wt_unlock_orbit "$wpath" "$wlockwhy"`), run `claude rm` for each row, then
  `_wt_transition _wt_retire "$wpath" ''`, whose compare keeps the worktree if a launch reserved it meanwhile. When rm
  or that retire fails, put the judged lock back with `git worktree lock` (git refuses if another lock has come, which
  is right). With no rows, the path is as it is today.
- `claude rm` may delete the folder itself (a worktree Claude made). If the folder is gone after a successful rm, prune
  and count it removed.
- A session record's pid can be empty: split `_bg_sessions` records without losing empty fields, as BF-MWANZMAHN23H does.
  A record with no cwd field (the existing stubs print three fields) matches no worktree.
- The fixture's `zsh` helper stubs `_bg_sessions`: the new cases evaluate its real text from ops/agents.zsh after the
  stubs, with a fixture claude on PATH; no real claude runs.

Siblings to list as found work, not to fix here: a session launched from the main checkout for an `ORBIT_WT`
worktree (`launch=$ORBIT_MAIN` in `_task_pick`, switched only for `.claude/worktrees/`) has cwd main and
is never matched to its worktree; the continue path that adds a second row per worktree is T-MVZTP65OSH7B.

Agent decision (2026-11-23, yolo): unlock in its own transition, run claude rm outside any, then retire expecting no lock. Why: rm waits on Claude, and every launch waits on the transition lock; the retire's compare already keeps a worktree reserved in between. Alternatives: rm inside _wt_retire (rejected: a slow claude would stall every launch); rm after the move, which Claude's docs allow (rejected: AC2 keeps the worktree when rm fails).
Agent decision (2026-11-23, yolo): remove only done, failed and stopped rows, and rows this run stopped. Why: the project incident the body cites, idle shown as done. Alternatives: every state `_wt_clean` counts as finished (rejected: idle is one); match by process folder too (rejected: a session entered from the main checkout has its row there, which is never touched).

## Design map and project map

Consult before the fix (routed domains: architecture-and-boundaries, interfaces-and-apis, process-and-delivery).
Entries already read in the seedling that bear on this task:

- BVC-11-CENTRAL_AGENT_VISIBILITY (rule): one place must list every active agent task and its state; stale rows
  defeat that check.
- BRAS-S022-HARNESS_OWNS_CONTROL_PLANE and AGR-02A-HARNESS_SIX_SURFACES: session lifecycle and inspectable state
  are the harness's (Orbit's) to own, not the provider list's.
- PHF95FE7B19230DC6DDB40-S1-UNTAKE_ONLY_REMOVES_LAUNCH_LOCKS (convention): the release helper removes only launch
  locks; "such [dead session] locks need another cleanup path": `wt clean` is that path and stays so.
- PHDE391E17FBC34F7534C7-S1-INTERRUPT_AND_IDLE_SHOWN_AS_DONE (incident): do not treat idle or interrupted as done;
  only rows Claude reports as done/failed/stopped, on a landed branch, are removable.
- PH6DEC12BEBAFD0185B892-S1-ONLY_FOLDER_AND_CHILD_HOLDS_BIND_IDLE: folder and child holds bind; a by-path hold from
  an idle agent does not.
- PHD7D1A7C6D22CCC756A9B-S1-DECK_RESULT_SOURCES_PER_SURFACE: docs/OPS-MENU.md must name where the row goes after
  clean-up (it no longer appears in ⌘2).

## Tests that prove it

- tests/ops-tooling.test.mjs: a named case 'wt clean removes the Agent View row' with a fixture `claude` stub that
  answers `agents --json --all` from a table (rows: done in the cleaned worktree; working in another; done with cwd
  main; stopped with a cwd that no longer exists) and records `stop`/`rm` calls; assert exactly the first row is
  removed, after stop and before move, and the others are untouched.
- A failure mode: `claude rm` exits 1; the worktree is kept and the result line says 'could not remove session row'.
- A source pin that `_bg_sessions` passes `--all` and emits cwd.
- Update docs/OPS-MENU.md's CLEAN UP / `wt clean` text to say the session row is removed with the worktree.

## Related

Seedling: ~/orbit-dev-ideas/2026-11-03-dispatching-to-claude-background-rather-than-jus.md. Archived:
T-MVUD3KAWIMP3 (launch study; stopped rows need `--all`, :194-197), BF-MVEWBSCR3A6B, BF-MVHDYJN6V8F4,
BF-MVEX7TIP7717 (workaround `claude stop <id>`), T-MVPWSPLKQS3X. Companions minted with it: T-MVZTP613F46M (lock
release), T-MVZTP65OSH7B (continue path), T-MVZTP6AGE4NH (Codex label), T-MVZTP6F5SCN1 (one view).

## Reproduction and root cause

Before changing runtime code, ran `node --test --test-name-pattern 'wt clean removes the Agent View row|_bg_sessions lists completed rows with their folder|a session row that cannot be removed' tests/ops-tooling.test.mjs` against parent 1793d69c: all three failed. The query returned no completed rows; cleanup recorded only `stop live` instead of stop and two removals; the failure fixture lost its worktree rather than reporting a row removal failure.

Hypothesis: `_bg_sessions` (ops/agents.zsh:429) drops completed rows and cwd, and `_wt_clean` (ops/agents.zsh:1474-1490) stops processes then retires folders without retiring their rows. Matching completed rows by cwd and removing them after unlock, before retire, should make these fixtures pass; a missing rm call or removal on rm failure would refute the fix.

## Implementation and evidence

The three reproductions now pass. `_bg_sessions` includes completed rows and cwd, preserving an empty pid. Cleanup matches rows by cwd only, keeps working/blocked rows even without a process, and removes only done/failed/stopped rows or rows this run stopped. The existing merged-PR, dirty-tree, live-agent and lock checks still apply. Removal unlocks in a short transition, runs Claude outside it, then retires expecting no lock. Failures restore the judged lock without overwriting a new reservation. A folder already removed by Claude is pruned and counted.

Additional fixtures cover child cwd, missing cwd, a similar path prefix, idle rows, dry runs, failed rm, failed move, a launch reservation during rm, and Claude deleting the folder itself. All Claude calls use the fixture executable; no real session is stopped or removed.

Agent decision (2026-11-24, yolo): apply the existing merged-PR guard to processless completed rows too. Why: row removal is part of the same landed-session lifecycle. Alternatives: remove any terminal row on an ancestor branch (rejected: bypasses the session merged-PR guard); keep all processless rows (rejected: leaves the reported stale rows).

## Found work

- `_task_pick` still launches Claude from main for worktrees outside `.claude/worktrees/`; those rows have cwd main and cannot be matched here. Recorded only, as the task explicitly excludes launch routing.
- T-MVZTP65OSH7B: continuing a task can add a second Agent View row; the existing companion owns that fix. No duplicate task minted.

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when wt clean changed session state or worktree locks"; "Prefer fixture provider commands over live sessions when testing destructive worktree cleanup"; "Prefer matching session rows by cwd and explicit terminal states when retiring worktrees"; "Prefer short lock transitions and compare before retire when external cleanup commands can fail"
- PH7D158585DA3BC5D88CF5-S1-WT_CLEAN_PROTECTED_WORKTREES: applied: cleanup retains the merged-PR and existing safety guards; regression fixtures cover dry runs and kept worktrees.
- SEAG-13B-INTERACTION_TEST_STATE_CHANGING_ONLY: applied: fixtures verify stop/rm side effects and their ordering alongside folder, branch and lock state.
- CLAG-09A-EXPLICIT_STATE_MACHINE_GUARDS: applied: explicit working/blocked blockers and done/failed/stopped removal eligibility.
- ADP-12-HANDLING_STRATEGY_TOOLKIT: applied: failed row removal reports its id, keeps the tree and restores the judged lock where possible.

Lesson: none.


## CI fixture repair

Run 45224230568 failed twice on the unchanged head: attempt 1 expected a transcript mtime ending `.714Z` and read `.713Z`; the one permitted recovery used so far (attempt 2) expected `.267Z` and read `.266Z`. Both failures are `tests/transcript-lookup.test.mjs:60`, in the existing `lists subagent transcripts and their newest change` case; all paths and idle_minutes agreed. Shards 1 and 2, including acceptance evidence, passed. A local filesystem probe round-tripped those fractions, so this is platform-dependent; the CI failures are the reproduction evidence.

Hypothesis before the repair: the fixture assumes a fractional-second Date round-trips exactly through utimes and filesystem mtime. This activity-selection test needs a recent timestamp, not fractional-second precision. Using an integral-second fixture should preserve the newest-transcript and idle-minute assertions while removing the precision mismatch. A repeated mismatch in this case would refute that repair.

Agent decision (2026-11-24, yolo): use a whole-second recent timestamp in the existing transcript fixture as the first CI repair round. Why: the same filesystem precision failure repeated, and the required gate needs a deterministic fixture. Alternatives: another unchanged rerun (rejected: the same cause supplies no new transient evidence); read the stored timestamp back for the expected value (rejected: adds an unnecessary filesystem oracle when integral seconds suffice for this selection test).
