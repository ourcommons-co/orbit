---
id: BF-MVULJC6PXPT1
title: Bound foreground wt-clean publication when the trash claim lock stalls
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on:
  - BF-MWAO0VMWZM6W
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The case 'foreground trash publication stalled lock: wt clean refuses within its bound' in tests/ops-worktrees.test.mjs stops (SIGSTOP) a real zsh process that holds ~/.cache/wt-trash/.sweep.lock under a scratch HOME, waits for its barrier file, and runs `orbit wt clean` over a landed worktree: it exits 75 within ten seconds with `cleanup refused:` naming ~/.cache/wt-trash/.sweep.lock and how to retry, the worktree, its registration and its branch are untouched, no run folder is left in ~/.cache/wt-trash, and a second `wt clean` is not told another clean-up is running. After SIGCONT lets the owner release the lock, `orbit wt clean` removes the worktree as before. Every fixture process is ended and waited for. It fails on the parent commit, where the first run does not return."
    check:
      command: "grep -q 'foreground trash publication stalled lock: wt clean refuses within its bound' tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    covers: suite-green
    text: The final PR head has passing required ci-ok, recorded with run ID and head SHA in the PR body.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "changelog.d/bf-mvuljc6pxpt1.md has one bullet: after the next `orbit update`, `orbit wt clean` refuses after two seconds, removing nothing, when another process holds the trash lock, where it waited for ever; there is nothing to opt out of."
    check:
      command: test -f changelog.d/bf-mvuljc6pxpt1.md
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: tests/ops-worktrees.test.mjs }
  outputs:
    - { kind: interface, ref: "_wt_clean: the wait for the trash lock before publishing its run is bounded, and a refusal removes nothing", ac: [AC1] }
    - { kind: doc, ref: changelog.d/bf-mvuljc6pxpt1.md, ac: [AC3] }
  effects:
    writes: ["ops/agents.zsh", "tests/ops-worktrees.test.mjs", "docs/PROVIDERS.md", "changelog.d/bf-mvuljc6pxpt1.md", "backlog/bf-mvuljc6pxpt1.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a208e5-0db3-7322-93c3-6c8fa3bb0b7d, usage: { input: 76366, cache_read: 2688000, output: 10645 }, context_pct: 19.1 }
---

Found while localising T-MVUHPQZ8PYFB. `_wt_clean` in ops/agents.zsh takes the same
`.sweep.lock` with an unbounded `zsystem flock` before publishing its new run. The assigned
unit bounds the recovery consumer, `_wt_sweep_trash`; foreground publication is a distinct caller.
This sibling is from source inspection, not an observed CI failure. No CI run is claimed.

Hypothesis to reproduce first: a stopped owner inside atomic owner-record publication leaves
foreground clean waiting indefinitely before any worktree movement. Use an observed STOP/CONT
barrier, capture shell status and owner state, and distinguish lock wait from output-pipe retention.
Consult the routed design map after reproduction/hypothesis and before fixing. Keep the existing
ownership rules and background deletion priority; do not delete real worktrees or redesign cleanup.

Tests that prove it: the named minimal failing input; a missing/released lock success control;
a stalled-lock refusal that preserves all worktrees and reaps fixture processes. Run focused and
affected checks; suite evidence comes from CI. Search nearby callers for siblings without expanding scope.

The fix: take the lock with the bound `_wt_sweep_trash` uses (`zsystem flock -t 2 -i 0.05`). A timeout (status 2)
prints `cleanup refused: ~/.cache/wt-trash/.sweep.lock is still held after 2s; a previous clean-up's background delete
may be stopped; try again when it finishes` on stderr and returns 75, the status `_wt_clean_alone` uses for a busy
clean-up; any other flock failure refuses with status 1, naming the lock. It returns before the run folder is made and
before any worktree is judged, and the whole-run lock goes with `_wt_clean_alone`'s `always` block.
The processes and barrier files of the 'post-claim trash recovery refusal' case in tests/ops-worktrees.test.mjs are the
model; the owner in this case takes the lock, writes the barrier, then stops itself.

Agent decision (2026-11-23, yolo): two seconds and status 75. Why: the same lock's other taker uses that bound, and 75 already means a clean-up that can be retried. Alternatives: ORBIT_CLEAN_WAIT's 30 seconds (rejected: that waits on another whole clean-up, while this lock is held for milliseconds); status 1 (rejected: reads as a broken clean-up).

Agent decision (2026-10-30, yolo): return this cutoff-deferred row to TODO for the overnight lanes. Why: the main Codex queue is empty and the operator asked to clear as much backlog as possible overnight; the cutoff existed to keep siblings from crowding out priority work, which is now done. Alternatives: leave it DEFERRED (rejected: lanes would idle overnight); un-defer every DEFERRED row including CH-MV9F0FMXJBYP (rejected: that row was deferred on 2026-10-15 for its own reason, not the cutoff).

## Reproduction and root-cause hypothesis

On parent 52e587b4, before changing runtime code:
`node --test --test-name-pattern='foreground trash publication stalled lock' tests/ops-worktrees.test.mjs`
failed after its nine-second deadline. Evidence: `exited:false`, `closed:false`,
`status:null`, stopped owner state `Ts`, empty stdout/stderr. All worktree and branch
preservation assertions passed. The real zsh owner acquired the lock, published its
barrier and stopped itself; teardown killed and reaped the owned process groups.
This is a live shell waiting, rather than output pipes retained after shell exit.

Hypothesis: the unbounded flock at ops/agents.zsh:1297 blocks publication while a
stopped owner holds the trash claim lock. A bounded acquisition returning 75 before
mktemp, and successful cleanup after SIGCONT releases the owner, will confirm it;
a shell that already exited or continued waiting after lock release would refute it.

## Resolution

The focused regression confirms the hypothesis: both stopped-lock attempts return
75 within the bound, preserve the worktree, registration and branch, publish no run,
and release the whole-run lock. SIGCONT lets the owner release the trash lock and
exit; the following real CLI cleanup removes the landed fixture worktree. Missing
lock success and injected non-timeout flock failure are covered separately.
`_wt_clean` now matches `_wt_sweep_trash`'s `-t 2 -i 0.05` acquisition and refuses
before mktemp or any worktree judgement. The existing outer `always` releases the
whole-run lock; ownership publication and background priority are unchanged.

Design-map consultation followed reproduction and the hypothesis, before the fix.
Project query: "what broke when wt clean trash publication ownership locks changed".
Domain queries: "Prefer real stopped lock holders and observed barriers over sleeps
when testing bounded cleanup waits" (testing-and-verification); "Prefer matching
the existing lock timeout over redesigning ownership when bounding another caller"
(code-design-and-refactoring); "Prefer bounded lock acquisition and retryable refusal
before destructive work when a lock owner may be stopped" (reliability-and-operations).
Applied PH7D158585DA3BC5D88CF5-S1-WT_CLEAN_PROTECTED_WORKTREES to preservation,
SEAG-14-SPEED_UP_LARGE_TESTS to barrier/event waits (retaining the real production
bound), and SDAE-22-SPECIFY_RETRY_RULES to timeout/refusal/retry guidance.
SEAG-15-PREFER_INCREMENTAL_IN_PLACE is not applicable: no system replacement is
being considered. Four entries read in all; the PR records the consultation.

Sibling search: the only other trash claim-lock taker is `_wt_sweep_trash`, already
bounded; `_wt_clean_alone` also bounds its distinct repository lock. Unbounded Ops
menu `.menu.lock` calls are outside this cleanup task and initiative; no failure is
asserted and no unrelated task was minted. Lesson: none; the invariant has a test.

Closure is proposed conditional on final-head ci-ok; suite-green remains locally
unset and CI evidence belongs in the PR body, without an evidence-only commit.

Affected checks first found the explicit real-time regression missing its clock-allow
explanations, and provider launch citations shifted by five runtime lines. Added
the narrowly documented real-time exceptions required to test AC1 and refreshed
the three citations in docs/PROVIDERS.md; no launch behavior changed.

The completed initial affected run also caught the raw owner-state ps call. It now
uses the shared readPs helper and asserts an alive reading before checking state;
unknown process readings fail explicitly. This is a test-only repair.
