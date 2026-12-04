---
id: T-MW30UA9DTRKH
title: "Delegation guidance: one text for every model, delivered per harness through a registry entry"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW30UA5A22JX
blocked_reason: null
created: 2026-11-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-05-when-should-a-parent-agent-hand-work-to-a-child.md", session: 1bad4e94-a63b-40ff-ac24-59cfbb7a4792 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A session in an adopted repository receives one harness-neutral guidance text: through the session-start hook on Claude, the managed block in the global AGENTS.md on Codex, and the dispatch brief on Mirror, each asserted through its real entry point, and the rendered session text stays within BYTE_BUDGET (plugin/lib/operations.mjs)."
    check: { command: "node --test tests/delegation-guidance.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Every harness row in chain/harnesses.mjs names its guidance delivery and child route, or 'none: stay inline'. A row without them fails a test, so a new harness cannot be added silently; a routed Codex launch and an unqualified Mirror are told no child route exists, never a tool they lack."
    check: { command: "node --test tests/delegation-guidance.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md's 'Side by side' gets a guidance row covering Claude, Codex and Mirror, and a changelog fragment (changelog.d/t-mw30ua9dtrkh.md) says what the next orbit update changes and how to opt out."
    check: { command: "grep -qi 'delegation guidance' docs/PROVIDERS.md && grep -qi 'delegation guidance' changelog.d/t-mw30ua9dtrkh.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: doc, ref: docs/ROUTER.md, from: T-MW30UA5A22JX }
    - { kind: path, ref: chain/harnesses.mjs }
    - { kind: path, ref: plugin/lib/operations.mjs }
    - { kind: path, ref: plugin/hooks/operations-list.mjs }
    - { kind: path, ref: lib/codex-agents.mjs }
    - { kind: path, ref: lib/mirror-adapter.mjs }
    - { kind: path, ref: ops/mirror_dispatch.mjs }
  outputs:
    - { kind: interface, ref: "delegation guidance at Claude session start, in the Codex AGENTS.md block and in the Mirror brief", ac: [AC1] }
    - { kind: interface, ref: "chain/harnesses.mjs HARNESSES guidance delivery and child route fields", ac: [AC2] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC3] }
    - { kind: doc, ref: changelog.d/t-mw30ua9dtrkh.md, ac: [AC3] }
  effects:
    writes: [chain/harnesses.mjs, plugin/lib/operations.mjs, plugin/lib/delegation-guidance.mjs, plugin/hooks/operations-list.mjs, plugin/hooks/hooks.json, lib/codex-agents.mjs, lib/mirror-adapter.mjs, ops/mirror_dispatch.mjs, ops/dispatch_headless.mjs, docs/PROVIDERS.md, changelog.d/t-mw30ua9dtrkh.md, tests/delegation-guidance.test.mjs, tests/harnesses.test.mjs, tests/operations-list.test.mjs, tests/install.test.mjs, tests/mirror-dispatch.test.mjs]
    changes: [plugin-hook, chain-brief]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 6.008461, session: 007dc382-eafc-4771-870a-7d1a46cf6b0b, usage: { input: 208, cache_creation: 203714, cache_read: 15415084, output: 64745 }, context_pct: 21.8 }
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: the tier hint said standard beside a high consequence (it writes under plugin/hooks/) and a complex task; it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Nothing else was changed. Every non-suite check was run at this head and fails today, as it should.

Parents make almost no child calls (53 in 12,634 turns in a 14-day local sample), and the briefs say nothing about when
to delegate (chain/briefs/AGENT.md covers headroom and caps). Add short guidance for every model Orbit uses.

The text, about 60 words, may be tightened but must keep each rule: default to staying inline; hand off big output with
a short conclusion when many turns remain; name what the child must return, with its evidence; the parent keeps the
writing; one child at a time unless independent; heavy runs through `orbit load run`; check claims you will act on;
script exact repeats. Do not promise a cheaper model: that holds only under a routed launch.

Scope: extend the harness registry with capability fields, not literal harness branches
(PH13B8C25F462A7B1B192C-S1-CAPABILITY_FIELD_NOT_LITERAL). Reuse `plugin/lib/operations.mjs`, `lib/codex-agents.mjs` and
the Mirror brief path (`lib/mirror-adapter.mjs`, `ops/mirror_dispatch.mjs`). Mirror has no plugin parity, so its brief
is the delivery; confirm whether Mirror has a native child route and record the answer in its row. S14 and S15 update
the child-route values when they land. A wording override per row is allowed only when use shows a gap.

Measured basis, in the idea note: about $0.36 per 14 days and about 0.06% of a median context for the text, no new
process. These are list-price estimates from Claude transcripts; Codex was not measured. Compliance is not proven by the
text being there (PH4055B8F9A0662C0A2637-S1-PHRASE_PINS_NOT_RUNTIME_PROOF): T-MW30UAPFFGWB reports child use per harness and model.

Operator decision (2026-11-05): whatever guidance approach is chosen must translate across Codex, Claude and Mirror (Beam), and ideally be ready for others. The text's cost (about $0.36 a fortnight) is acceptable; the operator's concern is latency, context rot and local CPU.

Operator decision (2026-11-05): same treatment for all models used within Orbit: capture all. The operator treats this as a major design choice to think through carefully, and requires design-map consultation, particularly on harness engineering and multi-agent systems, before committing to a design. Status: agreed in principle, not committed.

Tests that prove it: tests/delegation-guidance.test.mjs runs the real hook as a child process on stdin JSON, renders the
Codex block under a temporary HOME, builds a Mirror launch plan over a fixture, and walks every harness row. A malformed
hook input prints nothing and never blocks a session start.

## Reconciliation, 2026-11-17

The changelog criterion now names the fragment under changelog.d/: CI refuses a direct edit to CHANGELOG.md's [Unreleased].

## Agent decisions

Agent decision (2026-12-04, yolo): keep BYTE_BUDGET at 2000 and fit the guidance by shortening the operations list's purposes, examples, reference line and Drain note (commands, phrasings, the Mint and Identify notes untouched). Why: the operator named context rot as the concern, and the AC asks the session text to stay within the budget; the list had grown to 1917 of 2000 bytes since the idea note measured 1,100. Alternatives: raise BYTE_BUDGET to about 2400 (rejected: grows every session's context, the cost the operator cares about); drop the "Requests like" phrasings from the render (rejected: docs/research/operations-routing.md measured the list with them).

