---
id: BF-MWN35WPNJW5U
title: "Morse: a reasoning turn ends at its deadline even when a process the client started still holds its output"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`invokeClaude` (lib/morse/reasoning.mjs) resolves within a bounded time of its deadline whatever the client left running: with a stand-in client that starts a background child holding the inherited stdout (a shell that runs `sleep 30 &` and waits), a turn given `timeout: 300` resolves with `stderr: 'Reasoning deadline exceeded'` and a non-zero code in under 5 seconds, the background child is gone afterwards (no process holds the turn's folder or pipe), and the turn's temporary folder is removed. The same holds for the output limit (2,000,000 characters), the other place that kills the client. The case 'the deadline ends a turn whose client left a child holding its output' in tests/morse-reasoning.test.mjs fails on the code before the fix, where the turn resolves only when the background child exits."
    check:
      command: "grep -q 'the deadline ends a turn whose client left a child holding its output' tests/morse-reasoning.test.mjs && node --test tests/morse-reasoning.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/reasoning.mjs }
    - { kind: path, ref: tests/morse-reasoning.test.mjs }
    - { kind: path, ref: tests/helpers/owned-processes.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "invokeClaude's end at its deadline and at its output limit: the client's whole process group ended, the turn resolved without waiting on the pipe", ac: [AC1] }
  effects:
    writes: ["lib/morse/reasoning.mjs", "tests/morse-reasoning.test.mjs", "tests/fixtures/review-coverage-extra/morse-reasoning.json"]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.764852, session: 2d8c2b14-5ea7-432d-8ed9-71993a502d3e, usage: { input: 59, cache_creation: 97713, cache_read: 3184661, output: 17299 }, context_pct: 12.9 }
---

`invokeClaude`'s deadline kills the `claude` process but resolves only on `close`, which waits for every holder of the stdout pipe, so a surviving grandchild keeps the turn, and the host's tick, waiting past the deadline. Found by BF-MWK1WNTJ42C1 (the drain report of EN-MWK1WQUCI4XH, "Found work": "seen with a `sh` stand-in running `sleep`; the real client has none, so no task was minted").

## What is wrong

- lib/morse/reasoning.mjs:72: the client is started with `spawn(claude, routed.args, { cwd, env: routed.env, stdio: ['pipe', 'pipe', 'pipe'] })`: not detached, so it leads no process group of its own.
- :74: the deadline is `setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeout ?? TURN_TIMEOUT_MS)`, which signals that one process. The output limit at :84 does the same.
- :86-87: the turn resolves from `child.once('error', ...)` or `child.once('close', code => finish(code))`. Node emits `close` only after the process has ended and its stdio streams have closed, and a stream closes when the last process holding the pipe's write end exits. A child the client started that inherited stdout or stderr keeps `close` from firing after the client itself was killed.
- So the deadline does not bound the turn in that case. The callers await it with nothing else to stop them: the host's reasoning turn (`reason`, lib/morse/reasoning.mjs:98, called once a question per tick), the conversation (lib/morse/discussion.mjs:195) and a document review (lib/morse/review.mjs:47). A turn that never resolves holds the host's tick, so every waiting question waits with it, and the turn's temporary folder (`mkdtempSync`, :66) is never removed.
- The real client is not known to leave such a child: the turn runs with no tools, no MCP servers and no settings (`ISOLATION`, :18). The defect is that the bound rests on that staying true.
- The existing deadline tests do not see it, because their stand-ins start no child: tests/morse-reasoning.test.mjs:99-104 (`exec 3<"$NEVER"`, one process) and tests/morse-operator.test.mjs:300-310 (`setInterval`, one process).

## Root-cause hypothesis

The deadline ends one process and then waits for an event that depends on every process sharing its pipes. Confirming evidence: on the code before the fix, with a stand-in `sh` script of `sleep 30 & wait` and `timeout: 300`, `invokeClaude` resolves after about 30 seconds, not 300 ms, and `ps` shows the `sleep` alive until then. Refuting evidence would be a turn that resolves at the deadline with the `sleep` still running.

## Cause

