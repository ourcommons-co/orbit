---
id: BF-MV7TIKEZ7VEE
title: Stabilize scheduler-sensitive Ops integration tests
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Reproduce and remove scheduler-sensitive failures in the TOKENS watcher, pane generation, reopened result-header and progress-cancellation tests using controlled scheduling, while still detecting lost refreshes, wrong results or continued work after cancellation.
    check:
      command: env -u NO_COLOR node --test tests/ops-tooling.test.mjs tests/ops-ui.test.mjs tests/ops-chain-watch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The complete suite passes without weakening production assertions or disabling tests.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
---

During the knowledge unit's full suite under heavy concurrent host load, these existing tests failed:

- tests/ops-tooling.test.mjs:1295, "ops menu offers TOKENS: with the menu open its watch builds the pane from local files and the row follows the worst provider" (49.3 seconds).
- tests/ops-ui.test.mjs:773, "result line: after an action the reopened header carries its line; a fresh ops has none" (9.7 seconds).
- A subsequent four-file-concurrency run also failed tests/ops-chain-watch.test.mjs:454,
  "renders live runs as a grid: with the menu open, a live run's tile appears in the PROGRAMS pane by itself and moves with the run" (7.6 seconds); its isolated rerun passed (4.6 seconds).

Both passed on an immediate isolated rerun with the identical source and NO_COLOR unset:
`env -u NO_COLOR node --test --test-name-pattern='with the menu open its watch builds|after an action the reopened header' tests/ops-tooling.test.mjs tests/ops-ui.test.mjs`.
The host load average at investigation was 29/75/65. The full run was superseded by a run with
four test files at a time; this discovery does not claim that design-map changes cause these failures.

The completed four-file run had 1800 passes and two failures. The grid assertion at line 503 saw
no increased pane generation. The TOKENS assertion at line 1323 still saw 86% after its refresh
wait, although the subsequent direct view read 97%. Thus the refresh failures are not merely
different elapsed-time text: investigate generation publication and watcher refresh ordering too.

Root-cause hypothesis: scheduler delay exposes timing assumptions or refresh races. The result-header
assertions require a literal `0s`; watcher tests read pane, generation and menu files separately.
Confirm the individual failure mechanisms with controlled delays before implementing a fix, and
fix production ordering if the experiment demonstrates a real lost refresh rather than a test race.

The final knowledge run with one test file at a time reported 1805 passes and two failures (one child
and its parent): tests/ops-ui.test.mjs:1158, `/bin/bash SIGINT`, reported "cancelled command continued
mutating" at line 1180. The fixture's worker sleeps one second before writing its marker; investigate
whether descheduling lets that complete before the parent sends SIGINT. An immediate isolated rerun
of `--test-name-pattern='phase progress: cancellation stops'` passed all four shell/signal cases.

Tests that prove it: add deterministic delayed-action and delayed-refresh cases next to the existing
tests, observe their failure before the fix, and preserve checks that an absent refresh or stale
action result fails. Use temporary HOME and the existing fixture helpers; do not run against live menus.

Additional evidence from the design-map agent-delivery unit (2026-10-14): the full suite with NO_COLOR
unset failed `tests/ops-ui.test.mjs:1109`, "preview reads cache: the preview command only reads the cache
(git, gh and lsof shimmed to fail), with a centred loader until a pane is built", after 5.18 seconds.
Its fixture sets the start time to five seconds ago, then expects `[5-9]s` while iterating every row;
a loaded loop can cross that time window. Both cache-preview tests passed unchanged on the immediate
isolated rerun (2/2, 10.45 seconds total). Host load averages measured during investigation were
62/68/46. Include this elapsed-time assertion in the scheduling investigation without relaxing the
cache-only, centering or spinner behavior checks.

Investigation (2026-10-14): parent ea84552 already includes 8dfa188's gated cancellation
fixture and startup-draining TOKENS fixture. The remaining hypothesis is that concurrent
`_ops_menu_state` calls capture row files before rendering, allowing a delayed older publisher
to overwrite a newer menu permanently (the watch sees no row change afterward). Holding an
older renderer while a newer row publishes should confirm this; a final current menu would
refute it. Separately, pane-before-generation publication permits a valid intermediate
observation, and literal elapsed-time assertions confuse scheduling delay with wrong output.

