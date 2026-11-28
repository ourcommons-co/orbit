---
id: CH-MVBT0995Y5FA
title: Ubuntu CI setup suspends needrestart so the apparmor upgrade no longer waits 90 s on a php-fpm restart timeout; confinement unchanged
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In .github/workflows/test.yml the 'install Linux encoder confinement runtime' step runs its apt-get install with NEEDRESTART_SUSPEND set non-empty in the command's own environment (sudo env NEEDRESTART_SUSPEND=1 apt-get install ...), still installs bubblewrap, python3-venv, apparmor-profiles, shellcheck and zsh, keeps apt-get update before it, and still runs apparmor_parser -r on the bwrap-userns-restrict profile after it. tests/ci-workflow.test.mjs pins all of that from the parsed workflow and fails on the parent commit; the extracted step passes shellcheck -S warning as the existing workflow test already requires."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Confinement behaviour is unchanged: every 'confined ...' test and 'unsupported confinement platform fails closed' in tests/design-map-mcp.test.mjs passes unedited, locally under Seatbelt and, in this task's pull request run, under bubblewrap on the Ubuntu shard that runs that file (19 such tests were 'ok' on shard 1 of run 38900338064). Review item for the hosted half: the evidence record names the shard job id and the count of 'ok' confined tests read from its log."
    check:
      command: node --test tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md 'CI concurrency budget' says the Ubuntu setup suspends needrestart during the apt install and why: on the hosted ubuntu-24.04 image the apparmor upgrade makes needrestart restart php8.3-fpm, which times out after 90 s; nothing the suite uses is restarted, and the step reloads the bwrap profile itself."
    check:
      command: grep -q 'needrestart' docs/BATCH.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "Review item: docs/plans/validation-delivery/ci-evidence/CH-MVBT0995Y5FA.md opens with its configuration line (C1, the installed revision, the workflow blob id) and records, from the GitHub jobs API and the step logs of this task's pull request run, the install step's duration on both Ubuntu shards after the change beside the before figures (runs 38900338064: 104 s and 106 s; 38993638581: 105 s and 106 s), the 'needrestart is suspended' line, the confined-test count, and the merge time. If either shard's step exceeds 60 s the record carries a diagnosis that separates the needrestart timeout (present or absent in the log) from apt-get update, package download, unpack and trigger time, and states the observed saving as measured, whatever it is. The pull request is merged only after this inspection is written."
    check:
      command: test -s docs/plans/validation-delivery/ci-evidence/CH-MVBT0995Y5FA.md && grep -q '38993638581' docs/plans/validation-delivery/ci-evidence/CH-MVBT0995Y5FA.md && grep -q 'C1' docs/plans/validation-delivery/ci-evidence/CH-MVBT0995Y5FA.md
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: The whole suite passes on the final revision, once, through the installed slot (orbit load run --priority side -- npm test).
    check:
      command: npm test
      expected_exit: 0
---

**Prime directive: faster accepted delivery with quality preserved. This change must not alter what the suite tests.**

Validation delivery runbook row 6a (docs/plans/validation-delivery/RUNBOOK.md): dispatched alone between #6 and #7,
so the fixture tasks #7–#13 all observe one hosted configuration. It is a CI setup change, not a fixture fix.

## Why

