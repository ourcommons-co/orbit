---
id: EN-MWSO8R43JSO6
title: orbit drain says when a launch ran unrouted under automatic routing, and REPORT.md lists them
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A drain whose dispatch started a run on the fixed configuration although routing was automatic says so when it launches: one stderr line and one log.jsonl row naming the task, the run and the recorded reason, and, for `build-unqualified`, the command the operator runs (`orbit router requalify --settings <file>`) and that it is theirs to run from their terminal. At the end report.json lists every such launch and REPORT.md has an `## Unrouted launches (n)` section with the same facts. The case 'a launch that ran unrouted under automatic routing is said and reported' in tests/drain.test.mjs drives the loop with the fixture dispatch (tests/fixtures/drain/orbit-stub.mjs) leaving what the real one leaves for `build-unqualified` and for `no-decision`, and fails without the change."
    check:
      command: "grep -q 'a launch that ran unrouted under automatic routing is said and reported' tests/drain.test.mjs && node --test tests/drain.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Nothing is said or reported for a launch that was routed, for a project in fixed or shadow mode, or when the launch log is missing; a launch record that cannot be read is one line naming the fault; and neither ever refuses, holds or ends the loop. The case 'routed, fixed and unreadable launches are not called unrouted' in tests/drain.test.mjs holds all four."
    check:
      command: "grep -q 'routed, fixed and unreadable launches are not called unrouted' tests/drain.test.mjs && node --test tests/drain.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md's 'The report' section describes the unrouted launches and says the drain goes on with them; changelog.d/en-mwso8r43jso6.md has one bullet: after the next `orbit update` a drain says when a launch ran unrouted, and there is nothing to opt out of."
    check:
      command: "awk '/^## The report/{f=1;next} /^## /{f=0} f' docs/DRAIN.md | grep -qi 'unrouted' && test -f changelog.d/en-mwso8r43jso6.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/drain.mjs" }
    - { kind: path, ref: "ops/dispatch_headless.mjs" }
    - { kind: path, ref: "lib/router/launch-site.mjs" }
    - { kind: path, ref: "lib/router/launch-log.mjs" }
    - { kind: path, ref: "tests/drain.test.mjs" }
    - { kind: fixture, ref: "tests/fixtures/drain/orbit-stub.mjs" }
    - { kind: doc, ref: "docs/DRAIN.md" }
  outputs:
    - { kind: interface, ref: "orbit drain's launch: the line and log row for a run that kept the fixed configuration under automatic routing", ac: [AC1, AC2] }
    - { kind: interface, ref: "report.json and REPORT.md: the unrouted launches", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/DRAIN.md, The report; the changelog fragment", ac: [AC3] }
  effects:
    writes: ["ops/drain.mjs", "tests/drain.test.mjs", "tests/fixtures/drain/orbit-stub.mjs", "docs/DRAIN.md", "changelog.d/en-mwso8r43jso6.md", "backlog/en-mwso8r43jso6.md"]
    changes: [run-log, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a206f9-fb54-7161-bd77-22835cda51f1, usage: { input: 75392, cache_read: 925056, output: 6828 }, context_pct: 18.3 }
---

When a client updates itself during a drain, routing turns itself off for that client and the drain does not say so.
The launches go on, on the fixed configuration, and the operator learns of it only by reading the launch log.

## Evidence

On 2026-11-22, during the EN-MWQ2ZKMTWCUI drain, codex-cli 0.170.0 became 0.171.0. Five launches after it
(T-MWITGRNSMIV7, EN-MW2S3LG99DUC, T-MW1EB25ZHDKA, EN-MW33DCECIYFS and BF-MWRHO0TUW1MT) are in
`.orbit/router/launches.jsonl` as `outcome: kept-default`, `reasons: ["build-unqualified"]`, over about four hours. The
drain's stderr, its log.jsonl, its REPORT.md and Ops said nothing. The operator then ran `orbit router requalify`.

## What is there today

Verified on origin/main 520756af.

- `siteRoute` (lib/router/launch-site.mjs:72) keeps the fixed configuration for a changed Claude or Codex build, and its
  reason already holds the text an operator needs: the qualified build, the observed one, and
  `Run orbit router requalify --settings <file>`. dispatch_headless.mjs prints each reason to the dispatch's stderr as
  `router: <code>: <detail>`.
- ops/drain.mjs `launch` captures that stderr and reads it only when the dispatch *failed*. A launch that started drops
  it, and says `launched <id> (attempt n): <folder>`.
- The launch log row has the codes but not the text: lib/router/launch-log.mjs keeps `details` for `no-decision` and
  `mode-raise-refused` only. A row names its `run`, so the drain can match it to the run it just started.

## How

The smallest useful surfacing is the drain's own: a line at the launch, a log row, and a report section. Take the facts
from the launch log row of the run just started (its outcome and codes, which every launch of an adopting project
writes) and the text from the dispatch's stderr when it is there. `kept-default` is the outcome that means it;
`automatic-by-exception` is printed the same way on stderr and is a *routed* launch, so do not key on the line alone.
Say it once per launch. Nothing here stops, holds or retries: running on the fixed configuration is what #1378 intends.

## Out of scope

- A row or badge in Ops and FOR YOU. T-MWSLKL8D2YLQ shows a drain that *needs you* under FOR YOU; an unrouted launch does
  not need the operator to go on, so this adds no state to it and neither depends on the other.
- Requalifying by itself: `orbit router requalify` refuses in an agent session and stays the operator's.
- Saying the same for BATCH or a single headless dispatch: the latter already prints it to its caller.

## Edge cases

- A dispatch refused for routing (`route refused`) started nothing, and is reported as refused as today.
- A resumed drain: the report lists launches of earlier sittings too, from log.jsonl.
- A run found after a kill (a `launching` row that settled later): it has a launch log row, and is judged the same way.

Related: T-MW8JQAKLWJ1P ("Requalified after a Codex update"), EN-MWEN51ZEEU2R (keeps the report current as attempts
settle; also edits ops/drain.mjs, another part of it).

## Agent decisions

Agent decision (2026-11-23, yolo): reuse the shared launch-log reader and persist per-run unrouted findings in the drain log. Why: the recorded outcome distinguishes routed exceptions and lets resumed reports retain findings. Alternatives: infer routing from stderr (rejected: routed exceptions also print reasons); expand router telemetry details (rejected: the drain already has dispatch text and this task needs no schema change).

Closure is proposed conditional on final-head ci-ok; AC4 remains locally unset and CI evidence belongs in the pull request body.
