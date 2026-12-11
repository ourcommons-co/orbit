---
id: EN-MXIY5YW0OE4C
title: "Bound drained workers to their worktree: one permissions table and enforced limits (YOLO phase 3)"
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 8
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "One function gives every launch site its permission words from the harness, seat, attended or not, and the repository's `yolo.limits`; a launch with no qualified bounded row refuses before the worktree is cut; with the host doing the push (the 4 Dec verdict), a bounded Claude and a bounded Codex worker each complete a fixture task inside their worktree and a write outside it is refused."
    check:
      command: "node --test tests/worker-permissions.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/YOLO.md documents `yolo.limits`, its default `unrestricted`, and what a bounded worker can and cannot do."
    check:
      command: "grep -q 'yolo.limits' docs/YOLO.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: lib/worker-permissions.mjs, ac: [AC1] }
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/hooks/rule-bypass-guard.mjs, ac: [AC1] }
    - { kind: path, ref: docs/YOLO.md, ac: [AC1] }
    - { kind: path, ref: tests/worker-permissions.test.mjs, ac: [AC1] }
  effects:
    writes: [lib/worker-permissions.mjs, ops/dispatch_headless.mjs, plugin/hooks/rule-bypass-guard.mjs, docs/YOLO.md, tests/worker-permissions.test.mjs]
  capabilities:
    required: []
    tier_hint: standard
  consequence: high
  complexity: complex
---

Row 01-n1 (worker isolation), the main fix. Phase 3 of EN-MX8EHPJ8QG94, parked there "until the research lands".

**Verified 2026-12-11.** Drained workers still run unsandboxed in yolo (Claude with skip-permissions, Antigravity with no
sandbox) and hold the operator's gh and ssh access. Both research prerequisites have since closed DONE with the verdict
"only with the host doing the push" (docs/research/bounded-claude-worker.md, docs/research/bounded-codex-worker.md), and
BF-MX8ECB5CCF9J and BF-MWUB8O0GFVBJ, which edit the same launch sites, are DONE, so nothing blocks it.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
