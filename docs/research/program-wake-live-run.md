# Operator wake while a member run is live

Research for RS-MV5XYQXD91FS, rechecked on 2026-10-30 at base `be9ddb56`.
**Incomplete: the four supplied files contain Renovate logs, not the required Orbit incident records.**
The recommendation remains provisional; AC1 is unmet and the task stays open for matching evidence.

## Question

Should an operator's `orbit chain program wake <program>` restore a dead waiter without launching a boundary
session while a member run is live? The incident report says wake launched a session before the run ended.
It does not identify the wake time, lease, session cost or review outcome. A run being live does not by itself
establish that its outstanding review can wait until `run-ended`.

## Code as it is

These references describe the inspected base, rather than the older line numbers in the task.

| Part | Current behavior and source |
|---|---|
| Operator entry | `wakeProgram` skips the waiter's sleep without `--fire`, checks terminal state under the lock, optionally records `released`, clears the bounded worktree wait and failed-wake backoff, cancels the waiter by clearing its registration and advancing its generation, then calls `boundaryProgram` with `recheck: false`. It does not check whether the old waiter is alive: `chain/program-runtime.mjs:582-605`. |
| Waiter entry | `--fire` checks the saved generation before sleeping and again under the lock; a stale generation returns `stale`. It reaches the same boundary path, with `recheck: true`: `chain/program-runtime.mjs:582-605`. |
| Reconciliation | A live supervisor without `supervisor-stop` is left alone. A surviving worker also prevents publication of `run-ended`: `chain/program-runtime.mjs:82-123`. |
| Session decision | `needsSession` first excludes terminal, stopping, end, HOLD and missing-authorisation cases. Otherwise pending integration, unconsidered non-deferred `boundary-pending`, non-deferred found/routed/minted unit work, or unreviewed run surfaces requires a session, even on `wait`: `chain/program-runtime.mjs:286-296`. |
| Existing deferral | Found-only discoveries are recorded as `discovery-deferred` for stage-end review; the session predicate and successor gate honor that deferral: `chain/program-runtime.mjs:152-161`, `chain/program-runtime.mjs:289-292`, `chain/run.mjs:698-702`. This exception already ships and is narrower than deferring every review on a live run. |
| Boundary entry | `boundaryProgram` reconciles, computes the decision and respects an unsettled live lease. An ordinary wait repairs/installs the waiter from `next_wake`; a decision needing a session proceeds through the budget and workspace gates: `chain/program-runtime.mjs:450-494`. |
| Launch and allowance | The incremental allowance is the lesser of `limits.boundary_usd` and remaining budget. A resumed transcript's baseline is added to the CLI cap, while `boundary-launched.budget_usd` records only the allowance: `chain/program-runtime.mjs:471-472`, `chain/program-runtime.mjs:499-523`. This is a reservation, not evidence of actual spend. |
| Actual settlement | `settleProgram` records the observed transcript cost minus its baseline, or null when unavailable, on `boundary-ended`, then clears the lease and installs the waiter: `chain/program-runtime.mjs:547-576`. |
| Pending units | `laneState` treats a unit-end as accepted when it has a truthy `merge_sha` or a matching `unit-accepted`. Only an executed unit without acceptance becomes pending: `chain/program-model.mjs:162-173`. Thus a routine merged unit is not pending merely because the run remains live. |
| Decision row 9 | `wait {pending}` precedes the later live-run `wait {runs, check_at}`: `chain/program-model.mjs:472-496`. The earlier row does not mean liveness was misread. |
| Successor gate | An unconsidered, non-deferred previous-unit `boundary-pending` makes the next unit wait for up to fifteen minutes: `chain/run.mjs:698-702`. Delaying every such review until the run ends would delay that gate or let its window expire without consideration. |

This matches the stated intent in `docs/PROGRAM.md:322-330`: pending integration and unit reviews need a session
even when the action is `wait`. The operator recovery guidance and command row promise re-entry, rather than a
waiter-only repair: `docs/PROGRAM.md:1536-1540`, `docs/PROGRAM.md:2087`.

The existing “launches review even during wait” cases now live in `tests/program-boundary.test.mjs:786-812`.
They cover routed, minted, sibling-minted and mixed found work on a merged unit with a live supervisor.
Found-only deferral has its own case at `tests/program-boundary.test.mjs:817-843`. Both are kept unchanged;
the session-decision case at `tests/program-boundary.test.mjs:413-423` also preserves reviews requiring judgment.

## Evidence

The task reports the symptom during a 71-unit, 11-stage program on 2026-10-12 and 13. The earlier investigation
on 2026-10-15 did not find matching program records. On 2026-10-29 the operator supplied four external paths,
described as **the adopting project's 2026-10-12 program session logs, held by the operator**, with start-time
labels **05:17, 06:28, 08:19 and 09:33 UTC**. All four were read in full, read-only, on 2026-10-30.

The files exist, but their contents do not match that description. Every nonempty line parses as a JSON
record with `name: renovate`; each file begins with `msg: Renovate started`. The supplied labels are retained
below for identification, not treated as verified Orbit session start times.

| Supplied label (UTC) | JSON records | First record time (UTC, 2026-10-12) | Last record time (UTC, 2026-10-12) | Last message |
|---|---:|---|---|---|
| 05:17 | 1,740 | 05:09:14.874 | 05:17:20.661 | Repository finished |
| 06:28 | 508 | 05:58:47.354 | 06:01:20.821 | Executing command |
| 08:19 | 1,796 | 08:10:55.374 | 08:19:10.574 | Repository finished |
| 09:33 | 1,300 | 09:27:26.718 | 09:31:23.907 | Executing command |

