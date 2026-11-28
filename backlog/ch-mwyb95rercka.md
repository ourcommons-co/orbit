---
id: CH-MWYB95RERCKA
title: Scan only the changed files in the backlog-only CI job
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "On a backlog-only change the backlog job in .github/workflows/test.yml scans the files that change with `scanText` from plugin/lib/generality.mjs, not every file in the repository: a changed task file that holds a denylisted name, a home folder that names someone or a secret still fails its own pull request, with the file, the line and the kind. Where the changed files cannot be listed the job scans the whole repository as it does today. A test drives the scan's entry point over a fixture repository for a hit in a changed file, a hit only in an unchanged file (not reported) and an unreadable diff (everything scanned), and tests/ci-workflow.test.mjs pins the job to that entry point."
    check:
      command: "grep -q 'changed' tests/scan.test.mjs && ! grep -q 'run: node --test tests/scan.test.mjs$' .github/workflows/test.yml && node --test tests/ci-workflow.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "The workflow's comment on the scan step says what it scans and why that is enough, without the stale 'about 20 s'; docs/REVIEW.md or docs/BATCH.md, wherever the backlog-only CI path is described, says the same; the pull request body gives the backlog job's time before and after from real runs."
    check:
      command: "! grep -q 'about 20 s' .github/workflows/test.yml && grep -rq 'changed files' docs/REVIEW.md docs/BATCH.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: .github/workflows/test.yml }
    - { kind: path, ref: tests/scan.test.mjs }
    - { kind: path, ref: plugin/lib/generality.mjs }
    - { kind: path, ref: tests/ci-workflow.test.mjs }
    - { kind: path, ref: docs/research/lean-mint-path.md }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1, AC2] }
    - { kind: path, ref: tests/scan.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/ci-workflow.test.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/REVIEW.md, ac: [AC2] }
  effects:
    writes: [".github/workflows/test.yml", "tests/scan.test.mjs", "tests/ci-workflow.test.mjs", "tests/fixtures/review-coverage-extra/scan-changed-files.json", "plugin/lib/generality.mjs", "docs/REVIEW.md", "docs/BATCH.md"]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a21bb0-e2ae-7ec1-90c1-49d3f8e1d1e9, usage: { input: 98399, cache_read: 3610880, output: 19824 }, context_pct: 45.7 }
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: the tier hint said standard beside a high consequence (it writes .github/workflows/test.yml); it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Nothing else was changed. Every non-suite check was run at this head and fails today, as it should.

A backlog-only pull request adds or edits task files. Its CI is one job, `backlog`, and most of that job is a scan
of every file in the repository for names, home folders and secrets, to judge a change that touches one file.

Source: EN-MWYA6U6MHA3B (docs/research/lean-mint-path.md, Evidence and Recommendation 4). Minted as found work by
that task's session. It is independent of the lean mint command.

## Evidence

- Run 45920407615 (pull request #1568, 2026-11-27), the `backlog` job's steps: checkout 5 s, `npm ci` 1 s,
  `backlog lint` 2 s, "generality and secret scan" **138 s**, "doc-to-task integrity" 10 s. The scan is 85% of a
  162 s job. The step's comment says "about 20 s".
- The repository holds 3,806 text files, 179.5 MB, and the five largest are research data of 8 to 22 MB each under
  docs/research/ and experiments/. Scanned in one process with one shared scanner (`createTextScanner`) the whole
  repository took 212 s on a loaded laptop, so the time is the volume of text, not the scanner's set-up per file.
- `scanText` on one task file takes about 15 ms.
- The scan judges each file on its own text: tests/scan.test.mjs loops over `files()` and calls `scanText(text)`,
  with no state across files and no allowlist by path. So where the base already passed, scanning the changed
  files gives the same verdict.
- The base has always passed: tests/scan.test.mjs is in the pre-screen floor (`PRESCREEN_FLOOR` in
  ops/test_affected.mjs), so every pull request that is not backlog-only runs the whole scan, and a change to the
  scanner or its denylist is never backlog-only.
- About 40 `chore/mint-*` pull requests merged in the last four weeks, and REFRESH, seedling and unblock landings
  take the same path. Each spends more than two minutes on this step.

## What to build

Give the scan an entry point that takes a list of files (the scan test with the list in its environment, or a
small command beside plugin/lib/generality.mjs: the builder's choice) and have the `backlog` job pass it the
changed files. The `scope` job already lists them for the backlog-only decision
(`git diff --name-only --no-renames "$BASE...$HEAD"` on a pull request, and the push forms beside it); use the same
list rather than a second diff with different rules. Keep `node --test tests/scan.test.mjs` unchanged in the matrix
and the pre-screen: the whole-repository scan stays the suite's.

## Edge cases

- The list cannot be read, or is empty: scan the whole repository. Never skip the scan.
- A deleted file is in the list: skip it, as the scan test skips a working-tree deletion.
- A renamed file: `--no-renames` lists the old and the new path; the new one is scanned.
- `main` itself fails the whole scan (a hit that reached it some other way): the backlog-only job no longer
  reports it. The push run of the change that brought it does, and the next pull request that is not backlog-only
  does. Say so in the workflow comment.
- `validateTip` in chain/base-verdict.mjs runs `tests/scan.test.mjs` on a pinned tip for the reader's backlog-only
  proof. Leave it as it is unless the same entry point fits with no change to what it proves; if it is left, say
  so in the pull request.
- The test "a backlog-only change still runs the generality and secret scan" in tests/ci-workflow.test.mjs exists
  because a task file naming a home folder once merged green and turned the next unrelated pull request red
  (2026-10-15). Keep what it protects: assert the job still scans every changed file with the same scanner.

## Tests that prove it

A test of the new entry point over a temporary git repository with a probe denylist, as tests/scan.test.mjs
already builds one: a hit in a listed file fails with file, line and kind; a hit in a file not listed is not
reported; an unreadable or empty list scans everything. tests/ci-workflow.test.mjs pins the `backlog` job's step
to that entry point and to the scope job's file list. `.github/workflows/test.yml` changes make the pull request
fall open to the three Ubuntu shards (AGENTS.md), so expect a full run.

## Decisions carried from EN-MWYA6U6MHA3B

Operator decision (2026-11-27): Spike first: an RS task that settles the open questions and then mints the build tasks, rather than building the command now.

Operator decision (2026-11-27): Session's push grant is enough: outside yolo the lean command pushes and opens the pull request without a separate consent prompt, and merges only under yolo or a standing grant.

Agent decision (2026-11-27, yolo): this is its own task, apart from the lean mint command. Why: it shortens every backlog-only pull request whichever way the task was minted, and it changes the CI workflow, which the command does not. Alternatives: fold it into NF-MWYB9589QOU9 (rejected: a workflow change makes that pull request fall open to the full matrix and mixes two risks); leave it as a note in the report (rejected: a measured two minutes on every backlog-only pull request is work, not an observation).

## Implementation decision

Agent decision (2026-11-27, yolo): pass scope's bounded JSON file list to the existing scan test through ORBIT_SCAN_FILES. Why: both paths keep scanText and its diagnostics, and unusable input falls back to the existing full scan. Alternatives: add a separate scanner command (rejected: duplicates file reading and reporting); recompute the diff in the backlog job (rejected: can diverge from the classification).
