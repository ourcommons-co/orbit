---
id: T-MXAAXWB8D8ES
title: "Post-drain integration red team: one independent review of an initiative's combined merged diff"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MW30UALEB0FT
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-co-operative-swarms-vs-adversarial-swarms.md", session: af16881a-1fbd-4484-9783-2a1e508c29ac }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "When a drain ends with any `ended_by` but `signal`, with the seat on and two or more members landed by this drain, the loop starts one detached integration review over the combined change from the base at the drain's first start to the base now, restricted to the landed members' merge commits, on a provider other than the majority of those members' authors; it never holds the end up or changes the exit code or the report. With the seat off, fewer than two members landed, or `ended_by: signal`, it starts nothing."
    check: { command: "node --test tests/drain-integration-review.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The review writes its record to `<state>/drain/<id>/integration-review.json` and `.md` (verdict, range, reviewer, findings with stable identifiers and the member pull requests each finding touches), records `unavailable` with its reason when it cannot run, and asking again for the same range returns the first record."
    check: { command: "node --test tests/drain-integration-review.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`orbit pm status --json` lists an `integration-review` item under Needs you for a finished review with one or more findings (naming the drain, finding count and record path) and none for a clean or unavailable one; an unavailable review is a separate low item with its reason."
    check: { command: "node --test tests/drain-integration-review.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md's 'After the end' section describes the integration review, its trigger, record and opt-out; docs/PM.md says the PM turns its findings into found work; a changelog fragment changelog.d/t-mxaaxwb8d8es.md says what starts after a drain and how to opt out."
    check: { command: "grep -q 'integration-review' docs/DRAIN.md && grep -q 'integration-review' docs/PM.md && test -f changelog.d/t-mxaaxwb8d8es.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: interface, ref: "orbit router seat run, its reviewer pairing and caps", from: T-MW30UALEB0FT }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: ops/pm.mjs }
    - { kind: path, ref: ops/einstein_replay.mjs }
  outputs:
    - { kind: interface, ref: "drain end: detached integration review", ac: [AC1] }
    - { kind: path, ref: "<state>/drain/<id>/integration-review.json", ac: [AC2] }
    - { kind: interface, ref: "orbit pm status Needs you integration-review item", ac: [AC3] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC4] }
    - { kind: doc, ref: docs/PM.md, ac: [AC4] }
    - { kind: doc, ref: changelog.d/t-mxaaxwb8d8es.md, ac: [AC4] }
  effects:
    writes: [ops/drain.mjs, lib/router/seat.mjs, ops/router.mjs, ops/drain_integration_review.mjs, ops/pm.mjs, docs/DRAIN.md, docs/PM.md, changelog.d/t-mxaaxwb8d8es.md, tests/drain-integration-review.test.mjs]
    changes: [run-log, cli-surface]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { harness: antigravity, session: c23f93a8-0b21-4b25-9943-626b2f0cc139 }
---

A per-pull-request review, the independent seat included, sees one member at a time. A drain lands up to 6 workers'
changes into one codebase, each judged alone; problems between them (two members each correct but inconsistent, a
contract one changed and another still relies on, duplicated helpers) are invisible to any single review. Independent
agents propagate errors that a central check contains (https://arxiv.org/abs/2512.08296: trace-level amplification
of 17.2x for independent agents against 4.4x centralised). This task adds that central check once, after the swarm.

Operator decision (2026-12-05): mint all four pieces as one initiative: the drain hold on High-tier pull requests, dual-stance Socrates, the post-drain integration red team and the PM tandem playbook. Considered: dropping the post-drain red team; dual-stance as a research task first.

The operator approved this piece as described to them: "When a drain ends, a small critic panel reviews the
initiative's combined merged diff for problems between PRs that per-PR review misses, and reports to the PM as found
work." It holds nothing (report-only). It differs from the seat's hidden-report rule (Operator decision (2026-11-05):
keep every seat report hidden, with no exception), because its authors are finished lanes, not an author waiting to
land, and its reader is the PM: the findings become found work, not a verdict on any one pull request.

Agent decision (2026-12-05, yolo): one reviewer turn by default, not a full panel, built on the seat's provider plumbing with a range mode, to keep the end-of-drain cost bounded by the seat's caps; it starts from `drainEnded` in ops/drain.mjs beside the Einstein replay, detached in the same way. Alternatives: a full frontier panel (rejected: three turns per drain; the implementer may add it behind a flag if the single turn proves thin); a review of each landed pull request again (rejected: repeats the per-pull-request seat and still misses problems between members).

Agent decision (2026-12-07, yolo): use integration-review verdicts `clean | findings | unavailable` with deterministic `IR-<12-hex>` finding IDs and validated `member_prs`, writing `integration-review.md` before `integration-review.json` (visible to the PM, `hidden: false`) and surfacing findings as `medium` `integration-review` and unavailable/unreadable records as `low` `integration-review-unavailable` in `lib/pm-snapshot.mjs`. Why: matches AC2/AC3's clean vs findings vs separate low unavailable semantics, keeps report-only PM integration reviews distinct from hidden per-PR seat records (`SF-...`, `0600`), and avoids silently dropping corrupt records. Alternatives: reuse per-PR `accept`/`reject` verdicts and hidden `0600` store (rejected: conflates per-PR seat verdicts with report-only PM found-work intake and violates the task's PM-visible design); omit unreadable records from `pm status` (rejected: hides broken state as clean).

Agent decision (2026-12-07, yolo): record `base_sha` at the drain's first start (kept across resumes) and `ended_base_sha` at end in `drain.json`, build the combined prompt strictly from each landed member's merge/landed commit diffs (`C^1..C`) to exclude unrelated mid-drain commits, and on an exact tie for top authoring provider prefer an available third provider before falling back to an eligible read-only reviewer. Why: guarantees strict majority-provider exclusion and exact merge-commit restriction without falsely failing balanced 50/50 multi-provider drains on two-provider hosts. Alternatives: diff the full `base_sha..ended_base_sha` range directly (rejected: pulls unrelated commits landed mid-drain into the review); fail closed on any 50/50 author tie (rejected: turns balanced two-provider drains into `unavailable` when no third provider is installed).

Tests that prove it: tests/drain-integration-review.test.mjs runs `orbit drain` as a child process on a scratch
repository with stubs for `orbit dispatch`, `gh` and the reviewer on PATH (as tests/drain.test.mjs does), asserting
the trigger rules of AC1 (start, and each no-start case), the record and the repeat rule of AC2, and the pm status
item of AC3 from fixture records. Failure modes: a reviewer that fails, a range whose base commit is gone, an
unreadable record.
