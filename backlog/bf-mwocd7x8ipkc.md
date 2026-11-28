---
id: BF-MWOCD7X8IPKC
title: A headless run Morse could not enroll is no longer told it is enrolled
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - BF-MWOCD9EFRQXO
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A headless Claude run in a project with Morse on, whose enrolment fails at launch (`morseLaunch` returns an `error`; the fixture makes the broker refuse, for example with a Morse journal it cannot read), starts as today and is handed a brief without the enrolled section: the brief the stand-in `claude` receives does not contain `morseBrief()`'s text ('is enrolled for this session') and does contain a `## Morse` section saying that Morse could not enroll this run, with the error, and that `orbit morse ask`, `await`, `inbox`, `send` and `propose-mint` refuse in it. stderr.log keeps 'dispatch: Morse could not enroll this run: <error>'. With a readable journal the same dispatch hands the brief over unchanged, Morse section included. The case 'a headless run Morse could not enroll is told so, not that it is enrolled' in tests/dispatch-headless.test.mjs holds both; it fails on the code before the fix, where the stand-in receives the enrolled section."
    check:
      command: "grep -q 'a headless run Morse could not enroll is told so, not that it is enrolled' tests/dispatch-headless.test.mjs && node --test --test-name-pattern='Morse could not enroll' tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "The replacement is exact and pure: `unenrolledBrief(brief, error)` in lib/morse/launch.mjs replaces the one `morseBrief()` section of `brief` with the not-enrolled section and leaves every other byte as it was; a brief without that section gets nothing added (a brief rendered with Morse off, or by a project's own taskBrief command, stays as it was). The case 'unenrolledBrief replaces only the enrolled section' in tests/dispatch-headless.test.mjs holds it."
    check:
      command: "grep -q 'unenrolledBrief replaces only the enrolled section' tests/dispatch-headless.test.mjs && node --test --test-name-pattern='unenrolledBrief' tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/morse/launch.mjs }
    - { kind: path, ref: lib/morse/session.mjs }
    - { kind: path, ref: ops/task_brief.mjs }
    - { kind: path, ref: tests/dispatch-headless.test.mjs }
  outputs:
    - { kind: interface, ref: "the headless monitor's provider brief when Morse could not enroll the run: the enrolled section replaced by a not-enrolled one", ac: [AC1] }
    - { kind: interface, ref: "unenrolledBrief(brief, error) in lib/morse/launch.mjs", ac: [AC2] }
  effects:
    writes: ["ops/dispatch_headless.mjs", "lib/morse/launch.mjs", "tests/dispatch-headless.test.mjs"]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1fdc8-5efd-7370-8a26-39fab6df6ba8, usage: { input: 86227, cache_read: 2056064, output: 7492 }, context_pct: 38 }
---

