---
id: T-MVIBO5UDCNG2
title: "base-verdict green with a nonzero exit pauses a unit's start: the verdict's status and its exit code agree"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-3, run: 2026-10-21-3-throughput-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The one-shell start recipe in chain/briefs/AGENT.md section 2 reaches `unit-start` under both Bash 3.2 and zsh 5.9 on macOS when base-verdict prints a complete green verdict whose detail is at least 30 KB: the recipe no longer assigns the shell variable `status` (read-only in zsh; `base_status` or similar), the green/zero gate `test \"$base_rc\" -eq 0` is kept, and the brief says which shell the start runs in. A named test in tests/base-verdict.test.mjs runs the recipe extracted from AGENT.md under both shells against an injected `gh`/`git` fixture and asserts the producer exit, the jq exit and that `unit-start` is reached; it fails on the brief before the change under zsh (`read-only variable: status`). Only section 2 of the brief changes in this pull request."
    check:
      command: node --test tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "chain/base-verdict.mjs's printed status and its exit code agree for the ordinary pairs (green/0, red/1, pending/3, unknown/4) through `node chain/base-verdict.mjs` and the `orbit` entry point: the existing child-process characterisation in tests/base-verdict.test.mjs stays and passes. The producer guarantee for a failure after the verdict is printed (late finalisation, a partial write) is outside this task, recorded in the body as a separate choice, not a criterion."
    check:
      command: node --test tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

