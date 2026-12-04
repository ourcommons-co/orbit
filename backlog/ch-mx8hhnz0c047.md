---
id: CH-MX8HHNZ0C047
title: Apply operator triage across 15 routed For-You tasks and close completed initiatives EN-MX4LOHG465OM and EN-MWBIJKL3KCMK
type: CH
status: DONE
owner: operator
stream: needs_operator
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "All 3 already-fixed tasks (BF-MWEUHNVO3AVF, BF-MWIM25ZUHNBS, T-MWB5SNJOIDUO) and 2 completed initiatives (EN-MX4LOHG465OM with tags: [initiative-closure], EN-MWBIJKL3KCMK) are DONE, T-MW3FTIYHY4LE is closed WONTFIX as superseded with a dated 2026-12-04 operator decision and cleared route, all 11 retired/superseded/waived tasks are WONTFIX with dated 2026-12-04 operator decisions and cleared route fields, docs/plans/pr-pipeline.md records keeping landing.authority: agents, the 4 retained operator tasks plus EN-MWZ1J3Z06Q71 and EN-MWYU6DZ9IKXZ remain TODO, and backlog lint + operator-docs tests pass."
    check:
      command: 'for f in bf-mweuhnvo3avf bf-mwim25zuhnbs t-mwb5snjoiduo en-mx4lohg465om en-mwbijkl3kcmk; do grep -q "^status: DONE" backlog/$f.md || exit 1; done && grep -q "^status: WONTFIX" backlog/t-mw3ftiyhy4le.md && grep -q "Operator decision (2026-12-04)" backlog/t-mw3ftiyhy4le.md && ! grep -q "^route:" backlog/t-mw3ftiyhy4le.md && for f in t-mw2bqae134ol t-mwd9gkitrz32 ch-mx32m3cpc4lc t-mvx0s2z3wx97 t-mwbo8p55m6ap t-mw01mnx6xx1b t-mw2al9nsko6t ch-mwr94v1l9gk4 rs-mwr94veehs5l t-mwwvv68mwyoz en-mx5ems5hmmff; do grep -q "^status: WONTFIX" backlog/$f.md && grep -q "Operator decision (2026-12-04)" backlog/$f.md && ! grep -q "^route:" backlog/$f.md || exit 1; done && for f in bf-mvrnpp1rhput rs-mwu26vslvdhs bf-mwyu6efokckr t-mvudzlmxlpop en-mwz1j3z06q71 en-mwyu6dz9ikxz; do grep -q "^status: TODO" backlog/$f.md || exit 1; done && grep -q "2026-12-04" docs/plans/pr-pipeline.md && node ops/backlog_cli.mjs lint && node --test tests/operator-docs.test.mjs tests/scan.test.mjs'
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
    - kind: doc
      ref: docs/plans/pr-pipeline.md
    - kind: path
      ref: backlog/en-mx4lohg465om.md
    - kind: path
      ref: backlog/en-mwbijkl3kcmk.md
  outputs:
    - kind: doc
      ref: docs/plans/pr-pipeline.md
      ac:
        - AC1
    - kind: path
      ref: backlog/en-mx4lohg465om.md
      ac:
        - AC1
    - kind: path
      ref: backlog/en-mwbijkl3kcmk.md
      ac:
        - AC1
  effects:
    writes:
      - docs/plans/pr-pipeline.md
      - backlog/*.md
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Operator decision (2026-12-04): triage 15 of the 20 owner:operator For-You items (with BF-MX35OZ2AC5XX already handled by CH-MX8EL6AMYHOE in Wave 7, leaving only BF-MVRNPP1RHPUT, RS-MWU26VSLVDHS, BF-MWYU6EFOKCKR, and T-MVUDZLMXLPOP open for interactive/upstream work) and close the two initiatives whose remaining holdouts are settled:

1. Close 4 already-fixed tasks as `DONE` (first verify each task check passes on HEAD, clear `route:` from frontmatter, mark non-suite criteria `done: true`, add `Operator decision (2026-12-04): close as DONE; fix already landed on main and checks pass.` to body, then `node ops/backlog_cli.mjs done <id>`):
   - `BF-MWEUHNVO3AVF` (fixed by #1290 and #1503)
   - `BF-MWIM25ZUHNBS` (fixed by #1503)
   - `T-MW3FTIYHY4LE` (fixed by #1208)
   - `T-MWB5SNJOIDUO` (fixed by #1334)

2. Close 11 superseded, retired, or waived tasks as `WONTFIX` (leave files in `backlog/` per `backlog_cli.mjs status <id> WONTFIX`, clear `route:` from frontmatter where present, and append an explicit `Operator decision (2026-12-04): <reason>` line to each task body):
   - `T-MW2BQAE134OL` and `T-MWD9GKITRZ32`: programs subsystem retired 2026-11-05.
   - `CH-MX32M3CPC4LC`: clean-slate reconciliation superseded; keep `EN-MWZ1J3Z06Q71` and `EN-MWYU6DZ9IKXZ` open as TODO.
   - `T-MVX0S2Z3WX97`: OpenRouter, Jev, and Reflection/Beam are retired or unconfigured; unused models need no Ops TOKENS row.
   - `T-MWBO8P55M6AP` and `T-MW01MNX6XX1B`: keep `landing.authority: agents` auto-merge without a GitHub Merge Queue (catch-up merges fell 45 -> 5 after #1155, and 6-worker drains land cleanly without pinned-PR stalls). Also record this 2026-12-04 decision in `docs/plans/pr-pipeline.md` under `## Before anything lands` per `T-MWBO8P55M6AP` AC2.
   - `T-MW2AL9NSKO6T`: pre-release SHA `ae30f82b` is unreachable and HEAD passes 3 natural + 1 delayed run per case; close WONTFIX rather than manufacturing DONE.
   - `CH-MWR94V1L9GK4` and `RS-MWR94VEEHS5L`: superseded by `orbit tools upgrade` (`vercel` 68.0.0 and `node` 26.14.0 already upgraded via `orbit update`; operator runs `--all-brew` in quiet windows).
   - `T-MWWVV68MWYOZ`: close on negative result (`/tmp` writes escape worktree on agy 1.5.17/1.5.18; workspace-write refusal already pinned in `lib/antigravity-adapter.mjs` and `docs/PROVIDERS.md`).
   - `EN-MX5EMS5HMMFF`: `orbit-best-guess-v2` code, docs, and activation are shipped and live; run paired frontier benchmarks on-demand when new models arrive.

3. Close the 2 newly completed initiatives as `DONE` (`node ops/backlog_cli.mjs done <id>`):
   - `EN-MX4LOHG465OM` (Wave 4 — add `tags: [initiative-closure]` so WONTFIX on `T-MW2AL9NSKO6T` satisfies `dependencySatisfied`; verify all 10 members are DONE or WONTFIX).
   - `EN-MWBIJKL3KCMK` (PR pipeline initiative — already carries `tags: [initiative-closure]`; verify all 21 members in its AC1 check are DONE or WONTFIX, mark AC1 `done: true`, and close DONE).

4. Do NOT modify `BF-MX35OZ2AC5XX` (owned by Wave 7 `CH-MX8EL6AMYHOE`) or the 4 retained operator tasks (`BF-MVRNPP1RHPUT`, `RS-MWU26VSLVDHS`, `BF-MWYU6EFOKCKR`, `T-MVUDZLMXLPOP`).

## Execution evidence (2026-12-04)

The requested check for T-MW3FTIYHY4LE exits 2 on HEAD: `ops/design_map_repair.mjs` was deleted in b4842f170b8c31557fd51732a1d2a15db82791c7 (2026-11-29), retiring the design-map engine. Its surviving Socrates contract and profile tests are checked separately, but that cannot establish the original combined criterion. T-MW3FTIYHY4LE remains TODO and routed; this task remains routed with AC1 unset pending revised closure instructions. No missing runtime file or replacement acceptance check is manufactured to claim DONE.

Agent decision (2026-12-04, yolo): pin the recorded landing decision against the repository configuration in tests/operator-docs.test.mjs. Why: the task requires a claim paired with evidence of the configured behavior. Alternatives: date-only grep (rejected: it cannot detect a different landing authority); new dedicated test file (rejected: the existing operator documentation suite already owns this contract).

Completed triage: three already-fixed tasks and both initiatives are DONE; all eleven waived tasks are WONTFIX with dated reasons and no routes. Wave 4 has the initiative-closure tag. The four retained operator tasks, two retained initiatives, and Wave 7's BF-MX35OZ2AC5XX are unchanged. The freeze file passes 16 tests, reservation files pass 63 tests, and the surviving Socrates profile passes 12 tests. The affected selection plus operator-help and scan passes 185 tests; backlog lint passes. AC1's exact command still fails because T-MW3FTIYHY4LE remains TODO. Suite-green remains unset locally; the PR records final-head CI evidence.

Closeout (2026-12-04): CH-MX8LT366J2BR supplies revised operator instructions: T-MW3FTIYHY4LE is WONTFIX as superseded, with its route cleared and dated decision recorded. This resolves the historical hold above; AC1 now checks WONTFIX for that task and DONE for the other completed tasks and initiatives.