A headless Claude or Codex run in a project with Morse on is told 'Morse, this project's coordinator, is enrolled for
this session' even when the enrolment failed, so it asks with `orbit morse ask` and every such command refuses it. Found
by T-MWLSMRIA5VR4 (PR #1392, "Found work": "Claude and Codex can still receive the prebuilt section if enrollment fails
at runtime. Dispatch logs the error and continues.").

## What is wrong

Confirmed in the code on origin/main (b0752c35):

- The brief is rendered before the launch. ops/task_brief.mjs:137-138 adds `morseBrief()` (lib/morse/session.mjs:57-65:
  '## Morse' and `SESSION_NOTE`, which says the session is enrolled and how to ask, await, read its inbox and send)
  to a headless Claude or Codex brief whenever Morse is on. `launch` writes it to the run's brief.md
  (ops/dispatch_headless.mjs:352).
- The monitor enrolls afterwards: `monitorActivated` reads brief.md (:555), calls `morseLaunch(run)` (:561), and on an
  error only appends 'dispatch: Morse could not enroll this run: <error>' to stderr.log (:562). `morseLaunch` never
  throws: a launch Morse cannot enroll 'starts as it would have without Morse' (lib/morse/launch.mjs:37-56). It also
  returns `null` when the project is not found or Morse is off by the time the monitor runs (:45-47).
- The run is then started with that brief (`providerArgs(... { brief ... })`, :602) and with no `ORBIT_MORSE_*`
  credential in its environment (:563), so `orbit morse ask`, `await`, `inbox`, `send` and `propose-mint` refuse it:
  'this session is not enrolled with Morse' (ops/morse.mjs:375-376).

## Root-cause hypothesis

The brief states a fact (enrolment) that is only decided after it is written, and nothing reconciles the two.
Confirming evidence: on the code before the fix, a Morse-enabled headless Claude dispatch whose enrolment fails hands
the stand-in a brief containing 'is enrolled for this session'. Refuting evidence would be a brief without it.

Confirmed on parent `b08a63df`. With only AC1's test added,
`node --test --test-name-pattern='Morse could not enroll' tests/dispatch-headless.test.mjs` exited 1.
A dangling link at the fixture's Morse directory let the renderer read project defaults, then prevented
the broker from creating its journal. The monitor logged the directory error and Claude exited 0, but the
argv assertion failed with “the provider received the enrolled claim after the broker refused”. The readable
journal control passed. On that parent, ops/dispatch_headless.mjs:561-563 logged the refusal and :602 still
passed the saved brief directly to the provider.

## How

Follow templates/kinds/bugfix.md: write AC1's case first and run it on the parent commit.

1. lib/morse/launch.mjs: `unenrolledBrief(brief, error)`, which replaces the exact `morseBrief()` text in `brief` with
   a `## Morse` section saying Morse could not enroll this run (and why, on one line), that the `orbit morse` session
   commands refuse here, and that a decision only the operator can make is routed as the brief's opening says. A
   brief without the section is returned unchanged.
2. ops/dispatch_headless.mjs `monitorActivated`: when `morse` is `null` or has no `token`, start the provider (and the
   exec fall-back of an app-server run) with `unenrolledBrief(brief, morse?.error ?? null)`. Leave brief.md as `launch`
   wrote it and say on stderr.log that the Morse section was replaced. A bounded recovery relaunch keeps passing the
   original brief: its own monitor enrolls again and decides again.
3. Search for siblings: another place that hands a prebuilt brief claiming enrolment to a run that may not have it
   (the Morse host's wake, lib/morse/wake.mjs) goes under Found work.

Agent decision (2026-11-20, yolo): correct the brief in the monitor, where enrolment is decided, by replacing the one prebuilt section. Why: the monitor is the only place that knows whether enrolment worked, and the section is a fixed string the brief renderer imports from lib/morse/session.mjs. Alternatives: enroll before rendering the brief (rejected: the launch writes the brief before the monitor's process exists, and enrolling earlier changes when a session becomes live and who retires it); refuse to start a run Morse could not enroll (rejected: `morseLaunch` is designed so a Morse failure never stops work, docs/MORSE.md "Sessions").

## Tests that prove it

- tests/dispatch-headless.test.mjs: 'a headless run Morse could not enroll is told so, not that it is enrolled', with
  the file's `fixture` (`morse: { enabled: true }`) and its stand-in `claude`, whose call log holds the argv the run
  was given; a second dispatch with a readable journal is the control. Run it on the parent commit first and record
  the failure here.
- tests/dispatch-headless.test.mjs: 'unenrolledBrief replaces only the enrolled section', a pure case over a brief
  holding `morseBrief()` between two other sections and one without it. It sits in this file, not
  tests/morse-launch.test.mjs, which BF-MWOCD6SAEZ7Z writes, so the two tasks stay independent.

## Checks

The monitor now uses the enrollment token to choose the outgoing prompt. Without a token it replaces the
stock Morse section and logs the replacement. The saved brief remains the input for bounded recovery, whose
monitor enrolls independently. AC1 passed with both the unavailable and readable journal. AC2 passed with a
multiline error containing a literal `$&`, surrounding sections, a custom Morse section and no section.

## Out of scope

- Which briefs offer `orbit morse propose-mint` at all (BF-MWOCD6SAEZ7Z, which writes ops/task_brief.mjs only).
- Mirror runs, which get no Morse section (T-MWLSMRIA5VR4).
- Why an enrolment fails.

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on BF-MWOCD9EFRQXO for ordering only (lane order; tests/dispatch-headless.test.mjs, which BF-MWN35Z30QPNW also writes, is ordered through it). It needs none of that task's behaviour.