Agent decision (2026-12-04, yolo): the guidance text and route vocabulary live in plugin/lib/delegation-guidance.mjs, which imports nothing, and chain/harnesses.mjs imports its route constants. Why: the plugin's hooks run from a cached copy of plugin/ with no chain/ beside it (~/.claude/plugins/cache/orbit/orbit/<version>), so the hook cannot import the registry. Alternatives: the hook imports chain/harnesses.mjs (rejected: breaks under the plugin cache); duplicate literal strings in both (rejected: they would drift; the test ties the hook's text to the claude row instead).

Agent decision (2026-12-04, yolo): Mirror's child route is 'none: stay inline'. Mirror 0.1.1 ships a built-in `subagent` tool (mirror/cli/agents.py builtins()), recorded as unqualified in lib/mirror-adapter.mjs CAPABILITIES.subagent. Why: Orbit has no route, observation or receipt for its children. Alternatives: name the subagent tool (rejected: unqualified, and the AC says an unqualified Mirror is told no route exists); leave the capability unrecorded (rejected: the task asks for the answer in the row).

Agent decision (2026-12-04, yolo): an unrouted Codex session is told 'Codex sub-agents, where your tools offer them'; a routed one, whose launch removes the delegation namespace and whose worker home has no ~/.codex block, is told in its brief that no child route exists (or `orbit router child` as a registered parent). Why: the global block reaches every Codex session, and a model or build may not offer the tool. Alternatives: 'none: stay inline' for every Codex session (rejected: false where Codex offers sub-agents); name spawn_agent outright (rejected: a tool some sessions lack).

Agent decision (2026-12-04, yolo): an opt-out, ORBIT_DELEGATION_GUIDANCE=off, checked at every delivery. Why: AC3's changelog fragment must say how to opt out, and none existed; it follows ORBIT_PERSONAL_SYNC=off. Alternatives: a .orbit/config.json key (rejected: the Codex block is global to the machine, not per project); no opt-out (rejected: the fragment must name one).
