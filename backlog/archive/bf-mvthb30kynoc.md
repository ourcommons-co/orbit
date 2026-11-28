---
id: BF-MVTHB30KYNOC
title: Reproduce or refute cumulative deadline exhaustion in the Ops menu PTY driver
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A named Ops menu PTY cumulative-latency case spreads controlled delays across fresh prompt acknowledgements so the sum exceeds 25 seconds while every key step progresses. Record its failing parent trace before any fix, or record a deterministic refutation if a key fails while its budget remains. If confirmed, give each step a bounded wait and derive the outer bound from the finite key list; preserve prompt gating and exactly-once input without retries or a larger shared timeout.
    check:
      command: "node --test --test-name-pattern='Ops menu PTY.*cumulative' tests/ops-menu-pty-teardown.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: A named stalled-step case reports the key index, elapsed and step-elapsed times and last progress, fails within its own deadline despite incidental output, and observes the PTY shell and stalled process terminated. Existing menu and teardown cases pass locally.
    check:
      command: node --test tests/ops-menu-pty-teardown.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, evidenced by the final PR head's required ci-ok run.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b22-181f-74c2-9a93-f9bc94a898bf, usage: { input: 86228, cache_read: 3294976, output: 11751 } }
---

Found in the sibling search for T-MVRLS1M9YVW2. `tests/helpers/ops-menu-pty.mjs:28-30`
sets `t0` once and tests `time.monotonic() - t0 < spec['timeout']` across every key
and shell exit. `onTty` defaults to 25 seconds with a 40-second outer spawnSync
timeout (:97). Its fresh-prompt cursor and per-key `due` delays do not reset the
shared clock. Tests in `tests/ops-ui.test.mjs` use multiple keys and readiness gates.

This is an unconfirmed sibling hypothesis, not an observed Ops-menu failure. The
help driver failed after eight progressing 2.8–4.2-second waits and only 0.41 seconds
in its next step. Reproduce the analogous menu case before choosing a fix. Use
controlled delays across prompts or action acknowledgements, not one startup
delay exceeding the whole budget. A raw-mode/key-loss failure with remaining
budget refutes the cumulative-latency cause and requires separate localisation.

Scope: menu PTY fixture and tests only unless a deterministic case proves a
production fault. Retain session registration/cleanup from BF-MVOOB8PGIOLP,
fresh-output gating, key-N acknowledgement files, and the unrelated sentinel.
Do not expand into help, BACKLOG or PROGRAMS driver refactoring. The AC1 filter
currently matches no case; exit 0 before adding the named test is not evidence.

## How

Follow the bugfix template: reproduce on the unchanged parent; record the exact
failure and file/line; state one root-cause hypothesis with confirming/refuting
evidence; consult the routed design map before a minimal fix; run the retained
regression and affected files; search for siblings and record cause and evidence.
Keep suite-green pending for CI rather than running the full suite locally.

## Tests that prove it

- A named `Ops menu PTY ... cumulative` progressing case adjacent to existing
  teardown tests, with pre-fix step/timing evidence and post-fix success.
- A named stalled-step negative control checking bounded failure, diagnostics,
  no orphan processes, and survival of an unrelated process.
- The existing Ops menu and teardown test files whole locally; final-head CI for
  the suite-green criterion.

## Parent reproduction and hypothesis

Parent: `a63b56c723b9f2b3386fed8b378fe4bdf84e8449`. Added only the named
`Ops menu PTY cumulative latency: fresh acknowledged keys and shell exit each progress within their own wait`
test before running the AC1 command; `tests/helpers/ops-menu-pty.mjs` was unchanged.
The test repeats READY with fourteen controlled three-second delays, waits for
each key-N acknowledgement, reads each distinct key once and rejects premature
acknowledgements or extra input. Its total exceeds both old shared bounds.

