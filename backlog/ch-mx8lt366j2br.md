---
id: CH-MX8LT366J2BR
title: Close completed initiatives EN-MX8EL6MI3P9N and EN-MX8JTZRYXYMD and settle T-MW3FTIYHY4LE and CH-MX8HHNZ0C047
type: CH
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: EN-MX8EL6MI3P9N, EN-MX8JTZRYXYMD, and CH-MX8HHNZ0C047 have status DONE, T-MW3FTIYHY4LE has status WONTFIX with dated 2026-12-04 operator decision and route cleared, CH-MX8HHNZ0C047 has route cleared and AC1 passing, and node ops/backlog_cli.mjs lint passes.
    check:
      command: 'for f in en-mx8el6mi3p9n en-mx8jtzryxymd ch-mx8hhnz0c047; do grep -q "^status: DONE" backlog/$f.md || exit 1; done && grep -q "^status: WONTFIX" backlog/t-mw3ftiyhy4le.md && ! grep -q "^route:" backlog/t-mw3ftiyhy4le.md && ! grep -q "^route:" backlog/ch-mx8hhnz0c047.md && node ops/backlog_cli.mjs lint'
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: docs
spec:
  inputs:
    - kind: path
      ref: ops/backlog_cli.mjs
    - kind: path
      ref: backlog/t-mw3ftiyhy4le.md
  outputs:
    - kind: path
      ref: backlog/t-mw3ftiyhy4le.md
      ac:
        - AC1
  effects:
    writes:
      - backlog/en-mx8el6mi3p9n.md
      - backlog/en-mx8jtzryxymd.md
      - backlog/t-mw3ftiyhy4le.md
      - backlog/ch-mx8hhnz0c047.md
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23fdb-535f-7611-9303-bd7262ad2616, usage: { input: 31662, cache_read: 78848, output: 1151 }, context_pct: 9.2 }
---

Final closeout chore for Wave 7, the GitHub Issues sweep, and the 1 retired-check holdout from CH-MX8HHNZ0C047:
1. Close completed initiatives `EN-MX8EL6MI3P9N` (Wave 7 — all 9 planned members plus folded-in T-MX8GCW9VAANI are DONE on main) and `EN-MX8JTZRYXYMD` (GitHub Issues sweep — all 4 members BF-MX8JTYFOVSQV, BF-MX8JTYREIBOV, BF-MX8JTZ91MSYS, EN-MX8JTZJQ5IGZ are DONE on main) via `node ops/backlog_cli.mjs done <id>`.
2. Close `T-MW3FTIYHY4LE` as `WONTFIX` (its old AC1 check referenced retired `ops/design_map_repair.mjs` deleted in b4842f1, while surviving `ops/socrates.mjs` CODEX_CONTRACT was verified 12/12 in PR #215): clear `route:`, append `Operator decision (2026-12-04): close WONTFIX as superseded (#1208 landed CODEX_CONTRACT; ops/design_map_repair.mjs was retired in b4842f1).`, and run `node ops/backlog_cli.mjs status T-MW3FTIYHY4LE WONTFIX`.
3. Update `CH-MX8HHNZ0C047` AC1 (`t-mw3ftiyhy4le` is closed `WONTFIX` rather than `DONE`), clear `route:`, set `AC1` `done: true`, and mark `CH-MX8HHNZ0C047` `DONE` via `node ops/backlog_cli.mjs done CH-MX8HHNZ0C047`.
