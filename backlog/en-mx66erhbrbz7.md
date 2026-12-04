---
id: EN-MX66ERHBRBZ7
title: Move cross-run skill candidate discovery from single-task worker briefs to Einstein's method
type: EN
status: DONE
owner: agent
stream: implement
points: 2
depends_on:
  - EN-MX66EQE6WHMF
  - CH-MX66EQR7U1OQ
blocked_reason: null
created: 2026-12-02
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/task_brief.mjs` omits `a repeated multi-step procedure belongs in a skill` while keeping docs and test/guard lesson guidance, and `ops/einstein_brief.mjs` points Einstein at cross-run skill-candidate detection tested in `tests/einstein-brief.test.mjs` and `tests/yolo-briefs.test.mjs`."
    check:
      command: "! grep -q 'a repeated multi-step procedure belongs in a skill' ops/task_brief.mjs && grep -qi 'skill' ops/einstein_brief.mjs && node --test tests/yolo-briefs.test.mjs tests/einstein-brief.test.mjs tests/einstein.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "`docs/research/einstein-method.md` specifies proposing a portable skill candidate only when 3 or more runs share the same multi-step procedural discovery or repair loop that code, hooks, or packs cannot automate."
    check:
      command: grep -q 'skill candidate' docs/research/einstein-method.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: ops/task_brief.mjs
    - kind: path
      ref: ops/einstein_brief.mjs
    - kind: doc
      ref: docs/research/einstein-method.md
  outputs:
    - kind: path
      ref: ops/task_brief.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/einstein_brief.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/research/einstein-method.md
      ac:
        - AC2
  effects:
    writes:
      - ops/task_brief.mjs
      - ops/einstein_brief.mjs
      - docs/research/einstein-method.md
      - tests/yolo-briefs.test.mjs
      - tests/einstein-brief.test.mjs
      - tests/einstein.test.mjs
      - tests/templates.test.mjs
      - packs/land.md
      - changelog.d/en-mx66erhbrbz7.md
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23f29-51c4-7c93-9aa3-d16d8c32460e, usage: { input: 56185, cache_read: 708480, output: 3508 }, context_pct: 14.4 }
---

RS-MX5W0IM196U1 found that telling every single-task worker 'a repeated multi-step procedure belongs in a skill' produced 0 skills across 190 BATCH units because cross-task repetition is only visible across runs (and a task worker editing `plugin/skills/` mid-task pollutes task scope).

Remove the dead skill-authoring instruction from `ops/task_brief.mjs` (keeping stable-fact -> docs and violated-invariant -> test/guard guidance, and updating `tests/yolo-briefs.test.mjs`), while adding a bounded skill-candidate mining rule to `ops/einstein_brief.mjs` and `docs/research/einstein-method.md`: propose a portable `SKILL.md` candidate only when 3 or more runs exhibit the same multi-step discovery or repair sequence that deterministic code, hooks, or launch-selected packs cannot handle.

Agent decision (2026-12-04, yolo): require three distinct runs with trace citations and keep candidates as proposal descriptions in Einstein's Run folder. Why: cross-run evidence belongs to the investigator without expanding its write authority. Alternatives: count three units from one run (rejected: does not demonstrate cross-run repetition); generate a SKILL.md during investigation (rejected: expands proposal work into skill implementation).
