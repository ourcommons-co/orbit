---
id: BF-MW3EW1YQ0DAT
title: "Fix the first drain's smaller seedling findings: backlog-state plan in a sandbox, Socrates' temp folder and the design map's Codex setup"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit backlog-state plan` answers inside a seedling's sandbox instead of failing with EPERM when its state folder refuses a write, as `snapshot` does since BF-MW2WV7YH4M1J."
    check:
      command: "grep -q 'backlog-state plan answers when its state folder refuses a write' tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "`orbit design-map setup`'s Codex registration names the reranker's key in `env_vars` when Jev is on, and a server started without `ORBIT_DESIGN_MAP_RUNTIME` uses the CLI's default manifest rather than silently ranking by BM25."
    check:
      command: "grep -q 'design map server uses the default runtime manifest' tests/design-map.test.mjs && node --test tests/design-map.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1ab52-d0da-7481-bb01-b68daed875f9, usage: { input: 126617, cache_read: 5642112, output: 19851 }, context_pct: 57.7 }
---

Three findings the first real drain listed, none of them blocking. All were found by reading the code or inspecting a registration, not by reproducing the failure.

- **`orbit backlog-state plan` and the `harness` snapshot** reach `statePaths()` through `ensureObserver`, so they should still fail with EPERM in a seedling. `--harness` on a snapshot catches it; `plan` does not (from BF-MW2WV7YH4M1J).
- **The Socrates reviewer** (ops/socrates.mjs) runs Codex read-only with no temporary folder, so a here-document should be refused (from BF-MW2WV7DAYZPC). Einstein's half of this is BF-MW3DJISP8OAW; fix Socrates the same way if that task's shared preflight fits, otherwise record why not. A new writable folder here means the operator reviews that part personally.
- **The design map's Codex setup.** `orbit design-map setup` registers `ORBIT_DESIGN_MAP_RUNTIME` but no `env_vars`, so ordinary Codex sessions probably lose the Jev reranker, and any server started without the runtime variable ranks by BM25 with no warning at startup, while the CLI has a default. Overlaps BF-MW3DJJ51O5FS's finding on `mcpMain`: whichever lands second follows the other (from EN-MW2WV7LZXPG6).

Listed as found work by the agents of drain t-mw31ahwt1e2y (T-MW31AHWT1E2Y) and left unminted. Nobody has verified it since, so reproduce it first, and say in the pull request if it does not hold.

Tests: tests/backlog-state.test.mjs and tests/design-map.test.mjs.

## Investigation

Parent: `9f0606bc08b3c2196b8d53ef1e15dde104a988c9`. Before any production edit,
`node --test --test-name-pattern='backlog-state plan answers|design map server uses the default runtime manifest|setup registers the reranker key' tests/backlog-state.test.mjs tests/design-map.test.mjs tests/design-map-setup.test.mjs`
failed all three regressions: plan exited 1 on injected EPERM; Codex registration had undefined
`env_vars`; `readRuntimePolicy` rejected the missing environment override despite an existing default manifest.

Root-cause hypothesis (before the fix): the secondary observer clients in `lib/backlog-state.mjs`
call `ensureObserver` without snapshot's refused-write fallback; `ops/design_map_setup.mjs` registers and
compares only `env`, omitting inherited variable names; `ops/design_map_confined.mjs:38` requires an explicit
manifest although the CLI's `preparedProvider` selects a default. Reusing the read-only collectors and one
manifest resolver, and persisting/comparing Codex's env_vars, should make those exact regressions pass.
An ownership violation, missing explicit manifest or malformed manifest must still fail rather than fall back
past validation. Those negative cases would refute an overly broad recovery implementation.

The three regressions pass after the fix: plan/harness reuse the existing non-persistent collectors on refused
state writes; both runtime clients share `runtimeManifestPath`; setup compares and persists Codex's inherited
key names. Tests also preserve watch refusal, malformed plan reporting and explicit/malformed manifest errors.

Socrates was reproduced on installed Codex 0.166.0 with a 20,000-byte literal here-document:
`codex -c 'sandbox_mode="read-only"' -c 'approval_policy="never"' sandbox -- /bin/zsh -f -c <script>`
exited 1 with `can't create temp file for here document: operation not permitted`. The shared Einstein preflight
has not landed (BF-MW3DJISP8OAW is TODO). Today's `codexPolicyProblem` parses only the seedling profile and
requires network on, whereas Socrates uses a read-only or credential-denying review profile. It does not fit.
No Socrates writable folder is introduced here; follow-up BF-MW3FI0Z4GTSO depends on the shared-preflight task
and explicitly requires personal operator review of the writable-path change.

Agent decision (2026-11-05, yolo): retain Socrates' current permissions and track its confirmed failure in BF-MW3FI0Z4GTSO until the shared preflight lands. Why: the brief permits recording why the shared helper does not fit, and the only existing checker is seedling-specific. Alternatives: duplicate the preflight in Socrates (rejected: diverging policy validation); add a writable folder without preflight (rejected: no evidence that the effective review policy preserves its walls).

Sibling search: all `ensureObserver` callers are now covered; snapshot already had this fallback. Runtime
selection in setup, CLI providers and confined retrieval now shares one resolver. BF-MW3DJJ51O5FS still owns
the seedling server-definition and mcpMain findings; this patch does not change those launch definitions.
Found work: BF-MW3FI0Z4GTSO — Give Socrates a temporary folder after the shared Codex preflight lands.
Lesson: none (the reproduced invariants are tests; the remaining change is explicitly tracked work).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Consulted through MCP after reproduction/hypothesis and before production edits. Retrieval reported
Jev missing-credentials and used cross-encoder ranking; the maps were available.
Queries, in order (project first):
- Project: "What broke when backlog-state read-only observer clients and design-map runtime registration changed?"
- Project: "Why was the Codex seedling temporary folder and policy preflight chosen for Socrates and Einstein?"
- testing-and-verification: "Prefer regression tests at real process boundaries with denied writes and invalid configuration when fixing sandbox fallbacks."
- code-design-and-refactoring: "Prefer reusing existing read-only collectors and one runtime manifest resolver over duplicating fallback logic."
- reliability-and-operations: "Prefer explicit bounded read-only fallback when optional cache writes fail, preserving validation errors and reporting degraded monitoring."
- WELC-11-SIMPLIFY_SKETCHES_REMOVE_DUPLICATION: applied: share runtimeManifestPath across setup/CLI/MCP and exercise it through both provider and real MCP process tests; reuse existing observer collectors.
- none found (project map): returned restricted-server opt-in, CI/backlog, Einstein launch, qualification and model-adoption entries do not apply to this patch's read fallbacks and ordinary user-scope setup.
- none found (testing-and-verification): returned large-stack record/replay, multi-deployment startup and operational game-day guidance; their applies_when conditions do not fit this narrow regression.
- none found (reliability-and-operations): returned correction loops, service discovery and model fallback; this patch changes none of those.

Manual confirmation: the fixed `backlog-state plan --json` under installed Codex 0.166.0's read-only sandbox
exited 0, reported `state: fresh`, `indexed: false`, and `monitoring: unavailable: bounded on-demand reads`.
An isolated real `codex mcp add/get` registration accepted the canonical table plus
`env_vars = ["OPENROUTER_API_KEY"]`; `env` contained only the runtime path. The installed CLI has no `env_vars`
add flag, so setup extends the table it just registered, then its existing inspection verifies the result.