There are **5,344 JSON records and no non-JSON lines**. Each file lacks a trailing newline, so a newline-only
count is one lower per file. Case-insensitive searches across the complete file contents found zero occurrences
of each of `program wake`, `boundary-launched`, `boundary-ended`, `run-ended`, `boundary_usd`, `waiter` and
`supervisor-start`. The separately supplied duplicate of the first file is byte-for-byte identical. No raw logs,
project or person identifiers, or private paths are copied into Orbit.

| Required incident fact | What the supplied records establish |
|---|---|
| Operator wake and dead waiter | Neither the wake command nor a waiter registration/liveness observation is present. The symptom remains the task's report. |
| Following `boundary-launched` | No matching event, lease, allowance or resume baseline is present. |
| Boundary dollars actually spent | Unknown, not zero. No matching settlement or boundary transcript is present. A configured cap or launch reservation cannot substitute for observed cost (`chain/program-runtime.mjs:471`, `chain/program-runtime.mjs:519`, `chain/program-runtime.mjs:567-570`). |
| Work before the member run ended | Unknown. No boundary output or member-run ending is present, so a before/after timeline cannot be reconstructed. |
| Whether the pending review could wait | Unresolved without the review trigger, outcome and successor-gate timing. |

This is an evidence-source mismatch, not a filesystem-access failure. It neither disproves the reported incident
nor shows that its review was wasteful or useful. The operator's instruction to close AC1 on these files cannot
be fulfilled from their actual contents; the heading check alone does not prove that criterion.

## Options

All changes in this table are **proposed**, not shipped interfaces.

| Option | Benefit | Cost and condition |
|---|---|---|
| Reinstall the waiter on a live run when its pending review can wait for `run-ended` | Makes recovery cheap when it is only a lost timer. | Requires a precise “can wait” classification, an outstanding deadline and tests separating routine PR waiting from discovery, routing, surface and fault review. Liveness alone supplies none of those guarantees. |
| Keep mid-run review, as the current specification intends | Preserves one review policy for operator and timed entry, including work the successor gate is waiting on. | An operator repairing a lost waiter can trigger a paid review. Incident data must show whether that review did useful work and at what cost. |
| Restore the waiter by default, with a proposed `--now` flag to request review | Gives the operator explicit control over the immediate model spend. | Adds another policy and interface; must define interaction with `--release`, `--fire`, outstanding reviews and deadlines. A flag on operator entry alone would not prevent the restored waiter from launching the same review at its next deadline. |

The last point follows from the shared call to `boundaryProgram` in `chain/program-runtime.mjs:605` and its
review/session branch at `chain/program-runtime.mjs:466-472`. It is a design constraint, not a measured saving.

## Recommendation

**Provisionally retain the current wake behavior; do not add a liveness-only bypass or `--now` in this update.**
The inspected code already repairs an ordinary wait without a session (`chain/program-runtime.mjs:467-469`).
Found-only review already has a shared deferral policy (`chain/program-runtime.mjs:152-161`,
`chain/program-runtime.mjs:289-292`). Other review covers more than routine unmerged PRs
(`chain/program-runtime.mjs:286-296`), and some reviews affect the successor gate (`chain/run.mjs:698-702`).
The supplied Renovate records provide no basis to change that policy or to declare the reported budget surprise
resolved. Preserve the existing review tests cited above.

This is not a completed negative finding. AC1's incident analysis is still unmet, and RS-MV5XYQXD91FS must stay
open. Route it as an ops evidence-access dependency, rather than deciding that an absent log proves no change
is needed. No runtime or operator-command contract changes accompany this note.

Distinguish routine PR waiting from review requiring judgment. A truthy `merge_sha` already makes a unit
accepted (`chain/program-model.mjs:170-172`); queued units must not be assumed accepted merely to suppress
session launches. Evaluate the review predicate for both operator and timed entry, rather than hiding a pending
review behind operator-only wake behavior.

## Follow-up

The operator needs to identify the matching Orbit program `log.jsonl`, member-run log and boundary output
for the reported wake, rather than the supplied dependency-update logs. Include the operator wake command/time
or its containing shell/session record: the current wake path has no dedicated operator-wake event
(`chain/program-runtime.mjs:591-605`), and a
`boundary-launched` without `run_id` alone cannot distinguish an operator wake from a timed wake
(`chain/program-runtime.mjs:519`). Provide the matching `boundary-ended` cost and resume baseline, or retain
unknown cost if the session never settled; inspect its work and any cost observations **before** the member run
ended. A later session total alone cannot establish the dollars spent before that cutoff. Keep raw
project-specific logs outside Orbit; publish only an anonymised timeline and necessary measurements here.

That evidence would change the answer if it shows the session merely polled an unmerged PR, produced no timely
review outcome, and could have waited without delaying or bypassing a successor review or another outstanding
deadline. If it instead resolved discoveries, routing or integration before a blocked successor proceeded,
retain immediate review and document the observed benefit and cost. Compare both entry paths with the same
review predicate and account for the already shipped found-only deferral (`chain/program-runtime.mjs:286-296`).

If a change is justified, implement it in this task as its existing AC3 requires, add the named test
“operator wake on a live run with a dead waiter reinstalls the waiter”, preserve or explicitly justify revising
the current review cases, and update the `wake` command row in docs/PROGRAM.md. Cover live and dead waiters,
`--fire` generations, releases, active leases, stopping, and the earliest outstanding deadline. A proposed
`--now` flag remains unimplemented until that decision. Complete the incident analysis before closing the task,
and use the final PR head's required CI run for suite-green evidence; headings alone do not discharge the missing
incident analysis.
