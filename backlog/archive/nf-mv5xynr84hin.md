---
id: NF-MV5XYNR84HIN
title: "Chain programs durably: start the next program when this one ends, under the same grant and caps"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Non-STOP endings start the successor. `orbit chain program chain <program file>` queues a program file in the programs dir (`queue.json`, one entry per file, deduplicated), refusing a file that fails `program check`. When the active program becomes terminal with reason `program-complete`, `budget` or `wall-clock` (`stopIfDrained` in chain/program-runtime.mjs), the head of the queue is initialised through the same path as `program init` (`prepareProgramInit`, the dry run, `initProgram` with `checkProgramFile` and `resolveProgramGrant`, the one-active-program rule, `program-init` logged, a fresh `created_at` so budget and wall clock start afresh) and a waiter is installed so its first boundary runs without a session. Dependency gating stays mechanical: a head whose tasks depend on unfinished work, or that fails its grant or dry run, is refused exactly as `program ready` and `program check` refuse it today, stays queued, and the error is printed and logged. `program chain --tick` is idempotent for a launchd or cron ticker: with no active program, a non-empty queue and no suspension (AC2) it initialises the head; with an active program, an empty queue or a suspended queue it exits 0 and starts nothing. `program status --json` lists the queue. Named tests 'program chain: queues, then inits the next program when this one ends' (over `program-complete`, `budget` and `wall-clock`) and 'program chain --tick is idempotent' in tests/program.test.mjs over the dry fixture, with a stub waiter."
    check:
      command: "grep -q 'program chain: queues, then inits the next program when this one ends' tests/program.test.mjs && grep -q 'program chain --tick is idempotent' tests/program.test.mjs && node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "STOP suspends the queue by default, on terminal and on tick. When the program ends with reason `operator` (`stopProgram` in chain/program.mjs, which writes `operator` into STOP) or `stop-file` with a STOP file that is empty or holds anything other than the word `program`, no successor starts: the terminal path writes `suspended` into `queue.json` (the stopped program, its reason, `scope: total`, the time) and logs it, and every later `program chain --tick` exits 0 and initialises nothing while the suspension stands, even with no active program. A later ending of a hand-started program, of any reason, does not lift it. A STOP written after a program is already terminal for another reason (the dry driver's `dry driver finished`) does not suspend the queue. Named test 'program chain: STOP suspends the queue on terminal and on tick' in tests/program.test.mjs covers `program stop`, an empty raw STOP and a raw STOP with other content, each followed by a tick."
    check:
      command: "grep -q 'program chain: STOP suspends the queue on terminal and on tick' tests/program.test.mjs && node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The operator's `program` scope lets the queue continue. A STOP file whose content, trimmed of whitespace, is exactly `program` stops only this program: it drains and ends with reason `stop-file` as today, the queue is not suspended, the logged stop records `scope: program`, and the head is initialised on terminal (or by the next tick) under the same grant and caps as AC1. Content such as `Program`, `programme` or `program now` is total. Named test 'program chain: a STOP scoped to program lets the queue continue' in tests/program.test.mjs."
    check:
      command: "grep -q 'program chain: a STOP scoped to program lets the queue continue' tests/program.test.mjs && node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "A suspended queue carries a recommendation, and no agent resumes it. When the terminal path suspends the queue, code compares the stopped program's failures (units not accepted, routed tasks, `health` events) and touched surfaces (its lanes' surfaces and the files of its merged pull requests) with the queued head's tasks, their `depends_on` and its lane surfaces, and writes `suspended.recommendation` into `queue.json`: `verdict: independent` with the text 'looks independent, safe to resume', or `verdict: dependent` with 'depends on <X>, keep suspended' naming each overlap. `program status --json` shows it in `queue`, and `statusDetail` in ops/program_watch.mjs (Ops PROGRAMS, Program status) prints a queue-suspended line with the recommendation and the resume command of AC5. No code path but AC5 clears the suspension: `boundary`, `settle`, `wake`, `init` and `chain --tick` leave it set even when the verdict is `independent`, and the briefs in chain/briefs/ never tell a session to resume (a session that sees a suspended queue reports it). Named tests 'program chain: a suspended queue carries a recommendation and only the operator resumes it' in tests/program.test.mjs and 'program watch: a suspended queue shows its recommendation and the resume command' in tests/ops-program-watch.test.mjs."
    check:
      command: "grep -q 'program chain: a suspended queue carries a recommendation and only the operator resumes it' tests/program.test.mjs && grep -q 'program watch: a suspended queue shows its recommendation and the resume command' tests/ops-program-watch.test.mjs && ! grep -rq 'queue resume' chain/briefs/ && node --test tests/program.test.mjs tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "Resuming is one explicit operator command, `orbit chain program queue resume`. It clears `suspended` in `queue.json`, logs the resumption with the recommendation it replaced, and then runs the same idempotent step as `--tick`, so with no active program the head is initialised under AC1's checks. With no suspension it says so, exits 0 and changes nothing; a malformed call exits 2 with usage. Named test 'program queue resume clears a STOP suspension and starts the head' in tests/program.test.mjs."
    check:
      command: "grep -q 'program queue resume clears a STOP suspension and starts the head' tests/program.test.mjs && node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md's command table (section 13) has rows for `program chain` (with `--tick`) and `program queue resume`; section 4's STOP row and section 8.2 say what runs when a program becomes terminal, that a ticker may drive `--tick`, that STOP suspends the queue by default and a STOP holding `program` stops only the program, that the suspension carries a recommendation, and that only the operator resumes; section 9 says a queued program is checked against the program grant at its own init exactly as a hand-started one and that the STOP suspension keeps the grant's kill switch; the Decisions table records this as the answer to 'a program is bounded and terminal'. docs/OPS-MENU.md's PROGRAMS view mentions the queue, its suspension, the recommendation and `orbit chain program queue resume`. The usage string in chain/program.mjs names `chain` and `queue` with the other subcommands it omits today (`boundary`, `settle`, `wake`, `mint-slot`, `verify-intake`, `ask`). batches/PROGRAM-GRANT.md is unchanged: STOP stays the per-project kill switch, binding under every grant."
    check:
      command: "grep -q 'program chain' docs/PROGRAM.md && grep -q 'queue resume' docs/PROGRAM.md && grep -q 'queue resume' docs/OPS-MENU.md && grep -q 'per-project kill switch: no new work starts' batches/PROGRAM-GRANT.md && grep -q 'STOP and these caps remain binding under every grant' batches/PROGRAM-GRANT.md && node --test tests/program-spec.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: The whole suite passes, tests/program-spec.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 12.660443, session: 4206aaea-b308-4d29-b008-ba4f4fd15165, usage: { input: 1574, cache_creation: 284584, cache_read: 11323890, output: 82441 } }