chain/briefs/AGENT.md's one-shell start runs `verdict=$(orbit chain base-verdict --base "$BASE" --json) || base_rc=$?`
and, on `status: green`, requires `base_rc` to be 0 (`green) test "$base_rc" -eq 0 ;;`), so a green verdict with a
nonzero exit stops the shell and the agent pauses the start to investigate. chain/base-verdict.mjs maps
`green` to exit 0 (`EXIT` at base-verdict.mjs:18; `process.exitCode = r.exit` at :333), so the nonzero exit comes from
somewhere the table does not reach: the `orbit` wrapper, a late failure after printing, or a race in `gather`'s
fetch. That is not known yet; reproduce before fixing (the kind template's How, step 1).

Seen twice in program 2026-10-21-3: unit 5 of run 2026-10-21-3-throughput-0-1 (EN-MVI04POXB495, PR #550) printed
status green with a nonzero exit on its first start shell (run 39626922545, via tree), and exit 0 seconds later;
unit 4 of the same run saw the same. Each costs a model turn and a re-run of the start. Recorded in unit 5's
unit-end `found` list (not minted there: authorisation.mint none); minted at the program 2026-10-21-3 throughput
stage-end boundary under mint slot 5. Related: BF-MVG370I0IZ3D (base-verdict's configured-base reader and an
inherited CHAIN_REPO_ROOT), a different defect in the same command; check whether the reported runs had
CHAIN_REPO_ROOT set before ruling it out.

## Investigation (2026-10-24)

Root-cause hypothesis before the runtime experiment: the entry point publishes its verdict and sets `process.exitCode`,
then leaves Node to exit naturally. A failure in that later finalisation can replace the selected exit code.
An injected `beforeExit` rejection will confirm this if a child prints complete green JSON and exits 1;
if it exits 0 or fails before publishing green, this hypothesis is refuted.

`node --test --test-name-pattern='base-verdict child processes|late finalisation rejection' tests/base-verdict.test.mjs`
on parent f69ef485's runtime confirmed it: all four ordinary status/exit pairs passed through both entry points,
then the late-finalisation case parsed complete green JSON but failed `1 !== 0`, with `Error: late finalisation
failure` from the injected `beforeExit` hook. The fixture uses real scratch Git history, injected gh/git on PATH,
a raw proof above 140 KB and an unrelated inherited CHAIN_REPO_ROOT. Explicit `--base main` does not read that
inherited root, so the configured-base defect does not explain this reproduction.

The historical unit summaries retain the symptom but no stderr or per-command exit capture; they cannot identify
the original late failure. This fixture proves the finalisation defect independently, rather than identifying the
historical trigger. A separate zsh probe also printed green then failed on its read-only `status` variable; the
unchanged brief explicitly requires Bash, so that is a shell failure, not a CLI exit-code reproduction.

An experimental exit from the output write callback prevented that injected rejection and flushed the large
proof, but failed AC2: a write can emit every JSON byte, fail on its trailing newline, and leave parseable green
JSON with exit 4. A separate child probe of that exact callback algorithm confirmed `printed.status: green`,
`exit: 4`. The runtime experiment and the tests specific to its injected failure were removed. The retained
child-process test pins the ordinary green/0, red/1, pending/3 and unknown/4 pairs through node and orbit; it
already passes on the parent and is characterisation, not the required regression reproduction.

Agent decision (2026-10-24, yolo): retain the CLI contract coverage and route the unresolved historical failure for its original invocation, stderr and per-command exit capture. Why: AC1 requires its root cause, which the preserved summaries do not identify, and the experimental fix failed AC2. Alternatives: close on the independent beforeExit injection (rejected: that does not establish the historical cause and the write counterexample remains); relax the brief's green/zero start rule (rejected: it hides an inconsistent result and violates the unit's required scope).

AC1 and AC2 remain unmet; suite-green is pending the unit PR's final CI head. No runtime, template or chain brief
change remains. Any eventual runtime fix first activates in the first program initialised after the next operator
`orbit update`; no boundary of program 2026-10-23-1 runs it. The unit-start rule stays unchanged.

## Boundary review (2026-10-24, program 2026-10-23-1, briefs-tooling unit 5)

The unit routed this task ops/access for "the original failing invocation, stderr and per-command exit capture"
from program 2026-10-21-3's throughput units 4 and 5, after reading only the run directory's agent summaries.
Both full Claude Code session transcripts are still on the dev machine, readable by an agent, under the dev
checkout's project directory in `~/.claude/projects/`: sessions `f1ba4d8b-d4b6-41a8-b41a-2913fb4f8498` (unit 4)
and `ad6088bf-8d99-4cfc-82d8-3d4dfe8a0d48` (unit 5). In each:

- The failing call is the one-shell start (`toolu_01DMzCzjqWA9VGdoG9Vhi4mj` in unit 4, `toolu_01Ee1oujZZwpj3Szn8C3moeP`
  in unit 5), the AGENT.md script with `verdict=$(orbit chain base-verdict --base "$BASE" --json) || base_rc=$?`
  under `set -euo pipefail`. Its tool result is `Exit code 1`, then the printed verdict: `status: green` with a
  `detail` that embeds the GitHub Actions run JSON (run 39619771746 / 39626922545, via tree, the CI run still
  `executing`), about 30 KB in all. The stored result ends inside that JSON (unit 4's ends mid-string in the head
  commit message), with no output from any later step: no `gh pr list`, `git fetch`, worktree or `jq` error text.
- Seconds later, `orbit chain base-verdict --base main --json >/tmp/bv.json; rc=$?` gave complete JSON and `exit=0`.
  A pipe to `jq` also parsed it (its `PIPESTATUS` echo was empty, a zsh/bash slip).

So the exit 1 lands while or straight after the large verdict is captured through command substitution. Either
the verdict's stdout is cut short in the pipe (then `jq -er '.status'` fails on partial JSON, though its parse
error would be expected in the output), or `base_rc` is nonzero as the task says. The transcripts cannot tell
these apart: the combined stream has no per-command exit codes. A retry can reproduce it with a fixture whose
`detail` is as large (~30 KB) captured by `$(...)` on macOS, where Node writes to pipes asynchronously, alongside the
late-finalisation case above.

Agent decision (2026-10-24, yolo): undo the ops/access route and return the task to agent ownership with this evidence. Why: the route's premise, that only a human can supply the original invocation, is false; the transcripts hold it and an agent read them. Alternatives: keep the route (rejected: it asks the operator for an artefact already on the machine); re-run the unit inside this program (rejected: briefs-tooling has started and its accepted unit cannot be replanned in place).

## Consumer-boundary investigation (2026-10-24, briefs-tooling-2 unit 1)

Root-cause hypothesis before the consumer fix: the shell, rather than the base-verdict child, fails while assigning
`status=$(jq -er '.status' <<<"$verdict")`; `status` is read-only in zsh. Confirm by running the entire current
AGENT.md start recipe on macOS under both shells, independently capturing raw stdout/stderr, shell identity,
`base_rc`, jq exits and every subsequent external command. Refute if the child or jq exits nonzero first, or if
zsh reaches `gh pr list` with the existing assignment. This extends the previous child-process characterisation
without changing its four status/exit cases or reviving the rejected output-callback experiment.

