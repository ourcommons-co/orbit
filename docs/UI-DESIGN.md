# UI design tools: Refero and Claude Design

[Documentation index](README.md)

Refero and Claude Design are the default tools of a UI-scoped session in a project that has adopted Orbit: a
brainstorm, a task's specification, its implementation and its checks. They are not another optional pointer. The
design map supplies engineering constraints, Refero supplies contemporary visual, screen and flow references, and
Claude Design supplies inspectable alternatives and the selected target. None of them is verification: functional
and accessibility checks need their own evidence. The decision and its evidence are in
design-map-ui-spec-coverage.md (retired research doc), "Proposed Claude Design and Refero
integration"; this page is what shipped.

| Checked against | Date | Live documentation |
|---|---|---|
| Claude Code `2.1.310 (Claude Code)` | 2026-10-26 | https://code.claude.com/docs/llms.txt |
| `codex-cli 0.163.0` | 2026-10-26 | https://learn.chatgpt.com/docs/llms.txt |
| Refero plugin `refero` 1.0.3 | 2026-10-26 | https://github.com/referodesign/refero_skill, https://doc.refero.design/mcp/getting-started |

Recheck every vendor fact here after a client or plugin upgrade: both vendors' surfaces are changing.

## What is UI-scoped

Nothing is inferred from a title or a summary. A session is UI-scoped when one of these holds:

