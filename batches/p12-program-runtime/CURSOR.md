# p12-program-runtime cursor

- Run: 2026-10-23-1-program-runtime-0-1.
- Last unit: 8, en-mvixigw4wvg9; proposed closure of EN-MVIXIGW4WVG9, conditional on final-head ci-ok and merge. Local suite-green stays unset; accepted evidence belongs in the PR body.
- Launch events now carry optional briefs {agent, unit, supervisor}: git blob hashes of the selected files after checkout sync. The plan file is hashed when its body is the unit brief; unreadable files and legacy versions remain unknown.
- CHAIN_BRIEFS_JSON snapshots once and is overwritten by the launcher, then published through ordinary dry, held Claude/dry and Codex paths. Unit 7's CLI-version metadata is preserved.
- orbit chain briefs-report [--since YYYY-MM-DD] [--json] groups accepted/stopped local outcomes by the complete hash set, with unit counts, median CI attempts/cost, stops, routed-task counts and unit lists. It handles recoveries, continued sessions, supervisor stops and deferred acceptance dates; missing costs remain unknown.
- Independent review's three findings (caller-project discovery, stopped continuation identity, deferred acceptance filtering) were reproduced and fixed. Tests also cover selected paths, changed blobs and legacy logs. docs/BATCH.md documents the feature; AGENTS.md requires one brief section per PR for pairwise attribution.
- Unit 7 EN-MV6CIQ5VHRPR landed in PR #645 (5ec601f): shared launcher reads the selected CLI once with a two-second timeout; cli_version is omitted on failure, blank output or timeout. CHAIN_CLI_VERSION_JSON preserves JSON quoting through all publishers.
- Units 1–6 landed in PRs #639–#644: relative report paths, routed/minted/found priority, conflict-aware stageClean, corrected task first_pass, suite-green intake and literal bracketed surfaces.
- Remaining: none after unit 8 lands. Dropped: none. Routed: none.
- This program uses the installed runtime; these runtime changes first act in the first program initialised after the operator's next orbit update.
- Known validation issue: BF-MVKGNJKJHR6O reproduces with inherited ORBIT_MAIN in the unchanged Ops NOT LANDED fixture; its named test passes with ORBIT_MAIN cleared. Final local verification clears that inherited identity.
- Found: BF-MVLD6IKXOC7C (program mint slot 10): chain/program-model.mjs metrics still attributes test-failure by restart first_unit; a controlled run ending at unit 2 with health restart 3 reports first_pass_share 1 for two accepted units instead of 0.5. Separate from corrected task actuals; no remaining task is blocked.
- Found: none in unit 5.
- Found: none in unit 6.
- Found: none in unit 7.
- Found: BF-MVLHWQVF83I6 (program mint slot 11): nested chain-isolation failed in the unchanged blank CLI-version fixture with ENOENT version-calls at tests/run.test.mjs:425; isolated repeat passes. Hypothesis: bounded probe expires before fake Node CLI startup records argv. Nonblocking; controlled regression and fixture hardening are separate work.
- Found: BF-MVLIG1Q261YW (program mint slot 12): hosted macOS CI failed the unchanged delayed MERGED-write MINT fixture before its first title (source ready, 0 titles); investigate separately without widening waits. Separate from the version-probe and ORBIT_MAIN findings.
