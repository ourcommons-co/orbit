---
id: T-MVUBVYXRWJHR
title: Reproduce and fix the persistent-view EOF PTY timeout
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A named persistent-view EOF readiness regression reproduces the reported timeout under controlled scheduling on the parent, then passes after the confirmed cause is fixed. Preserve exactly one EOF input and prove the interactive shell resumes without hooks or jobs. Do not increase the timeout or retry input to hide a race.
    check:
      command: "grep -q 'persistent view: EOF readiness' tests/agent-deck-recovery.test.mjs && node --test --test-name-pattern='persistent view: EOF readiness' tests/agent-deck-recovery.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: A named stalled-readiness negative control remains bounded and reports the missing progress instead of passing. The whole Agent Deck recovery file, including the existing Escape, Enter, EOF and one-shot cases, passes unchanged apart from the new cases and confirmed fixture repair.
    check:
      command: "grep -q 'persistent view: stalled EOF readiness' tests/agent-deck-recovery.test.mjs && node --test tests/agent-deck-recovery.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, evidenced by the final PR head's required ci-ok run.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18ba9-8714-7ac2-8e97-8c7d0bbc76e6, usage: { input: 68523, cache_read: 1487360, output: 9575 } }
---

Found while validating BF-MVTHOF42T3CB in PR #947, head
`04ac668741449707385f7187e3bc7a3ce06304f4`. Run `40987953691`, Ubuntu shard 1
job `123843349265`, failed `persistent view: EOF leaves an interactive shell
without hooks or jobs` at tests/agent-deck-recovery.test.mjs:235. The fixture
exited 124 after 12.12 seconds; output reached `view-run:agents` and the `esc shell`
reopen prompt, but never the shell/hook/job assertions. No Agent Deck or PTY code
changed in that PR. The same run's macOS suite passed. Locally,
`CI=true node --test tests/agent-deck-recovery.test.mjs` passed 34/34 on macOS;
the isolated EOF case also passed. This is an observed timeout, not a confirmed
root cause or proof of a platform-specific bug.

Scope: reproduce and localise this EOF failure, then make the smallest repair in
tests/helpers/pty-run.py and its fixture/callers if the cause is test readiness.
Change ops/agents.zsh only if a controlled case proves a production fault. Do not
relax the shell/hook/job assertions, retry keys, or widen the 12-second deadline.

Root-cause hypothesis to test: pty-run.py feeds Ctrl-D as soon as it sees the
printed marker, while ops/agents.zsh:280 prints that marker before read -k puts
the terminal into cbreak mode at :283. A controlled pause between print and read
may consume EOF in canonical mode. Confirm by tracing terminal mode and input
delivery around that pause; refute if the key arrives in cbreak mode and the
shell still hangs. If refuted, investigate before choosing a fix.

## How

Follow the bugfix procedure: reproduce against the parent first, record the
command and failure, state the evidence-backed hypothesis, consult the routed
design map, fix the confirmed cause, rerun the named regression and affected
files, search sibling callers, and record the confirmed cause. Keep suite-green
pending final-head CI rather than running npm test locally.

## Tests that prove it

- Add `persistent view: EOF readiness ...` beside the existing EOF case. Exercise
  the real shell/PTY boundary with a controlled readiness delay, asserting one
  input and the resulting interactive shell state; record the pre-fix failure.
- Add `persistent view: stalled EOF readiness ...` for readiness that never
  arrives: bounded failure with useful diagnostics, retaining fixture teardown.
- Run the whole recovery file and affected callers. The checks intentionally
  require the new named cases, so an empty name-pattern match is not evidence.

Related: T-MVTFIWA2UGEM owns PTY session/process-group teardown; it does not cover
this input-readiness timeout and is not a prerequisite. BF-MVTHB30KYNOC concerns
cumulative deadlines in a different menu driver. Coordinate shared-helper edits
without expanding this task into those repairs.

## Investigation (2026-10-30)

