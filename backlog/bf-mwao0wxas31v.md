---
id: BF-MWAO0WXAS31V
title: Say why a consequential read failed in the agent and worktree helpers instead of discarding its stderr
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on:
  - BF-MWANZMAHN23H
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a git whose `log` fails in a worktree, the test 'a worktree whose commit log cannot be read fails the live gather' in tests/backlog-detached-holds.test.mjs passes: `_backlog_live_records` on the direct path returns non-zero and prints git's message and the worktree, rather than emitting a WT record with no task ids; a worktree whose folder went away during the gather is skipped, not a failure. It fails on the code before the fix."
    check:
      command: "grep -q 'a worktree whose commit log cannot be read fails the live gather' tests/backlog-detached-holds.test.mjs && node --test tests/backlog-detached-holds.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "With an agent_holds.mjs --roots that fails with a message on stderr, the test 'a failed roots read names its cause' in tests/ops-backlog.test.mjs passes: `_agent_guard` refuses a launch in a linked worktree, and `_wt_clean` refuses (cleanup refused: live-agent checks failed), each printing that message; with a --roots that succeeds and writes a warning to stderr, both print nothing extra and go on. It fails on the code before the fix, where `_agent_guard` returns 0."
    check:
      command: "grep -q 'a failed roots read names its cause' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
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
    covers: regression-test
    text: "With a backlog CLI whose `list --json` exits 1 with a message on stderr once the guard has passed, the test 'a dispatch whose backlog list cannot be read says why' in tests/ops-backlog.test.mjs passes: `_task_pick claude` and `_task_headless <id> codex` cut no worktree, launch nothing and print the message. With a claude whose `agents --json` fails, `_bg_sessions` returns non-zero and prints its message, and a clean one prints only its records. It fails on the code before the fix, which discards both messages."
    check:
      command: "grep -q 'a dispatch whose backlog list cannot be read says why' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC5
    done: true
    text: "changelog.d/bf-mwao0wxas31v.md has one bullet: after the next `orbit update` a read that decides a hold or a dispatch refuses with its cause when it fails, where it was read as empty; AGENT_SHARE=1 still skips the one-agent guard and there is no other opt-out."
    check:
      command: test -f changelog.d/bf-mwao0wxas31v.md
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/backlog.zsh }
    - { kind: path, ref: ops/agent_holds.mjs }
    - { kind: path, ref: tests/backlog-refresh-reasons.test.mjs }
    - { kind: path, ref: tests/helpers/backlog-zsh-fixture.mjs }
  outputs:
    - { kind: interface, ref: "_wt_tasks and _backlog_live_records: a commit log that cannot be read fails the gather with git's message", ac: [AC1] }
    - { kind: interface, ref: "_agent_layers and _agent_roots: a failed roots read returns non-zero with its message, and the callers that decide a hold refuse", ac: [AC2] }
    - { kind: interface, ref: "_task_pick, _task_headless and _bg_sessions: a failed backlog or session read says why", ac: [AC4] }
    - { kind: doc, ref: changelog.d/bf-mwao0wxas31v.md, ac: [AC5] }
  effects:
    writes: ["ops/agents.zsh", "ops/backlog.zsh", "tests/backlog-detached-holds.test.mjs", "tests/ops-backlog.test.mjs", "tests/autonomy-flags.test.mjs", "tests/router-dispatch-decision.test.mjs", "docs/PROVIDERS.md", "changelog.d/bf-mwao0wxas31v.md", "backlog/bf-mwao0wxas31v.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a20865-db3a-7652-aaef-91f620b0bd12, usage: { input: 139063, cache_read: 5059840, output: 20960 }, context_pct: 58.5 }
---

T-MVZSK9Q8E0YG made `_agent_jobs` (ops/agents.zsh) keep python's stderr and return its status. Other reads in the
same file still discard stderr on a result that decides a hold or a dispatch, as read on that task's branch:

- `_wt_tasks`: `git -C "$w" log … origin/$ORBIT_BASE..HEAD 2>/dev/null` feeds the worktree's task ids. A failed log
  (a missing base ref, a broken worktree) gives no ids and no error, so the worktree's WT record lists no task and
  its hold does not bind: this one fails open.
- `_agent_layers`: `node "$OPS_DIR/agent_holds.mjs" --roots 2>/dev/null; return 0`.
- `_bg_sessions`: `claude agents --json 2>/dev/null | python3 … 2>/dev/null`.
- The backlog reads before a dispatch: `$ORBIT_BACKLOG_CLI list --json 2>/dev/null` in `_task_pick` and the headless
  dispatch path, `$ORBIT_BACKLOG_CLI show "$id" --json 2>/dev/null` in `wt`, and the headless path's
  `_backlog_guard … 2>/dev/null`.

`_backlog_guard`'s own stderr handling in ops/backlog.zsh landed with BF-MW24RPSAM9D2: leave it. A guard that cannot run
already answers `refuse` with its cause on stdout, so the headless path's `_backlog_guard … 2>/dev/null` hides only its
progress line: leave that too, and list it in the pull request.

The rule for each read:

| Read | When it fails |
|---|---|
| `_wt_tasks`' git log | Return non-zero with git's message. `_backlog_live_records` fails (the loop runs in a pipeline: end it there with the status); `_wt_take` refuses; `_wt_clean` keeps that worktree, with the blocker form it uses for an unreadable git status, saying `cannot read its commits`. A worktree whose folder is gone by then is skipped. Run git before the grep: grep's status 1 (no ids) is no failure. |
| `_agent_layers`, `_agent_roots` | Return its status with its message. `_agent_guard` refuses in a linked worktree and prints a note in the main checkout, where it never refuses today; AGENT_SHARE=1 still skips it. `_wt_probe` already counts a failed job. `_wt_rows` and `_wt_preview` only display: they go on without it. |
| `_bg_sessions` | Return non-zero (either side of its pipe) with the message. `_wt_probe` is its one caller, and refuses as it does today. |
| `list --json` in `_task_pick` and `_task_headless` | Refuse before anything is cut or launched: `<id> not dispatched: cannot read the backlog: <last stderr line>`. |
| `show <id> --json` in `wt` | Still `not found in the backlog`, with the CLI's last stderr line after it when there is one. |
| `list --json` in `wt` (the branch name) | Leave it: the branch falls back to `feat/<token>-<slug>`. |

tests/ops-codex.test.mjs pins the start of `_agent_roots`' one-line definition (`_agent_layers | awk …`): keep that text
and return `$pipestatus[1]`.

For each, decide from its callers whether a failure must refuse (anything that feeds a hold: fail closed, with the
message) or only be shown, and keep a clean read quiet, as `_agent_jobs` does with its fd swap. Many other
`2>/dev/null` in the file are on probes whose failure is the answer (`kill -0`, `rev-parse` on a folder that may not
be a repository): leave those, and list in the pull request the ones you looked at and left.

Tests: the two named cases, with a stub `git` or stub script on the fixture PATH as
tests/backlog-refresh-reasons.test.mjs does for python, each run once against the parent commit to see it fail.
`zshFixture` in tests/ops-backlog.test.mjs stubs `_agent_roots`, `_bg_sessions` and `_agent_holds` after it sources
agents.zsh: a case that needs a real one sources ops/agents.zsh again, then stubs back only `_agent_holds`, `_agent_jobs`,
`_wt_signal` and `_ops_merged_refresh`, so no probe reads the machine. Set ORBIT_ADMISSION_BY for `_task_headless`, which
refuses an agent session without it.

Agent decision (2026-11-23, yolo): state what each read does when it fails, and add AC4 for the backlog list and session reads the body already lists. Why: the body leaves the rule to the implementer, who has nobody to ask, and two of its five reads had no criterion. Alternatives: criteria for the two named tests only (rejected: the other reads could be skipped unseen); refuse on every failed read (rejected: the display-only callers would lose their view).
Agent decision (2026-11-23, yolo): a failed roots read refuses a launch in a linked worktree. Why: it feeds the one-agent hold, which the body says fails closed, and AGENT_SHARE=1 is the existing override. Alternatives: report and launch (rejected: two agents in one worktree); refuse in the main checkout too (rejected: that guard only notes there).

## Reproduction and root-cause hypothesis

Parent: `eba19241ffa52aa89339d2ec1260442288780c9e` (runtime files unchanged during reproduction).
Command: `node --test --test-name-pattern 'a worktree whose commit log cannot be read fails the live gather|a failed roots read names its cause|a dispatch whose backlog list cannot be read says why|background sessions preserve' tests/backlog-detached-holds.test.mjs tests/ops-backlog.test.mjs`.
Observed: the failed commit log returned 0 and emitted an empty WT record; the linked-worktree roots guard and cleanup returned 0; dispatch printed JSON parse errors instead of the backlog CLI cause; a failed session producer with valid JSON returned 0. All four named cases failed.

Hypothesis, before the fix: `ops/agents.zsh` drops stderr and status at `_wt_tasks` (line 966), `_agent_layers`/`_agent_roots` (386/390), `_bg_sessions` (423), and backlog reads (1917/2178/2322). `_backlog_live_records` (ops/backlog.zsh:57) embeds the task read inside a successful print; `_agent_guard` (2395) reads roots through a process substitution without checking its status. These boundaries turn failed evidence into empty evidence. Preserving the reader status and diagnostic, then explicitly checking it at hold/dispatch callers, should make the injected failures refuse while successful warning-producing readers remain quiet. A regression still allowing launch, or rejecting a successful empty read, would refute this fix.


## Confirmed cause and implementation

The injected failures now return nonzero with their original cause. Readers hold stderr with the existing fd-swap pattern and release it only on failure. Git runs before grep; its checked result is gathered before a WT record is printed, and the pipeline loop exits with git's status. Cleanup keeps unreadable commits as a locked blocker and takeover refuses them. A disappearing folder is skipped. Roots failure is checked before launch (only a note in main, AGENT_SHARE unchanged); display-only callers continue. Background-session reads use local pipefail. The two dispatch paths and wt show share a small backlog CLI reader that keeps only the final error line in their existing refusal messages.

The new regressions also prove successful warning-producing readers stay quiet, either side of the session pipe fails, empty logs with no task IDs succeed, main/share guard exceptions remain, and display-only roots callers still render. Affected testing exposed older autonomy and router fixtures without a remote base or ORBIT_BASE; they now provide that real commit-log input. Provider documentation line anchors moved with agents.zsh.

Agent decision (2026-11-23, yolo): share the backlog CLI diagnostic reader between both dispatch paths and wt show, leaving hold readers local. Why: their last-stderr-line contract is identical and stays consistent in one helper. Alternatives: duplicate three fd-swap blocks (rejected: repeated error formatting can diverge); introduce a universal command runner (rejected: these reads have different status and diagnostic policies).

## Found work

BF-MWT98AZAU16Q — Refuse an interactive launch when its worktree owner cannot be read. Scratch evidence confirms `_agent_reserve` returns success after `_wt_owner` fails; minted within the drain's adopting-project guard scope and left for its own regression and fix.

Sibling suppressions retained: headless `_backlog_guard` hides only progress and already returns a cause in its refusal record; `_backlog_guard` itself is unchanged. wt's branch-name list read retains its branch fallback. `_agent_root`/rev-parse repository detection, kill -0, lsof/ps identity checks, display-only git log/stat/timing/footprint reads, merged-PR absence checks, and the first reservation attempt's fallback keep their current probe contracts. `_wt_dirty` already returns failure and cleanup keeps the tree. The ownership-read sibling is the separate found task above.

Lesson: none; the violated invariants are covered by regression tests.


## Validation and proposed closure

AC1: the exact named-test grep and full `tests/backlog-detached-holds.test.mjs` run passed (4 tests). AC2/AC4: both named-test greps and the full `tests/ops-backlog.test.mjs` run passed (107 tests); one identical full-file run supplies both criteria. AC5: fragment existence passed. Both zsh syntax checks passed. Updated autonomy fixtures and the child-status audit passed (17 tests); documentation and backlog lint passed (138 tests). Parent reproduction is recorded above. AC3 remains locally unset: this DONE status is the proposed closure, accepted only with final-head ci-ok success and merge. CI evidence belongs in the PR body, not an evidence-only commit.
