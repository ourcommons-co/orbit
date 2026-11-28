# Program 2026-10-23-1, stage `aristotle`: end-stage report

Stage outcome asked for (re-planned onto Codex `gpt-6-astra` at high effort by the operator's direction of
2026-10-25): Aristotle lands in its dependency order: voice, session, teaching session, Ops row.

Result: **four units accepted; one task closed, one routed by its unit, two dropped and routed at this boundary.**
All four PRs merged with `ci-ok` green. Only the voice task (NF-MVK74LDR6TKU) is DONE. The session task
(NF-MVK74O9GRDIT) landed its fixture-proved host and ended routed `ops` (`access`) for the live Mac qualification, as
the plan allows. The teaching session and the Ops row depend on that task, so units 3 and 4 dropped them at refresh
under the agent brief's dependency-DONE gate. The stage is `clean: true`: every surface check is empty and the
lane had no conflicts.

## Runs and units

| Run | Window (UTC) | End | Units |
|---|---|---|---|
| `2026-10-23-1-aristotle-0-1` | 06:52 to 07:07 | `base-red` before unit 1 | none |
| `2026-10-23-1-aristotle-0-2` | 07:37 to 07:41 | `base-red` before unit 1 (retry cap spent; lane routed and held) | none |
| `2026-10-23-1-aristotle-0-3` | 08:15 to 11:26 | `plan-complete` | 1 to 4 |

| Unit | Task | PR | Merge | Final ci-ok | Attempts | Outcome |
|---|---|---|---|---|---|---|
| 1 | NF-MVK74LDR6TKU, voice | #703 | 2ad2d83 | 40179060752 on 164f657, success | 2 (fix round: config fixtures missed the new pronunciation import) | closed |
| 2 | NF-MVK74O9GRDIT, session | #709 | 4f68807 | 40184681739 on f7266ff, success | 3 publications (a cancelled first, two test fix rounds: a fixed wall clock and a missing git identity in a temporary HOME) | routed ops (`access`): Claude Code 2.1.310 "Not logged in" under a disposable HOME, restricted `afplay` SIGABRT, Codex 0.160.0 qualification partial |
| 3 | NF-MV8RZEJAF8X2, teaching session | #710 | bbbef8c | 40185845278 on df72b61, success | 1 | dropped at refresh (dependency NF-MVK74O9GRDIT not DONE); cursor-only PR |
| 4 | NF-MV8RZEJA9Y3W, Ops row | #711 | 08ff119 | 40187457241 on 14d7bc7, success | 2 (flaky retry, standing decision 1) | dropped at refresh (dependencies not DONE); cursor-only PR |

