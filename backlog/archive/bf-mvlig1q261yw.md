---
id: BF-MVLIG1Q261YW
title: MINT delayed MERGED-write fixture can observe readiness without publishing its first title on hosted macOS
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-program-runtime-0-1, unit: 8 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Confirm why the delayed MERGED-write MINT case can acknowledge its source read but publish no initial busy title on hosted macOS. A controlled regression fails before the fix and passes afterwards without increasing readiness/title budgets, retrying or skipping assertions. Preserve the busy, not-landed, open-PR, waiting, merged/done and settled-title sequence and its real watcher/helper boundaries."
    check:
      command: "node --test --test-name-pattern='mint not landed:' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17763-dfe6-7cd2-b247-7310085a3249, usage: { input: 105268, cache_read: 2638592, output: 14338 } }
---

Hosted macOS CI run 40028989023, attempt 1, job 120672291681 failed one test out of 3257:
`mint not landed: a refresh reading during the MERGED write preserves the delayed title sequence`.
The failing first-title assertion is tests/ops-ui.test.mjs:1954, reached after `waitForReady` at :1953.
The helper's assertion at :573 reported `1 title change(s) so far: []; helper calls: none`, actual 0,
expected 1. The test took 8027 ms. The run's other 3230 executed checks passed; 26 were skipped.

Found during unit 8 of run 2026-10-23-1-program-runtime-0-1, PR #646, head
5235b5743ba5f236495a03bdd13de559a4c46cf6. Its functional change is brief-version metadata/reporting.
`git diff 5ec601f HEAD -- ops/tab_status.mjs tests/ops-ui.test.mjs tests/helpers/watcher-ready.mjs ops/stranded_tasks.mjs`
is empty on that head. The unit's affected run passed this test. Preserve the hosted evidence independently
of the version-probe fixture discovery BF-MVLHWQVF83I6 and the foreign-ORBIT_MAIN fixture BF-MVKGNJKJHR6O.

This first-title failure precedes the PR-state interleaving exercised by archived BF-MVFD49CS3MT6. That task
fixed a torn shell response affecting the sixth title; this incident provides no evidence that its publication
fix regressed. Archived BF-MV83B3E803VN concerned the idle refresh's second title; BF-MV6LQO9HM6GW concerned
Codex discovery readiness. Their successful fixes are context, not a diagnosis of this Claude first title.

Root-cause hypothesis (unconfirmed): the Claude fixture's source-read acknowledgement is published before
its source trace and initial external title delivery finish. Under hosted suite load, those initial operations
may consume the title phase. Distinguish delayed source processing, child scheduling and title delivery with
bounded trace points around readiness, source return, show/setTitle and the shell title log. `helper calls:
none` traces selected Node helpers rather than every shell delivery, so it cannot localise the stall alone.
Confirm or refute with controlled scheduling/delay evidence before choosing a fix; do not widen waits to hide it.

Scope: the Claude watcher fixture in tests/ops-ui.test.mjs and a test-only helper if evidence requires it.
Change production only if the controlled experiment demonstrates a product ordering defect. Search sibling
first-title/readiness cases for the same cause and record them separately rather than widening this task.

Tests that prove it: add a deterministic named regression alongside the MINT cases, reproduce it against the
parent, retain the missing-helper/stale-title rejection paths and the complete six-title/settled sequence,
then run that family and the affected watcher tests. Use scratch HOME/projects/processes. Run the whole suite
once at the end through CI and record the confirmed cause before closure.

Agent decision (2026-10-23, yolo): publish this observed CI finding as separate found work in the current PR, leaving the verified brief/report code unchanged. Why: the failure is in an unchanged fixture and the available trace does not identify a safe functional fix. Alternatives: widen its title wait (rejected: weakens the timing contract); expand unit 8 into an unlocalised watcher fix (rejected: would change unrelated behaviour without a confirmed cause).

Investigation plan (2026-10-26):
- Add fixture-only trace points for the first source read/return, readiness publication/observation,
  title dispatch/return, and shell title entry/log. Inject a bounded delay at each boundary separately.
- Run named MINT regressions against the parent fixture before any readiness fix; retain the full
  six-title/settled sequence and the MERGED-write interleaving in each delayed case.
- Record the hypothesis and consult the project map, then the three routed design domains.
- Make the smallest fixture-only ordering correction supported by the traces. Check failed initial
  title delivery, existing missing-helper/stale-title rejection, sibling callers, and affected tests.
- Mark local evidence, propose closure, publish one PR and use its final-head CI for suite evidence.

