---
id: T-MVLWPCI3M22F
title: AGENT.md's one-shell start assigns zsh's read-only status, so a zsh tool shell stops after a green verdict
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-24
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-briefs-tooling-2-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "chain/briefs/AGENT.md's one-shell start reads the verdict's status into a variable that is not a zsh special parameter (for example `base_status`), and keeps the green-needs-exit-0 gate unchanged. A named test in tests/batch-briefs.test.mjs, 'one-shell start names no zsh read-only parameter', extracts the start block from chain/briefs/AGENT.md and fails if it assigns any of zsh's read-only specials (`status`, `pipestatus`, `ERRNO`, `ZSH_SUBSHELL` and the rest of zsh's documented read-only parameters); it fails on the brief before the fix."
    check:
      command: "! grep -nE '(^|[^A-Za-z0-9_])status=' chain/briefs/AGENT.md && grep -q 'one-shell start names no zsh read-only parameter' tests/batch-briefs.test.mjs && node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The start block's verdict handling runs to completion under both shells: a named case in tests/batch-briefs.test.mjs (skipped when zsh is absent, as the NO_ZSH tests do) runs the block's verdict lines, from `verdict=$(...)` through the status `case`, with a stub base-verdict printing a green verdict and exiting 0, under `bash` and under `zsh` with `set -euo pipefail`. Each shell exits 0 and reaches the line after the `case`. A red stub still stops the gate as the brief says."
    check:
      command: node --test tests/batch-briefs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a172e6-cae4-7733-8548-8b36fd249f1e, usage: { input: 85167, cache_read: 653696, output: 6731 } }
---

chain/briefs/AGENT.md's one-shell start runs `status=$(jq -er '.status' <<<"$verdict")` (chain/briefs/AGENT.md:134
at 8325ca9). In zsh, `status` is a read-only special parameter (the last exit status), so the assignment fails
with `read-only variable: status` and, under `set -e`, the start shell exits 1 right after printing a green
verdict, before `gh pr list` or unit-start. Bash treats `status` as an ordinary variable and reaches unit-start.

Evidence: briefs-tooling-2 unit 1 (T-MVIBO5UDCNG2, #665) captured the entire current start recipe on macOS with a
controlled 30 KB green verdict, raw stdout and stderr separately. Bash 3.2.57: `base_rc=0`, `jq` 0, assignment 0, every
later command 0, shell 0. zsh 5.9: `base_rc=0`, `jq` 0, then shell exit 1 with `read-only variable: status`, and
nothing later reached. A `status` → `base_status` rename completed the recipe in both shells. Program
2026-10-21-3's throughput units 4 and 5 lost a start turn each to "green with a nonzero exit"; their later
`${PIPESTATUS[0]}` probes printed empty, as zsh does, which supports zsh as their shell (the transcripts do not
record it directly).

Root cause (reproduced, above): the consumer's variable name, not base-verdict's exit. Any agent whose tool shell is
zsh (a Claude agent on a machine whose login shell is zsh) loses one turn per unit start to it. Program
2026-10-23-1's ops-features, project-map and aristotle stages run on Claude.

Scope: the rename and its two tests only. Whether the brief promises zsh compatibility in general or requires an
explicit Bash invocation is option 1's open question in T-MVIBO5UDCNG2's product route, and that task's AC2
(base-verdict's own publication guarantee) stays with that task; this fix is correct under either answer.

Tests that prove it: in tests/batch-briefs.test.mjs, the AC1 named test reading the start block from
chain/briefs/AGENT.md (the same extraction the brief's other pins use), and the AC2 case running the block's verdict
lines under `bash` and `zsh` with a stub on PATH. Run both against the parent commit first: AC1 finds `status=` and
AC2's zsh run exits 1.

Agent decision (2026-10-24, yolo): mint the consumer rename as its own task at the briefs-tooling-2 boundary, separate from T-MVIBO5UDCNG2's product route. Why: the failure is reproduced and the rename is correct whatever the operator decides about the shell contract and AC2. Alternatives: leave it inside the routed task (rejected: a one-line fix for every zsh unit start would wait on an unrelated scoping question); fix the brief from the boundary (rejected: the boundary does no unit work, and a brief change gets its own pull request and test).

## Investigation (2026-10-25)

Root-cause hypothesis before the fix: assigning jq's successful result to zsh's special `status` parameter
terminates the consumer before its verdict gate. If correct, the extracted verdict lines will pass in Bash but
fail in zsh with `read-only variable: status` even when the stub returns green and exits 0; a failure before that
assignment or after renaming it would refute this diagnosis.

Reproduction on parent e9683c4bae6356b555ea8426c61893bcdd977265 with only the new tests added:
`node --test --test-name-pattern='one-shell start' tests/batch-briefs.test.mjs` exited 1.
AC1 reported `the start recipe must not assign status`; AC2's four Bash cases passed, while all four zsh cases
reported `zsh:5: read-only variable: status`. The green/exit-0 case exited 1 instead of 0 and never printed
`after-verdict`. This localizes the failure to chain/briefs/AGENT.md:134, after the stub and jq succeed.

Agent decision (2026-10-25, yolo): use `base_status` and test the extracted verdict slice with a PATH stub. Why: this fixes the reproduced consumer collision and preserves the existing gate without broadening the shell contract. Alternatives: require a Bash wrapper (rejected: belongs to the separate shell-contract product route); change base-verdict (rejected: its green/exit-0 stub already reproduces the consumer failure).

Confirmed fix: renaming only the assignment and case operand to `base_status` makes both new tests pass;
`node --test tests/batch-briefs.test.mjs` passes all 47 tests, with no skips. The eight executed shell cases
also prove green with a nonzero producer exit cannot continue and red with either exit code stops before the
next line. The green-needs-exit-0 gate is unchanged. The failing tests were committed as 29f0ad5 and run again
before the implementation, with the same failures.

The static guard covers core read-only variable names from the zsh parameter reference plus the two explicitly
requested names `pipestatus` and `ERRNO`; the reference documents ERRNO as writable, so the test notes that
distinction while still reserving it. Punctuation parameters cannot be assignment variable names.

Sibling search across chain, ops, plugin, zsh, bin, docs and templates found no other shell assignments to these
names; remaining `status=` matches were JavaScript variables or a SQL example. Found work: none.
Lesson: none; the violated invariant is covered by the regression tests.

AC1 and AC2 passed locally. AC3 remains pending the final pull request head's required ci-ok; closure is proposed
conditional on that evidence and merge, with no local suite-green mark.

The affected-test run initially passed 301/302 tests: `tests/base-verdict.test.mjs:408` still characterized the
old zsh failure by expecting exit 1. Running `node --test --test-name-pattern='one-shell start exit capture'
tests/base-verdict.test.mjs` reproduced that obsolete expectation (actual exit 0, expected 1). Update the existing
characterization to require both shells to reach unit-start; no new producer test or behavior is introduced.

Agent decision (2026-10-25, yolo): update the existing base-verdict characterization's expected zsh result alongside the two new regressions. Why: it reads the same live brief and explicitly expected the bug this task removes, so AC3 requires the expectation to follow the fix. Alternatives: leave its failure (rejected: contradicts the corrected behavior and suite-green criterion); remove the characterization (rejected: loses its useful large-payload producer and transport evidence).
