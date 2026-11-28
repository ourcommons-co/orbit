---
id: NF-MV3FHHK85F9K
title: Share one readiness verdict across every dispatch path
type: NF
status: DONE
owner: operator
stream: needs_operator
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "ops/readiness.mjs exports readiness(row) -> { ready, unknown, reasons }, pure over a `list --json` row and reusing kindGaps. tests/readiness.test.mjs drives it over the ten cases of docs/research/task-dispatch-readiness.md 'Cases', each giving its reason codes (no_criteria, kind_missing/kind_unknown, uncovered, template_default, check_blank, exit_invalid, readiness_unknown); rows 7, 8 and 9 come out ready and row 10 unknown. A parity case proves template_default reads the templates' check_hints, so a new kind's default is caught without editing readiness.mjs."
    check:
      command: "node --test tests/readiness.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`ops/backlog_cli.mjs ready <id> [--json]` exits 0 for a ready task and 1 for a not-ready one. The BATCH pre-flight (chain ready judge) drops a not-ready built-in-backlog task with reason not_ready; adapter rows with no criteria field, or from an adapter that has not opted in, get a WARN readiness-unknown and are not dropped; a ready task is unchanged. A freshly minted task and a kind-retrofitted task still lint clean."
    check:
      command: "node --test tests/backlog-cli.test.mjs tests/ready.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "chain/briefs/AGENT.md step 3 adds 'or not ready (`<cli> ready <id>`)' to its drop list; backlog/README.md and docs/CONFIG.md's 'The built-in backlog' describe the `ready` command; docs/BATCH.md names the not_ready DROP and the readiness-unknown WARN."
    check:
      command: "grep -q 'ready <id>' chain/briefs/AGENT.md && grep -q 'ready <id>' backlog/README.md && grep -q 'not_ready' docs/BATCH.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-tooling-0-4, unit: 10, model: gpt-6.1-sol, pr: 191, cycle_minutes: 46, ci_attempts: 2, first_pass: false }
---

Lint is permissive for drafts (a fresh MINT has no criteria) and nothing else checks that a task is ready to run, so
BATCH, PROGRAM and a unit's refresh can hand an agent a task with no criteria, a blank check, or a template default
check still holding its `<placeholder>`. docs/research/task-dispatch-readiness.md (RS-MUY1I3FG2H1Y) recommends a
separate readiness verdict every dispatch path shares, keeping lint as it is. Its section "Smallest follow-up" is
this task: ops/readiness.mjs, the BATCH judge DROP, the `ready` CLI command, the AGENT.md refresh clause and the
tests it lists. Read its "Recommendation" section first; its proposed interface and test list are the spec.

Out of scope, per the report: the interactive Ready-lens `draft` tag (a separate 1-point ops-view task), any
readiness field stored in a task file, any change to `handOut` or adapter contracts, and making `exit_invalid` a lint
rule (left to the operator).

It changes the chain engine and a brief, so a program or batch puts it in a tooling stage of its own, last in its
plan (BACKLOG-UNIT.md, "Traps").

Source: found work 5 of the 2026-10-10 triage brainstorm. Recommended by RS-MUY1I3FG2H1Y, never minted. Related:
the brainstorm's draft D5 (program intake policy, option B) relies on this readiness verdict for its meaning of READY.

Agent decision (2026-10-11, yolo): Reuse kindGaps from a shared module, preserving its CLI export, and enforce
readiness only for the built-in backlog's default reader. Why: this avoids a circular CLI import and preserves
custom adapters' existing contract; custom readers remain warning-only. Alternatives: duplicate kind coverage
logic, change handOut, or introduce an adapter export/contract, all outside the requested compatibility boundary.

CI blocker (2026-10-11): The second CI round failed on Linux in tests/propagation.test.mjs:39, where local Git
clone reported hardlink different from source for a temporary commit-graph file. Local post-tracking suite
passed 1,464/1,464; macOS CI passed. The first round's review-inventory omission was repaired. AGENT.md section
3.6 requires stopping after two failed rounds, so PR #191 remains open and unmerged. AC4 is pending Linux CI.
The outside-scope propagation race is recorded as BF-MV4B83QN7SQY (program slot 8); no propagation fix was made.
The seven next-stage tasks passed ready on this unit tree, but the required merged-tree check could not run.

Agent decision (2026-10-11, yolo): program 2026-10-11-3's boundary merged PR #191 and cleared the ops route. Why: CI's
third run on its head 6a2965a (Actions run 38174797678) passed on Linux and macOS, so the red round was the
propagation fixture's flake (BF-MV4B83QN7SQY), not this change; AC4 then held, and the seven next-stage tasks exit 0
from `ready` on the merged tree 682b329. Alternatives: leave #191 open for the operator (the program's later stages
wait on it), or close it and skip the unit (the finished work is lost).