Parent reproduction (2026-10-26): parent `3ba41e896b1ab1eb613a713d444a0d6f57565dfa`,
with only regression instrumentation added. Command:
`node --test --test-name-pattern='mint not landed: initial .* delay' tests/ops-ui.test.mjs`.
All three cases failed, exit 1, each at the original first-title assertion with actual 0,
expected 1 and `helper calls: none`. Each combines the original 4000 ms child-start delay
with a separate 3500 ms bounded delay at one boundary. Traces at failure:
- source: `source-read → readiness-published → readiness-observed` (source has not returned).
- dispatch: `source-read → readiness-published → source-return → readiness-observed → set-title-enter`
  (the watcher reached show/setTitle; the external command has not started).
- delivery: the dispatch trace followed by `shell-title-enter` (the shell has not written its log).

Root-cause hypothesis before the fix: readiness acknowledges acquisition of bytes, not completion
of the initial synchronous poll. `watcher()` publishes the marker inside the source-read wrapper,
before source tracing/return, `watch()`'s cue/name work, show/setTitle, and the synchronous shell
title delivery. Thus startup work after the marker consumes the unchanged title budget. A
fixture-only acknowledgement on the next event-loop turn should follow all that synchronous
work, including a fresh idle poll that legitimately emits no title. Confirmation: all three
controlled cases observe readiness after source return and external delivery and keep all six
titles. Refutation: any controlled stage still lies after readiness, or an absent title is accepted.
The historical hosted log lacks these stages; it cannot establish which one was descheduled.

Design map consultation (2026-10-26), session `1dda1493-e1a8-4d64-96bc-cd7f0e7ac5a0`:
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries, in order:
1. Project: `What broke when Claude watcher fixture readiness acknowledged a source read before initial title delivery`
2. testing-and-verification: `Prefer controlled scheduling delays and observable completion acknowledgements over wider timeouts in asynchronous integration tests`
3. code-design-and-refactoring: `Keep synchronization and fault injection in test fixtures when production ordering is correct`
4. reliability-and-operations: `Publish readiness only after initialization completes and keep waits bounded with stage diagnostics`
- code-design-and-refactoring: none found with fitting applies_when (results concern class extraction,
  cache subclasses or general declaration ordering).
- reliability-and-operations: none found with fitting applies_when (results concern database connection
  limits, recovery escalation, container startup, outages or service health checks).
- PH92FC285B9F4454E9B0DA-S1-CLAUDE_LIVE_TAB_FIRST_TITLE_TIMEOUT: applied: preserve the
  original delayed-start regression, fixed title budget and explicit watcher acknowledgement;
  the controlled evidence refines that acknowledgement from read acquisition to completed poll.
- SEAG-11-SIZE_AND_SCOPE_DISTINCT: applied: the new cases verify fixture readiness ordering
  while executing the real watcher, git and shell command boundaries against scratch projects.

Agent decision (2026-10-26, yolo): defer the Claude fixture acknowledgement to the next event-loop turn after its first successful source read. Why: all synchronous initial-poll work then finishes inside the existing readiness budget, and a failed title delivery still fails its separate check. Alternatives: acknowledge the first logged title (rejected: fresh idle sessions intentionally have no title and a dropped delivery would be misclassified as startup); widen title waits or retry (rejected: hides the confirmed ordering defect). 

Confirmed cause and fix (2026-10-26): the marker was published before the first
synchronous watcher poll completed. Scheduling its publication with setImmediate
after the first successful source read keeps that poll's source processing, cue/name
lookup and synchronous external title delivery inside startup. It does not wait for
a title or synthesize one. The successful trace in each controlled case is:
`source-read → source-return → set-title-enter → shell-title-enter → shell-title-logged
→ set-title-return → readiness-published → readiness-observed`.
The new failed-delivery control still reaches readiness, but waitFor(1) rejects the
empty title log. Readiness remains 15 seconds; title waits remain 100 × 30 ms. No
production files changed. This confirms a fixture ordering defect, not a regression
of PR response publication or proof of which historical hosted stage was slow.

AC1 verification: `node --test --test-name-pattern='mint not landed:' tests/ops-ui.test.mjs`
passed 13/13, exit 0 (74.2 seconds). All three delayed cases retain the original
MERGED-write interleaving and complete busy, not-landed, open-PR, waiting, open-PR,
done sequence, followed by settled title/helper counts. Missing-helper and stale-title
negative paths remain unchanged. The missing-initial-title control also failed on
the parent at the readiness-order assertion after correctly rejecting the absent title.

Sibling search: the fresh-idle Claude live-tab case and the exited-MINT case use the
same fixture; their assertions remain intact and will be covered in the affected
run. Codex's ops-ui ps readiness is independent. The separate ops-codex fixture
still acknowledges lsof before daemon discovery; recorded separately as
T-MVP0WDNLFNWW, "Complete Codex rollout fixture discovery before acknowledging readiness"
(2 points, no dependencies). Its controlled reproduction remains future work.

Lesson: none (the violated initialization invariant is covered by the regression tests).
