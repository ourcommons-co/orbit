---
id: T-MVZSK9Q8E0YG
title: "REFRESH fails with an empty reason, and its scan, apply and holds have four related defects: diagnose and fix them under one task"
status: DONE
owner: agent
stream: implement
kind: bugfix
tags: [concurrency]
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-03
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-03-refresh-failing-exit1.md", session: 4f738534-253a-4e0d-80a4-1fb52d5f6fdb }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Part A, the reported bug. On Orbit's built-in backlog, Ops → REFRESH no longer exits 1 with `refresh: live backlog scan failed: ` and an empty reason when the shared backlog observer is cold (not running when REFRESH starts), busy (its ping queued behind a running refresh), or holds a stale indexed worktree. Either the scan succeeds with holds still fail-closed, or REFRESH stops with a message that names backlog-state's own error and what to do next. tests/backlog-refresh-fresh-scan.test.mjs reproduces the cold-observer case and the busy-ping case with an index large enough to miss the 5 s `--fresh` deadline, or with an injected slow observer. It fails on 6247b21f and passes after the fix. The real stderr this captures is recorded in this task body as the confirmed or refuted cause."
    check:
      command: "node --test tests/backlog-refresh-fresh-scan.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "Part B. A worktree with a detached HEAD that holds a task, as when an agent is mid-rebase, binds that task's hold in REFRESH and BACKLOG exactly as a worktree on a branch does, with one id or several. tests/backlog-detached-holds.test.mjs feeds `_backlog_live_records` a detached worktree's associations row with an empty branch field and asserts the ids reach the WT record and the hold. It fails on 6247b21f, where zsh's tab `read` collapses the empty field into `$b`, and passes after the fix."
    check:
      command: "node --test tests/backlog-detached-holds.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    covers: regression-test
    text: "Part C. Every REFRESH failure names the step that failed and its cause. A backlog CLI or gh failure whose reason is only on stdout reports that stdout: `??` with an empty stderr no longer drops it. A thrown failure writes a non-empty Ops toast result through `result()`. `_agent_jobs` failures keep their stderr. A dropped row whose criterion check failed shows the check's output tail, not only `exited 1, expected 0`. tests/backlog-refresh-reasons.test.mjs covers the lint-on-stdout case, the empty-toast case and the check-output case. Each fails on 6247b21f and passes after the fix."
    check:
      command: "node --test tests/backlog-refresh-reasons.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: regression-test
    text: "Part D. A REFRESH that throws while applying row k does not leave rows 1..k-1 applied but uncommitted without saying so: it rolls the day's worktree back, or reports exactly what it left and where. A same-day rerun that reuses chore/refresh-<date> brings it to fresh origin/<base> first, or refuses the reuse with the reason. It never runs checks on, or claims origin/<base> for, a stale branch, and never reports half-applied rows as `no longer closable`. /unblock's same-day reuse is unchanged, and CHANGELOG.md gains a line under [Unreleased] describing REFRESH's new same-day behaviour. tests/backlog-refresh-apply-resume.test.mjs covers the mid-apply throw followed by a same-day rerun. It fails on 6247b21f and passes after the fix."
    check:
      command: "node --test tests/backlog-refresh-apply-resume.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    done: true
    text: "The existing REFRESH, backlog-state, BACKLOG and unblock suites still pass. They hold BF-MV8PX8D3PZ8W's fail-closed holds and the conventions REFRESH_RERUN_CHECKS_BEFORE_DONE, REVERIFY_PICKS_BEFORE_APPLYING, UNJUDGED_ROWS_REPORTED_NOT_ACTED, REFRESH_NOOP_WITHOUT_TERMINAL and REFRESH_SCOPE_EXCLUDES_OPERATOR_HOLDS, and /unblock's same-day reuse."
    check:
      command: "node --test tests/backlog-refresh.test.mjs tests/backlog-state.test.mjs tests/ops-backlog.test.mjs tests/unblock.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC6
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 30.807533, session: 9f3c4b0e-5dbe-4faf-9efa-46466b2aafc5, usage: { input: 290, cache_creation: 843857, cache_read: 14071620, output: 123696 }, context_pct: 8.7 }
---

# What happened

Ops → REFRESH on Orbit's own backlog failed on 2026-11-03 at 08:17:22. It exited 1 after 6 s, the toast result was
empty, and its only output was `refresh: live backlog scan failed: ` with nothing after the colon. The record is
`~/.cache/ops/activity.log`, action `ops-result.wmLOQe.1181` (lines 22499–22503 that day). The last good REFRESH on
orbit-dev was 2026-11-02 16:39:19, which ended 0 with "nothing changed (no terminal)".

The operator asked for this failure to be identified, diagnosed and fixed. They also asked for REFRESH as a whole to
be reviewed against the design map, with every other defect found folded into this one task. The implementing agent
runs each part through its own subagent, and each part below is written to be handed over as it stands.

Operator decision (2026-11-03): Investigate first. Reproduce and capture the real error before choosing the fix,
because the cold-observer cause is inferred from timing alone (the actual stderr was discarded). Considered:
surface plus fall back to the direct scan, surface only, surface plus a longer cold deadline, research only.

Operator decision (2026-11-03): Consult the design map on REFRESH in its entirety, to see whether other fixes are
needed or other bugs show up. The cold-observer `--fresh` failure is to be identified, diagnosed and fixed.

Operator decision (2026-11-03): Mint all four defect groups (A–D below) under one umbrella task, which the operator
dispatches; the implementing agent uses subagents to execute each covered bugfix.

Operator decision (2026-11-03): A same-day REFRESH rerun freshens or refuses, and this applies to REFRESH only, with /unblock unchanged. It fetches origin/<base>, refuses if the worktree is dirty, fast-forwards or resets when the branch has no unlanded commits, and refuses naming the commit when it has. Reuse of the branch name stays. This restores the "fresh origin" half of NF-MUW3YPSJPFTT AC2's contract and is recorded as an operator-approved contract change with a CHANGELOG line. Considered: refuse when stale with no automatic reset; rollback only, leaving reuse unchanged and the stale-reuse gotcha as found work.

Agent decision (2026-11-03, yolo): One dispatchable task with four parts, each with its own regression file and criterion, not an umbrella over child tasks. Why: the operator dispatches the umbrella itself, and the backlog's existing umbrella shape (EN-MVZ2GQPWX1P7) depends on its children, so it could not be dispatched until they were done. Alternatives: four child tasks plus a dependent umbrella (rejected: it blocks dispatch of the umbrella and invites separate dispatch of the children); child tasks with no dependency link (rejected: they would show as ready and could be dispatched twice).

