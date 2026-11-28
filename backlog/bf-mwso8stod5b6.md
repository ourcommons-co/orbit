---
id: BF-MWSO8STOD5B6
title: Settle the interrupted lint --run-checks case that once exited 1 instead of 130
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: [T-MW3WXBALBVMJ, BF-MWSO8QUCCWH9]
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "One of two endings, and the task says which. (a) Reproduced: the case 'an interrupted run-checks exits by its signal when the process census fails' in tests/backlog-lint.test.mjs sends SIGINT, SIGTERM and SIGHUP to a run whose `/bin/ps` times out; it exits 130, 143 and 129, says on stderr that the check processes could not be inspected, ends its own child check, and fails on the code before the fix, which exits 1 with an uncaught error. (b) Not reproducible: this file has a '## Not reproducible' section naming the attempts (how many runs of 'interrupted run-checks stops its active check processes', under what load, on which commit and Node), what was ruled out, and any hardening the code alone justifies. Either way tests/backlog-lint.test.mjs passes, and a census failure on a *timed-out* check still fails closed as it does today."
    check:
      command: "(grep -q 'an interrupted run-checks exits by its signal when the process census fails' tests/backlog-lint.test.mjs || grep -q '^## Not reproducible' backlog/bf-mwso8stod5b6.md) && node --test tests/backlog-lint.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/backlog_cli.mjs" }
    - { kind: path, ref: "ops/acceptance_evidence.mjs" }
    - { kind: path, ref: "tests/backlog-lint.test.mjs" }
    - { kind: doc, ref: "docs/OPS-MENU.md" }
  outputs:
    - { kind: interface, ref: "backlog_cli.mjs on SIGINT, SIGTERM and SIGHUP: the exit status when a check cannot be inspected", ac: [AC1] }
  effects:
    writes: ["ops/backlog_cli.mjs", "tests/backlog-lint.test.mjs", "backlog/bf-mwso8stod5b6.md"]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2076d-ed5d-7192-96ef-22e64142af91, usage: { input: 66069, cache_read: 856064, output: 5022 }, context_pct: 15.9 }
---

Seen once, in one affected-test run during EN-MWOCDAKU58DD (#1454): the SIGINT case of 'interrupted run-checks stops its
active check processes' (tests/backlog-lint.test.mjs:457) exited 1 where it expects 130. The case passed on its own
afterwards, and so did the whole file.

**Do not hold this open for a reproduction.** One observation may not come back; T-MWINU9DKL4C8 shows what asking for
one costs. The criterion takes either ending.

## What the code says

Read and tried on origin/main 520756af.

- The signal handler (ops/backlog_cli.mjs, its last lines) calls each active check's `kill()` and then
  `process.exit(128 + n)`. `kill` calls `terminateCheckTree`, whose first act is `checkProcesses`, which throws when
  `/bin/ps` does not answer in its 1000 ms. A throw there leaves the handler before `process.exit(code)`, and Node ends
  the process with 1.
- A probe: `lint --run-checks` on a scratch project with `spawnSync('/bin/ps')` answering ETIMEDOUT, then SIGINT, exited
  1 with `Error: cannot inspect check processes: spawnSync /bin/ps ETIMEDOUT`. Without that it exited 130.
- The same ETIMEDOUT was seen twice in this file under load (T-MW3WXBALBVMJ, #1433), so a slow `ps` on a busy machine is
  the likely cause of the one observation. That run's own stderr was not kept, so it is not proven.
- docs/OPS-MENU.md says that on these signals the backlog CLI "exits with the signal's code (128 + n)".

## Root-cause hypothesis

A throwing `kill` pre-empts the exit. Confirming evidence: the named case on the parent commit.

## How

Follow templates/kinds/bugfix.md. Every active check is still attempted, the failure is said on stderr, and the exit
status is the signal's. Do not guess at processes that could not be inspected, do not raise the `ps` timeout, and leave
the timed-out-check path as it is: its refusal is correct when identity evidence is unavailable.

## Order

Depends on T-MW3WXBALBVMJ (it rewrites fixtures in the same test file, so this one lands after it) and on
BF-MWSO8QUCCWH9 (it edits ops/backlog_cli.mjs, another function). Both edges are for order only: this needs no behaviour of
either. Nothing depends on this task.

## Reproduced (ending a)

Parent: 90caa77072dc0753d0522633affe42f081e89b95; Node v26.10.0. Before changing
production code, ran `node --test --test-name-pattern='an interrupted run-checks exits by its signal when the process census fails' tests/backlog-lint.test.mjs`.
All three signal cases failed: exit 1 instead of 130, 143 and 129, with uncaught
`cannot inspect check processes: spawnSync /bin/ps ETIMEDOUT`. The stack localises
this to acceptance_evidence.mjs:227, through backlog_cli.mjs:387 and :1422.
The owned direct child ended in each case before the exit assertion failed.

Hypothesis confirmed: a thrown cleanup error escapes the signal handler before its
explicit exit. A regression that preserved the signal exit on the parent would
have refuted this hypothesis. The original load-sensitive observation's stderr
was not retained, so its historical cause remains likely rather than proven.

## Fix and verification

Catch and report each active check's cleanup error in the termination-signal
handler, then continue attempting the remaining checks and exit with the signal's
status. The existing finally still ends the direct child. No uninspected PID or
group is signalled; neither the 1000 ms census budget nor timeout refusal changes.
The regression uses an exec'd real child, injects ETIMEDOUT only at the ps boundary,
forbids PID/group signalling without inspection, and checks child termination,
stderr and all three exit codes. The same regression passes after the fix.

Sibling search: inspected every terminateCheckTree caller and the nearby timeout
and signal paths in ops/backlog_cli.mjs and ops/acceptance_evidence.mjs. The lint
timeout path intentionally surfaces inspection failure; execCheck already catches
it, retains direct-child cleanup and reports the error. No additional sibling work.

Agent decision (2026-11-23, yolo): use deterministic process-census fault injection and catch each cleanup failure only at the signal boundary. Why: reproduces the observed exit failure while preserving timeout refusal and ownership evidence. Alternatives: repeat load-sensitive tests until recurrence (rejected: nondeterministic and explicitly unnecessary); catch inside the shared kill function (rejected: would change the correctly failing timeout path).

Lesson: none; the violated signal-exit invariant is captured by the regression.

AC1 check passed: tests/backlog-lint.test.mjs, 45 tests, zero failures, including
initial timeout census refusal and all three injected interruption cases.
AC2 remains locally unset: final-head ci-ok is the required evidence. DONE is a
proposed closure conditional on that CI result and merge; no local full suite ran.