Confirmed causes and red/green evidence:

- Against parent production ea84552, `env -u NO_COLOR node --test --test-name-pattern='delayed older menu publisher|after an action the reopened header|preview reads cache: the preview command' tests/ops-tooling.test.mjs tests/ops-ui.test.mjs` exited 1 with three failures. The held older renderer left zero 97% frames although tokens.row was already 97 and menu.gen was 3; the delayed action correctly printed 1s instead of the required 0s; the loader correctly printed 10s outside `[5-9]s`.
- `env -u NO_COLOR node --test --test-name-pattern='with the menu open, a live run' tests/ops-chain-watch.test.mjs` exited 1: holding `mv` after publishing the pushing pane left the old generation visible. This is an intermediate observation, not lost production refresh. The retained test now releases the gate and waits for both the content and increased generation; missing publication still fails.
- Parent `ops/ops_menu.zsh:299` read tokens.row, then lines 302–303 rendered and renamed both menu frames without serialization. The fix locks before those reads through publication and releases in `always`; concurrent publishers now render current state in order. The TOKENS fixture's manual baseline rebuild was removed: it can no longer conceal a lost refresh. The same function serves PROGRAMS, MERGE QUEUE, memory and startup publishers.
- A temporary copy of the cancellation test restored `touch "$READY"; sleep 1; touch "$MARKER"` in place of the existing gated worker. `env -u NO_COLOR node --test --test-name-pattern='phase progress: cancellation stops' tests/.scheduler-cancellation-probe.test.mjs` failed all four shell/signal cases: mutation happened during the intentional 1.2s parent delay, before cancellation. The probe was removed. Parent 8dfa188 already fixed this with READY/RELEASE; retain its post-cancel release, marker, group-exit and animator-cleanup assertions, adding a temporary HOME.
- Focused green command: `env -u NO_COLOR node --test --test-name-pattern='delayed older menu publisher|after an action the reopened header|preview reads cache: the preview command|with the menu open, a live run|with the menu open its watch builds|phase progress: cancellation stops' tests/ops-tooling.test.mjs tests/ops-ui.test.mjs tests/ops-chain-watch.test.mjs`: 11 passes, exit 0.

Sibling search: MERGE QUEUE uses the same publication path and startup fixture; removing its
manual baseline also preserves the real watcher check. Other live panes publish content before
generation as PROGRAMS does; that ordering is safe for the cache reader (read generation before
pane), and tests must await both. The loader sibling is already tracked as T-MV7ZKADK45GL;
its requested work is included explicitly in this task. The additional minute-age sibling is recorded below.

Agent decision (2026-10-14, yolo): serialize menu snapshots and retain state-based regression checks with controlled scheduling. Why: the experiment proves a permanently stale menu, while pane generation and elapsed-time failures are observation assumptions. Alternatives: increase waits (rejected: cannot repair a permanently stale menu); rebuild rows in the fixture (rejected: masks the production race).

Lesson: none — the violated invariants are retained as regression tests.

Found work: BF-MV81BK42XHKS — Control live watcher age fixtures across minute boundaries.
The broader sibling search found literal `rollout 0m ago` and `pr-opened · just now`
assertions. Neither has failed in this run; preserve the finding for a controlled reproduction.

Review: independent code review found an intervening-generation assumption in the new
PROGRAMS test. It now samples the generation at the held publication boundary, rather than
assuming no unrelated refresh since the initial pane, and requires advancement after release.

First AC1 run under host load 170–197: 159 passed, one TOKENS shell timeout (null exit
status at its 60s child limit), not a stale-value assertion. Its immediate unchanged isolated
rerun passed in 61.9s including fixture setup. The integration fixture still drained all
unrelated startup jobs from the earlier workaround. After the production fix and dedicated
late-publisher regression, this is unnecessary: wait for TOKENS's complete pane/row/generation
publication directly. Keep the existing timeout and increase failure diagnostics to include
child error, signal and captured output. No assertion or refresh requirement is removed.

The lighter TOKENS fixture also observes a completed menu publication from the real TOKENS
watcher after it reads the 97% row, so an unrelated startup writer cannot substitute for a
missing watcher refresh. Review identified this attribution requirement. Focused delayed
publisher + live watcher checks passed (2/2, 55.7s total under load about 180) without a
timeout increase. A final AC1 rerun precedes the one final whole-suite run.

