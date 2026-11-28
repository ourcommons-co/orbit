---
id: EN-MWYB7VFH1BHX
title: Scan changed task files for generality in backlog lint when the project asks
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "With `backlog.generalityScan` true, `backlog lint` fails on a changed or new task file that holds a denylisted name, a home folder that names someone or a secret, naming the file, the line and the kind and never the matched word; a task file unchanged against `origin/<base>` is not scanned; with the key absent or false lint reports nothing new. tests/backlog-lint.test.mjs drives `lint` over a fixture repository with a probe denylist for each case, the unreadable-base case included. plugin/lib/config.mjs accepts the key as a boolean and refuses any other value, which tests/config.test.mjs proves."
    check:
      command: "grep -q 'generalityScan' tests/backlog-lint.test.mjs && grep -q 'generalityScan' tests/config.test.mjs && node --test tests/backlog-lint.test.mjs tests/config.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Orbit's own .orbit/config.json sets `backlog.generalityScan` to true, so every mint in this repository is scanned by the lint each mint path already runs."
    check:
      command: "node -e \"process.exit(require('./.orbit/config.json').backlog.generalityScan === true ? 0 : 1)\""
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md's key table documents `backlog.generalityScan` (default off, what it scans, what a hit prints, that the denylist is Orbit's), and changelog.d/en-mwyb7vfh1bhx.md says the key exists and is off unless set."
    check:
      command: "grep -q 'backlog.generalityScan' docs/CONFIG.md && test -f changelog.d/en-mwyb7vfh1bhx.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: plugin/lib/generality.mjs }
    - { kind: path, ref: docs/research/lean-mint-path.md }
  outputs:
    - { kind: path, ref: ops/backlog_cli.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/lib/config.mjs, ac: [AC1] }
    - { kind: path, ref: tests/backlog-lint.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/config.test.mjs, ac: [AC1] }
    - { kind: path, ref: .orbit/config.json, ac: [AC2] }
    - { kind: doc, ref: docs/CONFIG.md, ac: [AC3] }
    - { kind: path, ref: changelog.d/en-mwyb7vfh1bhx.md, ac: [AC3] }
  effects:
    writes: ["ops/backlog_cli.mjs", "plugin/lib/config.mjs", "tests/backlog-lint.test.mjs", "tests/config.test.mjs", ".orbit/config.json", "docs/CONFIG.md", "changelog.d/en-mwyb7vfh1bhx.md"]
    changes: [backlog-schema, config-schema]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a21bae-8e64-7763-a79c-b0ece6896156, usage: { input: 65352, cache_read: 808320, output: 7153 }, context_pct: 31.5 }
---

## Review note (2026-11-27, checked at the head after #1584)

Routing fields only. The spec said low, but it writes plugin/lib/config.mjs (on the Router's medium severity
list) and `.orbit/config.json` (on the high one): it is now `consequence: high` with a frontier tier hint.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Its three non-suite checks fail today. NF-MWYB9589QOU9 waits on this task.

`orbit backlog lint` checks a task file's structure and never its text for generality. Orbit's repository must name
no project, person, home folder or secret, and the only check for that is tests/scan.test.mjs, which runs in CI. So a
mint that names an adopting project passes every local check and fails its pull request.

Source: EN-MWYA6U6MHA3B (docs/research/lean-mint-path.md, decision c). Minted as found work by that task's session.

## Evidence

- Pull request #1568 (T-MWY9KF0B9GJ4, 2026-11-27): run 45919348598 failed at the backlog job's "generality and
  secret scan" on three lines. The fix was rewording; the round cost 11 minutes. Replayed on the first pushed
  version of the file, `scanText` (plugin/lib/generality.mjs) reports the three hits in 13 ms.
- BF-MWEN652B2DJD records the same failure for a seedling's tasks on 2026-11-13.
- Every mint path runs lint (the orbit-mint skill, step 8): Ops MINT, a seedling's landing
  (ops/seedling_land.mjs `perform`), found work in an execution pull request. A scan in lint covers them all.
- `scanText` over one task file takes about 15 ms; over all 523 live task files with one scanner
  (`createTextScanner`), 5.2 s. Lint itself takes 2.4 s. So scan what changed, not everything.

## What to build

A config key, `backlog.generalityScan` (boolean, default false). When true, `lint` in ops/backlog_cli.mjs runs
`createTextScanner()` from plugin/lib/generality.mjs over each task file under the backlog folder that is new,
untracked or differs from `origin/<base>`, and adds one error per hit: `<file>:<line>: <kind>`. The word is never
printed (the scanner's own rule: "Diagnostics never echo a match").

`validate` in plugin/lib/config.mjs refuses an unknown `backlog` key today (it lists `dir`, `cli`, `operator`,
`liveIndex`, `specBlock` and `requireSpec`), so add the key there as a boolean, as `backlog.requireSpec` is.

Set the key in Orbit's own .orbit/config.json. It is off by default because the denylist is Orbit's: an adopter's
tasks name the adopter's own project on purpose.

## Edge cases

- `origin/<base>` cannot be read (no remote, a shallow clone): scan every task file. Slower, never silent.
- An archived task that moves between the live folder and the archive counts as changed and is scanned; every
  file on `main` already passes the whole-repository scan, so this reports nothing new.
- `lint --json` carries the same errors as the text form.
- The key is read from the project config of the checkout lint runs in, as `backlog.requireSpec` is.
- tests/scan.test.mjs and the backlog job in .github/workflows/test.yml stay as they are: CI remains the gate.

## Tests that prove it

In tests/backlog-lint.test.mjs, over a temporary git repository with an `origin/<base>` ref: a new task file with a
probe denylisted word fails with its file, line and kind and without the word; the same file with the key off
passes; a task already on the base with the same word is not reported; a home folder and a secret shape are each
reported; with no `origin/<base>` every file is scanned. Pass a probe denylist as tests/scan.test.mjs does, so the
test names nobody.

## Decisions carried from EN-MWYA6U6MHA3B

Operator decision (2026-11-27): Spike first: an RS task that settles the open questions and then mints the build tasks, rather than building the command now.

Operator decision (2026-11-27): Session's push grant is enough: outside yolo the lean command pushes and opens the pull request without a separate consent prompt, and merges only under yolo or a standing grant.

Agent decision (2026-11-27, yolo): the scan goes in `orbit backlog lint` behind an opt-in key, not only in the lean mint command's preflight. Why: every mint path runs lint, and a seedling hit the same failure on 2026-11-13. Alternatives: scan only in the lean command (rejected: Ops MINT, seedlings and found work would still spend a CI round on it); scan in lint for every project (rejected: the denylist is Orbit's, and an adopter's tasks name its own project).

## Implementation decision

Agent decision (2026-11-27, yolo): Select tasks with a direct working-tree diff against the configured remote base plus untracked paths, with rename detection disabled and a full task scan on selection failure. Why: this covers staged, unstaged, committed and archive moves while keeping ordinary lint incremental. Alternatives: compare only HEAD (rejected: misses work before commit); use the merge base (rejected: the contract is comparison with origin/base and missing history must scan all tasks).

Local criteria AC1–AC3 pass. Proposed closure is conditional on the final PR head's ci-ok; AC4 remains unmarked pending CI.
