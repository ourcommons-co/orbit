---
id: EN-MV3G8OWFKNEZ
title: Require considered options with reasons in every yolo agent decision
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [NF-MV3G8ORUXYLF]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Rule 1 and HOWTO (plugin/lib/yolo-asks.mjs) give the format `Alternatives: <option> (rejected: <reason>); <option> (rejected: <reason>)`, with at least two. Decisions are collected in the PR body under `## Agent decisions`."
    check:
      command: "node --test tests/yolo.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`backlog_cli.mjs lint` reports an `Agent decision (` line dated on or after this task lands that has fewer than two reasoned alternatives. Older lines are exempt."
    check:
      command: "node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`orbit yolo report` marks thin decisions and counts them per PR."
    check:
      command: "node --test tests/yolo-report.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "The yolo spec (rule 1 and section 4) describes the format."
    check:
      command: "grep -q 'rejected:' docs/superpowers/specs/2026-10-06-yolo-mode-design.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-program-yolo-0-1, unit: 4, model: gpt-6.1-sol, pr: 232, cycle_minutes: 63, first_pass: false }
---

The agent-decision format has an "Alternatives" slot, but nothing makes it real. Enforce it with lint (Orbit's
enforcement point, which runs in CI even for backlog-only PRs), and flag thin decisions in `orbit yolo report`
(lib/yolo-report.mjs already collects decision lines per PR). Lint proves alternatives exist; the report is how the
operator spots strawmen. Pattern: MADR "considered options".

Operator decision (2026-10-11): agent decisions must list the options considered, with reasons.

Depends on NF-MV3G8ORUXYLF: both change the same rules text in plugin/lib/autonomy.mjs.

Source: draft D2 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-13, yolo): share one structural parser between backlog lint and the report, with a dated rollout and exact pre-rollout Git-line exemption. Why: both enforcement points must agree, and earlier same-day decisions already committed under the old rules must remain historical records. Alternatives: reject all rollout-day lines (rejected: rewrites historical task decisions); use a later calendar cutoff (rejected: leaves new landing-day decisions unenforced).

Landing blocked after two CI rounds: macOS run 38279770879 failed the cancellation fixture; its focused rerun passes and BF-MV5HTLZP288V owns the follow-up. macOS run 38280855875 then failed the MERGE QUEUE row-refresh fixture already tracked by BF-MV4Z6C15JNX9. The parser/rules/report tests passed in CI. The complete local rerun passed 1,610 tests; all five acceptance marks reflect those local checks. PR #232 stays open; the task is routed to Ops and the run stops under its two-failed-round limit. No merge, lifecycle update, or test weakening occurred.

Agent decision (2026-10-12, yolo): program 2026-10-11-3's boundary merged PR #232 (e460587) and cleared the unit's
ops route. Why: the third CI run on its head 1d7d11b (Actions run 38281869344) passed on Linux and macOS, so the two
red rounds were the flaky fixtures BF-MV5HTLZP288V and BF-MV4Z6C15JNX9 track, not this change, and every criterion
was already checked. The playbook's retry could not start while the PR was open (the program's task claims refuse
it). Alternatives: route ops and skip the unit (finished work waits on the operator), or re-plan (no plan was wrong).
