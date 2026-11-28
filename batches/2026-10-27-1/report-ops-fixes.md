# Stage report: ops-fixes (program 2026-10-27-1)

Stage `ops-fixes`, lane 0, run `2026-10-27-1-ops-fixes-0-1`, plan `batches/p13-ops-fixes/PLAN.md`, engine Claude
`claude-opus-5-5[1m]`. Written by the stage-end boundary session (lease 4) from its worktree at 0f7e1a71.

**Outcome against the stage's `outcome:`** All nine Ops-layer bugs and fixture flakes closed with their causes named;
none was routed. The pull requests that change the shell layer act after the next `orbit update` (the installed copy
was 50 commits behind `origin/main` at the last boundary).

## Units and pull requests

9 completed and accepted, 0 skipped, 0 superseded, 0 unfinished. The run ended `plan-complete` (units 1 to 9).

| Unit | Task | PR | Merge commit | `ci-ok` (final head) | CI attempts (unit-end / accepted) | Cycle (s) |
|---|---|---|---|---|---|---|
| 1 | T-MVKBJ48KMOHE | #823 | 6f7c8180 | success | 6 / 7 | 5161 |
| 2 | T-MVKEMZVU3KWT | #825 | 8cbc9b70 | success | 2 / 3 | 2175 |
| 3 | T-MVKFJWNQJ2H4 | #826 | 171eb831 | success | 2 / 3 | 2551 |
| 4 | BF-MVOYJJ4WSH0U | #827 | b18a229d | success | 2 / 3 | 2019 |
| 5 | T-MVOUP2I44MI1 | #829 | 18d79e10 | success | 2 / 3 | 1309 |
| 6 | T-MVQDHN20F4NJ | #830 | 52cde3c6 | success | 2 / 3 | 1893 |
| 7 | T-MVQ64TR85VYV | #831 | e54ad62e | success | 3 / 4 | 3061 |
| 8 | BF-MVOOB8PGIOLP | #832 | 1beab3a3 | success | 2 / 3 | 2174 |
| 9 | T-MVOB8MOJ54IP | #834 | 0f7e1a71 | success (see below) | 5 / 6 | 2272 |

Verified at this boundary with `gh pr view <pr> --json state,mergeCommit,statusCheckRollup`: all nine MERGED with
the merge commits above. #834's rollup carries two `ci-ok` conclusions: FAILURE (run 40632512765, 04:28:40Z), then
SUCCESS (run 40632684203, 04:42:57Z). So the runtime's `unit-accepted` recorded `ci: unknown`. The merge needed the
required `ci-ok`, which is the SUCCESS. One agent session ran units 3 to 8 (30.39 USD for the six); units 1, 2 and 9
had their own. The unit-end `cost_usd` figures of that session are cumulative, so the table gives none per unit.

Surface checks: one `surface-check` per unit, every one with `outside: []`. No freezes, decisions to lanes, holds or
health episodes in this stage.

**Operator intervention and re-plan during the stage.** At 23:11Z, after unit 1, the operator directed a re-plan
("Replan it as recommended": `scope.paths` per unit for the queued-PR handover, and a second lane in the unstarted
stages where the surfaces allow). Attempt 5f85c126 landed at 23:36:57Z (013de103) for test-guards, features and
research only. Chain-fixes, affected-loop (ended) and ops-fixes (started) were unchanged. Each of those three stages
now has two lanes. The appetite per unit is unchanged: test-guards 7 units (227.03 USD), features 7 (227.03),
research 2 (64.86).

## Tasks

- **Closed (9):** T-MVKBJ48KMOHE, T-MVKEMZVU3KWT, T-MVKFJWNQJ2H4, BF-MVOYJJ4WSH0U, T-MVOUP2I44MI1, T-MVQDHN20F4NJ,
  T-MVQ64TR85VYV, BF-MVOOB8PGIOLP, T-MVOB8MOJ54IP. Their actuals were filled from the logs at this boundary
  (`ops/backlog_cli.mjs done <id> --run 2026-10-27-1-ops-fixes-0-1 --unit <n>`), landed with this report.
