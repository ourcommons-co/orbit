---
id: CH-MWBIV9V2KUIT
title: "Make an owned macOS runner safe to switch on: a check script, a provisioning section and main-only full runs"
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [CH-MWBIV9JIE0RZ]
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "With `vars.CI_MACOS_RUNNER` set to a custom label, a macOS job runs only code that is already on `main`: `test-macos-full` runs on the schedule and on a `workflow_dispatch` whose ref is `refs/heads/main`, and is skipped with a stated reason on a dispatch from any other ref; `test-macos-subset` never runs on a pull request or a `land/**` push while the label is custom, whatever `MACOS_ON_PR` and `MACOS_ON_LANDING` say. With the variable unset every rule is as CH-MWBIV9JIE0RZ left it. The test 'an owned macOS runner runs only code already on main' in tests/ci-macos-placement.test.mjs reads both jobs' `if:` from the workflow file and evaluates them over each event, ref and flag value, hosted and custom."
    check:
      command: "grep -q 'an owned macOS runner runs only code already on main' tests/ci-macos-placement.test.mjs && node --test tests/ci-macos-placement.test.mjs tests/ci-workflow.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`node ops/macos_runner_check.mjs` run on a candidate machine exits 0 only when it qualifies, and otherwise exits 1 naming each failed requirement on its own line: Darwin; Node 22 or newer, git, zsh, Python 3, ripgrep and ShellCheck on PATH; `osascript` compiles a one-line script; `sandbox-exec` runs a child under a deny-default profile; the work folder is empty; and the account holds nothing the operator's does (no installed Orbit copy by `plugin/lib/installed.mjs`, no `gh` login, no SSH agent socket, no Claude or Codex credentials folder). `--json` prints the same as one object. The test 'the runner check names every requirement a machine fails' in tests/macos-runner-check.test.mjs drives it with a stub PATH and a temporary HOME for a passing machine and for each failure."
    check:
      command: "grep -q 'the runner check names every requirement a machine fails' tests/macos-runner-check.test.mjs && node --test tests/macos-runner-check.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md, 'CI concurrency budget', gains a numbered procedure headed 'Switching on an owned macOS runner' in place of today's four paragraphs of cautions: a dedicated account or rebuilt machine, one exclusive label, a runner group restricted to this repository, `node ops/macos_runner_check.mjs` on the machine, `chain.headroom.macosConcurrency` set to the number of owned runners, `CI_MACOS_RUNNER` set last, the first scheduled run watched, and unsetting the variable as the way back. It says what an offline runner costs once CH-MWBIV9JIE0RZ has landed (version tags wait; `ci-ok` and the lander do not), and it removes or dates the sentence that one runner cannot serve 49.7 hours of Mac work per 48 hours, which described macOS on every pull request. changelog.d/ch-mwbiv9v2kuit.md says what changes for a repository that sets the variable."
    check:
      command: "grep -q 'Switching on an owned macOS runner' docs/BATCH.md && grep -q 'macos_runner_check' docs/BATCH.md && ! grep -q '49.7 hours' docs/BATCH.md && test -f changelog.d/ch-mwbiv9v2kuit.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence. This pull request changes .github/workflows/test.yml, so its pre-screen falls open to the three Ubuntu shards."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: .github/workflows/test.yml, from: CH-MWBIV9JIE0RZ }
    - { kind: path, ref: docs/BATCH.md }
    - { kind: path, ref: plugin/lib/installed.mjs }
    - { kind: path, ref: chain/headroom.mjs }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1] }
    - { kind: interface, ref: "ops/macos_runner_check.mjs", ac: [AC2] }
    - { kind: doc, ref: docs/BATCH.md, ac: [AC3] }
  effects:
    writes: [.github/workflows/test.yml, ops/macos_runner_check.mjs, tests/macos-runner-check.test.mjs, tests/ci-macos-placement.test.mjs, tests/ci-workflow.test.mjs, docs/BATCH.md, changelog.d/ch-mwbiv9v2kuit.md]
    changes: [ci-workflow, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
actuals: { model: claude-sonnet-5-5, harness: claude, cost_usd: 1.47283, session: c10a7000-200b-4c57-9ebb-57e4fe769d9e, usage: { input: 66, cache_creation: 106778, cache_read: 3638179, output: 31795 }, context_pct: 13.7 }
---

Make the owned macOS runner a switch the operator can flip in an afternoon: the workflow keeps unreviewed code off
it, one script says whether a machine qualifies, and one procedure says what to do in what order. This task buys no
hardware and sets no repository variable; CH-MWBIVADHBFA5 is the operator's step that does.

Operator decision (2026-11-11): "Yes to the first two, and yes to all of the other options. Create a plan to do them all- land the concrete improvements first, and start investigating where you need more information". The first two were fixing the pull request body check and getting macOS off hosted runners (an owned runner, or the schedule only); the other options were splitting landing by change type, using the lander only when there is a queue, fixing the lander's wasted runs, evaluating a third-party batching queue, a cheaper required check, and fewer, larger pull requests.

## Why

After CH-MWBIV9JIE0RZ the only macOS left is the full suite: about $52 a month on the schedule and $89 on request
at the pace measured 2026-11-06 to 2026-11-11 (estimates from job minutes at $0.062, not billing figures). An owned
runner takes both to zero, and it ends the late starts: GitHub began the scheduled runs 4 to 8.5 hours late in that
window, with gaps of 9 to 16 hours between full runs. GitHub does not bill self-hosted minutes.

What stands in the way, as read on 2026-11-11:

- `test-macos-full` runs on any `workflow_dispatch`, whatever the ref, and `test-macos-subset` on any `land/**` push
  (.github/workflows/test.yml:352 and :379 both take `vars.CI_MACOS_RUNNER`). With a custom label, a branch nobody
  has reviewed would run on the operator's machine. Setting `MACOS_ON_PR: 'true'` would send every pull request there.
- docs/BATCH.md lines 59 to 80 list what the operator must qualify (tools, isolation, cleanup, no fallback) and stop:
  no procedure, and nothing that checks a machine.
- `chain.headroom.macosConcurrency` defaults to 5 hosted jobs (chain/headroom.mjs:64); one owned runner is 1, and the
  pre-flight's `ciWarnRuns` derives from it.
- `gh variable list` is empty: the variable has never been set.

Capacity is no longer the obstacle it was when docs/BATCH.md was written. Then macOS ran on every pull request; now
the full suite is about 18 runs in 4.5 days at about 19 minutes each, well inside one machine.

## Tests that prove it

- tests/ci-macos-placement.test.mjs: both jobs' `if:` evaluated over event, ref, runner and flag, as that file does
  for `MACOS_ON_PR` today. The failure mode: a custom label with `MACOS_ON_LANDING: 'true'` still runs no macOS on a
  `land/**` push, and `ci-ok` on that push does not wait for a job that was never started.
- tests/macos-runner-check.test.mjs: the script as a child process with a stub PATH (each tool present or absent)
  and a temporary HOME (clean, or holding a credentials folder), asserting exit code and the named requirement.
  The Darwin, `osascript` and `sandbox-exec` probes are injected, so the test runs on Linux.
- tests/operator-docs.test.mjs over the changed section.

## Agent decisions

Agent decision (2026-11-11, yolo): restrict an owned runner to code already on `main`, in the workflow, and leave isolation of the machine to the procedure. Why: the workflow rule is testable and holds whatever the machine is, and with the subset off the landing path nothing else needs macOS before a merge. Alternatives: require a disposable VM per job (rejected: docs/BATCH.md already asks for it and nothing was provisioned in five weeks, and main-only code is the operator's own merged code); allow `land/**` batches on the owned runner (rejected: a batch is unmerged agent code, and an offline runner would then stall the lander).

Agent decision (2026-11-11, yolo): a script under ops/, not a new `orbit` subcommand. Why: it runs once on a machine that has no Orbit installed, from a checkout. Alternatives: `orbit ci runner-check` (rejected: the runner account must hold no installed copy, which is one of the things checked); a section of prose only (rejected: that is what exists now).
