# Socrates (Claude) on the dry-run design

One read-only cross-provider turn before implementation, 2026-10-19T10:25:43.120Z.
Profile: default; SHA-256: a1b837fe59230cf0004d469ed20697138f4b99b6832113328f270d5368e6a718. Invoked through ops/socrates.mjs reviewTurn to keep the review and output in the dispatched worktree.

## 1. Is the problem real, and for whom?

Yes, for CI wall time and for the developers waiting on it. Every stub command spawns a fresh Node process (`chain/dry-agent.mjs:30-37`, `spawnSync(process.execPath, [RUN, ...])`). Each dry launch also pays for the 0.1 s hold loop (`chain/launch-agent.sh:166`) and the guard watch, which runs until the stub exits (`:216-220`). The figures in the task (13 s, 59 processes) come from outside evidence (`backlog/en-mveuzha0ngl4.md:41-44`), and the plan rightly says it will measure for itself. That baseline is the only number that matters.

## 2. Does it already exist?

Only in part. A1 (CH-MVEMUCE0J54R, #418) moved setup-only inits in-process. `run.mjs` already exports `main` and returns an exit code without calling `process.exit` (`chain/run.mjs:1379-1398`), so calling it in-process is feasible. The CLI init order the plan wants to fix is real: it runs the dry run before any grant check (`chain/program.mjs:634-637`). The grant is resolved only inside `initProgram` (`:155-160`).

## 3. What is wrong or unverified?

- **Timeout ownership is not preserved.** The dry supervisor calls the launcher with a blocking `spawnSync` that has no `timeout` (`run.mjs:1347`). Today the guard watch limits how long that call can block to about 60 s. Once the stub execs synchronously, a hung stub blocks the call forever. Then the `hang:` deadline (`:1329`) and the ack-timeout kill (`:1358-1373`) can never run. The plan's claim that the process "stays in the dry supervisor's group for timeout cleanup" does not hold, because the supervisor is the one blocked. Fix: pass `timeout` (the time left before the deadline) to `spawnSync` and kill the process group.
- **Where the receipt and errors go.** The plan says stub output goes to the agent log, and also that the stub prints the launcher receipt. The supervisor parses `pid=`/`session=` from the launcher's stdout (`:1350-1351`). It also takes a launch failure's reason from the last line of stderr (`:1349`). An `exec ... >>"$AGENT_LOG" 2>&1` would swallow both, which changes the `launch-failed:` reason strings. Those strings are refusals the plan promises to keep unchanged. The plan needs a separate descriptor for the receipt and for the publication-failure stderr. It must also stop closing fd 3 for the stub (today the launcher closes it with `3>&-` at `:168`).
- **Capturing stderr.** `main` writes errors straight to `process.stderr` (`:1393`), so the adapter has to intercept stderr as well as stdout.
- **Crash path.** `run()`'s `process.exit(1)` and `CHAIN_DRY_CRASH`'s exit (`dry-agent.mjs:34,54`) must turn into "print receipt, exit 0". Otherwise a crash looks like `launch-failed` rather than a recovery. The plan states this goal but doesn't say how to get there.
- **Review focus item 1 does not apply to the stub.** The stub is a fresh process, and `CHAIN_REPO_ROOT` is exported before Node starts (`launch-agent.sh:85-87`, `plan-check.mjs:33`). The risk is real only if `program.mjs` or the dry supervisor later imports `run.mjs` in-process, which the plan rules out. Drop the item or restate it.
- **Docs.** The comment in `launch-agent.sh:62-63` ("The guard watch runs as usual") and the header of `dry-agent.mjs` also need updating, not just BATCH.md and PROGRAM.md.

## 4. Biggest risk, and the smallest version worth building

**Biggest risk:** the one in §3. A stub that hangs or never acks now blocks the dry supervisor indefinitely. CI would hit its own timeout, with no `hang`/`ack-timeout` event. No current dry test drives an ack-timeout: `ack-timeout` appears only in the event contract (`run.mjs:94`) and in a string check in `tests/batch-briefs.test.mjs:153`. So nothing would catch this.

**Smallest worthwhile version:** do step 1 alone. Call `main` in-process inside the existing stub and keep the launcher unchanged. That likely removes most of the roughly 46 spawns, with no change to publication, locks or receipts. Measure it. Go on to step 2 (synchronous exec, no guard watch) only if the guard watch's per-launch seconds are still on the critical path. If you do step 2, add a test for a stub that never acks.

## 5. Is the proposed decision justified?

Ready, with changes. The motivation holds: A1 left `program.test` at 224 s on the critical shard. Making the CLI grant check first is an independent gain with low risk. Before implementing:

- Bound the launcher `spawnSync` and add a test for a dry stub that hangs or never acks.
- Specify the receipt and stderr descriptors so that `launch-failed` reasons stay byte-identical.
- Stage step 1 before step 2, and measure between them.
- Add the comment in `launch-agent.sh` to the docs update.
