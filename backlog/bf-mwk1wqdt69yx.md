---
id: BF-MWK1WQDT69YX
title: "Socrates: the Codex reviewer fails on the installed Codex with 'invalid transport' for an overridden MCP server"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When automatic routing switches the Codex reviewer from an operator CODEX_HOME containing a stdio MCP server with an env subtable to a worker CODEX_HOME without that server, Socrates discovers, scans, validates and launches against the worker home; it does not carry a transport-less disable override across homes and the turn starts. A worker URL server remains valid when disabled, and an inventory failure refuses the turn. The test 'the codex reviewer MCP override keeps a valid transport' in tests/socrates.test.mjs reproduces the real routed-home mismatch and fails before the fix."
    check:
      command: "grep -q 'the codex reviewer MCP override keeps a valid transport' tests/socrates.test.mjs && node --test tests/socrates.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "docs/PROVIDERS.md's Socrates row names the Codex version the flags were read for, matching the version the fix was proved on."
    check:
      command: "grep 'ops/socrates.mjs' docs/PROVIDERS.md | grep 'Codex' | grep -qv '0.163.0'"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/socrates.mjs }
    - { kind: doc, ref: "docs/PROVIDERS.md" }
  outputs:
    - { kind: interface, ref: "ops/socrates.mjs --reviewer codex", ac: [AC1] }
    - { kind: doc, ref: "docs/PROVIDERS.md", ac: [AC2] }
  effects:
    writes: ["ops/brainstorm.mjs", "ops/socrates.mjs", "docs/PROVIDERS.md", "tests/socrates.test.mjs", "changelog.d/bf-mwk1wqdt69yx.md", "tests/fixtures/review-coverage-extra/socrates-routing.json"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1ee37-9724-7491-932c-1190d23305a1, usage: { input: 124984, cache_read: 5337600, output: 24989 }, context_pct: 32 }
---

Seen 2026-11-17 on codex-cli 0.169.0: Socrates' Codex reviewer exited with
`invalid transport in mcp_servers.design-map`. The minted hypothesis blamed an inline MCP
override conflicting with an env subtable. Isolated installed-client probes refuted that:
the command-plus-env table and inline override load correctly, and `transport="stdio"`
is ignored as an unrecognized setting. Related: T-MWA9ASKQY63Q and BF-MWITONUOGFG9.

## Reproduction and root cause

Confirmed trigger: automatic routing changes CODEX_HOME after the MCP config has been built.
An operator home defines a stdio `design-map` server with an env subtable. The selected worker
home has an empty config. Before the fix, `reviewTurn` discovers and scans the operator home,
so `codexDisableServers` emits `mcp_servers.design-map.enabled=false` without a transport seed.
`prepareUnattended` then applies `siteRoute` / `codexLaunch`, switching even a read-only review
to the configured worker home. The actual exec sees only the bare enabled override.

The installed Codex 0.169.0 reproduces the exact error with `reviewerArgs` generated under the
operator home and `siteRoute` applied afterward: routed=true, home changed=true, bare override=true;
exec exits 1 with `Error loading config.toml: invalid transport in mcp_servers.design-map`.
This establishes a concrete trigger, not the routing settings of the two historical sightings.
An untrusted project config alone did not reproduce the failure.

Hypothesis stated before changing runtime code: building and validating the MCP config after
routing, under `routed.env`, removes the mismatch. Confirmation requires discovery, validation,
and exec to use the worker home with an operator-only server; a failing same-home case would
refute it. The implemented regression exercises the full CLI with real router activation and
launch adapters; only the external CLI's TOML loading and transport validation are doubled.

Parent runtime HEAD: `03f6d82c5211d8eeb68e6c7e32b898c9d93d5f42`.
Before-fix command:
`node --test --test-name-pattern 'the codex reviewer MCP override keeps a valid transport' tests/socrates.test.mjs`.
Observed exit 1: `socrates: codex exited 1: invalid transport in mcp_servers.design-map`,
assertion `1 !== 0`. The same regression passes after the fix.

## Fix and verification

`ops/socrates.mjs::reviewTurn` routes first, then generates and validates its Codex config
using the routed environment, including refusal diagnostics. It prepends the checked review
argv to the router's model/effort overrides and records a failed outcome if validation throws.
`ops/brainstorm.mjs::codexDisableServers` documents the same-home precondition; its transport
behavior is unchanged. Always seeding a command is invalid for URL-defined servers.

Installed-client verification on codex-cli 0.169.0, scratch homes and a deliberately unavailable
loopback model endpoint: empty, URL-server, and stdio-plus-env worker configs all return inventory
exit 0, emit `turn.started`, and report no invalid transport. The URL server remains disabled
with type streamable_http. No live model completion was required or claimed.

The regression also asserts argv/home consistency, preservation of a worker URL transport,
and refusal of a failed worker inventory before exec. Existing fixed/profile tests retain
their pinned argv behavior. docs/PROVIDERS.md records the proved Codex version.

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when Socrates Codex MCP server overrides changed"; "why was a dedicated CODEX_HOME chosen for routed Codex workers"; "Prefer reproducing failures with the installed CLI over asserting mocked argv when config parsing is version-dependent"; "Prefer changing the proven config merge conflict over adding a transport key when the installed client already accepts stdio overrides"; "Prefer diagnosing the effective layered configuration before changing overrides when a reported CLI startup failure cannot be reproduced"
- CR-02-FAILING_TEST_FIRST_BUG_AGENT: applied: the full routed-home regression fails before the fix and passes afterward.
- PHBE25BE66984CFEAC4D27-S1-CONFIG_SCAN_MISSES_PLUGIN_SERVERS: applied: retained live inventory and final verification in the actual launch home.
- PH863F4BD888EDE6C4578E-S1-CLI_TESTS_USE_SCRATCH_REPO_AND_HOME: applied: routed reviewer tests use a scratch git repo, operator home and worker home.
- none found (code-design-and-refactoring): "Prefer changing the proven config merge conflict over adding a transport key when the installed client already accepts stdio overrides"
- RI-S001-DRILL_THROUGH_TWO_ABSTRACTION_LAYERS: applied: traced Socrates through the routing adapter to installed-client config loading.

## Agent decisions

Agent decision (2026-11-18, yolo): rewrite AC1 around the reproduced routed-home switch and add ops/brainstorm.mjs to the allowed writes for the helper's same-home contract comment. Why: the operator requested recording the criterion and scope changes after the minted hypothesis was refuted. Alternatives: retain the env-subtable-only criterion (rejected: it passes unchanged); test only a standalone bare override (rejected: it misses the real routing trigger).

Agent decision (2026-11-18, yolo): build and verify Socrates' Codex config after routing using the selected environment. Why: the scan, inventory and exec must load the same home. Alternatives: always seed a stdio command (rejected: URL servers reject it); bypass routing for reviews (rejected: removes the authorized provider and model selection).

## Found work

BF-MWM0NUGTONU5 — Build Einstein and design-map repair Codex MCP config in the routed worker home.
Both callers build config before routing; repair also caches operator-home config across turns.
The seedling counterpart is already tracked by BF-MW3DJIGHR527. No same-home helper behavior
was broadened in this task.

Lesson: none. The violated same-home invariant is captured by regression tests and the helper comment.

Local affected-file run: 893 tests passed and two review-inventory checks identified missing dependency-map entries for the new fixture imports. Added tests/fixtures/review-coverage-extra/socrates-routing.json to keep the test selected when its imported router/profile or test helpers change. This is the first publication fix round; no CI recovery rerun was requested.