- **Routed, transferred, superseded:** none.
- **Minted by a unit (1):** T-MVRLS1M9YVW2 "Reproduce or refute cumulative deadline exhaustion in the help PTY
  driver" (unit 9, slot 15, landed in #834; `minted` logged at this boundary).
- **Minted outside the run (1):** BF-MVRETG4R1I98 "Count only active Claude Code sessions in headroom: skip the
  daemon's spare and long-idle records" (slot 14, #828, origin operator; its `minted` was already logged).
- **Minted at this boundary from the deferred found lists (5, slots 16 to 20):**

| Slot | Task | Title | Kind, points | From |
|---|---|---|---|---|
| 16 | BF-MVRMU9S32943 | Decide OPS_GIT_COLOR from the piped-output colour rule, not NO_COLOR alone | bugfix, 1 | unit 1 |
| 17 | DO-MVRMU9V7O1RD | Name the command forms a worktree-isolated session refuses in the unit brief's traps | docs, 1 | unit 1 |
| 18 | BF-MVRMU9YGISC2 | Write menu.gen atomically so the pull-row flash test never reads it empty | bugfix, 1 | unit 1 |
| 19 | BF-MVRMUA1PVTPB | Keep MEMORY's proposal viewer producer out of fzf's terminal modes, as ACTIVITY's is | bugfix, 2 | unit 2 |
| 20 | BF-MVRMUA5IV34F | Contain the help PTY driver's fzf process groups past the driver's end | bugfix, 2 | unit 8 |

  I ran each task's checks at this boundary (`lint --run-checks`). Each regression check fails before its fix. The
  three that pass early (BF-MVRMU9YGISC2 AC2, BF-MVRMUA5IV34F AC2, BF-MVRMU9S32943 AC2) are guards, and their text
  says so.
- **Found and held:** none new this stage.

Agent mints are intake: none is admitted to this program.

## Cost and time against the appetite share

| | USD |
|---|---|
| Unit agents (4 launches, 9 units) | 53.33 |
| Supervisor | 1.92 |
| Run total (`run-ended.cost_usd`) | 55.25 |
| Boundary lease 4 (this session; its 10.00 allowance until it settles) | up to 10.00 |
| **Stage total** | **up to 65.25** |
| Appetite share (1200 × 9 / 37) | 291.89 |
| Variance | at least −226.64 (−77.6%) |

Lease 3 (3.56) ended affected-loop and started this stage; the program's stage metrics count it there. Time:
`stage-start` 21:31:23Z to `run-ended` 04:44:42Z, 7.22 hours for 9 units. The forecast at this boundary is 6.52 USD
per accepted unit (interval 3.42 to 9.45, 21 samples, overhead 0.71), 104.34 USD for the 16 open units: no breach.
Program spend so far: 143.87 USD settled (status's accounting, with lease 4's allowance) of 1200.

## Section 11 metrics

From `orbit chain program status 2026-10-27-1 --json` at this boundary:

| | This stage | Program so far |
|---|---|---|
| accepted_units | 9 | 21 |
| **accepted_units_per_hour** | **1.23** (7.30 h window) | 1.25 (16.78 h window) |
| cost_per_accepted_unit | 6.14 | 6.85 |
| **boundary_usd_per_accepted_unit** | null until lease 4 ends; by hand, lease 4's settled cost / 9, at most 1.11 | chain-fixes 0.78 |
| **Coverage** | boundaries launched 1, ended 0, cost unknown 0; usage 4 of 4 launches | launched 4, ended 3; usage 14 of 14 launches in 3 of 3 runs |
| first_pass_share | 0.889 | 0.905 |
| cache_rate | 0.992 | 0.991 |
| interventions, plan churn | 0, 0 | 1 recorded; 1 re-plan attempted and landed |

retries 0, skipped_units 0, surface_mismatches 0, conflicts 0, escalations none, messages 0, for both.

## Turnaround

