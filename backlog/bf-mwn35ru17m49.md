---
id: BF-MWN35RU17M49
title: "Morse: --stage on schedule and transfer cannot pass the repository's stage, and transfer request and abort need the operator's terminal"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - EN-MWN35JZA9IJY
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In a project whose `.orbit/config.json` has `morse.stage: observe`, `orbit morse schedule --stage coordinate` launches nothing: it exits 2, prints that the requested stage exceeds the repository's (naming `morse.stage: observe`), and runs no `orbit dispatch`; `orbit morse transfer request <worktree> --successor <session> --stage transfer` in a project capped at `answer` is refused the same way and records no ticket. A `--stage` at or below the repository's value, and any `--stage` where the repository names none, works as today (the existing 'schedule --stage coordinate' launch in tests/morse-schedule.test.mjs still passes). An enrolled session's `transfer release`, `ack` or `abort` ignores nothing silently: with `--stage` it is refused (the stage is the operator's setting), without it the effective stage decides. Named cases 'a --stage above the repository stage launches nothing' in tests/morse-schedule.test.mjs and 'a --stage above the repository stage transfers nothing' in tests/morse-transfer.test.mjs fail on the code before the fix."
    check:
      command: "grep -q 'a --stage above the repository stage launches nothing' tests/morse-schedule.test.mjs && grep -q 'a --stage above the repository stage transfers nothing' tests/morse-transfer.test.mjs && node --test tests/morse-schedule.test.mjs tests/morse-transfer.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "`orbit morse transfer request` is an operator command: with no terminal on stdin, in a shell with `ORBIT_MORSE_TOKEN` or `ORBIT_DISPATCH_RUN`, or from a session whose kept credential `credential()` finds, it is refused with `notOperator`'s reason (or 'only the operator or Morse requests a transfer' for an enrolled session), exit 2, and no ticket. `orbit morse transfer abort <ticket>` from a shell with no Morse credential acts as the operator only when `notOperator` passes (a terminal, not a dispatched run's shell); otherwise it is refused and the ticket and the worktree's lock are unchanged. The predecessor session, with its credential and no terminal, still aborts its own ticket, and another enrolled session is still refused (`not-yours`). `transfer status` stays open to all. The case 'transfer request and an operator abort need a terminal; the predecessor still aborts its own' in tests/morse-transfer.test.mjs drives each through `main` (ops/morse.mjs) with `tty` true and false."
    check:
      command: "grep -q 'transfer request and an operator abort need a terminal' tests/morse-transfer.test.mjs && node --test tests/morse-transfer.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    text: "docs/MORSE.md says, where it describes the stages and the transfer commands, that `--stage` on `schedule` and `transfer` never raises the stage above the repository's `morse.stage`, and that `transfer request` and an operator's `transfer abort` are operator commands that need a terminal."
    check:
      command: "grep -q 'never raises the stage above' docs/MORSE.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/settings.mjs }
    - { kind: path, ref: lib/morse/schedule.mjs }
    - { kind: path, ref: lib/morse/transfer.mjs }
    - { kind: path, ref: lib/morse/session.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: tests/morse-schedule.test.mjs }
    - { kind: path, ref: tests/morse-transfer.test.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "the --stage flag of orbit morse schedule and orbit morse transfer, bounded by the repository's morse.stage", ac: [AC1] }
    - { kind: interface, ref: "the operator check on orbit morse transfer request and on an abort with no session credential", ac: [AC2] }
    - { kind: doc, ref: "docs/MORSE.md, the stages and the transfer commands", ac: [AC3] }
  effects:
    writes: ["lib/morse/settings.mjs", "lib/morse/schedule.mjs", "lib/morse/transfer.mjs", "ops/morse.mjs", "docs/MORSE.md", "tests/morse-schedule.test.mjs", "tests/morse-transfer.test.mjs", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f3d0-9373-77f0-a71b-2c7b5513c846, usage: { input: 87810, cache_read: 1772544, output: 9163 }, context_pct: 37.6 }
---

Two ways round the limits on Morse's stage and on who may act as the operator, both in the `schedule` and `transfer` commands. Found on 2026-11-19 while checking what must hold before Orbit's own repository raises Morse past `observe`.

## What is wrong

**1. `--stage` skips the repository's ceiling on two commands.**

