---
id: BF-MWOCD1YRRRG0
title: orbit update names a Morse host whose process it could not check, and orbit status says its state is unknown
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - BF-MWOBYKDCKG41
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`morseUpdateSteps` (lib/status.mjs) gives a host whose journal says running and whose process check failed (`processAlive: null`) one `warn morse` step, in check mode and after a move alike: it names the project, the generation and the pid, says the host's process could not be checked, and says to restart it after the update if it is running (`orbit morse stop`, then `orbit morse start`). A host with `processAlive: false` still gives no step and one with `true` gives today's steps unchanged. The case 'orbit update names a Morse host whose process could not be checked' in tests/update.test.mjs holds it over `morseStatus` built from a journal state with a running host, with no process inspected; it fails on the code before the fix, where the step list is empty."
    check:
      command: "grep -q 'orbit update names a Morse host whose process could not be checked' tests/update.test.mjs && node --test tests/update.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "`orbit status` and `orbit morse status` say a running host whose process could not be checked is unknown, not stopped or ended. With a `ps` stand-in first on the fixture's PATH that fails for `ps -o lstart=` (and runs the real `ps` otherwise), `orbit status --json` reports `host.processAlive: null`, and its `morse:` line says the host's state is unknown because its process could not be checked (generation and pid), with no 'ended without recording its stop' and no 'start it with'; `orbit morse status` says `Morse: unknown (generation <g>, pid <p>)` and that its process could not be inspected, not 'not responding'. The case 'status says a Morse host it could not check is unknown' in tests/orbit-status.test.mjs holds both; it fails on the code before the fix."
    check:
      command: "grep -q 'status says a Morse host it could not check is unknown' tests/orbit-status.test.mjs && node --test tests/orbit-status.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    text: "changelog.d/bf-mwocd1yrrrg0.md says what the next `orbit update` changes: a Morse host whose process cannot be checked is named in the update's Morse steps, and `orbit status` says its state is unknown."
    check:
      command: "test -f changelog.d/bf-mwocd1yrrrg0.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/status.mjs }
    - { kind: path, ref: lib/morse/process.mjs }
    - { kind: path, ref: lib/morse/host.mjs }
    - { kind: path, ref: ops/status.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: tests/update.test.mjs }
    - { kind: path, ref: tests/orbit-status.test.mjs }
  outputs:
    - { kind: interface, ref: "morseUpdateSteps: a warn morse step for a running host whose process check failed", ac: [AC1] }
    - { kind: interface, ref: "orbit status's morse line and orbit morse status's host line for a host whose process check failed: unknown", ac: [AC2] }
    - { kind: doc, ref: changelog.d/bf-mwocd1yrrrg0.md, ac: [AC3] }
  effects:
    writes: ["lib/status.mjs", "ops/morse.mjs", "tests/update.test.mjs", "tests/orbit-status.test.mjs", "changelog.d/bf-mwocd1yrrrg0.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20577-4494-7712-8502-1b674963c7e8, usage: { input: 66529, cache_read: 2286720, output: 7968 }, context_pct: 16.7 }
---

When `ps` fails while Orbit checks a running Morse host's process, `orbit update` says nothing about that host, so an
operator who updates under a live host is not told to restart it, and `orbit status` says the host ended. The reading
is "could not be checked", and every surface should say that. Found in a code review of PR #1393 (T-MWLSIY4OZLO2).

## What is wrong

Confirmed in the code on origin/main (b0752c35):

- `hostProcessAlive` (lib/morse/process.mjs:21-27) returns `false` for a journal host that is not running, and for a
  running one `true` or `false` from `processBirth`, which throws when `ps` errors or exits other than 0 or 1
  (:13-18). The throw is caught and returns `null`: "an inspection failure leaves ownership unknown" (:20).
- `readMorse` (ops/status.mjs:77-78) passes that value on as `processAlive` and gives `hostLive` an `isAlive` that
  returns it, so a `null` reading makes `live` false (lib/morse/host.mjs:47).
- `morseUpdateSteps` (lib/status.mjs:191-201): `if (!h.processAlive) return [];` (:196). `null` is falsy, so a host
  whose process could not be checked gets no step in check mode or after a move: the update ends without naming it.
- `morseLine` (lib/status.mjs:155-158): `live` is false and the journal says running, so `orbit status` prints
  'host not running (it ended without recording its stop); start it with `orbit morse start`', which is not known and
  invites a second start beside a host that may be alive.
- `orbit morse status` (ops/morse.mjs:125, :136-141) does keep the three readings apart ('its process could not be
  inspected'), but heads the line 'Morse: not responding', which is also not known.

## Root-cause hypothesis

The status model carries a three-valued reading (`true`, `false`, `null`) and its two consumers in lib/status.mjs
test it as a boolean. Confirming evidence: on the code before the fix, `morseUpdateSteps` over a running host with
`processAlive: null` returns `[]`, and `morseLine` over it returns the 'ended without recording its stop' text.
Refuting evidence would be a step or an 'unknown' line on that input today.

## How

Follow templates/kinds/bugfix.md: write AC1's case first and run it on the parent commit.

1. In `morseUpdateSteps`, a host with `processAlive === null` (the journal says running) gets one `warn morse` step in
   check mode and after a move: the update cannot tell whether it runs the old code, so it says the process could not
   be checked and to restart the host after the update if it is running. Without a move and outside check mode, no
   step, as today for a live host started after the update began.
2. In `morseLine`, a host that is not live, whose journal says running and whose `processAlive` is `null`, reads as
   unknown, naming the generation and pid; the other two readings are unchanged.
3. In ops/morse.mjs `printStatus`, the same case heads its line `Morse: unknown (...)` instead of 'not responding';
   the `false` and `true` cases are unchanged.
4. Search for siblings: another consumer of `processAlive` or `hostLive` that reads `null` as stopped goes under
   Found work. The MORSE row (ops/morse_row.mjs) reads liveness through `alive`, not `hostProcessAlive`: out of scope.

Agent decision (2026-11-20, yolo): an unchecked host gets a warning in the update, not silence and not a failed update. Why: the update's Morse steps are advice the operator acts on, and a host that may be running the old code is exactly what they exist to name. Alternatives: keep skipping it (rejected: the operator is not told a host may need a restart); fail the update step (rejected: a `ps` failure says nothing about the update itself, and the steps are warnings everywhere else).

## Tests that prove it

- tests/update.test.mjs: 'orbit update names a Morse host whose process could not be checked', a pure case over
  `morseUpdateSteps` and `morseStatus` with `processAlive` `null`, `false` and `true`, in check mode and after a move.
  Run it on the parent commit first and record the failure here.
- tests/orbit-status.test.mjs: 'status says a Morse host it could not check is unknown', beside 'status says what
  state Morse is in' (line 417), with its fixture's `bin` folder: a `ps` stand-in that fails for `lstart=` and execs
  the real `ps` otherwise, a journal with a running host (`startHost`), then `orbit status --json`, `orbit status`
  and `orbit morse status`.
- The existing cases 'update reports a stale Morse host and lapsed qualifications' (tests/update.test.mjs:88) and
  'status says what state Morse is in' keep passing unchanged.

## Checks

AC1 and AC2 fail today: neither named case exists. AC3 fails today: no fragment exists.

## Out of scope

- What makes `ps` fail, and retrying it.
- The MORSE row and HOME's Morse model, which read liveness another way.
- Restarting the host: that stays the operator's (T-MWLSIY4OZLO2's first decision).

## Related

Sequenced in EN-MWRSKKN0XYKY (2026-11-22): depends on BF-MWOBYKDCKG41 for ordering only (both write ops/morse.mjs, which BF-MWOLXJ02K6PY also writes before it; this task reads lib/morse/host.mjs, which BF-MWOBYKDCKG41 writes). It needs none of that task's behaviour. The ops/morse.mjs lines cited above are origin/main's at b0752c35 and will have moved once those two land: find `printStatus` by name.

## Reproduction and cause

On the parent code, `node --test --test-name-pattern='orbit update names a Morse host whose process could not be checked|status says a Morse host it could not check is unknown' tests/update.test.mjs tests/orbit-status.test.mjs` failed both cases: update returned zero steps instead of one, and status printed 'ended without recording its stop'.
Hypothesis: lib/status.mjs's boolean processAlive check and running-journal fallback collapse null (inspection failure) into stopped; ops/morse.mjs also labels that case not responding. The observed failures confirm this; an existing warning and unknown line would refute it. Explicit null branches retain the uncertainty without changing true/false readings.

## Found work

Searched all processAlive, hostProcessAlive and hostLive consumers in lib, ops and plugin. No additional consumer collapses the null reading into stopped: applyHostExit requires false, provider status retains null, and other hostLive callers use the separate alive probe. The MORSE row and HOME remain out of scope.

## Agent decisions

Agent decision (2026-11-23, yolo): retain the three-valued process model and add explicit unknown branches at its reporting consumers. Why: inspection failure is neither stopped nor proof of old running code. Alternatives: fail update (rejected: inspection says nothing about update success); restart automatically (rejected: restarting is the operator's action).

Current-base adaptation: the compact Morse status view added since the report bypasses printStatus (now --details only). Its unknown process label is also made explicit with generation/pid; both default and --details are covered. Known true/false compact views are unchanged.
