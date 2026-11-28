---
id: BF-MV5XYPV4LOSM
title: The worktree-owner guard locks a session continued in a new process out of its own worktree
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The cause stands on the controlled reproduction already recorded in this body (the 'Cause:' paragraph of 2026-10-16): a continued session is refused when its hook `session_id` differs from the lock's while the lock's process is alive (or its pid reused), or when a pid-less lock's id differs; the same id from a new process is admitted. The historical incident's own inputs are unavailable and are not required (operator decision, 2026-10-23). The named characterization tests in tests/worktree-owner.test.mjs and tests/worktree-claim.test.mjs stay and pass, and a new named test for the refused case fails on the parent commit and passes after AC3's claim path: a clean worktree locked `orbit:session=<other id>@<live pid>`, claimed through the operator-approved command, is `own` for the claiming session and re-locked to it, while the guard's refusal text for that case names the command instead of `git worktree unlock` by hand."
    check:
      command: node --test tests/worktree-owner.test.mjs tests/worktree-claim.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "The refused case is one no successor rule can prove (a changed session id with the old process alive), so an operator-approved claim exists instead of `git worktree unlock` by hand: `orbit wt claim <path>` (bin/orbit's `wt` entry, ops/agents.zsh, beside `wt clean` and `wt stranded`) takes the lock over for the operator's current session after refusing a worktree whose lock holder is a live process that is not the operator's own (it prints the holder and leaves the lock), and the guard's refusal (plugin/lib/rule-guard.mjs:155-159) names it. `standing()` is not loosened: the liveness clause stays. The yolo design note's 'Worktree ownership' section and docs/PROGRAM.md's successor sentence say which successors the lock has and how the operator claims it; docs/OPS-MENU.md's worktrees text names `orbit wt claim`."
    check:
      command: grep -q 'successor' docs/PROGRAM.md && grep -q 'wt claim' plugin/lib/rule-guard.mjs && grep -q 'wt claim' docs/OPS-MENU.md && grep -q 'claim' bin/orbit
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-ops-0-1, unit: 10, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 610, cycle_minutes: 23, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found in the adopting project's first large unattended program (71 units, 11 stages, run on 2026-10-12 and 13).
A session continued in a new process was refused every edit in its own worktree by the rule guard: "<path> is another session's worktree (locked:
orbit:session=<id>@<pid>): work in your own. If that session has ended, the operator can release it with `! git
worktree unlock <path>`". The operator had to `git worktree unlock` and relock by hand. The reported cause, that
the guard accepts a successor only inside the same process as the lock's pid, is not what the code says, so the
first criterion is the investigation.

The code as it is. The lock is git's own worktree lock reason, `orbit:session=<session id>@<pid>`
(plugin/lib/worktree-owner.mjs:1-4, written by `claim()` :109-117 through `lockTo()` :100-105; a Codex lock is
`orbit:session=codex:<ms>` and has no pid, :130). `owner()` (:75-89) reads `git worktree list --porcelain`, splits
the reason on its last `@` and keeps the pid only when it is a positive integer. `standing(tree, session, pid)`
(:93-98) returns `own` for a session lock when `o.id === session` (the same session id, any process) or when
`o.pid !== null && (o.pid === pidOf(pid) || !alive(o.pid))` (the same process, or any session once the lock's
process has ended; `alive()` :69-71 is `kill(pid, 0)` with EPERM counted alive); otherwise `other`. So a
successor in a new process is refused only when the old process is still alive (or its pid was reused), when the
lock has no pid, or when the continued session's id differs from the lock's. The session id reaches the hooks as
the stdin field `session_id` (plugin/hooks/worktree-claim.mjs:15-17, plugin/hooks/rule-bypass-guard.mjs:17,
plugin/hooks/worktree-isolation-guard.sh:20) and the pid as the hook's parent or grandparent (`claudePid()`
:62-66). The SessionStart claim (plugin/hooks/worktree-claim.mjs:42-43) re-locks only when standing is `own`;
the refusal is `place()` in plugin/lib/rule-guard.mjs:155-159, reached from :202, :206, :263 and :268. The yolo
design note (docs/superpowers/specs/2026-10-06-yolo-mode-design.md:123-129) and docs/PROGRAM.md:96-97 describe
the successor rule as "a new session id in the same Claude process, or any session once that process has ended".
tests/worktree-owner.test.mjs:80-99 cover same pid, dead pid, a live different process (`other`), no pid and
Codex; tests/worktree-claim.test.mjs:29 covers the SessionStart takeover. No test covers a resumed session whose
old process is still alive, nor a resume that changes the session id.

