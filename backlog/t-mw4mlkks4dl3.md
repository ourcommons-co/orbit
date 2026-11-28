---
id: T-MW4MLKKS4DL3
title: "State-record report-back: final.json with facts, results, confidence and next action, read by the drain"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW4MLKGTT0HQ
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The brief asks for final.json beside the final message with { facts, numbers, uncertainty, conclusion, next_action, changed_paths, ac_results, pr, decisions, left_undone, confidence: { value 0–100, reason } }; the drain validates it, replaces the bound plan's status with it (never appends), and REPORT.md shows confidence; a missing or invalid file is reported, not fatal."
    check:
      command: test -f tests/drain-report-back.test.mjs && node --test tests/drain-report-back.test.mjs tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/DRAIN.md documents final.json.
    check:
      command: grep -q 'final.json' docs/DRAIN.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.55496, session: a6c56837-7eb6-42bb-80d1-7d0a42d46222, usage: { input: 36, cache_creation: 165519, cache_read: 2302120, output: 38512 }, context_pct: 18.1 }
---

**Why.** Rewriting prior reasoning into state records cut later reasoning tokens 32% pooled and SWE-bench Verified
Mini spend 40% at equal score (Hristov, REALM 2026). Self-reported failure risk is a useful escalation signal (AUROC 0.88)
though not a protocol chooser (0.73) (Argonne/Oregon State, 2608.14927). The brief's report today is prose
(`ops/task_brief.mjs:141`). §5 and §7 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** Schema module, brief section, drain reader; the plan status block is replaced from it. Confidence is recorded
only; nothing routes on it yet (EN-3). CHANGELOG line.

**Agent decisions.**

Agent decision (2026-11-08, yolo): the plan status block is `extensions.status`, replaced by a new store operation `status` with no `orbit plan` verb. Why: extensions are immutable in the ledger and only the drain writes this block; history keeps earlier blocks. Alternatives: a new top-level plan field (rejected: changes the version 1 record's core for every reader); an `update` field (rejected: `update` is the agents' verb and documents no extension editing).

Agent decision (2026-11-08, yolo): unknown keys in final.json are dropped and named in the report, not refused. Why: losing a whole report to one extra key costs more than the key is worth, and the known keys stay strict. Alternatives: refuse unknown keys (rejected: discards a run's only structured report); keep them in the block (rejected: rival values with no reader, the thing the block replaces).

Agent decision (2026-11-08, yolo): only a headless brief asks for final.json, at `$ORBIT_STATE_DIR/dispatch/$ORBIT_DISPATCH_RUN/`. Why: only a headless run has a run folder and a reader, and the session already has both variables. Alternatives: every brief (rejected: an attended session has no run folder); a file in the worktree copied by the monitor (rejected: a second location and a copy step for what the variables already name).
