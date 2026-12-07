---
id: BF-MXD668CBSBYX
title: Generate every harness PM permissions from one central seat policy after live Antigravity verification and read mint plans from idea notes
type: BF
status: TODO
owner: agent
stream: implement
points: 8
depends_on:
  - BF-MXD6684J2OZZ
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: 'Hermetic live probes run first on agy 1.5.24 under a scratch HOME with AGY_CLI_DISABLE_AUTO_UPDATE=true (never =1) and /usr/bin/open denied under Seatbelt, recording bullets - (a) through - (e) in docs/PROVIDERS.md under "#### The Antigravity PM permissions" with sanitized probe fixtures under tests/fixtures/antigravity/: (a) --settings merge vs replace (if replace, buildPmLaunch unions saved ~/.gemini/antigravity-cli/settings.json permissions.deny and permissions.ask read-only into session --settings so operator denies are never dropped); (b) BypassSandbox coverage; (c) starting a non-PM agy turn then a PM turn against the reused server proves ORBIT_SESSION_ROLE=pm reaches pre-tool.mjs and refuses git push under command(git push) and secret read_file under read_file(*); (d) PATH resolves plain orbit to installed bin/orbit; (e) PreToolUse deny runs before agy prompt. If (b), (c), or (e) fails, stop and ship no Antigravity allowlist.'
    check:
      command: grep -q "The Antigravity PM" docs/PROVIDERS.md && grep -qF "agy 1.5." docs/PROVIDERS.md
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: plugin/lib/seat-permissions.mjs defines the frozen neutral PM policy (allow, deny with corrective reason, unlisted, including git pull --ff-only and Task 2 narrowed git branch rules) with per-harness translations, named gaps, and checked CLI versions, exporting seatSettings(seat, harness, { ideas, pm, home, env }). tests/seat-permissions.test.mjs proves every rule has a translation or named gap, every emitted entry maps to a policy rule across all 8 pm authority combinations, no Antigravity command(...) rule broadens Claude pmClaudeAllow (flag-anywhere rules use flag-first prefixes command(orbit drain --check) and command(orbit dispatch --headless) or stay unlisted), and no allow rule covers commands judgePm refuses.
    check:
      command: test -f plugin/lib/seat-permissions.mjs && node --test tests/seat-permissions.test.mjs
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: 'pmClaudeAllow and pmClaudeDeny (plugin/lib/pm-guard.mjs) are generated from seat-permissions.mjs and match a normalized baseline across all 8 pm authority combinations using generality-safe /Users/someone paths ({ home: "/Users/someone", ideas: "/Users/someone/proj-ideas", env: { GH_CONFIG_DIR: "/Users/someone/.config/gh", XDG_CONFIG_HOME: "/Users/someone/.config" } }), with only explicitly enumerated additions (git pull --ff-only, ls, pwd, which, ps, lsof; never cat/head/tail/grep), and buildPmLaunch (ops/pm.mjs) passes generated session --settings and installed-orbit PATH without touching ~/.gemini/antigravity-cli/settings.json.'
    check:
      command: grep -q "seat-permissions" plugin/lib/pm-guard.mjs && grep -q "seatSettings" ops/pm.mjs && node --test tests/pm-guard.test.mjs tests/pm-launch.test.mjs tests/pm-launcher.test.mjs
      expected_exit: 0
  - id: AC4
    covers: regression-test
    text: judgePm enforces policy deny-with-reason rules across all 3 harnesses refusing inline interpreters (node -e/--eval/-p/--print, python -c, python3 -c, perl -e, ruby -e -> naming orbit pm mint --plan <note.md>) and non-installed bin/orbit paths (-> naming plain orbit); orbit pm mint --plan <file> (ops/pm_mint.mjs) extracts fenced orbit-mint-plan JSON blocks from .md notes while preserving .json and -; and existing node -e / --plan - recipes in ops/pm_brief.mjs, plugin/skills/orbit-pm/SKILL.md, and docs/research/pm-session-playbook.md are replaced with orbit pm mint --plan <note.md> without adding prose instructions.
    check:
      command: '! grep -qF "node -e" plugin/skills/orbit-pm/SKILL.md && ! grep -qF "node -e" docs/research/pm-session-playbook.md && node --test tests/pm-guard.test.mjs tests/pm-mint.test.mjs tests/pm-launch.test.mjs'
      expected_exit: 0
  - id: AC5
    covers: regression-test
    text: docs/PERMISSIONS.md documents seat-permissions.mjs, rule outcomes, per-harness translations/gaps, and CLI requalification steps, linked from docs/README.md, docs/PM.md, and docs/PROVIDERS.md; a changelog.d/ fragment records the Antigravity PM allowlist, --plan <note.md>, and intentional inline-interpreter / dev-copy bin/orbit grant narrowings; and tests/operator-docs.test.mjs and tests/scan.test.mjs pass.
    check:
      command: test -f docs/PERMISSIONS.md && grep -q "PERMISSIONS.md" docs/README.md && grep -q "PERMISSIONS.md" docs/PM.md && node --test tests/operator-docs.test.mjs tests/scan.test.mjs
      expected_exit: 0
  - id: AC6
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
      ref: ops/pm.mjs
    - kind: path
      ref: ops/pm_mint.mjs
    - kind: path
      ref: ops/pm_brief.mjs
    - kind: path
      ref: plugin/skills/orbit-pm/SKILL.md
    - kind: doc
      ref: docs/PM.md
    - kind: doc
      ref: docs/PROVIDERS.md
  outputs:
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC1
    - kind: path
      ref: plugin/lib/seat-permissions.mjs
      ac:
        - AC2
        - AC4
    - kind: path
      ref: plugin/lib/pm-guard.mjs
      ac:
        - AC3
        - AC4
    - kind: path
      ref: ops/pm.mjs
      ac:
        - AC3
    - kind: path
      ref: ops/pm_mint.mjs
      ac:
        - AC4
    - kind: path
      ref: plugin/skills/orbit-pm/SKILL.md
      ac:
        - AC4
    - kind: doc
      ref: docs/PERMISSIONS.md
      ac:
        - AC5
  effects:
    writes:
      - plugin/lib/seat-permissions.mjs
      - plugin/lib/pm-guard.mjs
      - ops/pm.mjs
      - ops/pm_mint.mjs
      - ops/pm_brief.mjs
      - plugin/skills/orbit-pm/SKILL.md
      - docs/research/pm-session-playbook.md
      - docs/PERMISSIONS.md
      - docs/PM.md
      - docs/PROVIDERS.md
      - docs/README.md
      - tests/seat-permissions.test.mjs
      - tests/pm-guard.test.mjs
      - tests/pm-launch.test.mjs
      - tests/pm-mint.test.mjs
      - tests/fixtures/review-coverage.json
    changes:
      - cli-surface
      - plugin-hook
  capabilities:
    required:
      - node-tests
      - macos-only
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