---

Found in the adopting project's first large unattended program (71 units, 11 stages, run on 2026-10-12 and 13).
A program is bounded and terminal by design: its budget and wall clock are measured from its own `created_at`
(chain/program-model.mjs:344-346, row 3), it ends in `program-complete`, `stop-file`, `budget`, `wall-clock` or
`operator` (chain/program-events.mjs:34), and nothing runs after `terminal` is set. The operator wanted "start
the next program when this one ends, with fresh budgets and wall clock" and had to build a session-only
scheduler outside Orbit that died with the session.

The code as it is. `terminal` is set in four places: `stopIfDrained` (chain/program-runtime.mjs:156-164, used by
`boundary` and `settle`), `stopProgram` (chain/program.mjs:205-208), the dry driver (:509-510) and
`freezeProgramIntake` (:99-102, whose comment already says "later mints belong to the next program"). There is
no "next program" mechanism: a grep for it finds only prose (docs/PROGRAM.md:7, docs/research/program-intake-policy.md:26
"waits for the next program, which the operator starts"). Starting a program is `program init`
(chain/program.mjs:140-166): the CLI runs the dry run first (:610-613), `initProgram` runs `checkProgramFile`,
then `resolveProgramGrant` (:109-139), which applies `programGrantProblems` (chain/program-check.mjs:29-44) and
the standing grant to every lane plan, holds the project lock and refuses while any other program directory is
non-terminal (:148-154), writes `authorisation.md` and `program.json` with `grant_sha256`, `grant_source`,
`grant_config` and `grant_limits` (:158), and logs `program-init` (:162). The waiter is a detached `node
chain/program.mjs wake <id> --fire <generation>` (`spawnWaiter` :166-172, `installWaiter` :174-187) that calls
`boundaryProgram` when it fires (`wakeProgram` :370-389); it survives the session but not a reboot
(docs/PROGRAM.md:1244-1245). Orbit has no scheduler of its own; NF-MV3GJ06DWUC9 proposes a launchd or cron
ticker for Einstein and notes "the program waiter re-arms only inside an active program". The dispatcher
(chain/program.mjs:571-623) lists the subcommands; its usage string (:598) omits six of them.

