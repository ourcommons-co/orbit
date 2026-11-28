---
id: BF-MV6M3S1L7B6R
title: Tell a headless boundary session to wait in the foreground and never end its turn before settle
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
    text: "chain/briefs/PROGRAM.md tells a boundary session that it is headless (`claude -p`, ORBIT_HEADLESS=1) and that its session ends with its turn: it never backgrounds a wait (no backgrounded landing command or coordinator, no turn ended on 'waiting for the notification'), it never ends its turn before `orbit chain program settle` exits 0, and it waits in the foreground with the blocking form of the landing command, in slices of at most nine minutes when the command can outlast the foreground tool limit of ten. A named test 'program brief: a headless boundary waits in the foreground and never ends its turn before settle' in tests/program-brief.test.mjs pins those phrases (`never background`, `foreground`, `ends with its turn`, `program settle`) and fails on the parent commit; the existing length pin ('shared brief stays a compact stable prefix', body under 16000 characters) still passes."
    check:
      command: node --test tests/program-brief.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, tests/program-spec.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "docs/PROGRAM.md section 8.1 (the boundary session) states the same rule in one paragraph: a boundary session is headless, never backgrounds a wait, and ends only after settle; the brief and the docs use the phrase `never background` so the two cannot drift."
    check:
      command: grep -qE 'never backgrounds?' chain/briefs/PROGRAM.md && grep -qE 'never backgrounds?' docs/PROGRAM.md
      expected_exit: 0
actuals: { run: 2026-10-15-1-survive-0-1, unit: 3, model: gpt-6.1-sol, pr: 359, cycle_minutes: 49, ci_attempts: 1, first_pass: true }
---

Item 11 of the operator's list from the adopting project's unattended programs (2026-10-12 and 13). On
2026-10-13 a boundary session, running as `claude -p`, backgrounded the adopting project's merge coordinator on
its re-plan pull request, wrote "waiting on that notification", and ended its turn. In a headless session the
turn's end is the process's end: the exit killed the coordinator too, and the program was left with an
unsettled lease, no waiter and no wake time until the operator landed the pull request by hand and ran
`orbit chain program wake`. The same trap hit the first headless supervisor the day before; that half is
BF-MV5XYLMUIW82 (chain/briefs/SUPERVISOR.md, `--wait 9`, never backgrounded) and stays there. This task is
the program brief.

The code as it is. `boundaryProgram` (chain/program-runtime.mjs:295-319) launches the boundary as a one-shot
`claude -p --session-id <uuid> --model <programModel> --dangerously-skip-permissions --max-budget-usd <n>`
through `heldProcess`, with `CI=true` and `ORBIT_HEADLESS=1` (:304-310), and a prompt that names the brief.
Nothing re-prompts or resumes it: when its turn ends, the process ends. chain/briefs/PROGRAM.md says nothing
about that. Its only headless line (:8) is about asking. Its Landing section (:51-69) says to follow the
repository's documented landing procedure, never bypass a project-specific coordinator, watch checks with the
blocking `gh pr checks <pr> --watch --interval 60 --fail-fast` only when the repository has no procedure, and
"Confirm MERGED and record the merge commit before starting runs". Re-planning (:81-89) lands the change through
the pull request and then runs `program rebase`. Data discipline and settlement (:169-182) says "The brief ends
only when settle exits 0" and "Make no model call after it", but not that the session ends with the turn, and
not that a wait must stay in the foreground. `settleProgram` (chain/program-runtime.mjs:340-) is what records
cost, lease, waiter and the next wake; a boundary that exits without it leaves the lease held and nothing
scheduled, which `reconcileRuns` (:53-111) does not repair, since it reconciles supervisors, not leases.

Hypothesis for the mechanism, to confirm from the adopting project's boundary log: the foreground tool call is
capped at ten minutes; a coordinator that blocks through CI plus the merge queue (about 35 minutes per pull
request in the adopting project on 2026-10-13) outlasts it; the model backgrounds the call, ends its turn
expecting a completion notice, and in `claude -p` there is no next turn.

