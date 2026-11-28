---
id: NF-MV9GSKK3617S
title: "CI records each closed task's criterion checks as a revision-bound, non-gating run artefact: the acceptance-evidence audit runs on every pull request"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - CH-MV9F0FMRN54S
blocked_reason: null
created: 2026-10-15
origin:
  by: operator
  via: seedling
  note: ~/orbit-dev-ideas/2026-10-15-modernised-validation-architecture.md
  session: e9be1203-9873-4b26-9484-dd461a2365ed
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "ops/acceptance_evidence.mjs (with its docs/REVIEW.md row and tests/fixtures/review-coverage.json entry), given `--base <sha> --head <sha> [--out <file>] [--timeout <s>]`, finds the task files added under backlog/archive/ in that diff whose status is DONE, reads each task's criteria through the backlog CLI (`show <id> --json`), runs every criterion's `check.command` through `sh -c` with a timeout (120 s default) in the checkout, except full-suite commands handled by the recognition and evidence rules in AC5, and writes one JSON record per task to `--out` (default acceptance-evidence.json): `task`, `tested_rev`, `base_rev`, `runner` ({ by: \"ci\", os, node }), `criteria` ([{ id, command, expected_exit, exit, timed_out, duration_ms, covered_by? }]), `disposition` (`accepted` when every executed check met its expected exit, else `not-accepted`). It exits 0 whether or not checks pass, 2 on its own failure (unreadable task, missing CLI). tests/acceptance-evidence.test.mjs proves pass, fail, timeout, the `npm test` exemption and the no-closed-task case over a scratch repository. The tested_rev must equal the actual checkout revision (verified with git), with requested PR head/base recorded separately if different; tests cover PR merge-ref versus head. covered_by names an external full-suite dependency, not proof from shard 1 alone: consumers require the aggregate of all required shards to be green. The disposition describes executed criterion results and never replaces that aggregate. Full-suite recognition and environment compatibility follow AC5, including the literal npm test case; AC5 supersedes a literal-string-only exemption."
    check:
      command: node --test tests/acceptance-evidence.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "In .github/workflows/test.yml, after the functional suite on Ubuntu shard 1, a step runs ops/acceptance_evidence.mjs against the pull request's base and head (on a push to main: the merge commit's first parent and the commit), uploads the file with actions/upload-artifact as `acceptance-evidence`, and emits one `::warning::` per criterion whose exit was wrong or timed out; the step never fails the job on a failing criterion (`continue-on-error` is not used: the script's exit 0 is the contract). tests/ci-workflow.test.mjs pins the step, its placement, the artefact name and that no `if: failure()` or `continue-on-error` hides a script failure."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md has an 'Acceptance evidence' section: what the record holds, how to read it (`gh run download <run> -n acceptance-evidence`), that it is non-gating until twenty accepted units have been measured against docs/research/acceptance-evidence.md's thresholds (m1 false acceptance at least 1 turns it into an input to code-side acceptance, NF-MV7I001HTHP9), and that an agent's own marks remain assertions. docs/research/acceptance-evidence.md's Recommendation gains a dated line saying audit R now runs as this step on every pull request."
    check:
      command: grep -q 'Acceptance evidence' docs/BATCH.md && grep -q 'acceptance-evidence' .github/workflows/test.yml && grep -q 'runs as this step' docs/research/acceptance-evidence.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "Recognise the project full-suite command and a documented restricted grammar of env -u NAME prefixes, including the existing NO_COLOR and CHAIN_PROVIDER variants, without executing another full suite in the audit. Mark covered_by: test-job only as an external dependency whose aggregate suite coverage, revision and effective relevant environment must match; a known environment mismatch or absent compatibility evidence is recorded as uncovered with an explicit reason and not-accepted, never silently waived. A still-running aggregate remains a dependency, not proof of success. Do not use substring matching to omit arbitrary shell commands: commands containing extra steps, altered test selection, redirections, pipelines or substitutions cannot be classified as equivalent by the exemption. tests/acceptance-evidence.test.mjs proves the literal and supported env-prefix forms, compatible and mismatched environments, absent evidence, an incomplete shard aggregate, and adversarial near-matches. Docs explain that executed criterion disposition and aggregate dependency proof are distinct. Warn on uncovered full-suite criteria while keeping criterion outcomes non-gating; script/infrastructure failures remain failures."
    check:
      command: node --test tests/acceptance-evidence.test.mjs tests/ci-workflow.test.mjs
      expected_exit: 0
---

