---
id: T-MX9U7FATXA67
title: Stop concurrent plan hooks failing as untrusted plan path in durable-plan-claude's two-session test
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A named test in tests/durable-plan-store.test.mjs (or tests/durable-plan-claude.test.mjs) forces the interleaving that made a concurrent plan hook print `durable-plan: invalid: untrusted plan path: expected owned, private, non-symlink storage`, through a small test-only seam rather than a process loop, and asserts the read or write succeeds. It fails on the code before the fix and passes after it. `two simultaneous attached sessions both land their native tasks; an unattached session lands nothing` still passes 8 runs in a row."
    check:
      command: "node --test tests/durable-plan-store.test.mjs && for i in 1 2 3 4 5 6 7 8; do node --test --test-name-pattern 'two simultaneous attached' tests/durable-plan-claude.test.mjs >/dev/null || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: lib/durable-plan-store.mjs
    - kind: path
      ref: tests/durable-plan-claude.test.mjs
  outputs:
    - kind: path
      ref: lib/durable-plan-store.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/durable-plan-store.mjs
      - tests/durable-plan-store.test.mjs
      - tests/durable-plan-claude.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Found during BF-MX9SL95AZ4AG. Its pull request (#251) had one failing test on CI, in a file that change does not touch:
run 47470852347, job `test (ubuntu-latest, 2)`, head 5f31e3a, 2026-12-05. The failing test was
`two simultaneous attached sessions both land their native tasks; an unattached session lands nothing`
(tests/durable-plan-claude.test.mjs:141). Eight hook processes record native tasks on one plan at once. One of them
exited 0 but wrote to stderr:

```
durable-plan: invalid: untrusted plan path: expected owned, private, non-symlink storage
```

The same test passed 5 runs in a row locally on macOS at that head.

T-MW7AP2U91221 (DONE) fixed an earlier race in this test, which printed `untrusted record`: a reader's fstat saw
nlink 0 after a writer renamed over the record. This message is a different one. It comes from `trusted()` in
lib/durable-plan-store.mjs (line 18), which lstats a path and refuses when the path is missing, a symlink, the wrong
type, foreign-owned, group- or world-writable, or (for a file) when nlink is not 1. `trusted()` is called on each plan
directory as `planPaths` creates it (line 65), on the record before each read attempt in `readBoundedJson` (line 84),
and on the record in `commit` before the rename (line 161). Not yet established: which call failed and why. Candidates
to check first:

- `planPaths` with `create: true` in several processes at once: one process's `mkdirSync` can lose to another's,
  and the winner's directory is what the loser checks.
- `readBoundedJson` and `commit` on the record while another process renames a new revision over it.
- Some other file read through `readBoundedJson` by the hook, for example a file written without the private mode.

Reproduce first, as the bugfix template says: run the named test under load on Linux (the CI runner), or add a seam
where each candidate's check runs, and record which call refuses. Do not loosen `trusted()`'s ownership, mode, symlink
or hard-link checks. A path replaced by a complete new revision, or a directory created by a sibling process, is no
threat; the fix should treat those as ordinary concurrency, as T-MW7AP2U91221 did for nlink 0.

AC1's check names existing files and passes before the regression test is written; the criterion is met only once
the named test exists and has been seen to fail on the code before the fix.
