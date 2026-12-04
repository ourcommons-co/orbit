---
id: EN-MX66EQE6WHMF
title: Make orbit-mint SKILL.md the single source for pm mint and FOUND_WORK_STEP
type: EN
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - T-MX5XXSIU01SW
  - T-MX5XXSN75LTP
blocked_reason: null
created: 2026-12-02
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: ops/pm_mint.mjs buildSingleMintPrompt inlines the body of plugin/skills/orbit-mint/SKILL.md (frontmatter stripped, matching ops/backlog_mint_brief.mjs) instead of a 4-line paraphrase; SKILL.md step 3 instructs running `<backlog cli> kind <id> <kind>`; FOUND_WORK_STEP in plugin/lib/autonomy.mjs keeps the found-work authority, `kind` command, and `ready` check pushed while pointing task-filling details at `$ORBIT_HOME/plugin/skills/orbit-mint/SKILL.md`; and tests/orbit-skills.test.mjs enforces alignment between FOUND_WORK_STEP's authority rules and SKILL.md.
    check:
      command: grep -q 'orbit-mint' ops/pm_mint.mjs && grep -q 'SKILL.md' ops/pm_mint.mjs && grep -q 'orbit-mint/SKILL.md' plugin/lib/autonomy.mjs && node --test tests/orbit-skills.test.mjs tests/pm-mint.test.mjs tests/autonomy.test.mjs tests/yolo-briefs.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/PM.md states that single-task `orbit pm mint` inlines `plugin/skills/orbit-mint/SKILL.md` into the worker prompt.
    check:
      command: grep -Eq 'inlines.*orbit-mint|orbit-mint/SKILL\.md' docs/PM.md && node --test tests/operator-docs.test.mjs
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
      ref: plugin/skills/orbit-mint/SKILL.md
    - kind: path
      ref: plugin/lib/autonomy.mjs
    - kind: path
      ref: ops/backlog_mint_brief.mjs
    - kind: path
      ref: ops/pm_mint.mjs
      from: T-MX5XXSN75LTP
    - kind: doc
      ref: docs/PM.md
      from: T-MX5XXSN75LTP
  outputs:
    - kind: path
      ref: plugin/skills/orbit-mint/SKILL.md
      ac:
        - AC1
    - kind: path
      ref: plugin/lib/autonomy.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/pm_mint.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/PM.md
      ac:
        - AC2
  effects:
    writes:
      - plugin/skills/orbit-mint/SKILL.md
      - plugin/lib/autonomy.mjs
      - ops/pm_mint.mjs
      - docs/PM.md
      - tests/orbit-skills.test.mjs
      - tests/pm-mint.test.mjs
      - tests/autonomy.test.mjs
      - tests/yolo-briefs.test.mjs
      - tests/backlog-cli.test.mjs
      - changelog.d/en-mx66eqe6whmf.md
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2379c-c9bf-70f2-b995-5fab3a2cbfbe, usage: { input: 63612, cache_read: 1497728, output: 7353 }, context_pct: 35.2 }
---

Close the 5-way task-authoring drift identified in RS-MX5W0IM196U1 (and responsible for 3 failed headless pm-mint lint runs on kind tags, capabilities.yaml surfaces, and complexity enums).

Operator decision (2026-12-03): Single-source orbit-mint without paid lab runs — update plugin/skills/orbit-mint/SKILL.md step 3 to teach `<backlog cli> kind <id> <kind>`, inline SKILL.md's body (stripped of frontmatter, matching ops/backlog_mint_brief.mjs) into ops/pm_mint.mjs buildSingleMintPrompt instead of the 4-line lossy paraphrase, and trim FOUND_WORK_STEP in plugin/lib/autonomy.mjs so authority, kind, and ready stay pushed (held aligned with SKILL.md's 'Keep the session's authority' section via tests/orbit-skills.test.mjs) while field-filling prose points to $ORBIT_HOME/plugin/skills/orbit-mint/SKILL.md.

Agent decision (2026-12-03, yolo): Run the kind command on allocated tasks and set kind directly in an unallocated draft. Why: The command needs a task ID and the PM monitor owns allocation. Alternatives: allocate from the PM worker (rejected: the worker has read-only repository access); hand-edit kind for every path (rejected: allocated tasks would miss the CLI-generated criteria and starter spec).
