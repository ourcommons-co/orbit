---
id: EN-MV3G8Q15H3WU
title: Keep a decisions log in the idea note and carry it, with provenance, into minted tasks
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [EN-MV3G8P9YASX6]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "ops/brainstorm_brief.mjs adds a `## Decisions` section after Verdict to the idea note: one line per `Operator decision (date): ...` or `Agent decision (date, yolo): ...`."
    check:
      command: "node --test tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A mint from a seedling copies the decision lines that bear on each task into its body and sets `origin: {by: operator, via: seedling, note: <path>, session: <id>}` (session only when the launcher recorded one); lint accepts it."
    check:
      command: "node --test tests/brainstorm-brief.test.mjs tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md's origin field and docs/OPS-MENU.md's BRAINSTORM section describe the decisions log and `via: seedling`."
    check:
      command: "grep -q 'via: seedling' docs/CONFIG.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-program-yolo-0-3, unit: 7, model: gpt-6.1-sol, pr: 237, cycle_minutes: 59, ci_attempts: 2, first_pass: false }
---

The operator wants the session's log used as a source for criteria and specs. The curated decision log is the
high-signal part of the conversation, and the idea note already keeps it by hand.

Agent decision (2026-10-11, yolo): a Decisions section plus provenance in EN-MV3G8P9YASX6's origin. Alternatives:
parse raw transcripts into criteria (rejected: noisy and expensive; the model already distils them in the note);
free-text "Source:" lines (rejected: not machine-readable).

The session id comes from EN-MV3G8PWSIK5U's launcher; until it lands, origin omits it.

Source: draft D10 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-13, yolo): keep decision selection in the existing seedling and MINT interviews and extend operator origins with seedling provenance. Why: the agent already distils the conversation and fills task files, and the current note header supplies the recorded session. Alternatives: parse raw transcripts (rejected: noisy and duplicates the curated log); add an automatic decision selector to the CLI (rejected: relevance depends on each task and would add a new intelligence layer).
