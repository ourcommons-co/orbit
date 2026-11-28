# Cheaper program dry runs (EN-MVEUZHA0NGL4)

Keep the program and run decision functions, event contracts, refusals, cumulative cost and dry clock unchanged.
Keep CLI init's fresh dry-run gate; trusting a ready receipt is outside this task.

## Design for critique

1. `chain/dry-agent.mjs` imports `run.mjs`'s exported `main` and awaits each command in sequence. A small local
   adapter captures stdout and stderr around each call and restores it in `finally`, retaining the numeric exit status and
   stderr. This process is dedicated to one stub session; no concurrent calls or environment swapping. The
   launcher sets `CHAIN_REPO_ROOT`, runs/programs dirs and session before Node starts, so plan-check's import-time
   `REPO_ROOT` binds the fixture/project, never the caller's previously imported root. Program-level commands and
   run supervisors stay in separate processes, preserving per-root isolation and timeout ownership.
2. The ordinary dry launcher retains the launch lock, preflight (including STOP/HOLD), caps, study exposure and
   environment, then execs the stub synchronously in a `--launch` mode after setting ulimit. The stub publishes
   `agent-launched` with its own PID through run.main before any ack or unit event, signals fd 3 to release the
   launch lock, prints the existing launcher receipt, then performs its duties. It logs `guard-checked: none`
   at the end. Stub output goes to the existing agent log. No held shell, release polling or guard watch is needed.
   A publication failure fails the launch before duties; a crash after publication still returns a launch receipt
   so the real supervisor recovery decision handles the missing terminal event. The process stays in the dry
   supervisor's managed launcher process group for timeout cleanup.
   The dry supervisor must await an asynchronous launcher child with a deadline timer, rather than block in
   spawnSync. The stub emits its receipt after publication, before duties, allowing an independent ack deadline. The timer kills the launcher's process group: missing ack records ack-timeout and recovery, while the overall
   deadline records the existing hang ending. A supervisor
   termination forwards to the group. This keeps timeout ownership live while the synchronous stub runs.
3. `CHAIN_DRY_GUARD=1` retains the existing held asynchronous launch and guard-watch path, including publication
   ordering and actual stand-in termination. Real launches retain that path too. This is the explicit launch
   lifecycle probe; ordinary dry runs prove decision/event fidelity, not real model startup, shell holding,
   background-process timing or guard cleanup.
4. CLI init validates landed inputs and resolves the real grant before running the dry driver, then repeats the
   existing init validation before publication. Extract the validation/grant preparation into one private helper
   used by initProgram and the CLI precheck. Do not create state or trust a cached readiness result.

## Implementation and verification

- Measure one ordinary fixture program before editing, using a Node startup counting preload (append PID and
  argv), wall clock and captured result. Use the identical fixture/knobs after, compare normalized program/run
  events and outcomes. No extra full-suite benchmark or stress load.
- Add a source pin for the in-process stub contract and a refused CLI grant probe that records whether any
  run child starts. Keep program.test and program-check assertions unchanged; extend coverage separately.
- Retain the real stand-in guard test. Replace process-interception tests only where their old assumptions
  change, and test the new publication contract including failure and PID/event ordering.
- Implement the two runtime paths and early grant check, update docs/BATCH.md, docs/PROGRAM.md and launcher/stub comments with the
  fidelity boundary, and record Socrates dispositions in the task.
- Run targeted suites (AC1 plus run tests), shellcheck, then the full suite once through the side load slot (AC3).
- Open the PR under the repository's yolo grant. Collect ordinary CI per-file timings for both program files
  on each Ubuntu shard and macOS plus run-created to ci-ok, beside the last main-side run. Record measured
  evidence and source run IDs in the task, mark AC2 and close in the same PR; review the evidence there.

## Review focus

- Each fresh stub inherits its root before module import; callers never swap a cached module's environment.
- A failed publication never acknowledges or starts unit work; launch precedes agent-start even if slow.
- No normal dry guard/hold polling returns; the explicit stand-in path still stops an actual process.
- Failed stub commands and simulated crash retain recovery/stop semantics; command output capture restores
  stdout on every exit, and no error code becomes a successful boundary JSON result.
- Refused CLI init starts no dry run and writes no state; valid init still pays for fresh validation.

Native execution in the dispatched worktree; the task and yolo rules authorize implementation and landing.

## Critique adjustment

Claude identified the blocking spawnSync timeout gap. Resolve it with async launch supervision and process-group
cleanup, retaining the existing launcher completion/receipt contract. A one-shot publication pipe was considered
and rejected: returning the launcher before the stub ends changes its current observation contract; waiting for
completion recreates the timeout problem and adds pipe lifecycle state. The --launch stub keeps receipt stdout
and publication-failure stderr separate from the agent log, and catches post-publication failures so recovery
stays the supervisor's decision. Test both a hung pre-ack stub and parent-supervisor termination.

## Execution record

- Before: 19.151 s, 59 Node / 46 run.mjs processes. In-process-only step: 9.325 s, 29 / 16.
- Initial contract tests failed on subprocess fan-out and grant-before-dry-run ordering. The timeout test
  failed because the old synchronous launcher exceeded the supervisor deadline (10.207 s for a 2 s deadline).
- Both critiques are recorded beside this plan, with dispositions in the backlog task. The follow-up ack-timeout
  finding is covered by a first-attempt stall after publication: it recovers and completes both units.
- Existing program.test and program-check assertions are unchanged. Hosted CI exposed the timeout fixture
  completing within two seconds; its setup now stalls a published stub explicitly, without changing assertions. Verification and CI evidence are recorded
  in the task rather than duplicated here. Native execution, one fresh code reviewer before the full suite.
