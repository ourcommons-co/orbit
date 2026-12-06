---
id: EN-MXAA9ZWKRYRM
title: Ship socrates-panel skill and enforce frontier panel synthesis on specs, wave plans, seedlings, and pm critique
type: EN
status: DONE
owner: agent
stream: implement
points: 5
depends_on:
  - EN-MXAA9Z5OQAJ3
  - EN-MXAA9ZJ5MLGW
  - T-MW3FIT16GT1W
  - T-MXABC63MR9DY
blocked_reason: null
created: 2026-12-05
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "plugin/skills/socrates-panel/SKILL.md passes tests/orbit-skills.test.mjs (exact name and description frontmatter keys, $ORBIT_HOME/-rooted paths) and codifies the 6-step protocol (complete V1 draft -> parallel orbit socrates panel -> cross-examination of 1-of-3 lone catches and inter-model disagreements against repository code -> cohesive V2 rewrite of targeted prose, spec blocks, and Mermaid schematics -> ## Adversarial review audit trail -> orbit socrates panel check --require-rewrite), and is referenced from plugin/skills/orbit-pm/SKILL.md, plugin/skills/orbit-mint/SKILL.md, templates/kinds/feature.md, and packs/implement-feature.md."
    check:
      command: test -f plugin/skills/socrates-panel/SKILL.md && grep -q 'socrates-panel' plugin/skills/orbit-pm/SKILL.md && grep -q 'socrates-panel' plugin/skills/orbit-mint/SKILL.md && node --test tests/orbit-skills.test.mjs tests/packs.test.mjs tests/templates.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: orbit pm critique <note.md | EN-id> (ops/pm.mjs) runs the parallel frontier panel by default when --reviewer is omitted, and ops/socrates_mcp.mjs supports --panel so contained brainstorm seedlings can trigger host-side frontier panel reviews on their designated note without credential exposure.
    check:
      command: node --test tests/pm-launch.test.mjs tests/socrates-mcp-panel.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "plugin/lib/config.mjs validates socrates.specPanelGate (boolean, default false for external adopters and enabled true in .orbit/config.json); when true, ops/mint_land.mjs (orbit mint --from) and ops/pm_mint.mjs (orbit pm mint --plan / --note) require a passing panel check --require-rewrite on the source spec/plan note (--note / plan.panelNote) whenever minting RS, AR, NF, EN, a multi-task wave (>= 2 tasks/members), or any consequence: high task, with platform-aware seat checks and explicit --skip-panel <reason> provenance."
    check:
      command: node --test tests/config.test.mjs tests/mint-land.test.mjs tests/pm-mint.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: docs/PM.md, docs/CONFIG.md, docs/SOCRATES.md, and changelog.d/socrates-panel-skill-gates.md document the socrates-panel skill, orbit pm critique panel default, socrates_mcp.mjs --panel mode, and socrates.specPanelGate.
    check:
      command: grep -q 'specPanelGate' docs/CONFIG.md && grep -q 'socrates-panel' docs/SOCRATES.md && test -f changelog.d/socrates-panel-skill-gates.md
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: ops/pm.mjs
    - kind: path
      ref: ops/socrates_mcp.mjs
      from: T-MW3FIT16GT1W
    - kind: path
      ref: ops/mint_land.mjs
    - kind: path
      ref: ops/pm_mint.mjs
    - kind: path
      ref: plugin/lib/config.mjs
  outputs:
    - kind: path
      ref: plugin/skills/socrates-panel/SKILL.md
      ac:
        - AC1
    - kind: interface
      ref: ops/pm.mjs panel critique default and ops/socrates_mcp.mjs --panel
      ac:
        - AC2
    - kind: interface
      ref: socrates.specPanelGate enforcement in ops/mint_land.mjs and ops/pm_mint.mjs
      ac:
        - AC3
    - kind: doc
      ref: docs/CONFIG.md
      ac:
        - AC4
  effects:
    writes:
      - plugin/skills/socrates-panel/SKILL.md
      - ops/pm.mjs
      - ops/socrates_mcp.mjs
      - ops/mint_land.mjs
      - ops/pm_mint.mjs
      - templates/kinds/feature.md
      - packs/implement-feature.md
      - plugin/skills/orbit-pm/SKILL.md
      - plugin/skills/orbit-mint/SKILL.md
      - plugin/lib/config.mjs
      - .orbit/config.json
      - docs/PM.md
      - docs/CONFIG.md
      - docs/SOCRATES.md
      - tests/orbit-skills.test.mjs
      - tests/packs.test.mjs
      - tests/templates.test.mjs
      - tests/pm-launch.test.mjs
      - tests/socrates-mcp-panel.test.mjs
      - tests/config.test.mjs
      - tests/mint-land.test.mjs
      - tests/pm-mint.test.mjs
      - changelog.d/socrates-panel-skill-gates.md
    changes:
      - cli-surface
      - config-schema
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { harness: antigravity, session: f8d21854-3160-4129-83a4-29286c12e057 }
---

Source spec: ~/orbit-dev-ideas/2026-12-05-socrates-panel-and-skills.md (Task 4). Operator decision (2026-12-05): require frontier Socrates panel synthesis + V2 rewrite whenever drafting specs or plans across RS, AR, NF, EN, multi-task wave plans, and high-consequence tasks, backed by a portable socrates-panel skill across Claude, Codex, and Antigravity.

Sequencing note (2026-12-05, seedling ~/orbit-dev-ideas/2026-12-05-co-operative-swarms-vs-adversarial-swarms.md): now depends on T-MXABC63MR9DY, which also writes ops/socrates_mcp.mjs and ops/pm.mjs and which the operator asked for asap. Keep its `--reviewer antigravity` and Carbon-first fallback working when adding `--panel` and the panel default for `orbit pm critique`.

Agent decision (2026-12-06, yolo): Add `--single` on `orbit pm critique` alongside `--reviewer antigravity|claude|codex` when making the parallel frontier panel the default, and update `tests/socrates-mcp-carbon.test.mjs` single-reviewer fallback cases to pass `--single`. Why: satisfies EN-MXAA9ZWKRYRM AC2 and T-MXABC63MR9DY's sequencing note without losing the Carbon-first single-reviewer fallback path. Alternatives: drop single-reviewer fallback from `orbit pm critique` entirely (rejected: discards T-MXABC63MR9DY fallback behavior operators may still want for quick critiques); keep single-reviewer as default and require `--panel` on `pm critique` (rejected: contradicts EN-MXAA9ZWKRYRM AC2).

Agent decision (2026-12-06, yolo): Host `needsSpecPanelGate`, `verifySpecPanelGate`, and `formatPanelGateProvenance` in `ops/mint_land.mjs` (imported by `ops/pm_mint.mjs`, reusing `checkPanel` from `lib/socrates-incorporation.mjs`) with `origin.note` fallback when `--note` is omitted and optional single-line `again` on `socrates_mcp.mjs --panel`. Why: keeps one shared gate implementation within the task's write set without colliding with `lib/socrates-incorporation.mjs`, supports seedling-origin drafts seamlessly, and allows repeat panel passes inside a single seedling MCP session. Alternatives: duplicate gate logic separately in `mint_land.mjs` and `pm_mint.mjs` (rejected: risks policy drift); add a new `lib/` module (rejected: expands write set and coverage map unnecessarily).
