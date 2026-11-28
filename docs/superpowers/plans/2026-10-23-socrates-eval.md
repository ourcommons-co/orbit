# Socrates eval adjudication implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline, with a final independent review.

**Goal:** Build the registered blinded adjudication and freeze guards into eval.
**Architecture:** Keep orchestration in socrates_eval.mjs; isolate freeze verification and pure adjudication/scoring in focused modules. Snapshot note/check inputs into run JSON so later adjudication never reloads mutable inputs.
**Tech Stack:** Node built-ins, existing Node test runner; no new dependencies.
**Spec:** backlog/archive/en-mv8s57mzkw1v.md and docs/research/design-map-measurement.md (registered framing and labels).

## Global constraints

Work only in the dispatched dev worktree. Use temporary HOME and withoutOrbitEnv for CLI fixtures. Run targeted and affected tests locally; suite-green comes only from the final PR CI. YOLO authorizes implementation and landing without further confirmation.

## Review focus

- Reject incomplete, extra or invalid labels and duplicate key IDs (task 1).
- Retain zero-finding notes and distinguish sound findings from flawed-note recall (task 1).
- Adjudicate from immutable run snapshots even after source files change (task 1).
- Detect additions, deletions, source changes and registration replacement during review (task 2).
- Never overwrite prior adjudications or put profile metadata in sheets (task 1).

### Task 1: Blinded adjudication and scoring

Files: ops/socrates_adjudication.mjs (new), ops/socrates_eval.mjs, tests/socrates-eval.test.mjs, docs/SOCRATES.md.
Interfaces: buildAdjudication(run) -> {sheets,key,labels}; scoreAdjudication(labels,key) -> {profiles,paired}; adjudicationMain(argv) -> exit code. Run gains frozen_inputs: [{name,note,sound,check?}], from source-manifest.json's notes map beside the set directory. Manifest metadata never goes in sheets.

- [x] Add hand-built pure fixtures covering every finding once, absence of profile metadata, zero findings, four labels, paired wins/losses, malformed/incomplete inputs; add CLI round trip in a temporary repository.
- [x] Run node --test tests/socrates-eval.test.mjs; expect new tests to fail on missing behavior.
- [x] Implement pure builder/scorer, strict validation, exclusive output directory with sheets/, key.json and labels.json siblings; wire eval subcommands and frozen input capture.
- [x] Run targeted tests; expect exit 0. Document schemas, label semantics and provisional nature of machine judgments.

### Task 2: Opaque names and registered freeze

Files: ops/socrates_eval_freeze.mjs (new), ops/socrates_eval.mjs, tests/socrates-eval.test.mjs, templates/socrates/eval/* (rename only), docs/SOCRATES.md.
Interfaces: registeredFreeze(file,set) -> {record,verify}; verify compares the original registration bytes and length-framed SHA-256 of sorted experiment-relative note/sidecar paths, eval manifest and source manifest. Freeze JSON declares version 1, algorithm sha256-length-framed-v1, files and sha256. Source manifest lives beside freeze.json; the set must be beneath that directory.

- [x] Add CLI refusal tests for revealing filenames, wrong framing, missing coverage, input edits and freeze replacement between profiles; use independently constructed fixture hash.
- [x] Run targeted tests and observe expected failures.
- [x] Implement n<digits>.md validation and checks before/after each profile. Rename starter notes and test fixture names to opaque IDs.
- [x] Run node --test tests/socrates-eval.test.mjs and affected tests; expect exit 0. Document framing, commands, and baseline ceiling/headroom.

### Task 3: Review and landing

- [x] Run each local AC check and final orbit test affected list; mark AC1-AC3, leave AC4 pending, propose backlog closure.
- [x] Independent whole-branch review, fix substantive issues with regression tests.
- [ ] Commit explicit paths, push, open PR, queue required-check merge, record all CI attempt IDs/head/results in PR; final ci-ok supplies AC4 evidence.
