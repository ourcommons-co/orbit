---
name: systematic-debugging
description: Use when localising non-trivial bugs across process, hook, or Seatbelt boundaries, building minimal hermetic git or worktree reproductions, isolating lock, race, or timing failures, or before any second hypothesis attempt on a bugfix task. Not for a fix whose cause is already plain, or for feature work.
---

# Systematic debugging

Deep diagnostic playbooks extending `$ORBIT_HOME/packs/implement-bugfix.md` and `$ORBIT_HOME/templates/kinds/bugfix.md`. Do not repeat their eight pinned rules here; load this skill across Claude, Codex, and Antigravity whenever a failure crosses process, hook, or sandbox boundaries, involves git or worktree isolation or lock and timing races, or mandatorily before any second hypothesis attempt.

## Keep the session's boundaries

Resolve `ORBIT_HOME` from the environment exported by Orbit's shell setup; if unset, locate the checkout holding the `orbit` executable on `PATH` after resolving symlinks. Keep every session guard intact: never edit Orbit's installed copy, never `cd` into or run `git -C` against another task's worktree (`$ORBIT_HOME/ops/agent_holds.mjs` counts it as a hold), never set `ORBIT_ALLOW_*` overrides or `--no-verify`, and never disable hooks or weaken a guard to make a failing check pass.

## Playbook 1: Cross-process, hook, and Seatbelt boundary tracing

Use when an error crosses a launcher, hook, child subprocess, or macOS Seatbelt (`sandbox-exec`) boundary.

1. **Map every hop before editing code.** Write down the exact chain (caller, hook or sandbox wrapper, child process, state file) and attribute the observed symptom to one hop by its exact output: exit code, terminating signal, stdout JSON, or stderr line.
   - Claude `PreToolUse` guards: `$ORBIT_HOME/plugin/hooks/rule-bypass-guard.mjs` and `$ORBIT_HOME/plugin/hooks/installed-copy-guard.mjs` exit `2` on block with the reason on stderr.
   - Codex `PreToolUse` guard: `$ORBIT_HOME/codex/hooks/pre-tool.mjs` exits `2` on block and delegates repository rules to `$ORBIT_HOME/plugin/lib/rule-guard.mjs`.
   - Antigravity `PreToolUse` guard: `$ORBIT_HOME/plugin/antigravity/orbit/hooks/pre-tool.mjs` exits `0` and prints a JSON decision (`{"decision":"deny","reason":...}`) on stdout.
   - macOS Seatbelt review wall: `$ORBIT_HOME/lib/antigravity-adapter.mjs` (`REVIEW_MODE`) and `$ORBIT_HOME/ops/socrates_panel.mjs`.
2. **Replay the boundary directly with a minimal JSON payload.** Pipe one captured hook event on stdin into the hook script under an isolated environment (Playbook 2) and assert exact exit code, stdout JSON, and stderr. Never probe a guard by retrying alternate commands inside a live session.
3. **Capture full child termination state.** Run child processes in tests through `spawnExited` or `exited` from `$ORBIT_HOME/tests/helpers/child-status.mjs`. A `null` exit status separates signal termination (`r.signal`) or spawn failure (`r.error`, such as `ENOENT` or `EAGAIN`) from a normal nonzero exit.
4. **Separate sandbox denial from application bugs without weakening walls.** On macOS `sandbox-exec` failures, reproduce in a scratch fixture and inspect the exact denied operation (`EPERM` or `EACCES`) and resolved path (accounting for macOS symlinks under temp directories) against the generated profile. Never broaden allow-rules past the narrowest required target or strip the sandbox. If a legitimate guard refuses what the task asks for, stop and route the task with `orbit backlog route <id> <class> --detail "<why>"` (class `product`, `ops`, or `irreversible`).

## Playbook 2: Minimal hermetic git and worktree reproduction harnesses

Use when a bug depends on git state, worktree layout, Orbit config discovery, or inherited environment variables.