Command: `node --test --test-name-pattern='Ops menu PTY.*cumulative' tests/ops-menu-pty-teardown.test.mjs`.
Exit 1, one test executed, duration 25.179 s. Exact diagnostic:
`PTY deadline exceeded; undelivered keys: [[0, 'i', 'READY'], [0, 'j', 'READY'], [0, 'k', 'READY'], [0, 'l', 'READY'], [0, 'm', 'READY'], [0, 'n', 'READY']]; child exit: -9`.
Completed steps (zero based; fixture elapsed seconds):
`0/a 3.061, 1/b 6.095, 2/c 9.149, 3/d 12.202, 4/e 15.245, 5/f 18.297, 6/g 21.368, 7/h 24.410`.
The final line was `WAIT=8 elapsed=24.410`: the next three-second prompt was cut
off after less than a second. There was no premature acknowledgement, extra key,
or stalled read. Failure surfaced at `onTty` line 119, caused by the unchanged
clock initialisation at line 29 and shared loop condition at line 31.

Hypothesis before fix: the driver spends one 25-second clock on all fresh-prompt
waits and shell exit. Completed key steps therefore exhaust later steps' time.
Confirmation: a bounded deadline renewed only after each complete key and its
acknowledgement permits the same fourteen steps and final exit; a stalled step
still fails on its own clock despite incidental output. Refutation: a missing
key or stalled read while that step retains its budget, requiring separate
localisation. The 40-second outer caller bound must also derive from the finite
key list rather than truncate a progressing run.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
All searches used hybrid retrieval, reranking and session
`abfab47a-f7c1-41ef-bb38-b388b4f7d51e`. Queries, project first:

- Project: "What broke when Ops menu PTY tests shared a deadline across fresh prompt acknowledgements and shell exit?"
- testing-and-verification: "Prefer controlled progressing prompt acknowledgements and a stalled-step negative control when reproducing cumulative PTY fixture latency"
- code-design-and-refactoring: "Prefer a minimal test-driver deadline change over production menu changes when only cumulative fixture latency is reproduced"
- reliability-and-operations: "Prefer bounded per-key waits and a finite outer deadline with last-progress diagnostics over one shared timeout for progressing PTY input"

Read four fitting entries, at most two per domain, before the fix:

- PH814069A31542CFC9BF97-S1-STARTUP_DELAY_READ_AS_TOAST: applied in ops-menu-pty.mjs and the cumulative test; retain fresh prompts, complete writes, key-N acknowledgements and failure on incomplete input.
- PH4C26BFE9B2E668651B98-S1-KEEP_ORIGINAL_DEADLINE_NO_RESET: not applicable to the confirmed cumulative case; its explicit exclusion is separate budgets for separate phases. Prompt detection itself still never renews a deadline, and no startup-only delay motivated the fix.
- HFDP-13-KEEP_IT_SIMPLE_BEFORE_PATTERNS: applied in ops-menu-pty.mjs; change the existing clock and caller bound in place, without a shared-driver refactor or production changes.
- SDAE-22-SPECIFY_RETRY_RULES: applied in ops-menu-pty.mjs; bounded waits, zero retries and a diagnostic with key index, elapsed/step-elapsed time and last completed key.
- none found (design testing-and-verification): results mostly concern stochastic model evaluation or concurrent simulation; project guidance above fits the serial PTY acknowledgement protocol.

## Agent decisions

Agent decision (2026-10-30, yolo): renew the existing 25-second budget after each complete key acknowledgement and derive the caller timeout from the finite key list plus shell exit. Why: the unchanged-parent trace proves cumulative exhaustion after eight successful steps. Alternatives: increase one shared timeout (rejected: gives stalled steps unrelated extra time); change production menu input or retry keys (rejected: no production fault was reproduced and retries can duplicate actions).

Agent decision (2026-10-30, yolo): retain the two deliberate latency injections with R4's documented clock-allow reasons. Why: the test must outlast the former real deadline while fresh READY and key-N acknowledgements already control ordering. Alternatives: remove the delays (rejected: loses the confirmed cumulative reproduction); disguise the delays behind variables or rewrite the driver (rejected: hides the reason or changes already-verified behavior to satisfy a static rule).

