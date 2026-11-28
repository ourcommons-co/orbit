---
id: BF-MWOCD6SAEZ7Z
title: Task briefs offer orbit morse propose-mint only to sessions Morse enrolls
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In a project with Morse on, ops/task_brief.mjs puts the `orbit morse propose-mint` step in the Found work section only of the briefs whose launch Morse enrolls: Claude interactive, Claude headless and Codex headless. The briefs for Codex interactive, Mirror interactive and Mirror headless do not contain `propose-mint`. With Morse off, no brief contains it. The case 'only briefs for launches Morse enrolls offer propose-mint' in tests/morse-launch.test.mjs renders all six (provider, headless or not) with the fixture of 'headless briefs advertise Morse enrollment for Claude and Codex only' and asserts each; it fails on the code before the fix, where the three unenrolled briefs offer it."
    check:
      command: "grep -q 'only briefs for launches Morse enrolls offer propose-mint' tests/morse-launch.test.mjs && node --test tests/morse-launch.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    text: "docs/MORSE.md's 'Mint proposals' says which task briefs point to `orbit morse propose-mint` (those for a launch Morse enrolls: a Claude session, a headless Codex run) and that an interactive Codex session and a Mirror run are not enrolled, so their briefs leave it out; the sentence 'Task briefs in a project with Morse on (ops/task_brief.mjs, Claude and Codex alike)' is gone."
    check:
      command: "! grep -q 'Claude and Codex alike' docs/MORSE.md && grep -q 'Mirror run are not enrolled' docs/MORSE.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/task_brief.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: lib/morse/claude.mjs }
    - { kind: path, ref: lib/morse/launch.mjs }
    - { kind: path, ref: tests/morse-launch.test.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "ops/task_brief.mjs: the propose-mint step only in briefs for Claude (interactive, headless) and headless Codex", ac: [AC1] }
    - { kind: doc, ref: "docs/MORSE.md, Mint proposals", ac: [AC2] }
  effects:
    writes: ["ops/task_brief.mjs", "tests/morse-launch.test.mjs", "docs/MORSE.md"]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20561-5063-74b2-bf54-f5dc5b930f7d, usage: { input: 85986, cache_read: 362112, output: 3051 }, context_pct: 13.2 }
---

A worker that may not mint found work is told to propose it with `orbit morse propose-mint`, and in an interactive
Codex session or any Mirror run that command refuses it, because nothing enrolled that session. Found by
T-MWLSMRIA5VR4 (PR #1392, "Found work": "The separate Found work section offers `orbit morse propose-mint` based on
project activation alone. The command needs an enrolled session.").

## What is wrong

Confirmed in the code on origin/main (b0752c35):

- ops/task_brief.mjs:31 defines `MORSE_MINT_STEP`, and :139-141 appends it to the Found work section whenever
  `morseConfig(repo).enabled`, for every provider and launch.
- The Morse section beside it is already gated on enrolment: `headless && (claude || mode === 'codex')` (:137-138),
  since headless dispatch enrolls Claude and Codex runs (lib/morse/launch.mjs `morseLaunch`, called from
  ops/dispatch_headless.mjs:613) and Mirror uses its native monitor.
- An interactive Claude session is enrolled by the plugin's SessionStart hook (lib/morse/claude.mjs:53-66), which
  writes its credential to `CLAUDE_ENV_FILE`. Nothing enrolls an interactive Codex session or a Mirror run.
- `orbit morse propose-mint` (ops/morse.mjs:375-382) refuses without a credential: 'this session is not enrolled with
  Morse (a headless dispatch or the Claude plugin enrolls a session in a project with Morse on; the operator enrolls
  anything else with orbit morse enroll)'.

## Root-cause hypothesis

The step is gated on project activation, while the command it offers needs the session's enrolment, which depends on
provider and launch. Confirming evidence: on the code before the fix, the brief for `codex` without `headless`, and
for `mirror` with or without it, in a Morse-enabled fixture contains `propose-mint`. Refuting evidence would be one of
those briefs without it today.

## How

Follow templates/kinds/bugfix.md: write AC1's case first and run it on the parent commit.

1. In ops/task_brief.mjs, append `MORSE_MINT_STEP` only where Morse is on and the launch enrolls: `claude` (headless
   or not) or headless `codex`. Keep the Morse section's own condition as it is.
2. docs/MORSE.md, 'Mint proposals' (its last paragraph): say which briefs carry the step and why the others do not.
3. Search for siblings: another brief line that offers an `orbit morse` session command (ask, await, inbox, send)
   on project activation alone goes under Found work.

Agent decision (2026-11-20, yolo): leave the step out of briefs whose launch Morse does not enroll, rather than reword it for every brief. Why: the brief already knows the provider and whether the launch is headless, which decide enrolment, and the Morse section is gated the same way. Alternatives: keep it everywhere with "if this session is enrolled" (rejected: an agent cannot tell without running a command that refuses, and the brief would still offer a step that cannot work); enroll interactive Codex and Mirror sessions (rejected: a new enrolment path, which for Mirror is the deferred EN-MWK1WR8E289O).

## Tests that prove it

- tests/morse-launch.test.mjs: 'only briefs for launches Morse enrolls offer propose-mint', beside 'headless briefs
  advertise Morse enrollment for Claude and Codex only' (line 16), rendering ops/task_brief.mjs as that case does,
  with and without the `headless` argument, and once with Morse off. Run it on the parent commit first and record the
  failure here.

## Checks

Parent reproduction (2026-11-23, parent b9b7f36d711e0b422a275d7df06e55c9aa18f216):
`node --test --test-name-pattern 'only briefs for launches Morse enrolls offer propose-mint' tests/morse-launch.test.mjs`
exited 1 before any production change. The interactive Codex, interactive Mirror and headless Mirror subtests
failed with `true !== false`; the other nine combinations passed. This confirms the hypothesis above:
ops/task_brief.mjs:142 gates the step only on project activation, while lib/morse/claude.mjs's SessionStart
hook enrolls Claude and headless dispatch enrolls Claude and Codex. Gate the step on those launch paths as well
as activation, leaving the existing Morse section condition intact.

## Out of scope

- A headless run whose enrolment fails at runtime (BF-MWOCD7X8IPKC).
- Enrolling interactive Codex or Mirror sessions.