Operator decision (2026-12-07): define the permissions once, in a central harness-neutral policy with a section per harness for where terminology or infrastructure differs, and generate each harness settings from it, instead of deriving other harnesses from Claude list; when a harness CLI changes, its section is updated. Why: single control-plane source of truth across Claude, Codex, and Antigravity. Alternatives: derive Antigravity settings from Claude with a drift test.

Operator decision (2026-12-07): fix the Antigravity PM permission prompts by translating the permissions Claude gets as PM into Antigravity own allow list. Why: eliminate unattended Antigravity PM stalls caused by missing session --settings. Alternatives: refuse unlisted actions; keep prompting on every call.

Operator decision (2026-12-07): no new prose guidance for the PM or agents; each practice is encoded in the control plane as code: generated launch settings, guards that refuse with a corrective message, deterministic turn-boundary checks, and commands shaped so the right path is the easy one. Why: harness rules must be enforced as code. Alternatives: add prose instructions.

Agent decision (2026-12-07, yolo): gate Antigravity grant emission on a hermetic live agy 1.5.24 probe (AGY_CLI_DISABLE_AUTO_UPDATE=true and /usr/bin/open denied under Seatbelt) that proves reused-server ORBIT_SESSION_ROLE=pm refusal and preserves saved operator deny/ask rules, use /Users/someone for normalized 8-combination Claude baseline comparisons, prove zero grant broadening across harnesses, and support fenced orbit-mint-plan JSON blocks in orbit pm mint --plan <note.md>. Why: incorporates Socrates panel findings C1, C2, C6, and R7-R10 so Antigravity grants never bypass judgePm or drop saved operator denies. Alternatives: ship Antigravity allowlists without a reused-server refusal proof (rejected: unsafe if a shared agy server drops ORBIT_SESSION_ROLE=pm); derive Antigravity rules ad hoc from pmClaudeAllow strings without a neutral policy (rejected: violates the operator central-policy decision and hides harness translation gaps).
