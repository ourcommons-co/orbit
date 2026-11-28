---
id: BF-MV6LQO9HM6GW
title: Reproduce and fix Codex live-tab first-title timeout after watcher readiness
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-socrates-einstein-2-0-7, unit: 7 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled reproduction identifies why the Codex live-tab fixture can initialize its watcher successfully yet publish no first title after the rollout is appended (tests/ops-ui.test.mjs:378,422). A regression test fails before the fix and passes afterward without increasing waits, retrying or skipping assertions, and preserves focused-terminal and subsequent status transitions. The final ops-ui test file passes ten consecutive runs; inspect sibling rollout watchers for the same cause and record evidence."
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes at normal concurrency.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-13-1-fixtures-0-3, unit: 4, model: gpt-6.1-sol, pr: 288, cycle_minutes: 78 }
---

Found in unit 7 of program 2026-10-11-3, on base 1ce1cb2, under program mint slot 25.
The unit changed only the batch cursor. A normal-concurrency full npm test with CHAIN_*,
ORBIT_* and NO_COLOR removed from the test child passed 1691/1692 in 506073 ms, failing
"live tab status: a Codex tab follows its rollout and pins the terminal it started in".
waitForReady succeeded; waitFor(1) then failed at tests/ops-ui.test.mjs:378, called at :422:
"1 title change(s) so far: []", actual 0, expected 1, empty watcher stderr.

The isolated command passed 1/1 in 3294 ms:
node --test --test-name-pattern='live tab status: a Codex tab follows its rollout' tests/ops-ui.test.mjs

This differs from open BF-MV3YEARP2C7F: its watcher never reaches readiness. Archived
BF-MV3PAEWTUNU6 fixed rollout-before-start timestamp ordering, but this observation occurs
after that readiness synchronization. Do not assume it is the same cause or reopen its
implementation without evidence.

Root-cause hypothesis (unconfirmed): after readiness the first rollout can be missed or
its initial title publication delayed under suite load. Trace file selection, timestamps,
polling and title delivery to confirm or refute it; distinguish absent detection from slow
publication. Use temporary HOME and fixture processes, not a live terminal or real rollout.
Keep the current first-title, focused-terminal and later state assertions.


Unit 4 investigation hypothesis: the rollout is detected, but three sequential Node-backed fixture commands (`lsof`, `ps`, title `osascript`) start after the focused-terminal readiness signal. Their startup under suite load can consume the unchanged 100 x 30 ms title budget. A controlled 1100 ms startup delay per helper will confirm this if readiness passes, the first-title assertion fails with no logged titles, and the helper trace contains the TERM-9 working-title delivery call. A missing title call would refute delayed delivery and require investigating selection instead.

The initial three-helper delay reproduced the empty-title failure (0/1) after readiness, with lsof/ps calls in its trace, but did not reach title delivery before the assertion. Narrowing the controlled delay to the Node title helper alone (3500 ms) distinguishes selection from delivery: lsof/ps remain undelayed, and the trace must show the computed TERM-9 working title before the assertion fails. No fixture fix has been applied.

Confirmed controlled mechanism: `env -u NO_COLOR node --test --test-name-pattern='R4: Codex first title' tests/ops-ui.test.mjs` failed 0/1 against the unchanged fixture commands. Readiness passed; the helper trace contained lsof, ps, and the actual osascript title call with TERM-9 and the working title while titles remained empty. Therefore this reproduction is delivery latency, not absent rollout selection or a launch-timestamp rejection. The historical scheduling delay cannot be reconstructed retrospectively; this reproduces the reported post-readiness symptom and identifies the fixture's dependency on interpreter startup.

The fix replaces only the shared ops-ui watcher's trivial external-command doubles with /bin/sh scripts and a TSV title log. All real watcher logic, terminal/state expectations, readiness handling and 100 x 30 ms title waits remain unchanged. The retained named case injects 3500 ms startup into a Node title helper and runs all original terminal, subagent, waiting, idle and failed-exit assertions; returning a Node title double makes it fail again.

Sibling evidence: the Claude live-tab case uses this same watcher fixture and passed its unchanged first-title, waiting, idle, unchanged-state, failed-exit and exit-file assertions with the shell doubles. Its separate watcher-launch timing issue (BF-MV71BQ2ZS5FG) is not claimed fixed here. The ops-codex 0.159.3 fixture already uses shell lsof/ps but still starts Node for title osascript at tests/ops-codex.test.mjs:108. A worktree-only preload delaying that helper by 5000 ms reproduced a post-readiness empty first-title log at :142; its trace contained TERM-7 and the correct working title. The normal sibling file plus watcher-readiness failure paths passed 14/14. Program mint-slot refused with `program is stopping or terminal`; record this finding without a mint and leave that sibling fixture unchanged. The program drain stops active units at their next boundary (docs/PROGRAM.md, Drain), so this unit will finish and then stop without launching unit 5.

Agent decision (2026-10-14, yolo): complete readiness after initial discovery and use lightweight shell doubles at the existing executable boundary. Why: put startup in its bounded phase while preserving the actual watcher and assertions. Alternatives: increase title waits (rejected: acceptance forbids it and it retains the load dependency); invoke watch with injected in-process dependencies (rejected: loses CLI and external-command boundary coverage).

