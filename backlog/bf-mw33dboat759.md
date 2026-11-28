---
id: BF-MW33DBOAT759
title: "Router: a malformed decision file stops a launch that should run fixed"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - BF-MWOCD7X8IPKC
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a malformed `--router-decision` file, headless dispatch in `fixed` launches with the argv and environment of an unrouted launch, where it exited 1 before the fix; and in `shadow`, the BATCH resolver and headless dispatch run the fixed configuration and print `router: decision-unreadable` on stderr, where the BATCH resolver exited 2 before the fix."
    check: { command: "node --test tests/router-launch-sites.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: regression-test
    text: "In `automatic`, a malformed decision still stops a BATCH unit and a headless launch and still runs an interactive launch fixed, each naming `decision-unreadable`; chain/launch-agent.sh words a resolver failure (exit 2) apart from a refusal (exit 3)."
    check: { command: "node --test tests/router-launch-sites.test.mjs tests/router-gates.test.mjs", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: chain/launch-agent.sh }
    - { kind: doc, ref: docs/plans/router-ops-pane.md }
    - { kind: fixture, ref: tests/helpers/router-site.mjs }
    - { kind: fixture, ref: tests/helpers/provider-launch.mjs }
  outputs:
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: lib/router/launch-site.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: chain/launch-agent.sh, ac: [AC2] }
  effects:
    writes: [lib/router/launch-site.mjs, ops/dispatch_headless.mjs, chain/launch-agent.sh, tests/router-launch-sites.test.mjs, tests/router-gates.test.mjs, tests/router-launch-log.test.mjs, tests/helpers/router-site.mjs, tests/helpers/provider-launch.mjs, docs/ROUTER.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a1fdec-e2fd-7533-8ace-ecdf2ad5c22e, usage: { input: 112711, cache_read: 2657408, output: 11832 }, context_pct: 50.5 }
---

docs/ROUTER.md ("Launch sites") promises that "a malformed decision file cannot change a fixed launch", and that shadow runs
the fixed configuration unchanged. T-MW1M6DF4ALAQ's walk (docs/plans/router-ops-pane.md, "Leftovers") found two launches that
break it:

- **Headless, any mode.** The `launch` command in ops/dispatch_headless.mjs parses `--router-decision` before it reads the
  mode. Reproduced 2026-11-05, in a folder with no router config: `echo hi | node ops/dispatch_headless.mjs launch --task T-X
  --provider claude --dir <dir> --router-decision bad.json` exits 1 with the JSON error, and nothing launches.
- **BATCH, in `shadow`.** `readJson` in lib/router/launch-site.mjs throws on a malformed file in any mode but `fixed`, so the
  resolver exits 2, and chain/launch-agent.sh treats every failure as "the router refused unit", stopping the unit.

Root-cause hypothesis: each site parses the file before it knows whether the mode uses it. The plan's agent decision settles
the rule: `fixed` never reads the file; `shadow` runs fixed and records `decision-unreadable`; `automatic` keeps today's
difference (BATCH and headless stop the unit, an interactive launch runs fixed). A missing named file stays as it is.

The reason code `decision-unreadable` is **proposed** in the plan; this task fixes it in code. Consult
docs/plans/router-ops-pane.md before starting. T-MW1QPL50NFJN logs the code once it exists; neither task waits on the other.

Tests that prove it: the launch-site CLI and ops/dispatch_headless.mjs as child processes over a fixture project with a stub
harness (tests/helpers/router-site.mjs, tests/helpers/provider-launch.mjs), one named test per mode and site above.

## Practical-routing amendment (2026-11-09)

A malformed shadow decision reports its diagnostic and preserves the fixed launch. Automatic mode must not silently convert an invalid applied decision into a fabricated success.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.

## Reconciliation, 2026-11-17

Read against main before building: AC1 and most of AC2 look shipped. `decision-unreadable` is in lib/router/launch-site.mjs:150-154 and ops/dispatch_headless.mjs:261-267 (a fixed launch never reads the file), tested in tests/router-launch-log.test.mjs:69 and :166. Still open: chain/launch-agent.sh:213 words every failure as "the router refused unit".

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on BF-MWOCD7X8IPKC for ordering only (both write ops/dispatch_headless.mjs; tests/router-launch-log.test.mjs, which BF-MWOCD9EFRQXO writes, is ordered through it). It needs none of that task's behaviour.

## Reproduction and root cause (2026-11-21)

On parent `1203a066`, with only regression tests and their fixture support added,
`node --test --test-name-pattern='BATCH automatic: a (malformed|refused) decision' tests/router-launch-sites.test.mjs`
exited 1: the malformed `{` case failed, while the genuine refusal control passed. stderr contained the JSON
parse error and `launch-agent: the router refused unit 1; not launching`, but no `router: decision-unreadable`.
Neither case started a harness or recorded an agent-launched event.

Root-cause hypothesis: the mode handling already shipped, but automatic mode rethrows before its reason-code
diagnostic at lib/router/launch-site.mjs:159 and ops/dispatch_headless.mjs:294; chain/launch-agent.sh:214
then discards the resolver's status and labels every error a refusal. Printing the diagnostic before rethrowing
and distinguishing exit 3 from other failures should preserve the existing launch decisions and correct their
messages. Child-process tests must confirm fixed/shadow still launch unchanged, automatic unattended launches
still stop, and interactive automatic still runs fixed. A changed launch outcome would refute this approach.

The complete parent regression command,
`node --test --test-name-pattern='malformed decision|BATCH automatic: a refused decision' tests/router-launch-sites.test.mjs`,
exited 1 with 9 passing and 4 failing tests. The automatic resolver, BATCH, headless and interactive cases all
missed the reason code on stderr. Fixed, shadow and the genuine refusal control already passed.

The fix wraps the parse error with `router: decision-unreadable` and its original cause before propagating it,
so the existing CLI error handler prints one diagnostic. BATCH retains the resolver status and reserves its
refusal wording for exit 3; other errors name the failed resolver and status. Mode selection, fixed/shadow
configuration and launch outcomes are unchanged. The interactive wrapper already distinguishes exit 3 from
other failures; the sibling search found no further runtime defect outside this scope.

## Agent decisions

Agent decision (2026-11-21, yolo): retain the shipped mode handling and repair the remaining diagnostics with an error wrapper and shell status branch. Why: the parent regressions prove fixed/shadow behavior already works and automatic launch outcomes are correct. Alternatives: rewrite both decision readers (rejected: adds behavior changes without a reproduced need); change only the BATCH wrapper (rejected: automatic stderr would still omit the required reason code at every site).