Agent decision (2026-11-10, yolo): Part A's fix is messages only: every fresh-path failure names its cause and a true next step, a worktree whose folder is gone names `git worktree prune`, and nothing changes which worktrees hold. Why: the captures show the remaining defect is what the failure says, and A2 and A4's effect were already on `main`. Alternatives: answer `associations --fresh` from git alone (rejected: it changes what a fresh read verifies for REFRESH and the dispatch guard, which is the operator's call; minted as BF-MWAO0WEUXNE7); A6, drop prunable worktree records (rejected: it changes which worktrees hold); A3 and A5 (rejected: the captures do not implicate them).

Agent decision (2026-11-10, yolo): An indexed task file that no longer parses, and a base that is not fresh, are refused inside the verification with the source's own recorded error, and a live worktree whose task folder is gone names `orbit backlog-state rebuild`. Why: both were reported as "changed during fresh verification; run it again", a next step that never works. Alternatives: leave them with the generic message (rejected: AC1 asks for what to do next, and running it again does nothing); fix only the prunable case (rejected: the unparsable file takes the same code path and would keep a false message).

Agent decision (2026-11-10, yolo): The parts ran in parallel and were merged B, C, D, A, not B, A, C, D. Why: A's investigate-first gate made it the longest part, A edits only `scanLive` in the shared file, and every part's regression file was re-run after each merge either way. Alternatives: hold C and D until A merged (rejected: it adds hours and changes nothing in the result); run the parts one after another (rejected: they own separate functions, so nothing is gained by waiting).

Agent decision (2026-11-10, yolo): Part A's fix was built by a new subagent in a worktree of its own, which merged the reproduction's branch by name. Why: the rule-bypass guard refused the first subagent's `git merge` when it was resumed, because a finished subagent's worktree is one no session owns; nothing was retried there. Alternatives: retry in that worktree another way (rejected: a guard's refusal means stop); route the task to the operator (rejected: the task could be finished without that worktree, which is the guard's own test for routing).

Agent decision (2026-11-10, yolo): AC4's CHANGELOG line is the fragment changelog.d/t-mvzsk9q8e0yg.md. Why: AGENTS.md has CI refuse a direct edit to `[Unreleased]`, and `orbit changelog compile` folds the fragment in. Alternatives: edit CHANGELOG.md as AC4's text says (rejected: CI refuses it); no changelog entry (rejected: the same-day behaviour is an operator-approved contract change).

Agent decision (2026-11-10, yolo): A reused day worktree is refused when anything in it is changed, untracked files included, a branch counts as unlanded when its tip is not an ancestor of `origin/<base>`, and a clean one is brought forward with `merge --ff-only`. Why: each is the choice that cannot discard work: a refusal names what it found and leaves it alone. Alternatives: `reset --hard` to `origin/<base>` (rejected: it would discard a commit or file the checks above missed); look only under the backlog folder for changes (rejected: a criterion check's leftover elsewhere would ride into the run unseen); compare patches to detect a squash-merged commit (rejected: more machinery for a case the refusal already names with its discard command; noted in BF-MWAO0YZMH4MC).

Agent decision (2026-11-10, yolo): A dropped row's line in the commit and pull request body keeps only the first line of its reason, and a REFRESH answered "no" says a second run that day is refused. Why: a check's output can name other task ids, which `_wt_tasks` would read out of the unmerged commit as holds; and the refusal after "no" is new behaviour the operator would otherwise meet unannounced. Alternatives: keep the whole reason in the commit body (rejected: it can bind holds on unrelated tasks); let a second run reuse the unpushed commit after "no" (rejected: it contradicts the operator decision of 2026-11-03 that an unlanded commit is refused).

Agent decision (2026-11-10, yolo): The work found outside the four parts is eleven tasks, and the three questions that are the operator's (what a fresh read verifies, whether /unblock should bring its branch forward, REFRESH's foreground wait on CI) are written into those tasks, not decided. Why: each task can be dispatched alone, and none of the three questions blocks this fix. Alternatives: fix the siblings here (rejected: the task says a sibling off the REFRESH and BACKLOG hold path is found work); one umbrella task (rejected: an umbrella cannot be dispatched until its children are done).

# How to run this task (orchestrator plan)

1. **Read everything first.** Read this whole file, then `ops/backlog_refresh.mjs` (about 370 lines) and
   `ops/backlog.zsh:17-66`. Those two files are shared by every part.
2. **Give each part a fresh-context subagent and its own worktree,** cut from this task's branch. Hand each one its
   part's section below verbatim, plus the "Shared constraints" section. One subagent works on one part. A subagent
   that finds work outside its part reports it back to you; it does not fix it.
3. **Order and overlap:**
   - Run B first. It is the smallest, and it changes how `ops/backlog.zsh` parses the records A reads.
   - A, C and D all edit `ops/backlog_refresh.mjs`. A owns the `scanLive` and `backlog.zsh` changes. C owns the
     `cli`, `gh` and `git` helpers, `main().catch` and `failedCheck`. D owns `apply()` and `cutDayWorktree`.
   - If C lands a shared `reason(r)` helper (C, step 2), A and D use it rather than writing their own.
   - Integrate in the order B, A, C, D, and re-run every part's regression file after each merge into this branch.
4. **A gate on Part A.** A's subagent must report the captured stderr (A, step 2) before it chooses a fix. If the
   evidence refutes the hypothesis, A records the real cause here and re-plans. If the real cause needs a decision
   that changes holds semantics, it routes to the operator.
5. **One pull request** closes this task. Its body has:
   - a section per part with the confirmed cause, the fix and the regression file;
   - the `## Design map` section (see "Design map for the PR" below);
   - "Found work" for anything confirmed under "Out of scope";
   - the ci-ok run id, head SHA and result, as AGENTS.md requires.

# Shared constraints (every part)

- **Holds stay fail-closed** (BF-MV8PX8D3PZ8W). No change may let REFRESH close or unblock a task that a live agent,
  worktree or run holds, or let BACKLOG offer it. `_agent_holds` (`ops/agent_holds.mjs` collect) is the
  authoritative hold source. A hold binds to a task only through a WT record that lists the task
  (`ops/backlog_view.mjs:265`, where `wts.find(x => x.path === h.wt)` matches on worktrees whose tasks include the
  id). So any change to which WT records are emitted is a change to holds.
- **Keep REFRESH's conventions.** Each is a project-map entry, `entries/<domain>/<code>.md` under
  `~/orbit-project-map-live`:
  - PH0511E39733006AE446A8-S1-REFRESH_RERUN_CHECKS_BEFORE_DONE: re-run each closable row's checks on a fresh base cut
    and drop any row whose check fails.
  - PHE9CF2290FCE4051B31F1-S1-REVERIFY_PICKS_BEFORE_APPLYING: before applying, re-scan on fresh base, drop picks no
    longer in their pile, and re-run checks.
  - PH0511E39733006AE446A8-S1-UNJUDGED_ROWS_REPORTED_NOT_ACTED: rows REFRESH cannot judge are listed with reasons and
    left unchanged.
  - PH0511E39733006AE446A8-S1-REFRESH_NOOP_WITHOUT_TERMINAL: with no terminal attached, REFRESH changes nothing.
  - PHE9CF2290FCE4051B31F1-S1-REFRESH_SCOPE_EXCLUDES_OPERATOR_HOLDS: REFRESH acts only on rows plain rules can decide.
- **Tests:**
  - Use `tests/helpers/child-status.mjs` for child runners. No wall-clock coordination: R4, T-MVNF9LUWJEBU. Gate
    on observed events, not sleeps.
  - Kill a fixture's process group before removing its folder: project-map
    PH4E5C87E72DFF89E1B6B6-S1-FIXTURE_GROUP_KILL_TEARDOWN_ORDER.
  - Strip `CHAIN_*` and `ORBIT_*` from fixture environments, as `tests/backlog-refresh.test.mjs` already does.
  - Point the backlog-state directory at a temporary HOME so no test touches `~/.cache/orbit/backlog-state`.
- **Existing coverage**, corrected after Socrates:
  - `tests/backlog-refresh.test.mjs` mixes pure ledger tests (for example `:29`) with integration runs. The
    integration fixture's `bin/backlog` wraps `backlog_cli.mjs`, so those runs take the shared `--fresh` path on a
    tiny repo, which is why CI stayed green.
  - `:466` ("a failed live gather refuses refresh instead of treating every task as unheld") already proves that a
    failed gather, via an injected probe failure, refuses REFRESH without mutating anything. Keep it, and extend it
    so that it asserts the reason.
  - No test covers associations itself failing, the deadline, a busy observer, or the reason being kept.
- **Bugfix template** (`templates/kinds/bugfix.md`): reproduce on 6247b21f first, state one hypothesis, consult the
  design map, make the smallest fix, show the regression test failing before and passing after, then search for
  siblings.

# Part A: the `--fresh` scan fails, and its reason is thrown away (the reported bug)

## Diagnosis so far

Verified by reading the code at 6247b21f, and from that morning's files:

1. `scanLive` (`ops/backlog_refresh.mjs:138-142`) runs zsh `_backlog_live_records` and throws
   `live backlog scan failed: ${(r.error?.message || r.stderr || r.stdout).trim()}`. Empty output gives an empty
   reason.
2. `_backlog_live_records` (`ops/backlog.zsh:17-51`) runs
   `node "$OPS_DIR/backlog_state.mjs" associations --repo "$main" "${freshness[@]}" 2>/dev/null` (line 26).
   backlog-state's stderr is discarded. rc 0 uses the shared rows; rc 3 (not the built-in backlog) falls back to the
   direct `git worktree list` scan; any other rc is returned as it is (line 42). REFRESH calls it with no argument,
   so `freshness=(--fresh)`. BACKLOG passes `--observed`. This step came in with #1015 (commit 3c1d973a, merged
   2026-11-02 as 7ace5dae).