The two historical tool calls contain no explicit Bash invocation. Both sessions' later probes using
`${PIPESTATUS[0]}` print `exit=` even though the preceding jq succeeds; Bash reports the first pipeline exit there,
while zsh uses `pipestatus`. That supports zsh as the historical shell, but the transcripts do not directly record
its identity or any original `base_rc`. Their stored error output is truncated at 10,047 characters, including
an explicit `... [20012 characters truncated] ...` marker in unit 4; an incomplete stored JSON is therefore not
evidence of incomplete producer stdout. No CHAIN_REPO_ROOT assignment appears in either failing invocation.
The inherited value was not captured; explicit `--base main` already bypasses configured-base lookup.

A macOS Darwin capture of the entire current recipe with a controlled green verdict (`detail` exactly 30,000
ASCII bytes, 30,044 bytes including its newline) gave:

| Boundary | Bash 3.2.57 | zsh 5.9 |
|---|---|---|
| shell identity | `/bin/bash`, BASH_VERSION set | `/bin/zsh`, ZSH_VERSION set |
| producer/command substitution | `base_rc=0`, complete raw JSON | `base_rc=0`, complete raw JSON |
| `jq -er .status` | 0, green | 0, green |
| assignment of `status` | 0 | shell exit 1, `read-only variable: status` |
| gh list, git fetch/worktree, npm ci, backlog list/show/ready | each 0 | none reached |
| refreshed/start events, overall shell | each 0, shell 0 | none reached, shell 1 |

Raw stdout and stderr were captured separately, so the zsh diagnostic was not hidden behind the large JSON.
The subsequent checks execute the actual recipe extracted from AGENT.md and the real `bin/orbit`/Node CLI with
fixture gh/git and at least the reported payload size, retaining the individual producer/jq/later exits.
The test fixture uses a temporary HOME, a real scratch Git history and an unrelated inherited CHAIN_REPO_ROOT.
The shell capture refutes truncation, a nonzero base_rc, and jq parsing as causes of this reproduced failure.
The earlier beforeExit injection remains a separately demonstrated finalisation hazard, not this root cause;
no Node finalisation or write-callback change is justified by this evidence.

The experimental consumer regression failed before a two-token variable rename (test-only commit 4165373):
`node --test --test-name-pattern='one-shell start' tests/base-verdict.test.mjs` reported three passes and one
failure, `zsh:75: read-only variable: status`, `1 !== 0`. With the rename, all four experimental cases passed,
including consumer refusal of a deliberately failing wrapper. Review then checked the task's unchanged AC2:
that refusal does not prevent the producer from printing green and exiting nonzero. AC1 also asks for the
producer's historical mismatch to be reproduced, which the captures do not establish. The plan permits a
consumer fix but still requires AC1–AC3 on its reproduced/closed path; these cannot be claimed from the shell
repair. The tentative brief change and its experimental regression were discarded (revert 805aa49). The final
branch has no runtime or brief change and retains only the requested captured-exit characterisation; it is not
claimed as a failing-before/passing-after regression or as fulfilment of AC1/AC2.

### Product options and recommendation

1. Recommended: scope a follow-up to the demonstrated consumer failure and make its shell contract explicit.
   Accept a complete green producer/jq capture reaching unit-start in the intended tool shell, retaining the
   green/zero gate. A `status` -> `base_status` rename was sufficient for the controlled complete recipe in Bash
   and zsh; decide whether the brief promises zsh compatibility or instead requires an explicit Bash invocation.
2. Retain the current producer guarantee: define a feasible publication/exit protocol (including the earlier
   trailing-newline write counterexample) and collect original per-command exits on a fresh occurrence before
   changing Node finalisation. This is broader than repairing the observed consumer assignment.
3. Restrict usage to explicitly invoked Bash and leave the CLI unchanged. That avoids this demonstrated failure,
   but requires making the invocation unambiguous and does not establish the historical producer mismatch.

Agent decision (2026-10-24, yolo): take the plan's not-reproduced producer path, keep AC1 and AC2 unmet, and route product with the captured exits and the narrower consumer recommendation. Why: a concrete shell failure is reproduced, but neither the historical producer's nonzero exit nor AC2's producer guarantee is established; the plan requires those before closure. Alternatives: close after the consumer rename (rejected: that falsely marks AC2 complete); route ops/access for historical transcripts (rejected: both transcripts were read and the missing facts are an acceptance/protocol choice, not unavailable access).