1. **Create an isolated temporary root and HOME.** Allocate a scratch directory with `mkdtempSync`, normalize it with `realpathSync` (critical on macOS where temp paths traverse symlinks), create separate `home` and `repo` folders inside it, and remove the root in `t.after(...)`. Never read or write the operator's real `HOME` or main checkout.
2. **Strip inherited environment with `withoutOrbitEnv`.** Build every child environment using `withoutOrbitEnv` and `adoptFixture` from `$ORBIT_HOME/tests/helpers/ops-fixture.mjs` (layered on `$ORBIT_HOME/tests/helpers/hermetic-env.mjs`). Set `HOME` to the fixture home, `GIT_CONFIG_GLOBAL` to a file inside it, and `GIT_CONFIG_NOSYSTEM: '1'`, and strip `CHAIN_*` variables when chain state could interfere. If the test writes executable stubs (`0o755`), build `PATH` from explicit tool directories rather than inheriting `process.env.PATH` (enforced by `$ORBIT_HOME/tests/static-safety.test.mjs`).
3. **Make every scratch git repository hermetic before its first write.** On the same line as every `git init` or `git clone --no-hardlinks`, call `hermeticGit(dir)` from `$ORBIT_HOME/tests/helpers/hermetic-git.mjs` to set `maintenance.auto=false` and `gc.auto=0` before any commit, fetch, or push. Set explicit fixture `user.name` and `user.email` so commits never rely on host gitconfig.
4. **Model worktree and remote boundaries locally.** When the failure involves `mainCheckout`, linked `.git` files, or merge-base resolution, add a bare scratch `origin` repository (with `hermeticGit`) and a linked worktree inside the same temp root.
5. **Observe failure on parent code, then keep test runs targeted.** Run only the minimal repro test with `node --test <test-file>` (or `--test-name-pattern`) before editing production code to prove the test fails without the fix. After edits, run `orbit test affected` and execute only the listed files with `node --test <files>` rather than bare `node --test`.

## Playbook 3: Deterministic lock, race, and timing isolation

Use when a bug is intermittent, order-dependent, involves filesystem locks, or flakes under host load.

1. **Never coordinate by wall clock.** Do not add literal sleeps (`sleep`, `setTimeout`, or `Atomics.wait` of 500 ms or more) to wait for another process, and do not assert upper bounds on real elapsed time (`$ORBIT_HOME/tests/no-clock-coordination.test.mjs` refuses both). Coordinate steps with explicit handshakes: an atomically published readiness file, a stdout or pipe message, or a bound local socket.
2. **Drive lock contention and stale recovery deterministically.**
   - For directory locks in `$ORBIT_HOME/plugin/lib/state.mjs` (`acquireStateLock`, `withLock`, `acquireHeldLock`), pre-create the lock directory or hold it from a controlled helper, seed deterministic `holder.json` metadata (`pid`, `token`, `at`) with a dead PID or expired timestamp, and assert exact contention refusal, tombstone takeover, and token-checked release.
   - For cross-process files, publish whole contents with `publish()` (sibling temp write plus atomic rename) and wait with `readParsed()` from `$ORBIT_HOME/tests/helpers/probe.mjs` — never parse JSON or a PID guarded only by `existsSync` (`$ORBIT_HOME/tests/static-safety.test.mjs` rejects raw `existsSync` then parse).
   - For process liveness checks, use `probe`, `readPs`, `exited`, and `waitForExit` from `$ORBIT_HOME/tests/helpers/probe.mjs` (runs under `LC_ALL=C` and distinguishes `alive`, `dead`, and `unknown`) instead of raw `ps` or `pgrep`.
3. **Validate PID boundaries before signalling.** An empty PID file parses to `0` (`Number('') === 0`), which signals the caller's process group; always guard signals with `Number.isSafeInteger(pid) && pid > 0`.
4. **Test refusal paths alongside recovery.** Assert that a live holder's lock is never stolen, a symlinked or unreadable state file fails closed, and a bounded poll reports what it waited for when its deadline expires.

## Playbook 4: The 2-refuted-hypothesis stop rule

Use whenever your first hypothesis fails to explain or fix the reproduction; mandatory before any second hypothesis attempt and strictly enforced before a third edit.

1. **Track each hypothesis in the task record.** Read the task with `orbit backlog show <id>` (resolving custom CLIs via `orbit config get backlog.cli`). Before editing code for Hypothesis 1, record the exact falsifiable prediction (file, line, input, expected observation). If the check refutes it, revert speculative production edits before moving on so failed patches do not accumulate.
2. **Gate Hypothesis 2 on this skill.** Before attempting a second hypothesis, read `$ORBIT_HOME/plugin/skills/systematic-debugging/SKILL.md`, pick the playbook matching the failing boundary, and state explicitly what new evidence distinguishes Hypothesis 2 from Hypothesis 1.
3. **Hard stop after 2 refuted hypotheses — require fresh trace instrumentation before any 3rd edit.** When two hypotheses have been refuted, stop editing production logic immediately:
   - Restore a clean working tree against the failing reproduction so no speculative changes mask behaviour.
   - Add fresh trace instrumentation (structured diagnostic logs in the repro harness or temporary boundary probes) capturing actual runtime values at the point of divergence: resolved paths, environment variables, hook stdin and stdout, lock or file metadata, and child exit code, signal, and stderr.
   - Run the minimal reproduction once to collect the trace, compare every logged fact against your mental model, and form Hypothesis 3 solely from that new evidence. Remove temporary trace logs before committing.
   - If the fresh trace exposes a false premise, contradictory acceptance criteria, missing access, or an irreducible guard refusal, do not attempt a third edit — route the task with the captured trace using `orbit backlog route <id> <class> --detail "<why>"`.
