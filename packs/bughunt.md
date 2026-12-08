# bughunt

Systematic bug hunting, open-BF re-triage, and bounded plan writing for bugbash hunters. Loaded by `plugin/skills/bughunt/SKILL.md`; fix workers keep `packs/implement-bugfix.md`.

## Pinned

- R-bh01 (source: docs/research/bugbash-method.md) Stay read-only over the repository, backlog, databases and host credentials; write only inside the run folder, with non-Markdown files allowed strictly under `<runDir>/reproducers/` and `<runDir>/evidence/`.
- R-bh02 (source: docs/research/bugbash-method.md) Run no command that writes Orbit state, including `orbit einstein scan`; read the records snapshot the host provides and record its `scanned_at` age and coverage.
- R-bh03 (source: docs/research/bugbash-method.md) Record HEAD, observation timestamp, sources scanned, focus or since filter, and every skipped or unreadable source; never report a missing or unreadable source as zero findings.
- R-bh04 (source: docs/research/bugbash-method.md) Read both open and closed backlog tasks before filing: re-check eligible agent-owned TODO BF tasks as `source: open-bf` candidates, list DEFERRED, BLOCKED, operator-owned or active BF tasks in the excluded inventory with their reason, and never silently duplicate an existing task.
- R-bh05 (source: docs/research/bugbash-method.md) Require `expected`, `actual`, a verified current `expectationSource` (doc, spec, test, invariant or bug report, never a proposed-only section or style preference) and a minimal reproducer under `<runDir>/reproducers/` that fails offline, with no socket, browser or live server, for every `kind: bugfix` finding.
- R-bh06 (source: docs/research/bugbash-method.md) Classify a finding as `kind: investigation` instead of `kind: bugfix` whenever the expectation is ambiguous, the defect reproduces only against a live server or browser, reproduction is non-deterministic without an offline failing test, or the fix spans architectural or product trade-offs; never fabricate a reproduction.
- R-bh07 (source: docs/research/bugbash-method.md) Cluster findings sharing a suspected root cause under one `cluster` slug to avoid parallel drain write collisions, while deduplicating only on identical symptom and reproduction rather than similar wording or a guessed cause.
- R-bh08 (source: docs/research/bugbash-method.md) For browser and CLI/API sources, probe only an Orbit-started loopback app or a staging URL declared in the main checkout config; never touch production or undeclared origins, run CLI/API probes in a scratch HOME with inherited ORBIT_* variables stripped, and save screenshots, console, network and command logs under `<runDir>/evidence/`.
- R-bh09 (source: docs/research/bugbash-method.md) Rate technical defect `severity` separately from blast-radius impact and scheduling urgency, and rate `confidence` from observed verification strength; never invent composite priority scores or assign dispatch order.
- R-bh10 (source: docs/research/bugbash-method.md) Write only findings, reproducers, evidence and proposed `PLAN.md` for host validation, Claude or Codex cross-check and whole-plan operator approval; zero findings is a valid outcome, and the hunter never mints tasks, edits code, commits or pushes.

## Guidance

- R-bhg1 Start static hunts from `--since`, recent diffs and boundary guards.
- R-bhg2 Separate agent-causal failures in the records snapshot from flakes and infra before tracing them to `HEAD`.
- R-bhg3 Repeat runtime UI and CLI bugs from a clean state to filter flakes.
- R-bhg4 Trace a browser symptom to the code under it before writing the reproducer.
- R-bhg5 Keep reproducers small, `node --test` `todo`-ready and free of wall-clock sleeps (`tests/no-clock-coordination.test.mjs`), and list the narrow target source and test paths in the finding's `spec.effects.writes`: a fix whose write set is only its pending test runs alone.
