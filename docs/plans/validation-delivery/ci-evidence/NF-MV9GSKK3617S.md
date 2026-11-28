# NF-MV9GSKK3617S validation evidence

Manual dispatch #5, based on merged commit `034d31ea2130300fec0385a59aefbddc8504e28b` (PR #392).
Only this task is implemented. All timestamps are UTC on 2026-10-16.

## Readiness and scope

The dispatched worktree was cut at `82291d9` (PR #391) while PR #392 was still open with auto-merge enabled.
No code was written until #392 had merged (`034d31e`, 11:44) and its main run `38895755822` had completed:
`test-macos` 11:44:33 to 11:51:58 and `ci-ok` at 11:52:04, both read from GitHub's job list rather than from
the installed base-verdict, as the runbook requires while the installed copy is older. The branch was then
fast-forwarded onto `034d31e`. The base `82291d9` used for read-only preparation had its own complete platform
evidence (main run `38875867314`: tree-equal plus `test-macos`, both successful). The live task was TODO with
no claim, open PR or second worktree; `ready` reported ready. The capacity check returned fit (load 1.57 on
eight cores, normal memory pressure). The installed copy, rulesets and runners were not changed.

S1 remains satisfied by [the recorded critique](../SOCRATES-S1.md). The implementation keeps the reviewed
audit semantics (non-gating, revision-bound, suite never re-run, aggregate as a dependency) and does not reopen
a design gate; the three agent decisions below are recorded in the task file.

## Implementation and decisions

Changed `ops/acceptance_evidence.mjs` (new), `.github/workflows/test.yml`, `tests/acceptance-evidence.test.mjs`
(new), `tests/ci-workflow.test.mjs`, `tests/fixtures/review-coverage.json`, `docs/BATCH.md`, `docs/REVIEW.md`,
`docs/research/acceptance-evidence.md`, `.gitignore` and this task's backlog record.

- The script finds task files added under `backlog/archive/` between base and head (`--no-renames`, so a move
  out of `backlog/` is an addition), reads each DONE task through `show <id> --json`, runs each check through
  `sh -c` in its own process group with a 120-second timeout, and writes one self-contained record per task
  with `tested_rev` taken from the checkout and the requested base and head recorded separately.
- A full-suite criterion (`npm test`, or `env -u NAME…` prefixes only) is `covered` only when the step's suite
  evidence names a job on the same revision with an aggregate for its shard and each unset variable is unset
  in the environment; otherwise `uncovered` with the reason. Any other command that runs the suite is
  `uncovered` and not executed. Quoted mentions are ordinary checks.
- The workflow step runs on Ubuntu shard 1 after the functional suite, with no `continue-on-error` and no
  `if: failure()`; the script exits 0 on criterion results and 2 on its own failure. The record is uploaded as
  `acceptance-evidence`.

Agent decisions (2026-10-16, yolo), recorded verbatim in the task file: unrecognised full-suite forms are
uncovered and not executed; suite evidence comes from the step's flags and the step's own environment; one
JSON artefact with a records array, signed `ci` only on GitHub's runner.

Rollback: remove the two workflow steps, the script, its test and the inventory row; nothing else reads the
record yet.

## Validation ledger

- Before the final tests, a probe over the archive's real check commands and adversarial variants found four
  tokenizer gaps (a trailing `&` or `;` on the suite, a subshell or wrapper around it, a backslash-newline
  continuation, `2>&1` read as a background job); each was fixed and is now a case in the grammar test.
- A smoke audit over the merge that closed CH-MV9F0FMRN54S (`--base 82291d9~1 --head 82291d9`, checkout at
  `034d31e`) produced a truthful record in 47.8 s: AC1, AC2, AC3, AC5 executed and passing (three ~16 s test
  files and one grep), AC4 `npm test` covered as a dependency on `test` shard 1/2 and `ci-ok`, `tested_rev`
  `034d31e` with `tested_rev_is_head: false`, disposition accepted.
- The first test run found one slip in the test file itself (a task id passed where a revision belongs);
  fixed. No test or assertion was widened.
- The extracted workflow step script passes `shellcheck -S warning -s bash` (asserted inside the workflow
  test when shellcheck is present, as it is on the Ubuntu shards).

## Final targeted validation and review

| Check | Result | Duration |
|---|---|---|
| AC1: `node --test tests/acceptance-evidence.test.mjs` | 11 passed, zero failures | 16.5 s |
| AC2: `node --test tests/ci-workflow.test.mjs` | 20 passed, zero failures | ~19 s (with AC5 run) |
| AC3: required grep command | Exit 0 | — |
| AC5: `node --test tests/acceptance-evidence.test.mjs tests/ci-workflow.test.mjs` | 31 passed, zero failures | 19.2 s |
| `node --test tests/review-inventory.test.mjs tests/scan.test.mjs tests/operator-docs.test.mjs tests/static-safety.test.mjs` | 29 passed, zero failures | — |
| `node ops/backlog_cli.mjs lint` | ok: 315 task files | — |
| AC4: `orbit load run --priority side -- npm test` on `fa61d73` | 2327 passed, zero failures, skips or cancellations; one attempt | 686.5 s of tests; 12:12:02 to 12:23:30 wall (11 min 28 s), no slot wait |

## Measurement notes for RS-MVA7HZQGJ4PK

- Audit overhead, local: 47.8 s for a task with three test-file checks; a task whose checks are greps costs
  under a second plus one backlog CLI start per task (about 0.3 s). The hosted step time is in this PR's run.
- Coverage gaps the measurement must count as missing, not accepted: backlog-only runs (including boundary
  pull requests that only archive task files), tree-equal main pushes, and runs whose suite failed before
  the step. This task's own close lands in a run that has the step, so it should be the first audited unit.
- Attempts and waits: local suite attempts and durations are in the ledger above; hosted attempts, step
  timings and the macOS wait belong in the PR body after the run completes, to avoid a commit whose only
  purpose is to record its own CI run.

Lesson: none. The one invariant found (git reports an archive move as a rename) is a test case and a sentence
in docs/BATCH.md.