Command: `node chain/turnaround.mjs 2026-10-27-1-ops-fixes-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at 0f7e1a71.

| Transition | PR | A | A base | B | B base | C | C base | D | D base | total | total base |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 to 2 | #823 | 88 | 107 | 74 | 56 | 11 | 25 | 35 | 58 | 208 | 246 |
| 2 to 3 | #825 | 68 | 107 | 46 | 56 | 12 | 25 | 818 | 58 | 944 | 246 |
| 3 to 4 | #826 | 79 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | 109 | 246 |
| 4 to 5 | #827 | 55 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | 1276 | 246 |
| 5 to 6 | #829 | 46 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | 69 | 246 |
| 6 to 7 | #830 | 72 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | 120 | 246 |
| 7 to 8 | #831 | 38 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | 63 | 246 |
| 8 to 9 | #832 | 83 | 107 | 62 | 56 | 9 | 25 | 805 | 58 | 959 | 246 |
| 9, last | #834 | 64 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | unknown | 246 |
| Mean of 8 | | 66 | 107 | 61 | 56 | 11 | 25 | 553 | 58 | 469 | 246 |

A: ci-ok → unit-end; B: unit-end → successor launch; C: launch → agent-start; D: agent-start → unit-start. Rows 3
to 8 have no launch marks because one session carried units 3 to 8. Sub-phase means (baseline): end_to_handover 1
(23), handover_to_usage 25 (11), usage_to_accepted 32 (9), accepted_to_launch 6 (13), start_to_ack 59 (5),
ack_to_backlog 752 (53), backlog_to_unit 0 (0), end_to_run_ended 41 (57, last row only).

Reading: A and C are under the baseline. B is 5 s over. The mean total (469 s against 246) comes from 2 to 3 (818 s
of D), 8 to 9 (805 s) and 4 to 5 (1276 s in all).

**Cause of the long D, now established** (chain-fixes' report left it open): the base-verdict gate. Each run of
the unit gate requires `orbit chain base-verdict --base main` to be green (chain/briefs/AGENT.md, step 1) before
the worktree and refresh steps. After a predecessor's merge, main's push CI takes about 12 to 13 minutes, and the
next unit waits for it. Evidence: unit 3's transcript (session d80adb85) spends its whole
handover-complete → backlog-refreshed window (23:39:39Z to 23:52:19Z) polling `orbit chain base-verdict` through a
script (`poll-base.sh`), and unit 9 shows the same 12.4-minute gap (03:53:45Z to 04:06:09Z). Chain-fixes unit 4's
14.5 minutes fits the same pattern. Across 21 units this stage and chain-fixes lost about 40 minutes to it. The
re-plan's queued-PR handover lets a successor start while its predecessor's CI runs, which shortens a different
wait. Whether main's push CI can reuse the pull request's tested tree here (the CI's `reuse-verified` job) and
return green at once is the question to answer: see Risks.

start_to_ack (59 s against 5) is high for the third stage running: a steady cost of the current brief's start.

## Decisions

- Agent decision (2026-10-28, yolo): mint all five deferred discoveries, one task each (slots 16 to 20). Why: each
  names a concrete defect in a different file (ops/style.sh, the unit brief's traps, ops/ops_menu.zsh's menu.gen
  write, MEMORY's viewer, tests/helpers/help-pty.py), none duplicates an open or planned task, and each sibling fix
  (#823, #825, #832) gives the implementer a pattern to follow. Alternatives: fold unit 8's help-pty ownership into
  T-MVRLS1M9YVW2 (rejected: a different failure mode, so its criteria would blur); hold the "not observed failing"
  items (rejected: BF-MVOOB8PGIOLP showed the same structure does fail).
- Agent decision (2026-10-28, yolo): DO-MVRMU9V7O1RD is kind docs, in the brief's Traps section. Why: the units name
  "the worktree-isolation hook", but Orbit's plugin/hooks/worktree-isolation-guard.sh is a SessionStart hook that
  never blocks, and no PreToolUse hook refuses computed operands. So the refusal is most likely Claude Code's own
  check, and the brief is where Orbit can help. This is the third unit to lose turns to it. Alternatives: kind hook
  (rejected: no Orbit hook is the source; the task tells its implementer to confirm); fold it into DO-MVR13EVHXGX7
  (rejected: that task changes step 2, a different brief section, and AGENTS.md allows one section per PR).
- Agent decision (2026-10-28, yolo): report the base-verdict wait with its evidence and do not mint a task for it.
  Why: it is the designed gate working as specified, and whether main's push CI should reuse the tested tree is a CI
  design question with a cost trade-off, for the operator. Alternatives: mint a bugfix (rejected: no defect is
  established, only a cost); say nothing (rejected: about 40 minutes of the program's wall clock so far).
- Agent decision (2026-10-28, yolo): list BF-MVRETG4R1I98 as operator-minted intake. Why: its task origin is
  `{ by: operator }` (#828, 01:07Z), although it took program mint slot 14. Alternatives: count it as an agent mint
  (rejected: the landed origin says operator); leave it out (rejected: it is intake of this program's window).

## Risks and questions

- **Base-verdict wait after every merge** (above): about 13 minutes each time a fresh unit session starts right
  after its predecessor merged. Question for the operator: should main's push run reuse the merged pull request's
  verified tree (the `reuse-verified` path) so `base-verdict` turns green at once, or is the wait the accepted
  price of a verified base? With two lanes per stage from here on, each merge on main restarts the push CI that both
  lanes' next units wait on.
- **Update lag**: unchanged from the earlier reports. The shell-layer and chain-engine fixes act after
  `orbit update`. The features stage (lane 0) is the likeliest to add a config key, and T-MVQXB6W2QU0J (the
  installed hooks read yolo as off on an unknown key) is minted, not admitted.
- **Two lanes from the next stage on.** The re-plan recorded both lanes' surfaces and the pair-merge rehearsal (the
  program file's re-plan section). The surface checks after each run will show whether the cut holds.

## Dependencies and surfaces

No dependency runs from ops-fixes to a later stage. The surface checks found nothing outside the lane's surfaces or
the shared `backlog/**`. The minted tasks touch ops/style.sh, ops/ops_menu.zsh, chain/briefs/BACKLOG-UNIT.md,
tests/ops-tooling.test.mjs, tests/ops-ui.test.mjs, tests/ops-help.test.mjs and tests/helpers/help-pty.py. None is
planned, so none conflicts with a lane. Test-guards' lane 0 surfaces include `tests/**` and `ops/**`, so any later
admission of these tasks belongs after that lane.

## Next

`orbit chain program next` decides. The planned order continues with `test-guards`: lane 0
`batches/p14-test-guards/PLAN.md` (the R1 to R5 guards) and lane 1 `batches/p14-research-audit/PLAN.md` (the
design-map test-validity audit and the Jev reranker arm), started five seconds apart. No exception plan is needed:
no holds, freezes, health episodes or forecast breach.

## Intake so far

- critical: none.
- minted-not-admitted (agent, 17): T-MVQXB6W2QU0J, BF-MVR13ELFL3MI, BF-MVR13EOVH409, DO-MVR13ES5NCCV,
  DO-MVR13EVHXGX7, BF-MVR13EYWQXTI, BF-MVR13F2C3DO7, BF-MVR13F69G18V (report-chain-fixes.md); BF-MVR6JA8UFKQ1,
  BF-MVR6JAC6G7VE, BF-MVR6JAFCZHOW (report-affected-loop.md); T-MVRLS1M9YVW2, BF-MVRMU9S32943, DO-MVRMU9V7O1RD,
  BF-MVRMU9YGISC2, BF-MVRMUA1PVTPB, BF-MVRMUA5IV34F (above).
- operator-minted: BF-MVRETG4R1I98 (slot 14, #828).
- found-held (3, unminted, from chain-fixes): unit 6's plan-time config-key rule; unit 3's `unit-dropped` fallback
  removal; unit 8's `shellcheck -s` refusal.
- claimed-blocking-but-rejected: none (no `blocks` claims).

## Intake

### critical

- none

### minted-not-admitted

- BF-MVR13ELFL3MI — Select tests/program-pm-practice.test.mjs when chain/run.mjs or chain/start.mjs changes
- BF-MVR13EOVH409 — Fail an acceptance check whose node --test file does not exist
- BF-MVR13EYWQXTI — Report a runs-dir read failure in the agents view's chain scan instead of listing no runs
- BF-MVR13F2C3DO7 — Strip CHAIN\_\* from tests/backlog-refresh.test.mjs fixture environments
- BF-MVR13F69G18V — Stop the aristotle task-title test depending on a Node fake CLI starting within two seconds
- BF-MVR6JA8UFKQ1 — Route tests that read the repository config, or a file a config key names, through R16
- BF-MVR6JAC6G7VE — Select tests/design-map-dev.test.mjs for the ops modules its evaluator imports
- BF-MVR6JAFCZHOW — Select the tests that spawn ops/task\_brief.mjs or mint from a kind template
- BF-MVRETG4R1I98 — Count only active Claude Code sessions in headroom: skip the daemon's spare and long-idle records
- BF-MVRMU9S32943 — Decide OPS\_GIT\_COLOR from the piped-output colour rule, not NO\_COLOR alone
- BF-MVRMU9YGISC2 — Write menu.gen atomically so the pull-row flash test never reads it empty
- BF-MVRMUA1PVTPB — Keep MEMORY's proposal viewer producer out of fzf's terminal modes, as ACTIVITY's is
- BF-MVRMUA5IV34F — Contain the help PTY driver's fzf process groups past the driver's end
- BF-MVRNPP1RHPUT — Find and fix what kills \_wt\_clean --preview in the live-seedling brainstorm clean-up test on macOS
- DO-MVR13ES5NCCV — Say that a re-run of the test workflow keeps the pull request's original event payload
- DO-MVR13EVHXGX7 — Give the unit brief's design-map render step a form a worktree-isolated session runs
- DO-MVRMU9V7O1RD — Name the command forms a worktree-isolated session refuses in the unit brief's traps
- DO-MVROX0LWXJYT — Correct the docs that read the 2026-10-15 critic eval as measuring injected directives in every prompt
- RS-MVROX0IJ1PPB — Run the registered design-map re-test's headroom pilot and paired questions on the fourth intake and an adopting product repository's history
- RS-MVROX0P4GQBJ — Re-decide the combined retrieval candidate on a fresh frozen set built from logged agent queries, with pooled judgments and a paired test
- T-MVQXB6W2QU0J — Keep yolo on when the config holds a top-level key the installed Orbit does not know
- T-MVRLS1M9YVW2 — Reproduce or refute cumulative deadline exhaustion in the help PTY driver

### found-held

- unminted — BF-MVNDHDIGBEV5 asked for a plan-time rule that a unit adding a config key says so in its pull request's first paragraph; not minted, since the runtime now reads past an unknown top-level key with an update warning, so whether the rule is still worth having is the operator's call
- unminted — chain/briefs/AGENT.md section 2 step 3 keeps a fallback for an installed engine that predates \`unit-dropped\` (an accepted empty \`unit-start\` ends the unit the old way); once every machine's installed copy has T-MVMHTTQI4RG8's engine, that sentence and its pin in tests/batch-briefs.test.mjs can go.
- unminted — design-map-build-batch4.md's ten-query spot check has no committed query or result file.
- unminted — docs/research/design-map-pilot.md says each rejected pair's reason is in eval-manifest.json; the committed manifest has no reason field.
- unminted — docs/research/project-knowledge-value.md says lexical retrieval missed the source "three times in four"; its own record is 26 of 40, 65 percent.
- unminted — In a worktree-isolated Claude session the plugin isolation guard refuses shellcheck when its -s flag names the POSIX shell, reading that operand as a shell whose commands it cannot verify; plain shellcheck -S warning on the file reads the dialect from the shebang and passes, so drop the -s flag.
- unminted — R5's existsSync-then-parse half has no static rule yet: a test may still parse a file another process writes before it is whole.
- unminted — Raw ps probes in tests read a failed or empty reading as a state without LC\_ALL=C (program-dry-launch stub state, acceptance-evidence /bin/ps reaping checks, refresh-check-timeout, acceptance-timeout, ops-tokens, ops-ui psRows, dispatch-headless): give tests/helpers/probe.mjs a ps reading and extend the R5 rule to raw ps.

### operator-minted

- BF-MVRETG4R1I98 — Count only active Claude Code sessions in headroom: skip the daemon's spare and long-idle records
- T-MVQLW4I7WRSL — User-scope design-map server serves Orbit's own project history in every repository
- T-MVRHF8ZAA0AI — Audit a sample of a Haiku-distilled project-history map against its cited sources
- T-MVRLPWJVHSDS — Embed sends a whole map in one subprocess call and times out on large maps

### claimed-blocking-but-rejected

- none
