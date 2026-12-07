---
id: BF-MXD6684J2OZZ
title: Refuse git branch, checkout and switch branch mutations in PM sessions and fail closed on Claude guard hook import errors
type: BF
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: In a PM session (ORBIT_SESSION_ROLE=pm), judgePm (plugin/lib/pm-guard.mjs) refuses every git branch form that mutates refs or branch config across Bash and run_command (with global git options like git -C <dir> branch -D x and compound commands), including bare positional creation, -d/-D/--delete, -m/-M/--move, -c/-C/--copy, -f/--force, -u/--set-upstream-to/--unset-upstream, --edit-description, -t/--track/--no-track, --create-reflog, --recurse-submodules, -v -D x, and unknown flags (--frobnicate x), while allowing the read-only listing allow-set (-a/--all, -r/--remotes, -l/--list, -v/-vv/--verbose, -q/--quiet, --show-current, --contains/--no-contains/--merged/--no-merged/--points-at, --sort, --format, --color/--no-color, --column/--no-column, --abbrev/--no-abbrev, -i/--ignore-case, --omit-empty, and [arlvqi] bundles, with positional patterns allowed strictly in list mode).
    check:
      command: node --test tests/pm-guard.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: judgePm also refuses every branch-creating checkout and switch form (checkout -b, -B, --orphan; switch -c, -C, --create, --force-create, --orphan), pmClaudeAllow replaces Bash(git branch*) with exactly Bash(git branch), Bash(git branch --show-current), and Bash(git branch --list*), and tests/pm-guard.test.mjs spawns all three harness PreToolUse hooks (Claude, Codex, Antigravity) proving git branch -D x is denied and git branch --show-current is allowed.
    check:
      command: "! grep -qF \"'Bash(git branch*)'\" plugin/lib/pm-guard.mjs && node --test tests/pm-guard.test.mjs tests/pm-launch.test.mjs tests/pm-launcher.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: plugin/hooks/rule-bypass-guard.mjs wraps its dynamic pm-guard and rule-guard imports inside try/catch blocks that write a BLOCKED diagnostic to stderr and exit 2 (never exit 1), proven by a subprocess failure-injection test in tests/hooks.test.mjs.
    check:
      command: node --test tests/hooks.test.mjs
      expected_exit: 0
  - id: AC4
    covers: regression-test
    text: docs/PM.md updates point 3 to name the refused git branch and checkout/switch forms and the three pre-approved Claude git branch listings, a changelog.d/ fragment is added, zero prose is added to ops/pm_brief.mjs, plugin/skills/orbit-pm/SKILL.md, or docs/research/pm-session-playbook.md, and tests/operator-docs.test.mjs passes.
    check:
      command: grep -q "show-current" docs/PM.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes; the final PR head ci-ok run supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: plugin/lib/pm-guard.mjs
    - kind: path
      ref: plugin/hooks/rule-bypass-guard.mjs
    - kind: path
      ref: codex/hooks/pre-tool.mjs
    - kind: path
      ref: plugin/antigravity/orbit/hooks/pre-tool.mjs
    - kind: doc
      ref: docs/PM.md
  outputs:
    - kind: path
      ref: plugin/lib/pm-guard.mjs
      ac:
        - AC1
        - AC2
    - kind: path
      ref: plugin/hooks/rule-bypass-guard.mjs
      ac:
        - AC3
    - kind: doc
      ref: docs/PM.md
      ac:
        - AC4
  effects:
    writes:
      - plugin/lib/pm-guard.mjs
      - plugin/hooks/rule-bypass-guard.mjs
      - tests/pm-guard.test.mjs
      - tests/pm-launch.test.mjs
      - tests/pm-launcher.test.mjs
      - tests/hooks.test.mjs
      - docs/PM.md
    changes:
      - plugin-hook
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Operator decision (2026-12-07): no new prose guidance for the PM or agents; each practice is encoded in the control plane as code: generated launch settings, guards that refuse with a corrective message, deterministic turn-boundary checks, and commands shaped so the right path is the easy one. Why: the harness should work as code not a prompt library. Alternatives: add prose guidance to the PM brief and skill.

Operator decision (2026-12-07): mint the three PM follow-ups: close the git branch gap in the PM guard, notify the operator when a PM session is waiting on them, and show provider failures in orbit pm status, each enforced in code, not prose. Why: enforce PM boundaries deterministically in code. Alternatives: mint only the branch fix; mint none.

Agent decision (2026-12-07, yolo): judge git branch via a fail-closed allow-set of read-only listing options, widen checkout/switch branch-creation detection, narrow pmClaudeAllow to git branch, git branch --show-current, and git branch --list*, and wrap dynamic imports in plugin/hooks/rule-bypass-guard.mjs inside try/catch exiting 2. Why: git creates a branch from a bare positional name so a deny-list of flags would fail open, and dynamic imports outside try at plugin/hooks/rule-bypass-guard.mjs:16,38 currently exit 1 (non-blocking in Claude Code) on load errors instead of exit 2. Alternatives: deny-list mutating git branch flags (rejected: misses bare positional creation and future flags); defer the 3-line fail-closed hook import fix to the 8-point policy task (rejected: leaves an active fail-open guard defect unpatched until Task 3 lands).
