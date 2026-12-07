---
id: BF-MXD668JI813F
title: Enforce PM control-plane drift stops using verified native session bindings and write deterministic Orbit handoff checkpoints
type: BF
status: TODO
owner: agent
stream: implement
points: 8
depends_on:
  - BF-MXD668CBSBYX
  - EN-MX5G8H29ICER
  - EN-MXD66980QJRX
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A hermetic live probe on agy 1.5.24 (with AGY_CLI_DISABLE_AUTO_UPDATE=true and /usr/bin/open denied) establishes whether two sessions share a language server and records bullet - (f) in docs/PROVIDERS.md (plus restart instructions in docs/PM.md if shared).
    check:
      command: grep -A110 "The Antigravity PM" docs/PROVIDERS.md | grep -q "^- (f) "
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: ops/pm.mjs exports ORBIT_PM_SESSION and records baseline control-plane metadata (installed Orbit commit, launch commit, config hash over pm/yolo/landing/drain/socrates/paths.ideas/branches.base, harness CLI version and checked seat-permissions version, createdAt) bound to verified native conversation identity from Session Identity hooks (never relying solely on the ephemeral --print-cmd launcher PID). orbit pm --resume <id> reuses that conversation baseline (or refuses if hard-drifted, pointing to its checkpoint), and bare orbit pm --continue is refused in favour of --resume <id> or a fresh shift. plugin/lib/pm-session.mjs caches local version probes for 10m (zero network) and distinguishes hardStale (installed commit, config hash, or incompatible CLI contract drift) from advisoryStale (age > pm.shiftHours or missing fingerprint).
    check:
      command: test -f plugin/lib/pm-session.mjs && node --test tests/pm-session.test.mjs tests/pm-launch.test.mjs
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: plugin/hooks/inbox-delivery.mjs honours payload.stop_hook_active on PM Stop events, and turn-boundary deliverers (Claude PostToolUse/UserPromptSubmit, Codex PostToolUse, Antigravity PreInvocation — never Stop decision:block) inject a <=2-line [orbit-pm] drift notice at most once per notifiedDriftKey and spawn detached orbit pm checkpoint writing <ideas>/pm/checkpoints/<YYYY-MM-DD-HHMM>-<session>.md (also run on SessionEnd / launchInteractive exit and surfaced in the next PM pulse).
    check:
      command: grep -q "stop_hook_active" plugin/hooks/inbox-delivery.mjs && node --test tests/pm-session.test.mjs tests/pm-snapshot.test.mjs
      expected_exit: 0
  - id: AC4
    covers: regression-test
    text: When hardStale is true (and pm.staleStop is not false), judgePm (plugin/lib/pm-guard.mjs) refuses PM_STALE_REFUSED mutating commands (orbit pm mint, non-status orbit dispatch, non-check orbit drain, gh pr merge, non-dry-run orbit wt clean, non-summary orbit backlog refresh, orbit einstein run) naming orbit pm and the checkpoint path while keeping reads and ideas .md writes open; advisoryStale warns and checkpoints without blocking commands; and orbit pm status exposes pmSessions and pm-stale needsYou.
    check:
      command: grep -q "PM_STALE_REFUSED" plugin/lib/pm-guard.mjs && grep -q "pmSessions" lib/pm-snapshot.mjs && node --test tests/pm-guard.test.mjs tests/pm-snapshot.test.mjs
      expected_exit: 0
  - id: AC5
    covers: regression-test
    text: plugin/lib/config.mjs validates main-only pm.shiftHours (positive number or 0/false, default 12) and pm.staleStop (boolean, default true), documented in docs/CONFIG.md, docs/PM.md, docs/PERMISSIONS.md, and a changelog.d/ fragment with zero new prose in ops/pm_brief.mjs, SKILL.md, or the playbook.
    check:
      command: grep -q "shiftHours" plugin/lib/config.mjs && grep -q "pm.shiftHours" docs/CONFIG.md && node --test tests/config.test.mjs tests/operator-docs.test.mjs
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
      ref: plugin/lib/seat-permissions.mjs
    - kind: path
      ref: ops/pm.mjs
    - kind: path
      ref: plugin/lib/pm-guard.mjs
    - kind: path
      ref: lib/pm-snapshot.mjs
    - kind: path
      ref: plugin/hooks/inbox-delivery.mjs
    - kind: path
      ref: plugin/lib/config.mjs
    - kind: doc
      ref: docs/PM.md
  outputs:
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC1
    - kind: path
      ref: plugin/lib/pm-session.mjs
      ac:
        - AC2
        - AC3
    - kind: path
      ref: ops/pm.mjs
      ac:
        - AC2
        - AC3
    - kind: path
      ref: plugin/hooks/inbox-delivery.mjs
      ac:
        - AC3
    - kind: path
      ref: plugin/lib/pm-guard.mjs
      ac:
        - AC4
    - kind: path
      ref: lib/pm-snapshot.mjs
      ac:
        - AC3
        - AC4
    - kind: path
      ref: plugin/lib/config.mjs
      ac:
        - AC5
    - kind: doc
      ref: docs/PM.md
      ac:
        - AC5
  effects:
    writes:
      - plugin/lib/pm-session.mjs
      - plugin/lib/pm-guard.mjs
      - plugin/lib/config.mjs
      - ops/pm.mjs
      - lib/pm-snapshot.mjs
      - lib/pm-notices.mjs
      - plugin/hooks/inbox-delivery.mjs
      - codex/hooks/inbox.mjs
      - plugin/antigravity/orbit/hooks/pre-invocation.mjs
      - docs/PM.md
      - docs/PROVIDERS.md
      - docs/PERMISSIONS.md
      - docs/CONFIG.md
      - tests/pm-session.test.mjs
      - tests/pm-guard.test.mjs
      - tests/pm-snapshot.test.mjs
      - tests/pm-launch.test.mjs
      - tests/config.test.mjs
      - tests/fixtures/review-coverage.json
    changes:
      - cli-surface
      - config-schema
      - plugin-hook
  capabilities:
    required:
      - node-tests
      - macos-only
    tier_hint: frontier
  consequence: high
  complexity: complex
