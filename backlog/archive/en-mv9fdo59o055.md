---
id: EN-MV9FDO59O055
title: "One full test suite at a time per machine: orbit load run holds the heavy slot with program units first, the briefs run the suite through it, and load check warns when git maintenance is left on"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-15-modernised-validation-architecture.md", session: "e9be1203-9873-4b26-9484-dd461a2365ed" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit load run [--priority program|side] [--wait <minutes>] -- <command>` (ops/load.mjs, a new mode beside check, forecast and salvage) runs the command only while holding the machine's one heavy slot, a lock under the user's Orbit state folder (never inside a repository), and exits with the command's exit code. A second caller waits, printing once a minute who holds the slot and for how long, until the slot frees or `--wait` (default 30 minutes) passes, when it exits 3 without running. A `program` caller (the default when `CHAIN_RUN_ID` is set) is served before every waiting `side` caller; a `side` caller runs its command at reduced scheduling priority (`nice`). A lock whose holder process is gone is reclaimed, never waited on. tests/ops-load.test.mjs proves each rule with concurrent child processes over stub commands in a temporary HOME: serialisation, program-before-side order, exit-code passthrough, the wait bound, and reclaim of a dead holder's lock."
    check:
      command: node --test tests/ops-load.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Every brief Orbit writes that tells an agent to run the project's full test command runs it through the slot: chain/briefs/AGENT.md section 3 step 1 and chain/briefs/BACKLOG-UNIT.md step 5 say `orbit load run --priority program -- <test command>` for the one full-suite run of a unit, and ops/task_brief.mjs (the standalone dispatch brief) says `orbit load run --priority side -- <test command>`; the targeted test files an agent runs while working stay outside the slot. tests/batch-briefs.test.mjs and tests/ops-tooling.test.mjs (the file that covers ops/task_brief.mjs in tests/fixtures/review-coverage.json) pin the phrases (presence-only: the behaviour is proved by AC1)."
    check:
      command: node --test tests/batch-briefs.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`orbit load check` adds a `warn` with code `git-maintenance` when the project's main checkout has `maintenance.auto` unset or true, or `gc.auto` unset or non-zero, with the two `git config` commands that turn them off in its detail; the verdict level stays `warn`, never `critical`, and a checkout with both off produces no such warning. tests/ops-load.test.mjs covers both over a scratch repository."
    check:
      command: node --test tests/ops-load.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's 'Long commands' guidance (section 4, the unit loop) and lib/operator-help.mjs's `load` entry describe `load run`, its priorities, the wait bound and the exit codes, and say why: every agent's full suite is 12 to 15 minutes of all cores, the machine fits one at a time with headroom, and on 2026-10-15 two side sessions' suites beside a program unit's pushed the load to 35 on 8 cores and the unit's pull request 30 minutes late. docs/BATCH.md also says why git maintenance is turned off on the main checkout (detached `git maintenance` children were still writing when a fixture or worktree folder was removed, BF-MUZGHYVXR4BB). tests/operator-help.test.mjs still passes."
    check:
      command: grep -q 'load run' docs/BATCH.md && grep -q 'load run' lib/operator-help.mjs && grep -q 'git-maintenance' docs/BATCH.md
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

**Prime directive: increase the speed at which changes merge, without defects, into the codebase.** In Orbit a
unit's one full `npm test` is its suite-green evidence (chain/briefs/AGENT.md section 3 step 1), run on the
operator's Mac, where every other session can run the same 12 to 15 minutes of all cores at the same time. Two
suites at once are slower than two in a row, and the loaded box is where timing fixtures flake, so contention
turns into fix rounds, CI attempts and late pull requests. The three CI tasks from the same brainstorm change
none of this; this task is the only protection for the live program until the suite leaves the Mac.

## Why

