---
id: EN-MWKQWE444DNS
title: Keep the TOKENS pane's per-transcript counts between polls, so a poll reads only the transcripts that changed
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "claudeUsage with a cache file gives the same totals as a full read, reads again only a transcript whose size or modification time changed, drops a removed transcript and a message that left the week, and treats a damaged cache as a full read. tests/ops-tokens.test.mjs drives the export over fixture transcripts."
    check:
      command: "node --test --test-name-pattern='kept per-transcript counts' tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md names the kept file and says the totals are unchanged; the changelog fragment says what the next update changes."
    check:
      command: "grep -q 'tokens-usage.json' docs/OPS-MENU.md && test -f changelog.d/en-mwkqwe444dns.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: "ops/tokens.mjs", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC2] }
  effects:
    writes: [ops/tokens.mjs, tests/ops-tokens.test.mjs, docs/OPS-MENU.md, changelog.d/en-mwkqwe444dns.md]
  consequence: low
  complexity: small
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 50.380074, session: 3b86543e-8440-4c09-9107-d48f1292bea6, usage: { input: 278, cache_creation: 342046, cache_read: 36486874, output: 140990 }, context_pct: 37.7 }
---

Route 4 of docs/research/machine-throttle.md, which the operator asked to have implemented (2026-11-18: "Land it - implement it").

The TOKENS pane polls every 10 seconds in every open Ops menu and used 19% of a core on the machine measured. Each poll read whole every Claude Code transcript written in the last week to sum token use.

The change keeps each transcript's counted messages by the file's size and modification time, so a poll reads only the transcripts written since the last one.

Freshness: nothing is shown older than before. The note proposed a once-a-minute rebuild; the stamp makes that unnecessary, so the pane keeps its 10-second reading and its totals equal a full read's.

Measured on the real project folders: the usage read costs 0.35 CPU seconds and 83 MB, down from 1.7 CPU seconds and 426 MB.

Agent decision (2026-11-18, yolo): reuse by file stamp at the pane's present 10-second cadence, not the once-a-minute rebuild the note proposed. Why: the stamp removes the cost with no staleness, which is better than the staleness the operator allowed. Alternatives: rebuild once a minute (rejected: staler for no further saving worth it); read only appended bytes of a changed transcript (rejected: more state to get wrong, and only live sessions' transcripts change).
