---
id: CH-MXCRXN0VXNY2
title: Record Session Identity Q1-Q4 approvals, unblock Cluster 1, and close shipped backlog rows
type: CH
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/session-identity.md and backlog/{en-mx5g8fbik237,en-mx5g8g4byirc,en-mx5g8h29icer,en-mx5g8hrrbmbk}.md carry 'Operator decision (2026-12-07):' lines recording Q1-Q4 (their substance is reviewed in the pull request), all four session-identity tasks have status TODO and blocked_reason null, EN-MXAAXV3HW7EV is DONE, EN-MWZ1J3Z06Q71 and RS-MWSO8TE583KH are WONTFIX, RS-MWWUEGLYNN9L, NF-MVX7Z7BN2APZ, and NF-MWLRX3HQYQ5Z remain TODO, node ops/backlog_cli.mjs lint passes, and node ops/backlog_cli.mjs ready EN-MX5G8FBIK237 exits 0."
    check:
      command: "for f in docs/research/session-identity.md backlog/en-mx5g8fbik237.md backlog/en-mx5g8g4byirc.md backlog/en-mx5g8h29icer.md backlog/en-mx5g8hrrbmbk.md; do grep -q 'Operator decision (2026-12-07):' \"$f\" || exit 1; done && for f in backlog/en-mx5g8fbik237.md backlog/en-mx5g8g4byirc.md backlog/en-mx5g8h29icer.md backlog/en-mx5g8hrrbmbk.md backlog/rs-mwwueglynn9l.md backlog/nf-mvx7z7bn2apz.md backlog/nf-mwlrx3hqyq5z.md; do grep -q '^status: TODO$' \"$f\" || exit 1; done && grep -q '^status: DONE$' backlog/en-mxaaxv3hw7ev.md && grep -q '^status: WONTFIX$' backlog/en-mwz1j3z06q71.md && grep -q '^status: WONTFIX$' backlog/rs-mwso8te583kh.md && node ops/backlog_cli.mjs lint && node ops/backlog_cli.mjs ready EN-MX5G8FBIK237"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
kind: docs
actuals: { harness: antigravity, session: 773d14ba-31f8-412c-a335-aece05761daf }
---

Operator decision (2026-12-07): Approve Q1-Q4 recommended defaults on Session Identity; keep RS-MWWUEGLYNN9L, NF-MVX7Z7BN2APZ, and NF-MWLRX3HQYQ5Z open in TODO to explore; close completed EN-MXAAXV3HW7EV and superseded EN-MWZ1J3Z06Q71 and RS-MWSO8TE583KH.

## Exact Updates
1. **Record Q1-Q4 approvals in `docs/research/session-identity.md`:**
   - Under `## Operator decisions needed`, add `Operator decision (2026-12-07):` lines recording all four approved choices while keeping **proposed** markers intact on unimplemented CLI commands (`orbit session self`, `list`, `show`, `register`):
     - Q1 (Unit of identity): Name the native provider conversation; verified resume keeps its name, while a fresh handover, retry, or `/clear` that allocates a new UUID gets a new name.
     - Q2 (Persistence & spoken syntax): Persist the project-local binding index without reusing retired names, using `adjective-noun` (`quiet-fern`, overflow `quiet-fern-2`) and mirroring `--name` onto eligible fresh Claude launches unless the operator passed an explicit name.
     - Q3 (Hand-started sessions): Keep hand-started registration explicit via `orbit session register` rather than auto-publishing raw launches on directory entry.
     - Q4 (Subagents): Give independently evidenced children their own name plus a verified parent link; opaque helpers with no independent native ID remain `unknown` rather than sharing the parent's name.
   - Update `## Follow-on tasks` rows for `EN-MX5G8FBIK237`, `EN-MX5G8G4BYIRC`, `EN-MX5G8H29ICER`, and `EN-MX5G8HRRBMBK` so they reflect unblocked status.
2. **Unblock Cluster 1 (`EN-MX5G8FBIK237`, `EN-MX5G8G4BYIRC`, `EN-MX5G8H29ICER`, `EN-MX5G8HRRBMBK`):**
   - Run `node ops/backlog_cli.mjs status <id> TODO` for each of the four tasks so `status: TODO` and `blocked_reason: null`.
   - Append the relevant `Operator decision (2026-12-07): ...` lines into each of the four task bodies (`backlog/en-mx5g8fbik237.md`, `backlog/en-mx5g8g4byirc.md`, `backlog/en-mx5g8h29icer.md`, `backlog/en-mx5g8hrrbmbk.md`).
3. **Close completed / superseded backlog rows (leaving `RS-MWWUEGLYNN9L`, `NF-MVX7Z7BN2APZ`, `NF-MWLRX3HQYQ5Z` untouched in `TODO`):**
   - Run `node ops/backlog_cli.mjs done EN-MXAAXV3HW7EV` (all 7 members `#299`, `#300`, `#301`, `#302`, `#304`, `#306`, `#307` landed).
   - Run `node ops/backlog_cli.mjs status EN-MWZ1J3Z06Q71 WONTFIX --reason "Superseded: neon-xhigh, neon-sub-xhigh, and --gemini-preview already shipped under v2 routing"` and append an `Operator decision (2026-12-07):` note.
   - Run `node ops/backlog_cli.mjs status RS-MWSO8TE583KH WONTFIX --reason "Superseded by pm.allowDispatch, pm.allowDrain, and started_by orchestration authority"` and append an `Operator decision (2026-12-07):` note.
4. **Verify:** Run `node ops/backlog_cli.mjs lint`, `node ops/backlog_cli.mjs ready EN-MX5G8FBIK237`, `node ops/unblock_queue.mjs --json`, and affected tests (`node --test tests/operator-docs.test.mjs tests/scan.test.mjs tests/backlog-lint.test.mjs`).
