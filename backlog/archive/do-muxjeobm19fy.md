---
id: DO-MUXJEOBM19FY
title: Design Folio, the document-authoring and review plugin
type: DO
status: DONE
owner: agent
stream: plan
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-07
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      docs/voyager/DESIGN.md is a self-contained proposed design with Baseline, Decisions, Architecture,
      Authoring, Templates, Contracts, Debate, Reader, Permissions, Verification and Delivery sections.
      It distinguishes verified existing interfaces, proposed interfaces and unresolved operator decisions;
      cites the repository sources in this brief; and states the separate plugin, authoring skill,
      eight-template library and replaceable local reader helper boundaries. Packaging, distribution,
      activation/routing and Claude/Codex support or explicit limitations are concrete. It does not claim
      proposed commands already work. The settled operator requirements below are mapped to design sections.
    check: { command: "for s in Baseline Decisions Architecture Authoring Templates Contracts Debate Reader Permissions Verification Delivery; do grep -q \"^## $s\" docs/voyager/DESIGN.md || exit 1; done", expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      The Authoring and Templates sections contain the proposed skill instructions and an outline plus a
      fixture-project example for each of the eight allowed categories. They define sufficient context,
      asking only material missing questions, self-review and explicit routing that avoids double interviews
      or importing the entire Superpowers approval/execution chain. Existing task-kind requirements are
      reused for minted tasks; /unblock is unchanged. Curated examples are runtime guidance, not training a
      model. Project-specific overrides, template versioning and changes to the category allowlist have
      explicit ownership. Provider-specific instructions have a documented fallback or limitation.
    check: { command: "for s in research-report spec implementation-plan minted-task decision-record rollout-plan review-report program-plan; do grep -qF \"$s\" docs/voyager/DESIGN.md || exit 1; done", expected_exit: 0 }
  - id: AC3
    done: true
    text: >-
      docs/voyager/contracts.schema.json defines versioned JSON Schema contracts for Document, OperatorQuestion,
      ReviewSession, DebateRequest and DebateResult in $defs. docs/voyager/examples.json provides named valid
      and invalid examples with the expected outcome and rule for each. DESIGN's Contracts section specifies
      serialization in Markdown, placement alongside existing YAML front matter, identity, revision binding,
      question and answer states, single/multiple-choice and free text validation, unknown fields/versions,
      portable metadata versus local session state, and the state transitions derived from these records.
      It separates operator-answer choices from plan execution checkboxes. The Verification section specifies
      how implementation will validate the examples against the schemas and test semantic transitions.
    check:
      command: >-
        node -e 'const fs=require("node:fs"); const s=JSON.parse(fs.readFileSync("docs/voyager/contracts.schema.json","utf8"));
        const e=JSON.parse(fs.readFileSync("docs/voyager/examples.json","utf8"));
        if (!s.$schema || ["Document","OperatorQuestion","ReviewSession","DebateRequest","DebateResult"].some(k=>!s.$defs?.[k]) || !Array.isArray(e.valid) || !e.valid.length || !Array.isArray(e.invalid) || !e.invalid.length) process.exit(1)'
      expected_exit: 0
  - id: AC4
    done: true
    text: >-
      DebateRequest and DebateResult are usable contracts, not empty future-extension placeholders. Define
      proposition, alternatives, trigger/skip reason, source revision, role/provider selection, externally
      enforced resource and round limits, findings/dispositions, provenance, material dissent and terminal
      results including skipped, resolved, unresolved, capped, failed and unavailable. DESIGN describes
      selective invocation, draft/critique/revision, initiating-author reconciliation, no recursive debate,
      no model-raised budget ceiling, missing-tool behavior and retention/cleanup. It separates a planning
      aid from verification or human authority. Reusing the earlier local tool is optional; its absence
      cannot block this design. The existing one-turn idea critique is not misrepresented as full debate.
    check: { command: "grep -q '^## Debate' docs/voyager/DESIGN.md && grep -q 'DebateRequest' docs/voyager/contracts.schema.json && grep -q 'DebateResult' docs/voyager/contracts.schema.json", expected_exit: 0 }
  - id: AC5
    done: true
    covers: docs-accurate
    text: >-
      Reader compares plausible existing readers with a minimal custom option and makes an evidence-backed
      recommendation. Assess long-document ergonomics, outline/search, tables/images/diagrams, editable
      choices/free text, metadata preservation and concurrent-change handling. Cite current primary sources
      or installed documentation with version/date and identify what remains untested. Specify an explicit
      click/open flow, correct source-agent/window association, a configurable 50/50 same-display layout,
      restoration on the associated review window closing, duplicate opens, several reviews, manual resizing,
      multiple displays, fullscreen, missing permissions, reader failure and a manual fallback. No live
      installation, global configuration change or window automation is required to finish this design.
    check: { command: "grep -q '^## Reader' docs/voyager/DESIGN.md && grep -q '^## Verification' docs/voyager/DESIGN.md && node --test tests/operator-docs.test.mjs", expected_exit: 0 }
  - id: AC6
    done: true
    text: >-
      Permissions states that document eligibility does not open a reader, clicking/saving/closing is not
      approval, and no reader click or generic review is required before push when no required operator
      question remains. Required questions hold only the dependent progression and can be answered in the
      terminal. Specify submission/completion semantics, stale answers, abandoned reviews and agent restart
      behavior. Preserve independent repository/task implementation gates, push/merge authority, headless
      routing and yolo policy; a reviewer cannot invent extra human gates. Resolve how this policy is carried
      into skill instructions and enforced at the responsible workflow boundary.
    check: { command: "grep -q '^## Permissions' docs/voyager/DESIGN.md && grep -q 'OperatorQuestion' docs/voyager/contracts.schema.json && grep -q 'ReviewSession' docs/voyager/contracts.schema.json", expected_exit: 0 }
  - id: AC7
    done: true
    text: >-
      Delivery contains an implementation breakdown with bounded deliverables, file surfaces, dependency
      order, relative points and meaningful verification commands. It covers the authoring skill/templates,
      schema/validator/state handling, reader/window integration and optional debate adapter separately where
      independently reviewable. It names any feasibility spike needed before committing to a reader or link
      mechanism. No implementation is dispatched and no product code, plugin installation or live debate is
      performed by this design task. Clearly identify any blocking product decision without repeating settled
      questions; do not add a mandatory document-review gate merely because this task creates a design.
    check: { command: "grep -q '^## Delivery' docs/voyager/DESIGN.md && grep -q '^## Decisions' docs/voyager/DESIGN.md", expected_exit: 0 }
  - id: AC8
    done: true
    covers: suite-green
    text: >-
      The full suite passes, including backlog lint, the project-specific-data scan and operator-doc link checks.
      The JSON design artifacts parse and the criteria above pass. Run npm ci in the new worktree before
      npm test. No installed checkout or machine configuration is modified.
    check: { command: npm test, expected_exit: 0 }
---

Design Folio (working name), a separate document-authoring and review plugin that works alongside Orbit.
The operator reads many Markdown files, does not edit code, and wants to discuss a document with its drafting
agent while reading it in a simple, ergonomic separate window. The design task ends with the design artifacts
and implementation breakdown, not a working plugin. Follow current repository landing authority; do not infer
permission to implement, install, dispatch or run models from this design assignment.

This brief carries the settled requirements from the 2026-10-07 markdown-viewer brainstorm so a fresh agent
can work without the conversation or machine-local idea note. That note is supplementary, if available via
the project's configured ideas directory; its absence is not a blocker. The first job is to recheck the
current base branch and relevant interfaces, because the brainstorm read snapshot 4cac4fa.

## Settled requirements

- Three parts: one focused document-authoring skill, eight templates with curated examples, and a local
  reader/window helper. Keep the plugin distinct from /unblock, which remains solely for backlog holds.
- Start from existing instructions, source material and conversation. Ask focused terminal Q&A only for
  missing information that could materially alter scope or the result. Never repeat an already answered
  question. Write and self-check a document using the chosen template. Residual questions that need long
  context may be answered inline, with checkbox selections or free text, or in the terminal.
- Bounded category enum: research-report, spec, implementation-plan, minted-task, decision-record,
  rollout-plan, review-report, program-plan. These cover research reports; specifications; implementation
  plans; newly minted tasks; architecture/options decisions; rollouts/migrations/rollback; consolidated
  reviews/postmortems; and batch/program plans. Logs, handoffs, cursors, status updates and arbitrary Markdown
  are not automatically enrolled. Adding a category is an intentional configuration/template change.
- Give eligible documents a validated, versioned label. Do not infer eligibility from a title or extension.
  An illustrative marker from the brainstorm was an orbit-doc JSON HTML comment in the body after existing
  front matter; choose and justify the final representation. Preserve existing backlog/program formats.
  Stable IDs and schema/template versions are portable; local paths, agent sessions and window IDs are local.
- Offer a clickable review link only after the draft is written. Generating, labeling or saving a document
  never opens it. Clicking opens or focuses its review window and pairs it with the correct Ghostty agent
  window, default 50/50 of usable display space. Closing restores the prior layout, normally maximized.
  It is two application windows, not an embedded GUI inside a terminal pane. Include a command fallback.
- Reading is optional unless a required operator question is unresolved. There is no click-before-push or
  generic review gate. Existing implementation and landing authority still applies. Resolve required
  questions before dependent work proceeds; do not pause unrelated work. A saved draft, click, checkbox
  toggle or window close must not silently authorise execution, publishing or merging.
- Prevent concurrent agent/operator edits from losing answers. Bind responses to a document revision and
  define an explicit completion mechanism; a terminal message that saved answers are ready is a possible
  first version, not yet a final choice. Unanswered, rejected and deferred are distinct states. Implementation
  task checkboxes are not operator questions. Optional comments do not become required answers.
- The drafting agent may selectively choose independent critique or bounded debate when it can name a
  consequential technical decision that further scrutiny could change. Research missing facts first; ask
  the operator about intent or authority rather than having agents vote on it. Debate does not become a
  routine stage for every document, an acceptance test, or a new human approval gate.
- Debate contracts must exist in this design even if runtime implementation is a later task. Specify the
  generic protocol and extension boundary during this task. A missing earlier executable is not a reason
  to leave those schemas undefined or block the document-authoring core.
- Keep Orbit general and preserve both supported agent workflows. Reader choice, plugin packaging,
  completion mechanics and precise schema/round limits are design decisions, not yet settled product facts.

## Verified starting points and decisions to preserve

- plugin/commands/unblock.md: backlog-only clustered Q&A, dated decisions and its own worktree/landing flow.
  T-MUV5RY7D8T3N delivered it; do not extend or invoke that operational flow for document authoring.
- ops/backlog_mint_brief.mjs and docs/TEMPLATES.md: existing interview, task-kind required criteria and
  landing authority. T-MUV5TF88XFS5 delivered task templates. Reuse these contracts for minted-task documents.
- ops/backlog.zsh and ops/backlog_view.mjs: Enter opens a task, d dispatches; T-MUVZAAOTUCQ5 established
  that separation and T-MUVZAARE8429 adds progress. Folio is not a replacement task-dispatch surface.
- ops/agent-deck.applescript and ops/tab_status.mjs: stable project/tab identity and maximization.
  T-MUV6RM12EGSO requires preserving unrelated windows and avoiding mutable titles as identity.
- Ghostty's installed documentation inspected during the brainstorm supported URL/OSC 8 hyperlinks but
  marked custom regex link configuration unavailable. Its window scripting exposed stable IDs, not a bounds
  property; the OS window interface exposed size/position. These are feasibility leads, not proof of a
  working reader integration; reverify against current primary documentation and actual output surfaces.
- Superpowers brainstorming and writing-plans version 6.4.1 were inspected as references. They supply useful
  intent discovery, spec/plan structure and self-review, but also explicit pre-planning/pre-implementation
  approvals, a spec commit step and execution handoffs. Those are not generic pre-push gates. Route Folio
  authoring explicitly and reuse compatible practices, without blindly invoking the complete chain,
  disabling unrelated skills or editing an installed vendor plugin. Check provenance before copying material.
- chain/briefs/AGENT.md and plugin/lib/autonomy.mjs: headless routing and established grants. Preserve an
  explicit task-specific gate, such as DO-MUW8WRA5FLE3, without inventing one for every document.
- ops/review_once.mjs is one read-only critique of an idea note, not full debate. docs/OPS-MENU.md references
  an earlier tools/plan-debate implementation, but that executable was absent from the available checkouts.
  NF-MUW7E3BY1O7Q is proposed program-to-agent messaging, not a shipped operator-document response channel;
  see docs/research/program-transports.md. Do not depend on that task simply because both involve questions.

## Earlier debate lessons carried into this handoff

Retained reports from a previous adopting project documented a drafter/reviser and independent critic,
numbered findings with severities/dispositions, versioned artifacts and an initiating-agent reconciliation.
Those reports described useful factual corrections, but also a false premise both models accepted and
requested material lost during rewriting. Require evidence and requirement-coverage checks after debate;
convergence alone is insufficient. The original local tool was described as gitignored and was not recovered.

The reports also described reviewer complexity labels overriding a round budget in the prompt, attachment
validation failing after paid model work, and stale supervisors/snapshots. Enforce limits in code outside the
models, validate structured output before archival, and define owned-resource cleanup. A three-review-round
ceiling is a candidate, not an agreed default; define what a round counts and cap total calls/resources too.
Retain useful dissent and short provenance in the document, with transcripts separate. If the original tool
is later located, inspect it for reuse; this self-contained account is sufficient to design the generic
protocol without a machine-specific dependency or a live debate.

## Scope and dependency rationale

Relative effort: 5 points for design across authoring policy, interoperable contracts and platform integration.
depends_on is empty: the required Orbit foundations are already present; the program design and proposed
message protocol are adjacent work, not prerequisites. Recheck this against the current baseline and explain
any newly discovered dependency. Do not mint or dispatch implementation tasks merely to complete this task;
provide their proposed breakdown in Delivery for the subsequent handoff.

Keep settled requirements separate from recommendations still needing design. A question is warranted only
when evidence and existing instructions cannot resolve a material decision; ask one at a time. No novel
mandatory human design gate is introduced by this task. Use current repository authority for publication,
and stop at the design scope even if publication is already authorised.
