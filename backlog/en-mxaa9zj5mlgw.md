---
id: EN-MXAA9ZJ5MLGW
title: Add FRONTIER_REVIEW_SEATS with live quota fallback, parallel orbit socrates panel, and section-digest rewrite check
type: EN
status: TODO
owner: agent
stream: implement
points: 5
depends_on:
  - BF-MXAA9YWXINZK
  - BF-MWXCEF9Z925D
blocked_reason: null
created: 2026-12-05
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "lib/router/profiles.mjs adds fable-high (claude-fable-5-1[1m], effort high) to PROFILES and exports FRONTIER_REVIEW_SEATS (codex: [astra-62-high, astra-high], claude: [fable-high, opus-high], antigravity: [carbon-sub-high, carbon-high]); bin/orbit dispatches orbit socrates to ops/socrates.mjs with HELP.socrates in lib/operator-help.mjs and Bash(orbit socrates panel*) in plugin/lib/pm-guard.mjs; and lib/pm-health.mjs reports 3-seat readiness."
    check:
      command: grep -q 'FRONTIER_REVIEW_SEATS' lib/router/profiles.mjs && ./bin/orbit help socrates | grep -q 'orbit socrates' && node --test tests/router-practical.test.mjs tests/pm-guard.test.mjs tests/pm-health.test.mjs
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: ops/socrates.mjs and ops/socrates_panel.mjs resolve each reviewer high-effort seat from FRONTIER_REVIEW_SEATS (when no profile model overrides it) with preflight headroom/qualification checks plus runtime quota/402/429/exhaustion fallback down that vendor ladder (recording fallback provenance in How it ran), run requested reviewers in parallel (Promise.all) blinded to sibling .socrates-*.md critiques, and support --require-all (requiring codex,claude,antigravity on Darwin and codex,claude off Darwin unless --allow-degraded <reason> is passed).
    check:
      command: node --test tests/socrates.test.mjs tests/socrates-panel.test.mjs
      expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: ".socrates-panel.md records normalized per-Heading SHA-256 digests of the pre-review document, socrates.mjs panel check (--require-rewrite and whenever Accepted findings target ## <Heading> sections) fails when any targeted heading normalized content digest is unchanged (defeating 1-whitespace edits), and checkSocratesGate in lib/socrates-incorporation.mjs accepts a verified .socrates-panel.md + rewritten document."
    check:
      command: node --test tests/socrates-panel.test.mjs tests/socrates-incorporation.test.mjs
      expected_exit: 0
  - id: AC4
    covers: docs-updated
    text: docs/SOCRATES.md and changelog.d/socrates-panel-frontier-seats.md document orbit socrates, FRONTIER_REVIEW_SEATS, runtime quota fallback, parallel execution, --require-all, and per-heading rewrite verification.
    check:
      command: grep -q 'FRONTIER_REVIEW_SEATS' docs/SOCRATES.md && test -f changelog.d/socrates-panel-frontier-seats.md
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
      ref: lib/router/profiles.mjs
    - kind: path
      ref: ops/socrates.mjs
      from: BF-MWXCEF9Z925D
    - kind: path
      ref: ops/socrates_panel.mjs
    - kind: path
      ref: lib/socrates-incorporation.mjs
  outputs:
    - kind: interface
      ref: lib/router/profiles.mjs FRONTIER_REVIEW_SEATS and orbit socrates CLI
      ac:
        - AC1
    - kind: interface
      ref: ops/socrates_panel.mjs parallel execution and vendor quota fallback
      ac:
        - AC2
    - kind: interface
      ref: ops/socrates_panel.mjs per-heading rewrite check and checkSocratesGate integration
      ac:
        - AC3
    - kind: doc
      ref: docs/SOCRATES.md
      ac:
        - AC4
  effects:
    writes:
      - lib/router/profiles.mjs
      - bin/orbit
      - lib/operator-help.mjs
      - plugin/lib/pm-guard.mjs
      - ops/socrates.mjs
      - ops/socrates_panel.mjs
      - lib/socrates-incorporation.mjs
      - lib/pm-health.mjs
      - docs/SOCRATES.md
      - tests/socrates-panel.test.mjs
      - tests/socrates.test.mjs
      - tests/socrates-incorporation.test.mjs
      - tests/router-practical.test.mjs
      - tests/pm-guard.test.mjs
      - tests/pm-health.test.mjs
      - changelog.d/socrates-panel-frontier-seats.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: complex
---

Source spec: ~/orbit-dev-ideas/2026-12-05-socrates-panel-and-skills.md (Task 3). Operator decision (2026-12-05): track moving frontier review seats via FRONTIER_REVIEW_SEATS across OpenAI (astra-62-high -> astra-high), Anthropic (fable-high -> opus-high with automatic fallback on period token/quota/rate-limit exhaustion), and Google (carbon-sub-high -> carbon-high), keeping Router qualification boundaries intact; run panel seats in parallel and verify targeted section rewrites rather than 1-whitespace edits.