On 2026-10-15 three standalone Ops tasks were dispatched beside unit 4 of program 2026-10-15-1: load 35 on 8
cores, two UI sessions running `npm test` beside the unit's suite, the unit's own `orbit load check` refusing
parallel work, its final suite killed and restarted twice, a serial fallback, and PR #360 about 30 minutes late
(memory: no-side-dispatch-during-program). `load check` advises; it holds nothing, so two sessions that each saw
a quiet machine start together. The git half: fixture repositories already set `maintenance.auto false` and
`gc.auto 0` (tests/helpers/project.mjs) after detached `git maintenance` children kept writing while a folder was
removed (BF-MUZGHYVXR4BB); the real checkout, whose object store every unit worktree shares, has no such setting
and nothing checks it.

## End state

- One full suite runs at a time on a machine. A program unit's suite starts ahead of any waiting side session's;
  a side session's suite runs at low scheduling priority when its turn comes.
- A waiting caller is told who holds the slot and gives up at a bound; a dead holder's lock is reclaimed.
- The briefs route the one full-suite run through the slot; the targeted tests of the inner loop stay fast and
  unserialised.
- `load check` tells the operator when git maintenance is still on in the main checkout.

## Architecture map

```
orbit load run --priority program|side [--wait 30] -- <command>
   acquire the slot: one lock under the user's Orbit state folder {holder pid, started, priority, command}
     held by a live pid → wait (print holder once a minute); program callers ahead of side callers; --wait bound → exit 3
     held by a dead pid → reclaim
   run <command> (side: under nice); exit with its code; release on every path

briefs:  AGENT.md 3.1, BACKLOG-UNIT.md 5 → `orbit load run --priority program -- npm test` (once per unit, at the end)
         ops/task_brief.mjs (standalone dispatch)  → `orbit load run --priority side -- npm test`
         targeted test files while working → outside the slot

orbit load check → + warn git-maintenance (maintenance.auto / gc.auto on the main checkout)
```

The slot is a bulkhead with one compartment for the heavy work and the critical path first
(JCAP-S006-BULKHEAD_ISOLATE_RESOURCES); acquisition is a semaphore taken before execution and released on every
path (JCIP-07-SEMAPHORE_BOUNDED_SUBMISSION); the lock is reclaimable when its holder dies
(PODS-26-LEASE_TIME_BOUND_ACCESS); the wait is bounded (JCAP-S005-REENTRANTLOCK_TIMEOUT_FOR_SHARED_RESOURC).

## Plan

1. **The slot in ops/load.mjs.** Lock file, holder record, priority order, bounded wait, dead-holder reclaim,
   exit-code passthrough. Prime directive: the program's suite, the one a merge is waiting on, never shares the
   cores; side work still runs, later and nicer, instead of being forbidden.
2. **Briefs.** The one full-suite run goes through the slot; targeted tests do not. Prime directive: the inner
   loop (edit, run the touched test files) stays as fast as today; only the 12-minute run is serialised.
3. **`load check` warns on git maintenance.** Prime directive: without defects. A detached maintenance child
   writing into a shared object store while a worktree is removed is a flake class that cost fix rounds before.
4. **Tests.** Concurrent child processes over stub commands in a temporary HOME; intervals that must not overlap;
   the order; the bound; the dead holder; the warning over a scratch repository. Prime directive: a slot that
   double-grants reintroduces the contention silently, so the proof is intervals that never overlap, not a pin
   on the brief text.
5. **Docs and help.** docs/BATCH.md 'Long commands' and `orbit load` help say what the slot is and why.
   Prime directive: an interactive session, the operator or a dispatched task, learns the rule from `orbit load` help
   before it starts a suite, not from a program incident afterwards.
6. **First implementation in the revised sequence**, one pull request after the current program completes or an operator-coordinated boundary. It has no prerequisite on the CI tasks. Its protection reaches installed sessions only at an authorised update point; do not change a live program or run orbit update as part of this task. When EN-MV9GSKJYWB8L lands (the unit briefs stop running
   the full suite locally), the `--priority program` line leaves the unit briefs and the slot serves side and
   operator runs; the module and its tests stay as they are.

## Mistakes to avoid

- A lock inside a repository or worktree: worktrees are removed by cleanup and shared across sessions; the lock
  lives under the user's Orbit state folder.