Expected: the brief says the rule, in the Landing section (the wait) and the settlement section (the turn),
or wherever it reads best, since the test pins phrases, not a position: wait in the foreground with the
blocking form of the landing command (the project's coordinator or `gh pr checks --watch`, then
`gh pr view <pr> --json state,mergeCommit` polled in the foreground until MERGED); when a command can run past
ten minutes, run it in slices of at most nine (a coordinator with a timeout flag re-invoked, or a poll loop
with a bounded `sleep`), never backgrounded, and never end the turn before `program settle` exits 0 or the
brief's stop. docs/PROGRAM.md section 8.1 (:1058) says the same in one paragraph, next to "A boundary session
in yolo is headless" (:951).

The constraint that makes this 2 points and not 1: tests/program-brief.test.mjs:39-44 pins the composed brief
under 16000 characters and the fixture body was 15948 on 2026-10-13, so the rule has 52 characters of headroom.
Pay for it by tightening prose elsewhere in chain/briefs/PROGRAM.md without losing any fragment the `rules`
table in that test pins (:23-34); run the test before and after.

Seen while reading, not in scope: plugin/lib/autonomy.mjs:76 (yolo rule 4) says "once they are green you may
finish without waiting for the merge to land" and exempts only a BATCH unit. A boundary session in yolo reads
that too, and it contradicts the brief's "Confirm MERGED". If the brief change is not enough to override it,
list a found-work task for a program-session clause in rule 4 rather than widening this one.

Operator decision (2026-10-13): this task is item 11 of the operator's list and covers the program brief only;
the supervisor brief is BF-MV5XYLMUIW82. Item 12 is minted beside it as NF-MV6MG0V3W85G in the same pull request.

Agent decision (2026-10-13, yolo): kind bugfix, fixed in chain/briefs/PROGRAM.md with a phrase pin in tests/program-brief.test.mjs. Why: the brief is what the boundary session reads, the adopting project's workaround proved itself in a brief, the fix costs no budget, and that test already pins this brief. Alternatives: wrap the boundary launch so claude -p cannot end mid-lease (rejected: a relaunch spends boundary_usd and still loses the backgrounded wait; it is the review item of BF-MV5XYLMUIW82 for the supervisor and would follow the same answer); a docs-only paragraph in docs/PROGRAM.md (rejected: the session reads the brief, not the docs, so the trap stays)

Root-cause hypothesis (2026-10-15): `boundaryProgram` launches `claude -p` with
`ORBIT_HEADLESS=1` (chain/program-runtime.mjs:304-310), but the current brief's Landing and settlement
sections omit the foreground wait and turn-lifetime contract. A wait outlasting the tool limit can therefore
be backgrounded and abandoned at turn end, before settlement records the lease and waiter. A regression pin
should fail on the unchanged brief and pass after adding that contract while the composition budget stays
green. The adopting run's premature exit is evidence reported in this task; its source log is not present
here, so the precise ten-minute timeout sequence remains a reported hypothesis, not a fresh observation.

Confirmed cause and verification (2026-10-15): the launcher directly names this brief and supplies the
headless environment, while the parent brief contains no `claude -p` lifetime or foreground-wait contract.
The named regression failed on parent dbafd00 before the brief changed (missing `claude -p`); all 20 brief
checks and all 50 focused brief/spec/operator-docs/scan/inventory checks then passed. Existing rule fragments
remain pinned. With the design-map fixture, normalized composed sizes are 15,864 characters for boundary
entry and 15,970 for planning entry, both below the unchanged 16,000 cap. The brief now requires blocking
foreground landing waits, at most nine-minute slices, polling running jobs and MERGED, and settle exit 0
before ending the headless turn. No runtime or launcher change is needed for this instruction fix. Phrase
pins verify the instruction contract, not live model compliance. The known yolo rule's early-finish allowance
is addressed here by explicitly requiring MERGED and settle even in yolo; the shared autonomy rule stays
outside this task. Sibling search found the supervisor instruction already corrected in unit 2.

Agent decision (2026-10-15, yolo): keep this boundary fix in the default program brief and matching section 8.1, shortening existing prose to retain its size cap. Why: the one-shot launcher reads this brief and the task requires its instruction regression. Alternatives: add automatic resume now (rejected: it expands scope and needs shared allowance and lease ownership); add docs alone (rejected: the boundary launcher reads the brief directly, leaving the missing rule).

Verification correction: the first full-suite run caught the separate batch-briefs pin of the canonical
kind-template pointer. Restored that sentence verbatim; batch-briefs/program-brief/templates checks passed
52/52 afterward. The final full-suite result is recorded in the pull request and run log.
