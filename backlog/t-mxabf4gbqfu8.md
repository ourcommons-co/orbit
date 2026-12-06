---
id: T-MXABF4GBQFU8
title: Run the pre-drain Socrates gate by default on drains a PM session starts
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - BF-MXBURT7H6CX5
  - T-MXABC63MR9DY
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-co-operative-swarms-vs-adversarial-swarms.md", session: af16881a-1fbd-4484-9783-2a1e508c29ac }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit drain <EN-id>` started from a PM session (`startedByOf(env) === 'pm'`) runs the pre-drain Socrates gate without `--socrates-review` or ORBIT_DRAIN_SOCRATES_GATE: for an initiative the gate requires (3+ members or a high-consequence member, `needsSocratesGate`), it refuses before any launch, exit 2, naming the missing review and the command that makes one, unless a valid cross-family review record for the initiative exists. An operator-started drain behaves exactly as today."
    check: { command: "node --test tests/drain-pm-socrates-gate.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit pm critique <EN-id>` writes a review record the gate reads (reviewer, plan_author, design_map_injected, the critique path and the initiative's revision) at a stable path under the main checkout's .orbit/pm/critique/, and a PM-started drain finds the newest record for its initiative there without a flag; a record for an older revision of the initiative's member set does not satisfy the gate."
    check: { command: "node --test tests/drain-pm-socrates-gate.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "A PM-started drain refuses `--skip-socrates` (the skip stays the operator's); an operator-started drain still accepts it. A resumed drain applies the rule of its recorded `started_by`."
    check: { command: "node --test tests/drain-pm-socrates-gate.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md ('Started by a PM session') says a PM-started drain runs the pre-drain Socrates gate by default and cannot skip it; docs/PM.md's 'Design drains' workflow says `orbit pm critique <EN-id>` produces the record the drain reads; changelog.d/t-mxabf4gbqfu8.md says what changes for PM-started drains and that operator-started drains are unchanged."
    check: { command: "grep -qi 'pre-drain Socrates gate' docs/DRAIN.md && grep -q 'skip-socrates' docs/DRAIN.md && test -f changelog.d/t-mxabf4gbqfu8.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: ops/pm.mjs }
    - { kind: path, ref: lib/socrates-incorporation.mjs }
    - { kind: interface, ref: "Carbon-first orbit pm critique and antigravity-accepting gate", from: T-MXABC63MR9DY }
  outputs:
    - { kind: interface, ref: "PM-started drain runs the pre-drain gate by default", ac: [AC1, AC3] }
    - { kind: path, ref: ".orbit/pm/critique/ review record", ac: [AC2] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC4] }
    - { kind: doc, ref: docs/PM.md, ac: [AC4] }
    - { kind: doc, ref: changelog.d/t-mxabf4gbqfu8.md, ac: [AC4] }
  effects:
    writes: [ops/drain.mjs, ops/pm.mjs, lib/socrates-incorporation.mjs, docs/DRAIN.md, docs/PM.md, changelog.d/t-mxabf4gbqfu8.md, tests/drain-pm-socrates-gate.test.mjs]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { harness: antigravity, session: 26ff03d2-c704-42db-8e65-d66aac8f9fdf }
---

The pre-drain Socrates gate exists (lib/socrates-incorporation.mjs: cross-family review, no design-map injection,
every Accepted finding incorporated in a diff) but is opt-in: ops/drain.mjs runs it only with `--socrates-review
<file>` or `ORBIT_DRAIN_SOCRATES_GATE=1`, and `--skip-socrates` turns it off (ops/drain.mjs:1308). So a drain the PM
starts under `pm.allowDrain` launches up to 6 workers with no critic review of the plan. `orbit pm critique <EN-id>`
also writes no record the gate can read: it prints the critique from a temporary folder (ops/pm.mjs runCritique), and
the gate reads a JSON record (`readSocratesReview`: reviewer, plan_author, design_map_injected, dispositions,
changed_files).

Socrates (Codex, 2026-12-05) found the opt-in on review of the seedling note, after the agent had wrongly treated the
gate as automatic and dropped it from the package.

Operator decision (2026-12-05): drains a PM session starts run the pre-drain Socrates gate by default (3+ members or a high-consequence member) and refuse without a cross-family review record, Carbon included once T-MXABC63MR9DY lands; `--skip-socrates` stays the operator's. Considered: on for every drain (changes adopters' operator-started drains on orbit update); leave it opt-in with the playbook telling the PM to pass --socrates-review.

Operator decision (2026-12-05): "adversarial swarm" here means critics deliberately attacking Orbit's own plans and PRs (red team, panel, independent seat), orchestrated by the PM alongside co-operative drains. Containment of hostile agents is out of scope except as found work. Considered: defending against hostile agents (the Hugging Face lesson), both with critics first.

Depends on T-MXABC63MR9DY because both write ops/pm.mjs and lib/socrates-incorporation.mjs, and that task makes
`antigravity` an accepted gate reviewer. The incorporation rule (every Accepted finding maps to a changed file) is
kept as it is: how `orbit pm critique` records dispositions for an initiative bundle, and which files count as its
changes, is the implementer's agent decision, recorded in the pull request.

Agent decision (2026-12-07, yolo): `orbit pm critique <EN-id>` writes a JSON review record to `<main>/.orbit/pm/critique/<en-id>.json` with `dispositions: []` (author-owned, never scraped from critic prose) and `changed_files` computed from committed git diffs on `main` since the prior critique's `base_sha` (`[]` on the first critique), while computing `initiative_revision` as a canonical SHA-256 over the plan-defining fields of the initiative and its member set (omitting execution-lifecycle fields such as `status`, AC `done` marks, and `actuals`). Why: preserves the mechanical incorporation check intact (any recorded `Accepted` finding still must match `changed_files`), avoids false-positive incorporation from listing all member files, and allows resumed PM drains to stay valid after earlier members land as `DONE` while rejecting any change to the member set or a task's plan. Alternatives: populating `changed_files` with all initiative member files (rejected: would falsely satisfy `verifyIncorporation` for unaddressed `Accepted` findings); hashing raw task file bytes including `status` and `actuals` (rejected: would invalidate every PM-started drain on resume as soon as one task landed).

Tests that prove it: tests/drain-pm-socrates-gate.test.mjs runs `orbit drain` as a child process on a scratch
repository with ORBIT_SESSION_ROLE=pm and `pm.allowDrain: true` in a fixture config, stubs for `orbit dispatch`,
`gh` and the reviewer on PATH, and a temporary HOME (as tests/drain.test.mjs does): refusal without a record,
launch with a valid record, a stale record, a same-family record, `--skip-socrates` refused for PM and accepted for
the operator, an operator-started drain unchanged, and resume keeping the recorded `started_by`.
