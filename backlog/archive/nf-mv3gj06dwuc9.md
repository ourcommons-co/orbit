---
id: NF-MV3GJ06DWUC9
title: "Einstein: schedule runs with launchd or cron, gated on headroom and unqualified-proposal backpressure"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - NF-MV3GIZXE2PNQ
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit einstein schedule daily|weekly|off` writes or removes a per-user launchd agent on macOS (a plist under ~/Library/LaunchAgents with Orbit's label) or one marked crontab line on Linux that runs `orbit einstein run --scheduled`. `--check` prints what it would write and writes nothing. Like install.sh, it refuses to run from a dev copy (plugin/lib/installed.mjs) unless ORBIT_ALLOW_DEV_COPY=1. Tested on a temporary HOME with stub launchctl and crontab on PATH."
    check:
      command: "node --test tests/einstein-schedule.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A --scheduled run skips, appending outcome skipped and its reason to runs.jsonl, when headroom blocks, another run is live, the last run is younger than the schedule's interval, or the pool holds at least `einstein.maxOpenProposals` (default 10) unqualified proposals. An on-demand run ignores the interval and the backpressure."
    check:
      command: "node --test tests/einstein-schedule.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/EINSTEIN.md describes schedule, its skips and the backpressure. docs/CONFIG.md lists `einstein.maxOpenProposals`. AGENTS.md's 'What stops a mistake' table adds `orbit einstein schedule` to the commands that refuse from a dev copy."
    check:
      command: "grep -q 'einstein schedule' docs/EINSTEIN.md && grep -q 'einstein.maxOpenProposals' docs/CONFIG.md && grep -q 'einstein schedule' AGENTS.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-socrates-einstein-3-0-2, unit: 2, model: gpt-6.1-sol, pr: 272, cycle_minutes: 49, ci_attempts: 1, first_pass: true }
---

The operator wants Einstein both on demand and, optionally, on a repeating cycle (2026-10-11 Einstein brainstorm,
idea note `2026-10-11-assess-feasibility-and-explore-designs-for-an-on.md` in the ideas folder). Orbit has no
scheduler: no cron, launchd or interval runner, and the program waiter re-arms only inside an active program
(chain/program-runtime.mjs:163-175). The schedule writes machine state outside the repository, so it follows the
lifecycle commands' rule and refuses from a dev copy (AGENTS.md).

Backpressure is the guard against work for its own sake. When the operator has not qualified the last batch of
proposals, a scheduled run does not add more.

Agent decision (2026-10-11, yolo): a local launchd or cron entry. Why: Einstein's inputs (session log, run dirs, ideas
folder, memory) and its sandbox are local. Alternatives: Claude Code cloud routines via /schedule (rejected: a cloud
run has none of those inputs); a "due" nudge in the Ops preview only (rejected: not the unattended cycle the operator
asked for).

Agent decision (2026-10-13, yolo): route undone, back to owner agent, by the program session. Why: program 2026-10-11-3 routed units 5-8 of socrates-einstein-2 ops (#258) when both of unit 5's agents hit the Codex vendor error "Selected model is at capacity"; a probe of gpt-6.1-sol at 08:15Z answered, so the capacity condition has passed and the lane hold 5674f289 is released. Alternatives: wait for the operator (rejected: a transient vendor condition, not a decision); switch the lane to Claude (rejected: the operator asked for Codex, and a started stage's plan is not edited).

Agent decision (2026-10-14, yolo): persist per-project cadence in machine state and count pool proposals against host-owned qualified.json records keyed by run and proposal, excluding skipped attempts from elapsed-interval timing. Why: reuse the current runner and lock while preventing an investigator from qualifying its own output or repeated skips from postponing runs forever. Alternatives: qualification flags inside investigator-writable Markdown (rejected: the investigator could bypass backpressure); time the cadence from every ledger row (rejected: repeated skips could starve scheduled work).

Verification (2026-10-14): the scheduling, existing Einstein, config/help and safety suites pass. Local full-suite verification reproduces the known Codex live-tab fixture failure BF-MV6RBJ33CDX5 (tests/ops-ui.test.mjs:410); the fixture passes alone. AC4 is proved by the passing macOS full-suite CI job in run 38423156132 on 15dcad9; final-head checks still precede merge.