3. The backlog-state CLI (`ops/backlog_state.mjs:27`) prints `backlog-state: <message>` on stderr and exits 1 on
   any error, which is the message step 2 throws away.
4. `--fresh` has a 5 s deadline at both ends:
   - The client: `request(..., { timeout: fresh ? 5000 : 25000 })` (`lib/backlog-state.mjs:92`).
   - The observer: `refresh(entry, m.fresh ? 5000 : 25000)` (`ops/backlog_observer.mjs:232`), which reconciles with
     `verify: timeout === 5000` (`:166`) and then throws `fresh backlog state unavailable` if the state is not
     fresh (`:233`).
   - In the index, verification also throws `fresh verification deadline exceeded` (`lib/backlog-index.mjs:196`).
   - Because the client and the observer both use 5 s, the client usually gives up first with
     `backlog-state unavailable: request deadline exceeded`, and the observer's more specific reason never arrives.
5. When a fresh request reaches a new or stale entry, it forces a **full** reconcile (`:232`, `entry.full = true`).
   On a cold observer that means reading every task file in every worktree. On 2026-11-03 that was 22 worktrees ×
   about 740 task files, with a 238 MB `~/.cache/orbit/backlog-state/index.sqlite`, all inside the same 5 s.
6. The observer exits after 60 s with no subscribers and no requests (`ops/backlog_observer.mjs:246`). The next
   caller cold-starts it (`ensureObserver`, `lib/backlog-state.mjs:66-80`).
7. `ensureObserver` pings with a 1 s timeout and rethrows any error whose `code` is not ENOENT or ECONNREFUSED
   (`:68`). A ping timeout has no `code`, so it is rethrown as a failure. The observer answers ping inside its
   one-at-a-time `enqueue` (`ops/backlog_observer.mjs:198-200`), so a **warm but busy** observer, one in the middle
   of a full or watch-triggered refresh, fails REFRESH as well.
8. The observer is spawned with `detached: true, stdio: 'ignore'` (`lib/backlog-state.mjs:69`). Its own failures
   (`backlog observer: …`, `ops/backlog_observer.mjs:261`) reach nobody.
9. Timing on 2026-11-03: the REFRESH started at 08:17:15. `owner.json` shows observer pid 3354 starting at 08:17:17.
   The failure came at 08:17:22, which is 5 s after the observer started.

More triggers that end in `fresh backlog state unavailable`. These are read from the code, not reproduced:

- **A worktree deleted without `git worktree prune`.** `worktreeRecords` (`lib/backlog-index.mjs:31-35`) keeps
  worktrees that `git worktree list --porcelain` marks `prunable`. Reading a missing backlog directory that has
  prior rows then pushes an error (`:82-83`), and the index stays stale. The sources live in SQLite, so restarting
  the observer does not clear it.
