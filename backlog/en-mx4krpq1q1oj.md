---
id: EN-MX4KRPQ1Q1OJ
title: Add a reproducible multi-provider Router benchmark harness for frontier routing evaluation
type: EN
status: DONE
owner: agent
stream: implement
points: 5
depends_on:
  - BF-MX4KRPE43MX2
  - EN-MX4KRPJM16HU
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/router_benchmark.mjs` validates a benchmark manifest (`--check --json`), replays fixture tasks in isolated disposable worktrees at each task's `base_commit` with push/PR disabled, scores acceptance checks, write-scope compliance, hook denials, tokens/cost and wall-clock duration per profile, removes disposable worktrees after each trial, and writes structured JSONL plus a Markdown summary table. Fixture tests cover happy path, failed AC, scope violation, invalid manifest refusal, and worktree cleanup."
    check:
      command: node --test tests/router-benchmark.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "`docs/ROUTER.md` documents `ops/router_benchmark.mjs` and its manifest/scoring contract, and `docs/research/router-frontier-benchmark.md` records the stratified benchmark rubric and baseline evidence table (citing public benchmarks and Orbit's existing ledger gaps)."
    check:
      command: grep -q 'router_benchmark.mjs' docs/ROUTER.md && test -f docs/research/router-frontier-benchmark.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, `tests/scan.test.mjs` included; final-head `ci-ok` is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: lib/router/profiles.mjs
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: doc
      ref: docs/ROUTER.md
    - kind: doc
      ref: docs/research/router-routed-vs-default.md
  outputs:
    - kind: path
      ref: ops/router_benchmark.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC2
    - kind: doc
      ref: docs/research/router-frontier-benchmark.md
      ac:
        - AC2
  effects:
    writes:
      - ops/router_benchmark.mjs
      - tests/router-benchmark.test.mjs
      - docs/ROUTER.md
      - docs/research/router-frontier-benchmark.md
    changes:
      - cli-surface
      - run-log
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2342c-d51e-79f3-81aa-ca5f2beba39c, usage: { input: 125298, cache_read: 4848384, output: 26929 }, context_pct: 62.8 }
---

Operator request (2026-12-01): before finalizing `orbit-best-guess-v2` routing ladders, Orbit needs a reproducible paired benchmark harness that evaluates candidate Router profiles on real historical tasks from Orbit and any adopted project. Build `ops/router_benchmark.mjs` (with `--manifest <file> [--check] [--out <dir>] [--json]`):

- Reads a JSON/YAML manifest of stratified historical tasks (`ordinary`, `complex`, `consequential`) naming `{ repo, task_id, base_commit, tier, check_commands, writes }` and a list of Router profiles to compare (`opus-high`, `sonnet-high`, `neon-sub-xhigh`, `carbon-sub-high`, `hydrogen-sub-xhigh`, `sol-medium`, `sol-high`, `astra-high`, `astra-62-high`).
- In `--check` mode, validates the manifest, base commits, and profile availability without executing any model.
- In run mode, creates isolated disposable worktrees at each task's `base_commit`, injects a benchmark note forbidding `git push`, PR creation, and merges, runs each profile with identical task briefs, runs the task's acceptance checks and test suite, records structured JSONL results (`first_pass`, `ac_passed`, `wall_ms`, `tokens`, `estimated_usd`, `hook_denials`, `scope_violations`, `confidence`), cleans up disposable worktrees, and renders a Markdown comparison table.
- Ships a documented rubric and manifest schema in `docs/ROUTER.md` and `docs/research/router-frontier-benchmark.md` so live paired runs across Orbit and adopted downstream projects produce empirical evidence for `orbit-best-guess-v2`.

## Agent decisions

Agent decision (2026-12-02, yolo): use one detached worktree in a private, depth-one Git repository per trial. Why: this preserves the historical commit identity and keeps later solutions, publishing remotes and shared refs out of the worker's repository. Alternatives: link a worktree directly to the source (rejected: it shares refs and solution history); export a file archive (rejected: commands that inspect the Git revision would lose the base identity).

Agent decision (2026-12-02, yolo): run the named subscription profiles directly with their native harness settings and score every completed turn once. Why: independent checks can compare identical briefs without dispatch recovery, backlog closure or publishing credentials. Alternatives: run ordinary headless dispatch (rejected: it has delivery and recovery side effects); infer pass rates from landed PRs (rejected: the historical ledger has no paired first-pass observations).

Agent decision (2026-12-02, yolo): default the brief to the pinned project backlog file and the suite to a declared npm test script, with manifest overrides for both. Why: the six required task fields suffice for Orbit and other toolchains can supply their own objective and suite. Alternatives: read the current backlog (rejected: landed solution notes can leak into the brief); assume all projects use npm (rejected: adopted projects can use other test runners).
