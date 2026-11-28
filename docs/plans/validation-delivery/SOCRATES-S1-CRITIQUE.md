# Socrates S1 — original critique

Reviewer: Claude, default Socrates profile. Completed 2026-10-16 01:32 UTC.

Snapshot SHA-256: `17721129b9658df2604035a001fdb9ef29171865b2e7dc0166d22a499575a891`.

The original critique below is preserved verbatim; its findings describe the reviewed snapshot, before the dispositions in SOCRATES-S1.md. The source wrapper metadata contains an absolute local context path and remains with the original artifact in the configured ideas directory.

### 1. Is the problem real, and for whom?

Yes, for the operator running programs on one Mac. `backlog/en-mv9fdo59o055.md:56-59` records the incident on 2026-10-15: three standalone Ops sessions ran beside unit 4 of a program and pushed load to 35 on 8 cores. `load check` only advises; it doesn't lock anything. Duplicate CI on main and macOS waits are covered by CH-MV9F0FMK9U1X and CH-MV9F0FMRN54S. The fixture flakes are open TODO tasks.

### 2. Does it already exist?

- All fifteen tasks exist in `backlog/`. Their `depends_on` edges match the table: #2→#1 (`ch-mv9f0fmk9u1x.md:10`), #3→#2, #5→#3, #14→#1+#3, #15→#14. EN-MV9AVSEKQUN6 has `depends_on: []`, as the plan says.
- RS-MVA7HZQGJ4PK is present in this checkout. So this worktree is the PR branch, and I couldn't verify the claim that the task is "not on main" here.
- `ops/load.mjs` already exists. The slot extends it rather than creating it, as the task spec says (`en-mv9fdo59o055.md:77-84`).
- `ops/task_brief.mjs` has no reference to `batches/` or PROGRAM.md. That confirms the default brief won't load these planning files.
- The release-gate wording matches `en-mv9gskjywb8l.md:13`.

### 3. What is wrong or unverified?

- **Finite-budget schema claim:** "Orbit's current program schema requires finite positive budget values" has no citation. My search of `chain/program*.mjs` found no such validator. This claim is the main justification for dropping the YAML, so it needs a file and line.
- **"The inspected Ops launch path…":** no file is cited. It's an inference, which the plan admits.
- **Constraints the agent never sees:** the plan sets #4's dependency and stricter acceptance in the plan only, while the ledger says otherwise. `en-mv9avsekqun6.md:23` still has a documentation criterion saying "the green head's matrix run already tested every other file". After the macOS split that sentence is false, so an agent meeting the criterion would document an unsafe rationale. The same applies to the NF-MV9GSKK3617S env-prefix concern. Both should be **task amendments** (add `depends_on: CH-MV9F0FMRN54S`, rewrite the criterion), not runbook prose.
- **Unflagged overlaps:**
  - MINT (#8) lists `ops/**` and shares `tests/ops-ui.test.mjs` and `ops/agents.zsh` with PTY (#12).
  - The clock pair (#6) and the probe (#13) both touch `tests/ops-chain-watch.test.mjs`.
  - All of these "may overlap", yet they share files. They should be serial.
- **Paired-package procedure:** it depends on "supported backlog process" dual ownership, and none is cited. If it doesn't exist, the procedure is ceremony.

### 4. Biggest risk, and the smallest version worth building

**Risk:** the safety controls live in prose that the operator must hand to each agent by hand. The slot is opt-in ("direct manual commands can bypass it"). The effort policy is uncapped, and every package needs a Socrates gate, two activation checkpoints and manual dual-claim steps. One missed hand-off or skipped verification breaks platform-evidence integrity, and nothing mechanical catches it. Meanwhile the ceremony itself eats the elapsed-hour gain the plan is trying to measure.

**Smallest worthwhile version:** do #1, then checkpoint A, then #2 and #3 serially with the macOS evidence verified. Dispatch the fixture tasks as ordinary single Ops tasks once the slot's brief is installed; they need no runbook. Defer #4, #5 and #14/#15 until that configuration has run for a while.

### 5. Is the decision justified?

Partly.

- **Justified:** manual dispatch with the operator present, and refusing to fake an uncapped budget with large numbers. The plan is also honest that the manual phase can't satisfy EN-MV9GSKJYWB8L's program-stage gate or the ten- and twenty-unit thresholds.
- **Not yet ready to land.** First:
  1. Cite or drop the schema claim.
  2. Move the #4 dependency and the audit constraints into the task files.
  3. Serialise the fixture packages that share files.
  4. Default the pairs to separate dispatch unless dual-claim support is cited.
- **Gate S2:** its scope is reasonable. Gate S1 is satisfied only once this critique's findings each get a recorded disposition.