- a task carries an explicit tag in `uiDesign.tags` (default `ui`) in its front matter (`tags: [ui]`; the built-in
  backlog's `list --json` carries `tags`, lower-cased);
- a brainstorm topic carries the tag, as a `#ui` word or a `ui:` prefix, or the launch passes `--ui`
  (`ops/brainstorm.mjs command ... --ui`, `ops/brainstorm_brief.mjs ... --ui`);
- the operator runs `orbit ui-design` with no task or topic to judge.

A session that is not UI-scoped gets no tool call, no login prompt and no UI section in its brief. `orbit ui-design
scope` prints the verdict and exits 0 when UI-scoped. `uiDesign.enabled: false` switches the flows off for a project
([CONFIG.md](CONFIG.md#keys)).

## The tools, as verified

**Refero.** The official package bundles one design skill, `refero-design`, and one read-only MCP connection: http at
`https://api.refero.design/mcp`, signed in with OAuth in the client. The skill's bundled craft references work without
an account; live research (styles, screens, flows) needs a paid Refero plan, and a plan refusal is recorded as
`missing-entitlement`, not as a failure of this integration. Install it in the client, never by hand-copying a
token anywhere:

| Client | Install | Sign in once |
|---|---|---|
| Claude Code | `/plugin marketplace add referodesign/refero_skill`, then `/plugin install refero@refero`. The plugin also arrives as a claude.ai synced plugin (`refero`) when the account has the connector | `/mcp` in the tab, or `claude mcp login refero` in a shell |
| Codex | `codex plugin marketplace add referodesign/refero_skill`, then `codex plugin add refero@refero`; restart Codex | the first connection opens the browser; `codex mcp login refero` repeats it |

The connection's tools are `refero_search_styles`, `refero_get_style`, `refero_search_screens`, `refero_get_screen`,
`refero_get_similar_screens`, `refero_get_screen_image`, `refero_search_flows` and `refero_get_flow`: reads, all of
them. Until the operator signs in, a synced plugin's server exposes only its two authenticate tools; that is the
`auth-required` state seen in a session. Orbit never reads, stores or prints the token: the client keeps and
refreshes it. No `.orbit/config.json`, task file, pull request or handoff record carries one, and the config
validator refuses an endpoint or a token under `uiDesign`.

**Claude Design.** A Claude artifact: designs made of artboards on a canvas, edited in a desktop browser, exported per
artboard as PNG or PDF, or as the artifact's HTML or zip archive from claude.ai, with "Handoff to Claude Code" in
its Export menu. In Claude Code, `/design <brief>` drafts artboards (Claude Code 2.1.265 or later, a session where
artifacts are available, an account where the Design template is on; `/design consent` when a reply asks for it),
and `/design-sync` converts a repository's React design system and uploads it to the standalone site at
claude.ai/design, which closes on 2026-12-14; prefer the artifact and its exports. There is no Claude Design MCP
server or API, and Orbit invents none: Codex has no Claude Design surface and consumes an export instead. Both
commands are Claude Code built-in skills in an interactive session; a headless session cannot run them.

## Capability preflight

`orbit ui-design preflight --provider claude|codex [--json]` reads each tool's state from the client's own
inventory (`claude mcp list`, `codex mcp list --json`, `claude --version`, the plugin registries) and never from a
token. With `--task-json` or `--topic` it judges the scope first and probes nothing for work that is not UI-scoped.

| State | Meaning | What the session does |
|---|---|---|
| `ready` | the client reports the Refero connection signed in | research; entitlement shows on the first search |
| `installed` | the plugin or skill is there, or the command exists, and only the session can confirm the rest (a synced plugin's server, `/design` in the tab) | use it; record what the session finds |
| `auth-required` | the client reports sign-in needed, or expired | attended: sign in once (`claude mcp login refero`, `codex mcp login refero`, `/mcp`). Headless: record it, leave the live outputs pending, never retry a browser sign-in (`retry: false`) |
| `unavailable` | no plugin, a Claude Code below the floor, no attended session for `/design`, or Codex for Claude Design | the required live output stays pending; a labelled fallback is never reported as the service |
| `error` | the client failed or reported a failed connection, or a `refero` server at another host | not usable; fix the client first |

The command exits 0 when every tool is usable, 1 when one is not, 2 on a usage error. Its text and JSON are
redacted of anything shaped like a credential before they are printed. The report's `pending` list names the live
outputs the evidence record must leave pending (`refero-research`, `design-artifact`).

## Permission and handoff boundaries

A UI-scoped SEEDLING (brainstorm) keeps a seedling's walls: it writes only Markdown files in its ideas folder (and,
on the built-in backlog, its backlog folder), with `Edit` and `Write` behind the edit guard and its deny rules, and
reads the rest. It gains one server, Refero at its official endpoint, the same way
for both agents: Claude under `--strict-mcp-config` beside context7, pre-approved like the project's own read-only
servers; Codex with the plugin's `refero` kept on and defined at that endpoint, every other plugin server still
switched off, and the launch refused if a server named `refero` points anywhere else. The sandbox, the denied tools,
the Markdown-only writes and the credential denies do not change ([SEEDLING](OPS-MENU.md#seedling-brainstorm-a-read-only-sandbox-for-idea-sessions)).
Creating a Claude Design artifact or uploading anything is not a brainstorm's work: the brief says it cannot do so
here and must not try another way. It hands creation to a visibly scoped design session instead: a `## Design
handoff` section in the idea note naming the inputs (the idea, the map codes, the Refero ids, the constraints and
states) and the output (the task worktree's handoff folder), and a minted task tagged `ui`.

The design session is that task's dispatched session, with the task's own authorization, working to a handoff
record in its worktree:

```text
orbit ui-design handoff init --task T-... --title "..." --input note:~/ideas/....md --input map:AAEG-16-THREE_UX_SURFACES
orbit ui-design handoff select --task T-... --artifact <artifact> --revision <revision> --export <file in the folder>
orbit ui-design handoff check --task T-... [--json]
```

`init` writes `design/handoffs/<task id>/HANDOFF.md` (the folder is `uiDesign.handoffs`, repository-relative, never
outside the worktree) naming the inputs and the output folder: the session makes alternatives for those inputs,
writes only to that folder, uploads no repository wholesale. `select` records the chosen artifact, its revision and
the SHA-256 of the export placed in the folder; it refuses a value shaped like a token. `check` reports `pending`,
`selected`, `drift` (the export changed after selection: reselect deliberately or restore it) or `missing`, and
exits 1 on the last two. The selected revision is the target implementation and checks are compared with; a later
revision needs a new `select`. Claude-led work runs `/design` in its attended tab and exports into the folder;
Codex-led work records the export an operator or a Claude session placed there and builds from it. A small fix
reuses the existing selected design: no new mockups for a button fix.

The operator's choices and the project's own design system outrank the skill's defaults, and a terminal or native UI
needs its own patterns, not web styling.

## UI evidence, in every flow

The task brief (`ops/task_brief.mjs`), the brainstorm brief (`ops/brainstorm_brief.mjs`) and the design-map
consultation (`lib/design-map-brief.mjs`) carry the same procedure and the same record for a UI-scoped session:

1. Preflight, then the one interactive sign-in if needed.
2. Map: the routed domains, plus one query without `--domain` from the concrete problem and topic terms, since UI
   entries sit in every domain; start from `AAEG-16-THREE_UX_SURFACES`, `AAPW-04A-SEMANTIC_ACCESSIBLE_HTML_PROMPTING`
   (its mockup exception is practitioner guidance, not permission to waive accessibility requirements) and
   `SDAE-05-GIVEN_WHEN_THEN_CRITERIA`: entries to inspect, not prescriptions.
3. Refero research with the ids recorded; references are adapted, not copied, and prove no accessibility.
4. The design target through the handoff record.
5. Specification before code: the observable examples the selected revision implies, covering the loading, empty,
   error, success, permission and recovery states, responsive behaviour and the accessibility constraints.
6. Implementation with existing components and tokens; `handoff check` before starting and before finishing.
7. Checks: the rendered result against the selected export at the agreed viewports; keyboard and focus order, names
   and roles, contrast, resize and zoom and the relevant WCAG 2.2 clauses; the functional examples. A tool's visual
   opinion marks nothing passed.

The record, in the pull request body or the idea note:

```text
## UI design evidence
Preflight: <tool: state, ...>
Map: <codes applied, or none found with the query>
Refero: <style, screen and flow ids used, or auth-required | unavailable | skipped: why>
Design: <artifact, revision and export sha256; handoff check: selected | drift | pending>
States: <the observable examples implemented>
Comparison: <viewports, screenshots, mismatches and the fixes>
Functional: <the command and its result>
Accessibility: <the tool, its findings and the fixes>
Skipped: <tool: why, or none>
```

A required live output without access stays pending, never done. `orbit ui-design brief --flow task|brainstorm`
prints the section a brief carries.

## Retry and fallback states

- **Expired or missing sign-in:** the client reports it; the state is `auth-required`. One interactive sign-in by the
  operator; a headless session records it once and moves on with the work that does not depend on it.
- **Missing entitlement:** the connection is `ready` and the first search refuses for the plan. Record
  `missing-entitlement` in the evidence; do not buy a plan inside a task.
- **Missing plugin:** `unavailable`, with the install commands above; the bundled craft references are not available
  either (they come with the plugin).
- **Tool error:** `error`; never a successful check. Fix the client, then preflight again.
- **Headless:** no `/design`, no browser sign-in; the artifact and the research stay pending and the session says so.
- **Selected-artifact drift:** `handoff check` exits 1; the session reselects deliberately or restores the export, and
  the evidence names which.
- **Non-UI work:** no calls, no prompts, no section.

## Smoke trial

`orbit ui-design smoke` prints the bounded operator-run trial: one Refero query, one `/design` artifact exported and
selected, one rendered comparison, one functional run and one accessibility audit, under an hour, in an attended
session after the one sign-in. The operator records the outcome in
[research/ui-design-smoke.json](research/ui-design-smoke.json) and checks it with
`orbit ui-design smoke --check docs/research/ui-design-smoke.json`: a `done` result needs its evidence (the query
and ids; the artifact, revision and export; the viewports, screenshots and mismatches; the audit tool and its
findings and the functional command and its exit), `pending`, `auth-required` and `missing-entitlement` are recorded
outcomes, and a record carrying anything shaped like a credential is refused.

**Status on 2026-10-26: pending.** Authentication requires the operator. On the dev machine the synced Refero plugin's
server exposed only its authenticate tools (`auth-required`); no live query ran, no artifact was made, and no
successful live use is claimed from the fixture tests. Capability limits observed so far are recorded in the smoke
file: the paid plan, the Design template and consent, the Claude Code floor, headless sessions and Codex's lack of a
Claude Design surface.

## Configuration and commands

`uiDesign` in `.orbit/config.json` ([CONFIG.md](CONFIG.md#keys)): `enabled`, `refero` and `claudeDesign` are
booleans (default on), `tags` the task tags that make a task UI-scoped (default `["ui"]`), `handoffs` the
repository-relative handoff folder (default `design/handoffs`). Existing configurations without the key are valid
and get the defaults. `orbit help ui-design` lists the commands; `tests/ui-design-flow.test.mjs` pins the behaviour
over a fixture machine with stubbed clients.