Confirmed (2026-11-20). With the new case on the parent commit (`node --test --test-name-pattern 'left a child'
tests/morse-reasoning.test.mjs`), a stand-in `sh` that runs `sleep 30 &` and waits, given `timeout: 300`, resolved
after 30011 ms, when the `sleep` exited: the deadline's SIGKILL ended `sh`, and `close` waited for the `sleep`, which
still held the stdout pipe. The hypothesis held: the deadline ends one process, then waits on an event every holder of
its pipes controls. The fix starts the client detached, signals its whole group (`process.kill(-pid)`, falling back to
`child.kill`) at the deadline and at the output limit, and, once it has killed the client, resolves on its `exit`
with both output streams destroyed; a turn that ends on its own still resolves on `close`. After it the case ends in
about 1 s for both kills, the `sleep` is gone and the turn's folder is removed.

A first run also showed that macOS can take about 500 ms to start a newly written stand-in, past the 300 ms deadline,
so the case runs each stand-in once with `--warm` before the timed turn.

Agent decision (2026-11-20, yolo): warm each stand-in once before the timed turn and keep `timeout: 300` as the criterion says. Why: the first exec of a new script on macOS took about 500 ms, so the deadline could fire before the stand-in had started its child, and the case would prove nothing. Alternatives: a longer deadline such as 2000 ms (rejected: the criterion names 300 ms, and a slow start can still outrun any fixed figure); retrying a case whose pid file never appeared (rejected: more machinery in the test than the fix needs).

Siblings: none. Under lib/morse/ and lib/router/, codex-client.mjs and probe.mjs resolve on `exit`, and the
unattended launcher (lib/router/unattended.mjs) waits on `close` but has no kill timer and inherits its stdio.

## How

Follow templates/kinds/bugfix.md: write the case first and run it on the parent commit.

1. Start the client detached (its own process group) and, at the deadline and at the output limit, signal the group (`process.kill(-child.pid, 'SIGKILL')`, falling back to `child.kill` when the group signal throws), as `runManagedChild` does for its executor (lib/router/managed-child.mjs:62).
2. Resolve on the client's `exit` once it was killed for the deadline or the limit, without waiting for `close`: destroy the two output streams so nothing is left listening. A turn that ends on its own keeps resolving on `close`, so its last output is never cut short.
3. Keep `finish` idempotent as it is (`ended`, :76) and keep the folder's removal in it.
4. Search for siblings: another `spawn` under lib/morse/ or lib/router/ that pairs a kill timer with a wait on `close` goes under Found work.

Agent decision (2026-11-19, yolo): mint this although the real client leaves no such child today. Why: the host's whole tick waits on this promise, the deadline is the only thing that bounds it, and the fix is one spawn option and one resolve path with a test that needs no model. Alternatives: leave it as the found-work note did (rejected: the bound would rest on the client never starting a helper process, which a client update can change without notice); a second, outer timer in every caller (rejected: three callers, and the grandchild would still be left running).

## Tests that prove it

- tests/morse-reasoning.test.mjs, beside 'reasoning: the turn runs isolated, reads the prompt on stdin, and is cut off at its deadline' (line 83), with its `fakeClaude` helper: a stand-in that writes its background child's pid to a file, then waits. `invokeClaude({ timeout: 300 })` resolves in under 5 seconds with the deadline's message; the recorded pid is gone (`process.kill(pid, 0)` throws ESRCH, polled briefly); the turn's folder no longer exists. Register the pid for teardown through tests/helpers/owned-processes.mjs (`endPids`), so a failing run leaves no `sleep` behind.
- The same stand-in printing past the output limit first: the turn resolves with 'Reasoning output exceeded its limit' and the child is gone.
- The existing cases in that test and in tests/morse-operator.test.mjs:300 keep passing: a turn that ends on its own still returns its whole output.

## Checks

AC1 fails today: tests/morse-reasoning.test.mjs has no case of that name.

## Out of scope

- Other providers' turns and the dispatch monitors, which have their own teardown.
- Changing the deadline (`TURN_TIMEOUT_MS`) or the output limit.

## Related

BF-MWK1WNTJ42C1 (DONE) added the named test files and noted this. Not a member of EN-MWN36015LQNW and independent of its members: it writes only lib/morse/reasoning.mjs and its test, which none of them list, so it has no `depends_on`.
