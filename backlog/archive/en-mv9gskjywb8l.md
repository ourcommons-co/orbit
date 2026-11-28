---
id: EN-MV9GSKJYWB8L
title: "The unit's local loop runs the affected tests and the pull request's ci-ok run is the suite-green evidence: the briefs stop running the full suite on the agent's machine"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - RS-MVA7HZQGJ4PK
  - EN-MV9FDO59O055
blocked_reason: null
created: 2026-10-15
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-15-modernised-validation-architecture.md", session: "e9be1203-9873-4b26-9484-dd461a2365ed" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit test affected [--base <ref>] [--json]` (a new ops module, wired in bin/orbit) prints the test files to run for the worktree's diff against `origin/<base>` (committed and uncommitted changes): for each changed runtime file, its test file from tests/fixtures/review-coverage.json, plus every changed or added test file, de-duplicated and sorted; a changed runtime file with no map entry is named on stderr as `unmapped` (the review inventory will fail on it in CI) and the exit stays 0; with no changes it prints nothing and exits 0; in a project without a coverage map it prints the changed test files and says the map is absent. tests/ops-test-affected.test.mjs proves each rule over a scratch repository with a fixture map."
    check:
      command: node --test tests/ops-test-affected.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "chain/briefs/AGENT.md section 3 step 1, chain/briefs/BACKLOG-UNIT.md step 5 and ops/task_brief.mjs tell the agent to run the affected tests (`orbit test affected`) as it works and once after its last change, and no longer to run the project's full test command locally: the suite-green criterion is proved by the pull request's `ci-ok` run, whose run id the agent names in the pull request body. The `orbit load run --priority program -- <test command>` line from EN-MV9FDO59O055 leaves the unit briefs (the slot stays for side sessions and operator runs). tests/batch-briefs.test.mjs and tests/ops-tooling.test.mjs pin the phrases (presence-only; AC1 proves the behaviour)."
    check:
      command: node --test tests/batch-briefs.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's unit loop names the three stages and what runs in each (local: criterion checks and the affected tests; presubmit: the full suite on the runner, the `ci-ok` the merge waits on; post-submit: macOS and the main run), and the stop rule that brings the local full run back: CI attempts per pull request above 1.35 over ten accepted units, recorded as an agent decision when it fires. lib/operator-help.mjs lists `orbit test affected`."
    check:
      command: grep -q 'test affected' docs/BATCH.md && grep -q 'test affected' lib/operator-help.mjs && grep -q '1.35' docs/BATCH.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

**Prime directive: increase the speed at which changes merge, without defects, into the codebase.** In Orbit a
unit ends by running the whole suite on the operator's Mac (12 to 15 minutes loaded) and then waiting for CI to
run the same suite again. Once measured remote CI meets the release gate, the local full run can be removed from the most contended machine. The configuration may be existing hosted CI, a managed larger runner or self-hosting; buying a VM is not a prerequisite.

**Do not start this task until** the operator has released it on the restated gate (the 2026-10-20 decision under Decisions, below; the wording it replaces was one complete program stage with full-suite pull request ci-ok under five minutes, no stalled runs and preserved Linux/macOS evidence). Record qualifying run IDs and review retries and any known regression. Retain the existing post-rollout reversal rule of more than 1.35 attempts per PR over ten accepted units; the provider change adds no new minimum-unit gate. The operator releases BLOCKED after reviewing this evidence. RS-MVA7HZQGJ4PK being DONE alone is insufficient. If more capacity is needed, complete and measure the selected trial first.

## Why

The corpus is one-directional on this: the local loop runs the fast subset, presubmit runs the rest, and small
changes should finish sooner (SEAG-23-OPTIMISTIC_SUBMIT_BUILD_COP, SEAG-23-DEPENDENCY_GRAPH_TEST_SELECTION,
SEAG-11-TEST_SIZE_BY_RESOURCES). Orbit's affected-test map already exists: tests/fixtures/review-coverage.json
maps all 173 runtime files to 71 test files, and tests/review-inventory.test.mjs fails CI when a runtime file is
missing from it, so the map cannot rot. Nothing runs it.

## End state

- The agent's loop is: edit, run the affected tests, repeat; criterion checks; push. No local `npm test`.
- The pull request's `ci-ok` run is the unit's suite-green evidence and is named in the pull request body.
- The Mac carries editing agents and targeted tests only; the slot from EN-MV9FDO59O055 serves side and operator
  runs.