Parent: `764e0cc72e117b06efbbcfa8b087b0cbe2e43d48`. Added the named EOF readiness
regression plus input-mode tracing only (the helper's delivery logic was unchanged).
Command: `node --test --test-name-pattern='persistent view: EOF readiness' tests/agent-deck-recovery.test.mjs`.
In a local Linux `node:22-bookworm` container with zsh and Python, it failed after
12.34 seconds with status 124: one byte delivered with `canonical=1`, the reopen
prompt printed, and no shell/hook/job assertions reached. The read wrapper paused
0.5 seconds before the real builtin read and reported canonical mode on both
entries. On macOS the shell returned, but the same test failed its input-mode
assertion (`canonical=1` instead of `0`). This reproduces the timeout shape on
Linux without attributing the original CI event solely to its platform.

Evidence-backed hypothesis before repair: the printed marker at ops/agents.zsh:280
is visible before read -k at :283 clears ICANON; pty-run.py sends Ctrl-D into
canonical processing, losing the byte that the reopen loop expects. Delivery in
noncanonical mode followed by a hang would refute this. The controlled Linux
timeout and canonical delivery support waiting for both the marker and the actual
terminal mode, without retrying input or extending the 12-second budget.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (CLI session 33b38651-be3c-438c-8990-af9889438070):
- Project: "what broke when PTY prompt marker input was sent before terminal cbreak readiness"
- testing-and-verification: "Prefer observed terminal readiness over printed prompt markers when injecting EOF in PTY regressions"
- code-design-and-refactoring: "Prefer an opt-in shared helper readiness condition over changing production code when a controlled test isolates a fixture race"
- reliability-and-operations: "Prefer bounded readiness waits with progress diagnostics over retries or longer deadlines when terminal input is not ready"
- PHC2C97534AF5934D6FD7C-S1-FIX_FIXTURE_KEEP_PRODUCTION_DRAIN: applied: repair pty-run.py and its Deck fixture; leave ops/agents.zsh unchanged.
- SEAG-13B-REALISM_OVER_ISOLATION: applied: exercise real zsh read and PTY termios with a fixture-only pause before the builtin.
- SEAG-15-PREFER_INCREMENTAL_IN_PLACE: applied: opt-in readiness check in the existing helper, retaining other callers' canonical line-input behavior and teardown.
- SDAE-22-SPECIFY_RETRY_RULES: applied: unchanged 12-second deadline, zero input retries, timeout diagnostics identifying missing readiness.

## Agent decisions

Agent decision (2026-10-30, yolo): gate Deck fixture input on the existing marker plus observed ICANON clearance via an opt-in helper setting. Why: controlled Linux reproduction confirms canonical EOF delivery loses the expected key, while other callers include canonical line prompts. Alternatives: change production read handling (rejected: no failure demonstrated after ready input); apply the mode gate to every caller (rejected: canonical line prompts must accept input without entering cbreak); retry EOF or widen the deadline (rejected: masks the race and violates the acceptance criteria).

## Confirmed cause and validation

The helper equated visible prompt output with input readiness. A canonical Ctrl-D
did not reach the Linux reopen loop as its expected key: the fixture re-entered
read without returning to the interactive shell and expired with status 124.
The final fixture uses a zsh builtin timed wait before builtin read, so its
stalled control introduces no extra process group. With unchanged parent delivery
logic, both named controls failed: delayed EOF timed out after 12.17 seconds;
stalled readiness lacked diagnostics and had already sent input in canonical mode.

The opt-in OPS_PTY_WAIT_NONCANONICAL gate polls actual ICANON state even without
new output, within the original deadline. After repair, the delayed trace shows
one byte delivered with canonical=0, then the interactive shell with empty hooks
and jobs. The stalled case sends zero bytes, reports the missing noncanonical
terminal at the 12-second deadline, exits 124 before the caller's cap, and proves
the shell has been reaped. No key retries, deadline increases, production changes,
or teardown lifecycle changes.

- AC1 command passed on macOS; both named cases passed in Linux.
- AC2 command passed 36/36 on macOS. Linux whole recovery file: 14 passed, 22
  AppleScript-only cases skipped, zero failures.
- AC3 remains pending final-head ci-ok; no local full-suite run.

## Found work

Searched all pty-run.py callers. MINT waits for ZLE's bracketed-paste marker;
MEMORY uses canonical newline input; tooling/style cases send no input; the
ops-ui teardown control sends an ordinary byte. None supplies another EOF case.
No new task. T-MVTFIWA2UGEM / parked PR #966 owns session teardown; this patch
only adds the readiness gate in the input loop plus a diagnostic before the
existing teardown, keeping that pending work separate.

Lesson: none; the violated input-readiness invariant is captured by the regression.
