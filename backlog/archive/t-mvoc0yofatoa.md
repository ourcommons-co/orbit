---
id: T-MVOC0YOFATOA
title: Integrate Claude Design and Refero into authenticated UI workflows
status: DONE
owner: agent
stream: implement
points: 8
depends_on:
  - RS-MVNHYCNWB8M8
blocked_reason: null
created: 2026-10-25
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    done: true
    text: Real UI flow entry points deliver Refero skill plus authenticated read-only MCP research and a supported Claude Design artifact/handoff path for Claude-led and Codex-led work. Capability preflight separates installed, auth-required, unavailable, error and ready states; non-UI work gets no calls/prompts. Fixture tests cover both providers and strict MCP isolation.
    check:
      command: node --test tests/ui-design-flow.test.mjs
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    done: true
    text: UI brainstorm/spec/implementation/check flows surface existing cross-domain map entries, record reference IDs and the selected design revision, map observable state examples, and compare rendered results with the design. Functional and accessibility checks require their own evidence. Read-only brainstorming hands cloud creation/uploads off to a visibly scoped design session; it does not gain unrestricted write tools. Required live outputs remain pending without access; headless auth never loops.
    check:
      command: node --test tests/ui-design-flow.test.mjs
      expected_exit: 0
  - id: AC3
    covers: docs-updated
    done: true
    text: docs/UI-DESIGN.md documents interactive authentication, Refero skill and MCP setup, current supported Claude Design capabilities, provider limits, permission/handoff boundaries, retry/fallback states, UI evidence and a bounded authenticated smoke trial. docs/CONFIG.md and operator help match shipped configuration and commands; no undocumented vendor endpoint, token in shared config or invented slash command is advertised.
    check:
      command: test -f docs/UI-DESIGN.md && node --test tests/operator-docs.test.mjs tests/operator-help.test.mjs tests/ui-design-flow.test.mjs
      expected_exit: 0
  - id: AC4
    covers: suite-green
    done: false
    text: The whole suite passes, including scan and operator documentation tests.
    check:
      command: npm test
      expected_exit: 0
type: NF
kind: feature
---

Implement the operator-requested integration designed in docs/research/design-map-ui-spec-coverage.md.
Claude Design and Refero are default tools for configured UI brainstorming/design and substantial UI
implementation/check sessions, not another optional pointer. Small fixes can reuse an existing design.
The map supplies engineering constraints, Refero supplies contemporary visual/screen/flow references, and
Claude Design supplies inspectable alternatives and a selected target. None substitutes for verification.

Before implementation, recheck primary vendor docs and the actual installed client capabilities. Refero's
official package bundles skill/reference files with OAuth MCP at https://api.refero.design/mcp; live research
requires an entitled account. Use client-native authentication; never collect tokens into task artifacts.
Claude Design's artifact and standalone routes are changing: the standalone site closes in December 2026.
Use documented current integration/export capabilities, capability-detect them, and never invent a generic
Design MCP endpoint or treat Claude Code slash commands as Codex tools. Authentication requires the operator;
prepare all local/config/fixture work first and keep the real smoke result pending until access is available.
Do not buy subscriptions. No successful live-use claim from mocks alone.

Current integration seams: ops/brainstorm.mjs mcpServers is command/args-only and its Claude launcher uses a
strict MCP config; plugin/lib/config.mjs validates that schema. Extend provider plumbing or supported plugin
delivery coherently without bypassing the strict allowlist. Research MCP servers must refuse writes: cloud
artifact generation/upload needs a scoped design-session handoff with named inputs/output, not a blanket
relaxation of brainstorming. User/session instructions outrank third-party skill defaults. Carry the same
UI evidence into ops/brainstorm_brief.mjs, ops/task_brief.mjs and lib/design-map-brief.mjs as appropriate;
do not change multiple chain-brief sections in one PR. Keep existing configurations valid.

Tests that prove it: add tests/ui-design-flow.test.mjs over real exports/launch entry points with temporary
HOME and repository fixtures from tests/helpers/ops-fixture.mjs, stripping inherited ORBIT_* values. Stub
only external provider processes. Assert observable selected tools/brief output/handoff artifact paths,
auth-required vs usable outcomes, no tokens, both providers, expired auth, missing entitlement, missing
plugin, tool errors, headless behavior, non-UI no-op, and selected-artifact drift. Assert the brainstorm
remains read-only and cannot smuggle cloud-write tools through Refero. Extend existing config/brainstorm
and operator-docs/help tests and affected mappings. Add an operator-run authenticated smoke covering one
Refero research result, a Claude Design artifact/handoff, rendered comparison and actual a11y/functional
results; report capability limits. Kind template: templates/kinds/feature.md. All named new interfaces and
paths are proposed until implemented. New checks intentionally fail at mint time.

## Agent decisions

- Agent decision (2026-10-26, yolo): Refero reaches a UI brainstorm as Orbit's one fixed research server (the official `https://api.refero.design/mcp`, read-only, admitted by hostname for Codex and named under `--strict-mcp-config` for Claude) switched by the boolean `uiDesign.refero`, not through a generalised remote `brainstorm.mcpServers` entry. Why: a URL-bearing config schema would let any remote host, writes included, ride into the read-only brainstorm, and the task forbids an invented or configurable Design endpoint. Alternatives: extend `brainstorm.mcpServers` with `{ url }` entries (rejected: a blanket relaxation of the strict allowlist that the brainstorm's write contract cannot check); deliver Refero only through each client's plugin with no Orbit plumbing (rejected: Claude's `--strict-mcp-config` drops plugin servers and Codex's launch switches unknown servers off, so the research would never reach the sandbox).
- Agent decision (2026-10-26, yolo): the Claude Design handoff is a record in the task worktree (`design/handoffs/<task id>/HANDOFF.md`: named inputs, the output folder, the selected artifact, revision and export hash) that the task's own dispatched session works to, with `/design` run in the attended Claude tab and Codex consuming the export; a brainstorm writes a `## Design handoff` note section and mints a `ui`-tagged task. Why: Claude Design has no MCP server or API (verified 2026-10-26), `/design` is an interactive built-in skill, and the task's authorization already covers writes in its worktree. Alternatives: a dedicated `orbit ui-design session` launcher opening a special Claude tab (rejected: a new launch site with its own permissions for a flow the dispatched task session already covers); let the brainstorm create the artifact itself (rejected: it is read-only by mechanism and a cloud upload is a write).
- Agent decision (2026-10-26, yolo): UI scope is explicit only: a task `tags: [ui]` entry (now carried by `list --json`), a `#ui` or `ui:` topic tag, or `--ui`; `uiDesign.tags` extends the tag list. Why: keyword inference from titles would prompt for sign-in and call tools in non-UI sessions, which the criteria forbid. Alternatives: infer from title and summary words (rejected: false positives trigger login prompts and research in unrelated work); route every `kind: feature` task (rejected: most features have no UI).