Verification runs retain CHAIN_PROVIDER=codex and unset NO_COLOR for ordinary CI color mode. Full-suite child runs use an inherited CHAIN_RUNS_DIR inside the unit's own ignored evidence folder: unit 7 owns fixtures that otherwise write into the real run directory. This only isolates the test output location; normal test concurrency and every assertion remain enabled. The first scan exposed machine paths in the untracked sibling failure log; sanitizing that diagnostic log restored scan/review checks to 3/3. Backlog lint and ShellCheck of the generated osascript shell double passed.

The first shell-double version passed four consecutive ops-ui runs (88/88 each) but run 5 still failed all three Codex first-title cases (original, delayed launch, R4), 85/88 total. This refutes interpreter startup as the complete explanation of the historical flake; the controlled Node-title delay is a genuine fixture dependency but not sufficient to explain the remaining failures. No waits or assertions were changed. Added temporary watcher-child command/rollout timeline instrumentation for further investigation before choosing a second fix.

The traced file run shows the shell discovery commands themselves can be slow: after focused-terminal readiness, lsof took 491 ms and ps took 841 ms before the first rollout selection; repeated title calls then took about 4 ms. Thus even shell doubles leave initial discovery startup in the title budget. Refined hypothesis: the focused-terminal marker acknowledges timestamp/terminal capture but not the watcher’s initial discovery poll; startup costs for newly created command scripts can still consume the title phase under load. Add a controlled 3500 ms initial ps delay to reproduce this gap; then signal readiness at the end of that first discovery command, preserving both readiness and title budgets.

The controlled initial-poll regression failed 0/1 before moving the readiness signal: its timeline showed focused-terminal lookup and lsof completed, then ps started but had not returned when the empty first-title assertion failed. This confirms the weak readiness phase independently of Node startup. The final fix moves the marker to the end of the empty daemon ps command, after launch timestamp/terminal capture and initial discovery startup. Lightweight title delivery remains in place. Existing readiness is still bounded at 15 seconds and every title still uses 100 x 30 ms; no assertion is increased, retried or skipped. Temporary timeline instrumentation is removed after collecting evidence.

Final AC1 verification: both controlled regressions and the original/delayed Codex plus Claude sibling cases passed 5/5. The final ops-ui file passed ten consecutive runs, 89/89 each (96.3–167.6 seconds per run), including all unchanged terminal and state assertions. Scan/review inventory passed 3/3, backlog lint passed, and both generated shell doubles passed ShellCheck. No runtime or shell source files changed. AC2 full-suite proof follows.

Base refresh: origin/main advanced from 48e993c to 96ce131 (unrelated Socrates eval/docs/tests). The in-progress first full-suite attempt was deliberately cancelled with its own process tree before fast-forwarding; its cancellation output is not a verification result. The watcher, helper dependencies and final ops-ui test file are byte-identical across that refresh, so the ten consecutive passes remain applicable. A fresh full suite runs on the updated base.

Fresh full local suite run 1 on 96ce131: 1759/1762 passed in 554.9 seconds. All four Codex ops-ui cases passed, including the original, delayed launch and both R4 regressions. Failures: install cancellation readiness (tests/install.test.mjs:384, T-MV72Z1BV9W7Q), Claude first-title (tests/ops-ui.test.mjs:422, BF-MV71BQ2ZS5FG), and the ops-codex 0.159.3 first-title (tests/ops-codex.test.mjs:135,142). The first two are listed fixture families; the ops-codex sibling is a new, unlisted failure and cannot be waived under the listed-flake ruling. Its controlled helper-startup reproduction and refused mint slot are recorded above. AC2 remains pending a whole-suite pass.

Each failed case then passed in a serial isolated check: install cancellation 1/1, ops-codex first-title 1/1, Claude first-title 1/1. A second normal-concurrency full suite checks for a genuine whole-suite pass; no new sibling code or assertions are changed, and no waiver is applied to its failure.

Fresh full local suite run 2: 1761/1762 passed in 562.5 seconds. All Codex ops-ui cases, Claude first-title, install cancellation and the unlisted ops-codex first-title passed at normal concurrency. Its only failure was the already-listed TOKENS row refresh at tests/ops-tooling.test.mjs:1323 (BF-MV4Z6C15JNX9, unit 5). The new ops-codex issue remains recorded as real found work, not claimed fixed or included in the listed-flake waiver; its check passed in the latest full suite. AC2 awaits both normal-concurrency PR test jobs passing as whole-suite evidence for the remaining listed failure.

The TOKENS case passed its isolated check 1/1 in 2.47 seconds. Both full local runs and every isolated result are recorded; no assertion or wait changed to obtain those passes. Main later advanced through docs-only delivery-baseline PR #287; merged origin/main into this already-pushed branch as required. The watcher, tests and runtime dependencies are unchanged by that merge; final PR CI repeats the full payload.

AC2 whole-suite proof: PR #288 workflow 38484627352 passed both normal-concurrency test jobs on implementation commit 120878e (macos-latest 6m08s; ubuntu-latest 13m38s). Both jobs ran the full test payload, including the new sibling case. The latest local run failed only the listed TOKENS case, which passed in isolation; both local runs and all first-run failure checks are recorded above. The unlisted ops-codex issue remains real found work, passed the second normal-concurrency local run and both CI jobs, and is not claimed fixed. AC2 can now be marked. The closure/cursor commit repeats CI before merging.
