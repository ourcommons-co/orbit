---
id: EN-MV3G8PJ55TNX
title: Sweep dropped discoveries into /unblock
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "chain/briefs/AGENT.md and the cursor format write every discovery in one structured form: a `found` list on `unit-end`, and a fixed `- Found: <text>` line per item in CURSOR.md, or `- Found: none`. A test pins the format."
    check:
      command: "node --test tests/batch-briefs.test.mjs tests/run.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`unblock_queue.mjs --json` gains a `found` cluster built from committed batches/*/CURSOR.md found lines and program `found-held` events, minus items that already match a task title or were declined."
    check:
      command: "node --test tests/unblock.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "plugin/commands/unblock.md asks \"mint / decline\" per found item. A mint uses the kind template; a decline is recorded in a committed file so the item never resurfaces; both land in /unblock's single backlog-only PR."
    check:
      command: "node --test tests/unblock.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/BATCH.md and plugin/commands/unblock.md describe the format and the sweep."
    check:
      command: "grep -q 'Found:' docs/BATCH.md && grep -q 'Found:' plugin/commands/unblock.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-program-yolo-0-3, unit: 8, model: gpt-6.1-sol, pr: 238, cycle_minutes: 51, ci_attempts: 1, first_pass: true }
---

Of 8 discoveries in the committed run records, 6 were dropped, all from `mint: none` runs, written as free text in a
cursor or report that nothing reads back ("Found, not minted:", "Found work (mint: none):", ...). The ones that
survived were the ones a later step went looking for. Keep `mint: none` (avoiding task spam is its purpose); give
discoveries one format and the existing sweeper.

Best landed after NF-MV3G8ORUXYLF, so /unblock can ask under yolo; not a hard dependency.

Source: draft D6 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-13, yolo): Append one found cluster after the existing ranked holds, use exact title matching after normalizing case and whitespace, and persist mint/decline associations in backlog/found-decisions.json. Why: This keeps the existing queue order and backlog-only landing, and preserves answers even when a minted title changes. Alternatives: Fuzzy matching (rejected: it could hide distinct discoveries); rewriting source cursors on decline (rejected: /unblock edits only the backlog); declining without a record (rejected: it would ask the same item again).
