---
id: T-MVODSS4IW5J8
title: Prevent PROGRAMS change probes from cancelling slow row refreshes during log churn
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Controlled real-fzf PTY cases trace program status and run history with real changed fingerprints while row production outlasts the polling interval. Reproduce a missing publication on the parent before fixing, then prove each pending producer completes and repeatedly publishes under continued log changes. Preserve row tracking and preview scroll behavior.
    check:
      command: node --test tests/ops-program-refresh.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: A suppressed or failed row refresh gives a useful missing-generation diagnostic. Exercise manual ctrl-r during pending refresh, Escape return, terminal restoration, and unchanged-file ticks that do not reload. Keep isolated HOME and service stubs; do not replace the real change probe, mask cancellation with retries, or lengthen polling or deadlines.
    check:
      command: node --test tests/ops-program-refresh.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17546-97ee-71c1-bdb1-43f7eb66cc94, usage: { input: 135214, cache_read: 5964032, output: 22055 } }
---

Found while tracing T-MVOC83S8KFZ0. `_wt_program_status` and `_wt_program_runs` in
`ops/agents.zsh` bind `every(3):bg-transform:$probe` beside unconditional ctrl-r reloads.
`ops/change_probe.mjs:probe` advances its fingerprint stamp and emits `reload-sync` when source
files change; it does not know whether the previous row producer has completed. Unlike the
worktree picker's unconditional idle poll, unchanged files suppress these reloads, but a busy
program's log can change every tick. Whether that churn cancels a slow pending row producer
needs its own controlled trace. `--track --id-nth=1` can mask overlap while a row is selected:
include a filter with no current match, as T-MVOC83S8KFZ0's trace required.

Start from `tests/ops-tooling.test.mjs`'s PROGRAMS change-probe wiring cases,
`tests/ops-program-watch.test.mjs`'s preview-refresh fixtures, and the sibling PTY helpers.
Keep the real program/run row builders and probes with fixture state/logs. Add focused lifecycle
cases in `tests/ops-program-refresh.test.mjs` so the acceptance command fails until tests exist.
Trace before selecting the smallest lifecycle fix; do not change all view producers speculatively.
Record the parent failure, one root-cause hypothesis, the routed design-map consultation, and
why the fix preserves changed-only polling. No template edits.

Tests that prove it: named delayed-publication cases for both views; a failed/suppressed generation
control with a useful diagnostic; explicit Escape and terminal restoration; ctrl-r during a pending
refresh; unchanged source files do not cause extra work. Existing preview-scroll tests must still pass.

Related work: T-MVOC83S8KFZ0 (worktree picker), T-MVOB5NZW6RXH (TOKENS/LOAD), and
T-MVNS9A5ULKAS (PROGRAMS preview PTY deadline, a different failure). No prerequisite dependency:
the view-specific reproduction can use the existing shared fixtures independently.

Agent decision (2026-10-26, yolo): capture the changed-file probe lifecycle separately. Why: repeated log changes can emit new reloads before completion, but this producer requires a real fingerprint/churn trace. Alternatives: expand the worktree picker fix (rejected: different producer and preview lifecycle); assume changed-only polling serializes work (rejected: the stamp records inputs, not completion).

## Investigation

Parent under test: `762670e9eace39d45e824f998897203a8746a272`.
The first trace passed because `ops_fzf --mode view` supplies `--no-input`: typed text
never removed the tracked selection. The corrected fixture removes only that flag,
verifies `MATCHES:0`, hides previews so labels prove row publication, and keeps the
real three-second poll, fingerprint probe and row builders. A preload delays each
refresh by 3.6 seconds and records producer PID, generation, completion and probe
fingerprints. Generation labels are program terminal reasons or run `plan_unit`
values, rendered by the real builders; a member log grows every 200 ms.

Root-cause hypothesis (before the fix): `ops/agents.zsh`'s PROGRAMS bindings and
`ops/change_probe.mjs:reloadAction` allow a changed-file tick or ctrl-r to replace
an unfinished `reload-sync` producer. The stamp represents observed inputs, not
publication. Confirm with changed fingerprints and successive producer starts
without generation 1 completion/publication while no row matches; refute if that
same producer completes under overlapping changed ticks. A selected row is a
separate control because fzf tracking can defer input while a reload is pending.

