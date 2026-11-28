---
id: BF-MV5XYH2A7U8P
title: program ready ignores the yolo grant and blocks every plan outside the standing grant with authorisation-missing
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With yolo on in the fixture project's .orbit/config.json and a first-stage plan outside the standing grant with no authorisation.md beside it, `orbit chain program ready <program>` reports no `authorisation-missing` block (it reports `yolo-limits` when the plan exceeds the standing grant's atMost limits, as `program start` and `chain start` do); with yolo off the `authorisation-missing` block stays. Named test 'program ready: yolo covers a plan outside the standing grant, as start does' in tests/program.test.mjs, run once against the parent commit to show it fails there."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "docs/PROGRAM.md section 9 (Authorisation) and docs/BATCH.md section 3.5 say which grant each of `orbit chain ready`, `orbit chain program ready`, `orbit chain start` and `orbit chain program start` reads, in which order (the run's own, the plan's own, the yolo grant, the standing grant), and that `program ready` applies the yolo rule `start` applies. docs/BATCH.md names the yolo grant for the first time."
    check:
      command: grep -q 'yolo grant' docs/BATCH.md && grep -q 'yolo grant' docs/PROGRAM.md
      expected_exit: 0
---

Found in the adopting project's first large unattended program (71 units, 11 stages, one lane each, run on
2026-10-12 and 13) with yolo on. `orbit chain program ready` blocked every stage plan outside the standing
grant with `authorisation-missing`, while `program start` would have accepted the same plans under the yolo
grant. The operator had to land an `authorisation.md` beside each of ten plans, one extra pull-request cycle
before the program could `init`.

The code as it is. `readyProgram` (chain/program-ready.mjs:25-31) runs `gather` and `judge` from chain/ready.mjs
over each lane of the first stage and copies every block into its verdict. `judge` (chain/ready.mjs:272-275)
blocks `authorisation-missing` when the three grant paths `gather` looks at (chain/ready.mjs:168-176: the run
dir's authorisation.md, the plan's own, and the standing grant when the plan is inside its terms) are all absent.
Nothing in chain/ready.mjs or chain/program-ready.mjs reads the yolo switch: neither imports
plugin/lib/autonomy.mjs. The two commands that start runs do: `startMemberRun` (chain/program-start.mjs:74,
91) takes `yoloOf` and filters the `authorisation-missing` block when yolo is on, refuses `yolo-limits` when the
plan exceeds the standing grant's limits (:103), and writes `yoloGrantRecord` as the run's grant when no file
exists (:116-122); `startRun` (chain/start.mjs:165, 175-177, 199-209) does the same, writing the yolo grant ahead
of the standing grant. So `program ready` and `program start` disagree on the same plan.

The docs do not say which grant each command reads. docs/PROGRAM.md:1258-1259 says a run's grant "stays what
`orbit chain start` records today: the plan's own, the standing grant, or in yolo the yolo grant" and :1654 says
"`ready` requires landed inputs and the real grant"; docs/BATCH.md never mentions the yolo grant (its only yolo
text is the ask guard at :142-143). The order of grants lives only in chain/start.mjs's header comment (:22-24).

Expected: `program ready` applies the same yolo rule as `start` (the `authorisation-missing` block filtered when
yolo is on, `yolo-limits` still refused), so a plan `ready` passes is one `start` accepts, and the docs say which
grant each command reads. tests/program.test.mjs:1953-1968 cover `program ready` only with a grant beside the
plan (`dryFixture(..., { ready: true })` writes it, :1780); no test runs it with yolo on and no adjacent grant.

Root-cause hypothesis: `readyProgram` never consults `autonomy(root)`, so the block the two start commands
filter in yolo reaches the verdict. Confirmed if adding the filter (with `yoloOf` injectable, as
`startMemberRun` takes it) makes the regression test pass and the yolo-off case still block.

Agent decision (2026-10-13, yolo): apply the filter in chain/program-ready.mjs with an injectable `yoloOf`, rather than teaching chain/ready.mjs about yolo. Why: it mirrors how chain/program-start.mjs and chain/start.mjs already do it, and `orbit chain ready` keeps reporting the three grant paths as facts. Alternatives: filter inside `judge` (rejected: `ready` is also the run's pre-flight record, and the start commands would then filter twice); have the brief land a grant beside every plan (rejected: that is the extra cycle this task removes).

## Cause (confirmed 2026-10-14)

Reproduced with 'program ready: yolo covers a plan outside the standing grant, as start does' (tests/program.test.mjs),
run on the parent commit 4cf5423 with `node --test --test-name-pattern 'program ready: yolo' tests/program.test.mjs`:
the yolo-off steps passed, and with yolo allowed in the fixture's .orbit/config.json and switched on in the fixture
HOME's yolo.json it failed with `1 !== 0` and the block
`authorisation-missing: no authorisation.md for run fixture-program-engine-0-1, and none beside the plan, and the
standing grant does not cover it (authorisation.merge is none, not coordinator)`. The hypothesis held:
`readyProgram` (chain/program-ready.mjs) copied `judge`'s blocks without consulting `autonomy(root)`. The fix gives
`readyProgram` an injectable `yoloOf` (default `autonomy`) and applies the start commands' rule per first-stage
plan: drop `authorisation-missing`, and block `yolo-limits` when `facts.authorisation.limits` is nonempty. The
same test passes after it, including the yolo-off and above-the-limit cases. The program-grant
`authorisation-missing` (from `resolveProgramGrant`) is kept: yolo never stands in for it, and `program start`
refuses without it too. chain/start.mjs's header comment listed the standing grant ahead of the yolo grant; the
code writes the yolo grant first, and the comment now says so.

Sibling: the yolo rule is now written three times (chain/start.mjs, chain/program-start.mjs,
chain/program-ready.mjs). Minted as T-MV8MN3WS0FPS.

Agent decision (2026-10-14, yolo): do the work in a worktree this session created with EnterWorktree (branch worktree-bf-mv5xyh2a7u8p-program-ready-yolo), not in the launched one. Why: the launched worktree carried no ownership lock, so Orbit's rule-bypass guard refused every edit there in yolo and named EnterWorktree as the way. Alternatives: lock the launched worktree for this session (rejected: the guard refuses git worktree commands there, and forging ownership would be working around it); stop and route the task (rejected: the guard's own message names a sanctioned way to finish).
