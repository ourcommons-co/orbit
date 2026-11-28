# Socrates (Claude), revised timeout ownership

Read-only follow-up before launcher implementation.

## 1. Is the problem real, and for whom?

Yes. It costs CI wall time on the shard that holds `program.test` (224 s, `backlog/en-mveuzha0ngl4.md:38-40`), and the developers waiting on that CI pay for it. The cost comes from two places: `run.mjs` spawns per stub command, and every launch pays for the hold loop plus the guard watch (`chain/launch-agent.sh:166,215-221`). The 13 s / 59-process figure is still outside evidence. No baseline has been measured in this worktree yet.

## 2. Does it already exist?

Partly, and further along than the note says:
- **Step 1 is already implemented, uncommitted.** `chain/dry-agent.mjs:21,31-42` imports `main` and captures stdout/stderr in `finally`.
- **A test file already asserts step 2's contract.** `tests/program-dry-launch.test.mjs:43-54` expects only `preflight` as a `run.mjs` node, no `sleep`/`pgrep`, and the stub's PID in `agent-launched`. It also has the refused-grant test (`:67-74`) and a source pin (`:76-81`).
- **The fidelity boundary already partly exists in the docs.** `docs/PROGRAM.md:916-917` says the launch-lock section covers publication, "never … the launcher's guard watch".

## 3. What is wrong or unverified?

- **A hung pre-ack stub would end differently, so "decisions unchanged" is broken.** Today the launcher returns after at most ~60 s of guard watch. The supervisor then waits `ackTimeoutMs`, logs `ack-timeout` and relaunches (`chain/run.mjs:1357-1373`). In the plan, the launcher only returns when the stub exits, so a stub that never acks hits the whole-run deadline and ends with `hang:` (`:1329`). The adjustment even says it "records the existing hang ending". That is a different outcome. The fix is to bound the launcher wait by ack time as well: no ack within `ackTimeoutMs` of launch → kill the group and append `ack-timeout`. Test both endings.
- **Not every prior recommendation got a disposition.**
  - "Stage step 1, measure, then decide on step 2" was dropped without a reason. The plan measures only before and after everything.
  - Review focus item 1 (import-time roots) is still listed, though it can't arise: the stub is a fresh process and `CHAIN_REPO_ROOT` is exported first (`launch-agent.sh:85-87`).
  - Updating the `launch-agent.sh:62-63` header is still missing from the docs list.
- **One task claim is wrong.** The task says docs/BATCH.md calls the guard watch "runs as usual" (`backlog/…:47`). That wording is in `launch-agent.sh:62`, not BATCH.md (`docs/BATCH.md:738` only describes ordering).
- **The crash path is unspecified.** `process.exit(1)` at `dry-agent.mjs:59` has to become "receipt, exit 0" in `--launch` mode. The plan states that goal but gives no mechanism, and no test pins it.
- **The fd 3 hand-off needs explicit wiring.** Today the stub runs with `3>&-` (`launch-agent.sh:168`), and `lockedCommand` releases only on fd 3 data or child exit (`plugin/lib/launch-lock.mjs:17-23`). The `--launch` exec must keep fd 3 open, and the stub must write to it and close it right after publication. Otherwise the shared `launch.lock` stays held for the whole stub, which breaks the PROGRAM.md:916 invariant and stalls parallel lanes for up to ~120 s.
- **AC2's "final run" is self-referential.** Committing the measured CI timings creates a newer final run. The plan should say it records the last run before the evidence commit.
- **The program-level effect of a hang is overstated.** `superviseProgramDryRun` doesn't block on a hung run supervisor: `waitForStubs` times out to `dry-timeout` (`chain/program.mjs:412-417,481`). But it never kills the child, so the plan's group cleanup matters for leaked processes too.

## 4. Biggest risk, and the smallest version worth building

**Biggest risk:** step 2 swaps a bounded, decoupled launch for a supervisor that must now own a launcher's lifetime: async spawn, a group kill, an ack deadline and termination forwarding. That is new concurrency code in the path every dry test uses, and it may buy only a few seconds per launch. The guard watch already ends early when the stub exits (`launch-agent.sh:220`), so its cost on short stubs is roughly one `sleep 1`. That gain is unmeasured.

**Smallest worth building:** the step 1 already written, plus the CLI grant precheck (step 4). Measure with the existing preload. Do step 2 only if the launcher's seconds still show on shard 2. If you do it, move the stub-contract assertions in `program-dry-launch.test.mjs:43-54` into that step.

## 5. Is the proposed decision justified?

**Ready, with changes.**
1. Keep the `ack-timeout` outcome for a never-acking stub (ack-bounded launcher wait, plus a test).
2. Specify the fd 3 inheritance and release.
3. Specify the crash-to-receipt mechanism.
4. Stage step 1 and step 4 first and measure before step 2, or record why not.
5. Drop review focus item 1, fix the BATCH.md claim and add the `launch-agent.sh` header to the docs work.

The grant precheck is independently justified and low-risk. Step 2 isn't justified until the step 1 numbers are in.