Expected: durable chaining inside Orbit. A program-level queue the operator fills with `orbit chain program
chain <program file>`, consumed at the moment a program becomes terminal (the next program is initialised with
fresh budgets and clock, under the same grant and cap checks as `init`, and its waiter installed), plus an
idempotent `--tick` entry a launchd or cron ticker can drive to cover a waiter lost to a reboot. The ticker
itself belongs to NF-MV3GJ06DWUC9; this task provides the command it calls. The program grant
(batches/PROGRAM-GRANT.md) governs each queued program at its own init exactly as it governs a hand-started
one, so chaining widens no grant.

Agent decision (2026-10-13, yolo): a queue file plus `program chain` and `--tick`, consumed at terminal, rather than a `next:` key in the program file. Why: the program file's key set is strict and snapshotted at init, a queue lets the operator chain a program that is still being planned, and the terminal hook and the tick share one idempotent function. Alternatives: a `next:` key in the program file (rejected: it couples two files and needs a rebase to change); have the boundary session init the next program from its brief (rejected: a session spends `boundary_usd` for a mechanical step, and a program that ends in `stopProgram` has no session).

## Product route: STOP and queued successors (2026-10-25)

Run `2026-10-23-1-project-map-2-0-1`, unit 1, investigated the task on base `308a1da`.
The blocker is the meaning of STOP, not the already-authorised fresh budgets for queued programs:

- AC1 explicitly includes `stopProgram` among the terminal transitions that consume the queue. It also
  requires `program chain --tick` to initialise the head whenever no program is active.
- `batches/PROGRAM-GRANT.md:50-51` calls the program's STOP file the **per-project kill switch** and says
  **no new work starts**. Line 89 keeps STOP binding under every grant.
- `chain/program.mjs:222-243` writes STOP and marks an idle program terminal with reason `operator`;
  `chain/program-runtime.mjs:283-291` also makes a drained STOP terminal. `initProgram`
  (`chain/program.mjs:170-193`) excludes non-terminal programs but does not carry a predecessor's STOP
  into the successor. `resolveProgramGrant` validates authority, not queue suspension.
- The operator-filled queue and AC1's express `stopProgram` reference are evidence that succession after
  STOP may have been intended; neither reconciles that behavior with the project-wide kill-switch promise.
  `batches/p12-project-map-2/PLAN.md:43` explicitly requires a product route when a needed grant term is absent.

Ruling needed: does operator STOP (including a raw STOP file) suspend queued successors until explicit
operator resumption, or does queue enrollment authorise starting the next program despite STOP? Recommend
suspension. That ruling must cover both terminal hooks and `--tick`; changing only the hook lets the next
ticker invocation restart work. The alternative requires an explicit change to STOP's scope and a way to
stop the whole queue. Normal completion, budget exhaustion and wall-clock expiry retain the task's already
authorised fresh per-program budgets; they are not reasons for this route.

No runtime or grant change was made. `node chain/program.mjs chain --tick` exits 2 with the current usage;
the AC2 grep command exits 1. Existing regression tests can validate the unchanged baseline but cannot prove
this absent feature. AC1, AC2 and AC3 remain unmarked, and the task remains open. A fresh independent review
confirmed the narrow conflict and the plan's routed disposition.

## Operator decision: STOP and the queue (2026-10-25)

Operator decision (2026-10-25): STOP keeps its meaning as the grant's per-project kill switch, and the queue follows it. (1) Default: STOP ends the program and also suspends the queue; no successor starts, on terminal or on `--tick`, until the operator explicitly resumes the queue. (2) Optional operator scope: if the STOP file's content is the word `program`, only this program stops and the queue continues; an empty STOP file, or any other content, means total, and total is the safe default. (3) The agent recommends, never resumes: when STOP suspends the queue, the code path that sees the suspension compares the stopped program's failures and touched surfaces with the next queued program's tasks and dependencies and writes a recommendation where `program status` and Ops PROGRAMS show it ("looks independent, safe to resume", or "depends on <X>, keep suspended"); resuming is one explicit operator command, `orbit chain program queue resume`, and no agent resumes a STOP-suspended queue. (4) Non-STOP endings (`program-complete`, `budget`, `wall-clock`) start the successor automatically, under the same grant and caps, with fresh per-program budgets (already authorised); dependency gating stays mechanical, so a queued program whose tasks depend on unfinished work is refused by `program ready` and `program check`, as today. The operator approved this design ("Yep sounds good") after asking whether an agent should decide by context whether STOP applies.

