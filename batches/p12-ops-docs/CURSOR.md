# p12-ops-docs cursor

Run: 2026-10-23-1-ops-docs-0-1.
Last unit: 6, en-mv8px9in6rzi (closure proposed, conditional on final-head ci-ok and merge).
EN-MV8PX9IN6RZI: inbox-add accepts high|normal|low priority (default normal); invalid values exit 2 before writes. High/low are trailing row comments; untagged legacy rows are normal. Upserts preserve other rows' priorities and reset the updated row to normal when omitted.
Shared validation and lint accept metadata separately from hooks, count its bytes, and reject hooks impersonating it; swap preflight accepts priority rows. MEMORY's Inbox rows and topic previews show priority.
Consolidation selects by priority before section order, archives low rows first at capacity, then renders canonical section groups with priority ordered within each. Preserve the comments in the proposed index for later retention. The monthly/25-row trigger and operator quiet-point swap are unchanged.
AC1–AC2 passed locally; AC3 remains unset locally, with final-head suite evidence in the unit PR body.
Remaining: none after unit 6 lands; all six plan units addressed. Dropped: none.
Unit 5: swap names live work, rechecks liveness before moving files and requires terminal-typed `swap live`; quiet `swap` is unchanged. Consolidate remains free. MEMORY ctrl-s/alt-s preserves refusals. chain/run.mjs was read only.
Unit 4: answered unblock holds retain ranking/frees; /unblock skips unchanged answered holds unless explicitly asked to re-ask.
Unit 1's shared orbit-mint skill remains documented; MINT opens Claude through configured commands.
- Found: Reproduced existing BF-MVKGNJKJHR6O: the stranded-task fixture inherits foreign ORBIT_MAIN; run local affected tests with env -u ORBIT_MAIN. No duplicate mint.
- Found: none in unit 2.
- Found: none in unit 3.
- Found: none in unit 4.
- Found: none in unit 5.
- Found: none in unit 6.
Lesson: none.
