# Cursor: p12-project-map

Run 2026-10-23-1-project-map-0-1 (program 2026-10-23-1). Last unit done: 5, `rs-mv6ciq15luil`.

## Units 1 to 4

- Unit 1 (nf-mv8s9j43mm98): dropped, NF-MV8S9J43MM98 already DONE before the run fired; no PR. Found: none.
- Unit 2 (nf-mv8s9jgbz5ok): NF-MV8S9JGBZ5OK DONE through PR #686 (search and MCP by map, brief pointer). Found: none.
- Unit 3 (nf-mv8s9jxftihn): NF-MV8S9JXFTIHN DONE through PR #687 (`orbit design-map refresh --class project`, schedule,
  program-stop trigger; the map serves from `~/orbit-project-map-live`; a 177-source refresh waits on headroom). Found: none.
- Unit 4 (rs-mv8s9jq05zlw): RS-MV8S9JQ05ZLW DONE through PR #688 (pre-registered value pilot: +18 points correct with
  lexical retrieval, keep rule not met; consumers keep their pointers; follow-ups in the report's Decision). Found: none.

## Unit 5, rs-mv6ciq15luil

- RS-MV6CIQ15LUIL: DONE in the unit's branch (closure conditional on the PR's `ci-ok`). docs/research/test-reliability.md
  and docs/research/test-reliability/: 109 of 224 BF/T records are test, fixture or CI failures (30 clock, 22 selection,
  15 shared state, 13 CI, 12 inherited env, 8 probes, 9 other); 1,000 CI runs: 8 flakes (same-commit re-run green), 41 fix
  rounds, 1,937 non-green runner-minutes; nine local suites at 9c72381 in the side slot: medians 687/694/692 s
  clean/task/program, so the environment no longer slows the suite, but every task and program run failed the open
  BF-MVKGNJKJHR6O (inherited ORBIT_MAIN). Rules R1 to R7; AC1 and AC2 marked; AC3 is the PR's CI.
- Found: F1 tests/env-isolation.test.mjs, a static rule that every child env spawned from tests/ is built by a helper stripping CHAIN_*, ORBIT_*, NO_COLOR, CHAIN_PROVIDER and CI; convert or allow-list the 25 files spreading process.env; closes BF-MVKGNJKJHR6O (R1).
- Found: F2 tests/no-clock-coordination.test.mjs, no literal sleep as coordination and no real elapsed-time assertion outside ORBIT_PERF_CHECK; convert the seven files with literal waits of 500 ms or more (R4).
- Found: F3 tests/helpers/owned-processes.mjs and a static rule that every spawning test tracks and reaps its process groups before rmSync, lifting ops-ui's fx.track pattern into a helper (R3).
- Found: F4 tests/helpers/probe.mjs, one tri-state process probe under LC_ALL=C plus an atomic publish helper, with a static rule against raw pgrep in tests (R5).
- Found: F5 a static rule that fixture git init and git clone in tests set maintenance off and clone without hardlinks (R2).
- Found: F6 ops/backlog_cli.mjs run-checks treats kill EPERM on a timed-out check's process as already gone (reaped or reused pid); it failed tests/backlog-lint.test.mjs:84 once in the nine measured suites.
- Routed: none. Minted: none (plan `mint: none`). Operator item, not a task: the main checkout's automatic git maintenance is on (`orbit load check` warns).

## For the next unit

- Unit 6 (NF-MV5XYNR84HIN, program chaining) is outside the project-map lane. The full suite takes about 11.5 minutes on
  this machine in the side slot; a unit does not run it. `orbit test affected` for docs/** selects tests/operator-docs.test.mjs.
- The installed `orbit` rejects `.orbit/config.json`'s `projectMap` key (it is behind main): read config with the dev
  copy's `bin/orbit config get ...`; the chain commands work. `loadProject()` from a worktree reads the main checkout's config.
- ops/design_map.mjs stays pinned byte-for-byte by tests/design-map-dev.test.mjs, which `orbit test affected` does not
  select for it; put behaviour beside it. A chain-runtime import must not reach ops/brainstorm_brief.mjs (it realpaths
  `process.argv[1]` at import time; tests/load-forecast.test.mjs R4 dies on it): load such modules lazily.
- The shell here is zsh: `status` is read-only; `echo ======` triggers equals expansion; the worktree guard refuses
  loops, heredocs and `gh ... --json` with braces in one command: put such work in a script file and run it.
