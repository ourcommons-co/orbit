---
id: BF-MV8R40LVBSF8
title: Align the Einstein brief with strict proposal validation and test its rendered examples
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: agent, via: einstein, note: "~/orbit-dev-ideas/einstein/2026-10-15-verification-gaps-bfe7b606/PROPOSALS.md", run: "2026-10-15-verification-gaps-bfe7b606" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: >-
      For both Claude and Codex, renderEinsteinBrief explicitly instructs that an unknown solution uses
      solutions: [] and the quoted verdict "solution unknown: investigate", and supplies an executable
      example of that form. A named regression in tests/einstein-brief.test.mjs extracts the rendered
      unknown-solution example, constructs its note using the rendered provenance and fixed sections,
      and passes it through parseProposals, asserting one retained problem, zero solutions and the
      investigation verdict. The test must fail against the pre-fix brief because that required example
      or instruction is absent; never silently substitute a test-owned example. Record the pre-fix
      command and observed failure, then the passing result after the fix.
    check:
      command: node --test tests/einstein-brief.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: >-
      Contract cases in tests/einstein-brief.test.mjs build notes from the rendered normal-proposal
      example and the rendered No recommendations form for both providers, and parse them with
      parseProposals. Assert the normal record's required fields and solution labels survive, while
      No recommendations produces zero problems. The brief explicitly puts no prose beside the
      Problems section's sole YAML list and requires quoting or block scalars for colon-space values.
      Cover the documented quoted or block-scalar representation of a colon-space value. Do not
      claim the enumerated examples cover every possible agent output.
    check:
      command: node --test tests/einstein-brief.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: >-
      Keep parseProposals acceptance rules unchanged. Named negative cases reject empty solutions
      with an unqualified proposed verdict (even if the investigation phrase is in another field),
      unquoted colon-space values, prose beside the Problems YAML block, missing required fields,
      multiple lists and contradictory No recommendations text. Existing punctuation variants for
      Executable by AI remain accepted. Brief assertions and rendered examples agree with the
      existing format description in docs/EINSTEIN.md; update that description only if needed.
    check:
      command: node --test tests/einstein-brief.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Einstein proposal P1: the investigator brief and host parser disagree about how to express a confirmed
problem whose solution is unknown. At c100dd2, ops/einstein_brief.mjs:24 permits empty solutions with
the phrase "solution unknown: investigate" but does not say that phrase belongs in verdict.
ops/einstein_pool.mjs:39 requires it there for an unqualified empty-solutions record.
docs/EINSTEIN.md:133-134 already gives the quoted verdict. tests/einstein-brief.test.mjs:44-94 checks
brief phrases separately from manually authored parser fixtures, so it does not prove the rendered
instructions supply the accepted form.

Read-only qualification probe: the rendered normal template parses; replacing its solutions with []
and keeping its proposed verdict fails with "P1 has no solutions or investigation verdict"; using
the quoted investigation verdict passes. No recommendations also passes. Surrounding prose and
unquoted colon-space values fail. Those last two are clarity concerns: YAML itself forbids the latter,
and the brief already asks for exactly one list. Do not describe all three as equally strong defects.
The note records one historical punctuation-related failed run with zero proposals and about USD 2.86
spent; that punctuation bug is already fixed. It motivates prevention, not a new punctuation fix.

Root-cause hypothesis: independently maintained brief instructions and parser fixtures omit a shared
executable unknown-solution example, allowing the missing verdict instruction to escape CI. Confirm
with a regression that fails against the pre-fix rendered brief and passes when the corrected example
and instruction are supplied. Refute if the parent already supplies and tests the accepted form.

Operator decision (2026-10-15): Graduate P1 as the 2-point strict-contract fix: clarify the brief and test rendered normal, unknown-solution and no-recommendations forms for both providers, while preserving strict validation.

Scope: ops/einstein_brief.mjs, tests/einstein-brief.test.mjs, and docs/EINSTEIN.md only if alignment
requires it. No new dependency, schema change, validator relaxation or self-check CLI. Pool failure
isolation is P2 and is independent; no dependency on P2 or the open Socrates authentication task
NF-MV64MQQ8N2H1. Related completed work: NF-MV3GIZXE2PNQ (brief/parser), NF-MV3GJ01WXBJB
(qualification), NF-MV3GJ06DWUC9 (backpressure); none supplies the missing contract test.

