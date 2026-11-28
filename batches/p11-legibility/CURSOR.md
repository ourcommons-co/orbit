# Cursor: p11-legibility

- Run: 2026-10-21-3-legibility-0-1 (program 2026-10-21-3).
- Unit 1 (header-holds): PR #564 merged (1737e12). T-MV96CYLRJKBE closed.
- Unit 2 (status-read-only-holds): PR #565 merged (13f0731). BF-MVHR4ZHST9PG closed.
- Unit 3 (status-legibility): PR #566 merged (dbc095c). EN-MVHR832WI81B closed.
- Unit 4 (programs-states): PR #567 merged (8b69a15). EN-MVHR837F612R closed.
- Unit 5 (four-seats): PR #568 merged (a73f4f1). DO-MVHR83BVCWY8 closed.
- Last unit done: 6 (supervisor-permission-mode), branch feat/p11-legibility-unit-6.
- BF-MVHRAIPG6W8N: closed in this branch. chain/start.mjs's `SUPERVISOR_PERMISSION_MODE` is `manual` (the name
  `claude --help` 2.1.307 lists for the mode whose config value is `default`); yolo still passes `bypassPermissions`.
  docs/PROVIDERS.md's note and its pins in tests/operator-docs.test.mjs follow. Chain runtime: reaches the first
  program initialised after the next `orbit update`.
- Left: none; the plan's six units are done.
- Dropped: none.
- Note: the plan's `authorisation.mint: none` is narrower than the run's yolo grant (unattended), so it wins: found
  work goes under Found, not minted.
- Found: none