Parent reproduction: `node --test --test-name-pattern='delayed publication' tests/ops-program-refresh.test.mjs`
exited 1 with both named cases failing `missing generation/transition: REFRESH_G1`.
Status generations 1–4 started at 1792969174743, 1792969177757, 1792969180777,
1792969183798 ms; history at 1792969190122, 1792969193187, 1792969196153,
1792969199173 ms. Neither completed any refresh. Each intervening real probe
recorded a changed fingerprint (member-log size increased at every tick). This
confirms the hypothesis at the two `every(3):bg-transform` bindings and
`reloadAction`'s unguarded `reload-sync` action.

## Design map

Routing: bugfix/BF, no overrides or explicit extra domain tags; required domains
are testing-and-verification, code-design-and-refactoring, reliability-and-operations.
After recording the hypothesis and before changing production code:

- Project query: `PROGRAMS fzf refresh change_probe.mjs and agents.zsh cancellation during log churn`.
  No project map configured; no entries returned.
- testing-and-verification: `Reproduce asynchronous cancellation with controlled latency and assert each generation publishes before declaring a refresh successful`.
- code-design-and-refactoring: `Fix the proven lifecycle owner at the smallest shared boundary rather than changing unrelated producers`.
- reliability-and-operations: `Do not start a periodic refresh while the previous refresh is unfinished; rearm polling after completion`.

Each domain search failed shared-map validation (`RFC directive for PROCEDURE must
not have a label`, beginning with RFC6749-11.2.1). None found: no applicability rows
or codes available, no gets, no reformulated searches. Consultation is unavailable,
not evidence of an applicable directive. The map is outside this task's scope.

Agent decision (2026-10-26, yolo): pause PROGRAMS timer and ctrl-r triggers from reload start until fzf load, cancel an in-flight probe, and untrack before Escape abort. Why: the parent trace proves producer replacement and the sibling picker already uses this lifecycle. Alternatives: lengthen polling (rejected: slower work can still overlap); serialize every view producer with a new worker/cache (rejected: larger scope and unnecessary ownership machinery).

The fix will keep `probe` and its changed-only stamp semantics: unchanged ticks
emit nothing, while changes arriving during a pending producer remain different
from its admission stamp and are observed after polling resumes.

## Resolution and verification

`reloadAction` now pauses the three-second timer and ctrl-r and cancels an
already-running probe before starting rows. Both PROGRAMS views use the same
pause for initial/manual loads and rearm on fzf's `load` event, after the producer
finishes. Escape untracks before aborting so a pending tracked reload cannot
consume the first Escape. Fingerprinting, the three-second interval, row tracking,
and preview-scroll bindings remain intact.

The corrected delayed/manual cases pass for both views: each generation 1 and 2
completes with its original PID and appears in the terminal under continuing log
churn. Additional cases cover suppressed rows with an explicit missing-generation
trace, manual ctrl-r during a pending load, cancellation of an already-running
probe, Escape during both filtered and tracked loads, full terminal restoration,
and two unchanged ticks with no new producer. The manual-publication assertion
also rejects a timer fallback: no probe may intervene before the manual producer.

`node --test tests/ops-program-refresh.test.mjs` passed 14/14 (exit 0), meeting AC1 and AC2.
Affected watcher, tooling, backlog, documentation and safety tests passed: 247/247,
including all existing normal, slow-progress and stalled-preview scroll cases.
`zsh -n ops/agents.zsh` and `git diff --check` passed. Independent code review found
no blocking issues after strengthening the manual-refresh assertion.

Sibling search: `_wt_pick` (T-MVOC83S8KFZ0), TOKENS/LOAD (T-MVOB5NZW6RXH), and
MERGE QUEUE already gate their periodic producers until load. Other nearby reloads
are manual or read completed cache files. No new sibling task found; no scope
expansion or template edits. Lesson: none (the invariant is captured by tests).

AC3's local suite-green mark remains unset; closure is proposed conditional on the
final pull-request head's required ci-ok result. CI evidence belongs in the PR body.