Lock failure-path audit: mkdir can fail for reasons other than a held lock (for example a
write failure). Checking only that the cache still exists would spin forever in that case.
Hypothesis: a fixture mkdir that refuses creation while no lock exists will time out; verify
that negative case before narrowing the retry condition to an actually held lock directory.

The directory-lock failure probe timed out as predicted; a real unusable lock-path case also
failed with ETIMEDOUT. Use zsh/system's `zsystem flock` instead of polling mkdir: it waits on
contention, returns errors for unusable files, and releases on owner exit. Keep `always` to
release on normal return. The held-publisher regression observes the new lock attempt and
also acquires it nonblocking afterward to prove release. Reference: the official zsh/system
module's flock documentation, https://zsh.sourceforge.io/Doc/Release/Zsh-Modules.html .

Final lock checks passed 4/4 (missing cache, unusable lock file, held older publisher, and
real TOKENS watcher). Independent review approved the file-lock version. The in-flight
AC1 run completed 160/160 in 551s before its process group was stopped for a clean rerun;
its automatically started npm command produced no test output before termination. Supersede
that run with checks against the frozen final tree, including the added lock-error case.

Agent decision (2026-10-14, yolo): use zsh's built-in file lock for menu publication. Why: deterministic failure-path tests showed directory polling could spin on acquisition errors; file locking also avoids polling subprocesses and releases on owner exit. Alternatives: retry mkdir indefinitely (rejected: hangs on non-contention errors); infer contention from directory existence (rejected: removal between failed acquisition and inspection introduces another race).

The frozen-tree AC1 run passed all assigned regressions, but finished 160/161 because
the existing real-fzf BACKLOG viewer PTY case timed out (`sent: True, opened: False`).
Its unchanged isolated rerun passed 1/1 in 2.18s. Add these diagnostics to the existing
found-work task T-MV73DGN4B35J; do not change that separately scoped fixture or claim
its failure is fixed. AC1 remains unchecked pending a passing exact-command run.

Final acceptance on the frozen implementation (2026-10-14):
- AC1: `env -u NO_COLOR node --test tests/ops-tooling.test.mjs tests/ops-ui.test.mjs tests/ops-chain-watch.test.mjs` passed 161/161, exit 0, in 152.2 seconds.
- AC2: `env -u NO_COLOR npm test` passed 1871/1871, exit 0, in 779.3 seconds. No skipped or cancelled tests. This is the one completed whole-suite run for the unit.
- `zsh -n ops/ops_menu.zsh`, `git diff --check`, and backlog lint passed; independent review found no remaining issues in the final implementation.


Evidence received while merging current main:
Additional evidence from CH-MV80RI4EH31Q (2026-10-14): `env -u NO_COLOR npm test` on the unchanged Ops
implementation reported failures in the reopened result-header case (21.2 seconds), cached-preview case
(5.31 seconds), and `mint not landed: an idle mint agent reads not landed, then names its open PR, then done
once the PR merges` at tests/ops-ui.test.mjs:1353 (8.59 seconds). The first two are existing cases above;
the cached-preview case also has T-MV7ZKADK45GL. The idle-mint case passed unchanged with
`env -u NO_COLOR node --test --test-name-pattern='mint not landed: an idle mint' tests/ops-ui.test.mjs`
(1/1, 13.1 seconds including runner overhead). Both complete hosted PR/main suites passed the unchanged tests.
Investigate this sibling watcher's readiness and title-transition ordering with controlled scheduling before
assuming a production bug or widening its polling limit; the isolated pass does not establish a root cause.

The completed run's detailed diagnostics confirm: the reopened header displayed correct `1s` values where
its literal regex requires `0s`; the preview displayed BACKLOG `11s` where `[5-9]s` is required; and the idle-mint
case reached tests/ops-ui.test.mjs:1364 with one busy-title entry instead of the expected second not-landed title
(`helper calls: none`). Preserve these distinct failure mechanisms when making controlled reproductions.

Preserved this evidence during the task-record merge. Header and preview are covered
by the retained controlled regressions above. The distinct idle-MINT watcher finding
is BF-MV83B3E803VN — Control idle MINT watcher title transitions under scheduling delays.
No Ops implementation or regression-test merge conflict occurred.
