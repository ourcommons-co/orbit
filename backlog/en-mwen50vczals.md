---
id: EN-MWEN50VCZALS
title: "Add an unattended clean-up mode that removes only worktrees no one is in and ends no session"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: 
  - BF-MWEN50MPNDHM
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit wt clean --unattended` removes a clean, merged worktree that no process is in, and keeps, each with its own named blocker: a worktree with an idle interactive agent whose branch has a merged pull request (the manual run would end that session); one with a finished background session; one a live agent holds by path, working or idle; one with any process whose working directory is inside it (a shell, a dev server); one carrying an orbit:launch= lock of any age; and one created less than 15 minutes ago. It ends no process and closes no tab. tests/ops-worktrees.test.mjs proves each row in the test 'unattended clean-up removes only what no one is in'."
    check:
      command: "grep -q \"^test('unattended clean-up removes only what no one is in'\" tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The unattended run fails closed and stays cheap: it refuses (removing nothing, exit non-zero) when the process probe does not return the sentinel row for the run's own pid, when any live-agent probe fails, or when the base cannot be fetched; it makes no gh call (a stub gh that fails the test if invoked); it fetches the base only when FETCH_HEAD is older than 10 minutes; it removes at most 5 worktrees in one run and reports how many eligible ones remain; it exits 0 at once when another clean-up holds the whole-run lock; and it does nothing when `orbit load check` refuses. The test 'unattended clean-up fails closed and makes no GitHub call' passes."
    check:
      command: "grep -q \"^test('unattended clean-up fails closed and makes no GitHub call'\" tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: behaviour-test
    text: "With `worktrees.autoClean` false in the project's config, `orbit wt clean --unattended` exits 0 having judged and removed nothing and says the project turned it off; the manual `wt clean` is unaffected. Each unattended run that removed something, kept something that needs the operator, or refused writes one line to the activity log naming the counts and the reason. The test 'unattended clean-up honours the opt-out and logs one line' passes in tests/ops-worktrees.test.mjs, and plugin/lib/config.mjs validates the key: the test 'config accepts worktrees.autoClean and refuses a non-boolean' in tests/config.test.mjs passes."
    check:
      command: "grep -q \"^test('unattended clean-up honours the opt-out and logs one line'\" tests/ops-worktrees.test.mjs && grep -q \"^test('config accepts worktrees.autoClean and refuses a non-boolean'\" tests/config.test.mjs && node --test tests/ops-worktrees.test.mjs tests/config.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's WORKTREES section describes the unattended mode: what it removes, every blocker it adds, that it never ends a session, the cap, the opt-out and that an editor whose working directory is elsewhere is invisible to it. Review item: the check pins the flag and the phrase 'never ends a session'; that each blocker is described is reviewed in the pull request. docs/CONFIG.md documents `worktrees.autoClean`, lib/operator-help.mjs lists the flag, and changelog.d/ holds a fragment naming the opt-out."
    check:
      command: "grep -q -- '--unattended' docs/OPS-MENU.md && grep -q 'never ends a session' docs/OPS-MENU.md && grep -q 'autoClean' docs/CONFIG.md && grep -q -- '--unattended' lib/operator-help.mjs && grep -q 'autoClean' changelog.d/en-mwen50vczals.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: ops/load.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: interface, ref: "orbit wt clean --unattended", ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/ops-worktrees.test.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: plugin/lib/config.mjs, ac: [AC3] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC4] }
  effects:
    writes: [ops/agents.zsh, bin/orbit, plugin/lib/config.mjs, lib/operator-help.mjs, tests/ops-worktrees.test.mjs, tests/config.test.mjs, docs/OPS-MENU.md, docs/CONFIG.md, changelog.d/en-mwen50vczals.md]
    changes: [cli-surface, config-schema]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: gpt-6-astra, harness: codex, session: 01a22c9e-5a72-7b43-8087-620393a66438, usage: { input: 115699, cache_read: 3466752, output: 10463 }, context_pct: 53.2 }
---

Nothing removes a worktree after an Ops dispatch, a headless dispatch or a drain lands; clean-up is manual because
`wt clean` ends idle sessions and closes their tabs, so it must not fire while the operator works in one
(docs/OPS-MENU.md, "Nothing runs the clean-up for you"). On one machine's copy of an adopting project, 25 of 43
leftover worktrees were clean and already merged: nothing blocked them but that nobody had run clean-up.

This task adds the mode that is safe to run with nobody watching. EN-MWEN512Z6MB7 wires its triggers.

## Behaviour

`orbit wt clean --unattended` (and `wt clean --unattended`) runs the one judge, `_wt_clean` in ops/agents.zsh, with
these differences. `-n` composes with it.

- **It never ends a session and never closes a tab.** `istop`, `bgstop` and `rest` holders all become blockers:
  any agent process or background session in the worktree keeps it, idle or not, merged pull request or not.
- **Any process in the worktree keeps it.** One `lsof -d cwd` pass (as `_wt_procs` does for the view) makes every
  process whose working directory is inside the worktree a blocker: a tab's shell, a dev server, the headless
  monitor and its provider (both run with the worktree as cwd, ops/dispatch_headless.mjs). Do not rely on Ghostty
  tab records: a detached run sees none.
- **The probe proves itself.** `_wt_procs` today hides an `lsof` failure behind `2>/dev/null`. The unattended run
  requires the row for its own pid in the probe's output, and refuses without it.
- **A launch lock of any age keeps the worktree.** plugin/lib/worktree-owner.mjs reads an `orbit:launch=` lock
  older than 10 minutes as unlocked; the manual run may release it, the unattended run does not.
- **A new worktree is kept.** Created less than 15 minutes ago, by the mtime of `<git admin dir>/commondir`
  (written once, at creation; the admin dir's own mtime changes with every index write). This closes the window
  between a launch cutting a worktree (`_bg_wt`) and reserving it (`_wt_take`), when it is unlocked, clean and at
  the base commit. This blocker applies to the unattended mode only: the manual run's tests clean just-made
  worktrees.
- **No GitHub call.** Skip `_ops_merged_refresh` and `_ops_prs_refresh`: the merged-PR guard exists only to end
  sessions, and this mode ends none.
- **A fresh base.** Fetch `origin/<base>` unless FETCH_HEAD is under 10 minutes old (a launch has just fetched);
  refuse the run if the fetch fails.
- **Bounded.** At most 5 removals per run, oldest first; skip the run when `orbit load check` refuses, since each
  removal deletes a full install (docs/OPS-MENU.md, "File events").
- **Deletion as today.** A removed worktree goes through the existing trash rename and `_wt_sweep_trash`.
- **Quiet and visible.** No toast, no progress phases; one activity-log line when it removed, kept something that
  needs the operator, or refused.
- **Opt-out.** `worktrees.autoClean: false` in `.orbit/config.json` makes the unattended run a no-op.

## Edge cases

- A machine without `lsof`, or where it cannot read other users' processes: refuse.
- No zsh: `bin/orbit wt` already needs zsh; the caller treats a missing zsh as "not run" (EN-MWEN512Z6MB7).
- The brainstorm space and permanent worktrees: skipped before judging, unchanged.
- A foreign (non-`orbit:`) lock: kept, unchanged.
- A sleeping laptop wakes mid-run: the re-check before each removal (BF-MWEN50MPNDHM) still holds.
- Run from a dev copy against its own repository: allowed, as `wt clean` is.

## Where the code is (checked at 43cd7f01, 2026-11-27)

In ops/agents.zsh: `_wt_clean` (line 1315), `_wt_clean_alone` (1187), `_wt_recheck` (1213, BF-MWEN50MPNDHM's
re-check), `_wt_procs` (1663; its `lsof ... 2>/dev/null` is at 1667), `_wt_sweep_trash` (1584). `bin/orbit`'s `wt`
usage names only `clean [-n]`. `LAUNCH_WINDOW_MS` is 10 minutes in plugin/lib/worktree-owner.mjs. There is no
`worktrees` config key yet: plugin/lib/config.mjs has only `paths.worktrees`. Nothing in the repository names
`--unattended` or `autoClean`, so every check below fails today.

The activity log is `~/.cache/ops/activity.log`, moved by `OPS_ACTIVITY_LOG` (docs/OPS-MENU.md, where the log is
described); a test sets that variable to a temporary file. tests/operator-docs.test.mjs refuses the text
`activity.log` inside the clean-up passage of docs/OPS-MENU.md, so document the log line where the activity log is
described and say "the activity log" in the clean-up passage.

Files this task creates: changelog.d/en-mwen50vczals.md. Its edits to bin/orbit and plugin/lib/config.mjs are on
the Router's medium severity list, hence `consequence: high`; `worktrees.autoClean` is a config key and
`--unattended` a command flag, hence the two surfaces under `effects.changes`.

## Tests that prove it

The three named tests in tests/ops-worktrees.test.mjs, zsh runs behind `{ skip: NO_ZSH }` with source-level pins
beside them (CI installs zsh on its Ubuntu shards). Keep the existing manual-mode tests unchanged, including 'a
process left running in an eligible worktree is a warning, and wt clean still removes it': the unattended test
asserts the opposite for this mode. A failure-mode case per refusal. In tests/config.test.mjs, the named test
loads a fixture config with `worktrees.autoClean` true, false and absent (accepted; absent reads as on) and
`"no"` (refused, the message naming the key).

Each check greps for its named test at the start of a line, then runs the file, so it fails until the test exists.

Design map: RI-S004-STEADY_STATE_RECYCLE_ACCUMULATIONS (every accumulating resource has a recycler),
GSD-S001-LAZY_EXPIRY_CLEANUP (clean on access, lightly), SDAE-22-BACKGROUND_JOB_SPEC_FIELDS (name, trigger, failure
state and visibility for a background job), PH7D158585DA3BC5D88CF5-S1-WT_CLEAN_PROTECTED_WORKTREES and
PH7D158585DA3BC5D88CF5-S1-REUSE_WT_CLEAN_FOR_CRASHED_RUNS (one removal rule, never a second).

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Operator decision (2026-11-13): automatic clean-up is on by default for every adopting project, with a config opt-out. Options considered: off and opt-in per project; on but report-only for a first release.

Operator decision (2026-11-13): a worktree the automatic clean-up removes is deleted at once, as the manual clean-up does; no rest period in the trash. Options considered: 24 hours minus node_modules (the agent's recommendation, to rescue an ignored file); 7 days.

Agent decision (2026-11-13, yolo): the unattended mode fetches the base unless it was fetched in the last 10 minutes, and skips the run when the fetch fails. Why: a design review showed a stale local base is unsafe after a rewritten base, and a drain's end run would otherwise see none of what the drain landed; a git fetch uses no GitHub API allowance. Alternatives: judge against the local ref with no fetch (rejected: unsafe after a rewritten base, and blind to what a drain just landed); fetch on every run (rejected: a launch has just fetched, so it would repeat the same network call).

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.


Agent decision (2026-11-30, yolo): refresh the strict cwd probe before each removal and refuse omitted other-user processes as well as missing self evidence. Why: a process may enter after the initial snapshot, and a self row alone does not prove cross-user visibility. Alternatives: reuse the initial cwd snapshot throughout (rejected: a wake or newly started shell could be deleted underneath); trust the self row alone (rejected: lsof can silently omit other users).

Agent decision (2026-11-30, yolo): retain the resolved worktrees directory and expose the new switch as worktreesConfig.autoClean, with worktrees.autoClean supported by config get. Why: existing callers consume resolved worktrees as a path. Alternatives: change resolved worktrees into an object (rejected: breaks existing consumers); read raw JSON in the shell (rejected: bypasses shared validation and defaults).

Agent decision (2026-12-01, yolo): use a 10 ms whole-run lock timeout for unattended clean-up. Why: zsh on macOS reports zero-timeout contention as a generic error, while a positive timeout distinguishes a held lock from an actual locking failure. Alternatives: use a zero timeout (rejected: fails the successful-skip contract on macOS); treat every locking error as a skip (rejected: conceals filesystem and lock failures).