- The rule: the effective stage is the lower of the operator's saved local stage and the repository's `morse.stage` (`effectiveSettings`, lib/morse/settings.mjs:7-13), and saving a stage above the repository's throws `The requested stage exceeds the repository configuration ceiling` (`setupMorse`, lib/morse/settings.mjs:18). docs/CONFIG.md says the same: "an explicit `stage` caps local settings".
- `orbit morse run --stage <s>` keeps the rule: it saves the stage through `setupMorse` first (ops/morse.mjs:188), so a stage above the ceiling throws before the host starts. `orbit morse start --stage` does too (ops/morse.mjs:286).
- `orbit morse schedule --stage <s>` does not: `scheduleCommand` tests `stageAllows(o.stage ?? cfg.stage, 'coordinate')` (lib/morse/schedule.mjs:186) with the flag as given, then launches through `launchOne`. In a repository capped at `observe`, `orbit morse schedule --stage coordinate` launches every task in the plan.
- `orbit morse transfer ... --stage <s>` does not: `transferCommand` tests `stageAllows(o.stage ?? morseConfig(at.main).stage, 'transfer')` (lib/morse/transfer.mjs:222) for every verb but `status`. That line runs before any check of who is calling, so an enrolled worker's own `transfer release <id> --stage transfer` or `ack` passes it too.

**2. `transfer` is outside the operator check.**

- `notOperator` (ops/morse.mjs:88-93) refuses an operator command in an enrolled session's shell, in a dispatched run's shell and without a terminal on stdin. It runs only for the verbs in `operatorVerbs` (ops/morse.mjs:268, :270-275), and `transfer` is not one of them: the command goes straight to `transferCommand` with the caller's credential (ops/morse.mjs:457).
- `transfer request` has its own check (lib/morse/transfer.mjs:225): it refuses a shell with `ORBIT_MORSE_TOKEN` or `ORBIT_DISPATCH_RUN`, but has no terminal check, and it does not look at the credential it was handed, so a Claude session the plugin enrolled, whose credential `credential()` finds by its session record (ops/morse.mjs:96-101) rather than by `ORBIT_MORSE_TOKEN`, is not refused by it.
- `transfer abort` decides who is asking by whether a credential was found: `by: cred ? 'session' : 'operator'` (lib/morse/transfer.mjs:229). `abortTransfer` checks only the session case (lib/morse/transfer.mjs:198). So any process with no Morse credential, with or without a terminal, and including a dispatched run's shell (`ORBIT_DISPATCH_RUN`, which this path never reads), aborts any ticket as the operator.

## Root-cause hypothesis

`schedule` and `transfer` were written as their own command functions and each reads the stage flag and the caller itself, instead of going through the two places that hold the rules: `setupMorse`'s ceiling check and `main`'s `operatorVerbs` guard. Confirming evidence: on the code before the fix, in a fixture project with `morse: { enabled: true, stage: 'observe' }` and a project-lead grant, `main(['schedule', '--stage', 'coordinate'], env, { cwd, tty: true })` returns 0 and the stub `orbit` records a dispatch; and `main(['transfer', 'abort', <ticket>], env, { cwd, tty: false })` with no credential in `env` returns 0 and the ticket reads `aborted`. Refuting evidence would be a refusal in either.

## How

On parent `83709ede`, `env -u ORBIT_MORSE_DIR node --test --test-name-pattern 'a --stage above|transfer request and an operator abort' tests/morse-schedule.test.mjs tests/morse-transfer.test.mjs` failed all three named cases. The empty schedule returned 0. The transfer request reached worktree validation, and the abort reached ticket lookup without a terminal. Neither transfer reached a state change. This confirms the hypothesis above at `schedule.mjs:186` and `transfer.mjs:222–229`: both command handlers use the raw flag, and the transfer branch in `ops/morse.mjs:503` passes a credential without testing operator attribution.

Follow templates/kinds/bugfix.md: write the three named cases first and run them on the parent commit.

