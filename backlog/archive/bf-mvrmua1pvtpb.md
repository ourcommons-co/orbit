---
id: BF-MVRMUA1PVTPB
title: Keep MEMORY's proposal viewer producer out of fzf's terminal modes, as ACTIVITY's is
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-ops-fixes-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "MEMORY's proposal viewer (`_ops_memory_proposal` piped into `ops_fzf`, ops/ops_menu.zsh) keeps fzf's terminal in raw mode after its real Node producer (markdown_view.mjs) exits, and Escape returns to the menu, as T-MVKEMZVU3KWT made ACTIVITY do. A named PTY test in tests/ops-ui.test.mjs, 'remaining producer: MEMORY proposal stays raw after its real Node producer exits; Escape returns', fails on the parent commit, where the producer shares the terminal's stdin."
    check:
      command: "grep -q 'remaining producer: MEMORY proposal stays raw after its real Node producer exits' tests/ops-ui.test.mjs && node --test --test-name-pattern='remaining producer' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A producer failure stays visible and Escape returns without work, and the three ACTIVITY cases T-MVKEMZVU3KWT added still pass."
    check:
      command: "grep -q 'remaining producer: MEMORY proposal producer failure' tests/ops-ui.test.mjs && node --test --test-name-pattern='remaining producer' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 4.583038, session: a82734c3-e91a-42c2-9a28-b5d0508550d9, usage: { input: 1064, cache_creation: 107925, cache_read: 3672791, output: 29914 } }
---

**What is wrong.** MEMORY's proposal viewer pipes `_ops_memory_proposal` (its `node markdown_view.mjs`) into
`ops_fzf` with the terminal as stdin. That is the producer/raw-mode race T-MVKEMZVU3KWT (PR #825) fixed for
ACTIVITY: a producer that inherits the terminal can leave fzf's terminal modes wrong when it exits. The producer's
stderr already goes to /dev/null, so only stdin is open to the race.

Found by run 2026-10-27-1-ops-fixes-0-1, unit 2 (T-MVKEMZVU3KWT, bugfix step 7's sibling search). Minted at the
ops-fixes stage-end boundary of program 2026-10-27-1 (mint slot 19).

**Root-cause hypothesis.** The producer inherits the terminal's stdin. Confirm with AC1's PTY test on the parent
commit.

**Fix shape (the implementer confirms).** Apply the change PR #825 made for ACTIVITY's streaming rows (read its diff
in ops/ops_menu.zsh first) to the proposal viewer's producer. Bugfix step 7: grep ops/*.zsh for other `| ops_fzf`
producers that run a child process with terminal stdin, and list them as found work.

## Tests that prove it

- The reported input as its own named PTY case beside 'remaining producer: ACTIVITY stays raw after its real Node
  producer exits; Escape returns' (same skip condition, NO_SIBLING_PTY): red on the parent commit.
- A failure mode: a failing producer (markdown_view.mjs exiting non-zero) stays visible, and Escape returns without
  work.

## Cause (confirmed 2026-10-29)

Both new PTY cases fail on the parent commit (2128311a) at the driver's `producer restored canonical/echo mode
beneath fzf` assertion: markdown_view.mjs started before fzf's raw initialisation, inherited the terminal as stdin,
saved its cooked termios at startup and put them back on exit, under the live viewer. `_ops_memory_proposal </dev/null`
gives the producer a non-terminal stdin, so Node has nothing to restore; its stderr was already /dev/null and the
summary reaches fzf through the pipe as before. With the one-line change both cases pass and ACTIVITY's three still do.

Sibling search (bugfix step 7): the other `| ops_fzf` producers are detached (`</dev/null 2> >(cat >&2)`: ACTIVITY,
UNBLOCK, TOKENS, LOAD, MERGE QUEUE, memory topic, backlog full, NOT LANDED, program status, work type), builtins
(`print`, `printf`, `cat` of a prepared file) or shell producers whose Node children never see the terminal:
`_wt_pick`'s agent_holds.mjs runs inside a zsh process substitution, whose stdin is /dev/null (probed under a PTY:
raw mode survives its exit), and the WORKTREES view's agent_holds.mjs and clean_view.mjs read a pipe. git, awk, cut
and sort children do not touch termios with stdout piped. No found work.

Agent decision (2026-10-29, yolo): detach stdin only (`</dev/null`), keeping the producer's existing `2>/dev/null`. Why: the task names stdin as the only open side of the race, and relaying stderr would change what the operator sees on a markdown_view.mjs failure, which is outside the reported bug. Alternatives: `</dev/null 2> >(cat >&2)` as ACTIVITY has (rejected: the inner redirect already drops stderr, so the relay would carry nothing and mislead a reader); redirect inside `_ops_memory_proposal` on the node line only (rejected: the diff half of the producer would keep the terminal, and the pipeline-level redirect is the shape PR #825 and the other viewers use)