Follow templates/kinds/bugfix.md: reproduce before changing the brief, record red/green evidence,
confirm the cause, search nearby callers for siblings without expanding this task, then run the full
suite. Use extracted rendered examples with the real parser, rather than duplicating the correct
verdict only inside test fixtures. Extract examples by their documented purpose, not brittle ordinal
positions. The tests must preserve the single-list rule for the final PROPOSALS.md.

References: YAML plain-scalar restriction, https://yaml.org/spec/1.2.2/#733-plain-style;
producer/consumer contract-testing precedent, https://docs.pact.io/getting_started/how_pact_works.
The application of that testing principle here is a design inference, not a recommendation to add Pact.

## Cause (confirmed 2026-10-15)

The hypothesis held. At c100dd2 the brief's Solutions section said only "retain the problem with 'solution unknown:
investigate', solutions: []", without saying the phrase belongs in `verdict`; its PROPOSALS.md section showed one
normal record whose verdict is `proposed, …`. An agent following that wrote `solutions: []` beside a proposed verdict,
which parseProposals rejects (ops/einstein_pool.mjs:39). No test fed the rendered brief to the parser, so CI did not
catch it: the brief tests checked phrases, and the parser tests used hand-written notes.

Fix (ops/einstein_brief.mjs): the Solutions section names `solutions: []` and exactly
`verdict: "solution unknown: investigate"`, with the next observation in `test_result`. The PROPOSALS.md section
renders two labelled examples built from one shared record: "A proposal record" and "An unknown-solution record, an
item in that same list and never a second block" (id P2, the quoted verdict). It also says nothing else goes under
Problems (no prose before, between or after the list) and that a value containing ": " is quoted or written as a block
scalar. The proposal example's `test_result` is now a two-line block scalar, so both forms are rendered.
docs/EINSTEIN.md: Problems allows no prose beside the list, and block scalars are listed with quotes. parseProposals is
unchanged.

## Evidence

Tests (tests/einstein-brief.test.mjs, prefixed BF-MV8R40LVBSF8, for both providers): the notes are built only from
what the brief renders. The examples are found by their purpose label, and the front matter, fixed sections and No
recommendations line are taken from the brief. If an example is missing, the test fails with "the rendered brief
supplies …"; no test-owned example stands in for it. Negative cases, each confirmed to fail for its own reason:
- empty solutions, a proposed verdict and the phrase in `statement`: "P2 has no solutions or investigation verdict"
- an unquoted colon-space verdict: YAML "Nested mappings are not allowed"
- prose before or after the list, two lists, or a list plus No recommendations: "Problems must contain a YAML list or
  No recommendations"
- a missing `hypothesis`: "incomplete problem record"

The existing Executable-by-AI punctuation test still passes.

- Red, before the fix (the final test file run against the brief and doc at HEAD c100dd2):
  `node --test tests/einstein-brief.test.mjs`: pass 7, fail 7. The unknown-solution regression failed at
  "the brief names the quoted investigation verdict"; the other cases failed at "the rendered brief supplies an
  example a proposal record" or the missing no-prose wording.
- Green, after the fix: the same command gives pass 14, fail 0.

Siblings: renderEinsteinBrief has a single caller (ops/einstein.mjs:118). parseProposals is used by einstein_qualify,
einstein_view, einstein_pool and einstein.mjs, all of which consume the same format and need no change.
docs/research/einstein-method.md:115 says "write solution unknown: investigate" without naming the field. That
document is about method and has no format, and the brief it sends readers to now gives the exact field, so no found
work was minted.

## Agent decisions

- Agent decision (2026-10-15, yolo): show the block-scalar form by making the proposal example's `test_result` a two-line block scalar, rather than adding a third example. Why: the rendered example then shows the form the brief asks for, and the brief keeps one list. Alternatives: a separate block-scalar snippet (rejected: a third fenced block beside the single-list rule invites copying it as a second list); quotes only (rejected: AC2 asks for quoting or block scalars).
- Agent decision (2026-10-15, yolo): land the sibling minted task BF-MV8R7PVW9E7U, unchanged, in this pull request. Why: both were minted together on this mint branch and are untracked here; leaving it behind would lose it. Alternatives: leave it untracked (rejected: it would never reach the backlog); a separate pull request (rejected: an extra CI run for a file that does not change).