Expected: a successor that proves the same session id is admitted whatever its process, which the first clause
already promises, so the investigation establishes why it did not hold (a changed `session_id` on resume, a
lingering old process, or a pid-less lock); the fix makes that case pass, and where no rule can prove it, an
operator-approved claim command replaces the unlock-and-relock by hand.

Agent decision (2026-10-13, yolo): investigate before changing `standing()`, and prefer proving the session id over loosening the liveness test. Why: the liveness clause is what keeps a live session's worktree from being taken over, and the reported symptom contradicts the code as read. Alternatives: admit any successor whose session id shares the lock's prefix (rejected: nothing proves it is the same operator's continuation); drop the liveness clause for pid-bearing locks (rejected: a live session could then be edited under by another).


Root-cause hypothesis (2026-10-16): the refusal requires a changed hook `session_id`
while the lock's old process is still alive (including a reused pid), or a pid-less
lock whose id differs; an identical session id already bypasses process liveness.
A real-git fixture with a live old pid and a different hook id will confirm the
refusal, and repeating with the locked id will refute the reported same-process-only
rule. The local yolo logs contain no ownership refusal from the historical incident;
fixture evidence must be distinguished from unavailable historical inputs.


Cause: the historical incident's cause cannot be established from the available
inputs. No ownership refusal appears in this machine's local yolo event logs;
the reported lock reason, hook input and old pid were not retained in this task.
Controlled real-git reproduction confirms the changed-session-id / live-old-process
case: `git worktree list --porcelain` contains `locked orbit:session=original@1`,
the SessionStart hook receives `session_id: "changed"`, `source: "resume"`, and
pid 1 is still alive. The lock stays unchanged. Repeating with
`session_id: "original"` in a new process admits the session and re-locks it to
the hook's current Claude pid. This is fixture evidence, not historical evidence.
The owner fixture also uses a live test-runner pid in
`orbit:session=continued@<runner pid>` and a different caller pid: the matching
id is `own`, a changed id is `other`, and only the matching id can claim it.

The named tests `continued session in a new process: same id owns the lock while a
changed id cannot claim a live process` and `SessionStart resume in a new process
re-locks the same id while refusing a changed id with a live old pid` pass against
the unchanged parent implementation. They characterize the existing promise; they
are not a parent-failing regression or evidence that a successor bug was fixed.
An initial recovery-hint test failed on the parent's unlock-only refusal, but was
discarded: changing guidance alone would not meet AC1's admission requirement.

AC1 remains unmet: obtain the original lock reason, hook `session_id` and old
process pid/liveness, or have the operator explicitly revise the historical-evidence
and parent-failing admission requirement. Do not weaken `standing()` to infer a
continuation from a changed id while the old pid lives. AC3 also remains unmet:
existing `_wt_view_action` (ops/agents.zsh) accepts only worktrees with dirty or
unpushed work, and `_wt_stranded` needs a stranded task. Neither is a universal
claim path for a clean worktree blocked before its first edit. Its live-holder
checks should be retained in any operator claim implementation once scope is
resolved. The guard still names manual unlock; no recovery change is claimed here.

Agent decision (2026-10-16, yolo): preserve the investigation and characterization tests and leave the task open for incident evidence. Why: the named same-id promise already holds and the available evidence cannot meet AC1 honestly. Alternatives: loosen the live-pid ownership rule (rejected: permits another live session's worktree to be taken); change only the refusal hint and close the task (rejected: neither proves the historical cause nor recovers clean worktrees).


Operator decision (2026-10-23): every BF item goes into program 2026-10-23-1, and this task's exclusion cause (the route for the historical incident's inputs) is removed: "If BF is excluded, find out why. We will remove / unblock exclusion cause." The historical inputs are no longer required; the controlled reproduction above is the cause on record, and the deliverable is the claim path AC3 describes.

Agent decision (2026-10-23, yolo): AC1 is restated on the fixture evidence and AC3 becomes the fix, `orbit wt claim <path>` with a live-holder refusal; points 2 to 3 for the new command, its docs and the guard text. Why: the 2026-10-16 investigation established that the same-id promise already holds and that only a changed id with a live old process is refused, which no rule can prove, so the honest fix is the operator's claim, and the operator removed the evidence requirement that held the task. Alternatives: loosen `standing()` to admit a changed id when the old pid lives (rejected: a live session's worktree could be taken over); close the task on the characterization tests alone (rejected: the operator still unlocks and relocks by hand, the reported harm).