The two base-red runs were not a red main. `chain/base-verdict.mjs` `validateTip` symlinks `node_modules` into its
temporary clone of a backlog-only tip. `.gitignore`'s `node_modules/` does not match a symlink, so
`tests/static-safety.test.mjs` reads it and fails EISDIR. The boundary reproduced this, routed the lane, minted
T-MVNITPU5EFKZ (#701), and the operator released the hold at 08:15.

## Tasks

- **Closed:** NF-MVK74LDR6TKU (actuals filled with `done --run 2026-10-23-1-aristotle-0-3 --unit 1`).
- **Routed by a unit:** NF-MVK74O9GRDIT, ops (`access`): the operator runs the live provider and audio
  qualification.
- **Routed at this boundary:** NF-MV8RZEJAF8X2 and NF-MV8RZEJA9Y3W, ops (`access`): both wait on
  NF-MVK74O9GRDIT. Clear them in order: close it, undo NF-MV8RZEJAF8X2's route and dispatch it, then do the same for
  NF-MV8RZEJA9Y3W.
- **Found and minted:** T-MVNITPU5EFKZ (slot 27, #701), the base-verdict EISDIR, since fixed and closed by #702. **Units minted:** none.
- **Flake evidence:** #711's macOS failure (run 40187457241, job 121151221933, `tests/ops-load.test.mjs:501:37`,
  `kill ESRCH`) is appended to T-MVNM3OW5DXBU. That open task tracks the recurrence after T-MVI5X8OOE3AN's
  readiness fix (bf2a913, which #711's head contains).

## Cost, time and metrics

| Item | Value |
|---|---|
| Unit agents (Codex `gpt-6-astra`, token-metered) | 0 USD against budget_usd |
| Supervisors (`run-ended.cost_usd`) | USD 2.75 (0.49 + 0.45 + 1.81) |
| Boundaries during the stage | USD 2.99 (leases 29, 30, 31), plus this stage-end session (lease 32, settled in REPORT.md) |
| **Stage, known before this session** | **USD 5.74**, against the USD 57.83 share (1200 × 4 / 83); variance −52.09 |
| accepted_units, per hour | 4, 0.86 (stage window 06:52 to 11:27, 4.58 h; 1.27 over the working run's 3.18 h) |
| boundary_usd_per_accepted_unit | 0.75 before this session (2.99 / 4) |
| escalations | ops 3 (NF-MVK74O9GRDIT, NF-MV8RZEJAF8X2, NF-MV8RZEJA9Y3W) |
| boundary coverage | 32 launched, 31 ended before this session, no unknown cost |

Turnaround (`node chain/turnaround.mjs 2026-10-23-1-aristotle-0-3 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`), means over three transitions, in seconds, against the
baseline: ci-ok to unit-end 75 (107), unit-end to launch 209 (56), launch to agent-start 23 (25), agent-start to
unit-start 228 (58), total 535 (246). Two transitions drive the difference:
- Unit-end to launch in 1 to 2 (440 s) is the boundary wait for unit 1's acceptance (usage to accepted 425 s).
- Ack to backlog in 3 to 4 (544 s) is unit 4's refresh, during which it found its dependencies open and dropped.

## Decisions

- Agent decision (2026-10-25, yolo): end the `tasks-left` re-plan as failed and route the two remaining tasks ops,
  not insert a stage. Why: both depend on NF-MVK74O9GRDIT, operator-owned and routed, and the planning rules admit
  no unit with an unresolved or operator-owned dependency, so an inserted stage would drop them again at refresh.
  Alternatives: insert `aristotle-2` with `replaces` (rejected: the dependency-DONE gate refuses it and it spends the
  last re-plan cycle on a known drop); mark the tasks BLOCKED (rejected: `tasksLeft` counts only DONE or routed
  tasks as disposed, so the program could never end).
- The boundary's ruling at lease 31 let unit 3 proceed on the landed host contracts. The agent brief's
  dependency-DONE gate refused it anyway, correctly: a boundary decision never widens an agent's authority.
- The re-plan attempt `f9ca0443-2b3b-4be2-af15-c3f9709c0368` brings aristotle to 2 of its 2 cycles.

## Risks and next

This is the program's last stage; `program next` gives `end` (`program-complete`). T-MVNITPU5EFKZ is DONE: its fix
landed in #702 (1d7eac3), so a backlog-only main tip no longer reads base-red on the operator's machine once its
installed copy carries #702. Waiting for the operator:
- The live qualification for NF-MVK74O9GRDIT, then the Aristotle teaching session and Ops row behind it.
- `orbit update`: the installed copy is behind origin/main.

## Intake

### critical

- none

### minted-not-admitted

- BF-MVKGNJKJHR6O — NOT LANDED fixture inherits foreign ORBIT\_MAIN and hides every stranded task
- BF-MVKLF9YBPIA4 — Codex seedling has no topic identity in the live-agent probe, leaving its untouched backlog worktree eligible for cleanup
- BF-MVLD6IKXOC7C — Program first-pass metrics attribute test-failure to the failed unit instead of its restart position
- BF-MVLHWQVF83I6 — CLI-version fixture assumes its fake CLI records a call before the two-second probe deadline
- BF-MVLIG1Q261YW — MINT delayed MERGED-write fixture can observe readiness without publishing its first title on hosted macOS
- T-MVKBJ48KMOHE — ops/style.sh emits SGR escapes to piped stdout unless NO\_COLOR is set
- T-MVKEMZVU3KWT — Isolate ACTIVITY's streaming rows from fzf terminal modes
- T-MVKFJWNQJ2H4 — UNBLOCK dry run retains a foreign ORBIT\_WT for an explicit repository
- T-MVKKONFKTT2K — A run whose plan has exactly unit\_cap units ends unit-cap instead of plan-complete
- T-MVKWCNE3KLOQ — A queue-ejected unit's repair that ends on a usage limit is read as second-crash
- T-MVKXJZQ2138Y — orbit test affected misses tests/batch-briefs.test.mjs for a standing grant change
- T-MVKYS8COSVC5 — orbit test affected misses chain/.mjs read by the operator-docs walk
- T-MVLWPCI3M22F — AGENT.md's one-shell start assigns zsh's read-only status, so a zsh tool shell stops after a green verdict
- T-MVM8EKSDADNQ — Repair live RFC PROCEDURE labels rejected by map validation
- T-MVMA2B445FR0 — backlog ready reports a DONE task ready to dispatch
- T-MVMHTTHM2JNQ — Program status reports a live boundary session dead when its process starts over 2 s after the lease
- T-MVMHTTQI4RG8 — A unit whose every task drops at refresh ends with no PR and blocks its lane until a boundary skips it
- T-MVNDEFOWDIRF — A failed waiter wake retries every 15 seconds forever, flooding the program log
- T-MVNF9L6UL7WG — Research artifacts pin ops/design\_map.mjs's digest, so any change to the module fails CI
- T-MVNF9LEZUQLE — orbit test affected misses tests/design-map-dev.test.mjs for a change to ops/design\_map.mjs
- T-MVNF9LN4DL0Q — Guard that every test child environment is built by a helper, not inherited (R1)
- T-MVNF9LUWJEBU — Guard that no test coordinates by the wall clock (R4)
- T-MVNF9M2SDENI — Own and reap every process a test starts before its folder is removed (R3)
- T-MVNF9MAJRL1D — One tri-state process probe for tests and a rule against raw pgrep (R5)
- T-MVNF9MICCBND — Guard that fixture git repositories are hermetic: maintenance off, no hardlinked clones (R2)
- T-MVNF9MQ53O29 — backlog lint --run-checks fails when a timed-out check's process kill returns EPERM
- T-MVNITPU5EFKZ — base-verdict's pinned-tip check fails EISDIR on its own node\_modules symlink, so every backlog-only main tip reads base-red

### found-held

- none

### operator-minted

- BF-MVNDHDIGBEV5 — Keep the installed runtime running when a merged change adds a config key it does not know yet
- BF-MVNNIB5CODSV — BACKLOG and dispatch hold every task planned in an unfinished stage of a non-terminal program
- CH-MVNHYCNPWPAX — Log CLI design-map searches to designMap.log, with the MCP log row shape, and set designMap.log in Orbit config
- CH-MVNHYCNRJOTS — Record cost and tokens in actuals for Ops-dispatched and headless tasks, as BATCH units already do
- EN-MVNHYCNSGO4K — Kind, type and flow to design-map domain routing: an Orbit default table, a designMap.routing override, and CLI search with --domain and MCP-shaped rows
- EN-MVNHYCNSJOKR — Kind-gated design-map consultation step in the bugfix How section, the task brief and the BATCH unit brief, with a consultation exposure in the existing design-map study
- EN-MVNHYCNTKWAA — Checks for the PR-body '## Design map' record: a CI format lint and a local command that resolves the recorded codes
- EN-MVNNIBA3SJSV — PROGRAMS view labels each dependency edge on a task outside the program by that task's state
- RS-MVNESDUJSCFY — Agents consult the design map when their work needs it: investigate why dispatched work ignores it and design kind-aware consultation before building anything
- RS-MVNG4HEFDNUH — Measure the landed retrieval candidates in combination, on the design-map dev set and the project-map questions, and adopt what passes
- RS-MVNGQRVXFXTJ — Audit the validity of the earlier design-map tests, find any further flaws, and register a real-world re-test in a product repository with required consultation and improved retrieval
- RS-MVNHYCNU96A6 — Run the design-map consultation A/B registered in RS-MVNESDUJSCFY and apply its decision rule
- RS-MVNHYCNVVTMR — Measure dispatch-time BM25 retrieval for task briefs: cost on the brief path and top-3 relevance on a fixed sample of real tasks
- RS-MVNHYCNWB8M8 — UI and spec-driven development coverage in the design map: tag or domain, intake sources, then the intake
- T-MVNLKV0RRRUN — Protect project-map entries and metadata from MCP query log targets
- T-MVNM3OW5DXBU — Diagnose macOS ESRCH in the retained load-slot descendant liveness test
- T-MVNNC6PW1YCZ — Treat runtime dependency digests in development research artifacts as provenance

### claimed-blocking-but-rejected

- none