**Prime directive: increase the speed at which changes merge, without defects, into the codebase.** Today a
criterion's `done: true` is the agent's assertion: `ac` writes the mark and runs nothing, and no record says which
command ran, with what exit, on which revision. The only executed layer outside the agent is `ci-ok`, and it
proves the suite, not the criteria. This task makes the machine that already runs the suite also run the closed
tasks' criterion checks and keep the result, bound to the revision it ran on, without adding a gate.

## Why

RS-MUY1I3R9SNTP (docs/research/acceptance-evidence.md) settled that no acceptance artefact is added until an
audit over twenty units measures false acceptance (m1) and integration misses (m3), and that an artefact written
by the agent is worthless (the party being checked). Its audit method is: re-execute each closed task's checks at
the merge commit, in a clean environment, by a runner outside the session. With a CI runner that is a workflow
step. So the step **is** audit R, produced free on every pull request; the research's "artefact only after the
audit" rule is kept because nothing gates on the record until the threshold is met.

## End state

- Every pull request run that closes a task uploads `acceptance-evidence` with each criterion's command, exit
  and revision, written by CI, never by the agent.
- A failing criterion is a warning on the run and a row in the record; the merge is not blocked by it.
- After twenty accepted units the record answers m1; at m1 ≥ 1 code-side acceptance (NF-MV7I001HTHP9) starts
  reading it instead of the agent's marks, as the research's threshold rule says.

## Architecture map

```
pull request run, Ubuntu shard 1, after the suite:
   diff base..head → backlog/archive/<id>.md added, status DONE → show <id> --json → criteria
     full-suite command per AC5 → covered_by: test-job only with compatible evidence; otherwise uncovered
     otherwise                  → sh -c, timeout 120 s → { exit, duration }
   → acceptance-evidence.json (tested_rev = actual checkout; requested head/base separate; runner.by = ci) → upload-artifact
   → ::warning:: per wrong exit / timeout; job result unchanged

readers:  gh run download <run> -n acceptance-evidence    (the operator, the boundary, later code-side acceptance)
```

Trust boundary (the research's table): `runner.by: ci` is executed proof; the agent's `done: true` stays an
assertion. The record binds each claim to the revision and the command that produced it (PLEP-03-EVIDENCE_BOUND_CLAIMS,
LLMF-06A-CLAIM_LEVEL_PROVENANCE).

## Plan

1. **The script.** Closed tasks from the diff, criteria from the CLI, each check run with a timeout, `npm test`
   exempted (the job already ran it), one record per task. Prime directive: no minute is added to the merge wait
   that the suite did not already spend; checks are greps and single test files, seconds each.
2. **The workflow step and the artefact.** After the suite on shard 1; warnings, never a failure.
   Prime directive: without defects means the record must be truthful, and without a gate means a flaky grep cannot
   block a merge before the audit has shown the record is worth gating on.
3. **Docs.** What the record is, how to read it, the threshold that promotes it, and the dated note in the
   research file so the standing decision and the running audit point at each other. Prime directive: the
   record saves boundary minutes only if the boundary brief's reader knows where it is; the doc is the pointer.
4. **Tests.** The script over a scratch repository (pass, fail, timeout, exemption, nothing closed); the workflow
   pinned. Prime directive: a wrong record is worse than none, since it would later promote a false acceptance;
   the five cases prove it truthful before it is read.
5. **Land after the CI platform split**, one pull request; existing hosted CI can produce the audit without a self-hosted VM. The step is one block in test.yml; removing it removes the
   feature. Prime directive: one CI round to land, one to remove.

## Mistakes to avoid

- Gating on the record now: a wrong `expected_exit` in a task file would block a sound merge, and the research's
  rule is audit first.
- Letting the agent write or edit the record: it is CI's or it is nothing.
- Re-running `npm test` in the step: the suite already ran in this job; record it as covered.
- Hiding the script's own failures: exit 2 fails the step; only criterion results are non-gating.
- Reading `done: true` as input: the step runs the checks whether or not the agent marked them.

## How success is measured

- **The audit's own measures** (docs/research/acceptance-evidence.md): m1 false acceptance (criteria marked done
  whose check fails in CI) and m4 unproved substance (share of heading-only checks), computed from the artefacts
  of the first twenty accepted units; m1 ≥ 1 triggers the promotion to code-side acceptance.
