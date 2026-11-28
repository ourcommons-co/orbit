Configuration C1 — installed revision `1dcad5e43b0637315e8c48111ffe283459426f83`; workflow blob `72d630fd8e6f54acc06bdc081dbd7cdc56f81979`.

# CH-MVBT0995Y5FA — Ubuntu needrestart suspension

This is one manual task/PR observation under C1, not a fixed-runner benchmark or
proof of the runbook's under-five-minute delivery gate. C1 starts when
PR #397 merges. The installed
revision was read live and is newer than the runbook's C0 snapshot `9346fbb`;
this task performs no installed-copy update. Do not pool C0 and C1 observations.

## Revisions and ownership

- Base: `1dcad5e43b0637315e8c48111ffe283459426f83`, matching origin/main at start.
- Implementation: `ffd55ca2c980bff2d9a07bf19d740a056c63a118`.
- Hosted tested merge ref: `f282fcc950019c0445a3158be35a07664675b210` (not the PR head).
- Sole matching dispatched worktree/branch; no open PRs or live batch claims at start.
- Scope remains the install command/comment, parsed-workflow regression and BATCH sentence;
  evidence and task closure are subsequent docs/backlog changes only.
- Socrates S1's design and the runbook row 6a sequence remain unchanged.

## Hosted setup measurement

Source: the GitHub jobs API and downloaded job logs from successful
run 38999794396.
Retrieve sources with `gh api repos/{owner}/{repo}/actions/runs/38999794396/jobs`
and `gh api repos/{owner}/{repo}/actions/jobs/<job-id>/logs`.
Both runners report image `ubuntu-24.04`, version `20261012.334.1`, Node `v22.23.3`.
Step durations below are completed_at minus started_at, with API second precision.
The two historical runs' job timestamps were also re-read from the jobs API.

| Run / configuration | Shard 1 install | Shard 2 install |
|---|---:|---:|
| 38900338064 / before | 104 s | 106 s |
| 38993638581 / C0 (#6) | 105 s | 106 s |
| 38999794396 / C1 candidate | **13 s** | **15 s** |
| Saving versus 38900338064 | 91 s | 91 s |
| Saving versus 38993638581 | 92 s | 91 s |

- Shard 1, job 117300129326:
  install 2026-10-17T03:42:29Z–03:42:42Z; whole job 604 s; functional shard 549 s.
- Shard 2, job 117300129297:
  install 2026-10-17T03:42:30Z–03:42:45Z; whole job 518 s; functional shard 495 s.
- Both jobs started at 03:42:24Z. Run created/started 03:42:12Z; successful run
  updated 03:52:33Z. ci-ok passed. This run remains over five minutes overall;
  removing setup delay is not a claim that the delivery gate is met.

The exact observable appears at line 262 of each downloaded job log:

```text
shard 1: 2026-10-17T03:42:41.2042530Z packages have been installed but needrestart is suspended
shard 2: 2026-10-17T03:42:44.2448688Z packages have been installed but needrestart is suspended
```

Neither log contains `Restarting services` or `php8.3-fpm.service`. Neither step
exceeded 60 s, so the task's slow-step fallback/diagnosis was not triggered.
For context, apt update ran from the command group to its first completed
`Reading package lists` at approximately 4.7 s / 7.6 s; package fetch was logged
as 5767 kB in 0 s on both runners. AppArmor setup occurred at 03:42:38.190 /
03:42:41.847, then triggers completed and the hook printed suspension. The
unchanged profile reload followed. The observed saving is 91–92 seconds per
shard relative to these two historical runs, not an assumed fixed 90 seconds.

## Confinement evidence (AC2)

`tests/design-map-mcp.test.mjs` is byte-for-byte unchanged. Shard 1 job
117300129326 reports its `CI_TIMING` at 03:43:47.6909065Z with
`duration_ms: 6815.345209` and `success: true`.
All 51 local test names were matched exactly to successful, non-skipped hosted
`ok` rows in that file's results (numbers 182–232). In particular:

- 17 names begin `confined `; all 17 are `ok`.
- 22 names contain `confined `, including the five additional failure/cleanup/reranker
  cases; all 22 are `ok`.
- `ok 220 - unsupported confinement platform fails closed` is present.

These explicit counting rules replace the task's historical shorthand of 19;
no test was removed, renamed, skipped or changed to produce this count. Another
file's `confined adoption artifact` result is excluded from this file's count.
Local macOS Seatbelt verification passed the same 51 names with zero skips.

The full Ubuntu shard totals were 1,033 pass / 5 skip / 0 fail and
1,292 pass / 0 skip / 0 fail. The existing five skips are three AppleScript/deck
cases and two fzf cases (fzf absent on the runner), not confinement cases.
They remain visible and were not introduced by this task.

## Local validation

macOS 26.3, Node v26.3.0, ShellCheck 0.11.0:

- RED on parent workflow: `node --test tests/ci-workflow.test.mjs` returned 1,
  20 pass and one expected failure for the absent suspension prefix. A focused
  run independently showed that exact assertion failure before implementation.
- Fast workflow/scan/review-inventory checks: 24/24 pass; backlog lint: pass.
- `node --test tests/design-map-mcp.test.mjs`: 51/51 pass, no skips, 15.562 s.
- AC3's grep: exit 0. The extracted setup script passed ShellCheck at warning severity.
- `orbit load run --priority side -- npm test`: exit 0, **2,330/2,330 pass**,
  no skips, 723.061 s. This was the single local full-suite attempt, on the
  implementation diff subsequently committed unchanged as `ffd55ca`.
- Installed slot acquired at epoch-ms 1792207758154, released 1792208481563;
  request/start was 1792207758153 (1 ms acquisition wait). No competing holder.
- Independent read-only implementation review: no findings.
- The first evidence-file scan rejected repository-specific GitHub URL names;
  those links were replaced with portable gh/API references before publication.
  This docs-only correction did not change the implementation or rerun the suite.

The evidence/closure revision changes only docs and backlog; it does not require
another local full suite under this task's explicit plan. Its required hosted
checks must still finish before merge.

## Acceptance audit, final checks and merge record

The first run's downloaded `acceptance-evidence` artifact has `records: []`:
this task was deliberately still open for the hosted inspection. **Task acceptance
audit coverage is missing on that first revision**, not accepted by inference.
Its requested base/head and actual tested revision are recorded above.

The closure revision's audit artifact and ci-ok must be inspected after its
second PR run. AC1–AC4 execute there; AC5 is covered by the suite dependency and
requires the successful all-shard ci-ok. The audit commands do not independently
verify timing, log interpretation, local Seatbelt behavior or the future merge
instant; those remain the explicit review evidence here and in the PR completion
record. An AC4 file/grep pass alone is not proof of those substantive claims.

**Merge time:** pending at this pre-merge evidence commit; the authoritative
value is `merged_at` from `gh api repos/{owner}/{repo}/pulls/397`.
The actual UTC timestamp, merge SHA, final head/run, required-check results and
acceptance-audit disposition will be transcribed into the PR description's
completion record after they exist. They cannot honestly be placed in the
commit that must precede its own merge. This is an explicit metadata-location
limitation, not a fabricated merge timestamp or an unreported coverage claim.

## Decision and rollback

The suspension worked, so NEEDRESTART_MODE=l was not needed. Keep every package,
apt update and AppArmor reload as before. Revert only the env prefix/comment to
restore prior setup behavior. No orbit update or activation checkpoint follows.
Found work: none. Lesson: none.