- **A task file that does not parse,** in any worktree.
- **Any watch error.** `entry.watchErrors` is non-empty, so the state is `stale` (`ops/backlog_observer.mjs:169`).
- **`liveIndex.enabled:false` does not escape any of this.** It takes the in-process path
  (`lib/backlog-state.mjs:83-89`), which has the same 5 s limit and `verify`, and it never reaches the rc 3 direct
  scan.
- **Mid-apply re-scans.** `apply` calls `scan()` (`ops/backlog_refresh.mjs:263`) and then `scanLive` again after
  every row's checks (`:286`). A check longer than 60 s lets the observer idle out, so the next row starts it cold
  in the middle of apply. That interacts with Part D.

## Hypothesis to confirm or refute first

On a cold or busy observer, a `--fresh` associations request cannot finish within 5 s on a real-sized index. The
client gives up with "request deadline exceeded", or the observer with "fresh backlog state unavailable", and
`ops/backlog.zsh:26` throws the message away.

- **Confirming evidence:** the captured stderr names one of those messages in a reproduction where the observer is
  cold or busy.
- **Refuting evidence:** any other message. Then investigate again before fixing, and say so here.

## Design map consulted (2026-11-03)

Searched with `orbit design-map search --map all --hybrid --rerank`, session 40413dca…. Each entry below gives its
directive, then how it applies here.

- **AAEG-16-ACTIONABLE_FAILURE_MESSAGES** (design, reliability-and-operations).
  - Directive: on failure, state what was attempted, what went wrong (the upstream error), and what the user can do
    next.
  - Applies: today's message names the step but drops the cause and offers no next step.
- **CLAG-02-ERRORS_TO_STDERR_NONZERO_EXIT** (design, reliability-and-operations).
  - Directive: write errors to stderr and exit non-zero.
  - Applies: backlog-state complies; its caller must not discard that stderr.
- **PH3B7DA462140BDEC50FAC-S1-FIXED_DRY_RUN_TIMEOUT_BLOCKED_START** (project incident, reliability-and-operations).
  - Directive: do not hard-code the timeout. Derive it from the size of the work, keep a floor, let callers override
    it, and keep a size-scaling regression test.
  - Applies: the same pattern as a fixed 5 s against a 238 MB index that passes on the fixture's tiny repo.
- **PH0CA8F15C17CA1D1269C8-S1-DETACHED_WAITER_STDIO_IGNORED** (project gotcha, reliability-and-operations).
  - Directive: a detached child spawned with ignored stdio must record its failures somewhere persistent.
  - Applies: the observer is spawned exactly that way.
- **EAIS-07-HEALTH_CHECKS_PING_HEARTBEAT** (design, distributed-coordination).
  - Directive: detect unresponsive components with ping/echo or a heartbeat, and consider several missed replies
    before declaring failure.
  - Applies: a liveness ping queued behind real work conflates "busy" with "dead".
- **PHAA66FA2D6D93E2C210AE-S1-PID_ALIVE_FIX_OVER_WAIT_CHANGES** (project, reliability-and-operations).
  - Directive: when a liveness check misreports, repair the probe itself rather than lengthening waits.
  - Applies: fix the ping, rather than only raising its timeout.
- **ADP-12-LAYERED_FALLBACK_SEQUENCE** and **RI-S003-SHARED_NOTHING_AND_FALLBACKS** (design,
  architecture-and-boundaries).
  - Directive: a cheaper primary source can have an authoritative fallback.
  - Applies: only if the fallback is as strict on holds as the primary. Today's direct scan is not (see Part B).
- **JCAP-S007-PER_QUEUE_BREAKERS_FOR_PRIORITY** (design, reliability-and-operations).
  - Directive: give each priority class its own queue so stress on one does not block another.
  - Applies: ping and status are a different class from reconcile work.

## Proposed remediation

The fix shape is chosen after the step 2 evidence. These are the candidates, in recommended order:

- **A1, surface the reason (needed under any shape).**
  - `ops/backlog.zsh:26`: capture backlog-state's stderr to a temp file instead of `/dev/null`. On rc 0, ignore
    it. On rc 3, keep today's fallback. On any other rc, print it to stderr prefixed
    `shared backlog state: ` and return the rc.
  - `scanLive` then shows it. Add the next step to the message, for example "retry in a few seconds, or run
    `node ops/backlog_state.mjs status` for the observer's diagnostics".
- **A2, the client deadline outlasts the observer's.** Set the client's `--fresh` request timeout to the observer
  budget plus a margin, so the observer's specific reason ("fresh verification deadline exceeded", "task source
  changed", a watch error) arrives instead of a bare client timeout.
- **A3, split warm-up from freshness.**
  - When the entry has no snapshot (cold) or is due a full reconcile, run that reconcile under the normal 25 s budget
    first, then the 5 s fresh verification on top of it.
  - The 5 s then measures what it was meant to measure, verification of an indexed state, not building the index.
  - Alternative: scale the budget from the number of worktrees and task files, with a floor, as
    PH3B7DA462140BDEC50FAC did.
- **A4, a liveness ping outside the work queue.**
  - The observer answers `ping` straight from the socket handler, not through `enqueue`.
  - `ensureObserver` treats a ping timeout from a live owner (check `owner.json` pid and start) as "busy, wait",
    not as a failure and not as "start another".
- **A5, observer failures are persisted.** Spawn the observer with stderr appended to
  `<state dir>/observer.log`, size-capped. A1's message points there when the observer is unreachable.
- **A6, prunable worktrees.** `worktreeRecords` drops records marked `prunable`, or the index treats them as gone,
  so a deleted worktree cannot hold the index stale forever.
- **Rejected:** a blanket fallback to the direct `git worktree list` scan on any failure. That scan skips detached
  worktrees (`ops/backlog.zsh:45`) and silences `git log` failures (`ops/agents.zsh:900`), so it fails open. It
  would also bypass the "Git source changed during fresh verification" refusal
  (`lib/backlog-index.mjs:191`). A narrow fallback is acceptable only when the observer is provably unreachable,
  never on "stale", and only after Part B makes the direct path bind detached worktrees.

## Plan

1. **Reproduce at 6247b21f** in tests/backlog-refresh-fresh-scan.test.mjs, using the fixture pattern of
   `tests/backlog-refresh.test.mjs`. That fixture's `bin/backlog` wraps `backlog_cli.mjs`, so it already takes the
   shared path. Use a temporary state directory and these cases:
   - (a) **cold:** no observer running, and an index big enough to need more than 5 s. Grow the fixture with
     worktrees and task files, or inject a slow `reconcile` through an env hook the test owns.
   - (b) **busy:** start a long reconcile, then call `associations --fresh`, and assert the 1 s ping failure.
   - (c) **prunable:** a worktree indexed, then its folder deleted without prune.
   - Each case asserts today's failure: exit 1 and an empty reason after `live backlog scan failed:`.