Every Ubuntu CI job spends 104–114 s in the step "install Linux encoder confinement runtime" before any test runs,
on both shards, so it sits on the critical path of every pull request's `ci-ok` twice. The step logs of every
inspected job show the same shape (runs 38894259117 and 38900338064, jobs 116950881084, 116950881069,
116970797365, 116970797258; the same in #6's run 38993638581):

| Phase | Duration | Log evidence |
|---|---:|---|
| `apt-get update` | 4–10 s | `Hit:`/`Get:` lines to "Reading package lists" |
| fetch, unpack, set up (`apparmor-profiles bubblewrap zsh zsh-common` new; `apparmor libapparmor1` upgraded; 12.4 MB + 5.8 MB) | 9–13 s | "Fetched ... in 2s", "Unpacking", "Setting up" |
| triggers (man-db skipped, debianutils, libc-bin) | about 1.5 s | "Processing triggers" |
| **needrestart: "Restarting services..." then `systemctl restart php8.3-fpm.service`** | **90.1 s** | job 116970797365 log lines 264–267: 12:25:28.93 → 12:26:59.06 "Job for php8.3-fpm.service failed because a timeout was exceeded" |
| `apparmor_parser -r` | under 1 s | step end |

`shellcheck` and `python3-venv` are already on the image ("already the newest version"); only bubblewrap, zsh and
apparmor-profiles are new, and the apparmor upgrade is what makes needrestart scan and restart services. Nothing
the suite uses is restarted: apparmor's own postinst reloads profiles during "Setting up", the workflow then runs
`apparmor_parser -r` for `bwrap-userns-restrict` itself, and the confined-encoder tests (`tests/design-map-mcp.test.mjs`,
19 `confined ...` cases) passed in every inspected run.

Queueing was 1–6 s per job across twelve runs, so the step is the largest fixed cost on the hosted path that is not
test execution. The analysis is in the configured ideas directory, folder `rs-mva7-prelim-2026-10-17/`
(REPORT.corrected.md §9, PROPOSAL.md §10); this task carries the facts it needs.

## Mechanism (read from the needrestart source, 2026-10-17)

- The apt hook `/usr/lib/needrestart/apt-pinvoke` (upstream `ex/apt/apt-pinvoke`, run by
  `/etc/apt/apt.conf.d/99needrestart` as a `DPkg::Post-Invoke`) exits before running needrestart when
  `NEEDRESTART_SUSPEND` is non-empty, printing `packages have been installed but needrestart is suspended`.
  That line is the observable: it must appear in the step log after the change.
- Separately, the `needrestart` script reads `NEEDRESTART_MODE` after its config file and only when `-r` was not
  given (`-r` beats the variable, which beats the config), so `NEEDRESTART_MODE=l` is the fallback if suspension
  does not take: it lists and restarts nothing but still scans.
- The hook runs in apt's environment, so the variable must reach `apt-get` itself through sudo:
  `sudo env NEEDRESTART_SUSPEND=1 apt-get install -y ...`. This does not depend on sudoers' environment policy.

**The 90 s saving is a hypothesis until this task's pull request run shows the step time.** The expected step
duration is 15–25 s (update, fetch, unpack, set up, triggers, profile reload).

## Plan

1. Red: extend `tests/ci-workflow.test.mjs` (it already finds the install step by its `apt-get install ... shellcheck`
   text and asserts `zsh`) to assert the `NEEDRESTART_SUSPEND` prefix on the install command, the unchanged package
   list, `apt-get update` before it and `apparmor_parser -r ... bwrap-userns-restrict` after it. Confirm it fails on
   the parent commit.
2. Change only that step: `sudo env NEEDRESTART_SUSPEND=1 apt-get install -y bubblewrap python3-venv apparmor-profiles shellcheck zsh`.
   Keep `sudo apt-get update` and the `apparmor_parser` line as they are. Add one comment line naming the reason.
3. One sentence in docs/BATCH.md "CI concurrency budget" (AC3).
4. Fast checks (`node --test tests/ci-workflow.test.mjs tests/scan.test.mjs tests/review-inventory.test.mjs`,
   `node ops/backlog_cli.mjs lint`), then the one slot suite (AC5), then push and open the pull request.
5. **Do not enable auto-merge yet.** Wait with `gh pr checks <n> --watch --interval 60 --fail-fast`. Then read, from
   the jobs API and the step logs of the run: the install step's duration on both shards; the suspended line; the
   `confined ...` test results on the shard that ran `tests/design-map-mcp.test.mjs`. Write
   `docs/plans/validation-delivery/ci-evidence/CH-MVBT0995Y5FA.md` (AC4), mark the criteria, archive the task, commit
   (docs and backlog only; the implementation revision is unchanged, so no second suite), push, and merge.
6. If a shard's step exceeds 60 s: diagnose from the step log before merging. Is the needrestart timeout gone (no
   "Restarting services" / php8.3-fpm lines; the suspended line present)? Then the remaining time is apt-get update,
   download ("Fetched ... in Ns"), unpack/set-up or triggers, and the record says which and how long. Is the timeout
   still there? Then suspension did not reach the hook: record it, try the `NEEDRESTART_MODE=l` fallback in a fix-up
   commit (which needs its own slot suite and pull request run), and if that fails too, revert the step in the same
   pull request and close the task with the finding. Never force a success conclusion; the observed figures are the
   result.

## Configuration record

This task starts configuration **C1** for the runbook's measurements: C0 is the post-checkpoint-B configuration
(#6 ran under it: installed `9346fbb`, workflow as of `fa61d73`). The evidence record's first line names C1, the
installed revision and the workflow blob (`git rev-parse <merge>:.github/workflows/test.yml`). Later adopted
changes affecting validation each start a new id; measurements are reported per id and never pooled across ids.

## Rollback

Remove the `env NEEDRESTART_SUSPEND=1` prefix (and the fallback variable if used); nothing else depends on it, and
the step returns to its previous form and duration. No installed-copy change is involved: the workflow runs on
GitHub, so no `orbit update` and no activation checkpoint follow this task.

## Not in scope

Shard balancing or the timings fixture, test-file concurrency, macOS placement, apt caching or version pinning
(archives drop superseded versions, so pins would need a mirror and a fallback), and dropping `shellcheck` or
`python3-venv` from the list (already on the image; harmless to keep). Those are separate decisions in the runbook.

## Decisions

Agent decision (2026-10-17, yolo): suspend needrestart with NEEDRESTART_SUSPEND=1 passed through sudo env, with NEEDRESTART_MODE=l as the recorded fallback. Why: the apt hook exits before needrestart runs and prints a fixed line the worker can verify in the step log. Alternatives: NEEDRESTART_MODE=l first (rejected: still scans, and depends on config precedence rather than a hook exit); deleting the apt hook file in the step (rejected: edits image state outside the step's declared packages and leaves no log line to verify).

Agent decision (2026-10-17, yolo): the worker merges only after inspecting the hosted step timings, the suspended line and the confinement results, instead of enabling auto-merge at once. Why: the measurement is the point of the task, and a merge before inspection would land an unverified hypothesis. Alternatives: auto-merge at once as the landing rule says (rejected: the inspection is the acceptance evidence); an operator-gated merge (rejected: routes a routine inspection to the operator).

Agent decision (2026-10-17, yolo): record the pre-merge hosted inspection in the evidence file and the actual merge timestamp and final audit in PR #397's completion record. Why: the evidence commit must precede its own merge, so it cannot contain that future timestamp; the evidence file links the authoritative merged_at field and explicitly states the limitation. Alternatives: invent a predicted merge time (rejected: it is not observed evidence); open another docs-only PR solely to copy the timestamp (rejected: adds a separate delivery run without changing the measured implementation).