## Found work

Searched nearby PTY clocks and callers. Help already uses per-key and shell-exit
budgets (T-MVRLS1M9YVW2); BACKLOG already uses per-phase deadlines
(T-MVOB8MOJ54IP). sibling-producer-pty.py renews its ordered waits. PROGRAMS scroll
and refresh retain explicit overall caps as well as per-wait bounds; no new
deterministic failure was observed. pty-run.py sends one prompt response, so it
does not spend a clock across a key list. No sibling driver changed.

T-MVUG9Z1SU8AG — Localise the shared menu reader exit check failing under
file-level test load. The first whole-file AC2 run reported the unchanged
`shared menu readers exit when the owning shell disappears without cache teardown`
case failing in 6134.077 ms; its immediate isolated rerun passed in 2767.710 ms.
That case uses zshFixture, not onTty, and overlapped the independent generality
scan. Cause remains unconfirmed; do not infer a leak or widen its five-second
wait. Minted with controlled regression and failure-diagnostic requirements,
points 1, no dependencies, lint passing; absent named regressions make its
non-suite checks fail before implementation rather than match zero cases.

Lesson: none; the violated deadline invariant is retained as regression tests.

## Fix and verification

Confirmed cause: the shared start-relative clock cut off a progressing fresh
prompt sequence. Each complete acknowledged key now renews the existing
25-second allowance for the next key, with one final allowance for shell exit.
Prompt detection and incidental output never renew a wait. The caller derives
its bound as `(keys.length + 1) * timeout * 1000 + 5000` (milliseconds), including
Python startup, the existing one-second driver teardown and scheduling margin.
Explicit callerTimeout overrides remain available for the caller-kill test.
Session registration, drain-while-reaping and owner cleanup are unchanged.

Failure JSON records the zero-based key index, elapsed and step-elapsed seconds,
expected key/prompt or shell exit and last completed key. The stalled control
keeps writing incidental output while a second key's prompt never arrives;
its three-second wait expires, the shell is reaped, registered-session cleanup
ends the separate-group stalled process and scratch writer, and the unrelated
sentinel survives. It also verifies no acknowledgement was created for the
undelivered key.

- Parent AC1: exit 1 after eight completed steps, as recorded above.
- Fixed exact AC1 command: exit 0, one test passed in 46.518 s; all fourteen
  keys arrived exactly once after separate controlled waits, then shell exit.
- Fixed stalled-step filter: exit 0, one test passed in 3.679 s after switching
  its identity reads to the shared strict PID reader. The initial draft needed
  a trailing shell command to prevent zsh from replacing its session leader
  with Python before setpgid; only the new control fixture was adjusted.
- `node --test tests/backlog-lint.test.mjs tests/review-inventory.test.mjs tests/scan.test.mjs`:
  exit 0, 63 tests passed, zero failures. Found-work lint and its guarded
  pre-implementation checks also pass lint with no already-passing warnings.
- Whole-file AC2 run 1: exit 1, 258/259 passed, zero skipped, 896.585 s; the
  only failure was the reader-exit assertion recorded under Found work.
- Whole-file AC2 run 2 passed that reader-exit case in 3.821 s, but reported
  `FOR YOU PTY: first local snapshot preserves operator navigation` failing.
  Its isolated rerun failed in the unchanged cleanup path: open_view_processes.py:27
  raised `process snapshot is unknown` because `/bin/ps -ww -o pid=,uid=,stat=,pgid=,tty= -A`
  timed out after two seconds (status -9, empty stdout/stderr). Scratch was
  preserved by the ownership guard. This is not evidence of cumulative key
  exhaustion; no cleanup guard or existing deadline was changed.
- Final affected backlog-lint and review-inventory files: exit 0, 59 tests
  passed, zero failures. Host load averages were 71.70/79.49/68.36 when the
  process-query failure was investigated, then 84.66/84.86/73.81.

