---
id: T-MW3F8W3OTY8C
title: Read a never-acquired macOS job on a main push as a retry, not base-red
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A main push run whose three Ubuntu shards passed, whose test-macos GitHub never acquired a hosted runner for, and whose ci-ok therefore failed, reads as `unknown` with a detail naming the macOS runner, not `red`. A main run whose test-macos started and failed still reads `red`, and so does one whose record cannot be read as never-acquired. The test 'a never-acquired macOS job on a main push is not base-red' in tests/base-verdict.test.mjs covers all three, and fails on the code before the fix."
    check:
      command: "grep -q 'a never-acquired macOS job on a main push is not base-red' tests/base-verdict.test.mjs && node --test tests/base-verdict.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1ad02-e232-7ac3-8173-441ad2bbaa16, usage: { input: 65807, cache_read: 1337600, output: 7284 }, context_pct: 31.4 }
---

Found while landing T-MW2ALAY8L8FG, which keeps pull requests landing when GitHub cannot acquire a hosted macOS runner and
deliberately leaves the main-push rule alone.

On a main push `ci-ok` still requires macOS success, so a never-acquired `test-macos` fails `ci-ok` and the run concludes
`failure`. `judge` in `chain/base-verdict.mjs` returns `red` on that conclusion before it looks at any job, so the next unit's
green-base gate stops with base-red although no test failed. Confirmed by calling `judge` with that run's facts: `{"status":"red","detail":"run 1 concluded failure"}`.
`docs/BATCH.md` gives `red` to a failed main and `unknown` to what a retry can settle, and a capacity shortage is the second.

T-MW2ALAY8L8FG makes this likelier. A pull request that passed without macOS cannot prove reuse, so its merge commit's push runs
macOS, during the same shortage that stopped the pull request's. Re-running the failed jobs on the main run recovers it today,
by hand.

The never-acquired signature, read from run 41853763953: the jobs API gives `test-macos` `conclusion: cancelled`, `runner_id: 0`,
no steps, and its check run's annotations hold a failure beginning "The job was not acquired by Runner of type hosted". `ci-ok`'s
own `needs` result said `abandoned`. `gather` already holds the main run's job pages (`r.raw.jobPages`); the annotation needs one
more read, whose failure must leave the verdict `red` as now. Keep `judge` pure over gathered facts.

Keep main's rule: this changes what the reader calls the failure, not whether `ci-ok` passes on main. Also decide whether
`unknown` should say to re-run the failed jobs, as its `cancelled` case does, and update the verdict table in docs/BATCH.md.

## Investigation

Before changing production code, `node --test --test-name-pattern='a never-acquired macOS job on a main push is not base-red' tests/base-verdict.test.mjs`
failed (exit 1) against unchanged production code at parent `f27041a2375550e3546d424c6cb61ca216a5be08`:
actual `red`, expected `unknown`.
Root-cause hypothesis: `chain/base-verdict.mjs:251` returns on the aggregate failure before examining
the macOS job, losing the distinction between runner acquisition failure and a failed test. A narrow
job-and-annotation exception before that return should make the reported fixture unknown while keeping
started failures and unreadable annotations red; those regression cases will confirm or refute it.

The fix keeps the aggregate failure authoritative except when the complete job set and the macOS
failure annotation prove runner acquisition never occurred. Annotation reads are captured inside the
existing before/after run snapshot and their errors are local to that optional evidence. `judge` stays pure.
The regression covers the reported facts, a started failure, missing annotations, other failed jobs,
ambiguous records and an injected annotation API failure. Main's workflow is unchanged.
AC1's exact check passed after the fix: 93 tests, zero failures (exit 0). This confirms the hypothesis.
Closure is proposed conditional on final-head CI; AC2 stays locally unset and will use the PR's ci-ok evidence.

Agent decision (2026-11-06, yolo): Recommend re-running failed jobs only if nothing newer is queued in the unknown detail. Why: capacity can recover and the existing cancelled-run guidance uses the same freshness guard. Alternatives: report unknown without recovery guidance (rejected: leaves the operator to rediscover the remedy); automatically rerun the workflow (rejected: the reader is read-only and must not spend CI capacity).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then routed domains; session 00640e2f-9797-4ea0-bfc3-50976b24ae0b; hybrid/rerank):
- project: "what broke when base-verdict main CI failure classification changed"
- testing-and-verification: "Prefer regression fixtures with missing evidence failure cases when changing CI verdict classification"
- code-design-and-refactoring: "Prefer pure decisions over gathered facts when classifying external CI failures"
- reliability-and-operations: "Prefer explicit transient failure evidence before recommending retry of failed CI runs"
- PH72572AB732337EC7A380-S1-BASE_VERDICT_FIXTURE_SWEEP: applied: base-verdict regression suite covers unresolved evidence and both reuse routes.
- PH70AEFF3EC1F85B923929-S1-BASE_VERDICT_NO_GREEN_FALLBACK: applied: runner shortage returns unknown before PR reuse; no green fallback.
- WELC-19-SEPARATE_PURE_LOGIC_FROM_DEPENDENCIES: applied: pure job/annotation predicates in judge, API read in gather, injected-sh coverage.
- BRAS-S019-TOOL_ERRORS_RETURN_USEFUL_MESSAGES: applied: annotation read errors retained in raw evidence while preserving red.

## Sibling search

Inspected `judgeProof`, `baseCiStatus`, `chain/ready.mjs`, the green-base brief and `.github/workflows/test.yml`.
The adapter delegates to this judge, proof correctly refuses non-success, and the workflow already recognizes
the same annotation signature for PRs while enforcing main's stricter rule. No additional defect found.

Lesson: none; the violated invariant is now a regression test.

## Tests that prove it

In tests/base-verdict.test.mjs, beside 'reader own matrix, failures, cancellation and active fallback outrank PR reuse', named
as AC1 says: the reported facts as `judge` input, then a started-and-failed `test-macos`, then a missing annotation reading, which
is the failure mode and stays `red`. A `gather` case with an injected `sh` shows the annotation read reaches `judge`.
