---
id: CH-MX92AU61XXOI
title: Serialize Wave 8 Antigravity and practical-router tasks for zero-overlap overnight drain
type: CH
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: backlog/t-mx8fd4xgyyb6.md and backlog/t-mx8dnu86cvzr.md list the Wave 8 agy 1.5.24 BF task ID in depends_on, backlog/t-mx8k1ktf4jzd.md replaces changelog.d/*.md with changelog.d/t-mx8k1ktf4jzd.md, and node ops/backlog_cli.mjs lint passes.
    check:
      command: agy_id=$(grep -l "requalify agy 1\.5\.24" backlog/bf-*.md | head -1 | xargs awk "/^id:/{print \$2; exit}") && test -n "$agy_id" && grep -q "$agy_id" backlog/t-mx8fd4xgyyb6.md && grep -q "$agy_id" backlog/t-mx8dnu86cvzr.md && ! grep -q "changelog\.d/\*\.md" backlog/t-mx8k1ktf4jzd.md && grep -q "changelog.d/t-mx8k1ktf4jzd.md" backlog/t-mx8k1ktf4jzd.md && node ops/backlog_cli.mjs lint
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
kind: docs
spec:
  inputs:
    - kind: path
      ref: backlog/t-mx8fd4xgyyb6.md
    - kind: path
      ref: backlog/t-mx8dnu86cvzr.md
    - kind: path
      ref: backlog/t-mx8k1ktf4jzd.md
  outputs:
    - kind: path
      ref: backlog/t-mx8fd4xgyyb6.md
      ac:
        - AC1
    - kind: path
      ref: backlog/t-mx8dnu86cvzr.md
      ac:
        - AC1
    - kind: path
      ref: backlog/t-mx8k1ktf4jzd.md
      ac:
        - AC1
  effects:
    writes:
      - backlog/t-mx8fd4xgyyb6.md
      - backlog/t-mx8dnu86cvzr.md
      - backlog/t-mx8k1ktf4jzd.md
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a24168-868f-7522-9aac-3ce9f084adee, usage: { input: 58311, cache_read: 11008, output: 256 }, context_pct: 8.7 }
---

Pre-drain backlog-only hardening chore for Wave 8:
1. Find the Wave 8 BF task ID for "Hold interactive Antigravity launches off auto-update and requalify agy 1.5.24" in backlog/bf-*.md.
2. Add that BF task ID to depends_on in backlog/t-mx8fd4xgyyb6.md (which shares lib/antigravity-adapter.mjs, tests/antigravity-adapter.test.mjs, docs/PROVIDERS.md and requires AGY_CHECKED.version to match the installed agy 1.5.24) and in backlog/t-mx8dnu86cvzr.md (which shares tests/router-practical.test.mjs).
3. In backlog/t-mx8k1ktf4jzd.md, narrow spec.effects.writes from changelog.d/*.md to changelog.d/t-mx8k1ktf4jzd.md so PDDL compilation sees no wildcard changelog overlap.
4. Verify node ops/backlog_cli.mjs lint passes.
