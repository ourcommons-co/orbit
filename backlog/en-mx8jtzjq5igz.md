---
id: EN-MX8JTZJQ5IGZ
title: Surface open GitHub issues in orbit pm status and codify GitHub issue intake in the PM playbook, brief, and skill
type: EN
status: DONE
owner: agent
stream: implement
points: 2
depends_on:
  - BF-MX8JTZ91MSYS
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: collectPmSnapshot and renderProjectPulse in lib/pm-snapshot.mjs include open GitHub issues (skipping network in offline mode, handling gh errors gracefully, and surfacing untracked open issues in needsYou and Project Pulse), and ops/pm_brief.mjs + plugin/skills/orbit-pm/SKILL.md include GitHub issue untrusted-data handling and backlog intake/conversion; tests in tests/pm-snapshot.test.mjs and tests/pm-launch.test.mjs cover each.
    check:
      command: 'grep -qi "github-issues" lib/pm-snapshot.mjs && grep -qi "issue" ops/pm_brief.mjs && grep -qi "Closes #" plugin/skills/orbit-pm/SKILL.md && node --test tests/pm-snapshot.test.mjs tests/pm-launch.test.mjs'
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/PM.md and docs/research/pm-session-playbook.md document open GitHub issue visibility and the 4-layer intake rule, a changelog.d/ fragment describes the orbit pm status addition, and tests/operator-docs.test.mjs + tests/scan.test.mjs pass.
    check:
      command: grep -qi "issues" docs/PM.md && grep -qi "GitHub issues" docs/research/pm-session-playbook.md && node --test tests/operator-docs.test.mjs tests/scan.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: lib/pm-snapshot.mjs
    - kind: path
      ref: ops/pm_brief.mjs
    - kind: path
      ref: plugin/skills/orbit-pm/SKILL.md
    - kind: doc
      ref: docs/PM.md
    - kind: doc
      ref: docs/research/pm-session-playbook.md
  outputs:
    - kind: path
      ref: lib/pm-snapshot.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/pm_brief.mjs
      ac:
        - AC1
    - kind: path
      ref: plugin/skills/orbit-pm/SKILL.md
      ac:
        - AC1
    - kind: doc
      ref: docs/PM.md
      ac:
        - AC2
    - kind: doc
      ref: docs/research/pm-session-playbook.md
      ac:
        - AC2
  effects:
    writes:
      - lib/pm-snapshot.mjs
      - ops/pm_brief.mjs
      - plugin/skills/orbit-pm/SKILL.md
      - docs/PM.md
      - docs/research/pm-session-playbook.md
      - tests/pm-snapshot.test.mjs
      - tests/pm-launch.test.mjs
      - tests/operator-docs.test.mjs
      - changelog.d/*.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23fa3-b5f1-7dd2-99bb-db0a529a3677, usage: { input: 62565, cache_read: 1187200, output: 7869 }, context_pct: 16.5 }
---

Operator decision (2026-12-04): ensure the Orbit PM watches the repository GitHub Issues tab alongside `backlog/` and converts valid issues into scoped backlog tasks (carrying `Closes #<n>`) or proposes closing already-fixed/superseded ones.

Following the 4-layer architecture in `docs/research/pm-session-playbook.md`:
1. **Layer 1 (Zero-LLM T0 state — `lib/pm-snapshot.mjs`):** When not `offline`/`skipStatus`, read open GitHub issues (`gh issue list --state open --limit 50 --json number,title,labels,createdAt,url`, bounded timeout, graceful `{ unavailable }` fallback when `gh` fails or issues are disabled, injectable in tests), expose `issues` in `orbit pm status --json`, show open-issue count on `Project Pulse` when `> 0`, and add a `low` `needsYou` item (`kind: "github-issues"`) when open issues are present that are not already referenced by an open backlog task or open PR.
2. **Layer 2 (Pushed opening brief — `ops/pm_brief.mjs`):** Name GitHub issue bodies/comments alongside PR bodies in the untrusted-data rule, and include open GitHub issue triage/conversion in workflow 4 (`Status briefings, GitHub issues & warning triage`).
3. **Layer 3 (Procedural skill — `plugin/skills/orbit-pm/SKILL.md`):** Add explicit GitHub issue intake steps to workflow 4 (verify each open issue against `main` and `backlog/`, mint scoped tasks with `Closes #<n>` via `orbit pm mint`, or ask operator confirmation before closing stale/already-fixed issues).
4. **Layer 4 (Docs & playbook — `docs/PM.md` and `docs/research/pm-session-playbook.md`):** Document `issues` in `docs/PM.md` workflow 4, record the 4-layer GitHub-issues lesson in `docs/research/pm-session-playbook.md` (`Where each lesson now lives`), and add a `changelog.d/` fragment.

Agent decision (2026-12-04, yolo): Query closing-issue references across all open PR authors separately from the existing status PR list. Why: status filters to the current author and omits issue links, so reusing it would prompt duplicate intake. Alternatives: infer coverage from PR titles (rejected: misses GitHub issue links); change the shared status contract (rejected: broadens scope beyond PM intake).
