---
id: NF-MUWD1EPKOHSO
title: Add orbit chain headroom and gate the pre-flight on device, quota and CI pressure
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      `orbit chain headroom [--json]` (chain/headroom.mjs) prints one reading per shared resource, each `null`
      with a `reason` when it cannot be read and never a guess: `memory` (on macOS the pressure level from
      `kern.memorystatus_vm_pressure_level`, 1 normal, 2 warn, 4 critical, and the reclaimable pages; on Linux a
      level derived from `MemAvailable` as a share of `MemTotal`), `cpu_idle_pct` (a short sample), `processes`
      (the user's process count and `kern.maxprocperuid` or the Linux equivalent), `github` (remaining, limit and
      reset of the core REST pool, through the sixty-second `gh` cache ops/tokens.mjs keeps), `claude` (the
      five-hour and weekly windows with their reset times, from the rate-limit cache ops/tokens.mjs reads) and
      `ci` (queued and in-progress workflow runs on the repository, through `gh run list`, cached sixty seconds).
      Every read goes through injectable readers, so tests/headroom.test.mjs runs on both platforms with fixture
      values and covers each `null` case.
    check: { command: node --test tests/headroom.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      `judgeHeadroom(readings, thresholds)` is pure and returns `{ block, warn }` in the pre-flight's shape: block
      on memory level 4, on any Claude window at or above its block percentage with a reset still ahead, and on
      processes at or above the block share of the limit; warn on memory level 2, CPU idle below the warn
      percentage, GitHub remaining below the warn share, any Claude window at or above its warn percentage, and
      CI queued plus in progress at or above the warn count; a `null` reading warns `headroom-unknown` and never
      blocks. Defaults: Claude windows block at 100 and warn at 80 percent; processes block at 50 percent of the
      limit; CPU idle warns below 10; GitHub warns below 20 percent remaining; CI warns at 4 queued or running
      (GitHub-hosted macOS runners allow five concurrent jobs below the Enterprise plan). A project overrides any
      threshold in `chain.headroom` (validated in plugin/lib/config.mjs). chain/ready.mjs gathers the readings and
      `judge` adds the verdicts with codes `headroom-memory`, `headroom-quota`, `headroom-processes`, `headroom-cpu`,
      `headroom-github`, `headroom-ci` and `headroom-unknown`; `orbit chain start` refuses on a block as it does
      today. tests/headroom.test.mjs covers every threshold at, above and below; tests/ready.test.mjs covers the
      verdict wiring with injected readings.
    check: { command: "node --test tests/headroom.test.mjs tests/ready.test.mjs tests/config.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: >-
      docs/BATCH.md's pre-flight section lists the headroom codes and what clears each, section 9 lists
      `orbit chain headroom`, docs/CONFIG.md lists `chain.headroom` with the defaults, bin/orbit routes the
      command, the Ops BATCH pane shows the headroom line beside the live runs, and the new file has rows in
      tests/fixtures/review-coverage.json and docs/REVIEW.md.
    check: { command: "grep -q 'headroom' docs/BATCH.md && grep -q 'chain.headroom' docs/CONFIG.md && grep -q 'headroom' bin/orbit", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

Three shared resources bound how many agents one machine can run under one account: the device's memory and
process table, the model allowance every session on the account draws on, and CI through the GitHub API pool
before the runners. No vendor publishes an admission rule, so the orchestrator has to measure headroom itself
(the planning session's report on agent fleet resource and CI limits, 2026-10-06). The report's firm points:
free memory and load average are the wrong signals on macOS (free memory under-reports reclaimable pages, load
average counts I/O-blocked threads), and the supported reading is the kernel's memory-pressure level; the
five-hour and weekly windows are an account-wide budget that N lanes drain N times faster; the GitHub pool is
per account, not per session; and GitHub-hosted macOS runners allow five concurrent jobs below the Enterprise
plan, so a sixth lane's checks only queue.

This task is the sensor, not the controller. It gives the pre-flight a block for a spent allowance or a critical
device and a warning for the rest, so `orbit chain start` refuses to add a lane to a machine or an account that
cannot take one, and it gives the operator one command that says why a start was refused. The program layer's
admission controller (a later task, after the design spec) reads the same readings to size the lane count; the
thresholds live in config so a project with a bigger machine or plan sets its own. Every reading is injectable
and every unreadable value is a warning, never a guess and never a block, so a Linux CI runner or a machine
without `gh` still runs the pre-flight.

ops/tokens.mjs already caches the GitHub rate limit for sixty seconds and reads the Claude rate-limit cache the
status line writes; reuse those readers rather than adding a second cache.
