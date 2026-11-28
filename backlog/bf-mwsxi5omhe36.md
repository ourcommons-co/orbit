---
id: BF-MWSXI5OMHE36
title: The run inbox brief says which kinds open a question that waits and which are a note
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The headless brief's Run inbox section (inboxBrief, lib/inbox.mjs, through ops/task_brief.mjs) tells a worker which kind to send. For Claude and for Codex, with Morse enabled in the project, it says that `help` and `clarify` open a question that waits for an answer and may reach the operator, that the answer comes back as a notice in the run's inbox, and that something nobody has to answer (progress, a handover note, work left for an operator's route) is `status`; it no longer says that nobody answers. With Morse off it still says nobody answers during the run, and still names `status` for a note. The section keeps that a notice is never an approval and that a refused send is not fatal, and Mirror still gets none. The case 'the brief says help and clarify open a question where Morse is on, and a note is status' in tests/inbox.test.mjs runs ops/task_brief.mjs for both settings, beside 'the brief tells each harness how its notices come: a hook, prose, or not at all' (which still passes), and fails on the code before the fix, where the section is the same for both settings and says nobody answers during the run."
    check:
      command: "grep -q 'the brief says help and clarify open a question where Morse is on, and a note is status' tests/inbox.test.mjs && node --test tests/inbox.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    text: "docs/DRAIN.md, 'The run inbox', 'From a worker', says that a note nobody has to answer is `status`. changelog.d/bf-mwsxi5omhe36.md has one bullet saying what the next `orbit update` changes in a headless worker's brief; there is nothing to opt out of."
    check:
      command: "grep -q 'a note nobody has to answer' docs/DRAIN.md && test -f changelog.d/bf-mwsxi5omhe36.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/inbox.mjs }
    - { kind: path, ref: ops/task_brief.mjs }
    - { kind: path, ref: lib/morse/host.mjs }
    - { kind: path, ref: tests/inbox.test.mjs }
    - { kind: doc, ref: docs/DRAIN.md }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "the headless brief's Run inbox section: which kinds wait for an answer, with and without Morse", ac: [AC1] }
    - { kind: doc, ref: "docs/DRAIN.md, The run inbox; changelog.d/bf-mwsxi5omhe36.md", ac: [AC2] }
  effects:
    writes: ["lib/inbox.mjs", "ops/task_brief.mjs", "tests/inbox.test.mjs", "docs/DRAIN.md", "changelog.d/bf-mwsxi5omhe36.md", "backlog/bf-mwsxi5omhe36.md"]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20ae4-cf88-7932-9ffb-cf068162475a, usage: { input: 59671, cache_read: 865152, output: 5196 }, context_pct: 15.4 }
---

A headless worker is told to use `orbit inbox send help` to tell Orbit something, and that nobody answers. Where Morse is
on, that message becomes a question in the operator's FOR YOU, marked "This needs your decision". The operator was asked
to decide something nobody was waiting on. Found while minting BF-MWSXI5C9MVYX.

## What is wrong

The reported item (2026-11-23): a drain worker sent a status note ("implementation is ready for CI/landing; ... Renewal
... must remain independent.") with `orbit inbox send help`. Nothing in it asks anything.

Verified on origin/main 2550e1cb, by reading:

- `inboxBrief` (lib/inbox.mjs) says: "To tell Orbit something, `orbit inbox send help "<one line>"` (also `clarify`,
  `status`, and `report` ...). It goes to the drain's log and report, not to another agent, and nobody answers during the
  run". It does not say what each kind is for, names `help` first, and takes no account of Morse.
- `bridgeInboxes` (lib/morse/host.mjs) opens a question for each `clarify` and `help`, and makes a message of each `status`
  and `report`. This is documented and intended (docs/MORSE.md, "Broker and state"; docs/DRAIN.md, "From a worker").
- `classify` (lib/morse/triage.mjs) reads 'landing', 'tag' and 'orbit update' in that text as a permission question, which
  only the operator decides, so `questionLabel` says "This needs your decision". Its words are right for a real question.

So docs/DRAIN.md says nobody answers "unless the project enables Morse", and the brief leaves that exception out.

## Root-cause hypothesis

The worker followed the brief, which describes the inbox without the Morse bridge. Confirming evidence: the named case on
the parent commit, where the section is the same with Morse on and off.

## How

Follow templates/kinds/bugfix.md. ops/task_brief.mjs already reads `morseConfig(repo).enabled` for the Morse section, two
lines below the inbox one; pass it to inboxBrief, and keep the section short: every headless worker reads it. The bridge,
the triage and the label do not change.

## Tests that prove it

The named case, with a fixture repository whose config turns Morse on and one that does not.

Agent decision (2026-11-23, yolo): fix the brief's wording, in a task of its own. Why: bridging every `help` is documented and a real `help` must still reach the operator. Alternatives: guess in the bridge whether a `help` asks something (rejected: a worker that needs the operator could be silently filed as a note); change the FOR YOU label for a bridged `help` (rejected: the row would still wait for an answer nobody needs).

## Reproduction and cause

Before the fix, at parent c09748e91a6792259457b8ad90d4d149871f99bd,
`node --test --test-name-pattern='the brief says help and clarify' tests/inbox.test.mjs`
failed: the Morse-enabled Claude fixture still said nobody answers during the run and omitted the question semantics.
Hypothesis: lib/inbox.mjs:209 renders one unconditional send instruction because ops/task_brief.mjs:136
passes only the harness, although line 138 already reads Morse enablement. The fixture confirms this if
passing enablement changes just the inbox send guidance; identical sections after that would refute it.
lib/morse/host.mjs:135 confirms help and clarify already open questions; that bridge needs no change.

The regression now passes for Claude and Codex with Morse on and off, and verifies malformed config
falls back to the no-answer guidance. Mirror receives no Run inbox section in each case. The cause is confirmed:
passing the project's existing Morse enablement to inboxBrief makes its send guidance match the documented bridge.
The fix names status for progress, handover and operator-route notes, without changing routing or approval rules.
Sibling search: `rg -n 'inboxBrief\(|To tell Orbit something|nobody answers during the run|inbox send help' lib ops chain/briefs docs/DRAIN.md tests/inbox.test.mjs`
found only this renderer/caller and its regression; no additional misleading send guidance was found.

Agent decision (2026-11-24, yolo): keep the optional Morse flag default false and test malformed-config fallback. Why: callers retain safe no-answer guidance without new configuration handling. Alternatives: make the flag mandatory (rejected: unnecessary interface break); change the bridge to infer questions from message text (rejected: real requests could be silently filed as notes).

Lesson: none. The violated brief invariant is captured by the regression test.