2. **Capture the real stderr** in those reproductions by running `backlog_state.mjs associations --fresh`
   directly, without the zsh layer, and record it in this task body under "Part A: confirmed cause". This is the
   operator's investigate-first gate.
3. Consult the design map as the bugfix template says, using the entries above as a starting point.
4. Apply A1 and A2 whatever the evidence says. Then apply whichever of A3, A4, A5 and A6 the evidence implicates,
   the smallest set that turns cases (a), (b) and (c) into either success with holds still bound, or a failure
   that names its cause and a next step.
5. Re-run the file at 6247b21f, where it must fail, and on the fix, where it must pass. Then run AC5.
6. **Siblings:** grep for every other `backlog_state.mjs` or `backlog-state` caller, and every `2>/dev/null` on a
   consequential read in `ops/*.zsh`. List them as found work.

## Part A: confirmed cause (2026-11-10)

Captured by running `node ops/backlog_state.mjs associations --repo <main> --fresh` directly, and
`backlog_refresh.mjs --summary` beside it, in tests/backlog-refresh-fresh-scan.test.mjs: a temporary HOME, the
fixture's own observer, and a preload the fixture owns (tests/helpers/slow-backlog-observer.mjs) that slows or
gates the observer's task-folder listings. Two commits were captured: 6247b21f, and this branch's base e27d24ae,
because `main` moved in between (the client's fresh deadline is now 10 s and a busy ping is retried).

| Case | 6247b21f | e27d24ae (before this fix) |
|---|---|---|
| cold: no observer, a slow first read | `backlog-state: backlog-state unavailable: request deadline exceeded`, exit 1; REFRESH prints `refresh: live backlog scan failed: ` and nothing else | `backlog-state: index deadline exceeded`, exit 1; REFRESH relays it with no next step |
| busy: the ping queued behind a running read | the same `request deadline exceeded`, from the 1 s ping; REFRESH's reason is empty | answers, with the hold bound |
| outlasted: a read longer than the client waits | the same as busy: the 1 s ping fails first; REFRESH's reason is empty | `backlog-state: backlog-state unavailable: request deadline exceeded` after 10 s |
| prunable: a worktree's folder deleted with no `git worktree prune` | `backlog-state: ENOENT: no such file or directory, lstat '<fixture>/gone/backlog/t-closeme00001.md'`; REFRESH's reason is empty | the same ENOENT, relayed with no next step |

Verdict on the hypothesis:

- **Cold: confirmed** at 6247b21f. The client gives up with `request deadline exceeded` and ops/backlog.zsh threw
  the message away, which is the empty reason of 2026-11-03.
- **Busy: confirmed in effect, by the mechanism of diagnosis item 7.** The 1 s ping times out behind the running
  read. `main` had already fixed it by e27d24ae.
- **Prunable: refuted.** It is not a deadline. The fresh verification's `lstat` of an indexed task file in the
  missing folder throws a raw ENOENT, on every run, until someone runs `git worktree prune`. Restarting the
  observer does not clear it.
- By e27d24ae ops/backlog.zsh:26 no longer sent backlog-state's stderr to `/dev/null` (A1's first half), so the
  empty reason itself was gone except when the gather ends with no output at all. What remained: no message said what to do next, the prunable case showed a raw ENOENT, and
  an indexed task file made unparsable was reported as "changed during fresh verification".

The phase-1 test fails 8 of 13 at 6247b21f and 6 of 13 at e27d24ae. The final test fails 19 of 23 at
6247b21f and 16 of 23 on the tree before the fix, and passes 23 of 23 after it.

## Part A: fix

- Every fresh-path failure names its cause and a next step that is true for it (lib/backlog-index.mjs,
  lib/backlog-state.mjs, ops/backlog_observer.mjs). Each existing message keeps its text and gains the rest:
  - a deadline (`index deadline exceeded`, `fresh verification deadline exceeded`, `request deadline exceeded`) says
    what took too long and to run it again;
  - `fresh backlog state unavailable` names the sources that are not fresh with the errors they recorded, and the
    paths the observer cannot watch (`staleReason`), bounded to the first three;
  - a worktree whose folder is gone: ``worktree <path> is registered but its folder is gone: run `git worktree
    prune` in the main checkout``. The record stays and the request still fails, so no hold changes;
  - a live worktree whose task folder is gone names `orbit backlog-state rebuild`;
  - an indexed task file that no longer parses is refused with its parse error, not as a change during the read.
- `scanLive` takes its reason from Part C's `reason(r)`, so a gather that ends with no output says how it ended
  (`exited 7`, `exited SIGKILL`).
- Not done, and why: A2 was already on `main` (the client waits 10 s, the observer 5 s); A4's effect was already on
  `main` (the busy case answers); A3 and A5 are not implicated by the captures; A6 changes which worktrees hold, so
  it is the operator's call. The request still cannot finish in a repository with many more worktrees than this
  one: BF-MWAO0WEUXNE7.
- **Siblings, minted:** BF-MWAO0WEUXNE7 (the fresh request's deadline with many worktrees), BF-MWAO0VWN2PXJ (the
  observer's socket folder under /tmp is never removed) and BF-MWAO0WXAS31V (consequential reads in ops/agents.zsh
  that discard stderr).

# Part B: detached worktrees lose their task holds (fail-open)

## Diagnosis

Verified on 2026-11-03:

- For a detached HEAD, `worktreeRecords` sets `branch: ''` (`lib/backlog-index.mjs:34`), and `associations` prints
  it as an empty tab field: `WT\t<path>\t\t<ids>` (`ops/backlog_state.mjs:14`).
- `ops/backlog.zsh:30` reads it with `IFS=$'\t' read -r kind w b ids`. Tab is an IFS whitespace character, so zsh
  collapses the two tabs into one. Run on 2026-11-03, the line `WT\t/p\t\tT-1 T-2` reads as `b=[T-1 T-2] ids=[]`.
- Line 36 then prints `WT  <path>  T-1 T-2  <job ids>`. `parseLive` (`ops/backlog_view.mjs:225`) takes the ids as
  the branch name, and `tasks` holds only the Agent View job ids.