Verification of the investigation: the two focused files pass 19/19 against the
unchanged parent runtime; scan/review inventory passes 3/3 and backlog lint passes.
Full `env -u NO_COLOR npm test`: 2254 passed, 1 failed, no skips (603991 ms).
The only failure is existing T-MV9BHCOQA6VR, `program status change probe prints a
reload only when the program or a run log changed`: probe CLI 207.067583 ms minus
bare node 65.755875 ms exceeded 50 ms. Its unchanged isolated command
`env -u NO_COLOR node --test --test-name-pattern='program status change probe prints' tests/ops-program-watch.test.mjs`
passes 1/1 (2372 ms). This unit touches neither the probe nor its test. The run's
2026-10-16 boundary directive permits recording this recurrence and letting CI
decide; it is not represented as local suite-green evidence, and AC2 is unmarked.
AC3's existing check exits 1. AC1's executable check passes, but its historical-cause
and parent-failing-regression requirements do not; AC1 is unmarked. Independent
read-only review found no blocking issues in the investigative changes and routing.

Recovery implementation (2026-10-23): the originally reported same-session bug is
not reproduced; the same-id guarantee already holds. The cause on record remains
the controlled changed-id/live-old-process refusal above. The missing recovery
entry point is confirmed on parent 76a1ce8: the new named clean-worktree recovery
test reaches `orbit wt claim` and fails with usage exit 2 instead of success.
The delivered change is the operator recovery command and the guard's text, with
the existing `standing()` liveness clause unchanged. It recovers a clean worktree
locked to a different id in the operator's own live process, and refuses a
different live session/process, printing the lock holder without changing it.
The command also handles ended and pid-less session locks; an active launch,
foreign lock, main checkout or non-root path remains untouched on refusal.

Agent decision (2026-10-23, yolo): identify the claiming Claude session from the nearest Claude ancestor process's session record, and expose recovery only as the operator's `! orbit wt claim <path>`. Why: the current id and process can be proved without a new registry or a guessed continuation, including before a clean worktree's first edit. Alternatives: take the latest transcript's id (rejected: it may belong to another live session); accept an arbitrary session-id override or force a live takeover (rejected: neither proves the caller's identity or preserves the live-holder protection).

The existing same-id/new-process characterization tests remain. New real-git
command regressions cover recovery, live refusal, identity unavailable or
malformed, pid-less and ended holders, repeat claims, quoted paths and rejected
targets. Guard tests cover the recovery hint and refuse agent-invoked claims.
No local full suite runs in this unit; AC2 remains unset and final-head CI
evidence belongs in the pull request body.

Independent review caught stale records for non-Claude ancestor pids and direct
absolute-path operator-command calls from outside the repository. Both have
red-to-green regressions and are corrected: identity requires a recognized Claude
process (the existing Ops process-name contract), and the operator-only guard
checks the executable basename and adopted target as well as the caller's folder.
Review then found no further issues. Shared-helper lock concurrency and porcelain
parsing are unchanged; unknown legacy process names refuse rather than guessing.