1. Put the ceiling in one function beside `setupMorse` (lib/morse/settings.mjs), for example `stageFor(main, flag, env)`: with no flag it returns the effective stage; with one it throws for a word that is not a stage and for one above the repository's `morse.stage`, with `setupMorse`'s message plus the repository's value, and otherwise returns the flag. A flag above the operator's saved local stage but within the repository's stays allowed: it is the operator's own override for one command, as today. `scheduleCommand` and `transferCommand` call it in place of `o.stage ?? cfg.stage`.
2. In `main` (ops/morse.mjs), before `transferCommand`: `request` is refused when `notOperator(env, tty)` gives a reason or a credential was found; `abort` with no credential is refused when `notOperator` gives a reason; `release`, `ack` and a credentialed `abort` stay the session's and are refused with `--stage`. Pass what `transferCommand` needs (the verdict, or `tty`) rather than reading `process.stdin` inside lib/morse. Keep `transfer status` and `respond tr-<id>` (ops/morse.mjs:387) as they are.
3. Leave the functions other code calls directly as they are: the rehearsal calls `requestTransfer` and `abortTransfer` with `by: 'operator'` itself (lib/morse/probe.mjs:552, :592, :606, :613), behind `orbit morse probe`, which `operatorVerbs` already guards.
4. docs/MORSE.md (AC3). Search for siblings: any other command that reads `o.stage` or decides the operator by a missing credential goes under Found work if it is not this one-line pattern.

Agent decision (2026-11-19, yolo): one bugfix for both defects. Why: they share a fix site (`transferCommand`'s first lines and its call in ops/morse.mjs) and one test file, and each alone leaves the other way round open on the same command. Alternatives: two tasks (rejected: both would edit lib/morse/transfer.mjs:220-229 and tests/morse-transfer.test.mjs, so they could not run together and the second would rebase onto the first for a ten-line change); fix the stage flag here and leave the operator check unminted (rejected: the operator check is the wider hole, since any process without a credential can abort a transfer today).

Agent decision (2026-11-19, yolo): a `--stage` above the repository's is refused with exit 2, not lowered to the ceiling. Why: `setupMorse` already refuses it for `run` and `start`, and a command that quietly ran at a lower stage than it was told would launch or transfer nothing with no reason shown. Alternatives: clamp to the ceiling and carry on (rejected: silent); remove `--stage` from `schedule` and `transfer` (rejected: the operator's one-command override below the ceiling is used, tests/morse-schedule.test.mjs:117, and removing a flag is an adopter-visible break).

Agent decision (2026-11-19, yolo): `orbit morse run --stage` is left alone. Why: it saves through `setupMorse` (ops/morse.mjs:188), which throws above the ceiling, so it is not a way round. Alternatives: route it through the new function too (rejected: no behaviour to fix, and it widens the change); make `run --stage` a one-run override that saves nothing, like the other two (rejected: a behaviour change to a command that is not at fault).

## Tests that prove it

- tests/morse-schedule.test.mjs, beside the launch at line 117: the same `customProject` with `morse: { enabled: true, stage: 'observe' }`: `schedule --stage coordinate` exits 2, the message names the repository's stage, and `p.dispatched()` is empty; with no `morse.stage` in the config the existing launch still runs.
- tests/morse-transfer.test.mjs, on its `fixture` (line 23) with a `.orbit/config.json` capping the stage at `answer`: `transfer request ... --stage transfer` through `main` exits 2 and `load(dir).state.transfers` is empty; an enrolled session's `transfer release <id> --stage transfer` is refused.
- The same file, stage `transfer`: `transfer request` with `tty: false` exits 2 with no ticket; with `tty: true` and `ORBIT_DISPATCH_RUN` set, the same; `transfer abort <id>` with no credential and `tty: false` exits 2 and the ticket is still `pausing`; with `tty: true` it aborts; the predecessor's credential with `tty: false` aborts its own ticket; the successor's credential is refused `not-yours`.

## Checks

The fix uses one stage validator for saved settings and the two one-command overrides. It reads the local settings from the caller's Morse directory. The CLI checks the transfer verb and caller before running the transfer handler, so only an operator can request a ticket or override the stage, and a credentialed abort still goes through predecessor verification.

AC1 to AC3 fail today: neither test file has the named cases, and docs/MORSE.md does not contain `never raises the stage above`.

## Out of scope

- Authentication: `notOperator` is attribution, as its comment says (ops/morse.mjs:82-87); a process of the same user can still forge a terminal.
- The host's own stage (`orbit morse run`, `start`), which already goes through `setupMorse`.
- A grant scope for launches (EN-MWN35XWZIH4K) and the provider the host launches with (EN-MWN35T0VC0OC).

## Related

EN-MWK1WLPM7XWZ and EN-MWK1WJSTM602 (DONE) built the transfer commands. This task waits on EN-MWN35JZA9IJY in `depends_on` for file-overlap sequencing only (both write ops/morse.mjs and docs/MORSE.md, and `orbit drain` does not check file overlap); it needs none of that task's behaviour. Member of EN-MWN36015LQNW.