- So `inFlightTag` finds no WT record for those tasks. Both the `worktree` hold and any agent `HOLD` on that path
  fail to bind, because `ops/backlog_view.mjs:265` matches holds through worktrees whose tasks include the id.
- Effect: REFRESH can close or unblock a task an agent holds mid-rebase or mid-bisect, and BACKLOG can show it as
  ready. This is the BF-MV8PX8D3PZ8W class of failure.
- The pre-#1015 direct path has a sibling. Its awk (`ops/backlog.zsh:45`) emits only worktrees that have a
  `branch refs/heads/` line, so detached worktrees are skipped entirely there too.

## Design map consulted

- **HFDP-02-SUBJECT_OWNS_STATE_OBSERVERS_DEPEND** (design, architecture-and-boundaries).
  - Directive: the subject owns the shared state.
  - Applies: the record format belongs to `associations`, and its consumers must parse it losslessly.
- **PH0E72791650180839EFA4-S1-HOLD_EXPIRY_FAIL_CLOSED** (project, reliability-and-operations).
  - Directive: treat an unknown or unreadable hold as in force.
  - Applies: a malformed WT record must not silently drop holds.
- Search "zsh read IFS tab empty field": no entry fits.
  `PH3B08BE5F3FC81469970D-S1-AGE_HELPER_EMPTY_OPERAND` is a nearby zsh empty-operand gotcha, which shows the same
  family of mistake.

## Proposed remediation

- Parse each record losslessly: `local -a f; f=("${(@ps:\t:)line}")` keeps empty fields, then `kind=$f[1] w=$f[2]
  b=$f[3] ids=$f[4]`.
- Alternatively, have `associations` print a non-empty placeholder for a detached HEAD, for example `(detached)`.
  Then make sure every consumer, including `heldReason`'s `refreshBranch` comparison (`ops/backlog_refresh.mjs:57`),
  treats the placeholder as "no branch".
- Prefer the lossless parse: it also protects any future empty field.
- Make the direct path (`:45-47`) emit detached worktrees too, with an empty branch, so a future narrow fallback
  (Part A) is not fail-open.

## Plan

1. tests/backlog-detached-holds.test.mjs, case 1 (shared path): source `ops/backlog.zsh` in a fixture.
   - Stub `node … associations` to print a detached WT row with one id, and another with two ids.
   - Stub `_agent_jobs` and `_agent_holds`, with a HOLD on the detached path.
   - Assert the WT record's 4th field carries the ids, and `heldReason` returns `held by …` for each id.
2. Case 2 (direct path): a real detached worktree in a fixture repo with ORBIT_BACKLOG_BUILTIN=0. Assert it appears.
3. Run both at 6247b21f, where they must fail, then fix, then pass. Run AC5.
4. **Siblings:** grep `IFS=\$'\\t' read` across `ops/*.zsh`, `ops/*.sh` and `shell/`. Any loop that reads a record
   with a possibly empty middle field is a sibling: list it as found work, and fix it here only if it sits on the
   REFRESH or BACKLOG hold path.

## Part B: confirmed cause and fix (2026-11-10)

- **Cause, confirmed by running it.** `IFS=$'\t' read -r kind w b ids` folds the two tabs around a detached
  worktree's empty branch into one, so the ids land in `$b` and the WT record lists no task. The direct path's awk
  printed only worktrees with a `branch refs/heads/` line, so it skipped a detached one entirely.
  tests/backlog-detached-holds.test.mjs fails 3 of 3 at 6247b21f and at this branch's base (e27d24ae).
- **Fix.** `_backlog_live_records` (ops/backlog.zsh) splits each record on every tab with
  `f=("${(@ps:\t:)line}")` on both paths, and the direct path emits every worktree that has a checkout, with an
  empty branch when HEAD is detached. The test passes 3 of 3.
- **Siblings, minted:** BF-MWANZMAHN23H (the dispatch guard's reply and the other tab-separated reads lose an empty
  field the same way) and BF-MWAO0VMWZM6W (a worktree in the middle of a rebase).

# Part C: REFRESH failures name their cause

## Diagnosis

Verified by reading the code at 6247b21f unless marked otherwise:

- **`cli()` and `gh()` drop stdout** (`ops/backlog_refresh.mjs:130`, `:247`). Both build their reason from
  `(r.error?.message ?? r.stderr ?? r.stdout).trim()`. `??` only skips `null` or `undefined`, and an empty stderr
  is `''`, so stdout is never used.
  - Example: `backlog_cli lint` prints its errors on stdout and exits 1 (`ops/backlog_cli.mjs:1240`, from the
    review). REFRESH then reports `refresh: ops/backlog_cli.mjs lint: ` with nothing after it, after the rows are
    applied and before the commit (`:294`).
  - `gh pr checks --fail-fast` (`:314`) prints its table on stdout, so it probably fails the same way. Not checked.
  - `git()` (`:119`) uses `||`, which is right.
- **No toast result on a thrown failure.** `main().catch` (`:362-365`) writes stderr and exits 1 but never calls
  `result()`, so every thrown failure gives an empty FAILED toast, as on 2026-11-03.
  - The early-return paths all call `result()`.
  - Plausible, not checked: ctrl-c at the readline prompt may exit 0 with no result.
- **`_agent_jobs` hides python's stderr** (`ops/agents.zsh:331`, `2>/dev/null`). A missing or broken `python3`
  makes `_backlog_live_records` return at line 20 with no message.
- **Criterion-check output is discarded.** `failedCheck` (`:199-222`) captures it with `spawnSync` and never shows
  it, and `boundedCheck` (`:164`) spawns with `stdio: 'ignore'`. A dropped row says only `exited 1, expected 0`.

## Design map consulted

- AAEG-16-ACTIONABLE_FAILURE_MESSAGES and CLAG-02-ERRORS_TO_STDERR_NONZERO_EXIT, as in Part A.
- **PHFA36E153DAC94E5B89F6-S1-CODEX_ERRORED_SESSIONS_NO_STDERR** (project incident, reliability-and-operations).
  Two sessions exited 1 with no recorded cause. It is the same failure shape, and it is why the cause must be kept.
- **PH96B93C99FB39D39898D4-S1-PREVIEW_SCAN_STDERR_LEAK** (project, reliability-and-operations).
  - Directive: read-only previews silence git noise.
  - Applies as a boundary: silencing is right for previews, but not for consequential reads like REFRESH. Keep the
    two distinct.

## Proposed remediation

