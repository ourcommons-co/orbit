---
id: T-MXAB58WCQHLK
title: "Add bugbash runtime hunting: drive a local or declared-staging web app in a browser and probe the project's CLI and API"
type: NF
status: TODO
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - T-MXAB58FTR9JT
  - T-MXAB597NJB5K
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-bugbash-feature.md", session: f2a80755-2045-4bf2-957c-0503a11d4537 }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "Config: `bugbash.app` ({ start, reset, baseUrl, readyPath, startTimeoutSeconds }) and `bugbash.staging` (a list of URLs) validated in `plugin/lib/config.mjs` (tested in `tests/config.test.mjs`). A `baseUrl` whose host is not loopback is refused. A staging URL is honoured only when the main checkout's .orbit/config.json lists it; a worktree's config cannot add one. `--target <url>` outside both is refused with exit 2. Named tests in tests/bugbash-runtime.test.mjs: 'non-loopback baseUrl refused' and 'worktree config cannot add a staging URL'."
    check:
      command: "grep -q 'non-loopback baseUrl refused' tests/bugbash-runtime.test.mjs && grep -q 'worktree config cannot add a staging URL' tests/bugbash-runtime.test.mjs && node --test tests/bugbash-runtime.test.mjs tests/config.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: "App lifecycle: with `bugbash.app` set, Orbit runs `reset`, then starts the app in a run-owned worktree, waits for `readyPath` up to the timeout, and stops its process group when the run ends: on success, failure, SIGTERM and timeout. A fixture app (a small node http server) proves each path; a start that never becomes ready ends the run `failed` with the reason and leaves no process. Named test: 'app process group is stopped on every exit'."
    check:
      command: "grep -q 'app process group is stopped on every exit' tests/bugbash-runtime.test.mjs && node --test tests/bugbash-runtime.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: "Browser source: the hunt launch adds a browser MCP server (Playwright MCP or the method's choice) to its MCP config and allowlist only when the browser source is on and an app or staging target is set. `--dry-run` lists it, and screenshots and console/network logs are written under `<runDir>/evidence/`. Without a target the browser source is skipped with a ledger reason, not silently dropped. The headless dispatch routes and T-MWY27TYFKW29's catalogue rows stay unchanged. Navigation, redirects and page requests to an origin outside the declared target are blocked and logged, not only the start URL. A fixture app that redirects and fetches off-origin proves it. Named tests: 'browser server only for a declared target' and 'off-target navigation is blocked'."
    check:
      command: "grep -q 'browser server only for a declared target' tests/bugbash-runtime.test.mjs && grep -q 'off-target navigation is blocked' tests/bugbash-runtime.test.mjs && node --test tests/bugbash-runtime.test.mjs tests/plan-compile.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: behaviour-test
    text: "CLI/API source: probes run with a scratch HOME, inherited ORBIT_* variables stripped, process-level endpoint containment permitting only the declared target and blocking undeclared endpoints, and writes only under the run folder; findings carry the exact command and output. Named tests: 'cli probing runs in a scratch HOME' and 'cli-api probing permits declared target and blocks undeclared endpoint'."
    check:
      command: "grep -q 'cli probing runs in a scratch HOME' tests/bugbash-runtime.test.mjs && grep -q 'cli-api probing permits declared target and blocks undeclared endpoint' tests/bugbash-runtime.test.mjs && node --test tests/bugbash-runtime.test.mjs"
      expected_exit: 0
  - id: AC5
    covers: docs-updated
    text: "Review item: one completed live hunt with both `browser` and `cli-api` sources against a hermetic local web-app + CLI fixture project whose `PLAN.md` passes `validatePlan` (0 or >=1 findings valid; failed launches fail the check) is recorded in `docs/BUGBASH.md` `## Live proof` by run id, provider, sources, finding count, and `validatePlan` result, alongside external-project operator usage instructions. Nothing project-specific is named (`tests/scan.test.mjs`)."
    check:
      command: "grep -q '^## Live proof' docs/BUGBASH.md && grep -qE 'run: [0-9]{4}-[0-9]{2}-[0-9]{2}' docs/BUGBASH.md && grep -q 'browser' docs/BUGBASH.md && grep -q 'cli-api' docs/BUGBASH.md && grep -q 'validatePlan' docs/BUGBASH.md && ! grep -qE 'outcome:[[:space:]]*failed' docs/BUGBASH.md"
      expected_exit: 0
  - id: AC6
    covers: docs-updated
    text: "docs/CONFIG.md documents `bugbash.app` and `bugbash.staging`. docs/PROVIDERS.md's 'Browser and computer use in a headless dispatch' notes that the bugbash hunt launch, not dispatch, carries a browser server. docs/BUGBASH.md `## Runtime sources` covers both sources and the staging write risk. changelog.d/t-mxab58wcqhlk.md has one bullet."
    check:
      command: "grep -q 'bugbash.staging' docs/CONFIG.md && grep -q 'bugbash' docs/PROVIDERS.md && grep -q '^## Runtime sources' docs/BUGBASH.md && test -f changelog.d/t-mxab58wcqhlk.md"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/bugbash.mjs", from: T-MXAB58FTR9JT }
    - { kind: path, ref: "ops/brainstorm.mjs" }
    - { kind: doc, ref: "docs/PROVIDERS.md" }
    - { kind: path, ref: "templates/capabilities.yaml" }
  outputs:
    - { kind: path, ref: "ops/bugbash_runtime.mjs", ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: "tests/bugbash-runtime.test.mjs", ac: [AC1, AC2, AC3, AC4] }
    - { kind: doc, ref: "docs/BUGBASH.md", ac: [AC5, AC6] }
    - { kind: doc, ref: "docs/CONFIG.md", ac: [AC6] }
  effects:
    writes:
      - "ops/bugbash_runtime.mjs"
      - "ops/bugbash.mjs"
      - "plugin/lib/config.mjs"
      - "tests/config.test.mjs"
      - "tests/bugbash-runtime.test.mjs"
      - "docs/BUGBASH.md"
      - "docs/CONFIG.md"
      - "docs/PROVIDERS.md"
      - "changelog.d/t-mxab58wcqhlk.md"
    changes: [config-schema, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

The two runtime hunt sources. Headless launches show no browser today (docs/PROVIDERS.md: observed absent in 74 Claude runs; Codex's browser features are disabled in isolated launches), so the hunt launch wires its own browser server deliberately, for this launch only.

Staging writes hit a shared environment, so the allowlist follows the `pm.allow*` precedent: only the main checkout's config can grant it. Production is never a target. Per the 2026-12-07 operator decision, the live-proof criterion runs against a hermetic local web-app + CLI fixture project (no external pilot project prerequisite) alongside external-project operator usage instructions in docs/BUGBASH.md.

## Decisions carried from the seedling

Operator decision (2026-12-05): v1 hunt sources are all four: static repo scan, records and signals, runtime browser on a web app, and runtime CLI/API probing.
Operator decision (2026-12-05): runtime hunting may drive a local app that Orbit starts, or a staging URL the project declares; never any other URL (chosen over local-only and over any operator-supplied URL).
Operator decision (2026-12-05): a hunt starts on demand, with an optional focus (an area, or changes since a ref); no schedule or post-merge trigger in v1.
Operator decision (2026-12-07): serialize T-MXAB58WCQHLK after T-MXAB597NJB5K to prevent parallel write collisions, point config writes to plugin/lib/config.mjs + tests/config.test.mjs, require process-level endpoint containment test in AC4, and replace the external pilot prerequisite in AC5 with a completed live browser + CLI/API hunt against a hermetic local web-app + CLI fixture project recorded in docs/BUGBASH.md ## Live proof alongside external-project usage instructions per the pre-drain Socrates critique of T-MXAB5A9S9HAV (chosen over parallel writes, nonexistent config path refs, and blocking on an unnamed external app).

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).
