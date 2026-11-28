# Socrates (codex) on PROGRAM.md

Profile: architect. SHA-256: 71ad37bdcb321b004052681bc1f095a79f794478c258bac14ae7ce0b05fde355. Skipped parts: none.

One critique turn, 2026-10-21 09:18 UTC, 2.5 min, read-only in the planning worktree.

- **Q4 — Transitions, not time.** Unit 8 permits removing the legacy map before the installed reader understands its replacement, with an eventual operator update as mitigation but no condition preventing intervening dispatches. The rollout needs either tested compatibility with the installed reader or a dispatch hold released by verified update completion; reporting the gap’s duration does not prevent silently reduced test selection.

- **Q10 — One judge.** Unit 4 assumes the collector still counts backlog-only fixes as flakes, but [the current collector](tests/helpers/ci-evidence.mjs:86) already uses recorded publication causes and excludes unverified classifications, through completed task BF-MVHEM41UU9V4. The plan must identify the remaining failure against that implementation and specify how its proposed heuristic preserves the existing cause-based verdicts.

- **Q11 — Presence versus truth.** The plan claims a change to `tests/helpers/ci-shard.mjs` will trigger `surface-check.outside`, but its `tests/**` surface includes that file under the actual containment rule. Consequently, a clean surface check cannot establish the promised unchanged CI configuration; that exclusion needs a separate check or narrower surfaces.

- **Q11 — Presence versus truth.** Unit 7 prefers adding a fake `claude` executable, while [its task’s acceptance criterion](backlog/bf-mvhdyjn6v8f4.md:17) requires no logged `agents --json` invocation and no execution of the stubbed helpers’ real bodies. A fake executable intercepts the invocation but does not preserve the overwritten functions, so the preferred implementation alone cannot satisfy the required check.

- **Q12 — Workflow, not component.** The note attributes the observed flake publications to the isolation holes these units will close, but unit 6’s task says neither untracked call currently leaves a writer, unit 7’s task says CI lacks Claude, and the prior report identifies the observed teardown fixes as already landed. These units address plausible future failures, but the historical three-publication cost does not establish their expected workflow benefit; that attribution needs correction before using the next window as evidence of improvement.