No boundary of program 2026-10-23-1 runs a runtime change from this unit. Any eventual runtime fix would first run
in the first program initialised after the next operator `orbit update`. AC1 and AC2 remain unmarked; suite-green
is recorded only through the final PR head's ci-ok, without a local suite-green mark or a full local suite run.

Operator decision (2026-10-29, at plan review): scope acceptance to the demonstrated consumer/shell contract
(option 1 above). AC1 now asks for the brief's `status` assignment to go, the green/zero gate to stay and the recipe
to be pinned under both shells; AC2 keeps the producer's ordinary status/exit pairs pinned. The producer guarantee
for a failure after the verdict is printed is out of scope: a separate choice, minted only on a fresh occurrence
captured with per-command exits. Why: the only reproduced failure is zsh's read-only `status`; two investigations
did not reproduce the historical producer mismatch, and the old AC2 could not be met by any consumer change.
Alternatives: retain the producer guarantee (rejected: unprovable from the record and it blocks the real fix);
restrict the start to explicit Bash only (rejected: zsh starts would keep failing the same way). CH-MVRU3BNCMZEH
also changes AGENT.md section 2; the two land serially, one brief section per pull request.

## Fix (2026-10-29)

Cause (reproduced): the consumer, not base-verdict. The one-shell start assigned `status=$(jq -er '.status' ...)`;
zsh's `status` is read-only, so under `set -e` a zsh tool shell exited 1 straight after printing a complete green
verdict with `base_rc=0` and jq 0. The unit's agent then read "green with a nonzero exit". T-MVLWPCI3M22F (PR #716,
b9af7546) already renamed it to `base_status` and kept `green) test "$base_rc" -eq 0 ;;`. This task adds what AC1
still asked for: section 2 now says the start runs in the agent's tool shell, Bash or zsh, and why the recipe
avoids zsh's read-only parameters (it said "Run Bash" before, while Claude's tool shell is the login shell).

Reproduction against the brief before the change, on 97209b85 with the two `base_status` lines put back to
`status`: `node --test --test-reporter=tap --test-name-pattern='one-shell start' tests/base-verdict.test.mjs`
gave `ok 1 ... bash`, `not ok 2 ... zsh` with `zsh:75: read-only variable: status` (`1 !== 0`). The new pin
'T-MVIBO5UDCNG2: the one-shell start names its shell, Bash or zsh, and keeps the green/zero gate' failed on
97209b85's brief ("Run Bash with jq") and passes after the section 2 edit. Both per-shell recipe cases (the AGENT.md
recipe, the real `bin/orbit` and Node CLI, a 30,000-byte detail, injected gh/git, an unrelated inherited
CHAIN_REPO_ROOT) assert `base_rc=0`, `jq -er .status rc=0` and `unit-start`; they are the regression test, renamed
from the earlier "exit capture" characterisation. AC2's four status/exit pairs through node and orbit are unchanged.

Out of scope, a separate choice (operator decision above): the producer guarantee for a failure after the verdict
is printed (the injected `beforeExit` rejection, a write that fails on its trailing newline). Mint it only on a
fresh occurrence captured with per-command exits.

Siblings (How step 7), minted as T-MVT2UE4S0JYF: in the same recipe, zsh reads `case "$pr_branch" in
$RUN_BRANCH_GLOB)` literally and skips the open-PR pause, and Bash 3.2 under `set -u` stops on an empty `TASK_IDS`.

Agent decision (2026-10-29, yolo): reuse #716's rename and the existing per-shell recipe test as AC1's regression, renamed to this task, and add only the brief's shell statement with its pin. Why: the rename is already on main and the test already runs the extracted recipe under both shells; the brief still told agents to run Bash. Alternatives: revert and redo the rename here (rejected: churns a landed brief line for no behaviour change); close with no brief change (rejected: AC1 asks the brief to say which shell the start runs in).
Agent decision (2026-10-29, yolo): mint the zsh case-glob and Bash 3.2 empty-array siblings as T-MVT2UE4S0JYF rather than fix them here. Why: the kind's How step 7 says siblings do not expand scope, and one change per brief section keeps briefs-report attribution clean. Alternatives: fix both in this pull request (rejected: widens a scoped brief change past AC1); only note them in the PR body (rejected: a silent skipped pause would wait on someone re-finding it).