- **Throughput unchanged:** the step adds under a minute to shard 1 (the run's step timings).
- **Stability:** the record lets a `test-failure` or a boundary dispute be settled from the artefact instead of a
  session re-running checks (boundary minutes and dollars per unit, docs/research/delivery-baseline.md).

## Decisions

- Agent decision (2026-10-16): Decouple audit production from the optional VM task. Run on the selected CI provider; include its measured overhead in RS-MVA7HZQGJ4PK if enabled, and remeasure before removing local full runs if it changes the gate materially. Bind tested_rev to the actual checkout, distinguish PR head and merge revision, and do not treat one shard as proof of the whole suite. Audit results remain non-gating until the existing twenty-unit threshold is evaluated. Alternatives: wait for a VM to produce the audit (rejected: hosted CI can execute the same checks); gate merges on the artifact now (rejected: the twenty-unit audit must establish its value first).

- Operator decision (2026-10-15): the evidence half is two tasks gated on one measurement: the unit's local loop runs the affected tests and the pull request's ci-ok run is the suite-green evidence, once the self-hosted runner has carried one program stage with ci-ok under five minutes; and a CI step records each closed task's criterion checks as a non-gating, revision-bound artefact, which is audit R produced by the runner. Code-side acceptance reads the artefact only once the audit's threshold (m1 at least 1 in 20 units) is met, as RS-MUY1I3R9SNTP set.
- Agent decision (2026-10-15, yolo): the evidence step is non-gating and reports a failing criterion as a run warning. Why: RS-MUY1I3R9SNTP admits an acceptance artefact only after the audit shows m1 at least 1 in twenty units, and this step is that audit, produced by the runner rather than the agent. Alternatives: fail the job on a failing criterion (rejected: it gates before the audit has measured anything, and a wrong expected_exit in a task file would block a sound merge); write the record from the agent's session (rejected: an assertion by the party being checked, the research's trust boundary).

- Agent decision (2026-10-16, yolo): a command that runs the full suite in any form outside the documented grammar (extra steps, a pipeline, a NAME=value prefix, extra arguments, a redirection, substitution, subshell or wrapper) is recorded uncovered with its reason and is not executed. Why: AC5 forbids starting another full suite inside the audit, and a suite killed at the 120-second timeout proves nothing while costing two CI minutes per criterion. Alternatives: execute such commands under the timeout (rejected: it starts the suite the exemption exists to avoid and records only a timeout); treat any command containing the suite tokens as covered (rejected: a substring waiver, which AC5 forbids).
- Agent decision (2026-10-16, yolo): the workflow step declares the suite evidence through flags (--suite-job test --suite-shard i/n --suite-aggregate ci-ok) and the script reads the effective environment from its own process, which tests/ci-workflow.test.mjs pins to be the suite step's. Why: the step runs in the suite's job before ci-ok exists, so the aggregate can only be named as a dependency, and the workflow is the authority on what ran. Alternatives: read the run's jobs through the GitHub API inside the step (rejected: the aggregate is incomplete while shard 1 runs, and an API reading adds a failure mode to a non-gating step); hard-code the job names in the script (rejected: the workflow, not the script, knows what it ran).
- Agent decision (2026-10-16, yolo): the artefact is one JSON file carrying the run's revision facts and a records array with one self-contained record per closed task, and runner.by is ci only on GitHub's runner (GITHUB_ACTIONS) or by an explicit --by ci, otherwise recheck. Why: a run that closes no task still writes its tested revision, so a coverage gap can be told from an empty audit, readers download one stable artefact name, and a local re-run must not sign as CI. Alternatives: a bare array of records (rejected: an empty run leaves no revision to bind to); always sign as ci (rejected: false provenance for a session's re-run).

## Corpus entries relied on

- PLEP-03-EVIDENCE_BOUND_CLAIMS: gate claims on executed evidence recorded in traces, never on self-report.
- LLMF-06A-CLAIM_LEVEL_PROVENANCE: each claim links to a specific evidence bundle, admissible at decision time.
- SEAG-23-MID_AIR_COLLISIONS: the record names the revision, because a result is only evidence for the tree it ran on.
- SEAG-23-CI_IS_ALERTING: a non-actionable failure must not fire as a gate; warnings until the signal is proven.

Depends on CH-MV9F0FMRN54S for workflow sequencing. It does not require self-hosting. Feeds the landed NF-MV7I001HTHP9 implementation only through follow-up work once the audit threshold is met.


Agent decision (2026-10-16): the Socrates critique requires the full-suite exemption to handle the env-prefixed commands used by the selected fixture tasks, in the task criteria rather than only the runbook. AC5 supersedes the earlier literal-equality shorthand throughout this task. Alternatives: run env-prefixed full suites again as ordinary criterion checks (rejected: duplicates expensive validation and may exceed the audit timeout); skip every command containing npm test (rejected: hides different environments or additional checks without proof).