The initial run left AC2 unmarked and routed local validation to the operator.
The resumed run clears that route per the operator's instruction and repeats
the local whole-file check. AC3 remains locally unset; final-head CI supplies
suite-green evidence in the PR body, with no local full-suite run.

## CI correction reproduction and hypothesis

Resumed on the existing PR #963 after rebasing onto origin/main. The operator
identified R4 as the sole failure in CI run 41002879597 on Ubuntu shard 2 and
macOS. Before changing test code, `node --test tests/no-clock-coordination.test.mjs`
exited 1: five tests passed; R4 reported precisely
`tests/ops-menu-pty-teardown.test.mjs:36: literal pause of 3000 ms (sleep 3)` and
the same diagnostic at line 45. No driver deadline line was rejected.

Hypothesis before correction: the cumulative regression's intentional latency
injection lacks R4's documented reason for retaining real-time negative inputs.
Readiness itself already uses fresh READY output and key-N acknowledgements;
the delays supply the elapsed input needed to reproduce the old shared deadline,
not evidence that another process is ready. Confirm by preserving the delayed
input and acknowledgements while satisfying R4's documented allowance, then
running R4, AC1 and AC2. Refute if the guard rejects the bounded driver waits or
the regression depends on elapsed time instead of an observable readiness event.

R4's header explicitly permits a `clock-allow: <reason>` on the line above a
literal required for a real-time negative. Its own allowance test covers a pause
that outlasts a fixture window. The two added shell comments document exactly
that input: fourteen delayed prompts outlast the old shared budget, followed by
a delayed shell exit to exercise its separate bounded wait. Neither delay infers
readiness of another process; READY, complete writes and key-N still do that.
The guard and all timeout values remain unchanged.

### Resumed design-map consultation

Before the correction, all four searches used hybrid retrieval, reranking and
session `76163704-f502-4fcd-bfe6-c8361ee46265`, project first:

- Project: "What broke when PTY deadline regressions used deliberate latency injection under the no-clock-coordination guard?"
- testing-and-verification: "Prefer observable readiness acknowledgements and explicit latency fault injection when testing cumulative deadline exhaustion"
- code-design-and-refactoring: "Prefer a narrow documented real-time regression exception over rewriting an already verified per-step deadline driver"
- reliability-and-operations: "Prefer bounded per-step deadlines with readiness handshakes over sleeps that infer another process is ready"

Read three entries (two testing-and-verification, one code-design-and-refactoring):

- PHBEAC8533B14AD8CD12B4-S1-NO_WIDENING_PTY_SPAWN_TIMEOUT: applied in the CI correction; driver, caller and negative-control timeouts and stderr assertions remain unchanged.
- PHC2C97534AF5934D6FD7C-S1-ABSOLUTE_TIME_KEYS_WRONG_PHASE: not applicable to changing the existing protocol; the entry excludes a harness already gated by prompts and per-key acknowledgements. Those gates are retained.
- SEAG-03-CHESTERTONS_FENCE: applied in the cumulative regression's two comments; retain the necessary latency input and state its purpose under the guard's documented allowance.
- none found (design reliability-and-operations): returned deployment, agent-loop, service and cleanup guidance has no matching applies_when for this static test correction.

### Resumed verification

- R4 after correction: `node --test tests/no-clock-coordination.test.mjs`, exit 0,
  all six tests passed; only the two reason comments changed in test code.
- Exact AC1 command: exit 0, one cumulative case passed in 46.522 s.
- Exact AC2 command: exit 0, all 259 tests passed, no skips or failures,
  620.154 s. The cumulative case passed in 46.596 s and the stalled-step
  control in 3.626 s. The previously failing reader-exit and FOR YOU checks
  also passed. AC2 is now marked; the operator route and needs_operator
  ownership are removed.
- Affected backlog lint, review inventory and generality scan: exit 0, all
  63 tests passed. The PR design-map format check also passed.
- Proposed closure is conditional on the final PR head's required ci-ok.
  AC3 remains locally unset; its unchanged npm test criterion is discharged
  by CI, with run ID, head SHA and result recorded in the PR body.
