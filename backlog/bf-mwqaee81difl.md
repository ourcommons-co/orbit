---
id: BF-MWQAEE81DIFL
title: Isolate the interactive Router launch-log test from the installed orbit
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on:
  - BF-MWOCD9EFRQXO
blocked_reason: null
created: 2026-11-21
origin: { by: agent, via: drain, drain: en-mwq2zkmtwcui }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In the interactive 'bare no-decision' launch-log case, a fixture orbit records no calls for the taskless launch and one router request for T-FIXTURE when the task is supplied. The failed request yields the expected no-decision diagnostic. Neither the project's ledger-request.json nor the temporary HOME's load slot exists after the CLI returns."
    check:
      command: >-
        sed -n '/^test(.*bare no-decision/,/^});/p' tests/router-launch-log.test.mjs | grep -q 'ledger-request.json' &&
        node --test tests/router-launch-log.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/router-launch-log.test.mjs, from: BF-MWOCD9EFRQXO }
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: path, ref: lib/router/dispatch.mjs }
  outputs:
    - { kind: fixture, ref: "tests/router-launch-log.test.mjs interactive CLI case", ac: [AC1] }
  effects:
    writes: [tests/router-launch-log.test.mjs]
  capabilities: { required: [node-tests], tier_hint: cheap }
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1fe24-9aac-7413-a6d9-4126ef6af49a, usage: { input: 55445, cache_read: 821120, output: 4435 }, context_pct: 14.3 }
---

The interactive automatic-mode launch-log test calls `cli(f, ['--task', 'T-FIXTURE'])` with
a temporary HOME and the host PATH. After the CLI exits, the fixture can still have a detached
ledger writer racing its cleanup. BF-MWOCD9EFRQXO isolates the headless case in the same file.

## Reproduction and hypothesis

On parent `47f74704`, running `node --test --test-name-pattern='bare no-decision' tests/router-launch-log.test.mjs`
with the installed `orbit` on PATH and a temporary diagnostic immediately after the last CLI call
showed `existsSync(join(f.root, '.orbit/router/ledger-request.json'))` was true. The case otherwise passed.
`lib/router/launch-site.mjs` invokes `buildDecision` for a task with no decision file.
`lib/router/dispatch.mjs` resolves `orbit router request` on PATH, and a cold cache schedules a refresh.

## Tests that prove it

Extend that interactive case. First assert that the ledger marker and load slot are absent and reproduce
the failure with the installed CLI on PATH. Reuse the headless case's recording stand-in for the interactive
fixture. Check that a bare launch stays quiet and makes zero calls, then that a supplied task makes exactly
one request which exits 1 and logs the existing diagnostic. Keep the launch-site CLI real and run the whole test file.

## Investigation

Before the fix, on dispatch parent `91dd6873`, adding the absent-refresh assertion and running
`node --test --test-name-pattern='bare no-decision' tests/router-launch-log.test.mjs` exited 1:
`.orbit/router/ledger-request.json` existed after the CLI returned, with the installed orbit on PATH.
Root-cause hypothesis: the fixture inherits host PATH, so `launch-site.mjs:162` calls
`buildDecision`, whose `dispatch.mjs:72` cached request reaches the installed CLI;
`report-cache.mjs:103-106` writes the request marker and detaches its refresh worker.
Confirmation: an exit-1 recording orbit on fixture PATH receives exactly one task request,
preserves the no-decision diagnostic, and leaves both refresh paths absent. Unexpected extra calls
or either refresh path with that stand-in would refute this hypothesis.

The recording stand-in confirms the hypothesis: supplied decisions and the bare launch make no
external requests; the task-bearing launch makes one `router request T-FIXTURE` and its exit 1
produces the existing no-decision diagnostic. The real launch-site CLI remains under test.
The fixture prevents the detached refresh rather than trying to wait through its cleanup race.

Agent decision (2026-11-21, yolo): reuse the headless case's exit-1 recording orbit pattern in the interactive fixture. Why: it preserves the real launcher and deterministically exercises request failure. Alternatives: wait for the installed refresh (rejected: still depends on installed code); invoke the checkout CLI (rejected: still schedules detached work).

## Found work

Reviewed nearby launch-site and dispatch-decision tests: policy-based manual launches skip requests,
other cases supply decisions or recording commands, and real Router request tests select checkout code.
The bounded small Codex profile's potential cold-cache refresh was already noted in PR #1421;
no new confirmed sibling defect was found in this bounded review.

## Lesson

Lesson: none