## Architecture map

```
local (the Mac)     edit → orbit test affected → node --test <files> → criterion checks → push
presubmit (runner)  scope → Ubuntu shards (the full suite) → ci-ok        ← the suite-green evidence
post-submit         macOS still runs on tree-equal main pushes; only proven Linux work is skipped

orbit test affected: diff vs origin/<base> → changed runtime files → review-coverage.json → test files
                                           → changed/added test files → + themselves
                                           → unmapped runtime file → named on stderr (review-inventory catches it in CI)
```

## Plan

1. **`orbit test affected`.** The map plus changed test files; unmapped files named, never dropped.
   Prime directive: the inner loop gets faster than today (a handful of files instead of a 12-minute run) and the gate
   is unchanged, so speed rises and nothing is unverified before merge.
2. **Briefs.** The full local run leaves AGENT.md, BACKLOG-UNIT.md and the dispatch brief; the affected run
   replaces it; the `ci-ok` run id goes in the pull request body. Prime directive: in light of how Orbit works,
   `ci-ok` is already required by the ruleset, so the merge already waits on the full suite; the local run added
   minutes, not safety.
3. **The stop rule in the docs.** CI attempts per pull request above 1.35 over ten accepted units (the speed
   design's quality guard) brings the local full run back, as a recorded decision. Prime directive: without
   defects. If the fast subset predicts the suite badly, the cost shows up as fix rounds, and the rule reverses
   the change before it costs more than it saved.
4. **Tests and help.** Scratch-repository tests for the command; presence pins for the briefs. Prime directive:
   a wrong affected set is a defect that reaches CI on every unit, so the command's rules are proved over scratch
   repositories before a unit relies on it.
5. **Land after the measurement**, one pull request; reversible by restoring one brief line. Prime directive:
   if the stop rule fires, the local full run is back in one line and one CI round.

## Mistakes to avoid

- Starting before the runner has proved itself: with a 10-minute hosted gate the local run still catches
  failures sooner than CI does, and removing it would add fix rounds.
- Serialising the affected tests through the slot: they are the inner loop and must stay unserialised.
- Dropping an unmapped file silently: it is named, and CI's review inventory is the backstop.
- Building an import-graph walker: the map is maintained and enforced; a walker is a project of its own.
- Letting `npm test` creep back into the briefs as a habit: the suite-green criterion's check stays `npm test`
  (the templates are not edited) and is discharged by the CI run, which the pull request body names.

## How success is measured

- **Throughput:** unit-start-to-PR (22 minutes at the median in the speed design, with the local suite run 1.5 to
  3 times) falls by the suite minutes removed; local full-suite runs per unit go to zero (the slot's holder log).
- **Stability:** CI attempts per pull request stay at or below 1.35 over ten accepted units (delivery baseline;
  the stop rule); `test-failure` stops do not rise.
- **Lead time:** accepted units per elapsed hour rises (docs/research/delivery-baseline.md). Throughput and
  stability halves per ESF-14-CD_INDICATOR_STRUCTURE.

## Decisions

- Agent decision (2026-10-20, yolo): use merge-base selection with staged, working-tree and untracked paths, defaulting to the checkout's configured base; JSON is a path array and deleted tests are omitted. Why: captures the local branch without upstream-only changes and gives callers literal paths. Alternatives: diff directly against the advancing base tip (rejected: selects unrelated upstream changes); an import graph (rejected: duplicates the enforced coverage map).
- Agent decision (2026-10-20, yolo): align AGENTS.md with the released loop; treat submitted task closure as proposed until final-head CI passes, leave local suite-green marks unset and record the run in the PR body. Why: repository rules otherwise override the new briefs, and post-CI evidence-only commits would trigger another matrix. Alternatives: retain mandatory local npm test (rejected: defeats the released objective); mark suite-green before evidence exists (rejected: claims a result not yet observed).
- Qualifying evidence reviewed: the ten run IDs and retry causes are recorded in batches/2026-10-20-1/report-fixtures.md and docs/BATCH.md. No flaky fix rounds or provenance regression; two operator interventions were explicitly accepted at release. This rollout task retains its dispatch's one final side-slot local suite.

- Operator decision (2026-10-20): released. The restated gate's CI criteria are met over the ten most recent ordinary pull request runs read at program 2026-10-20-1's stage end (runs 39365011320 to 39384372795; `node tests/helpers/ci-evidence.mjs --last 10`): first-attempt `ci-ok` p50 417 s and p90 433 s, no flaky red, every verdict within 9 minutes with no dependency-edge or job-close delay, and all three Ubuntu shards plus macOS on every run; 1.25 publications per pull request in that window. The unattended-stage criterion was not met as written: the stage needed the operator twice, for an abandoned load-history lock (T-MVG3L1VVIZOK) and a boundary worktree left off its recorded branch (BF-MVGDUK46QF5L), both defects outside the program loop, which otherwise ran its boundaries, retries, intake and stage-end write unattended. The operator releases on that record (stage report: program 2026-10-20-1, `report-fixtures.md`). The 1.35 attempts-per-PR reversal rule over ten accepted units is the guard from here.
- Agent decision (2026-10-20, yolo): the release gate is restated as (a) first-attempt `ci-ok` p50 at most 8 min and p90 at most 12 min over the ten most recent ordinary pull request runs, (b) at most one flaky red in those ten, (c) every run reaching a `ci-ok` verdict within 20 min of creation with each dependency-edge delay over 60 s recorded and classified (ours to fix, or GitHub's), (d) Linux and macOS evidence before merge, plus one unattended program stage on the configuration; the 1.35 attempts-per-PR reversal rule over ten accepted units stays the guard, and the release itself stays the operator's. Why: hosted `ci-ok` (410 to 453 s on ordinary runs) already beats the local full suite (532 to 555 s at side priority), which was this task's stated reason for keeping the local run while the hosted gate was ten minutes; the gate study (docs/research/gate-reachability.md) shows five minutes is not reachable on the current runners in either macOS placement; and the operator approved the manager's plan carrying this restatement on 2026-10-20. Alternatives: keep five minutes and stay not ready (rejected: holds the largest term in a change's wall time, the local suite, for a two-minute CI difference reachable only by moving macOS after merge, which the study advises against); a zero-tolerance stall criterion over ten runs (rejected: the one observed stall was GitHub-side, and at that 1-in-8 rate ten clean runs happen about 26 % of the time whatever the work does); restate the gate per platform (rejected: weakens what is verified before merge).
- Agent decision (2026-10-16): Replace the self-hosted prerequisite with a provider-neutral measured gate, retaining the existing five-minute/no-stall gate and the post-rollout ten-unit retry threshold. Keep status BLOCKED until the evidence is reviewed. This supersedes the 2026-10-15 runner-specific ordering while retaining the quality intent. Alternatives: retain self-hosting as a prerequisite (rejected: adequate hosted validation solves the same problem); remove local runs before measured proof (rejected: that would bypass the existing quality and speed gate).

- Operator decision (2026-10-15): the evidence half is two tasks gated on one measurement: the unit's local loop runs the affected tests and the pull request's ci-ok run is the suite-green evidence, once the self-hosted runner has carried one program stage with ci-ok under five minutes; and a CI step records each closed task's criterion checks as a non-gating, revision-bound artefact, which is audit R produced by the runner. Code-side acceptance reads the artefact only once the audit's threshold (m1 at least 1 in 20 units) is met, as RS-MUY1I3R9SNTP set.
- Agent decision (2026-10-15, yolo): the affected set is the review-coverage map plus changed test files, not an import graph. Why: the map is maintained by tests/review-inventory.test.mjs so it cannot rot, and an import walk over ESM is a project of its own. Alternatives: an import-graph walk (rejected: new machinery, and the map already names the test for every runtime file); keep running the full suite locally (rejected: the duplication this task removes).

## Corpus entries relied on

- SEAG-23-OPTIMISTIC_SUBMIT_BUILD_COP: a passing fast subset predicts the rest; verify the rest on the gate.
- SEAG-23-DEPENDENCY_GRAPH_TEST_SELECTION: run the tests downstream of the change; small changes finish sooner.
- SEAG-11-TEST_SIZE_BY_RESOURCES and SEAG-01-SHIFT_LEFT: the local loop is for small, fast checks.
- SEAG-22-SMALL_CHANGES_CHEAPER_TESTING: accept rerunning the same tests across small changes.
- ESF-14-CD_INDICATOR_STRUCTURE: the measures above.

Depends on RS-MVA7HZQGJ4PK (measurement) and EN-MV9FDO59O055 (shared brief changes). CH-MV9F0FMXJBYP is an optional route to meeting the gate, not a mandatory dependency.
