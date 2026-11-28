---
id: BF-MV66IOVUMQMJ
title: Keep Ops menu test fixtures off the live run directory when CHAIN_RUNS_DIR is inherited
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-socrates-einstein-2-0-3, unit: 2 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With CHAIN_RUNS_DIR (and the rest of a member run's CHAIN_* environment) set to a real directory holding a run, the Ops menu tests in tests/ops-tooling.test.mjs and tests/ops-ui.test.mjs read only their own fixture run directories: every zsh child they spawn gets CHAIN_RUNS_DIR from the fixture or has it removed, through the shared helper tests/helpers/no-chain-env.mjs, so ops/ops_menu.zsh's `${CHAIN_RUNS_DIR:-...}` never resolves to the caller's live runs. A test sets CHAIN_RUNS_DIR to a directory with a sentinel run and asserts no menu fixture's output names it; it fails on the code before the fix."
    check:
      command: "node --test tests/ops-tooling.test.mjs tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, also with CHAIN_RUNS_DIR pointing at a non-empty directory."
    check:
      command: "npm test && CHAIN_RUNS_DIR=$(mktemp -d) npm test"
      expected_exit: 0
---

Found by program 2026-10-11-3, run 2026-10-11-3-socrates-einstein-2-0-3, unit 2 (PR #249), under `found`; the program's
boundary minted it under mint slot 21.

Inside a member run every shell has CHAIN_RUNS_DIR set to the project's live `.orbit/chain`. ops/ops_menu.zsh:150 reads
`${CHAIN_RUNS_DIR:-$main/.orbit/chain}`, so an Ops menu fixture that does not set or clear it reads the live runs, and
its output then depends on whatever runs exist. The provider and colour leaks are tracked separately
(BF-MV3UXFSPDEY4, BF-MV4W0O4DCB86, BF-MV5ALKJGR946); this task is the run-directory leak only. Search the other test
files that spawn ops/*.zsh for the same leak.

Closed by the coordinating session (2026-10-14): landed in PR #299 (merge 5a434d5), a Codex unit dispatched by the operator with the instruction to leave backlog files untouched; its body reports 1,800 of 1,800 locally and five consecutive runs of the map timing file.
