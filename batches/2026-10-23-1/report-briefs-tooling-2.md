# Program 2026-10-23-1, stage `briefs-tooling-2`: end-stage report

Stage outcome asked for (inserted by the 2026-10-24 re-plan, `replaces: briefs-tooling`): one unit lands on
Codex. Either the failed one-shell start after a printed green verdict is reproduced with each command's exit
captured and fixed where it fails, closing T-MVIBO5UDCNG2. Or, with no runtime change, the capture and each
ruled-out cause are recorded and the task ends routed product.

Result: **one of one unit accepted; T-MVIBO5UDCNG2 ended routed product**, in run
`2026-10-23-1-briefs-tooling-2-0-1` on Codex (`gpt-6.1-sol`), 04:10:03Z to 04:35:08Z. #665 merged at 8325ca9
(ci-ok 40062121047 on e2dd98d, success, one attempt). It landed only tests, a coverage row and the task body; it
made no runtime change, as its path requires. The stage is `clean: false`, because the run ended `unit-cap`
rather than `plan-complete` (below).

## What the unit found

The unit captured the entire current chain/briefs/AGENT.md start recipe on macOS, using a controlled 30 KB green
verdict. Raw stdout and stderr were captured separately, along with every command's exit:

- **Bash 3.2.57:** `base_rc=0`, `jq -er .status` 0, every later command 0, shell exit 0.
- **zsh 5.9:** `base_rc=0` and `jq` 0, then the shell exits 1 on `status=$(jq ...)` with `read-only variable:
  status`. Nothing after it runs. `status` is a zsh special parameter.

The boundary checked this directly: `zsh -c 'status=x'` exits 1 with that message, and chain/briefs/AGENT.md:134 still
assigns `status=`. In the historical sessions, the `${PIPESTATUS[0]}` echoes printed empty, as zsh does, which
supports zsh as their shell. The transcripts do not record the shell. Their stored output is truncated in the
middle, so it cannot show the zsh diagnostic.

So the defect is the consumer's variable name, not base-verdict's exit. The unit routed product (`premise`):
AC2 asks for a producer-side publication guarantee that this cause does not require. The boundary's re-plan had
forbidden a producer change without a producer reproduction, so the scoping is the operator's to decide. The
route's options, with the unit's recommendation of option 1, are in the task.

**The route stands.** The demonstrated consumer fix is minted separately as **T-MVLWPCI3M22F** (slot 13). It renames
`status` to a non-special name and adds two pins in tests/batch-briefs.test.mjs, and it is correct under any answer
to the route. It stays in intake.

## Clean, and T-MVKKONFKTT2K again

The plan has one unit and `unit_cap: 1`, so the run ended `unit-cap` after its only unit. That is the stop-order
defect minted at bf-ops as T-MVKKONFKTT2K (chain/run.mjs checks the cap before the plan end). `stageClean` needs
`plan-complete`, so this stage reads `clean: false`, as the event writer derives it. The surface check is empty and
nothing held or throttled. The lane limit stays at 2, its ceiling, so nothing is lost.

## Cost, time and metrics

| Item | USD |
|---|---|
| Unit agent (Codex, token-metered) | 0 against budget_usd |
| Supervisor (`run-ended.cost_usd`) | 0.44 |
| **Stage, known** | **0.44** |
| This stage-end boundary | unknown when written; capped at 10 |
| Appetite share (1200 × 1 / 83) | 14.46 |
| Variance, known | **−14.02 (−97 %)** |

The briefs-tooling stage-end session (USD 4.24), which re-planned and started this stage, is counted there.
Metrics (`metrics.stages["briefs-tooling-2"]`):

| Metric | Value |
|---|---|
| accepted_units | 1 |
| window | 04:09:46Z to 04:37:04Z, 0.46 h |
| accepted_units_per_hour | 2.198 |
| boundary_usd_per_accepted_unit | null (this session is the stage's only boundary and is live) |
| first_pass_share, retries, skipped_units, surface_mismatches, conflicts | 1, 0, 0, 0, 0 |
| escalations | product 1 (T-MVIBO5UDCNG2, open) |
| cache_rate | 0.981 |
| usage_coverage | runs 1/1, launches 1/1 |

Turnaround (`node chain/turnaround.mjs 2026-10-23-1-briefs-tooling-2-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`): one unit, so there are no transitions. A (ci-ok → unit-end)
was 75 s, against a baseline of 107.

The rolling window, the last ten accepted units (#652, #653, #655-#659, #661, #662, #665): 11 publications, 1.10.

## Tasks, found work and decisions

- **Closed:** none. **Routed:** T-MVIBO5UDCNG2, product. **Transferred, superseded:** none.
- **Minted:** T-MVLWPCI3M22F, slot 13, at this boundary. Thirteen of 50 slots are used.
- Agent decision (2026-10-24, yolo): let T-MVIBO5UDCNG2's product route stand and mint the consumer rename separately. Why: the unit's capture reproduces the consumer failure, AC2's producer guarantee is a scoping choice the boundary's own plan made conflict with its no-speculative-change rule, and the rename is correct whatever is chosen. Alternatives: undo the route and re-plan again (rejected: the conflict is in the criteria, not the evidence, and a second cycle would spend the last attempt on a scoping question); fix AGENT.md from the boundary (rejected: the boundary does no unit work).

## Risks and next

- **The rename matters for the Claude stages.** ops-features, project-map and aristotle run Claude agents, whose tool
  shell on this machine is zsh. Until T-MVLWPCI3M22F lands, each of their unit starts may lose a turn to the
  `status` assignment, as program 2026-10-21-3's did. The program does not admit it mid-run. The operator can
  dispatch it before those stages, since it is a one-line brief change that reaches the next launched agent at once.
- `program next` gives `stage-end`, then `stage-start` for `design-map` (ten Codex units).