Agent decision (2026-10-25, yolo): restate the criteria to the operator's decision: AC1 starts the queued successor only on `program-complete`, `budget` or `wall-clock` endings and keeps the mechanical dependency, grant and dry-run gating; AC2 makes a total STOP (from `program stop`, an empty STOP or any content but `program`) suspend the queue on terminal and on every `--tick`; AC3 lets a STOP holding `program` stop only the program; AC4 writes the independent or dependent recommendation into `queue.json`, `program status` and Ops Program status, and leaves no code path or brief that resumes; AC5 adds `orbit chain program queue resume` as the only way to lift a suspension; AC6 documents it in docs/PROGRAM.md and docs/OPS-MENU.md and checks the grant text is unchanged; AC7 keeps the suite green. Why: it keeps STOP predictable and the grant's kill switch intact while letting ordinary endings chain unattended. Alternatives: the agent judges by context whether STOP applies (rejected: STOP's value is that it is predictable, and the agent cannot see why the operator stopped); succession despite STOP with a separate project-wide stop (rejected: it would weaken the grant's kill switch).

What landed already: PR #697 (merge 7866146) made no runtime change. It recorded the investigation and the product route above, which this decision answers; the route is cleared. Nothing of the queue exists yet (`node chain/program.mjs chain --tick` still exits 2 with usage), so every criterion above is unmet and every done mark stays unset. `program stop` already writes `operator` into STOP, which this decision reads as total.

## Agent decisions (2026-10-29, implementation)

Agent decision (2026-10-29, yolo): the queue lives at the programs-dir level (`<programs dir>/queue.json` with its own `queue.jsonl` log, under the project lock `init` takes), the STOP suspension is written inside the terminal path's locked section and the successor's init runs after that lock releases, in the same async caller (`boundary`, `settle`, `queue resume`, `chain --tick`). Why: `initProgram` and the dry run are async and take the project lock themselves, so they cannot run inside the program's synchronous locked section, while the suspension must be atomic with the terminal transition. Alternatives: a `next` field in each program.json (rejected: a queue has no owner program when none is active, and the tick must read it with no program at all); making `stopProgram` and `stopIfDrained` async to init under the lock (rejected: nested project and program locks, and every caller and test of the synchronous stop changes).

Agent decision (2026-10-29, yolo): a total STOP suspends the queue even when it is empty, and the recommendation is computed in code at the terminal moment from the queue entry's recorded tasks and surfaces (written by `program chain` from `program check`) and the stopped program's log, with the merged pull requests' files recorded durably in `surface-check.files` by mechanical acceptance. Why: an agent could otherwise enqueue after a STOP and start work the kill switch stopped, and the terminal path holds the program lock, so it reads no network and parses no plan there. Alternatives: suspend only a non-empty queue (rejected: a later enqueue would bypass the suspension); read the head's file and `gh pr diff` at terminal (rejected: async parsing and network calls under the program lock, against section 8.1's rule that observations never hold it).

Agent decision (2026-10-29, yolo): chain/briefs/ is unchanged; the suspended queue reaches a session only through `program status`, which it reads anyway, and the status line itself names the resume command as the operator's. Why: AC4 asks that no brief tell a session to resume, and a brief change needs its own pull request for `briefs-report` attribution. Alternatives: a brief line "report a suspended queue" (rejected: a second brief section change in this pull request); a brief line naming `queue resume` (rejected: AC4 forbids it).

Agent decision (2026-10-30, yolo): carry the four-line hermetic-git conversion of the aristotle test fixtures in this pull request as a main-integration fix. Why: main was red at 1d1a946a (#915's new R2 rule against #917's fixtures, landed minutes apart), no fix was open, and ci-ok cannot pass over a red main; the change is the mechanical form the rule's own tests describe. Alternatives: wait for main to be fixed by another session (rejected: nothing was open and the session would idle indefinitely); open a separate fix pull request (rejected: yolo keeps found work inside the task's pull request, and a second PR would race this one through the same red CI).