1. One helper `reason(r)` in `ops/backlog_refresh.mjs` returns the first non-empty of these:
   - `r.error?.message`
   - `r.stderr?.trim()`
   - `r.stdout?.trim()`, tail-limited to about 20 lines
   - `exited ${r.status ?? r.signal}`

   `cli`, `gh`, `git` and `scanLive` all use it.
2. `main().catch` calls `result(\`failed: ${firstLine(e.message)}\`)` before it exits, so the toast names the cause.
3. `_agent_jobs` sends stderr to a temp file and prints it only when python fails. Normal runs stay quiet in
   BACKLOG.
4. `failedCheck` and `boundedCheck`:
   - Pipe the output to a bounded tail buffer of about 4 KB, stdout and stderr together.
   - Add the last few lines to the dropped reason, or `say()` them under the row.

## Plan

1. tests/backlog-refresh-reasons.test.mjs, built on the `tests/backlog-refresh.test.mjs` fixture:
   - (a) A backlog CLI whose `lint` prints its reason on stdout and exits 1. Assert REFRESH's stderr contains that
     reason.
   - (b) Any thrown failure. Assert `OPS_RESULT_FILE` holds a non-empty `failed: …`.
   - (c) A criterion check that prints `boom-marker` and exits 1. Assert the dropped line contains `boom-marker`.
2. Run at 6247b21f, where it must fail, then fix, then pass. Run AC5.
3. **Siblings:** grep `?? r.stderr` and `?? .*stderr ?? .*stdout` across `ops/` and `lib/`. List the others as
   found work.

## Part C: confirmed cause and fix (2026-11-10)

- **Cause, confirmed by running it.** Each item in the diagnosis reproduces: a `lint` that prints on stdout gives
  `refresh: … lint: ` with nothing after it; a thrown failure leaves `OPS_RESULT_FILE` unwritten; a failed check
  shows only `exited 1, expected 0`; `_agent_jobs` returns non-zero in silence. `gh pr checks` printing its table on
  stdout fails the same way. tests/backlog-refresh-reasons.test.mjs fails 7 of 7 at 6247b21f and at e27d24ae.
- **Fix** (ops/backlog_refresh.mjs, ops/agents.zsh):
  - One exported `reason(r)`: the spawn error, else stderr, else the last 20 lines of stdout, else how the child
    ended. `git`, `cli`, `gh`, `changedUnder` and `scanLive` use it, and each message names the command it ran.
  - `main().catch` writes `failed: <first line>` through `result()`.
  - `boundedCheck` streams the check's output into a 4 KB tail, and `failedCheck` adds up to five lines of it to the
    dropped reason. The commit and pull request body keep only the reason's first line.
  - `_agent_jobs` holds python's stderr and prints `Agent View jobs: python3 exited <rc>: <reason>` on a failure;
    a clean run prints nothing extra.
  - The test passes 7 of 7.
- **Siblings, minted:** BF-MWAO0XYJKHB7 (the same stderr-only fallbacks in other modules), BF-MWAO0YH8QP8H (a check
  with no `timeout_s` that prints more than 1 MB ends in ENOBUFS: confirmed by running one) and BF-MWAO0WXAS31V
  (other consequential reads in ops/agents.zsh that discard stderr).

# Part D: a failure mid-apply, and the same-day rerun after it

## Diagnosis

Verified by reading the code at 6247b21f:

- `apply()` (`ops/backlog_refresh.mjs:259-310`) cuts or reuses `chore/refresh-<date>` through `cutDayWorktree`.
  For each pick it runs the checks, re-scans (`:286`), then applies the row with `cli done` or `cli status TODO`
  (`:288`).
- If any later step throws, rows 1..k-1 are left changed but uncommitted in the worktree, and nothing reports them:
  - a re-scan (Part A),
  - `cli` itself,
  - `lint` (`:294`),
  - the `underBacklog` guard (`:296`).
- The next REFRESH that day calls `cutDayWorktree`, which returns at once on `reuse-worktree` (`ops/unblock.mjs:62`)
  with no fetch, no reset and no cleanliness check. Then:
  - Rows half-applied by the earlier run now read "no longer closable on origin/<base>", which is untrue: they are
    already DONE in this worktree.
  - Checks run on a stale branch while the PR body claims origin/<base>.
  - If an earlier run committed but did not land, a later "yes" pushes that commit too, which this PR body does not
    describe (from the review).
- `heldReason` (`:52-59`) already exempts the day's refresh worktree from holding its own ids, so the reuse is
  designed for, but its freshness is not.
- `cutDayWorktree` is shared with /unblock's ctrl-u, which reuses the same-day branch on purpose
  (PH805BE61D7A42AE9C4324-S1-UNBLOCK_BRANCH_SAME_DAY_REUSE).

## Design map consulted

- **PH564677042B5392A45E80-S2-SAME_DAY_WORKTREE_REUSE_SKIPS_FETCH** (project gotcha, reliability-and-operations).
  - Directive: before applying changes in a reused same-day worktree, fetch and update the base or refuse the reuse,
    and test that reuse cannot bypass the fresh-origin guarantee.
  - Applies: this is exactly the defect, and it was recorded but never fixed. No open task covers it; a grep of
    backlog/ on 2026-11-03 found none.
- **PH805BE61D7A42AE9C4324-S1-UNBLOCK_BRANCH_SAME_DAY_REUSE** (project, process-and-delivery).
  - Directive: ctrl-u reuses the day's branch and worktree.
  - Applies: keep /unblock's accumulating reuse working. Out of the bugfix routed domains, so it is context only.
- **PH3F7C84936CC823838915-S1-REFUSED_DISPATCH_LEAVES_WORKTREE** (project, reliability-and-operations).
  - Directive: after a refusal, remove a worktree or branch only if this attempt created it untouched. Never remove
    one with commits, changes or a prior existence.
  - Applies: this is the rule for any rollback here.
- **RFC5789-2-PATCH_NO_PARTIAL_ON_FAILURE** and **DDIA-12B-EXACTLY_ONCE_ATOMIC_COMMIT** (design).
  - Directive: if the whole change cannot be applied, apply none of it. Otherwise make retries idempotent.
- **MSEC-S002-STRUCTURED_FAILURE_RECOVERY** (design, reliability-and-operations).
  - Directive: roll back to a stable state when needed.

## Proposed remediation

