---
id: T-MVQ64TR85VYV
title: Keep unrelated process exits from stalling owned PTY teardown
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled fixture where an unrelated same-user process exits between ps and getsid no longer prolongs an empty owned PTY teardown, while a child forked by an owned session is still found and reaped. The regression fails before the fix and passes after it; an unrelated live sentinel survives."
    check:
      command: "test -f tests/open-view-processes.test.mjs && node --test tests/open-view-processes.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-27-1-ops-fixes-0-1, unit: 7, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 831, cost_usd: 7.38, cycle_minutes: 51, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while validating EN-MVPY984P6XUS. In a concurrent local run, five
`tests/ops-ui.test.mjs` sibling NOT LANDED cases failed their after hook with
`owned PTY processes survived teardown: []`. The Escape case passed alone:
`node --test --test-name-pattern='sibling producer: NOT LANDED retains raw mode after Node exits; Escape' tests/ops-ui.test.mjs`.

Root-cause hypothesis: `tests/helpers/open_view_processes.py` sets `raced` for
**any** same-user non-zombie PID that disappears between `ps` and `getsid`, before
ownership has been established. Busy unrelated sessions can therefore keep an
already-empty fixture in the retry loop until its five-second deadline. Preserve
the protection against descendants forked by an owned process during the scan;
do not simply discard all lookup races or raise the deadline.

Write `tests/open-view-processes.test.mjs` with an injected process snapshot and
controlled getsid race, plus a real owned PTY child and an unrelated sentinel.
Cover missing registries, failed process queries, and successful cleanup before
fixture deletion. Run the regression against the parent before changing the
helper, and run the real NOT LANDED sibling cases after the fix.

Related: BF-MVOOB8PGIOLP concerns ownership of the separate Ops menu onTty
fixture; this task concerns the existing shared open-view helper. Neither needs
the other to land first.

Also reproduced while validating EN-MVPY9810IFI4: the exact AC1 command
`node --test tests/for-you.test.mjs tests/ops-ui.test.mjs` completed 234 cases,
227 passing and seven failing in unchanged PTY after-hooks with the same empty-owned-set
message. An isolated retry reproduced four failures. Its affected run also showed the
same cleanup failure across unrelated view fixtures; the pane publication and cache-read
assertions passed. T-MVQ6OLTF1MAV was minted independently before this task landed, then
consolidated here during main integration. Concurrent T-MVQ6BKJCKOCW records the same symptom.

Root-cause hypothesis (2026-10-28): since T-MVQ6BKJCKOCW (`47444b2a`), `members` in `tests/helpers/open_view_processes.py` clears a row that vanishes between `ps` and `getsid` only when a surviving peer in its snapshot process group proves the group foreign. An unrelated process alone in its group has no such peer, so it stays unclassified and forces a rescan. That covers a detached process that leads its own session (a test runner's `detached`/`start_new_session` spawn) and a job-control job in its own group on another terminal (an interactive zsh in another fixture's PTY). Busy unrelated sessions that spawn such processes on every scan therefore hold an already-empty teardown in its retry loop until the five-second deadline. Confirming evidence: an empty owned teardown fails `owned PTY processes survived teardown: []` with either kind of churn exiting between `ps` and `getsid` on every scan, while an owned process that forks a writer and vanishes is still caught. Two facts can classify such rows without weakening that protection. A row whose snapshot STAT has `s` led its own session, whose ID is its PID. And a terminal is the controlling terminal of one session, so a live row on the same terminal whose group has not moved since the snapshot names that session.

Confirmed before the fix on base `52cde3c`: `node --test tests/open-view-processes.test.mjs` failed both churn cases with `AssertionError: owned PTY processes survived teardown: []` (the logical clock exhausting the unchanged deadline), while the owned-writer, missing-registry, failed-query and live-cleanup cases passed.

Agent decision (2026-10-28, yolo): classify a vanished row by two more snapshot facts, its STAT session-leader flag and its controlling terminal, and keep every row they cannot classify as possibly owned. Why: both are exact. A session leader's session ID is its PID, and setsid also moves a process to a new group, so a surviving unmoved row on the same terminal names that terminal's one session. The owned-fork protection is unchanged. Alternatives: classify by the snapshot parent's session (rejected: an orphaned owned process is reparented to init or a subreaper, such as this repository's Linux probes, whose foreign session would clear it); read a session column from ps (rejected: macOS ps reports `sess` as 0 for every process, so it cannot key sessions); ignore lookup races or raise the deadline (rejected by the task: an owned process may fork a writer during the scan).

Fix: `tests/helpers/open_view_processes.py` `snapshot` adds ps's `tty` column. `members` collects the sessions each terminal's unmoved surviving rows belong to, and resolves vanished non-zombie rows after all peers through `may_be_owned`: a session leader is owned only if its PID is a recorded session; otherwise a surviving group peer decides, as before; otherwise a terminal named by exactly one session decides; anything else still forces a rescan. Moved-group rows keep the existing group rule, and failed queries still propagate. `node --test tests/open-view-processes.test.mjs` passes 6/6 (ten consecutive rounds, 60/60): both churn cases end after one scan with their sentinel alive, and the vanished owned process still forces the rescan that finds and ends its writer.

Verification: `node --test tests/backlog-lint.test.mjs tests/open-view-processes.test.mjs tests/open-view-teardown.test.mjs tests/program-pty-teardown.test.mjs tests/review-inventory.test.mjs tests/scan.test.mjs tests/ops-ui.test.mjs` passed 289/289, including the real NOT LANDED sibling cases and the PTY ownership cases (unrelated churn, owned fork races, the held registry record and unreadable queries). Sibling search: `git grep getsid` over `tests/helpers`, `ops`, `lib` and `chain` finds no other ownership predicate; `tests/helpers/open-view-fixture.mjs` and `tests/helpers/program-fixture.mjs` both call this helper. No sibling found.

CI fix round (2026-10-28, test): the first PR run (40622672036) failed Ubuntu shard 1 in the new live-cleanup case with `owned PTY processes survived teardown: [(32784, 32784)]`. That case's probe was the owned child's parent and blocked in `subprocess.run` while the helper's CLI ended the session, so the killed child stayed an unreaped zombie; Linux answers `getsid` for a zombie, while macOS raises ESRCH. Reproduced in a local `node:22-bookworm` container. The probe now reaps its child while the CLI runs, as a fixture's driver would; the helper is unchanged by this round. In the container the file passes 6/6 over five rounds, and against the pre-fix helper only the two churn regressions fail, with `owned PTY processes survived teardown: []`.