---

Operator decision (2026-12-07): mint a fix for the permission grant bug, and couple into the same bugfix effort a way to force a PM refresh or restart when the CLIs or Orbit change underneath it, especially changes that affect how the PM works or understands Orbit. Why: prevent multi-day PM sessions from acting on outdated guards, configs, or Orbit commits. Alternatives: rely on SessionStart-only warnings.

Operator decision (2026-12-07): no new prose guidance for the PM or agents; each practice is encoded in the control plane as code: generated launch settings, guards that refuse with a corrective message, deterministic turn-boundary checks, and commands shaped so the right path is the easy one. Why: deterministic enforcement without prompt bloat. Alternatives: tell the PM in prose to checkpoint and exit.

Agent decision (2026-12-07, yolo): sequence after Task 3, EN-MX5G8H29ICER (Session Identity hook bindings), and Task 6 so PM session liveness and --resume <id> reuse verified native conversation bindings (refusing bare --continue where native identity is unknown), hard-block PM_STALE_REFUSED mutations strictly on verified control-plane drift (installed Orbit commit, main PM/guard config hash, or incompatible CLI contract drift; pm.staleStop: false opts out) while keeping pm.shiftHours (default 12) and legacy un-fingerprinted sessions advisory + checkpointed, fix plugin/hooks/inbox-delivery.mjs to honour stop_hook_active, and never emit Stop-block notices. Why: resolves Socrates findings R1-R4, C5, and C7 cleanly. Alternatives: launcher-PID liveness and hard-blocking on 12h elapsed age (rejected: Ops tab launcher PID exits immediately at ops/pm.mjs:512 and age-only lockouts cause false-positive disruption); keep SessionStart-only drift warnings with no in-session guard (rejected: allows multi-day PM sessions to keep mutating after Orbit or config changes).
