---
id: T-MW4MLJLORRO9
title: "Pre-screen pull requests: ci-ok on a PR is affected tests plus a ten-test floor on one Ubuntu runner"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW1HX4QKAQR4
  - T-MW4MLJD5LE74
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "test.yml on pull_request runs one `prescreen` job: the files `orbit test affected` selects for the diff, every changed test file, and the floor (the four scanners, backlog-lint, scan, env-isolation, operator-docs, backlog-cli, harnesses), bounded at 10 minutes; an unmapped runtime file falls open to the full three-shard Linux matrix; ci-ok on a pull request passes on the pre-screen. Pinned by parsing the workflow in a test."
    check:
      command: test -f tests/ci-prescreen.test.mjs && node --test tests/ci-prescreen.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: AGENTS.md step 2 and docs/REVIEW.md describe the pull-request pre-screen and where the full suite runs instead.
    check:
      command: grep -q 'pre-screen' AGENTS.md && grep -q 'pre-screen' docs/REVIEW.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.749859, session: 07a5d1c5-d514-446d-9a72-1cdedae74a1b, usage: { input: 36, cache_creation: 162467, cache_read: 2203097, output: 50468 }, context_pct: 17.8 }
---

**Why.** A full PR run costs $1.22 median ($1.39 p90) at 272 test files and runs on every push to every PR. The
options report replayed 120 red PR runs: selection with today's map plus the ten-test floor catches 97 (miss rate
8.5% excluding macOS-only failures, about 2% real defects), falls open on 0 of 585 merged code PRs, and costs about
$0.06 per PR run. Lever 3 of the report; §4 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** In `.github/workflows/test.yml`, on `pull_request` only: a `prescreen` job on one `ubuntu-latest` runner runs
`node ops/test_affected.mjs` for the PR's diff against its base, unions the floor list and changed test files, and runs
them with `node --test` (10-minute bound). If selection prints `unmapped <file>` for a runtime file, run the full Linux
matrix instead (fail open, never macOS). `ci-ok` on a pull request requires `prescreen` (or the fall-open matrix) and the
backlog lane; the full Linux matrix keeps running on `push: main`, `merge_group`, and later `land/**` (EN-2).
Keep the floor in one constant that tests import. CHANGELOG line (adopter-visible: PR checks change).

**Inputs.** `ops/test_affected.mjs` (with T-MW1HX4QKAQR4's scanner fix landed first), `tests/fixtures/review-coverage*.json`.
**Writes.** `.github/workflows/test.yml`, `tests/ci-prescreen.test.mjs`, `AGENTS.md`, `docs/REVIEW.md`, CHANGELOG.

**Boundaries.** macOS placement is the next task; do not change the macOS job here beyond what ci-ok needs.

Agent decision (2026-11-06, yolo): a pull request that changes `.github/workflows/test.yml` falls open to the matrix, beyond the unmapped-file rule the task names. Why: a change to the gate should not be judged only by itself, and it gives this task's own suite-green criterion a whole-suite run. Alternatives: select only the workflow's tests (rejected: a broken gate could pass its own narrower run); mark the criterion from the main push (rejected: it needs an evidence step after merge).
Agent decision (2026-11-06, yolo): a selection over `PRESCREEN_MAX_FILES` (100) falls open. Why: one runner has a 10-minute bound, and a selection too wide to finish would fail every push with no fix the author could make. Alternatives: no cap (rejected: that wedge); a bound from `tests/fixtures/ci-timings.json` (rejected: it holds 111 of 272 files).
Agent decision (2026-11-06, yolo): the acceptance audit stays on Ubuntu shard 1, so a pre-screened pull request is audited on its merge commit's push run. Why: the pre-screen has no full-suite job to name, so every suite-green criterion would read as uncovered, and nothing gates on the record. Alternatives: run it in the pre-screen without suite evidence (rejected: false not-accepted rows, inside the 10-minute bound); name the pre-screen as suite evidence (rejected: it is not).
Agent decision (2026-11-06, yolo): `test-macos` and `MACOS_ON_PR` stay as they are, so ci-ok on a pull request requires the pre-screen plus macOS until T-MW4MLJPKIKXI moves it. Why: the task's boundary leaves macOS placement to that task, and "never macOS" means fall-open adds none. Alternatives: skip macOS on a pre-screened run now (rejected: that is the next task's change); run macOS only on the pre-screen path (rejected: the same, and it adds a third placement).
