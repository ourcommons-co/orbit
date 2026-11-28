---
id: RS-MVNHYCNWB8M8
title: "UI and spec-driven development coverage in the design map: tag or domain, intake sources, then the intake"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-25
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: docs/research/design-map-ui-spec-coverage.md counts the live map's entries about user interfaces and about spec-driven development, by domain, tag and source. It decides between a `ui` or `spec-driven` tag within interfaces-and-apis and process-and-delivery and a new domain, with the cost of changing DOMAINS. It names the kinds of sources an intake needs (general interaction design; an accessibility standard, read as the RFC intake reads a standard; specification by example or BDD), and mints the intake task.
    check:
      command: f=docs/research/design-map-ui-spec-coverage.md; test -f $f && grep -qi 'spec-driven' $f && grep -qi 'accessib' $f
      expected_exit: 0
  - id: AC2
    done: false
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Review item: the report designs Claude Design and Refero (skill and MCP) use across UI brainstorming, specification, implementation and checks, distinguishing authentication/capability states, current provider limits and the read-only brainstorm/design-session boundary. It mints a concrete integration task. Local tests bind the documented current seams and proposal status; PR review assesses the design, not authenticated runtime operation."
    check:
      command: node --test tests/design-map-ui-spec-coverage.test.mjs
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a174ea-b6a5-7243-b2ea-5718c02c82c1, usage: { input: 124611, cache_read: 3244800, output: 26843 } }
---

From RS-MVNESDUJSCFY (docs/research/design-map-consultation.md), which investigated why dispatched work ignores the
design map and recommended a staged, measured fix.

Before recommending any paid intake, run a closed-book headroom pilot on UI and spec-driven questions, as the RFC
pilot (docs/research/design-map-rfc-value.md: 10/10 closed-book) and the study's lesson require. Generic content a
frontier model already answers adds nothing, so intake is only worth buying where closed-book answers fall short.

The taxonomy has no UI or spec-driven-development domain. The fourth intake filed its UX-for-AI book under
interfaces-and-apis and its specification material under process-and-delivery.

## Agent decisions

Agent decision (2026-10-26, yolo): Keep the twelve domains and propose cross-domain ui/spec-driven topic tags and concrete queries. Why: both tags already exist and most matching entries are outside the two suggested primary domains. Alternatives: add UI/spec domains (rejected: enum/client/path/index migration with no measured retrieval benefit); limit tags to interfaces-and-apis/process-and-delivery (rejected: excludes most observed coverage).

Agent decision (2026-10-26, yolo): Stop broad paid intake after the frozen pilot scored 5/5 interaction, 4/5 accessibility and 5/5 specification after independent review, and mint a gate-enforcing intake task that permits a no-intake outcome. Why: missing taxonomy does not establish knowledge headroom. Alternatives: buy generic sources now (rejected: no demonstrated gap); tune and rerun these exposed questions (rejected: invalidates the preregistered decision).

Agent decision (2026-10-26, yolo): Add AC3 for the operator-requested Claude Design/Refero design and mint implementation separately. Why: this research can specify and verify boundaries without altering runtime or authenticating services. Alternatives: install/log into services now (rejected: no integration implementation or human login available in this research scope); include only vendor links (rejected: would not define actionable UI flows or checks).

Local evidence: tests/design-map-ui-spec-coverage.test.mjs validates corpus/pilot artifacts and current code claims. The AC1 grep is a presence check; substantive conclusions are reviewed in the PR. AC2 remains unset pending final-head CI. New-task non-suite checks fail as intended before their proposed implementation; backlog lint and both mint-time check audits passed.