- A lock with no reclaim or no bound: a killed session would hold the slot forever and every later suite would
  hang (RI-S001-SLOW_FAILURE_WORSE_THAN_FAST: a hang is worse than a refusal; exit 3 and say who holds it).
- Serialising the targeted tests too: that slows the inner loop the directive depends on.
- Pre-empting a running holder: a program caller goes to the front of the queue; it never kills the suite that
  holds the slot (its result is evidence someone is waiting on).
- Trusting `load check` alone: it advises; the slot holds.

## How success is measured

- **Stability:** zero overlapping full-suite runs on the machine (the lock's holder log); `test-failure` stops
  whose failing tests are load-sensitive fixtures fall to zero over the program's remaining stages (program run
  logs; RS-MV6CIQ15LUIL names the class); CI attempts per pull request hold or fall.
- **Throughput:** a unit's local suite wall clock returns from 12 to 15 minutes loaded to the 8.5 minutes the
  speed design measured unloaded; unit-start-to-PR (22 minutes at the median) shrinks by the difference.
- **Lead time:** accepted units per elapsed hour (docs/research/delivery-baseline.md) does not drop when side
  work is dispatched during a program; that is the behaviour the no-side-dispatch rule was protecting by hand.
  Throughput and stability halves per ESF-14-CD_INDICATOR_STRUCTURE.

## Decisions

- Agent decision (2026-10-16, yolo): Use the per-user load cache, crash-safe bakery arbitration and a supervised process group with PID start identity. Why: a dead launcher must not leave an unrecorded suite, and concurrent reclaimers must not double-grant; the Socrates refinement and dispositions are in docs/plans/validation-delivery/local-slot/EVIDENCE.md. Alternatives: reuse the non-reclaiming state lock (rejected: a dead writer blocks all later callers); rename then verify a stale shared lock (rejected: it exposes a live replacement lock before verification).

- Agent decision (2026-10-16): Apply the operator's five-step sequence: local full-suite coordination first, redundant CI work second, measurement third, additional remote capacity only if needed, then affected tests locally after the remote gate is proven. This task is step 1; load check alone and the current program's one-lane limit do not enforce a machine-wide full-suite lock. Alternatives: rely only on load check (rejected: it advises without holding a slot); change the running program in place (rejected: its active plan and installed runtime must remain stable).

- Operator decision (2026-10-15): the local contention rung is minted after all, as a fourth, independent task. Why: the three CI tasks leave the Mac's load untouched (the briefs still run the full suite locally once per unit, and side sessions can too), so it is the only protection for the live program until the suite leaves the Mac, and nothing in it is wasted afterwards.
- Agent decision (2026-10-15, yolo): the slot is a held lock with a priority order and a wait bound inside `orbit load`, not a bare `flock` in the briefs. Why: the briefs run on Codex and Claude on macOS and Linux, `flock` is not on macOS, and a bare lock cannot put a program unit ahead of side work or reclaim a dead holder. Alternatives: `flock` in the brief text (rejected: absent on macOS and no priority); a CPU cap per session through a container (rejected: the resource-limits research shows Seatbelt caps nothing and a VM per session is the larger change the brainstorm deferred).

## Corpus entries relied on

- JCAP-S006-BULKHEAD_ISOLATE_RESOURCES: one bounded compartment so overload in one workload cannot starve the critical path.
- JCIP-07-SEMAPHORE_BOUNDED_SUBMISSION: acquire before execute, release on every path.
- PODS-26-LEASE_TIME_BOUND_ACCESS: exclusive access that releases itself when the holder dies.
- JCAP-S005-REENTRANTLOCK_TIMEOUT_FOR_SHARED_RESOURC and RI-S001-SLOW_FAILURE_WORSE_THAN_FAST: bounded waits, refuse rather than hang.
- RI-S005-GOVERNOR_PATTERN: automation slowed in the unsafe direction (side work yields to the program).
- ESF-14-CD_INDICATOR_STRUCTURE: the measures above.
