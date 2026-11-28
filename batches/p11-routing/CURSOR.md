# p11-routing cursor

Run 2026-10-21-3-routing-0-1 (program 2026-10-21-3). Last unit done: 4 (`ledger-gate`): the plan is complete.

## Unit 1: actuals-harness

- EN-MVHPYYXR8AG7: DONE (PR #552). `actualsOf` writes `harness`, `reason`, `outcome` and `refusals`; docs/CONFIG.md.
- Found: `actualsOf`'s first_pass test-failure match uses `first_unit === unit`, but a program health line's `first_unit` is the lane's restart unit (the real log for 2026-10-20-1-fixtures-0-1 names 3 for a failure at unit 2), so such a failure never clears first_pass; the new outcome/refusals readers match by run_id and the run's last started unit instead. Mint none (the plan's grant): a later unit or /unblock may mint it.
  (The program boundary ruled on it before unit 2 started: minted as a bugfix under a program mint slot; no freeze.)

## Unit 2: harness-registry

- EN-MVHPYZ2OF657: DONE (PR #554). chain/harnesses.mjs: `HARNESSES` (rows `claude`, `codex`), `HARNESS_IDS`,
  `DEFAULT_HARNESS`, `isHarness`, `harness` (lenient), `metering`; the forks read the row's fields.
- Found: the agent brief's step 2 (`git worktree add` from the main checkout) leaves the worktree unclaimed under the plugin's rule-bypass guard, which blocks every Write and Edit there until the agent returns the shell to the main checkout and calls EnterWorktree with the worktree path; the brief could say so (memory lesson batch-unit-worktree-claim). Mint none (the plan's grant).
  (The boundary ruled before unit 3: no mint; planned task T-MVHZZWBQU840 makes worktree-claim lock the one-shell start's worktree.)

## Unit 3: open-weight-door

- EN-MVHRENGU7JFE: DONE (PR #555). chain/harnesses.mjs model rows `MODELS` (`id`, `harness`, `provider`), `modelRow`,
  `acceptsModel`, `modelProviders`, `engineMetering`; plan-check's `engine.model_provider`; the id reaches
  codex-agent.mjs (`-c model_provider="<id>"`) and both launch events; program-model `metering: metered-dollars`
  (unknown, never zero); `orbit chain headroom --provider codex` caveat. Found: none.

## Unit 4: ledger-gate

- NF-MVHPYZ7FAHYF: DONE, closed in the unit's pull request. ops/backlog_ledger.mjs (pure: `ledgerRows`, `ledgerText`,
  `gateReport`, `gateText`, `unitUsage`, `GATE`) behind `ops/backlog_cli.mjs ledger [--json] [--since]` and
  `ledger --gate <harness>/<model> [--incumbent <harness>/<model>]` (`routingLedger` in the CLI feeds it the rows,
  the mint points from history and this checkout's run logs). docs/CONFIG.md describes both.
- Over Orbit's own committed actuals on 2026-10-21: 91 rows (85 with usage on this machine); `--gate
  codex/gpt-6.1-sol` says `insufficient (0 accepted units of the 5 the note asks for)`: no committed block carries
  `outcome` yet, so the accepted count is unknown for every row, as the task foresaw.
- Found: `done` in a unit's branch writes `actuals` before the pull request exists, so a task an agent closes carries no `pr`, `ci_attempts`, `first_pass` or `outcome` (this run's units 1 to 3 read `pr ?`, `outcome ?` in the ledger); only a program's `unit-accepted` re-close with `--run --unit` would fill them, and nothing runs one. Mint none (the plan's grant).
- Found: `orbit test affected` did not list tests/static-safety.test.mjs for a new ops module, so its two regex `exec` calls without a `safety-allow` comment passed every local run and failed CI's first attempt (run 39654423656); a test that scans every source should be in the affected list whenever a runtime file is added. Mint none (the plan's grant).
- Found: none else.
- The change is the backlog CLI (a reader command and a docs section): no chain runtime, so nothing this program's
  supervisors or boundaries run changes.