1. **Make apply all-or-nothing for this run's files, up to the commit.**
   - At the start of apply, record `git status --porcelain -- <backlog.dir>` in the day's worktree. It must be
     clean; see step 2.
   - On a throw **before** the commit (`ops/backlog_refresh.mjs:306`), restore every path under backlog.dir that
     changed since that record: `git restore --source=HEAD --staged --worktree`, plus removal of files this run
     created.
   - Compute the changed paths from git, not from `applied[]`. `applied[]` is appended only after a mutation
     returns, so it misses a `cli done` that wrote a file and then failed (Socrates).
   - Then rethrow, naming the rows rolled back and the step that failed.
   - **After the commit, there is no rollback.** A failure in push, PR creation, checks or merge leaves the commit
     on the branch. The message names the branch, the commit, the PR if one exists, and what is left for the
     operator to do.
   - Never touch files this run did not write (PH3F7C84936CC823838915).
2. **Freshen a REFRESH reuse,** per the operator decision above, through an option on `cutDayWorktree` (for example
   `{ freshen: true }`) that REFRESH passes and /unblock does not. /unblock's own stale reuse stays found work under
   PH564677042B5392A45E80.
   - On `reuse-worktree` or `reuse-branch`, `git fetch origin <base>`.
   - Refuse with a reason naming the files if the worktree is dirty.
   - If the branch has no commits beyond origin/<base>, fast-forward or reset it to origin/<base>.
   - If it has unlanded commits from an earlier run, refuse and tell the operator to land or discard that commit.
     Never fold it into a new PR silently.
3. **Record the contract change.** This changes NF-MUW3YPSJPFTT AC2 ("reusing that day's branch and worktree"), so
   add a CHANGELOG.md line under [Unreleased]: what the next `orbit update` changes for a same-day REFRESH rerun,
   and that a dirty or unlanded day branch is now refused. Update REFRESH's help text (`ops/ops_menu.zsh:210-220`)
   if it describes reuse.
4. If row k's re-scan fails because of Part A, the run stops with A's reason, and step 1 rolls back rows 1..k-1.

## Plan

1. tests/backlog-refresh-apply-resume.test.mjs, built on the `tests/backlog-refresh.test.mjs` fixture:
   - (a) Pick two closable rows. Make the second row's `cli done` (or the post-check re-scan) throw. Assert the
     first row's file is restored, the message names both rows and the step, and `git status` in the day's worktree
     is clean.
   - (b) After (a), with origin/<base> advanced by one commit, run REFRESH again the same day. Assert it fetched,
     the worktree head equals the new origin/<base>, and no row reads "no longer closable" because of leftovers.
   - (c) The day's branch carries an unlanded commit. Assert the reuse is refused with that reason.
2. Run at 6247b21f, where it must fail, then fix, then pass. Run AC5, which includes `tests/unblock.test.mjs` for
   /unblock's reuse.
3. **Siblings:** other callers of `cutDayWorktree` or `planDayWorktree`. List them as found work.

## Part D: confirmed cause and fix (2026-11-10)

- **Cause, confirmed by running it.** A throw at row 2 leaves row 1's file changed and uncommitted with no word of
  it, and the next run that day reuses the worktree as it is: no fetch, the leftovers read as `no longer closable`,
  and an earlier unlanded commit rides into the next pull request. tests/backlog-refresh-apply-resume.test.mjs fails
  15 of 15 (5 tests with their subtests) at 6247b21f and at e27d24ae.
- **Fix** (ops/backlog_refresh.mjs `apply`, `changedUnder`, `rollBack`; ops/unblock.mjs `freshenDayWorktree`):
  - `apply` refuses to start on a day worktree with changes. A throw before the commit restores every path under
    the backlog folder that git reports changed and removes the files the run created, then stops with
    `stopped at <step>; rolled back <ids> in <worktree> …: <cause>`. A throw after the commit rolls nothing back and
    names the commit, the branch, the pull request if there is one, and what is left to do.
  - `cutDayWorktree({ freshen: true })`, which only REFRESH passes, fetches `origin/<base>` on a reuse, refuses a
    worktree with changes (naming the files) or a branch with a commit that is not on `origin/<base>` (naming the
    commit and how to discard it), and otherwise fast-forwards. /unblock's reuse is unchanged.
  - A REFRESH answered "no" says that a second REFRESH that day is refused until its commit lands or is discarded.
  - changelog.d/t-mvzsk9q8e0yg.md, docs/OPS-MENU.md and the Ops help text describe the new same-day behaviour.
  - The test passes 15 of 15.
- **Siblings, minted:** BF-MWAO0XFUSLCP (/unblock's reuse still does not fetch) and BF-MWAO0YZMH4MC (an interrupted
  apply, stale dependencies in a reused worktree, a day worktree deleted by hand, fzf's exit status, the
  after-landing hint where the lander lands, and the Phase 4 foreground wait recorded as the operator's question).

# Design map for the PR

Bugfix routing (`lib/design-map-routing.mjs:5`) requires testing-and-verification, code-design-and-refactoring and
reliability-and-operations, and this task's `concurrency` tag adds concurrency.

- Codes in those domains (the reliability-and-operations entries above) can be recorded as `applied` at the file
  and line where the fix honours them.
- Codes outside them must be recorded as `not applicable` with the reason "outside the routed domains; used as
  context only", because `orbit design-map check-pr` refuses applied codes outside the routed domains. Those are:
  - architecture-and-boundaries: ADP-12, RI-S003, HFDP-02;
  - process-and-delivery: PH805BE61D7A42AE9C4324, and the REFRESH conventions PHE9CF2290FCE4051B31F1-S1-*;
  - distributed-coordination: EAIS-07;
  - data-and-storage: RFC5789-2, DDIA-12B.
- Run one expected-directive query per routed domain for this task, as the bugfix template says, and add anything
  that fits.

# Out of scope (record as found work if confirmed)

- Phase 4 waits in the foreground on `gh pr checks --watch` and then `gh pr merge` (`ops/backlog_refresh.mjs:314-315`).
  This ties up the Ops pane for a whole CI run. It is a design choice to revisit, not a defect here.
- /unblock's own same-day reuse without a fetch (PH564677042B5392A45E80), if Part D leaves /unblock unchanged.
- From the review, not checked:
  - `spawnSync`'s default 1 MB `maxBuffer` could end a verbose `npm test` criterion check with ENOBUFS, and the row
    would be dropped as "failed". Prove it with a check that prints more than 1 MB before minting.
  - An fzf crash at the pick (`ops/backlog_refresh.mjs:236`) reads as "nothing picked", because `fzfPick` never
    checks fzf's exit status.
- Any sibling found by the searches in parts A–D.
